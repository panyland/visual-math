import { defineViz, type LegendItem } from '../types';
import { View } from './View';
import { FIELDS } from '../calculus/fields';
import { scalePhrase } from './layout';

export type Wash = 'none' | 'div' | 'curl';

export interface Params extends Record<string, unknown> {
  field: string;
  showStreamlines: boolean;
  wash: Wash;
  /** Click counter for the "clear particles" button. */
  clear: number;
  probeX: number;
  probeY: number;
}

type P = Record<string, unknown>;
const washIs = (w: Wash) => (p: P) => p.wash === w;

/** One arrows entry per field, since each states its own length factor. */
const arrowEntries: LegendItem[] = FIELDS.map((f) => ({
  color: 'text',
  mark: 'line',
  label: 'arrows',
  meaning: `F at points of a grid: each points the way the flow goes there, and is drawn ${scalePhrase(f)}, the same factor everywhere.`,
  visibleWhen: (p: P) => p.field === f.id,
}));

export default defineViz<Params>({
  id: 'vector-fields',
  title: 'Vector fields',
  category: 'Multivariable Calculus',
  blurb:
    'A vector field puts an arrow at every point, like the velocity of a flowing fluid. Drop particles to see where it carries things; the colour wash shows where it spreads out (divergence) and where it spins (curl).',
  defaults: {
    field: 'rotation',
    showStreamlines: true,
    wash: 'none',
    clear: 0,
    probeX: 1,
    probeY: 0.5,
  },
  params: [
    {
      kind: 'select',
      key: 'field',
      label: 'field',
      options: FIELDS.map((f) => ({ value: f.id, label: f.label })),
      hint: 'Click the plot to drop a particle; drag the purple probe to read F there.',
      group: 'Field',
    },
    { kind: 'action', key: 'clear', label: 'clear particles', group: 'Field' },
    {
      kind: 'select',
      key: 'wash',
      label: 'colour by',
      options: [
        { value: 'none', label: 'nothing' },
        { value: 'div', label: 'spreading  (div F)' },
        { value: 'curl', label: 'spin  (curl F)' },
      ],
      group: 'Show',
    },
    { kind: 'toggle', key: 'showStreamlines', label: 'streamlines', group: 'Show' },
  ],
  legend: [
    ...arrowEntries,
    {
      color: 'reference',
      mark: 'line',
      label: 'streamlines',
      meaning: 'Curves that follow the arrows at every point: the paths particles take. Arrows give the direction along them.',
      visibleWhen: (p) => Boolean(p.showStreamlines),
    },
    {
      color: 'highlight',
      mark: 'dot',
      label: 'particles',
      meaning:
        'Click the plot to drop one. It moves with velocity F wherever it is; one second on screen is one unit of time. Up to 12 at once.',
    },
    { color: 'highlight', mark: 'line', label: 'trails', meaning: 'Where each particle has been.' },
    {
      color: 'secondary',
      mark: 'dot',
      label: 'probe',
      meaning: 'Drag it. The readout gives F, div F and curl F at this point.',
    },
    {
      color: 'secondary',
      mark: 'line',
      label: 'F at the probe',
      meaning: 'The arrow at the probe, at the same scale as the grid arrows.',
    },
    {
      color: 'secondary',
      mark: 'line',
      label: 'paddle wheel',
      meaning:
        'A tiny wheel with its axle at the probe, turned by the flow. It spins at half of curl F, in radians per second: counter-clockwise where curl F > 0, clockwise where curl F < 0.',
      visibleWhen: washIs('curl'),
    },
    {
      color: 'fit',
      mark: 'band',
      label: 'orange',
      meaning: 'div F > 0: more flows out of a small patch here than in, a source. Brighter is stronger.',
      visibleWhen: washIs('div'),
    },
    {
      color: 'data',
      mark: 'band',
      label: 'blue',
      meaning: 'div F < 0: more flows in than out, a sink. Dark means div F = 0: what flows in flows out.',
      visibleWhen: washIs('div'),
    },
    {
      color: 'fit',
      mark: 'band',
      label: 'orange',
      meaning: 'curl F > 0: the flow turns a small paddle wheel here counter-clockwise. Brighter is faster.',
      visibleWhen: washIs('curl'),
    },
    {
      color: 'data',
      mark: 'band',
      label: 'blue',
      meaning: 'curl F < 0: it turns the wheel clockwise. Dark means curl F = 0: the wheel does not turn.',
      visibleWhen: washIs('curl'),
    },
  ],
  symbols: [
    { symbol: 'F(x, y)', meaning: 'The field: the arrow at the point (x, y).' },
    { symbol: 'P, Q', meaning: 'The x and y parts of F, so F = (P, Q). Each is a function of x and y.' },
    { symbol: '|F|', meaning: 'The length of the arrow: how fast a particle there moves.' },
    {
      symbol: '∂P/∂x',
      meaning: 'How fast P changes as x changes with y held fixed. ∂Q/∂y, ∂Q/∂x and ∂P/∂y likewise.',
    },
    {
      symbol: 'div F',
      meaning:
        'Divergence, ∂P/∂x + ∂Q/∂y: the rate at which the flow carries stuff out of a small patch, per unit area. Positive: a source. Negative: a sink.',
    },
    {
      symbol: 'curl F',
      meaning:
        'Curl, ∂Q/∂x − ∂P/∂y: how strongly the flow turns about a point, counter-clockwise positive. A tiny paddle wheel there spins at curl F / 2 radians per second.',
    },
    {
      symbol: 'full colour at ±',
      meaning: 'The value of div F or curl F at which the wash is brightest; zero is dark.',
      visibleWhen: (p) => p.wash !== 'none',
    },
  ],
  View,
});
