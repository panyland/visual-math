import { describe, expect, it } from 'vitest';
import { eigen } from '../../core/math/eigen';
import { determinant, matMul, transpose, type Matrix } from '../../core/math/linalg';
import {
  SVD_PRESETS,
  SVD_PRESET_IDS,
  generateCloud,
  pca,
  rankOneApprox,
  spectralNorm,
  stageMatrix,
  svd2,
} from './geometry';

const close = (a: Matrix, b: Matrix, digits = 10) =>
  a.forEach((row, i) => row.forEach((v, j) => expect(v).toBeCloseTo(b[i][j], digits)));
const sub = (a: Matrix, b: Matrix) => a.map((row, i) => row.map((v, j) => v - b[i][j]));

const MATRICES: Matrix[] = [
  ...SVD_PRESET_IDS.map((id) => SVD_PRESETS[id].matrix),
  [[0, 0], [0, 0]],
  [[-1, 0], [0, -2]],
  [[0, 1], [1, 0]],
  [[-0.5, 2], [-1.5, 0.3]],
];

describe('svd2 as three motions', () => {
  it('stage 0 is I and stage 3 is A', () => {
    for (const a of MATRICES) {
      const d = svd2(a);
      close(stageMatrix(d, 0), [[1, 0], [0, 1]]);
      close(stageMatrix(d, 3), a);
    }
  });

  it('V is a rotation by at most 90°, Vᵀ at stage 1 is orthogonal, and U reflects exactly when det A < 0', () => {
    for (const a of MATRICES) {
      const d = svd2(a);
      expect(Math.abs(d.theta)).toBeLessThanOrEqual(Math.PI / 2 + 1e-12);
      const vt = stageMatrix(d, 1);
      close(matMul(vt, transpose(vt)), [[1, 0], [0, 1]]);
      expect(determinant(vt)).toBeCloseTo(1, 12);
      if (determinant(a) < -1e-12) expect(d.flip).toBe(true);
      if (determinant(a) > 1e-12) expect(d.flip).toBe(false);
    }
  });

  it('stage 2 is ΣVᵀ: it sends vᵢ to σᵢeᵢ, and A sends vᵢ to σᵢuᵢ', () => {
    for (const a of MATRICES) {
      const d = svd2(a);
      const m2 = stageMatrix(d, 2);
      for (let i = 0; i < 2; i++) {
        const v = d.v[i];
        const at2 = [m2[0][0] * v[0] + m2[0][1] * v[1], m2[1][0] * v[0] + m2[1][1] * v[1]];
        expect(at2[i]).toBeCloseTo(d.sigma[i], 10);
        expect(at2[1 - i]).toBeCloseTo(0, 10);
        const av = [a[0][0] * v[0] + a[0][1] * v[1], a[1][0] * v[0] + a[1][1] * v[1]];
        expect(av[0]).toBeCloseTo(d.sigma[i] * d.u[i][0], 10);
        expect(av[1]).toBeCloseTo(d.sigma[i] * d.u[i][1], 10);
      }
    }
  });

  it('dropping σ₂ ends at A₁, and ‖A − A₁‖₂ = σ₂', () => {
    for (const a of MATRICES) {
      const d = svd2(a);
      const a1 = rankOneApprox(d);
      close(stageMatrix(d, 3, true), a1);
      expect(spectralNorm(sub(a, a1))).toBeCloseTo(d.sigma[1], 10);
      expect(determinant(a1)).toBeCloseTo(0, 10);
    }
  });

  it('matches NumPy singular values', () => {
    // np.linalg.svd(A)[1]
    const want: [Matrix, [number, number]][] = [
      [SVD_PRESETS.shear.matrix, [1.61803399, 0.61803399]],
      [SVD_PRESETS.flip.matrix, [1.48664691, 1.17041914]],
      [SVD_PRESETS.general.matrix, [1.81100006, 0.64053007]],
    ];
    for (const [a, s] of want) {
      const d = svd2(a);
      expect(d.sigma[0]).toBeCloseTo(s[0], 7);
      expect(d.sigma[1]).toBeCloseTo(s[1], 7);
    }
    expect(svd2(SVD_PRESETS.rank1.matrix).rank).toBe(1);
    expect(svd2([[0, 0], [0, 0]]).rank).toBe(0);
  });
});

describe('pca', () => {
  const cloud = { xs: [0, 1, 2, 3, 4, 1.5], ys: [1, 2.5, 2, 4.5, 5, 1] };

  it('matches NumPy: singular values of centred X and eigenvalues of np.cov', () => {
    const p = pca(cloud);
    expect(p.sigma[0]).toBeCloseTo(4.85780118, 7);
    expect(p.sigma[1]).toBeCloseTo(1.20143014, 7);
    close(p.covariance, [[2.04166667, 2.16666667], [2.16666667, 2.96666667]], 7);
    // eigh gives 0.28868688, 4.71964646 with the top vector ±(0.62898395, 0.77741829).
    expect(p.sd[0] ** 2).toBeCloseTo(4.71964646, 7);
    expect(p.sd[1] ** 2).toBeCloseTo(0.28868688, 7);
    expect(p.axes[0][0]).toBeCloseTo(0.62898395, 7);
    expect(p.axes[0][1]).toBeCloseTo(0.77741829, 7);
  });

  it('principal axes are the covariance eigenvectors, with λ = σ²/(n − 1)', () => {
    const c = generateCloud(80, 3, 1.4, 0.5, 30);
    const p = pca(c);
    const pairs = eigen(p.covariance);
    const top = pairs[0].re >= pairs[1].re ? pairs[0] : pairs[1];
    expect(top.re).toBeCloseTo(p.sd[0] ** 2, 10);
    expect(Math.abs(top.vector![0] * p.axes[0][0] + top.vector![1] * p.axes[0][1])).toBeCloseTo(1, 10);
  });

  it('residuals from PC1 are perpendicular to it and their squares sum to σ₂²', () => {
    const c = generateCloud(60, 5, 1.2, 0.6, -20);
    const p = pca(c);
    let ss = 0;
    let scoreSum = 0;
    c.xs.forEach((x, i) => {
      const rx = x - p.projected.xs[i];
      const ry = c.ys[i] - p.projected.ys[i];
      expect(rx * p.axes[0][0] + ry * p.axes[0][1]).toBeCloseTo(0, 10);
      ss += rx * rx + ry * ry;
      scoreSum += p.scores[i];
    });
    expect(ss).toBeCloseTo(p.sigma[1] ** 2, 9);
    expect(scoreSum).toBeCloseTo(0, 9);
    expect(p.explained).toBeCloseTo(p.sigma[0] ** 2 / (p.sigma[0] ** 2 + p.sigma[1] ** 2), 12);
  });

  it('generateCloud is deterministic in its seed', () => {
    expect(generateCloud(10, 2, 1, 1, 0)).toEqual(generateCloud(10, 2, 1, 1, 0));
    expect(generateCloud(10, 2, 1, 1, 0)).not.toEqual(generateCloud(10, 3, 1, 1, 0));
  });
});
