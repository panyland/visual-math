/**
 * Flux across a curve: the pure arithmetic behind the flux module.
 *
 * The normal is the one on the right of the direction of travel,
 * n = (y′, −x′)/|r′|. On a counter-clockwise closed curve that points out of
 * the region, so the flux Φ = ∫ F·n ds is the net outflow. Since
 * ds = |r′(t)| dt, the |r′| cancels and the integrand in t is P·y′ − Q·x′,
 * which is what `fluxIntegrand` returns; nothing here divides by a speed that
 * may be zero at a cusp.
 */

import type { Curve, Point } from '../calculus/curves';
import type { Field } from '../calculus/fields';

/**
 * The unit normal on the right of the direction of travel, (y′, −x′)/|r′|.
 *
 * Where the point stops (a cycloid's cusps) r′ is zero and n is its limit,
 * read just inside [a, b], where the point is moving again.
 */
export function rightNormal(curve: Curve, t: number): Point {
  let [dx, dy] = curve.dr(t);
  let len = Math.hypot(dx, dy);
  if (len < 1e-9) {
    const [a, b] = curve.range;
    const eps = 1e-6 * (b - a);
    [dx, dy] = curve.dr(t + eps <= b ? t + eps : t - eps);
    len = Math.hypot(dx, dy);
    if (len === 0) return [0, 0];
  }
  return [dy / len, -dx / len];
}

/** g(t) = F(r(t))·n(t)·|r′(t)| = P·y′ − Q·x′, whose integral over [a, b] is the flux. */
export const fluxIntegrand = (field: Pick<Field, 'F'>, curve: Curve) => (t: number) => {
  const [x, y] = curve.r(t);
  const [P, Q] = field.F(x, y);
  const [dx, dy] = curve.dr(t);
  return P * dy - Q * dx;
};

export interface Arrow2 {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * The field on a grid over `grid`, each arrow centred on its grid point. One
 * scale for every arrow, set so the strongest on the grid fills most of a
 * cell: an arrow half as long is a flow half as strong. Arrows too short to
 * show a direction are left out rather than drawn as dots. Direction and
 * relative strength are what the quiver shows; true length is left to the
 * arrow at the point.
 */
export function quiver(field: Pick<Field, 'F'>, grid: { x: [number, number]; y: [number, number] }, spacing: number): Arrow2[] {
  const nx = Math.max(1, Math.floor((grid.x[1] - grid.x[0]) / spacing));
  const ny = Math.max(1, Math.floor((grid.y[1] - grid.y[0]) / spacing));
  const x0 = (grid.x[0] + grid.x[1]) / 2 - ((nx - 1) * spacing) / 2;
  const y0 = (grid.y[0] + grid.y[1]) / 2 - ((ny - 1) * spacing) / 2;
  const centres: Point[] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) centres.push([x0 + i * spacing, y0 + j * spacing]);
  const values = centres.map(([x, y]) => field.F(x, y));
  let strongest = 0;
  for (const [p, q] of values) strongest = Math.max(strongest, Math.hypot(p, q));
  if (!(strongest > 0)) return [];
  const longest = 0.8 * spacing;
  const out: Arrow2[] = [];
  centres.forEach(([x, y], k) => {
    const [p, q] = values[k];
    const m = Math.hypot(p, q);
    const len = (longest * m) / strongest;
    if (len < 0.08 * spacing) return;
    const ux = (0.5 * len * p) / m;
    const uy = (0.5 * len * q) / m;
    out.push({ x1: x - ux, y1: y - uy, x2: x + ux, y2: y + uy });
  });
  return out;
}

/** A stretch of the walked path over which g keeps one sign: 1, −1, or 0 where nothing crosses. */
export interface SignRun {
  xs: number[];
  ys: number[];
  sign: 1 | -1 | 0;
}

/**
 * The curve from `from` to `to` cut where g changes sign, each piece ending
 * exactly at the crossing so neighbouring pieces meet. Values within `zero`
 * of 0 count as 0: a field running along the curve, crossing nowhere.
 */
export function signRuns(curve: Curve, g: (t: number) => number, from: number, to: number, n: number, zero: number): SignRun[] {
  const steps = Math.max(2, Math.round(n));
  const signOf = (v: number): 1 | -1 | 0 => (Math.abs(v) <= zero ? 0 : v > 0 ? 1 : -1);
  const runs: SignRun[] = [];
  let prevT = from;
  let prevG = g(from);
  let current: SignRun = { xs: [], ys: [], sign: signOf(prevG) };
  const push = (t: number) => {
    const [x, y] = curve.r(t);
    current.xs.push(x);
    current.ys.push(y);
  };
  push(from);
  for (let i = 1; i <= steps; i++) {
    const t = from + ((to - from) * i) / steps;
    const v = g(t);
    const s = signOf(v);
    if (s !== current.sign) {
      // Cut at the root when g passes straight through zero, else at the step.
      const cut = prevG * v < 0 ? prevT + (prevG / (prevG - v)) * (t - prevT) : t;
      push(cut);
      runs.push(current);
      current = { xs: [], ys: [], sign: s };
      push(cut);
    }
    push(t);
    prevT = t;
    prevG = v;
  }
  runs.push(current);
  return runs;
}
