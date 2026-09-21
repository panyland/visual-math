/**
 * Linear models fitted by least squares.
 *
 * Everything here is linear *in the coefficients*: polynomial and Fourier
 * regression are the same solve with a different design matrix, which is why
 * the polynomial module is a thin wrapper over the linear one.
 */

import {
  type Matrix,
  type Vector,
  gramInverse,
  identity,
  matVec,
  solveLeastSquares,
  vstack,
} from './linalg';
import { mean } from './stats';

/**
 * Vandermonde design matrix for a polynomial of the given degree:
 * row `i` is `[1, x_i, x_i², …, x_i^degree]`.
 */
export function polynomialDesign(xs: readonly number[], degree: number): Matrix {
  if (degree < 0) throw new Error('polynomialDesign: degree must be non-negative');
  return xs.map((x) => {
    const row = new Array<number>(degree + 1);
    let p = 1;
    for (let k = 0; k <= degree; k++) {
      row[k] = p;
      p *= x;
    }
    return row;
  });
}

/** Design matrix for a multiple linear model, with an optional leading intercept column. */
export function linearDesign(columns: readonly (readonly number[])[], intercept = true): Matrix {
  const n = columns.length === 0 ? 0 : columns[0].length;
  const rows: Matrix = [];
  for (let i = 0; i < n; i++) {
    const row: number[] = intercept ? [1] : [];
    for (const col of columns) row.push(col[i]);
    rows.push(row);
  }
  return rows;
}

export interface Fit {
  /** Coefficients in the column order of the design matrix. */
  coefficients: Vector;
  /** `y_hat = X b`. */
  fitted: Vector;
  /** `y - y_hat`. */
  residuals: Vector;
  /** Residual sum of squares. */
  rss: number;
  /** Total sum of squares about the mean of `y`. */
  tss: number;
  /** Coefficient of determination, `1 - rss/tss`. */
  r2: number;
  /** Root mean squared error, `sqrt(rss / n)`. */
  rmse: number;
  /** True when the design matrix was rank deficient and the fit fell back to zeros. */
  degenerate: boolean;
  /** The weights used, when the fit was weighted. Absent for an ordinary fit. */
  weights?: Vector;
  /** `Σ wᵢrᵢ²` — the quantity a weighted fit actually minimises. */
  weightedRss?: number;
  /** R² about the *weighted* mean of y, which is the right centre for a weighted fit. */
  weightedR2?: number;
}

function summarise(
  x: Matrix,
  y: Vector,
  coefficients: Vector,
  degenerate: boolean,
  weights?: Vector,
): Fit {
  const fitted = matVec(x, coefficients);
  const residuals = y.map((v, i) => v - fitted[i]);
  let rss = 0;
  for (const r of residuals) rss += r * r;
  const my = mean(y);
  let tss = 0;
  for (const v of y) tss += (v - my) * (v - my);
  // With zero spread in y, R² is undefined; report a perfect fit only when the
  // residuals also vanish, which is the honest reading of 0/0 here.
  const r2 = tss === 0 ? (rss === 0 ? 1 : 0) : 1 - rss / tss;
  const base: Fit = {
    coefficients,
    fitted,
    residuals,
    rss,
    tss,
    r2,
    rmse: y.length ? Math.sqrt(rss / y.length) : NaN,
    degenerate,
  };

  if (!weights) return base;

  // A weighted fit is centred on the weighted mean of y, not the plain one:
  // R² against the plain mean would compare the fit to a constant nobody was
  // fitting, and can come out negative on perfectly good fits.
  let wSum = 0;
  let wySum = 0;
  for (let i = 0; i < y.length; i++) {
    wSum += weights[i];
    wySum += weights[i] * y[i];
  }
  const wMean = wSum > 0 ? wySum / wSum : NaN;

  let weightedRss = 0;
  let weightedTss = 0;
  for (let i = 0; i < y.length; i++) {
    weightedRss += weights[i] * residuals[i] * residuals[i];
    weightedTss += weights[i] * (y[i] - wMean) * (y[i] - wMean);
  }

  return {
    ...base,
    weights,
    weightedRss,
    weightedR2:
      weightedTss === 0 ? (weightedRss === 0 ? 1 : 0) : 1 - weightedRss / weightedTss,
  };
}

/**
 * Ordinary least squares: minimise `||X b - y||²`.
 *
 * A rank-deficient design (duplicated x values against a high degree, say)
 * yields a zero-coefficient fit flagged as `degenerate` rather than a throw,
 * so a slider drag can never crash the view.
 */
export function fitOLS(x: Matrix, y: Vector): Fit {
  const p = x.length === 0 ? 0 : x[0].length;
  try {
    return summarise(x, y, solveLeastSquares(x, y), false);
  } catch {
    return summarise(x, y, new Array<number>(p).fill(0), true);
  }
}

/**
 * Ridge regression: minimise `||X b - y||² + λ ||b_penalised||²`.
 *
 * Solved by stacking `sqrt(λ) I` under `X` and zeros under `y`, which is the
 * same problem as the augmented ordinary least squares one and keeps the
 * numerically stable QR path. With `skipIntercept`, the first column is left
 * unpenalised, which is the usual convention: shrinking the intercept would
 * make the fit depend on where the origin happens to sit.
 */
export function fitRidge(x: Matrix, y: Vector, lambda: number, skipIntercept = true): Fit {
  if (lambda <= 0) return fitOLS(x, y);
  const p = x.length === 0 ? 0 : x[0].length;
  const root = Math.sqrt(lambda);
  const penalty = identity(p).map((row, i) =>
    row.map((v) => (skipIntercept && i === 0 ? 0 : v * root)),
  );
  const xa = vstack(x, penalty);
  const ya = [...y, ...new Array<number>(p).fill(0)];
  try {
    const coefficients = solveLeastSquares(xa, ya);
    return summarise(x, y, coefficients, false);
  } catch {
    return summarise(x, y, new Array<number>(p).fill(0), true);
  }
}

/** Fit a polynomial of the given degree, optionally with a ridge penalty. */
export function fitPolynomial(
  xs: readonly number[],
  ys: readonly number[],
  degree: number,
  lambda = 0,
): Fit {
  const x = polynomialDesign(xs, degree);
  return lambda > 0 ? fitRidge(x, [...ys], lambda) : fitOLS(x, [...ys]);
}

/** Evaluate a polynomial with coefficients in ascending power order (Horner). */
export function evalPolynomial(coefficients: readonly number[], x: number): number {
  let acc = 0;
  for (let k = coefficients.length - 1; k >= 0; k--) acc = acc * x + coefficients[k];
  return acc;
}

/** Mean squared error of a prediction function against held-out data. */
export function predictionMSE(
  predict: (x: number) => number,
  xs: readonly number[],
  ys: readonly number[],
): number {
  if (xs.length === 0) return NaN;
  let s = 0;
  for (let i = 0; i < xs.length; i++) {
    const e = ys[i] - predict(xs[i]);
    s += e * e;
  }
  return s / xs.length;
}

/** Smallest weight treated as usable. Anything at or below this is lifted to it. */
const MIN_WEIGHT = 1e-12;

/**
 * Weighted least squares: minimise `Σ wᵢ(yᵢ − xᵢᵀb)²`.
 *
 * Scaling row `i` of both `X` and `y` by `√wᵢ` turns this into an ordinary
 * least-squares problem, so the numerically careful QR path is reused rather
 * than reimplemented. The summary is then taken against the *unscaled* system,
 * so `fitted` and `residuals` come back in data units.
 *
 * Weights that are non-positive or non-finite are lifted to a small floor
 * instead of throwing: these come from sliders and from estimated variances,
 * and a view must not be able to crash because one of them hit zero.
 */
export function fitWLS(x: Matrix, y: Vector, weights: Vector, lambda = 0): Fit {
  const p = x.length === 0 ? 0 : x[0].length;
  const w = weights.map((v) => (Number.isFinite(v) && v > MIN_WEIGHT ? v : MIN_WEIGHT));

  const roots = w.map(Math.sqrt);
  const scaledX = x.map((row, i) => row.map((v) => v * roots[i]));
  const scaledY = y.map((v, i) => v * roots[i]);

  let design = scaledX;
  let target = scaledY;
  if (lambda > 0) {
    // The penalty applies to the coefficients, not to the observations, so it
    // is appended unscaled — exactly as in `fitRidge`.
    const root = Math.sqrt(lambda);
    const penalty = identity(p).map((row, i) => row.map((v) => (i === 0 ? 0 : v * root)));
    design = vstack(scaledX, penalty);
    target = [...scaledY, ...new Array<number>(p).fill(0)];
  }

  try {
    return summarise(x, y, solveLeastSquares(design, target), false, w);
  } catch {
    return summarise(x, y, new Array<number>(p).fill(0), true, w);
  }
}

/**
 * Covariance of the estimated coefficients.
 *
 * The full matrix is kept, not just its diagonal, because a confidence band on
 * the fitted line needs the off-diagonal terms: the intercept and slope errors
 * are correlated, and a band built from the diagonal alone is visibly wrong at
 * the ends of the data.
 */
export interface CoefficientCovariance {
  cov: Matrix;
  /** Square roots of the diagonal — the usual reported standard errors. */
  se: Vector;
  /** Residual degrees of freedom, `n − p`. */
  df: number;
  kind: 'classical' | 'weighted' | 'robust';
  /** True when the design was singular and the covariance could not be formed. */
  degenerate: boolean;
}

function diagonalSE(cov: Matrix): Vector {
  return cov.map((row, i) => {
    const v = row[i];
    // Rounding can push a tiny variance just below zero.
    return v > 0 ? Math.sqrt(v) : 0;
  });
}

function degenerateCov(p: number, df: number, kind: CoefficientCovariance['kind']): CoefficientCovariance {
  return {
    cov: Array.from({ length: p }, () => new Array<number>(p).fill(NaN)),
    se: new Array<number>(p).fill(NaN),
    df,
    kind,
    degenerate: true,
  };
}

/**
 * The textbook standard errors: `σ̂²(XᵀX)⁻¹` with `σ̂² = rss/(n − p)`.
 *
 * These assume the errors all have the same variance. Under heteroscedasticity
 * the coefficient estimates stay unbiased but these numbers do not describe
 * their spread — which is the whole reason `robustCov` exists.
 */
export function classicalCov(x: Matrix, fit: Fit): CoefficientCovariance {
  const n = x.length;
  const p = n === 0 ? 0 : x[0].length;
  const df = n - p;
  if (df <= 0 || fit.degenerate) return degenerateCov(p, df, 'classical');
  try {
    const g = gramInverse(x);
    const sigma2 = fit.rss / df;
    const cov = g.map((row) => row.map((v) => v * sigma2));
    return { cov, se: diagonalSE(cov), df, kind: 'classical', degenerate: false };
  } catch {
    return degenerateCov(p, df, 'classical');
  }
}

/**
 * Standard errors for a weighted fit: `σ̂²_w(XᵀWX)⁻¹`, with the weighted
 * residual variance `σ̂²_w = Σwᵢrᵢ²/(n − p)`.
 *
 * When the weights really are proportional to the inverse error variances,
 * these are the correct and the smallest available — that is the content of
 * the Gauss-Markov theorem.
 */
export function weightedCov(x: Matrix, fit: Fit, weights: Vector): CoefficientCovariance {
  const n = x.length;
  const p = n === 0 ? 0 : x[0].length;
  const df = n - p;
  if (df <= 0 || fit.degenerate) return degenerateCov(p, df, 'weighted');
  const w = weights.map((v) => (Number.isFinite(v) && v > MIN_WEIGHT ? v : MIN_WEIGHT));
  try {
    // XᵀWX is the Gram matrix of the √w-scaled design.
    const roots = w.map(Math.sqrt);
    const scaled = x.map((row, i) => row.map((v) => v * roots[i]));
    const g = gramInverse(scaled);
    let weightedRss = 0;
    for (let i = 0; i < n; i++) weightedRss += w[i] * fit.residuals[i] * fit.residuals[i];
    const sigma2 = weightedRss / df;
    const cov = g.map((row) => row.map((v) => v * sigma2));
    return { cov, se: diagonalSE(cov), df, kind: 'weighted', degenerate: false };
  } catch {
    return degenerateCov(p, df, 'weighted');
  }
}

/**
 * Heteroscedasticity-consistent (White sandwich) standard errors:
 * `(XᵀX)⁻¹ (Σ rᵢ² xᵢxᵢᵀ) (XᵀX)⁻¹`.
 *
 * The middle factor uses each observation's own squared residual as a stand-in
 * for its own error variance, so no common variance is ever assumed. HC1
 * multiplies by `n/(n − p)`, the small-sample correction; HC0 is the raw form.
 */
export function robustCov(
  x: Matrix,
  fit: Fit,
  correction: 'HC0' | 'HC1' = 'HC1',
): CoefficientCovariance {
  const n = x.length;
  const p = n === 0 ? 0 : x[0].length;
  const df = n - p;
  if (df <= 0 || fit.degenerate) return degenerateCov(p, df, 'robust');
  try {
    const a = gramInverse(x);

    // meat = Σ rᵢ² xᵢxᵢᵀ
    const meat = Array.from({ length: p }, () => new Array<number>(p).fill(0));
    for (let i = 0; i < n; i++) {
      const r2 = fit.residuals[i] * fit.residuals[i];
      const row = x[i];
      for (let j = 0; j < p; j++) {
        const rj = r2 * row[j];
        for (let k = 0; k < p; k++) meat[j][k] += rj * row[k];
      }
    }

    // cov = A · meat · A, with A symmetric.
    const am = Array.from({ length: p }, () => new Array<number>(p).fill(0));
    for (let i = 0; i < p; i++) {
      for (let j = 0; j < p; j++) {
        let s = 0;
        for (let k = 0; k < p; k++) s += a[i][k] * meat[k][j];
        am[i][j] = s;
      }
    }
    const scale = correction === 'HC1' ? n / df : 1;
    const cov = Array.from({ length: p }, () => new Array<number>(p).fill(0));
    for (let i = 0; i < p; i++) {
      for (let j = 0; j < p; j++) {
        let s = 0;
        for (let k = 0; k < p; k++) s += am[i][k] * a[k][j];
        cov[i][j] = s * scale;
      }
    }

    return { cov, se: diagonalSE(cov), df, kind: 'robust', degenerate: false };
  } catch {
    return degenerateCov(p, df, 'robust');
  }
}

/**
 * Standard error of the fitted mean at one design row: `sqrt(x₀ᵀ Σ x₀)`.
 * This is the half-width generator for a confidence band on the fit.
 */
export function predictionSE(cov: CoefficientCovariance, row: Vector): number {
  if (cov.degenerate) return NaN;
  let s = 0;
  for (let i = 0; i < row.length; i++) {
    for (let j = 0; j < row.length; j++) s += row[i] * cov.cov[i][j] * row[j];
  }
  return s > 0 ? Math.sqrt(s) : 0;
}
