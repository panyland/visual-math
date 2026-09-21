import { describe, expect, it } from 'vitest';
import { imageBasis, kernelBasis, pseudoSolve, rankOf, rowSpaceBasis, svd } from './svd';
import { dot, matVec, norm, transpose, vecSub, type Matrix, type Vector } from './linalg';

/** Rebuild `U Σ Vᵀ`, which must be the matrix it came from. */
function reconstruct(a: Matrix): Matrix {
  const d = svd(a);
  const rows = a.length;
  const cols = a[0].length;
  const out = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  for (let k = 0; k < d.s.length; k++) {
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) out[i][j] += d.u[k][i] * d.s[k] * d.v[k][j];
    }
  }
  return out;
}

function expectMatrixClose(a: Matrix, b: Matrix) {
  expect(a.length).toBe(b.length);
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < a[i].length; j++) expect(a[i][j]).toBeCloseTo(b[i][j], 10);
  }
}

function expectOrthonormal(vectors: Vector[]) {
  for (let i = 0; i < vectors.length; i++) {
    expect(norm(vectors[i])).toBeCloseTo(1, 10);
    for (let j = i + 1; j < vectors.length; j++) expect(dot(vectors[i], vectors[j])).toBeCloseTo(0, 10);
  }
}

const TALL: Matrix = [
  [1, 0.6],
  [0.3, 1.1],
  [0.2, -0.3],
];
const WIDE: Matrix = [
  [1, 0.6, 0.4],
  [0.3, 1.1, -0.5],
];
const SQUARE: Matrix = [
  [1, 0.6, 0.4],
  [0.3, 1.1, -0.5],
  [0.2, -0.3, 1.4],
];

describe('svd', () => {
  it('reconstructs a square matrix', () => {
    expectMatrixClose(reconstruct(SQUARE), SQUARE);
  });

  it('reconstructs a tall matrix', () => {
    expectMatrixClose(reconstruct(TALL), TALL);
  });

  it('reconstructs a wide matrix', () => {
    expectMatrixClose(reconstruct(WIDE), WIDE);
  });

  it('returns singular values in descending order', () => {
    const d = svd(SQUARE);
    for (let i = 1; i < d.s.length; i++) expect(d.s[i]).toBeLessThanOrEqual(d.s[i - 1]);
  });

  it('gives the known singular values of a diagonal matrix', () => {
    const d = svd([
      [3, 0],
      [0, -2],
    ]);
    expect(d.s[0]).toBeCloseTo(3, 12);
    expect(d.s[1]).toBeCloseTo(2, 12);
  });

  it('produces orthonormal right singular vectors', () => {
    expectOrthonormal(svd(WIDE).v);
  });

  it('produces orthonormal left singular vectors for the non-zero values', () => {
    const d = svd(TALL);
    expectOrthonormal(imageBasis(d, rankOf(d)));
  });
});

describe('rankOf', () => {
  it('is full for an independent set of columns', () => {
    expect(rankOf(svd(SQUARE))).toBe(3);
    expect(rankOf(svd(TALL))).toBe(2);
    expect(rankOf(svd(WIDE))).toBe(2);
  });

  it('drops when a column is the sum of the others', () => {
    const dependent: Matrix = SQUARE.map((row) => [row[0], row[1], row[0] + row[1]]);
    expect(rankOf(svd(dependent))).toBe(2);
  });

  it('is one when every column is a multiple of one direction', () => {
    expect(
      rankOf(
        svd([
          [1, 2, -3],
          [2, 4, -6],
          [0.5, 1, -1.5],
        ]),
      ),
    ).toBe(1);
  });

  it('is zero for the zero matrix', () => {
    expect(
      rankOf(
        svd([
          [0, 0],
          [0, 0],
        ]),
      ),
    ).toBe(0);
  });
});

describe('kernelBasis', () => {
  it('is empty when the columns are independent', () => {
    const d = svd(TALL);
    expect(kernelBasis(d, rankOf(d))).toHaveLength(0);
  });

  it('is a line for a wide matrix of full row rank', () => {
    const d = svd(WIDE);
    const kernel = kernelBasis(d, rankOf(d));
    expect(kernel).toHaveLength(1);
    expectOrthonormal(kernel);
    // The defining property: the map sends it to zero.
    for (const value of matVec(WIDE, kernel[0])) expect(value).toBeCloseTo(0, 10);
  });

  it('has dimension columns minus rank, the rank-nullity theorem', () => {
    for (const a of [TALL, WIDE, SQUARE]) {
      const d = svd(a);
      const r = rankOf(d);
      expect(r + kernelBasis(d, r).length).toBe(a[0].length);
    }
  });

  it('is orthogonal to the row space', () => {
    const d = svd(WIDE);
    const r = rankOf(d);
    for (const k of kernelBasis(d, r)) {
      for (const row of rowSpaceBasis(d, r)) expect(dot(k, row)).toBeCloseTo(0, 10);
    }
  });
});

describe('imageBasis', () => {
  it('spans exactly the columns of the matrix', () => {
    const d = svd(TALL);
    const basis = imageBasis(d, rankOf(d));
    // Every column, minus its projection onto the basis, must vanish.
    for (const column of transpose(TALL)) {
      let residual = column.slice();
      for (const q of basis) {
        const c = dot(residual, q);
        residual = residual.map((value, i) => value - c * q[i]);
      }
      expect(norm(residual)).toBeCloseTo(0, 10);
    }
  });
});

describe('pseudoSolve', () => {
  it('solves exactly when the matrix is invertible', () => {
    const d = svd(SQUARE);
    const b: Vector = [1, -2, 0.5];
    const x = pseudoSolve(d, b, rankOf(d));
    expect(norm(vecSub(matVec(SQUARE, x), b))).toBeCloseTo(0, 10);
  });

  it('minimises the residual when the target is unreachable', () => {
    const d = svd(TALL);
    const r = rankOf(d);
    const b: Vector = [1, 0.4, 2];
    const x = pseudoSolve(d, b, r);
    const best = norm(vecSub(matVec(TALL, x), b));
    // A genuine minimum: no nearby point does better.
    for (const step of [[0.01, 0], [-0.01, 0], [0, 0.01], [0, -0.01]]) {
      const nearby = [x[0] + step[0], x[1] + step[1]];
      expect(norm(vecSub(matVec(TALL, nearby), b))).toBeGreaterThan(best - 1e-12);
    }
  });

  it('leaves a residual orthogonal to the image', () => {
    const d = svd(TALL);
    const r = rankOf(d);
    const b: Vector = [1, 0.4, 2];
    const residual = vecSub(b, matVec(TALL, pseudoSolve(d, b, r)));
    for (const q of imageBasis(d, r)) expect(dot(residual, q)).toBeCloseTo(0, 10);
  });

  it('picks the shortest of infinitely many solutions', () => {
    const d = svd(WIDE);
    const r = rankOf(d);
    const b: Vector = [1.2, 0.8];
    const x = pseudoSolve(d, b, r);
    expect(norm(vecSub(matVec(WIDE, x), b))).toBeCloseTo(0, 10);
    // Sliding along the kernel keeps it a solution and makes it longer.
    const k = kernelBasis(d, r)[0];
    for (const step of [0.5, -0.5, 1.5]) {
      const other = x.map((value, i) => value + step * k[i]);
      expect(norm(vecSub(matVec(WIDE, other), b))).toBeCloseTo(0, 10);
      expect(norm(other)).toBeGreaterThan(norm(x));
    }
  });

  it('returns zero when the matrix has no rank at all', () => {
    const zero: Matrix = [
      [0, 0],
      [0, 0],
    ];
    const d = svd(zero);
    expect(pseudoSolve(d, [1, 1], rankOf(d))).toEqual([0, 0]);
  });
});
