/**
 * Integrals as the shape they measure, drawn whole.
 *
 * The claims the picture makes, each visible rather than asserted:
 *
 * 1. Every integral is something you can see whole, in the plane: a region
 *    coloured by f, a band along a curve as wide as f, or as wide as the push
 *    or the flow. Orange adds, blue takes away, and deeper colour or a wider
 *    band means more.
 * 2. Green's theorem is two unrelated shapes, a coloured region and a band
 *    round its edge, that measure the same number.
 */

import { useMemo } from 'react';
import { Plot2D } from '../../core/plot2d/Plot2D';
import type { Layer } from '../../core/plot2d/layers';
import { Readout, type ReadoutItem } from '../../ui/Readout';
import { Stage } from '../../ui/Stage';
import type { ViewProps } from '../types';
import type { Params } from './index';
import { curveById, regionById, type Curve } from './domains';
import { fieldById, integrandById, type Field, type Scalar2 } from './presets';
import { exactEdge, exactFor, greenDensity, type Case, type GreenForm, type Kind } from './exact';
import { band, densityPatches, quiver, scalarBand, traceCurve, type BandMode, type BandRun } from './geometry';

/**
 * How far the 2D view reaches. Every region and curve lies within ±1, and equal
 * aspect in a wide panel is limited by height, so each bit of padding here
 * shrinks the whole scene. This leaves just room for a band at the edge.
 */
const VIEW_2D = 1.2;
/** Widest a band gets, in plot units. */
const BAND_WIDTH = 0.16;

const fmt = (v: number) => (Math.abs(v) < 5e-13 ? '0.000000' : v.toFixed(6));

/** True when a density is zero everywhere the module looks. */
const vanishes = (g: Scalar2) =>
  [
    [0.3, 0.4],
    [-0.7, 0.2],
    [0.55, -0.8],
  ].every(([x, y]) => Math.abs(g(x, y)) < 1e-12);

/** Readout values within rounding of zero are zero, not a long exponent the reader might believe. */
const clean = (v: number) => (Math.abs(v) < 1e-12 ? 0 : v);

/** The band along a curve, one polygon per stretch of one sign, orange adding and blue taking away. */
const bandLayers = (field: Field, curve: Curve, mode: BandMode): Layer[] => runLayers(band(field, curve, mode, BAND_WIDTH));

const runLayers = (runs: BandRun[]): Layer[] =>
  runs.map((run) => ({
    kind: 'polygon',
    xs: run.xs,
    ys: run.ys,
    color: run.sign > 0 ? 'fit' : 'data',
    opacity: 0.6,
    stroke: 'none',
  }));

/** A curve with no direction marked, for the scalar integrals, where the direction does not matter. */
const outlineLayer = (curve: Curve): Layer => {
  const path = traceCurve(curve);
  return { kind: 'polyline', xs: path.map((p) => p[0]), ys: path.map((p) => p[1]), color: 'text', width: 2 };
};

/**
 * The curve itself, with an arrowhead showing which way it is walked. Placed at
 * t = 3/8, which is mid-side on the square and triangle rather than a corner.
 */
const curveLayers = (curve: Curve): Layer[] => {
  const path = traceCurve(curve);
  const [x, y] = curve.r(0.375);
  const [dx, dy] = curve.dr(0.375);
  const len = Math.hypot(dx, dy);
  const step = 0.06;
  return [
    { kind: 'polyline', xs: path.map((p) => p[0]), ys: path.map((p) => p[1]), color: 'text', width: 2 },
    { kind: 'arrow', x1: x - (dx / len) * step, y1: y - (dy / len) * step, x2: x, y2: y, color: 'text', width: 2, head: 11 },
  ];
};

export function View({ params }: ViewProps<Params>) {
  const kind = params.kind as Kind;
  const form = params.form as GreenForm;

  const c = useMemo<Case>(
    () => ({
      kind,
      form,
      integrand: integrandById(params.integrand),
      field: fieldById(params.field),
      region: regionById(params.region),
      curve: curveById(params.curve),
    }),
    [kind, form, params.integrand, params.field, params.region, params.curve],
  );

  const exact = useMemo(() => exactFor(c), [c]);
  const edge = useMemo(() => (kind === 'green' ? exactEdge(c) : 0), [kind, c]);

  /* ------------------------------------------------------------ scene */

  const layers = useMemo<Layer[]>(() => {
    if (kind === 'double') {
      const { polygons, fills } = densityPatches(c.region, c.integrand.f);
      return [{ kind: 'patches', polygons, fills, seamless: true }, outlineLayer(c.region.boundary)];
    }
    if (kind === 'line') return [...runLayers(scalarBand(c.integrand.f, c.curve, BAND_WIDTH)), outlineLayer(c.curve)];

    const field: Field = c.field;
    const out: Layer[] = [];
    const drawQuiver = (opacity: number) => {
      for (const a of quiver(field, VIEW_2D - 0.2, 13)) {
        out.push({ kind: 'arrow', x1: a.x1, y1: a.y1, x2: a.x2, y2: a.y2, color: 'neutral', width: 1.1, head: 6, opacity });
      }
    };

    if (kind === 'green') {
      const { polygons, fills } = densityPatches(c.region, greenDensity(c));
      out.push({ kind: 'patches', polygons, fills, seamless: true });
      drawQuiver(0.35);
      out.push(...bandLayers(field, c.region.boundary, form === 'circulation' ? 'along' : 'across'));
      out.push(...curveLayers(c.region.boundary));
      return out;
    }

    drawQuiver(0.5);
    out.push(...bandLayers(field, c.curve, kind === 'work' ? 'along' : 'across'));
    out.push(...curveLayers(c.curve));
    return out;
  }, [kind, form, c]);

  /* ------------------------------------------------------------ numbers */

  const readout: ReadoutItem[] =
    kind === 'green'
      ? [
          { label: 'round the edge', value: clean(edge), decimals: 6 },
          { label: 'over the inside', value: clean(exact), decimals: 6 },
        ]
      : [{ label: 'integral', value: clean(exact), decimals: 6 }];

  const equation = (() => {
    switch (kind) {
      case 'double':
        return `∬ f dA  =  colour summed over the region  =  ${fmt(exact)}`;
      case 'line':
        return `∫ f ds  =  orange band − blue band  =  ${fmt(exact)}`;
      case 'work':
        return `∫ F·dr  =  ∫ F·T ds  =  ${fmt(exact)}`;
      case 'flux':
        return `∫ F·n ds  =  ${fmt(exact)}`;
      case 'green': {
        const edgeName = form === 'circulation' ? '∮ F·T ds' : '∮ F·n ds';
        const insideName = form === 'circulation' ? '∬ curl F dA' : '∬ div F dA';
        return `${edgeName}  =  ${fmt(edge)}   and   ${insideName}  =  ${fmt(exact)}`;
      }
    }
  })();

  const note = (() => {
    const integrand = c.integrand.id;
    switch (kind) {
      case 'double':
        if (integrand === 'one')
          return `With f = 1 the region is one even colour, so the integral is just the area of the ${c.region.label}: ${fmt(c.region.area)}.`;
        if (integrand === 'saddle')
          return Math.abs(exact) < 1e-9
            ? `Orange where f is positive adds, blue where it is negative takes away. Over the ${c.region.label} the two cancel exactly.`
            : 'Orange where f is positive adds, blue where it is negative takes away, so the two only partly cancel.';
        return 'Each point of the region is coloured by f: orange where f is positive adds, blue where it is negative takes away, and deeper colour means larger f. The integral sums that colour over the whole region.';
      case 'line':
        if (integrand === 'one')
          return `With f = 1 the band is the same width all the way, so the integral is simply the length of the curve: ${fmt(exact)}.`;
        if (integrand === 'saddle' && c.curve.closed)
          return 'Round the circle the saddle is positive exactly as much as it is negative, so the orange and blue stretches of the band cancel to zero.';
        return 'The band is as wide as f at each point of the curve: orange where f is positive adds, blue where it is negative takes away. The integral is its signed size.';
      case 'work': {
        const base = 'The band is as thick as the push along the path: orange where it helps the motion, blue where it fights.';
        if (c.curve.closed)
          return c.field.conservative ? `${base} This field does not spin, so round a closed loop it does no net work at all.` : base;
        return c.field.conservative
          ? `${base} This field does not spin, so the work between these two ends is the same by either path. Switch paths and see.`
          : `${base} This field spins, so the work depends on the route. Switch to the other path with the same ends and it changes.`;
      }
      case 'flux':
        if (c.curve.closed) {
          const base = 'The band lies on the side the flow crosses to, as wide as the flow: orange leaving, blue coming back in.';
          const runs = band(c.field, c.curve, 'across', BAND_WIDTH);
          if (runs.length === 0)
            return 'This field runs along the circle and never across it, so nothing gets through and the flux is zero.';
          if (vanishes(c.field.div))
            return `${base} Nothing is created inside this field, so whatever leaves on one side comes back in on the other.`;
          return runs.every((r) => r.sign > 0)
            ? `${base} Here the field only ever heads outward, so all of it adds.`
            : `${base} The field is created inside, so more leaves than comes back.`;
        }
        return 'The band lies on the side the flow crosses to, as wide as the flow: orange crossing to the right of the direction of travel, blue to the left.';
      case 'green':
        return form === 'circulation'
          ? 'Colour inside is the spin at each point; the band round the edge is the push along it. Everything inside adds up to exactly what the walk round the edge gives.'
          : 'Colour inside is how much flow each point creates; the band round the edge is the flow out through it. Everything created inside is exactly what leaves through the edge.';
    }
  })();

  return (
    <Stage
      pinned={
        <>
          <Plot2D
            xDomain={[-VIEW_2D, VIEW_2D]}
            yDomain={[-VIEW_2D, VIEW_2D]}
            layers={layers}
            xLabel="x"
            yLabel="y"
            equalAspect
            grid={false}
            height="fill"
          />
          <Readout items={readout} />
          <div className="equation">{equation}</div>
          <div className="note">{note}</div>
        </>
      }
    />
  );
}
