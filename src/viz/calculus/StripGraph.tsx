/**
 * The strip under a walk: the integrand g(t) against t, with the area under it
 * shaded from a up to the current t.
 *
 * That shaded area is ∫ₐᵗ g(τ) dτ, the integral so far, so it fills in as the
 * point moves. A signed integrand is shaded in two colours, orange where g > 0
 * adds to the integral and blue where g < 0 takes away, so cancellation is
 * something the reader watches happen rather than a sign in a number.
 *
 * The marker at t is draggable, and a click anywhere on the strip jumps t
 * there. The view is fixed: the axes are the curve's own [a, b] and the range
 * of g, and panning them would only lose the picture.
 */

import { useMemo } from 'react';
import { Plot2D } from '../../core/plot2d/Plot2D';
import type { Layer } from '../../core/plot2d/layers';
import { defaultMargin } from '../../core/plot2d/viewport';
import { runningIntegral } from './walk';

export interface StripGraphProps {
  /** The integrand. Memoize it: a new function resamples the whole strip. */
  g: (t: number) => number;
  /** [a, b], the t axis. */
  range: [number, number];
  /** The current t; the area is shaded from a up to here. */
  t: number;
  /** Called with a new t when the marker is dragged or the strip is clicked. */
  onT?: (t: number) => void;
  /** Shade g > 0 orange and g < 0 blue. Otherwise the area is `areaColor`. */
  signed?: boolean;
  /** Colour of the shaded area when not signed. Palette role or CSS colour. */
  areaColor?: string;
  /** Colour of the graph of g. */
  lineColor?: string;
  xLabel?: string;
  yLabel?: string;
  /** Pixel height. */
  height?: number;
  /** Samples across [a, b]. */
  samples?: number;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Opacity of the shaded area, low enough that the graph line reads on top of it. */
const AREA_OPACITY = 0.38;

/**
 * The samples up to t, ending exactly at t, with a sample added wherever g
 * crosses zero so the two signed fills meet on the axis instead of overlapping.
 */
function uptoT(ts: readonly number[], values: readonly number[], t: number, gt: number) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < ts.length && ts[i] < t; i++) {
    if (i > 0 && values[i - 1] * values[i] < 0) {
      const f = values[i - 1] / (values[i - 1] - values[i]);
      xs.push(ts[i - 1] + f * (ts[i] - ts[i - 1]));
      ys.push(0);
    }
    xs.push(ts[i]);
    ys.push(values[i]);
  }
  const last = ys.length ? ys[ys.length - 1] : gt;
  if (last * gt < 0 && xs.length) {
    const x0 = xs[xs.length - 1];
    const f = last / (last - gt);
    xs.push(x0 + f * (t - x0));
    ys.push(0);
  }
  xs.push(t);
  ys.push(gt);
  return { xs, ys };
}

/**
 * Wider on the left than the default: strip values are small, so the ticks
 * carry several decimals and would otherwise run into the rotated y label.
 */
const STRIP_MARGIN = { ...defaultMargin, left: 64 };

export function StripGraph({
  g,
  range,
  t,
  onT,
  signed = false,
  areaColor = 'reference',
  lineColor = 'text',
  xLabel = 't',
  yLabel,
  height = 165,
  samples = 400,
}: StripGraphProps) {
  const [a, b] = range;
  const run = useMemo(() => runningIntegral(g, a, b, samples), [g, a, b, samples]);

  // The y range depends only on g, never on t, so the axes hold still while the point moves.
  const yDomain = useMemo<[number, number]>(() => {
    let lo = 0;
    let hi = 0;
    for (const v of run.values) {
      if (!Number.isFinite(v)) continue;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    const span = hi - lo || 1;
    return [lo - (lo < 0 ? 0.12 : 0.04) * span, hi + (hi > 0 ? 0.12 : 0.04) * span];
  }, [run]);

  const layers = useMemo<Layer[]>(() => {
    const gt = g(t);
    const done = uptoT(run.ts, run.values, t, gt);
    const zeros = done.xs.map(() => 0);
    const out: Layer[] = [];
    if (signed) {
      out.push(
        { kind: 'area', xs: done.xs, y1: done.ys.map((y) => Math.max(0, y)), y2: zeros, color: 'fit', opacity: AREA_OPACITY },
        { kind: 'area', xs: done.xs, y1: done.ys.map((y) => Math.min(0, y)), y2: zeros, color: 'data', opacity: AREA_OPACITY },
      );
    } else {
      out.push({ kind: 'area', xs: done.xs, y1: done.ys, y2: zeros, color: areaColor, opacity: AREA_OPACITY });
    }
    out.push(
      { kind: 'hline', y: 0, color: 'axis', width: 1 },
      { kind: 'polyline', xs: run.ts, ys: run.values, color: lineColor, width: 2 },
      { kind: 'vline', x: t, color: 'highlight', width: 1.5 },
      {
        kind: 'points',
        xs: [t],
        ys: [gt],
        color: 'highlight',
        radius: 5,
        draggable: Boolean(onT),
        onDrag: onT ? (_i, x) => onT(clamp(x, a, b)) : undefined,
      },
    );
    return out;
  }, [g, run, t, signed, areaColor, lineColor, onT, a, b]);

  return (
    <Plot2D
      xDomain={[a, b]}
      yDomain={yDomain}
      layers={layers}
      xLabel={xLabel}
      yLabel={yLabel}
      height={height}
      margin={STRIP_MARGIN}
      fixedView
      tickCount={4}
      onBackgroundClick={onT ? (x) => onT(clamp(x, a, b)) : undefined}
    />
  );
}
