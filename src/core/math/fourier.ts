/**
 * Real trigonometric Fourier series on a finite interval.
 *
 * Coefficients come from a discrete projection of sampled data, so the same
 * code handles a textbook square wave and a signal the user drew by hand. The
 * partial sum is then evaluated as a continuous function, not just at the
 * sample points — that distinction is what makes Gibbs overshoot visible at
 * its true height instead of being hidden between samples.
 */

export interface SeriesCoefficients {
  /** Constant term. The partial sum uses `a0 / 2`, the usual convention. */
  a0: number;
  /** Cosine coefficients for harmonics 1..k. */
  a: number[];
  /** Sine coefficients for harmonics 1..k. */
  b: number[];
  /** Period the coefficients were computed over. */
  period: number;
}

/**
 * Project `samples`, taken at `n` equally spaced points over one period
 * starting at `t0`, onto harmonics 1..`maxHarmonic`.
 *
 * The trapezoidal rule over a full period reduces to a plain average for a
 * periodic integrand, so the sums below are the exact discrete projection.
 */
export function seriesCoefficients(
  samples: readonly number[] | Float64Array,
  period: number,
  maxHarmonic: number,
  t0 = 0,
): SeriesCoefficients {
  const n = samples.length;
  const w = (2 * Math.PI) / period;
  const a: number[] = [];
  const b: number[] = [];

  let s0 = 0;
  for (let i = 0; i < n; i++) s0 += samples[i];
  const a0 = (2 * s0) / n;

  for (let k = 1; k <= maxHarmonic; k++) {
    let sa = 0;
    let sb = 0;
    for (let i = 0; i < n; i++) {
      const t = t0 + (period * i) / n;
      sa += samples[i] * Math.cos(k * w * t);
      sb += samples[i] * Math.sin(k * w * t);
    }
    a.push((2 * sa) / n);
    b.push((2 * sb) / n);
  }

  return { a0, a, b, period };
}

/** Evaluate the partial sum through harmonic `terms` at time `t`. */
export function evalSeries(c: SeriesCoefficients, t: number, terms: number): number {
  const w = (2 * Math.PI) / c.period;
  const k = Math.min(terms, c.a.length);
  let acc = c.a0 / 2;
  for (let i = 0; i < k; i++) {
    const h = i + 1;
    acc += c.a[i] * Math.cos(h * w * t) + c.b[i] * Math.sin(h * w * t);
  }
  return acc;
}

/** Amplitude `sqrt(a² + b²)` of each harmonic, the usual spectrum plot. */
export function harmonicAmplitudes(c: SeriesCoefficients): number[] {
  return c.a.map((ak, i) => Math.hypot(ak, c.b[i]));
}

/** Phase of each harmonic. */
export function harmonicPhases(c: SeriesCoefficients): number[] {
  return c.a.map((ak, i) => Math.atan2(-c.b[i], ak));
}

export type WaveformName = 'square' | 'sawtooth' | 'triangle' | 'sine' | 'pulse' | 'halfSine';

/**
 * Unit-amplitude periodic waveforms on period `T`, as continuous functions of
 * `t`. Used both as the signal to analyse and as the ground truth to draw the
 * partial sum against.
 */
export function waveform(name: WaveformName, period: number): (t: number) => number {
  const wrap = (t: number) => {
    const u = (t % period) / period;
    return u < 0 ? u + 1 : u;
  };
  switch (name) {
    case 'square':
      return (t) => (wrap(t) < 0.5 ? 1 : -1);
    case 'sawtooth':
      // Rises from -1 to 1 across the period.
      return (t) => 2 * wrap(t) - 1;
    case 'triangle':
      return (t) => {
        const u = wrap(t);
        return u < 0.5 ? 4 * u - 1 : 3 - 4 * u;
      };
    case 'sine':
      return (t) => Math.sin((2 * Math.PI * t) / period);
    case 'pulse':
      // A narrow rectangular pulse — a wide, slowly decaying spectrum.
      return (t) => (wrap(t) < 0.1 ? 1 : 0);
    case 'halfSine':
      return (t) => {
        const s = Math.sin((2 * Math.PI * t) / period);
        return s > 0 ? s : 0;
      };
  }
}
