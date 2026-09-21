import { describe, expect, it } from 'vitest';
import { eigen, hasRealEigenvectors, rotationOf } from './eigen';
import { determinant, identity, matMul, matVec, trace, type Matrix } from './linalg';
import { makeRng } from './random';

// Reference values from numpy.linalg on the same matrices, sorted by |λ|.
const M2: Matrix = [
  [3, 1],
  [1, 2],
];
const SHEAR: Matrix = [
  [1, 1],
  [0, 1],
];
const ROT30: Matrix = [
  [0.8660254037844387, -0.49999999999999994],
  [0.49999999999999994, 0.8660254037844387],
];
const SING: Matrix = [
  [2, 4],
  [1, 2],
];
const M3: Matrix = [
  [4, 1, 2],
  [1, 3, 0.5],
  [2, 0.5, 5],
];
const G3: Matrix = [
  [1, 2, 3],
  [0, 1, 4],
  [5, 6, 0],
];
const ROT3: Matrix = [
  [0.7648421872844885, -0.644217687237691, 0],
  [0.644217687237691, 0.7648421872844885, 0],
  [0, 0, 2],
];
const M4: Matrix = [
  [2, -1, 0, 3],
  [1, 4, 2, -2],
  [0, 3, 1, 1],
  [5, 0, -1, 2],
];

const M2_EIG = [3.618033988749895, 1.381966011250105];
const M3_EIG = [6.831254430698201, 3.072223952005074, 2.0965216172967187];
const G3_EIG = [7.256022422687387, -5.2296696004833585, -0.026352822204034808];

const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe('determinant against NumPy', () => {
  it('matches for 2×2, 3×3 and 4×4', () => {
    close(determinant(M2), 5, 1e-12);
    close(determinant(M3), 44, 1e-10);
    close(determinant(G3), 1, 1e-10);
    close(determinant(M4), 74, 1e-10);
    close(determinant(ROT3), 2, 1e-12);
  });

  it('is 1 for the identity and 0 for a singular matrix', () => {
    for (const n of [1, 2, 3, 5]) close(determinant(identity(n)), 1, 1e-12);
    close(determinant(SING), 0, 1e-12);
  });

  it('flips sign when two rows swap', () => {
    const swapped: Matrix = [M3[1], M3[0], M3[2]];
    close(determinant(swapped), -determinant(M3), 1e-10);
  });

  it('is multiplicative', () => {
    const rng = makeRng(4);
    for (let trial = 0; trial < 20; trial++) {
      const a: Matrix = [
        [rng.uniform(-3, 3), rng.uniform(-3, 3)],
        [rng.uniform(-3, 3), rng.uniform(-3, 3)],
      ];
      const b: Matrix = [
        [rng.uniform(-3, 3), rng.uniform(-3, 3)],
        [rng.uniform(-3, 3), rng.uniform(-3, 3)],
      ];
      close(determinant(matMul(a, b)), determinant(a) * determinant(b), 1e-10);
    }
  });

  it('rejects a non-square matrix', () => {
    expect(() => determinant([[1, 2, 3]])).toThrow(/square/);
  });
});

describe('eigen on 2×2', () => {
  it('matches NumPy on a symmetric example', () => {
    const pairs = eigen(M2);
    M2_EIG.forEach((l, i) => close(pairs[i].re, l, 1e-12));
    expect(pairs.every((p) => p.im === 0)).toBe(true);
  });

  it('reports a rotation as a complex conjugate pair with no eigenvectors', () => {
    const pairs = eigen(ROT30);
    close(pairs[0].re, Math.cos(Math.PI / 6), 1e-12);
    close(Math.abs(pairs[0].im), Math.sin(Math.PI / 6), 1e-12);
    close(pairs[1].im, -pairs[0].im, 1e-15);
    expect(pairs.every((p) => p.vector === undefined)).toBe(true);
    expect(hasRealEigenvectors(pairs)).toBe(false);
  });

  it('recovers the rotation angle and scale from the complex pair', () => {
    const { angleDegrees, scale } = rotationOf(eigen(ROT30)[0]);
    close(angleDegrees, 30, 1e-10);
    close(scale, 1, 1e-12);

    // A rotation that also grows: 30° with every length doubled.
    const grown: Matrix = ROT30.map((row) => row.map((v) => 2 * v));
    const g = rotationOf(eigen(grown)[0]);
    close(g.angleDegrees, 30, 1e-10);
    close(g.scale, 2, 1e-12);
  });

  it('handles a shear, which has one direction and a repeated eigenvalue', () => {
    const pairs = eigen(SHEAR);
    close(pairs[0].re, 1, 1e-12);
    close(pairs[1].re, 1, 1e-12);
    // The only invariant direction is the x axis.
    close(Math.abs(pairs[0].vector![0]), 1, 1e-12);
    close(pairs[0].vector![1], 0, 1e-12);
  });

  it('gives a singular matrix a zero eigenvalue, and its eigenvector spans the null space', () => {
    const pairs = eigen(SING);
    const zero = pairs.find((p) => Math.abs(p.re) < 1e-9);
    expect(zero).toBeDefined();
    const image = matVec(SING, zero!.vector!);
    close(image[0], 0, 1e-12);
    close(image[1], 0, 1e-12);
  });

  it('treats a multiple of the identity as leaving every direction alone', () => {
    const pairs = eigen([
      [2.5, 0],
      [0, 2.5],
    ]);
    close(pairs[0].re, 2.5, 1e-12);
    close(pairs[1].re, 2.5, 1e-12);
    expect(pairs[0].vector).toBeDefined();
  });
});

describe('eigen on 3×3', () => {
  it('matches NumPy on a symmetric example', () => {
    const pairs = eigen(M3);
    M3_EIG.forEach((l, i) => close(pairs[i].re, l, 1e-9));
  });

  it('matches NumPy on a non-symmetric example with three real eigenvalues', () => {
    const pairs = eigen(G3);
    G3_EIG.forEach((l, i) => close(pairs[i].re, l, 1e-8));
  });

  it('splits a rotation about an axis into one real value and a complex pair', () => {
    const pairs = eigen(ROT3);
    // The axis of rotation survives, scaled by 2.
    const real = pairs.filter((p) => p.im === 0);
    expect(real.length).toBe(1);
    close(real[0].re, 2, 1e-9);
    close(Math.abs(real[0].vector![2]), 1, 1e-9);

    const complex = pairs.filter((p) => p.im !== 0);
    expect(complex.length).toBe(2);
    close(complex[0].re, Math.cos(0.7), 1e-9);
    close(Math.abs(complex[0].im), Math.sin(0.7), 1e-9);
  });

  it('rejects sizes above 3', () => {
    expect(() => eigen(M4)).toThrow(/up to 3/);
  });

  it('rejects a non-square matrix', () => {
    expect(() => eigen([[1, 2, 3]])).toThrow(/square/);
  });
});

describe('eigen invariants', () => {
  const cases: Matrix[] = [M2, SHEAR, SING, M3, G3, ROT3, ROT30];

  it('satisfies Av = λv for every real pair', () => {
    for (const a of cases) {
      for (const p of eigen(a)) {
        if (p.im !== 0 || !p.vector) continue;
        const image = matVec(a, p.vector);
        image.forEach((v, i) => close(v, p.re * p.vector![i], 1e-8));
      }
    }
  });

  it('returns unit eigenvectors', () => {
    for (const a of cases) {
      for (const p of eigen(a)) {
        if (!p.vector) continue;
        close(Math.hypot(...p.vector), 1, 1e-10);
      }
    }
  });

  it('sums the eigenvalues to the trace and multiplies them to the determinant', () => {
    for (const a of cases) {
      const pairs = eigen(a);
      let sumRe = 0;
      for (const p of pairs) sumRe += p.re;
      close(sumRe, trace(a), 1e-8);

      // The product is real even when the values are not, since complex ones
      // come in conjugate pairs.
      let re = 1;
      let im = 0;
      for (const p of pairs) {
        const nextRe = re * p.re - im * p.im;
        im = re * p.im + im * p.re;
        re = nextRe;
      }
      close(im, 0, 1e-8);
      close(re, determinant(a), 1e-8);
    }
  });

  it('returns as many eigenvalues as the matrix has rows', () => {
    for (const a of cases) expect(eigen(a).length).toBe(a.length);
  });

  it('holds under the identity blend used to animate the transformation', () => {
    // M(t) = (1 − t)I + tA, so M(t)v = ((1 − t) + tλ)v. The eigenvectors never
    // move during the animation and the eigenvalue slides from 1 to λ. The
    // module leans on this to keep its eigen display correct at every frame.
    for (const a of [M2, SHEAR, M3, G3]) {
      const n = a.length;
      const id = identity(n);
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const blend: Matrix = a.map((row, i) => row.map((v, j) => (1 - t) * id[i][j] + t * v));
        for (const p of eigen(a)) {
          if (!p.vector) continue;
          const expected = (1 - t) + t * p.re;
          const image = matVec(blend, p.vector);
          image.forEach((v, i) => close(v, expected * p.vector![i], 1e-8));
        }
      }
    }
  });
});
