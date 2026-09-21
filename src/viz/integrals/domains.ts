/**
 * The places the integrals module integrates over: regions and curves.
 *
 * A region knows three things about itself — its boundary traced once
 * counter-clockwise, how to cut itself into pieces, and how to integrate a
 * function over itself exactly. The pieces are the part worth getting right.
 *
 * The obvious scheme, square cells counted when their centre falls inside the
 * region, was measured and rejected: on the unit disc its error went
 * 2.27e-2 → 6.98e-3 → 6.79e-3 as n went 10 → 20 → 40. The staircase edge never
 * settles, so a convergence plot would show the sum refusing to arrive. Instead
 * every region here is cut into pieces that cover it exactly, with no gaps and
 * no overlaps, each with a known area and one sample point. The error then
 * falls by four each time n doubles, on every region.
 */

import { integrate, integrate2 } from '../../core/math/quadrature';
import type { Scalar2 } from './presets';

export type Point = [number, number];

export interface Curve {
  id: string;
  label: string;
  closed: boolean;
  /** Position at parameter t in [0, 1]. */
  r(t: number): Point;
  /** Derivative of `r` with respect to t. */
  dr(t: number): Point;
  /**
   * Parameter values where the curve has a corner. Exact integrals are taken
   * between these, so a jump in direction never lands inside a quadrature panel.
   */
  breaks: number[];
}

/** One side of a piece as the reader thinks of it: a whole arc, not each of its drawn segments. */
export interface PieceEdge {
  mid: Point;
  /** Unit direction of travel when the piece is walked counter-clockwise. */
  direction: Point;
}

export interface Piece {
  /** The outline, counter-clockwise. Arcs are already broken into short segments. */
  polygon: Point[];
  /**
   * The outline cut into triangles, as index triples into `polygon`. Supplied
   * by the region because a disc sector is not convex, so fanning from one
   * corner would draw triangles outside it.
   */
  triangles: number[];
  /** The piece's logical sides, for drawing what crosses or runs along each one. */
  edges: PieceEdge[];
  /** Where the integrand is measured for this piece. */
  sample: Point;
  /** The exact area of the piece, not the area of its drawn outline. */
  area: number;
}

const unit = (dx: number, dy: number): Point => {
  const len = Math.hypot(dx, dy);
  return [dx / len, dy / len];
};

/** The sides of a straight-edged piece, from its corners in counter-clockwise order. */
const straightEdges = (corners: Point[]): PieceEdge[] =>
  corners.map((a, i) => {
    const b = corners[(i + 1) % corners.length];
    return { mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], direction: unit(b[0] - a[0], b[1] - a[1]) };
  });

export interface Region {
  id: string;
  label: string;
  area: number;
  bounds: { x: [number, number]; y: [number, number] };
  /** The edge, traced once counter-clockwise as t runs from 0 to 1. */
  boundary: Curve;
  /** How many straight sides the boundary has, so boundary steps can land on its corners. */
  sides: number;
  pieces(n: number): Piece[];
  /** ∬ f dA over the region, in the region's own natural coordinates. */
  integrate(f: Scalar2): number;
}

/* ------------------------------------------------------------------ curves */

/** A closed polygon traversed at equal parameter speed per side. */
function polygonCurve(id: string, label: string, vertices: Point[]): Curve {
  const k = vertices.length;
  const side = (t: number) => Math.min(k - 1, Math.floor(t * k));
  return {
    id,
    label,
    closed: true,
    r(t) {
      const i = side(t);
      const s = t * k - i;
      const [ax, ay] = vertices[i];
      const [bx, by] = vertices[(i + 1) % k];
      return [ax + s * (bx - ax), ay + s * (by - ay)];
    },
    dr(t) {
      const i = side(t);
      const [ax, ay] = vertices[i];
      const [bx, by] = vertices[(i + 1) % k];
      return [k * (bx - ax), k * (by - ay)];
    },
    breaks: Array.from({ length: k - 1 }, (_, i) => (i + 1) / k),
  };
}

const unitCircle: Curve = {
  id: 'circle',
  label: 'circle  (closed)',
  closed: true,
  r: (t) => [Math.cos(2 * Math.PI * t), Math.sin(2 * Math.PI * t)],
  dr: (t) => [-2 * Math.PI * Math.sin(2 * Math.PI * t), 2 * Math.PI * Math.cos(2 * Math.PI * t)],
  breaks: [],
};

/**
 * The two open curves share their endpoints, so switching between them changes
 * only the route. Work then visibly ignores the route for a conservative field
 * and does not for a spinning one, with no control added to show it.
 *
 * The endpoints are deliberately not symmetric about the origin: with mirrored
 * endpoints every preset field happened to do zero work on both routes, which
 * shows nothing.
 */
export const PATH_START: Point = [-0.9, -0.5];
export const PATH_END: Point = [0.8, 0.6];
const chord: Point = [PATH_END[0] - PATH_START[0], PATH_END[1] - PATH_START[1]];
const chordLength = Math.hypot(chord[0], chord[1]);
const across: Point = [-chord[1] / chordLength, chord[0] / chordLength];
const BOW = 0.55;

const straight: Curve = {
  id: 'straight',
  label: 'straight path',
  closed: false,
  r: (t) => [PATH_START[0] + t * chord[0], PATH_START[1] + t * chord[1]],
  dr: () => chord,
  breaks: [],
};

const bowed: Curve = {
  id: 'bowed',
  label: 'bowed path  (same ends)',
  closed: false,
  r: (t) => {
    const lift = BOW * Math.sin(Math.PI * t);
    return [PATH_START[0] + t * chord[0] + lift * across[0], PATH_START[1] + t * chord[1] + lift * across[1]];
  },
  dr: (t) => {
    const slope = BOW * Math.PI * Math.cos(Math.PI * t);
    return [chord[0] + slope * across[0], chord[1] + slope * across[1]];
  },
  breaks: [],
};

export const CURVES: Curve[] = [unitCircle, straight, bowed];

/* ----------------------------------------------------------------- regions */

const square: Region = {
  id: 'square',
  label: 'square',
  area: 4,
  bounds: { x: [-1, 1], y: [-1, 1] },
  boundary: polygonCurve('square-edge', 'edge of the square', [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]),
  sides: 4,
  pieces(n) {
    const h = 2 / n;
    const out: Piece[] = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x0 = -1 + i * h;
        const y0 = -1 + j * h;
        const corners: Point[] = [
          [x0, y0],
          [x0 + h, y0],
          [x0 + h, y0 + h],
          [x0, y0 + h],
        ];
        out.push({
          polygon: corners,
          triangles: [0, 1, 2, 0, 2, 3],
          edges: straightEdges(corners),
          sample: [x0 + h / 2, y0 + h / 2],
          area: h * h,
        });
      }
    }
    return out;
  },
  integrate: (f) => integrate2(f, -1, 1, () => -1, () => 1),
};

/**
 * Rings and sectors rather than squares.
 *
 * A sector's area is exactly r_mid·Δr·Δθ, so summing f at (r_mid, θ_mid) times
 * that area is the midpoint rule for ∬ f r dr dθ. The picture also shows why the
 * r is there: the pieces near the centre really are smaller.
 */
const disc: Region = {
  id: 'disc',
  label: 'disc',
  area: Math.PI,
  bounds: { x: [-1, 1], y: [-1, 1] },
  boundary: { ...unitCircle, id: 'disc-edge', label: 'edge of the disc' },
  sides: 4,
  pieces(n) {
    const rings = n;
    const sectors = 2 * n;
    const dr = 1 / rings;
    const dth = (2 * Math.PI) / sectors;
    // Enough segments per arc that a single sector's edge still reads as curved.
    const arcSegments = Math.max(1, Math.ceil(dth / (Math.PI / 32)));
    const arc = (radius: number, from: number, to: number): Point[] =>
      Array.from({ length: arcSegments + 1 }, (_, k) => {
        const th = from + ((to - from) * k) / arcSegments;
        return [radius * Math.cos(th), radius * Math.sin(th)];
      });
    const out: Piece[] = [];
    for (let i = 0; i < rings; i++) {
      const r0 = i * dr;
      const r1 = (i + 1) * dr;
      const rm = (r0 + r1) / 2;
      for (let j = 0; j < sectors; j++) {
        const t0 = j * dth;
        const t1 = (j + 1) * dth;
        const tm = (t0 + t1) / 2;
        const k = arcSegments;
        const outer = arc(r1, t0, t1);
        const along = (radius: number, th: number): Point => [radius * Math.cos(th), radius * Math.sin(th)];
        const outerEdge: PieceEdge = { mid: along(r1, tm), direction: [-Math.sin(tm), Math.cos(tm)] };
        const inwardEdge: PieceEdge = { mid: along((r0 + r1) / 2, t1), direction: [-Math.cos(t1), -Math.sin(t1)] };
        const outwardEdge: PieceEdge = { mid: along((r0 + r1) / 2, t0), direction: [Math.cos(t0), Math.sin(t0)] };
        if (r0 === 0) {
          // The innermost ring meets at the centre: a wedge, fanned from that point.
          const centre = k + 1;
          const triangles: number[] = [];
          for (let m = 0; m < k; m++) triangles.push(centre, m, m + 1);
          out.push({
            polygon: [...outer, [0, 0]],
            triangles,
            edges: [outerEdge, inwardEdge, outwardEdge],
            sample: along(rm, tm),
            area: rm * dr * dth,
          });
        } else {
          // Outer arc runs t0 → t1 at indices 0..k; inner arc runs back t1 → t0
          // at indices k+1..2k+1, so the inner point level with outer point m
          // sits at 2k+1−m. Quads between them split into two triangles each.
          const inner = arc(r0, t1, t0);
          const level = (m: number) => 2 * k + 1 - m;
          const triangles: number[] = [];
          for (let m = 0; m < k; m++) triangles.push(m, m + 1, level(m + 1), m, level(m + 1), level(m));
          out.push({
            polygon: [...outer, ...inner],
            triangles,
            edges: [
              outerEdge,
              inwardEdge,
              { mid: along(r0, tm), direction: [Math.sin(tm), -Math.cos(tm)] },
              outwardEdge,
            ],
            sample: along(rm, tm),
            area: rm * dr * dth,
          });
        }
      }
    }
    return out;
  },
  integrate: (f) =>
    integrate((th) => integrate((r) => f(r * Math.cos(th), r * Math.sin(th)) * r, 0, 1), 0, 2 * Math.PI),
};

const TRI_A: Point = [-1, -1];
const TRI_B: Point = [1, -1];
const TRI_C: Point = [0, 1];

/** n² congruent copies of the triangle, half of them upside down, sampled at their centroids. */
const triangle: Region = {
  id: 'triangle',
  label: 'triangle',
  area: 2,
  bounds: { x: [-1, 1], y: [-1, 1] },
  boundary: polygonCurve('triangle-edge', 'edge of the triangle', [TRI_A, TRI_B, TRI_C]),
  sides: 3,
  pieces(n) {
    const u: Point = [(TRI_B[0] - TRI_A[0]) / n, (TRI_B[1] - TRI_A[1]) / n];
    const v: Point = [(TRI_C[0] - TRI_A[0]) / n, (TRI_C[1] - TRI_A[1]) / n];
    const at = (i: number, j: number): Point => [TRI_A[0] + i * u[0] + j * v[0], TRI_A[1] + i * u[1] + j * v[1]];
    const area = 2 / (n * n);
    const centroid = (p: Point[]): Point => [(p[0][0] + p[1][0] + p[2][0]) / 3, (p[0][1] + p[1][1] + p[2][1]) / 3];
    const out: Piece[] = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n - j; i++) {
        const up: Point[] = [at(i, j), at(i + 1, j), at(i, j + 1)];
        out.push({ polygon: up, triangles: [0, 1, 2], edges: straightEdges(up), sample: centroid(up), area });
        if (i + j < n - 1) {
          const down: Point[] = [at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
          out.push({ polygon: down, triangles: [0, 1, 2], edges: straightEdges(down), sample: centroid(down), area });
        }
      }
    }
    return out;
  },
  // The top edge is y = 1 − 2|x|, which has a corner at x = 0; split there.
  integrate: (f) =>
    integrate2(f, -1, 0, () => -1, (x) => 1 + 2 * x) + integrate2(f, 0, 1, () => -1, (x) => 1 - 2 * x),
};

export const REGIONS: Region[] = [square, disc, triangle];

export const regionById = (id: string): Region => REGIONS.find((r) => r.id === id) ?? REGIONS[0];
export const curveById = (id: string): Curve => CURVES.find((c) => c.id === id) ?? CURVES[0];

/**
 * ∫₀¹ g(r(t), r′(t)) dt, split at the curve's corners.
 *
 * Every line integral in the module is this with a different g: f·|r′| for a
 * scalar, F·r′ for work, F·(y′, −x′) for flux.
 */
export function integrateAlong(curve: Curve, g: (p: Point, d: Point) => number): number {
  const edges = [0, ...curve.breaks, 1];
  let total = 0;
  for (let k = 0; k < edges.length - 1; k++) {
    // Nudge in from the corner so `r` and `dr` read the side being integrated.
    const a = edges[k];
    const b = edges[k + 1];
    total += integrate((t) => g(curve.r(Math.min(b, Math.max(a, t))), curve.dr(Math.min(b - 1e-15, Math.max(a, t)))), a, b);
  }
  return total;
}
