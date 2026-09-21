/**
 * Pure geometry for the eigenvector picture: the presets, the motion from the
 * identity to A, the eigenlines and where they meet the edge of the view, and
 * the shapes the map carries along.
 *
 * Nothing here draws. Every function is a plain map from numbers to numbers,
 * so the claims the picture makes can be tested without a canvas.
 */

import { eigen, type EigenPair } from '../../core/math/eigen';
import { matVec, type Matrix, type Vector } from '../../core/math/linalg';

export type PresetId =
  | 'stretch'
  | 'shear'
  | 'rotation'
  | 'reflection'
  | 'projection'
  | 'spiral'
  | 'symmetric';

const rotationBy = (degrees: number, scale = 1): Matrix => {
  const r = (degrees * Math.PI) / 180;
  const c = scale * Math.cos(r);
  const s = scale * Math.sin(r);
  return [
    [c, -s],
    [s, c],
  ];
};

export const PRESETS: Record<PresetId, { label: string; matrix: Matrix }> = {
  stretch: {
    label: 'stretch — λ = 2 and ½ along the axes',
    matrix: [
      [2, 0],
      [0, 0.5],
    ],
  },
  shear: {
    label: 'shear — λ = 1 twice, only one line',
    matrix: [
      [1, 1],
      [0, 1],
    ],
  },
  rotation: {
    label: 'rotation — no real λ',
    matrix: rotationBy(60),
  },
  reflection: {
    label: 'reflection — λ = 1 and −1',
    matrix: [
      [0, 1],
      [1, 0],
    ],
  },
  projection: {
    label: 'projection — λ = 1 and 0',
    matrix: [
      [1, 1],
      [0, 0],
    ],
  },
  spiral: {
    label: 'spiral — complex λ, |λ| = 1.2',
    matrix: rotationBy(30, 1.2),
  },
  symmetric: {
    label: 'symmetric — perpendicular lines',
    matrix: [
      [1.5, 0.5],
      [0.5, 1.5],
    ],
  },
};

export const PRESET_IDS = Object.keys(PRESETS) as PresetId[];

/** The matrix a 2 × 2 slider block describes. */
export function matrixOf(p: { a11: number; a12: number; a21: number; a22: number }): Matrix {
  return [
    [p.a11, p.a12],
    [p.a21, p.a22],
  ];
}

/**
 * The straight-line path from doing nothing to applying A: M(t) = (1 − t)I + tA.
 *
 * Every real eigenvector of A is an eigenvector of M(t) too, with eigenvalue
 * 1 − t + tλ, so the eigenlines hold still while everything else moves.
 */
export function interpolate(a: Matrix, t: number): Matrix {
  return [
    [1 - t + t * a[0][0], t * a[0][1]],
    [t * a[1][0], 1 - t + t * a[1][1]],
  ];
}

/** Relative tolerance for "these two numbers are the same". */
const SAME = 1e-9;

/** True when A = λI, so every direction is an eigenvector. */
export function isScalar(a: Matrix): boolean {
  const size = Math.max(1, Math.abs(a[0][0]), Math.abs(a[1][1]));
  return (
    Math.abs(a[0][1]) <= SAME * size &&
    Math.abs(a[1][0]) <= SAME * size &&
    Math.abs(a[0][0] - a[1][1]) <= SAME * size
  );
}

export interface Eigenline {
  lambda: number;
  /** Unit direction. */
  direction: Vector;
}

export type EigenStructure =
  | { kind: 'complex'; pair: EigenPair }
  | { kind: 'scalar'; lambda: number }
  | { kind: 'real'; lambdas: [number, number]; lines: Eigenline[] };

/**
 * What A leaves alone.
 *
 * A repeated eigenvalue is decided on the eigenvalues, not on the vectors:
 * rounding in tr² − 4 det is magnified by the square root, so a matrix whose
 * discriminant is exactly 0 can come back with two eigenvalues about 1e-8
 * apart and two nearly parallel vectors. Eigenvalues closer than
 * REPEATED × scale are one repeated eigenvalue. Slider entries are multiples
 * of 0.05, so a genuine split is at least 0.05, far above that.
 *
 * A repeated λ gives every direction when A − λI = 0, which is A = λI and is
 * reported as its own case (`eigen` returns [1, 0] for it). Otherwise A − λI
 * is not zero and its kernel is the one eigenline of a defective matrix.
 */
export function eigenStructure(a: Matrix): EigenStructure {
  const pairs = eigen(a);
  if (pairs.some((p) => p.im !== 0)) return { kind: 'complex', pair: pairs[0] };
  if (isScalar(a)) return { kind: 'scalar', lambda: (a[0][0] + a[1][1]) / 2 };

  const scale = Math.max(1, ...a.flat().map(Math.abs));
  if (Math.abs(pairs[0].re - pairs[1].re) <= REPEATED * scale) {
    const lambda = (pairs[0].re + pairs[1].re) / 2;
    return { kind: 'real', lambdas: [lambda, lambda], lines: [{ lambda, direction: kernelDirection(a, lambda) }] };
  }

  return {
    kind: 'real',
    lambdas: [pairs[0].re, pairs[1].re],
    lines: pairs.map((p) => ({ lambda: p.re, direction: p.vector! })),
  };
}

/** Eigenvalues closer than this, relative to the size of A, are one repeated eigenvalue. */
const REPEATED = 1e-6;

/**
 * Unit direction of the kernel of A − λI, when that matrix has rank 1: both
 * of its rows are perpendicular to the kernel, so the longer one, turned a
 * quarter, gives it.
 */
function kernelDirection(a: Matrix, lambda: number): Vector {
  const row1: Vector = [a[0][1], lambda - a[0][0]];
  const row2: Vector = [lambda - a[1][1], a[1][0]];
  const d = Math.hypot(...row1) >= Math.hypot(...row2) ? row1 : row2;
  const n = Math.hypot(d[0], d[1]);
  const s = d[0] < -1e-12 || (Math.abs(d[0]) <= 1e-12 && d[1] < 0) ? -1 : 1;
  return [(s * d[0]) / n, (s * d[1]) / n];
}

/**
 * The part of the line through the origin along `direction` that lies inside
 * the box |x| ≤ halfX, |y| ≤ halfY, as its two end points.
 */
export function clipLineToBox(direction: Vector, halfX: number, halfY: number): [Vector, Vector] {
  const [dx, dy] = direction;
  const sx = Math.abs(dx) > 0 ? halfX / Math.abs(dx) : Infinity;
  const sy = Math.abs(dy) > 0 ? halfY / Math.abs(dy) : Infinity;
  const s = Math.min(sx, sy);
  return [
    [-s * dx, -s * dy],
    [s * dx, s * dy],
  ];
}

/** Angle in degrees between the line along `v` and the line along `d`, in [0, 90]. */
export function angleToLine(v: Vector, d: Vector): number {
  const cross = Math.abs(v[0] * d[1] - v[1] * d[0]);
  const along = Math.abs(v[0] * d[0] + v[1] * d[1]);
  return (Math.atan2(cross, along) * 180) / Math.PI;
}

/**
 * Index of the eigenline `v` lies on, within `toleranceDegrees`, or −1.
 *
 * The zero vector lies on no line: it has no direction to keep.
 */
export function eigenlineOf(v: Vector, lines: readonly Eigenline[], toleranceDegrees: number): number {
  if (Math.hypot(v[0], v[1]) < 1e-9) return -1;
  let best = -1;
  let bestAngle = toleranceDegrees;
  lines.forEach((l, i) => {
    const angle = angleToLine(v, l.direction);
    if (angle <= bestAngle) {
      best = i;
      bestAngle = angle;
    }
  });
  return best;
}

/** `v` moved onto the line along the unit vector `d`, keeping its component along it. */
export function projectOntoLine(v: Vector, d: Vector): Vector {
  const s = v[0] * d[0] + v[1] * d[1];
  return [s * d[0], s * d[1]];
}

export interface Path {
  xs: number[];
  ys: number[];
}

/** Carry a list of points through M. */
export function mapPath(m: Matrix, points: readonly Vector[]): Path {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const p of points) {
    const [x, y] = matVec(m, p);
    xs.push(x);
    ys.push(y);
  }
  return { xs, ys };
}

export const UNIT_SQUARE: Vector[] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

/** The unit circle as a closed polyline. */
export function unitCircle(samples = 128): Vector[] {
  const out: Vector[] = [];
  for (let i = 0; i <= samples; i++) {
    const a = (2 * Math.PI * i) / samples;
    out.push([Math.cos(a), Math.sin(a)]);
  }
  return out;
}

/** Signed area by the shoelace formula: positive when the vertices run anticlockwise. */
export function signedArea(path: Path): number {
  let s = 0;
  const n = path.xs.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    s += path.xs[i] * path.ys[j] - path.xs[j] * path.ys[i];
  }
  return s / 2;
}

export interface Segments {
  x1: number[];
  y1: number[];
  x2: number[];
  y2: number[];
}

/** The integer lattice lines out to ±extent, carried through M. */
export function gridSegments(m: Matrix, extent: number): Segments {
  const out: Segments = { x1: [], y1: [], x2: [], y2: [] };
  const push = (a: Vector, b: Vector) => {
    const [p, q] = [matVec(m, a), matVec(m, b)];
    out.x1.push(p[0]);
    out.y1.push(p[1]);
    out.x2.push(q[0]);
    out.y2.push(q[1]);
  };
  for (let k = -extent; k <= extent; k++) {
    push([k, -extent], [k, extent]);
    push([-extent, k], [extent, k]);
  }
  return out;
}
