/**
 * Geometry for a linear map between spaces that need not be the same size.
 *
 * The whole module lives in one plane. A line is drawn as the x-axis, `y = 0`,
 * inside that plane, so `R¹` and `R²` share a scene and the reader watches the
 * plane fall onto the line, or the line lift off into the plane, as a single
 * motion rather than as two pictures side by side.
 *
 * Everything here is pure and shape-agnostic: hand it a 2 x n matrix and it
 * gives back points in the plane.
 */

import { type Matrix, type Vector, matVec, shape } from '../../core/math/linalg';

export type Point2 = [number, number];

/** The three shapes the module offers, keyed by what the reader picks. */
export type MapShape = '1x2' | '2x1' | '2x2';

export interface Sizes {
  /** Rows of the matrix, so the dimension of the space it maps *into*. */
  rows: number;
  /** Columns of the matrix, so the dimension of the space it maps *from*. */
  cols: number;
}

export const SIZES: Record<MapShape, Sizes> = {
  '1x2': { rows: 1, cols: 2 },
  '2x1': { rows: 2, cols: 1 },
  '2x2': { rows: 2, cols: 2 },
};

/** Pad a vector out to two components, which is how `R¹` enters the plane. */
export function embed2(v: Vector): Point2 {
  return [v[0] ?? 0, v[1] ?? 0];
}

/**
 * The 2 x n matrix that places an input vector in the plane at blend `t`.
 *
 * At `t = 0` it is the plain inclusion, so an input sits where it started: a
 * point of the line lies on the x-axis, a point of the plane lies where it is.
 * At `t = 1` it is `A` with a row of zeros added when the output is a line. In
 * between it is the straight-line blend, which is a linear map at every `t` —
 * so the grid stays a grid the whole way through, and the motion never shows
 * anything a matrix could not do.
 */
export function sceneMap(a: Matrix, t: number): Matrix {
  const [rows, cols] = shape(a);
  const out: Matrix = [];
  for (let i = 0; i < 2; i++) {
    const row = new Array<number>(cols).fill(0);
    for (let j = 0; j < cols; j++) {
      const included = i === j ? 1 : 0;
      const mapped = i < rows ? a[i][j] : 0;
      row[j] = (1 - t) * included + t * mapped;
    }
    out.push(row);
  }
  return out;
}

/** An input vector placed in the plane by `e`, a 2 x n scene map. */
export function place(e: Matrix, v: Vector): Point2 {
  return embed2(matVec(e, v));
}

/**
 * A point drawn in input coordinates — where it sits at `t = 0` — carried by `e`.
 *
 * An input from `R¹` sits on the x-axis at `t = 0`, so its second coordinate is
 * always zero and dropping it loses nothing.
 */
export function carry(e: Matrix, p: Point2): Point2 {
  return place(e, p.slice(0, shape(e)[1]));
}

/**
 * The ruled lines of the input space, carried into the plane by `e`.
 *
 * A plane gets a full square lattice. A line gets itself, as one segment, with
 * a short cross-tick at every step, so the reader can see the steps stay evenly
 * spaced wherever the line goes. The ticks are kept square to the carried line
 * and of a fixed length, since they mark positions on it rather than being a
 * part of the input space themselves; once the line has shrunk to a point
 * there is nothing left to tick. Returned as a flat list of endpoint pairs,
 * which is what a segments layer takes. Only the endpoints need mapping: a
 * linear map sends a straight line to a straight line.
 */
export function domainGrid(e: Matrix, extent: number, step: number, tick = 0.07): Point2[] {
  const cols = shape(e)[1];
  const out: Point2[] = [];
  const at = (...v: number[]) => place(e, v);

  if (cols === 1) {
    out.push(at(-extent), at(extent));
    const [dx, dy] = at(1);
    const length = Math.hypot(dx, dy);
    if (length < 1e-9) return out;
    const nx = (-dy / length) * tick;
    const ny = (dx / length) * tick;
    for (let k = -extent; k <= extent + 1e-9; k += step) {
      const [x, y] = at(k);
      out.push([x - nx, y - ny], [x + nx, y + ny]);
    }
    return out;
  }

  for (let k = -extent; k <= extent + 1e-9; k += step) {
    out.push(at(k, -extent), at(k, extent));
    out.push(at(-extent, k), at(extent, k));
  }
  return out;
}

/**
 * The unit segment, or the unit square, carried into the plane by `e`, as the
 * corners of a polygon.
 *
 * Watching it flatten is the most direct sight of rank loss there is: a square
 * with no area, or a segment with no length, is a map that has thrown a
 * direction away.
 */
export function unitShape(e: Matrix): Point2[] {
  const cols = shape(e)[1];
  const corners: Vector[] =
    cols === 1
      ? [[0], [1]]
      : [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ];
  return corners.map((c) => place(e, c));
}

/** A subspace, or a shifted copy of one, as far as a picture of it goes. */
export type Flat =
  | { kind: 'point'; at: Point2 }
  | { kind: 'line'; from: Point2; to: Point2 }
  | { kind: 'plane'; corners: Point2[] }
  | { kind: 'none' };

/**
 * The flat through `origin` spanned by `basis`, cut down to the square
 * `[-bound, bound]²`.
 *
 * The same drawing serves three different objects: the image, the kernel, and
 * the set of solutions. No basis vectors is a single point, one is a line, two
 * are the whole plane, which comes back as the square itself. A line that
 * misses the square has nothing to show and comes back as `none`.
 *
 * Only the direction of a line matters here, not its length. A kernel is made
 * to shrink during the motion by clipping it in *input* coordinates and then
 * carrying the ends, which is what the caller does.
 */
export function flat(basis: Point2[], bound: number, origin: Point2 = [0, 0]): Flat {
  const square: Point2[] = [
    [-bound, -bound],
    [bound, -bound],
    [bound, bound],
    [-bound, bound],
  ];
  if (basis.length >= 2) return { kind: 'plane', corners: square };

  const d = basis[0];
  if (!d || Math.hypot(d[0], d[1]) < 1e-12) return { kind: 'point', at: [origin[0], origin[1]] };

  // Liang–Barsky: the parameter range of origin + s·d inside the square,
  // narrowed one axis at a time.
  let lo = -Infinity;
  let hi = Infinity;
  for (let i = 0; i < 2; i++) {
    if (Math.abs(d[i]) < 1e-15) {
      if (Math.abs(origin[i]) > bound) return { kind: 'none' };
      continue;
    }
    const s1 = (-bound - origin[i]) / d[i];
    const s2 = (bound - origin[i]) / d[i];
    lo = Math.max(lo, Math.min(s1, s2));
    hi = Math.min(hi, Math.max(s1, s2));
  }
  if (!(lo < hi)) return { kind: 'none' };
  const at = (s: number): Point2 => [origin[0] + s * d[0], origin[1] + s * d[1]];
  return { kind: 'line', from: at(lo), to: at(hi) };
}

/**
 * The largest coordinate the picture reaches, for sizing the view.
 *
 * The image of a square is a polygon, so its extreme points are the images of
 * the square's own corners; checking those is exact and costs nothing. Extra
 * points are folded in so a target vector placed far out still lands on
 * screen instead of off the edge.
 */
export function reach(e: Matrix, extent: number, extra: Point2[] = []): number {
  const cols = shape(e)[1];
  let max = 1e-6;
  for (let mask = 0; mask < 1 << cols; mask++) {
    const corner = Array.from({ length: cols }, (_, j) => (mask & (1 << j) ? extent : -extent));
    for (const value of matVec(e, corner)) max = Math.max(max, Math.abs(value));
  }
  for (const p of extra) for (const value of p) max = Math.max(max, Math.abs(value));
  return max;
}

/**
 * The matrix rewritten so that only `target` of its columns point anywhere new.
 *
 * The leading `target` columns are left exactly as they are, and every column
 * after them becomes the sum of those. The rank of the result is the rank of
 * the leading block, so as long as those columns were independent — which they
 * are for anything but a deliberately degenerate matrix — the rank comes out at
 * `target` exactly.
 *
 * This exists because sliders cannot reach the cases worth seeing. Exact
 * dependence between columns is a measure-zero event, and every interesting
 * thing the module has to say about solutions happens exactly there. A sum is
 * chosen over a projection because it keeps the entries on the same grid the
 * sliders use, so the controls still tell the truth afterwards.
 */
export function reduceToRank(a: Matrix, target: number): Matrix {
  const cols = shape(a)[1];
  const keep = Math.max(0, Math.min(target, cols));
  return a.map((row) => {
    let sum = 0;
    for (let j = 0; j < keep; j++) sum += row[j];
    return row.map((value, j) => (j < keep ? value : sum));
  });
}
