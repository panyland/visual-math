/**
 * The four subspaces, as two planes side by side.
 *
 * Left is the input space, cut into the row space and the null space; right is
 * the output space, cut into the column space and the left null space. Each
 * pair meets at a right angle, and the corner is drawn.
 *
 * Two draggable vectors carry the story:
 *
 * 1. x on the left splits into xᵣ + xₙ. The null-space part vanishes under A,
 *    so Ax on the right is the image of xᵣ alone: the row space is carried one
 *    to one onto the column space, and everything else is lost.
 * 2. b on the right splits into b̂ + e. b̂ is the part A can reach; e is in the
 *    left null space, which no input reaches. That split is least squares, and
 *    x̂ = A⁺b is the row-space input that lands on b̂.
 */

import { useEffect, useMemo, useRef } from 'react';
import { palette, withAlpha } from '../../core/color';
import type { Matrix, Vector } from '../../core/math/linalg';
import { Plot2D } from '../../core/plot2d/Plot2D';
import type { Layer } from '../../core/plot2d/layers';
import { Readout } from '../../ui/Readout';
import { Stage } from '../../ui/Stage';
import { Formula, FormulaGap, Mark } from '../calculus/Formula';
import { embed2, flat, type Point2 } from '../linear-transformations/geometry';
import type { ViewProps } from '../types';
import type { Params } from './index';
import { PRESETS, analyse, snapVector, type PresetId } from './geometry';

/** Half-width of both planes. The same scale on both, so lengths compare across them. */
const SPAN = 3;
/** How far lines are drawn: past the edge, since equal aspect widens one axis. */
const REACH = SPAN * 4;
/** Below this, a vector counts as zero when printed. */
const DUST = 1e-9;

const fmt = (x: number, d = 2) => (Math.abs(x) < 5e-10 ? 0 : x).toFixed(d);
const vec = (v: readonly number[]) => `(${v.map((x) => fmt(x)).join(', ')})`;
const round = (x: number) => Math.round(x * 100) / 100;

/** Layers for one subspace of a plane (or of the line drawn as the x-axis). */
function subspace(out: Layer[], basis: Vector[], ambient: number, role: keyof typeof palette) {
  const drawing = flat(basis.map(embed2), REACH);
  if (drawing.kind === 'plane' || (ambient === 1 && basis.length === 1)) {
    if (ambient === 1) {
      out.push({ kind: 'segments', x1: [-REACH], y1: [0], x2: [REACH], y2: [0], color: role, width: 5, opacity: 0.55 });
    } else {
      const c = (drawing as { corners: Point2[] }).corners;
      out.push({
        kind: 'polygon',
        xs: c.map((p) => p[0]),
        ys: c.map((p) => p[1]),
        color: withAlpha(palette[role], 0.1),
        stroke: 'none',
      });
    }
  } else if (drawing.kind === 'line') {
    out.push({
      kind: 'segments',
      x1: [drawing.from[0]],
      y1: [drawing.from[1]],
      x2: [drawing.to[0]],
      y2: [drawing.to[1]],
      color: role,
      width: 3,
      opacity: 0.85,
    });
  } else if (drawing.kind === 'point') {
    out.push({ kind: 'points', xs: [0], ys: [0], color: role, radius: 5, hollow: true });
  }
}

/** A small square at the origin where two perpendicular lines meet. */
function rightAngle(out: Layer[], one: Vector[], two: Vector[]) {
  if (one.length !== 1 || two.length !== 1 || one[0].length !== 2) return;
  const s = SPAN * 0.07;
  let [u, w] = [one[0], two[0]];
  // Put the corner in the quadrant the first line's arrow points into.
  if (u[0] + u[1] < 0) u = [-u[0], -u[1]];
  if (w[0] * u[1] - w[1] * u[0] > 0) w = [-w[0], -w[1]];
  out.push({
    kind: 'polyline',
    xs: [s * u[0], s * (u[0] + w[0]), s * w[0]],
    ys: [s * u[1], s * (u[1] + w[1]), s * w[1]],
    color: 'text',
    width: 1.5,
    opacity: 0.8,
  });
}

/**
 * Fill a section of the layer list up to a fixed length with empty layers.
 *
 * Plot2D remembers a drag by the index of the layer being dragged. A section
 * whose length changes mid-drag — a subspace going from a wash to a line as
 * the rank drops — would shift every later index, and the drag would carry on
 * moving a different arrow. Padding each variable section keeps every
 * draggable arrow at the same index for the whole drag.
 */
function pad(out: Layer[], start: number, count: number) {
  if (out.length > start + count) throw new Error('four-subspaces: layer section overflow');
  while (out.length < start + count) out.push({ kind: 'segments', x1: [], y1: [], x2: [], y2: [] });
}

/** The line space R¹, drawn as the x-axis of its plot. */
function lineSpace(out: Layer[]) {
  out.push({ kind: 'segments', x1: [-REACH], y1: [0], x2: [REACH], y2: [0], color: 'neutral', width: 1.5 });
}

/**
 * A label for a tip on a line space. Every arrow there ends on the x-axis, so
 * labels beside the tips would pile up; they are stacked in rows instead,
 * negative rows above the axis and the rest below.
 */
function stackedLabel(out: Layer[], tip: Vector, text: string, color: string, row: number) {
  out.push({
    kind: 'text',
    x: tip[0],
    y: 0,
    text,
    color,
    dx: 4,
    dy: row < 0 ? -12 + 15 * (row + 1) : 16 + 15 * row,
    baseline: 'middle',
    font: '600 13px ui-monospace, SFMono-Regular, Menlo, monospace',
  });
}

function dashed(out: Layer[], from: Vector, to: Vector, color: string) {
  const [x1, y1] = embed2(from);
  const [x2, y2] = embed2(to);
  out.push({ kind: 'segments', x1: [x1], y1: [y1], x2: [x2], y2: [y2], color, width: 1.2, dash: [4, 4], opacity: 0.8 });
}

export function View({ params, set }: ViewProps<Params>) {
  const { shape, preset, a11, a12, a21, a22, x1, x2, b1, b2, showRows, showColumns, showSplitX, showLeastSquares } =
    params;
  const m = shape === '1x2' ? 1 : 2;
  const n = shape === '2x1' ? 1 : 2;

  // A preset writes its entries into the sliders. Only a change fires it, so
  // mounting never overwrites entries the reader has moved.
  const lastPreset = useRef(preset);
  useEffect(() => {
    if (preset === lastPreset.current) return;
    lastPreset.current = preset;
    const p = PRESETS[preset as PresetId]?.matrix;
    if (p) set({ a11: p[0][0], a12: p[0][1], a21: p[1][0], a22: p[1][1] });
  }, [preset, set]);

  const a = useMemo<Matrix>(
    () =>
      [
        [a11, a12],
        [a21, a22],
      ]
        .slice(0, m)
        .map((row) => row.slice(0, n)),
    [m, n, a11, a12, a21, a22],
  );
  const x = useMemo(() => [x1, x2].slice(0, n), [n, x1, x2]);
  const b = useMemo(() => [b1, b2].slice(0, m), [m, b1, b2]);
  const r = useMemo(() => analyse(a, x, b), [a, x, b]);
  const { spaces } = r;

  const eNorm = Math.hypot(...r.e);
  const reachable = eNorm <= 1e-9 * Math.max(1, Math.hypot(...b));

  const clampSpan = (v: number) => Math.max(-SPAN * 1.2, Math.min(SPAN * 1.2, v));

  const domainLayers = useMemo<Layer[]>(() => {
    const out: Layer[] = [];
    const onLine = n === 1;
    if (onLine) lineSpace(out);
    subspace(out, spaces.row, n, 'reference');
    subspace(out, spaces.nullspace, n, 'data');
    rightAngle(out, spaces.row, spaces.nullspace);
    pad(out, 0, 4);

    /** An arrow from the origin, labelled beside its tip or, on a line, in a stacked row. */
    const tip = (v: Vector, color: string, text: string | undefined, row: number, width: number, extra = {}) => {
      const [px, py] = embed2(v);
      out.push({ kind: 'arrow', x1: 0, y1: 0, x2: px, y2: py, color, width, label: onLine ? undefined : text, ...extra });
      if (onLine && text) stackedLabel(out, v, text, color, row);
    };

    if (showRows) {
      for (let i = 0; i < m; i++) {
        const other = m === 2 ? a[1 - i] : null;
        tip(a[i], 'fit', m === 1 ? 'row' : `row ${i + 1}`, i, 2, {
          draggable: true,
          onDrag: (dx: number, dy: number) => {
            const raw = onLine ? [round(clampSpan(dx))] : [round(clampSpan(dx)), round(clampSpan(dy))];
            const v = snapVector(raw, other);
            const patch: Record<string, number> = {};
            v.forEach((value, j) => (patch[`a${i + 1}${j + 1}`] = value));
            set(patch as Partial<Params>);
          },
        });
      }
    }

    if (showLeastSquares) {
      const [hx, hy] = embed2(r.xHat);
      out.push({ kind: 'points', xs: [hx], ys: [hy], color: 'secondary', radius: 6, hollow: true });
      if (onLine) stackedLabel(out, r.xHat, 'x̂', 'secondary', -2);
      else {
        out.push({
          kind: 'text',
          x: hx,
          y: hy,
          text: 'x̂',
          color: 'secondary',
          dx: -9,
          dy: -10,
          align: 'right',
          baseline: 'middle',
          font: '600 13px ui-monospace, SFMono-Regular, Menlo, monospace',
        });
      }
    }

    // When one part is zero, x is the other part and the two arrows coincide;
    // one arrow with a combined label says so instead of two stacked labels.
    const splitStart = out.length;
    const hasRow = Math.hypot(...r.xRow) > DUST;
    const hasNull = Math.hypot(...r.xNull) > DUST;
    let xLabel = 'x';
    if (showSplitX) {
      if (hasRow && hasNull) {
        dashed(out, r.xRow, x, 'data');
        dashed(out, r.xNull, x, 'reference');
        tip(r.xRow, 'reference', 'xᵣ', 0, 2);
        tip(r.xNull, 'data', 'xₙ', 0, 2);
      } else if (hasRow) xLabel = 'x = xᵣ';
      else if (hasNull) xLabel = 'x = xₙ';
    }
    pad(out, splitStart, 4);

    tip(x, 'highlight', xLabel, -1, 2.5, {
      draggable: true,
      onDrag: (dx: number, dy: number) =>
        set(onLine ? { x1: round(clampSpan(dx)) } : { x1: round(clampSpan(dx)), x2: round(clampSpan(dy)) }),
    });
    return out;
  }, [a, m, n, x, r, spaces, showRows, showSplitX, showLeastSquares, set]);

  const codomainLayers = useMemo<Layer[]>(() => {
    const out: Layer[] = [];
    const onLine = m === 1;
    if (onLine) lineSpace(out);
    subspace(out, spaces.column, m, 'reference');
    subspace(out, spaces.leftNull, m, 'residual');
    rightAngle(out, spaces.column, spaces.leftNull);
    pad(out, 0, 4);

    const tip = (v: Vector, color: string, text: string | undefined, row: number, width: number, extra = {}) => {
      const [px, py] = embed2(v);
      out.push({ kind: 'arrow', x1: 0, y1: 0, x2: px, y2: py, color, width, label: onLine ? undefined : text, ...extra });
      if (onLine && text) stackedLabel(out, v, text, color, row);
    };

    if (showColumns) {
      for (let j = 0; j < n; j++) {
        const col = a.map((row) => row[j]);
        const other = n === 2 ? a.map((row) => row[1 - j]) : null;
        tip(col, 'fit', n === 1 ? 'col' : `col ${j + 1}`, j, 2, {
          draggable: true,
          onDrag: (dx: number, dy: number) => {
            const raw = onLine ? [round(clampSpan(dx))] : [round(clampSpan(dx)), round(clampSpan(dy))];
            const v = snapVector(raw, other);
            const patch: Record<string, number> = {};
            v.forEach((value, i) => (patch[`a${i + 1}${j + 1}`] = value));
            set(patch as Partial<Params>);
          },
        });
      }
    }

    tip(r.ax, 'highlight', 'Ax', -1, 2.5);

    if (showLeastSquares) {
      const hasHat = Math.hypot(...r.bHat) > DUST;
      let bLabel = 'b';
      const residualStart = out.length;
      if (!reachable && hasHat) {
        // e runs from b̂ to b, so it is drawn where it lives: at right angles
        // to the column space, labelled at its middle to keep clear of b.
        const [fx, fy] = embed2(r.bHat);
        const [bx, by] = embed2(b);
        out.push({ kind: 'arrow', x1: fx, y1: fy, x2: bx, y2: by, color: 'residual', width: 2, head: 10 });
        out.push({
          kind: 'text',
          x: (fx + bx) / 2,
          y: (fy + by) / 2,
          text: 'e',
          color: 'residual',
          dx: 8,
          dy: 0,
          baseline: 'middle',
          font: '600 13px ui-monospace, SFMono-Regular, Menlo, monospace',
        });
        tip(r.bHat, 'reference', 'b̂', 0, 2);
      } else if (reachable) bLabel = 'b = b̂';
      else bLabel = 'b = e';
      pad(out, residualStart, 4);
      tip(b, 'secondary', bLabel, -2, 2.5, {
        draggable: true,
        onDrag: (dx: number, dy: number) =>
          set(onLine ? { b1: round(clampSpan(dx)) } : { b1: round(clampSpan(dx)), b2: round(clampSpan(dy)) }),
      });
    }
    return out;
  }, [a, m, n, b, r, spaces, reachable, showColumns, showLeastSquares, set]);

  const rank = spaces.rank;

  return (
    <Stage
      pinned={
        <>
          <div className="plot-pair">
            <div className="plot-pair-cell">
              <div className="plot-caption">
                input space R{n === 1 ? '¹' : '²'}: <Mark color="reference">row space</Mark> ⊥{' '}
                <Mark color="data">null space</Mark>
              </div>
              <Plot2D
                xDomain={[-SPAN, SPAN]}
                yDomain={[-SPAN, SPAN]}
                layers={domainLayers}
                equalAspect
                grid={false}
                xLabel="x₁"
                yLabel={n === 1 ? '' : 'x₂'}
                height="fill"
              />
            </div>
            <div className="plot-pair-cell">
              <div className="plot-caption">
                output space R{m === 1 ? '¹' : '²'}: <Mark color="reference">column space</Mark> ⊥{' '}
                <Mark color="residual">left null space</Mark>
              </div>
              <Plot2D
                xDomain={[-SPAN, SPAN]}
                yDomain={[-SPAN, SPAN]}
                layers={codomainLayers}
                equalAspect
                grid={false}
                xLabel="y₁"
                yLabel={m === 1 ? '' : 'y₂'}
                height="fill"
              />
            </div>
          </div>

          <Readout
            items={[
              { label: 'rank r', value: rank, decimals: 0 },
              { label: 'dim C(Aᵀ) = r', value: spaces.row.length, decimals: 0 },
              { label: 'dim N(A) = n − r', value: spaces.nullspace.length, decimals: 0 },
              { label: 'dim C(A) = r', value: spaces.column.length, decimals: 0 },
              { label: 'dim N(Aᵀ) = m − r', value: spaces.leftNull.length, decimals: 0 },
              ...(showLeastSquares ? [{ label: '‖e‖', value: reachable ? 0 : eNorm, decimals: 3 }] : []),
              {
                label: 'σ',
                value: spaces.singularValues.map((s) => fmt(s, 3)).join(', '),
                muted: true,
              },
            ]}
          />

          <Formula>
            <Mark color="highlight">x</Mark> = <Mark color="reference">xᵣ</Mark> + <Mark color="data">xₙ</Mark> ={' '}
            <Mark color="reference">{vec(r.xRow)}</Mark> + <Mark color="data">{vec(r.xNull)}</Mark>
            <FormulaGap />
            <Mark color="highlight">Ax</Mark> = A<Mark color="reference">xᵣ</Mark> ={' '}
            <Mark color="highlight">{vec(r.ax)}</Mark>
            <FormulaGap />A<Mark color="data">xₙ</Mark> = 0
          </Formula>
          {showLeastSquares && (
            <Formula>
              <Mark color="secondary">b</Mark> = <Mark color="reference">b̂</Mark> + <Mark color="residual">e</Mark> ={' '}
              <Mark color="reference">{vec(r.bHat)}</Mark> + <Mark color="residual">{vec(reachable ? r.e.map(() => 0) : r.e)}</Mark>
              <FormulaGap />
              Aᵀ<Mark color="residual">e</Mark> = 0
              <FormulaGap />
              <Mark color="secondary">x̂</Mark> = A⁺<Mark color="secondary">b</Mark> ={' '}
              <Mark color="secondary">{vec(r.xHat)}</Mark>, A<Mark color="secondary">x̂</Mark> ={' '}
              <Mark color="reference">b̂</Mark>
            </Formula>
          )}
        </>
      }
    />
  );
}
