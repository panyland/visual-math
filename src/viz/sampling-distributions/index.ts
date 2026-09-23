import { defineViz } from '../types';
import { View } from './View';
import { POPULATIONS, STATISTICS } from '../../core/math/sampling';

export interface Params extends Record<string, unknown> {
  population: string;
  /** Size of one sample. */
  n: number;
  statistic: string;
  /**
   * How many times the experiment has been repeated.
   *
   * State rather than a control: the buttons below move it, and because
   * replicate k depends only on (seed, k) the whole pile is a function of the
   * parameters, so a deep link reproduces it exactly.
   */
  replicates: number;
  /** A different world: every sample is redrawn. */
  seed: number;
  drawOne: number;
  run: number;
  reset: number;
  showNormal: boolean;
  showSE: boolean;
  zoomPile: boolean;
  showCI: boolean;
}

const isMean = (p: Record<string, unknown>) => p.statistic === 'mean';

export default defineViz<Params>({
  id: 'sampling-distributions',
  title: 'Sampling distributions and the CLT',
  category: 'Probability',
  blurb:
    'One sample gives one number, and that number is itself random. Draw the sample again and again and the estimates pile up into a distribution of their own — narrower than the population by √n, and normal whatever shape the data came from.',
  defaults: {
    population: 'exponential',
    n: 10,
    statistic: 'mean',
    replicates: 0,
    seed: 1,
    drawOne: 0,
    run: 0,
    reset: 0,
    showNormal: true,
    showSE: true,
    zoomPile: false,
    showCI: false,
  },
  params: [
    {
      kind: 'select',
      key: 'population',
      label: 'population',
      options: POPULATIONS.map((p) => ({ value: p.id, label: p.label })),
      hint: 'Every shape here has mean 0 and standard deviation 1, so only the shape changes.',
      group: 'Population',
    },
    {
      kind: 'slider',
      key: 'n',
      label: 'sample size n',
      min: 2,
      max: 200,
      step: 1,
      decimals: 0,
      hint: 'How many values go into one sample. The pile should narrow by √n.',
      group: 'Sample',
    },
    {
      kind: 'select',
      key: 'statistic',
      label: 'statistic',
      options: STATISTICS.map((s) => ({ value: s.id, label: s.label })),
      hint: 'The one number computed from each sample.',
      group: 'Sample',
    },
    { kind: 'action', key: 'drawOne', label: 'draw one sample', group: 'Repeat' },
    { kind: 'action', key: 'run', label: 'run 600 more', group: 'Repeat' },
    { kind: 'action', key: 'reset', label: 'empty the pile', group: 'Repeat' },
    {
      kind: 'number',
      key: 'seed',
      label: 'seed',
      min: 1,
      max: 9999,
      step: 1,
      hint: 'A different world: the same experiment with different luck.',
      group: 'Repeat',
    },
    { kind: 'toggle', key: 'showNormal', label: 'normal the theory predicts', group: 'Show' },
    { kind: 'toggle', key: 'showSE', label: '±1 standard error band', group: 'Show' },
    {
      kind: 'toggle',
      key: 'zoomPile',
      label: 'zoom the pile',
      hint: 'Off, the pile shares the population’s axis, so the narrowing is visible. On, it fills the width.',
      group: 'Show',
    },
    {
      kind: 'toggle',
      key: 'showCI',
      label: 'confidence intervals',
      hint: 'One interval per repeat, from that sample alone. Only for the mean.',
      visibleWhen: isMean,
      group: 'Show',
    },
  ],
  legend: [
    {
      color: 'data',
      mark: 'line',
      label: 'population',
      meaning: 'The shape every sample is drawn from. The area under it is 1: it is a density, not counts.',
    },
    {
      color: 'secondary',
      mark: 'dot',
      label: 'this sample',
      meaning: 'The n values drawn for the most recent repeat, laid out under the population they came from.',
    },
    {
      color: 'reference',
      mark: 'dashed',
      label: 'true value',
      meaning: 'The number in the population the statistic is trying to estimate. It never moves.',
    },
    {
      color: 'highlight',
      mark: 'line',
      label: 'this estimate',
      meaning: 'The one number this sample produced. It is the dot that just landed in the pile below.',
    },
    {
      color: 'fit',
      mark: 'dot',
      label: 'one repeat',
      meaning:
        'One dot per repeat of the whole experiment: draw a fresh sample, compute the estimate, drop it in. The pile of them is the sampling distribution.',
    },
    {
      color: 'reference',
      mark: 'line',
      label: 'predicted normal',
      meaning:
        'The bell the theory says the pile should settle into: centred on the true value, as wide as the standard error. Scaled to counts, so it can be compared with the dots directly.',
      visibleWhen: (p) => Boolean(p.showNormal),
    },
    {
      color: 'secondary',
      mark: 'band',
      label: '±1 standard error',
      meaning: 'One standard error either side of the true value. About two thirds of the dots should land inside it.',
      visibleWhen: (p) => Boolean(p.showSE),
    },
    {
      color: 'reference',
      mark: 'line',
      label: 'interval that covers',
      meaning: 'A 95% confidence interval, computed from one sample alone, that does contain the true value.',
      visibleWhen: (p) => Boolean(p.showCI) && isMean(p),
    },
    {
      color: 'residual',
      mark: 'line',
      label: 'interval that misses',
      meaning:
        'An interval that does not contain the true value. About 1 in 20 should miss — that is what "95% confident" claims, and nothing about a single interval says which kind it is.',
      visibleWhen: (p) => Boolean(p.showCI) && isMean(p),
    },
  ],
  symbols: [
    { symbol: 'n', meaning: 'How many values are in one sample.' },
    { symbol: 'repeats', meaning: 'How many times the whole experiment has been run so far.' },
    { symbol: 'estimate', meaning: 'The statistic computed from the most recent sample.' },
    { symbol: 'true value', meaning: 'What the statistic estimates, computed from the population itself.' },
    {
      symbol: 'SE predicted',
      meaning: 'The spread the formula says the estimates should have: σ/√n for the mean.',
    },
    {
      symbol: 'spread seen',
      meaning: 'The standard deviation of the estimates piled up so far. It should approach the prediction.',
    },
    {
      symbol: 'coverage',
      meaning: 'The fraction of intervals so far that contain the true value. It should settle near 95%.',
      visibleWhen: (p) => Boolean(p.showCI) && isMean(p),
    },
    {
      symbol: 'off scale',
      meaning: 'Estimates that landed outside the drawn range. They are counted but not drawn.',
    },
  ],
  seeAlso: [
    {
      id: 'linear-regression-2d',
      why: 'Its standard errors are this same claim about a slope: draw the data again, and this is how far the estimate would move.',
    },
  ],
  View,
});
