/**
 * Signal processing numerics: aliasing, convolution, and probing a signal with
 * a sinusoid.
 *
 * Pure functions over plain arrays, with no DOM. The three Signals & Systems
 * modules draw from here; `fft.ts` and `fourier.ts` supply the transforms.
 */

import { complexArray, fft, ifft } from './fft';

// ---------------------------------------------------------------------------
// Sampling and aliasing
// ---------------------------------------------------------------------------

/**
 * The signed principal alias of frequency f under sampling rate fs:
 * f − fs·round(f/fs), which lies in [−fs/2, fs/2].
 *
 * Sampling cannot tell f from f + k·fs for any whole k, nor from −f (a real
 * sinusoid is its own mirror), so every frequency lands on one of these in the
 * band. The sign records whether the band was reached by a fold: negative
 * means the image came in mirrored, and the phase of the tone flips.
 */
export function signedAlias(f: number, fs: number): number {
  return f - fs * Math.round(f / fs);
}

/** |f − fs·round(f/fs)|: the frequency the samples appear to have. */
export function apparentFrequency(f: number, fs: number): number {
  return Math.abs(signedAlias(f, fs));
}

/**
 * Every non-negative frequency up to `maxF` whose samples at rate fs are
 * identical to those of a tone at f: the set { |k·fs ± f| }, sorted and
 * without repeats. f itself and its apparent frequency are both in it.
 */
export function imageFrequencies(f: number, fs: number, maxF: number): number[] {
  const out: number[] = [];
  const kMax = Math.ceil((maxF + Math.abs(f)) / fs) + 1;
  for (let k = -kMax; k <= kMax; k++) {
    for (const v of [k * fs + f, k * fs - f]) {
      if (v < -1e-12 || v > maxF + 1e-12) continue;
      const x = Math.abs(v);
      if (!out.some((y) => Math.abs(y - x) < 1e-9)) out.push(x);
    }
  }
  return out.sort((a, b) => a - b);
}

/** A sinusoid A·cos(2πft + φ). */
export interface Tone {
  amplitude: number;
  frequency: number;
  phase: number;
}

export const toneAt = (tone: Tone, t: number) =>
  tone.amplitude * Math.cos(2 * Math.PI * tone.frequency * t + tone.phase);

/** sin(πx)/(πx), with sinc(0) = 1. The ideal low-pass interpolation kernel. */
export function sinc(x: number): number {
  if (Math.abs(x) < 1e-12) return 1;
  const px = Math.PI * x;
  return Math.sin(px) / px;
}

/**
 * Whittaker–Shannon interpolation: Σ x[k]·sinc(fs·(t − k/fs)) over the samples
 * given, which were taken at t = (k0 + i)/fs.
 *
 * With every sample from −∞ to ∞ this is the unique signal band-limited to
 * [0, fs/2) through them. Over a finite run of samples it is truncated, and
 * converges to that signal only slowly, as 1/(number of samples).
 */
export function sincInterpolate(samples: readonly number[], k0: number, fs: number, t: number): number {
  let acc = 0;
  for (let i = 0; i < samples.length; i++) acc += samples[i] * sinc(fs * t - (k0 + i));
  return acc;
}

/**
 * What ideal reconstruction from samples at rate fs returns for one tone: the
 * lowest-frequency sinusoid through the samples, at the apparent frequency.
 *
 * The samples of A·cos(2πft + φ) at t = k/fs equal those of
 * A·cos(2π·fa·t + φ) with fa the signed alias, because the two frequencies
 * differ by a whole multiple of fs. A negative fa is the same as the positive
 * one with the phase negated. On the edge |fa| = fs/2 the samples are
 * A·cos φ·(−1)^k and only the cosine part survives: the sine part is sampled at
 * its zeros and is lost entirely.
 */
export function reconstructedTone(tone: Tone, fs: number): Tone {
  const fa = signedAlias(tone.frequency, fs);
  if (Math.abs(Math.abs(fa) - fs / 2) < 1e-9 * Math.max(1, fs)) {
    return { amplitude: tone.amplitude * Math.cos(tone.phase), frequency: fs / 2, phase: 0 };
  }
  return fa >= 0
    ? { amplitude: tone.amplitude, frequency: fa, phase: tone.phase }
    : { amplitude: tone.amplitude, frequency: -fa, phase: -tone.phase };
}

// ---------------------------------------------------------------------------
// Convolution
// ---------------------------------------------------------------------------

/**
 * Linear convolution of two sampled signals, (a * b)[n] = dt·Σₖ a[k]·b[n − k],
 * of length a.length + b.length − 1.
 *
 * If a starts at time ta and b at tb, sample n of the result is at
 * ta + tb + n·dt. Multiplying by dt makes this a Riemann sum for the
 * continuous ∫ a(τ)·b(t − τ) dτ rather than a sum of products.
 */
export function convolveDirect(a: ArrayLike<number>, b: ArrayLike<number>, dt = 1): Float64Array {
  const n = a.length + b.length - 1;
  const out = new Float64Array(Math.max(0, n));
  for (let i = 0; i < a.length; i++) {
    const ai = a[i];
    if (ai === 0) continue;
    for (let j = 0; j < b.length; j++) out[i + j] += ai * b[j];
  }
  if (dt !== 1) for (let i = 0; i < n; i++) out[i] *= dt;
  return out;
}

/** The smallest power of two ≥ n. */
export function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

/**
 * The same linear convolution by the convolution theorem: zero-pad both to a
 * power of two at least a.length + b.length − 1 long, so the circular
 * convolution the DFT computes has no wrap-around, multiply the spectra, and
 * transform back.
 */
export function convolveFFT(a: ArrayLike<number>, b: ArrayLike<number>, dt = 1): Float64Array {
  const n = a.length + b.length - 1;
  if (n <= 0) return new Float64Array(0);
  const size = nextPow2(n);
  const A = complexArray(size);
  const B = complexArray(size);
  for (let i = 0; i < a.length; i++) A.re[i] = a[i];
  for (let i = 0; i < b.length; i++) B.re[i] = b[i];
  const FA = fft(A);
  const FB = fft(B);
  const P = complexArray(size);
  for (let k = 0; k < size; k++) {
    P.re[k] = FA.re[k] * FB.re[k] - FA.im[k] * FB.im[k];
    P.im[k] = FA.re[k] * FB.im[k] + FA.im[k] * FB.re[k];
  }
  const p = ifft(P);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = p.re[i] * dt;
  return out;
}

/**
 * |F(ν)| for ν = k/(size·dt), k = 0..size/2, of a sampled signal: the
 * continuous Fourier transform ∫ f(t)e^(−2πiνt) dt approximated as
 * dt·DFT(f), zero-padded to `size` so the spectrum is finely sampled.
 *
 * Only the magnitude is returned. Where the signal starts in time only turns
 * its phase, so the magnitude does not depend on it.
 */
export function magnitudeSpectrum(
  xs: ArrayLike<number>,
  dt: number,
  size: number,
): { freqs: Float64Array; mags: Float64Array } {
  const a = complexArray(size);
  for (let i = 0; i < Math.min(xs.length, size); i++) a.re[i] = xs[i];
  const X = fft(a);
  const half = size / 2 + 1;
  const freqs = new Float64Array(half);
  const mags = new Float64Array(half);
  for (let k = 0; k < half; k++) {
    freqs[k] = k / (size * dt);
    mags[k] = dt * Math.hypot(X.re[k], X.im[k]);
  }
  return { freqs, mags };
}

/** ∫ of a sampled signal by the trapezium rule. */
export function trapezoid(xs: ArrayLike<number>, dt: number): number {
  let s = 0;
  for (let i = 0; i < xs.length; i++) s += xs[i];
  if (xs.length > 0) s -= 0.5 * (xs[0] + xs[xs.length - 1]);
  return s * dt;
}

// ---------------------------------------------------------------------------
// Probing with a sinusoid
// ---------------------------------------------------------------------------

/**
 * The correlation of a signal with a cosine and a sine probe at frequency ω:
 *
 *   a(ω) = (2/W)·∫₀^W x(t)·cos(2πωt − φ) dt
 *   b(ω) = (2/W)·∫₀^W x(t)·sin(2πωt − φ) dt
 *
 * from `xs`, n samples of x at t = i·W/n over one window [0, W). For a periodic
 * x whose period divides W this rule is exact for every trigonometric
 * polynomial of degree below n, which is why at a whole number of cycles per
 * window a and b are the Fourier series coefficients, and 2|X[k]|/n from the
 * DFT is √(a² + b²).
 *
 * The factor 2/W makes a tone A·cos(2πkt/W) read A at ω = k. At ω = 0 it
 * reads twice the mean, since the constant term has no partner to share with.
 */
export function probe(xs: ArrayLike<number>, window: number, omega: number, phi = 0): { a: number; b: number } {
  const n = xs.length;
  let a = 0;
  let b = 0;
  const w = (2 * Math.PI * omega * window) / n;
  for (let i = 0; i < n; i++) {
    const ang = w * i - phi;
    a += xs[i] * Math.cos(ang);
    b += xs[i] * Math.sin(ang);
  }
  return { a: (2 * a) / n, b: (2 * b) / n };
}

/**
 * The response curve: √(a² + b²) at each ω in `omegas`. Independent of the
 * probe's phase φ, because shifting φ only rotates the vector (a, b).
 */
export function responseCurve(xs: ArrayLike<number>, window: number, omegas: readonly number[]): Float64Array {
  const out = new Float64Array(omegas.length);
  for (let j = 0; j < omegas.length; j++) {
    const { a, b } = probe(xs, window, omegas[j]);
    out[j] = Math.hypot(a, b);
  }
  return out;
}

/**
 * The running probe: a(t) and b(t) with the integrals taken only up to each
 * sample time, so the vector (a, b) can be watched growing as t runs across
 * the window. Entry i is the sum over samples 0..i−1, so entry n is the total.
 */
export function runningProbe(
  xs: ArrayLike<number>,
  window: number,
  omega: number,
  phi = 0,
): { a: Float64Array; b: Float64Array } {
  const n = xs.length;
  const a = new Float64Array(n + 1);
  const b = new Float64Array(n + 1);
  const w = (2 * Math.PI * omega * window) / n;
  for (let i = 0; i < n; i++) {
    const ang = w * i - phi;
    a[i + 1] = a[i] + (2 * xs[i] * Math.cos(ang)) / n;
    b[i + 1] = b[i] + (2 * xs[i] * Math.sin(ang)) / n;
  }
  return { a, b };
}
