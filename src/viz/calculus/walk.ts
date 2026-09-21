/**
 * Walking a curve with t: running integrals, and changes of parameter.
 *
 * Every calculus module here has the same shape. A point moves along a curve
 * as t runs from a to b, some quantity g(t) is read off at the point, and the
 * integral ∫ₐᵗ g(τ) dτ fills in as it goes. This file holds the parts of that
 * which are pure arithmetic.
 *
 * Totals use the adaptive rule in `core/math/quadrature.ts`, so the number
 * printed as "the integral" is right to many more digits than are shown. The
 * sampled running integral is for drawing, where the samples already exist.
 */

import { integrate } from '../../core/math/quadrature';
import type { Curve } from './curves';

export interface RunningIntegral {
  /** n + 1 equally spaced values of t, from a to b. */
  ts: number[];
  /** g at each t. */
  values: number[];
  /** ∫ₐ^{ts[i]} g(τ) dτ at each t; cumulative[0] is 0. */
  cumulative: number[];
}

/**
 * g sampled on n equal steps of [a, b], with its integral from a up to each sample.
 *
 * Each step is integrated with the cubic through the four nearest samples, one
 * sided at the two ends, which is fourth order and needs no evaluations off the
 * grid. The trapezium rule would be second order, and its error would be the
 * visible gap between the running value at t = b and the total beside it.
 */
export function runningIntegral(g: (t: number) => number, a: number, b: number, n = 400): RunningIntegral {
  const steps = Math.max(3, Math.round(n));
  const h = (b - a) / steps;
  const ts: number[] = [];
  const values: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i === steps ? b : a + i * h;
    ts.push(t);
    values.push(g(t));
  }
  const f = values;
  const cumulative = [0];
  for (let i = 0; i < steps; i++) {
    let piece: number;
    if (i === 0) piece = (9 * f[0] + 19 * f[1] - 5 * f[2] + f[3]) / 24;
    else if (i === steps - 1) piece = (f[i - 2] - 5 * f[i - 1] + 19 * f[i] + 9 * f[i + 1]) / 24;
    else piece = (-f[i - 1] + 13 * f[i] + 13 * f[i + 1] - f[i + 2]) / 24;
    cumulative.push(cumulative[i] + piece * h);
  }
  return { ts, values, cumulative };
}

/** ∫ₐᵇ g(t) dt by adaptive Gauss–Kronrod. Reversed limits give the negated integral. */
export function total(g: (t: number) => number, a: number, b: number): number {
  return integrate(g, a, b, 1e-10);
}

/** |r′(t)|, the speed: the integrand of arc length. */
export const speed = (curve: Curve) => (t: number) => {
  const [dx, dy] = curve.dr(t);
  return Math.hypot(dx, dy);
};

/** The parameter value a fraction `progress` of the way from a to b. */
export const tAt = (range: [number, number], progress: number) => range[0] + progress * (range[1] - range[0]);

/** Inverse of `tAt`: how far through [a, b] the value t is, clamped to [0, 1]. */
export const progressAt = (range: [number, number], t: number) =>
  Math.min(1, Math.max(0, (t - range[0]) / (range[1] - range[0])));

/**
 * The ways `reparametrise` can re-time a walk. Each is a map w of [0, 1] onto
 * itself with w(0) = 0 and w(1) = 1, increasing, so the path is the same and
 * is traced once in the same direction.
 *
 * - `slow-start`: w(v) = v². Starts from rest and ends at twice the speed.
 * - `slow-ends`: w(v) = 3v² − 2v³. Starts and ends at rest, fastest halfway.
 */
export type Retiming = 'slow-start' | 'slow-ends';

const WARPS: Record<Retiming, { w: (v: number) => number; dw: (v: number) => number; ddw: (v: number) => number }> = {
  'slow-start': { w: (v) => v * v, dw: (v) => 2 * v, ddw: () => 2 },
  'slow-ends': { w: (v) => v * v * (3 - 2 * v), dw: (v) => 6 * v * (1 - v), ddw: (v) => 6 - 12 * v },
};

/**
 * The same path walked at a different speed: ρ(t) = r(φ(t)) on the same [a, b],
 * with φ(t) = a + (b − a)·w((t − a)/(b − a)).
 *
 * The chain rule gives ρ′ = r′(φ)·φ′ and ρ″ = r″(φ)·φ′² + r′(φ)·φ″. Arc length
 * is unchanged, because |ρ′(t)| dt = |r′(φ)| dφ: this is the change of variable
 * the length integral is invariant under.
 */
export function reparametrise(curve: Curve, kind: Retiming): Curve {
  const [a, b] = curve.range;
  const span = b - a;
  const { w, dw, ddw } = WARPS[kind];
  const phi = (t: number) => a + span * w((t - a) / span);
  return {
    range: curve.range,
    closed: curve.closed,
    r: (t) => curve.r(phi(t)),
    dr: (t) => {
      const s = dw((t - a) / span);
      const [dx, dy] = curve.dr(phi(t));
      return [dx * s, dy * s];
    },
    ddr: (t) => {
      const v = (t - a) / span;
      const s = dw(v);
      const s2 = ddw(v) / span;
      const u = phi(t);
      const [dx, dy] = curve.dr(u);
      const [ddx, ddy] = curve.ddr(u);
      return [ddx * s * s + dx * s2, ddy * s * s + dy * s2];
    },
  };
}

/** The same path walked backwards: ρ(t) = r(a + b − t), so ρ′ = −r′ and ρ″ = r″. */
export function reversed(curve: Curve): Curve {
  const [a, b] = curve.range;
  const back = (t: number) => a + b - t;
  return {
    range: curve.range,
    closed: curve.closed,
    r: (t) => curve.r(back(t)),
    dr: (t) => {
      const [dx, dy] = curve.dr(back(t));
      return [-dx, -dy];
    },
    ddr: (t) => curve.ddr(back(t)),
  };
}
