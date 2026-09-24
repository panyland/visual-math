import { describe, expect, it } from 'vitest';
import { dot, matVec, norm, transpose, type Matrix, type Vector } from '../../core/math/linalg';
import { PRESETS, PRESET_IDS, analyse, fourSubspaces, snapVector } from './geometry';

const expectVec = (a: Vector, b: Vector, digits = 10) => {
  expect(a.length).toBe(b.length);
  a.forEach((v, i) => expect(v).toBeCloseTo(b[i], digits));
};

const CASES: { name: string; a: Matrix; x: Vector; b: Vector }[] = [
  { name: 'full 2×2', a: PRESETS.full.matrix, x: [1, 2], b: [1, -1] },
  { name: 'rank-1 2×2', a: PRESETS.rank1.matrix, x: [1, 2], b: [1, -1] },
  { name: 'zero 2×2', a: PRESETS.zero.matrix, x: [1, 2], b: [1, -1] },
  { name: '1×2', a: [[1, 2]], x: [1, 1], b: [0.7] },
  { name: '2×1', a: [[2], [1]], x: [0.8], b: [0.5, 1.5] },
  { name: 'zero 2×1', a: [[0], [0]], x: [0.8], b: [0.5, 1.5] },
];

describe('four subspaces', () => {
  it('dimensions are r, n − r, r, m − r', () => {
    for (const { a } of CASES) {
      const s = fourSubspaces(a);
      expect(s.row.length).toBe(s.rank);
      expect(s.nullspace.length).toBe(s.n - s.rank);
      expect(s.column.length).toBe(s.rank);
      expect(s.leftNull.length).toBe(s.m - s.rank);
    }
  });

  it('ranks of the presets', () => {
    expect(fourSubspaces(PRESETS.full.matrix).rank).toBe(2);
    expect(fourSubspaces(PRESETS.rank1.matrix).rank).toBe(1);
    expect(fourSubspaces(PRESETS.zero.matrix).rank).toBe(0);
    expect(PRESET_IDS).toHaveLength(3);
  });

  it('null space is sent to zero, left null space is killed by Aᵀ', () => {
    for (const { a } of CASES) {
      const s = fourSubspaces(a);
      for (const v of s.nullspace) expect(norm(matVec(a, v))).toBeCloseTo(0, 10);
      for (const v of s.leftNull) expect(norm(matVec(transpose(a), v))).toBeCloseTo(0, 10);
    }
  });

  it('each pair is perpendicular and together they fill the space', () => {
    for (const { a } of CASES) {
      const s = fourSubspaces(a);
      for (const [one, two, dim] of [
        [s.row, s.nullspace, s.n],
        [s.column, s.leftNull, s.m],
      ] as const) {
        const all = [...one, ...two];
        expect(all.length).toBe(dim);
        for (let i = 0; i < all.length; i++) {
          expect(norm(all[i])).toBeCloseTo(1, 10);
          for (let j = i + 1; j < all.length; j++) expect(dot(all[i], all[j])).toBeCloseTo(0, 10);
        }
      }
    }
  });
});

describe('splitting x and b', () => {
  it('x = x_r + x_n, x_r ⟂ x_n, A x_n = 0, A x_r = Ax', () => {
    for (const { a, x, b } of CASES) {
      const r = analyse(a, x, b);
      expectVec(r.xRow.map((v, i) => v + r.xNull[i]), x);
      expect(dot(r.xRow, r.xNull)).toBeCloseTo(0, 10);
      expect(norm(matVec(a, r.xNull))).toBeCloseTo(0, 10);
      expectVec(matVec(a, r.xRow), r.ax);
    }
  });

  it('b = b̂ + e with e in the left null space and A x̂ = b̂', () => {
    for (const { a, x, b } of CASES) {
      const r = analyse(a, x, b);
      expectVec(r.bHat.map((v, i) => v + r.e[i]), b);
      expect(norm(matVec(transpose(a), r.e))).toBeCloseTo(0, 10);
      expectVec(matVec(a, r.xHat), r.bHat);
      // x̂ has no null-space part: it is the shortest least-squares answer.
      const again = analyse(a, r.xHat, b);
      expect(norm(again.xNull)).toBeCloseTo(0, 10);
    }
  });

  it('matches NumPy pinv', () => {
    // np.linalg.pinv(A) @ b, A @ pinv(A) @ b, pinv(A) @ A @ x
    const r = analyse(PRESETS.rank1.matrix, [1, 2], [1, -1]);
    expectVec(r.xHat, [0.1538461538461538, 0.07692307692307693]);
    expectVec(r.bHat, [0.23076923076923073, 0.15384615384615385]);
    expectVec(r.xRow, [1.6, 0.8]);
    expectVec(r.xNull, [-0.6, 1.2]);

    const tall = analyse([[2], [1]], [0.8], [0.5, 1.5]);
    expectVec(tall.xHat, [0.5]);
    expectVec(tall.bHat, [1, 0.5]);

    const wide = analyse([[1, 2]], [1, 1], [0.7]);
    expectVec(wide.xRow, [0.6, 1.2]);

    expectVec(fourSubspaces(PRESETS.full.matrix).singularValues, [1.6038557002290048, 0.6983171864152629]);
  });
});

describe('snapVector', () => {
  it('lands exactly on the other column, so the rank really drops', () => {
    const col1 = [1.2, 0.8];
    const snapped = snapVector([0.61, 0.39], col1);
    expect(snapped[0] * col1[1] - snapped[1] * col1[0]).toBeCloseTo(0, 14);
    const a = [
      [col1[0], snapped[0]],
      [col1[1], snapped[1]],
    ];
    expect(fourSubspaces(a).rank).toBe(1);
  });

  it('leaves a clearly independent vector alone and snaps a short one to zero', () => {
    expect(snapVector([0, 1], [1, 0])).toEqual([0, 1]);
    expect(snapVector([0.05, -0.05], [1, 0])).toEqual([0, 0]);
  });
});
