/**
 * Singular value decomposition of small dense matrices.
 *
 * `A = U Σ Vᵀ` for any shape, square or not, which is what makes it the right
 * tool for a module about rectangular maps. Everything the four subspaces need
 * falls out of one decomposition:
 *
 * - the number of non-zero singular values is the rank;
 * - the first `r` columns of `U` are an orthonormal basis of the image;
 * - the last `n − r` columns of `V` are an orthonormal basis of the kernel;
 * - the first `r` columns of `V` are an orthonormal basis of the row space.
 *
 * The method is one-sided Jacobi: rotate pairs of columns until they are
 * mutually orthogonal, at which point `A V = U Σ` can be read straight off the
 * column norms. It is slower than Golub–Kahan for large matrices and far more
 * accurate for tiny ones, and every matrix here is at most 3 x 3. Crucially it
 * computes small singular values to high *relative* accuracy, so a rank-2
 * matrix reports a third singular value near machine zero rather than near the
 * square root of it — which is the difference between the picture saying
 * "collapsed" and saying "nearly collapsed".
 */

import { type Matrix, type Vector, dot, shape } from './linalg';

export interface SVD {
  /** Left singular vectors as columns, each of length `m`, in descending order of `s`. */
  u: Vector[];
  /** Singular values, descending. One per column of the matrix. */
  s: number[];
  /** Right singular vectors as columns, each of length `n`, in the same order. */
  v: Vector[];
}

/**
 * Relative size below which a singular value counts as zero.
 *
 * Machine epsilon would be too strict to be useful: a reader who makes one
 * column the sum of two others is entitled to see the rank drop, and the
 * rounding in that sum lands a few ulps away from an exact zero. A threshold
 * nine orders of magnitude above epsilon separates "the reader collapsed it"
 * from "the reader set it close to collapsed", which is the distinction the
 * picture has to make.
 */
export const RANK_TOLERANCE = 1e-9;

/** How many sweeps before giving up. Convergence for a 3 x 3 takes three or four. */
const MAX_SWEEPS = 60;

export function svd(a: Matrix): SVD {
  const [m, n] = shape(a);

  // Columns of the working matrix, and of the accumulated right factor.
  const b: Vector[] = [];
  for (let j = 0; j < n; j++) {
    const col = new Array<number>(m);
    for (let i = 0; i < m; i++) col[i] = a[i][j];
    b.push(col);
  }
  const v: Vector[] = [];
  for (let j = 0; j < n; j++) {
    const col = new Array<number>(n).fill(0);
    col[j] = 1;
    v.push(col);
  }

  for (let sweep = 0; sweep < MAX_SWEEPS; sweep++) {
    let rotated = false;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        const alpha = dot(b[p], b[p]);
        const beta = dot(b[q], b[q]);
        const gamma = dot(b[p], b[q]);
        const scale = Math.sqrt(alpha * beta);
        // Already orthogonal, or one of the pair has collapsed to nothing.
        if (scale === 0 || Math.abs(gamma) <= 1e-15 * scale) continue;

        // The rotation that annihilates the inner product. Taking the smaller
        // root keeps |t| <= 1, which is what makes the sweep contract.
        const zeta = (beta - alpha) / (2 * gamma);
        const sign = zeta >= 0 ? 1 : -1;
        const t = sign / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = c * t;

        for (let i = 0; i < m; i++) {
          const x = b[p][i];
          const y = b[q][i];
          b[p][i] = c * x - s * y;
          b[q][i] = s * x + c * y;
        }
        for (let i = 0; i < n; i++) {
          const x = v[p][i];
          const y = v[q][i];
          v[p][i] = c * x - s * y;
          v[q][i] = s * x + c * y;
        }
        rotated = true;
      }
    }
    if (!rotated) break;
  }

  const sigma = b.map((col) => Math.sqrt(dot(col, col)));
  const order = sigma.map((_, j) => j).sort((i, j) => sigma[j] - sigma[i]);

  return {
    // A zero singular value leaves its left vector undefined; a zero vector
    // says so honestly rather than handing back an arbitrary direction that a
    // caller might draw.
    u: order.map((j) => (sigma[j] > 0 ? b[j].map((x) => x / sigma[j]) : new Array<number>(m).fill(0))),
    s: order.map((j) => sigma[j]),
    v: order.map((j) => v[j]),
  };
}

/** Number of singular values large enough to count, relative to the largest. */
export function rankOf(d: SVD, tolerance = RANK_TOLERANCE): number {
  const largest = d.s[0] ?? 0;
  if (largest === 0) return 0;
  const cutoff = tolerance * largest;
  let r = 0;
  for (const value of d.s) if (value > cutoff) r++;
  return r;
}

/** Orthonormal basis of the image, the span of the columns. */
export function imageBasis(d: SVD, rank: number): Vector[] {
  return d.u.slice(0, rank).map((c) => c.slice());
}

/** Orthonormal basis of the kernel, the inputs the map sends to zero. */
export function kernelBasis(d: SVD, rank: number): Vector[] {
  return d.v.slice(rank).map((c) => c.slice());
}

/** Orthonormal basis of the row space, the part of the input space that survives. */
export function rowSpaceBasis(d: SVD, rank: number): Vector[] {
  return d.v.slice(0, rank).map((c) => c.slice());
}

/**
 * The minimum-norm least-squares solution of `A x = b`.
 *
 * One formula covers all three stories the module tells. When `b` is reachable
 * and the kernel is trivial it is the unique solution; when `b` is reachable
 * and the kernel is not, it is the one point of the solution set closest to the
 * origin; when `b` is not reachable it minimises `‖A x − b‖`, which is least
 * squares. Directions with a zero singular value are dropped rather than
 * divided by, which is exactly what makes the third case finite.
 */
export function pseudoSolve(d: SVD, b: Vector, rank: number): Vector {
  const n = d.v.length ? d.v[0].length : 0;
  const x = new Array<number>(n).fill(0);
  for (let k = 0; k < rank; k++) {
    const coefficient = dot(d.u[k], b) / d.s[k];
    for (let i = 0; i < n; i++) x[i] += coefficient * d.v[k][i];
  }
  return x;
}
