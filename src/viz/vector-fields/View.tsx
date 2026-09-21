/**
 * Vector fields: an arrow at every point, and what it does to things in it.
 *
 * Four claims, each visible rather than asserted:
 *
 * 1. F is a velocity. A dropped particle moves with velocity F wherever it is,
 *    so its path runs along the arrows and follows the streamlines exactly.
 * 2. div F measures spreading. Orange where more flows out of a small patch
 *    than in (the fountain's core), blue where more flows in (everywhere in the
 *    sink, at the same rate), dark where the flow only passes through.
 * 3. curl F measures spin, not circling. The paddle wheel at the probe turns at
 *    curl F / 2: in the shear it turns though every particle moves straight;
 *    in the outer whirlpool it turns clockwise though the flow circles
 *    counter-clockwise; in curl-free fields it does not turn at all.
 * 4. Both are local. The rotation's curl and the sink's divergence are the same
 *    at every point, not only at the centre.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Plot2D } from '../../core/plot2d/Plot2D';
import type { Layer } from '../../core/plot2d/layers';
import { Readout } from '../../ui/Readout';
import { Stage } from '../../ui/Stage';
import type { ViewProps } from '../types';
import type { Params } from './index';
import { fieldById, type Field } from '../calculus/fields';
import { Formula, FormulaGap, Mark } from '../calculus/Formula';
import { inBox, rk4Step, streamlines } from './flow';
import { REACH, SPACING, VIEW, scaleFor } from './layout';

const MAX_PARTICLES = 12;
/** Trail points kept per particle: about ten seconds at 60 frames a second. */
const TRAIL = 600;
/** Longest RK4 step a particle takes, in units of time. */
const MAX_STEP = 0.01;
/** Cells per unit length of the colour wash. */
const WASH_RES = 20;
/** Length of one paddle-wheel blade, in data units. */
const PADDLE = 0.22;

interface Particle {
  xs: number[];
  ys: number[];
  moving: boolean;
}

const fmt = (x: number, d = 3) => (Math.abs(x) < 5e-13 ? 0 : x).toFixed(d).replace('-', '−');
const pair = (x: number, y: number, d = 3) => `(${fmt(x, d)}, ${fmt(y, d)})`;

/** e to the power −2(x² + y²), the fade shared by the whirlpool and the fountain. */
const E = (
  <>
    e<sup>−2(x²+y²)</sup>
  </>
);

interface FieldText {
  P: ReactNode;
  Q: ReactNode;
  /** ∂P/∂x + ∂Q/∂y worked out, after "div F = ∂P/∂x + ∂Q/∂y =". */
  div: ReactNode;
  /** ∂Q/∂x − ∂P/∂y worked out. */
  curl: ReactNode;
}

const TEXT: Record<string, FieldText> = {
  uniform: { P: '1', Q: '0', div: '0 + 0 = 0', curl: '0 − 0 = 0' },
  rotation: { P: '−y', Q: 'x', div: '0 + 0 = 0', curl: '1 − (−1) = 2' },
  whirlpool: {
    P: <>−y·{E}</>,
    Q: <>x·{E}</>,
    div: <>4xy·{E} − 4xy·{E} = 0</>,
    curl: <>2(1 − 2(x² + y²))·{E}</>,
  },
  fountain: {
    P: <>x·{E}</>,
    Q: <>y·{E}</>,
    div: <>2(1 − 2(x² + y²))·{E}</>,
    curl: <>−4xy·{E} + 4xy·{E} = 0</>,
  },
  sink: { P: '−x', Q: '−y', div: '−1 + (−1) = −2', curl: '0 − 0 = 0' },
  saddle: { P: 'x', Q: '−y', div: '1 + (−1) = 0', curl: '0 − 0 = 0' },
  shear: { P: 'y', Q: '0', div: '0 + 0 = 0', curl: '0 − 1 = −1' },
};

/** What to notice in each field. */
const NOTES: Record<string, string> = {
  uniform:
    'Every arrow is the same, so particles slide along side by side: nothing spreads (div F = 0) and nothing turns (curl F = 0).',
  rotation:
    'Particles circle the origin, every one taking time 2π per lap. The spin is not only at the centre: curl F = 2 everywhere, so the paddle wheel turns counter-clockwise at 1 radian per second wherever the probe is.',
  whirlpool:
    'The flow circles counter-clockwise everywhere. Past radius 1/√2 ≈ 0.707 it weakens with distance fast enough that the inner side of the paddle wheel is pushed harder than the outer side, and the wheel turns clockwise: curl F < 0 there. div F = 0: particles circle without bunching or spreading.',
  fountain:
    'Particles stream outward. Inside radius 1/√2 ≈ 0.707 a small patch sends out more than it takes in: div F > 0, a source. Further out the flow weakens with distance fast enough that a patch of particles is squeezed as it goes: div F < 0, though the flow still points outward. curl F = 0: the paddle wheel never turns.',
  sink: 'Everything flows straight into the origin, and a small patch of particles shrinks in area at the same rate everywhere: div F = −2 at every point, not only at the origin. curl F = 0: no particle circles and the paddle wheel never turns.',
  saddle:
    'Particles come in near the y-axis and leave near the x-axis. A patch is stretched in x and squeezed in y by the same factor, so its area is unchanged: div F = 0. The paths bend, but curl F = 0 and the paddle wheel never turns.',
  shear:
    'Every particle moves in a straight line, yet curl F = −1 everywhere: the flow above any point moves right faster than the flow below it, so the paddle wheel turns clockwise at 1/2 radian per second. div F = 0: a patch is slanted but keeps its area.',
};

/** The field on a grid over REACH, with the largest size over the always-visible square. */
function washGrid(f: (x: number, y: number) => number) {
  const nx = Math.round((REACH.x[1] - REACH.x[0]) * WASH_RES);
  const ny = Math.round((REACH.y[1] - REACH.y[0]) * WASH_RES);
  const z: number[][] = [];
  let largest = 0;
  for (let j = 0; j < ny; j++) {
    const y = REACH.y[0] + ((j + 0.5) * (REACH.y[1] - REACH.y[0])) / ny;
    const row: number[] = [];
    for (let i = 0; i < nx; i++) {
      const x = REACH.x[0] + ((i + 0.5) * (REACH.x[1] - REACH.x[0])) / nx;
      const value = f(x, y);
      row.push(value);
      if (inBox(VIEW, x, y)) largest = Math.max(largest, Math.abs(value));
    }
    z.push(row);
  }
  return { z, largest };
}

/**
 * Particles that flow along F, advanced every animation frame with RK4, plus
 * the angle of the paddle wheel at the probe. Returns the particles, the angle,
 * and a function to drop a new particle. The field and the probe's spin rate
 * are read from refs, so the animation loop never restarts.
 */
function useFlow(field: Field, spin: number) {
  const particles = useRef<Particle[]>([]);
  const angle = useRef(0);
  const [, setFrame] = useState(0);
  const fieldRef = useRef(field);
  fieldRef.current = field;
  const spinRef = useRef(spin);
  spinRef.current = spin;

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      // A background tab pauses frames; do not jump ahead by the whole pause.
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const F = fieldRef.current.F;
      let changed = false;
      for (const p of particles.current) {
        if (!p.moving) continue;
        let x = p.xs[p.xs.length - 1];
        let y = p.ys[p.ys.length - 1];
        const n = Math.max(1, Math.ceil(dt / MAX_STEP));
        for (let i = 0; i < n; i++) [x, y] = rk4Step(F, x, y, dt / n);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !inBox(REACH, x, y)) {
          p.moving = false;
          continue;
        }
        p.xs.push(x);
        p.ys.push(y);
        if (p.xs.length > TRAIL) {
          p.xs.shift();
          p.ys.shift();
        }
        changed = true;
      }
      if (spinRef.current !== 0) {
        angle.current += spinRef.current * dt;
        changed = true;
      }
      if (changed) setFrame((f) => f + 1);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  const drop = useCallback((x: number, y: number) => {
    particles.current.push({ xs: [x], ys: [y], moving: true });
    if (particles.current.length > MAX_PARTICLES) particles.current.shift();
    setFrame((f) => f + 1);
  }, []);
  const clear = useCallback(() => {
    particles.current = [];
    setFrame((f) => f + 1);
  }, []);
  return { particles: particles.current, angle: angle.current, drop, clear };
}

export function View({ params, set }: ViewProps<Params>) {
  const { field: fieldId, showStreamlines, wash, clear: clearCount, probeX, probeY } = params;
  const field = fieldById(fieldId);
  const text = TEXT[field.id];

  const [P, Q] = field.F(probeX, probeY);
  const divHere = field.div(probeX, probeY);
  const curlHere = field.curl(probeX, probeY);

  // The paddle wheel turns only while it is shown.
  const flow = useFlow(field, wash === 'curl' ? curlHere / 2 : 0);
  const { clear } = flow;

  // A field's particles mean nothing in another field, and the button clears them.
  const lastField = useRef(field.id);
  const lastClear = useRef(clearCount);
  useEffect(() => {
    if (lastField.current !== field.id || clearCount > lastClear.current) clear();
    lastField.current = field.id;
    lastClear.current = clearCount;
  }, [field.id, clearCount, clear]);

  const { scale } = useMemo(() => scaleFor(field), [field]);

  const quiver = useMemo<Layer[]>(() => {
    const out: Layer[] = [];
    const first = (lo: number) => Math.ceil(lo / SPACING - 1e-9) * SPACING;
    for (let x = first(REACH.x[0]); x <= REACH.x[1] + 1e-9; x += SPACING) {
      for (let y = first(REACH.y[0]); y <= REACH.y[1] + 1e-9; y += SPACING) {
        const [u, v] = field.F(x, y);
        // A zero arrow is drawn as a dot by the arrow layer; a grid of dots would read as marks of their own.
        if (Math.hypot(u, v) * scale < 1e-3) continue;
        out.push({
          kind: 'arrow',
          x1: x,
          y1: y,
          x2: x + scale * u,
          y2: y + scale * v,
          color: 'text',
          width: 1.4,
          head: 7,
          opacity: 0.8,
        });
      }
    }
    return out;
  }, [field, scale]);

  const lines = useMemo<Layer[]>(
    () =>
      streamlines(field, REACH, { separation: 0.4 }).map((l) => ({
        kind: 'polyline',
        xs: l.xs,
        ys: l.ys,
        color: 'reference',
        width: 1.2,
        opacity: 0.45,
      })),
    [field],
  );

  const washData = useMemo(() => {
    if (wash === 'none') return null;
    return washGrid(wash === 'div' ? field.div : field.curl);
  }, [field, wash]);

  const washLayer = useMemo<Layer | null>(() => {
    if (!washData) return null;
    const m = washData.largest;
    return {
      kind: 'heatmap',
      z: washData.z,
      xDomain: REACH.x,
      yDomain: REACH.y,
      zDomain: m > 1e-12 ? [-m, m] : [-1, 1],
      diverging: true,
      // Faded, so a field that is the same everywhere does not bury the marks on top.
      opacity: 0.45,
    };
  }, [washData]);

  const layers: Layer[] = [];
  if (washLayer) layers.push(washLayer);
  if (showStreamlines) layers.push(...lines);
  layers.push(...quiver);

  for (const p of flow.particles) {
    layers.push({ kind: 'polyline', xs: p.xs, ys: p.ys, color: 'highlight', width: 1.8, opacity: 0.7 });
  }
  if (flow.particles.length > 0) {
    layers.push({
      kind: 'points',
      xs: flow.particles.map((p) => p.xs[p.xs.length - 1]),
      ys: flow.particles.map((p) => p.ys[p.ys.length - 1]),
      color: 'highlight',
      radius: 4.5,
    });
  }

  if (wash === 'curl') {
    const blades = [0, 1, 2, 3].map((k) => flow.angle + (k * Math.PI) / 2);
    layers.push({
      kind: 'segments',
      x1: blades.map(() => probeX),
      y1: blades.map(() => probeY),
      x2: blades.map((a) => probeX + PADDLE * Math.cos(a)),
      y2: blades.map((a) => probeY + PADDLE * Math.sin(a)),
      color: 'secondary',
      width: 2.5,
    });
    // One blade tipped with a dot, so a turn can be followed by eye.
    layers.push({
      kind: 'points',
      xs: [probeX + PADDLE * Math.cos(blades[0])],
      ys: [probeY + PADDLE * Math.sin(blades[0])],
      color: 'secondary',
      radius: 3,
    });
  }

  layers.push({
    kind: 'arrow',
    x1: probeX,
    y1: probeY,
    x2: probeX + scale * P,
    y2: probeY + scale * Q,
    color: 'secondary',
    width: 2.5,
    label: 'F',
  });
  layers.push({
    kind: 'points',
    xs: [probeX],
    ys: [probeY],
    color: 'secondary',
    radius: 6,
    draggable: true,
    onDrag: (_i, x, y) => set({ probeX: Math.round(x * 100) / 100, probeY: Math.round(y * 100) / 100 }),
  });

  const largest = washData?.largest ?? 0;
  const washValue = wash === 'div' ? divHere : curlHere;
  // The wash's hue for the sign; zero stays plain text, since the wash's dark zero would not read.
  const washColor = Math.abs(washValue) < 5e-4 ? 'text' : washValue > 0 ? 'fit' : 'data';
  const at = pair(probeX, probeY, 2);

  return (
    <Stage
      pinned={
        <>
          <Plot2D
            xDomain={VIEW.x}
            yDomain={VIEW.y}
            layers={layers}
            xLabel="x"
            yLabel="y"
            equalAspect
            fixedView
            height="fill"
            onBackgroundClick={flow.drop}
          />
          <Readout
            items={[
              { label: 'probe (x, y)', value: at },
              { label: 'F = (P, Q)', value: pair(P, Q) },
              { label: '|F|', value: Math.hypot(P, Q), decimals: 3 },
              { label: 'div F', value: divHere, decimals: 3 },
              { label: 'curl F', value: curlHere, decimals: 3 },
              ...(wash !== 'none' ? [{ label: 'full colour at ±', value: largest, decimals: 3 }] : []),
            ]}
          />
          <Formula>
            F(x, y) = (P, Q) = ({text.P}, {text.Q})
            <FormulaGap />
            <Mark color="secondary">F{at}</Mark> = <Mark color="secondary">{pair(P, Q)}</Mark>
          </Formula>
          {wash !== 'none' && (
            <Formula>
              {wash === 'div' ? (
                <>div F = ∂P/∂x + ∂Q/∂y = {text.div}</>
              ) : (
                <>curl F = ∂Q/∂x − ∂P/∂y = {text.curl}</>
              )}
              <FormulaGap />
              at <Mark color="secondary">{at}</Mark>: <Mark color={washColor}>{fmt(washValue)}</Mark>
            </Formula>
          )}
          <div className="note">{NOTES[field.id]}</div>
        </>
      }
    />
  );
}
