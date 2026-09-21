import { describe, expect, it } from 'vitest';
import {
  amplitudeSpectrum,
  complexArray,
  fft,
  fftFreq,
  fromReal,
  ifft,
  magnitude,
} from './fft';
import { linspace } from './grid';

// Reference values from numpy.fft on the same inputs.
const SIG8 = [1.0, 2.0, -1.0, 0.5, 3.0, -2.0, 0.25, 1.5];
const FFT8_RE = [
  5.25, 1.5355339059327378, 4.75, -5.535533905932738, 1.25, -5.535533905932738, 4.75,
  1.5355339059327378,
];
const FFT8_IM = [
  0.0, -0.8713203435596428, 2.0, -3.371320343559643, 0.0, 3.371320343559643, -2.0,
  0.8713203435596428,
];

const SIG6 = [0.0, 1.0, 2.0, -1.0, 0.5, 3.0];
const FFT6_RE = [5.5, 1.75, -4.25, -0.5, -4.25, 1.75];
const FFT6_IM = [
  0.0, 0.4330127018922193, 3.031088913245535, 0.0, -3.031088913245535, -0.4330127018922193,
];
const FFTFREQ6_DT_0P5 = [
  0.0, 0.3333333333333333, 0.6666666666666666, -1.0, -0.6666666666666666, -0.3333333333333333,
];

const close = (a: number, b: number, eps = 1e-10) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe('fft against NumPy', () => {
  it('matches on a power-of-two length', () => {
    const out = fft(fromReal(SIG8));
    FFT8_RE.forEach((v, i) => close(out.re[i], v));
    FFT8_IM.forEach((v, i) => close(out.im[i], v));
  });

  it('matches on a length that is not a power of two', () => {
    const out = fft(fromReal(SIG6));
    FFT6_RE.forEach((v, i) => close(out.re[i], v));
    FFT6_IM.forEach((v, i) => close(out.im[i], v));
  });
});

describe('fftFreq', () => {
  it('matches numpy.fft.fftfreq including the negative half', () => {
    const f = fftFreq(6, 0.5);
    FFTFREQ6_DT_0P5.forEach((v, i) => close(f[i], v));
  });
});

describe('transform invariants', () => {
  it('round-trips through the inverse transform', () => {
    for (const n of [8, 16, 64, 6, 10, 100]) {
      const xs = linspace(0, 1, n).map((t, i) => Math.sin(7 * t) + 0.3 * i);
      const back = ifft(fft(fromReal(xs)));
      xs.forEach((v, i) => close(back.re[i], v, 1e-9));
      back.im.forEach((v) => close(v, 0, 1e-9));
    }
  });

  it('satisfies Parseval: energy is preserved up to the 1/n factor', () => {
    const xs = linspace(0, 1, 64).map((t) => Math.cos(11 * t) - 2 * t * t);
    const timeEnergy = xs.reduce((a, v) => a + v * v, 0);
    const mag = magnitude(fft(fromReal(xs)));
    let freqEnergy = 0;
    for (const m of mag) freqEnergy += m * m;
    close(timeEnergy, freqEnergy / xs.length, 1e-9);
  });

  it('puts a real signal into a conjugate-symmetric spectrum', () => {
    const n = 32;
    const xs = linspace(0, 1, n).map((t) => Math.exp(-t) * Math.sin(9 * t));
    const out = fft(fromReal(xs));
    for (let k = 1; k < n / 2; k++) {
      close(out.re[k], out.re[n - k], 1e-10);
      close(out.im[k], -out.im[n - k], 1e-10);
    }
  });

  it('is linear', () => {
    const n = 16;
    const a = linspace(0, 1, n).map((t) => Math.sin(3 * t));
    const b = linspace(0, 1, n).map((t) => Math.cos(5 * t));
    const fa = fft(fromReal(a));
    const fb = fft(fromReal(b));
    const fSum = fft(fromReal(a.map((v, i) => 2 * v - 3 * b[i])));
    for (let k = 0; k < n; k++) {
      close(fSum.re[k], 2 * fa.re[k] - 3 * fb.re[k], 1e-10);
      close(fSum.im[k], 2 * fa.im[k] - 3 * fb.im[k], 1e-10);
    }
  });

  it('returns an empty result for empty input', () => {
    expect(fft(complexArray(0)).re.length).toBe(0);
    expect(ifft(complexArray(0)).re.length).toBe(0);
  });
});

describe('amplitudeSpectrum', () => {
  it('reads a pure sinusoid at its own amplitude and frequency', () => {
    const n = 256;
    const dt = 1 / 256; // one second of samples
    const freq = 10; // exactly on a bin
    const amp = 2.5;
    const xs = Array.from({ length: n }, (_, i) => amp * Math.sin(2 * Math.PI * freq * i * dt));
    const { freqs, amps } = amplitudeSpectrum(xs, dt);

    let peak = 0;
    for (let k = 1; k < amps.length; k++) if (amps[k] > amps[peak]) peak = k;
    close(freqs[peak], freq, 1e-9);
    close(amps[peak], amp, 1e-9);

    // Everything off the peak should be numerically zero for an on-bin tone.
    for (let k = 0; k < amps.length; k++) {
      if (k !== peak) close(amps[k], 0, 1e-9);
    }
  });

  it('recovers a constant offset in the zero-frequency bin', () => {
    const n = 128;
    const xs = new Array<number>(n).fill(3.25);
    const { amps } = amplitudeSpectrum(xs, 1 / n);
    close(amps[0], 3.25, 1e-10);
    for (let k = 1; k < amps.length; k++) close(amps[k], 0, 1e-10);
  });

  it('smears energy across bins when the tone sits between them', () => {
    // Spectral leakage: 10.5 cycles per window is not a bin centre.
    const n = 256;
    const dt = 1 / 256;
    const xs = Array.from({ length: n }, (_, i) => Math.sin(2 * Math.PI * 10.5 * i * dt));
    const { amps } = amplitudeSpectrum(xs, dt);
    expect(amps[10]).toBeGreaterThan(0.1);
    expect(amps[11]).toBeGreaterThan(0.1);
    // The true amplitude is 1, but no single bin captures it.
    expect(Math.max(...amps)).toBeLessThan(0.95);
  });
});
