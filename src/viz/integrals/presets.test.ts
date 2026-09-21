import { describe, expect, it } from 'vitest';
import { FIELDS, INTEGRANDS, fieldById, integrandById } from './presets';

const close = (a: number, b: number, eps = 1e-7) => expect(Math.abs(a - b)).toBeLessThan(eps);

/** Points spread over the square the module draws, avoiding any symmetry axis. */
const PROBES: [number, number][] = [
  [0.37, -0.52],
  [-0.81, 0.13],
  [0.05, 0.94],
  [-0.6, -0.66],
  [0.9, 0.45],
];

const H = 1e-5;

describe('field derivatives', () => {
  for (const field of FIELDS) {
    it(`${field.id}: closed-form divergence and curl match central differences`, () => {
      for (const [x, y] of PROBES) {
        const P = (a: number, b: number) => field.F(a, b)[0];
        const Q = (a: number, b: number) => field.F(a, b)[1];
        const Px = (P(x + H, y) - P(x - H, y)) / (2 * H);
        const Py = (P(x, y + H) - P(x, y - H)) / (2 * H);
        const Qx = (Q(x + H, y) - Q(x - H, y)) / (2 * H);
        const Qy = (Q(x, y + H) - Q(x, y - H)) / (2 * H);
        close(field.div(x, y), Px + Qy);
        close(field.curl(x, y), Qx - Py);
      }
    });

    it(`${field.id}: is marked conservative exactly when its curl vanishes`, () => {
      const curlFree = PROBES.every(([x, y]) => Math.abs(field.curl(x, y)) < 1e-12);
      expect(field.conservative).toBe(curlFree);
    });
  }

  it('whirlpool curl changes sign at radius 1/√2, inside the unit disc', () => {
    const whirlpool = fieldById('whirlpool');
    expect(whirlpool.curl(0.5, 0)).toBeGreaterThan(0);
    expect(whirlpool.curl(0.9, 0)).toBeLessThan(0);
    close(whirlpool.curl(Math.SQRT1_2, 0), 0, 1e-12);
  });
});

describe('lookups', () => {
  it('fall back to the first entry for an unknown id, so a stale URL still renders', () => {
    expect(integrandById('nope')).toBe(INTEGRANDS[0]);
    expect(fieldById('nope')).toBe(FIELDS[0]);
  });
});
