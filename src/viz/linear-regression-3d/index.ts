import { lazy } from 'react';
import { defineViz } from '../types';
import { profileOptions } from '../noiseProfiles';

/**
 * Loaded on demand. This is the only module that pulls in three.js, which is
 * larger than the rest of the app put together — importing it eagerly would
 * make every other visualization wait for a renderer it never uses.
 */
const View = lazy(() => import('./View').then((m) => ({ default: m.View })));

export interface Params extends Record<string, unknown> {
  count: number;
  noise: number;
  profile: string;
  b0: number;
  b1: number;
  b2: number;
  weighting: string;
  lambda: number;
  showTruePlane: boolean;
  showSticks: boolean;
  seed: number;
  regenerate: number;
}

export default defineViz<Params>({
  id: 'linear-regression-3d',
  title: 'Linear regression in 3D',
  category: 'Regression',
  blurb: 'With two inputs instead of one, the fit becomes a plane, and nothing else about it changes.',
  defaults: {
    count: 80,
    noise: 1.5,
    profile: 'constant',
    b0: 1,
    b1: 1.2,
    b2: -0.8,
    weighting: 'equal',
    lambda: 0,
    showTruePlane: true,
    showSticks: true,
    seed: 21,
    regenerate: 0,
  },
  params: [
    { kind: 'slider', key: 'b1', label: 'true b₁ (x₁)', min: -3, max: 3, step: 0.1, group: 'Data' },
    { kind: 'slider', key: 'b2', label: 'true b₂ (x₂)', min: -3, max: 3, step: 0.1, group: 'Data' },
    { kind: 'slider', key: 'b0', label: 'true intercept', min: -5, max: 5, step: 0.1, group: 'Data' },
    { kind: 'slider', key: 'count', label: 'points', min: 4, max: 400, step: 2, group: 'Data' },
    { kind: 'slider', key: 'noise', label: 'noise σ', min: 0, max: 6, step: 0.1, group: 'Data' },
    {
      kind: 'select',
      key: 'profile',
      label: 'noise shape',
      options: profileOptions,
      hint: 'How the spread changes across x₁. Rotate to sight down x₁ to see it.',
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
      ],
      hint: 'With weights on, a bigger dot counts for more.',
      group: 'Fit',
    },
    {
      kind: 'slider',
      key: 'lambda',
      label: 'ridge λ',
      min: 0,
      max: 100,
      step: 1,
      hint: 'Pulls b₁ and b₂ toward zero.',
      group: 'Fit',
    },

    { kind: 'toggle', key: 'showTruePlane', label: 'true plane', group: 'Show' },
    { kind: 'toggle', key: 'showSticks', label: 'gaps to the plane', group: 'Show' },
  ],
  legend: [
    { color: 'data', mark: 'dot', label: 'points', meaning: 'The data. Drag one up or down.' },
    {
      color: 'fit',
      mark: 'surface',
      label: 'fitted plane',
      meaning: 'The plane least squares chose.',
    },
    {
      color: 'reference',
      mark: 'surface',
      label: 'true plane',
      meaning: 'The plane the data was generated from, before noise.',
      visibleWhen: (p) => Boolean(p.showTruePlane),
    },
    {
      color: 'residual',
      mark: 'line',
      label: 'gaps',
      meaning: 'Straight up and down from each point to the plane. Not the shortest distance to it — least squares only measures error in y.',
      visibleWhen: (p) => Boolean(p.showSticks),
    },
  ],
  symbols: [
    { symbol: 'x₁, x₂', meaning: 'The two inputs, along the floor of the box.' },
    { symbol: 'y', meaning: 'What you predict. It runs up the vertical axis.' },
    { symbol: 'b₀', meaning: 'Intercept: y where both inputs are 0.' },
    { symbol: 'b₁', meaning: 'How much y changes when x₁ goes up by 1 and x₂ stays put.' },
    { symbol: 'b₂', meaning: 'The same for x₂.' },
    { symbol: 'R²', meaning: 'Share of the spread in y the plane accounts for. 1 is perfect.' },
    { symbol: 'RSS', meaning: 'Sum of the squared gaps. The plane makes this as small as it can.' },
    { symbol: 'RMSE', meaning: 'Typical size of one gap, in the units of y.' },
    { symbol: 'n', meaning: 'How many points.' },
    { symbol: 'df', meaning: 'Points left over after fitting: n minus the 3 numbers estimated.' },
    { symbol: 'se', meaning: 'Standard error: how far a b would move if you drew a new sample.' },
    { symbol: 'classical', meaning: 'The usual standard error. It assumes the noise is the same everywhere.' },
    { symbol: 'robust', meaning: 'A standard error that does not assume that.' },
    {
      symbol: 'weighted',
      meaning: 'The standard error of the weighted fit.',
      visibleWhen: (p) => p.weighting !== 'equal',
    },
    { symbol: 'λ', meaning: 'Ridge penalty. Bigger λ flattens the plane.' },
  ],
  seeAlso: [
    {
      id: 'linear-regression-2d',
      why: 'The same solve with one input instead of two.',
    },
  ],
  View,
});
