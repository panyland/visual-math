/**
 * The Hessian as curvature.
 *
 * Three claims, each made visible rather than asserted:
 *
 * 1. Slicing the surface through p along a unit direction v gives a curve
 *    f(p + tv) whose curvature at t = 0 is vᵀHv. The orange wall in 3D, the
 *    strip under the map and the dashed parabola all show that one number.
 * 2. vᵀHv = λ₁cos²(θ − φ) + λ₂sin²(θ − φ), so the eigenvectors are the
 *    directions of most and least curvature and the eigenvalues are those
 *    curvatures. The rose draws |vᵀHv| for every direction; its reach along
 *    each eigenvector is that eigenvalue. Their signs give bowl, dome or saddle.
 * 3. ∇f(p + d) ≈ ∇f(p) + Hd: the Hessian is how the gradient changes as you
 *    move. The step overlay draws the prediction next to the real thing.
 */

import { useEffect, useMemo, useRef } from 'react';
import { Plot3D } from '../../core/plot3d/Plot3D';
import type { Layer3D, Point3 } from '../../core/plot3d/layers3d';
import { Plot2D } from '../../core/plot2d/Plot2D';
import type { Layer } from '../../core/plot2d/layers';
import { defaultMargin } from '../../core/plot2d/viewport';
import { contourSegments } from '../../core/math/contour';
import { evalOnGrid } from '../../core/math/grid';
import {
  type CriticalPoint,
  type Domain2,
  type Shape,
  type Sym2,
  type Vec2,
  criticalPoints,
  curvatureAlong,
  det2,
  dot,
  quadForm,
  shapeOf,
  sym2Eigen,
  symMul,
  taylor2,
  trace2,
  unit,
  FLAT_EPS,
} from '../../core/math/field2';
import { Readout } from '../../ui/Readout';
import { Stage } from '../../ui/Stage';
import { Formula, FormulaGap, Mark } from '../calculus/Formula';
import type { ViewProps } from '../types';
import type { Params } from './index';
import { type Surface, surfaceById } from './surfaces';

const SURFACE_N = 61;
const MAP_N = 121;
const CONTOUR_LEVELS = 14;
/** Half-width of the local window around p, as a fraction of the domain's larger side. */
const WINDOW = 0.22;
const MODEL_N = 31;
const CONIC_N = 61;
/** Conic levels, as fractions of ½·max|λ|·R²: the steepest direction reaches √s of the window. */
const CONIC_STEPS = [0.1, 0.35, 0.8];
const SLICE_N = 241;
const ROSE_N = 720;
/** Half-width of the slice strip, in local windows. */
const STRIP_WINDOW = 1.5;

const fmt = (x: number, d = 3) => {
  const v = Number(x.toFixed(d));
  return (v === 0 ? 0 : v).toFixed(d);
};
const vec = (v: Vec2, d = 2) => `(${fmt(v[0], d)}, ${fmt(v[1], d)})`;
const matrix = (m: Sym2) => `[${fmt(m[0], 2)} ${fmt(m[1], 2)}; ${fmt(m[1], 2)} ${fmt(m[2], 2)}]`;
const deg = (r: number) => (r * 180) / Math.PI;
/** An angle in degrees folded into [0, 180): v and −v give the same slice. */
const fold = (d: number) => ((d % 180) + 180) % 180;
const signColor = (l: number) => (Math.abs(l) <= FLAT_EPS ? 'neutral' : l > 0 ? 'reference' : 'residual');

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

/** The interval of t for which p + tv stays inside the domain. */
function clipLine(p: Vec2, v: Vec2, dom: Domain2): [number, number] {
  let lo = -Infinity;
  let hi = Infinity;
  const axes: [number, [number, number]][] = [
    [0, dom.x],
    [1, dom.y],
  ];
  for (const [i, [a, b]] of axes) {
    if (Math.abs(v[i]) < 1e-12) continue;
    const t1 = (a - p[i]) / v[i];
    const t2 = (b - p[i]) / v[i];
    lo = Math.max(lo, Math.min(t1, t2));
    hi = Math.min(hi, Math.max(t1, t2));
  }
  return [lo, hi];
}

/** Everything about a surface that does not depend on p or θ. */
function useSurfaceScene(surface: Surface) {
  return useMemo(() => {
    const { field, domain } = surface;
    const grid = evalOnGrid(field.f, domain.x, domain.y, SURFACE_N, SURFACE_N);
    const map = evalOnGrid(field.f, domain.x, domain.y, MAP_N, MAP_N);
    const all = map.z.flat().sort((a, b) => a - b);
    const lo = all[0];
    const hi = all[all.length - 1];
    const pad = 0.04 * (hi - lo || 1);
    const zDomain: [number, number] = [lo - pad, hi + pad];

    // Levels at quantiles of the values, not evenly in f: on a steep surface
    // even spacing would crowd the walls and leave the valley floor empty.
    const levels: number[] = [];
    for (let k = 1; k <= CONTOUR_LEVELS; k++) levels.push(all[Math.floor((all.length * k) / (CONTOUR_LEVELS + 1))]);
    const segs = { x1: [] as number[], y1: [] as number[], x2: [] as number[], y2: [] as number[] };
    for (const level of levels) {
      const s = contourSegments(map.z, domain.x, domain.y, level);
      segs.x1.push(...s.x1);
      segs.y1.push(...s.y1);
      segs.x2.push(...s.x2);
      segs.y2.push(...s.y2);
    }
    const floor = zDomain[0];
    const floorPairs: [Point3, Point3][] = segs.x1.map((_, i) => [
      [segs.x1[i], segs.y1[i], floor],
      [segs.x2[i], segs.y2[i], floor],
    ]);

    const critical: CriticalPoint[] = surface.critical
      ? surface.critical.map((p) => ({ p, shape: shapeOf(field.hess(p[0], p[1])) }))
      : criticalPoints(field, domain);

    const span = Math.max(domain.x[1] - domain.x[0], domain.y[1] - domain.y[0]);
    return { grid, map, zDomain, segs, floorPairs, critical, span, R: WINDOW * span };
  }, [surface]);
}

const SHAPE_WORDS: Record<Shape, string> = {
  bowl: 'bowl',
  dome: 'dome',
  saddle: 'saddle',
  trough: 'trough',
  ridge: 'ridge',
  flat: 'flat',
};

function shapeSentence(shape: Shape, critical: boolean, l1: number, l2: number): string {
  const both = `λ₁ = ${fmt(l1)}, λ₂ = ${fmt(l2)}`;
  switch (shape) {
    case 'bowl':
      return `${both}, both positive: the surface curves up in every direction, a bowl.${critical ? ' With ∇f = 0 here, p is a minimum.' : ''}`;
    case 'dome':
      return `${both}, both negative: the surface curves down in every direction, a dome.${critical ? ' With ∇f = 0 here, p is a maximum.' : ''}`;
    case 'saddle':
      return `${both}, opposite signs: up along e₁, down along e₂, a saddle. det H < 0.${critical ? ' With ∇f = 0 here, p is a saddle point: neither a minimum nor a maximum.' : ''}`;
    case 'trough':
    case 'ridge':
      return `${both}: one eigenvalue is zero, so the surface is flat to second order along that eigenvector.${critical ? ' At a critical point the test cannot decide: higher derivatives do.' : ''}`;
    case 'flat':
      return `H = 0: no curvature in any direction, to second order.${critical ? ' The second-derivative test says nothing here.' : ''}`;
  }
}

export function View({ params, set }: ViewProps<Params>) {
  const { preset, l1: k1, l2: k2, angle, u, v, theta, step, snap1, snap2, toCritical, showModel, showSlice, showStep, showCritical } = params;
  const surface = useMemo(() => surfaceById(preset, { l1: k1, l2: k2, angle }), [preset, k1, k2, angle]);
  const scene = useSurfaceScene(surface);
  const { field, domain } = surface;
  const { R, zDomain } = scene;
  const floor = zDomain[0];

  const p: Vec2 = [domain.x[0] + u * (domain.x[1] - domain.x[0]), domain.y[0] + v * (domain.y[1] - domain.y[0])];
  const setP = (x: number, y: number) =>
    set({
      u: Math.min(1, Math.max(0, (x - domain.x[0]) / (domain.x[1] - domain.x[0]))),
      v: Math.min(1, Math.max(0, (y - domain.y[0]) / (domain.y[1] - domain.y[0]))),
    });
  const setTheta = (dx: number, dy: number) => {
    if (dx === 0 && dy === 0) return;
    set({ theta: Math.round(fold(deg(Math.atan2(dy, dx))) * 10) / 10 });
  };

  const f0 = field.f(p[0], p[1]);
  const g0 = field.grad(p[0], p[1]);
  const H = field.hess(p[0], p[1]);
  const eig = sym2Eigen(H);
  const shape = shapeOf(H);
  const th = (theta * Math.PI) / 180;
  const dir = unit(th);
  const kappa = curvatureAlong(H, th);
  const slope = dot(g0, dir);
  const gScale = Math.max(1, Math.abs(H[0]), Math.abs(H[2]));
  const atCritical = Math.hypot(g0[0], g0[1]) < 1e-6 * gScale;

  useAction(snap1, () => set({ theta: Math.round(fold(deg(eig.phi)) * 100) / 100 }));
  useAction(snap2, () => set({ theta: Math.round(fold(deg(eig.phi) + 90) * 100) / 100 }));
  useAction(toCritical, () => {
    let best: CriticalPoint | null = null;
    for (const c of scene.critical) {
      if (!best || Math.hypot(c.p[0] - p[0], c.p[1] - p[1]) < Math.hypot(best.p[0] - p[0], best.p[1] - p[1])) best = c;
    }
    if (best) setP(best.p[0], best.p[1]);
  });

  const [tA, tB] = clipLine(p, dir, domain);
  const S = 0.5 * scene.span;
  /** The strip shows only this much of the slice either side of p, so the curvature near p is visible. */
  const T = STRIP_WINDOW * R;
  const slice = useMemo(() => {
    const ts: number[] = [];
    const fs: number[] = [];
    const lo = Math.max(tA, -S);
    const hi = Math.min(tB, S);
    for (let i = 0; i < SLICE_N; i++) {
      const t = lo + ((hi - lo) * i) / (SLICE_N - 1);
      ts.push(t);
      fs.push(field.f(p[0] + t * dir[0], p[1] + t * dir[1]));
    }
    const para = ts.map((t) => f0 + slope * t + 0.5 * kappa * t * t);
    return { ts, fs, para, lo, hi };
  }, [field, p[0], p[1], dir[0], dir[1], tA, tB, S, f0, slope, kappa]);

  const stepD: Vec2 = [step * R * dir[0], step * R * dir[1]];
  const q: Vec2 = [p[0] + stepD[0], p[1] + stepD[1]];
  const g1 = field.grad(q[0], q[1]);
  const Hd = symMul(H, stepD);

  // ── 3D ──────────────────────────────────────────────────────────────────
  const layers3d = useMemo<Layer3D[]>(() => {
    const out: Layer3D[] = [{ kind: 'box' }, { kind: 'surface', ...scene.grid, opacity: 0.72 }];
    out.push({ kind: 'segments', pairs: scene.floorPairs, color: 'neutral', opacity: 0.4 });

    if (showModel) {
      const model = taylor2(field, p);
      const xs0 = Math.max(domain.x[0], p[0] - R);
      const xs1 = Math.min(domain.x[1], p[0] + R);
      const ys0 = Math.max(domain.y[0], p[1] - R);
      const ys1 = Math.min(domain.y[1], p[1] + R);
      const vertices: Point3[] = [];
      for (let j = 0; j < MODEL_N; j++) {
        for (let i = 0; i < MODEL_N; i++) {
          const x = xs0 + ((xs1 - xs0) * i) / (MODEL_N - 1);
          const y = ys0 + ((ys1 - ys0) * j) / (MODEL_N - 1);
          vertices.push([x, y, model([x - p[0], y - p[1]])]);
        }
      }
      const inside = (k: number) => vertices[k][2] >= zDomain[0] && vertices[k][2] <= zDomain[1];
      const indices: number[] = [];
      for (let j = 0; j < MODEL_N - 1; j++) {
        for (let i = 0; i < MODEL_N - 1; i++) {
          const a = j * MODEL_N + i;
          const b = a + 1;
          const c = a + MODEL_N;
          const d = c + 1;
          if (inside(a) && inside(b) && inside(c)) indices.push(a, b, c);
          if (inside(b) && inside(d) && inside(c)) indices.push(b, d, c);
        }
      }
      if (indices.length) out.push({ kind: 'mesh', vertices, indices, color: 'secondary', opacity: 0.42 });
    }

    if (showSlice && slice.ts.length > 1) {
      const a: Vec2 = [p[0] + slice.lo * dir[0], p[1] + slice.lo * dir[1]];
      const b: Vec2 = [p[0] + slice.hi * dir[0], p[1] + slice.hi * dir[1]];
      out.push({
        kind: 'mesh',
        vertices: [
          [a[0], a[1], zDomain[0]],
          [b[0], b[1], zDomain[0]],
          [b[0], b[1], zDomain[1]],
          [a[0], a[1], zDomain[1]],
        ],
        indices: [0, 1, 2, 0, 2, 3],
        color: 'fit',
        opacity: 0.1,
      });
      out.push({
        kind: 'tube',
        points: slice.ts.map((t, i) => [p[0] + t * dir[0], p[1] + t * dir[1], slice.fs[i]] as Point3),
        color: 'fit',
        radius: 0.012,
      });
      const para: Point3[] = [];
      slice.ts.forEach((t, i) => {
        const z = slice.para[i];
        if (z >= zDomain[0] && z <= zDomain[1]) para.push([p[0] + t * dir[0], p[1] + t * dir[1], z]);
      });
      if (para.length > 1) out.push({ kind: 'tube', points: para, color: 'text', radius: 0.006 });
    }

    if (showCritical) {
      for (const [shapes, color] of [
        [['bowl'], 'reference'],
        [['dome'], 'residual'],
        [['saddle'], 'text'],
        [['trough', 'ridge', 'flat'], 'neutral'],
      ] as [Shape[], string][]) {
        const pts = scene.critical.filter((c) => shapes.includes(c.shape));
        if (pts.length) {
          out.push({
            kind: 'spheres',
            points: pts.map((c) => [c.p[0], c.p[1], field.f(c.p[0], c.p[1])] as Point3),
            color,
            radius: 0.025,
          });
        }
      }
    }

    const base: Point3 = [p[0], p[1], floor];
    out.push({ kind: 'segments', pairs: [[base, [p[0], p[1], f0]]], color: 'highlight', opacity: 0.9 });
    out.push({ kind: 'spheres', points: [[p[0], p[1], f0], base], color: 'highlight', radius: 0.035 });
    return out;
  }, [scene, field, domain, p[0], p[1], dir[0], dir[1], slice, f0, R, zDomain, floor, showModel, showSlice, showCritical]);

  // ── Map ─────────────────────────────────────────────────────────────────
  const mapLayers = useMemo<Layer[]>(() => {
    const out: Layer[] = [
      { kind: 'heatmap', z: scene.map.z, xDomain: domain.x, yDomain: domain.y, zDomain, opacity: 0.55 },
      { kind: 'segments', ...scene.segs, color: 'neutral', width: 1, opacity: 0.7 },
    ];

    const M = Math.max(Math.abs(eig.l1), Math.abs(eig.l2));
    if (showModel && M > FLAT_EPS) {
      const local: Domain2 = { x: [p[0] - R, p[0] + R], y: [p[1] - R, p[1] + R] };
      const qz = evalOnGrid((x, y) => 0.5 * quadForm(H, [x - p[0], y - p[1]]), local.x, local.y, CONIC_N, CONIC_N).z;
      const segs = { x1: [] as number[], y1: [] as number[], x2: [] as number[], y2: [] as number[] };
      for (const s of CONIC_STEPS) {
        for (const sign of [1, -1]) {
          const c = contourSegments(qz, local.x, local.y, sign * 0.5 * M * R * R * s);
          segs.x1.push(...c.x1);
          segs.y1.push(...c.y1);
          segs.x2.push(...c.x2);
          segs.y2.push(...c.y2);
        }
      }
      out.push({ kind: 'segments', ...segs, color: 'secondary', width: 1.5, opacity: 0.95 });
    }

    // Eigenvector axes, coloured by the sign of their curvature.
    const axes: [Vec2, number, string][] = [
      [eig.v1, eig.l1, 'e₁'],
      [eig.v2, eig.l2, 'e₂'],
    ];
    for (const [e, l, name] of axes) {
      const r = 0.9 * R;
      out.push({
        kind: 'segments',
        x1: [p[0] - r * e[0]],
        y1: [p[1] - r * e[1]],
        x2: [p[0] + r * e[0]],
        y2: [p[1] + r * e[1]],
        color: signColor(l),
        width: 2,
        dash: [6, 4],
      });
      out.push({ kind: 'text', x: p[0] + r * e[0], y: p[1] + r * e[1], text: name, color: signColor(l), dx: 4, dy: -4 });
    }

    if (showSlice) {
      out.push({
        kind: 'segments',
        x1: [p[0] + tA * dir[0]],
        y1: [p[1] + tA * dir[1]],
        x2: [p[0] + tB * dir[0]],
        y2: [p[1] + tB * dir[1]],
        color: 'fit',
        width: 1.5,
        opacity: 0.6,
      });
    }

    if (showCritical) {
      const groups: [Shape[], string, boolean][] = [
        [['bowl'], 'reference', false],
        [['dome'], 'residual', false],
        [['saddle'], 'text', true],
        [['trough', 'ridge', 'flat'], 'neutral', false],
      ];
      for (const [shapes, color, hollow] of groups) {
        const pts = scene.critical.filter((c) => shapes.includes(c.shape));
        if (pts.length) out.push({ kind: 'points', xs: pts.map((c) => c.p[0]), ys: pts.map((c) => c.p[1]), color, radius: 5, hollow });
      }
    }

    if (showStep) {
      const gMax = Math.max(Math.hypot(...g0), Math.hypot(...g1), Math.hypot(g0[0] + Hd[0], g0[1] + Hd[1]), 1e-12);
      const k = (0.7 * R) / gMax;
      out.push(
        { kind: 'arrow', x1: p[0], y1: p[1], x2: q[0], y2: q[1], color: 'highlight', width: 2, label: 'd' },
        { kind: 'arrow', x1: p[0], y1: p[1], x2: p[0] + k * g0[0], y2: p[1] + k * g0[1], color: 'data', width: 2 },
        { kind: 'arrow', x1: q[0], y1: q[1], x2: q[0] + k * g0[0], y2: q[1] + k * g0[1], color: 'data', width: 1.5, opacity: 0.35 },
        {
          kind: 'arrow',
          x1: q[0] + k * g0[0],
          y1: q[1] + k * g0[1],
          x2: q[0] + k * (g0[0] + Hd[0]),
          y2: q[1] + k * (g0[1] + Hd[1]),
          color: 'text',
          width: 1.5,
          label: 'Hd',
        },
        { kind: 'arrow', x1: q[0], y1: q[1], x2: q[0] + k * g1[0], y2: q[1] + k * g1[1], color: 'data', width: 2 },
      );
    }

    out.push({
      kind: 'arrow',
      x1: p[0],
      y1: p[1],
      x2: p[0] + 0.75 * R * dir[0],
      y2: p[1] + 0.75 * R * dir[1],
      color: 'fit',
      width: 2.5,
      label: 'v',
      draggable: true,
      onDrag: (x, y) => setTheta(x - p[0], y - p[1]),
    });
    out.push({
      kind: 'points',
      xs: [p[0]],
      ys: [p[1]],
      color: 'highlight',
      radius: 7,
      draggable: true,
      onDrag: (_i, x, y) => setP(x, y),
    });
    return out;
  }, [scene, domain, zDomain, p[0], p[1], H, eig, R, dir[0], dir[1], tA, tB, g0, g1, Hd, q[0], q[1], showModel, showSlice, showCritical, showStep]);

  // ── Slice strip ─────────────────────────────────────────────────────────
  const strip = useMemo(() => {
    const ts: number[] = [];
    const fs: number[] = [];
    const para: number[] = [];
    slice.ts.forEach((t, i) => {
      if (Math.abs(t) > T) return;
      ts.push(t);
      fs.push(slice.fs[i]);
      para.push(slice.para[i]);
    });
    // Fitted to the slice itself, not to the whole surface: on a steep surface
    // the whole range would flatten the very bend the strip is there to show.
    let lo = Math.min(f0, ...fs);
    let hi = Math.max(f0, ...fs);
    if (hi - lo < 1e-9) {
      lo -= 0.5;
      hi += 0.5;
    }
    const pad = 0.15 * (hi - lo);
    return { ts, fs, para, y: [lo - pad, hi + pad] as [number, number] };
  }, [slice, T, f0]);

  const stripLayers = useMemo<Layer[]>(() => {
    const out: Layer[] = [{ kind: 'vline', x: 0, color: 'neutral', width: 1 }];
    if (showSlice) {
      out.push({ kind: 'polyline', xs: strip.ts, ys: strip.fs, color: 'fit', width: 2.5 });
      const xs: number[] = [];
      const ys: number[] = [];
      strip.ts.forEach((t, i) => {
        const z = strip.para[i];
        if (z >= strip.y[0] && z <= strip.y[1]) {
          xs.push(t);
          ys.push(z);
        }
      });
      out.push({ kind: 'polyline', xs, ys, color: 'text', width: 1.5, dash: [5, 4] });
    }
    out.push({ kind: 'points', xs: [0], ys: [f0], color: 'highlight', radius: 6 });
    return out;
  }, [strip, f0, showSlice]);

  // ── Curvature rose ──────────────────────────────────────────────────────
  const M = Math.max(Math.abs(eig.l1), Math.abs(eig.l2));
  const roseR = M > FLAT_EPS ? 1.25 * M : 1;
  const roseLayers = useMemo<Layer[]>(() => {
    const out: Layer[] = [];
    for (const [e, l] of [
      [eig.v1, eig.l1],
      [eig.v2, eig.l2],
    ] as [Vec2, number][]) {
      out.push({
        kind: 'segments',
        x1: [-roseR * e[0]],
        y1: [-roseR * e[1]],
        x2: [roseR * e[0]],
        y2: [roseR * e[1]],
        color: signColor(l),
        width: 1,
        dash: [4, 4],
      });
    }
    // One polyline per run of constant sign, so each run takes its own colour.
    let run: { xs: number[]; ys: number[]; sign: number } | null = null;
    const flush = () => {
      if (run && run.xs.length > 1) {
        out.push({ kind: 'polyline', xs: run.xs, ys: run.ys, color: run.sign > 0 ? 'reference' : 'residual', width: 2 });
      }
    };
    for (let i = 0; i <= ROSE_N; i++) {
      const a = (2 * Math.PI * i) / ROSE_N;
      const k = curvatureAlong(H, a);
      const sign = k >= 0 ? 1 : -1;
      const pt: Vec2 = [Math.abs(k) * Math.cos(a), Math.abs(k) * Math.sin(a)];
      if (!run || run.sign !== sign) {
        flush();
        // Start the new run where the old one ended, so the outline has no gap.
        run = { xs: run ? [run.xs[run.xs.length - 1]] : [], ys: run ? [run.ys[run.ys.length - 1]] : [], sign };
      }
      run.xs.push(pt[0]);
      run.ys.push(pt[1]);
    }
    flush();

    const r = Math.abs(kappa);
    out.push(
      { kind: 'segments', x1: [-r * dir[0]], y1: [-r * dir[1]], x2: [r * dir[0]], y2: [r * dir[1]], color: 'fit', width: 2 },
      {
        kind: 'points',
        xs: [r * dir[0]],
        ys: [r * dir[1]],
        color: 'fit',
        radius: 6,
        draggable: true,
        onDrag: (_i, x, y) => setTheta(x, y),
      },
    );
    return out;
  }, [H, eig, roseR, kappa, dir[0], dir[1]]);

  const c = Math.cos(th - eig.phi);
  const s = Math.sin(th - eig.phi);
  const trueChange: Vec2 = [g1[0] - g0[0], g1[1] - g0[1]];

  return (
    <Stage
      pinned={
        <>
          <div className="plot-pair">
            <div className="plot-pair-cell">
              <div className="plot-caption">The surface, the local model at p, and the slice along v</div>
              <Plot3D
                xDomain={domain.x}
                yDomain={domain.y}
                zDomain={zDomain}
                layers={layers3d}
                xLabel="x"
                yLabel="y"
                zLabel="f"
                height="fill"
              />
            </div>
            <div className="plot-pair-cell">
              <div className="plot-caption">From above: drag p (yellow) and the direction v (orange)</div>
              <Plot2D
                xDomain={domain.x}
                yDomain={domain.y}
                layers={mapLayers}
                xLabel="x"
                yLabel="y"
                height="fill"
                equalAspect
                fixedView
              />
            </div>
          </div>
          <div className="hessian-row">
            <div className="plot-pair-cell">
              <div className="plot-caption">The slice f(p + tv) against t, with its parabola</div>
              <Plot2D
                xDomain={[-T, T]}
                yDomain={strip.y}
                layers={stripLayers}
                xLabel="t"
                yLabel="f"
                height={150}
                margin={{ ...defaultMargin, left: 56 }}
                fixedView
                tickCount={4}
              />
            </div>
            <div className="plot-pair-cell">
              <div className="plot-caption">Curvature rose: |vᵀHv| by direction</div>
              <Plot2D
                xDomain={[-roseR, roseR]}
                yDomain={[-roseR, roseR]}
                layers={roseLayers}
                height={150}
                margin={{ top: 6, right: 6, bottom: 6, left: 6 }}
                equalAspect
                fixedView
                tickCount={0}
                grid={false}
              />
            </div>
          </div>
          <Readout
            items={[
              { label: 'p', value: vec(p) },
              { label: 'f(p)', value: f0, decimals: 3 },
              { label: '∇f(p)', value: vec(g0) },
              { label: 'H', value: matrix(H) },
              { label: 'λ₁', value: eig.l1, decimals: 3 },
              { label: 'λ₂', value: eig.l2, decimals: 3 },
              { label: 'det H', value: det2(H), decimals: 3 },
              { label: 'tr H', value: trace2(H), decimals: 3 },
              { label: 'vᵀHv', value: kappa, decimals: 3 },
              { label: 'shape', value: SHAPE_WORDS[shape] },
            ]}
          />
          <Formula>
            <Mark color="fit">vᵀHv</Mark> = <Mark color={signColor(eig.l1)}>λ₁</Mark>cos²(θ − φ) +{' '}
            <Mark color={signColor(eig.l2)}>λ₂</Mark>sin²(θ − φ) = <Mark color={signColor(eig.l1)}>{fmt(eig.l1)}</Mark>·
            {fmt(c * c)} + <Mark color={signColor(eig.l2)}>{fmt(eig.l2)}</Mark>·{fmt(s * s)} ={' '}
            <Mark color="fit">{fmt(kappa)}</Mark>
          </Formula>
          {showStep ? (
            <Formula>
              <Mark color="data">∇f(p + d) − ∇f(p)</Mark> = {vec(trueChange, 3)}
              <FormulaGap />
              <Mark color="text">Hd</Mark> = {vec(Hd, 3)}
            </Formula>
          ) : (
            <Formula>
              <Mark color="secondary">f(p + d)</Mark> ≈ f(p) + ∇f·d + ½dᵀHd
            </Formula>
          )}
          <div className="note">
            {shapeSentence(shape, atCritical, eig.l1, eig.l2)} {surface.note}
          </div>
        </>
      }
    />
  );
}
