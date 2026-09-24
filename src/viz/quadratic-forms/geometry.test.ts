import { describe, expect, it } from 'vitest';
import {
  QF_PRESETS,
  QF_PRESET_IDS,
  conditionNumber,
  definiteness,
  eigenSym,
  form,
  fromEigen,
  gradient,
  levelSet,
  type Sym,
} from './geometry';

const SYMS: Sym[] = [
  ...QF_PRESET_IDS.map((id) => QF_PRESETS[id].sym),
  { a: 0, b: 0.7, c: 0 },
  { a: -1, b: 0, c: 2 },
  { a: 0, b: 0, c: -1.5 },
];

describe('eigenSym', () => {
  it('Av = λv, v₁ ⟂ v₂, and fromEigen inverts it', () => {
    for (const s of SYMS) {
      const e = eigenSym(s);
      expect(e.lambda[0]).toBeGreaterThanOrEqual(e.lambda[1]);
      [e.v1, e.v2].forEach((v, i) => {
        expect(s.a * v[0] + s.b * v[1]).toBeCloseTo(e.lambda[i] * v[0], 12);
        expect(s.b * v[0] + s.c * v[1]).toBeCloseTo(e.lambda[i] * v[1], 12);
      });
      expect(e.v1[0] * e.v2[0] + e.v1[1] * e.v2[1]).toBeCloseTo(0, 14);
      const back = fromEigen(e.lambda[0], e.lambda[1], e.theta);
      expect(back.a).toBeCloseTo(s.a, 12);
      expect(back.b).toBeCloseTo(s.b, 12);
      expect(back.c).toBeCloseTo(s.c, 12);
    }
  });

  it('matches numpy.linalg.eigh', () => {
    const cases: [Sym, [number, number], [number, number], number][] = [
      [QF_PRESETS.stretched.sym, [3.41421356, 0.58578644], [0.92387953, 0.38268343], 5.828427124746189],
      [QF_PRESETS.saddle.sym, [1.92705098, -1.42705098], [0.85065081, 0.52573111], 1.3503729060226985],
      [QF_PRESETS.negative.sym, [-0.79289322, -2.20710678], [0.38268343, 0.92387953], 2.783611624891224],
    ];
    for (const [s, l, v, kappa] of cases) {
      const e = eigenSym(s);
      expect(e.lambda[0]).toBeCloseTo(l[0], 7);
      expect(e.lambda[1]).toBeCloseTo(l[1], 7);
      // Eigenvectors are defined up to sign.
      expect(Math.abs(e.v1[0] * v[0] + e.v1[1] * v[1])).toBeCloseTo(1, 7);
      expect(conditionNumber(e.lambda)).toBeCloseTo(kappa, 9);
    }
  });
});

describe('classification', () => {
  it('names the presets', () => {
    const name = (s: Sym) => definiteness(eigenSym(s).lambda);
    expect(name(QF_PRESETS.round.sym)).toBe('positive definite');
    expect(name(QF_PRESETS.stretched.sym)).toBe('positive definite');
    expect(name(QF_PRESETS.saddle.sym)).toBe('indefinite');
    expect(name(QF_PRESETS.valley.sym)).toBe('positive semidefinite');
    expect(name(QF_PRESETS.negative.sym)).toBe('negative definite');
    expect(name({ a: 0, b: 0, c: 0 })).toBe('zero');
    expect(conditionNumber(eigenSym(QF_PRESETS.valley.sym).lambda)).toBe(Infinity);
    expect(conditionNumber(eigenSym(QF_PRESETS.round.sym).lambda)).toBe(1);
  });
});

describe('level sets', () => {
  it('every drawn point has q = k', () => {
    for (const s of SYMS) {
      const e = eigenSym(s);
      for (const k of [-2, -1, -0.25, 0, 0.25, 1, 2]) {
        for (const c of levelSet(e, k, 3)) {
          c.xs.forEach((x, i) => expect(form(s, x, c.ys[i])).toBeCloseTo(k, 8));
        }
      }
    }
  });

  it('shape: an ellipse for a bowl, two branches for a saddle, lines for a valley', () => {
    const bowl = eigenSym(QF_PRESETS.stretched.sym);
    expect(levelSet(bowl, 1, 3)).toHaveLength(1);
    expect(levelSet(bowl, -1, 3)).toHaveLength(0);
    // Semi-axes of q = 1 are 1/√λ.
    const ring = levelSet(bowl, 1, 3)[0];
    const radii = ring.xs.map((x, i) => Math.hypot(x, ring.ys[i]));
    expect(Math.max(...radii)).toBeCloseTo(1 / Math.sqrt(bowl.lambda[1]), 3);
    expect(Math.min(...radii)).toBeCloseTo(1 / Math.sqrt(bowl.lambda[0]), 3);

    const saddle = eigenSym(QF_PRESETS.saddle.sym);
    expect(levelSet(saddle, 1, 3)).toHaveLength(2);
    expect(levelSet(saddle, -1, 3)).toHaveLength(2);
    expect(levelSet(saddle, 0, 3)).toHaveLength(2);

    const valley = eigenSym(QF_PRESETS.valley.sym);
    expect(levelSet(valley, 1, 3)).toHaveLength(2);
    expect(levelSet(valley, 0, 3)).toHaveLength(1);
    expect(levelSet(valley, -1, 3)).toHaveLength(0);
  });

  it('the gradient 2Ax is perpendicular to the level set through x', () => {
    for (const s of SYMS) {
      const e = eigenSym(s);
      for (const c of levelSet(e, 1, 3)) {
        for (let i = 10; i < c.xs.length - 1; i += 23) {
          const [gx, gy] = gradient(s, c.xs[i], c.ys[i]);
          const tx = c.xs[i + 1] - c.xs[i - 1];
          const ty = c.ys[i + 1] - c.ys[i - 1];
          const cos = (gx * tx + gy * ty) / (Math.hypot(gx, gy) * Math.hypot(tx, ty));
          expect(Math.abs(cos)).toBeLessThan(0.02);
        }
      }
    }
  });
});
