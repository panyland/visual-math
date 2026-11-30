/** Hit testing for draggable marks, in pixel space so the radius is uniform. */

import type { Layer } from './layers';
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

/**
 * Indices of the layers a reader can grab, in drawing order.
 *
 * A drag is remembered as a position in this list rather than as a layer
 * index. Modules add and drop ordinary layers as their state changes (one
 * coloured run per sign of an integrand, an optional curve), and a raw index
 * taken at the start of a drag can then point at a different layer halfway
 * through it. The handles themselves stay put, so their order does too.
 */
export function handleLayers(layers: readonly Layer[]): number[] {
  const out: number[] = [];
  layers.forEach((l, i) => {
    if ((l.kind === 'points' || l.kind === 'arrow') && l.draggable && l.onDrag) out.push(i);
  });
  return out;
}
