import { describe, expect, it } from 'vitest';
import { PROBLEMS, best, extrema, problemById, trailState } from './geometry';

const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe('every problem', () => {
  for (const p of PROBLEMS) {
    describe(p.id, () => {
      const [s0, s1] = p.trail.range;
      const ss = Array.from({ length: 41 }, (_, i) => s0 + ((s1 - s0) * (i + 0.5)) / 41);

      it('keeps the trail on g = 0 with a unit tangent', () => {
        for (const s of ss) {
          const [x, y] = p.trail.c(s);
          close(p.g.f(x, y), 0, 1e-12);
          const v = p.trail.d1(s);
          close(Math.hypot(v[0], v[1]), 1, 1e-12);
        }
      });

      it('matches finite differences of the profile for φ′ and φ″', () => {
        const phi = (s: number) => {
          const [x, y] = p.trail.c(s);
          return p.f.f(x, y);
        };
        const h = 1e-4;
        for (const s of ss) {
          const st = trailState(p, s);
          close(st.slope, (phi(s + h) - phi(s - h)) / (2 * h), 1e-6);
          close(st.curvature, (phi(s + h) - 2 * phi(s) + phi(s - h)) / (h * h), 1e-4);
        }
      });

      it('makes λ∇g exactly the part of ∇f square to the trail', () => {
        for (const s of ss) {
          const st = trailState(p, s);
          const tx = st.gradF[0] - st.lambda * st.gradG[0];
          const ty = st.gradF[1] - st.lambda * st.gradG[1];
          close(tx, st.slope * st.v[0], 1e-12);
          close(ty, st.slope * st.v[1], 1e-12);
        }
      });

      it('at each level point satisfies ∇f = λ∇g and φ″ = vᵀ(∇²f − λ∇²g)v', () => {
        const list = extrema(p);
        expect(list.length).toBeGreaterThan(0);
        for (const e of list) {
          const st = trailState(p, e.s);
          close(st.slope, 0, 1e-9);
          close(st.gradF[0], st.lambda * st.gradG[0], 1e-9);
          close(st.gradF[1], st.lambda * st.gradG[1], 1e-9);
          close(st.curvature, st.lagrangianBend, 1e-8);
        }
      });
    });
  }
});

describe('known answers', () => {
  it('road: the lowest point of x + y = 1.5 on (x² + 2y²)/2 is (1, 0.5) with λ = 1', () => {
    const p = problemById('road');
    const list = extrema(p);
    expect(list.map((e) => e.kind)).toEqual(['min']);
    const st = trailState(p, list[0].s);
    close(st.point[0], 1, 1e-9);
    close(st.point[1], 0.5, 1e-9);
    close(st.lambda, 1, 1e-9);
    close(st.trailBend, 0, 1e-15);
    close(st.curvature, 1.5, 1e-12);
  });

  it('plane and circle: max at (R, −R)/√2 with all curvature from the circle', () => {
    const p = problemById('plane-circle');
    const top = best(extrema(p), 'max')!;
    const st = trailState(p, top.s);
    const R = 1.5;
    close(st.point[0], R / Math.SQRT2, 1e-9);
    close(st.point[1], -R / Math.SQRT2, 1e-9);
    close(st.phi, R * Math.SQRT2, 1e-9);
    close(st.surfaceBend, 0, 1e-15);
    close(st.curvature, -Math.SQRT2 / R, 1e-9);
    close(st.lambda, 1 / (Math.SQRT2 * R), 1e-9);
  });

  it('bowl and off-centre circle: a peak on a convex bowl', () => {
    const p = problemById('bowl-ring');
    const list = extrema(p);
    expect(list.map((e) => e.kind).sort()).toEqual(['max', 'min']);
    const top = trailState(p, best(list, 'max')!.s);
    close(top.point[0], 1.8, 1e-9);
    close(top.point[1], 0, 1e-9);
    close(top.surfaceBend, 1, 1e-12);
    close(top.trailBend, -1.8, 1e-9);
    close(top.curvature, -0.8, 1e-9);
    const low = trailState(p, best(list, 'min')!.s);
    close(low.point[0], -0.2, 1e-9);
    close(low.curvature, 0.8, 1e-9);
  });

  it('saddle and circle: two tops on the x axis, two bottoms on the y axis', () => {
    const p = problemById('saddle-circle');
    const list = extrema(p);
    expect(list.length).toBe(4);
    for (const e of list) {
      const st = trailState(p, e.s);
      if (e.kind === 'max') close(st.point[1], 0, 1e-9);
      else close(st.point[0], 0, 1e-9);
      close(Math.abs(st.curvature), 2, 1e-8);
    }
  });
});
