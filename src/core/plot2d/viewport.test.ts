import { describe, expect, it } from 'vitest';
import {
  applyEqualAspect,
  isInsidePlot,
  makeViewport,
  paddedDomain,
  pan,
  plotHeight,
  plotWidth,
  toDataX,
  toDataY,
  toPixelX,
  toPixelY,
  unitsPerPixelX,
  zoomAt,
} from './viewport';
import { formatTick } from './axes';
import { nearestPoint } from './hit';

const MARGIN = { top: 10, right: 10, bottom: 30, left: 50 };
const v = makeViewport([0, 10], [-5, 5], 450, 240, MARGIN);

const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe('viewport transform', () => {
  it('maps the domain onto the drawable area', () => {
    close(plotWidth(v), 390);
    close(plotHeight(v), 200);
    close(toPixelX(v, 0), 50);
    close(toPixelX(v, 10), 440);
    // Pixel y points down, so the top of the domain is the small pixel value.
    close(toPixelY(v, 5), 10);
    close(toPixelY(v, -5), 210);
  });

  it('round-trips data to pixels and back', () => {
    for (const x of [0, 2.5, 7.3, 10]) close(toDataX(v, toPixelX(v, x)), x);
    for (const y of [-5, -1.2, 0, 3.7, 5]) close(toDataY(v, toPixelY(v, y)), y);
  });

  it('reports the correct scale', () => {
    close(unitsPerPixelX(v), 10 / 390);
  });

  it('knows which pixels are inside the plot area', () => {
    expect(isInsidePlot(v, 200, 100)).toBe(true);
    expect(isInsidePlot(v, 10, 100)).toBe(false); // in the left margin
    expect(isInsidePlot(v, 200, 230)).toBe(false); // in the bottom margin
  });
});

describe('pan', () => {
  it('moves the data the same direction as the drag', () => {
    // Dragging right by one plot width should shift the domain left by its span.
    const p = pan(v, plotWidth(v), 0);
    close(p.xDomain[0], -10);
    close(p.xDomain[1], 0);
  });

  it('keeps the point under the cursor fixed', () => {
    const before = toDataX(v, 200);
    const p = pan(v, 37, -19);
    close(toDataX(p, 237), before);
  });

  it('preserves the span of both domains', () => {
    const p = pan(v, 55, 22);
    close(p.xDomain[1] - p.xDomain[0], 10);
    close(p.yDomain[1] - p.yDomain[0], 10);
  });
});

describe('zoomAt', () => {
  it('leaves the data point under the anchor unmoved', () => {
    const anchorPx = 180;
    const anchorPy = 90;
    const before = { x: toDataX(v, anchorPx), y: toDataY(v, anchorPy) };
    for (const factor of [0.5, 0.9, 1.4, 3]) {
      const z = zoomAt(v, anchorPx, anchorPy, factor);
      close(toDataX(z, anchorPx), before.x, 1e-9);
      close(toDataY(z, anchorPy), before.y, 1e-9);
    }
  });

  it('scales the visible span by the factor', () => {
    const z = zoomAt(v, 200, 100, 2);
    close(z.xDomain[1] - z.xDomain[0], 20);
    close(z.yDomain[1] - z.yDomain[0], 20);
  });
});

describe('applyEqualAspect', () => {
  it('gives both axes the same pixels per unit', () => {
    const e = applyEqualAspect(v);
    const pxPerX = plotWidth(e) / (e.xDomain[1] - e.xDomain[0]);
    const pxPerY = plotHeight(e) / (e.yDomain[1] - e.yDomain[0]);
    close(pxPerX, pxPerY, 1e-9);
  });

  it('keeps the y centre where it was', () => {
    const e = applyEqualAspect(makeViewport([0, 10], [2, 8], 450, 240, MARGIN));
    close((e.yDomain[0] + e.yDomain[1]) / 2, 5);
  });

  it('keeps the whole requested box on screen, in a wide plot and a tall one', () => {
    for (const [w, h] of [[900, 300], [300, 900]]) {
      const e = applyEqualAspect(makeViewport([-1, 1], [-1, 1], w, h, MARGIN));
      expect(e.xDomain[0]).toBeLessThanOrEqual(-1 + 1e-12);
      expect(e.xDomain[1]).toBeGreaterThanOrEqual(1 - 1e-12);
      expect(e.yDomain[0]).toBeLessThanOrEqual(-1 + 1e-12);
      expect(e.yDomain[1]).toBeGreaterThanOrEqual(1 - 1e-12);
    }
  });

  it('changes nothing when applied twice, so panning cannot ratchet the view wider', () => {
    const once = applyEqualAspect(makeViewport([-1, 1], [-1, 1], 900, 300, MARGIN));
    const twice = applyEqualAspect(once);
    close(twice.xDomain[0], once.xDomain[0], 1e-12);
    close(twice.yDomain[1], once.yDomain[1], 1e-12);
  });
});

describe('paddedDomain', () => {
  it('pads by a fraction of the span', () => {
    const [lo, hi] = paddedDomain(0, 10, 0.1);
    close(lo, -1);
    close(hi, 11);
  });

  it('opens a window around constant data instead of collapsing', () => {
    const [lo, hi] = paddedDomain(3, 3, 0.1, 2);
    close(lo, 2);
    close(hi, 4);
  });

  it('falls back to a finite window for non-finite input', () => {
    const [lo, hi] = paddedDomain(Infinity, -Infinity);
    expect(Number.isFinite(lo)).toBe(true);
    expect(Number.isFinite(hi)).toBe(true);
    expect(lo).toBeLessThan(hi);
  });
});

describe('formatTick', () => {
  it('shows decimals matched to the tick spacing', () => {
    expect(formatTick(0, 1)).toBe('0');
    expect(formatTick(2, 1)).toBe('2');
    expect(formatTick(0.25, 0.25)).toBe('0.25');
    expect(formatTick(1.5, 0.5)).toBe('1.5');
  });

  it('switches to exponential for extreme magnitudes', () => {
    expect(formatTick(1e7, 1e6)).toContain('e');
    expect(formatTick(1e-7, 1e-8)).toContain('e');
  });
});

describe('nearestPoint', () => {
  const xs = [1, 5, 9];
  const ys = [0, 2, -3];

  it('finds a point under the cursor', () => {
    const hit = nearestPoint(v, xs, ys, toPixelX(v, 5), toPixelY(v, 2));
    expect(hit?.index).toBe(1);
  });

  it('returns null when nothing is within the radius', () => {
    expect(nearestPoint(v, xs, ys, toPixelX(v, 3), toPixelY(v, 4), 6)).toBeNull();
  });

  it('prefers the later index on a tie, matching draw order', () => {
    const px = toPixelX(v, 5);
    const py = toPixelY(v, 2);
    const hit = nearestPoint(v, [5, 5], [2, 2], px, py);
    expect(hit?.index).toBe(1);
  });

  it('skips non-finite coordinates', () => {
    const hit = nearestPoint(v, [NaN, 5], [0, 2], toPixelX(v, 5), toPixelY(v, 2));
    expect(hit?.index).toBe(1);
  });
});
