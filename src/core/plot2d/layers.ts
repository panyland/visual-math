/**
 * Layer descriptors and their canvas renderers.
 *
 * A layer is a plain object, never a component. A visualization builds an
 * array of them from its current state and hands it to `Plot2D`; nothing in
 * the drawing path holds state of its own. Adding a new mark means adding a
 * variant here and a case to `drawLayer` — no other file changes.
 */

import { divergingRgb, resolveColor, viridisRgb, withAlpha } from '../color';
import {
  type Viewport,
  plotHeight,
  plotWidth,
  toPixelX,
  toPixelY,
  unitsPerPixelX,
} from './viewport';

export interface PointsLayer {
  kind: 'points';
  xs: readonly number[];
  ys: readonly number[];
  color?: string;
  /** Radius in pixels. */
  radius?: number;
  /** Draw hollow circles instead of filled discs. */
  hollow?: boolean;
  /** Index of a point to emphasise, typically the one under the cursor. */
  highlighted?: number | null;
  /** Makes the points grabbable; `Plot2D` calls back with data coordinates. */
  draggable?: boolean;
  onDrag?: (index: number, x: number, y: number) => void;
  opacity?: number;
}

export interface PolylineLayer {
  kind: 'polyline';
  xs: readonly number[];
  ys: readonly number[];
  color?: string;
  width?: number;
  dash?: number[];
  opacity?: number;
}

export interface FunctionLayer {
  kind: 'function';
  f: (x: number) => number;
  color?: string;
  width?: number;
  dash?: number[];
  /** Samples across the visible width; defaults to one per pixel. */
  samples?: number;
  opacity?: number;
}

/**
 * A vector, drawn from one point to another with a head at the tip.
 *
 * The head is sized in pixels rather than data units so it stays the same
 * shape under zoom and under an unequal aspect ratio.
 */
export interface ArrowLayer {
  kind: 'arrow';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color?: string;
  width?: number;
  /** Head length in pixels. */
  head?: number;
  label?: string;
  opacity?: number;
  /**
   * Makes the tip grabbable. `Plot2D` hit-tests `(x2, y2)` and calls back with
   * data coordinates — which is how a reader edits a matrix by dragging the
   * place its basis vector lands.
   */
  draggable?: boolean;
  onDrag?: (x: number, y: number) => void;
}

/** A closed shape, for the region a transformation carries the unit square to. */
export interface PolygonLayer {
  kind: 'polygon';
  xs: readonly number[];
  ys: readonly number[];
  color?: string;
  /** Outline colour. Defaults to `color`. */
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
}

/**
 * Many filled polygons, each with its own colour, drawn in one pass.
 *
 * For a region cut into pieces that are coloured by a value — a Riemann sum
 * made visible. A heatmap cannot do this job: it is limited to a rectangle,
 * paints everything outside the data as its lowest colour, and blurs cells into
 * each other, when the point is that each piece is one flat value. Nor can a
 * `polygon` layer per piece, which would pay a canvas save and restore for each
 * of what may be well over a thousand pieces.
 */
export interface PatchesLayer {
  kind: 'patches';
  polygons: readonly { xs: readonly number[]; ys: readonly number[] }[];
  /** One fill per polygon, in any form the canvas accepts. Missing entries use `color`. */
  fills?: readonly string[];
  color?: string;
  /** A single outline colour shared by every polygon. Omitted or `'none'` draws no outline. */
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  /**
   * Outline each polygon in its own fill, hiding the hairline seams antialiasing
   * leaves between neighbours. For a fine mesh meant to read as one smooth field.
   */
  seamless?: boolean;
}

/** Vertical or arbitrary line segments, used for residuals and error bars. */
export interface SegmentsLayer {
  kind: 'segments';
  x1: readonly number[];
  y1: readonly number[];
  x2: readonly number[];
  y2: readonly number[];
  color?: string;
  width?: number;
  dash?: number[];
  opacity?: number;
}

export interface AreaLayer {
  kind: 'area';
  xs: readonly number[];
  /** Upper and lower boundary of the band. */
  y1: readonly number[];
  y2: readonly number[];
  color?: string;
  opacity?: number;
}

export interface BarsLayer {
  kind: 'bars';
  /** Bar centres. */
  xs: readonly number[];
  ys: readonly number[];
  /** Bar width in data units. */
  width: number;
  color?: string;
  baseline?: number;
  opacity?: number;
}

/** Vertical stems from a baseline, the natural mark for a discrete spectrum. */
export interface StemsLayer {
  kind: 'stems';
  xs: readonly number[];
  ys: readonly number[];
  color?: string;
  width?: number;
  baseline?: number;
  /** Draw a dot at the tip of each stem. */
  dot?: boolean;
  opacity?: number;
}

export interface HLineLayer {
  kind: 'hline';
  y: number;
  color?: string;
  width?: number;
  dash?: number[];
}

export interface VLineLayer {
  kind: 'vline';
  x: number;
  color?: string;
  width?: number;
  dash?: number[];
}

export interface TextLayer {
  kind: 'text';
  x: number;
  y: number;
  text: string;
  color?: string;
  /** Offset from the anchor in pixels. */
  dx?: number;
  dy?: number;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  font?: string;
}

/**
 * A scalar field drawn as an image. `z` is row-major with row `j` at `ys[j]`,
 * matching what `evalOnGrid` produces.
 */
export interface HeatmapLayer {
  kind: 'heatmap';
  z: readonly (readonly number[])[];
  xDomain: [number, number];
  yDomain: [number, number];
  /** Value range mapped to the colour scale; computed from `z` when omitted. */
  zDomain?: [number, number];
  opacity?: number;
  /** Apply a log-like compression, useful for error surfaces spanning decades. */
  log?: boolean;
  /**
   * Colour with the diverging map instead of viridis, for signed values. Pass
   * a `zDomain` symmetric about zero so zero lands on the neutral middle.
   */
  diverging?: boolean;
}

export type Layer =
  | PointsLayer
  | PolylineLayer
  | FunctionLayer
  | ArrowLayer
  | PolygonLayer
  | PatchesLayer
  | SegmentsLayer
  | AreaLayer
  | BarsLayer
  | StemsLayer
  | HLineLayer
  | VLineLayer
  | TextLayer
  | HeatmapLayer;

function setStroke(ctx: CanvasRenderingContext2D, color: string | undefined, width = 2, dash?: number[], fallback?: string) {
  ctx.strokeStyle = resolveColor(color, (fallback as never) ?? 'data');
  ctx.lineWidth = width;
  ctx.setLineDash(dash ?? []);
}

/** Skip non-finite values, breaking the path so a pole does not draw a spike. */
function strokePolyline(
  ctx: CanvasRenderingContext2D,
  v: Viewport,
  xs: readonly number[],
  ys: readonly number[],
) {
  ctx.beginPath();
  let pending = false;
  for (let i = 0; i < xs.length; i++) {
    const y = ys[i];
    if (!Number.isFinite(y) || !Number.isFinite(xs[i])) {
      pending = false;
      continue;
    }
    const px = toPixelX(v, xs[i]);
    const py = toPixelY(v, y);
    // A value far outside the viewport would make the path degenerate; clamp
    // the pixel coordinate rather than dropping the segment, so the curve
    // still leaves the frame in the right direction.
    const cy = Math.max(-1e5, Math.min(1e5, py));
    if (pending) ctx.lineTo(px, cy);
    else ctx.moveTo(px, cy);
    pending = true;
  }
  ctx.stroke();
}

interface HeatmapBitmap {
  canvas: HTMLCanvasElement;
  lo: number;
  hi: number;
  log: boolean;
  diverging: boolean;
}

/**
 * The coloured bitmap of each `z` last drawn, so a layer whose values and
 * colouring are unchanged is only blitted. `z` is treated as immutable: new
 * values must come in a new array.
 */
const heatmapBitmaps = new WeakMap<object, HeatmapBitmap>();

function drawHeatmap(ctx: CanvasRenderingContext2D, v: Viewport, l: HeatmapLayer, dpr: number) {
  const ny = l.z.length;
  if (ny === 0) return;
  const nx = l.z[0].length;
  if (nx === 0) return;

  let lo = l.zDomain?.[0];
  let hi = l.zDomain?.[1];
  if (lo === undefined || hi === undefined) {
    lo = Infinity;
    hi = -Infinity;
    for (const row of l.z) {
      for (const v2 of row) {
        if (!Number.isFinite(v2)) continue;
        if (v2 < lo) lo = v2;
        if (v2 > hi) hi = v2;
      }
    }
  }
  const span = hi - lo;
  const log = Boolean(l.log);
  const diverging = Boolean(l.diverging);

  let bitmap = heatmapBitmaps.get(l.z);
  if (!bitmap || bitmap.lo !== lo || bitmap.hi !== hi || bitmap.log !== log || bitmap.diverging !== diverging) {
    // Build the field at its own resolution and let the canvas scale it up; a
    // per-screen-pixel loop would be far slower for no visible gain.
    // createImageData/putImageData ignore the transform, so route through a
    // scratch canvas and draw that as an image instead.
    const scratch = document.createElement('canvas');
    scratch.width = nx;
    scratch.height = ny;
    const sctx = scratch.getContext('2d');
    if (!sctx) return;
    const img = sctx.createImageData(nx, ny);
    const norm = (value: number): number => {
      if (!Number.isFinite(value)) return 0;
      if (span <= 0) return 0.5;
      const t = (value - lo!) / span;
      return log ? Math.log1p(9 * Math.max(0, t)) / Math.log(10) : t;
    };
    for (let j = 0; j < ny; j++) {
      // Row 0 of `z` is the lowest y, which is the bottom of the image.
      const srcRow = l.z[ny - 1 - j];
      for (let i = 0; i < nx; i++) {
        const [r, g, b] = (diverging ? divergingRgb : viridisRgb)(norm(srcRow[i]));
        const o = (j * nx + i) * 4;
        img.data[o] = r;
        img.data[o + 1] = g;
        img.data[o + 2] = b;
        img.data[o + 3] = 255;
      }
    }
    sctx.putImageData(img, 0, 0);
    bitmap = { canvas: scratch, lo, hi, log, diverging };
    heatmapBitmaps.set(l.z, bitmap);
  }

  const x0 = toPixelX(v, l.xDomain[0]);
  const x1 = toPixelX(v, l.xDomain[1]);
  const y0 = toPixelY(v, l.yDomain[1]);
  const y1 = toPixelY(v, l.yDomain[0]);

  ctx.save();
  ctx.globalAlpha = l.opacity ?? 1;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(bitmap.canvas, x0, y0, x1 - x0, y1 - y0);
  ctx.restore();
  void dpr;
}

export function drawLayer(
  ctx: CanvasRenderingContext2D,
  v: Viewport,
  layer: Layer,
  dpr: number,
): void {
  ctx.save();
  if ('opacity' in layer && layer.opacity !== undefined) ctx.globalAlpha = layer.opacity;

  switch (layer.kind) {
    case 'heatmap':
      drawHeatmap(ctx, v, layer, dpr);
      break;

    case 'points': {
      const r = layer.radius ?? 5;
      const color = resolveColor(layer.color, 'data');
      for (let i = 0; i < layer.xs.length; i++) {
        const x = layer.xs[i];
        const y = layer.ys[i];
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        const px = toPixelX(v, x);
        const py = toPixelY(v, y);
        const isHot = layer.highlighted === i;
        ctx.beginPath();
        ctx.arc(px, py, isHot ? r + 2 : r, 0, Math.PI * 2);
        if (layer.hollow) {
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.setLineDash([]);
          ctx.stroke();
        } else {
          ctx.fillStyle = color;
          ctx.fill();
          // A dark rim separates overlapping points without adding a hue.
          ctx.strokeStyle = 'rgba(0,0,0,0.45)';
          ctx.lineWidth = 1;
          ctx.setLineDash([]);
          ctx.stroke();
        }
        if (isHot) {
          ctx.beginPath();
          ctx.arc(px, py, r + 6, 0, Math.PI * 2);
          ctx.strokeStyle = withAlpha('#ffffff', 0.5);
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
      break;
    }

    case 'polyline':
      setStroke(ctx, layer.color, layer.width ?? 2, layer.dash, 'fit');
      strokePolyline(ctx, v, layer.xs, layer.ys);
      break;

    case 'function': {
      const n = layer.samples ?? Math.max(2, Math.ceil(plotWidth(v)));
      const step = (v.xDomain[1] - v.xDomain[0]) / (n - 1);
      const xs = new Array<number>(n);
      const ys = new Array<number>(n);
      for (let i = 0; i < n; i++) {
        const x = v.xDomain[0] + step * i;
        xs[i] = x;
        ys[i] = layer.f(x);
      }
      setStroke(ctx, layer.color, layer.width ?? 2, layer.dash, 'fit');
      strokePolyline(ctx, v, xs, ys);
      break;
    }

    case 'arrow': {
      const color = resolveColor(layer.color, 'data');
      const px1 = toPixelX(v, layer.x1);
      const py1 = toPixelY(v, layer.y1);
      const px2 = toPixelX(v, layer.x2);
      const py2 = toPixelY(v, layer.y2);
      const dx = px2 - px1;
      const dy = py2 - py1;
      const len = Math.hypot(dx, dy);
      const head = Math.min(layer.head ?? 12, len * 0.5);

      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = layer.width ?? 2.5;
      ctx.setLineDash([]);
      ctx.lineCap = 'round';

      if (len < 1e-6) {
        // A zero vector still has to be visible, or a collapsed basis vector
        // would simply vanish with no explanation.
        ctx.beginPath();
        ctx.arc(px1, py1, 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const ux = dx / len;
        const uy = dy / len;
        // Stop the shaft where the head starts, so the line does not show
        // through a translucent head.
        ctx.beginPath();
        ctx.moveTo(px1, py1);
        ctx.lineTo(px2 - ux * head * 0.9, py2 - uy * head * 0.9);
        ctx.stroke();

        const wing = head * 0.42;
        ctx.beginPath();
        ctx.moveTo(px2, py2);
        ctx.lineTo(px2 - ux * head + -uy * wing, py2 - uy * head + ux * wing);
        ctx.lineTo(px2 - ux * head - -uy * wing, py2 - uy * head - ux * wing);
        ctx.closePath();
        ctx.fill();

        if (layer.label) {
          ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillStyle = color;
          // Offset perpendicular to the shaft so the label clears the arrow.
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(layer.label, px2 + ux * 14 - uy * 12, py2 + uy * 14 + ux * 12);
        }
      }
      break;
    }

    case 'polygon': {
      if (layer.xs.length < 2) break;
      ctx.beginPath();
      ctx.moveTo(toPixelX(v, layer.xs[0]), toPixelY(v, layer.ys[0]));
      for (let i = 1; i < layer.xs.length; i++) {
        ctx.lineTo(toPixelX(v, layer.xs[i]), toPixelY(v, layer.ys[i]));
      }
      ctx.closePath();
      ctx.fillStyle = resolveColor(layer.color, 'fit');
      ctx.fill();
      if (layer.stroke !== 'none') {
        ctx.strokeStyle = resolveColor(layer.stroke ?? layer.color, 'fit');
        ctx.lineWidth = layer.strokeWidth ?? 1.5;
        ctx.setLineDash([]);
        ctx.stroke();
      }
      break;
    }

    case 'patches': {
      const fallback = resolveColor(layer.color, 'fit');
      const trace = (xs: readonly number[], ys: readonly number[]) => {
        ctx.moveTo(toPixelX(v, xs[0]), toPixelY(v, ys[0]));
        for (let k = 1; k < xs.length; k++) ctx.lineTo(toPixelX(v, xs[k]), toPixelY(v, ys[k]));
        ctx.closePath();
      };
      // Fills differ per polygon, so each needs its own path; the outline is
      // one colour and goes down afterwards as a single path over all of them.
      for (let i = 0; i < layer.polygons.length; i++) {
        const { xs, ys } = layer.polygons[i];
        if (xs.length < 3) continue;
        ctx.beginPath();
        trace(xs, ys);
        ctx.fillStyle = layer.fills?.[i] ?? fallback;
        ctx.fill();
        if (layer.seamless) {
          ctx.strokeStyle = ctx.fillStyle;
          ctx.lineWidth = 1;
          ctx.setLineDash([]);
          ctx.stroke();
        }
      }
      if (layer.stroke && layer.stroke !== 'none') {
        ctx.beginPath();
        for (const { xs, ys } of layer.polygons) if (xs.length >= 3) trace(xs, ys);
        setStroke(ctx, layer.stroke, layer.strokeWidth ?? 1, undefined, 'grid');
        ctx.stroke();
      }
      break;
    }

    case 'segments':
      setStroke(ctx, layer.color, layer.width ?? 1.5, layer.dash, 'residual');
      ctx.beginPath();
      for (let i = 0; i < layer.x1.length; i++) {
        if (!Number.isFinite(layer.y1[i]) || !Number.isFinite(layer.y2[i])) continue;
        ctx.moveTo(toPixelX(v, layer.x1[i]), toPixelY(v, layer.y1[i]));
        ctx.lineTo(toPixelX(v, layer.x2[i]), toPixelY(v, layer.y2[i]));
      }
      ctx.stroke();
      break;

    case 'area': {
      ctx.fillStyle = resolveColor(layer.color, 'fit');
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < layer.xs.length; i++) {
        if (!Number.isFinite(layer.y1[i])) continue;
        const px = toPixelX(v, layer.xs[i]);
        const py = toPixelY(v, layer.y1[i]);
        if (started) ctx.lineTo(px, py);
        else {
          ctx.moveTo(px, py);
          started = true;
        }
      }
      for (let i = layer.xs.length - 1; i >= 0; i--) {
        if (!Number.isFinite(layer.y2[i])) continue;
        ctx.lineTo(toPixelX(v, layer.xs[i]), toPixelY(v, layer.y2[i]));
      }
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'bars': {
      ctx.fillStyle = resolveColor(layer.color, 'data');
      const base = layer.baseline ?? 0;
      const pxBase = toPixelY(v, base);
      const halfPx = (layer.width / 2) / unitsPerPixelX(v);
      for (let i = 0; i < layer.xs.length; i++) {
        const cx = toPixelX(v, layer.xs[i]);
        const top = toPixelY(v, layer.ys[i]);
        // Leave a hairline gap so adjacent bars stay distinguishable.
        ctx.fillRect(cx - halfPx + 0.5, Math.min(top, pxBase), Math.max(1, 2 * halfPx - 1), Math.abs(pxBase - top));
      }
      break;
    }

    case 'stems': {
      const base = layer.baseline ?? 0;
      const pxBase = toPixelY(v, base);
      setStroke(ctx, layer.color, layer.width ?? 2, undefined, 'data');
      ctx.beginPath();
      for (let i = 0; i < layer.xs.length; i++) {
        if (!Number.isFinite(layer.ys[i])) continue;
        const px = toPixelX(v, layer.xs[i]);
        ctx.moveTo(px, pxBase);
        ctx.lineTo(px, toPixelY(v, layer.ys[i]));
      }
      ctx.stroke();
      if (layer.dot) {
        ctx.fillStyle = resolveColor(layer.color, 'data');
        for (let i = 0; i < layer.xs.length; i++) {
          if (!Number.isFinite(layer.ys[i])) continue;
          ctx.beginPath();
          ctx.arc(toPixelX(v, layer.xs[i]), toPixelY(v, layer.ys[i]), 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case 'hline': {
      setStroke(ctx, layer.color, layer.width ?? 1, layer.dash, 'neutral');
      const py = toPixelY(v, layer.y);
      ctx.beginPath();
      ctx.moveTo(v.margin.left, py);
      ctx.lineTo(v.margin.left + plotWidth(v), py);
      ctx.stroke();
      break;
    }

    case 'vline': {
      setStroke(ctx, layer.color, layer.width ?? 1, layer.dash, 'neutral');
      const px = toPixelX(v, layer.x);
      ctx.beginPath();
      ctx.moveTo(px, v.margin.top);
      ctx.lineTo(px, v.margin.top + plotHeight(v));
      ctx.stroke();
      break;
    }

    case 'text':
      ctx.fillStyle = resolveColor(layer.color, 'text');
      ctx.font = layer.font ?? '12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = layer.align ?? 'left';
      ctx.textBaseline = layer.baseline ?? 'alphabetic';
      ctx.fillText(
        layer.text,
        toPixelX(v, layer.x) + (layer.dx ?? 0),
        toPixelY(v, layer.y) + (layer.dy ?? 0),
      );
      break;
  }

  ctx.restore();
}
