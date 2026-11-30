import { describe, expect, it } from 'vitest';
import { quadratic, sym2Eigen } from '../../core/math/field2';
import { rate, run } from './methods';
import { LANDSCAPE_IDS, landscapeById, saddleValleys } from './presets';

const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps);
const opts = { alpha: 0.1, beta: 0.8, maxIter: 200, escape: 1e6 };

describe('the saddle landscape', () => {
  it('has exact derivatives', () => {
    const F = saddleValleys;
    const h = 1e-5;
    for (const [x, y] of [
      [0.3, -0.7],
      [1.2, 1.4],
    ]) {
      const g = F.grad(x, y);
      close(g[0], (F.f(x + h, y) - F.f(x - h, y)) / (2 * h), 1e-7);
      close(g[1], (F.f(x, y + h) - F.f(x, y - h)) / (2 * h), 1e-7);
      const H = F.hess(x, y);
      close(H[2], (F.grad(x, y + h)[1] - F.grad(x, y - h)[1]) / (2 * h), 1e-6);
      close(H[1], (F.grad(x + h, y)[1] - F.grad(x - h, y)[1]) / (2 * h), 1e-6);
    }
  });
});

describe('the saddle', () => {
  it('gradient descent rolls off it into a valley, slowly at first', () => {
    const r = run(saddleValleys, [1.5, 0.02], 'gd', { ...opts, alpha: 0.5, maxIter: 400 });
    const end = r.xs[r.xs.length - 1];
    close(end[0], 0, 1e-6);
    close(end[1], 1, 1e-6);
    // Near the saddle the escaping component only grows by 1 + α per step.
    close(r.xs[1][1] / r.xs[0][1], 1 + 0.5 * (1 - 0.02 ** 2), 1e-12);
  });
});

describe('gradient descent on a quadratic', () => {
  const lMax = 2;
  const F = quadratic(lMax, 0.3, 0.5);
  const x0: [number, number] = [1, 1];
  it('converges just below α = 2/λmax and diverges just above it', () => {
    const below = run(F, x0, 'gd', { ...opts, alpha: 1.98 / lMax, maxIter: 5000 });
    expect(below.status).toBe('converged');
    const above = run(F, x0, 'gd', { ...opts, alpha: 2.02 / lMax, maxIter: 5000 });
    expect(above.status).toBe('diverged');
  });

  it('shrinks each eigen-component by exactly 1 − αλ per step', () => {
    const alpha = 0.3;
    const e = sym2Eigen(F.hess(0, 0));
    const r = run(F, x0, 'gd', { ...opts, alpha, maxIter: 10 });
    const along = (x: [number, number], v: [number, number]) => x[0] * v[0] + x[1] * v[1];
    for (let k = 0; k < 10; k++) {
      close(along(r.xs[k + 1], e.v1), (1 - alpha * e.l1) * along(r.xs[k], e.v1), 1e-12);
      close(along(r.xs[k + 1], e.v2), (1 - alpha * e.l2) * along(r.xs[k], e.v2), 1e-12);
    }
  });
});

describe('momentum', () => {
  it('matches the closed-form two-term recursion on each eigen-direction', () => {
    // With v₀ = 0: c_{k+1} = (1 + β − αλ)c_k − βc_{k−1}, and c₋₁ = c₀.
    const F = quadratic(1.5, 0.1, 0);
    const alpha = 0.4;
    const beta = 0.7;
    const r = run(F, [1, 1], 'momentum', { ...opts, alpha, beta, maxIter: 25 });
    for (const [i, l] of [
      [0, 1.5],
      [1, 0.1],
    ] as const) {
      let prev = 1;
      let cur = 1;
      for (let k = 0; k < 25; k++) {
        const next = (1 + beta - alpha * l) * cur - beta * prev;
        prev = cur;
        cur = next;
        close(r.xs[k + 1][i], cur, 1e-12);
      }
    }
  });
});

describe('landscapes', () => {
  it('every preset knows its global minimum and its curvature scale', () => {
    for (const id of LANDSCAPE_IDS) {
      const L = landscapeById(id, 20);
      const g = L.field.grad(...L.xStar);
      expect(Math.hypot(g[0], g[1])).toBeLessThan(1e-9);
      expect(sym2Eigen(L.hStar).l2).toBeGreaterThan(0);
      expect(L.lMax).toBeGreaterThan(0);
    }
    close(landscapeById('bowl', 20).lMax, 1, 1e-12);
    close(landscapeById('saddle', 1).fStar, -0.25, 1e-15);
  });
});

describe('rate', () => {
  it('predicts the measured shrink per step on a quadratic', () => {
    const l = 0.1;
    const F = quadratic(1, l, 0);
    for (const [m, beta] of [
      ['gd', 0],
      ['momentum', 0.5],
      ['momentum', 0.9],
    ] as const) {
      const alpha = 1.5;
      const r = run(F, [0, 1e6], m, { ...opts, alpha, beta, maxIter: 400, escape: 1e12 });
      // Momentum spirals, so compare the envelope over a window longer than one turn.
      const env = (k: number) => Math.max(...r.xs.slice(k - 30, k + 1).map((x) => Math.abs(x[1])));
      const a = 40;
      const b = Math.min(r.xs.length - 1, 240);
      const measured = Math.pow(env(b) / env(a), 1 / (b - a));
      close(measured, rate(m, alpha, beta, l), 2e-2);
    }
  });
});
