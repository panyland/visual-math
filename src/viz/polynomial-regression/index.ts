import { defineViz } from '../types';
import { View } from './View';

export interface Params extends Record<string, unknown> {
  count: number;
  noise: number;
  seed: number;
  degree: number;
  lambda: number;
  signal: string;
  holdout: boolean;
  showTruth: boolean;
  regenerate: number;
}

export default defineViz<Params>({
  id: 'polynomial-regression',
  title: 'Polynomial regression',
  category: 'Regression',
  blurb: 'Raise the degree and the curve fits the points you have better while predicting new ones worse.',
  defaults: {
    count: 20,
    noise: 0.6,
    seed: 3,
    degree: 3,
    lambda: 0,
    signal: 'sine',
    holdout: true,
    showTruth: true,
    regenerate: 0,
  },
  params: [
    {
      kind: 'slider',
      key: 'degree',
      label: 'degree',
      min: 0,
      max: 15,
      step: 1,
      hint: 'Highest power of x in the curve. Degree 1 is a straight line.',
      group: 'Fit',
    },
    {
      kind: 'slider',
      key: 'lambda',
      label: 'ridge λ',
      min: 0,
      max: 10,
      step: 0.05,
      hint: 'Holds the coefficients down, which calms a high degree without lowering it.',
      group: 'Fit',
    },
    {
      kind: 'select',
      key: 'signal',
      label: 'true shape',
      options: [
        { value: 'sine', label: 'wave' },
        { value: 'cubic', label: 'cubic' },
        { value: 'step', label: 'step' },
        { value: 'exp', label: 'exponential' },
      ],
      group: 'Data',
    },
    { kind: 'slider', key: 'count', label: 'points', min: 4, max: 120, step: 1, group: 'Data' },
    { kind: 'slider', key: 'noise', label: 'noise σ', min: 0, max: 2, step: 0.05, group: 'Data' },
    { kind: 'action', key: 'regenerate', label: 'new sample', group: 'Data' },

    {
      kind: 'toggle',
      key: 'holdout',
      label: 'hold back 30% of points',
      hint: 'Kept out of the fit, so they can test it honestly.',
      group: 'Show',
    },
    { kind: 'toggle', key: 'showTruth', label: 'true shape', group: 'Show' },
  ],
  legend: [
    {
      color: 'data',
      mark: 'dot',
      label: 'training points',
      meaning: 'Used to fit the curve. Drag any of them.',
    },
    {
      color: 'highlight',
      mark: 'hollow',
      label: 'held-back points',
      meaning: 'Not used to fit. They test whether the curve predicts anything.',
      visibleWhen: (p) => Boolean(p.holdout),
    },
    { color: 'fit', mark: 'line', label: 'fitted curve', meaning: 'The curve least squares chose.' },
    {
      color: 'reference',
      mark: 'dashed',
      label: 'true shape',
      meaning: 'The shape the data was generated from, before noise.',
      visibleWhen: (p) => Boolean(p.showTruth),
    },
    {
      color: 'data',
      mark: 'line',
      label: 'training error',
      meaning: 'On the lower plot: error on the points used to fit. It always falls as degree rises.',
      visibleWhen: (p) => Boolean(p.holdout),
    },
    {
      color: 'residual',
      mark: 'line',
      label: 'test error',
      meaning: 'On the lower plot: error on the held-back points. It falls, then turns and climbs.',
      visibleWhen: (p) => Boolean(p.holdout),
    },
    {
      color: 'highlight',
      mark: 'dashed',
      label: 'current degree',
      meaning: 'Where the degree slider is sitting.',
      visibleWhen: (p) => Boolean(p.holdout),
    },
  ],
  symbols: [
    { symbol: 'x, y', meaning: 'The two measurements. x is what you know, y is what you predict.' },
    { symbol: 'degree', meaning: 'Highest power of x. Degree 1 is a line, 2 a parabola, and so on.' },
    {
      symbol: 'parameters',
      meaning: 'How many numbers the curve has to play with: degree plus 1.',
    },
    {
      symbol: 'train MSE',
      meaning: 'Average squared error on the points used to fit. Always falls as degree rises.',
    },
    {
      symbol: 'test MSE',
      meaning: 'Average squared error on the held-back points. This is the number that matters.',
    },
    { symbol: 'train R²', meaning: 'Share of the spread the curve accounts for on the fitted points. Reaches 1 when the curve threads every one.' },
    { symbol: 'train n', meaning: 'How many points the curve was fitted on, after holding some back.' },
    { symbol: 'σ', meaning: 'Noise: the typical size of the random wobble added to y.' },
    { symbol: 'λ', meaning: 'Ridge penalty. Bigger λ keeps the curve from swinging.' },
    { symbol: 'log₁₀', meaning: 'The lower plot is on a log scale: each step down is ten times less error.' },
  ],
  seeAlso: [
    {
      id: 'linear-regression-2d',
      why: 'The same solve. A straight line is this with the degree slider at 1.',
    },
  ],
  View,
});
