/**
 * A matrix as a map between two spaces that need not be the same size.
 *
 * Four claims, each visible rather than asserted:
 *
 * 1. The columns of the matrix are where the input axes land, so a 3 x 2 has
 *    two arrows in space and a 2 x 3 has three arrows in a plane. Counting the
 *    arrows and counting the dimensions they span is what rank means.
 * 2. The image is everything the map can reach. When it is smaller than the
 *    output space, most targets are simply not on it, and no choice of x can
 *    put them there. That is what "no solution" looks like.
 * 3. The null space is everything crushed to zero. Playing the motion shrinks
 *    it to the origin. Anything living in it can be added to a solution for
 *    free, which is what "infinitely many solutions" looks like.
 * 4. Both spaces share one box, with a plane drawn as z = 0 inside it, so the
 *    squish and the lift are a single motion instead of two pictures.
 */

import { useEffect, useMemo, useRef } from 'react';
import { Plot3D } from '../../core/plot3d/Plot3D';
import type { Layer3D } from '../../core/plot3d/layers3d';
import { determinant, matVec, norm, vecSub, type Matrix } from '../../core/math/linalg';
import { imageBasis, kernelBasis, pseudoSolve, rankOf, svd } from '../../core/math/svd';
import { Readout } from '../../ui/Readout';
import { Stage } from '../../ui/Stage';
import type { ViewProps } from '../types';
import type { Params } from './index';
import {
  SIZES,
  domainGrid,
  embed3,
  flat,
  place,
  reach,
  reduceToRank,
  sceneMap,
  unitShape,
  type Flat,
  type MapShape,
} from './geometry';

/**
 * How far the input grid reaches, and how finely it is ruled.
 *
 * Space gets a smaller patch than a plane does. The box is sized to hold the
 * grid, and the image of a cube under a matrix grows with every column it has,
 * so ruling space as widely as a plane would push the box out until the arrows
 * and the unit shape inside it were specks.
 */
const EXTENT_PLANE = 1.5;
const EXTENT_SPACE = 1;
const STEP = 0.5;

/**
 * How far a drawn subspace runs, as a fraction of the box.
 *
 * Short of the wall, because a solution set is the null space shifted off the
 * origin and would otherwise leave the box on the side it is shifted towards.
 */
const SUBSPACE_REACH = 0.8;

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
    a11, a12, a13, a21, a22, a23, a31, a32, a33,
    b1, b2, b3,
    showPlane, showGrid, showUnitShape, showColumns, showImage, showKernel, showSolution,
  } = params;

  const { rows, cols } = SIZES[shapeKey as MapShape] ?? SIZES['2x3'];

  // One 3 x 3 block of sliders serves all three shapes, cropped to the one in
  // use, so switching shape keeps the entries the reader has already set.
  const matrix = useMemo<Matrix>(
    () =>
      [
        [a11, a12, a13],
        [a21, a22, a23],
        [a31, a32, a33],
      ]
        .slice(0, rows)
        .map((row) => row.slice(0, cols)),
    [rows, cols, a11, a12, a13, a21, a22, a23, a31, a32, a33],
  );

  const b = useMemo(() => (rows === 2 ? [b1, b2] : [b1, b2, b3]), [rows, b1, b2, b3]);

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
  // change in it is the signal to start.
  const lastPlay = useRef(play);
  useEffect(() => {
    if (play === lastPlay.current) return;
    lastPlay.current = play;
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
  const lastDrop = useRef(dropRank);
  useEffect(() => {
    if (dropRank === lastDrop.current) return;
    lastDrop.current = dropRank;
    const reduced = reduceToRank(matrix, rank - 1);
    const patch: Record<string, number> = {};
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) patch[`a${i + 1}${j + 1}`] = reduced[i][j];
    }
    set(patch as Partial<Params>);
  }, [dropRank, matrix, rank, rows, cols, set]);

  /** The 3 x n matrix that puts an input vector in the box at the current t. */
  const scene = useMemo(() => sceneMap(matrix, t), [matrix, t]);

  const extent = cols === 2 ? EXTENT_PLANE : EXTENT_SPACE;

  // The box follows the picture, so a big matrix does not run off the edge and
  // a small one is not lost in the middle. The grid is allowed to overrun a
  // little, since it stands for a space that carries on past the edge anyway,
  // but the target and the chosen input are held inside: a marker off screen is
  // a marker nobody can read.
  const span = useMemo(() => {
    const markers = [embed3(b), place(scene, xHat)];
    const fromGrid = reach(scene, extent) * 0.9;
    const fromMarkers = Math.max(...markers.flatMap((p) => p.map(Math.abs))) * 1.1;
    return Math.max(1.6, Math.min(9, Math.max(fromGrid, fromMarkers)));
  }, [scene, extent, b, xHat]);

  const layers = useMemo<Layer3D[]>(() => {
    const out: Layer3D[] = [{ kind: 'box' }];

    /** A line or a patch, whichever the subspace turned out to be. */
    const pushFlat = (drawing: Flat, color: string, opacity: number) => {
      if (drawing.segments) {
        out.push({ kind: 'segments', points: drawing.segments, color, opacity: 0.95 });
      }
      if (drawing.mesh) {
        out.push({
          kind: 'mesh',
          vertices: drawing.mesh.vertices,
          indices: drawing.mesh.indices,
          color,
          opacity,
          edges: true,
        });
      }
    };

    // The flat plane goes down first: it is scenery, and everything else sits
    // on or above it.
    if (showPlane && rows + cols === 5) {
      out.push({ kind: 'plane', a: 0, b: 0, c: 0, color: 'neutral', opacity: 0.07 });
    }

    if (showGrid) {
      out.push({
        kind: 'segments',
        points: domainGrid(scene, extent, STEP),
        color: 'neutral',
        opacity: 0.4,
      });
    }

    // The image is where the input space is heading, so it is drawn at full
    // size from the start rather than growing with t.
    if (showImage) pushFlat(flat(analysis.image.map(embed3), SUBSPACE_REACH * span), 'reference', 0.15);

    // The null space rides along with the motion, which is the point of it:
    // by t = 1 it has shrunk to the single point at the origin.
    if (showKernel) {
      pushFlat(flat(kernel.map((k) => place(scene, k)), SUBSPACE_REACH * span), 'data', 0.13);
    }

    if (showUnitShape) {
      const shape = unitShape(scene);
      out.push({
        kind: 'mesh',
        vertices: shape.vertices,
        indices: shape.indices,
        color: 'secondary',
        opacity: 0.13,
        edges: true,
      });
    }

    if (showColumns) {
      for (let j = 0; j < cols; j++) {
        out.push({
          kind: 'arrow',
          to: [scene[0][j], scene[1][j], scene[2][j]],
          color: 'fit',
          radius: 0.016,
          label: `col ${j + 1}`,
        });
      }
    }

    if (showSolution) {
      out.push({ kind: 'arrow', to: embed3(b), color: 'highlight', radius: 0.012, label: 'b' });

      if (!solvable) {
        // The shortfall, from the nearest point the map can actually produce
        // to the one that was asked for. Drawn as an arrow rather than a line
        // because a one-pixel segment is the easiest thing on screen to miss,
        // and this is the thing least squares is named after.
        const closest = embed3(analysis.closest);
        out.push({ kind: 'arrow', from: closest, to: embed3(b), color: 'residual', radius: 0.009 });
        out.push({
          kind: 'scatter',
          xs: [closest[0]], ys: [closest[1]], zs: [closest[2]],
          color: 'reference',
          radius: 0.032,
        });
      }

      // Every x with Ax = b, carried by the motion. At t = 1 the whole set has
      // arrived at one point, which is the output they all share.
      const here = place(scene, xHat);
      out.push({
        kind: 'scatter',
        xs: [here[0]], ys: [here[1]], zs: [here[2]],
        color: 'highlight',
        radius: 0.042,
      });
      pushFlat(flat(kernel.map((k) => place(scene, k)), SUBSPACE_REACH * span, here), 'highlight', 0.13);
    }

    return out;
  }, [
    analysis, kernel, xHat, b, scene, span, extent, rows, cols, solvable,
    showPlane, showGrid, showUnitShape, showColumns, showImage, showKernel, showSolution,
  ]);

  const domain: [number, number] = [-span, span];

  const sigmaText = analysis.singularValues.map((s) => s.toFixed(3)).join(',  ');
  const xText = xHat.map((v) => v.toFixed(3)).join(',  ');

  const shapeFact =
    cols > rows
      ? `A ${rows} × ${cols} map reads more input directions than it can write output ones, so at least one is always crushed to zero. An under-determined system that is solvable at all is solvable in infinitely many ways.`
      : rows > cols
        ? `A ${rows} × ${cols} map can never fill the space it lands in: its image is at most ${cols}-dimensional. That is why an over-determined system usually has no solution at all, and why least squares exists.`
        : 'A square map fills space exactly when its rank is full. Drop the rank and both failures appear together: most targets become unreachable, and the reachable ones gain a whole line of solutions.';

  return (
    <Stage
      pinned={
        <>
          <Plot3D
            xDomain={domain}
            yDomain={domain}
            zDomain={domain}
            layers={layers}
            xLabel="x"
            yLabel="y"
            zLabel="z"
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
              ? `No solution. The target b sits off the image by ${gap.toFixed(3)}, and no choice of x closes that gap — the pink segment is what is left over. The marked x̂ is the least-squares answer: the input whose output comes closest.`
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
