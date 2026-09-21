/**
 * Parametric curves for the calculus modules, and the handles that reshape them.
 *
 * A curve is r(t) for t in [a, b] together with its first and second
 * derivatives, all written out from the formula. Nothing here differentiates
 * numerically: the velocity arrow, the speed graph and every line integral
 * read r′ directly, so a finite-difference error would show up as a length or
 * a work that is slightly wrong for no reason the reader could see.
 *
 * A preset is a family of curves with a few numbers in it (a centre and a
 * radius, four control points). Those numbers live in the module's params
 * under namespaced keys such as `circle.R`, so the shell's reset restores them
 * and each preset keeps its own shape while another one is selected. Handles
 * are points on the plot the reader drags; each maps the numbers to a position
 * and a dragged position back to new numbers.
 */

export type Point = [number, number];

/** Everything a module needs to walk, draw and integrate along a curve. */
export interface Curve {
  /** The parameter interval [a, b]. */
  range: [number, number];
  /** r(b) = r(a): the curve comes back to where it started. */
  closed: boolean;
  r(t: number): Point;
  /** dr/dt, the velocity. */
  dr(t: number): Point;
  /** d²r/dt², the acceleration. */
  ddr(t: number): Point;
}

/** A preset's numbers, keyed by their short names (`R`, `cx`, `x0`, ...). */
export type CurveValues = Record<string, number>;

export interface Handle {
  /** Short label drawn beside the handle, such as `c` or `P₁`. */
  label: string;
  /** Where the handle sits for these numbers. */
  at(v: CurveValues): Point;
  /** The numbers after the handle is dragged to `to`. Dragging it to `at(v)` returns `v`. */
  drag(v: CurveValues, to: Point): CurveValues;
}

export interface CurvePreset {
  id: string;
  /** Name and formula, for a select option. */
  label: string;
  defaults: CurveValues;
  range: [number, number];
  /** a and b as a person would write them, such as `0` and `2π`. */
  rangeText: [string, string];
  closed: boolean;
  handles: Handle[];
  /** A dashed construction line, such as a Bézier curve's control polygon. */
  guide?(v: CurveValues): Point[];
  curve(v: CurveValues): Curve;
}

const TAU = 2 * Math.PI;

/** Smallest radius, semi-axis or scale a handle may set, so a curve never collapses to a point. */
const MIN_SIZE = 0.1;

const atLeast = (x: number, min = MIN_SIZE) => Math.max(min, x);

/**
 * The scale s ≥ min for which origin + s·dir is closest to `to`. A handle that
 * sets a single size rides along a fixed ray; this keeps it under the cursor
 * as nearly as the ray allows.
 */
function alongRay(origin: Point, dir: Point, to: Point, min = MIN_SIZE): number {
  const s = ((to[0] - origin[0]) * dir[0] + (to[1] - origin[1]) * dir[1]) / (dir[0] * dir[0] + dir[1] * dir[1]);
  return atLeast(s, min);
}

/** A handle that moves the point (v[kx], v[ky]) itself. */
const pointHandle = (label: string, kx: string, ky: string): Handle => ({
  label,
  at: (v) => [v[kx], v[ky]],
  drag: (v, to) => ({ ...v, [kx]: to[0], [ky]: to[1] }),
});

const circle: CurvePreset = {
  id: 'circle',
  label: 'circle  c + R(cos t, sin t)',
  defaults: { cx: 0, cy: 0, R: 1.6 },
  range: [0, TAU],
  rangeText: ['0', '2π'],
  closed: true,
  handles: [
    pointHandle('c', 'cx', 'cy'),
    {
      label: 'R',
      at: (v) => [v.cx + v.R, v.cy],
      drag: (v, to) => ({ ...v, R: atLeast(Math.hypot(to[0] - v.cx, to[1] - v.cy)) }),
    },
  ],
  curve: ({ cx, cy, R }) => ({
    range: [0, TAU],
    closed: true,
    r: (t) => [cx + R * Math.cos(t), cy + R * Math.sin(t)],
    dr: (t) => [-R * Math.sin(t), R * Math.cos(t)],
    ddr: (t) => [-R * Math.cos(t), -R * Math.sin(t)],
  }),
};

const ellipse: CurvePreset = {
  id: 'ellipse',
  label: 'ellipse  c + (A cos t, B sin t)',
  defaults: { cx: 0, cy: 0, A: 2.6, B: 1.3 },
  range: [0, TAU],
  rangeText: ['0', '2π'],
  closed: true,
  handles: [
    pointHandle('c', 'cx', 'cy'),
    { label: 'A', at: (v) => [v.cx + v.A, v.cy], drag: (v, to) => ({ ...v, A: alongRay([v.cx, v.cy], [1, 0], to) }) },
    { label: 'B', at: (v) => [v.cx, v.cy + v.B], drag: (v, to) => ({ ...v, B: alongRay([v.cx, v.cy], [0, 1], to) }) },
  ],
  curve: ({ cx, cy, A, B }) => ({
    range: [0, TAU],
    closed: true,
    r: (t) => [cx + A * Math.cos(t), cy + B * Math.sin(t)],
    dr: (t) => [-A * Math.sin(t), B * Math.cos(t)],
    ddr: (t) => [-A * Math.cos(t), -B * Math.sin(t)],
  }),
};

const segment: CurvePreset = {
  id: 'segment',
  label: 'segment  P₀ + t(P₁ − P₀)',
  defaults: { x0: -2.4, y0: -1.2, x1: 2.2, y1: 1.4 },
  range: [0, 1],
  rangeText: ['0', '1'],
  closed: false,
  handles: [pointHandle('P₀', 'x0', 'y0'), pointHandle('P₁', 'x1', 'y1')],
  curve: ({ x0, y0, x1, y1 }) => ({
    range: [0, 1],
    closed: false,
    r: (t) => [x0 + t * (x1 - x0), y0 + t * (y1 - y0)],
    dr: () => [x1 - x0, y1 - y0],
    ddr: () => [0, 0],
  }),
};

const parabola: CurvePreset = {
  id: 'parabola',
  label: 'parabola  V + (w t, h t²)',
  defaults: { vx: 0, vy: -1.5, w: 2.2, h: 3 },
  range: [-1, 1],
  rangeText: ['−1', '1'],
  closed: false,
  handles: [
    pointHandle('V', 'vx', 'vy'),
    // The end at t = 1 is V + (w, h), so it sets both at once.
    { label: 'end', at: (v) => [v.vx + v.w, v.vy + v.h], drag: (v, to) => ({ ...v, w: to[0] - v.vx, h: to[1] - v.vy }) },
  ],
  curve: ({ vx, vy, w, h }) => ({
    range: [-1, 1],
    closed: false,
    r: (t) => [vx + w * t, vy + h * t * t],
    dr: (t) => [w, 2 * h * t],
    ddr: () => [0, 2 * h],
  }),
};

/** The top of the arch, t = π, sits at P + R(π, 2). */
const ARCH_TOP: Point = [Math.PI, 2];

const cycloid: CurvePreset = {
  id: 'cycloid',
  label: 'cycloid  P + R(t − sin t, 1 − cos t)',
  defaults: { x0: -2.8, y0: -1.2, R: 0.9 },
  range: [0, TAU],
  rangeText: ['0', '2π'],
  closed: false,
  handles: [
    pointHandle('P', 'x0', 'y0'),
    {
      label: 'R',
      at: (v) => [v.x0 + v.R * ARCH_TOP[0], v.y0 + v.R * ARCH_TOP[1]],
      drag: (v, to) => ({ ...v, R: alongRay([v.x0, v.y0], ARCH_TOP, to) }),
    },
  ],
  curve: ({ x0, y0, R }) => ({
    range: [0, TAU],
    closed: false,
    r: (t) => [x0 + R * (t - Math.sin(t)), y0 + R * (1 - Math.cos(t))],
    dr: (t) => [R * (1 - Math.cos(t)), R * Math.sin(t)],
    ddr: (t) => [R * Math.sin(t), R * Math.cos(t)],
  }),
};

/** Two full turns. */
const SPIRAL_END = 4 * Math.PI;

const spiral: CurvePreset = {
  id: 'spiral',
  label: 'spiral  c + k t(cos t, sin t)',
  defaults: { cx: 0, cy: 0, k: 0.17 },
  range: [0, SPIRAL_END],
  rangeText: ['0', '4π'],
  closed: false,
  handles: [
    pointHandle('c', 'cx', 'cy'),
    // The outer end, t = 4π, is c + 4πk(1, 0).
    {
      label: 'k',
      at: (v) => [v.cx + SPIRAL_END * v.k, v.cy],
      drag: (v, to) => ({ ...v, k: alongRay([v.cx, v.cy], [SPIRAL_END, 0], to, 0.02) }),
    },
  ],
  curve: ({ cx, cy, k }) => ({
    range: [0, SPIRAL_END],
    closed: false,
    r: (t) => [cx + k * t * Math.cos(t), cy + k * t * Math.sin(t)],
    dr: (t) => [k * (Math.cos(t) - t * Math.sin(t)), k * (Math.sin(t) + t * Math.cos(t))],
    ddr: (t) => [k * (-2 * Math.sin(t) - t * Math.cos(t)), k * (2 * Math.cos(t) - t * Math.sin(t))],
  }),
};

const figureEight: CurvePreset = {
  id: 'figure-eight',
  label: 'figure-eight  c + (A sin t, B sin 2t)',
  defaults: { cx: 0, cy: 0, A: 2.6, B: 1.6 },
  range: [0, TAU],
  rangeText: ['0', '2π'],
  closed: true,
  handles: [
    pointHandle('c', 'cx', 'cy'),
    // The corner of the box the curve fits in: half-width A, half-height B.
    {
      label: '(A, B)',
      at: (v) => [v.cx + v.A, v.cy + v.B],
      drag: (v, to) => ({ ...v, A: atLeast(to[0] - v.cx), B: atLeast(to[1] - v.cy) }),
    },
  ],
  curve: ({ cx, cy, A, B }) => ({
    range: [0, TAU],
    closed: true,
    r: (t) => [cx + A * Math.sin(t), cy + B * Math.sin(2 * t)],
    dr: (t) => [A * Math.cos(t), 2 * B * Math.cos(2 * t)],
    ddr: (t) => [-A * Math.sin(t), -4 * B * Math.sin(2 * t)],
  }),
};

const bezier: CurvePreset = {
  id: 'bezier',
  label: 'cubic Bézier  control points P₀ … P₃',
  defaults: { x0: -2.6, y0: -1.4, x1: -1.4, y1: 1.8, x2: 1.6, y2: -1.8, x3: 2.6, y3: 1.2 },
  range: [0, 1],
  rangeText: ['0', '1'],
  closed: false,
  handles: [
    pointHandle('P₀', 'x0', 'y0'),
    pointHandle('P₁', 'x1', 'y1'),
    pointHandle('P₂', 'x2', 'y2'),
    pointHandle('P₃', 'x3', 'y3'),
  ],
  guide: (v) => [
    [v.x0, v.y0],
    [v.x1, v.y1],
    [v.x2, v.y2],
    [v.x3, v.y3],
  ],
  curve: (v) => {
    const x = [v.x0, v.x1, v.x2, v.x3];
    const y = [v.y0, v.y1, v.y2, v.y3];
    // Bernstein form, and its derivatives as Bézier curves on the differences.
    const at = (c: number[], t: number) => {
      const s = 1 - t;
      return s * s * s * c[0] + 3 * s * s * t * c[1] + 3 * s * t * t * c[2] + t * t * t * c[3];
    };
    const d1 = (c: number[], t: number) => {
      const s = 1 - t;
      return 3 * (s * s * (c[1] - c[0]) + 2 * s * t * (c[2] - c[1]) + t * t * (c[3] - c[2]));
    };
    const d2 = (c: number[], t: number) => 6 * ((1 - t) * (c[2] - 2 * c[1] + c[0]) + t * (c[3] - 2 * c[2] + c[1]));
    return {
      range: [0, 1],
      closed: false,
      r: (t) => [at(x, t), at(y, t)],
      dr: (t) => [d1(x, t), d1(y, t)],
      ddr: (t) => [d2(x, t), d2(y, t)],
    };
  },
};

export const CURVE_PRESETS: CurvePreset[] = [circle, ellipse, segment, parabola, cycloid, spiral, figureEight, bezier];

export const curvePresetById = (id: string): CurvePreset =>
  CURVE_PRESETS.find((p) => p.id === id) ?? CURVE_PRESETS[0];

/* ------------------------------------------------ numbers in module params */

const keyOf = (preset: CurvePreset, name: string) => `${preset.id}.${name}`;

/** Every preset's default numbers under namespaced keys, to spread into a module's `defaults`. */
export function curveParamDefaults(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of CURVE_PRESETS) for (const [name, value] of Object.entries(p.defaults)) out[keyOf(p, name)] = value;
  return out;
}

/** A preset's numbers read out of a module's params, falling back to its defaults. */
export function readCurveValues(preset: CurvePreset, params: Record<string, unknown>): CurveValues {
  const out: CurveValues = {};
  for (const [name, fallback] of Object.entries(preset.defaults)) {
    const value = Number(params[keyOf(preset, name)]);
    out[name] = Number.isFinite(value) ? value : fallback;
  }
  return out;
}

/** The params patch that stores `values` for `preset`, ready for `set`. */
export function writeCurveValues(preset: CurvePreset, values: CurveValues): Record<string, number> {
  const out: Record<string, number> = {};
  for (const name of Object.keys(preset.defaults)) out[keyOf(preset, name)] = values[name];
  return out;
}

/* ------------------------------------------------------------ sampling */

/** n + 1 points along the curve at equal steps of t, as the xs and ys a polyline layer takes. */
export function sampleCurve(curve: Curve, n = 600, from = curve.range[0], to = curve.range[1]) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= n; i++) {
    const [x, y] = curve.r(from + ((to - from) * i) / n);
    xs.push(x);
    ys.push(y);
  }
  return { xs, ys };
}

/**
 * The t whose point r(t) is nearest `p`, searched on a dense grid of t.
 *
 * Where the curve passes near itself (the crossing of a figure-eight) several
 * t are almost equally near; the one closest to `prefer` wins, so a dragged
 * point carries on along the branch it was on rather than jumping to the other.
 */
export function nearestParameter(curve: Curve, p: Point, prefer?: number, n = 1200): number {
  const [a, b] = curve.range;
  const ts: number[] = [];
  const ds: number[] = [];
  let best = Infinity;
  for (let i = 0; i <= n; i++) {
    const t = a + ((b - a) * i) / n;
    const [x, y] = curve.r(t);
    const d = Math.hypot(x - p[0], y - p[1]);
    ts.push(t);
    ds.push(d);
    if (d < best) best = d;
  }
  let chosen = ts[ds.indexOf(best)];
  if (prefer === undefined) return chosen;
  // Candidates are the nearest point of each branch: local minima of the
  // distance that are nearly as near as the best.
  const slack = 0.05;
  for (let i = 0; i <= n; i++) {
    const isMin = (i === 0 || ds[i] <= ds[i - 1]) && (i === n || ds[i] <= ds[i + 1]);
    if (isMin && ds[i] <= best + slack && Math.abs(ts[i] - prefer) < Math.abs(chosen - prefer)) chosen = ts[i];
  }
  return chosen;
}
