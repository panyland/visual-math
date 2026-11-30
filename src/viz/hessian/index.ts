import { defineViz } from '../types';
import { View } from './View';
import { SURFACE_IDS, SURFACE_LABELS } from './surfaces';

export interface Params extends Record<string, unknown> {
  preset: string;
  /** Quadratic preset only: the eigenvalues and the first eigenvector's angle in degrees. */
  l1: number;
  l2: number;
  angle: number;
  /** The point p, as fractions across the domain, so it stays inside when the surface changes. Set by dragging. */
  u: number;
  v: number;
  /** Direction of the slice, degrees. v and −v give the same slice, so 0–180 covers every one. */
  theta: number;
  /** Length of the step d, as a fraction of the local window. */
  step: number;
  snap1: number;
  snap2: number;
  toCritical: number;
  showModel: boolean;
  showSlice: boolean;
  showStep: boolean;
  showCritical: boolean;
}

type P = Record<string, unknown>;
const on = (key: keyof Params) => (p: P) => Boolean(p[key]);
const isQuadratic = (p: P) => p.preset === 'quadratic';

export default defineViz<Params>({
  id: 'hessian',
  title: 'The Hessian and curvature',
  category: 'Multivariable Calculus',
  blurb:
    'The Hessian H is the 2×2 matrix of second derivatives at a point. Slice the surface in any direction v and the slice curves by vᵀHv. Its eigenvectors are the directions of greatest and least curvature, and its eigenvalues are those curvatures. Their signs say whether the surface is a bowl, a dome or a saddle there.',
  defaults: {
    preset: 'wells',
    l1: 2,
    l2: 0.5,
    angle: 30,
    u: 0.62,
    v: 0.62,
    theta: 30,
    step: 0.25,
    snap1: 0,
    snap2: 0,
    toCritical: 0,
    showModel: true,
    showSlice: true,
    showStep: false,
    showCritical: true,
  },
  params: [
    {
      kind: 'select',
      key: 'preset',
      label: 'surface',
      options: SURFACE_IDS.map((id) => ({ value: id, label: SURFACE_LABELS[id] })),
      group: 'Surface',
    },
    { kind: 'slider', key: 'l1', label: 'λ₁', min: -3, max: 3, step: 0.1, group: 'Surface', visibleWhen: isQuadratic },
    { kind: 'slider', key: 'l2', label: 'λ₂', min: -3, max: 3, step: 0.1, group: 'Surface', visibleWhen: isQuadratic },
    {
      kind: 'slider',
      key: 'angle',
      label: 'eigenvector angle',
      min: 0,
      max: 180,
      step: 1,
      hint: 'Degrees. Turns the whole surface.',
      group: 'Surface',
      visibleWhen: isQuadratic,
    },
    {
      kind: 'slider',
      key: 'theta',
      label: 'slice direction θ',
      min: 0,
      max: 180,
      step: 1,
      hint: 'Degrees. Or drag the orange arrow on the map, or the orange dot on the rose. Drag the yellow dot to move p.',
      group: 'Point and direction',
    },
    { kind: 'action', key: 'snap1', label: 'turn to eigenvector 1', group: 'Point and direction' },
    { kind: 'action', key: 'snap2', label: 'turn to eigenvector 2', group: 'Point and direction' },
    { kind: 'action', key: 'toCritical', label: 'jump to nearest critical point', group: 'Point and direction' },
    { kind: 'toggle', key: 'showModel', label: 'local quadratic model', group: 'Show' },
    { kind: 'toggle', key: 'showSlice', label: 'slice and its parabola', group: 'Show' },
    { kind: 'toggle', key: 'showCritical', label: 'critical points', group: 'Show' },
    { kind: 'toggle', key: 'showStep', label: 'what H does to a step', group: 'Show' },
    {
      kind: 'slider',
      key: 'step',
      label: 'step length',
      min: 0.05,
      max: 1,
      step: 0.01,
      hint: 'Length of d, as a fraction of the local window.',
      group: 'Show',
      visibleWhen: on('showStep'),
    },
  ],
  legend: [
    {
      color: 'reference',
      mark: 'surface',
      label: 'surface',
      meaning: 'The graph z = f(x, y), coloured by height: purple low, yellow high. The map on the right uses the same colours, seen from above. Drag to turn it, scroll to zoom.',
    },
    { color: 'neutral', mark: 'line', label: 'contours', meaning: 'Level sets of f: each line is where f takes one value.' },
    { color: 'highlight', mark: 'dot', label: 'p', meaning: 'The point being examined. Drag it on the map.' },
    {
      color: 'secondary',
      mark: 'band',
      label: 'local model',
      meaning:
        'In 3D: the quadratic f(p) + ∇f·d + ½dᵀHd, the paraboloid that best fits the surface at p. It touches the surface at p and bends the same way in every direction.',
      visibleWhen: on('showModel'),
    },
    {
      color: 'secondary',
      mark: 'line',
      label: 'curvature conics',
      meaning:
        'On the map: where ½dᵀHd takes a fixed value around p. Ellipses on a bowl or a dome, hyperbolas on a saddle, parallel lines on a trough. They are long where the curvature is small and short where it is large.',
      visibleWhen: on('showModel'),
    },
    {
      color: 'reference',
      mark: 'line',
      label: 'curves up',
      meaning: 'An eigenvector with λ > 0, or a part of the rose where vᵀHv > 0: the surface bends upward in that direction.',
    },
    {
      color: 'residual',
      mark: 'line',
      label: 'curves down',
      meaning: 'An eigenvector with λ < 0, or a part of the rose where vᵀHv < 0: the surface bends downward in that direction.',
    },
    {
      color: 'fit',
      mark: 'line',
      label: 'slice',
      meaning:
        'The surface cut along the direction v through p. On the map it is the line and the arrow; in 3D it is the curve on the orange wall; under the map it is drawn flat as f(p + tv) against t.',
      visibleWhen: on('showSlice'),
    },
    {
      color: 'text',
      mark: 'dashed',
      label: 'slice parabola',
      meaning: 'f(p) + (∇f·v)t + ½(vᵀHv)t²: the local model cut along the same line. It hugs the slice near t = 0 and bends by exactly vᵀHv.',
      visibleWhen: on('showSlice'),
    },
    {
      color: 'reference',
      mark: 'line',
      label: 'curvature rose',
      meaning:
        'Bottom right: for every direction, a point at distance |vᵀHv| from the centre in that direction. Its longest reach is along an eigenvector, and that reach is the eigenvalue.',
    },
    {
      color: 'text',
      mark: 'hollow',
      label: 'critical points',
      meaning: 'Where ∇f = 0. Green filled: minimum (bowl). Red filled: maximum (dome). Hollow: saddle. Grey: H is singular there, so the test is silent.',
      visibleWhen: on('showCritical'),
    },
    {
      color: 'highlight',
      mark: 'line',
      label: 'step d',
      meaning: 'A step from p in the direction v.',
      visibleWhen: on('showStep'),
    },
    {
      color: 'data',
      mark: 'line',
      label: '∇f',
      meaning:
        'The gradient at p and at p + d, drawn to a common scale fitted each frame. A faint copy of ∇f(p) is moved to p + d so the two can be compared.',
      visibleWhen: on('showStep'),
    },
    {
      color: 'text',
      mark: 'line',
      label: 'Hd',
      meaning:
        'What the Hessian predicts the gradient changes by, drawn from the tip of the faint copy. Where it ends close to the tip of ∇f(p + d), the prediction holds.',
      visibleWhen: on('showStep'),
    },
  ],
  symbols: [
    { symbol: 'f(x, y)', meaning: 'The function. Its graph is the surface.' },
    { symbol: 'p', meaning: 'The point being examined.' },
    { symbol: 'd', meaning: 'A small step away from p.' },
    { symbol: '∇f', meaning: 'The gradient (∂f/∂x, ∂f/∂y): the uphill direction, with length equal to the steepness.' },
    {
      symbol: 'H',
      meaning:
        'The Hessian [[f_xx, f_xy], [f_xy, f_yy]]: the second derivatives. f_xx is how the x-slope changes as x changes; f_xy how the x-slope changes as y changes, which is the same as how the y-slope changes as x changes.',
    },
    { symbol: 'v, θ', meaning: 'A direction of length 1 at angle θ from the x-axis.' },
    { symbol: 'vᵀHv', meaning: 'The curvature of the slice in direction v: the second derivative of f(p + tv) in t.' },
    {
      symbol: 'λ₁, λ₂',
      meaning: 'The eigenvalues of H, largest first: the greatest and least curvature over all directions.',
    },
    {
      symbol: 'e₁, e₂',
      meaning: 'The eigenvectors: the two directions that curvature is greatest and least in. They are always at right angles.',
    },
    { symbol: 'φ', meaning: 'The angle of e₁.' },
    { symbol: 'det H', meaning: 'λ₁λ₂. Negative means a saddle; positive means a bowl or a dome.' },
    { symbol: 'tr H', meaning: 'λ₁ + λ₂ = f_xx + f_yy. With det H > 0, its sign says bowl (+) or dome (−).' },
    {
      symbol: 'Hd',
      meaning: 'The Hessian applied to the step. ∇f(p + d) ≈ ∇f(p) + Hd, so H is the rate at which the gradient changes as you move.',
      visibleWhen: on('showStep'),
    },
  ],
  seeAlso: [
    {
      id: 'gradient-descent',
      why: 'The curvatures λ₁ and λ₂ set how large a gradient-descent step can be and how slowly the flattest direction converges.',
    },
    {
      id: 'eigenvectors',
      why: 'H is a symmetric matrix, so its eigenvectors are always real and at right angles. They are the directions the Eigenvectors module draws, here read as directions of extreme curvature.',
    },
    {
      id: 'constrained-optimization',
      why: 'The surface term vᵀ∇²f v there is the same slice curvature vᵀHv, taken along the trail’s direction.',
    },
  ],
  View,
});
