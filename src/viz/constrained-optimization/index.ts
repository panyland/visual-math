import { defineViz } from '../types';
import { View } from './View';
import { PROBLEMS, problemById } from './geometry';

export interface Params extends Record<string, unknown> {
  preset: string;
  /** How far along the trail the walker is, 0 to 1. The slider cannot use s itself: every trail has its own length. */
  progress: number;
  play: number;
  toMax: number;
  toMin: number;
  showContours: boolean;
  showCurtain: boolean;
  showGradients: boolean;
  showCurvature: boolean;
}

type P = Record<string, unknown>;
const closed = (p: P) => problemById(String(p.preset)).trail.closed;
const on = (key: keyof Params) => (p: P) => Boolean(p[key]);

export default defineViz<Params>({
  id: 'constrained-optimization',
  title: 'Constrained optimization',
  category: 'Optimization',
  blurb:
    'Maximise f(x, y) while staying on the curve g(x, y) = 0: the surface is a hill and the constraint is a trail on it. The trail is highest or lowest where the uphill direction ∇f points straight off it, ∇f = λ∇g. Whether that is a top or a bottom depends on how the surface curves along the trail plus how the trail itself bends.',
  defaults: {
    preset: 'bowl-ring',
    progress: 0.15,
    play: 0,
    toMax: 0,
    toMin: 0,
    showContours: true,
    showCurtain: true,
    showGradients: true,
    showCurvature: true,
  },
  params: [
    {
      kind: 'select',
      key: 'preset',
      label: 'problem',
      options: PROBLEMS.map((p) => ({ value: p.id, label: p.label })),
      group: 'Problem',
    },
    {
      kind: 'slider',
      key: 'progress',
      label: 'walker',
      min: 0,
      max: 1,
      step: 0.001,
      decimals: 3,
      hint: 'How far along the trail. Or drag the yellow marker on the profile under the 3D view.',
      group: 'Walk',
    },
    { kind: 'action', key: 'play', label: 'walk the whole trail', group: 'Walk' },
    { kind: 'action', key: 'toMax', label: 'jump to the highest point', group: 'Walk', visibleWhen: closed },
    { kind: 'action', key: 'toMin', label: 'jump to the lowest point', group: 'Walk' },
    { kind: 'toggle', key: 'showContours', label: 'contours of f on the floor', group: 'Show' },
    { kind: 'toggle', key: 'showCurtain', label: 'curtain under the trail', group: 'Show' },
    { kind: 'toggle', key: 'showGradients', label: 'gradients at the walker', group: 'Show' },
    { kind: 'toggle', key: 'showCurvature', label: 'curvature parabola', group: 'Show' },
  ],
  legend: [
    {
      color: 'reference',
      mark: 'surface',
      label: 'surface',
      meaning: 'The graph z = f(x, y), coloured by height: purple low, yellow high. Drag to turn it, scroll to zoom.',
    },
    {
      color: 'neutral',
      mark: 'line',
      label: 'contours',
      meaning: 'Level sets of f drawn on the floor: each line is where f takes one value.',
      visibleWhen: on('showContours'),
    },
    {
      color: 'secondary',
      mark: 'line',
      label: 'level set at the walker',
      meaning:
        'The contour through the walker’s point, where f equals the walker’s height. At a constrained top or bottom it touches the blue curve without crossing it.',
    },
    {
      color: 'data',
      mark: 'line',
      label: 'g = 0',
      meaning: 'The constraint, drawn on the floor: the only points you are allowed to use.',
    },
    {
      color: 'fit',
      mark: 'line',
      label: 'trail',
      meaning: 'The constraint lifted onto the surface: the path you are forced to walk. Its height is φ(s).',
    },
    {
      color: 'fit',
      mark: 'band',
      label: 'curtain',
      meaning: 'Hangs from the trail down to the floor curve, so the trail’s rise and fall reads from the side.',
      visibleWhen: on('showCurtain'),
    },
    {
      color: 'highlight',
      mark: 'dot',
      label: 'walker',
      meaning: 'Where you are on the trail, with a line down to its point on the floor.',
    },
    {
      color: 'text',
      mark: 'dot',
      label: 'level points',
      meaning: 'Where the trail is level, φ′ = 0: its constrained tops and bottoms. Hollow rings on the profile.',
    },
    {
      color: 'secondary',
      mark: 'line',
      label: '∇f',
      meaning: 'The gradient of f at the walker, drawn on the floor: the steepest uphill direction.',
      visibleWhen: on('showGradients'),
    },
    {
      color: 'data',
      mark: 'line',
      label: 'λ∇g',
      meaning: 'The part of ∇f square to the trail. You cannot use it: walking that way leaves the constraint.',
      visibleWhen: on('showGradients'),
    },
    {
      color: 'fit',
      mark: 'line',
      label: 'φ′v',
      meaning:
        'The part of ∇f along the trail: the uphill you can still use. ∇f = λ∇g + φ′v. It shrinks to nothing at a top or bottom.',
      visibleWhen: on('showGradients'),
    },
    {
      color: 'text',
      mark: 'line',
      label: 'curvature parabola',
      meaning:
        'φ(s) + φ′u + ½φ″u², the parabola that best fits the trail at the walker. It opens down where φ″ < 0 and up where φ″ > 0. Dashed on the profile, thin on the trail.',
      visibleWhen: on('showCurvature'),
    },
    {
      color: 'fit',
      mark: 'line',
      label: 'profile',
      meaning: 'Under the 3D view: the trail’s height φ(s) against distance s along it, as if the curtain were flattened.',
    },
  ],
  symbols: [
    { symbol: 'f(x, y)', meaning: 'The objective: the quantity to make as large or as small as possible. Its graph is the surface.' },
    { symbol: 'g(x, y) = 0', meaning: 'The constraint: only points on this curve are allowed.' },
    { symbol: 's', meaning: 'Distance walked along the trail. Measured as true length, so a step of 1 in s is 1 unit of path.' },
    { symbol: 'c(s)', meaning: 'The point (x, y) on the constraint curve at distance s.' },
    { symbol: 'v', meaning: 'c′(s): the direction of the trail at the walker, length 1.' },
    {
      symbol: 'c″',
      meaning: 'c″(s): how the trail turns. Points toward the centre of the turn, length 1/radius; zero on a straight road.',
    },
    { symbol: 'φ(s)', meaning: 'f(c(s)): the height of the trail. The constrained problem is just: find the top or bottom of φ.' },
    { symbol: '∇f, ∇g', meaning: 'The gradients: the uphill directions of f and of g. ∇g is always square to the curve g = 0.' },
    { symbol: '∇²f, ∇²g', meaning: 'The Hessians: the 2×2 matrices of second derivatives, which say how each function curves.' },
    { symbol: 'φ′', meaning: '∇f·v: the slope of the trail. Zero at every constrained top and bottom.' },
    {
      symbol: 'λ',
      meaning:
        'The Lagrange multiplier: the number with ∇f = λ∇g at a top or bottom. Here it is ∇f·∇g / |∇g|² at every point, which makes λ∇g the part of ∇f square to the trail.',
    },
    { symbol: 'φ″', meaning: 'The trail’s curvature: negative curves down (a top), positive curves up (a bottom).' },
    { symbol: 'vᵀ∇²f v', meaning: 'How the surface curves in the direction you walk, as if the trail were straight.' },
    {
      symbol: '∇f·c″',
      meaning:
        'What the trail’s own turning adds: turning toward uphill raises you, turning away lowers you. At a level point it equals −λ vᵀ∇²g v.',
    },
    {
      symbol: 'vᵀ(∇²f − λ∇²g)v',
      meaning:
        'The Hessian of the Lagrangian L = f − λg along the trail. At a level point it equals φ″, which is the second-order test for a constrained optimum.',
    },
  ],
  View,
});
