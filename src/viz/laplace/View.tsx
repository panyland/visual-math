/**
 * Laplace as probing: the Fourier probe, allowed to grow or decay.
 *
 * Four claims, each visible rather than asserted:
 *
 * 1. X(s) is still an agreement summed up. The strip is x(t) times one part
 *    of e^(−st), and its signed area fills in live as t runs.
 * 2. σ decides whether there is an answer. A probe that dies faster than the
 *    signal's slowest mode tames it, and the running arrow spirals in to a
 *    number; one that does not lets the product run away, and the arrow
 *    spirals out. That boundary is the edge of the region of convergence.
 * 3. Poles are the signal's own modes. At s = σ₀ + jω₀ the probe e^(−st)
 *    exactly undoes e^(σ₀t)cos(ω₀t): the product stops decaying and stops
 *    oscillating, nothing cancels, and |X| is infinite.
 * 4. Fourier is one line of this plane. Along σ = 0 the probe neither grows
 *    nor decays; the slice there is the Fourier response, and it only exists
 *    when that line lies inside the region of convergence.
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
import { StripGraph } from '../calculus/StripGraph';
import { usePlay } from '../calculus/usePlay';
import {
  type C,
  evalSignal,
  poles as polesOf,
  rocAbscissa,
  runningTransform,
  sampleCausal,
  transform,
  transformText,
  zeros as zerosOf,
} from '../../core/math/laplace';
import { buildSignal } from './signals';

/** The window: seconds of signal drawn, and integrated over for the running arrow. */
const T = 6;
const N_SAMPLES = 3000;
const SIGMA: [number, number] = [-3, 2];
const OMEGA: [number, number] = [-8, 8];
const HEAT_NX = 151;
const HEAT_NY = 241;
/** log₁₀|X| is clipped to this range for colour, so a pole does not wash the plane out. */
const HEAT_RANGE: [number, number] = [-1.3, 0.8];
const SLICE_N = 801;
const MARGIN = { ...defaultMargin, left: 48 };
const PHASOR_MARGIN = { top: 10, right: 10, bottom: 30, left: 38 };

const fmt = (x: number, d = 3) => {
  const v = Math.round(x * 10 ** d) / 10 ** d;
  return (v === 0 ? 0 : v).toFixed(d);
};
const clean = (x: number) => (Math.abs(x) < 1e-9 ? 0 : x);
const signColor = (x: number) => (Math.abs(x) < 5e-4 ? 'text' : x > 0 ? 'fit' : 'data');
const complexText = (z: C, d = 3) => `${fmt(z[0], d)} ${z[1] < 0 ? '−' : '+'} j${fmt(Math.abs(z[1]), d)}`;
const round2 = (v: number) => Math.round(v * 100) / 100;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function View({ params, set }: ViewProps<Params>) {
  const { signal, sigma0, omega0, sigma, omega, progress, play, sweep, showHeat } = params;
  const stripIm = params.strip === 'im';
  const s: C = useMemo(() => [sigma, omega], [sigma, omega]);
  const t = progress * T;

  const sig = useMemo(() => buildSignal(signal, sigma0, omega0), [signal, sigma0, omega0]);
  const x = useCallback((tt: number) => evalSignal(sig, tt), [sig]);
  const samples = useMemo(() => sampleCausal(sig, T, N_SAMPLES), [sig]);

  const edge = useMemo(() => rocAbscissa(sig), [sig]);
  const inRoc = sigma > edge;
  const poles = useMemo(() => polesOf(sig), [sig]);
  const zeros = useMemo(() => zerosOf(sig, OMEGA[1]), [sig]);
  const X = useMemo(() => transform(sig, s), [sig, s]);
  const absX = Math.hypot(X[0], X[1]);

  usePlay(play, (p) => set({ progress: Math.round(p * 1000) / 1000 }), 5000);
  usePlay(sweep, (p) => set({ omega: round2(p * OMEGA[1]) }), 8000);

  const setS = useCallback(
    (a: number, b: number) =>
      set({ sigma: round2(clamp(a, SIGMA[0], SIGMA[1])), omega: round2(clamp(b, OMEGA[0], OMEGA[1])) }),
    [set],
  );
  const setOmega = useCallback((b: number) => set({ omega: round2(clamp(b, OMEGA[0], OMEGA[1])) }), [set]);
  const setT = useCallback((v: number) => set({ progress: Math.round((v / T) * 1000) / 1000 }), [set]);

  // ---- the s-plane -------------------------------------------------------

  const heat = useMemo(() => {
    const z: number[][] = [];
    for (let j = 0; j < HEAT_NY; j++) {
      const w = OMEGA[0] + ((OMEGA[1] - OMEGA[0]) * j) / (HEAT_NY - 1);
      const row: number[] = [];
      for (let i = 0; i < HEAT_NX; i++) {
        const a = SIGMA[0] + ((SIGMA[1] - SIGMA[0]) * i) / (HEAT_NX - 1);
        const v = transform(sig, [a, w]);
        const m = Math.log10(Math.hypot(v[0], v[1]));
        row.push(Number.isFinite(m) ? clamp(m, HEAT_RANGE[0], HEAT_RANGE[1]) : m > 0 ? HEAT_RANGE[1] : HEAT_RANGE[0]);
      }
      z.push(row);
    }
    return z;
  }, [sig]);

  const planeLayers = useMemo<Layer[]>(() => {
    // Plot2D keeps a drag by layer index: every layer before the s handle is
    // always present, possibly empty, so none can appear mid-drag.
    const empty = { xs: [] as number[], ys: [] as number[] };
    // Pole crosses, sized as a fraction of each axis so they read square-ish.
    const hx = (SIGMA[1] - SIGMA[0]) * 0.022;
    const hy = (OMEGA[1] - OMEGA[0]) * 0.022;
    const cross = { x1: [] as number[], y1: [] as number[], x2: [] as number[], y2: [] as number[] };
    for (const [a, b] of poles) {
      cross.x1.push(a - hx, a - hx);
      cross.y1.push(b - hy, b + hy);
      cross.x2.push(a + hx, a + hx);
      cross.y2.push(b + hy, b - hy);
    }
    const dim = Number.isFinite(edge) && edge > SIGMA[0];
    const e = Math.min(edge, SIGMA[1]);
    return [
      { kind: 'heatmap', z: heat, xDomain: SIGMA, yDomain: OMEGA, zDomain: HEAT_RANGE, opacity: showHeat ? 0.85 : 0 },
      {
        kind: 'polygon',
        ...(dim ? { xs: [SIGMA[0], e, e, SIGMA[0]], ys: [OMEGA[0], OMEGA[0], OMEGA[1], OMEGA[1]] } : empty),
        color: 'bg',
        stroke: 'none',
        opacity: 0.6,
      },
      { kind: 'hline', y: 0, color: 'axis', width: 1 },
      { kind: 'vline', x: 0, color: 'reference', width: 1.6, opacity: 0.8 },
      { kind: 'vline', x: dim ? e : SIGMA[0] - 1, color: 'text', width: 1.5, dash: [6, 5] },
      { kind: 'vline', x: sigma, color: 'highlight', width: 1, dash: [3, 4], opacity: 0.6 },
      { kind: 'segments', ...cross, color: 'residual', width: 2.5 },
      { kind: 'points', xs: zeros.map((z) => z[0]), ys: zeros.map((z) => z[1]), color: 'fit', radius: 5, hollow: true },
      {
        kind: 'text',
        x: dim ? e : SIGMA[0],
        y: OMEGA[1],
        text: dim ? 'ROC →' : 'ROC: the whole plane',
        color: 'text',
        dx: 6,
        dy: 14,
      },
      { kind: 'text', x: 0, y: OMEGA[0], text: 'σ = 0', color: 'reference', dx: 5, dy: -6 },
      {
        kind: 'points',
        xs: [sigma],
        ys: [omega],
        color: 'highlight',
        radius: 6.5,
        draggable: true,
        onDrag: (_i, a, b) => setS(a, b),
      },
    ];
  }, [heat, showHeat, poles, zeros, edge, sigma, omega, setS]);

  // ---- the signal and the probe -----------------------------------------

  const yMax = useMemo(() => Math.max(1, ...Array.from(samples, Math.abs)) * 1.25, [samples]);

  const timeLayers = useMemo<Layer[]>(() => {
    const env = (tt: number) => Math.exp(-sigma * tt);
    return [
      { kind: 'hline', y: 0, color: 'axis', width: 1 },
      { kind: 'function', f: env, color: 'neutral', width: 1, dash: [3, 4], opacity: 0.7 },
      { kind: 'function', f: (tt) => -env(tt), color: 'neutral', width: 1, dash: [3, 4], opacity: 0.7 },
      {
        kind: 'function',
        f: (tt) => -env(tt) * Math.sin(omega * tt),
        color: 'secondary',
        width: 1.4,
        dash: [6, 4],
        opacity: stripIm ? 0.9 : 0.45,
      },
      {
        kind: 'function',
        f: (tt) => env(tt) * Math.cos(omega * tt),
        color: 'secondary',
        width: 1.8,
        opacity: stripIm ? 0.45 : 0.9,
      },
      { kind: 'function', f: x, color: 'text', width: 2.2, samples: 1500 },
      { kind: 'vline', x: t, color: 'highlight', width: 1.3, dash: [5, 4] },
    ];
  }, [sigma, omega, stripIm, x, t]);

  const product = useMemo(
    () =>
      stripIm
        ? (tt: number) => -x(tt) * Math.exp(-sigma * tt) * Math.sin(omega * tt)
        : (tt: number) => x(tt) * Math.exp(-sigma * tt) * Math.cos(omega * tt),
    [x, sigma, omega, stripIm],
  );

  // ---- the slice through s, and the running arrow -----------------------

  const slice = useMemo(() => {
    const ws: number[] = [];
    const ms: number[] = [];
    for (let i = 0; i < SLICE_N; i++) {
      const w = OMEGA[0] + ((OMEGA[1] - OMEGA[0]) * i) / (SLICE_N - 1);
      const v = transform(sig, [sigma, w]);
      ws.push(w);
      ms.push(Math.hypot(v[0], v[1]));
    }
    return { ws, ms };
  }, [sig, sigma]);

  const sliceTop = useMemo(() => {
    const finite = slice.ms.filter(Number.isFinite);
    return clamp(Math.max(0, ...finite), 0.2, 6) * 1.15;
  }, [slice]);

  const sliceLayers = useMemo<Layer[]>(
    () => [
      { kind: 'hline', y: 0, color: 'axis', width: 1 },
      { kind: 'vline', x: 0, color: 'axis', width: 1, opacity: 0.6 },
      {
        kind: 'polyline',
        xs: slice.ws,
        ys: slice.ms,
        color: inRoc ? 'reference' : 'neutral',
        width: inRoc ? 2.2 : 1.6,
        dash: inRoc ? undefined : [5, 4],
      },
      { kind: 'vline', x: omega, color: 'highlight', width: 1.2, dash: [5, 4] },
      {
        kind: 'points',
        xs: [omega],
        ys: [Math.min(absX, sliceTop * 2)],
        color: 'highlight',
        radius: 6,
        draggable: true,
        onDrag: (_i, w) => setOmega(w),
      },
    ],
    [slice, inRoc, omega, absX, sliceTop, setOmega],
  );

  const run = useMemo(() => runningTransform(samples, T, s), [samples, s]);
  const idx = Math.round(progress * N_SAMPLES);
  const soFar: C = [run.re[idx], run.im[idx]];

  const R = useMemo(() => {
    let m = inRoc && Number.isFinite(absX) ? absX : 0;
    for (let i = 0; i <= N_SAMPLES; i += 10) m = Math.max(m, Math.hypot(run.re[i], run.im[i]));
    return Math.max(0.05, m) * 1.15;
  }, [run, inRoc, absX]);

  const phasorLayers = useMemo<Layer[]>(() => {
    const stride = Math.max(1, Math.floor(N_SAMPLES / 800));
    const px: number[] = [];
    const py: number[] = [];
    for (let i = 0; i <= idx; i += stride) {
      px.push(run.re[i]);
      py.push(run.im[i]);
    }
    px.push(run.re[idx]);
    py.push(run.im[idx]);
    const out: Layer[] = [
      { kind: 'hline', y: 0, color: 'axis', width: 1 },
      { kind: 'vline', x: 0, color: 'axis', width: 1 },
      { kind: 'polyline', xs: px, ys: py, color: 'highlight', width: 1.2, opacity: 0.6 },
    ];
    if (inRoc && Number.isFinite(absX)) {
      out.push({ kind: 'arrow', x1: 0, y1: 0, x2: X[0], y2: X[1], color: 'reference', width: 2.5, head: 10 });
    }
    out.push(
      { kind: 'arrow', x1: 0, y1: 0, x2: run.re[idx], y2: run.im[idx], color: 'highlight', width: 1.8, head: 8 },
      { kind: 'text', x: R, y: 0, text: 'Re', color: 'muted', dx: -18, dy: -5 },
      { kind: 'text', x: 0, y: R, text: 'Im', color: 'muted', dx: 5, dy: 12 },
    );
    return out;
  }, [run, idx, inRoc, absX, X, R]);

  // ---- numbers ----------------------------------------------------------

  const readout: ReadoutItem[] = [
    { label: 's', value: complexText(s, 2) },
    { label: 't', value: t, decimals: 3, unit: 's' },
    { label: 'X so far', value: complexText([clean(soFar[0]), clean(soFar[1])]) },
    { label: 'X(s)', value: inRoc ? complexText([clean(X[0]), clean(X[1])]) : 'diverges' },
    { label: '|X(s)|', value: inRoc ? clean(absX) : '—', decimals: 3 },
    { label: 'ROC', value: Number.isFinite(edge) ? `σ > ${fmt(edge, 2)}` : 'all s' },
  ];

  const part = stripIm ? 'Im X' : 'Re X';
  const partSoFar = stripIm ? soFar[1] : soFar[0];
  const decay = Math.abs(sigma) < 0.005 ? '' : `e^(${sigma > 0 ? '−' : ''}${fmt(Math.abs(sigma), 2)}τ)·`;
  const trig = stripIm ? `(−sin ${fmt(omega, 2)}τ)` : `cos(${fmt(omega, 2)}τ)`;

  return (
    <Stage
      pinned={
        <>
          <div className="plot-pair">
            <div className="plot-pair-cell">
              <div className="plot-caption">the s-plane: drag the probe s</div>
              <Plot2D
                xDomain={SIGMA}
                yDomain={OMEGA}
                layers={planeLayers}
                xLabel="σ (1/s)"
                yLabel="ω (rad/s)"
                height="fill"
                margin={MARGIN}
                fixedView
                onBackgroundClick={(a, b) => setS(a, b)}
              />
            </div>
            <div className="plot-pair-cell">
              <div className="plot-caption">the signal x(t) and the probe e^(−st)</div>
              <Plot2D
                xDomain={[0, T]}
                yDomain={[-yMax, yMax]}
                layers={timeLayers}
                xLabel="t (s)"
                yLabel="x(t)"
                height="fill"
                margin={MARGIN}
                fixedView
              />
            </div>
          </div>
          <StripGraph
            g={product}
            range={[0, T]}
            t={t}
            onT={setT}
            signed
            xLabel="t (s)"
            yLabel={stripIm ? '−x·e^(−σt)·sin' : 'x·e^(−σt)·cos'}
            height={130}
            samples={1200}
          />
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: '1 1 0', minWidth: 0 }}>
              <Plot2D
                xDomain={OMEGA}
                yDomain={[0, sliceTop]}
                layers={sliceLayers}
                xLabel={`ω (rad/s), along σ = ${fmt(sigma, 2)}`}
                yLabel="|X(σ + jω)|"
                height={170}
                margin={MARGIN}
                tickCount={6}
                fixedView
                onBackgroundClick={(w) => setOmega(w)}
              />
            </div>
            <div style={{ width: 190, flex: 'none' }}>
              <Plot2D
                xDomain={[-R, R]}
                yDomain={[-R, R]}
                layers={phasorLayers}
                height={170}
                margin={PHASOR_MARGIN}
                equalAspect
                fixedView
                tickCount={3}
              />
            </div>
          </div>
          <Readout items={readout} />
          <Formula>
            <Mark color={signColor(partSoFar)}>{part}</Mark> so far =
            <Integral from="0" to={fmt(t, 2)} />
            x(τ)·{decay}
            {trig} dτ = <Mark color={signColor(partSoFar)}>{fmt(partSoFar)}</Mark>
            <FormulaGap />
            X(s) = {transformText(sig)} ={' '}
            {inRoc ? (
              <Mark color="reference">{complexText(X)}</Mark>
            ) : (
              <Mark color="residual">diverges here (σ ≤ {fmt(edge, 2)})</Mark>
            )}
          </Formula>
        </>
      }
    />
  );
}
