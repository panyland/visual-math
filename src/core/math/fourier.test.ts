import { describe, expect, it } from 'vitest';
import {
  evalSeries,
  harmonicAmplitudes,
  seriesCoefficients,
  waveform,
} from './fourier';
import { linspace } from './grid';

const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps);

/** Sample one period of a waveform at `n` equally spaced points from t = 0. */
function samplePeriod(f: (t: number) => number, period: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => f((period * i) / n));
}

describe('seriesCoefficients', () => {
  const N = 1024;
  const T = 1;

  it('matches the analytic square wave series', () => {
    // Known result: b_k = 4/(kπ) for odd k, zero otherwise; all a_k vanish.
    const c = seriesCoefficients(samplePeriod(waveform('square', T), T, N), T, 9);
    for (let k = 1; k <= 9; k++) {
      const expected = k % 2 === 1 ? 4 / (k * Math.PI) : 0;
      close(c.b[k - 1], expected, 1e-3);
      close(c.a[k - 1], 0, 1e-2);
    }
    close(c.a0, 0, 1e-9);
  });

  it('matches the analytic sawtooth series', () => {
    // For a ramp from -1 to 1 over the period, b_k = -2/(kπ).
    const c = seriesCoefficients(samplePeriod(waveform('sawtooth', T), T, N), T, 6);
    for (let k = 1; k <= 6; k++) close(c.b[k - 1], -2 / (k * Math.PI), 1e-2);
  });

  it('matches the analytic triangle wave series', () => {
    // This triangle is even about t = 0, so it is a pure cosine series:
    // a_k = -8/(kπ)² for odd k, and every even harmonic vanishes.
    const c = seriesCoefficients(samplePeriod(waveform('triangle', T), T, N), T, 7);
    for (let k = 1; k <= 7; k++) {
      close(c.a[k - 1], k % 2 === 1 ? -8 / (k * Math.PI) ** 2 : 0, 1e-3);
      close(c.b[k - 1], 0, 1e-9);
    }
  });

  it('puts a pure sine entirely in its own harmonic', () => {
    const c = seriesCoefficients(samplePeriod(waveform('sine', T), T, N), T, 5);
    close(c.b[0], 1, 1e-9);
    for (let k = 2; k <= 5; k++) close(c.b[k - 1], 0, 1e-9);
    for (let k = 1; k <= 5; k++) close(c.a[k - 1], 0, 1e-9);
  });

  it('recovers the mean of the signal in a0 / 2', () => {
    const samples = samplePeriod(waveform('halfSine', T), T, N);
    const c = seriesCoefficients(samples, T, 3);
    const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
    close(c.a0 / 2, mean, 1e-12);
    // The mean of a half-wave rectified sine is 1/π.
    close(mean, 1 / Math.PI, 1e-3);
  });
});

describe('evalSeries', () => {
  const N = 2048;
  const T = 1;

  it('reproduces the signal as terms grow, away from discontinuities', () => {
    const c = seriesCoefficients(samplePeriod(waveform('triangle', T), T, N), T, 60);
    const f = waveform('triangle', T);
    for (const t of [0.1, 0.2, 0.35, 0.6, 0.8]) {
      close(evalSeries(c, t, 60), f(t), 1e-3);
    }
  });

  it('keeps the Gibbs overshoot near 9 percent however many terms are used', () => {
    // The partial sum of a unit-step discontinuity overshoots by about 8.95%
    // of the jump, and that overshoot does not shrink — it only narrows.
    const c = seriesCoefficients(samplePeriod(waveform('square', T), T, N), T, 200);
    const overshootFor = (terms: number) => {
      // Look just after the jump at t = 0, on a fine grid.
      let peak = -Infinity;
      for (const t of linspace(1e-4, 0.05, 4000)) {
        peak = Math.max(peak, evalSeries(c, t, terms));
      }
      return peak;
    };
    for (const terms of [21, 51, 101, 199]) {
      const peak = overshootFor(terms);
      // The jump is from -1 to 1, so a 8.95% overshoot lands near 1.179.
      expect(peak).toBeGreaterThan(1.16);
      expect(peak).toBeLessThan(1.20);
    }
  });

  it('returns the constant term alone when asked for zero harmonics', () => {
    const c = seriesCoefficients(samplePeriod(waveform('halfSine', T), T, 512), T, 5);
    close(evalSeries(c, 0.37, 0), c.a0 / 2);
  });

  it('clamps a term count beyond the coefficients it holds', () => {
    const c = seriesCoefficients(samplePeriod(waveform('sine', T), T, 512), T, 3);
    close(evalSeries(c, 0.2, 99), evalSeries(c, 0.2, 3));
  });
});

describe('harmonicAmplitudes', () => {
  it('decays as 1/k for the square wave odd harmonics', () => {
    const c = seriesCoefficients(samplePeriod(waveform('square', 1), 1, 1024), 1, 7);
    const amps = harmonicAmplitudes(c);
    close(amps[0] / amps[2], 3, 1e-2); // first over third
    close(amps[0] / amps[4], 5, 1e-2); // first over fifth
  });
});

describe('waveform', () => {
  it('is periodic and handles negative time', () => {
    for (const name of ['square', 'sawtooth', 'triangle', 'sine', 'pulse', 'halfSine'] as const) {
      const f = waveform(name, 2);
      for (const t of [0.3, 1.1, 1.7]) {
        close(f(t), f(t + 2), 1e-12);
        close(f(t), f(t - 4), 1e-12);
      }
    }
  });

  it('spans the unit range for the standard waveforms', () => {
    for (const name of ['square', 'sawtooth', 'triangle', 'sine'] as const) {
      const f = waveform(name, 1);
      const vals = linspace(0, 1, 501).map(f);
      expect(Math.max(...vals)).toBeLessThanOrEqual(1 + 1e-12);
      expect(Math.min(...vals)).toBeGreaterThanOrEqual(-1 - 1e-12);
    }
  });
});
