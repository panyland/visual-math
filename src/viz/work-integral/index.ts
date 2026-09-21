import { defineViz } from '../types';
import { View } from './View';
import { CURVE_PRESETS, curveParamDefaults } from '../calculus/curves';
import { FIELDS } from '../calculus/fields';

export interface Params extends Record<string, unknown> {
  field: string;
  preset: string;
  /** How far t has gone from a to b, 0 to 1. The slider cannot use t itself: every curve has its own [a, b]. */
  progress: number;
  play: number;
  /** Walk the same path from the other end. */
  reverse: boolean;
}

type P = Record<string, unknown>;
const is = (...ids: string[]) => (p: P) => ids.includes(String(p.preset));

/**
 * The segment starts on the Bézier's ends, P₀ = (−2.6, −1.4) and P₃ = (2.6, 1.2),
 * so switching between the two compares two routes between the same points.
 */
const SHARED_ENDS = { 'segment.x0': -2.6, 'segment.y0': -1.4, 'segment.x1': 2.6, 'segment.y1': 1.2 };

export default defineViz<Params>({
  id: 'work-integral',
  title: 'Work along a curve',
  category: 'Multivariable Calculus',
  blurb:
    'Work is the push of a field along a path, added up. At each moment only the part of F along the direction of travel counts: orange where it helps the walk, blue where it fights it. The shaded area under the strip is the work so far.',
  defaults: {
    field: 'uniform',
    preset: 'circle',
    progress: 0.62,
    play: 0,
    reverse: false,
    ...curveParamDefaults(),
    ...SHARED_ENDS,
  },
  params: [
    {
      kind: 'select',
      key: 'field',
      label: 'field F',
      options: FIELDS.map((f) => ({ value: f.id, label: f.label })),
      group: 'Field',
    },
    {
      kind: 'select',
      key: 'preset',
      label: 'curve',
      options: CURVE_PRESETS.map((c) => ({ value: c.id, label: c.label })),
      hint: 'Drag the grey handles on the plot to reshape it. They snap to steps of 0.05, so two curves can be given the same ends.',
      group: 'Curve',
    },
    {
      kind: 'toggle',
      key: 'reverse',
      label: 'reverse direction',
      hint: 'Walk the same path from the other end.',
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
  ],
  legend: [
    {
      color: 'neutral',
      mark: 'line',
      label: 'field F',
      meaning:
        'Faint arrows: the push F at points on a grid, all drawn to one scale, so a longer arrow is a stronger push. Where F is too weak to see, no arrow is drawn.',
    },
    {
      color: 'neutral',
      mark: 'line',
      label: 'path',
      meaning: 'The whole curve, r(t) for t from a to b. The light arrowheads on it show the direction of travel.',
    },
    {
      color: 'fit',
      mark: 'line',
      label: 'walked, F helps',
      meaning: 'Walked stretches where F has a part along the direction of travel: F·T > 0, and work is being added.',
    },
    {
      color: 'data',
      mark: 'line',
      label: 'walked, F fights',
      meaning: 'Walked stretches where F has a part against the direction of travel: F·T < 0, and work is being taken away.',
    },
    {
      color: 'text',
      mark: 'line',
      label: 'walked, no work',
      meaning: 'Walked stretches where F is at right angles to the path (or zero): F·T = 0, and nothing is added.',
    },
    { color: 'highlight', mark: 'dot', label: 'r(t)', meaning: 'Where the point is at time t. Drag it along the curve.' },
    {
      color: 'secondary',
      mark: 'line',
      label: 'F',
      meaning:
        'The push of the field at the point. Labelled F/2, F/4, … when drawn at that fraction of its length to fit; the factor stays fixed along the whole curve.',
    },
    {
      color: 'reference',
      mark: 'line',
      label: 'T',
      meaning: 'The unit tangent: length 1, pointing the way the point is moving.',
    },
    {
      color: 'fit',
      mark: 'line',
      label: '(F·T)T',
      meaning:
        'The thick arrow along the path: the part of F that does work, F projected onto T. Orange when it points the way you walk, blue when it points back. Drawn at the same fraction as F.',
    },
    {
      color: 'text',
      mark: 'dashed',
      label: 'drop line',
      meaning: 'From the tip of F straight down onto the tangent line. The part of F across the path, which does no work, is this line.',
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
      meaning: 'Under the plot: F(r(t))·r′(t) at each t, the push along the path times the speed.',
    },
    {
      color: 'fit',
      mark: 'band',
      label: 'area above 0',
      meaning: 'Where the graph is above zero: work added. Its area counts positive.',
    },
    {
      color: 'data',
      mark: 'band',
      label: 'area below 0',
      meaning: 'Where the graph is below zero: work taken away. Its area counts negative. Orange minus blue is W(t).',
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
    { symbol: 'r′(t)', meaning: 'dr/dt, the velocity. Its length |r′(t)| is the speed.' },
    { symbol: 'F(x, y)', meaning: 'The vector field: a push (P, Q) at every point of the plane.' },
    { symbol: 'T', meaning: 'The unit tangent r′(t)/|r′(t)|: the direction of travel, length 1.' },
    {
      symbol: 'F·T',
      meaning: 'The part of F along the direction of travel: |F| cos θ, with θ the angle between F and T. Positive helps, negative fights.',
    },
    { symbol: '(F·T)T', meaning: 'That part as a vector along the path: the projection of F onto T.' },
    {
      symbol: 'F(r(t))·r′(t)',
      meaning:
        'The integrand, drawn in the strip: (F·T)·|r′(t)|, the push along the path times the speed. Walking faster covers more path per unit of t, so it counts for more.',
    },
    { symbol: 'W(t)', meaning: 'Work so far: ∫ₐᵗ F(r(τ))·r′(τ) dτ.' },
    { symbol: 'τ', meaning: 'The variable inside the integral, running from a up to t, so that t can be the upper limit.' },
    { symbol: 'W', meaning: 'The total work along the whole curve: W(b).' },
    {
      symbol: 'conservative',
      meaning:
        'F is the gradient of some function f, F = ∇f. Then W = f(end) − f(start) for every path, and 0 round every closed one.',
    },
    {
      symbol: 'reversed',
      meaning:
        'The path walked backwards: the point is at r(a + b − t) at time t, so it starts where it used to end, and its velocity is −r′(a + b − t). The handles keep the names they have walking forwards.',
      visibleWhen: (p) => Boolean(p.reverse),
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
      meaning:
        'The control points of r(t) = (1−t)³P₀ + 3(1−t)²tP₁ + 3(1−t)t²P₂ + t³P₃. The curve starts at P₀ and ends at P₃; it is pulled toward P₁ and P₂ but in general does not pass through them.',
      visibleWhen: is('bezier'),
    },
  ],
  View,
});
