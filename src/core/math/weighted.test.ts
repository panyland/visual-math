import { describe, expect, it } from 'vitest';
import {
  classicalCov,
  fitOLS,
  fitWLS,
  linearDesign,
  polynomialDesign,
  predictionSE,
  robustCov,
  weightedCov,
} from './regression';
import { gramInverse, invertUpperTriangular, householderQR, matMul } from './linalg';
import { mean } from './stats';

// Reference values from statsmodels 0.14.5 and NumPy 2.3.5 on the data below.
const XS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const YS = [1.2, 2.9, 3.1, 5.4, 4.8, 7.1, 8.3, 8.9, 11.4, 11.0];
const WS = [5.0, 4.0, 3.0, 2.5, 2.0, 1.5, 1.0, 0.7, 0.5, 0.3];

const OLS_COEFS = [1.2909090909090901, 1.1375757575757581];
const OLS_SE = [0.3880686088555264, 0.07269191059486643];
const OLS_COV = [0.15059724517906353, -0.02377851239669425, -0.02377851239669425, 0.005284113865932055];
const HC0_SE = [0.28303790788563205, 0.06011990875094223];
const HC1_SE = [0.31644600112079857, 0.06721610138409564];
const WLS_COEFS = [1.3326242585395804, 1.1237391837932533];
const WLS_SE = [0.27206586685738215, 0.08042424371756983];
const WLS_RSS_WEIGHTED = 5.676595729543696;
const WLS_R2_WEIGHTED = 0.9606366492132635;
const GRAM_INV = [0.3454545454545455, -0.05454545454545456, -0.05454545454545456, 0.012121212121212123];
const PRED_SE = { 0: 0.3880686088555264, 4.5: 0.20879161715437575, 9: 0.3880686088555264 };

// Three predictors, matching the shape the 3D plane module solves.
const P_X1 = [1, 2, 3, 4, 5, 6, 7, 8];
const P_X2 = [2, 1, 4, 3, 6, 5, 8, 7];
const P_Z = [3.1, 3.9, 7.2, 7.8, 11.5, 11.9, 15.4, 15.8];
const PLANE_COEFS = [0.46250000000000213, 1.2875, 0.737499999999998];
const PLANE_SE = [0.10359174677550335, 0.04723610906922802, 0.047236109069228024];
const PLANE_HC1_SE = [0.11154035144287273, 0.048386465049638894, 0.0462736426057002];

const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps);

const DESIGN = polynomialDesign(XS, 1);

describe('invertUpperTriangular', () => {
  it('produces a genuine inverse', () => {
    const r = [
      [2, 1, -1],
      [0, 3, 2],
      [0, 0, 4],
    ];
    const product = matMul(invertUpperTriangular(r), r);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) close(product[i][j], i === j ? 1 : 0);
    }
  });

  it('inverts the QR factor of a real design', () => {
    const { r } = householderQR(DESIGN, YS);
    const product = matMul(r, invertUpperTriangular(r));
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) close(product[i][j], i === j ? 1 : 0, 1e-10);
    }
  });

  it('refuses a singular matrix rather than returning infinities', () => {
    expect(() => invertUpperTriangular([[1, 2], [0, 0]])).toThrow(/singular/);
  });
});

describe('gramInverse', () => {
  it('matches numpy.linalg.inv of XᵀX', () => {
    const g = gramInverse(DESIGN);
    close(g[0][0], GRAM_INV[0], 1e-12);
    close(g[0][1], GRAM_INV[1], 1e-12);
    close(g[1][0], GRAM_INV[2], 1e-12);
    close(g[1][1], GRAM_INV[3], 1e-12);
  });

  it('is a true inverse of the Gram matrix', () => {
    const x = polynomialDesign(XS, 3);
    const g = gramInverse(x);
    // Form XᵀX explicitly here purely as a check; the implementation must not.
    const p = 4;
    const gram = Array.from({ length: p }, (_, i) =>
      Array.from({ length: p }, (_, j) => x.reduce((s, row) => s + row[i] * row[j], 0)),
    );
    const product = matMul(gram, g);
    for (let i = 0; i < p; i++) {
      for (let j = 0; j < p; j++) close(product[i][j], i === j ? 1 : 0, 1e-6);
    }
  });

  it('is symmetric', () => {
    const g = gramInverse(polynomialDesign(XS, 2));
    close(g[0][1], g[1][0], 1e-12);
    close(g[0][2], g[2][0], 1e-12);
  });
});

describe('fitWLS against statsmodels', () => {
  it('matches the WLS coefficients', () => {
    const fit = fitWLS(DESIGN, YS, WS);
    WLS_COEFS.forEach((c, i) => close(fit.coefficients[i], c, 1e-10));
  });

  it('matches the weighted residual sum of squares and R²', () => {
    const fit = fitWLS(DESIGN, YS, WS);
    close(fit.weightedRss!, WLS_RSS_WEIGHTED, 1e-9);
    close(fit.weightedR2!, WLS_R2_WEIGHTED, 1e-10);
  });

  it('matches the weighted standard errors', () => {
    const fit = fitWLS(DESIGN, YS, WS);
    const cov = weightedCov(DESIGN, fit, WS);
    WLS_SE.forEach((s, i) => close(cov.se[i], s, 1e-10));
    expect(cov.df).toBe(8);
  });

  it('reduces to ordinary least squares when the weights are equal', () => {
    const ols = fitOLS(DESIGN, YS);
    for (const w of [1, 0.5, 17]) {
      const wls = fitWLS(DESIGN, YS, new Array(XS.length).fill(w));
      ols.coefficients.forEach((c, i) => close(wls.coefficients[i], c, 1e-10));
      close(wls.rss, ols.rss, 1e-10);
    }
  });

  it('reports fitted values and residuals in data units, not scaled ones', () => {
    const fit = fitWLS(DESIGN, YS, WS);
    YS.forEach((y, i) => close(fit.residuals[i], y - fit.fitted[i], 1e-12));
    close(fit.fitted[0], fit.coefficients[0], 1e-12); // x = 0
  });

  it('actually minimises the weighted sum of squares', () => {
    const fit = fitWLS(DESIGN, YS, WS);
    const objective = (b: number[]) => {
      let s = 0;
      for (let i = 0; i < XS.length; i++) {
        const e = YS[i] - (b[0] + b[1] * XS[i]);
        s += WS[i] * e * e;
      }
      return s;
    };
    const best = objective(fit.coefficients);
    close(best, WLS_RSS_WEIGHTED, 1e-9);
    // Nudging either coefficient in either direction must make it worse.
    for (const k of [0, 1]) {
      for (const d of [-0.05, 0.05]) {
        const perturbed = fit.coefficients.slice();
        perturbed[k] += d;
        expect(objective(perturbed)).toBeGreaterThan(best);
      }
    }
  });

  it('survives zero and negative weights instead of throwing', () => {
    const bad = WS.slice();
    bad[0] = 0;
    bad[1] = -3;
    bad[2] = NaN;
    const fit = fitWLS(DESIGN, YS, bad);
    expect(fit.coefficients.every(Number.isFinite)).toBe(true);
    expect(fit.degenerate).toBe(false);
  });

  it('leaves the ordinary path free of weighted fields', () => {
    const ols = fitOLS(DESIGN, YS);
    expect(ols.weights).toBeUndefined();
    expect(ols.weightedRss).toBeUndefined();
  });
});

describe('classicalCov against statsmodels', () => {
  it('matches the OLS standard errors and covariance', () => {
    const fit = fitOLS(DESIGN, YS);
    OLS_COEFS.forEach((c, i) => close(fit.coefficients[i], c, 1e-10));
    const cov = classicalCov(DESIGN, fit);
    OLS_SE.forEach((s, i) => close(cov.se[i], s, 1e-10));
    close(cov.cov[0][0], OLS_COV[0], 1e-10);
    close(cov.cov[0][1], OLS_COV[1], 1e-10);
    close(cov.cov[1][1], OLS_COV[3], 1e-10);
    expect(cov.kind).toBe('classical');
    expect(cov.df).toBe(8);
  });

  it('matches on a three-column design', () => {
    const x = linearDesign([P_X1, P_X2]);
    const fit = fitOLS(x, P_Z);
    PLANE_COEFS.forEach((c, i) => close(fit.coefficients[i], c, 1e-9));
    classicalCov(x, fit).se.forEach((s, i) => close(s, PLANE_SE[i], 1e-9));
  });

  it('flags a design with no residual degrees of freedom', () => {
    const x = polynomialDesign([1, 2], 1);
    const cov = classicalCov(x, fitOLS(x, [3, 5]));
    expect(cov.degenerate).toBe(true);
    expect(cov.se.every(Number.isNaN)).toBe(true);
  });
});

describe('robustCov against statsmodels', () => {
  it('matches HC0 and HC1', () => {
    const fit = fitOLS(DESIGN, YS);
    robustCov(DESIGN, fit, 'HC0').se.forEach((s, i) => close(s, HC0_SE[i], 1e-10));
    robustCov(DESIGN, fit, 'HC1').se.forEach((s, i) => close(s, HC1_SE[i], 1e-10));
  });

  it('defaults to the small-sample corrected form', () => {
    const fit = fitOLS(DESIGN, YS);
    robustCov(DESIGN, fit).se.forEach((s, i) => close(s, HC1_SE[i], 1e-12));
  });

  it('matches on a three-column design', () => {
    const x = linearDesign([P_X1, P_X2]);
    const fit = fitOLS(x, P_Z);
    robustCov(x, fit, 'HC1').se.forEach((s, i) => close(s, PLANE_HC1_SE[i], 1e-9));
  });

  it('scales HC1 above HC0 by exactly n/(n − p)', () => {
    const fit = fitOLS(DESIGN, YS);
    const hc0 = robustCov(DESIGN, fit, 'HC0');
    const hc1 = robustCov(DESIGN, fit, 'HC1');
    const factor = Math.sqrt(XS.length / (XS.length - 2));
    hc0.se.forEach((s, i) => close(hc1.se[i], s * factor, 1e-12));
  });

  it('is symmetric', () => {
    const cov = robustCov(DESIGN, fitOLS(DESIGN, YS)).cov;
    close(cov[0][1], cov[1][0], 1e-14);
  });

  it('collapses to the classical intercept error when x is centred on zero', () => {
    // Not a coincidence and not a bug: with Σx = 0 the Gram inverse is
    // diagonal, and the HC1 sandwich for the intercept reduces to σ̂²/n, which
    // is exactly the classical formula. The weighted least squares module says
    // so in its caption, so it had better stay true.
    const centred = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
    const y = [-6.2, -4.1, -3.4, -0.8, 0.3, 2.2, 3.1, 5.4, 6.0];
    const x = polynomialDesign(centred, 1);
    const fit = fitOLS(x, y);
    close(robustCov(x, fit, 'HC1').se[0], classicalCov(x, fit).se[0], 1e-12);
    // The slope errors are free to differ, and generally do.
    expect(robustCov(x, fit, 'HC1').se[1]).not.toBe(classicalCov(x, fit).se[1]);
  });

  it('does not make that claim for an off-centre design', () => {
    // XS runs 0..9, so the intercept errors should genuinely differ.
    const fit = fitOLS(DESIGN, YS);
    const ratio = robustCov(DESIGN, fit, 'HC1').se[0] / classicalCov(DESIGN, fit).se[0];
    expect(Math.abs(ratio - 1)).toBeGreaterThan(0.05);
  });
});

describe('predictionSE', () => {
  it('matches the band half-width computed in NumPy', () => {
    const cov = classicalCov(DESIGN, fitOLS(DESIGN, YS));
    for (const [x0, expected] of Object.entries(PRED_SE)) {
      close(predictionSE(cov, [1, Number(x0)]), expected, 1e-10);
    }
  });

  it('is narrowest at the mean of x and widens symmetrically', () => {
    const cov = classicalCov(DESIGN, fitOLS(DESIGN, YS));
    const at = (x: number) => predictionSE(cov, [1, x]);
    const centre = mean(XS);
    expect(at(centre)).toBeLessThan(at(centre + 3));
    expect(at(centre)).toBeLessThan(at(centre - 3));
    close(at(centre - 3), at(centre + 3), 1e-12);
  });

  it('returns NaN for a covariance that could not be formed', () => {
    const x = polynomialDesign([1, 2], 1);
    expect(Number.isNaN(predictionSE(classicalCov(x, fitOLS(x, [3, 5])), [1, 1]))).toBe(true);
  });
});
