import { describe, expect, it } from 'vitest';
import {
  evalPolynomial,
  fitOLS,
  fitPolynomial,
  fitRidge,
  linearDesign,
  polynomialDesign,
} from './regression';
import { correlation } from './stats';
import { dot, matVec, transpose } from './linalg';

// Reference values produced with NumPy 2.3.5 (numpy.linalg.lstsq) on the data below.
const XS = [0, 1, 2, 3, 4, 5, 6, 7];
const YS = [1.2, 2.9, 3.1, 5.4, 4.8, 7.1, 8.3, 8.9];

const LINEAR_COEFS = [1.3666666666666678, 1.098809523809524];
const LINEAR_RSS = 2.098690476190477;
const LINEAR_R2 = 0.960258660237357;
const CUBIC_COEFS = [
  1.3606060606060417, 1.1349206349206193, -0.016774891774890804, 0.0017676767676721994,
];
const CUBIC_RSS = 2.0962987012987035;
const RIDGE_CUBIC_L2_COEFS = [
  1.82389917337971, 0.33320547359986297, 0.24164133387569184, -0.020472874222492998,
];
const MULTI_COEFS = [0.3916666666666589, 1.325000000000001, 0.7250000000000001];

const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe('polynomialDesign', () => {
  it('builds ascending powers with a leading ones column', () => {
    expect(polynomialDesign([2, 3], 3)).toEqual([
      [1, 2, 4, 8],
      [1, 3, 9, 27],
    ]);
  });

  it('produces a single intercept column at degree zero', () => {
    expect(polynomialDesign([5, 6], 0)).toEqual([[1], [1]]);
  });
});

describe('fitPolynomial against NumPy', () => {
  it('matches the straight-line fit', () => {
    const fit = fitPolynomial(XS, YS, 1);
    LINEAR_COEFS.forEach((c, i) => close(fit.coefficients[i], c));
    close(fit.rss, LINEAR_RSS);
    close(fit.r2, LINEAR_R2);
  });

  it('matches the cubic fit', () => {
    const fit = fitPolynomial(XS, YS, 3);
    CUBIC_COEFS.forEach((c, i) => close(fit.coefficients[i], c, 1e-8));
    close(fit.rss, CUBIC_RSS, 1e-8);
  });

  it('matches ridge with an unpenalised intercept', () => {
    const fit = fitPolynomial(XS, YS, 3, 2.0);
    RIDGE_CUBIC_L2_COEFS.forEach((c, i) => close(fit.coefficients[i], c, 1e-8));
  });
});

describe('fitOLS on multiple predictors', () => {
  it('matches NumPy for two predictors plus an intercept', () => {
    const x1 = [1, 2, 3, 4, 5, 6];
    const x2 = [2, 1, 4, 3, 6, 5];
    const y = [3.1, 3.9, 7.2, 7.8, 11.5, 11.9];
    const fit = fitOLS(linearDesign([x1, x2]), y);
    MULTI_COEFS.forEach((c, i) => close(fit.coefficients[i], c, 1e-8));
  });
});

describe('least squares invariants', () => {
  it('leaves residuals orthogonal to every predictor', () => {
    const x = polynomialDesign(XS, 2);
    const fit = fitOLS(x, YS);
    for (const col of transpose(x)) close(dot(col, fit.residuals), 0, 1e-8);
  });

  it('reports R² equal to squared correlation for a straight-line fit', () => {
    const fit = fitPolynomial(XS, YS, 1);
    const r = correlation(XS, YS);
    close(fit.r2, r * r, 1e-10);
  });

  it('interpolates exactly when degree equals point count minus one', () => {
    const xs = [-2, -1, 0, 1, 2];
    const ys = [3, -1, 2, 4, 1];
    const fit = fitPolynomial(xs, ys, xs.length - 1);
    close(fit.rss, 0, 1e-14);
    xs.forEach((x, i) => close(evalPolynomial(fit.coefficients, x), ys[i], 1e-8));
  });

  it('never fits better than an ordinary fit of the same degree', () => {
    const ols = fitPolynomial(XS, YS, 3);
    const ridge = fitPolynomial(XS, YS, 3, 1.0);
    expect(ridge.rss).toBeGreaterThanOrEqual(ols.rss - 1e-12);
  });

  it('shrinks the slope monotonically as the ridge penalty grows', () => {
    const x = polynomialDesign(XS, 1);
    const slopes = [0.1, 1, 10, 100, 1000, 1e6].map((l) =>
      Math.abs(fitRidge(x, YS, l).coefficients[1]),
    );
    for (let i = 1; i < slopes.length; i++) {
      expect(slopes[i]).toBeLessThan(slopes[i - 1]);
    }
    // In the limit the slope is driven to zero and only the intercept survives.
    expect(slopes[slopes.length - 1]).toBeLessThan(1e-4);
  });

  it('leaves the intercept unpenalised at the mean of y when skipIntercept is set', () => {
    const x = polynomialDesign(XS, 1);
    const fit = fitRidge(x, YS, 1e9);
    const meanY = YS.reduce((a, b) => a + b, 0) / YS.length;
    close(fit.coefficients[0], meanY, 1e-4);
  });

  it('falls back to a flagged degenerate fit rather than throwing on a rank deficient design', () => {
    // Every x identical: any degree above zero has collinear columns.
    const fit = fitPolynomial([1, 1, 1, 1], [1, 2, 3, 4], 3);
    expect(fit.degenerate).toBe(true);
    expect(fit.coefficients.every((c) => c === 0)).toBe(true);
  });
});

describe('evalPolynomial', () => {
  it('evaluates in ascending power order', () => {
    // 2 + 3x - x²  at x = 4  is  2 + 12 - 16 = -2
    close(evalPolynomial([2, 3, -1], 4), -2);
  });

  it('agrees with the design matrix it was fitted through', () => {
    const fit = fitPolynomial(XS, YS, 4);
    const viaDesign = matVec(polynomialDesign(XS, 4), fit.coefficients);
    XS.forEach((x, i) => close(evalPolynomial(fit.coefficients, x), viaDesign[i], 1e-8));
  });
});
