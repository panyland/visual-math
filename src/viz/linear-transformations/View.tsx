/**
 * A matrix as a map between two spaces that need not be the same size.
 *
 * Four claims, each visible rather than asserted:
 *
 * 1. The columns of the matrix are where the input axes land, so a 2 x 1 has
 *    one arrow in the plane and a 1 x 2 has two arrows on a line. Counting the
 *    arrows and counting the dimensions they span is what rank means.
 * 2. The image is everything the map can reach. When it is smaller than the
 *    output space, most targets are simply not on it, and no choice of x can
 *    put them there. That is what "no solution" looks like.
 * 3. The null space is everything crushed to zero. Playing the motion shrinks
 *    it to the origin. Anything living in it can be added to a solution for
 *    free, which is what "infinitely many solutions" looks like.
 * 4. Both spaces share one plane, with a line drawn as the x-axis inside it,
 *    so the squish and the lift are a single motion instead of two pictures.
 */

import { useEffect, useMemo, useRef } from 'react';
import { withAlpha, palette } from '../../core/color';
import { Plot2D } from '../../core/plot2d/Plot2D';
import type { Layer } from '../../core/plot2d/layers';
import { determinant, matVec, norm, vecSub, type Matrix } from '../../core/math/linalg';
import { imageBasis, kernelBasis, pseudoSolve, rankOf, svd } from '../../core/math/svd';
import { Readout } from '../../ui/Readout';
import { Stage } from '../../ui/Stage';
import type { ViewProps } from '../types';
import type { Params } from './index';
import {
  SIZES,
  carry,
  domainGrid,
  embed2,
  flat,
  place,
  reach,
  reduceToRank,
  sceneMap,
  unitShape,
  type MapShape,
  type Point2,
} from './geometry';

/** How far the input grid reaches, and how finely it is ruled. */
const EXTENT = 2;
const STEP = 0.5;

/**
 * The smallest half-width the view is allowed, and the largest.
 *
 * The floor holds every default matrix with room to spare, so for anything of
 * ordinary size the view does not move at all; it only grows when a matrix or
 * a target would otherwise run off the edge.
 */
const MIN_SPAN = 3;
const MAX_SPAN = 9;

/**
 * How far past the view the image is drawn, in multiples of the half-width.
 *
 * The image does not move, so it can simply run off every edge; equal aspect
 * widens the view sideways, and a line cut short of the wall would read as a
 * segment rather than a line.
 */
const IMAGE_REACH = 4;

/**
 * How far the gap may be from zero and still count as closed.
 *
 * Relative to the size of the target, because the question is whether b lies
 * *on* the image, and "on" has to survive the arithmetic that put it there.
 */
const SOLVED_TOLERANCE = 1e-8;

export function View({ params, set }: ViewProps<Params>) {
  const {
    shape: shapeKey, t, play, dropRank,
    a11, a12, a21, a22,
    b1, b2,
    showGrid, showUnitShape, showColumns, showImage, showKernel, showSolution,
  } = params;

  const { rows, cols } = SIZES[shapeKey as MapShape] ?? SIZES['1x2'];

  // One 2 x 2 block of sliders serves all three shapes, cropped to the one in
  // use, so switching shape keeps the entries the reader has already set.
  const matrix = useMemo<Matrix>(
    () =>
      [
        [a11, a12],
        [a21, a22],
      ]
        .slice(0, rows)
        .map((row) => row.slice(0, cols)),
    [rows, cols, a11, a12, a21, a22],
  );

  const b = useMemo(() => (rows === 2 ? [b1, b2] : [b1]), [rows, b1, b2]);

  // One decomposition answers every question the module asks: how many
  // dimensions survive, which ones, which die, and what the best input is.
  const analysis = useMemo(() => {
    const d = svd(matrix);
    const rank = rankOf(d);
    const xHat = pseudoSolve(d, b, rank);
    const closest = matVec(matrix, xHat);
    return {
      singularValues: d.s,
      rank,
      xHat,
      closest,
      image: imageBasis(d, rank),
      kernel: kernelBasis(d, rank),
      gap: norm(vecSub(b, closest)),
    };
  }, [matrix, b]);

  const { rank, kernel, xHat, gap } = analysis;
  const nullity = cols - rank;
  const solvable = gap <= SOLVED_TOLERANCE * Math.max(1, norm(b));

  // Play steps t to 1 and stops. The action parameter is a click counter, so a
  // rise in it is the signal to start. Reset sends it back to 0, which only
  // resyncs the count.
  const lastPlay = useRef(play);
  useEffect(() => {
    const clicked = play > lastPlay.current;
    lastPlay.current = play;
    if (!clicked) return;
    let raf = 0;
    const started = performance.now();
    const duration = 1100;
    const step = () => {
      const progress = Math.min(1, (performance.now() - started) / duration);
      set({ t: Math.round(progress * 100) / 100 });
      if (progress < 1) raf = requestAnimationFrame(step);
    };
    set({ t: 0 });
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [play, set]);

  // Collapsing a column writes back into the sliders, so the panel and the
  // picture never disagree about what the matrix is.
  // Only a rise in the click counter drops the rank: reset sends it back to 0
  // along with the default matrix, and that must not be collapsed again.
  const lastDrop = useRef(dropRank);
  useEffect(() => {
    const clicked = dropRank > lastDrop.current;
    lastDrop.current = dropRank;
    if (!clicked) return;
    const reduced = reduceToRank(matrix, rank - 1);
    const patch: Record<string, number> = {};
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) patch[`a${i + 1}${j + 1}`] = reduced[i][j];
    }
    set(patch as Partial<Params>);
  }, [dropRank, matrix, rank, rows, cols, set]);

  /** The 2 x n matrix that puts an input vector in the plane at the current t. */
  const scene = useMemo(() => sceneMap(matrix, t), [matrix, t]);

  // The view follows the matrix and the target, never t, so the motion plays
  // in a still frame. Nothing is lost by ignoring t: every point drawn is a
  // straight-line blend between where it starts and where A sends it, and a
  // coordinate's size along a straight line is largest at one of its ends. So
  // the two ends of the motion bound the whole of it. The grid is allowed to
  // overrun a little, since it stands for a space that carries on past the
  // edge anyway, but the target and the chosen input are held inside: a marker
  // off screen is a marker nobody can read.
  const span = useMemo(() => {
    const start = sceneMap(matrix, 0);
    const end = sceneMap(matrix, 1);
    const markers = [embed2(b), place(start, xHat), place(end, xHat)];
    const fromGrid = Math.max(reach(start, EXTENT), reach(end, EXTENT)) * 0.9;
    const fromMarkers = Math.max(...markers.flatMap((p) => p.map(Math.abs))) * 1.1;
    return Math.max(MIN_SPAN, Math.min(MAX_SPAN, Math.max(fromGrid, fromMarkers)));
  }, [matrix, b, xHat]);

  const layers = useMemo<Layer[]>(() => {
    const out: Layer[] = [];

    const segments = (points: Point2[], color: string, width: number, opacity = 1) => {
      const x1: number[] = [];
      const y1: number[] = [];
      const x2: number[] = [];
      const y2: number[] = [];
      for (let i = 0; i + 1 < points.length; i += 2) {
        x1.push(points[i][0]);
        y1.push(points[i][1]);
        x2.push(points[i + 1][0]);
        y2.push(points[i + 1][1]);
      }
      out.push({ kind: 'segments', x1, y1, x2, y2, color, width, opacity });
    };
    const patch = (corners: Point2[], role: keyof typeof palette, fill: number, stroke = true) => {
      out.push({
        kind: 'polygon',
        xs: corners.map((c) => c[0]),
        ys: corners.map((c) => c[1]),
        color: withAlpha(palette[role], fill),
        stroke: stroke ? role : 'none',
        strokeWidth: 1.5,
      });
    };
    const dot = (p: Point2, color: string, radius: number) => {
      out.push({ kind: 'points', xs: [p[0]], ys: [p[1]], color, radius });
    };

    // When the output is a line, every arrow ends on the x-axis once the map
    // is applied, and labels set beside each tip pile up on one another. There
    // they are stacked instead: columns in rows below the axis, b above it.
    const stacked = rows === 1;
    const label = (p: Point2, text: string, color: string, row: number) => {
      out.push({
        kind: 'text',
        x: p[0],
        y: p[1],
        text,
        color,
        dx: 6,
        dy: row < 0 ? -12 : 14 + 15 * row,
        baseline: 'middle',
        font: '600 13px ui-monospace, SFMono-Regular, Menlo, monospace',
      });
    };

    /**
     * A flat of inputs, cut to the view where it starts and carried by the
     * motion. Cutting first and carrying second is what makes it shrink: the
     * same stretch of line is squeezed as t runs, until at t = 1 the whole of
     * it sits on one output.
     */
    const pushCarried = (basis: Point2[], origin: Point2, role: keyof typeof palette, fill: number) => {
      const drawing = flat(basis, span, origin);
      if (drawing.kind === 'line') {
        segments([carry(scene, drawing.from), carry(scene, drawing.to)], role, 2.5, 0.95);
      } else if (drawing.kind === 'plane') {
        patch(drawing.corners.map((c) => carry(scene, c)), role, fill);
      }
    };

    const imageFlat = flat(analysis.image.map(embed2), IMAGE_REACH * span);

    // A whole-plane image is a wash under everything else; it is where the
    // input space is heading, so it is drawn at full size from the start.
    if (showImage && imageFlat.kind === 'plane') patch(imageFlat.corners, 'reference', 0.07, false);

    if (showGrid) {
      segments(domainGrid(scene, EXTENT, STEP, 0.025 * span), 'neutral', cols === 1 ? 1.5 : 1, 0.4);
    }

    if (showImage && imageFlat.kind === 'line') segments([imageFlat.from, imageFlat.to], 'reference', 2, 0.9);
    if (showImage && imageFlat.kind === 'point') dot(imageFlat.at, 'reference', 5);

    // The null space rides along with the motion, which is the point of it:
    // by t = 1 it has shrunk to the single point at the origin.
    const kernelIn = kernel.map(embed2);
    if (showKernel) pushCarried(kernelIn, [0, 0], 'data', 0.12);

    if (showUnitShape) {
      const shape = unitShape(scene);
      // The unit segment lies under the first column arrow by definition, so
      // it is drawn as a broad translucent band the arrow runs along.
      if (cols === 1) segments(shape, 'secondary', 7, 0.4);
      else patch(shape, 'secondary', 0.16);
    }

    if (showColumns) {
      for (let j = 0; j < cols; j++) {
        const tip: Point2 = [scene[0][j], scene[1][j]];
        out.push({
          kind: 'arrow',
          x1: 0,
          y1: 0,
          x2: tip[0],
          y2: tip[1],
          color: 'fit',
          width: 2.5,
          label: stacked ? undefined : `col ${j + 1}`,
        });
        if (stacked) label(tip, `col ${j + 1}`, 'fit', j);
      }
    }

    if (showSolution) {
      // Every x with Ax = b, carried by the motion. At t = 1 the whole set has
      // arrived at one point, which is the output they all share.
      pushCarried(kernelIn, embed2(xHat), 'highlight', 0.1);

      const target = embed2(b);
      if (!solvable) {
        // The shortfall, from the nearest point the map can actually produce
        // to the one that was asked for. Drawn as an arrow rather than a line
        // because a thin segment is the easiest thing on screen to miss, and
        // this is the thing least squares is named after.
        const closest = embed2(analysis.closest);
        out.push({
          kind: 'arrow',
          x1: closest[0],
          y1: closest[1],
          x2: target[0],
          y2: target[1],
          color: 'residual',
          width: 2,
          head: 9,
        });
        dot(closest, 'reference', 5);
      }

      out.push({
        kind: 'arrow',
        x1: 0,
        y1: 0,
        x2: target[0],
        y2: target[1],
        color: 'highlight',
        width: 2,
        label: stacked ? undefined : 'b',
      });
      if (stacked) label(target, 'b', 'highlight', -1);
      dot(place(scene, xHat), 'highlight', 6);
    }

    return out;
  }, [
    analysis, kernel, xHat, b, scene, span, rows, cols, solvable,
    showGrid, showUnitShape, showColumns, showImage, showKernel, showSolution,
  ]);

  const domain: [number, number] = [-span, span];

  const sigmaText = analysis.singularValues.map((s) => s.toFixed(3)).join(',  ');
  const xText = xHat.map((v) => v.toFixed(3)).join(',  ');

  const shapeFact =
    cols > rows
      ? `A ${rows} × ${cols} map reads more input directions than it can write output ones, so at least one is always crushed to zero. An under-determined system that is solvable at all is solvable in infinitely many ways.`
      : rows > cols
        ? `A ${rows} × ${cols} map can never fill the space it lands in: its image is at most ${cols}-dimensional. That is why an over-determined system usually has no solution at all, and why least squares exists.`
        : 'A square map fills the plane exactly when its rank is full. Drop the rank and both failures appear together: most targets become unreachable, and the reachable ones gain a whole line of solutions.';

  return (
    <Stage
      pinned={
        <>
          <Plot2D
            xDomain={domain}
            yDomain={domain}
            layers={layers}
            equalAspect
            xLabel="x"
            yLabel="y"
            height="fill"
          />

          <Readout
            items={[
              { label: 'rank', value: rank, decimals: 0 },
              { label: 'nullity', value: nullity, decimals: 0 },
              // Both of these are exactly zero as mathematics and a few times
              // machine epsilon as arithmetic. Reporting the dust would make a
              // solvable system look unsolvable to anyone reading the number
              // rather than the sentence underneath, so the rank has the last word.
              { label: '‖b − Ax̂‖', value: solvable ? 0 : gap, decimals: 3 },
              ...(rows === cols
                ? [{ label: 'det A', value: rank < cols ? 0 : determinant(matrix), decimals: 3 }]
                : []),
              { label: 't', value: t, decimals: 2, muted: true },
            ]}
          />

          <div className="equation">
            {`${rows} × ${cols}     rank ${rank} + nullity ${nullity} = ${cols} columns     σ = ${sigmaText}`}
          </div>
          <div className="equation">{`x̂ = (${xText})`}</div>

          <div className="note">
            {!solvable
              ? `No solution. The target b sits off the image by ${gap.toFixed(3)}, and no choice of x closes that gap — the pink arrow is what is left over. The marked x̂ is the least-squares answer: the input whose output comes closest.`
              : nullity === 0
                ? 'Exactly one solution. Every input direction survives the map, so nothing can be added to x̂ without changing the output.'
                : `Infinitely many solutions: a whole ${nullity === 1 ? 'line' : 'plane'} of them, drawn through x̂. Any amount of a null space direction can be added and the output does not notice, because that direction maps to zero.`}
          </div>

          <div className="note">{shapeFact}</div>
        </>
      }
    />
  );
}
