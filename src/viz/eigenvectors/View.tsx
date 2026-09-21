/**
 * Eigenvectors: the directions a matrix leaves alone.
 *
 * Four claims, each visible rather than asserted:
 *
 * 1. Almost every arrow is turned by the map. Drag v and Av points somewhere
 *    else — except on the eigenlines, where Av lands on the same line as v,
 *    scaled by λ. Both arrows change colour at that moment.
 * 2. The eigenlines hold still for the whole motion from I to A, while the
 *    grid, the square and the circle all move. That is what "left alone"
 *    means, and it is why M(t) shares A's eigenvectors.
 * 3. det A is the signed area of the image square and equals λ₁λ₂; tr A
 *    equals λ₁ + λ₂. A flipped square is a negative determinant, a flattened
 *    one is a zero eigenvalue.
 * 4. Complex eigenvalues mean no line survives: every direction turns. A
 *    shear has one line where two were expected, and λI has every line.
 */

import { useEffect, useMemo, useRef } from 'react';
import { palette, withAlpha } from '../../core/color';
import { rotationOf } from '../../core/math/eigen';
import { determinant, matVec, trace } from '../../core/math/linalg';
import { Plot2D } from '../../core/plot2d/Plot2D';
import type { Layer } from '../../core/plot2d/layers';
import { Readout, type ReadoutItem } from '../../ui/Readout';
import { Stage } from '../../ui/Stage';
import type { ViewProps } from '../types';
import type { Params } from './index';
import {
  PRESETS,
  UNIT_SQUARE,
  clipLineToBox,
  eigenStructure,
  eigenlineOf,
  gridSegments,
  interpolate,
  mapPath,
  matrixOf,
  projectOntoLine,
  unitCircle,
  type PresetId,
} from './geometry';

/** Half-width of the requested view. Every preset's square, circle and probe fit inside. */
const VIEW = 3;

/**
 * How far the lattice and the eigenlines run. Well past the view, because an
 * equal-aspect plot widens one axis beyond ±VIEW and a lattice that visibly
 * ends would suggest the plane does too.
 */
const REACH = 8;

/**
 * How close in angle v must be to an eigenline to be snapped onto it. The
 * snapped v is the one drawn, multiplied and printed, so it is exactly on the
 * line whenever the arrows are highlighted.
 */
const ON_LINE_DEGREES = 2;

const CIRCLE = unitCircle();

const fmt = (x: number, d = 2) => (Math.abs(x) < 5e-13 ? 0 : x).toFixed(d);

/** λ² − (tr A)λ + det A = 0, with the signs written the way a person would. */
function characteristic(tr: number, det: number): string {
  const signed = (c: number) => {
    const text = fmt(c, 3);
    return text.startsWith('-') ? `− ${text.slice(1)}` : `+ ${text}`;
  };
  return `λ² ${signed(-tr)}λ ${signed(det)} = 0`;
}

export function View({ params, set }: ViewProps<Params>) {
  const { preset, a11, a12, a21, a22, t, play, vx, vy, showGrid, showCircle, showSquare, showEigenlines } =
    params;

  // A preset writes its entries into the sliders, so the panel and the picture
  // never disagree about what A is. Only a change fires it: mounting must not
  // overwrite entries the reader has already moved.
  const lastPreset = useRef(preset);
  useEffect(() => {
    if (preset === lastPreset.current) return;
    lastPreset.current = preset;
    const m = PRESETS[preset as PresetId]?.matrix;
    if (!m) return;
    set({ a11: m[0][0], a12: m[0][1], a21: m[1][0], a22: m[1][1] });
  }, [preset, set]);

  // Play steps t from 0 to 1 and stops. The action is a click counter, so a
  // rise in it is the signal to start. Reset sends it back to 0, which only
  // resyncs the count.
  const lastPlay = useRef(play);
  useEffect(() => {
    const clicked = play > lastPlay.current;
    lastPlay.current = play;
    if (!clicked) return;
    let raf = 0;
    const started = performance.now();
    const duration = 1400;
    const step = () => {
      const progress = Math.min(1, (performance.now() - started) / duration);
      set({ t: Math.round(progress * 100) / 100 });
      if (progress < 1) raf = requestAnimationFrame(step);
    };
    set({ t: 0 });
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [play, set]);

  const a = useMemo(() => matrixOf({ a11, a12, a21, a22 }), [a11, a12, a21, a22]);
  const m = useMemo(() => interpolate(a, t), [a, t]);
  const structure = useMemo(() => eigenStructure(a), [a]);
  const lines = useMemo(() => (structure.kind === 'real' ? structure.lines : []), [structure]);

  const det = determinant(a);
  const tr = trace(a);
  const flipped = det < 0;

  // Snapped here as well as on drag, so a v left near a line by a change of
  // matrix or preset is also placed exactly on it before Av is computed.
  const onLine = eigenlineOf([vx, vy], lines, ON_LINE_DEGREES);
  const [px, py] = onLine >= 0 ? projectOntoLine([vx, vy], lines[onLine].direction) : [vx, vy];
  const mv = useMemo(() => matVec(m, [px, py]), [m, px, py]);
  const onScalar = structure.kind === 'scalar' && Math.hypot(px, py) > 1e-9;
  const aligned = onLine >= 0 || onScalar;
  const lambdaHere = onLine >= 0 ? lines[onLine].lambda : structure.kind === 'scalar' ? structure.lambda : NaN;

  const layers = useMemo<Layer[]>(() => {
    const out: Layer[] = [];

    if (showGrid) {
      out.push({ kind: 'segments', ...gridSegments(interpolate(a, 0), REACH), color: 'neutral', width: 1, opacity: 0.18 });
      out.push({ kind: 'segments', ...gridSegments(m, REACH), color: 'neutral', width: 1, opacity: 0.5 });
    }

    if (showSquare) {
      const square = mapPath(m, UNIT_SQUARE);
      const role = determinant(m) < 0 ? 'residual' : 'reference';
      out.push({
        kind: 'polygon',
        ...square,
        color: withAlpha(palette[role], 0.25),
        stroke: role,
        strokeWidth: 2,
      });
      out.push({
        kind: 'polyline',
        xs: [0, 1, 1, 0, 0],
        ys: [0, 0, 1, 1, 0],
        color: 'neutral',
        width: 1.5,
        dash: [5, 4],
      });
    }

    if (showCircle) {
      const unit = mapPath(interpolate(a, 0), CIRCLE);
      out.push({ kind: 'polyline', ...unit, color: 'secondary', width: 1.5, dash: [5, 4], opacity: 0.8 });
      out.push({ kind: 'polyline', ...mapPath(m, CIRCLE), color: 'secondary', width: 2 });
    }

    if (showEigenlines) {
      for (const line of lines) {
        const [p, q] = clipLineToBox(line.direction, REACH * 2, REACH * 2);
        out.push({ kind: 'segments', x1: [p[0]], y1: [p[1]], x2: [q[0]], y2: [q[1]], color: 'fit', width: 2 });
        // Labelled just inside the requested view, which is always on screen.
        // Offset perpendicular to the line, in pixels, so the text never sits on it.
        const [, tag] = clipLineToBox(line.direction, VIEW * 0.85, VIEW * 0.85);
        const [nx, ny] = [line.direction[1], line.direction[0]];
        out.push({
          kind: 'text',
          x: tag[0],
          y: tag[1],
          text: `λ = ${fmt(line.lambda)}`,
          color: 'fit',
          dx: 10 * nx,
          dy: 10 * ny,
          align: nx > 0.3 ? 'left' : nx < -0.3 ? 'right' : 'center',
          baseline: 'middle',
        });
      }
    }

    const probeColor = aligned ? 'highlight' : 'data';
    out.push({
      kind: 'arrow',
      x1: 0,
      y1: 0,
      x2: mv[0],
      y2: mv[1],
      color: aligned ? 'highlight' : 'text',
      width: 2.5,
      label: 'Av',
    });
    out.push({
      kind: 'arrow',
      x1: 0,
      y1: 0,
      x2: px,
      y2: py,
      color: probeColor,
      width: 2.5,
      label: 'v',
      draggable: true,
      // Close enough to a line is placed exactly on it, so the highlighted
      // arrows really do satisfy Av = λv.
      onDrag: (x, y) => {
        const i = eigenlineOf([x, y], lines, ON_LINE_DEGREES);
        if (i >= 0) {
          const [sx, sy] = projectOntoLine([x, y], lines[i].direction);
          set({ vx: sx, vy: sy });
        } else {
          set({ vx: Math.round(x * 1000) / 1000, vy: Math.round(y * 1000) / 1000 });
        }
      },
    });

    return out;
  }, [a, m, lines, px, py, mv, aligned, showGrid, showSquare, showCircle, showEigenlines, set]);

  const readout: ReadoutItem[] = [];
  if (structure.kind === 'complex') {
    const { angleDegrees, scale } = rotationOf(structure.pair);
    readout.push(
      { label: 'λ', value: `${fmt(structure.pair.re, 3)} ± ${fmt(Math.abs(structure.pair.im), 3)}i` },
      { label: 'θ', value: angleDegrees, decimals: 1, unit: '°' },
      { label: '|λ|', value: scale, decimals: 3 },
      { label: 'det A', value: det, decimals: 3 },
      { label: 'λ₁λ₂', value: scale * scale, decimals: 3 },
      { label: 'tr A', value: tr, decimals: 3 },
      { label: 'λ₁ + λ₂', value: 2 * structure.pair.re, decimals: 3 },
    );
  } else {
    const [l1, l2] = structure.kind === 'real' ? structure.lambdas : [structure.lambda, structure.lambda];
    readout.push(
      { label: 'λ₁', value: fmt(l1, 3) },
      { label: 'λ₂', value: fmt(l2, 3) },
      { label: 'det A', value: fmt(det, 3) },
      { label: 'λ₁λ₂', value: fmt(l1 * l2, 3) },
      { label: 'tr A', value: tr, decimals: 3 },
      { label: 'λ₁ + λ₂', value: l1 + l2, decimals: 3 },
    );
  }

  const mu = 1 - t + t * lambdaHere;
  const vText = `v = (${fmt(px)}, ${fmt(py)})`;
  const mvText = `${t < 1 ? 'M(t)v' : 'Av'} = (${fmt(mv[0])}, ${fmt(mv[1])})`;
  const probeEquation = aligned
    ? `${vText}     ${mvText} = ${fmt(mu)}·v${t < 1 ? `     (1 − t + tλ, with λ = ${fmt(lambdaHere)})` : ''}`
    : `${vText}     ${mvText}`;

  const note = (() => {
    switch (structure.kind) {
      case 'complex': {
        const { angleDegrees, scale } = rotationOf(structure.pair);
        const kind = Math.abs(scale - 1) < 1e-9 ? '' : scale > 1 ? ', so repeated application spirals out' : ', so repeated application spirals in';
        return `No real eigenvalues, so no eigenlines: every direction turns. Up to a change of basis, A is a rotation by θ = ${fmt(angleDegrees, 1)}° scaled by |λ| = ${fmt(scale, 3)}${kind}.`;
      }
      case 'scalar':
        return `A = ${fmt(structure.lambda)}·I: every direction is an eigenvector with λ = ${fmt(structure.lambda)}, so there is no special line to draw. Every v and Av share a line.`;
      case 'real':
        if (lines.length === 1) {
          const lambda = lines[0].lambda;
          if (Math.abs(det) < 1e-12) {
            return 'λ = 0 twice, but only one eigenline, and det A = 0: A crushes the whole plane onto that line and the line itself to the origin, so the square collapses to a segment. No second direction is left alone, so A cannot be diagonalised.';
          }
          const shear = Math.abs(lambda - 1) < 1e-9 ? 'a shear along it' : `${fmt(lambda)} times a shear along it`;
          return `λ = ${fmt(lambda)} twice, but only one eigenline: A is ${shear}, so every other vector is scaled by λ and slid along that line. No second direction is left alone, so A cannot be diagonalised.`;
        }
        if (Math.abs(det) < 1e-12) {
          return 'det A = 0, so λ = 0 is an eigenvalue: its whole line is crushed to the origin and the square collapses to a segment.';
        }
        return flipped
          ? 'Two eigenlines, with λ of opposite signs: one line is flipped through the origin, so the square is turned over and det A < 0.'
          : 'Two eigenlines: along each the map only scales by its λ, and a negative λ also flips the arrow through the origin. Off them, every arrow turns.';
    }
  })();

  return (
    <Stage
      pinned={
        <>
          <Plot2D
            xDomain={[-VIEW, VIEW]}
            yDomain={[-VIEW, VIEW]}
            layers={layers}
            xLabel="x"
            yLabel="y"
            equalAspect
            grid={false}
            height="fill"
          />
          <Readout items={readout} />
          <div className="equation">
            {`${characteristic(tr, det)}     ${probeEquation}`}
          </div>
          <div className="note">{note}</div>
        </>
      }
    />
  );
}
