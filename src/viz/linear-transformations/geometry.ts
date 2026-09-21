/**
 * Geometry for a linear map between spaces that need not be the same size.
 *
 * The whole module lives in one 3D box. A plane is drawn as the `z = 0` plane
 * inside that box, so `R²` and `R³` share a scene and the reader watches space
 * fall onto the plane, or the plane lift off into space, as a single motion
 * rather than as two pictures side by side.
 *
 * Everything here is pure and shape-agnostic: hand it a 3 x n matrix and it
 * gives back points in the box.
 */

import { type Matrix, type Vector, matVec, shape } from '../../core/math/linalg';

export type Point3 = [number, number, number];

/** The three shapes the module offers, keyed by what the reader picks. */
export type MapShape = '3x2' | '2x3' | '3x3';

export interface Sizes {
  /** Rows of the matrix, so the dimension of the space it maps *into*. */
  rows: number;
  /** Columns of the matrix, so the dimension of the space it maps *from*. */
  cols: number;
}

export const SIZES: Record<MapShape, Sizes> = {
  '3x2': { rows: 3, cols: 2 },
  '2x3': { rows: 2, cols: 3 },
  '3x3': { rows: 3, cols: 3 },
};

/** Pad a vector out to three components, which is how `R²` enters the box. */
export function embed3(v: Vector): Point3 {
  return [v[0] ?? 0, v[1] ?? 0, v[2] ?? 0];
}

/**
 * The 3 x n matrix that places an input vector in the box at blend `t`.
 *
 * At `t = 0` it is the plain inclusion, so an input sits where it started: a
 * point of the plane lies on `z = 0`, a point of space lies where it is. At
 * `t = 1` it is `A` with a row of zeros added when the output is a plane. In
 * between it is the straight-line blend, which is a linear map at every `t` —
 * so the grid stays a grid the whole way through, and the motion never shows
 * anything a matrix could not do.
 */
export function sceneMap(a: Matrix, t: number): Matrix {
  const [rows, cols] = shape(a);
  const out: Matrix = [];
  for (let i = 0; i < 3; i++) {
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

/** An input vector placed in the box by `e`, a 3 x n scene map. */
export function place(e: Matrix, v: Vector): Point3 {
  return embed3(matVec(e, v));
}

/**
 * The ruled lines of the input space, carried into the box by `e`.
 *
 * A plane gets a full square lattice; space gets lines on its three coordinate
 * planes only, because a lattice through every point of a cube is an
 * unreadable thicket. Returned as a flat list of endpoint pairs, which is what
 * a segments layer takes. Only the endpoints need mapping: a linear map sends
 * a straight line to a straight line, so there is no curve to sample.
 */
export function domainGrid(e: Matrix, extent: number, step: number): Point3[] {
  const cols = shape(e)[1];
  const out: Point3[] = [];
  const at = (...v: number[]) => place(e, v);

  for (let k = -extent; k <= extent + 1e-9; k += step) {
    if (cols === 2) {
      out.push(at(k, -extent), at(k, extent));
      out.push(at(-extent, k), at(extent, k));
    } else {
      out.push(at(k, -extent, 0), at(k, extent, 0));
      out.push(at(-extent, k, 0), at(extent, k, 0));
      out.push(at(k, 0, -extent), at(k, 0, extent));
      out.push(at(-extent, 0, k), at(extent, 0, k));
      out.push(at(0, k, -extent), at(0, k, extent));
      out.push(at(0, -extent, k), at(0, extent, k));
    }
  }
  return out;
}

export interface Mesh {
  vertices: Point3[];
  indices: number[];
}

/**
 * The unit square, or the unit cube, carried into the box by `e`.
 *
 * Watching it flatten is the most direct sight of rank loss there is: a solid
 * with no volume, or a patch with no area, is a map that has thrown a
 * direction away.
 */
export function unitShape(e: Matrix): Mesh {
  const cols = shape(e)[1];
  if (cols === 2) {
    const corners: Vector[] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    return { vertices: corners.map((c) => place(e, c)), indices: [0, 1, 2, 0, 2, 3] };
  }
  const corners: Vector[] = [
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 0],
    [0, 0, 1],
    [1, 0, 1],
    [1, 1, 1],
    [0, 1, 1],
  ];
  return {
    vertices: corners.map((c) => place(e, c)),
    // Two triangles per face, six faces.
    indices: [
      0, 1, 2, 0, 2, 3, // bottom
      4, 6, 5, 4, 7, 6, // top
      0, 4, 5, 0, 5, 1, // front
      1, 5, 6, 1, 6, 2, // right
      2, 6, 7, 2, 7, 3, // back
      3, 7, 4, 3, 4, 0, // left
    ],
  };
}

export interface Flat {
  /** Endpoint pairs, when the flat is a line. */
  segments?: Point3[];
  /** A filled patch, when the flat is a plane. */
  mesh?: Mesh;
}

/**
 * A line or a plane through `origin`, spanned by `basis`, sized to `radius`.
 *
 * The same drawing serves three different objects: the image, the kernel, and
 * the set of solutions. A basis of one vector is a line, two is a patch of
 * plane, and anything else draws nothing — an empty basis is a single point,
 * and three vectors are the whole box, neither of which is worth an outline.
 *
 * The basis is used at the length it arrives with rather than being
 * renormalised, so a kernel carried through the animation shrinks to a point
 * as it should instead of staying stubbornly full size.
 */
export function flat(basis: Point3[], radius: number, origin: Point3 = [0, 0, 0]): Flat {
  const step = (scale: number[]): Point3 => [
    origin[0] + basis.reduce((s, b, i) => s + scale[i] * b[0], 0),
    origin[1] + basis.reduce((s, b, i) => s + scale[i] * b[1], 0),
    origin[2] + basis.reduce((s, b, i) => s + scale[i] * b[2], 0),
  ];

  if (basis.length === 1) return { segments: [step([-radius]), step([radius])] };
  if (basis.length === 2) {
    // The corners of a square patch sit at radius·√2 from the middle, so the
    // half-widths come down by that factor to keep the patch inside the box.
    const h = radius / Math.SQRT2;
    return {
      mesh: {
        vertices: [step([-h, -h]), step([h, -h]), step([h, h]), step([-h, h])],
        indices: [0, 1, 2, 0, 2, 3],
      },
    };
  }
  return {};
}

/**
 * The largest coordinate the picture reaches, for sizing the box.
 *
 * The image of a box is a polytope, so its extreme points are the images of
 * the box's own corners; checking those is exact and costs nothing. Extra
 * points are folded in so a target vector placed far out still lands on
 * screen instead of off the edge.
 */
export function reach(e: Matrix, extent: number, extra: Point3[] = []): number {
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
