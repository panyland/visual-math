/**
 * Fourier as probing: hold a sinusoid up against the signal and measure how
 * much they agree.
 *
 * Four claims, each visible rather than asserted:
 *
 * 1. Agreement is an area. The strip is x(t) times the probe; where the two
 *    have the same sign the product is positive, where they disagree it is
 *    negative, and the net area (times 2/W) is the correlation a. It fills in
 *    live as t runs through the window.
 * 2. The response answers only at the signal's own frequencies. Sweep ω and
 *    the curve √(a² + b²) is traced out: tall at those frequencies, near zero
 *    everywhere else, and exactly zero at every other whole frequency, because
 *    sinusoids a whole number of cycles apart are orthogonal over the window.
 * 3. One probe is not enough. A cosine alone misses a component a quarter
 *    cycle out of step; the cosine and the sine together make the arrow
 *    (a, b), whose length ignores phase — φ only turns it.
 * 4. The responses are the recipe. At whole frequencies they are the FFT
 *    amplitudes, and the strongest few added back rebuild x, with the Gibbs
 *    overshoot where x jumps.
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
import { signalFunction, WINDOW } from '../signals/periodic';
import { probe, responseCurve, runningProbe } from '../../core/math/signal';
import { fft, fromReal } from '../../core/math/fft';
import { partialSum, sampleWindow } from './probe';

/** Samples of x across the window: every sum on screen is over these. */
const N_SAMPLES = 2048;
const OMEGA_MAX = 24;
const OMEGA_STEP = 0.02;
const OMEGAS = Array.from({ length: Math.round(OMEGA_MAX / OMEGA_STEP) + 1 }, (_, i) => i * OMEGA_STEP);
const MARGIN = { ...defaultMargin, left: 56 };
const PHASOR_MARGIN = { top: 10, right: 10, bottom: 30, left: 38 };

const fmt = (x: number, d = 3) => {
  const v = Math.round(x * 10 ** d) / 10 ** d;
  return (v === 0 ? 0 : v).toFixed(d);
};
/** Rounding noise, such as 1e−18 where a sum cancels exactly, shown as the 0 it is. */
const clean = (x: number) => (Math.abs(x) < 1e-9 ? 0 : x);
const signColor = (x: number) => (Math.abs(x) < 5e-4 ? 'text' : x > 0 ? 'fit' : 'data');

export function View({ params, set }: ViewProps<Params>) {
  const { signal, a1, a2, a3, omega, phi, probeKind, progress, play, sweep, showAll, showFFT, rebuild } = params;
  const both = probeKind === 'both';
  const stripSin = both && params.strip === 'sin';
  const terms = Math.max(1, Math.round(params.terms));

  const x = useMemo(() => signalFunction(signal, [a1, a2, a3]), [signal, a1, a2, a3]);
  const samples = useMemo(() => sampleWindow(x, WINDOW, N_SAMPLES), [x]);
  const t = progress * WINDOW;

  usePlay(play, (p) => set({ progress: Math.round(p * 1000) / 1000 }), 4000);
  usePlay(sweep, (p) => set({ omega: Math.round(p * OMEGA_MAX * 100) / 100 }), 9000);

  const setOmega = useCallback(
    (w: number) => set({ omega: Math.round(Math.min(OMEGA_MAX, Math.max(0, w)) * 100) / 100 }),
    [set],
  );
  const setT = useCallback((v: number) => set({ progress: Math.round((v / WINDOW) * 1000) / 1000 }), [set]);

  // The magnitude response never depends on φ; the cosine-only one does.
  const magnitude = useMemo(() => responseCurve(samples, WINDOW, OMEGAS), [samples]);
  const cosResponse = useMemo(
    () => (both ? null : OMEGAS.map((w) => probe(samples, WINDOW, w, phi).a)),
    [both, samples, phi],
  );
  const curve = useMemo(() => cosResponse ?? Array.from(magnitude), [cosResponse, magnitude]);
  const peak = useMemo(() => Math.max(0.05, ...magnitude), [magnitude]);

  const now = useMemo(() => probe(samples, WINDOW, omega, phi), [samples, omega, phi]);
  const run = useMemo(() => runningProbe(samples, WINDOW, omega, phi), [samples, omega, phi]);
  const idx = Math.round(progress * N_SAMPLES);
  const soFar = { a: run.a[idx], b: run.b[idx] };
  const response = both ? Math.hypot(now.a, now.b) : now.a;

  const rebuilt = useMemo(() => (rebuild ? partialSum(samples, WINDOW, terms, 200) : null), [rebuild, samples, terms]);

  const fftAmps = useMemo(() => {
    if (!showFFT) return null;
    const X = fft(fromReal(samples));
    const ks = Array.from({ length: OMEGA_MAX + 1 }, (_, k) => k);
    return { ks, amps: ks.map((k) => (2 * Math.hypot(X.re[k], X.im[k])) / N_SAMPLES) };
  }, [showFFT, samples]);

  const yMax = useMemo(() => Math.max(1, ...Array.from(samples, Math.abs)) * 1.3, [samples]);

  const topLayers = useMemo<Layer[]>(() => {
    const w = 2 * Math.PI * omega;
    const out: Layer[] = [{ kind: 'hline', y: 0, color: 'axis', width: 1 }];
    if (both) {
      out.push({ kind: 'function', f: (s) => Math.sin(w * s - phi), color: 'secondary', width: 1.4, dash: [6, 4], opacity: 0.8 });
    }
    out.push({ kind: 'function', f: (s) => Math.cos(w * s - phi), color: 'secondary', width: 1.8, opacity: 0.9 });
    out.push({ kind: 'function', f: x, color: 'text', width: 2.2, samples: 2000 });
    if (rebuilt) out.push({ kind: 'function', f: rebuilt.at, color: 'fit', width: 2, samples: 2000 });
    out.push({ kind: 'vline', x: t, color: 'highlight', width: 1.3, dash: [5, 4] });
    return out;
  }, [x, omega, phi, both, rebuilt, t]);

  const product = useMemo(() => {
    const w = 2 * Math.PI * omega;
    return stripSin ? (s: number) => x(s) * Math.sin(w * s - phi) : (s: number) => x(s) * Math.cos(w * s - phi);
  }, [x, omega, phi, stripSin]);

  const respRange = useMemo<[number, number]>(() => (both ? [0, peak * 1.18] : [-peak * 1.18, peak * 1.18]), [both, peak]);

  const respLayers = useMemo<Layer[]>(() => {
    // Plot2D keeps a drag by layer index: every layer before the ω handle is
    // always present, possibly empty, so none can appear mid-drag.
    const upto = Math.min(OMEGAS.length - 1, Math.floor(omega / OMEGA_STEP + 1e-9));
    const tracedX = OMEGAS.slice(0, upto + 1).concat(omega);
    const tracedY = curve.slice(0, upto + 1).concat(response);
    const empty = { xs: [] as number[], ys: [] as number[] };
    const used = rebuilt ? { xs: rebuilt.terms.map((h) => h.k), ys: rebuilt.terms.map((h) => (both ? h.amplitude : probe(samples, WINDOW, h.k, phi).a)) } : empty;
    return [
      { kind: 'hline', y: 0, color: 'axis', width: 1 },
      { kind: 'polyline', ...(showAll ? { xs: OMEGAS, ys: curve } : empty), color: 'reference', width: 1.2, opacity: 0.35 },
      {
        kind: 'polyline',
        ...(both ? empty : { xs: OMEGAS, ys: Array.from(magnitude) }),
        color: 'neutral',
        width: 1,
        dash: [4, 4],
      },
      { kind: 'polyline', xs: tracedX, ys: tracedY, color: 'reference', width: 2.2 },
      {
        kind: 'stems',
        ...(fftAmps ? { xs: fftAmps.ks, ys: fftAmps.amps } : empty),
        color: 'data',
        width: 1.5,
        dot: true,
      },
      { kind: 'points', ...used, color: 'fit', radius: 4.5 },
      { kind: 'vline', x: omega, color: 'highlight', width: 1.2, dash: [5, 4] },
      {
        kind: 'points',
        xs: [omega],
        ys: [response],
        color: 'highlight',
        radius: 6,
        draggable: true,
        onDrag: (_i, w) => setOmega(w),
      },
    ];
  }, [omega, curve, response, showAll, both, magnitude, fftAmps, rebuilt, samples, phi, setOmega]);

  const R = peak * 1.2;
  const phasorLayers = useMemo<Layer[]>(() => {
    const stride = Math.max(1, Math.floor(N_SAMPLES / 600));
    const px: number[] = [];
    const py: number[] = [];
    for (let i = 0; i <= idx; i += stride) {
      px.push(run.a[i]);
      py.push(run.b[i]);
    }
    px.push(soFar.a);
    py.push(soFar.b);
    const out: Layer[] = [
      { kind: 'hline', y: 0, color: 'axis', width: 1 },
      { kind: 'vline', x: 0, color: 'axis', width: 1 },
      { kind: 'polyline', xs: px, ys: py, color: 'highlight', width: 1.2, opacity: 0.6 },
      { kind: 'arrow', x1: 0, y1: 0, x2: now.a, y2: now.b, color: 'reference', width: 2.5, head: 10 },
      { kind: 'arrow', x1: 0, y1: 0, x2: soFar.a, y2: soFar.b, color: 'highlight', width: 1.8, head: 8 },
    ];
    if (!both) {
      out.push({
        kind: 'segments',
        x1: [now.a],
        y1: [now.b],
        x2: [now.a],
        y2: [0],
        color: 'secondary',
        width: 1,
        dash: [3, 3],
      });
      out.push({ kind: 'points', xs: [now.a], ys: [0], color: 'reference', radius: 4 });
    }
    out.push(
      { kind: 'text', x: R, y: 0, text: 'a', color: 'muted', dx: -10, dy: -5 },
      { kind: 'text', x: 0, y: R, text: 'b', color: 'muted', dx: 5, dy: 12 },
    );
    return out;
  }, [run, idx, soFar.a, soFar.b, now, both, R]);

  const readout: ReadoutItem[] = [
    { label: 'ω', value: omega, decimals: 2, unit: 'Hz' },
    { label: 't', value: t, decimals: 3, unit: 's' },
    { label: 'a', value: clean(now.a), decimals: 3 },
  ];
  if (both) {
    readout.push(
      { label: 'b', value: clean(now.b), decimals: 3 },
      { label: '√(a² + b²)', value: clean(Math.hypot(now.a, now.b)), decimals: 3 },
    );
  }

  const q = stripSin ? 'b' : 'a';
  const trig = stripSin ? 'sin' : 'cos';
  const qSoFar = stripSin ? soFar.b : soFar.a;
  const qTotal = stripSin ? now.b : now.a;
  const phiText = Math.abs(phi) < 0.005 ? '' : ` ${phi > 0 ? '−' : '+'} ${fmt(Math.abs(phi), 2)}`;

  return (
    <Stage
      pinned={
        <>
          <Plot2D
            xDomain={[0, WINDOW]}
            yDomain={[-yMax, yMax]}
            layers={topLayers}
            xLabel="t (s)"
            yLabel="x(t)"
            height="fill"
            margin={MARGIN}
            fixedView
          />
          <StripGraph
            g={product}
            range={[0, WINDOW]}
            t={t}
            onT={setT}
            signed
            xLabel="t (s)"
            yLabel={`x·${trig}`}
            height={140}
            samples={1200}
          />
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: '1 1 0', minWidth: 0 }}>
              <Plot2D
                xDomain={[0, OMEGA_MAX]}
                yDomain={respRange}
                layers={respLayers}
                xLabel="probe frequency ω (Hz)"
                yLabel={both ? 'response' : 'a'}
                height={190}
                margin={MARGIN}
                tickCount={6}
                fixedView
                onBackgroundClick={(w) => setOmega(w)}
              />
            </div>
            <div style={{ width: 200, flex: 'none' }}>
              <Plot2D
                xDomain={[-R, R]}
                yDomain={[-R, R]}
                layers={phasorLayers}
                height={190}
                margin={PHASOR_MARGIN}
                equalAspect
                fixedView
                tickCount={3}
              />
            </div>
          </div>
          <Readout items={readout} />
          <Formula>
            <Mark color={signColor(qSoFar)}>{q}</Mark> so far = 2/W·
            <Integral from="0" to={fmt(t, 2)} />
            x(τ)·{trig}(2π·{fmt(omega, 2)}·τ{phiText}) dτ = <Mark color={signColor(qSoFar)}>{fmt(qSoFar)}</Mark>
            <FormulaGap />
            {q} = <Mark color={signColor(qTotal)}>{fmt(qTotal)}</Mark>
            {both && (
              <>
                <FormulaGap />
                √(a² + b²) = <Mark color="reference">{fmt(Math.hypot(now.a, now.b))}</Mark>
              </>
            )}
          </Formula>
        </>
      }
    />
  );
}
