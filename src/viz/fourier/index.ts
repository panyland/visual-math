import { defineViz } from '../types';
import { View } from './View';
import { SIGNAL_PRESETS } from '../signals/periodic';

export interface Params extends Record<string, unknown> {
  signal: string;
  a1: number;
  a2: number;
  a3: number;
  /** Probe frequency, in Hz. */
  omega: number;
  /** Probe phase, in radians. */
  phi: number;
  /** 'both': a cosine and a sine probe together; 'cos': the cosine alone. */
  probeKind: string;
  /** Which product the strip shows when both probes are on. */
  strip: string;
  /** How far t has run through the window, 0 to 1. */
  progress: number;
  play: number;
  sweep: number;
  showAll: boolean;
  showFFT: boolean;
  rebuild: boolean;
  terms: number;
}

type P = Record<string, unknown>;
const both = (p: P) => p.probeKind === 'both';
const isTones = (p: P) => p.signal === 'tones';
const rebuilding = (p: P) => Boolean(p.rebuild);

export default defineViz<Params>({
  id: 'fourier',
  title: 'Fourier: probing a signal with sinusoids',
  category: 'Signals & Systems',
  blurb:
    'Multiply the signal by a sinusoid and add up the product. Where they rise and fall together the area piles up; where they do not it cancels. Sweep the probe’s frequency and the total answers only at the frequencies the signal is made of.',
  defaults: {
    signal: 'square',
    a1: 1,
    a2: 0.6,
    a3: 0.4,
    omega: 2,
    phi: 0,
    probeKind: 'both',
    strip: 'cos',
    progress: 1,
    play: 0,
    sweep: 0,
    showAll: false,
    showFFT: false,
    rebuild: false,
    terms: 3,
  },
  params: [
    {
      kind: 'select',
      key: 'signal',
      label: 'signal x(t)',
      options: SIGNAL_PRESETS.map((s) => ({ value: s.id, label: s.label })),
      group: 'Signal',
    },
    { kind: 'slider', key: 'a1', label: 'amplitude at 3 Hz', min: 0, max: 1.5, step: 0.05, visibleWhen: isTones, group: 'Signal' },
    { kind: 'slider', key: 'a2', label: 'amplitude at 7 Hz', min: 0, max: 1.5, step: 0.05, visibleWhen: isTones, group: 'Signal' },
    { kind: 'slider', key: 'a3', label: 'amplitude at 12 Hz', min: 0, max: 1.5, step: 0.05, visibleWhen: isTones, group: 'Signal' },
    {
      kind: 'slider',
      key: 'omega',
      label: 'probe frequency ω (Hz)',
      min: 0,
      max: 24,
      step: 0.01,
      decimals: 2,
      hint: 'Any value, not only whole numbers. Or drag the yellow dot on the response.',
      group: 'Probe',
    },
    { kind: 'action', key: 'sweep', label: 'sweep ω from 0 to 24', group: 'Probe' },
    {
      kind: 'select',
      key: 'probeKind',
      label: 'probe',
      options: [
        { value: 'both', label: 'cosine and sine together' },
        { value: 'cos', label: 'cosine only' },
      ],
      hint: 'A cosine alone misses a component a quarter-cycle out of step with it. Try it on the three tones.',
      group: 'Probe',
    },
    {
      kind: 'slider',
      key: 'phi',
      label: 'probe phase φ (rad)',
      min: -3.14,
      max: 3.14,
      step: 0.01,
      decimals: 2,
      hint: 'Shifts the probe. With both probes the response does not change: the arrow only turns.',
      group: 'Probe',
    },
    {
      kind: 'select',
      key: 'strip',
      label: 'strip shows',
      options: [
        { value: 'cos', label: 'x·cos (gives a)' },
        { value: 'sin', label: 'x·sin (gives b)' },
      ],
      visibleWhen: both,
      group: 'Probe',
    },
    {
      kind: 'slider',
      key: 'progress',
      label: 'run t through the window',
      min: 0,
      max: 1,
      step: 0.001,
      decimals: 3,
      hint: 'Or drag the marker on the strip.',
      group: 'Accumulate',
    },
    { kind: 'action', key: 'play', label: 'play t', group: 'Accumulate' },
    { kind: 'toggle', key: 'showAll', label: 'whole response curve', hint: 'Off, it is traced up to the current ω.', group: 'Show' },
    { kind: 'toggle', key: 'showFFT', label: 'FFT at whole frequencies', group: 'Show' },
    { kind: 'toggle', key: 'rebuild', label: 'rebuild x from its strongest responses', group: 'Show' },
    {
      kind: 'slider',
      key: 'terms',
      label: 'sinusoids used N',
      min: 1,
      max: 40,
      step: 1,
      decimals: 0,
      visibleWhen: rebuilding,
      group: 'Show',
    },
  ],
  legend: [
    { color: 'text', mark: 'line', label: 'x(t)', meaning: 'The signal, over a window of W = 1 second.' },
    {
      color: 'secondary',
      mark: 'line',
      label: 'cos probe',
      meaning: 'cos(2πωt − φ): a sinusoid at the probe frequency ω.',
    },
    {
      color: 'secondary',
      mark: 'dashed',
      label: 'sin probe',
      meaning: 'sin(2πωt − φ): the same probe a quarter-cycle later.',
      visibleWhen: both,
    },
    {
      color: 'fit',
      mark: 'line',
      label: 'rebuilt x',
      meaning: 'The mean plus the N sinusoids with the largest response. At a jump it overshoots by about 9% of the jump however many are used: the Gibbs effect.',
      visibleWhen: rebuilding,
    },
    { color: 'highlight', mark: 'line', label: 't', meaning: 'How far through the window the sum has got. Drag it on the strip.' },
    {
      color: 'text',
      mark: 'line',
      label: 'strip',
      meaning: 'The product of the signal and the probe, against t.',
    },
    {
      color: 'fit',
      mark: 'band',
      label: 'area above 0',
      meaning: 'Where signal and probe have the same sign: they agree, and the sum grows.',
    },
    {
      color: 'data',
      mark: 'band',
      label: 'area below 0',
      meaning: 'Where they have opposite signs: they disagree, and the sum shrinks. Orange minus blue, times 2/W, is a (or b).',
    },
    {
      color: 'reference',
      mark: 'line',
      label: 'response',
      meaning: 'The response at each probe frequency: √(a² + b²) with both probes, a alone with the cosine. It peaks at the frequencies in x and is near 0 elsewhere.',
    },
    { color: 'highlight', mark: 'dot', label: 'ω', meaning: 'The current probe frequency on the response. Drag it.' },
    {
      color: 'data',
      mark: 'stem',
      label: 'FFT',
      meaning: '2|X[k]|/n from the FFT of the samples, at whole numbers of hertz. It lands exactly on the response.',
      visibleWhen: (p) => Boolean(p.showFFT),
    },
    {
      color: 'fit',
      mark: 'dot',
      label: 'used',
      meaning: 'The harmonics the rebuilt x is made from.',
      visibleWhen: rebuilding,
    },
    {
      color: 'reference',
      mark: 'line',
      label: 'arrow (a, b)',
      meaning: 'The whole-window answer as an arrow: a across, b up. Its length is the response; changing φ only turns it.',
    },
    {
      color: 'highlight',
      mark: 'line',
      label: 'running arrow',
      meaning: 'The same sums taken only up to t, with the path its tip has drawn. It ends on the green arrow at t = W.',
    },
  ],
  symbols: [
    { symbol: 't', meaning: 'Time in seconds, across the window [0, W].' },
    { symbol: 'W', meaning: 'The window length: 1 second.' },
    { symbol: 'ω', meaning: 'Probe frequency, in hertz (cycles per second).' },
    { symbol: 'φ', meaning: 'Probe phase, in radians: shifts the probe along t.' },
    { symbol: 'a', meaning: 'Correlation with the cosine: (2/W)∫₀^W x(t)·cos(2πωt − φ) dt.' },
    { symbol: 'b', meaning: 'Correlation with the sine: (2/W)∫₀^W x(t)·sin(2πωt − φ) dt.', visibleWhen: both },
    {
      symbol: '√(a² + b²)',
      meaning: 'The response: the amplitude of the signal’s component at ω, whatever its phase. At ω = 0 it reads twice the mean.',
    },
    { symbol: 'so far', meaning: 'The integral taken only from 0 up to the current t.' },
    { symbol: 'N', meaning: 'How many sinusoids the rebuilt x uses.', visibleWhen: rebuilding },
  ],
  seeAlso: [
    {
      id: 'linear-transformations',
      why: 'Fourier is a change of basis: a and b are coordinates of x along sinusoids, which are orthogonal like perpendicular axes.',
    },
    { id: 'convolution', why: 'Convolution in time is multiplication of these responses in frequency.' },
    {
      id: 'sampling-aliasing',
      why: 'Probing only at sample times cannot tell ω from ω + fs, so the response of a sampled signal repeats.',
    },
    { id: 'laplace', why: 'Let the probe grow or decay, e^(−st) instead of e^(−2πiωt), and this becomes the Laplace transform.' },
  ],
  View,
});
