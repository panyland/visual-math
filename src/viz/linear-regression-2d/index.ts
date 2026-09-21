import { defineViz } from '../types';
import { profileOptions } from '../noiseProfiles';
import { View } from './View';

export interface Params extends Record<string, unknown> {
  count: number;
  noise: number;
  profile: string;
  slope: number;
  intercept: number;
  weighting: string;
  lambda: number;
  showResiduals: boolean;
  showResidualPanel: boolean;
  showWeights: boolean;
  showNoiseBand: boolean;
  showBand: boolean;
  showSurface: boolean;
  seed: number;
  regenerate: number;
}

const isWeighted = (p: Record<string, unknown>) => p.weighting !== 'equal';

export default defineViz<Params>({
  id: 'linear-regression-2d',
  title: 'Linear regression',
  category: 'Regression',
  blurb: 'The fitted line is the one that makes the squared vertical gaps to the points as small as possible.',
  defaults: {
    count: 40,
    noise: 1.6,
    profile: 'constant',
    slope: 1.2,
    intercept: 0.5,
    weighting: 'equal',
    lambda: 0,
    showResiduals: true,
    showResidualPanel: false,
    showWeights: true,
    showNoiseBand: false,
    showBand: false,
    showSurface: false,
    seed: 7,
    regenerate: 0,
  },
  params: [
    { kind: 'slider', key: 'count', label: 'points', min: 2, max: 300, step: 1, group: 'Data' },
    { kind: 'slider', key: 'slope', label: 'true slope', min: -3, max: 3, step: 0.1, group: 'Data' },
    { kind: 'slider', key: 'intercept', label: 'true intercept', min: -5, max: 5, step: 0.1, group: 'Data' },
    { kind: 'slider', key: 'noise', label: 'noise σ', min: 0, max: 5, step: 0.1, group: 'Data' },
    {
      kind: 'select',
      key: 'profile',
      label: 'noise shape',
      options: profileOptions,
      hint: 'How the spread changes across x. All shapes carry the same overall noise.',
      group: 'Data',
    },
    { kind: 'action', key: 'regenerate', label: 'new sample', group: 'Data' },

    {
      kind: 'select',
      key: 'weighting',
      label: 'weights',
      options: [
        { value: 'equal', label: 'equal — every point counts the same' },
        { value: 'true', label: 'true 1/σ² — the exact answer' },
        { value: 'estimated', label: 'estimated from the residuals' },
      ],
      hint: 'Quiet points should count for more. Equal weights is ordinary least squares.',
      group: 'Fit',
    },
    {
      kind: 'slider',
      key: 'lambda',
      label: 'ridge λ',
      min: 0,
      max: 200,
      step: 1,
      hint: 'Pulls the slope toward zero. The intercept is left alone.',
      group: 'Fit',
    },

    { kind: 'toggle', key: 'showResiduals', label: 'gaps to the line', group: 'Show' },
    { kind: 'toggle', key: 'showNoiseBand', label: 'true noise band', group: 'Show' },
    { kind: 'toggle', key: 'showBand', label: 'confidence band', group: 'Show' },
    { kind: 'toggle', key: 'showResidualPanel', label: 'residual panel', group: 'Show' },
    {
      kind: 'toggle',
      key: 'showWeights',
      label: 'weight panel',
      visibleWhen: isWeighted,
      group: 'Show',
    },
    { kind: 'toggle', key: 'showSurface', label: 'error surface', group: 'Show' },
  ],
  legend: [
    { color: 'data', mark: 'dot', label: 'points', meaning: 'The data. Drag any one of them.' },
    { color: 'fit', mark: 'line', label: 'fitted line', meaning: 'The line least squares chose.' },
    {
      color: 'neutral',
      mark: 'dashed',
      label: 'unweighted fit',
      meaning: 'What the line would be if every point counted the same.',
      visibleWhen: isWeighted,
    },
    {
      color: 'reference',
      mark: 'dashed',
      label: 'true line',
      meaning: 'The line the data was generated from, before noise.',
    },
    {
      color: 'residual',
      mark: 'dashed',
      label: 'gaps',
      meaning: 'The vertical distance from each point to the line. Least squares makes the sum of their squares as small as it can.',
      visibleWhen: (p) => Boolean(p.showResiduals),
    },
    {
      color: 'reference',
      mark: 'band',
      label: 'noise band',
      meaning: 'Where about 95% of points should land, given the noise used to make them.',
      visibleWhen: (p) => Boolean(p.showNoiseBand),
    },
    {
      color: 'fit',
      mark: 'band',
      label: 'confidence band',
      meaning: 'How far the line itself could shift if you drew a new sample.',
      visibleWhen: (p) => Boolean(p.showBand),
    },
    {
      color: 'secondary',
      mark: 'stem',
      label: 'weights',
      meaning: 'How much each point counts. Tall means the line follows it closely.',
      visibleWhen: (p) => isWeighted(p) && Boolean(p.showWeights),
    },
    {
      color: 'highlight',
      mark: 'dot',
      label: 'fit marker',
      meaning: 'On the error surface, the pair of b₀ and b₁ that was chosen.',
      visibleWhen: (p) => Boolean(p.showSurface),
    },
  ],
  symbols: [
    { symbol: 'x, y', meaning: 'The two measurements. x is what you know, y is what you predict.' },
    { symbol: 'b₀', meaning: 'Intercept: the value of y where the line crosses x = 0.' },
    { symbol: 'b₁', meaning: 'Slope: how much y changes when x goes up by 1.' },
    { symbol: 'R²', meaning: 'Share of the spread in y the line accounts for. 1 is perfect, 0 is no better than a flat line.' },
    { symbol: 'RSS', meaning: 'Sum of the squared gaps. This is the number being made as small as possible.' },
    { symbol: 'n', meaning: 'How many points.' },
    { symbol: 'σ, σ(x)', meaning: 'Noise: the typical size of the random wobble added to y. The noise shape lets it change with x.' },
    {
      symbol: 'se',
      meaning: 'Standard error: how far b₀ or b₁ would typically move if you drew a new sample.',
    },
    {
      symbol: 'classical',
      meaning: 'The usual standard error. It assumes the noise is the same everywhere.',
    },
    {
      symbol: 'robust',
      meaning: 'A standard error that does not assume that. When it differs a lot from the classical one, the classical one is wrong.',
    },
    {
      symbol: 'weighted',
      meaning: 'The standard error of the weighted fit. Correct weights make it smaller.',
      visibleWhen: isWeighted,
    },
    { symbol: 'λ', meaning: 'Ridge penalty. Bigger λ pulls the slope toward zero.' },
  ],
  seeAlso: [
    {
      id: 'polynomial-regression',
      why: 'The same solve with more columns: x², x³ and so on alongside x.',
    },
    {
      id: 'linear-regression-3d',
      why: 'The same solve with a second input, so the line becomes a plane.',
    },
  ],
  View,
});
