/**
 * Gradient descent and momentum on one contour map.
 *
 * Three claims, each visible rather than asserted:
 *
 * 1. Gradient descent steps square to the contour. On a stretched bowl that
 *    points mostly across the valley, not along it to the bottom: the local
 *    model's ellipses are long and −∇f cuts across them.
 * 2. One α serves every direction. Near x* each eigen-direction is multiplied
 *    by 1 − αλ per step: above αλmax = 2 the steep one grows (divergence),
 *    between 1 and 2 it flips sign (the zigzag), and the flat one shrinks by
 *    only 1 − αλmin. The formula line shows both factors live.
 * 3. Momentum keeps part of the last step, so the back-and-forth across the
 *    valley cancels and the push along it adds up.
 */

import { useEffect, useMemo, useRef } from 'react';
import { Plot2D } from '../../core/plot2d/Plot2D';
import type { Layer } from '../../core/plot2d/layers';
import { defaultMargin } from '../../core/plot2d/viewport';
import { contourSegments } from '../../core/math/contour';
import { evalOnGrid } from '../../core/math/grid';
import { type Vec2, dot, quadForm, sym2Eigen, symSolve } from '../../core/math/field2';
import { Readout } from '../../ui/Readout';
import { Stage } from '../../ui/Stage';
import { Formula, Mark } from '../calculus/Formula';
import { usePlay } from '../calculus/usePlay';
import type { ViewProps } from '../types';
import { MAX_ITER, type Params } from './index';
import { type Method, type Run, rate, run } from './methods';
import { type Landscape, landscapeById } from './presets';

const MAP_N = 141;
const CONTOUR_LEVELS = 16;
const MODEL_N = 81;
const LOG_FLOOR = -12;

const METHODS: { id: Method; color: string }[] = [
  { id: 'gd', color: 'data' },
  { id: 'momentum', color: 'reference' },
];

const fmt = (x: number, d = 3) => {
  if (!Number.isFinite(x)) return '—';
  const v = Number(x.toFixed(d));
  return (v === 0 ? 0 : v).toFixed(d);
};
const vec = (v: Vec2, d = 3) => `(${fmt(v[0], d)}, ${fmt(v[1], d)})`;

/** Everything about the landscape that does not depend on the run. */
function useMapScene(L: Landscape) {
  return useMemo(() => {
    const { domain } = L;
    const grid = evalOnGrid(L.field.f, domain.x, domain.y, MAP_N, MAP_N);
    const sorted = grid.z.flat().sort((a, b) => a - b);
    // Coloured by rank, not by value: on a steep surface the value scale
    // would paint everything but the walls one colour.
    const rank = (v: number) => {
      let lo = 0;
      let hi = sorted.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (sorted[mid] < v) lo = mid + 1;
        else hi = mid;
      }
      return lo / sorted.length;
    };
    const colour = grid.z.map((row) => row.map(rank));
    const segs = { x1: [] as number[], y1: [] as number[], x2: [] as number[], y2: [] as number[] };
    for (let k = 1; k <= CONTOUR_LEVELS; k++) {
      const s = contourSegments(grid.z, domain.x, domain.y, sorted[Math.floor((sorted.length * k) / (CONTOUR_LEVELS + 1))]);
      segs.x1.push(...s.x1);
      segs.y1.push(...s.y1);
      segs.x2.push(...s.x2);
      segs.y2.push(...s.y2);
    }
    const span = Math.max(domain.x[1] - domain.x[0], domain.y[1] - domain.y[0]);
    return { colour, segs, span };
  }, [L]);
}

/** Contours of the local quadratic model at x: ellipses on a bowl, hyperbolas where H is indefinite. */
function localModel(L: Landscape, x: Vec2) {
  const g = L.field.grad(x[0], x[1]);
  const H = L.field.hess(x[0], x[1]);
  const segs = { x1: [] as number[], y1: [] as number[], x2: [] as number[], y2: [] as number[] };
  const s = symSolve(H, g);
  if (!s) return { segs, g };
  // The model's centre, where its own gradient vanishes.
  const c: Vec2 = [-s[0], -s[1]];
  const q = (d: Vec2) => dot(g, d) + 0.5 * quadForm(H, d);
  const qc = q(c);
  const e = sym2Eigen(H);
  const span = Math.max(L.domain.x[1] - L.domain.x[0], L.domain.y[1] - L.domain.y[0]);
  let half: number;
  let levels: number[];
  let centre: Vec2;
  if (e.l2 > 0) {
    // A bowl: nested ellipses round the centre, the outer one through x.
    const r = -qc;
    half = 1.1 * Math.sqrt((2 * r) / e.l2);
    levels = [0.2, 0.5, 1].map((t) => qc + r * t);
    centre = [x[0] + c[0], x[1] + c[1]];
  } else {
    half = Math.max(1.3 * Math.hypot(c[0], c[1]), 0.15 * span);
    const m = Math.abs(qc) || 1e-9;
    levels = [-1, -0.5, 0.5, 1].map((t) => qc + m * t);
    centre = x;
  }
  half = Math.min(half, 1.5 * span);
  const xd: [number, number] = [centre[0] - half, centre[0] + half];
  const yd: [number, number] = [centre[1] - half, centre[1] + half];
  const z = evalOnGrid((a, b) => q([a - x[0], b - x[1]]), xd, yd, MODEL_N, MODEL_N).z;
  for (const level of levels) {
    const sg = contourSegments(z, xd, yd, level);
    segs.x1.push(...sg.x1);
    segs.y1.push(...sg.y1);
    segs.x2.push(...sg.x2);
    segs.y2.push(...sg.y2);
  }
  return { segs, g };
}

function statusText(r: Run): string {
  switch (r.status) {
    case 'converged':
      return `converged at k = ${r.convergedAt}`;
    case 'diverged':
      return `diverged after ${r.xs.length - 1}`;
    default:
      return `still going at ${MAX_ITER}`;
  }
}

export function View({ params, set }: ViewProps<Params>) {
  const { preset, kappa, method, alphaL, beta, u, v, k, play, showModel, showCompare } = params;
  const L = useMemo(() => landscapeById(preset, kappa), [preset, kappa]);
  const scene = useMapScene(L);
  const { domain, field } = L;
  const alpha = alphaL / L.lMax;
  const x0: Vec2 = [domain.x[0] + u * (domain.x[1] - domain.x[0]), domain.y[0] + v * (domain.y[1] - domain.y[0])];
  const span = scene.span;

  // A new landscape starts from its own start point, chosen so its lesson shows.
  const lastPreset = useRef(preset);
  useEffect(() => {
    if (lastPreset.current === preset) return;
    lastPreset.current = preset;
    const [a, b] = L.start;
    set({ u: (a - domain.x[0]) / (domain.x[1] - domain.x[0]), v: (b - domain.y[0]) / (domain.y[1] - domain.y[0]), k: 0 });
  }, [preset, L, domain, set]);

  const runs = useMemo(() => {
    const o = { alpha, beta, maxIter: MAX_ITER, escape: 50 * span };
    const out = {} as Record<Method, Run>;
    for (const m of METHODS) out[m.id] = run(field, x0, m.id, o);
    return out;
  }, [field, x0[0], x0[1], alpha, beta, span]);

  const sel = METHODS.find((m) => m.id === method) ?? METHODS[0];
  const path = runs[sel.id];
  const K = Math.min(k, path.xs.length - 1);
  const xk = path.xs[K];
  const model = useMemo(() => localModel(L, xk), [L, xk[0], xk[1]]);

  usePlay(play, (p) => set({ k: Math.round(p * (path.xs.length - 1)) }), Math.max(1500, 60 * path.xs.length));

  const setStart = (a: number, b: number) =>
    set({
      u: Math.min(1, Math.max(0, (a - domain.x[0]) / (domain.x[1] - domain.x[0]))),
      v: Math.min(1, Math.max(0, (b - domain.y[0]) / (domain.y[1] - domain.y[0]))),
      k: 0,
    });

  // ── Map ─────────────────────────────────────────────────────────────────
  const mapLayers = useMemo<Layer[]>(() => {
    const out: Layer[] = [
      { kind: 'heatmap', z: scene.colour, xDomain: domain.x, yDomain: domain.y, zDomain: [0, 1], opacity: 0.5 },
      { kind: 'segments', ...scene.segs, color: 'neutral', width: 1, opacity: 0.7 },
    ];

    if (showCompare) {
      for (const m of METHODS) {
        if (m.id === sel.id) continue;
        const pts = runs[m.id].xs;
        out.push({ kind: 'polyline', xs: pts.map((p) => p[0]), ys: pts.map((p) => p[1]), color: m.color, width: 1.2, opacity: 0.45 });
      }
    }

    out.push({ kind: 'points', xs: [L.xStar[0]], ys: [L.xStar[1]], color: 'reference', radius: 5 });

    const pts = path.xs;
    out.push(
      { kind: 'polyline', xs: pts.map((p) => p[0]), ys: pts.map((p) => p[1]), color: sel.color, width: 2 },
      { kind: 'points', xs: pts.map((p) => p[0]), ys: pts.map((p) => p[1]), color: sel.color, radius: 2.5 },
    );

    if (showModel) out.push({ kind: 'segments', ...model.segs, color: 'secondary', width: 1.5 });

    const g = model.g;
    const n = Math.hypot(g[0], g[1]);
    // At the bottom the direction is rounding noise, so it is not drawn.
    if (n > 1e-4 * L.lMax * span) {
      const len = 0.12 * span;
      out.push({
        kind: 'arrow',
        x1: xk[0],
        y1: xk[1],
        x2: xk[0] - (g[0] / n) * len,
        y2: xk[1] - (g[1] / n) * len,
        color: 'text',
        width: 2,
        label: '−∇f',
      });
    }

    out.push({ kind: 'points', xs: [xk[0]], ys: [xk[1]], color: 'highlight', radius: 6 });
    out.push({
      kind: 'points',
      xs: [pts[0][0]],
      ys: [pts[0][1]],
      color: 'text',
      radius: 8,
      hollow: true,
      draggable: true,
      onDrag: (_i, a, b) => setStart(a, b),
    });
    return out;
  }, [scene, domain, L, runs, sel, path, xk, model, showModel, showCompare, span]);

  // ── Convergence strip ───────────────────────────────────────────────────
  const strip = useMemo(() => {
    const series = (r: Run) => r.xs.map((x) => Math.max(LOG_FLOOR, Math.log10(Math.max(field.f(x[0], x[1]) - L.fStar, 1e-300))));
    const all = METHODS.map((m) => ({ m, ys: series(runs[m.id]) }));
    let top = -Infinity;
    for (const s of all) for (const y of s.ys) top = Math.max(top, y);
    top = Math.min(Math.max(top + 0.5, 1), 8);
    return { all, y: [LOG_FLOOR - 0.5, top] as [number, number] };
  }, [runs, field, L.fStar]);

  const stripLayers = useMemo<Layer[]>(() => {
    const out: Layer[] = [];
    for (const { m, ys } of strip.all) {
      const me = m.id === sel.id;
      if (!me && !showCompare) continue;
      out.push({
        kind: 'polyline',
        xs: ys.map((_, i) => i),
        ys: ys.map((y) => Math.min(y, strip.y[1])),
        color: m.color,
        width: me ? 2 : 1.2,
        opacity: me ? 1 : 0.45,
      });
    }
    const mine = strip.all.find((s) => s.m.id === sel.id)!.ys;
    out.push(
      { kind: 'vline', x: K, color: 'highlight', width: 1.5 },
      { kind: 'points', xs: [K], ys: [Math.min(mine[K], strip.y[1])], color: 'highlight', radius: 5 },
    );
    return out;
  }, [strip, sel, showCompare, K]);

  // ── Words and numbers ───────────────────────────────────────────────────
  const fk = field.f(xk[0], xk[1]);
  const gk = model.g;
  const eStar = sym2Eigen(L.hStar);
  const kappaStar = eStar.l1 / eStar.l2;
  const fSteep = 1 - alpha * eStar.l1;
  const fFlat = 1 - alpha * eStar.l2;
  const rSteep = rate(sel.id, alpha, beta, eStar.l1);
  const rFlat = rate(sel.id, alpha, beta, eStar.l2);

  let sentence: string;
  if (sel.id === 'momentum') {
    sentence =
      rSteep > 1
        ? `Too large a step even with momentum: the steep part grows by ${fmt(rSteep)} per step.`
        : `With momentum the flat part shrinks by ${fmt(rFlat, 4)} per step, against ${fmt(Math.abs(fFlat), 4)} for plain gradient descent with the same α: every step pushes the same way along the valley, so speed builds up.`;
  } else if (alphaL > 2) {
    sentence = `αλmax > 2: the steep part is multiplied by ${fmt(fSteep)} each step, so it overshoots further every time and the run diverges.`;
  } else if (alphaL > 1) {
    sentence = `1 < αλmax < 2: the steep part is multiplied by ${fmt(fSteep)}, flipping sign every step. That is the zigzag across the valley.`;
  } else {
    sentence = `αλmax ≤ 1: no overshoot, but with κ = ${fmt(kappaStar, 1)} the flat part only shrinks by ${fmt(fFlat, 4)} per step.`;
  }

  return (
    <Stage
      pinned={
        <>
          <div className="plot-pair-cell descent-map">
            <Plot2D xDomain={domain.x} yDomain={domain.y} layers={mapLayers} xLabel="x" yLabel="y" height="fill" equalAspect fixedView />
          </div>
          <Plot2D
            xDomain={[0, MAX_ITER]}
            yDomain={strip.y}
            layers={stripLayers}
            xLabel="k   ·   log₁₀(f(xₖ) − f*) against k: click to pick k"
            height={96}
            margin={{ ...defaultMargin, left: 48 }}
            fixedView
            tickCount={4}
            onBackgroundClick={(x) => set({ k: Math.max(0, Math.min(MAX_ITER, Math.round(x))) })}
          />
          <Readout
            items={[
              { label: 'k', value: String(K) },
              { label: 'xₖ', value: vec(xk) },
              { label: 'f − f*', value: fk - L.fStar, decimals: 4 },
              { label: '|∇f|', value: Math.hypot(gk[0], gk[1]), decimals: 4 },
              { label: 'α', value: alpha, decimals: 4 },
              { label: 'run', value: statusText(path) },
            ]}
          />
          <Formula>
            {sel.id === 'gd' ? (
              <>
                <Mark color="data">xₖ₊₁</Mark> = xₖ − α∇f(xₖ)
              </>
            ) : (
              <>
                <Mark color="reference">vₖ₊₁</Mark> = βvₖ − α∇f(xₖ), xₖ₊₁ = xₖ + vₖ₊₁
              </>
            )}
            {'  '}· near x*, error per step: steep × <Mark color={rSteep > 1 ? 'residual' : 'text'}>{fmt(rSteep)}</Mark>, flat ×{' '}
            {fmt(rFlat, 4)}
          </Formula>
          <div className="note">
            {sentence} {L.note}
          </div>
        </>
      }
    />
  );
}
