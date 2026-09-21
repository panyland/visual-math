/**
 * Integrals as the shape they measure, drawn whole.
 *
 * The claims the picture makes, each visible rather than asserted:
 *
 * 1. Every integral is the size of something you can see: a volume under a
 *    surface, a curtain under a curve, a band along a path as wide as the push
 *    or the flow. What stands above or to one side adds; the rest takes away.
 * 2. Green's theorem is two unrelated shapes, a coloured region and a band
 *    round its edge, that measure the same number.
 */

import { useMemo } from 'react';
import { Plot2D } from '../../core/plot2d/Plot2D';
import { Plot3D } from '../../core/plot3d/Plot3D';
import type { Layer } from '../../core/plot2d/layers';
import type { Layer3D } from '../../core/plot3d/layers3d';
import { evalOnGrid } from '../../core/math/grid';
import { Readout, type ReadoutItem } from '../../ui/Readout';
import { Stage } from '../../ui/Stage';
import type { ViewProps } from '../types';
import type { Params } from './index';
import { curveById, regionById, type Curve, type Point } from './domains';
import { fieldById, integrandById, type Field, type Scalar2 } from './presets';
import { exactEdge, exactFor, greenDensity, type Case, type GreenForm, type Kind } from './exact';
import { band, curtain, densityPatches, fieldCurtain, quiver, solid, traceCurve, type BandMode, type Mesh } from './geometry';

/**
 * How far the 2D view reaches. Every region and curve lies within ±1, and equal
 * aspect in a wide panel is limited by height, so each bit of padding here
 * shrinks the whole scene. This leaves just room for a band at the edge.
 */
const VIEW_2D = 1.2;
/** How far the surface is drawn, a little past every region so its edge is visible. */
const SURFACE_EXTENT = 1.15;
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

const meshLayer = (mesh: Mesh, color: string, opacity = 0.72): Layer3D[] =>
  mesh.vertices.length === 0 ? [] : [{ kind: 'mesh', vertices: mesh.vertices, indices: mesh.indices, color, opacity }];

/** Readout values within rounding of zero are zero, not a long exponent the reader might believe. */
const clean = (v: number) => (Math.abs(v) < 1e-12 ? 0 : v);

const loopSegments = (points: Point[]): [number, number, number][] => {
  const out: [number, number, number][] = [];
  for (let k = 0; k < points.length - 1; k++) out.push([points[k][0], points[k][1], 0], [points[k + 1][0], points[k + 1][1], 0]);
  return out;
};

/** The band along a curve, one polygon per stretch of one sign, orange adding and blue taking away. */
const bandLayers = (field: Field, curve: Curve, mode: BandMode): Layer[] =>
  band(field, curve, mode, BAND_WIDTH).map((run) => ({
    kind: 'polygon',
    xs: run.xs,
    ys: run.ys,
    color: run.sign > 0 ? 'fit' : 'data',
    opacity: 0.6,
    stroke: 'none',
  }));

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

/** Field arrows per side on the floor of a 3D scene. Fewer than in 2D: each is a cylinder and a cone. */
const FLOOR_ARROWS = 11;

/**
 * Work, flux or Green's theorem standing up: field arrows on the floor, a
 * curtain on the path as tall as F·T or F·n, and for Green a solid over the
 * region as tall as the curl or divergence.
 */
function vectorScene(c: Case) {
  const mode: BandMode = c.kind === 'work' || (c.kind === 'green' && c.form === 'circulation') ? 'along' : 'across';
  const path = c.kind === 'green' ? c.region.boundary : c.curve;
  const layers: Layer3D[] = [{ kind: 'box' }];
  for (const a of quiver(c.field, SURFACE_EXTENT - 0.1, FLOOR_ARROWS)) {
    layers.push({ kind: 'arrow', from: [a.x1, a.y1, 0], to: [a.x2, a.y2, 0], color: 'neutral', radius: 0.005, opacity: 0.6 });
  }

  const meshes: Mesh[] = [];
  if (c.kind === 'green') {
    // No walls: the edge curtain stands exactly where they would be.
    const inside = solid(c.region, greenDensity(c), { walls: false });
    layers.push(...meshLayer(inside.up, 'fit', 0.45), ...meshLayer(inside.down, 'data', 0.45));
    meshes.push(inside.up, inside.down);
  }
  const standing = fieldCurtain(c.field, path, mode);
  layers.push(...meshLayer(standing.up, 'fit'), ...meshLayer(standing.down, 'data'));
  meshes.push(standing.up, standing.down);

  layers.push({ kind: 'segments', points: loopSegments(traceCurve(path)), color: 'text', opacity: 0.9 });
  const [x, y] = path.r(0.375);
  const [dx, dy] = path.dr(0.375);
  const len = Math.hypot(dx, dy);
  layers.push({ kind: 'arrow', from: [x - (dx / len) * 0.12, y - (dy / len) * 0.12, 0], to: [x, y, 0], color: 'text', radius: 0.01 });

  let lo = 0;
  let hi = 0;
  for (const m of meshes) for (const v of m.vertices) (lo = Math.min(lo, v[2])), (hi = Math.max(hi, v[2]));
  // A field that never crosses or pushes leaves nothing standing; keep a sensible box.
  const span = hi - lo > 1e-9 ? hi - lo : 2;
  const zDomain: [number, number] = hi - lo > 1e-9 ? [lo - 0.08 * span, hi + 0.08 * span] : [-1, 1];

  const edgeLabel = mode === 'along' ? 'F·T' : 'F·n';
  const zLabel = c.kind === 'green' ? `${c.form === 'circulation' ? 'curl F' : 'div F'}, ${edgeLabel}` : edgeLabel;
  return { layers, zDomain, zLabel };
}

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

  const is3D = kind === 'double' || kind === 'line' || params.view === '3d';

  /* ------------------------------------------------------------ 3D scene */

  const scene3D = useMemo(() => {
    if (!is3D) return null;
    if (kind !== 'double' && kind !== 'line') return vectorScene(c);
    const f = c.integrand.f;
    const grid = evalOnGrid(f, [-SURFACE_EXTENT, SURFACE_EXTENT], [-SURFACE_EXTENT, SURFACE_EXTENT], 41, 41);
    let lo = 0;
    let hi = 0;
    for (const row of grid.z) for (const v of row) (lo = Math.min(lo, v)), (hi = Math.max(hi, v));
    const pad = 0.08 * Math.max(hi - lo, 1e-6);

    // Fainter over a curtain: it stands under the surface and would otherwise be
    // seen only through it.
    const surfaceOpacity = kind === 'line' ? 0.16 : 0.2;
    const layers: Layer3D[] = [{ kind: 'box' }, { kind: 'surface', xs: grid.xs, ys: grid.ys, z: grid.z, opacity: surfaceOpacity, seeThrough: true }];
    const { up, down } = kind === 'double' ? solid(c.region, f) : curtain(c.curve, f);
    layers.push(...meshLayer(up, 'fit'), ...meshLayer(down, 'data'));
    const outline = traceCurve(kind === 'double' ? c.region.boundary : c.curve);
    layers.push({ kind: 'segments', points: loopSegments(outline), color: 'text', opacity: 0.9 });
    return { layers, zDomain: [lo - pad, hi + pad] as [number, number], zLabel: 'f' };
  }, [is3D, kind, c]);

  /* ------------------------------------------------------------ 2D scene */

  const layers2D = useMemo<Layer[]>(() => {
    if (is3D) return [];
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
  }, [is3D, kind, form, c]);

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
        return `∬ f dA  =  volume above − volume below  =  ${fmt(exact)}`;
      case 'line':
        return `∫ f ds  =  curtain area above − area below  =  ${fmt(exact)}`;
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
    const standing = params.view === '3d';
    switch (kind) {
      case 'double':
        if (integrand === 'one')
          return `With f = 1 the solid is one unit tall everywhere, so its volume is just the area of the ${c.region.label}: ${fmt(c.region.area)}.`;
        if (integrand === 'saddle')
          return Math.abs(exact) < 1e-9
            ? `Where the saddle dips below the plane the solid hangs underneath and counts as negative. Over the ${c.region.label} the volume above and the volume below cancel exactly.`
            : 'Where the saddle dips below the plane the solid hangs underneath and counts as negative, so the volume above and below only partly cancel.';
        return 'The integral is the volume of the solid between the plane and the surface, standing on the region.';
      case 'line':
        if (integrand === 'one')
          return `With f = 1 the curtain is one unit tall everywhere, so its area is simply the length of the curve: ${fmt(exact)}.`;
        if (integrand === 'saddle' && c.curve.closed)
          return 'Round the circle the saddle rises above the plane exactly as much as it falls below, so the curtain’s area cancels to zero.';
        return 'The integral is the area of the curtain hanging from the curve up to the surface.';
      case 'work': {
        const base = standing
          ? 'The curtain stands on the path, as tall as the push along it: orange where it helps the motion, blue where it fights. Its area is the work.'
          : 'The band is as thick as the push along the path: orange where it helps the motion, blue where it fights.';
        if (c.curve.closed)
          return c.field.conservative ? `${base} This field does not spin, so round a closed loop it does no net work at all.` : base;
        return c.field.conservative
          ? `${base} This field does not spin, so the work between these two ends is the same by either path. Switch paths and see.`
          : `${base} This field spins, so the work depends on the route. Switch to the other path with the same ends and it changes.`;
      }
      case 'flux':
        if (c.curve.closed) {
          const base = standing
            ? 'The curtain stands on the circle, as tall as the flow through it: orange leaving, blue coming back in. Its area is the flux.'
            : 'The band lies on the side the flow crosses to, as wide as the flow: orange leaving, blue coming back in.';
          const runs = band(c.field, c.curve, 'across', BAND_WIDTH);
          if (runs.length === 0)
            return 'This field runs along the circle and never across it, so nothing gets through and the flux is zero.';
          if (vanishes(c.field.div))
            return `${base} Nothing is created inside this field, so whatever leaves on one side comes back in on the other.`;
          return runs.every((r) => r.sign > 0)
            ? `${base} Here the field only ever heads outward, so all of it adds.`
            : `${base} The field is created inside, so more leaves than comes back.`;
        }
        return standing
          ? 'The curtain stands on the path, as tall as the flow through it: orange crossing to the right of the direction of travel, blue to the left. Its area is the flux.'
          : 'The band lies on the side the flow crosses to, as wide as the flow: orange crossing to the right of the direction of travel, blue to the left.';
      case 'green':
        if (standing)
          return form === 'circulation'
            ? 'The solid over the region is as tall as the spin at each point; the curtain round the edge is as tall as the push along it. They share one height scale and can look very different, yet the solid’s volume is exactly the curtain’s area.'
            : 'The solid over the region is as tall as the flow created at each point; the curtain round the edge is as tall as the flow out through it. They share one height scale and can look very different, yet the solid’s volume is exactly the curtain’s area.';
        return form === 'circulation'
          ? 'Colour inside is the spin at each point; the band round the edge is the push along it. Everything inside adds up to exactly what the walk round the edge gives.'
          : 'Colour inside is how much flow each point creates; the band round the edge is the flow out through it. Everything created inside is exactly what leaves through the edge.';
    }
  })();

  const plot = scene3D ? (
    <Plot3D
      xDomain={[-SURFACE_EXTENT, SURFACE_EXTENT]}
      yDomain={[-SURFACE_EXTENT, SURFACE_EXTENT]}
      zDomain={scene3D.zDomain}
      layers={scene3D.layers}
      xLabel="x"
      yLabel="y"
      zLabel={scene3D.zLabel}
      height="fill"
    />
  ) : (
    <Plot2D
      xDomain={[-VIEW_2D, VIEW_2D]}
      yDomain={[-VIEW_2D, VIEW_2D]}
      layers={layers2D}
      xLabel="x"
      yLabel="y"
      equalAspect
      grid={false}
      height="fill"
    />
  );

  return (
    <Stage
      pinned={
        <>
          {plot}
          <Readout items={readout} />
          <div className="equation">{equation}</div>
          <div className="note">{note}</div>
        </>
      }
    />
  );
}
