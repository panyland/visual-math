import { describe, expect, it } from 'vitest';
import {
  apparentFrequency,
  convolveDirect,
  convolveFFT,
  imageFrequencies,
  magnitudeSpectrum,
  probe,
  reconstructedTone,
  responseCurve,
  runningProbe,
  signedAlias,
  sincInterpolate,
  toneAt,
  trapezoid,
  type Tone,
} from './signal';
import { fft, fromReal } from './fft';

const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe('aliasing', () => {
  it('a 9 Hz tone sampled at 10 Hz appears at 1 Hz', () => {
    close(apparentFrequency(9, 10), 1);
    close(signedAlias(9, 10), -1);
    close(apparentFrequency(11, 10), 1);
    close(apparentFrequency(3, 10), 3);
    close(apparentFrequency(26, 10), 4);
  });

  it('the apparent frequency always lies in the Nyquist band [0, fs/2]', () => {
    for (let f = 0; f <= 30; f += 0.37) {
      for (const fs of [1, 3.3, 10, 17]) {
        const fa = apparentFrequency(f, fs);
        expect(fa).toBeGreaterThanOrEqual(0);
        expect(fa).toBeLessThanOrEqual(fs / 2 + 1e-12);
      }
    }
  });

  it('every image has the same samples as the tone itself', () => {
    const fs = 10;
    const images = imageFrequencies(9, fs, 40);
    expect(images.map((x) => Math.round(x * 1e9) / 1e9)).toEqual([1, 9, 11, 19, 21, 29, 31, 39]);
    for (const g of images) {
      for (let k = -5; k < 30; k++) close(Math.cos((2 * Math.PI * g * k) / fs), Math.cos((2 * Math.PI * 9 * k) / fs), 1e-9);
    }
  });

  it('the reconstructed tone passes through every sample', () => {
    for (const [f, fs, phase] of [
      [9, 10, 0.7],
      [3, 10, 1.1],
      [26, 7, -0.4],
      [5, 10, 0.6],
      [14.2, 9.5, 2.0],
    ]) {
      const tone: Tone = { amplitude: 0.8, frequency: f, phase };
      const rec = reconstructedTone(tone, fs);
      expect(rec.frequency).toBeLessThanOrEqual(fs / 2 + 1e-12);
      for (let k = -10; k < 40; k++) close(toneAt(rec, k / fs), toneAt(tone, k / fs), 1e-9);
    }
  });

  it('at exactly fs/2 only the cosine part survives', () => {
    const rec = reconstructedTone({ amplitude: 1, frequency: 5, phase: Math.PI / 2 }, 10);
    close(rec.amplitude, 0, 1e-12);
  });

  it('sinc interpolation of many samples converges to the reconstructed tone', () => {
    const fs = 10;
    const tone: Tone = { amplitude: 1, frequency: 9, phase: 0.5 };
    const rec = reconstructedTone(tone, fs);
    const K = 20000;
    const samples: number[] = [];
    for (let k = -K; k <= K; k++) samples.push(toneAt(tone, k / fs));
    for (const t of [0.03, 0.21, 0.5, 0.77]) close(sincInterpolate(samples, -K, fs, t), toneAt(rec, t), 2e-4);
  });

  it('sinc interpolation is exact at the sample times', () => {
    const samples = [0.3, -1, 2, 0.5, 0.1];
    samples.forEach((x, i) => close(sincInterpolate(samples, 4, 8, (4 + i) / 8), x, 1e-12));
  });
});

describe('convolution', () => {
  it('matches numpy.convolve', () => {
    const out = convolveDirect([1, 2, 3, 0.5], [0.2, -1, 4]);
    const ref = [0.2, -0.6, 2.6, 5.1, 11.5, 2.0];
    ref.forEach((r, i) => close(out[i], r, 1e-12));
  });

  it('is commutative', () => {
    const a = [0.3, -1, 2, 0.5, 0.1, 4];
    const b = [1, 2, -0.7];
    const ab = convolveDirect(a, b, 0.1);
    const ba = convolveDirect(b, a, 0.1);
    ab.forEach((v, i) => close(v, ba[i], 1e-12));
  });

  it('box * box is the triangle', () => {
    // Box on [0, 1): the convolution is t on [0, 1] and 2 − t on [1, 2].
    const dt = 0.001;
    const n = 1000;
    const box = Array.from({ length: n }, () => 1);
    const out = convolveDirect(box, box, dt);
    for (const t of [0.1, 0.5, 0.9, 1, 1.3, 1.8]) {
      const i = Math.round(t / dt);
      close(out[i], t <= 1 ? t : 2 - t, 2 * dt);
    }
  });

  it('e^(−t) * e^(−t) is t·e^(−t)', () => {
    const dt = 0.002;
    const xs = Array.from({ length: 6000 }, (_, i) => Math.exp(-i * dt));
    const out = convolveDirect(xs, xs, dt);
    for (const t of [0.5, 1, 2, 4]) close(out[Math.round(t / dt)], t * Math.exp(-t), 3 * dt);
  });

  it('the area of f * g is the area of f times the area of g', () => {
    const dt = 0.01;
    const f = Array.from({ length: 300 }, (_, i) => Math.exp(-i * dt) * (1 + Math.sin(i * dt * 3)));
    const g = Array.from({ length: 150 }, (_, i) => (i * dt < 0.7 ? 2 : 0.5));
    const sum = (xs: ArrayLike<number>) => Array.from(xs).reduce((s, x) => s + x, 0) * dt;
    close(sum(convolveDirect(f, g, dt)), sum(f) * sum(g), 1e-10);
  });

  it('by FFT equals the direct sum', () => {
    const a = Array.from({ length: 173 }, (_, i) => Math.sin(i * 0.3) + (i % 7) * 0.1);
    const b = Array.from({ length: 58 }, (_, i) => Math.exp(-i / 9));
    const d = convolveDirect(a, b, 0.05);
    const f = convolveFFT(a, b, 0.05);
    expect(f.length).toBe(d.length);
    d.forEach((v, i) => close(f[i], v, 1e-10));
  });

  it('the spectrum of the box is |sinc|, and |F·G| is the spectrum of f * g', () => {
    const dt = 0.01;
    const box = Array.from({ length: 100 }, () => 1);
    const size = 4096;
    const F = magnitudeSpectrum(box, dt, size);
    for (const k of [0, 10, 25, 41]) {
      const nu = F.freqs[k];
      // The sampled box has the discrete (Dirichlet) kernel as its transform; at
      // low ν it is the continuous |sin(πν)/(πν)| to O(dt).
      const exact = nu === 0 ? 1 : Math.abs(Math.sin(Math.PI * nu) / (Math.PI * nu));
      close(F.mags[k], exact, 0.01);
    }
    const tri = convolveDirect(box, box, dt);
    const T = magnitudeSpectrum(tri, dt, size);
    for (let k = 0; k < 200; k++) close(T.mags[k], F.mags[k] * F.mags[k], 1e-9);
  });

  it('trapezoid integrates a line exactly', () => {
    close(trapezoid([0, 1, 2, 3], 0.5), 2.25, 1e-12);
  });
});

describe('probe', () => {
  const n = 64;
  const ts = Array.from({ length: n }, (_, i) => i / n);
  const xs = ts.map((t) => 0.7 * Math.cos(2 * Math.PI * 3 * t + 0.4) + 0.3 * Math.sin(2 * Math.PI * 5 * t));

  it('matches NumPy at a non-integer frequency with a phase', () => {
    const { a, b } = probe(xs, 1, 2.5, 0.3);
    close(a, -0.22380801602019634, 1e-12);
    close(b, -0.32222217218758925, 1e-12);
  });

  it('matches 2|X[k]|/n from the FFT at whole numbers of cycles per window', () => {
    const X = fft(fromReal(xs));
    for (let k = 1; k < 20; k++) {
      const { a, b } = probe(xs, 1, k, 0.9);
      close(Math.hypot(a, b), (2 * Math.hypot(X.re[k], X.im[k])) / n, 1e-12);
    }
    close(Math.hypot(probe(xs, 1, 3).a, probe(xs, 1, 3).b), 0.7, 1e-12);
    close(Math.hypot(probe(xs, 1, 5).a, probe(xs, 1, 5).b), 0.3, 1e-12);
  });

  it('a pure tone gives a response that peaks at its own frequency', () => {
    const x = Array.from({ length: 512 }, (_, i) => 1.3 * Math.sin(2 * Math.PI * 7 * (i / 512) + 0.2));
    const omegas = Array.from({ length: 2001 }, (_, i) => i * 0.01);
    const r = responseCurve(x, 1, omegas);
    let best = 0;
    for (let j = 1; j < r.length; j++) if (r[j] > r[best]) best = j;
    // Within a bin of 7: the mirror image at −7 leaks a little into the curve
    // off the whole numbers, which can nudge the top a hair to one side.
    close(omegas[best], 7, 0.05);
    close(r[700], 1.3, 1e-9);
    // Zero at every other whole frequency.
    for (let k = 1; k < 20; k++) if (k !== 7) close(r[k * 100], 0, 1e-9);
  });

  it('sinusoids at distinct whole frequencies are orthogonal over the window', () => {
    const N = 256;
    for (let j = 1; j < 8; j++) {
      for (let k = 1; k < 8; k++) {
        const x = Array.from({ length: N }, (_, i) => Math.cos((2 * Math.PI * j * i) / N));
        const { a, b } = probe(x, 1, k);
        close(a, j === k ? 1 : 0, 1e-12);
        close(b, 0, 1e-12);
      }
    }
  });

  it('the magnitude does not depend on the probe phase', () => {
    for (const w of [1.3, 3, 4.7]) {
      const r0 = probe(xs, 1, w, 0);
      const r1 = probe(xs, 1, w, 2.1);
      close(Math.hypot(r0.a, r0.b), Math.hypot(r1.a, r1.b), 1e-12);
    }
  });

  it('the running probe ends at the total', () => {
    const run = runningProbe(xs, 1, 2.5, 0.3);
    const tot = probe(xs, 1, 2.5, 0.3);
    close(run.a[n], tot.a, 1e-12);
    close(run.b[n], tot.b, 1e-12);
    expect(run.a[0]).toBe(0);
  });
});
