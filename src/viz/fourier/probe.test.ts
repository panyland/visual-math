import { describe, expect, it } from 'vitest';
import { partialSum, sampleWindow } from './probe';
import { signalFunction, TONE_FREQS, WINDOW } from '../signals/periodic';
import { probe, responseCurve } from '../../core/math/signal';
import { fft, fromReal } from '../../core/math/fft';

const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps);
const N = 2048;

describe('probing the presets', () => {
  it('the three tones answer at 3, 7 and 12 Hz with their amplitudes, and nowhere else', () => {
    const amps = [1, 0.6, 0.4];
    const xs = sampleWindow(signalFunction('tones', amps), WINDOW, N);
    TONE_FREQS.forEach((f, k) => {
      const { a, b } = probe(xs, WINDOW, f, 0.8);
      close(Math.hypot(a, b), amps[k], 1e-9);
    });
    for (let k = 1; k < 24; k++) {
      if ((TONE_FREQS as readonly number[]).includes(k)) continue;
      const { a, b } = probe(xs, WINDOW, k);
      close(Math.hypot(a, b), 0, 1e-9);
    }
  });

  it('the response at whole frequencies equals the FFT amplitudes', () => {
    const xs = sampleWindow(signalFunction('square'), WINDOW, N);
    const X = fft(fromReal(xs));
    const r = responseCurve(xs, WINDOW, Array.from({ length: 30 }, (_, k) => k));
    for (let k = 1; k < 30; k++) close(r[k], (2 * Math.hypot(X.re[k], X.im[k])) / N, 1e-9);
  });

  it('a 2 Hz square wave answers 4/(πm) at odd multiples m of 2 Hz, and 0 at even ones', () => {
    const xs = sampleWindow(signalFunction('square'), WINDOW, N);
    const r = responseCurve(xs, WINDOW, [2, 4, 6, 8, 10]);
    close(r[0], 4 / Math.PI, 2e-3);
    close(r[1], 0, 1e-9);
    close(r[2], 4 / (3 * Math.PI), 2e-3);
    close(r[3], 0, 1e-9);
    close(r[4], 4 / (5 * Math.PI), 2e-3);
  });
});

describe('partialSum', () => {
  it('takes the strongest harmonics first', () => {
    const xs = sampleWindow(signalFunction('square'), WINDOW, N);
    const p = partialSum(xs, WINDOW, 4);
    expect(p.terms.map((h) => h.k)).toEqual([2, 6, 10, 14]);
    close(p.mean, 0, 1e-9);
  });

  it('with every tone included it rebuilds the three tones exactly', () => {
    const x = signalFunction('tones', [0.3, 1, 0.5]);
    const p = partialSum(sampleWindow(x, WINDOW, N), WINDOW, 3);
    for (const t of [0.013, 0.2, 0.5, 0.77]) close(p.at(t), x(t), 1e-9);
  });

  it('the square wave overshoots by the Gibbs amount next to its jumps', () => {
    const p = partialSum(sampleWindow(signalFunction('square'), WINDOW, 4096), WINDOW, 40, 400);
    let max = -Infinity;
    for (let i = 0; i <= 4000; i++) max = Math.max(max, p.at((0.05 * i) / 4000));
    // (2/π)·Si(π) ≈ 1.17898 for a unit square wave, approached as terms are added.
    close(max, 1.179, 0.01);
  });
});
