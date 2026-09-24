/**
 * The Fourier module's arithmetic: sample the window, and rebuild the signal
 * from its strongest responses.
 */

import { seriesCoefficients } from '../../core/math/fourier';

/** Samples of x at t = i·W/n, i = 0..n−1: the grid `probe` and the DFT both use. */
export function sampleWindow(x: (t: number) => number, window: number, n: number): Float64Array {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = x((window * i) / n);
  return out;
}

export interface Harmonic {
  /** Whole cycles per window; the frequency is k/W. */
  k: number;
  a: number;
  b: number;
  amplitude: number;
}

export interface PartialSum {
  mean: number;
  /** The harmonics used, strongest first. */
  terms: Harmonic[];
  at: (t: number) => number;
}

/**
 * x rebuilt from its mean and the `count` harmonics with the largest response
 * √(a² + b²), searched up to `maxHarmonic` cycles per window:
 *
 *   x_N(t) = mean + Σ a_k cos(2πkt/W) + b_k sin(2πkt/W)
 *
 * With the harmonics taken strongest first, this is the best approximation
 * with that many terms in the least-squares sense, because the sinusoids are
 * orthogonal over the window. It is evaluated as a continuous function, so a
 * jump's Gibbs overshoot appears at its true height.
 */
export function partialSum(samples: ArrayLike<number>, window: number, count: number, maxHarmonic = 200): PartialSum {
  const c = seriesCoefficients(Array.from(samples), window, maxHarmonic);
  const all: Harmonic[] = c.a.map((a, i) => ({ k: i + 1, a, b: c.b[i], amplitude: Math.hypot(a, c.b[i]) }));
  const terms = all
    .filter((h) => h.amplitude > 1e-9)
    .sort((p, q) => q.amplitude - p.amplitude || p.k - q.k)
    .slice(0, Math.max(0, count));
  const mean = c.a0 / 2;
  const w = (2 * Math.PI) / window;
  return {
    mean,
    terms,
    at: (t) => {
      let s = mean;
      for (const h of terms) s += h.a * Math.cos(h.k * w * t) + h.b * Math.sin(h.k * w * t);
      return s;
    },
  };
}
