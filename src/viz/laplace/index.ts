import { defineViz } from '../types';
import { View } from './View';
import { SIGNALS } from './signals';

export interface Params extends Record<string, unknown> {
  signal: string;
  /** The one-mode signal's growth rate, 1/s: negative decays. */
  sigma0: number;
  /** The one-mode signal's frequency, rad/s. */
  omega0: number;
  /** Probe s = σ + jω. */
  sigma: number;
  omega: number;
  /** Which part of x·e^(−st) the strip shows. */
  strip: string;
  /** How far t has run through the window, 0 to 1. */
  progress: number;
  play: number;
  sweep: number;
  showHeat: boolean;
}

type P = Record<string, unknown>;
const oneMode = (p: P) => p.signal === 'mode';

export default defineViz<Params>({
  id: 'laplace',
  title: 'Laplace: probing with growing and decaying sinusoids',
  category: 'Signals & Systems',
  blurb:
    'The Fourier probe, allowed to grow or decay: multiply the signal by e^(−st) and add up the product. Move s over the plane. Where the probe exactly undoes one of the signal’s own modes nothing cancels any more, the sum grows without end, and the response has a pole.',
  defaults: {
    signal: 'mode',
    sigma0: -0.5,
    omega0: 4,
    sigma: 0,
    omega: 4,
    strip: 're',
    progress: 1,
    play: 0,
    sweep: 0,
    showHeat: true,
  },
  params: [
    { kind: 'select', key: 'signal', label: 'signal x(t)', options: SIGNALS, group: 'Signal' },
    {
      kind: 'slider',
      key: 'sigma0',
      label: 'growth rate σ₀ (1/s)',
      min: -2,
      max: 0.5,
      step: 0.05,
      decimals: 2,
      hint: 'Below 0 the signal dies away, above 0 it grows. At 0 with ω₀ = 0 it is the unit step.',
      visibleWhen: oneMode,
      group: 'Signal',
    },
    {
      kind: 'slider',
      key: 'omega0',
      label: 'frequency ω₀ (rad/s)',
      min: 0,
      max: 7,
      step: 0.05,
      decimals: 2,
      visibleWhen: oneMode,
      group: 'Signal',
    },
    {
      kind: 'slider',
      key: 'sigma',
      label: 'probe decay σ (1/s)',
      min: -3,
      max: 2,
      step: 0.01,
      decimals: 2,
      hint: 'The probe is e^(−σt): above 0 it dies away and tames the signal, below 0 it grows. σ = 0 is the Fourier probe.',
      group: 'Probe s = σ + jω',
    },
    {
      kind: 'slider',
      key: 'omega',
      label: 'probe frequency ω (rad/s)',
      min: -8,
      max: 8,
      step: 0.01,
      decimals: 2,
      hint: 'Or drag s on the plane.',
      group: 'Probe s = σ + jω',
    },
    { kind: 'action', key: 'sweep', label: 'sweep ω from 0 to 8', group: 'Probe s = σ + jω' },
    {
      kind: 'select',
      key: 'strip',
      label: 'strip shows',
      options: [
        { value: 're', label: 'x·e^(−σt)·cos ωt (gives Re X)' },
        { value: 'im', label: '−x·e^(−σt)·sin ωt (gives Im X)' },
      ],
      group: 'Probe s = σ + jω',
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
    { kind: 'toggle', key: 'showHeat', label: 'colour the plane by |X(s)|', group: 'Show' },
  ],
  legend: [
    {
      color: 'highlight',
      mark: 'band',
      label: 'colour',
      meaning: '|X(s)|: how strongly the signal answers a probe at each s, on a log scale. Dark purple is small, yellow is large.',
      visibleWhen: (p) => Boolean(p.showHeat),
    },
    { color: 'residual', mark: 'line', label: '× pole', meaning: 'Where |X(s)| is infinite: s sits on one of the signal’s own modes, σ₀ ± jω₀.' },
    { color: 'fit', mark: 'hollow', label: '○ zero', meaning: 'Where X(s) = 0: everything the probe picks up cancels exactly.' },
    {
      color: 'text',
      mark: 'dashed',
      label: 'ROC edge',
      meaning: 'Right of this line the integral settles to a number: the region of convergence. Left of it, dimmed, the integral runs away; the colours there are the formula carried on, not the integral.',
    },
    { color: 'reference', mark: 'line', label: 'σ = 0', meaning: 'The jω axis. A probe here neither grows nor decays: it is the Fourier probe.' },
    { color: 'highlight', mark: 'dot', label: 's', meaning: 'The probe. Drag it, or click anywhere on the plane.' },
    { color: 'text', mark: 'line', label: 'x(t)', meaning: 'The signal, from t = 0 over a window of 6 seconds. It is 0 before t = 0.' },
    { color: 'secondary', mark: 'line', label: 'Re probe', meaning: 'e^(−σt)·cos ωt, the real part of e^(−st).' },
    { color: 'secondary', mark: 'dashed', label: 'Im probe', meaning: '−e^(−σt)·sin ωt, the imaginary part of e^(−st).' },
    { color: 'neutral', mark: 'dashed', label: 'envelope', meaning: '±e^(−σt): how fast the probe dies away (σ > 0) or grows (σ < 0).' },
    { color: 'text', mark: 'line', label: 'strip', meaning: 'One part of x(t)·e^(−st) against t. Its area so far is that part of X(s) so far.' },
    { color: 'fit', mark: 'band', label: 'area above 0', meaning: 'Where the signal and the probe agree: the sum grows.' },
    { color: 'data', mark: 'band', label: 'area below 0', meaning: 'Where they disagree: the sum shrinks.' },
    {
      color: 'reference',
      mark: 'line',
      label: 'slice',
      meaning: '|X(σ + jω)| against ω at the probe’s σ: the response along the dashed line on the plane. At σ = 0 it is the Fourier response. Dashed grey where the integral diverges.',
    },
    { color: 'reference', mark: 'line', label: 'arrow X(s)', meaning: 'The whole integral, 0 to ∞, as an arrow: Re X across, Im X up. Missing where the integral diverges.' },
    {
      color: 'highlight',
      mark: 'line',
      label: 'running arrow',
      meaning: 'The integral taken only up to t, with the path its tip has drawn. Inside the region it spirals in towards X(s); outside it spirals out. A gap left at t = 6 s is the part of the integral after the window.',
    },
  ],
  symbols: [
    { symbol: 't', meaning: 'Time in seconds, from 0 across a 6-second window.' },
    { symbol: 's = σ + jω', meaning: 'The probe’s complex frequency: σ is its decay rate (1/s), ω its frequency (rad/s; ω/2π in hertz).' },
    { symbol: 'X(s)', meaning: '∫₀^∞ x(t)·e^(−st) dt, the Laplace transform: how much x agrees with the probe e^(−st), added up over all time.' },
    { symbol: 'so far', meaning: 'The same integral taken only from 0 up to the current t.' },
    { symbol: '|X(s)|', meaning: 'The size of the response, whatever its phase.' },
    { symbol: 'ROC', meaning: 'Region of convergence: the s where the integral settles. For a signal made of modes it is everything right of the slowest one, σ > max σ₀.' },
    { symbol: 'σ₀, ω₀', meaning: 'The growth rate and frequency of the mode e^(σ₀t)·cos(ω₀t). Its poles are at σ₀ ± jω₀.', visibleWhen: oneMode },
  ],
  seeAlso: [
    {
      id: 'fourier',
      why: 'The same probe with σ = 0. Fourier reads this plane along the jω axis only, and has no answer where that axis lies outside the region of convergence.',
    },
    { id: 'convolution', why: 'Convolution in time is multiplication of transforms, so filtering becomes multiplying by X(s).' },
    {
      id: 'eigenvectors',
      why: 'e^(st) is an eigenfunction of d/dt: differentiating it only multiplies it by s, the way a matrix only stretches its eigenvectors. That is why modes and poles organise everything here.',
    },
  ],
  View,
});
