/**
 * The mapping between data coordinates and canvas pixels.
 *
 * Kept as a plain immutable object so pan and zoom are pure functions and the
 * whole transform is trivially unit-testable without a DOM.
 */

export interface Viewport {
  /** Visible data range on each axis. */
  xDomain: [number, number];
  yDomain: [number, number];
  /** Canvas size in CSS pixels. */
  width: number;
  height: number;
  /** Space reserved for axis labels, in CSS pixels. */
  margin: { top: number; right: number; bottom: number; left: number };
}

export const defaultMargin = { top: 12, right: 16, bottom: 32, left: 48 };

export function makeViewport(
  xDomain: [number, number],
  yDomain: [number, number],
  width: number,
  height: number,
  margin = defaultMargin,
): Viewport {
  return { xDomain, yDomain, width, height, margin };
}

/** Width of the drawable area, excluding margins. */
export function plotWidth(v: Viewport): number {
  return Math.max(1, v.width - v.margin.left - v.margin.right);
}

export function plotHeight(v: Viewport): number {
  return Math.max(1, v.height - v.margin.top - v.margin.bottom);
}

/** Data x to pixel x. */
export function toPixelX(v: Viewport, x: number): number {
  const [lo, hi] = v.xDomain;
  return v.margin.left + ((x - lo) / (hi - lo)) * plotWidth(v);
}

/** Data y to pixel y. The pixel axis points down, so the domain is flipped. */
export function toPixelY(v: Viewport, y: number): number {
  const [lo, hi] = v.yDomain;
  return v.margin.top + (1 - (y - lo) / (hi - lo)) * plotHeight(v);
}

export function toDataX(v: Viewport, px: number): number {
  const [lo, hi] = v.xDomain;
  return lo + ((px - v.margin.left) / plotWidth(v)) * (hi - lo);
}

export function toDataY(v: Viewport, py: number): number {
  const [lo, hi] = v.yDomain;
  return lo + (1 - (py - v.margin.top) / plotHeight(v)) * (hi - lo);
}

/** Data units per pixel, useful for sizing hit radii and curve sampling. */
export function unitsPerPixelX(v: Viewport): number {
  return (v.xDomain[1] - v.xDomain[0]) / plotWidth(v);
}

export function unitsPerPixelY(v: Viewport): number {
  return (v.yDomain[1] - v.yDomain[0]) / plotHeight(v);
}

export function isInsidePlot(v: Viewport, px: number, py: number): boolean {
  return (
    px >= v.margin.left &&
    px <= v.width - v.margin.right &&
    py >= v.margin.top &&
    py <= v.height - v.margin.bottom
  );
}

/**
 * Adjust the y domain so one data unit covers the same pixel distance on both
 * axes, keeping the current centre. Without this, a circle looks like an
 * ellipse and any geometric intuition the plot is meant to convey is lost.
 */
export function applyEqualAspect(v: Viewport): Viewport {
  // One scale for both axes, the tighter of the two, so the whole requested
  // box stays on screen and the spare room goes to whichever axis is short of
  // it. Keeping x fixed instead, as this once did, squeezes y in a wide plot
  // and cuts the top and bottom off a unit circle. Applying this to a viewport
  // that already has equal aspect returns it unchanged, so a pan or zoom that
  // starts from the displayed domain cannot ratchet it wider each time.
  const width = plotWidth(v);
  const height = plotHeight(v);
  const pxPerUnit = Math.min(width / (v.xDomain[1] - v.xDomain[0]), height / (v.yDomain[1] - v.yDomain[0]));
  if (!(pxPerUnit > 0) || !Number.isFinite(pxPerUnit)) return v;
  const midX = (v.xDomain[0] + v.xDomain[1]) / 2;
  const midY = (v.yDomain[0] + v.yDomain[1]) / 2;
  const halfX = width / pxPerUnit / 2;
  const halfY = height / pxPerUnit / 2;
  return { ...v, xDomain: [midX - halfX, midX + halfX], yDomain: [midY - halfY, midY + halfY] };
}

/** Shift both domains by a pixel delta, as a drag does. */
export function pan(v: Viewport, dxPixels: number, dyPixels: number): Viewport {
  const dx = dxPixels * unitsPerPixelX(v);
  const dy = dyPixels * unitsPerPixelY(v);
  return {
    ...v,
    xDomain: [v.xDomain[0] - dx, v.xDomain[1] - dx],
    // Pixel y grows downward, so a downward drag increases the data y range.
    yDomain: [v.yDomain[0] + dy, v.yDomain[1] + dy],
  };
}

/**
 * Scale both domains about a fixed pixel position, so the data point under the
 * cursor stays under the cursor.
 */
export function zoomAt(v: Viewport, px: number, py: number, factor: number): Viewport {
  const ax = toDataX(v, px);
  const ay = toDataY(v, py);
  const zx: [number, number] = [ax + (v.xDomain[0] - ax) * factor, ax + (v.xDomain[1] - ax) * factor];
  const zy: [number, number] = [ay + (v.yDomain[0] - ay) * factor, ay + (v.yDomain[1] - ay) * factor];
  return { ...v, xDomain: zx, yDomain: zy };
}

/** A domain padded outward by a fraction of its span, with a floor for flat data. */
export function paddedDomain(
  lo: number,
  hi: number,
  fraction = 0.1,
  minimumSpan = 1,
): [number, number] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [-minimumSpan, minimumSpan];
  let span = hi - lo;
  if (span < 1e-12) {
    // All values equal: centre them in a window of the minimum span.
    const mid = (lo + hi) / 2;
    return [mid - minimumSpan / 2, mid + minimumSpan / 2];
  }
  const pad = span * fraction;
  return [lo - pad, hi + pad];
}
