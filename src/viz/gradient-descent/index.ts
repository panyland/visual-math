import { defineViz } from '../types';
import { View } from './View';
import { LANDSCAPE_IDS, LANDSCAPE_LABELS } from './presets';

export interface Params extends Record<string, unknown> {
  preset: string;
  /** Stretched bowl only: the condition number λmax/λmin. */
  kappa: number;
  method: string;
  /** The step size as αλmax, with λmax the largest curvature at the minimum: 2 is the stability limit. */
  alphaL: number;
  beta: number;
  /** Start point as fractions across the domain. Set by dragging. */
  u: number;
  v: number;
  /** The iterate being examined. */
  k: number;
  play: number;
  showModel: boolean;
  showCompare: boolean;
}

type P = Record<string, unknown>;
const on = (key: keyof Params) => (p: P) => Boolean(p[key]);

export const MAX_ITER = 100;

export default defineViz<Params>({
  id: 'gradient-descent',
  title: 'Gradient descent',
  category: 'Optimization',
  blurb:
    'Gradient descent steps straight downhill, square to the contour, with one step size for every direction. On a stretched bowl the steep direction caps that step size and the flat direction then crawls, so the path zigzags across the valley. Momentum carries speed from step to step and so moves faster along the valley.',
  defaults: {
    preset: 'bowl',
    kappa: 20,
    method: 'gd',
    alphaL: 1.8,
    beta: 0.8,
    u: 0.15,
    v: 0.78,
    k: 0,
    play: 0,
    showModel: true,
    showCompare: false,
  },
  params: [
    {
      kind: 'select',
      key: 'preset',
      label: 'landscape',
      options: LANDSCAPE_IDS.map((id) => ({ value: id, label: LANDSCAPE_LABELS[id] })),
      group: 'Problem',
    },
    {
      kind: 'slider',
      key: 'kappa',
      label: 'stretch κ',
      min: 1,
      max: 100,
      step: 1,
      hint: 'Condition number λmax/λmin. 1 is a round bowl.',
      group: 'Problem',
      visibleWhen: (p) => p.preset === 'bowl',
    },
    {
      kind: 'select',
      key: 'method',
      label: 'method',
      options: [
        { value: 'gd', label: 'Gradient descent' },
        { value: 'momentum', label: 'Momentum' },
      ],
      group: 'Method',
    },
    {
      kind: 'slider',
      key: 'alphaL',
      label: 'step size αλmax',
      min: 0.05,
      max: 2.5,
      step: 0.01,
      hint: 'α times the largest curvature at the minimum. Above 2 the steep direction overshoots more each step.',
      group: 'Method',
    },
    {
      kind: 'slider',
      key: 'beta',
      label: 'momentum β',
      min: 0,
      max: 0.98,
      step: 0.01,
      hint: 'How much of the last step carries into the next. 0 is plain gradient descent.',
      group: 'Method',
      visibleWhen: (p) => p.method === 'momentum',
    },
    {
      kind: 'slider',
      key: 'k',
      label: 'iterate k',
      min: 0,
      max: MAX_ITER,
      step: 1,
      hint: 'Which step to examine. Or click the strip under the map. Drag the white ring to move the start.',
      group: 'Run',
    },
    { kind: 'action', key: 'play', label: 'play the run', group: 'Run' },
    { kind: 'toggle', key: 'showModel', label: 'local model at the iterate', group: 'Show' },
    { kind: 'toggle', key: 'showCompare', label: 'compare with the other method', group: 'Show' },
  ],
  legend: [
    {
      color: 'reference',
      mark: 'surface',
      label: 'map',
      meaning: 'f(x, y) seen from above, coloured by height: purple low, yellow high. The grey lines are its contours.',
    },
    { color: 'text', mark: 'hollow', label: 'start', meaning: 'Where both runs begin. Drag it.' },
    { color: 'data', mark: 'line', label: 'gradient descent', meaning: 'The path of x ← x − α∇f, one dot per step.' },
    { color: 'reference', mark: 'line', label: 'momentum', meaning: 'The path of v ← βv − α∇f, x ← x + v.' },
    {
      color: 'neutral',
      mark: 'line',
      label: 'other method',
      meaning: 'The method not selected, from the same start, drawn faint.',
      visibleWhen: on('showCompare'),
    },
    { color: 'highlight', mark: 'dot', label: 'iterate xₖ', meaning: 'The step being examined.' },
    {
      color: 'text',
      mark: 'line',
      label: '−∇f',
      meaning: 'Straight downhill at xₖ, square to the contour. Gradient descent steps along it. Drawn at a fixed length; only its direction matters here.',
    },
    {
      color: 'secondary',
      mark: 'line',
      label: 'local model',
      meaning:
        'Contours of the quadratic f(xₖ) + ∇f·d + ½dᵀHd that fits f at xₖ. The outer one passes through xₖ. On a stretched bowl they are long, thin ellipses, and −∇f points across them rather than at their centre.',
      visibleWhen: on('showModel'),
    },
    { color: 'reference', mark: 'dot', label: 'minimum x*', meaning: 'The lowest point of f.' },
    {
      color: 'data',
      mark: 'line',
      label: 'convergence strip',
      meaning: 'Under the map: log₁₀(f(xₖ) − f*) against k. A straight falling line means the error shrinks by the same factor each step.',
    },
  ],
  symbols: [
    { symbol: 'xₖ', meaning: 'The point after k steps.' },
    { symbol: 'f*, x*', meaning: 'The lowest value of f and where it is.' },
    { symbol: '∇f', meaning: 'The gradient: uphill, with length equal to the steepness.' },
    { symbol: 'H', meaning: 'The Hessian, the 2×2 of second derivatives: how f curves.' },
    { symbol: 'λmax, λmin', meaning: 'The largest and smallest eigenvalues of H at x*: the steepest and flattest curvature.' },
    { symbol: 'κ', meaning: 'λmax/λmin, the condition number: how stretched the bowl is. 1 is round.' },
    { symbol: 'α', meaning: 'The step size.' },
    {
      symbol: 'αλmax',
      meaning: 'The step size measured against the curvature at the minimum. Gradient descent is stable near the minimum only while this is below 2.',
    },
    { symbol: 'β', meaning: 'Momentum: the share of the previous step that is kept.' },
    {
      symbol: 'error per step',
      meaning: 'Near x*, how much the distance along the steepest and the flattest direction is multiplied by each step. Below 1 shrinks; above 1 grows.',
    },
  ],
  seeAlso: [
    {
      id: 'hessian',
      why: 'The curvatures λmax and λmin that cap α and set the crawl are the Hessian’s eigenvalues, and the ellipses of the local model are the ones drawn there.',
    },
    {
      id: 'linear-regression-2d',
      why: 'Its error surface is a quadratic bowl in (b₀, b₁). Gradient descent on it is this stretched bowl.',
    },
  ],
  View,
});
