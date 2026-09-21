import { describe, expect, it } from 'vitest';
import { CURVE_PRESETS, curvePresetById } from '../calculus/curves';
import { FIELDS, fieldById } from '../calculus/fields';
import { reversed, runningIntegral, total } from '../calculus/walk';
import { signedRuns, unitTangent, workIntegrand } from './work';

const close = (a: number, b: number, eps = 1e-7) => expect(Math.abs(a - b)).toBeLessThan(eps);

const work = (fieldId: string, presetId: string, values?: Record<string, number>, back = false) => {
  const preset = curvePresetById(presetId);
  const base = preset.curve({ ...preset.defaults, ...values });
  const curve = back ? reversed(base) : base;
  return total(workIntegrand(fieldById(fieldId), curve), ...curve.range);
};

describe('work integral', () => {
  it('rotation (−y, x) round a counter-clockwise circle of radius R is 2πR²', () => {
    for (const R of [0.5, 1, 1.6, 2.3]) close(work('rotation', 'circle', { R }), 2 * Math.PI * R * R, 1e-9);
  });

  it('rotation round any counter-clockwise circle or ellipse is twice its area, wherever the centre', () => {
    close(work('rotation', 'circle', { cx: 0.7, cy: -1.1, R: 1.3 }), 2 * Math.PI * 1.3 ** 2, 1e-9);
    close(work('rotation', 'ellipse', { cx: -0.4, cy: 0.9, A: 2.1, B: 0.8 }), 2 * Math.PI * 2.1 * 0.8, 1e-9);
  });

  const closed = CURVE_PRESETS.filter((p) => p.closed);
  for (const field of FIELDS.filter((f) => f.conservative)) {
    for (const preset of closed) {
      it(`${field.id} is conservative: work round the closed ${preset.id} is 0`, () => {
        close(work(field.id, preset.id), 0, 1e-9);
        close(work(field.id, preset.id, { cx: 0.8, cy: -0.5 }), 0, 1e-9);
      });
    }
  }

  it('uniform (1, 0) along a segment is Δx', () => {
    const v = { x0: -1.7, y0: 0.4, x1: 2.2, y1: -1.3 };
    close(work('uniform', 'segment', v), v.x1 - v.x0, 1e-12);
  });

  it('a conservative field gives the same work along a segment and a Bézier with the same ends', () => {
    const ends = { x0: -2.6, y0: -1.4, x3: 2.6, y3: 1.2 };
    const segment = { x0: ends.x0, y0: ends.y0, x1: ends.x3, y1: ends.y3 };
    for (const id of ['uniform', 'fountain']) close(work(id, 'segment', segment), work(id, 'bezier', ends), 1e-9);
    // The fountain is the gradient of −e^{−2(x² + y²)}/4.
    const f = (x: number, y: number) => -Math.exp(-2 * (x * x + y * y)) / 4;
    close(work('fountain', 'bezier', ends), f(ends.x3, ends.y3) - f(ends.x0, ends.y0), 1e-9);
  });

  it('a non-conservative field gives different work along two routes with the same ends', () => {
    const ends = { x0: -2.6, y0: -1.4, x3: 2.6, y3: 1.2 };
    const segment = { x0: ends.x0, y0: ends.y0, x1: ends.x3, y1: ends.y3 };
    expect(Math.abs(work('rotation', 'segment', segment) - work('rotation', 'bezier', ends))).toBeGreaterThan(0.1);
  });

  for (const field of FIELDS) {
    for (const preset of CURVE_PRESETS) {
      it(`${field.id} on ${preset.id}: reversing the direction flips the sign`, () => {
        const W = work(field.id, preset.id);
        close(work(field.id, preset.id, undefined, true), -W, 1e-9);
      });

      it(`${field.id} on ${preset.id}: the running integral ends at the total`, () => {
        const c = preset.curve(preset.defaults);
        const g = workIntegrand(field, c);
        const run = runningIntegral(g, c.range[0], c.range[1], 400);
        close(run.cumulative[run.cumulative.length - 1], total(g, ...c.range), 1e-6);
      });
    }
  }
});

describe('unitTangent', () => {
  it('is r′ normalised', () => {
    const c = curvePresetById('circle').curve({ cx: 0, cy: 0, R: 2 });
    const [x, y] = unitTangent(c, 0);
    close(x, 0, 1e-12);
    close(y, 1, 1e-12);
  });

  it('is the limiting direction where the point stops, at a cycloid cusp', () => {
    const c = curvePresetById('cycloid').curve({ x0: 0, y0: 0, R: 1 });
    const [x0, y0] = unitTangent(c, 0);
    close(x0, 0, 1e-5);
    close(y0, 1, 1e-5);
    const [x1, y1] = unitTangent(c, 2 * Math.PI);
    close(x1, 0, 1e-5);
    close(y1, -1, 1e-5);
  });
});

describe('signedRuns', () => {
  it('splits where g changes sign, sharing the crossing point', () => {
    // Uniform field along a counter-clockwise unit circle: g = −sin t, negative on (0, π), positive on (π, 2π).
    const c = curvePresetById('circle').curve({ cx: 0, cy: 0, R: 1 });
    const g = workIntegrand(fieldById('uniform'), c);
    const runs = signedRuns(c, g, 0.1, 2 * Math.PI - 0.1, 50);
    expect(runs.map((r) => r.sign)).toEqual([-1, 1]);
    const a = runs[0];
    const b = runs[1];
    expect(a.xs[a.xs.length - 1]).toBe(b.xs[0]);
    close(b.xs[0], -1, 1e-3);
    close(b.ys[0], 0, 1e-3);
  });

  it('marks a path the field meets at right angles as doing no work', () => {
    const c = curvePresetById('circle').curve({ cx: 0, cy: 0, R: 1 });
    const runs = signedRuns(c, workIntegrand(fieldById('fountain'), c), 0, 3, 30);
    expect(runs.map((r) => r.sign)).toEqual([0]);
    expect(runs[0].xs.length).toBe(31);
  });
});
