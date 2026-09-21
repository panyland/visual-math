/**
 * Fitting a straight line by least squares.
 *
 * Four ideas in one place, each behind its own toggle so they arrive one at a
 * time: the fit itself, the error surface it sits at the bottom of, what
 * happens when the noise spread varies across x, and what weighting does about
 * it.
 */

import { useMemo } from 'react';
import { Plot2D } from '../../core/plot2d/Plot2D';
import type { Layer } from '../../core/plot2d/layers';
import { paddedDomain } from '../../core/plot2d/viewport';
import {
  classicalCov,
  fitOLS,
  fitRidge,
  fitWLS,
  polynomialDesign,
  predictionSE,
  robustCov,
  weightedCov,
} from '../../core/math/regression';
import { linspace } from '../../core/math/grid';
import { extent } from '../../core/math/stats';
import { Stage } from '../../ui/Stage';
import { CoefficientTable, Readout } from '../../ui/Readout';
import { noiseProfile, type ProfileName } from '../noiseProfiles';
import { useDataset } from '../useDataset';
import type { ViewProps } from '../types';
import type { Params } from './index';

const X_RANGE: [number, number] = [-5, 5];
const BAND_SAMPLES = 200;

export function View({ params }: ViewProps<Params>) {
  const {
    count, noise, profile, slope, intercept, weighting, lambda,
    showResiduals, showResidualPanel, showWeights, showNoiseBand, showBand, showSurface,
    seed, regenerate,
  } = params;

  const sigmaOf = useMemo(
    () => noiseProfile(profile as ProfileName, noise, X_RANGE[0], X_RANGE[1]),
    [profile, noise],
  );

  const data = useDataset({
    count,
    noise,
    seed: seed + regenerate * 1000,
    xRange: X_RANGE,
    truth: (x) => intercept + slope * x,
    sigma: sigmaOf,
  });

  const design = useMemo(() => polynomialDesign(data.xs, 1), [data.xs]);

  const ols = useMemo(
    () => (lambda > 0 ? fitRidge(design, data.ys, lambda) : fitOLS(design, data.ys)),
    [design, data.ys, lambda],
  );

  /**
   * `true` is the oracle nobody has in practice. `estimated` is what is
   * actually available: fit once unweighted, then model the squared residuals
   * against x. Regressing the *log* of them keeps the fitted variance positive.
   */
  const weights = useMemo(() => {
    if (weighting === 'equal') return null;
    if (weighting === 'true') return data.sigmas.map((s) => 1 / Math.max(s * s, 1e-9));
    const logSq = ols.residuals.map((r) => Math.log(Math.max(r * r, 1e-12)));
    const varianceFit = fitOLS(design, logSq);
    return data.xs.map((x) => {
      const v = Math.exp(varianceFit.coefficients[0] + varianceFit.coefficients[1] * x);
      return 1 / Math.max(v, 1e-9);
    });
  }, [weighting, data.sigmas, data.xs, ols.residuals, design]);

  const wls = useMemo(
    () => (weights ? fitWLS(design, data.ys, weights, lambda) : null),
    [weights, design, data.ys, lambda],
  );

  const weighted = wls !== null;
  const fit = wls ?? ols;
  const [b0, b1] = fit.coefficients;

  const covClassical = useMemo(() => classicalCov(design, ols), [design, ols]);
  const covRobust = useMemo(() => robustCov(design, ols), [design, ols]);
  const covWeighted = useMemo(
    () => (weights && wls ? weightedCov(design, wls, weights) : null),
    [weights, wls, design],
  );

  // Only relative size matters to the fit, and raw inverse variances span
  // orders of magnitude, so the weight panel is normalised to its largest.
  const relativeWeights = useMemo(() => {
    if (!weights) return null;
    const m = Math.max(...weights);
    return m > 0 ? weights.map((w) => w / m) : weights;
  }, [weights]);

  const yDomain = useMemo(() => {
    const [lo, hi] = extent([...data.ys, ...fit.fitted]);
    return paddedDomain(lo, hi, 0.12, 2);
  }, [data.ys, fit.fitted]);

  const bandGrid = useMemo(() => linspace(X_RANGE[0], X_RANGE[1], BAND_SAMPLES), []);

  const layers = useMemo<Layer[]>(() => {
    const out: Layer[] = [];

    if (showNoiseBand) {
      out.push({
        kind: 'area',
        xs: bandGrid,
        y1: bandGrid.map((x) => intercept + slope * x + 2 * sigmaOf(x)),
        y2: bandGrid.map((x) => intercept + slope * x - 2 * sigmaOf(x)),
        color: 'reference',
        opacity: 0.1,
      });
    }

    if (showBand) {
      const cov = weighted ? covWeighted! : covClassical;
      out.push({
        kind: 'area',
        xs: bandGrid,
        y1: bandGrid.map((x) => b0 + b1 * x + 2 * predictionSE(cov, [1, x])),
        y2: bandGrid.map((x) => b0 + b1 * x - 2 * predictionSE(cov, [1, x])),
        color: 'fit',
        opacity: 0.18,
      });
    }

    if (showResiduals) {
      out.push({
        kind: 'segments',
        x1: data.xs,
        y1: data.ys,
        x2: data.xs,
        y2: fit.fitted,
        color: 'residual',
        dash: [4, 4],
        width: 1.5,
      });
    }

    out.push({
      kind: 'function',
      f: (x) => intercept + slope * x,
      color: 'reference',
      width: 1.5,
      dash: [6, 5],
      opacity: 0.8,
    });

    // With weighting on, both fits are drawn so the difference is the point.
    if (weighted) {
      out.push({
        kind: 'function',
        f: (x) => ols.coefficients[0] + ols.coefficients[1] * x,
        color: 'neutral',
        width: 1.8,
        dash: [3, 3],
      });
    }

    out.push({
      kind: 'function',
      f: (x) => b0 + b1 * x,
      color: 'fit',
      width: 2.5,
    });

    out.push({
      kind: 'points',
      xs: data.xs,
      ys: data.ys,
      color: 'data',
      radius: 5,
      draggable: true,
      onDrag: data.move,
    });

    return out;
  }, [
    showNoiseBand, showBand, showResiduals, bandGrid, sigmaOf, intercept, slope,
    weighted, covWeighted, covClassical, b0, b1, ols, fit.fitted, data.xs, data.ys, data.move,
  ]);

  const residualDomain = useMemo(() => {
    const m = Math.max(...fit.residuals.map(Math.abs), 1e-6);
    return [-m * 1.2, m * 1.2] as [number, number];
  }, [fit.residuals]);

  const residualLayers = useMemo<Layer[]>(
    () => [
      {
        kind: 'area',
        xs: bandGrid,
        y1: bandGrid.map((x) => 2 * sigmaOf(x)),
        y2: bandGrid.map((x) => -2 * sigmaOf(x)),
        color: 'reference',
        opacity: 0.12,
      },
      { kind: 'hline', y: 0, color: 'neutral' },
      {
        kind: 'segments',
        x1: data.xs,
        y1: data.xs.map(() => 0),
        x2: data.xs,
        y2: fit.residuals,
        color: 'residual',
        width: 1,
        opacity: 0.5,
      },
      { kind: 'points', xs: data.xs, ys: fit.residuals, color: 'residual', radius: 4 },
    ],
    [bandGrid, sigmaOf, data.xs, fit.residuals],
  );

  // Sum of squared errors over candidate coefficients, centred on the fit.
  // With a ridge penalty or weights active the surface includes them, so the
  // marked point really is the lowest place on the surface being drawn.
  const surface = useMemo(() => {
    if (!showSurface || fit.degenerate) return null;
    const n = 80;
    const b0Domain: [number, number] = [b0 - 4, b0 + 4];
    const b1Domain: [number, number] = [b1 - 3, b1 + 3];
    const b0s = linspace(b0Domain[0], b0Domain[1], n);
    const b1s = linspace(b1Domain[0], b1Domain[1], n);
    const z = b1s.map((s) =>
      b0s.map((c) => {
        let objective = 0;
        for (let i = 0; i < data.xs.length; i++) {
          const e = data.ys[i] - (c + s * data.xs[i]);
          objective += (weights ? weights[i] : 1) * e * e;
        }
        return objective + lambda * s * s;
      }),
    );
    return { b0Domain, b1Domain, z };
  }, [showSurface, fit.degenerate, b0, b1, data.xs, data.ys, weights, lambda]);

  const surfaceLayers = useMemo<Layer[]>(() => {
    if (!surface) return [];
    return [
      {
        kind: 'heatmap',
        z: surface.z,
        xDomain: surface.b0Domain,
        yDomain: surface.b1Domain,
        log: true,
      },
      { kind: 'points', xs: [b0], ys: [b1], color: 'highlight', radius: 6 },
      { kind: 'text', x: b0, y: b1, text: 'fit', color: 'highlight', dx: 10, dy: -8 },
    ];
  }, [surface, b0, b1]);

  const columns = weighted ? ['classical', 'robust', 'weighted'] : ['classical', 'robust'];
  const errorsFor = (i: number) =>
    weighted
      ? [covClassical.se[i], covRobust.se[i], covWeighted!.se[i]]
      : [covClassical.se[i], covRobust.se[i]];

  return (
    <Stage
      pinned={
        <>
          <Plot2D
            xDomain={X_RANGE}
            yDomain={yDomain}
            layers={layers}
            xLabel="x"
            yLabel="y"
            height="fill"
          />

          <Readout
            items={[
              // b₀ and b₁ are left to the table below, which shows them beside
              // their standard errors rather than repeating them here.
              { label: 'R²', value: fit.r2, decimals: 4 },
              { label: 'RSS', value: fit.rss, decimals: 3 },
              { label: 'true b₁', value: slope, decimals: 4, muted: true },
              { label: 'n', value: data.xs.length, decimals: 0, muted: true },
            ]}
          />
        </>
      }
      scrolling={
        <>
          <CoefficientTable
            columns={columns}
            rows={[
              { label: 'b₀', value: b0, errors: errorsFor(0) },
              { label: 'b₁', value: b1, errors: errorsFor(1) },
            ]}
            caption="Classical and robust standard errors are both for the unweighted fit."
          />

          {showResidualPanel && (
            <>
              <div className="section-label">Residuals against x. Shaded: the true ±2σ(x).</div>
              <Plot2D
                xDomain={X_RANGE}
                yDomain={residualDomain}
                layers={residualLayers}
                xLabel="x"
                yLabel="residual"
                height={190}
                fixedView
              />
            </>
          )}

          {weighted && showWeights && relativeWeights && (
            <>
              <div className="section-label">Weight of each point, as a share of the largest.</div>
              <Plot2D
                xDomain={X_RANGE}
                yDomain={[0, 1.1]}
                layers={[
                  {
                    kind: 'stems',
                    xs: data.xs,
                    ys: relativeWeights,
                    color: 'secondary',
                    width: 1.5,
                    dot: true,
                  },
                ]}
                xLabel="x"
                yLabel="weight"
                height={170}
                fixedView
              />
            </>
          )}

          {surface && (
            <>
              <div className="section-label">
                Every point here is one candidate line. The fit is the lowest place on it.
              </div>
              <Plot2D
                xDomain={surface.b0Domain}
                yDomain={surface.b1Domain}
                layers={surfaceLayers}
                xLabel="b₀"
                yLabel="b₁"
                height={240}
                fixedView
              />
            </>
          )}
        </>
      }
    />
  );
}
