/**
 * Parametric curves: a point moving with t, and the length it covers.
 *
 * Four claims, each visible rather than asserted:
 *
 * 1. r′(t) is tangent to the path and its length is the speed. The arrow rides
 *    along the curve, and the speed graph under the plot is that length.
 * 2. Arc length is speed × time added up: s(t) = ∫ₐᵗ |r′(τ)| dτ. The shaded
 *    area under the speed graph fills in as the point walks, and it always
 *    equals the length of the green stretch of path.
 * 3. Length belongs to the path, not the walk. Re-timing the same path changes
 *    the motion and the whole shape of the speed graph, but not its area L.
 * 4. Constant speed makes the area a rectangle (circle: s = R·t, segment:
 *    L = |P₁ − P₀|); speed can drop to zero where the path has a cusp (cycloid).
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
  type Point,
} from '../calculus/curves';
import { progressAt, reparametrise, speed, tAt, total } from '../calculus/walk';
import { StripGraph } from '../calculus/StripGraph';
import { Formula, FormulaGap, Integral, Mark } from '../calculus/Formula';
import { usePlay } from '../calculus/usePlay';

/** The requested view. Every preset's default shape fits inside with room for its arrows. */
const VIEW_X: [number, number] = [-3.4, 3.4];
const VIEW_Y: [number, number] = [-2.7, 2.7];

/** Longest an arrow may be drawn, in data units, before it is drawn at a fraction of its length. */
const ARROW_ROOM = 2;

/**
 * The largest of 1, 1/2, 1/4, … that keeps the longest arrow over the whole curve
 * within ARROW_ROOM, with its label. One factor for the whole walk, so the
 * arrow's length can be compared from one moment to the next.
 */
function arrowScale(curve: Curve, derivative: (t: number) => Point, name: string) {
  let longest = 0;
  const [a, b] = curve.range;
  for (let i = 0; i <= 200; i++) {
    const [x, y] = derivative(a + ((b - a) * i) / 200);
    longest = Math.max(longest, Math.hypot(x, y));
  }
  let k = 0;
  while (k < 6 && longest / 2 ** k > ARROW_ROOM) k++;
  return { scale: 1 / 2 ** k, label: k === 0 ? name : `${name}/${2 ** k}` };
}

const fmt = (x: number, d = 3) => (Math.abs(x) < 5e-13 ? 0 : x).toFixed(d);

/** What to notice for each curve, walked at its own speed. */
const NOTES: Record<string, string> = {
  circle:
    'Constant speed R, so the speed graph is flat, the shaded area is a rectangle, and s(t) = R·t: arc length is radius times angle.',
  ellipse:
    'The speed changes: slowest at the ends of the long axis, where the ellipse bends most. L has no formula in elementary functions, so it is computed numerically.',
  segment:
    'Constant speed |P₁ − P₀|, so the shaded area is a rectangle and L = |P₁ − P₀|: the length of a straight path is the distance between its ends.',
  parabola: 'Speed √(w² + 4h²t²): least at the vertex V, where t = 0, and growing the same way on either side.',
  cycloid:
    'Speed 2R·sin(t/2) drops to zero at both ends: the point stops at the cusps, and the speed graph touches zero there. However R is set, L = 8R.',
  spiral: 'Speed k√(1 + t²) grows as the point winds outward, so each turn adds more length than the one before.',
  'figure-eight':
    'The point starts at the crossing, passes it again at t = π, and never stops: the speed graph stays above zero.',
  bezier:
    'Speed 3|P₁ − P₀| at t = 0 and 3|P₃ − P₂| at t = 1: the inner control points set how fast the curve leaves and arrives. Drag them and watch the ends of the speed graph.',
};

const RETIMED_NOTE =
  'Same path on a different clock (φ in Symbols): the point starts from rest and finishes twice as fast as before. The speed graph changes shape, but its area, the length L, stays the same.';

export function View({ params, set }: ViewProps<Params>) {
  const { preset: presetId, progress, play, showAcceleration, retime } = params;
  const preset = curvePresetById(presetId);

  // The preset's numbers as a string key, so the curve is rebuilt only when one of them changes.
  const valuesKey = JSON.stringify(readCurveValues(preset, params));
  const values = useMemo<CurveValues>(() => JSON.parse(valuesKey), [valuesKey]);
  const curve = useMemo(() => {
    const base = preset.curve(values);
    return retime ? reparametrise(base, 'slow-start') : base;
  }, [preset, values, retime]);

  const [a, b] = curve.range;
  const t = tAt(curve.range, progress);

  const setT = useCallback((next: number) => set({ progress: progressAt(curve.range, next) }), [curve, set]);
  usePlay(play, (p) => set({ progress: Math.round(p * 1000) / 1000 }));

  const g = useMemo(() => speed(curve), [curve]);
  const L = useMemo(() => total(g, a, b), [g, a, b]);
  const s = total(g, a, t);
  const here = useMemo(() => curve.r(t), [curve, t]);
  const velocity = useMemo(() => curve.dr(t), [curve, t]);
  const acceleration = useMemo(() => curve.ddr(t), [curve, t]);

  const velocityScale = useMemo(() => arrowScale(curve, curve.dr, 'r′'), [curve]);
  const accelerationScale = useMemo(() => arrowScale(curve, curve.ddr, 'r″'), [curve]);

  const path = useMemo(() => sampleCurve(curve, 800), [curve]);

  const layers = useMemo<Layer[]>(() => {
    const out: Layer[] = [];
    out.push({ kind: 'polyline', ...path, color: 'neutral', width: 2, opacity: 0.55 });

    const guide = preset.guide?.(values);
    if (guide) {
      out.push({
        kind: 'polyline',
        xs: guide.map((p) => p[0]),
        ys: guide.map((p) => p[1]),
        color: 'fit',
        width: 1.2,
        dash: [5, 4],
        opacity: 0.6,
      });
    }

    const walked = sampleCurve(curve, Math.max(2, Math.ceil(800 * progress)), a, t);
    out.push({ kind: 'polyline', ...walked, color: 'reference', width: 3.5 });

    const handles = preset.handles.map((h) => h.at(values));
    out.push({
      kind: 'points',
      xs: handles.map((p) => p[0]),
      ys: handles.map((p) => p[1]),
      color: 'fit',
      radius: 5,
      draggable: true,
      onDrag: (i, x, y) => {
        const round = (v: number) => Math.round(v * 1000) / 1000;
        set(writeCurveValues(preset, preset.handles[i].drag(values, [round(x), round(y)])));
      },
    });
    preset.handles.forEach((h, i) =>
      out.push({
        kind: 'text',
        x: handles[i][0],
        y: handles[i][1],
        text: h.label,
        color: 'fit',
        dx: 9,
        dy: -9,
      }),
    );

    if (showAcceleration) {
      const k = accelerationScale.scale;
      out.push({
        kind: 'arrow',
        x1: here[0],
        y1: here[1],
        x2: here[0] + k * acceleration[0],
        y2: here[1] + k * acceleration[1],
        color: 'secondary',
        width: 2.5,
        label: accelerationScale.label,
      });
    }

    const k = velocityScale.scale;
    out.push({
      kind: 'arrow',
      x1: here[0],
      y1: here[1],
      x2: here[0] + k * velocity[0],
      y2: here[1] + k * velocity[1],
      color: 'data',
      width: 2.5,
      label: velocityScale.label,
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
  }, [path, preset, values, curve, progress, a, t, here, velocity, acceleration, showAcceleration, velocityScale, accelerationScale, set, setT]);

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
          <StripGraph
            g={g}
            range={curve.range}
            t={t}
            onT={setT}
            areaColor="reference"
            lineColor="data"
            xLabel="t"
            yLabel="|r′(t)|"
          />
          <Readout
            items={[
              { label: 't', value: t, decimals: 3 },
              { label: 'speed |r′(t)|', value: Math.hypot(velocity[0], velocity[1]), decimals: 3 },
              { label: 's(t)  so far', value: s, decimals: 3 },
              { label: 'L  total', value: L, decimals: 3 },
            ]}
          />
          <Formula>
            <Mark color="reference">s({tText})</Mark> = <Integral from={aText} to={tText} />
            <Mark color="data">|r′(τ)|</Mark> dτ = <Mark color="reference">{fmt(s)}</Mark>
            <FormulaGap />
            L = <Integral from={aText} to={bText} />
            <Mark color="data">|r′(t)|</Mark> dt = {fmt(L)}
          </Formula>
          <div className="note">{retime ? RETIMED_NOTE : NOTES[preset.id]}</div>
        </>
      }
    />
  );
}
