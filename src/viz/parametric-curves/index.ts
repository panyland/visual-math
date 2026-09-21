import { defineViz } from '../types';
import { View } from './View';
import { CURVE_PRESETS, curveParamDefaults } from '../calculus/curves';

export interface Params extends Record<string, unknown> {
  preset: string;
  /** How far t has gone from a to b, 0 to 1. The slider cannot use t itself: every curve has its own [a, b]. */
  progress: number;
  play: number;
  showAcceleration: boolean;
  /** Walk the same path on the clock t → φ(t). */
  retime: boolean;
}

type P = Record<string, unknown>;
const is = (...ids: string[]) => (p: P) => ids.includes(String(p.preset));

export default defineViz<Params>({
  id: 'parametric-curves',
  title: 'Parametric curves',
  category: 'Multivariable Calculus',
  blurb:
    'A curve is a point moving with time t. Its speed is the length of the velocity r′(t), and adding up speed × time gives the length travelled: the shaded area under the speed graph.',
  defaults: {
    preset: 'circle',
    progress: 0.3,
    play: 0,
    showAcceleration: false,
    retime: false,
    ...curveParamDefaults(),
  },
  params: [
    {
      kind: 'select',
      key: 'preset',
      label: 'curve',
      options: CURVE_PRESETS.map((c) => ({ value: c.id, label: c.label })),
      hint: 'Drag the orange handles on the plot to reshape it.',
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
    {
      kind: 'toggle',
      key: 'retime',
      label: 'same path, different speed',
      hint: 'Walks the same path on a different clock: slow at the start, fast at the end.',
      group: 'Walk',
    },
    { kind: 'toggle', key: 'showAcceleration', label: 'acceleration r″', group: 'Show' },
  ],
  legend: [
    { color: 'neutral', mark: 'line', label: 'path', meaning: 'The whole curve: every point r(t) for t from a to b.' },
    {
      color: 'reference',
      mark: 'line',
      label: 'walked so far',
      meaning: 'The part from t = a up to the current t. Its length is s(t).',
    },
    { color: 'highlight', mark: 'dot', label: 'r(t)', meaning: 'Where the point is at time t. Drag it along the curve.' },
    {
      color: 'data',
      mark: 'line',
      label: 'r′(t)',
      meaning:
        'The velocity: it points the way the point is moving, along the curve, and its length is the speed. Labelled r′/2, r′/4, … when it is drawn at that fraction of its length to fit; the factor stays fixed along the whole curve.',
    },
    {
      color: 'secondary',
      mark: 'line',
      label: 'r″(t)',
      meaning:
        'The acceleration: how the velocity is changing. Its part along the curve changes the speed; its part across the curve bends the path. Labelled r″/2, r″/4 … when drawn shorter to fit, like r′.',
      visibleWhen: (p) => Boolean(p.showAcceleration),
    },
    {
      color: 'fit',
      mark: 'dot',
      label: 'handles',
      meaning: 'Drag to reshape the curve. The letter beside each is the number it sets (see Symbols).',
    },
    {
      color: 'fit',
      mark: 'dashed',
      label: 'control polygon',
      meaning: 'P₀P₁P₂P₃. The curve leaves P₀ heading toward P₁ and arrives at P₃ from the direction of P₂.',
      visibleWhen: is('bezier'),
    },
    {
      color: 'data',
      mark: 'line',
      label: 'speed graph',
      meaning: 'Under the plot: the speed |r′(t)| at each t.',
    },
    {
      color: 'reference',
      mark: 'band',
      label: 'shaded area',
      meaning: 'The area under the speed graph from a to t. Speed × time, added up: the distance walked, s(t).',
    },
    {
      color: 'highlight',
      mark: 'line',
      label: 'marker',
      meaning: 'The current t on the speed graph. Drag it, or click the strip to jump there.',
    },
  ],
  symbols: [
    { symbol: 't', meaning: 'The parameter: think of it as time. It runs from a to b.' },
    { symbol: 'a, b', meaning: 'Where t starts and ends for this curve.' },
    { symbol: 'r(t)', meaning: 'The point on the curve at time t, as (x, y).' },
    { symbol: 'r′(t)', meaning: 'dr/dt, the velocity.' },
    { symbol: '|r′(t)|', meaning: 'The speed: the length of the velocity, √(x′² + y′²).' },
    { symbol: 'r″(t)', meaning: 'd²r/dt², the acceleration.', visibleWhen: (p) => Boolean(p.showAcceleration) },
    { symbol: 's(t)', meaning: 'Arc length so far: ∫ₐᵗ |r′(τ)| dτ, the distance along the curve from r(a) to r(t).' },
    { symbol: 'τ', meaning: 'The variable inside the integral, running from a up to t, so that t can be the upper limit.' },
    { symbol: 'L', meaning: 'The total length of the curve: s(b).' },
    {
      symbol: 'φ(t)',
      meaning:
        'The re-timing: φ(t) = a + (b − a)v², with v = (t − a)/(b − a). The point is now at time t where it used to be at time φ(t), so its velocity is r′(φ(t))·φ′(t).',
      visibleWhen: (p) => Boolean(p.retime),
    },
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
      meaning: 'The control points of r(t) = (1−t)³P₀ + 3(1−t)²tP₁ + 3(1−t)t²P₂ + t³P₃. The curve starts at P₀ and ends at P₃; it is pulled toward P₁ and P₂ but in general does not pass through them.',
      visibleWhen: is('bezier'),
    },
  ],
  View,
});
