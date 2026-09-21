/**
 * Dense linear algebra over row-major `number[][]`.
 *
 * The least-squares path goes through Householder QR rather than the normal
 * equations: forming `XᵀX` squares the condition number, which wrecks
 * high-degree polynomial design matrices long before QR struggles.
 */

export type Matrix = number[][];
export type Vector = number[];

export function zeros(rows: number, cols: number): Matrix {
  return Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
}

export function identity(n: number): Matrix {
  const m = zeros(n, n);
  for (let i = 0; i < n; i++) m[i][i] = 1;
  return m;
}

export function clone(a: Matrix): Matrix {
  return a.map((row) => row.slice());
}

export function shape(a: Matrix): [number, number] {
  return [a.length, a.length === 0 ? 0 : a[0].length];
}

export function transpose(a: Matrix): Matrix {
  const [m, n] = shape(a);
  const t = zeros(n, m);
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) t[j][i] = a[i][j];
  return t;
}

export function matMul(a: Matrix, b: Matrix): Matrix {
  const [m, k] = shape(a);
  const [k2, n] = shape(b);
  if (k !== k2) throw new Error(`matMul: inner dimensions ${k} and ${k2} disagree`);
  const c = zeros(m, n);
  for (let i = 0; i < m; i++) {
    const ai = a[i];
    const ci = c[i];
    for (let p = 0; p < k; p++) {
      const aip = ai[p];
      if (aip === 0) continue;
      const bp = b[p];
      for (let j = 0; j < n; j++) ci[j] += aip * bp[j];
    }
  }
  return c;
}

export function matVec(a: Matrix, x: Vector): Vector {
  const [m, n] = shape(a);
  if (n !== x.length) throw new Error(`matVec: ${n} columns but ${x.length} entries`);
  const y = new Array<number>(m).fill(0);
  for (let i = 0; i < m; i++) {
    let s = 0;
    const ai = a[i];
    for (let j = 0; j < n; j++) s += ai[j] * x[j];
    y[i] = s;
  }
  return y;
}

export function dot(a: Vector, b: Vector): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

export function norm(a: Vector): number {
  return Math.sqrt(dot(a, a));
}

export function vecSub(a: Vector, b: Vector): Vector {
  return a.map((v, i) => v - b[i]);
}

/** Stack `b` underneath `a`. Both must have the same column count. */
export function vstack(a: Matrix, b: Matrix): Matrix {
  if (a.length && b.length && a[0].length !== b[0].length) {
    throw new Error('vstack: column counts disagree');
  }
  return [...clone(a), ...clone(b)];
}

/**
 * Solve `R x = y` where `R` is upper triangular, in place on a copy.
 * Throws if the diagonal is numerically zero, which means rank deficiency.
 */
export function backSubstitute(r: Matrix, y: Vector): Vector {
  const n = y.length;
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let j = i + 1; j < n; j++) s -= r[i][j] * x[j];
    const d = r[i][i];
    if (!Number.isFinite(d) || Math.abs(d) < 1e-14) {
      throw new Error('backSubstitute: matrix is rank deficient');
    }
    x[i] = s / d;
  }
  return x;
}

export interface QR {
  /** Upper triangular, `n x n` (the top block of the full factor). */
  r: Matrix;
  /** `Qᵀ b` for the right-hand side supplied to the factorisation. */
  qtb: Vector;
}

/**
 * Householder QR of `a` (m x n, m >= n), applying the same reflections to `b`.
 *
 * Only `R` and `Qᵀb` are kept, which is all least squares needs and avoids
 * materialising the m x m factor `Q`.
 */
export function householderQR(a: Matrix, b: Vector): QR {
  const [m, n] = shape(a);
  if (m < n) throw new Error(`householderQR: needs at least as many rows (${m}) as columns (${n})`);
  if (b.length !== m) throw new Error('householderQR: right-hand side length must match row count');

  const r = clone(a);
  const y = b.slice();
  const v = new Array<number>(m).fill(0);

  for (let k = 0; k < n; k++) {
    // Norm of the sub-column below and including the pivot.
    let normX = 0;
    for (let i = k; i < m; i++) normX += r[i][k] * r[i][k];
    normX = Math.sqrt(normX);
    if (normX === 0) continue;

    // Choose the sign that avoids cancellation in v[k].
    const alpha = r[k][k] > 0 ? -normX : normX;

    for (let i = k; i < m; i++) v[i] = r[i][k];
    v[k] -= alpha;

    let vNormSq = 0;
    for (let i = k; i < m; i++) vNormSq += v[i] * v[i];
    if (vNormSq < 1e-300) continue;

    // Apply H = I - 2vvᵀ/vᵀv to the trailing columns of R.
    for (let j = k; j < n; j++) {
      let s = 0;
      for (let i = k; i < m; i++) s += v[i] * r[i][j];
      const f = (2 * s) / vNormSq;
      for (let i = k; i < m; i++) r[i][j] -= f * v[i];
    }

    // And to the right-hand side.
    let sb = 0;
    for (let i = k; i < m; i++) sb += v[i] * y[i];
    const fb = (2 * sb) / vNormSq;
    for (let i = k; i < m; i++) y[i] -= fb * v[i];
  }

  const rTop = zeros(n, n);
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) rTop[i][j] = r[i][j];

  return { r: rTop, qtb: y.slice(0, n) };
}

/**
 * Least-squares solution of `A x ≈ b`, minimising `||A x - b||₂`.
 * Throws when `A` is rank deficient — callers decide how to present that.
 */
export function solveLeastSquares(a: Matrix, b: Vector): Vector {
  const { r, qtb } = householderQR(a, b);
  return backSubstitute(r, qtb);
}

/**
 * Invert an upper triangular matrix by back-substitution against the columns
 * of the identity. Throws on a zero diagonal, the same as `backSubstitute`.
 */
export function invertUpperTriangular(r: Matrix): Matrix {
  const n = r.length;
  const inv = zeros(n, n);
  for (let c = 0; c < n; c++) {
    // Solve R x = e_c. The zeros below row c make the work triangular, so this
    // is O(n³/6) overall rather than n full solves.
    for (let i = c; i >= 0; i--) {
      let s = i === c ? 1 : 0;
      for (let j = i + 1; j <= c; j++) s -= r[i][j] * inv[j][c];
      const d = r[i][i];
      if (!Number.isFinite(d) || Math.abs(d) < 1e-14) {
        throw new Error('invertUpperTriangular: matrix is singular');
      }
      inv[i][c] = s / d;
    }
  }
  return inv;
}

/**
 * `(XᵀX)⁻¹`, the unscaled covariance factor of a least-squares fit.
 *
 * Computed from the QR factor rather than by forming `XᵀX` and inverting it:
 * `XᵀX = RᵀR`, so the inverse is `R⁻¹R⁻ᵀ`. Forming the Gram matrix directly
 * squares the condition number, which is exactly what the QR path exists to
 * avoid — it must not creep back in here.
 */
export function gramInverse(x: Matrix): Matrix {
  const [m, n] = shape(x);
  // Only R is needed, so the right-hand side carries no information.
  const { r } = householderQR(x, new Array<number>(m).fill(0));
  const rInv = invertUpperTriangular(r);
  // R⁻¹ R⁻ᵀ
  const out = zeros(n, n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let k = 0; k < n; k++) s += rInv[i][k] * rInv[j][k];
      out[i][j] = s;
    }
  }
  return out;
}

/**
 * Determinant by LU with partial pivoting.
 *
 * The cofactor expansion is the one everybody learns and it costs `n!`; this
 * costs `n³` and is better conditioned. Each row swap flips the sign, which is
 * tracked rather than inferred.
 */
export function determinant(a: Matrix): number {
  const [m, n] = shape(a);
  if (m !== n) throw new Error(`determinant: matrix must be square, got ${m} x ${n}`);
  if (n === 0) return 1;

  const u = clone(a);
  let sign = 1;

  for (let k = 0; k < n; k++) {
    // Pivot on the largest magnitude in the column, for stability.
    let pivot = k;
    for (let i = k + 1; i < n; i++) {
      if (Math.abs(u[i][k]) > Math.abs(u[pivot][k])) pivot = i;
    }
    if (u[pivot][k] === 0) return 0; // A zero column means a singular matrix.
    if (pivot !== k) {
      const t = u[k];
      u[k] = u[pivot];
      u[pivot] = t;
      sign = -sign;
    }
    for (let i = k + 1; i < n; i++) {
      const f = u[i][k] / u[k][k];
      if (f === 0) continue;
      for (let j = k; j < n; j++) u[i][j] -= f * u[k][j];
    }
  }

  let det = sign;
  for (let i = 0; i < n; i++) det *= u[i][i];
  return det;
}

/** Sum of the diagonal, which is also the sum of the eigenvalues. */
export function trace(a: Matrix): number {
  const [m, n] = shape(a);
  if (m !== n) throw new Error(`trace: matrix must be square, got ${m} x ${n}`);
  let s = 0;
  for (let i = 0; i < n; i++) s += a[i][i];
  return s;
}
