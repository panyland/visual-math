/**
 * xᵀAx as a heatmap with its level sets.
 *
 * The level sets are drawn from their exact parametrisation on the eigen-axes
 * (see geometry.ts), so an ellipse, a hyperbola and a pair of lines are each
 * the true curve. Handles sit where the ±1 level set crosses each eigen-axis,
 * at 1/√|λ|; dragging one turns the axes and sets that |λ|. A draggable x
 * shows q(x) and half its gradient, Ax, crossing its level set at a right
 * angle — on a stretched bowl it points across the valley, not down it.
 */

import { useEffect, useMemo, useRef } from 'react';
import { Plot2D } from '../../core/plot2d/Plot2D';
import type { Layer } from '../../core/plot2d/layers';
import { Readout } from '../../ui/Readout';
import { Stage } from '../../ui/Stage';
import { Formula, FormulaGap, Mark } from '../calculus/Formula';
import type { ViewProps } from '../types';
import type { Params } from './index';
import {
  QF_PRESETS,
  conditionNumber,
  definiteness,
  eigenSym,
  form,
  fromEigen,
  gradient,
  levelSet,
  type Curve,
  type QfPresetId,
} from './geometry';

const VIEW = 2.5;
/** Past the requested view, since equal aspect widens one axis. */
const REACH = VIEW * 2;
const HEAT_N = 181;
/** Handles are kept inside this radius; at it, λ is taken as zero. */
const EDGE = VIEW * 0.92;
/** Closest a handle may come, which caps |λ| at about 3, the slider range. */
const INNER = 0.58;
/** Spacing of the level sets along the steepest axis. */
const SPACING = VIEW / 6;
const LEVELS = 14;

const fmt = (x: number, d = 2) => (Math.abs(x) < 5e-10 ? 0 : x).toFixed(d);
const signed = (x: number, d = 2) => (x < 0 ? `− ${fmt(-x, d)}` : `+ ${fmt(x, d)}`);

/** Many polylines as one segments layer, so the layer count never changes. */
function asSegments(curves: Curve[]) {
  const x1: number[] = [];
  const y1: number[] = [];
  const x2: number[] = [];
  const y2: number[] = [];
  for (const c of curves) {
    for (let i = 0; i + 1 < c.xs.length; i++) {
      x1.push(c.xs[i]);
      y1.push(c.ys[i]);
      x2.push(c.xs[i + 1]);
      y2.push(c.ys[i + 1]);
    }
  }
  return { x1, y1, x2, y2 };
}

export function View({ params, set }: ViewProps<Params>) {
  const { preset, a, b, c, px, py, showHeatmap, showLevels, showEigen, showGradient } = params;

  const lastPreset = useRef(preset);
  useEffect(() => {
    if (preset === lastPreset.current) return;
    lastPreset.current = preset;
    const s = QF_PRESETS[preset as QfPresetId]?.sym;
    if (s) set({ a: s.a, b: s.b, c: s.c });
  }, [preset, set]);

  const sym = useMemo(() => ({ a, b, c }), [a, b, c]);
  const e = useMemo(() => eigenSym(sym), [sym]);
  const [l1, l2] = e.lambda;
  const kind = definiteness(e.lambda);
  const kappa = conditionNumber(e.lambda);
  const zero1 = kind === 'zero' || (kind.endsWith('semidefinite') && Math.abs(l1) < Math.abs(l2));
  const zero2 = kind === 'zero' || (kind.endsWith('semidefinite') && !zero1);
  const qx = form(sym, px, py);
  const [gx, gy] = gradient(sym, px, py);

  const heat = useMemo(() => {
    const z: number[][] = [];
    for (let j = 0; j < HEAT_N; j++) {
      const y = -REACH + (2 * REACH * j) / (HEAT_N - 1);
      const row: number[] = [];
      for (let i = 0; i < HEAT_N; i++) row.push(form(sym, -REACH + (2 * REACH * i) / (HEAT_N - 1), y));
      z.push(row);
    }
    // Scaled to the largest value on the circle of radius VIEW, so the colour
    // spends its range on what is on screen rather than on the far corners.
    const top = Math.max(Math.abs(l1), Math.abs(l2)) * VIEW * VIEW || 1;
    return { z, top };
  }, [sym, l1, l2]);

  const levels = useMemo(() => {
    const regular: Curve[] = [];
    const scale = Math.max(Math.abs(l1), Math.abs(l2));
    if (scale > 0) {
      for (const [sign, steep] of [
        [1, Math.max(l1, 0)],
        [-1, Math.max(-l2, 0)],
      ] as const) {
        if (steep <= 1e-9 * scale) continue;
        for (let j = 1; j <= LEVELS; j++) regular.push(...levelSet(e, sign * steep * (j * SPACING) ** 2, REACH));
      }
    }
    return {
      regular: asSegments(regular),
      unit: asSegments([...levelSet(e, 1, REACH), ...levelSet(e, -1, REACH)]),
      zero: asSegments(levelSet(e, 0, REACH)),
    };
  }, [e, l1, l2]);

  const throughX = useMemo(() => asSegments(levelSet(e, qx, REACH)), [e, qx]);

  const layers = useMemo<Layer[]>(() => {
    const out: Layer[] = [];
    const empty = { x1: [], y1: [], x2: [], y2: [] };
    if (showHeatmap) {
      out.push({
        kind: 'heatmap',
        z: heat.z,
        xDomain: [-REACH, REACH],
        yDomain: [-REACH, REACH],
        zDomain: [-heat.top, heat.top],
        diverging: true,
        opacity: 0.9,
      });
    }
    out.push({ kind: 'segments', ...(showLevels ? levels.regular : empty), color: 'text', width: 1, opacity: 0.45 });
    out.push({ kind: 'segments', ...(showLevels ? levels.unit : empty), color: 'secondary', width: 2.5 });
    out.push({ kind: 'segments', ...(showLevels ? levels.zero : empty), color: 'text', width: 1.5, dash: [6, 5], opacity: 0.8 });
    out.push({ kind: 'segments', ...(showLevels ? throughX : empty), color: 'highlight', width: 1.5, dash: [4, 4] });

    // The eigen-axes and their handles.
    const handle = (i: 0 | 1) => {
      const v = i === 0 ? e.v1 : e.v2;
      const l = e.lambda[i];
      const zero = i === 0 ? zero1 : zero2;
      const r = zero ? EDGE : Math.max(INNER, Math.min(EDGE, 1 / Math.sqrt(Math.abs(l))));
      return [r * v[0], r * v[1]];
    };
    const onDrag = (_k: number, x: number, y: number) => {
      const r = Math.hypot(x, y);
      if (r < 0.2) return;
      const phi = Math.atan2(y, x);
      const d = [x / r, y / r];
      // The handle being dragged is whichever eigen-direction the cursor is
      // nearer to. Deciding by direction, not by λ order, keeps the drag on
      // the same axis when its λ passes the other one.
      const i = Math.abs(d[0] * e.v1[0] + d[1] * e.v1[1]) >= Math.abs(d[0] * e.v2[0] + d[1] * e.v2[1]) ? 0 : 1;
      const current = e.lambda[i];
      const other = e.lambda[1 - i];
      const sign = current < 0 && !(i === 0 ? zero1 : zero2) ? -1 : 1;
      const rr = Math.max(INNER, r);
      const lambda = rr >= EDGE * 0.98 ? 0 : sign / (rr * rr);
      const next = fromEigen(lambda, other, phi);
      set({ a: next.a, b: next.b, c: next.c });
    };
    ([0, 1] as const).forEach((i) => {
      const v = i === 0 ? e.v1 : e.v2;
      const color = i === 0 ? 'fit' : 'reference';
      const on = showEigen;
      out.push({
        kind: 'segments',
        x1: on ? [-REACH * 2 * v[0]] : [],
        y1: on ? [-REACH * 2 * v[1]] : [],
        x2: on ? [REACH * 2 * v[0]] : [],
        y2: on ? [REACH * 2 * v[1]] : [],
        color,
        width: 1.5,
        opacity: 0.85,
      });
      const [hx, hy] = handle(i);
      out.push({
        kind: 'text',
        x: on ? hx : NaN,
        y: on ? hy : NaN,
        text: `λ${'₁₂'[i]} = ${fmt(e.lambda[i])}`,
        color,
        dx: 10,
        dy: -12,
        font: '600 12px ui-monospace, SFMono-Regular, Menlo, monospace',
      });
      out.push({
        kind: 'points',
        xs: on ? [hx, -hx] : [],
        ys: on ? [hy, -hy] : [],
        color,
        radius: 6,
        hollow: true,
        draggable: on,
        onDrag,
      });
    });

    out.push({
      kind: 'arrow',
      x1: px,
      y1: py,
      x2: px + (showGradient ? gx / 2 : 0),
      y2: py + (showGradient ? gy / 2 : 0),
      color: 'residual',
      width: showGradient ? 2.5 : 0,
      label: showGradient ? 'Ax' : undefined,
    });
    out.push({
      kind: 'points',
      xs: [px],
      ys: [py],
      color: 'highlight',
      radius: 6,
      draggable: true,
      onDrag: (_k, x, y) => {
        const clamp = (v: number) => Math.round(Math.max(-REACH, Math.min(REACH, v)) * 100) / 100;
        set({ px: clamp(x), py: clamp(y) });
      },
    });
    return out;
  }, [heat, levels, throughX, e, zero1, zero2, px, py, gx, gy, showHeatmap, showLevels, showEigen, showGradient, set]);

  const semi = (l: number, zero: boolean) => (zero ? '∞' : fmt(1 / Math.sqrt(Math.abs(l)), 3));

  return (
    <Stage
      pinned={
        <>
          <Plot2D
            xDomain={[-VIEW, VIEW]}
            yDomain={[-VIEW, VIEW]}
            layers={layers}
            xLabel="x₁"
            yLabel="x₂"
            equalAspect
            grid={false}
            height="fill"
          />
          <Readout
            items={[
              { label: 'λ₁', value: zero1 ? 0 : l1, decimals: 3 },
              { label: 'λ₂', value: zero2 ? 0 : l2, decimals: 3 },
              { label: 'A is', value: kind },
              { label: 'κ = |λ|max/|λ|min', value: Number.isFinite(kappa) ? kappa : '∞', decimals: 2 },
              { label: '1/√|λ₁|, 1/√|λ₂|', value: `${semi(l1, zero1)}, ${semi(l2, zero2)}` },
              { label: 'q(x)', value: qx, decimals: 3 },
              { label: '∇q = 2Ax', value: `(${fmt(gx)}, ${fmt(gy)})` },
            ]}
          />
          <Formula>
            q(x) = xᵀAx = {fmt(a)}x₁² {signed(2 * b)}x₁x₂ {signed(c)}x₂² ={' '}
            <Mark color="fit">{fmt(zero1 ? 0 : l1)}u²</Mark> <Mark color="reference">{signed(zero2 ? 0 : l2)}w²</Mark>
            <FormulaGap />
            u, w = coordinates along <Mark color="fit">v₁</Mark>, <Mark color="reference">v₂</Mark>
            <FormulaGap />
            <Mark color="highlight">q({fmt(px)}, {fmt(py)})</Mark> = {fmt(qx, 3)}
          </Formula>
        </>
      }
    />
  );
}
