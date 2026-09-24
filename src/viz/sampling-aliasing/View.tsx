/**
 * Sampling and aliasing: what survives of a sinusoid when only its values
 * every 1/fs seconds are kept.
 *
 * Three claims, each visible rather than asserted:
 *
 * 1. Samples cannot tell f from f + k·fs, nor from −f. The top plot draws the
 *    true signal, its samples, and the one signal below fs/2 through those
 *    samples; above the Nyquist frequency the two part company, and the
 *    samples trace the alias.
 * 2. Which alias is a fold. The frequency strip marks f, all its images
 *    |k·fs ± f|, and the Nyquist band [0, fs/2]; exactly one image lands in
 *    the band, and that is what the samples look like.
 * 3. The reconstruction is real, not drawn to order: ideal sinc interpolation
 *    of the samples, shown pulse by pulse on request, and computed as the
 *    band-limited tone with the samples' values (see `reconstructedTone`,
 *    which is tested against a long sinc sum).
 */

import { useCallback, useMemo } from 'react';
import { Plot2D } from '../../core/plot2d/Plot2D';
import type { Layer } from '../../core/plot2d/layers';
import { defaultMargin } from '../../core/plot2d/viewport';
import { Readout, type ReadoutItem } from '../../ui/Readout';
import { Stage } from '../../ui/Stage';
import type { ViewProps } from '../types';
import type { Params } from './index';
import { Formula, FormulaGap, Mark } from '../calculus/Formula';
import {
  apparentFrequency,
  imageFrequencies,
  reconstructedTone,
  sinc,
  toneAt,
  type Tone,
} from '../../core/math/signal';

/** Seconds of signal on screen. */
const WINDOW: [number, number] = [0, 2];
/** The frequency strip's axis, in Hz. Wide enough for f = 30 and its first images at fs = 40. */
const F_AXIS: [number, number] = [0, 45];
const F_MAX = 30;
const FS_MIN = 1;
const FS_MAX = 40;
/** Amplitude of the second tone, so the two are told apart by height as well as colour. */
const A2 = 0.6;

const round1 = (x: number) => Math.round(x * 10) / 10;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const fmt = (x: number, d = 2) => (Math.abs(x) < 5 * 10 ** -(d + 1) ? 0 : x).toFixed(d);

const STRIP_MARGIN = { ...defaultMargin, left: 52 };

/** A dashed arc over the frequency axis, from the true frequency down into the band. */
function foldArc(from: number, to: number, y: number, lift: number): { xs: number[]; ys: number[] } {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= 40; i++) {
    const s = i / 40;
    xs.push(from + (to - from) * s);
    ys.push(y + lift * 4 * s * (1 - s));
  }
  return { xs, ys };
}

/** The zigzag of apparent against true frequency over [0, F_MAX]. Its corners are at multiples of fs/2. */
function foldMap(fs: number): { xs: number[]; ys: number[] } {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let k = 0; k * (fs / 2) <= F_MAX + fs; k++) {
    xs.push((k * fs) / 2);
    ys.push(k % 2 === 0 ? 0 : fs / 2);
  }
  return { xs, ys };
}

export function View({ params, set }: ViewProps<Params>) {
  const { preset, f, phase, f2, fs, showRecon, showSinc } = params;
  const twoTones = preset === 'two';

  const tones = useMemo<Tone[]>(() => {
    const out: Tone[] = [{ amplitude: 1, frequency: f, phase }];
    if (twoTones) out.push({ amplitude: A2, frequency: f2, phase: 0 });
    return out;
  }, [f, phase, f2, twoTones]);

  const recon = useMemo(() => tones.map((t) => reconstructedTone(t, fs)), [tones, fs]);
  const x = useCallback((t: number) => tones.reduce((s, tone) => s + toneAt(tone, t), 0), [tones]);
  const xr = useCallback((t: number) => recon.reduce((s, tone) => s + toneAt(tone, t), 0), [recon]);

  const fa = apparentFrequency(f, fs);
  const fa2 = apparentFrequency(f2, fs);
  const yMax = twoTones ? 1 + A2 : 1;

  const samples = useMemo(() => {
    const ts: number[] = [];
    const vs: number[] = [];
    const k0 = Math.ceil(WINDOW[0] * fs - 1e-9);
    const k1 = Math.floor(WINDOW[1] * fs + 1e-9);
    for (let k = k0; k <= k1; k++) {
      ts.push(k / fs);
      vs.push(x(k / fs));
    }
    return { ts, vs };
  }, [fs, x]);

  const timeLayers = useMemo<Layer[]>(() => {
    const out: Layer[] = [{ kind: 'hline', y: 0, color: 'axis', width: 1 }];
    if (showSinc) {
      // Pulses from samples a little beyond the window too, since their tails reach into it.
      const k0 = Math.ceil((WINDOW[0] - 0.5) * fs);
      const k1 = Math.floor((WINDOW[1] + 0.5) * fs);
      for (let k = k0; k <= k1; k++) {
        const v = x(k / fs);
        out.push({ kind: 'function', f: (t) => v * sinc(fs * t - k), color: 'secondary', width: 1, opacity: 0.45 });
      }
    }
    // The reconstruction goes underneath, wider, so where it coincides with
    // x(t) the blue line is seen running along the middle of the orange one.
    if (showRecon) out.push({ kind: 'function', f: xr, color: 'fit', width: 4, opacity: 0.85 });
    out.push({ kind: 'function', f: x, color: 'data', width: 1.8 });
    out.push({ kind: 'stems', xs: samples.ts, ys: samples.vs, color: 'highlight', width: 1.5, dot: true });
    out.push({
      kind: 'points',
      xs: samples.ts,
      ys: samples.vs,
      color: 'highlight',
      radius: 3.5,
    });
    return out;
  }, [x, xr, fs, samples, showRecon, showSinc]);

  const setF = useCallback((v: number) => set({ f: round1(clamp(v, 0, F_MAX)) }), [set]);
  const setFs = useCallback((v: number) => set({ fs: round1(clamp(v, FS_MIN, FS_MAX)) }), [set]);

  const freqLayers = useMemo<Layer[]>(() => {
    // Plot2D remembers a drag by layer index, so every layer before the two
    // handles must be there in every state: a count that changed mid-drag (a
    // new multiple of fs coming into view, f crossing into the band) would
    // hand the drag to a different layer. What varies in number goes after.
    const multiples: number[] = [];
    for (let k = 1; k * fs <= F_AXIS[1]; k++) multiples.push(k * fs);
    const imgs = imageFrequencies(f, fs, F_AXIS[1]);
    const noArc = { xs: [] as number[], ys: [] as number[] };
    const out: Layer[] = [
      { kind: 'area', xs: [0, fs / 2], y1: [1.7, 1.7], y2: [0, 0], color: 'reference', opacity: 0.13 },
      { kind: 'vline', x: fs / 2, color: 'reference', width: 1.5 },
      {
        kind: 'segments',
        x1: multiples,
        y1: multiples.map(() => 0),
        x2: multiples,
        y2: multiples.map(() => 1.7),
        color: 'neutral',
        width: 1,
        dash: [4, 4],
      },
      { kind: 'stems', xs: imgs, ys: imgs.map(() => 0.5), color: 'neutral', width: 1.5, dot: true },
    ];

    if (twoTones) {
      const imgs2 = imageFrequencies(f2, fs, F_AXIS[1]);
      out.push(
        { kind: 'stems', xs: imgs2, ys: imgs2.map(() => 0.3), color: 'secondary', width: 1, opacity: 0.6 },
        { kind: 'stems', xs: [f2, fa2], ys: [0.8, 0.8], color: 'secondary', width: 2.5, dot: true },
        {
          kind: 'polyline',
          ...(Math.abs(f2 - fa2) > 1e-9 ? foldArc(f2, fa2, 0.8, 0.22) : noArc),
          color: 'secondary',
          width: 1.2,
          dash: [4, 3],
        },
      );
    }

    out.push(
      { kind: 'stems', xs: [fa], ys: [1], color: 'fit', width: 3 },
      {
        kind: 'polyline',
        ...(Math.abs(f - fa) > 1e-9 ? foldArc(f, fa, 1, 0.25) : noArc),
        color: 'highlight',
        width: 1.5,
        dash: [5, 4],
      },
      { kind: 'stems', xs: [f], ys: [1], color: 'data', width: 3 },
      { kind: 'points', xs: [fa], ys: [1], color: 'fit', radius: 4 },
      {
        kind: 'points',
        xs: [f],
        ys: [1],
        color: 'data',
        radius: 6,
        draggable: true,
        onDrag: (_i, px) => setF(px),
      },
      {
        kind: 'points',
        xs: [fs / 2],
        ys: [1.45],
        color: 'text',
        radius: 6,
        draggable: true,
        onDrag: (_i, px) => setFs(2 * px),
      },
      { kind: 'text', x: fs / 2, y: 1.45, text: 'fs/2', color: 'text', dx: 9, dy: 4 },
    );
    for (const [k, m] of multiples.entries()) {
      out.push({ kind: 'text', x: m, y: 1.6, text: k === 0 ? 'fs' : `${k + 1}fs`, color: 'muted', dx: 4, dy: 12 });
    }
    if (Math.abs(f - fa) > 1e-9) {
      out.push(
        { kind: 'text', x: f, y: 1, text: 'f', color: 'data', dx: 8, dy: 14 },
        { kind: 'text', x: fa, y: 1, text: 'f_a', color: 'fit', dx: 7, dy: 14 },
      );
    } else {
      out.push({ kind: 'text', x: f, y: 1, text: 'f = f_a', color: 'data', dx: 8, dy: 14 });
    }
    return out;
  }, [f, fa, fs, f2, fa2, twoTones, setF, setFs]);

  const foldLayers = useMemo<Layer[]>(() => {
    const out: Layer[] = [
      { kind: 'hline', y: fs / 2, color: 'reference', width: 1, dash: [5, 4] },
      { kind: 'polyline', ...foldMap(fs), color: 'text', width: 1.8 },
    ];
    if (twoTones) {
      out.push({ kind: 'points', xs: [f2], ys: [fa2], color: 'secondary', radius: 5 });
    }
    out.push(
      { kind: 'segments', x1: [f, 0], y1: [0, fa], x2: [f, f], y2: [fa, fa], color: 'highlight', width: 1, dash: [3, 3] },
      {
        kind: 'points',
        xs: [f],
        ys: [fa],
        color: 'data',
        radius: 6,
        draggable: true,
        onDrag: (_i, px) => setF(px),
      },
    );
    return out;
  }, [f, fa, f2, fa2, fs, twoTones, setF]);

  const n = Math.round(f / fs);
  const aliased = 2 * f > fs + 1e-9;
  const onEdge = Math.abs(2 * f - fs) < 1e-9;

  const readout: ReadoutItem[] = [
    { label: 'f', value: f, decimals: 1, unit: 'Hz' },
    { label: 'fs', value: fs, decimals: 1, unit: 'Hz' },
    { label: 'Nyquist fs/2', value: fs / 2, decimals: 2, unit: 'Hz' },
    { label: 'apparent f_a', value: fa, decimals: 2, unit: 'Hz' },
  ];
  if (twoTones) {
    readout.push(
      { label: 'f₂', value: f2, decimals: 1, unit: 'Hz' },
      { label: 'apparent f₂', value: fa2, decimals: 2, unit: 'Hz' },
    );
  }

  const verdict = onEdge
    ? 'fs = 2f exactly: what survives depends on φ'
    : aliased
      ? `fs < 2f = ${fmt(2 * f, 1)}: aliased`
      : `fs > 2f = ${fmt(2 * f, 1)}: kept`;

  return (
    <Stage
      pinned={
        <>
          <Plot2D
            xDomain={WINDOW}
            yDomain={[-yMax * 1.3, yMax * 1.3]}
            layers={timeLayers}
            xLabel="t (s)"
            yLabel="x(t)"
            height="fill"
          />
          <Plot2D
            xDomain={F_AXIS}
            yDomain={[0, 1.62]}
            layers={freqLayers}
            xLabel="frequency (Hz)"
            height={170}
            margin={STRIP_MARGIN}
            tickCount={9}
            fixedView
          />
          <Readout items={readout} />
          <Formula>
            <Mark color="fit">f_a</Mark> = |<Mark color="data">f</Mark> − fs·round(f/fs)| = |
            <Mark color="data">{fmt(f, 1)}</Mark> − {fmt(fs, 1)}·{n}| = <Mark color="fit">{fmt(fa)} Hz</Mark>
            <FormulaGap />
            <Mark color={onEdge ? 'highlight' : aliased ? 'residual' : 'reference'}>{verdict}</Mark>
          </Formula>
        </>
      }
      scrolling={
        <Plot2D
          xDomain={[0, F_MAX]}
          yDomain={[0, (fs / 2) * 1.18]}
          layers={foldLayers}
          xLabel="true frequency f (Hz)"
          yLabel="apparent f_a (Hz)"
          height={180}
          margin={STRIP_MARGIN}
          tickCount={6}
          fixedView
        />
      }
    />
  );
}
