import { describe, expect, it } from 'vitest';
import { FIELDS, fieldById } from '../calculus/fields';
import { arrowScale, flowFor, inBox, streamlines, type Box } from './flow';

const close = (a: number, b: number, eps = 1e-8) => expect(Math.abs(a - b)).toBeLessThan(eps);
const BOX: Box = { x: [-2, 2], y: [-2, 2] };

describe('particles', () => {
  it('go once round the rotation field in time 2π and come back', () => {
    const [x, y] = flowFor(fieldById('rotation').F, 1.3, -0.4, 2 * Math.PI);
    close(x, 1.3);
    close(y, -0.4);
  });

  it('decay like e^(−t) into the sink', () => {
    const [x, y] = flowFor(fieldById('sink').F, 1.5, -0.8, 1);
    close(x, 1.5 * Math.exp(-1));
    close(y, -0.8 * Math.exp(-1));
  });

  it('follow the saddle along x = x₀eᵗ, y = y₀e⁻ᵗ', () => {
    const [x, y] = flowFor(fieldById('saddle').F, 0.2, 1.1, 1.5);
    close(x, 0.2 * Math.exp(1.5));
    close(y, 1.1 * Math.exp(-1.5));
  });

  it('slide in straight lines in the shear, at speed y', () => {
    const [x, y] = flowFor(fieldById('shear').F, -0.5, 0.7, 2);
    close(x, -0.5 + 0.7 * 2);
    close(y, 0.7);
  });
});

describe('streamlines', () => {
  for (const field of FIELDS) {
    it(`${field.id}: stay in the box and run along F`, () => {
      const lines = streamlines(field, BOX);
      expect(lines.length).toBeGreaterThan(0);
      for (const { xs, ys } of lines) {
        for (let k = 0; k + 1 < xs.length; k++) {
          expect(inBox(BOX, xs[k], ys[k])).toBe(true);
          const dx = xs[k + 1] - xs[k];
          const dy = ys[k + 1] - ys[k];
          const [u, v] = field.F((xs[k] + xs[k + 1]) / 2, (ys[k] + ys[k + 1]) / 2);
          const m = Math.hypot(u, v);
          if (m < 1e-6) continue;
          // Same direction as F: unit tangent · unit F close to 1.
          expect((dx * u + dy * v) / (Math.hypot(dx, dy) * m)).toBeGreaterThan(0.999);
        }
      }
    });
  }

  it('rotation: every streamline is a closed circle about the origin', () => {
    for (const { xs, ys } of streamlines(fieldById('rotation'), BOX)) {
      const r = Math.hypot(xs[0], ys[0]);
      if (r > 2) continue;
      for (let k = 0; k < xs.length; k++) close(Math.hypot(xs[k], ys[k]), r, 1e-6);
      close(xs[0], xs[xs.length - 1], 1e-12);
    }
  });

  it('uniform: horizontal lines at least the test distance apart', () => {
    const lines = streamlines(fieldById('uniform'), BOX, { separation: 0.4 });
    const heights = lines.map((l) => l.ys[0]).sort((a, b) => a - b);
    for (const l of lines) for (const y of l.ys) close(y, l.ys[0], 1e-12);
    for (let k = 1; k < heights.length; k++) expect(heights[k] - heights[k - 1]).toBeGreaterThanOrEqual(0.2);
  });
});

describe('arrow scale', () => {
  for (const field of FIELDS) {
    it(`${field.id}: the longest arrow fits the room`, () => {
      const { scale } = arrowScale(field, BOX, 0.4, 0.36);
      for (let x = -2; x <= 2; x += 0.4) {
        for (let y = -2; y <= 2; y += 0.4) {
          const [u, v] = field.F(x, y);
          expect(Math.hypot(u, v) * scale).toBeLessThanOrEqual(0.36 + 1e-12);
        }
      }
    });
  }
});
