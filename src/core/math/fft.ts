/**
 * Discrete Fourier transform.
 *
 * Radix-2 Cooley-Tukey when the length is a power of two, and a direct O(n²)
 * transform otherwise. At the sizes an on-screen visualization uses (a few
 * thousand samples at most) the direct path is still comfortably interactive,
 * and keeping it means no zero padding quietly distorts a spectrum.
 */

export interface ComplexArray {
  re: Float64Array;
  im: Float64Array;
}

export function complexArray(n: number): ComplexArray {
  return { re: new Float64Array(n), im: new Float64Array(n) };
}

export function fromReal(xs: readonly number[] | Float64Array): ComplexArray {
  const n = xs.length;
  const out = complexArray(n);
  for (let i = 0; i < n; i++) out.re[i] = xs[i];
  return out;
}

function isPowerOfTwo(n: number): boolean {
  return n > 0 && (n & (n - 1)) === 0;
}

/** Reverse the low `bits` bits of `i`. */
function reverseBits(i: number, bits: number): number {
  let r = 0;
  for (let b = 0; b < bits; b++) {
    r = (r << 1) | ((i >>> b) & 1);
  }
  return r;
}

/**
 * In-place iterative radix-2 FFT. `sign` is -1 for the forward transform and
 * +1 for the inverse; the caller handles the 1/n scaling.
 */
function fftRadix2(a: ComplexArray, sign: number): void {
  const n = a.re.length;
  const bits = Math.log2(n);

  // Decimation in time: permute into bit-reversed order first.
  for (let i = 0; i < n; i++) {
    const j = reverseBits(i, bits);
    if (j > i) {
      const tr = a.re[i];
      a.re[i] = a.re[j];
      a.re[j] = tr;
      const ti = a.im[i];
      a.im[i] = a.im[j];
      a.im[j] = ti;
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const ang = (sign * 2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      // Recompute the twiddle from scratch per block rather than accumulating
      // across the whole array, which keeps rounding error from drifting.
      let cr = 1;
      let ci = 0;
      const half = len >> 1;
      for (let k = 0; k < half; k++) {
        const ur = a.re[i + k];
        const ui = a.im[i + k];
        const vr = a.re[i + k + half] * cr - a.im[i + k + half] * ci;
        const vi = a.re[i + k + half] * ci + a.im[i + k + half] * cr;
        a.re[i + k] = ur + vr;
        a.im[i + k] = ui + vi;
        a.re[i + k + half] = ur - vr;
        a.im[i + k + half] = ui - vi;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

/** Direct transform, used when the length is not a power of two. */
function dftDirect(a: ComplexArray, sign: number): ComplexArray {
  const n = a.re.length;
  const out = complexArray(n);
  for (let k = 0; k < n; k++) {
    let sr = 0;
    let si = 0;
    for (let t = 0; t < n; t++) {
      const ang = (sign * 2 * Math.PI * k * t) / n;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      sr += a.re[t] * c - a.im[t] * s;
      si += a.re[t] * s + a.im[t] * c;
    }
    out.re[k] = sr;
    out.im[k] = si;
  }
  return out;
}

/** Forward DFT: `X[k] = Σ x[t] exp(-2πi k t / n)`. Does not modify the input. */
export function fft(input: ComplexArray): ComplexArray {
  const n = input.re.length;
  if (n === 0) return complexArray(0);
  if (!isPowerOfTwo(n)) return dftDirect(input, -1);
  const a: ComplexArray = { re: input.re.slice(), im: input.im.slice() };
  fftRadix2(a, -1);
  return a;
}

/** Inverse DFT, including the 1/n scaling. Does not modify the input. */
export function ifft(input: ComplexArray): ComplexArray {
  const n = input.re.length;
  if (n === 0) return complexArray(0);
  let a: ComplexArray;
  if (!isPowerOfTwo(n)) {
    a = dftDirect(input, 1);
  } else {
    a = { re: input.re.slice(), im: input.im.slice() };
    fftRadix2(a, 1);
  }
  for (let i = 0; i < n; i++) {
    a.re[i] /= n;
    a.im[i] /= n;
  }
  return a;
}

export function magnitude(a: ComplexArray): Float64Array {
  const n = a.re.length;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.hypot(a.re[i], a.im[i]);
  return out;
}

export function phase(a: ComplexArray): Float64Array {
  const n = a.re.length;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.atan2(a.im[i], a.re[i]);
  return out;
}

/**
 * Frequencies for each bin of an `n`-point transform, in cycles per unit time,
 * given the sample spacing `dt`. Matches `numpy.fft.fftfreq`: the second half
 * of the array holds the negative frequencies.
 */
export function fftFreq(n: number, dt: number): Float64Array {
  const out = new Float64Array(n);
  const half = Math.floor((n - 1) / 2) + 1;
  for (let i = 0; i < half; i++) out[i] = i / (n * dt);
  for (let i = half; i < n; i++) out[i] = (i - n) / (n * dt);
  return out;
}

/**
 * One-sided amplitude spectrum of a real signal: bins 0 to n/2, with the
 * interior bins doubled so that a sinusoid of amplitude A reads as A.
 */
export function amplitudeSpectrum(
  samples: readonly number[] | Float64Array,
  dt: number,
): { freqs: Float64Array; amps: Float64Array } {
  const n = samples.length;
  const spec = fft(fromReal(samples));
  const mag = magnitude(spec);
  const half = Math.floor(n / 2) + 1;
  const freqs = new Float64Array(half);
  const amps = new Float64Array(half);
  for (let k = 0; k < half; k++) {
    freqs[k] = k / (n * dt);
    const isEdge = k === 0 || (n % 2 === 0 && k === n / 2);
    amps[k] = (mag[k] / n) * (isEdge ? 1 : 2);
  }
  return { freqs, amps };
}
