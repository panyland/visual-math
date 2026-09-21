import { lazy } from 'react';
import { defineViz } from '../types';
import { CURVES, REGIONS } from './domains';
import { FIELDS, INTEGRANDS } from './presets';

/** Loaded on demand, because the double and scalar line cases draw with three.js. */
const View = lazy(() => import('./View').then((m) => ({ default: m.View })));

export interface Params extends Record<string, unknown> {
  kind: string;
  form: string;
  integrand: string;
  field: string;
  region: string;
  curve: string;
  view: string;
}

type P = Record<string, unknown>;

const onRegion = (p: P) => p.kind === 'double' || p.kind === 'green';
const isScalar = (p: P) => p.kind === 'double' || p.kind === 'line';
const isVector = (p: P) => !isScalar(p);
const is = (kind: string) => (p: P) => p.kind === kind;
const isGreen = is('green');
const greenForm = (form: string) => (p: P) => isGreen(p) && p.form === form;
const closedCurve = (p: P) => p.curve === 'circle';
/** Work, flux and Green's theorem can be drawn flat or standing up. */
const in3D = (p: P) => isScalar(p) || p.view === '3d';
const flat = (p: P) => !in3D(p);
/** Cases whose picture is a band along a path: work, flux, and the edge half of Green's theorem. */
const alongBand = (p: P) => flat(p) && (is('work')(p) || greenForm('circulation')(p));
const acrossBand = (p: P) => flat(p) && (is('flux')(p) || greenForm('flux')(p));
/** The same cases standing up: a curtain along the path instead of a band. */
const alongCurtain = (p: P) => isVector(p) && in3D(p) && (is('work')(p) || greenForm('circulation')(p));
const acrossCurtain = (p: P) => isVector(p) && in3D(p) && (is('flux')(p) || greenForm('flux')(p));

export default defineViz<Params>({
  id: 'integrals',
  title: 'Integrals',
  category: 'Multivariable Calculus',
  blurb:
    'Every integral here is the size of a shape you can see: the volume under a surface, a curtain under a curve, a band along a path as wide as the push or the flow. What lies above or to one side adds, the rest takes away.',
  defaults: {
    kind: 'double',
    form: 'circulation',
    integrand: 'hill',
    field: 'whirlpool',
    region: 'disc',
    curve: 'circle',
    view: '2d',
  },
  params: [
    {
      kind: 'select',
      key: 'kind',
      label: 'integral',
      options: [
        { value: 'double', label: 'double  ∬ f dA  — volume' },
        { value: 'line', label: 'along a curve  ∫ f ds  — curtain area' },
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
      key: 'view',
      label: 'view',
      options: [
        { value: '2d', label: '2D  — bands in the plane' },
        { value: '3d', label: '3D  — curtains and solids' },
      ],
      visibleWhen: isVector,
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
      color: 'reference',
      mark: 'surface',
      label: 'the surface z = f(x, y)',
      meaning: 'The function being integrated, drawn as a height above the plane. Its colour only follows height.',
      visibleWhen: isScalar,
    },
    {
      color: 'fit',
      mark: 'surface',
      label: 'solid above the plane',
      meaning: 'Everything between the plane and the surface, standing on R. Its volume adds to the integral.',
      visibleWhen: is('double'),
    },
    {
      color: 'data',
      mark: 'surface',
      label: 'solid below the plane',
      meaning: 'Where f is negative the solid hangs underneath, and its volume counts against the total.',
      visibleWhen: is('double'),
    },
    {
      color: 'fit',
      mark: 'surface',
      label: 'curtain',
      meaning: 'The wall standing on the curve, reaching up to the surface. Its area is the integral.',
      visibleWhen: is('line'),
    },
    {
      color: 'data',
      mark: 'surface',
      label: 'curtain below',
      meaning: 'Where f is negative the curtain hangs below the curve and its area counts against the total.',
      visibleWhen: is('line'),
    },
    {
      color: 'neutral',
      mark: 'line',
      label: 'the curve C',
      meaning: 'The path being integrated along. The arrowhead shows which way it is walked.',
      visibleWhen: (p) => !onRegion(p),
    },
    {
      color: 'neutral',
      mark: 'line',
      label: 'edge of the region',
      meaning: 'The boundary of R, walked counter-clockwise as the arrowhead shows.',
      visibleWhen: onRegion,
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
      mark: 'surface',
      label: 'push that helps',
      meaning: 'A curtain standing on the path, as tall as the part of F along the direction of travel. Its area adds to the work.',
      visibleWhen: alongCurtain,
    },
    {
      color: 'data',
      mark: 'surface',
      label: 'push that fights',
      meaning: 'Where F points against the direction of travel the curtain hangs below the floor. Its area subtracts.',
      visibleWhen: alongCurtain,
    },
    {
      color: 'fit',
      mark: 'surface',
      label: 'flow out',
      meaning: 'A curtain standing on the curve, as tall as the part of F crossing outward. Its area adds to the flux.',
      visibleWhen: (p) => acrossCurtain(p) && (isGreen(p) || closedCurve(p)),
    },
    {
      color: 'data',
      mark: 'surface',
      label: 'flow in',
      meaning: 'Where the flow crosses back inward the curtain hangs below the floor. Its area subtracts.',
      visibleWhen: (p) => acrossCurtain(p) && (isGreen(p) || closedCurve(p)),
    },
    {
      color: 'fit',
      mark: 'surface',
      label: 'flow to the right',
      meaning: 'A curtain standing on the path, as tall as the flow crossing toward the right of the direction of travel. Its area adds.',
      visibleWhen: (p) => acrossCurtain(p) && is('flux')(p) && !closedCurve(p),
    },
    {
      color: 'data',
      mark: 'surface',
      label: 'flow to the left',
      meaning: 'Where the flow crosses back to the left the curtain hangs below the floor. Its area subtracts.',
      visibleWhen: (p) => acrossCurtain(p) && is('flux')(p) && !closedCurve(p),
    },
    {
      color: 'fit',
      mark: 'surface',
      label: 'solid above the floor',
      meaning: 'Over R, as tall as curl F (circulation) or div F (flux) at each point. Its volume adds to the inside value.',
      visibleWhen: (p) => isGreen(p) && in3D(p),
    },
    {
      color: 'data',
      mark: 'surface',
      label: 'solid below the floor',
      meaning: 'Where that is negative the solid hangs underneath, and its volume subtracts.',
      visibleWhen: (p) => isGreen(p) && in3D(p),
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
      visibleWhen: (p) => flat(p) && is('flux')(p) && !closedCurve(p),
    },
    {
      color: 'data',
      mark: 'band',
      label: 'flow to the left',
      meaning: 'A band on the left, where the flow crosses back. It subtracts.',
      visibleWhen: (p) => flat(p) && is('flux')(p) && !closedCurve(p),
    },
    {
      color: 'fit',
      mark: 'band',
      label: 'counter-clockwise spin',
      meaning: 'Inside R, where the curl is positive. Brighter is stronger.',
      visibleWhen: (p) => flat(p) && greenForm('circulation')(p),
    },
    {
      color: 'data',
      mark: 'band',
      label: 'clockwise spin',
      meaning:
        'Inside R, where the curl is negative, taking away from the inside total. The flow can still be circling counter-clockwise: where it weakens going outward, a small patch is swept round faster on its inner side and turns the other way.',
      visibleWhen: (p) => flat(p) && greenForm('circulation')(p),
    },
    {
      color: 'fit',
      mark: 'band',
      label: 'spreading out',
      meaning: 'Inside R, where the divergence is positive: more flows out than in. Brighter is stronger.',
      visibleWhen: (p) => flat(p) && greenForm('flux')(p),
    },
    {
      color: 'data',
      mark: 'band',
      label: 'drawing in',
      meaning:
        'Inside R, where the divergence is negative, taking away from the inside total. The flow can still be heading outward: where it weakens as it spreads, a small patch takes in more than it sends on.',
      visibleWhen: (p) => flat(p) && greenForm('flux')(p),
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
      meaning: 'The double integral over the region R: the volume under the surface and above R. dA is a small piece of area.',
      visibleWhen: is('double'),
    },
    {
      symbol: '∫ f ds',
      meaning: 'The integral along a curve: the area of a curtain hanging from C up to the surface. ds is a small piece of length.',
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
