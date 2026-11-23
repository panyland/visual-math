/**
 * A joint density, its marginals on the edges, and one slice through it.
 *
 * Three claims, each visible rather than asserted:
 *
 * 1. A marginal is an area. The strip is the density along the slice; its
 *    area fills in as the integral runs along it, and the dot on the edge
 *    panel rises with it until it lands on the marginal curve.
 * 2. The marginal is all those areas side by side. Sweep the slice and the
 *    marginal is traced out, one slice at a time.
 * 3. A conditional is the slice renormalised: the same shape as the strip,
 *    rescaled to area 1. Drawn over the other marginal, it matches at every
 *    slice exactly when the two variables are independent.
 *
 * The main plot keeps one unit the same length on both axes, so a ring looks
 * round: the window widens along whichever axis the plot is longer in, and the
 * edge panels share those domains so they stay aligned with it.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plot2D } from '../../core/plot2d/Plot2D';
import type { Layer } from '../../core/plot2d/layers';
import { Readout, type ReadoutItem } from '../../ui/Readout';
import { Stage } from '../../ui/Stage';
import type { ViewProps } from '../types';
import type { Params } from './index';
import { Formula, FormulaGap, Integral, Mark } from '../calculus/Formula';
import { StripGraph } from '../calculus/StripGraph';
import { usePlay } from '../calculus/usePlay';
import {
  conditional,
  integrateUpTo,
  type JointKind,
  keptMarginal,
  makeJoint,
  otherMarginal,
  slice,
} from '../../core/math/joint';
import { contourSegments, type Segments } from '../../core/math/contour';

/** Half-width of the window along its shorter side, and the range of the slice. */
const L = 4.5;
const GRID = 141;
const CURVE_N = 301;
const MEAN_N = 91;
const CONTOUR_LEVELS = [0.1, 0.3, 0.5, 0.7, 0.9];
const MAIN_MARGIN = { top: 8, right: 10, bottom: 36, left: 46 };
const TOP_MARGIN = { top: 8, right: 10, bottom: 20, left: 46 };
const RIGHT_MARGIN = { top: 8, right: 10, bottom: 36, left: 34 };
const SIDE_MARGIN = { top: 8, right: 10, bottom: 36, left: 64 };

type Range = [number, number];

const fmt = (x: number, d = 3) => {
  const v = Math.round(x * 10 ** d) / 10 ** d;
  return (v === 0 ? 0 : v).toFixed(d);
};
const round2 = (v: number) => Math.round(v * 100) / 100;
/** Quadrature noise around an exact 0, such as a mean that symmetry makes 0, shown as 0. */
const clean = (x: number) => (Math.abs(x) < 1e-6 ? 0 : x);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const linspace = (r: Range, n: number) => Array.from({ length: n }, (_, i) => r[0] + ((r[1] - r[0]) * i) / (n - 1));

/** Size of an element's content box, kept current. */
function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize((s) => (Math.abs(s.w - width) < 1 && Math.abs(s.h - height) < 1 ? s : { w: width, h: height }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** Domains with equal units on both axes, the shorter one spanning [−L, L]. */
function equalDomains(w: number, h: number): { xd: Range; yd: Range } {
  const iw = w - MAIN_MARGIN.left - MAIN_MARGIN.right;
  const ih = h - MAIN_MARGIN.top - MAIN_MARGIN.bottom;
  if (iw <= 0 || ih <= 0) return { xd: [-L, L], yd: [-L, L] };
  // Rounded so that a pixel of resize does not recompute the whole picture.
  const r = Math.round((iw / ih) * 20) / 20;
  return r >= 1 ? { xd: [-L * r, L * r], yd: [-L, L] } : { xd: [-L, L], yd: [-L / r, L / r] };
}

const EMPTY_SEG: Segments = { x1: [], y1: [], x2: [], y2: [] };

export function View({ params, set }: ViewProps<Params>) {
  const { dist, sx, sy, rho, sep, progress, play, sweep, showHeat, showContours, showWhole, showMean } = params;
  const out: 'x' | 'y' = params.out === 'x' ? 'x' : 'y';
  const at = clamp(params.at, -L, L);

  const [mainRef, mainSize] = useSize<HTMLDivElement>();
  const { xd, yd } = useMemo(() => equalDomains(mainSize.w, mainSize.h), [mainSize.w, mainSize.h]);
  // The slice position is measured along the kept variable; u is the one integrated out.
  const uRange = out === 'y' ? yd : xd;
  const uNow = uRange[0] + progress * (uRange[1] - uRange[0]);

  const joint = useMemo(() => makeJoint(dist as JointKind, { sx, sy, rho, sep }), [dist, sx, sy, rho, sep]);

  usePlay(play, (p) => set({ progress: Math.round(p * 1000) / 1000 }), 4000);
  usePlay(sweep, (p) => set({ at: round2(-L + p * 2 * L), progress: 1 }), 8000);

  const setAt = useCallback((v: number) => set({ at: round2(clamp(v, -L, L)) }), [set]);
  const setU = useCallback(
    (v: number) =>
      set({ progress: Math.round(clamp((v - uRange[0]) / (uRange[1] - uRange[0]), 0, 1) * 1000) / 1000 }),
    [set, uRange],
  );

  // ---- the joint density -------------------------------------------------

  const heat = useMemo(() => {
    const nx = Math.max(GRID, Math.round((GRID * (xd[1] - xd[0])) / (yd[1] - yd[0])));
    const ny = Math.max(GRID, Math.round((GRID * (yd[1] - yd[0])) / (xd[1] - xd[0])));
    const xs = linspace(xd, nx);
    const ys = linspace(yd, ny);
    let peak = 0;
    const z = ys.map((y) =>
      xs.map((x) => {
        const v = joint.density(x, y);
        if (v > peak) peak = v;
        return v;
      }),
    );
    return { z, peak };
  }, [joint, xd, yd]);

  const contours = useMemo(() => {
    const all: Segments = { x1: [], y1: [], x2: [], y2: [] };
    for (const f of CONTOUR_LEVELS) {
      const s = contourSegments(heat.z, xd, yd, f * heat.peak);
      all.x1.push(...s.x1);
      all.y1.push(...s.y1);
      all.x2.push(...s.x2);
      all.y2.push(...s.y2);
    }
    return all;
  }, [heat, xd, yd]);

  // ---- marginals and the slice ------------------------------------------

  const fX = useMemo(() => {
    const xs = linspace(xd, CURVE_N);
    return { xs, ys: xs.map((x) => joint.marginalX(x)) };
  }, [joint, xd]);
  const fY = useMemo(() => {
    const ys = linspace(yd, CURVE_N);
    return { ys, vs: ys.map((y) => joint.marginalY(y)) };
  }, [joint, yd]);
  const topMax = Math.max(0.05, ...fX.ys) * 1.15;
  const rightMax = Math.max(0.05, ...fY.vs) * 1.15;

  const g = useMemo(() => slice(joint, out, at), [joint, out, at]);
  const mass = useMemo(() => keptMarginal(joint, out)(at), [joint, out, at]);
  const soFar = useMemo(() => integrateUpTo(g, uNow), [g, uNow]);
  const cond = useMemo(() => conditional(joint, out, at), [joint, out, at]);

  const meanCurve = useMemo(() => {
    if (!showMean) return { xs: [] as number[], ys: [] as number[] };
    const kept = keptMarginal(joint, out);
    const vs = linspace([-L, L], MEAN_N);
    const top = Math.max(...vs.map(kept));
    const means = vs.map((v) => (kept(v) < 1e-3 * top ? NaN : (conditional(joint, out, v)?.mean ?? NaN)));
    return out === 'y' ? { xs: vs, ys: means } : { xs: means, ys: vs };
  }, [showMean, joint, out]);

  // ---- main plot ----------------------------------------------------------

  const mainLayers = useMemo<Layer[]>(() => {
    // Plot2D keeps a drag by layer index: every layer before the handle is
    // always present, possibly empty, so none can appear mid-drag.
    const seg = (u0: number, u1: number) =>
      out === 'y' ? { x1: [at], y1: [u0], x2: [at], y2: [u1] } : { x1: [u0], y1: [at], x2: [u1], y2: [at] };
    const pt = (v: number) => (out === 'y' ? { xs: [at], ys: [v] } : { xs: [v], ys: [at] });
    const handle =
      out === 'y'
        ? { xs: [at], ys: [yd[0] + 0.04 * (yd[1] - yd[0])] }
        : { xs: [xd[0] + 0.04 * (xd[1] - xd[0])], ys: [at] };
    return [
      { kind: 'heatmap', z: heat.z, xDomain: xd, yDomain: yd, zDomain: [0, heat.peak], opacity: showHeat ? 0.9 : 0 },
      { kind: 'segments', ...(showContours ? contours : EMPTY_SEG), color: 'text', width: 1, opacity: 0.55 },
      { kind: 'polyline', ...meanCurve, color: 'fit', width: 2, dash: [6, 4] },
      { kind: 'segments', ...seg(uRange[0], uRange[1]), color: 'highlight', width: 1.4, dash: [5, 4], opacity: 0.8 },
      { kind: 'segments', ...seg(uRange[0], uNow), color: 'highlight', width: 3 },
      { kind: 'points', ...pt(uNow), color: 'highlight', radius: 4 },
      {
        kind: 'points',
        ...handle,
        color: 'highlight',
        radius: 7,
        draggable: true,
        onDrag: (_i, x, y) => setAt(out === 'y' ? x : y),
      },
    ];
  }, [heat, xd, yd, showHeat, showContours, contours, meanCurve, out, at, uRange, uNow, setAt]);

  // ---- edge panels -------------------------------------------------------

  const topLayers = useMemo<Layer[]>(() => {
    if (out === 'x') return [{ kind: 'polyline', xs: fX.xs, ys: fX.ys, color: 'secondary', width: 2 }];
    const k = fX.xs.findIndex((x) => x > at);
    const upto = k < 0 ? fX.xs.length : k;
    return [
      { kind: 'polyline', ...(showWhole ? { xs: fX.xs, ys: fX.ys } : { xs: [], ys: [] }), color: 'reference', width: 1.2, opacity: 0.35 },
      { kind: 'polyline', xs: [...fX.xs.slice(0, upto), at], ys: [...fX.ys.slice(0, upto), mass], color: 'reference', width: 2.2 },
      { kind: 'vline', x: at, color: 'highlight', width: 1, dash: [4, 4] },
      { kind: 'points', xs: [at], ys: [soFar], color: 'reference', radius: 5 },
    ];
  }, [out, fX, at, mass, soFar, showWhole]);

  const rightLayers = useMemo<Layer[]>(() => {
    if (out === 'y') return [{ kind: 'polyline', xs: fY.vs, ys: fY.ys, color: 'secondary', width: 2 }];
    const k = fY.ys.findIndex((y) => y > at);
    const upto = k < 0 ? fY.ys.length : k;
    return [
      { kind: 'polyline', ...(showWhole ? { xs: fY.vs, ys: fY.ys } : { xs: [], ys: [] }), color: 'reference', width: 1.2, opacity: 0.35 },
      { kind: 'polyline', xs: [...fY.vs.slice(0, upto), mass], ys: [...fY.ys.slice(0, upto), at], color: 'reference', width: 2.2 },
      { kind: 'hline', y: at, color: 'highlight', width: 1, dash: [4, 4] },
      { kind: 'points', xs: [soFar], ys: [at], color: 'reference', radius: 5 },
    ];
  }, [out, fY, at, mass, soFar, showWhole]);

  // ---- conditional -------------------------------------------------------

  const condPlot = useMemo(() => {
    const us = linspace(uRange, CURVE_N);
    const om = us.map(otherMarginal(joint, out));
    const cv = cond ? us.map((v) => g(v) / cond.mass) : [];
    const top = Math.max(0.05, ...om, ...cv) * 1.15;
    const layers: Layer[] = [
      { kind: 'area', xs: cond ? us : [], y1: cv, y2: cv.map(() => 0), color: 'fit', opacity: 0.3 },
      { kind: 'polyline', xs: cond ? us : [], ys: cv, color: 'fit', width: 2.2 },
      { kind: 'polyline', xs: us, ys: om, color: 'secondary', width: 1.4, dash: [5, 4] },
    ];
    if (cond) layers.push({ kind: 'vline', x: cond.mean, color: 'fit', width: 1.4 });
    else layers.push({ kind: 'text', x: uRange[0], y: top * 0.8, text: 'no density on this slice to divide by', color: 'muted', dx: 8 });
    return { layers, top };
  }, [uRange, joint, out, cond, g]);

  // ---- words ---------------------------------------------------------------

  const K = out === 'y' ? 'X' : 'Y';
  const U = out === 'y' ? 'Y' : 'X';
  const k = out === 'y' ? 'x' : 'y';
  const u = out === 'y' ? 'y' : 'x';
  const atText = fmt(at, 2);
  const sliceText = out === 'y' ? `f(${atText}, ${u})` : `f(${u}, ${atText})`;

  const readout: ReadoutItem[] = [
    { label: `${k}₀`, value: at, decimals: 2 },
    { label: `f_${K}(${k}₀) so far`, value: clean(soFar), decimals: 4 },
    { label: `f_${K}(${k}₀)`, value: clean(mass), decimals: 4 },
    { label: `E[${U} | ${k}₀]`, value: cond ? clean(cond.mean) : '—', decimals: 3 },
    { label: `sd(${U} | ${k}₀)`, value: cond ? cond.sd : '—', decimals: 3 },
  ];

  return (
    <Stage
      pinned={
        <>
          <div className="joint-grid">
            <div className="plot-pair-cell">
              <Plot2D xDomain={xd} yDomain={[0, topMax]} layers={topLayers} height="fill" margin={TOP_MARGIN} tickCount={2} fixedView />
            </div>
            <div className="joint-corner">
              f_X ↑<br />f_Y →
            </div>
            <div className="plot-pair-cell" ref={mainRef}>
              <Plot2D
                xDomain={xd}
                yDomain={yd}
                layers={mainLayers}
                xLabel="x"
                yLabel="y"
                height="fill"
                margin={MAIN_MARGIN}
                fixedView
                onBackgroundClick={(x, y) => setAt(out === 'y' ? x : y)}
              />
            </div>
            <div className="plot-pair-cell">
              <Plot2D xDomain={[0, rightMax]} yDomain={yd} layers={rightLayers} height="fill" margin={RIGHT_MARGIN} tickCount={2} fixedView />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: '1 1 0', minWidth: 0 }}>
              <StripGraph
                g={g}
                range={uRange}
                t={uNow}
                onT={setU}
                areaColor="reference"
                xLabel={u}
                yLabel={sliceText}
                height={140}
                samples={600}
              />
            </div>
            <div style={{ flex: '1 1 0', minWidth: 0 }}>
              <Plot2D
                xDomain={uRange}
                yDomain={[0, condPlot.top]}
                layers={condPlot.layers}
                xLabel={u}
                yLabel={`f(${u} | ${k}₀)`}
                height={140}
                margin={SIDE_MARGIN}
                tickCount={4}
                fixedView
              />
            </div>
          </div>
          <Readout items={readout} />
          <Formula>
            <Mark color="reference">
              f_{K}({atText}) so far
            </Mark>{' '}
            =
            <Integral from="−∞" to={fmt(uNow, 2)} />
            {sliceText} d{u} = <Mark color="reference">{fmt(soFar, 4)}</Mark>
            <FormulaGap />
            <Mark color="fit">
              f({u} | {atText})
            </Mark>{' '}
            = {sliceText} / {cond ? <Mark color="reference">{fmt(mass, 4)}</Mark> : '0: no density on this slice'}
          </Formula>
        </>
      }
    />
  );
}
