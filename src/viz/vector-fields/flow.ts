/**
 * Moving along a vector field: particle steps, streamlines, and the arrow scale.
 *
 * Pure functions of a field, so the picture's claims (a particle follows the
 * arrows, a streamline is the path it takes) can be tested without a canvas.
 */

import type { Field, Vector2 } from '../calculus/fields';

type Flow = (x: number, y: number) => Vector2;

/** One classical Runge–Kutta step of dp/dt = F(p) with step h. */
export function rk4Step(F: Flow, x: number, y: number, h: number): Vector2 {
  const [k1x, k1y] = F(x, y);
  const [k2x, k2y] = F(x + (h / 2) * k1x, y + (h / 2) * k1y);
  const [k3x, k3y] = F(x + (h / 2) * k2x, y + (h / 2) * k2y);
  const [k4x, k4y] = F(x + h * k3x, y + h * k3y);
  return [x + (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x), y + (h / 6) * (k1y + 2 * k2y + 2 * k3y + k4y)];
}

/** Where a particle starting at (x, y) is after time `duration`, in steps no longer than `maxStep`. */
export function flowFor(F: Flow, x: number, y: number, duration: number, maxStep = 0.01): Vector2 {
  const n = Math.max(1, Math.ceil(Math.abs(duration) / maxStep));
  const h = duration / n;
  let p: Vector2 = [x, y];
  for (let i = 0; i < n; i++) p = rk4Step(F, p[0], p[1], h);
  return p;
}

export interface Box {
  x: [number, number];
  y: [number, number];
}

export const inBox = (b: Box, x: number, y: number) => x >= b.x[0] && x <= b.x[1] && y >= b.y[0] && y <= b.y[1];

/** Below this speed the direction of F is noise, so a streamline ends there. */
const STALL = 1e-7;

/**
 * The unit direction of F, or null where F is (nearly) zero. Streamlines are
 * traced along it so that every step covers the same distance, however fast or
 * slow the flow is there.
 */
function direction(F: Flow, sign: number) {
  return (x: number, y: number): Vector2 | null => {
    const [u, v] = F(x, y);
    const m = Math.hypot(u, v);
    return m < STALL ? null : [(sign * u) / m, (sign * v) / m];
  };
}

function unitStep(d: (x: number, y: number) => Vector2 | null, x: number, y: number, h: number): Vector2 | null {
  const k1 = d(x, y);
  if (!k1) return null;
  const k2 = d(x + (h / 2) * k1[0], y + (h / 2) * k1[1]);
  if (!k2) return null;
  const k3 = d(x + (h / 2) * k2[0], y + (h / 2) * k2[1]);
  if (!k3) return null;
  const k4 = d(x + h * k3[0], y + h * k3[1]);
  if (!k4) return null;
  return [x + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]), y + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])];
}

export interface StreamlineOptions {
  /** Distance between neighbouring streamlines, and between seeds. */
  separation?: number;
  /** A growing streamline stops this close to one already drawn. */
  test?: number;
  /** Arc length per integration step. */
  step?: number;
  /** Longest a streamline may run in each direction from its seed. */
  maxLength?: number;
}

/**
 * Streamlines spread evenly over `box`: seeds on a grid, taken from the centre
 * outward, each skipped if a line already passes near it. From each seed the
 * line is traced both ways with RK4 on the unit direction of F, until it leaves
 * the box, runs into a point where F = 0, closes on itself, or comes within
 * `test` of an earlier line. Each line comes back as its points in the
 * direction of the flow.
 */
export function streamlines(field: Field, box: Box, options: StreamlineOptions = {}): { xs: number[]; ys: number[] }[] {
  const sep = options.separation ?? 0.4;
  const test = options.test ?? sep / 2;
  const h = options.step ?? 0.02;
  const maxSteps = Math.ceil((options.maxLength ?? 40) / h);

  const cells = new Map<string, Vector2[]>();
  const key = (i: number, j: number) => `${i},${j}`;
  const near = (x: number, y: number, r: number) => {
    const i = Math.floor(x / sep);
    const j = Math.floor(y / sep);
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const pts = cells.get(key(i + di, j + dj));
        if (!pts) continue;
        for (const [px, py] of pts) if (Math.hypot(px - x, py - y) < r) return true;
      }
    }
    return false;
  };
  const commit = (xs: number[], ys: number[]) => {
    for (let k = 0; k < xs.length; k++) {
      const c = key(Math.floor(xs[k] / sep), Math.floor(ys[k] / sep));
      const list = cells.get(c);
      if (list) list.push([xs[k], ys[k]]);
      else cells.set(c, [[xs[k], ys[k]]]);
    }
  };

  const trace = (x0: number, y0: number, sign: number) => {
    const d = direction(field.F, sign);
    const xs: number[] = [];
    const ys: number[] = [];
    let x = x0;
    let y = y0;
    let closed = false;
    let px = 0;
    let py = 0;
    for (let s = 0; s < maxSteps; s++) {
      const next = unitStep(d, x, y, h);
      if (!next) break;
      const sx = next[0] - x;
      const sy = next[1] - y;
      // A step that turns back on the last one has run through a point where F = 0, such as a sink.
      if (s > 0 && sx * px + sy * py <= 0) break;
      [px, py] = [sx, sy];
      [x, y] = next;
      if (!inBox(box, x, y) || near(x, y, test)) break;
      if (s > 10 && Math.hypot(x - x0, y - y0) < 1.5 * h) {
        closed = true;
        break;
      }
      xs.push(x);
      ys.push(y);
    }
    return { xs, ys, closed };
  };

  const seeds: Vector2[] = [];
  for (let i = Math.ceil(box.x[0] / sep); i * sep <= box.x[1]; i++) {
    for (let j = Math.ceil(box.y[0] / sep); j * sep <= box.y[1]; j++) {
      // Half a spacing off the grid, so no seed sits on the origin or an axis, where most fields are special.
      seeds.push([(i + 0.5) * sep, (j + 0.5) * sep]);
    }
  }
  seeds.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));

  const lines: { xs: number[]; ys: number[] }[] = [];
  for (const [sx, sy] of seeds) {
    // A shade under `sep`, so a line exactly one spacing away does not turn a seed down by rounding.
    if (!inBox(box, sx, sy) || near(sx, sy, 0.99 * sep)) continue;
    const [u, v] = field.F(sx, sy);
    if (Math.hypot(u, v) < STALL) continue;
    const forward = trace(sx, sy, 1);
    const xs: number[] = [];
    const ys: number[] = [];
    if (forward.closed) {
      xs.push(sx, ...forward.xs, sx);
      ys.push(sy, ...forward.ys, sy);
    } else {
      const backward = trace(sx, sy, -1);
      xs.push(...backward.xs.reverse(), sx, ...forward.xs);
      ys.push(...backward.ys.reverse(), sy, ...forward.ys);
    }
    // A stub too short to show a direction only adds clutter.
    if ((xs.length - 1) * h < sep) continue;
    commit(xs, ys);
    lines.push({ xs, ys });
  }
  return lines;
}

/** Arrow scale factors on offer, largest first, with how each is written. */
const SCALES: [number, string][] = [
  [2, '2'],
  [1, '1'],
  [1 / 2, '1/2'],
  [1 / 3, '1/3'],
  [1 / 4, '1/4'],
  [1 / 5, '1/5'],
  [1 / 6, '1/6'],
  [1 / 8, '1/8'],
  [1 / 10, '1/10'],
  [1 / 20, '1/20'],
];

/**
 * One length factor for every arrow of a field: the largest on offer that keeps
 * the longest arrow on a grid over `box` within `room`. The same factor
 * everywhere, so arrow lengths can be compared across the plot.
 */
export function arrowScale(field: Field, box: Box, spacing: number, room: number): { scale: number; text: string } {
  let longest = 0;
  for (let x = Math.ceil(box.x[0] / spacing) * spacing; x <= box.x[1] + 1e-9; x += spacing) {
    for (let y = Math.ceil(box.y[0] / spacing) * spacing; y <= box.y[1] + 1e-9; y += spacing) {
      const [u, v] = field.F(x, y);
      longest = Math.max(longest, Math.hypot(u, v));
    }
  }
  const pick = SCALES.find(([k]) => longest * k <= room) ?? SCALES[SCALES.length - 1];
  return { scale: pick[0], text: pick[1] };
}
