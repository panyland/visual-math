/**
 * The 2D plotting surface.
 *
 * Owns the canvas, its size, and pointer interaction. Everything drawn comes
 * from the `layers` prop, so a visualization stays a pure function of its
 * state and never touches the canvas directly.
 *
 * Interaction: drag a draggable point to move it, drag the background to pan,
 * scroll to zoom about the cursor. With `onBackgroundClick`, a press and
 * release on the background that moves less than `CLICK_SLOP` pixels is a
 * click, not a pan. Pan and zoom live in component state so a
 * module does not have to manage them, but a module can pin the view by
 * passing `fixedView`.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { palette } from '../color';
import { type AxesOptions, drawAxes } from './axes';
import { type Layer, drawLayer } from './layers';
import { handleLayers, nearestPoint } from './hit';
import {
  type Viewport,
  applyEqualAspect,
  defaultMargin,
  isInsidePlot,
  makeViewport,
  pan,
  toDataX,
  toDataY,
  zoomAt,
} from './viewport';

export interface Plot2DProps extends AxesOptions {
  xDomain: [number, number];
  yDomain: [number, number];
  layers: Layer[];
  /** One data unit spans the same pixel distance on both axes. */
  equalAspect?: boolean;
  /** Disable pan and zoom, for plots whose axes carry fixed meaning. */
  fixedView?: boolean;
  margin?: Viewport['margin'];
  /**
   * Pixel height, or `'fill'` to take the height the layout gives it. With
   * `'fill'` the size is decided by CSS rather than by a number typed into
   * each module, so one rule controls how large every main plot is.
   */
  height?: number | 'fill';
  /** Reported on every pointer move over the plot, in data coordinates. */
  onHover?: (x: number, y: number) => void;
  /**
   * Called with data coordinates when the background is clicked without a
   * drag. While it is set, the background does not start panning until the
   * pointer has moved `CLICK_SLOP` pixels, so a click never nudges the view.
   */
  onBackgroundClick?: (x: number, y: number) => void;
}

/** How far, in pixels, a press may wander and still count as a click. */
const CLICK_SLOP = 4;

interface DragState {
  mode: 'point' | 'pan';
  /**
   * Point mode: which handle, as a position in `handleLayers(layers)`, not a
   * raw layer index, so layers added or dropped mid-drag cannot steal it.
   * Pan mode: -1 pans, -2 is a fixed view that only listens for a click.
   */
  layerIndex: number;
  pointIndex: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  moved: boolean;
}

export function Plot2D({
  xDomain,
  yDomain,
  layers,
  equalAspect = false,
  fixedView = false,
  height = 380,
  margin = defaultMargin,
  onHover,
  onBackgroundClick,
  ...axesOptions
}: Plot2DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fill = height === 'fill';
  const [size, setSize] = useState({ width: 640, height: fill ? 420 : (height as number) });

  // Pan and zoom offsets applied on top of the domains the module asks for.
  // Kept as a viewport override rather than a transform so the axis ticks are
  // computed from the range actually on screen.
  const [override, setOverride] = useState<{ x: [number, number]; y: [number, number] } | null>(null);
  const dragRef = useRef<DragState | null>(null);
  // `layer` is a handle position, as in DragState.
  const [hovered, setHovered] = useState<{ layer: number; point: number } | null>(null);

  // A module that changes its own domains should win over a stale pan.
  const domainKey = `${xDomain[0]},${xDomain[1]},${yDomain[0]},${yDomain[1]}`;
  const lastDomainKey = useRef(domainKey);
  if (lastDomainKey.current !== domainKey) {
    lastDomainKey.current = domainKey;
    if (override !== null) setOverride(null);
  }

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const w = entry.contentRect.width;
      const h = entry.contentRect.height;
      setSize((s) => {
        const nextW = w > 0 ? w : s.width;
        // Only a filling plot takes its height from the box; a fixed one sets
        // the box height itself, and reading it back would be circular.
        const nextH = fill && h > 0 ? h : s.height;
        if (Math.abs(s.width - nextW) < 0.5 && Math.abs(s.height - nextH) < 0.5) return s;
        return { width: nextW, height: nextH };
      });
    });
    ro.observe(el);
    setSize((s) => ({
      width: el.clientWidth || s.width,
      height: fill ? el.clientHeight || s.height : s.height,
    }));
    return () => ro.disconnect();
  }, [fill]);

  useEffect(() => {
    if (!fill) setSize((s) => ({ ...s, height: height as number }));
  }, [height, fill]);

  const buildViewport = useCallback((): Viewport => {
    const vx = override?.x ?? xDomain;
    const vy = override?.y ?? yDomain;
    const v = makeViewport([...vx] as [number, number], [...vy] as [number, number], size.width, size.height, margin);
    return equalAspect ? applyEqualAspect(v) : v;
  }, [override, xDomain, yDomain, size.width, size.height, margin, equalAspect]);

  // Redraw on the next frame rather than synchronously, so a burst of pointer
  // events during a drag collapses into one paint.
  const frameRef = useRef<number | null>(null);
  useEffect(() => {
    const draw = () => {
      frameRef.current = null;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const v = buildViewport();
      const pw = Math.max(1, Math.round(v.width * dpr));
      const ph = Math.max(1, Math.round(v.height * dpr));
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, v.width, v.height);
      ctx.fillStyle = palette.panel;
      ctx.fillRect(0, 0, v.width, v.height);

      drawAxes(ctx, v, axesOptions);

      // Clip marks to the plot area so a curve cannot scribble over the labels.
      ctx.save();
      ctx.beginPath();
      ctx.rect(
        v.margin.left,
        v.margin.top,
        v.width - v.margin.left - v.margin.right,
        v.height - v.margin.top - v.margin.bottom,
      );
      ctx.clip();
      const hoveredLayer = hovered ? handleLayers(layers)[hovered.layer] : -1;
      layers.forEach((layer, i) => {
        if (layer.kind === 'points' && hoveredLayer === i && hovered && hovered.point >= 0) {
          drawLayer(ctx, v, { ...layer, highlighted: hovered.point }, dpr);
        } else {
          drawLayer(ctx, v, layer, dpr);
        }
      });
      ctx.restore();
    };

    if (frameRef.current === null) frameRef.current = requestAnimationFrame(draw);
    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, [layers, buildViewport, hovered, axesOptions]);

  const localCoords = (e: React.PointerEvent | React.WheelEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { px: e.clientX - rect.left, py: e.clientY - rect.top };
  };

  /**
   * Topmost grabbable handle under the cursor, searching later layers first so
   * the mark drawn on top is the one picked up.
   *
   * Two kinds of handle: a point in a `points` layer, and the tip of an
   * `arrow`. An arrow reports `pointIndex` of -1, since it has only one.
   */
  const findDraggable = (v: Viewport, px: number, py: number) => {
    const handles = handleLayers(layers);
    for (let h = handles.length - 1; h >= 0; h--) {
      const l = layers[handles[h]];
      if (l.kind === 'points') {
        const hit = nearestPoint(v, l.xs, l.ys, px, py);
        if (hit) return { layerIndex: h, pointIndex: hit.index };
      } else if (l.kind === 'arrow') {
        const hit = nearestPoint(v, [l.x2], [l.y2], px, py, 14);
        if (hit) return { layerIndex: h, pointIndex: -1 };
      }
    }
    return null;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const v = buildViewport();
    const { px, py } = localCoords(e);
    if (!isInsidePlot(v, px, py)) return;

    const grab = findDraggable(v, px, py);
    if (grab) {
      dragRef.current = {
        mode: 'point',
        layerIndex: grab.layerIndex,
        pointIndex: grab.pointIndex,
        startX: px,
        startY: py,
        lastX: px,
        lastY: py,
        moved: false,
      };
    } else {
      const layerIndex = fixedView ? -2 : -1;
      dragRef.current = { mode: 'pan', layerIndex, pointIndex: -1, startX: px, startY: py, lastX: px, lastY: py, moved: false };
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const v = buildViewport();
    const { px, py } = localCoords(e);
    const drag = dragRef.current;

    if (drag) {
      if (Math.hypot(px - drag.startX, py - drag.startY) > CLICK_SLOP) drag.moved = true;
      if (drag.mode === 'point') {
        const layer = layers[handleLayers(layers)[drag.layerIndex]];
        if (layer?.kind === 'points' && layer.onDrag) {
          layer.onDrag(drag.pointIndex, toDataX(v, px), toDataY(v, py));
        } else if (layer?.kind === 'arrow' && layer.onDrag) {
          layer.onDrag(toDataX(v, px), toDataY(v, py));
        }
      } else if (drag.layerIndex === -1) {
        // Hold still until this is clearly a drag rather than a click. The
        // anchor is left where the press began, so the first pan catches up.
        if (onBackgroundClick && !drag.moved) return;
        // `v` already folds in any existing pan, so this composes correctly.
        const panned = pan(v, px - drag.lastX, py - drag.lastY);
        setOverride({ x: panned.xDomain, y: panned.yDomain });
      }
      drag.lastX = px;
      drag.lastY = py;
      return;
    }

    if (isInsidePlot(v, px, py)) {
      onHover?.(toDataX(v, px), toDataY(v, py));
      const near = findDraggable(v, px, py);
      const next = near ? { layer: near.layerIndex, point: near.pointIndex } : null;
      // Only touch state when the highlight actually changes, or every mouse
      // move would trigger a React render.
      if (next?.layer !== hovered?.layer || next?.point !== hovered?.point) setHovered(next);
    } else if (hovered) {
      setHovered(null);
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // The pointer may already have been released; nothing to undo.
    }
    if (drag && !drag.moved && drag.mode === 'pan' && onBackgroundClick) {
      const v = buildViewport();
      const { px, py } = localCoords(e);
      if (isInsidePlot(v, px, py)) onBackgroundClick(toDataX(v, px), toDataY(v, py));
    }
  };

  // Wheel zoom is registered natively because React's synthetic wheel handler
  // is passive, and a passive listener cannot preventDefault the page scroll.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || fixedView) return;
    const handler = (e: WheelEvent) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const v = buildViewport();
      if (!isInsidePlot(v, px, py)) return;
      e.preventDefault();
      const factor = Math.exp(e.deltaY * 0.0015);
      const z = zoomAt(v, px, py, factor);
      setOverride({ x: z.xDomain, y: z.yDomain });
    };
    canvas.addEventListener('wheel', handler, { passive: false });
    return () => canvas.removeEventListener('wheel', handler);
  }, [buildViewport, fixedView]);

  const cursor = hovered ? 'grab' : fixedView ? 'default' : 'crosshair';

  return (
    <div ref={containerRef} className={`plot2d${fill ? ' fill' : ''}`}>
      <canvas
        ref={canvasRef}
        style={{
          width: '100%',
          height: fill ? '100%' : size.height,
          display: 'block',
          cursor,
          touchAction: 'none',
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => setHovered(null)}
      />
      {!fixedView && override && (
        <button className="plot2d-reset" onClick={() => setOverride(null)} type="button">
          reset view
        </button>
      )}
    </div>
  );
}
