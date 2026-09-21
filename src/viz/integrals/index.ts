import { defineViz } from '../types';
import { CURVES, REGIONS } from './domains';
import { FIELDS, INTEGRANDS } from './presets';
import { View } from './View';

export interface Params extends Record<string, unknown> {
  kind: string;
  form: string;
  integrand: string;
  field: string;
  region: string;
  curve: string;
}

type P = Record<string, unknown>;

const onRegion = (p: P) => p.kind === 'double' || p.kind === 'green';
const isScalar = (p: P) => p.kind === 'double' || p.kind === 'line';
const isVector = (p: P) => !isScalar(p);
const is = (kind: string) => (p: P) => p.kind === kind;
const isGreen = is('green');
const greenForm = (form: string) => (p: P) => isGreen(p) && p.form === form;
const closedCurve = (p: P) => p.curve === 'circle';
/** Cases whose picture is a band along a path: work, flux, and the edge half of Green's theorem. */
const alongBand = (p: P) => is('work')(p) || greenForm('circulation')(p);
const acrossBand = (p: P) => is('flux')(p) || greenForm('flux')(p);

export default defineViz<Params>({
  id: 'integrals',
  title: 'Integrals',
  category: 'Multivariable Calculus',
  blurb:
    'Every integral here is something you can see whole: a region coloured by the function, a band along a curve as wide as the function, the push or the flow. Orange adds, blue takes away.',
  defaults: {
    kind: 'double',
    form: 'circulation',
    integrand: 'hill',
    field: 'whirlpool',
    region: 'disc',
    curve: 'circle',
  },
  params: [
    {
      kind: 'select',
      key: 'kind',
      label: 'integral',
      options: [
        { value: 'double', label: 'double  ∬ f dA  — coloured region' },
        { value: 'line', label: 'along a curve  ∫ f ds  — band along the curve' },
        { value: 'work', label: 'work  ∫ F·dr  — push along a path' },
        { value: 'flux', label: 'flux  ∫ F·n ds  — flow across a path' },
        { value: 'green', label: "Green's theorem  — edge equals inside" },
      ],
      group: 'Integral',
    },
    {
      kind: 'select',
      key: 'form',
      label: 'form',
      options: [
        { value: 'circulation', label: 'circulation  — spin inside, push round the edge' },
        { value: 'flux', label: 'flux  — spreading inside, flow out of the edge' },
      ],
      visibleWhen: isGreen,
      group: 'Integral',
    },
    {
      kind: 'select',
      key: 'integrand',
      label: 'function f',
      options: INTEGRANDS.map((i) => ({ value: i.id, label: i.label })),
      visibleWhen: isScalar,
      group: 'Setup',
    },
    {
      kind: 'select',
      key: 'field',
      label: 'field F',
      options: FIELDS.map((f) => ({ value: f.id, label: f.label })),
      visibleWhen: isVector,
      group: 'Setup',
    },
    {
      kind: 'select',
      key: 'region',
      label: 'region R',
      options: REGIONS.map((r) => ({ value: r.id, label: r.label })),
      visibleWhen: onRegion,
      group: 'Setup',
    },
    {
      kind: 'select',
      key: 'curve',
      label: 'curve C',
      options: CURVES.map((c) => ({ value: c.id, label: c.label })),
      hint: 'The straight and bowed paths share both ends, so switching between them changes only the route.',
      visibleWhen: (p) => !onRegion(p),
      group: 'Setup',
    },
  ],
  legend: [
    {
      color: 'fit',
      mark: 'band',
      label: 'f positive',
      meaning: 'Inside R, where f is above zero. It adds to the integral. Deeper colour is larger f.',
      visibleWhen: is('double'),
    },
    {
      color: 'data',
      mark: 'band',
      label: 'f negative',
      meaning: 'Inside R, where f is below zero. It takes away from the integral. Deeper colour is more negative.',
      visibleWhen: is('double'),
    },
    {
      color: 'fit',
      mark: 'band',
      label: 'f positive',
      meaning: 'A band centred on the curve, as wide as f. Its size adds to the integral.',
      visibleWhen: is('line'),
    },
    {
      color: 'data',
      mark: 'band',
      label: 'f negative',
      meaning: 'The same where f is below zero, as wide as its size. It takes away.',
      visibleWhen: is('line'),
    },
    {
      color: 'neutral',
      mark: 'line',
      label: 'the curve C',
      meaning: 'The path being integrated along. The arrowhead shows which way it is walked.',
      visibleWhen: (p) => !onRegion(p) && !is('line')(p),
    },
    {
      color: 'neutral',
      mark: 'line',
      label: 'the curve C',
      meaning: 'The path being integrated along. For ∫ f ds the direction it is walked does not matter, so none is marked.',
      visibleWhen: is('line'),
    },
    {
      color: 'neutral',
      mark: 'line',
      label: 'edge of the region',
      meaning: 'The boundary of R.',
      visibleWhen: is('double'),
    },
    {
      color: 'neutral',
      mark: 'line',
      label: 'edge of the region',
      meaning: 'The boundary of R, walked counter-clockwise as the arrowhead shows.',
      visibleWhen: isGreen,
    },
    {
      color: 'neutral',
      mark: 'line',
      label: 'the field F',
      meaning: 'Which way the field pushes at each point, and how hard. Longer is stronger, on one shared scale.',
      visibleWhen: isVector,
    },
    {
      color: 'fit',
      mark: 'band',
      label: 'push that helps',
      meaning: 'A band centred on the path, as thick as the part of F along the direction of travel. Its area adds to the work.',
      visibleWhen: alongBand,
    },
    {
      color: 'data',
      mark: 'band',
      label: 'push that fights',
      meaning: 'The same where F points against the direction of travel. Its area subtracts.',
      visibleWhen: alongBand,
    },
    {
      color: 'fit',
      mark: 'band',
      label: 'flow out',
      meaning: 'A band on the outside of the curve, as wide as the part of F crossing outward. Its area adds to the flux.',
      visibleWhen: (p) => acrossBand(p) && (isGreen(p) || closedCurve(p)),
    },
    {
      color: 'data',
      mark: 'band',
      label: 'flow in',
      meaning: 'A band on the inside, where the flow crosses back inward. Its area subtracts.',
      visibleWhen: (p) => acrossBand(p) && (isGreen(p) || closedCurve(p)),
    },
    {
      color: 'fit',
      mark: 'band',
      label: 'flow to the right',
      meaning: 'A band on the right of the direction of travel, as wide as the flow crossing that way. It adds to the flux.',
      visibleWhen: (p) => is('flux')(p) && !closedCurve(p),
    },
    {
      color: 'data',
      mark: 'band',
      label: 'flow to the left',
      meaning: 'A band on the left, where the flow crosses back. It subtracts.',
      visibleWhen: (p) => is('flux')(p) && !closedCurve(p),
    },
    {
      color: 'fit',
      mark: 'band',
      label: 'counter-clockwise spin',
      meaning: 'Inside R, where the curl is positive. Brighter is stronger.',
      visibleWhen: greenForm('circulation'),
    },
    {
      color: 'data',
      mark: 'band',
      label: 'clockwise spin',
      meaning:
        'Inside R, where the curl is negative, taking away from the inside total. The flow can still be circling counter-clockwise: where it weakens going outward, a small patch is swept round faster on its inner side and turns the other way.',
      visibleWhen: greenForm('circulation'),
    },
    {
      color: 'fit',
      mark: 'band',
      label: 'spreading out',
      meaning: 'Inside R, where the divergence is positive: more flows out than in. Brighter is stronger.',
      visibleWhen: greenForm('flux'),
    },
    {
      color: 'data',
      mark: 'band',
      label: 'drawing in',
      meaning:
        'Inside R, where the divergence is negative, taking away from the inside total. The flow can still be heading outward: where it weakens as it spreads, a small patch takes in more than it sends on.',
      visibleWhen: greenForm('flux'),
    },
  ],
  symbols: [
    {
      symbol: 'integral',
      meaning: 'The value of the integral, computed to about ten digits by adaptive quadrature.',
      visibleWhen: (p) => !isGreen(p),
    },
    {
      symbol: 'round the edge',
      meaning: 'The integral once round the edge of R: the band’s signed size.',
      visibleWhen: isGreen,
    },
    {
      symbol: 'over the inside',
      meaning: 'The integral of the colour over R. Green’s theorem says it equals the edge value.',
      visibleWhen: isGreen,
    },
    {
      symbol: '∬ f dA',
      meaning: 'The double integral over the region R: f added up over every point of R. dA is a small piece of area.',
      visibleWhen: is('double'),
    },
    {
      symbol: '∫ f ds',
      meaning: 'The integral along a curve: f added up over every point of C. ds is a small piece of length.',
      visibleWhen: is('line'),
    },
    {
      symbol: '∫ F·dr',
      meaning: 'Work: the push of F along the direction of travel, added up over the path. dr is a small step along C.',
      visibleWhen: is('work'),
    },
    {
      symbol: 'T',
      meaning: 'The unit vector pointing along the direction of travel.',
      visibleWhen: (p) => is('work')(p) || greenForm('circulation')(p),
    },
    {
      symbol: '∫ F·n ds',
      meaning: 'Flux: the flow of F across the path, added up. n is the unit vector on the right of the direction of travel.',
      visibleWhen: is('flux'),
    },
    {
      symbol: 'F = (P, Q)',
      meaning: 'The vector field. P is its push along x and Q its push along y.',
      visibleWhen: isVector,
    },
    {
      symbol: 'curl F',
      meaning: '∂Q/∂x − ∂P/∂y: how much F spins about a point. Positive is counter-clockwise.',
      visibleWhen: greenForm('circulation'),
    },
    {
      symbol: 'div F',
      meaning: '∂P/∂x + ∂Q/∂y: how much F spreads out of a point. Positive is a source.',
      visibleWhen: greenForm('flux'),
    },
    {
      symbol: '∮',
      meaning: 'An integral once round the edge of R, counter-clockwise.',
      visibleWhen: isGreen,
    },
  ],
  View,
});
