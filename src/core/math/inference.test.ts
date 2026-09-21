/**
 * Monte Carlo checks on what the standard errors actually claim.
 *
 * A standard error is a prediction about how much an estimate would move if
 * the data were drawn again. These tests draw it again, several hundred times,
 * and check the prediction — which is the only way to catch an estimator that
 * is self-consistent but wrong.
 *
 * The headline result is not the one the textbook funnel picture suggests.
 * Heteroscedasticity alone does not break the classical standard errors: what
 * breaks them is error variance that lines up with *leverage*. Noise
 * concentrated at the ends of the x range makes the classical numbers far too
 * small; noise concentrated in the middle makes them far too large.
 */

import { describe, expect, it } from 'vitest';
import { classicalCov, fitOLS, fitWLS, polynomialDesign, robustCov, weightedCov } from './regression';
import { sampleWithNoiseProfile } from './random';
import { mean, std } from './stats';

const N = 40;
const REPLICATES = 600;
const LO = -5;
const HI = 5;
const TRUE_INTERCEPT = 1;
const TRUE_SLOPE = 2;

interface Replication {
  /** Spread of the estimate across replications — the thing a standard error predicts. */
  empiricalSd: number;
  meanClassical: number;
  meanRobust: number;
  meanSlope: number;
  /** Same, for the oracle-weighted fit. */
  weightedSd: number;
  meanWeighted: number;
}

function replicate(sigma: (x: number) => number): Replication {
  const slopes: number[] = [];
  const weightedSlopes: number[] = [];
  const classical: number[] = [];
  const robust: number[] = [];
  const weighted: number[] = [];

  for (let r = 0; r < REPLICATES; r++) {
    const { xs, ys, sigmas } = sampleWithNoiseProfile(
      (x) => TRUE_INTERCEPT + TRUE_SLOPE * x,
      N,
      LO,
      HI,
      sigma,
      7000 + r,
    );
    const design = polynomialDesign(xs, 1);
    const ols = fitOLS(design, ys);
    const weights = sigmas.map((s) => 1 / (s * s));
    const wls = fitWLS(design, ys, weights);

    slopes.push(ols.coefficients[1]);
    weightedSlopes.push(wls.coefficients[1]);
    classical.push(classicalCov(design, ols).se[1]);
    robust.push(robustCov(design, ols).se[1]);
    weighted.push(weightedCov(design, wls, weights).se[1]);
  }

  return {
    empiricalSd: std(slopes),
    meanClassical: mean(classical),
    meanRobust: mean(robust),
    meanSlope: mean(slopes),
    weightedSd: std(weightedSlopes),
    meanWeighted: mean(weighted),
  };
}

// σ(x) shapes. `edges` and `middle` are the ones that make variance line up
// with leverage, in opposite directions.
const CONSTANT = () => 2;
const FUNNEL = (x: number) => 0.2 + 0.5 * (x - LO);
const EDGES = (x: number) => 0.15 + 0.12 * x * x;
const MIDDLE = (x: number) => (Math.abs(x) < 1.5 ? 6 : 0.3);
const GROUPED = (x: number) => (x < 0 ? 0.3 : 5);

describe('with constant variance, every estimator agrees', () => {
  const r = replicate(CONSTANT);

  it('has both standard errors matching the observed spread', () => {
    expect(r.meanClassical / r.empiricalSd).toBeGreaterThan(0.9);
    expect(r.meanClassical / r.empiricalSd).toBeLessThan(1.1);
    expect(r.meanRobust / r.empiricalSd).toBeGreaterThan(0.9);
    expect(r.meanRobust / r.empiricalSd).toBeLessThan(1.1);
  });

  it('gains nothing from weighting, since the weights are all equal', () => {
    expect(Math.abs(r.weightedSd / r.empiricalSd - 1)).toBeLessThan(1e-9);
  });
});

describe('with noise concentrated at the ends of the range', () => {
  const r = replicate(EDGES);

  it('makes the classical standard error far too small', () => {
    // High variance sits on the high-leverage points, so the slope really does
    // move more than the pooled residual variance suggests.
    expect(r.meanClassical / r.empiricalSd).toBeLessThan(0.8);
  });

  it('leaves the robust standard error close to the truth', () => {
    expect(r.meanRobust / r.empiricalSd).toBeGreaterThan(0.85);
    expect(r.meanRobust / r.empiricalSd).toBeLessThan(1.15);
  });

  it('reports a robust standard error clearly larger than the classical one', () => {
    expect(r.meanRobust / r.meanClassical).toBeGreaterThan(1.25);
  });
});

describe('with noise concentrated in the middle of the range', () => {
  const r = replicate(MIDDLE);

  it('makes the classical standard error far too large', () => {
    // The opposite failure, and the one nobody expects: the noisy points carry
    // almost no leverage, so the slope is pinned down much better than the
    // pooled residual variance admits.
    expect(r.meanClassical / r.empiricalSd).toBeGreaterThan(2);
  });

  it('still leaves the robust standard error close to the truth', () => {
    expect(r.meanRobust / r.empiricalSd).toBeGreaterThan(0.85);
    expect(r.meanRobust / r.empiricalSd).toBeLessThan(1.35);
  });
});

describe('the textbook funnel is a weak case for robust standard errors', () => {
  const r = replicate(FUNNEL);

  it('bends the classical standard error only slightly', () => {
    // Worth pinning down: the picture everyone draws for heteroscedasticity is
    // not where the classical standard errors fail hardest, because rising
    // variance helps at one high-leverage end and hurts at the other.
    const ratio = r.meanClassical / r.empiricalSd;
    expect(ratio).toBeGreaterThan(0.82);
    expect(ratio).toBeLessThan(0.98);
  });

  it('is still where weighting pays off most visibly', () => {
    expect(r.weightedSd).toBeLessThan(r.empiricalSd * 0.85);
  });
});

describe('Gauss-Markov: the oracle weights give the smaller spread', () => {
  for (const [label, sigma] of [
    ['funnel', FUNNEL],
    ['edges', EDGES],
    ['middle', MIDDLE],
    ['grouped', GROUPED],
  ] as const) {
    it(`beats ordinary least squares under ${label}`, () => {
      const r = replicate(sigma);
      expect(r.weightedSd).toBeLessThan(r.empiricalSd);
      // And the weighted standard error correctly describes that smaller spread.
      expect(r.meanWeighted / r.weightedSd).toBeGreaterThan(0.85);
      expect(r.meanWeighted / r.weightedSd).toBeLessThan(1.15);
    });
  }
});

describe('both fits stay unbiased however the variance behaves', () => {
  it('centres on the true slope under every profile', () => {
    for (const sigma of [CONSTANT, FUNNEL, EDGES, MIDDLE, GROUPED]) {
      const r = replicate(sigma);
      // Unbiasedness is what survives heteroscedasticity; only the precision
      // and the reported uncertainty are damaged.
      const standardError = r.empiricalSd / Math.sqrt(REPLICATES);
      expect(Math.abs(r.meanSlope - TRUE_SLOPE)).toBeLessThan(4 * standardError);
    }
  });
});
