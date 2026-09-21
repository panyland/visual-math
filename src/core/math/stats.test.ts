import { describe, expect, it } from 'vitest';
import { correlation, covariance, extent, mean, quantile, std, variance } from './stats';
import { arange, clamp, evalOnGrid, linspace, sampleFunction } from './grid';
import { makeRng, sampleWithNoise } from './random';

const DATA = [2, 4, 4, 4, 5, 5, 7, 9];
const close = (a: number, b: number, eps = 1e-12) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe('descriptive statistics against NumPy', () => {
  it('matches mean and both variance conventions', () => {
    close(mean(DATA), 5.0);
    close(variance(DATA), 4.571428571428571, 1e-12);
    close(variance(DATA, true), 4.0);
    close(std(DATA, true), 2.0);
  });

  it('matches linearly interpolated quantiles', () => {
    close(quantile(DATA, 0.25), 4.0);
    close(quantile(DATA, 0.75), 5.5);
    close(quantile(DATA, 0), 2);
    close(quantile(DATA, 1), 9);
  });

  it('matches numpy.corrcoef', () => {
    const xs = [0, 1, 2, 3, 4, 5, 6, 7];
    const ys = [1.2, 2.9, 3.1, 5.4, 4.8, 7.1, 8.3, 8.9];
    close(correlation(xs, ys), 0.9799278852228654, 1e-12);
  });
});

describe('statistics edge cases', () => {
  it('gives perfect correlation for an exact linear relation', () => {
    close(correlation([1, 2, 3, 4], [3, 5, 7, 9]), 1, 1e-12);
    close(correlation([1, 2, 3, 4], [9, 7, 5, 3]), -1, 1e-12);
  });

  it('reports NaN rather than a bogus number for a constant series', () => {
    expect(Number.isNaN(correlation([1, 1, 1], [1, 2, 3]))).toBe(true);
  });

  it('has zero covariance for a symmetric quadratic about its centre', () => {
    const xs = [-2, -1, 0, 1, 2];
    close(covariance(xs, xs.map((x) => x * x)), 0, 1e-12);
  });

  it('returns an inverted range for empty input rather than guessing', () => {
    const [lo, hi] = extent([]);
    expect(lo).toBe(Infinity);
    expect(hi).toBe(-Infinity);
  });
});

describe('grid helpers', () => {
  it('includes both endpoints exactly', () => {
    const xs = linspace(-3, 7, 11);
    expect(xs.length).toBe(11);
    close(xs[0], -3);
    close(xs[10], 7);
    close(xs[5], 2);
  });

  it('handles degenerate sizes', () => {
    expect(linspace(0, 1, 0)).toEqual([]);
    expect(linspace(4, 9, 1)).toEqual([4]);
  });

  it('excludes the upper bound in arange', () => {
    expect(arange(0, 1, 0.25)).toEqual([0, 0.25, 0.5, 0.75]);
  });

  it('samples a function on parallel arrays', () => {
    const { xs, ys } = sampleFunction((x) => x * x, 0, 2, 3);
    expect(xs).toEqual([0, 1, 2]);
    expect(ys).toEqual([0, 1, 4]);
  });

  it('lays out a grid row-major by y', () => {
    const { xs, ys, z } = evalOnGrid((x, y) => 10 * y + x, [0, 1], [0, 2], 2, 3);
    expect(xs).toEqual([0, 1]);
    expect(ys).toEqual([0, 1, 2]);
    expect(z).toEqual([
      [0, 1],
      [10, 11],
      [20, 21],
    ]);
  });

  it('clamps to the given bounds', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(clamp(0.5, 0, 1)).toBe(0.5);
  });
});

describe('seeded randomness', () => {
  it('repeats exactly for the same seed and differs for another', () => {
    const a = Array.from({ length: 5 }, () => makeRng(42).next());
    const b = Array.from({ length: 5 }, () => makeRng(42).next());
    expect(a).toEqual(b);
    expect(makeRng(43).next()).not.toEqual(makeRng(42).next());
  });

  it('stays within the unit interval', () => {
    const rng = makeRng(7);
    for (let i = 0; i < 2000; i++) {
      const v = rng.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('produces normals with roughly the requested mean and spread', () => {
    const rng = makeRng(1234);
    const xs = Array.from({ length: 20000 }, () => rng.normal(3, 2));
    expect(Math.abs(mean(xs) - 3)).toBeLessThan(0.05);
    expect(Math.abs(std(xs) - 2)).toBeLessThan(0.05);
  });

  it('samples a function on a deterministic grid with reproducible noise', () => {
    const f = (x: number) => 2 * x + 1;
    const a = sampleWithNoise(f, 20, 0, 5, 0.5, 99);
    const b = sampleWithNoise(f, 20, 0, 5, 0.5, 99);
    expect(a).toEqual(b);
    expect(a.xs[0]).toBe(0);
    expect(a.xs[19]).toBe(5);
    // With this much noise the points must not sit exactly on the line.
    expect(a.ys.some((y, i) => Math.abs(y - f(a.xs[i])) > 1e-6)).toBe(true);
  });
});
