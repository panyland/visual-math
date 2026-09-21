/**
 * Axes, grid and tick labels.
 *
 * Tick selection comes from d3-scale, which picks the "nice" round values a
 * reader expects (1, 2, 5 and their decades) and re-picks them sensibly as the
 * viewport zooms.
 */

import { scaleLinear } from 'd3-scale';
import { palette } from '../color';
import { type Viewport, plotHeight, plotWidth, toPixelX, toPixelY } from './viewport';

export interface AxesOptions {
  xLabel?: string;
  yLabel?: string;
  /** Draw the light background grid. */
  grid?: boolean;
  /** Emphasise the lines at x = 0 and y = 0 when they are in view. */
  zeroLines?: boolean;
  /** Roughly how many ticks to aim for per axis. */
  tickCount?: number;
}

/** Fewest decimals that still represent the tick spacing exactly. */
function decimalsFor(step: number): number {
  const s = Math.abs(step);
  if (!Number.isFinite(s) || s === 0) return 0;
  for (let d = 0; d <= 8; d++) {
    const scaled = s * 10 ** d;
    if (Math.abs(scaled - Math.round(scaled)) < 1e-6 * Math.max(1, scaled)) return d;
  }
  return 8;
}

/** Format a tick so labels stay short across very different magnitudes. */
export function formatTick(value: number, step: number): string {
  if (value === 0) return '0';
  const magnitude = Math.abs(value);
  if (magnitude >= 1e5 || magnitude < 1e-4) return value.toExponential(1);
  return value.toFixed(decimalsFor(step));
}

export function xTicks(v: Viewport, count = 8): number[] {
  return scaleLinear().domain(v.xDomain).ticks(count);
}

export function yTicks(v: Viewport, count = 6): number[] {
  return scaleLinear().domain(v.yDomain).ticks(count);
}

export function drawAxes(ctx: CanvasRenderingContext2D, v: Viewport, o: AxesOptions = {}): void {
  const { grid = true, zeroLines = true, tickCount } = o;
  const left = v.margin.left;
  const top = v.margin.top;
  const w = plotWidth(v);
  const h = plotHeight(v);

  const tx = xTicks(v, tickCount ?? 8);
  const ty = yTicks(v, tickCount ?? 6);
  const xStep = tx.length > 1 ? tx[1] - tx[0] : 1;
  const yStep = ty.length > 1 ? ty[1] - ty[0] : 1;

  ctx.save();
  ctx.setLineDash([]);

  if (grid) {
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const t of tx) {
      // Half-pixel offset keeps a 1px line crisp rather than blurred over two.
      const px = Math.round(toPixelX(v, t)) + 0.5;
      ctx.moveTo(px, top);
      ctx.lineTo(px, top + h);
    }
    for (const t of ty) {
      const py = Math.round(toPixelY(v, t)) + 0.5;
      ctx.moveTo(left, py);
      ctx.lineTo(left + w, py);
    }
    ctx.stroke();
  }

  if (zeroLines) {
    ctx.strokeStyle = palette.axis;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (v.xDomain[0] <= 0 && v.xDomain[1] >= 0) {
      const px = Math.round(toPixelX(v, 0)) + 0.5;
      ctx.moveTo(px, top);
      ctx.lineTo(px, top + h);
    }
    if (v.yDomain[0] <= 0 && v.yDomain[1] >= 0) {
      const py = Math.round(toPixelY(v, 0)) + 0.5;
      ctx.moveTo(left, py);
      ctx.lineTo(left + w, py);
    }
    ctx.stroke();
  }

  // Frame.
  ctx.strokeStyle = palette.axis;
  ctx.lineWidth = 1;
  ctx.strokeRect(left + 0.5, top + 0.5, w, h);

  ctx.fillStyle = palette.muted;
  ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const t of tx) {
    ctx.fillText(formatTick(t, xStep), toPixelX(v, t), top + h + 6);
  }

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const t of ty) {
    ctx.fillText(formatTick(t, yStep), left - 8, toPixelY(v, t));
  }

  ctx.fillStyle = palette.text;
  ctx.font = '12px system-ui, sans-serif';
  if (o.xLabel) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(o.xLabel, left + w / 2, v.height - 2);
  }
  if (o.yLabel) {
    ctx.save();
    ctx.translate(11, top + h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(o.yLabel, 0, 0);
    ctx.restore();
  }

  ctx.restore();
}
