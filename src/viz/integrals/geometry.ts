/**
 * The drawing side of the integrals module: everything the picture needs, as
 * plain data, with no React and no renderer.
 *
 * Every shape drawn is the integral itself, not an approximation to it: the
 * solid under a surface, the curtain under a curve, a band along a path as wide
 * as the integrand. Nothing is cut into pieces the reader has to add up.
 */

import { diverging } from '../../core/color';
import type { Curve, Point, Region } from './domains';
import type { Field, Scalar2 } from './presets';

export type Point3 = [number, number, number];

export interface Mesh {
  vertices: Point3[];
  indices: number[];
}

/** How finely a region is triangulated for drawing. High enough that the facets read as smooth. */
const REGION_RESOLUTION = 36;
/** Samples along a curve for walls and bands. A multiple of 3 and 4, so polygon corners are hit. */
const CURVE_SAMPLES = 240;

const emptyMesh = (): Mesh => ({ vertices: [], indices: [] });

/** Adds a convex polygon to a mesh as a fan. */
function addFan(mesh: Mesh, polygon: Point3[]) {
  if (polygon.length < 3) return;
  const base = mesh.vertices.length;
  mesh.vertices.push(...polygon);
  for (let k = 1; k < polygon.length - 1; k++) mesh.indices.push(base, base + k, base + k + 1);
}

/**
 * The part of a convex polygon on one side of z = 0, with the cut made where
 * the height, interpolated linearly along an edge, crosses zero.
 */
function clipBySign(polygon: Point3[], sign: 1 | -1): Point3[] {
  const out: Point3[] = [];
  for (let k = 0; k < polygon.length; k++) {
    const a = polygon[k];
    const b = polygon[(k + 1) % polygon.length];
    const inA = sign * a[2] >= 0;
    const inB = sign * b[2] >= 0;
    if (inA) out.push(a);
    if (inA !== inB) {
      const t = a[2] / (a[2] - b[2]);
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), 0]);
    }
  }
  return out;
}

/** Splits a polygon into what lies above the plane and what hangs below it. */
function addSplit(up: Mesh, down: Mesh, polygon: Point3[]) {
  if (polygon.some((p) => p[2] > 0)) addFan(up, clipBySign(polygon, 1));
  if (polygon.some((p) => p[2] < 0)) addFan(down, clipBySign(polygon, -1));
}

/**
 * An upright wall standing on a path in the plane, from z = 0 up to f.
 *
 * Split by sign, cut exactly where f crosses zero, because what stands above the
 * plane adds to the integral and what hangs below takes away.
 */
export const wall = (points: Point[], f: Scalar2) => wallOf(points, points.map(([x, y]) => f(x, y)));

/** The same wall with its height given at each point, for heights that depend on more than position. */
export function wallOf(points: Point[], h: number[]): { up: Mesh; down: Mesh } {
  const up = emptyMesh();
  const down = emptyMesh();
  for (let k = 0; k < points.length - 1; k++) {
    const [ax, ay] = points[k];
    const [bx, by] = points[k + 1];
    const [ha, hb] = [h[k], h[k + 1]];
    if (!Number.isFinite(ha) || !Number.isFinite(hb)) continue;
    for (const sign of [1, -1] as const) {
      const mesh = sign > 0 ? up : down;
      if (sign * ha <= 0 && sign * hb <= 0) continue;
      let p: Point3 = [ax, ay, ha];
      let q: Point3 = [bx, by, hb];
      // Where f crosses zero inside the step, the wall on this side stops there.
      if (sign * ha < 0 || sign * hb < 0) {
        const t = ha / (ha - hb);
        const cut: Point3 = [ax + t * (bx - ax), ay + t * (by - ay), 0];
        if (sign * ha < 0) p = cut;
        else q = cut;
      }
      addFan(mesh, [
        [p[0], p[1], 0],
        [q[0], q[1], 0],
        q,
        p,
      ]);
    }
  }
  return { up, down };
}

/**
 * The solid between the plane and z = f over a region: its curved top and the
 * wall round its edge. Its signed volume is ∬ f dA. Without `walls` only the
 * top is drawn, for when something else stands on the edge.
 */
export function solid(region: Region, f: Scalar2, { walls = true }: { walls?: boolean } = {}): { up: Mesh; down: Mesh } {
  const up = emptyMesh();
  const down = emptyMesh();
  for (const piece of region.pieces(REGION_RESOLUTION)) {
    const lifted: Point3[] = piece.polygon.map(([x, y]) => [x, y, f(x, y)]);
    for (let k = 0; k < piece.triangles.length; k += 3) {
      addSplit(up, down, [lifted[piece.triangles[k]], lifted[piece.triangles[k + 1]], lifted[piece.triangles[k + 2]]]);
    }
  }
  if (!walls) return { up, down };
  const sides = wall(traceCurve(region.boundary, CURVE_SAMPLES), f);
  return { up: merge(up, sides.up), down: merge(down, sides.down) };
}

/** The curtain hanging between a curve and the surface above it. Its signed area is ∫ f ds. */
export const curtain = (curve: Curve, f: Scalar2) => wall(traceCurve(curve, CURVE_SAMPLES), f);

/**
 * A curtain standing on a curve, as tall as F·T (`along`) or F·n (`across`).
 *
 * The flat band stood upright, with the integrand as its height instead of its
 * width. Its signed area is the work or the flux.
 */
export function fieldCurtain(field: Field, curve: Curve, mode: BandMode): { up: Mesh; down: Mesh } {
  const samples = sampleAlong(field, curve, mode);
  return wallOf(
    samples.map((s) => s.p),
    samples.map((s) => s.g),
  );
}

function merge(a: Mesh, b: Mesh): Mesh {
  const base = a.vertices.length;
  return { vertices: [...a.vertices, ...b.vertices], indices: [...a.indices, ...b.indices.map((i) => i + base)] };
}

/** Points along a curve, closing the loop for a closed one. */
export function traceCurve(curve: Curve, samples = 160): Point[] {
  return Array.from({ length: samples + 1 }, (_, k) => curve.r(k / samples));
}

export interface Arrow2 {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * The field sampled on a grid, scaled so the strongest arrow nearly fills its cell.
 *
 * The scale is shared by every arrow, so relative length is honest: an arrow
 * half as long is a push half as strong.
 */
export function quiver(field: Field, extent: number, perSide: number): Arrow2[] {
  const spacing = (2 * extent) / perSide;
  const centres: Point[] = [];
  for (let j = 0; j < perSide; j++) {
    for (let i = 0; i < perSide; i++) centres.push([-extent + (i + 0.5) * spacing, -extent + (j + 0.5) * spacing]);
  }
  const values = centres.map(([x, y]) => field.F(x, y));
  const strongest = Math.max(...values.map(([p, q]) => Math.hypot(p, q)));
  if (!(strongest > 0)) return [];
  const scale = (0.8 * spacing) / strongest;
  return centres.map(([x, y], k) => {
    const [p, q] = values[k];
    return { x1: x - 0.5 * scale * p, y1: y - 0.5 * scale * q, x2: x + 0.5 * scale * p, y2: y + 0.5 * scale * q };
  });
}

/** What a band measures along a path: the push along it, or the flow across it. */
export type BandMode = 'along' | 'across';

/** One stretch of a band where the integrand keeps one sign, as a closed outline. */
export interface BandRun {
  xs: number[];
  ys: number[];
  sign: 1 | -1;
}

interface BandSample {
  p: Point;
  /** Unit normal on the right of the direction of travel. */
  n: Point;
  g: number;
}

/**
 * The integrand along a curve, F·T or F·n, at evenly spaced points. Shared by
 * the band and the curtain, so the flat and upright pictures read identical values.
 */
function sampleAlong(field: Field, curve: Curve, mode: BandMode): BandSample[] {
  // Sample each corner twice, once with each side's direction, so the band
  // turns the corner instead of cutting across it.
  const ts: { t: number; side: number }[] = [];
  const cuts = new Set(curve.breaks);
  for (let k = 0; k <= CURVE_SAMPLES; k++) {
    const t = k / CURVE_SAMPLES;
    const onBreak = [...cuts].some((b) => Math.abs(b - t) < 1e-12);
    if (onBreak) ts.push({ t, side: t - 1e-9 }, { t, side: t });
    else ts.push({ t, side: Math.min(t, 1 - 1e-12) });
  }
  // Position and direction are read at the same parameter; reading them a hair
  // apart leaves a sliver of F·n on a curve the field never crosses.
  return ts.map(({ side }): BandSample => {
    const p = curve.r(side);
    const [dx, dy] = curve.dr(side);
    const len = Math.hypot(dx, dy);
    const T: Point = [dx / len, dy / len];
    const n: Point = [T[1], -T[0]];
    const [P, Q] = field.F(p[0], p[1]);
    const dir = mode === 'along' ? T : n;
    return { p, n, g: P * dir[0] + Q * dir[1] };
  });
}

/**
 * A band along a curve, as wide as the integrand at every point.
 *
 * `along` reads F·T, the push in the direction of travel, and centres the band
 * on the curve: a thick line whose thickness is the push. `across` reads F·n,
 * the flow through the curve toward its right, and lays the band on the side
 * the flow goes to. Either way its area is a fixed multiple of ∫ |g| ds, split
 * into runs of one sign so a colour can say whether a stretch adds or subtracts.
 *
 * The width scale is shared along the whole curve, and set so the widest point
 * is `maxWidth`.
 */
export function band(field: Field, curve: Curve, mode: BandMode, maxWidth: number): BandRun[] {
  const samples = sampleAlong(field, curve, mode);
  const largest = Math.max(...samples.map((s) => Math.abs(s.g)));
  if (!(largest > 1e-9)) return [];
  const scale = maxWidth / largest;

  // Break into runs of one sign, starting and ending each at the zero crossing.
  const runs: BandSample[][] = [];
  let current: BandSample[] = [];
  for (let k = 0; k < samples.length; k++) {
    const s = samples[k];
    const prev = samples[k - 1];
    if (prev && prev.g * s.g < 0) {
      const t = prev.g / (prev.g - s.g);
      const zero: BandSample = {
        p: [prev.p[0] + t * (s.p[0] - prev.p[0]), prev.p[1] + t * (s.p[1] - prev.p[1])],
        n: prev.n,
        g: 0,
      };
      current.push(zero);
      runs.push(current);
      current = [zero];
    }
    current.push(s);
    if (Math.abs(s.g) < 1e-12 && current.length > 1) {
      runs.push(current);
      current = [s];
    }
  }
  if (current.length > 0) runs.push(current);

  // Round a closed curve, the run through t = 0 was cut in two by the start.
  if (curve.closed && runs.length > 1) {
    const first = runs[0];
    const last = runs[runs.length - 1];
    const sFirst = Math.sign(first.reduce((a, s) => a + s.g, 0));
    const sLast = Math.sign(last.reduce((a, s) => a + s.g, 0));
    if (sFirst === sLast && sFirst !== 0) {
      runs[0] = [...last, ...first];
      runs.pop();
    }
  }

  const out: BandRun[] = [];
  for (const run of runs) {
    const total = run.reduce((a, s) => a + s.g, 0);
    if (run.length < 2 || Math.abs(total) < 1e-12) continue;
    const outer: Point[] = [];
    const inner: Point[] = [];
    for (const { p, n, g } of run) {
      if (mode === 'along') {
        const half = (Math.abs(g) * scale) / 2;
        outer.push([p[0] + n[0] * half, p[1] + n[1] * half]);
        inner.push([p[0] - n[0] * half, p[1] - n[1] * half]);
      } else {
        outer.push([p[0] + n[0] * g * scale, p[1] + n[1] * g * scale]);
        inner.push(p);
      }
    }
    const outline = [...outer, ...inner.reverse()];
    out.push({ xs: outline.map((q) => q[0]), ys: outline.map((q) => q[1]), sign: total > 0 ? 1 : -1 });
  }
  return out;
}

/**
 * The region finely triangulated and coloured by a signed density, on a scale
 * symmetric about zero, so zero is always the neutral middle.
 */
export function densityPatches(region: Region, density: Scalar2): { polygons: { xs: number[]; ys: number[] }[]; fills: string[] } {
  // The disc's n rings of 2n sectors already has twice the pieces of the others at the same n.
  const pieces = region.pieces(region.id === 'disc' ? 48 : 96);
  const values = pieces.map((p) => density(p.sample[0], p.sample[1]));
  const largest = Math.max(0, ...values.map(Math.abs));
  return {
    polygons: pieces.map((p) => ({ xs: p.polygon.map((q) => q[0]), ys: p.polygon.map((q) => q[1]) })),
    fills: values.map((v) => diverging(largest > 1e-12 ? 0.5 + (0.5 * v) / largest : 0.5)),
  };
}
