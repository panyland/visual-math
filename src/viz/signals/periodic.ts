/**
 * Signals on a one-second window, for probing with sinusoids.
 *
 * Each is a continuous function of t on [0, 1). The periodic ones repeat a
 * whole number of times in the window, so their frequencies are whole numbers
 * of hertz and the window's Fourier series is their Fourier series.
 */

import { waveform } from '../../core/math/fourier';
import { makeRng } from '../../core/math/random';

/** The window, in seconds. */
export const WINDOW = 1;

/** Fundamental of the periodic presets: two periods fit in the window. */
export const F0 = 2;

/** Frequencies of the three-tone preset, and their fixed phases. */
export const TONE_FREQS = [3, 7, 12] as const;
export const TONE_PHASES = [0, 1.1, 2.3] as const;

/** The noisy tone: a 5 Hz cosine under noise knotted every 1/400 s. */
const NOISY_FREQ = 5;
const NOISE_RATE = 400;
const noise = (() => {
  const rng = makeRng(424242);
  return Array.from({ length: NOISE_RATE + 1 }, () => rng.normal(0, 0.55));
})();
function noiseAt(t: number): number {
  const u = Math.min(NOISE_RATE, Math.max(0, t * NOISE_RATE));
  const i = Math.min(NOISE_RATE - 1, Math.floor(u));
  const s = u - i;
  return noise[i] * (1 - s) + noise[i + 1] * s;
}

export interface SignalPreset {
  id: string;
  label: string;
}

export const SIGNAL_PRESETS: SignalPreset[] = [
  { id: 'square', label: 'square wave (2 Hz)' },
  { id: 'sawtooth', label: 'sawtooth (2 Hz)' },
  { id: 'triangle', label: 'triangle wave (2 Hz)' },
  { id: 'tones', label: 'three tones: 3, 7, 12 Hz' },
  { id: 'noisy', label: 'noisy 5 Hz tone' },
  { id: 'pulse', label: 'pulse train (2 Hz)' },
];

/** The signal as a function of t, given the amplitudes of the three tones. */
export function signalFunction(id: string, amps: readonly number[] = [1, 0.6, 0.4]): (t: number) => number {
  const period = 1 / F0;
  switch (id) {
    case 'sawtooth':
      return waveform('sawtooth', period);
    case 'triangle':
      return waveform('triangle', period);
    case 'pulse':
      return (t) => {
        // One fifth of each period high: a duty cycle of 20%.
        const u = ((t % period) + period) % period;
        return u < period / 5 ? 1 : 0;
      };
    case 'tones':
      return (t) =>
        TONE_FREQS.reduce((s, f, k) => s + (amps[k] ?? 0) * Math.cos(2 * Math.PI * f * t + TONE_PHASES[k]), 0);
    case 'noisy':
      return (t) => Math.cos(2 * Math.PI * NOISY_FREQ * t) + noiseAt(t);
    case 'square':
    default:
      return waveform('square', period);
  }
}
