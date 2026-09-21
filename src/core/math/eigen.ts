/**
 * Eigenvalues and eigenvectors of small matrices.
 *
 * An eigenvector is a direction the map leaves alone: it may stretch, squash or
 * flip along that line, but it does not turn off it. The eigenvalue is by how
 * much.
 *
 * Only `n ≤ 3` is handled, by closed form. That is what the visualizations
 * need, the formulas are exact, and they are easy to check against a reference.
 * A general iterative solver arrives with quadratic forms and PCA, which are the
 * modules that actually need one.
 */

import { type Matrix, type Vector, determinant, shape, trace } from './linalg';

export interface EigenPair {
  /** Real part of the eigenvalue. */
  re: number;
  /** Imaginary part. Zero for a real eigenvalue. */
  im: number;
  /**
   * Unit eigenvector, present only when the eigenvalue is real.
   *
   * A complex pair has no real eigenvector, and that absence is the point: a
   * rotation turns every direction, so no arrow stays on its own line.
   */
  vector?: Vector;
}

/** Below this, a computed imaginary part is treated as rounding noise. */
const IMAGINARY_TOLERANCE = 1e-12;

function normalise(v: Vector): Vector {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n);
  if (n < 1e-300) return v.map(() => 0);
  // Fix the sign so repeated calls return the same arrow rather than its
  // opposite, which would make a slider drag flicker.
  const firstSignificant = v.find((x) => Math.abs(x) > 1e-12) ?? 1;
  const s = firstSignificant < 0 ? -1 : 1;
  return v.map((x) => (x / n) * s);
}

/** Eigenvector of a 2×2 from `(A − λI)v = 0`. */
function eigenvector2(a: Matrix, lambda: number): Vector {
  const [[a11, a12], [a21, a22]] = a;
  // Both rows of (A − λI) are orthogonal to v, so either gives it. Take the
  // longer one: a row that is numerically zero carries no information.
  const fromRow1: Vector = [a12, lambda - a11];
  const fromRow2: Vector = [lambda - a22, a21];
  const n1 = Math.hypot(fromRow1[0], fromRow1[1]);
  const n2 = Math.hypot(fromRow2[0], fromRow2[1]);
  if (Math.max(n1, n2) < 1e-12) return [1, 0]; // A = λI: every direction works.
  return normalise(n1 >= n2 ? fromRow1 : fromRow2);
}

function eigen2(a: Matrix): EigenPair[] {
  const tr = trace(a);
  const det = determinant(a);
  // λ² − (trace)λ + det = 0
  const disc = tr * tr - 4 * det;

  if (disc >= -IMAGINARY_TOLERANCE) {
    const root = Math.sqrt(Math.max(0, disc));
    const l1 = (tr + root) / 2;
    const l2 = (tr - root) / 2;
    return [
      { re: l1, im: 0, vector: eigenvector2(a, l1) },
      { re: l2, im: 0, vector: eigenvector2(a, l2) },
    ];
  }

  const im = Math.sqrt(-disc) / 2;
  return [
    { re: tr / 2, im },
    { re: tr / 2, im: -im },
  ];
}

function cross(u: Vector, v: Vector): Vector {
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
}

/**
 * Eigenvector of a 3×3 as the null vector of `A − λI`.
 *
 * Every row of `A − λI` is orthogonal to the eigenvector, so the cross product
 * of two independent rows points along it. Trying all three pairs and keeping
 * the longest result handles the cases where one or two rows nearly vanish.
 */
function eigenvector3(a: Matrix, lambda: number): Vector {
  const b = a.map((row, i) => row.map((v, j) => (i === j ? v - lambda : v)));
  let best: Vector = [0, 0, 0];
  let bestNorm = 0;
  for (const [i, j] of [
    [0, 1],
    [1, 2],
    [0, 2],
  ]) {
    const c = cross(b[i], b[j]);
    const n = Math.hypot(c[0], c[1], c[2]);
    if (n > bestNorm) {
      bestNorm = n;
      best = c;
    }
  }
  if (bestNorm < 1e-10) {
    // The eigenspace has dimension two or more, so any vector orthogonal to a
    // non-zero row will do. Fall back to the axis the rows constrain least.
    for (const axis of [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ]) {
      const residual = b.map((row) => row[0] * axis[0] + row[1] * axis[1] + row[2] * axis[2]);
      if (Math.hypot(residual[0], residual[1], residual[2]) < 1e-8) return normalise(axis);
    }
    return [1, 0, 0];
  }
  return normalise(best);
}

/**
 * Roots of `λ³ + cλ² + bλ + a = 0` via the trigonometric method, which stays
 * accurate when all three roots are real — the case a symmetric matrix always
 * gives, and the one the visualization cares most about.
 */
function cubicRoots(c2: number, c1: number, c0: number): { real: number[]; complex?: [number, number] } {
  // Depress the cubic: λ = y − c2/3 gives y³ + py + q = 0.
  const shift = c2 / 3;
  const p = c1 - (c2 * c2) / 3;
  const q = (2 * c2 * c2 * c2) / 27 - (c2 * c1) / 3 + c0;

  const disc = (q * q) / 4 + (p * p * p) / 27;

  if (disc > 1e-14) {
    // One real root and a complex conjugate pair.
    const sqrtDisc = Math.sqrt(disc);
    const u = Math.cbrt(-q / 2 + sqrtDisc);
    const v = Math.cbrt(-q / 2 - sqrtDisc);
    const real = u + v - shift;
    // The pair comes from factoring the real root out.
    const re = -(u + v) / 2 - shift;
    const im = (Math.sqrt(3) / 2) * Math.abs(u - v);
    return { real: [real], complex: [re, im] };
  }

  if (Math.abs(p) < 1e-14) {
    // A triple root.
    const r = Math.cbrt(-q) - shift;
    return { real: [r, r, r] };
  }

  // Three real roots.
  const r = Math.sqrt((-p * p * p) / 27);
  const cosArg = Math.max(-1, Math.min(1, -q / (2 * r)));
  const phi = Math.acos(cosArg);
  const m = 2 * Math.sqrt(-p / 3);
  return {
    real: [
      m * Math.cos(phi / 3) - shift,
      m * Math.cos((phi + 2 * Math.PI) / 3) - shift,
      m * Math.cos((phi + 4 * Math.PI) / 3) - shift,
    ],
  };
}

function eigen3(a: Matrix): EigenPair[] {
  // Characteristic polynomial: λ³ − tr·λ² + m·λ − det, where m is the sum of
  // the principal 2×2 minors.
  const tr = trace(a);
  const det = determinant(a);
  const minorSum =
    a[0][0] * a[1][1] - a[0][1] * a[1][0] +
    a[0][0] * a[2][2] - a[0][2] * a[2][0] +
    a[1][1] * a[2][2] - a[1][2] * a[2][1];

  const roots = cubicRoots(-tr, minorSum, -det);
  const pairs: EigenPair[] = roots.real.map((l) => ({
    re: l,
    im: 0,
    vector: eigenvector3(a, l),
  }));

  if (roots.complex) {
    const [re, im] = roots.complex;
    pairs.push({ re, im }, { re, im: -im });
  }

  // Largest magnitude first: the dominant direction is the interesting one.
  return pairs.sort((x, y) => Math.hypot(y.re, y.im) - Math.hypot(x.re, x.im));
}

/**
 * Eigenvalues of a square matrix, with eigenvectors wherever they are real.
 *
 * Supports `n` of 1, 2 or 3 and throws above that.
 */
export function eigen(a: Matrix): EigenPair[] {
  const [m, n] = shape(a);
  if (m !== n) throw new Error(`eigen: matrix must be square, got ${m} x ${n}`);
  if (n === 1) return [{ re: a[0][0], im: 0, vector: [1] }];
  if (n === 2) return eigen2(a);
  if (n === 3) return eigen3(a);
  throw new Error(`eigen: only sizes up to 3 are supported, got ${n}`);
}

/** True when every eigenvalue is real, so the map has directions it leaves alone. */
export function hasRealEigenvectors(pairs: readonly EigenPair[]): boolean {
  return pairs.some((p) => p.im === 0 && p.vector !== undefined);
}

/**
 * For a 2×2 with a complex pair, the rotation it performs and the factor it
 * scales by on each application. `|λ|` is the scale and `arg λ` the angle.
 */
export function rotationOf(pair: EigenPair): { angleDegrees: number; scale: number } {
  return {
    angleDegrees: (Math.atan2(Math.abs(pair.im), pair.re) * 180) / Math.PI,
    scale: Math.hypot(pair.re, pair.im),
  };
}
