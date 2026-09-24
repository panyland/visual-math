/**
 * Quadratic forms q(x) = xᵀAx for a symmetric 2 × 2 A = [[a, b], [b, c]].
 *
 * In the eigenbasis of A the form has no cross term: with x = u·v₁ + w·v₂,
 * q = λ₁u² + λ₂w². Every level set q = k is therefore a conic on the
 * eigen-axes, and is drawn here from that exact parametrisation rather than
 * by contouring a grid:
 *
 * - λ₁, λ₂ both on the side of k: an ellipse, semi-axes √(k/λᵢ);
 * - opposite signs: a hyperbola, or for k = 0 its two asymptotes;
 * - one λ zero: a pair of parallel lines (the floor of a valley for k = 0).
 *
 * Pure: no React, no drawing.
 */

export interface Sym {
  a: number;
  b: number;
  c: number;
}

export interface EigenSym {
  /** λ₁ ≥ λ₂. */
  lambda: [number, number];
  /** Angle of v₁; v₂ is v₁ turned a quarter anticlockwise. */
  theta: number;
  v1: [number, number];
  v2: [number, number];
}

/** Eigen-decomposition in closed form; exact for every symmetric 2 × 2. */
export function eigenSym({ a, b, c }: Sym): EigenSym {
  const mid = (a + c) / 2;
  const rad = Math.hypot((a - c) / 2, b);
  const theta = 0.5 * Math.atan2(2 * b, a - c);
  const v1: [number, number] = [Math.cos(theta), Math.sin(theta)];
  return { lambda: [mid + rad, mid - rad], theta, v1, v2: [-v1[1], v1[0]] };
}

/** The symmetric matrix with eigenvalue l1 along angle θ and l2 across it. */
export function fromEigen(l1: number, l2: number, theta: number): Sym {
  const [cs, sn] = [Math.cos(theta), Math.sin(theta)];
  return {
    a: l1 * cs * cs + l2 * sn * sn,
    b: (l1 - l2) * sn * cs,
    c: l1 * sn * sn + l2 * cs * cs,
  };
}

export const form = ({ a, b, c }: Sym, x: number, y: number) => a * x * x + 2 * b * x * y + c * y * y;

/** ∇q = 2Ax. */
export const gradient = ({ a, b, c }: Sym, x: number, y: number): [number, number] => [
  2 * (a * x + b * y),
  2 * (b * x + c * y),
];

/** Eigenvalues this small, relative to the larger one, count as zero. */
export const ZERO = 1e-9;

const isZero = (l: number, scale: number) => Math.abs(l) <= ZERO * Math.max(scale, 1e-300);

export type Definiteness =
  | 'positive definite'
  | 'negative definite'
  | 'indefinite'
  | 'positive semidefinite'
  | 'negative semidefinite'
  | 'zero';

export function definiteness([l1, l2]: [number, number]): Definiteness {
  const scale = Math.max(Math.abs(l1), Math.abs(l2));
  if (scale === 0) return 'zero';
  const z1 = isZero(l1, scale);
  const z2 = isZero(l2, scale);
  if (z1 || z2) {
    const other = z1 ? l2 : l1;
    return other > 0 ? 'positive semidefinite' : 'negative semidefinite';
  }
  if (l1 > 0 && l2 > 0) return 'positive definite';
  if (l1 < 0 && l2 < 0) return 'negative definite';
  return 'indefinite';
}

/** κ = |λ|max / |λ|min, infinite when an eigenvalue is zero. */
export function conditionNumber([l1, l2]: [number, number]): number {
  const big = Math.max(Math.abs(l1), Math.abs(l2));
  const small = Math.min(Math.abs(l1), Math.abs(l2));
  if (big === 0 || isZero(small, big)) return Infinity;
  return big / small;
}

export interface Curve {
  xs: number[];
  ys: number[];
}

/**
 * The level set q = k, as polylines reaching at least `reach` from the
 * origin in every direction the set goes. Empty when the set is empty (or is
 * only the origin).
 */
export function levelSet(e: EigenSym, k: number, reach: number, samples = 160): Curve[] {
  const [l1, l2] = e.lambda;
  const scale = Math.max(Math.abs(l1), Math.abs(l2));
  if (scale === 0) return [];
  const toPlane = (u: number, w: number): [number, number] => [
    u * e.v1[0] + w * e.v2[0],
    u * e.v1[1] + w * e.v2[1],
  ];
  const curve = (pts: [number, number][]): Curve => ({ xs: pts.map((p) => p[0]), ys: pts.map((p) => p[1]) });
  const z1 = isZero(l1, scale);
  const z2 = isZero(l2, scale);
  const far = reach * 1.5;

  // One eigenvalue zero: q depends on one coordinate only, so a level set is
  // a pair of lines along the zero direction (one line when k = 0).
  if (z1 || z2) {
    const l = z1 ? l2 : l1;
    const r = k / l;
    if (r < 0) return [];
    const offsets = r === 0 ? [0] : [Math.sqrt(r), -Math.sqrt(r)];
    return offsets.map((o) =>
      curve(z1 ? [toPlane(-far, o), toPlane(far, o)] : [toPlane(o, -far), toPlane(o, far)]),
    );
  }

  const r1 = k / l1;
  const r2 = k / l2;

  if (k === 0) {
    if (l1 * l2 > 0) return [];
    // Asymptotes: λ₁u² + λ₂w² = 0 ⇒ w = ±√(−λ₁/λ₂)·u.
    const m = Math.sqrt(-l1 / l2);
    const t = far / Math.hypot(1, m);
    return [curve([toPlane(-t, -m * t), toPlane(t, m * t)]), curve([toPlane(-t, m * t), toPlane(t, -m * t)])];
  }

  if (r1 > 0 && r2 > 0) {
    const [p, q] = [Math.sqrt(r1), Math.sqrt(r2)];
    const pts: [number, number][] = [];
    for (let i = 0; i <= samples; i++) {
      const t = (2 * Math.PI * i) / samples;
      pts.push(toPlane(p * Math.cos(t), q * Math.sin(t)));
    }
    return [curve(pts)];
  }
  if (r1 < 0 && r2 < 0) return [];

  // Hyperbola: the axis with the positive ratio is the one it crosses.
  const crossU = r1 > 0;
  const p = Math.sqrt(Math.abs(crossU ? r1 : r2));
  const q = Math.sqrt(Math.abs(crossU ? r2 : r1));
  const S = Math.max(Math.acosh(Math.max(1, far / p)), Math.asinh(far / q));
  const branches: Curve[] = [];
  for (const side of [1, -1]) {
    const pts: [number, number][] = [];
    for (let i = 0; i <= samples; i++) {
      const s = -S + (2 * S * i) / samples;
      const along = side * p * Math.cosh(s);
      const across = q * Math.sinh(s);
      pts.push(crossU ? toPlane(along, across) : toPlane(across, along));
    }
    branches.push(curve(pts));
  }
  return branches;
}

export type QfPresetId = 'round' | 'stretched' | 'saddle' | 'valley' | 'negative';

export const QF_PRESETS: Record<QfPresetId, { label: string; sym: Sym }> = {
  round: { label: 'round bowl — λ₁ = λ₂', sym: { a: 1, b: 0, c: 1 } },
  stretched: { label: 'stretched bowl — κ ≈ 5.8', sym: { a: 3, b: 1, c: 1 } },
  saddle: { label: 'saddle — λ of both signs', sym: { a: 1, b: 1.5, c: -0.5 } },
  valley: { label: 'valley — λ₂ = 0', sym: { a: 1, b: 1, c: 1 } },
  negative: { label: 'negative definite — a cap', sym: { a: -2, b: 0.5, c: -1 } },
};

export const QF_PRESET_IDS = Object.keys(QF_PRESETS) as QfPresetId[];
