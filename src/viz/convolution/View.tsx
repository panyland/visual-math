/**
 * Convolution as flip, slide, multiply, and take the area.
 *
 * Four claims, each visible rather than asserted:
 *
 * 1. (f * g)(t) is one area. The top plot draws f(τ), g flipped and slid to
 *    t, and their product shaded: that shaded area is the output at t.
 * 2. The output is those areas, one per t. The plot underneath shares the t
 *    axis and traces (f * g) as t is slid or played: the accumulation picture.
 * 3. Adding independent random variables convolves their densities. Box * box
 *    is the triangle, and each further copy rounds it towards the normal.
 * 4. Under the Fourier transform convolution is multiplication: the spectrum
 *    of the output, computed on its own, lands on |F|·|G|.
 *
 * The output is computed once per choice of signals, on a fine grid by the
 * FFT (see `conv.ts`, tested against the closed forms); sliding t only reads
 * it and redraws the product.
 */

import { useCallback, useMemo } from 'react';
import { Plot2D } from '../../core/plot2d/Plot2D';
import type { Layer } from '../../core/plot2d/layers';
import { defaultMargin } from '../../core/plot2d/viewport';
import { Readout, type ReadoutItem } from '../../ui/Readout';
import { Stage } from '../../ui/Stage';
import type { ViewProps } from '../types';
import type { Params } from './index';
import { Formula, FormulaGap, Integral, Mark } from '../calculus/Formula';
import { usePlay } from '../calculus/usePlay';
import { densityById, shapeById, stretched, type Shape } from '../signals/shapes';
import { normalPdf } from '../../core/math/sampling';
import { convolveShapes, curveArea, gridStep, sampleShape, shapeArea, shapeSpectrum, sumDensity, valueAt } from './conv';

/** One margin for both plots, so τ = t on the top plot sits exactly above t on the output. */
const MARGIN = { ...defaultMargin, left: 64 };
/** Samples across the view for drawing the product. */
const DRAW_SAMPLES = 900;
/** Frequencies shown in the convolution-theorem plot. */
const NU_MAX = 4;

const fmt = (x: number, d = 3) => {
  const v = Math.round(x * 10 ** d) / 10 ** d;
  return (v === 0 ? 0 : v).toFixed(d);
};

function sampleOver(f: (t: number) => number, lo: number, hi: number, n: number) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= n; i++) {
    const x = lo + ((hi - lo) * i) / n;
    xs.push(x);
    ys.push(f(x));
  }
  return { xs, ys };
}

export function View({ params, set }: ViewProps<Params>) {
  const { mode, progress, play, showNormal } = params;
  const random = mode === 'random';
  const theorem = mode === 'theorem';
  const n = Math.max(2, Math.round(params.n));

  const density = densityById(params.density);
  const pair = useMemo(() => {
    if (random) {
      const span = density.support[1] - density.support[0];
      const dt = Math.max(0.005, (n * span) / 8000);
      const f: Shape = n === 2 ? density : sumDensity(density, n - 1, dt);
      return { f, g: density as Shape, dt };
    }
    const f = shapeById(params.f);
    const g = stretched(shapeById(params.g), params.gWidth);
    return { f, g, dt: gridStep(f, g) };
  }, [random, density, n, params.f, params.g, params.gWidth]);
  const { f, g, dt } = pair;

  const out = useMemo(() => convolveShapes(f, g, dt), [f, g, dt]);

  const mean = n * density.mean;
  const sd = Math.sqrt(n * density.variance);

  // The t axis, shared by both plots.
  const range = useMemo<[number, number]>(() => {
    const start = Math.min(f.support[0], f.support[0] + g.support[0]);
    const end = random
      ? Math.min(f.support[1] + g.support[1], mean + 5 * sd)
      : Math.max(f.visibleEnd, f.visibleEnd + g.visibleEnd);
    const pad = 0.06 * (end - start);
    return [start - pad, end + pad];
  }, [f, g, random, mean, sd]);
  const [lo, hi] = range;
  const t = lo + progress * (hi - lo);

  const setT = useCallback(
    (x: number) => set({ progress: Math.round(Math.min(1, Math.max(0, (x - lo) / (hi - lo))) * 1000) / 1000 }),
    [set, lo, hi],
  );
  usePlay(play, (p) => set({ progress: Math.round(p * 1000) / 1000 }), 6000);

  const fDrawn = useMemo(() => sampleOver(f.f, lo, hi, DRAW_SAMPLES), [f, lo, hi]);

  // Fixed per pair of signals, so the axes hold still while t moves.
  const yTop = useMemo(() => {
    const gs = sampleOver(g.f, g.support[0], Math.min(g.support[1], g.support[0] + (hi - lo)), DRAW_SAMPLES);
    const fMax = Math.max(0, ...fDrawn.ys);
    const fMin = Math.min(0, ...fDrawn.ys);
    const gMax = Math.max(0, ...gs.ys);
    const top = Math.max(fMax, gMax, fMax * gMax) * 1.12 || 1;
    const bottom = Math.min(fMin, fMin * gMax);
    const span = top - bottom;
    return { top, bottom: bottom - 0.16 * span, handle: bottom - 0.08 * span };
  }, [fDrawn, g, lo, hi]);

  const topLayers = useMemo<Layer[]>(() => {
    const gFlip = (tau: number) => g.f(t - tau);
    const gs = sampleOver(gFlip, lo, hi, DRAW_SAMPLES);
    const prod = fDrawn.ys.map((y, i) => y * gs.ys[i]);
    const zeros = prod.map(() => 0);
    const out: Layer[] = [
      { kind: 'area', xs: fDrawn.xs, y1: fDrawn.ys, y2: zeros, color: 'data', opacity: 0.1 },
      { kind: 'area', xs: fDrawn.xs, y1: prod.map((p) => Math.max(0, p)), y2: zeros, color: 'reference', opacity: 0.5 },
      { kind: 'area', xs: fDrawn.xs, y1: prod.map((p) => Math.min(0, p)), y2: zeros, color: 'residual', opacity: 0.5 },
      { kind: 'hline', y: 0, color: 'axis', width: 1 },
      { kind: 'polyline', xs: fDrawn.xs, ys: fDrawn.ys, color: 'data', width: 2 },
      { kind: 'polyline', xs: gs.xs, ys: gs.ys, color: 'fit', width: 2 },
      { kind: 'polyline', xs: fDrawn.xs, ys: prod, color: 'reference', width: 1.5 },
      { kind: 'vline', x: t, color: 'highlight', width: 1.2, dash: [5, 4] },
      {
        kind: 'points',
        xs: [t],
        ys: [yTop.handle],
        color: 'highlight',
        radius: 7,
        draggable: true,
        onDrag: (_i, x) => setT(x),
      },
      { kind: 'text', x: t, y: yTop.handle, text: 't', color: 'highlight', dx: 11, dy: 4 },
    ];
    // Each label sits over the middle of its curve's top (the middle of a
    // plateau, not its first sample), and g's drops just under its top edge when the two
    // would land on top of each other.
    const top = (ys: number[]) => {
      const m = Math.max(...ys);
      const idx = ys.flatMap((y, i) => (y >= m - 1e-3 * Math.abs(m) ? [i] : []));
      return idx[Math.floor(idx.length / 2)];
    };
    const fi = top(fDrawn.ys);
    const gi = top(gs.ys);
    const px = (hi - lo) / 12;
    const py = (yTop.top - yTop.bottom) / 12;
    const clash =
      Math.abs(fDrawn.xs[fi] - gs.xs[gi]) < px && Math.abs(fDrawn.ys[fi] - gs.ys[gi]) < py;
    out.push({ kind: 'text', x: fDrawn.xs[fi], y: fDrawn.ys[fi], text: 'f(τ)', color: 'data', dx: -14, dy: -8 });
    if (gs.ys[gi] > 0) {
      out.push({
        kind: 'text',
        x: gs.xs[gi],
        y: gs.ys[gi],
        text: 'g(t − τ)',
        color: 'fit',
        dx: -24,
        dy: clash ? 18 : -8,
      });
    }
    return out;
  }, [f, g, t, lo, hi, fDrawn, yTop, setT]);

  const outRange = useMemo<[number, number]>(() => {
    let a = 0;
    let b = 0;
    for (const v of out.values) {
      if (v < a) a = v;
      if (v > b) b = v;
    }
    const span = b - a || 1;
    return [a - (a < 0 ? 0.1 : 0.04) * span, b + 0.14 * span];
  }, [out]);

  const value = valueAt(out, t);

  const outLayers = useMemo<Layer[]>(() => {
    // The output from the left end up to t, read off the grid (at most ~1500 points).
    const stride = Math.max(1, Math.floor(out.values.length / 1500));
    const xs: number[] = [];
    const ys: number[] = [];
    for (let j = 0; j < out.values.length; j += stride) {
      const x = out.t0 + j * out.dt;
      if (x >= t) break;
      if (x < lo) continue;
      xs.push(x);
      ys.push(out.values[j]);
    }
    xs.push(t);
    ys.push(value);
    const layers: Layer[] = [
      { kind: 'area', xs, y1: ys, y2: ys.map(() => 0), color: 'reference', opacity: 0.16 },
      { kind: 'hline', y: 0, color: 'axis', width: 1 },
    ];
    // Always present, empty when off, so the draggable dot keeps its layer index.
    layers.push(
      random && showNormal
        ? { kind: 'function', f: (x) => normalPdf(x, mean, sd), color: 'secondary', width: 1.5, dash: [6, 4] }
        : { kind: 'polyline', xs: [], ys: [] },
    );
    layers.push(
      { kind: 'polyline', xs, ys, color: 'reference', width: 2.5 },
      { kind: 'vline', x: t, color: 'highlight', width: 1.2, dash: [5, 4] },
      {
        kind: 'points',
        xs: [t],
        ys: [value],
        color: 'highlight',
        radius: 6,
        draggable: true,
        onDrag: (_i, x) => setT(x),
      },
    );
    return layers;
  }, [out, t, value, lo, random, showNormal, mean, sd, setT]);

  const spectrum = useMemo(() => {
    if (!theorem) return null;
    const F = shapeSpectrum(sampleShape(f, dt).values, dt, NU_MAX);
    const G = shapeSpectrum(sampleShape(g, dt).values, dt, NU_MAX);
    const FG = shapeSpectrum(out.values, dt, NU_MAX);
    const product = F.mags.map((m, k) => m * G.mags[k]);
    const top = Math.max(...F.mags, ...G.mags, ...product) * 1.1 || 1;
    // Dots every so often, so they read as a separate computation sitting on the line.
    const every = Math.max(1, Math.round(FG.freqs.length / 70));
    const dx: number[] = [];
    const dy: number[] = [];
    for (let k = 0; k < FG.freqs.length; k += every) {
      dx.push(FG.freqs[k]);
      dy.push(FG.mags[k]);
    }
    const layers: Layer[] = [
      { kind: 'polyline', xs: F.freqs, ys: F.mags, color: 'data', width: 1.8 },
      { kind: 'polyline', xs: G.freqs, ys: G.mags, color: 'fit', width: 1.8 },
      { kind: 'polyline', xs: F.freqs, ys: product, color: 'reference', width: 3 },
      { kind: 'points', xs: dx, ys: dy, color: 'highlight', radius: 2.6 },
    ];
    return { layers, top };
  }, [theorem, f, g, dt, out]);

  const areaF = useMemo(() => shapeArea(f, dt), [f, dt]);
  const areaG = useMemo(() => shapeArea(g, dt), [g, dt]);
  const areaOut = useMemo(() => curveArea(out), [out]);

  const readout: ReadoutItem[] = [
    { label: 't', value: t, decimals: 3 },
    { label: '(f * g)(t)', value: Math.abs(value) < 5e-4 ? 0 : value, decimals: 3 },
    { label: 'area f', value: areaF, decimals: 3 },
    { label: 'area g', value: areaG, decimals: 3 },
    { label: 'area f * g', value: areaOut, decimals: 3 },
  ];
  if (random) {
    readout.push(
      { label: `E[S_${n}]`, value: mean, decimals: 3 },
      { label: `Var[S_${n}]`, value: sd * sd, decimals: 3 },
    );
  }

  const valueColor = value < -5e-4 ? 'residual' : 'reference';
  const outName = random ? `f_S${n}` : '(f * g)';

  return (
    <Stage
      pinned={
        <>
          <Plot2D
            xDomain={range}
            yDomain={[yTop.bottom, yTop.top]}
            layers={topLayers}
            xLabel="τ"
            yLabel={random ? 'density' : undefined}
            height="fill"
            margin={MARGIN}
            fixedView
          />
          <Plot2D
            xDomain={range}
            yDomain={outRange}
            layers={outLayers}
            xLabel={random ? `t  (value of S_${n} = X₁ + … + X_${n})` : 't'}
            yLabel={random ? `density of S_${n}` : '(f * g)(t)'}
            height={theorem ? 150 : 180}
            margin={MARGIN}
            tickCount={5}
            fixedView
            onBackgroundClick={(x) => setT(x)}
          />
          {spectrum && (
            <Plot2D
              xDomain={[0, NU_MAX]}
              yDomain={[0, spectrum.top]}
              layers={spectrum.layers}
              xLabel="frequency ν"
              yLabel="size"
              height={150}
              margin={MARGIN}
              tickCount={5}
              fixedView
            />
          )}
          <Readout items={readout} />
          <Formula>
            <Mark color={valueColor}>{outName}({fmt(t, 2)})</Mark> = <Integral from="−∞" to="∞" />
            <Mark color="data">f(τ)</Mark>·<Mark color="fit">g({fmt(t, 2)} − τ)</Mark> dτ ={' '}
            <Mark color={valueColor}>{fmt(value)}</Mark>
            <FormulaGap />
            {theorem ? (
              <>
                |<Mark color="highlight">F[f * g]</Mark>(ν)| = <Mark color="data">|F(ν)|</Mark>·
                <Mark color="fit">|G(ν)|</Mark>
              </>
            ) : (
              <>
                area = {fmt(areaF)} × {fmt(areaG)} = <Mark color="reference">{fmt(areaOut)}</Mark>
              </>
            )}
          </Formula>
        </>
      }
    />
  );
}
