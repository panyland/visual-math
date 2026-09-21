import { defineViz } from '../types';
import { View } from './View';
import { CURVE_PRESETS, curveParamDefaults } from '../calculus/curves';
import { FIELDS } from '../calculus/fields';

export interface Params extends Record<string, unknown> {
  field: string;
  preset: string;
  /** Walk the curve from its end back to its start. */
  reverse: boolean;
  /** How far t has gone from a to b, 0 to 1. */
  progress: number;
  play: number;
  showTangential: boolean;
}

type P = Record<string, unknown>;
const is = (...ids: string[]) => (p: P) => ids.includes(String(p.preset));

export default defineViz<Params>({
  id: 'flux-integral',
  title: 'Flux across a curve',
  category: 'Multivariable Calculus',
  blurb:
    'Flux is how much of a flow crosses a curve. At each point only the part of F along the normal n gets across; adding it up along the curve gives Φ, the shaded area under the strip.',
  defaults: {
    field: 'uniform',
    preset: 'circle',
    reverse: false,
    progress: 0.3,
    play: 0,
    showTangential: false,
    ...curveParamDefaults(),
  },
  params: [
    {
      kind: 'select',
      key: 'field',
      label: 'field',
      options: FIELDS.map((f) => ({ value: f.id, label: f.label })),
      group: 'Field',
    },
    {
      kind: 'select',
      key: 'preset',
      label: 'curve',
      options: CURVE_PRESETS.map((c) => ({ value: c.id, label: c.label })),
      hint: 'Drag the grey handles on the plot to reshape it.',
      group: 'Curve',
    },
    {
      kind: 'toggle',
      key: 'reverse',
      label: 'reverse direction',
      hint: 'n is always on the right, so walking the other way turns n round and flips the sign of Φ.',
      group: 'Curve',
    },
    {
      kind: 'slider',
      key: 'progress',
      label: 'progress',
      min: 0,
      max: 1,
      step: 0.001,
      decimals: 3,
      hint: 't = a + progress·(b − a). Or drag the yellow point, or the marker under the plot.',
      group: 'Walk',
    },
    { kind: 'action', key: 'play', label: 'play', group: 'Walk' },
    { kind: 'toggle', key: 'showTangential', label: 'part along the curve', group: 'Show' },
  ],
  legend: [
    { color: 'neutral', mark: 'line', label: 'field F', meaning: 'Faint arrows: the direction of the flow at each place, longer where it is stronger.' },
    {
      color: 'neutral',
      mark: 'line',
      label: 'path',
      meaning: 'The whole curve, with an arrowhead showing which way t walks it.',
    },
    {
      color: 'fit',
      mark: 'line',
      label: 'walked, crossing to the n side',
      meaning: 'The part walked so far where F·n > 0: the flow crosses the curve in the direction of n.',
    },
    {
      color: 'data',
      mark: 'line',
      label: 'walked, crossing back',
      meaning: 'The part walked so far where F·n < 0: the flow crosses the other way, against n.',
    },
    {
      color: 'text',
      mark: 'line',
      label: 'walked, nothing crossing',
      meaning: 'Where F·n = 0: the flow runs along the curve, or is zero.',
    },
    { color: 'highlight', mark: 'dot', label: 'r(t)', meaning: 'Where the point is at time t. Drag it along the curve.' },
    {
      color: 'secondary',
      mark: 'line',
      label: 'F',
      meaning:
        'The field at the point. Labelled 2F, F/2, … when drawn at that multiple of its length to fit; the factor stays fixed along the whole curve.',
    },
    {
      color: 'reference',
      mark: 'line',
      label: 'n',
      meaning:
        'The unit normal, on the right of the direction of travel. On a closed curve walked counter-clockwise it points out, so Φ is the net outflow.',
    },
    {
      color: 'fit',
      mark: 'line',
      label: '(F·n)n',
      meaning:
        'The thick arrow: the part of F along n, the only part that gets across the curve. Orange when it points with n, blue when against. Drawn at the same factor as F.',
    },
    {
      color: 'text',
      mark: 'dashed',
      label: 'drop line',
      meaning: 'From the tip of F straight across to the line of n: what it cuts off is (F·n)n.',
    },
    {
      color: 'neutral',
      mark: 'line',
      label: '(F·T)T',
      meaning: 'The part of F along the curve. It slides along the curve and carries nothing across.',
      visibleWhen: (p) => Boolean(p.showTangential),
    },
    {
      color: 'text',
      mark: 'dot',
      label: 'handles',
      meaning: 'Drag to reshape the curve. The letter beside each is the number it sets (see Symbols).',
    },
    {
      color: 'neutral',
      mark: 'dashed',
      label: 'control polygon',
      meaning: 'P₀P₁P₂P₃. The curve leaves P₀ heading toward P₁ and arrives at P₃ from the direction of P₂.',
      visibleWhen: is('bezier'),
    },
    {
      color: 'text',
      mark: 'line',
      label: 'strip graph',
      meaning: 'Under the plot: F·n |r′(t)| at each t, how fast flow is crossing per unit of t.',
    },
    {
      color: 'fit',
      mark: 'band',
      label: 'area above 0',
      meaning: 'Flow crossing to the n side. It adds to Φ.',
    },
    {
      color: 'data',
      mark: 'band',
      label: 'area below 0',
      meaning: 'Flow crossing back. It takes away from Φ.',
    },
    {
      color: 'highlight',
      mark: 'line',
      label: 'marker',
      meaning: 'The current t on the strip graph. Drag it, or click the strip to jump there.',
    },
  ],
  symbols: [
    { symbol: 't', meaning: 'The parameter: think of it as time. It runs from a to b.' },
    { symbol: 'a, b', meaning: 'Where t starts and ends for this curve.' },
    { symbol: 'r(t)', meaning: 'The point on the curve at time t, as (x, y).' },
    { symbol: 'r′(t)', meaning: 'The velocity (x′, y′). Its length |r′(t)| is the speed.' },
    { symbol: 'F = (P, Q)', meaning: 'The vector field: the flow at each point, with x part P and y part Q.' },
    {
      symbol: 'n(t)',
      meaning: 'The unit normal on the right of the direction of travel: n = (y′, −x′)/|r′|.',
    },
    {
      symbol: 'T(t)',
      meaning: 'The unit tangent r′/|r′|, the direction of travel.',
      visibleWhen: (p) => Boolean(p.showTangential),
    },
    {
      symbol: 'F·n',
      meaning: 'How strongly the flow crosses the curve at the point: positive toward the n side, negative back.',
    },
    {
      symbol: 'ds = |r′(t)| dt',
      meaning: 'The length of curve covered in a small time dt. Flux is F·n per unit length, times length.',
    },
    {
      symbol: 'F·n |r′|',
      meaning: 'The strip graph. It works out to P·y′ − Q·x′.',
    },
    { symbol: 'Φ(t)', meaning: 'Flux so far: ∫ₐᵗ F·n |r′(τ)| dτ, the net flow across the curve from r(a) to r(t).' },
    { symbol: 'Φ', meaning: 'The total flux, Φ(b): the net flow across the whole curve.' },
    { symbol: 'τ', meaning: 'The variable inside the integral, running from a up to t, so that t can be the upper limit.' },
    { symbol: 'div F', meaning: '∂P/∂x + ∂Q/∂y: how much flow a small patch sends out, per unit area.' },
    { symbol: 'c', meaning: 'The centre.', visibleWhen: is('circle', 'ellipse', 'spiral', 'figure-eight') },
    { symbol: 'R', meaning: 'The radius.', visibleWhen: is('circle') },
    { symbol: 'R', meaning: 'The radius of the rolling wheel whose rim traces the arch.', visibleWhen: is('cycloid') },
    { symbol: 'P', meaning: 'Where the arch starts, at t = 0.', visibleWhen: is('cycloid') },
    { symbol: 'A, B', meaning: 'Half the width and half the height of the curve.', visibleWhen: is('ellipse', 'figure-eight') },
    { symbol: 'P₀, P₁', meaning: 'The ends: P₀ at t = 0, P₁ at t = 1.', visibleWhen: is('segment') },
    {
      symbol: 'V, w, h',
      meaning: 'V is the vertex, at t = 0. The end handle is V + (w, h), the point at t = 1.',
      visibleWhen: is('parabola'),
    },
    {
      symbol: 'k',
      meaning: 'How far the spiral moves out per radian turned. Its handle is the outer end, at t = 4π.',
      visibleWhen: is('spiral'),
    },
    {
      symbol: 'P₀ … P₃',
      meaning: 'The control points of the Bézier curve. It starts at P₀ and ends at P₃, pulled toward P₁ and P₂.',
      visibleWhen: is('bezier'),
    },
  ],
  View,
});
