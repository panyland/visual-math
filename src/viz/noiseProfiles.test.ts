import { describe, expect, it } from 'vitest';
import { noiseProfile, profileOptions, profiles, type ProfileName } from './noiseProfiles';
import { linspace } from '../core/math/grid';

const NAMES: ProfileName[] = ['constant', 'funnel', 'edges', 'middle', 'grouped'];
const close = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps);

/** Root-mean-square of σ over the range, which is what the scaling fixes. */
function rms(f: (x: number) => number, lo: number, hi: number): number {
  const grid = linspace(lo, hi, 4001);
  let s = 0;
  for (const x of grid) s += f(x) * f(x);
  return Math.sqrt(s / grid.length);
}

describe('noiseProfile', () => {
  it('gives every profile the same overall noise level', () => {
    // Without this, switching profile would silently change how noisy the data
    // is, and no comparison between two profiles would mean anything.
    for (const name of NAMES) {
      close(rms(noiseProfile(name, 2.5, -5, 5), -5, 5), 2.5, 0.01);
    }
  });

  it('scales linearly with the requested sigma', () => {
    for (const name of NAMES) {
      const single = noiseProfile(name, 1, 0, 10);
      const triple = noiseProfile(name, 3, 0, 10);
      for (const x of [0, 2.5, 5, 7.5, 10]) close(triple(x), 3 * single(x), 1e-9);
    }
  });

  it('holds the constant profile genuinely constant', () => {
    const f = noiseProfile('constant', 1.7, -3, 3);
    for (const x of [-3, -1, 0, 2, 3]) close(f(x), 1.7, 1e-9);
  });

  it('makes the funnel increase across the range', () => {
    const f = noiseProfile('funnel', 1, 0, 10);
    expect(f(0)).toBeLessThan(f(5));
    expect(f(5)).toBeLessThan(f(10));
  });

  it('makes the edges profile symmetric with its minimum at the centre', () => {
    const f = noiseProfile('edges', 1, -4, 4);
    close(f(-3), f(3), 1e-9);
    expect(f(0)).toBeLessThan(f(4));
    expect(f(0)).toBeLessThan(f(-4));
  });

  it('makes the middle profile the exact reverse', () => {
    const f = noiseProfile('middle', 1, -4, 4);
    close(f(-3), f(3), 1e-9);
    expect(f(0)).toBeGreaterThan(f(4));
  });

  it('splits the grouped profile into two levels', () => {
    const f = noiseProfile('grouped', 1, 0, 10);
    close(f(1), f(4), 1e-9);
    close(f(6), f(9), 1e-9);
    expect(f(6)).toBeGreaterThan(f(4));
  });

  it('never returns a negative or non-finite spread', () => {
    for (const name of NAMES) {
      const f = noiseProfile(name, 1.5, -5, 5);
      for (const x of linspace(-6, 6, 200)) {
        expect(Number.isFinite(f(x))).toBe(true);
        expect(f(x)).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('survives a zero-width range', () => {
    const f = noiseProfile('funnel', 1, 4, 4);
    expect(Number.isFinite(f(4))).toBe(true);
  });

  it('offers every profile to the control panel', () => {
    expect(profileOptions.map((o) => o.value).sort()).toEqual([...NAMES].sort());
    for (const p of profiles) expect(p.note.length).toBeGreaterThan(10);
  });
});
