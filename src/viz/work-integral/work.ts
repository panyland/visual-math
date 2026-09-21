/**
 * The arithmetic behind the work picture: the integrand F(r(t))·r′(t), the
 * unit tangent, the walked path split where the integrand changes sign, and
 * the background quiver. Pure, no React, no renderer.
 */

import type { Curve, Point } from '../calculus/curves';
import type { Field } from '../calculus/fields';

/** F(r(t))·r′(t), the integrand of work. Its integral over [a, b] is W. */
export const workIntegrand = (field: Field, curve: Curve) => (t: number) => {
  const [x, y] = curve.r(t);
  const [P, Q] = field.F(x, y);
  const [dx, dy] = curve.dr(t);
  return P * dx + Q * dy;
};

/**
 * T(t) = r′(t) / |r′(t)|, the direction of travel.
 *
 * Where the point stops (a cycloid's cusps) r′ is zero and T is its limit,
 * read just inside [a, b], where the point is moving again.
 */
export function unitTangent(curve: Curve, t: number): Point {
  let [dx, dy] = curve.dr(t);
  let len = Math.hypot(dx, dy);
  if (len < 1e-9) {
    const [a, b] = curve.range;
    const eps = 1e-6 * (b - a);
    [dx, dy] = curve.dr(t + eps <= b ? t + eps : t - eps);
    len = Math.hypot(dx, dy);
    if (len === 0) return [0, 0];
  }
  return [dx / len, dy / len];
}

/** A stretch of path where the integrand keeps one sign: 1 helps, −1 fights, 0 does nothing. */
export interface SignedRun {
  xs: number[];
  ys: number[];
  sign: 1 | 0 | -1;
}

/**
 * The path from `from` to `to` in stretches of one sign of g, for colouring.
 *
 * A zero of g between two samples is located by linear interpolation in t and
 * becomes the shared end of both stretches, so the colours meet on the curve.
 * |g| below `zero` counts as 0: a field exactly at right angles to the path.
 */
export function signedRuns(
  curve: Curve,
  g: (t: number) => number,
  from: number,
  to: number,
  n: number,
  zero = 1e-9,
): SignedRun[] {
  const steps = Math.max(1, Math.round(n));
  const sgn = (v: number): 1 | 0 | -1 => (v > zero ? 1 : v < -zero ? -1 : 0);
  // Samples in t with the sign of g at each; a crossing between two samples is added with sign 0.
  const ts: number[] = [from];
  const signs: (1 | 0 | -1)[] = [];
  let gPrev = g(from);
  signs.push(sgn(gPrev));
  for (let i = 1; i <= steps; i++) {
    const t = i === steps ? to : from + ((to - from) * i) / steps;
    const gt = g(t);
    const s = sgn(gt);
    const sPrev = signs[signs.length - 1];
    if (sPrev !== 0 && s !== 0 && sPrev !== s) {
      const tPrev = ts[ts.length - 1];
      ts.push(tPrev + (gPrev / (gPrev - gt)) * (t - tPrev));
      signs.push(0);
    }
    ts.push(t);
    signs.push(s);
    gPrev = gt;
  }
  const points = ts.map((t) => curve.r(t));
  const runs: SignedRun[] = [];
  for (let i = 1; i < ts.length; i++) {
    // A step touching a zero takes the sign of its other end: only a step that is 0 at both ends does nothing.
    const sign = signs[i] || signs[i - 1];
    let run = runs[runs.length - 1];
    if (!run || run.sign !== sign) {
      run = { xs: [points[i - 1][0]], ys: [points[i - 1][1]], sign };
      runs.push(run);
    }
    run.xs.push(points[i][0]);
    run.ys.push(points[i][1]);
  }
  return runs.filter((r) => r.xs.length > 1);
}

export interface Arrow2 {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * F on a square grid of the given spacing over `extent`, each arrow centred on
 * its grid point. One scale for every arrow, set so the strongest inside
 * `fit` nearly fills its cell: an arrow half as long is a push half as strong.
 */
export function quiver(
  field: Field,
  extent: { x: [number, number]; y: [number, number] },
  fit: { x: [number, number]; y: [number, number] },
  spacing: number,
): Arrow2[] {
  const centres: Point[] = [];
  const start = (lo: number) => Math.ceil(lo / spacing) * spacing;
  for (let y = start(extent.y[0]); y <= extent.y[1] + 1e-9; y += spacing) {
    for (let x = start(extent.x[0]); x <= extent.x[1] + 1e-9; x += spacing) centres.push([x, y]);
  }
  const values = centres.map(([x, y]) => field.F(x, y));
  let strongest = 0;
  centres.forEach(([x, y], k) => {
    if (x < fit.x[0] || x > fit.x[1] || y < fit.y[0] || y > fit.y[1]) return;
    strongest = Math.max(strongest, Math.hypot(values[k][0], values[k][1]));
  });
  if (!(strongest > 0)) return [];
  const half = (0.42 * spacing) / strongest;
  return centres.map(([x, y], k) => {
    const [p, q] = values[k];
    return { x1: x - half * p, y1: y - half * q, x2: x + half * p, y2: y + half * q };
  });
}

/**
 * The largest of 1, 1/2, 1/4, … that keeps a vector of length `longest` within
 * `room`, as the power k in 1/2ᵏ.
 */
export function halvings(longest: number, room: number): number {
  let k = 0;
  while (k < 6 && longest / 2 ** k > room) k++;
  return k;
}
