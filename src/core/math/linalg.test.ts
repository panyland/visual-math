import { describe, expect, it } from 'vitest';
import {
  backSubstitute,
  dot,
  householderQR,
  identity,
  matMul,
  matVec,
  solveLeastSquares,
  transpose,
} from './linalg';

const close = (a: number, b: number, eps = 1e-10) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe('matMul', () => {
  it('multiplies conformable matrices', () => {
    const a = [
      [1, 2, 3],
      [4, 5, 6],
    ];
    const b = [
      [7, 8],
      [9, 10],
      [11, 12],
    ];
    expect(matMul(a, b)).toEqual([
      [58, 64],
      [139, 154],
    ]);
  });

  it('leaves a matrix unchanged when multiplied by the identity', () => {
    const a = [
      [1.5, -2],
      [0.25, 8],
    ];
    expect(matMul(a, identity(2))).toEqual(a);
  });

  it('rejects mismatched inner dimensions', () => {
    expect(() => matMul([[1, 2]], [[1, 2]])).toThrow(/inner dimensions/);
  });
});

describe('backSubstitute', () => {
  it('solves an upper triangular system', () => {
    const r = [
      [2, 1, -1],
      [0, 3, 2],
      [0, 0, 4],
    ];
    const x = backSubstitute(r, [5, 11, 8]);
    const check = matVec(r, x);
    [5, 11, 8].forEach((v, i) => close(check[i], v));
  });

  it('reports rank deficiency instead of returning infinities', () => {
    expect(() => backSubstitute([[0]], [1])).toThrow(/rank deficient/);
  });
});

describe('householderQR', () => {
  const a = [
    [1, 1],
    [1, 2],
    [1, 3],
    [1, 4],
  ];

  it('produces an upper triangular R', () => {
    const { r } = householderQR(a, [1, 2, 3, 4]);
    close(r[1][0], 0);
  });

  it('preserves the norm of the right-hand side', () => {
    // Q is orthogonal, so ||Qᵀb|| over the full vector equals ||b||. Only the
    // top n entries are kept, so the retained norm must not exceed the original.
    const b = [2, -1, 4, 0.5];
    const { qtb } = householderQR(a, b);
    expect(Math.sqrt(dot(qtb, qtb))).toBeLessThanOrEqual(Math.sqrt(dot(b, b)) + 1e-12);
  });

  it('rejects wide matrices', () => {
    expect(() => householderQR([[1, 2, 3]], [1])).toThrow(/at least as many rows/);
  });
});

describe('solveLeastSquares', () => {
  it('reproduces an exact solution when the system is consistent', () => {
    const a = [
      [1, 0],
      [0, 1],
      [1, 1],
    ];
    const x = solveLeastSquares(a, [2, 3, 5]);
    close(x[0], 2);
    close(x[1], 3);
  });

  it('leaves residuals orthogonal to the column space', () => {
    const a = [
      [1, 1, 1],
      [1, 2, 4],
      [1, 3, 9],
      [1, 4, 16],
      [1, 5, 25],
    ];
    const b = [1.1, 1.9, 3.2, 3.8, 5.4];
    const x = solveLeastSquares(a, b);
    const fitted = matVec(a, x);
    const residual = b.map((v, i) => v - fitted[i]);
    // The defining property of least squares: Aᵀ(b - Ax) = 0.
    for (const row of transpose(a)) close(dot(row, residual), 0, 1e-9);
  });

  it('stays accurate on an ill-conditioned Vandermonde system', () => {
    // A degree-9 fit through 10 points has a unique exact solution, but the
    // normal equations would lose most of their digits here.
    const xs = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    const truth = [1, -0.5, 0.25, -0.1, 0.05, -0.02, 0.01, -0.004, 0.002, -0.0005];
    const a = xs.map((x) => truth.map((_, k) => x ** k));
    const b = matVec(a, truth);
    const x = solveLeastSquares(a, b);
    const fitted = matVec(a, x);
    b.forEach((v, i) => close(fitted[i], v, 1e-6));
  });
});
