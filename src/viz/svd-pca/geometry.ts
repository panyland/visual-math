/**
 * SVD of a 2 × 2 as three plane motions, and PCA as the SVD of centred data.
 *
 * Any real 2 × 2 is A = U Σ Vᵀ with U, V orthogonal and Σ = diag(σ₁, σ₂),
 * σ₁ ≥ σ₂ ≥ 0. The signs of singular vectors are free in pairs (uᵢ, vᵢ), and
 * they are fixed here so the picture is as calm as possible:
 *
 * - V is always a rotation, by θ with |θ| ≤ 90°, so Vᵀ is the smallest turn
 *   that lines v₁ up with the x-axis;
 * - U is then a rotation by φ when det A ≥ 0, and a rotation after a
 *   reflection in the x-axis when det A < 0. A reflection cannot be reached by
 *   turning, so the reflection is applied at once at the start of the last
 *   stage. At that moment the shape is an ellipse on the axes, which the
 *   reflection leaves where it is: only the arrow σ₂e₂ flips.
 *
 * Pure: no React, no drawing.
 */

import { type Matrix, type Vector, matMul } from '../../core/math/linalg';
import { rankOf, svd } from '../../core/math/svd';
import { makeRng } from '../../core/math/random';

export interface Svd2 {
  sigma: [number, number];
  /** Right singular vectors (columns of V), with det V = +1. */
  v: [Vector, Vector];
  /** Left singular vectors (columns of U). */
  u: [Vector, Vector];
  /** V = R(θ), radians, |θ| ≤ π/2. */
  theta: number;
  /** U = R(φ) or R(φ)·diag(1, −1). */
  phi: number;
  /** Whether U contains a reflection, which happens exactly when det A < 0. */
  flip: boolean;
  rank: number;
}

const rot = (a: number): Matrix => [
  [Math.cos(a), -Math.sin(a)],
  [Math.sin(a), Math.cos(a)],
];
const det2 = (p: Vector, q: Vector) => p[0] * q[1] - p[1] * q[0];

export function svd2(a: Matrix): Svd2 {
  const d = svd(a);
  const rank = rankOf(d);
  let v1 = d.v[0].slice();
  let v2 = d.v[1].slice();
  let u1 = d.u[0].slice();
  let u2 = d.u[1].slice();
  const [s1, s2] = d.s;

  // V a rotation: flipping the pair (v₂, u₂) keeps A = UΣVᵀ.
  if (det2(v1, v2) < 0) {
    v2 = v2.map((x) => -x);
    u2 = u2.map((x) => -x);
  }
  // |θ| ≤ 90°: flip both pairs, which keeps det V and A.
  if (v1[0] < 0 || (v1[0] === 0 && v1[1] < 0)) {
    [v1, v2, u1, u2] = [v1, v2, u1, u2].map((w) => w.map((x) => -x));
  }
  // Left vectors of a zero σ are undefined and free; choose them so U is a
  // turn, since a reflection there would change nothing about A.
  if (rank < 1) u1 = v1.slice();
  if (rank < 2) u2 = [-u1[1], u1[0]];
  return {
    sigma: [s1, s2],
    v: [v1, v2],
    u: [u1, u2],
    theta: Math.atan2(v1[1], v1[0]),
    phi: Math.atan2(u1[1], u1[0]),
    flip: det2(u1, u2) < 0,
    rank,
  };
}

const clamp01 = (s: number) => Math.max(0, Math.min(1, s));

/**
 * The map after `p` of the three stages, p in [0, 3]: 0 is I, 1 is Vᵀ,
 * 2 is ΣVᵀ, 3 is UΣVᵀ = A. With `dropSigma2`, σ₂ is taken as 0, so the end is
 * the best rank-1 approximation A₁ = σ₁u₁v₁ᵀ.
 */
export function stageMatrix(d: Svd2, p: number, dropSigma2 = false): Matrix {
  const s1 = clamp01(p);
  const s2 = clamp01(p - 1);
  const s3 = clamp01(p - 2);
  const vt = rot(-s1 * d.theta);
  const target2 = dropSigma2 ? 0 : d.sigma[1];
  const sigma: Matrix = [
    [1 + s2 * (d.sigma[0] - 1), 0],
    [0, 1 + s2 * (target2 - 1)],
  ];
  const reflect = d.flip && s3 > 0 ? -1 : 1;
  const u = matMul(rot(s3 * d.phi), [
    [1, 0],
    [0, reflect],
  ]);
  return matMul(u, matMul(sigma, vt));
}

/** A₁ = σ₁u₁v₁ᵀ, the closest rank-1 matrix in both the spectral and Frobenius norms. */
export function rankOneApprox(d: Svd2): Matrix {
  const [u, v] = [d.u[0], d.v[0]];
  const s = d.sigma[0];
  return [
    [s * u[0] * v[0], s * u[0] * v[1]],
    [s * u[1] * v[0], s * u[1] * v[1]],
  ];
}

/** The spectral norm ‖M‖₂, the largest singular value. */
export function spectralNorm(m: Matrix): number {
  return svd(m).s[0];
}

/** Which of the three motions a stage value is in, for labels. */
export function stageName(p: number): string {
  if (p <= 0) return 'start: the unit circle';
  if (p < 1) return 'Vᵀ: rotate';
  if (p < 2) return 'Σ: stretch along the axes';
  if (p < 3) return 'U: rotate';
  return 'done: A = UΣVᵀ';
}

export type SvdPresetId = 'general' | 'shear' | 'symmetric' | 'flip' | 'nearRank1' | 'rank1' | 'rotation';

export const SVD_PRESETS: Record<SvdPresetId, { label: string; matrix: Matrix }> = {
  general: { label: 'general', matrix: [[1.4, 0.8], [0.3, 1.0]] },
  shear: { label: 'shear', matrix: [[1, 1], [0, 1]] },
  symmetric: { label: 'symmetric — U = V', matrix: [[1.5, 0.5], [0.5, 1.0]] },
  flip: { label: 'det < 0 — U reflects', matrix: [[0.6, 1.2], [1.3, -0.3]] },
  nearRank1: { label: 'nearly rank 1 — σ₂ tiny', matrix: [[1.5, 1.05], [1.0, 0.75]] },
  rank1: { label: 'rank 1 — σ₂ = 0', matrix: [[1.2, 0.6], [0.8, 0.4]] },
  rotation: { label: 'rotation — σ₁ = σ₂ = 1', matrix: [[0.8, -0.6], [0.6, 0.8]] },
};

export const SVD_PRESET_IDS = Object.keys(SVD_PRESETS) as SvdPresetId[];

// ---------------------------------------------------------------- PCA

export interface Cloud {
  xs: number[];
  ys: number[];
}

/**
 * n points from a normal with standard deviations `sdMajor`, `sdMinor` along
 * axes turned by `angleDeg`, around `centre`. The centre is off the origin on
 * purpose: PCA works on centred data, and the shift is part of the story.
 */
export function generateCloud(
  n: number,
  seed: number,
  sdMajor: number,
  sdMinor: number,
  angleDeg: number,
  centre: [number, number] = [0.6, 0.4],
): Cloud {
  const rng = makeRng(seed * 7919 + 17);
  const a = (angleDeg * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = rng.normal() * sdMajor;
    const q = rng.normal() * sdMinor;
    xs.push(centre[0] + c * p - s * q);
    ys.push(centre[1] + s * p + c * q);
  }
  return { xs, ys };
}

export interface Pca {
  mean: [number, number];
  /** Singular values of the n × 2 centred data matrix X. */
  sigma: [number, number];
  /** Principal axes: right singular vectors of X, unit length. */
  axes: [Vector, Vector];
  /** σᵢ/√(n − 1): the standard deviation of the data along each axis. */
  sd: [number, number];
  /** Share of the total variance along the first axis. */
  explained: number;
  /** Each point's coordinate along the first axis (its PC1 score). */
  scores: number[];
  /** Each point projected onto the first axis, back in the plane. */
  projected: Cloud;
  /** Sample covariance matrix, divisor n − 1. */
  covariance: Matrix;
}

export function pca(cloud: Cloud): Pca {
  const n = cloud.xs.length;
  const mx = cloud.xs.reduce((s, x) => s + x, 0) / n;
  const my = cloud.ys.reduce((s, y) => s + y, 0) / n;
  const x: Matrix = cloud.xs.map((xi, i) => [xi - mx, cloud.ys[i] - my]);
  const d = svd(x);
  let [v1, v2] = [d.v[0].slice(), d.v[1].slice()];
  // Signs are free; point the first axis rightwards and keep the pair a rotation.
  if (v1[0] < 0 || (v1[0] === 0 && v1[1] < 0)) v1 = v1.map((t) => -t);
  if (det2(v1, v2) < 0) v2 = v2.map((t) => -t);
  const [s1, s2] = d.s;
  const k = Math.sqrt(Math.max(1, n - 1));
  const scores = x.map((row) => row[0] * v1[0] + row[1] * v1[1]);
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const [a, b] of x) {
    sxx += a * a;
    sxy += a * b;
    syy += b * b;
  }
  const total = s1 * s1 + s2 * s2;
  return {
    mean: [mx, my],
    sigma: [s1, s2],
    axes: [v1, v2],
    sd: [s1 / k, s2 / k],
    explained: total > 0 ? (s1 * s1) / total : 1,
    scores,
    projected: {
      xs: scores.map((t) => mx + t * v1[0]),
      ys: scores.map((t) => my + t * v1[1]),
    },
    covariance: [
      [sxx / (k * k), sxy / (k * k)],
      [sxy / (k * k), syy / (k * k)],
    ],
  };
}
