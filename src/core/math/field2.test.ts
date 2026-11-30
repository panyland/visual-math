import { describe, expect, it } from 'vitest';
import {
  type Field2,
  type Sym2,
  criticalPoints,
  curvatureAlong,
  det2,
  himmelblau,
  monkeySaddle,
  quadForm,
  quadratic,
  quarticBowl,
  rosenbrock,
  shapeOf,
  sym2Eigen,
  symMul,
  symSolve,
  taylor2,
  trace2,
  twoWells,
} from './field2';
import { eigen } from './eigen';

const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps);

const FIELDS: [string, Field2][] = [
  ['quadratic', quadratic(2, -0.5, 0.7)],
  ['rosenbrock', rosenbrock(5)],
  ['himmelblau', himmelblau(0.02)],
  ['monkey', monkeySaddle],
  ['quartic', quarticBowl],
  ['two wells', twoWells],
];

describe('field derivatives match finite differences', () => {
  const pts: [number, number][] = [
    [0.3, -0.7],
    [-1.1, 0.4],
    [0.9, 1.3],
    [-0.2, -1.6],
    [1.7, 0.05],
  ];
  for (const [name, F] of FIELDS) {
    it(name, () => {
      const h = 1e-5;
      for (const [x, y] of pts) {
        const g = F.grad(x, y);
        const gx = (F.f(x + h, y) - F.f(x - h, y)) / (2 * h);
        const gy = (F.f(x, y + h) - F.f(x, y - h)) / (2 * h);
        const tol = 1e-6 * Math.max(1, Math.abs(g[0]), Math.abs(g[1]));
        close(g[0], gx, tol);
        close(g[1], gy, tol);
        const H = F.hess(x, y);
        const a = F.grad(x + h, y);
        const b = F.grad(x - h, y);
        const c = F.grad(x, y + h);
        const d = F.grad(x, y - h);
        const htol = 1e-5 * Math.max(1, Math.abs(H[0]), Math.abs(H[1]), Math.abs(H[2]));
        close(H[0], (a[0] - b[0]) / (2 * h), htol);
        close(H[1], (a[1] - b[1]) / (2 * h), htol);
        close(H[1], (c[0] - d[0]) / (2 * h), htol);
        close(H[2], (c[1] - d[1]) / (2 * h), htol);
      }
    });
  }
});

describe('sym2Eigen', () => {
  // numpy.linalg.eigh, ascending.
  const cases: [Sym2, number, number][] = [
    [[2, 1, 3], 1.381966011250105, 3.618033988749895],
    [[1, -2, -1], -2.23606797749979, 2.23606797749979],
    [[0, 0, 0], 0, 0],
    [[-1, 0.5, 4], -1.0495097567963922, 4.049509756796393],
  ];
  it('matches NumPy', () => {
    for (const [m, lo, hi] of cases) {
      const e = sym2Eigen(m);
      close(e.l1, hi, 1e-12);
      close(e.l2, lo, 1e-12);
    }
  });

  it('agrees with the general eigen solver and gives true, orthonormal eigenvectors', () => {
    const ms: Sym2[] = [
      [2, 1, 3],
      [1, -2, -1],
      [3, 0.2, 3],
    ];
    for (const m of ms) {
      const e = sym2Eigen(m);
      const ref = eigen([
        [m[0], m[1]],
        [m[1], m[2]],
      ])
        .map((p) => p.re)
        .sort((a, b) => b - a);
      close(e.l1, ref[0], 1e-12);
      close(e.l2, ref[1], 1e-12);
      const a = symMul(m, e.v1);
      const b = symMul(m, e.v2);
      close(a[0], e.l1 * e.v1[0], 1e-12);
      close(a[1], e.l1 * e.v1[1], 1e-12);
      close(b[0], e.l2 * e.v2[0], 1e-12);
      close(b[1], e.l2 * e.v2[1], 1e-12);
      close(e.v1[0] * e.v2[0] + e.v1[1] * e.v2[1], 0, 1e-15);
    }
  });

  it('trace and determinant are the sum and product of the eigenvalues', () => {
    for (const [m] of cases) {
      const e = sym2Eigen(m);
      close(e.l1 + e.l2, trace2(m), 1e-12);
      close(e.l1 * e.l2, det2(m), 1e-12);
    }
  });

  it('the extremes of the curvature rose are the eigenvalues, at the eigenvectors', () => {
    const m: Sym2 = [1.3, -0.8, -0.4];
    const e = sym2Eigen(m);
    let max = -Infinity;
    let min = Infinity;
    for (let i = 0; i < 3600; i++) {
      const k = curvatureAlong(m, (Math.PI * i) / 3600);
      max = Math.max(max, k);
      min = Math.min(min, k);
    }
    close(max, e.l1, 1e-6);
    close(min, e.l2, 1e-6);
    close(curvatureAlong(m, e.phi), e.l1, 1e-12);
    close(curvatureAlong(m, e.phi + Math.PI / 2), e.l2, 1e-12);
    // Every direction is the blend λ₁cos² + λ₂sin².
    for (const t of [0.1, 1, 2.5]) {
      const c = Math.cos(t - e.phi);
      const s = Math.sin(t - e.phi);
      close(curvatureAlong(m, t), e.l1 * c * c + e.l2 * s * s, 1e-12);
    }
  });
});

describe('local quantities', () => {
  it('the quadratic field has the Hessian it was built from', () => {
    const F = quadratic(2, -0.5, 0.7);
    const e = sym2Eigen(F.hess(0, 0));
    close(e.l1, 2, 1e-12);
    close(e.l2, -0.5, 1e-12);
    close(e.phi, 0.7, 1e-12);
  });

  it('taylor2 is exact on a quadratic and second-order elsewhere', () => {
    const Q = quadratic(1.5, 0.3, 0.2);
    const q = taylor2(Q, [0.4, -0.3]);
    close(q([0.7, 0.2]), Q.f(1.1, -0.1), 1e-12);
    const R = rosenbrock(5);
    const r = taylor2(R, [0.2, 0.5]);
    const err = (t: number) => Math.abs(r([t, t]) - R.f(0.2 + t, 0.5 + t));
    // The error is third order: halving the step cuts it by about 8.
    const ratio = err(1e-2) / err(5e-3);
    expect(ratio).toBeGreaterThan(7);
    expect(ratio).toBeLessThan(9);
  });

  it('the gradient changes by Hd to first order', () => {
    const p: [number, number] = [0.3, -0.6];
    const H = twoWells.hess(...p);
    const g0 = twoWells.grad(...p);
    const d: [number, number] = [1e-4, -2e-4];
    const g1 = twoWells.grad(p[0] + d[0], p[1] + d[1]);
    const Hd = symMul(H, d);
    close(g1[0] - g0[0], Hd[0], 1e-7);
    close(g1[1] - g0[1], Hd[1], 1e-7);
  });

  it('symSolve inverts and refuses a singular matrix', () => {
    const m: Sym2 = [2, 1, 3];
    const x = symSolve(m, [1, -1])!;
    const back = symMul(m, x);
    close(back[0], 1, 1e-12);
    close(back[1], -1, 1e-12);
    expect(symSolve([1, 1, 1], [1, 0])).toBeNull();
  });

  it('quadForm is vᵀMv', () => {
    close(quadForm([1, 2, 3], [1, 1]), 8, 1e-15);
  });
});

describe('shapes and critical points', () => {
  it('classifies by the signs of the eigenvalues', () => {
    expect(shapeOf([1, 0, 2])).toBe('bowl');
    expect(shapeOf([-1, 0, -2])).toBe('dome');
    expect(shapeOf([1, 0, -2])).toBe('saddle');
    expect(shapeOf([1, 0, 0])).toBe('trough');
    expect(shapeOf([-1, 0, 0])).toBe('ridge');
    expect(shapeOf([0, 0, 0])).toBe('flat');
  });

  it('finds all nine critical points of Himmelblau (SciPy fsolve)', () => {
    const list = criticalPoints(himmelblau(0.02), { x: [-5, 5], y: [-5, 5] });
    expect(list.length).toBe(9);
    const count = (s: string) => list.filter((c) => c.shape === s).length;
    expect(count('bowl')).toBe(4);
    expect(count('dome')).toBe(1);
    expect(count('saddle')).toBe(4);
    const refs: [number, number][] = [
      [3, 2],
      [-2.805118086952745, 3.131312518250573],
      [-3.7793102533777465, -3.2831859912861696],
      [3.5844283403304917, -1.8481265269644036],
      [-0.2708445906673476, -0.9230385564799815],
    ];
    for (const r of refs) {
      const hit = list.find((c) => Math.hypot(c.p[0] - r[0], c.p[1] - r[1]) < 1e-8);
      expect(hit).toBeDefined();
    }
  });

  it('Rosenbrock has one minimum, at (1, 1)', () => {
    const list = criticalPoints(rosenbrock(5), { x: [-2, 2], y: [-1, 3] });
    expect(list.length).toBe(1);
    close(list[0].p[0], 1, 1e-9);
    close(list[0].p[1], 1, 1e-9);
    expect(list[0].shape).toBe('bowl');
  });

  it('the monkey saddle and the quartic bowl both have H = 0 at the origin', () => {
    for (const F of [monkeySaddle, quarticBowl]) {
      const list = criticalPoints(F, { x: [-1.5, 1.5], y: [-1.5, 1.5] });
      expect(list.length).toBe(1);
      close(list[0].p[0], 0, 1e-5);
      close(list[0].p[1], 0, 1e-5);
      expect(list[0].shape).toBe('flat');
    }
  });

  it('two wells: two minima and the pass between them', () => {
    const list = criticalPoints(twoWells, { x: [-2.5, 2.5], y: [-2.5, 2.5] });
    const shapes = list.map((c) => c.shape).sort();
    expect(shapes).toEqual(['bowl', 'bowl', 'saddle']);
  });
});
