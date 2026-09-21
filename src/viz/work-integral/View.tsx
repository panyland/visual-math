/**
 * Work along a curve: a field pushes on a point as it walks, and only the push
 * along the path counts.
 *
 * Five claims, each visible rather than asserted:
 *
 * 1. At each moment only the part of F along the direction of travel does
 *    work. F is split at the point into (F·T)T along the path, the thick
 *    arrow, and the rest across it, the dashed drop line, which does nothing.
 * 2. Work is that push times the speed, added up over time:
 *    W = ∫ₐᵇ F(r(t))·r′(t) dt. The strip graph is the integrand and its
 *    shaded area fills in as the point walks.
 * 3. The sign is local and cancels. The walked path and the strip are orange
 *    where F helps and blue where it fights, and W(t) is orange minus blue.
 * 4. Direction matters: walking the same path backwards negates r′ at every
 *    point, so every contribution and W change sign.
 * 5. For a conservative field W depends only on the ends, and is 0 round a
 *    closed curve; otherwise the route matters. The segment and the Bézier
 *    start on the same ends to compare.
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
  type CurveValues,
} from '../calculus/curves';
import { fieldById, type Field } from '../calculus/fields';
import { progressAt, reversed, tAt, total } from '../calculus/walk';
import { StripGraph } from '../calculus/StripGraph';
import { Formula, FormulaGap, Integral, Mark } from '../calculus/Formula';
import { usePlay } from '../calculus/usePlay';
import { halvings, quiver, signedRuns, unitTangent, workIntegrand } from './work';

/** The requested view. Every preset's default shape fits inside with room for its arrows. */
const VIEW_X: [number, number] = [-3.4, 3.4];
const VIEW_Y: [number, number] = [-2.7, 2.7];

/** The quiver covers more than the view, so a pan or a wide screen does not run off its edge. */
const QUIVER_EXTENT = { x: [-8, 8] as [number, number], y: [-6, 6] as [number, number] };
const QUIVER_SPACING = 0.5;

/** Longest F may be drawn, in data units, before it is drawn at a fraction of its length. */
const ARROW_ROOM = 2;

/** Handles land on multiples of this, so two curves can be given exactly the same ends. */
const SNAP = 0.05;

/** Where along the path, as a fraction of [a, b], its direction arrowheads sit. */
const HEADS = [0.25, 0.75];

/** Rounded to the 3 decimals shown, with −0 made 0, so a value that prints as 0.000 is 0 in colour too. */
const round3 = (x: number) => {
  const v = Math.round(x * 1000) / 1000;
  return v === 0 ? 0 : v;
};
const fmt = (x: number) => round3(x).toFixed(3);
const signColor = (x: number) => (round3(x) > 0 ? 'fit' : round3(x) < 0 ? 'data' : 'text');
const RUN_COLOR = { 1: 'fit', 0: 'text', [-1]: 'data' } as const;

/** What the field says about path dependence. */
function fieldNote(field: Field, closed: boolean): string {
  const specific: Record<string, string> = {
    uniform: 'F = (1, 0) is the gradient of f = x, so W = x(end) − x(start): along a segment, Δx.',
    fountain: 'The fountain is the gradient of f = −e^(−2(x² + y²))/4.',
    rotation:
      'curl F = 2 everywhere, so round a loop walked once counter-clockwise, W = 2 × the area inside (Green’s theorem): 2πR² for the circle, 2πAB for the ellipse.',
    whirlpool: 'Its curl is positive near the centre and negative further out, so a loop can enclose some of each.',
  };
  const general = field.conservative
    ? `F is conservative: F = ∇f for a function f, so W = f(end) − f(start). Only the two ends matter, not the route${
        closed ? ', and round a closed curve like this one W = 0.' : '.'
      } The segment and the Bézier start with the same ends: switch between them and W stays the same.`
    : `F is not conservative (its curl is not zero everywhere), so W depends on the route${
        closed ? ', and round a closed curve it need not be 0.' : '.'
      } The segment and the Bézier start with the same ends: switch between them and W changes.`;
  return specific[field.id] ? `${general} ${specific[field.id]}` : general;
}

const REVERSED_NOTE =
  'Reversed: the same path from the other end. The velocity points the other way at every point, so F·r′ changes sign everywhere, orange and blue swap, and W is negated.';

export function View({ params, set }: ViewProps<Params>) {
  const { field: fieldId, preset: presetId, progress, play, reverse } = params;
  const preset = curvePresetById(presetId);
  const field = fieldById(fieldId);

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

  const g = useMemo(() => workIntegrand(field, curve), [field, curve]);
  const W = useMemo(() => total(g, a, b), [g, a, b]);
  const Wt = total(g, a, t);

  const here = useMemo(() => curve.r(t), [curve, t]);
  const T = useMemo(() => unitTangent(curve, t), [curve, t]);
  const F = useMemo(() => field.F(here[0], here[1]), [field, here]);
  const FT = F[0] * T[0] + F[1] * T[1];

  // One factor for the whole walk, so F's length can be compared from one moment to the next.
  const fHalvings = useMemo(() => {
    let longest = 0;
    for (let i = 0; i <= 200; i++) {
      const [x, y] = curve.r(a + ((b - a) * i) / 200);
      const [p, q] = field.F(x, y);
      longest = Math.max(longest, Math.hypot(p, q));
    }
    return halvings(longest, ARROW_ROOM);
  }, [curve, field, a, b]);

  // Below this |g| counts as zero: a field at right angles to the path, up to rounding.
  const zero = useMemo(() => {
    let largest = 0;
    for (let i = 0; i <= 200; i++) largest = Math.max(largest, Math.abs(g(a + ((b - a) * i) / 200)));
    return 1e-9 * Math.max(1, largest);
  }, [g, a, b]);

  const arrows = useMemo(() => quiver(field, QUIVER_EXTENT, { x: VIEW_X, y: VIEW_Y }, QUIVER_SPACING), [field]);
  const path = useMemo(() => sampleCurve(curve, 800), [curve]);

  const layers = useMemo<Layer[]>(() => {
    const out: Layer[] = [];
    for (const q of arrows) {
      // Too short to see as an arrow; drawn, it would be a dot that reads as a point of its own.
      if (Math.hypot(q.x2 - q.x1, q.y2 - q.y1) < 0.03) continue;
      out.push({ kind: 'arrow', ...q, color: 'neutral', width: 1, head: 5, opacity: 0.4 });
    }

    out.push({ kind: 'polyline', ...path, color: 'neutral', width: 2, opacity: 0.7 });

    const guide = preset.guide?.(values);
    if (guide) {
      out.push({
        kind: 'polyline',
        xs: guide.map((p) => p[0]),
        ys: guide.map((p) => p[1]),
        color: 'neutral',
        width: 1.2,
        dash: [5, 4],
        opacity: 0.8,
      });
    }

    for (const run of signedRuns(curve, g, a, t, Math.max(2, Math.ceil(800 * progress)), zero)) {
      out.push({ kind: 'polyline', xs: run.xs, ys: run.ys, color: RUN_COLOR[run.sign], width: 4 });
    }

    for (const f of HEADS) {
      const s = tAt(curve.range, f);
      const [x, y] = curve.r(s);
      const [tx, ty] = unitTangent(curve, s);
      out.push({ kind: 'arrow', x1: x - 0.2 * tx, y1: y - 0.2 * ty, x2: x, y2: y, color: 'text', width: 2, head: 13 });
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
        const snap = (v: number) => Math.round(Math.round(v / SNAP) * SNAP * 1000) / 1000;
        set(writeCurveValues(preset, preset.handles[i].drag(values, [snap(x), snap(y)])));
      },
    });
    preset.handles.forEach((h, i) =>
      out.push({ kind: 'text', x: handles[i][0], y: handles[i][1], text: h.label, color: 'text', dx: 9, dy: -9 }),
    );

    const k = 1 / 2 ** fHalvings;
    const suffix = fHalvings === 0 ? '' : `/${2 ** fHalvings}`;
    const tip: [number, number] = [here[0] + k * F[0], here[1] + k * F[1]];
    const foot: [number, number] = [here[0] + k * FT * T[0], here[1] + k * FT * T[1]];
    // Labels are dropped where they would sit on top of each other.
    const across = Math.hypot(tip[0] - foot[0], tip[1] - foot[1]);

    out.push({
      kind: 'segments',
      x1: [tip[0]],
      y1: [tip[1]],
      x2: [foot[0]],
      y2: [foot[1]],
      color: 'text',
      width: 1.3,
      dash: [4, 4],
    });
    out.push({
      kind: 'arrow',
      x1: here[0],
      y1: here[1],
      x2: foot[0],
      y2: foot[1],
      color: signColor(FT),
      width: 6,
      head: 14,
      opacity: 0.9,
      label: across > 0.3 && Math.abs(k * FT) > 0.5 ? `(F·T)T${suffix}` : undefined,
    });
    out.push({
      kind: 'arrow',
      x1: here[0],
      y1: here[1],
      x2: here[0] + T[0],
      y2: here[1] + T[1],
      color: 'reference',
      width: 2,
      head: 10,
      label: Math.hypot(foot[0] - here[0] - T[0], foot[1] - here[1] - T[1]) > 0.5 ? 'T' : undefined,
    });
    out.push({
      kind: 'arrow',
      x1: here[0],
      y1: here[1],
      x2: tip[0],
      y2: tip[1],
      color: 'secondary',
      width: 2.5,
      label: `F${suffix}`,
    });

    out.push({
      kind: 'points',
      xs: [here[0]],
      ys: [here[1]],
      color: 'highlight',
      radius: 6,
      draggable: true,
      onDrag: (_i, x, y) => setT(nearestParameter(curve, [x, y], t)),
    });
    return out;
  }, [arrows, path, preset, values, curve, g, a, t, progress, zero, here, F, T, FT, fHalvings, set, setT]);

  const [aText, bText] = preset.rangeText;
  const tText = fmt(t);

  return (
    <Stage
      pinned={
        <>
          <Plot2D
            xDomain={VIEW_X}
            yDomain={VIEW_Y}
            layers={layers}
            xLabel="x"
            yLabel="y"
            equalAspect
            height="fill"
          />
          <StripGraph g={g} range={curve.range} t={t} onT={setT} signed lineColor="text" xLabel="t" yLabel="F·r′" />
          <Readout
            items={[
              { label: 't', value: t, decimals: 3 },
              { label: 'F·T  push along path', value: round3(FT), decimals: 3 },
              { label: 'W(t)  so far', value: round3(Wt), decimals: 3 },
              { label: 'W  total', value: round3(W), decimals: 3 },
            ]}
          />
          <Formula>
            <Mark color={signColor(Wt)}>W({tText})</Mark> = <Integral from={aText} to={tText} />
            <Mark color="secondary">F(r(τ))</Mark>·r′(τ) dτ = <Mark color={signColor(Wt)}>{fmt(Wt)}</Mark>
            <FormulaGap />
            W = <Integral from={aText} to={bText} />
            <Mark color="secondary">F(r(t))</Mark>·r′(t) dt = <Mark color={signColor(W)}>{fmt(W)}</Mark>
          </Formula>
          <div className="note">
            {fieldNote(field, curve.closed)}
            {reverse ? ` ${REVERSED_NOTE}` : ''}
          </div>
        </>
      }
    />
  );
}
