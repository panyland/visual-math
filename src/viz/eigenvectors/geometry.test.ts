import { describe, expect, it } from 'vitest';
import { eigen } from '../../core/math/eigen';
import { determinant, identity, matVec } from '../../core/math/linalg';
import {
  PRESETS,
  PRESET_IDS,
  UNIT_SQUARE,
  clipLineToBox,
  eigenStructure,
  eigenlineOf,
  interpolate,
  mapPath,
  signedArea,
} from './geometry';

describe('presets', () => {
  it('A·v = λv for every real eigenvector', () => {
    for (const id of PRESET_IDS) {
      const a = PRESETS[id].matrix;
      for (const p of eigen(a)) {
        if (p.im !== 0) continue;
        const av = matVec(a, p.vector!);
        expect(av[0]).toBeCloseTo(p.re * p.vector![0], 12);
        expect(av[1]).toBeCloseTo(p.re * p.vector![1], 12);
      }
    }
  });

  it('det A is the signed area of the mapped unit square', () => {
    for (const id of PRESET_IDS) {
      const a = PRESETS[id].matrix;
      expect(signedArea(mapPath(a, UNIT_SQUARE))).toBeCloseTo(determinant(a), 12);
    }
    const flip = [
      [0, 1],
      [1, 0],
    ];
    expect(signedArea(mapPath(flip, UNIT_SQUARE))).toBeCloseTo(-1, 12);
  });

  it('have the advertised eigenvalue structure', () => {
    expect(eigenStructure(PRESETS.rotation.matrix).kind).toBe('complex');
    expect(eigenStructure(PRESETS.spiral.matrix).kind).toBe('complex');

    const spiral = eigenStructure(PRESETS.spiral.matrix);
    if (spiral.kind === 'complex') expect(Math.hypot(spiral.pair.re, spiral.pair.im)).toBeCloseTo(1.2, 12);

    const shear = eigenStructure(PRESETS.shear.matrix);
    expect(shear.kind).toBe('real');
    if (shear.kind === 'real') {
      expect(shear.lambdas[0]).toBeCloseTo(1, 12);
      expect(shear.lambdas[1]).toBeCloseTo(1, 12);
      expect(shear.lines).toHaveLength(1);
    }

    const projection = eigenStructure(PRESETS.projection.matrix);
    expect(projection.kind).toBe('real');
    if (projection.kind === 'real') {
      expect(projection.lambdas.map((l) => Math.abs(l)).some((l) => l < 1e-12)).toBe(true);
      expect(projection.lambdas.some((l) => Math.abs(l - 1) < 1e-12)).toBe(true);
      expect(projection.lines).toHaveLength(2);
    }

    const reflection = eigenStructure(PRESETS.reflection.matrix);
    if (reflection.kind !== 'real') throw new Error('reflection should be real');
    expect([...reflection.lambdas].sort()).toEqual([-1, 1]);

    const symmetric = eigenStructure(PRESETS.symmetric.matrix);
    if (symmetric.kind !== 'real') throw new Error('symmetric should be real');
    const [u, v] = symmetric.lines.map((l) => l.direction);
    expect(u[0] * v[0] + u[1] * v[1]).toBeCloseTo(0, 12);
  });

  it('reports λI as every direction rather than one line', () => {
    const s = eigenStructure([
      [2, 0],
      [0, 2],
    ]);
    expect(s).toEqual({ kind: 'scalar', lambda: 2 });
  });
});

describe('eigenStructure near a repeated eigenvalue', () => {
  it('gives one line when the discriminant is exactly zero but rounds away from it', () => {
    // tr² − 4 det = 0.16 − 4 · 0.04 = 0 exactly, λ = 0.2 twice.
    const a = [
      [0.3, 0.1],
      [-0.1, 0.1],
    ];
    const s = eigenStructure(a);
    if (s.kind !== 'real') throw new Error('should be real');
    expect(s.lambdas).toEqual([s.lambdas[0], s.lambdas[0]]);
    expect(s.lambdas[0]).toBeCloseTo(0.2, 12);
    expect(s.lines).toHaveLength(1);
    const d = s.lines[0].direction;
    const ad = matVec(a, d);
    expect(ad[0]).toBeCloseTo(0.2 * d[0], 12);
    expect(ad[1]).toBeCloseTo(0.2 * d[1], 12);
    expect(Math.hypot(d[0], d[1])).toBeCloseTo(1, 12);
  });

  it('gives one line for a nilpotent matrix, along its own image', () => {
    const s = eigenStructure([
      [3, 3],
      [-3, -3],
    ]);
    if (s.kind !== 'real') throw new Error('should be real');
    expect(s.lines).toHaveLength(1);
    expect(s.lines[0].lambda).toBeCloseTo(0, 12);
    const [dx, dy] = s.lines[0].direction;
    expect(dx + dy).toBeCloseTo(0, 12);
  });

  it('still gives two lines for the smallest split sliders can make', () => {
    const s = eigenStructure([
      [0.25, 0],
      [0, 0.2],
    ]);
    if (s.kind !== 'real') throw new Error('should be real');
    expect(s.lines).toHaveLength(2);
  });
});

describe('interpolate', () => {
  it('runs from I to A', () => {
    const a = PRESETS.symmetric.matrix;
    expect(interpolate(a, 0)).toEqual(identity(2));
    expect(interpolate(a, 1)).toEqual(a);
  });

  it('keeps every eigenline still, with eigenvalue 1 − t + tλ', () => {
    const a = PRESETS.stretch.matrix;
    const m = interpolate(a, 0.4);
    const s = eigenStructure(a);
    if (s.kind !== 'real') throw new Error('stretch should be real');
    for (const l of s.lines) {
      const mv = matVec(m, l.direction);
      const mu = 1 - 0.4 + 0.4 * l.lambda;
      expect(mv[0]).toBeCloseTo(mu * l.direction[0], 12);
      expect(mv[1]).toBeCloseTo(mu * l.direction[1], 12);
    }
  });
});

describe('clipLineToBox', () => {
  it('ends exactly on the box boundary', () => {
    for (const angle of [0, 0.3, Math.PI / 4, 1.2, Math.PI / 2, 2.5]) {
      const d = [Math.cos(angle), Math.sin(angle)];
      const [p, q] = clipLineToBox(d, 3, 2);
      for (const e of [p, q]) {
        expect(Math.max(Math.abs(e[0]) / 3, Math.abs(e[1]) / 2)).toBeCloseTo(1, 12);
        expect(e[0] * d[1] - e[1] * d[0]).toBeCloseTo(0, 12);
      }
      expect(p[0]).toBeCloseTo(-q[0], 12);
      expect(p[1]).toBeCloseTo(-q[1], 12);
    }
  });
});

describe('eigenlineOf', () => {
  const s = eigenStructure(PRESETS.symmetric.matrix);
  if (s.kind !== 'real') throw new Error('symmetric should be real');

  it('finds the line a vector lies on, in either direction', () => {
    const on = eigenlineOf([1, 1], s.lines, 1);
    expect(on).toBeGreaterThanOrEqual(0);
    expect(eigenlineOf([-2, -2], s.lines, 1)).toBe(on);
    expect(s.lines[on].lambda).toBeCloseTo(2, 12);
  });

  it('rejects vectors off every line, and the zero vector', () => {
    expect(eigenlineOf([1, 0], s.lines, 1)).toBe(-1);
    expect(eigenlineOf([0, 0], s.lines, 1)).toBe(-1);
  });
});
