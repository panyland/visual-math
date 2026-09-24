/**
 * Convolution of two pulse shapes on a fine grid, and the n-fold convolution
 * of a density with itself.
 *
 * A shape is sampled at the midpoints of cells of width dt, so a box is
 * sampled with exactly its area. The discrete convolution of two such sample
 * runs, times dt, is then (f * g) at the cell corners: box * box comes out as
 * the exact triangle at every grid point, and anything smooth is right to
 * O(dt²).
 */

import { convolveFFT, magnitudeSpectrum, nextPow2 } from '../../core/math/signal';
import type { Shape } from '../signals/shapes';

/** Values on the grid t0, t0 + dt, …, t0 + (n − 1)·dt; zero outside it. */
export interface Curve {
  t0: number;
  dt: number;
  values: Float64Array;
}

/** A shape's midpoint samples on cells of width dt, starting at its support's left end. */
export function sampleShape(shape: Shape, dt: number): { a: number; values: Float64Array } {
  const [a, b] = shape.support;
  const n = Math.max(1, Math.ceil((b - a) / dt - 1e-9));
  const values = new Float64Array(n);
  for (let i = 0; i < n; i++) values[i] = shape.f(a + (i + 0.5) * dt);
  return { a, values };
}

/**
 * (f * g)(t) = ∫ f(τ)·g(t − τ) dτ on the grid from a_f + a_g to b_f + b_g.
 *
 * Cell i of f and cell j of g overlap in the product over the stretch of t
 * around a_f + a_g + (i + j + 1)·dt, which is where their product lands. The
 * two ends, where the supports only just touch, are zero and are included so
 * the curve starts and ends on the axis.
 */
export function convolveShapes(f: Shape, g: Shape, dt: number): Curve {
  const sf = sampleShape(f, dt);
  const sg = sampleShape(g, dt);
  const inner = convolveFFT(sf.values, sg.values, dt);
  const values = new Float64Array(inner.length + 2);
  values.set(inner, 1);
  return { t0: sf.a + sg.a, dt, values };
}

/** Linear interpolation between grid values; zero outside the grid. */
export function valueAt(c: Curve, t: number): number {
  const u = (t - c.t0) / c.dt;
  const n = c.values.length;
  if (!(u >= 0) || u > n - 1) return 0;
  const i = Math.min(n - 2, Math.floor(u));
  if (i < 0) return c.values[0];
  const s = u - i;
  return c.values[i] * (1 - s) + c.values[i + 1] * s;
}

/** ∫ of the curve, by the trapezium rule on its grid (exact for its linear interpolant). */
export function curveArea(c: Curve): number {
  let s = 0;
  const v = c.values;
  for (let i = 0; i < v.length; i++) s += v[i];
  if (v.length) s -= 0.5 * (v[0] + v[v.length - 1]);
  return s * c.dt;
}

/** A shape's area, from the same midpoint samples the convolution uses. */
export function shapeArea(shape: Shape, dt: number): number {
  const { values } = sampleShape(shape, dt);
  let s = 0;
  for (const v of values) s += v;
  return s * dt;
}

/** A curve as a shape, so a result can be slid across something else in turn. */
export function curveShape(c: Curve, id: string, label: string, visibleEnd?: number): Shape {
  const end = c.t0 + (c.values.length - 1) * c.dt;
  return { id, label, support: [c.t0, end], visibleEnd: visibleEnd ?? end, f: (t) => valueAt(c, t) };
}

/**
 * The density of X₁ + … + X_k for k independent copies of X with density
 * `d`: d convolved with itself k − 1 times. k = 1 is d itself.
 */
export function sumDensity(d: Shape, k: number, dt: number): Shape {
  let s: Shape = d;
  for (let i = 2; i <= k; i++) {
    const c = convolveShapes(s, d, dt);
    s = curveShape(c, `${d.id}^${i}`, `sum of ${i}`);
  }
  return s;
}

/**
 * |F(ν)| on ν ∈ [0, νmax] for a shape sampled with step dt, from the FFT of
 * its samples zero-padded to at least `minSize` points for a fine ν grid.
 */
export function shapeSpectrum(values: ArrayLike<number>, dt: number, nuMax: number, minSize = 16384) {
  const size = nextPow2(Math.max(minSize, 2 * values.length));
  const { freqs, mags } = magnitudeSpectrum(values, dt, size);
  let n = freqs.length;
  while (n > 2 && freqs[n - 2] > nuMax) n--;
  return { freqs: Array.from(freqs.subarray(0, n)), mags: Array.from(mags.subarray(0, n)), size };
}

/** Grid step for a pair: fine, but capped at about 8000 cells across the combined span. */
export function gridStep(f: Shape, g: Shape): number {
  const span = f.support[1] - f.support[0] + (g.support[1] - g.support[0]);
  return Math.max(0.005, span / 8000);
}
