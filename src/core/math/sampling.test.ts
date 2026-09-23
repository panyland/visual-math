/**
 * Monte Carlo checks on the sampling distributions the module draws.
 *
 * A closed-form standard error is a prediction about how far an estimate moves
 * when the data are drawn again. These tests draw them again, a few thousand
 * times, and check the prediction — the only way to catch a formula that is
 * self-consistent and wrong.
 *
 * Two claims here are about failure rather than success, and they matter more
 * than the rest: the Cauchy's sample mean does not tighten with n at all, and
 * the sample maximum never goes normal. They are what stops the module from
 * teaching "averaging always gives a bell".
 */

import { describe, expect, it } from 'vitest';
import {
  POPULATIONS,
  STATISTICS,
  drawSample,
  incompleteBeta,
  normalPdf,
  populationById,
  replicate,
  statisticById,
  studentCdf,
  studentQuantile,
} from './sampling';
import { mean, quantile, std } from './stats';

const SEED = 20260923;

/** The estimates from `count` repetitions of the experiment. */
function estimates(popId: string, statId: string, n: number, count: number, seed = SEED): number[] {
  const pop = populationById(popId);
  const stat = statisticById(statId);
  const out: number[] = [];
  for (let k = 0; k < count; k++) out.push(replicate(pop, n, stat, seed, k).value);
  return out;
}

/** Spread that survives infinite variance: the interquartile range. */
function iqr(xs: readonly number[]): number {
  return quantile(xs, 0.75) - quantile(xs, 0.25);
}

function skewOf(xs: readonly number[]): number {
  const m = mean(xs);
  const s = std(xs);
  return mean(xs.map((x) => ((x - m) / s) ** 3));
}

describe('populations', () => {
  it('draw with the mean and standard deviation they claim', () => {
    for (const pop of POPULATIONS) {
      if (pop.mean === undefined || pop.sd === undefined) continue;
      const xs = drawSample(pop, 60000, SEED, 1);
      expect(Math.abs(mean(xs) - pop.mean)).toBeLessThan(0.03);
      expect(Math.abs(std(xs) - pop.sd)).toBeLessThan(0.03);
    }
  });

  it('draw with the median they claim', () => {
    for (const pop of POPULATIONS) {
      const xs = drawSample(pop, 60000, SEED, 2);
      expect(Math.abs(quantile(xs, 0.5) - pop.median)).toBeLessThan(0.05);
    }
  });

  it('have densities that integrate to 1', () => {
    for (const pop of POPULATIONS) {
      // Wide enough for the Cauchy's tails to contribute what they are worth.
      const lo = -600;
      const hi = 600;
      const steps = 240000;
      const h = (hi - lo) / steps;
      let area = 0;
      for (let i = 0; i < steps; i++) area += 0.5 * h * (pop.pdf(lo + i * h) + pop.pdf(lo + (i + 1) * h));
      expect(area).toBeCloseTo(1, 2);
    }
  });

  it('are standardised, so every shape shares one axis', () => {
    const shapes = POPULATIONS.filter((p) => p.sd !== undefined);
    expect(shapes.length).toBe(4);
    for (const pop of shapes) {
      expect(pop.mean).toBe(0);
      expect(pop.sd).toBe(1);
    }
  });
});

describe('closed-form standard errors', () => {
  const REPLICATES = 3000;

  it('predict the spread of the sample mean, whatever the shape', () => {
    for (const pop of POPULATIONS) {
      const predicted = statisticById('mean').se(pop, 20);
      if (predicted === undefined) continue;
      const observed = std(estimates(pop.id, 'mean', 20, REPLICATES));
      expect(observed / predicted).toBeGreaterThan(0.9);
      expect(observed / predicted).toBeLessThan(1.1);
    }
  });

  it('predict the spread of the sample median, the Cauchy included', () => {
    for (const pop of POPULATIONS) {
      // The bimodal is the exception, and has a test of its own below.
      if (pop.id === 'bimodal') continue;
      const predicted = statisticById('median').se(pop, 40);
      if (predicted === undefined) continue;
      // The formula is asymptotic, so it is approached rather than hit.
      const observed = std(estimates(pop.id, 'median', 40, REPLICATES));
      expect(observed / predicted).toBeGreaterThan(0.8);
      expect(observed / predicted).toBeLessThan(1.25);
    }
  });

  it('reach the median formula slowly when the population is thin at its median', () => {
    // f(0) sits in the bimodal's valley, so 1/(2f(m)√n) is a large-n promise
    // the pile takes hundreds of draws to keep. The view labels it as one.
    const pop = populationById('bimodal');
    const stat = statisticById('median');
    const ratio = (n: number) => std(estimates(pop.id, 'median', n, REPLICATES)) / stat.se(pop, n)!;
    expect(stat.asymptotic).toBe(true);
    expect(ratio(40)).toBeLessThan(0.7);
    expect(ratio(1000)).toBeGreaterThan(0.82);
    expect(ratio(40)).toBeLessThan(ratio(1000));
  });

  it("predict the spread of the sample standard deviation from the population's fourth moment", () => {
    for (const pop of POPULATIONS) {
      const predicted = statisticById('sd').se(pop, 60);
      if (predicted === undefined) continue;
      const observed = std(estimates(pop.id, 'sd', 60, REPLICATES));
      expect(observed / predicted).toBeGreaterThan(0.8);
      expect(observed / predicted).toBeLessThan(1.25);
    }
  });

  it('give the normal median the textbook 1.253/√n', () => {
    expect(statisticById('median').se(populationById('normal'), 100)).toBeCloseTo(1.2533 / 10, 3);
  });
});

describe('the central limit theorem, and where it fails', () => {
  it('tightens the mean by √n for a population with finite variance', () => {
    const small = std(estimates('exponential', 'mean', 5, 3000));
    const large = std(estimates('exponential', 'mean', 80, 3000));
    // 16× the data should halve the spread twice over.
    expect(small / large).toBeGreaterThan(3.2);
    expect(small / large).toBeLessThan(4.8);
  });

  it('pulls a skewed population toward symmetry as n grows', () => {
    const small = Math.abs(skewOf(estimates('exponential', 'mean', 4, 4000)));
    const large = Math.abs(skewOf(estimates('exponential', 'mean', 100, 4000)));
    expect(small).toBeGreaterThan(0.6);
    expect(large).toBeLessThan(small / 2);
  });

  it('does nothing at all for the Cauchy: its mean is no better than one draw', () => {
    const one = iqr(estimates('cauchy', 'mean', 1, 4000));
    const many = iqr(estimates('cauchy', 'mean', 100, 4000));
    expect(many / one).toBeGreaterThan(0.6);
    expect(many / one).toBeLessThan(1.6);
  });

  it("but the Cauchy's median tightens by √n like anything else", () => {
    const small = iqr(estimates('cauchy', 'median', 9, 3000));
    const large = iqr(estimates('cauchy', 'median', 81, 3000));
    expect(small / large).toBeGreaterThan(2.3);
    expect(small / large).toBeLessThan(3.9);
  });

  it('does not apply to the maximum, which stays skewed and drifts right', () => {
    const small = estimates('normal', 'max', 10, 3000);
    const large = estimates('normal', 'max', 200, 3000);
    expect(mean(large)).toBeGreaterThan(mean(small));
    expect(skewOf(large)).toBeGreaterThan(0.4);
  });
});

describe('confidence intervals', () => {
  it('cover the true mean 95% of the time for a normal population', () => {
    const pop = populationById('normal');
    const stat = statisticById('mean');
    let covered = 0;
    const count = 4000;
    for (let k = 0; k < count; k++) {
      const r = replicate(pop, 12, stat, SEED, k);
      if (r.lo <= 0 && 0 <= r.hi) covered++;
    }
    expect(covered / count).toBeGreaterThan(0.93);
    expect(covered / count).toBeLessThan(0.97);
  });

  it('under-cover for a skewed population at small n, which is why they are drawn', () => {
    const pop = populationById('exponential');
    const stat = statisticById('mean');
    let covered = 0;
    const count = 4000;
    for (let k = 0; k < count; k++) {
      const r = replicate(pop, 5, stat, SEED, k);
      if (r.lo <= 0 && 0 <= r.hi) covered++;
    }
    expect(covered / count).toBeLessThan(0.93);
  });

  it('are only offered for the mean', () => {
    const pop = populationById('normal');
    for (const stat of STATISTICS) {
      const r = replicate(pop, 10, stat, SEED, 3);
      if (stat.id === 'mean') expect(Number.isFinite(r.lo)).toBe(true);
      else expect(Number.isNaN(r.lo)).toBe(true);
    }
  });
});

describe('replicates', () => {
  const pop = populationById('bimodal');
  const stat = statisticById('mean');

  it('depend only on their arguments, so a pile can be extended one at a time', () => {
    const wholeRun = Array.from({ length: 50 }, (_, k) => replicate(pop, 8, stat, SEED, k).value);
    const first = Array.from({ length: 25 }, (_, k) => replicate(pop, 8, stat, SEED, k).value);
    const rest = Array.from({ length: 25 }, (_, i) => replicate(pop, 8, stat, SEED, 25 + i).value);
    expect([...first, ...rest]).toEqual(wholeRun);
  });

  it('are independent of the pile next door, so a new seed is a new world', () => {
    const a = Array.from({ length: 400 }, (_, k) => replicate(pop, 8, stat, SEED, k).value);
    const b = Array.from({ length: 400 }, (_, k) => replicate(pop, 8, stat, SEED + 1, k).value);
    expect(a[0]).not.toBe(b[0]);
    const ma = mean(a);
    const mb = mean(b);
    const cov = mean(a.map((x, i) => (x - ma) * (b[i] - mb)));
    expect(Math.abs(cov / (std(a) * std(b)))).toBeLessThan(0.12);
  });
});

describe('the t distribution', () => {
  it('matches the table', () => {
    expect(studentQuantile(0.975, 1)).toBeCloseTo(12.7062, 3);
    expect(studentQuantile(0.975, 10)).toBeCloseTo(2.2281, 4);
    expect(studentQuantile(0.975, 30)).toBeCloseTo(2.0423, 4);
    expect(studentQuantile(0.95, 20)).toBeCloseTo(1.7247, 4);
  });

  it('approaches the normal as the degrees of freedom grow', () => {
    expect(studentQuantile(0.975, 1e6)).toBeCloseTo(1.96, 3);
  });

  it('is symmetric about zero', () => {
    expect(studentCdf(0, 7)).toBeCloseTo(0.5, 12);
    expect(studentCdf(-1.4, 7) + studentCdf(1.4, 7)).toBeCloseTo(1, 12);
  });

  it('rests on an incomplete beta that matches known values', () => {
    expect(incompleteBeta(0.5, 1, 1)).toBeCloseTo(0.5, 12);
    expect(incompleteBeta(0.5, 2, 3)).toBeCloseTo(0.6875, 10);
    expect(incompleteBeta(0.3, 5, 2)).toBeCloseTo(0.010935, 6);
  });
});

describe('normalPdf', () => {
  it('peaks at 1/√(2π) and integrates to 1', () => {
    expect(normalPdf(0)).toBeCloseTo(0.3989422804, 9);
    expect(normalPdf(1.5, 1.5, 2)).toBeCloseTo(0.3989422804 / 2, 9);
    let area = 0;
    const h = 0.001;
    for (let x = -12; x < 12; x += h) area += h * normalPdf(x + h / 2);
    expect(area).toBeCloseTo(1, 6);
  });
});
