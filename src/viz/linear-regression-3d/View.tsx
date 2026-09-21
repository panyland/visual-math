/**
 * Least squares with two predictors: fitting a plane.
 *
 * The point is that nothing new happens. The design matrix gains one column,
 * the same QR solve runs, and the residuals are still measured straight along
 * the response axis — which is what the sticks are drawn to show. Rotate until
 * you are sighting down the plane and it collapses back into the 2D picture.
 *
 * Dragging moves a point along the response axis only. Moving it in x or y
 * would change the design matrix rather than the response, and on screen it
 * would be ambiguous which of the two the reader meant.
 */

import { useMemo } from 'react';
import { Plot3D } from '../../core/plot3d/Plot3D';
import type { Layer3D } from '../../core/plot3d/layers3d';
import { paddedDomain } from '../../core/plot2d/viewport';
import {
  classicalCov,
  fitOLS,
  fitRidge,
  fitWLS,
  linearDesign,
  robustCov,
  weightedCov,
} from '../../core/math/regression';
import { extent } from '../../core/math/stats';
import { Stage } from '../../ui/Stage';
import { CoefficientTable, Readout } from '../../ui/Readout';
import { noiseProfile, type ProfileName } from '../noiseProfiles';
import { useDataset3D } from '../useDataset';
import type { ViewProps } from '../types';
import type { Params } from './index';

const X_RANGE: [number, number] = [-5, 5];
const Y_RANGE: [number, number] = [-5, 5];

export function View({ params }: ViewProps<Params>) {
  const {
    count, noise, profile, b0, b1, b2, weighting, lambda,
    showTruePlane, showSticks, seed, regenerate,
  } = params;

  const sigmaOf = useMemo(
    () => noiseProfile(profile as ProfileName, noise, X_RANGE[0], X_RANGE[1]),
    [profile, noise],
  );

  const data = useDataset3D({
    count,
    noise,
    seed: seed + regenerate * 1000,
    xRange: X_RANGE,
    yRange: Y_RANGE,
    truth: (x, y) => b0 + b1 * x + b2 * y,
    sigma: sigmaOf,
  });

  const design = useMemo(() => linearDesign([data.xs, data.ys]), [data.xs, data.ys]);

  const weights = useMemo(() => {
    if (weighting === 'equal') return null;
    return data.sigmas.map((s) => 1 / Math.max(s * s, 1e-9));
  }, [weighting, data.sigmas]);

  const fit = useMemo(() => {
    if (weights) return fitWLS(design, data.zs, weights, lambda);
    return lambda > 0 ? fitRidge(design, data.zs, lambda) : fitOLS(design, data.zs);
  }, [design, data.zs, weights, lambda]);

  const [f0, f1, f2] = fit.coefficients;

  const covClassical = useMemo(() => classicalCov(design, fit), [design, fit]);
  const covRobust = useMemo(() => robustCov(design, fit), [design, fit]);
  const covWeighted = useMemo(
    () => (weights ? weightedCov(design, fit, weights) : null),
    [weights, design, fit],
  );

  // The vertical window must cover the data *and* both planes across the whole
  // box, or a steep plane would be clipped at the corners.
  const zDomain = useMemo<[number, number]>(() => {
    const corners: number[] = [];
    for (const x of X_RANGE) {
      for (const y of Y_RANGE) {
        corners.push(b0 + b1 * x + b2 * y, f0 + f1 * x + f2 * y);
      }
    }
    const [lo, hi] = extent([...data.zs, ...corners.filter(Number.isFinite)]);
    return paddedDomain(lo, hi, 0.1, 2);
  }, [data.zs, b0, b1, b2, f0, f1, f2]);

  // Weights span orders of magnitude, so the radius follows the fourth root:
  // enough to read the ordering without the smallest points vanishing.
  const sizes = useMemo(() => {
    if (!weights) return undefined;
    const m = Math.max(...weights);
    return weights.map((w) => 0.45 + 1.05 * (w / m) ** 0.25);
  }, [weights]);

  const layers = useMemo<Layer3D[]>(() => {
    const out: Layer3D[] = [{ kind: 'box' }];

    if (showTruePlane) {
      out.push({ kind: 'plane', a: b0, b: b1, c: b2, color: 'reference', opacity: 0.22 });
    }

    if (showSticks) {
      out.push({
        kind: 'sticks',
        xs: data.xs,
        ys: data.ys,
        z1: data.zs,
        z2: fit.fitted,
        color: 'residual',
        opacity: 0.75,
      });
    }

    out.push({ kind: 'plane', a: f0, b: f1, c: f2, color: 'fit', opacity: 0.38 });

    out.push({
      kind: 'scatter',
      xs: data.xs,
      ys: data.ys,
      zs: data.zs,
      color: 'data',
      radius: 0.032,
      sizes,
      draggable: true,
      onDragZ: data.moveZ,
    });

    return out;
  }, [showTruePlane, showSticks, b0, b1, b2, f0, f1, f2, data.xs, data.ys, data.zs, data.moveZ, fit.fitted, sizes]);

  const weighted = weights !== null;
  const columns = weighted ? ['classical', 'robust', 'weighted'] : ['classical', 'robust'];
  const errorsFor = (i: number) =>
    weighted
      ? [covClassical.se[i], covRobust.se[i], covWeighted!.se[i]]
      : [covClassical.se[i], covRobust.se[i]];

  return (
    <Stage
      pinned={
        <>
          <Plot3D
            xDomain={X_RANGE}
            yDomain={Y_RANGE}
            zDomain={zDomain}
            layers={layers}
            xLabel="x₁"
            yLabel="x₂"
            zLabel="y"
            height="fill"
          />

          <Readout
            items={[
              { label: 'R²', value: fit.r2, decimals: 4 },
              { label: 'RSS', value: fit.rss, decimals: 3 },
              { label: 'RMSE', value: fit.rmse, decimals: 4 },
              { label: 'n', value: data.xs.length, decimals: 0, muted: true },
              { label: 'df', value: covClassical.df, decimals: 0, muted: true },
            ]}
          />

          <div className="equation">
            {`y = ${f0.toFixed(3)} ${f1 < 0 ? '−' : '+'} ${Math.abs(f1).toFixed(3)}·x₁ ${
              f2 < 0 ? '−' : '+'
            } ${Math.abs(f2).toFixed(3)}·x₂    (true: ${b0.toFixed(2)}, ${b1.toFixed(2)}, ${b2.toFixed(2)})`}
          </div>

          {fit.degenerate && (
            <div className="warning">
              Not enough points, or x₁ and x₂ carry the same information. No unique plane exists.
            </div>
          )}

          <div className="note">Drag to rotate. Scroll to zoom. Drag a point to move it up or down.</div>
        </>
      }
      scrolling={
        <CoefficientTable
          columns={columns}
          rows={[
            { label: 'intercept b₀', value: f0, errors: errorsFor(0) },
            { label: 'x₁ coefficient b₁', value: f1, errors: errorsFor(1) },
            { label: 'x₂ coefficient b₂', value: f2, errors: errorsFor(2) },
          ]}
          caption="Compared with the straight-line case, this has one more column and nothing else changed."
        />
      }
    />
  );
}
