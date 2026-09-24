/**
 * The four fundamental subspaces of a small matrix, and how a vector splits
 * across them.
 *
 * For an m × n matrix A of rank r:
 *
 * - the row space C(Aᵀ) and the null space N(A) split the input space Rⁿ into
 *   two perpendicular pieces of dimension r and n − r;
 * - the column space C(A) and the left null space N(Aᵀ) split the output space
 *   Rᵐ into two perpendicular pieces of dimension r and m − r.
 *
 * Everything comes from singular value decompositions: the first r right
 * singular vectors span the row space and the rest the null space, the first r
 * left singular vectors span the column space. The left null space is taken as
 * the kernel of Aᵀ from a decomposition of Aᵀ itself, because the SVD of a tall
 * A returns only n left vectors and the missing m − n are exactly the ones
 * wanted.
 *
 * Pure: no React, no drawing.
 */

import { type Matrix, type Vector, dot, matVec, transpose } from '../../core/math/linalg';
import { imageBasis, kernelBasis, pseudoSolve, rankOf, rowSpaceBasis, svd } from '../../core/math/svd';

export interface FourSubspaces {
  rank: number;
  /** Rows and columns of A: A maps Rⁿ to Rᵐ. */
  m: number;
  n: number;
  /** Orthonormal bases. Row space and null space live in Rⁿ, the other two in Rᵐ. */
  row: Vector[];
  nullspace: Vector[];
  column: Vector[];
  leftNull: Vector[];
  singularValues: number[];
}

export function fourSubspaces(a: Matrix): FourSubspaces {
  const m = a.length;
  const n = a[0].length;
  const d = svd(a);
  const rank = rankOf(d);
  const dt = svd(transpose(a));
  return {
    rank,
    m,
    n,
    row: rowSpaceBasis(d, rank),
    nullspace: kernelBasis(d, rank),
    column: imageBasis(d, rank),
    leftNull: kernelBasis(dt, rankOf(dt)),
    singularValues: d.s,
  };
}

/** Orthogonal projection of `v` onto the span of an orthonormal `basis`. */
export function project(basis: readonly Vector[], v: Vector): Vector {
  const out = new Array<number>(v.length).fill(0);
  for (const q of basis) {
    const c = dot(q, v);
    for (let i = 0; i < v.length; i++) out[i] += c * q[i];
  }
  return out;
}

export interface Split {
  /** The part in the first subspace (row space, or column space). */
  part: Vector;
  /** What is left, which lies in the perpendicular complement. */
  rest: Vector;
}

/** `v` as the sum of its projection onto `basis` and the perpendicular remainder. */
export function split(basis: readonly Vector[], v: Vector): Split {
  const part = project(basis, v);
  return { part, rest: v.map((x, i) => x - part[i]) };
}

export interface Analysis {
  spaces: FourSubspaces;
  /** x = xRow + xNull. */
  xRow: Vector;
  xNull: Vector;
  /** Ax, which equals A·xRow because A·xNull = 0. */
  ax: Vector;
  /** b = bHat + e: the reachable part and the residual. */
  bHat: Vector;
  e: Vector;
  /** The least-squares input of smallest length, A⁺b. It lies in the row space and A·xHat = bHat. */
  xHat: Vector;
}

export function analyse(a: Matrix, x: Vector, b: Vector): Analysis {
  const spaces = fourSubspaces(a);
  const xs = split(spaces.row, x);
  const bs = split(spaces.column, b);
  const xHat = pseudoSolve(svd(a), b, spaces.rank);
  return {
    spaces,
    xRow: xs.part,
    xNull: xs.rest,
    ax: matVec(a, x),
    bHat: bs.part,
    e: bs.rest,
    xHat,
  };
}

/** Presets write straight into the 2 × 2 entries; a smaller shape crops them. */
export type PresetId = 'full' | 'rank1' | 'zero';

export const PRESETS: Record<PresetId, { label: string; matrix: Matrix }> = {
  full: {
    label: 'full rank',
    matrix: [
      [1.2, 0.4],
      [0.5, 1.1],
    ],
  },
  rank1: {
    label: 'rank 1 — second column = ½ × first',
    matrix: [
      [1.2, 0.6],
      [0.8, 0.4],
    ],
  },
  zero: {
    label: 'zero matrix — rank 0',
    matrix: [
      [0, 0],
      [0, 0],
    ],
  },
};

export const PRESET_IDS = Object.keys(PRESETS) as PresetId[];

/**
 * A dragged vector placed exactly on the line through `other`, or exactly on
 * zero, when it is within a small angle or length of it.
 *
 * Dragging can never land on exact dependence, and exact dependence is where
 * the rank drops and the two missing subspaces appear. Returns the vector
 * unchanged when neither snap applies.
 */
export function snapVector(v: Vector, other: Vector | null, degrees = 3, zeroRadius = 0.12): Vector {
  const len = Math.hypot(...v);
  if (len < zeroRadius) return v.map(() => 0);
  if (!other || v.length !== 2) return v;
  const ol = Math.hypot(...other);
  if (ol < 1e-12) return v;
  const u = [other[0] / ol, other[1] / ol];
  const along = v[0] * u[0] + v[1] * u[1];
  const across = v[0] * u[1] - v[1] * u[0];
  const angle = (Math.atan2(Math.abs(across), Math.abs(along)) * 180) / Math.PI;
  if (angle > degrees) return v;
  return [along * u[0], along * u[1]];
}
