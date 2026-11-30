/**
 * The descent methods, run for real on an exact field.
 *
 * - Gradient descent: x ← x − α∇f. Each step is straight downhill, square to
 *   the contour, with the same α in every direction. On a quadratic each
 *   eigen-direction shrinks by (1 − αλ) per step, so it is stable only while
 *   α < 2/λmax, and the flat directions crawl at rate 1 − αλmin. That gap is
 *   the zigzag.
 * - Momentum (heavy ball): v ← βv − α∇f, x ← x + v. Velocity carries over
 *   between steps, so the zigzag across a valley cancels and the drift along
 *   it builds up.
 */

import type { Field2, Vec2 } from '../../core/math/field2';

export type Method = 'gd' | 'momentum';

export interface RunOptions {
  alpha: number;
  beta: number;
  maxIter: number;
  /** A run that gets further than this from the origin has diverged. */
  escape: number;
}

export type Status = 'converged' | 'diverged' | 'running';

export interface Run {
  xs: Vec2[];
  status: Status;
  /** Index of the first iterate with a vanishing gradient, if any. */
  convergedAt: number | null;
}

/** Below this gradient length an iterate counts as converged. */
export const GRAD_TOL = 1e-9;

export function run(field: Field2, x0: Vec2, method: Method, o: RunOptions): Run {
  const xs: Vec2[] = [x0];
  let x = x0;
  let vel: Vec2 = [0, 0];
  for (let k = 0; k < o.maxIter; k++) {
    const g = field.grad(x[0], x[1]);
    if (Math.hypot(g[0], g[1]) < GRAD_TOL) return { xs, status: 'converged', convergedAt: k };
    let next: Vec2;
    if (method === 'momentum') {
      vel = [o.beta * vel[0] - o.alpha * g[0], o.beta * vel[1] - o.alpha * g[1]];
      next = [x[0] + vel[0], x[1] + vel[1]];
    } else {
      next = [x[0] - o.alpha * g[0], x[1] - o.alpha * g[1]];
    }
    if (!Number.isFinite(next[0]) || !Number.isFinite(next[1]) || Math.hypot(next[0], next[1]) > o.escape) {
      return { xs, status: 'diverged', convergedAt: null };
    }
    xs.push(next);
    x = next;
  }
  const g = field.grad(x[0], x[1]);
  if (Math.hypot(g[0], g[1]) < GRAD_TOL) return { xs, status: 'converged', convergedAt: xs.length - 1 };
  return { xs, status: 'running', convergedAt: null };
}

/**
 * How much the error along one eigen-direction of curvature λ shrinks per
 * step near the minimum. Gradient descent: |1 − αλ|. Momentum: the larger
 * root in size of z² − (1 + β − αλ)z + β = 0, the characteristic equation of
 * its two-term recursion; once the roots turn complex it is √β, whatever λ is.
 * Below 1 converges, above 1 diverges.
 */
export function rate(method: Method, alpha: number, beta: number, l: number): number {
  if (method === 'gd') return Math.abs(1 - alpha * l);
  const b = 1 + beta - alpha * l;
  const disc = b * b - 4 * beta;
  if (disc < 0) return Math.sqrt(beta);
  const r = Math.sqrt(disc);
  return Math.max(Math.abs((b + r) / 2), Math.abs((b - r) / 2));
}
