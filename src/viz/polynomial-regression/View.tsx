/**
 * Polynomial regression and the bias-variance tradeoff.
 *
 * Nothing here is new machinery: the degree slider only changes how many
 * columns the design matrix has, and the same least-squares solver runs. What
 * the reader should see is that driving training error to zero is easy and
 * worthless — the held-out error turns around and climbs.
 */

import { useMemo } from 'react';
import { Plot2D } from '../../core/plot2d/Plot2D';
import type { Layer } from '../../core/plot2d/layers';
import { paddedDomain } from '../../core/plot2d/viewport';
import {
  evalPolynomial,
  fitPolynomial,
  predictionMSE,
} from '../../core/math/regression';
import { makeRng } from '../../core/math/random';
import { extent } from '../../core/math/stats';
import { Stage } from '../../ui/Stage';
import { Readout, polynomialText } from '../../ui/Readout';
import { useDataset } from '../useDataset';
import type { ViewProps } from '../types';
import type { Params } from './index';

const X_RANGE: [number, number] = [-3, 3];

/** Errors span many orders of magnitude across degrees, so the curve is log₁₀. */
const LOG = (v: number) => (v > 0 ? Math.log10(v) : -30);

/** The signal the samples are drawn around, chosen to be genuinely curved. */
function truthFor(name: string): (x: number) => number {
  switch (name) {
    case 'sine':
      return (x) => 2 * Math.sin(1.4 * x);
    case 'cubic':
      return (x) => 0.35 * x ** 3 - 1.2 * x;
    case 'step':
      return (x) => (x < 0 ? -1.5 : 1.5);
    case 'exp':
      return (x) => Math.exp(0.55 * x) - 2;
    default:
      return (x) => 2 * Math.sin(1.4 * x);
  }
}

export function View({ params }: ViewProps<Params>) {
  const { count, noise, seed, degree, lambda, signal, holdout, showTruth, regenerate } = params;

  const truth = truthFor(signal);
  const effectiveSeed = seed + regenerate * 1000;

  const data = useDataset({
    count,
    noise,
    seed: effectiveSeed,
    xRange: X_RANGE,
    truth,
  });

  // A deterministic split so the reported test error does not flicker while a
  // slider moves. The mask depends only on the sample, not on the degree.
  const split = useMemo(() => {
    const rng = makeRng(effectiveSeed ^ 0x5bf03635);
    const isTest = data.xs.map(() => (holdout ? rng.next() < 0.3 : false));
    const train = { xs: [] as number[], ys: [] as number[], idx: [] as number[] };
    const test = { xs: [] as number[], ys: [] as number[], idx: [] as number[] };
    data.xs.forEach((x, i) => {
      const target = isTest[i] ? test : train;
      target.xs.push(x);
      target.ys.push(data.ys[i]);
      target.idx.push(i);
    });
    return { train, test };
  }, [data.xs, data.ys, holdout, effectiveSeed]);

  const fit = useMemo(
    () => fitPolynomial(split.train.xs, split.train.ys, degree, lambda),
    [split.train.xs, split.train.ys, degree, lambda],
  );

  const predict = useMemo(
    () => (x: number) => evalPolynomial(fit.coefficients, x),
    [fit.coefficients],
  );

  const trainMSE = fit.rss / Math.max(1, split.train.xs.length);
  const testMSE = split.test.xs.length
    ? predictionMSE(predict, split.test.xs, split.test.ys)
    : NaN;

  // The y window follows the data, not the fit: a wild high-degree curve would
  // otherwise zoom the points into a flat line and hide the very effect the
  // module exists to show. The curve simply leaves the frame instead.
  const yDomain = useMemo(() => {
    const [lo, hi] = extent(data.ys);
    return paddedDomain(lo, hi, 0.3, 2);
  }, [data.ys]);

  const layers = useMemo<Layer[]>(() => {
    const out: Layer[] = [];

    if (showTruth) {
      out.push({
        kind: 'function',
        f: truth,
        color: 'reference',
        width: 1.5,
        dash: [6, 5],
        opacity: 0.75,
      });
    }

    out.push({
      kind: 'function',
      f: predict,
      color: 'fit',
      width: 2.5,
      // The fitted polynomial can oscillate faster than one sample per pixel
      // at high degree, so oversample to draw the wiggles honestly.
      samples: 1600,
    });

    out.push({
      kind: 'points',
      xs: split.train.xs,
      ys: split.train.ys,
      color: 'data',
      radius: 5,
      draggable: true,
      onDrag: (i, x, y) => data.move(split.train.idx[i], x, y),
    });

    if (split.test.xs.length) {
      out.push({
        kind: 'points',
        xs: split.test.xs,
        ys: split.test.ys,
        color: 'highlight',
        radius: 5,
        hollow: true,
        draggable: true,
        onDrag: (i, x, y) => data.move(split.test.idx[i], x, y),
      });
    }

    return out;
  }, [split, data.move, predict, truth, showTruth]);

  // Training and held-out error as a function of degree — the tradeoff curve
  // itself, with the current degree marked.
  const curve = useMemo(() => {
    if (!holdout || split.test.xs.length === 0) return null;
    const maxDegree = Math.min(15, Math.max(1, split.train.xs.length - 1));
    const degrees = Array.from({ length: maxDegree }, (_, i) => i + 1);
    const trainErr: number[] = [];
    const testErr: number[] = [];
    for (const d of degrees) {
      const f = fitPolynomial(split.train.xs, split.train.ys, d, lambda);
      trainErr.push(f.rss / Math.max(1, split.train.xs.length));
      testErr.push(
        predictionMSE((x) => evalPolynomial(f.coefficients, x), split.test.xs, split.test.ys),
      );
    }
    return { degrees, trainErr, testErr, maxDegree };
  }, [holdout, split, lambda]);

  const curveLayers = useMemo<Layer[]>(() => {
    if (!curve) return [];
    const log = LOG;
    return [
      {
        kind: 'polyline',
        xs: curve.degrees,
        ys: curve.trainErr.map(log),
        color: 'data',
        width: 2,
      },
      {
        kind: 'polyline',
        xs: curve.degrees,
        ys: curve.testErr.map(log),
        color: 'residual',
        width: 2,
      },
      { kind: 'points', xs: curve.degrees, ys: curve.trainErr.map(log), color: 'data', radius: 3 },
      {
        kind: 'points',
        xs: curve.degrees,
        ys: curve.testErr.map(log),
        color: 'residual',
        radius: 3,
      },
      { kind: 'vline', x: degree, color: 'highlight', dash: [4, 4], width: 1.5 },
    ];
  }, [curve, degree]);

  const curveDomain = useMemo(() => {
    if (!curve) return null;
    const all = [...curve.trainErr.map(LOG), ...curve.testErr.map(LOG)].filter(Number.isFinite);
    const [lo, hi] = extent(all);
    // Once the degree reaches the training count the fit interpolates exactly
    // and training error drops to rounding noise, some twenty decades down.
    // Letting that set the axis would flatten the whole interesting range, so
    // show at most six decades below the peak.
    const floor = Math.max(lo, hi - 6);
    return {
      x: [0.5, curve.maxDegree + 0.5] as [number, number],
      y: paddedDomain(floor, hi, 0.15, 1),
    };
  }, [curve]);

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
              { label: 'degree', value: degree, decimals: 0 },
              { label: 'parameters', value: degree + 1, decimals: 0, muted: true },
              { label: 'train MSE', value: trainMSE, decimals: 4 },
              { label: 'test MSE', value: testMSE, decimals: 4 },
              { label: 'train R²', value: fit.r2, decimals: 4 },
              { label: 'train n', value: split.train.xs.length, decimals: 0, muted: true },
            ]}
          />

          <div className="equation">{polynomialText(fit.coefficients)}</div>

          {fit.degenerate && (
            <div className="warning">
              Too few distinct x values for this many coefficients. No unique curve exists.
            </div>
          )}

          <div className="note">Drag any point. Raise the degree until the curve starts to wander.</div>
        </>
      }
      scrolling={
        curve &&
        curveDomain && (
          <>
            <div className="section-label">
              Error against degree. The lowest point on the red line is the degree worth using.
            </div>
            <Plot2D
              xDomain={curveDomain.x}
              yDomain={curveDomain.y}
              layers={curveLayers}
              xLabel="degree"
              yLabel="log₁₀ MSE"
              height={250}
              fixedView
            />
          </>
        )
      }
    />
  );
}
