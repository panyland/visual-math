import { defineViz } from '../types';
import { View } from './View';

export interface Params extends Record<string, unknown> {
  dist: string;
  sx: number;
  sy: number;
  rho: number;
  sep: number;
  /** Which variable is integrated out: 'y' slices at x₀ and gives f_X; 'x' slices at y₀ and gives f_Y. */
  out: string;
  /** Where the slice is: x₀ or y₀. */
  at: number;
  /** How far along the slice the integral has run, 0 to 1. */
  progress: number;
  play: number;
  sweep: number;
  showHeat: boolean;
  showContours: boolean;
  showWhole: boolean;
  showMean: boolean;
}

type P = Record<string, unknown>;
const isNormal = (p: P) => p.dist === 'normal';
const outY = (p: P) => p.out !== 'x';
const outX = (p: P) => p.out === 'x';

export default defineViz<Params>({
  id: 'joint-distributions',
  title: 'Joint, marginal and conditional distributions',
  category: 'Probability',
  blurb:
    'Slice the joint density along a line and add up what the slice holds: that area is the marginal at that point. Move the slice and the marginal is traced out. Divide the slice by its area and you have the conditional distribution.',
  defaults: {
    dist: 'normal',
    sx: 1,
    sy: 1,
    rho: 0.6,
    sep: 2.5,
    out: 'y',
    at: 0.8,
    progress: 1,
    play: 0,
    sweep: 0,
    showHeat: true,
    showContours: true,
    showWhole: false,
    showMean: false,
  },
  params: [
    {
      kind: 'select',
      key: 'dist',
      label: 'joint density',
      options: [
        { value: 'normal', label: 'correlated normal' },
        { value: 'mixture', label: 'two bumps' },
        { value: 'ring', label: 'ring' },
        { value: 'product', label: 'independent: skewed × normal' },
      ],
      hint: 'The ring is uncorrelated yet far from independent. The product is independent: every slice has the same shape.',
      group: 'Distribution',
    },
    { kind: 'slider', key: 'sx', label: 'σ_X', min: 0.5, max: 1.3, step: 0.05, visibleWhen: isNormal, group: 'Distribution' },
    { kind: 'slider', key: 'sy', label: 'σ_Y', min: 0.5, max: 1.3, step: 0.05, visibleWhen: isNormal, group: 'Distribution' },
    { kind: 'slider', key: 'rho', label: 'correlation ρ', min: -0.95, max: 0.95, step: 0.05, visibleWhen: isNormal, group: 'Distribution' },
    {
      kind: 'slider',
      key: 'sep',
      label: 'distance between the bumps',
      min: 0,
      max: 4,
      step: 0.05,
      visibleWhen: (p) => p.dist === 'mixture',
      group: 'Distribution',
    },
    {
      kind: 'select',
      key: 'out',
      label: 'integrate out',
      options: [
        { value: 'y', label: 'y: slice at x₀, gives f_X(x₀)' },
        { value: 'x', label: 'x: slice at y₀, gives f_Y(y₀)' },
      ],
      group: 'Slice',
    },
    {
      kind: 'slider',
      key: 'at',
      label: 'slice position',
      min: -4.5,
      max: 4.5,
      step: 0.01,
      decimals: 2,
      hint: 'Or drag the slice on the plot, or click where you want it.',
      group: 'Slice',
    },
    { kind: 'action', key: 'sweep', label: 'sweep the slice across', group: 'Slice' },
    {
      kind: 'slider',
      key: 'progress',
      label: 'run the integral along the slice',
      min: 0,
      max: 1,
      step: 0.001,
      decimals: 3,
      hint: 'Or drag the marker on the strip.',
      group: 'Integrate',
    },
    { kind: 'action', key: 'play', label: 'play', group: 'Integrate' },
    { kind: 'toggle', key: 'showHeat', label: 'heatmap', group: 'Show' },
    { kind: 'toggle', key: 'showContours', label: 'contours', group: 'Show' },
    { kind: 'toggle', key: 'showWhole', label: 'whole marginal', hint: 'Off, it is traced only up to the slice.', group: 'Show' },
    { kind: 'toggle', key: 'showMean', label: 'conditional mean curve', group: 'Show' },
  ],
  legend: [
    {
      color: 'highlight',
      mark: 'band',
      label: 'colour',
      meaning: 'The joint density f(x, y): dark purple is near 0, yellow is the peak. The total volume under it is 1.',
      visibleWhen: (p) => Boolean(p.showHeat),
    },
    {
      color: 'text',
      mark: 'line',
      label: 'contours',
      meaning: 'Where the density is 10%, 30%, 50%, 70% and 90% of its peak.',
      visibleWhen: (p) => Boolean(p.showContours),
    },
    {
      color: 'highlight',
      mark: 'line',
      label: 'slice',
      meaning: 'The line through the density being integrated: solid up to where the integral has run, dashed beyond. Drag it.',
    },
    {
      color: 'reference',
      mark: 'line',
      label: 'f_X, top',
      meaning: 'The marginal of X: the area under each vertical slice, traced from the left as the slice moves. The dot is the area so far.',
      visibleWhen: outY,
    },
    {
      color: 'reference',
      mark: 'line',
      label: 'f_Y, right',
      meaning: 'The marginal of Y: the area under each horizontal slice, traced from the bottom as the slice moves. The dot is the area so far.',
      visibleWhen: outX,
    },
    {
      color: 'secondary',
      mark: 'line',
      label: 'f_Y, right',
      meaning: 'The other marginal: the distribution of Y on its own, drawn whole.',
      visibleWhen: outY,
    },
    {
      color: 'secondary',
      mark: 'line',
      label: 'f_X, top',
      meaning: 'The other marginal: the distribution of X on its own, drawn whole.',
      visibleWhen: outX,
    },
    {
      color: 'text',
      mark: 'line',
      label: 'strip',
      meaning: 'The density along the slice. Its area so far is the marginal so far; its whole area is the marginal at the slice.',
    },
    { color: 'reference', mark: 'band', label: 'area', meaning: 'The integral so far along the slice.' },
    {
      color: 'fit',
      mark: 'band',
      label: 'conditional',
      meaning: 'The slice divided by its area, so that its own area is 1: the distribution given where the slice is.',
    },
    {
      color: 'secondary',
      mark: 'dashed',
      label: 'other marginal',
      meaning: 'Drawn over the conditional for comparison. If every conditional matches it, the two variables are independent.',
    },
    { color: 'fit', mark: 'line', label: 'mean', meaning: 'The conditional mean: the centre of the conditional distribution.' },
    {
      color: 'fit',
      mark: 'dashed',
      label: 'mean curve',
      meaning: 'The conditional mean at every slice position. For the normal it is a straight line: the regression line.',
      visibleWhen: (p) => Boolean(p.showMean),
    },
  ],
  symbols: [
    { symbol: 'f(x, y)', meaning: 'The joint density: how likely values near (x, y) are, per unit area.' },
    { symbol: 'f_X(x)', meaning: 'The marginal density of X: ∫ f(x, y) dy, the joint added up along y.' },
    { symbol: 'f_Y(y)', meaning: 'The marginal density of Y: ∫ f(x, y) dx, the joint added up along x.' },
    { symbol: 'f(y | x₀)', meaning: 'The conditional density of Y given X = x₀: f(x₀, y) / f_X(x₀).', visibleWhen: outY },
    { symbol: 'f(x | y₀)', meaning: 'The conditional density of X given Y = y₀: f(x, y₀) / f_Y(y₀).', visibleWhen: outX },
    { symbol: 'so far', meaning: 'The integral along the slice taken only up to the strip marker.' },
    { symbol: 'E[· | ·]', meaning: 'Conditional mean: the average of the conditional distribution.' },
    { symbol: 'sd(· | ·)', meaning: 'Conditional standard deviation: the spread of the conditional distribution.' },
    { symbol: 'σ_X, σ_Y, ρ', meaning: 'The normal’s standard deviations and correlation.', visibleWhen: isNormal },
  ],
  seeAlso: [
    {
      id: 'linear-regression-2d',
      why: 'For the normal, the conditional mean E[Y | x] is a straight line: the regression line of Y on X is exactly this curve.',
    },
  ],
  View,
});
