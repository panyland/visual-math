/**
 * Constrained optimization as a walk along a trail on a hill.
 *
 * Four claims, each visible rather than asserted:
 *
 * 1. Constraining f to g = 0 turns it into a function of one variable, the
 *    trail's height φ(s). The curtain and the profile strip are φ.
 * 2. The trail is level, φ′ = 0, exactly where ∇f has no part along it, so
 *    ∇f = λ∇g. On the floor ∇f splits into λ∇g, square to the trail, and φ′v
 *    along it; φ′v vanishes at the optimum, and the purple level set through
 *    the walker touches the blue constraint there.
 * 3. φ″ = vᵀ∇²f v + ∇f·c″: the surface's curvature along the trail plus what
 *    the trail's own turning adds. The two bars show them separately.
 * 4. At a level point that sum is vᵀ(∇²f − λ∇²g)v, the Lagrangian's Hessian
 *    along v. The presets isolate each term, and the off-centre ring puts a
 *    peak on a convex bowl.
 */

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Plot3D } from '../../core/plot3d/Plot3D';
import type { Layer3D, Point3 } from '../../core/plot3d/layers3d';
import { Plot2D } from '../../core/plot2d/Plot2D';
import type { Layer } from '../../core/plot2d/layers';
import { defaultMargin } from '../../core/plot2d/viewport';
import { contourSegments } from '../../core/math/contour';
import { evalOnGrid } from '../../core/math/grid';
import { resolveColor } from '../../core/color';
import { Readout } from '../../ui/Readout';
import { Stage } from '../../ui/Stage';
import { Formula, FormulaGap, Mark } from '../calculus/Formula';
import { usePlay } from '../calculus/usePlay';
import type { ViewProps } from '../types';
import type { Params } from './index';
import { DOMAIN, best, extrema, problemById, trailState, type Problem } from './geometry';

const SURFACE_N = 61;
const CONTOUR_N = 101;
const CONTOUR_LEVELS = 12;
const TRAIL_SAMPLES = 400;
/** Longest an arrow on the floor may be, in data units, for the largest ∇f on the trail. */
const ARROW_ROOM = 1;
/** Half-width of the curvature parabola, as a fraction of the trail's length. */
const PARABOLA_HALF = 0.12;
/** The progress slider's step: the walker counts as level within half a step of a level point. */
const PROGRESS_STEP = 0.001;

const fmt = (x: number, d = 3) => {
  const v = Number(x.toFixed(d));
  return (v === 0 ? 0 : v).toFixed(d);
};
const matrix = (m: [number, number, number]) => `[${fmt(m[0], 1)} ${fmt(m[1], 1)}; ${fmt(m[1], 1)} ${fmt(m[2], 1)}]`;

/** Run `onFire` each time an action counter rises. Reset lowers it, which only resyncs. */
function useAction(count: number, onFire: () => void) {
  const cb = useRef(onFire);
  cb.current = onFire;
  const last = useRef(count);
  useEffect(() => {
    const clicked = count > last.current;
    last.current = count;
    if (clicked) cb.current();
  }, [count]);
}

/** Everything about a problem that does not depend on where the walker is. */
function useProblemScene(problem: Problem) {
  return useMemo(() => {
    const { f, trail } = problem;
    const surface = evalOnGrid(f.f, DOMAIN, DOMAIN, SURFACE_N, SURFACE_N);
    let lo = Infinity;
    let hi = -Infinity;
    for (const row of surface.z) for (const v of row) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    // Fixed per problem, never refitted while walking, so the box holds still.
    const pad = 0.04 * (hi - lo);
    const zDomain: [number, number] = [lo - pad, hi + pad];
    const floor = zDomain[0];

    // Also kept for the level set through the walker, which moves with it.
    const fine = evalOnGrid(f.f, DOMAIN, DOMAIN, CONTOUR_N, CONTOUR_N);
    const contours: [Point3, Point3][] = [];
    for (let k = 1; k <= CONTOUR_LEVELS; k++) {
      const level = lo + ((hi - lo) * k) / (CONTOUR_LEVELS + 1);
      const seg = contourSegments(fine.z, DOMAIN, DOMAIN, level);
      for (let i = 0; i < seg.x1.length; i++) {
        contours.push([
          [seg.x1[i], seg.y1[i], floor],
          [seg.x2[i], seg.y2[i], floor],
        ]);
      }
    }

    const [s0, s1] = trail.range;
    const ss = Array.from({ length: TRAIL_SAMPLES + 1 }, (_, i) => s0 + ((s1 - s0) * i) / TRAIL_SAMPLES);
    const states = ss.map((s) => trailState(problem, s));
    const phis = states.map((st) => st.phi);

    let gradMax = 0;
    let bendMax = 0;
    for (const st of states) {
      gradMax = Math.max(gradMax, Math.hypot(st.gradF[0], st.gradF[1]));
      bendMax = Math.max(bendMax, Math.abs(st.surfaceBend), Math.abs(st.trailBend), Math.abs(st.curvature));
    }

    const floorCurve: Point3[] = states.map((st) => [st.point[0], st.point[1], floor]);
    const trailCurve: Point3[] = states.map((st) => [st.point[0], st.point[1], st.phi]);
    const curtain = {
      vertices: [...floorCurve, ...trailCurve],
      indices: ss.slice(1).flatMap((_, i) => {
        const n = ss.length;
        return [i, i + 1, n + i, i + 1, n + i + 1, n + i];
      }),
    };

    let pLo = Math.min(...phis);
    let pHi = Math.max(...phis);
    if (pHi - pLo < 1e-9) {
      pLo -= 0.5;
      pHi += 0.5;
    }
    const pPad = 0.15 * (pHi - pLo);

    return {
      surface,
      fine: fine.z,
      zDomain,
      floor,
      contours,
      ss,
      phis,
      floorCurve,
      trailCurve,
      curtain,
      arrowScale: gradMax > 0 ? ARROW_ROOM / gradMax : 1,
      bendMax: bendMax || 1,
      stripY: [pLo - pPad, pHi + pPad] as [number, number],
      levels: extrema(problem),
    };
  }, [problem]);
}

/** One signed bar per term of φ″, drawn from a centre line on a scale fixed for the whole trail. */
function BendBars({ rows, scale }: { rows: { label: string; value: number; color: string }[]; scale: number }) {
  return (
    <div className="bend-bars">
      {rows.map((r) => {
        const w = Math.min(50, (50 * Math.abs(r.value)) / scale);
        return (
          <div className="bend-row" key={r.label}>
            <span className="bend-label">{r.label}</span>
            <span className="bend-track">
              <span
                className="bend-bar"
                style={{
                  background: resolveColor(r.color),
                  left: r.value < 0 ? `${50 - w}%` : '50%',
                  width: `${w}%`,
                }}
              />
            </span>
            <span className="bend-value">{fmt(r.value)}</span>
          </div>
        );
      })}
    </div>
  );
}

export function View({ params, set }: ViewProps<Params>) {
  const { preset, progress, play, toMax, toMin, showContours, showCurtain, showGradients, showCurvature } = params;
  const problem = problemById(preset);
  const scene = useProblemScene(problem);
  const { trail } = problem;
  const [s0, s1] = trail.range;
  const span = s1 - s0;
  const s = s0 + span * progress;
  const st = useMemo(() => trailState(problem, s), [problem, s]);

  const setS = useCallback(
    (next: number) => set({ progress: Math.min(1, Math.max(0, (next - s0) / span)) }),
    [set, s0, span],
  );
  usePlay(play, (p) => set({ progress: Math.round(p * 1000) / 1000 }), 8000);
  useAction(toMax, () => {
    const e = best(scene.levels, 'max');
    if (e) setS(e.s);
  });
  useAction(toMin, () => {
    const e = best(scene.levels, 'min');
    if (e) setS(e.s);
  });

  // Level when a level point lies within half a slider step: closer than the slider can place the walker.
  const atLevel = scene.levels.find((e) => Math.abs(e.s - s) <= 0.5 * PROGRESS_STEP * span) ?? null;

  const parabola = useMemo(() => {
    const half = PARABOLA_HALF * span;
    const us = Array.from({ length: 61 }, (_, i) => -half + (2 * half * i) / 60).filter(
      (u) => trail.closed || (s + u >= s0 && s + u <= s1),
    );
    return us.map((u) => ({
      s: s + u,
      point: trail.c(s + u),
      z: st.phi + st.slope * u + 0.5 * st.curvature * u * u,
    }));
  }, [trail, s, s0, s1, span, st]);

  const layers3d = useMemo<Layer3D[]>(() => {
    const { floor, zDomain } = scene;
    const out: Layer3D[] = [{ kind: 'box' }, { kind: 'surface', ...scene.surface, opacity: 0.72 }];
    if (showContours) out.push({ kind: 'segments', pairs: scene.contours, color: 'neutral', opacity: 0.45 });

    const level = contourSegments(scene.fine, DOMAIN, DOMAIN, st.phi);
    const levelPairs: [Point3, Point3][] = level.x1.map((_, i) => [
      [level.x1[i], level.y1[i], floor],
      [level.x2[i], level.y2[i], floor],
    ]);
    out.push({ kind: 'segments', pairs: levelPairs, color: 'secondary', opacity: 1 });

    out.push({ kind: 'tube', points: scene.floorCurve, color: 'data', radius: 0.008 });
    if (showCurtain) out.push({ kind: 'mesh', ...scene.curtain, color: 'fit', opacity: 0.18 });
    out.push({ kind: 'tube', points: scene.trailCurve, color: 'fit', radius: 0.014 });

    out.push({
      kind: 'spheres',
      points: scene.levels.map((e) => {
        const [x, y] = trail.c(e.s);
        return [x, y, e.phi] as Point3;
      }),
      color: 'text',
      radius: 0.026,
    });

    if (showCurvature) {
      const inBox = parabola.filter((q) => q.z >= zDomain[0] && q.z <= zDomain[1]);
      out.push({
        kind: 'tube',
        points: inBox.map((q) => [q.point[0], q.point[1], q.z] as Point3),
        color: 'text',
        radius: 0.007,
      });
    }

    const [x, y] = st.point;
    const base: Point3 = [x, y, floor];
    out.push({ kind: 'segments', pairs: [[base, [x, y, st.phi]]], color: 'highlight', opacity: 0.9 });
    out.push({ kind: 'spheres', points: [[x, y, st.phi], base], color: 'highlight', radius: 0.04 });

    if (showGradients) {
      const k = scene.arrowScale;
      const tip = (vx: number, vy: number): Point3 => [x + k * vx, y + k * vy, floor];
      const normal: [number, number] = [st.lambda * st.gradG[0], st.lambda * st.gradG[1]];
      out.push(
        // At a level point ∇f and λ∇g coincide, so one label names both.
        { kind: 'arrow', from: base, to: tip(normal[0], normal[1]), color: 'data', label: atLevel ? undefined : 'λ∇g' },
        { kind: 'arrow', from: base, to: tip(st.slope * st.v[0], st.slope * st.v[1]), color: 'fit', radius: 0.016, label: atLevel ? undefined : 'φ′v' },
        { kind: 'arrow', from: base, to: tip(st.gradF[0], st.gradF[1]), color: 'secondary', label: atLevel ? '∇f = λ∇g' : '∇f' },
      );
    }
    return out;
  }, [scene, trail, st, parabola, atLevel, showContours, showCurtain, showGradients, showCurvature]);

  const stripLayers = useMemo<Layer[]>(() => {
    const out: Layer[] = [{ kind: 'polyline', xs: scene.ss, ys: scene.phis, color: 'fit', width: 2.5 }];
    if (showCurvature) {
      out.push({
        kind: 'polyline',
        xs: parabola.map((q) => q.s),
        ys: parabola.map((q) => q.z),
        color: 'text',
        width: 1.5,
        dash: [5, 4],
      });
    }
    out.push(
      { kind: 'points', xs: scene.levels.map((e) => e.s), ys: scene.levels.map((e) => e.phi), color: 'text', radius: 5, hollow: true },
      { kind: 'vline', x: s, color: 'highlight', width: 1.5 },
      {
        kind: 'points',
        xs: [s],
        ys: [st.phi],
        color: 'highlight',
        radius: 6,
        draggable: true,
        onDrag: (_i, x) => setS(x),
      },
    );
    return out;
  }, [scene, parabola, s, st, setS, showCurvature]);

  const where = atLevel
    ? `Level: ∇f has no part along the trail, so ∇f = λ∇g with λ = ${fmt(st.lambda)}, and the purple level set touches the blue curve. φ″ = ${fmt(st.curvature)} ${
        atLevel.kind === 'max' ? '< 0, so the trail curves down: a constrained maximum' : '> 0, so the trail curves up: a constrained minimum'
      }.`
    : `φ′ = ${fmt(st.slope)}: part of the uphill direction (orange arrow) runs along the trail, so walking ${
        st.slope > 0 ? 'forward' : 'backward'
      } still climbs. At a top or bottom that part is zero.`;

  return (
    <Stage
      pinned={
        <>
          <Plot3D
            xDomain={DOMAIN}
            yDomain={DOMAIN}
            zDomain={scene.zDomain}
            layers={layers3d}
            xLabel="x"
            yLabel="y"
            zLabel="f"
            height="fill"
          />
          <Plot2D
            xDomain={[s0, s1]}
            yDomain={scene.stripY}
            layers={stripLayers}
            xLabel="s, distance along the trail"
            yLabel="φ(s)"
            height={150}
            margin={{ ...defaultMargin, left: 56 }}
            fixedView
            tickCount={4}
            onBackgroundClick={(x) => setS(x)}
          />
          <div className="constrained-row">
            <Readout
              items={[
                { label: 'φ(s)  height', value: st.phi, decimals: 3 },
                { label: 'φ′  slope', value: Number(fmt(st.slope)), decimals: 3 },
                { label: 'λ', value: st.lambda, decimals: 3 },
                { label: '∇²f', value: matrix(problem.f.hess(st.point[0], st.point[1])) },
              ]}
            />
            <BendBars
              scale={scene.bendMax}
              rows={[
                { label: 'vᵀ∇²f v  surface', value: st.surfaceBend, color: 'secondary' },
                { label: '∇f·c″  trail turns', value: st.trailBend, color: 'data' },
                { label: 'φ″  sum', value: st.curvature, color: 'fit' },
              ]}
            />
          </div>
          <Formula>
            {problem.fText} on <Mark color="data">{problem.gText}</Mark>
          </Formula>
          <Formula>
            <Mark color="fit">φ′</Mark> = <Mark color="secondary">∇f</Mark>·v = <Mark color="fit">{fmt(st.slope)}</Mark>
            <FormulaGap />
            <Mark color="fit">φ″</Mark> = <Mark color="secondary">vᵀ∇²f v</Mark> + <Mark color="data">∇f·c″</Mark> ={' '}
            <Mark color="secondary">{fmt(st.surfaceBend)}</Mark> + <Mark color="data">{fmt(st.trailBend)}</Mark> ={' '}
            <Mark color="fit">{fmt(st.curvature)}</Mark>
            {atLevel ? (
              <>
                {' '}= vᵀ(∇²f − λ∇²g)v
              </>
            ) : null}
          </Formula>
          <div className="note">
            {where} {problem.note}
          </div>
        </>
      }
    />
  );
}
