/**
 * Flux across a curve: how much of a flow gets across, Φ = ∫ F·n ds.
 *
 * Five claims, each visible rather than asserted:
 *
 * 1. Only the part of F along the normal crosses the curve. At the point, F is
 *    split by a dashed drop line into (F·n)n, drawn thick, and a part along the
 *    curve that carries nothing across.
 * 2. n is on the right of the direction of travel, n = (y′, −x′)/|r′|. On a
 *    counter-clockwise closed curve it points out, so Φ is the net outflow.
 * 3. Flux adds up F·n over length: with ds = |r′| dt the integrand in t is
 *    F·n |r′| = P·y′ − Q·x′, and the shaded area under the strip fills in to Φ.
 *    The walked path is coloured by the same sign as the strip.
 * 4. Walking the other way turns n round and flips the sign of Φ.
 * 5. A field with no sources (div F = 0: uniform, rotation, whirlpool, …) has
 *    Φ = 0 across every closed curve; orange and blue areas cancel exactly.
 */

import { useCallback, useMemo } from 'react';
import { Plot2D } from '../../core/plot2d/Plot2D';
import type { Layer } from '../../core/plot2d/layers';
import { Readout } from '../../ui/Readout';
import { Stage } from '../../ui/Stage';
import type { ViewProps } from '../types';
import type { Params } from './index';
import {
  curvePresetById,
  nearestParameter,
  readCurveValues,
  sampleCurve,
  writeCurveValues,
  type Curve,
  type CurveValues,
} from '../calculus/curves';
import { fieldById, type Field } from '../calculus/fields';
import { progressAt, reversed, tAt, total } from '../calculus/walk';
import { StripGraph } from '../calculus/StripGraph';
import { Formula, FormulaGap, Integral, Mark } from '../calculus/Formula';
import { usePlay } from '../calculus/usePlay';
import { fluxIntegrand, quiver, rightNormal, signRuns } from './flux';

const VIEW_X: [number, number] = [-3.4, 3.4];
const VIEW_Y: [number, number] = [-2.7, 2.7];

/** Where the quiver is drawn: wider than the view, which equalAspect stretches sideways. */
const QUIVER_GRID = { x: [-7, 7] as [number, number], y: [-4.5, 4.5] as [number, number] };

/** Longest F may be drawn, in data units, before it is drawn at a fraction of its length. */
const ARROW_ROOM = 2;

/** Colour of a crossing: orange toward the n side, blue back, plain text where nothing crosses. */
const signColor = (s: number) => (s > 0 ? 'fit' : s < 0 ? 'data' : 'text');

/**
 * The power of 2 that brings the strongest F along the curve closest to
 * ARROW_ROOM without passing it, so a weak field is still visible and a strong
 * one still fits. One factor for the whole walk.
 */
function fieldScale(field: Field, curve: Curve): number {
  let longest = 0;
  const [a, b] = curve.range;
  for (let i = 0; i <= 200; i++) {
    const [x, y] = curve.r(a + ((b - a) * i) / 200);
    const [P, Q] = field.F(x, y);
    longest = Math.max(longest, Math.hypot(P, Q));
  }
  if (!(longest > 0)) return 1;
  let k = 0;
  while (k < 6 && longest * 2 ** (k + 1) <= ARROW_ROOM) k++;
  while (k > -6 && longest * 2 ** k > ARROW_ROOM) k--;
  return 2 ** k;
}

/** `name` drawn at k times its length: F, 2F, F/2, … */
const scaled = (name: string, k: number) => (k === 1 ? name : k > 1 ? `${k}${name}` : `${name}/${1 / k}`);

/** Fixed decimals, with anything that rounds to zero shown as 0 rather than −0.000. */
/** A label just beyond (x, y) in the unit direction `u`, growing away from the point. */
function labelAt(x: number, y: number, u: [number, number], text: string, color: string): Layer {
  const gap = 12;
  return {
    kind: 'text',
    x,
    y,
    text,
    color,
    dx: u[0] * gap,
    dy: -u[1] * gap,
    align: u[0] > 0.35 ? 'left' : u[0] < -0.35 ? 'right' : 'center',
    baseline: u[1] > 0.35 ? 'bottom' : u[1] < -0.35 ? 'top' : 'middle',
    font: '600 13px ui-monospace, SFMono-Regular, Menlo, monospace',
  };
}

const fmt = (x: number, d = 3) => (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d);

/** Rounding error on an integral that is exactly 0, shown as 0 rather than 1e-16. */
const clean = (x: number) => (Math.abs(x) < 1e-9 ? 0 : x);

/** What to notice for each field, on a closed curve and on an open one. */
const NOTES: Record<string, { closed: string; open: string }> = {
  uniform: {
    closed:
      'The same flow everywhere: what crosses in on one side crosses out on the other, so the orange and blue areas are equal and Φ = 0 for every closed curve. Drag the handles and it stays 0.',
    open: 'Here F·n |r′| = y′, so Φ = y(b) − y(a): only how far the curve rises counts, not its shape. Drag the ends level and Φ = 0.',
  },
  rotation: {
    closed:
      'The flow circles the origin. On a circle about the origin it runs along the curve and nothing crosses: F·n = 0 all the way. Off centre it crosses both ways, but the field has no sources (div F = 0), so what enters leaves: Φ = 0 for every closed curve.',
    open: 'Here F·n |r′| = −(x x′ + y y′), so Φ = ½(|r(a)|² − |r(b)|²): only how far the ends are from the origin counts. Heading away from the origin the path crosses the swirl against n (blue); going round it, nothing crosses.',
  },
  whirlpool: {
    closed:
      'A swirl that fades outward. Like rotation it has no sources (div F = 0), so whatever crosses in crosses out again and Φ = 0 for every closed curve.',
    open: 'Only the ends count again: Φ = ¼(e^(−2|r(b)|²) − e^(−2|r(a)|²)). Heading away from the origin the path crosses the swirl against n (blue); going round it, nothing crosses.',
  },
  fountain: {
    closed:
      'The flow pours out of the origin and fades. On a circle or ellipse that surrounds the origin it leaves through every part: F·n > 0 all the way, so Φ > 0. Drag c until the curve no longer surrounds the origin: now flow enters on one side and leaves on the other, and Φ is what is left over.',
    open: 'The flow heads straight out from the origin, so it crosses the path where the path goes round the origin and runs along it where the path heads straight out. Here the shape matters, not just the ends: div F ≠ 0.',
  },
  sink: {
    closed:
      'Everything flows in toward the origin, faster farther out. div F = −2 everywhere, so round the circle or the ellipse walked counter-clockwise, Φ = −2 × the area inside, wherever the curve sits. While the circle or ellipse surrounds the origin the flow only enters: F·n < 0 all the way. Drag c until it does not: now the flow leaves on the side facing the origin, but less leaves than enters.',
    open: 'The flow heads straight in toward the origin, so it crosses the path where the path goes round the origin and runs along it where the path heads straight in or out. Here the shape matters, not just the ends: div F ≠ 0.',
  },
  saddle: {
    closed:
      'In from above and below, out to the left and right. div F = 0, so what comes in through the top and bottom leaves through the sides: Φ = 0 for every closed curve.',
    open: 'Here F·n |r′| = (x y)′, so Φ = x·y at the end minus x·y at the start: only the ends count.',
  },
  shear: {
    closed:
      'Flow to the right above the x-axis and to the left below it. At each height it crosses in on one side of the curve and out on the other at the same rate (div F = 0), so Φ = 0 for every closed curve.',
    open: 'Here F·n |r′| = y y′, so Φ = ½(y(b)² − y(a)²): only the heights of the ends count.',
  },
};

const GENERIC_NOTE = {
  closed: 'On a closed curve walked counter-clockwise, Φ is the net outflow: what leaves minus what enters.',
  open: 'Φ is the net flow across the curve toward the n side: orange area minus blue area.',
};

const FIGURE_EIGHT_NOTE =
  ' The figure-eight goes round its left loop counter-clockwise and its right loop clockwise, so n points out of one loop and into the other, and Φ is the outflow of the left loop minus that of the right.';

const REVERSED_NOTE =
  'Walked the other way, n is on the other side: every F·n changes sign, orange and blue swap, and Φ flips sign. On the circle and the ellipse n now points in, so Φ is the net inflow.';

export function View({ params, set }: ViewProps<Params>) {
  const { field: fieldId, preset: presetId, reverse, progress, play, showTangential } = params;
  const field = fieldById(fieldId);
  const preset = curvePresetById(presetId);

  const valuesKey = JSON.stringify(readCurveValues(preset, params));
  const values = useMemo<CurveValues>(() => JSON.parse(valuesKey), [valuesKey]);
  const curve = useMemo(() => {
    const base = preset.curve(values);
    return reverse ? reversed(base) : base;
  }, [preset, values, reverse]);

  const [a, b] = curve.range;
  const t = tAt(curve.range, progress);

  const setT = useCallback((next: number) => set({ progress: progressAt(curve.range, next) }), [curve, set]);
  usePlay(play, (p) => set({ progress: Math.round(p * 1000) / 1000 }));

  const g = useMemo(() => fluxIntegrand(field, curve), [field, curve]);
  const total_ = useMemo(() => total(g, a, b), [g, a, b]);
  const soFar = total(g, a, t);

  const here = curve.r(t);
  const F = field.F(here[0], here[1]);
  const n = rightNormal(curve, t);
  const Fn = F[0] * n[0] + F[1] * n[1];
  const k = useMemo(() => fieldScale(field, curve), [field, curve]);

  const path = useMemo(() => sampleCurve(curve, 800), [curve]);
  const arrows = useMemo(() => quiver(field, QUIVER_GRID, 0.45), [field]);

  // |g| this small is rounding error on a field that runs exactly along the curve.
  const zero = useMemo(() => {
    let big = 0;
    for (let i = 0; i <= 100; i++) big = Math.max(big, Math.abs(g(a + ((b - a) * i) / 100)));
    return 1e-9 * (1 + big);
  }, [g, a, b]);

  const layers = useMemo<Layer[]>(() => {
    const out: Layer[] = [];
    for (const q of arrows) out.push({ kind: 'arrow', ...q, color: 'neutral', width: 1.1, head: 6, opacity: 0.4 });

    out.push({ kind: 'polyline', ...path, color: 'neutral', width: 2, opacity: 0.7 });

    // Direction of travel, halfway along.
    const tm = (a + b) / 2;
    const [mx, my] = curve.r(tm);
    const [dx, dy] = curve.dr(tm);
    const dl = Math.hypot(dx, dy) || 1;
    out.push({
      kind: 'arrow',
      x1: mx - (dx / dl) * 0.35,
      y1: my - (dy / dl) * 0.35,
      x2: mx,
      y2: my,
      color: 'text',
      width: 2,
      head: 12,
    });

    const guide = preset.guide?.(values);
    if (guide) {
      out.push({
        kind: 'polyline',
        xs: guide.map((p) => p[0]),
        ys: guide.map((p) => p[1]),
        color: 'neutral',
        width: 1.2,
        dash: [5, 4],
        opacity: 0.6,
      });
    }

    if (t > a) {
      for (const run of signRuns(curve, g, a, t, Math.max(2, Math.ceil(800 * progress)), zero)) {
        out.push({ kind: 'polyline', xs: run.xs, ys: run.ys, color: signColor(run.sign), width: 3.5 });
      }
    }

    const handles = preset.handles.map((h) => h.at(values));
    out.push({
      kind: 'points',
      xs: handles.map((p) => p[0]),
      ys: handles.map((p) => p[1]),
      color: 'text',
      radius: 5,
      draggable: true,
      onDrag: (i, x, y) => {
        const round = (v: number) => Math.round(v * 1000) / 1000;
        set(writeCurveValues(preset, preset.handles[i].drag(values, [round(x), round(y)])));
      },
    });
    preset.handles.forEach((h, i) =>
      out.push({ kind: 'text', x: handles[i][0], y: handles[i][1], text: h.label, color: 'text', dx: 9, dy: -9 }),
    );

    const [px, py] = here;
    const fx = px + k * F[0];
    const fy = py + k * F[1];
    const cx = px + k * Fn * n[0];
    const cy = py + k * Fn * n[1];
    // From F·n rather than g, which is 0 at a cusp where the curve stops though F·n is not.
    const crosses = Math.abs(Fn) > 1e-9 * (1 + Math.hypot(F[0], F[1]));

    const T: [number, number] = [-n[1], n[0]];
    const tangential = (fx - cx) * T[0] + (fy - cy) * T[1];

    if (showTangential) {
      out.push({ kind: 'arrow', x1: px, y1: py, x2: px + fx - cx, y2: py + fy - cy, color: 'neutral', width: 2 });
    }
    out.push({ kind: 'segments', x1: [fx], y1: [fy], x2: [cx], y2: [cy], color: 'text', width: 1.2, dash: [4, 4], opacity: 0.8 });
    if (crosses) {
      out.push({ kind: 'arrow', x1: px, y1: py, x2: cx, y2: cy, color: signColor(Fn), width: 5.5, head: 14 });
    }
    out.push({ kind: 'arrow', x1: px, y1: py, x2: px + n[0], y2: py + n[1], color: 'reference', width: 2 });
    out.push({ kind: 'arrow', x1: px, y1: py, x2: fx, y2: fy, color: 'secondary', width: 2.5 });

    // Labels placed by hand: F, n and (F·n)n are often collinear, and the
    // arrow's own label would stack them on one another.
    // A label on an arrow shorter than this would only crowd the point.
    const labelled = (len: number) => len > 0.15;
    const side = tangential > 0 ? -1 : 1;
    if (showTangential && labelled(Math.abs(tangential))) {
      out.push(labelAt(px + fx - cx, py + fy - cy, [T[0] * Math.sign(tangential), T[1] * Math.sign(tangential)], scaled('(F·T)T', k), 'neutral'));
    }
    if (crosses && labelled(Math.abs(k * Fn))) {
      out.push(labelAt((px + cx) / 2, (py + cy) / 2, [side * T[0], side * T[1]], scaled('(F·n)n', k), signColor(Fn)));
    }
    const Fl = Math.hypot(F[0], F[1]);
    if (labelled(k * Fl)) {
      // Along n, F's label would sit on n's shaft; put it to the side opposite (F·n)n's.
      const beside = Math.abs(tangential) < 0.25 * k * Fl;
      const u: [number, number] = beside ? [-side * T[0], -side * T[1]] : [F[0] / Fl, F[1] / Fl];
      out.push(labelAt(fx, fy, u, scaled('F', k), 'secondary'));
    }
    // Likewise n's label, when F runs along n and would cover it.
    const nBeside = Fl > 0 && Math.abs(tangential) < 0.25 * k * Fl && Math.abs(k * Fn) > 0.5;
    out.push(labelAt(px + n[0], py + n[1], nBeside ? [-side * T[0], -side * T[1]] : n, 'n', 'reference'));

    out.push({
      kind: 'points',
      xs: [px],
      ys: [py],
      color: 'highlight',
      radius: 6,
      draggable: true,
      onDrag: (_i, x, y) => setT(nearestParameter(curve, [x, y], t)),
    });
    return out;
  }, [arrows, path, curve, a, b, preset, values, t, g, progress, zero, here, F, Fn, n, k, showTangential, set, setT]);

  const [aText, bText] = preset.rangeText;
  const tText = fmt(t);
  const note = reverse
    ? REVERSED_NOTE
    : (curve.closed ? (NOTES[field.id] ?? GENERIC_NOTE).closed : (NOTES[field.id] ?? GENERIC_NOTE).open) +
      (preset.id === 'figure-eight' ? FIGURE_EIGHT_NOTE : '');

  return (
    <Stage
      pinned={
        <>
          <Plot2D xDomain={VIEW_X} yDomain={VIEW_Y} layers={layers} xLabel="x" yLabel="y" equalAspect height="fill" />
          <StripGraph g={g} range={curve.range} t={t} onT={setT} signed lineColor="text" xLabel="t" yLabel="F·n |r′|" />
          <Readout
            items={[
              { label: 't', value: t, decimals: 3 },
              { label: 'F·n', value: Fn, decimals: 3 },
              { label: 'Φ(t)  so far', value: clean(soFar), decimals: 3 },
              { label: 'Φ  total', value: clean(total_), decimals: 3 },
            ]}
          />
          <Formula>
            Φ({tText}) = <Integral from={aText} to={tText} />
            <Mark color="secondary">F(r(τ))</Mark>·<Mark color="reference">n(τ)</Mark> |r′(τ)| dτ ={' '}
            <Mark color={signColor(Math.abs(soFar) < 5e-4 ? 0 : soFar)}>{fmt(soFar)}</Mark>
            <FormulaGap />
            Φ = <Integral from={aText} to={bText} />
            <Mark color="secondary">F(r(t))</Mark>·<Mark color="reference">n(t)</Mark> |r′(t)| dt = {fmt(total_)}
          </Formula>
          <div className="note">{note}</div>
        </>
      }
    />
  );
}
