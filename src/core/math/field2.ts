/**
 * Scalar fields on the plane with their exact first and second derivatives,
 * and the local quantities a Hessian gives.
 *
 * Every field carries a hand-written gradient and Hessian; nothing in the app
 * differences numerically. The tests check each one against finite
 * differences.
 *
 * The Hessian H of f at p is the symmetric 2×2 of second derivatives. Three
 * readings of it, all exact for a quadratic and true to second order
 * elsewhere:
 *
 * - **Curvature along a direction.** On the line p + t v with |v| = 1,
 *   f″ = vᵀHv. With H's eigenvalues λ₁ ≥ λ₂ and the first eigenvector at
 *   angle φ, vᵀHv = λ₁cos²(θ − φ) + λ₂sin²(θ − φ): every direction's curvature
 *   is a blend of the two eigen-curvatures, so they are its largest and
 *   smallest values.
 * - **The local model.** f(p + d) ≈ f(p) + ∇f·d + ½dᵀHd.
 * - **How the gradient turns.** ∇f(p + d) ≈ ∇f(p) + Hd: H is the derivative
 *   of the gradient.
 */

export type Vec2 = [number, number];
/** A symmetric 2×2 matrix [[a, b], [b, c]] stored as [a, b, c]. */
export type Sym2 = [number, number, number];

export interface Field2 {
  f: (x: number, y: number) => number;
  grad: (x: number, y: number) => Vec2;
  hess: (x: number, y: number) => Sym2;
}

export interface Domain2 {
  x: [number, number];
  y: [number, number];
}

export const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];

/** vᵀ M v for a symmetric M. */
export const quadForm = (m: Sym2, v: Vec2) => m[0] * v[0] * v[0] + 2 * m[1] * v[0] * v[1] + m[2] * v[1] * v[1];

/** M v for a symmetric M. */
export const symMul = (m: Sym2, v: Vec2): Vec2 => [m[0] * v[0] + m[1] * v[1], m[1] * v[0] + m[2] * v[1]];

export const unit = (theta: number): Vec2 => [Math.cos(theta), Math.sin(theta)];

export interface Sym2Eigen {
  /** The larger eigenvalue. */
  l1: number;
  /** The smaller eigenvalue. */
  l2: number;
  /** Angle of the first eigenvector, in (−π/2, π/2]. */
  phi: number;
  v1: Vec2;
  /** v1 turned a quarter turn anticlockwise. */
  v2: Vec2;
}

/**
 * Closed-form eigen-decomposition of a symmetric 2×2. Always real, always
 * orthogonal. With H = [[a, b], [b, c]], the mean m = (a + c)/2 and radius
 * r = √(((a − c)/2)² + b²) give λ = m ± r, and the first eigenvector sits at
 * φ = ½ atan2(2b, a − c). When r = 0 every direction is an eigenvector and
 * φ = 0 is returned.
 */
export function sym2Eigen(m: Sym2): Sym2Eigen {
  const [a, b, c] = m;
  const mean = 0.5 * (a + c);
  const r = Math.hypot(0.5 * (a - c), b);
  const phi = r === 0 ? 0 : 0.5 * Math.atan2(2 * b, a - c);
  const v1 = unit(phi);
  return { l1: mean + r, l2: mean - r, phi, v1, v2: [-v1[1], v1[0]] };
}

/** vᵀHv for v at angle θ: the curvature of the slice through p in that direction. */
export const curvatureAlong = (m: Sym2, theta: number) => quadForm(m, unit(theta));

export const det2 = (m: Sym2) => m[0] * m[2] - m[1] * m[1];
export const trace2 = (m: Sym2) => m[0] + m[2];

/** M⁻¹ v, or null when M is singular to working precision. */
export function symSolve(m: Sym2, v: Vec2): Vec2 | null {
  const d = det2(m);
  const scale = Math.max(Math.abs(m[0]), Math.abs(m[1]), Math.abs(m[2]), 1e-300);
  if (Math.abs(d) <= 1e-12 * scale * scale) return null;
  return [(m[2] * v[0] - m[1] * v[1]) / d, (m[0] * v[1] - m[1] * v[0]) / d];
}

/** The second-order Taylor model of f at p, as a function of the step d. */
export function taylor2(field: Field2, p: Vec2): (d: Vec2) => number {
  const f0 = field.f(p[0], p[1]);
  const g = field.grad(p[0], p[1]);
  const h = field.hess(p[0], p[1]);
  return (d) => f0 + dot(g, d) + 0.5 * quadForm(h, d);
}

export type Shape = 'bowl' | 'dome' | 'saddle' | 'trough' | 'ridge' | 'flat';

/** Below this an eigenvalue counts as zero. */
export const FLAT_EPS = 1e-6;

/**
 * What the Hessian says the surface looks like at a point. At a critical
 * point this is the second-derivative test: bowl is a minimum, dome a
 * maximum, saddle neither; trough, ridge and flat are where the test is
 * silent, because some direction has zero curvature and higher derivatives
 * decide.
 */
export function shapeOf(m: Sym2, eps = FLAT_EPS): Shape {
  const { l1, l2 } = sym2Eigen(m);
  const s1 = Math.abs(l1) <= eps ? 0 : Math.sign(l1);
  const s2 = Math.abs(l2) <= eps ? 0 : Math.sign(l2);
  if (s1 > 0 && s2 > 0) return 'bowl';
  if (s1 < 0 && s2 < 0) return 'dome';
  if (s1 > 0 && s2 < 0) return 'saddle';
  if (s1 === 0 && s2 === 0) return 'flat';
  return s1 > 0 || s2 > 0 ? 'trough' : 'ridge';
}

export interface CriticalPoint {
  p: Vec2;
  shape: Shape;
}

/**
 * Every point where ∇f = 0 inside the domain, by Newton's method on the
 * gradient from a grid of seeds. Newton converges only linearly where H is
 * singular at the root, so a seed is given plenty of steps; one whose H is
 * singular along the way is dropped.
 */
export function criticalPoints(field: Field2, domain: Domain2, seeds = 14): CriticalPoint[] {
  const out: CriticalPoint[] = [];
  const [x0, x1] = domain.x;
  const [y0, y1] = domain.y;
  const span = Math.max(x1 - x0, y1 - y0);
  for (let i = 0; i < seeds; i++) {
    for (let j = 0; j < seeds; j++) {
      let p: Vec2 = [x0 + ((x1 - x0) * (i + 0.5)) / seeds, y0 + ((y1 - y0) * (j + 0.5)) / seeds];
      let lost = false;
      for (let k = 0; k < 300; k++) {
        const g = field.grad(p[0], p[1]);
        if (g[0] === 0 && g[1] === 0) break;
        const step = symSolve(field.hess(p[0], p[1]), g);
        if (!step) {
          lost = true;
          break;
        }
        p = [p[0] - step[0], p[1] - step[1]];
        if (!Number.isFinite(p[0]) || !Number.isFinite(p[1]) || Math.abs(p[0]) > 10 * span || Math.abs(p[1]) > 10 * span) {
          lost = true;
          break;
        }
        // Run on until the step is negligible: at a root where H is singular
        // Newton only halves the distance each time.
        if (Math.hypot(step[0], step[1]) < 1e-15 * span) break;
      }
      const g = field.grad(p[0], p[1]);
      if (lost || !(Math.hypot(g[0], g[1]) < 1e-10)) continue;
      if (p[0] < x0 || p[0] > x1 || p[1] < y0 || p[1] > y1) continue;
      if (out.some((c) => Math.hypot(c.p[0] - p[0], c.p[1] - p[1]) < 1e-5 * span)) continue;
      // Clean the last digits off a root at a round number, such as 0 or 1.
      const q: Vec2 = [Math.abs(p[0]) < 1e-9 ? 0 : p[0], Math.abs(p[1]) < 1e-9 ? 0 : p[1]];
      out.push({ p: q, shape: shapeOf(field.hess(q[0], q[1])) });
    }
  }
  return out;
}

// ─── Fields ────────────────────────────────────────────────────────────────

/**
 * ½ dᵀHd with H = R diag(λ₁, λ₂) Rᵀ, R a turn by `angle` radians: the
 * quadratic whose Hessian is the same everywhere, with eigenvalues λ₁, λ₂ and
 * the first eigenvector at `angle`.
 */
export function quadratic(l1: number, l2: number, angle: number): Field2 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const h: Sym2 = [l1 * c * c + l2 * s * s, (l1 - l2) * c * s, l1 * s * s + l2 * c * c];
  return {
    f: (x, y) => 0.5 * quadForm(h, [x, y]),
    grad: (x, y) => symMul(h, [x, y]),
    hess: () => h,
  };
}

/** (1 − x)² + b(y − x²)²: a curved valley with its floor on y = x², minimum at (1, 1). */
export function rosenbrock(b: number): Field2 {
  return {
    f: (x, y) => (1 - x) ** 2 + b * (y - x * x) ** 2,
    grad: (x, y) => [-2 * (1 - x) - 4 * b * x * (y - x * x), 2 * b * (y - x * x)],
    hess: (x, y) => [2 - 4 * b * y + 12 * b * x * x, -4 * b * x, 2 * b],
  };
}

/** k[(x² + y − 11)² + (x + y² − 7)²]: four valleys, one hilltop, four saddles. */
export function himmelblau(k: number): Field2 {
  return {
    f: (x, y) => k * ((x * x + y - 11) ** 2 + (x + y * y - 7) ** 2),
    grad: (x, y) => {
      const A = x * x + y - 11;
      const B = x + y * y - 7;
      return [k * (4 * x * A + 2 * B), k * (2 * A + 4 * y * B)];
    },
    hess: (x, y) => {
      const A = x * x + y - 11;
      const B = x + y * y - 7;
      return [k * (4 * A + 8 * x * x + 2), k * (4 * x + 4 * y), k * (2 + 4 * B + 8 * y * y)];
    },
  };
}

/** x³ − 3xy²: three valleys and three ridges meet at the origin, where H = 0. */
export const monkeySaddle: Field2 = {
  f: (x, y) => x * x * x - 3 * x * y * y,
  grad: (x, y) => [3 * x * x - 3 * y * y, -6 * x * y],
  hess: (x, y) => [6 * x, -6 * y, -6 * x],
};

/** x⁴ + y⁴: a true minimum at the origin, where H = 0 all the same. */
export const quarticBowl: Field2 = {
  f: (x, y) => x ** 4 + y ** 4,
  grad: (x, y) => [4 * x ** 3, 4 * y ** 3],
  hess: (x, y) => [12 * x * x, 0, 12 * y * y],
};

export interface Bump {
  /** Height; negative digs a well. */
  a: number;
  cx: number;
  cy: number;
  /** Width: the bump is a·exp(−r²/s). */
  s: number;
}

/**
 * A sum of Gaussian bumps on a shallow bowl w(x² + y²). Each bump
 * G = a·e^{−|d|²/s} has ∇G = −(2/s)G d and ∇²G = G[(4/s²) d dᵀ − (2/s) I],
 * so the curvature changes sign on a ring around each one.
 */
export function bumps(list: readonly Bump[], w: number): Field2 {
  const each = (x: number, y: number) =>
    list.map((b) => {
      const dx = x - b.cx;
      const dy = y - b.cy;
      return { b, dx, dy, G: b.a * Math.exp(-(dx * dx + dy * dy) / b.s) };
    });
  return {
    f: (x, y) => w * (x * x + y * y) + each(x, y).reduce((acc, e) => acc + e.G, 0),
    grad: (x, y) => {
      const g: Vec2 = [2 * w * x, 2 * w * y];
      for (const { b, dx, dy, G } of each(x, y)) {
        g[0] -= (2 / b.s) * G * dx;
        g[1] -= (2 / b.s) * G * dy;
      }
      return g;
    },
    hess: (x, y) => {
      const h: Sym2 = [2 * w, 0, 2 * w];
      for (const { b, dx, dy, G } of each(x, y)) {
        const q = 4 / (b.s * b.s);
        const r = 2 / b.s;
        h[0] += G * (q * dx * dx - r);
        h[1] += G * q * dx * dy;
        h[2] += G * (q * dy * dy - r);
      }
      return h;
    },
  };
}

/** Two wells of different depth with a pass between them, on a shallow bowl. */
export const twoWells = bumps(
  [
    { a: -1, cx: 0.9, cy: -0.4, s: 0.8 },
    { a: -0.7, cx: -1, cy: 0.6, s: 0.5 },
  ],
  0.06,
);
