import { describe, expect, it } from 'vitest';
import { CURVE_PRESETS, curvePresetById } from './curves';
import { progressAt, reparametrise, reversed, runningIntegral, speed, tAt, total } from './walk';

const close = (a: number, b: number, eps = 1e-7) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe('runningIntegral', () => {
  it('ends at the adaptive total', () => {
    const g = (t: number) => Math.exp(Math.sin(3 * t)) - 0.8;
    const run = runningIntegral(g, -1, 2.5, 400);
    expect(run.ts.length).toBe(401);
    expect(run.ts[400]).toBe(2.5);
    expect(run.cumulative[0]).toBe(0);
    close(run.cumulative[400], total(g, -1, 2.5), 1e-7);
  });

  it('is exact for a cubic at every sample', () => {
    const g = (t: number) => t * t * t - 2 * t + 1;
    const G = (t: number) => t ** 4 / 4 - t * t + t;
    const run = runningIntegral(g, 0, 2, 10);
    run.ts.forEach((t, i) => close(run.cumulative[i], G(t) - G(0), 1e-12));
  });

  for (const preset of CURVE_PRESETS) {
    it(`${preset.id}: running arc length ends at the total`, () => {
      const c = preset.curve(preset.defaults);
      const run = runningIntegral(speed(c), c.range[0], c.range[1], 400);
      close(run.cumulative[run.cumulative.length - 1], total(speed(c), ...c.range), 1e-6);
    });
  }
});

describe('reparametrise and reversed', () => {
  for (const preset of CURVE_PRESETS) {
    const c = preset.curve(preset.defaults);
    const L = total(speed(c), ...c.range);

    for (const kind of ['slow-start', 'slow-ends'] as const) {
      it(`${preset.id}, ${kind}: same path, same ends, same length, different speed`, () => {
        const q = reparametrise(c, kind);
        expect(q.range).toEqual(c.range);
        close(total(speed(q), ...q.range), L, 1e-8);
        for (const t of q.range) {
          const [x, y] = q.r(t);
          const [x0, y0] = c.r(t);
          close(x, x0, 1e-12);
          close(y, y0, 1e-12);
        }
        const mid = tAt(c.range, 0.3);
        expect(Math.abs(speed(q)(mid) - speed(c)(mid))).toBeGreaterThan(1e-3);
      });

      it(`${preset.id}, ${kind}: derivatives match central differences`, () => {
        const q = reparametrise(c, kind);
        const H = 1e-5;
        for (const f of [0.2, 0.5, 0.8]) {
          const t = tAt(q.range, f);
          const [xp, yp] = q.r(t + H);
          const [xm, ym] = q.r(t - H);
          close(q.dr(t)[0], (xp - xm) / (2 * H), 1e-5);
          close(q.dr(t)[1], (yp - ym) / (2 * H), 1e-5);
          const [dxp, dyp] = q.dr(t + H);
          const [dxm, dym] = q.dr(t - H);
          close(q.ddr(t)[0], (dxp - dxm) / (2 * H), 1e-4);
          close(q.ddr(t)[1], (dyp - dym) / (2 * H), 1e-4);
        }
      });
    }

    it(`${preset.id}: reversed has the same length and swapped ends`, () => {
      const q = reversed(c);
      close(total(speed(q), ...q.range), L, 1e-8);
      const [a, b] = c.range;
      expect(q.r(a)).toEqual(c.r(b));
      expect(q.r(b)).toEqual(c.r(a));
      const t = tAt(c.range, 0.37);
      close(q.dr(t)[0], -c.dr(a + b - t)[0], 1e-12);
    });
  }

  it('progressAt inverts tAt', () => {
    const range = curvePresetById('parabola').range;
    close(progressAt(range, tAt(range, 0.62)), 0.62, 1e-15);
  });
});
