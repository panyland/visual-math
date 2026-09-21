/** Hit testing for draggable marks, in pixel space so the radius is uniform. */

import { type Viewport, toPixelX, toPixelY } from './viewport';

export interface Hit {
  /** Index into the layer's arrays. */
  index: number;
  /** Distance from the cursor in pixels. */
  distance: number;
}

/**
 * Nearest point within `radius` pixels of `(px, py)`, or null.
 * Ties go to the later index, so the point drawn on top is the one grabbed.
 */
export function nearestPoint(
  v: Viewport,
  xs: readonly number[],
  ys: readonly number[],
  px: number,
  py: number,
  radius = 12,
): Hit | null {
  let best: Hit | null = null;
  for (let i = 0; i < xs.length; i++) {
    if (!Number.isFinite(xs[i]) || !Number.isFinite(ys[i])) continue;
    const d = Math.hypot(toPixelX(v, xs[i]) - px, toPixelY(v, ys[i]) - py);
    if (d <= radius && (best === null || d <= best.distance)) best = { index: i, distance: d };
  }
  return best;
}
