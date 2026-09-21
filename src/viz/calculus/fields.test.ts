import { describe, expect, it } from 'vitest';
import { FIELDS, fieldById } from './fields';

const close = (a: number, b: number, eps = 1e-7) => expect(Math.abs(a - b)).toBeLessThan(eps);

/** Points spread over the drawn square, avoiding any symmetry axis. */
const PROBES: [number, number][] = [
  [0.37, -0.52],
  [-0.81, 0.13],
  [0.05, 0.94],
  [-0.6, -0.66],
  [0.9, 0.45],
  [1.7, -1.2],
  [-1.4, 1.9],
];

const H = 1e-5;

describe('field derivatives', () => {
  for (const field of FIELDS) {
    it(`${field.id}: closed-form divergence and curl match central differences of F`, () => {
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

  it('ids are unique', () => {
    expect(new Set(FIELDS.map((f) => f.id)).size).toBe(FIELDS.length);
  });

  it('an unknown id falls back to the first field', () => {
    expect(fieldById('nope')).toBe(FIELDS[0]);
  });
});
