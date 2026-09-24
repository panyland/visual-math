import { defineViz } from '../types';
import { View } from './View';
import { DENSITIES, SHAPES } from '../signals/shapes';

export interface Params extends Record<string, unknown> {
  /** 'signals', 'random' (sum of two random variables) or 'theorem' (convolution theorem). */
  mode: string;
  f: string;
  g: string;
  /** Stretch applied to g in time. */
  gWidth: number;
  density: string;
  /** How many independent copies are added in the random-variable mode. */
  n: number;
  /** How far t has gone across the view, 0 to 1. */
  progress: number;
  play: number;
  showNormal: boolean;
}

type P = Record<string, unknown>;
const isRandom = (p: P) => p.mode === 'random';
const notRandom = (p: P) => p.mode !== 'random';
const isTheorem = (p: P) => p.mode === 'theorem';

const shapeOptions = SHAPES.map((s) => ({ value: s.id, label: s.label }));

export default defineViz<Params>({
  id: 'convolution',
  title: 'Convolution',
  category: 'Signals & Systems',
  blurb:
    'Flip g, slide it to t, multiply by f, and take the area: that area is (f * g)(t). Slide t along and the output is traced out point by point. The same operation adds random variables and, in frequency, becomes plain multiplication.',
  defaults: {
    mode: 'signals',
    f: 'box',
    g: 'box',
    gWidth: 1,
    density: 'uniform',
    n: 2,
    progress: 0.45,
    play: 0,
    showNormal: true,
  },
  params: [
    {
      kind: 'select',
      key: 'mode',
      label: 'view',
      options: [
        { value: 'signals', label: 'flip and slide' },
        { value: 'random', label: 'sum of random variables' },
        { value: 'theorem', label: 'convolution theorem' },
      ],
      group: 'Mode',
    },
    { kind: 'select', key: 'f', label: 'signal f', options: shapeOptions, visibleWhen: notRandom, group: 'Signals' },
    {
      kind: 'select',
      key: 'g',
      label: 'signal g',
      options: shapeOptions,
      hint: 'A noisy step with a moving average as g is a smoothing filter.',
      visibleWhen: notRandom,
      group: 'Signals',
    },
    {
      kind: 'slider',
      key: 'gWidth',
      label: 'stretch g',
      min: 0.25,
      max: 3,
      step: 0.05,
      decimals: 2,
      hint: 'g(t/s). The moving average is also divided by s, so it keeps area 1.',
      visibleWhen: notRandom,
      group: 'Signals',
    },
    {
      kind: 'select',
      key: 'density',
      label: 'each X has density',
      options: DENSITIES.map((d) => ({ value: d.id, label: d.label })),
      visibleWhen: isRandom,
      group: 'Random variables',
    },
    {
      kind: 'slider',
      key: 'n',
      label: 'number added n',
      min: 2,
      max: 10,
      step: 1,
      decimals: 0,
      hint: 'f is the density of the first n − 1 added up; g is one more.',
      visibleWhen: isRandom,
      group: 'Random variables',
    },
    {
      kind: 'toggle',
      key: 'showNormal',
      label: 'normal with the same mean and variance',
      visibleWhen: isRandom,
      group: 'Random variables',
    },
    {
      kind: 'slider',
      key: 'progress',
      label: 'slide t',
      min: 0,
      max: 1,
      step: 0.001,
      decimals: 3,
      hint: 'Or drag the yellow handle under the top plot, or the dot on the output.',
      group: 'Slide',
    },
    { kind: 'action', key: 'play', label: 'play', group: 'Slide' },
  ],
  legend: [
    { color: 'data', mark: 'line', label: 'f(τ)', meaning: 'The first signal, drawn against τ. It stays put.' },
    {
      color: 'fit',
      mark: 'line',
      label: 'g(t − τ)',
      meaning: 'The second signal flipped left to right and slid so that its t = 0 point sits at τ = t.',
    },
    {
      color: 'reference',
      mark: 'band',
      label: 'product',
      meaning: 'f(τ)·g(t − τ), where the two overlap. Its area is (f * g)(t), the output at this t.',
    },
    {
      color: 'residual',
      mark: 'band',
      label: 'negative product',
      meaning: 'Where the product is below zero: that part of the area counts negative.',
      visibleWhen: (p) => notRandom(p) && p.f === 'noisy',
    },
    { color: 'highlight', mark: 'dot', label: 't', meaning: 'Where g has been slid to. Drag it.' },
    {
      color: 'reference',
      mark: 'line',
      label: '(f * g)(t)',
      meaning: 'The output, under the top plot on the same t axis: traced out up to the current t, one area per point.',
    },
    {
      color: 'secondary',
      mark: 'dashed',
      label: 'normal',
      meaning: 'The normal density with the same mean and variance as the sum. The sum’s density closes in on it as n grows: the central limit theorem.',
      visibleWhen: (p) => isRandom(p) && Boolean(p.showNormal),
    },
    {
      color: 'data',
      mark: 'line',
      label: '|F(ν)|',
      meaning: 'How much of each frequency ν f contains: the size of its Fourier transform.',
      visibleWhen: isTheorem,
    },
    { color: 'fit', mark: 'line', label: '|G(ν)|', meaning: 'The same for g.', visibleWhen: isTheorem },
    {
      color: 'reference',
      mark: 'line',
      label: '|F|·|G|',
      meaning: 'The two multiplied, frequency by frequency.',
      visibleWhen: isTheorem,
    },
    {
      color: 'highlight',
      mark: 'dot',
      label: 'spectrum of f * g',
      meaning: 'Computed separately, from the output curve itself. It lands on |F|·|G|: convolving in time is multiplying in frequency.',
      visibleWhen: isTheorem,
    },
  ],
  symbols: [
    { symbol: 't', meaning: 'Where the output is being computed: how far g has been slid.' },
    { symbol: 'τ', meaning: 'The variable integrated over, running along the top plot’s axis.' },
    { symbol: '(f * g)(t)', meaning: '∫ f(τ)·g(t − τ) dτ: the area of the product at this t.' },
    { symbol: 'area f, area g', meaning: 'The total signed area under each signal.' },
    {
      symbol: 'area f * g',
      meaning: 'Area under the output. Always area f × area g: every bit of f meets every bit of g once.',
    },
    {
      symbol: 'S_n',
      meaning: 'X₁ + … + X_n, n independent copies of X added. f is the density of S_(n−1), g of one more X.',
      visibleWhen: isRandom,
    },
    {
      symbol: 'E, Var',
      meaning: 'Mean and variance of S_n: n times those of one X, since means and (independent) variances add.',
      visibleWhen: isRandom,
    },
    {
      symbol: 'ν',
      meaning: 'Frequency, in cycles per unit of t.',
      visibleWhen: isTheorem,
    },
    {
      symbol: 'F(ν)',
      meaning: 'The Fourier transform ∫ f(t)e^(−2πiνt) dt, computed with the FFT. Only its size is drawn.',
      visibleWhen: isTheorem,
    },
  ],
  seeAlso: [
    {
      id: 'sampling-distributions',
      why: 'The density of a sum is a convolution: repeat it and the pile goes normal, which is the central limit theorem.',
    },
    {
      id: 'joint-distributions',
      why: 'The density of X + Y integrates the joint density along the lines x + y = t; for independent X, Y that is this integral.',
    },
    { id: 'fourier', why: 'The convolution theorem: under the Fourier transform, convolution becomes multiplication.' },
    {
      id: 'frequency-response',
      why: 'A linear time-invariant system convolves its input with its impulse response, so it multiplies each frequency by H(ν).',
    },
  ],
  View,
});
