import { defineViz } from '../types';
import { View } from './View';

export interface Params extends Record<string, unknown> {
  /** 'one' tone, or 'two' tones added together. */
  preset: string;
  /** Frequency of the tone, in Hz. */
  f: number;
  /** Phase of the tone, in radians. */
  phase: number;
  /** Frequency of the second tone, in Hz. */
  f2: number;
  /** Sampling rate, in samples per second. */
  fs: number;
  showRecon: boolean;
  showSinc: boolean;
}

type P = Record<string, unknown>;
const two = (p: P) => p.preset === 'two';

export default defineViz<Params>({
  id: 'sampling-aliasing',
  title: 'Sampling and aliasing',
  category: 'Signals & Systems',
  blurb:
    'Samples only see a signal at instants fs apart, and a tone at f cannot be told from one at f ± fs, 2fs, … . Every frequency folds into the band [0, fs/2]; above it, a 9 Hz tone sampled at 10 Hz traces out 1 Hz.',
  defaults: {
    preset: 'one',
    f: 9,
    phase: 0,
    f2: 3,
    fs: 10,
    showRecon: true,
    showSinc: false,
  },
  params: [
    {
      kind: 'select',
      key: 'preset',
      label: 'signal',
      options: [
        { value: 'one', label: 'one tone' },
        { value: 'two', label: 'two tones added' },
      ],
      group: 'Signal',
    },
    {
      kind: 'slider',
      key: 'f',
      label: 'frequency f (Hz)',
      min: 0,
      max: 30,
      step: 0.1,
      decimals: 1,
      hint: 'Or drag the blue stem on the frequency axis.',
      group: 'Signal',
    },
    {
      kind: 'slider',
      key: 'phase',
      label: 'phase φ (rad)',
      min: -3.14,
      max: 3.14,
      step: 0.01,
      decimals: 2,
      hint: 'Matters most at f = fs/2 exactly, where φ = π/2 puts every sample on a zero.',
      group: 'Signal',
    },
    {
      kind: 'slider',
      key: 'f2',
      label: 'second tone f₂ (Hz)',
      min: 0,
      max: 30,
      step: 0.1,
      decimals: 1,
      visibleWhen: two,
      group: 'Signal',
    },
    {
      kind: 'slider',
      key: 'fs',
      label: 'sampling rate fs (Hz)',
      min: 1,
      max: 40,
      step: 0.1,
      decimals: 1,
      hint: 'Or drag the fs/2 handle on the frequency axis.',
      group: 'Sampling',
    },
    { kind: 'toggle', key: 'showRecon', label: 'reconstruction from the samples', group: 'Show' },
    {
      kind: 'toggle',
      key: 'showSinc',
      label: 'one sinc pulse per sample',
      hint: 'The reconstruction is these pulses added up.',
      group: 'Show',
    },
  ],
  legend: [
    {
      color: 'data',
      mark: 'line',
      label: 'x(t)',
      meaning: 'The continuous signal: A·cos(2πft + φ). Time t is in seconds.',
    },
    {
      color: 'highlight',
      mark: 'stem',
      label: 'samples',
      meaning: 'The signal read at t = k/fs, every 1/fs seconds. This is all a digital system ever keeps.',
    },
    {
      color: 'fit',
      mark: 'line',
      label: 'reconstruction',
      meaning:
        'The one signal with nothing above fs/2 that passes through every sample: what an ideal low-pass filter rebuilds. If f is below fs/2 it lies on x(t); if not, it is the alias.',
      visibleWhen: (p) => Boolean(p.showRecon),
    },
    {
      color: 'secondary',
      mark: 'line',
      label: 'sinc pulses',
      meaning:
        'x(k/fs)·sinc(fs·t − k): one pulse per sample, 1 at its own sample time and 0 at every other. Added up over all samples they give the reconstruction.',
      visibleWhen: (p) => Boolean(p.showSinc),
    },
    {
      color: 'reference',
      mark: 'band',
      label: 'Nyquist band',
      meaning: 'On the frequency axis: [0, fs/2], the frequencies samples at rate fs can represent without ambiguity.',
    },
    {
      color: 'data',
      mark: 'stem',
      label: 'true f',
      meaning: 'The frequency the signal really has. Drag it along the axis.',
    },
    {
      color: 'neutral',
      mark: 'stem',
      label: 'images',
      meaning: 'k·fs ± f for whole k: frequencies whose samples are exactly the same as those of f.',
    },
    {
      color: 'fit',
      mark: 'stem',
      label: 'alias',
      meaning: 'The one image that lands in the Nyquist band. The samples look like a tone at this frequency.',
    },
    {
      color: 'secondary',
      mark: 'stem',
      label: 'second tone',
      meaning: 'The second tone’s true frequency (tall) and its alias in the band (short).',
      visibleWhen: two,
    },
    {
      color: 'highlight',
      mark: 'dashed',
      label: 'fold',
      meaning: 'Connects the true frequency to where it lands in the band.',
    },
    {
      color: 'text',
      mark: 'dot',
      label: 'fs/2 handle',
      meaning: 'The top of the Nyquist band. Drag it to change the sampling rate.',
    },
    {
      color: 'neutral',
      mark: 'dashed',
      label: 'multiples of fs',
      meaning: 'fs, 2fs, 3fs, …: the images sit symmetrically about each of these.',
    },
    {
      color: 'text',
      mark: 'line',
      label: 'fold map',
      meaning:
        'In the lower plot: apparent frequency against true frequency, for this fs. It climbs to fs/2, folds back down to 0 at fs, and repeats: a zigzag.',
    },
  ],
  symbols: [
    { symbol: 'f', meaning: 'The true frequency of the tone, in hertz (cycles per second).' },
    { symbol: 'f₂', meaning: 'The second tone’s true frequency.', visibleWhen: two },
    { symbol: 'fs', meaning: 'The sampling rate: samples taken per second. The samples are 1/fs seconds apart.' },
    {
      symbol: 'fs/2',
      meaning: 'The Nyquist frequency: the highest frequency samples at rate fs can show. To keep f, sample faster than 2f.',
    },
    {
      symbol: 'f_a',
      meaning:
        'The apparent (alias) frequency, |f − fs·round(f/fs)|: shift f by the whole multiple of fs that brings it nearest 0, then drop the sign.',
    },
    { symbol: 'round', meaning: 'Round to the nearest whole number.' },
    { symbol: 'φ', meaning: 'The phase of the tone, in radians: where in its cycle it is at t = 0.' },
    {
      symbol: 'sinc(x)',
      meaning: 'sin(πx)/(πx): 1 at x = 0, 0 at every other whole number. The ideal interpolation pulse.',
      visibleWhen: (p) => Boolean(p.showSinc),
    },
  ],
  seeAlso: [
    {
      id: 'fourier',
      why: 'The folding is a statement about frequencies: the samples’ spectrum is x’s spectrum copied at every multiple of fs.',
    },
    {
      id: 'z-transform',
      why: 'Once sampled, frequency lives on a circle: f and f + fs are the same point on the unit circle.',
    },
  ],
  View,
});
