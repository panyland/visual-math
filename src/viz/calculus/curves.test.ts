import { describe, expect, it } from 'vitest';
import {
  CURVE_PRESETS,
  curveParamDefaults,
  curvePresetById,
  nearestParameter,
  readCurveValues,
  writeCurveValues,
} from './curves';
import { speed, total } from './walk';

const close = (a: number, b: number, eps = 1e-7) => expect(Math.abs(a - b)).toBeLessThan(eps);

const H = 1e-5;

/** Interior sample points, avoiding the ends where a central difference would step outside [a, b]. */
const interior = (range: [number, number]) =>
  [0.07, 0.23, 0.41, 0.58, 0.77, 0.93].map((f) => range[0] + f * (range[1] - range[0]));

describe('curve derivatives', () => {
  for (const preset of CURVE_PRESETS) {
    it(`${preset.id}: r′ and r″ match central differences`, () => {
      const c = preset.curve(preset.defaults);
      for (const t of interior(c.range)) {
        const [xp, yp] = c.r(t + H);
        const [xm, ym] = c.r(t - H);
        const [dx, dy] = c.dr(t);
        close(dx, (xp - xm) / (2 * H), 1e-6);
        close(dy, (yp - ym) / (2 * H), 1e-6);
        const [dxp, dyp] = c.dr(t + H);
        const [dxm, dym] = c.dr(t - H);
        const [ddx, ddy] = c.ddr(t);
        close(ddx, (dxp - dxm) / (2 * H), 1e-5);
        close(ddy, (dyp - dym) / (2 * H), 1e-5);
      }
    });

    it(`${preset.id}: range and closed flag agree with the curve`, () => {
      const c = preset.curve(preset.defaults);
      expect(c.range).toEqual(preset.range);
      expect(c.closed).toBe(preset.closed);
      const [x0, y0] = c.r(c.range[0]);
      const [x1, y1] = c.r(c.range[1]);
      const gap = Math.hypot(x1 - x0, y1 - y0);
      if (preset.closed) close(gap, 0, 1e-12);
      else expect(gap).toBeGreaterThan(0.1);
    });
  }
});

describe('arc length', () => {
  const length = (id: string, values?: Record<string, number>) => {
    const p = curvePresetById(id);
    const c = p.curve({ ...p.defaults, ...values });
    return total(speed(c), c.range[0], c.range[1]);
  };

  it('circle: 2πR', () => {
    close(length('circle', { R: 1.6 }), 2 * Math.PI * 1.6, 1e-9);
    close(length('circle', { R: 0.37 }), 2 * Math.PI * 0.37, 1e-9);
  });

  it('cycloid arch: 8R', () => {
    close(length('cycloid', { R: 0.9 }), 8 * 0.9, 1e-9);
    close(length('cycloid', { R: 2.5 }), 8 * 2.5, 1e-9);
  });

  it('segment: |P₁ − P₀|', () => {
    close(length('segment', { x0: -2.4, y0: -1.2, x1: 2.2, y1: 1.4 }), Math.hypot(4.6, 2.6), 1e-10);
  });

  it('spiral: k/2 · (t√(1+t²) + asinh t) at t = 4π', () => {
    const T = 4 * Math.PI;
    close(length('spiral', { k: 0.17 }), (0.17 / 2) * (T * Math.sqrt(1 + T * T) + Math.asinh(T)), 1e-9);
  });

  it('parabola: closed form for (w t, h t²) on [−1, 1]', () => {
    // ∫₋₁¹ √(w² + 4h²t²) dt with u = 2ht/w.
    const w = 2.2;
    const h = 3;
    const u = (2 * h) / w;
    const expected = ((w * w) / (2 * h)) * (u * Math.sqrt(1 + u * u) + Math.asinh(u));
    close(length('parabola', { w, h }), expected, 1e-9);
  });
});

describe('handles', () => {
  for (const preset of CURVE_PRESETS) {
    it(`${preset.id}: dragging each handle to where it already is changes nothing`, () => {
      const probes = [preset.defaults, Object.fromEntries(Object.entries(preset.defaults).map(([k, v]) => [k, v * 0.8 + 0.3]))];
      for (const v of probes) {
        for (const h of preset.handles) {
          const back = h.drag(v, h.at(v));
          for (const key of Object.keys(v)) close(back[key], v[key], 1e-12);
        }
      }
    });

    it(`${preset.id}: a dragged handle lands on the drop point when nothing clamps it`, () => {
      for (const h of preset.handles) {
        const [x, y] = h.at(preset.defaults);
        const to: [number, number] = [x + 0.2, y + 0.2];
        const moved = h.at(h.drag(preset.defaults, to));
        // Handles that set one size ride a ray, so only the part along it follows.
        expect(Math.hypot(moved[0] - to[0], moved[1] - to[1])).toBeLessThan(0.2 * Math.SQRT2 + 1e-12);
      }
    });
  }
});

describe('params storage', () => {
  it('reads back what it writes, and defaults cover every preset', () => {
    const bag: Record<string, unknown> = curveParamDefaults();
    for (const p of CURVE_PRESETS) {
      expect(readCurveValues(p, bag)).toEqual(p.defaults);
      const changed = Object.fromEntries(Object.keys(p.defaults).map((k, i) => [k, i + 0.5]));
      Object.assign(bag, writeCurveValues(p, changed));
      expect(readCurveValues(p, bag)).toEqual(changed);
    }
  });
});

describe('nearestParameter', () => {
  it('finds the t of a point on the curve', () => {
    const p = curvePresetById('ellipse');
    const c = p.curve(p.defaults);
    const t = 2.1;
    close(nearestParameter(c, c.r(t)), t, 0.01);
  });

  it('stays on the branch it was on at a self-crossing', () => {
    const p = curvePresetById('figure-eight');
    const c = p.curve(p.defaults);
    // The centre is passed at t = π and at t = 0 (= 2π).
    close(nearestParameter(c, c.r(Math.PI), Math.PI - 0.1), Math.PI, 0.01);
    close(nearestParameter(c, c.r(Math.PI), 0.1), 0, 0.01);
  });
});
