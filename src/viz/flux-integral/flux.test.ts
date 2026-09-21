import { describe, expect, it } from 'vitest';
import { CURVE_PRESETS, curvePresetById } from '../calculus/curves';
import { fieldById, FIELDS } from '../calculus/fields';
import { reversed, total } from '../calculus/walk';
import { fluxIntegrand, rightNormal, signRuns } from './flux';

const close = (a: number, b: number, eps = 1e-8) => expect(Math.abs(a - b)).toBeLessThan(eps);

const flux = (field: Parameters<typeof fluxIntegrand>[0], curve: Parameters<typeof fluxIntegrand>[1]) =>
  total(fluxIntegrand(field, curve), ...curve.range);

const segment = (x0: number, y0: number, x1: number, y1: number) =>
  curvePresetById('segment').curve({ x0, y0, x1, y1 });
const circle = (cx: number, cy: number, R: number) => curvePresetById('circle').curve({ cx, cy, R });

describe('rightNormal', () => {
  it('is (y′, −x′)/|r′|: going up, it points in +x', () => {
    const [nx, ny] = rightNormal(segment(0, 0, 0, 3), 0.5);
    close(nx, 1);
    close(ny, 0);
  });

  it('points out of a counter-clockwise circle', () => {
    const c = circle(0.3, -0.2, 1.4);
    for (const t of [0, 1, 2.5, 4, 6]) {
      const [x, y] = c.r(t);
      const [nx, ny] = rightNormal(c, t);
      close(nx, (x - 0.3) / 1.4);
      close(ny, (y + 0.2) / 1.4);
    }
  });

  it('exists at the cycloid cusps, where r′ = 0: the limit of the normal', () => {
    const c = curvePresetById('cycloid').curve({ x0: 0, y0: 0, R: 1 });
    // Leaving t = 0 the point heads straight up, so n points in +x; arriving at t = 2π it heads down, n points in −x.
    const [ax, ay] = rightNormal(c, 0);
    close(ax, 1, 1e-5);
    close(ay, 0, 1e-5);
    const [bx, by] = rightNormal(c, 2 * Math.PI);
    close(bx, -1, 1e-5);
    close(by, 0, 1e-5);
  });
});

describe('flux', () => {
  const uniform = fieldById('uniform');

  for (const preset of CURVE_PRESETS.filter((p) => p.closed)) {
    it(`uniform field across the closed ${preset.id} is 0`, () => {
      close(flux(uniform, preset.curve(preset.defaults)), 0);
    });
  }

  it('rotation (−y, x) across a circle is 0, even off centre', () => {
    const rotation = fieldById('rotation');
    close(flux(rotation, circle(0, 0, 1.6)), 0);
    close(flux(rotation, circle(0.7, -0.4, 1.2)), 0);
  });

  it('radial (x, y) across a counter-clockwise circle of radius R is 2πR²', () => {
    const radial = { F: (x: number, y: number): [number, number] => [x, y] };
    for (const R of [0.5, 1, 1.6]) close(flux(radial, circle(0, 0, R)), 2 * Math.PI * R * R);
  });

  it('fountain across a circle about the origin is 2πR²e^{−2R²} > 0', () => {
    const R = 0.8;
    const phi = flux(fieldById('fountain'), circle(0, 0, R));
    close(phi, 2 * Math.PI * R * R * Math.exp(-2 * R * R));
    expect(phi).toBeGreaterThan(0);
  });

  it('uniform (1, 0) across the segment from (0, 0) up to (0, 1) is +1', () => {
    close(flux(uniform, segment(0, 0, 0, 1)), 1);
  });

  it('uniform (1, 0) across any open curve is y(b) − y(a)', () => {
    for (const preset of CURVE_PRESETS) {
      const c = preset.curve(preset.defaults);
      close(flux(uniform, c), c.r(c.range[1])[1] - c.r(c.range[0])[1], 1e-7);
    }
  });

  for (const field of FIELDS) {
    it(`reversing the direction flips the sign (${field.id})`, () => {
      for (const preset of CURVE_PRESETS) {
        const c = preset.curve(preset.defaults);
        close(flux(field, reversed(c)), -flux(field, c), 1e-7);
      }
    });
  }
});

describe('signRuns', () => {
  it('cuts the uniform field on a circle at the top and bottom', () => {
    const c = circle(0, 0, 1);
    const runs = signRuns(c, fluxIntegrand(fieldById('uniform'), c), 0, 2 * Math.PI, 401, 1e-12);
    expect(runs.map((r) => r.sign)).toEqual([1, -1, 1]);
    close(runs[0].xs[runs[0].xs.length - 1], 0, 1e-6);
    close(runs[0].ys[runs[0].ys.length - 1], 1, 1e-6);
  });
});
