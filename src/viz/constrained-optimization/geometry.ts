/**
 * The maths of one constrained problem: maximise or minimise f(x, y) while
 * staying on the curve g(x, y) = 0.
 *
 * The curve is parametrised by arc length s, so c′(s) = v is a unit tangent
 * and c″(s) is the curvature vector of the curve itself (length 1/R on a
 * circle, zero on a line). Along the curve f becomes a function of one
 * variable, the trail's height profile
 *
 *     φ(s) = f(c(s)),
 *     φ′(s) = ∇f·v,
 *     φ″(s) = vᵀ∇²f v + ∇f·c″.
 *
 * φ″ is exact at every point. At a critical point of φ, where ∇f = λ∇g,
 * differentiating g(c(s)) = 0 twice gives vᵀ∇²g v + ∇g·c″ = 0, so the second
 * term becomes −λ vᵀ∇²g v and φ″ = vᵀ(∇²f − λ∇²g)v: the Hessian of the
 * Lagrangian along the tangent. Everything here is analytic; nothing is
 * differenced except in the tests.
 */

import { type Field2, type Sym2, type Vec2, dot, quadForm } from '../../core/math/field2';

export type { Field2, Sym2, Vec2 };
export { quadForm };

export interface Trail {
  /** [s₀, s₁], arc length along the curve. */
  range: [number, number];
  /** A loop: s₀ and s₁ are the same point. */
  closed: boolean;
  c: (s: number) => Vec2;
  /** c′(s), the unit tangent v. */
  d1: (s: number) => Vec2;
  /** c″(s), the curvature vector: points toward the centre of turn, length 1/radius. */
  d2: (s: number) => Vec2;
}

export interface Problem {
  id: string;
  label: string;
  /** The objective, the height of the surface. */
  f: Field2;
  /** The constraint function, zero exactly on the trail. */
  g: Field2;
  trail: Trail;
  fText: string;
  gText: string;
  /** What this preset is there to show, in plain words. */
  note: string;
}

export const DOMAIN: [number, number] = [-2, 2];

const quad = (a: number, b: number, c: number, x0 = 0, y0 = 0, k = 0): Field2 => ({
  f: (x, y) => {
    const u = x - x0;
    const w = y - y0;
    return 0.5 * (a * u * u + 2 * b * u * w + c * w * w) + k;
  },
  grad: (x, y) => {
    const u = x - x0;
    const w = y - y0;
    return [a * u + b * w, b * u + c * w];
  },
  hess: () => [a, b, c],
});

const linear = (p: number, q: number, k = 0): Field2 => ({
  f: (x, y) => p * x + q * y + k,
  grad: () => [p, q],
  hess: () => [0, 0, 0],
});

function circleTrail(cx: number, cy: number, R: number): Trail {
  return {
    range: [0, 2 * Math.PI * R],
    closed: true,
    c: (s) => [cx + R * Math.cos(s / R), cy + R * Math.sin(s / R)],
    d1: (s) => [-Math.sin(s / R), Math.cos(s / R)],
    d2: (s) => [-Math.cos(s / R) / R, -Math.sin(s / R) / R],
  };
}

/** g = (x − cx)² + (y − cy)² − R², zero on the circle. */
const circleG = (cx: number, cy: number, R: number): Field2 => quad(2, 0, 2, cx, cy, -R * R);

function lineTrail(p0: Vec2, dir: Vec2, half: number): Trail {
  const n = Math.hypot(dir[0], dir[1]);
  const v: Vec2 = [dir[0] / n, dir[1] / n];
  return {
    range: [-half, half],
    closed: false,
    c: (s) => [p0[0] + s * v[0], p0[1] + s * v[1]],
    d1: () => v,
    d2: () => [0, 0],
  };
}

export const PROBLEMS: Problem[] = [
  {
    id: 'road',
    label: 'Bowl and a straight road',
    f: quad(1, 0, 2),
    g: linear(1, 1, -1.5),
    trail: lineTrail([0.75, 0.75], [1, -1], 1.75),
    fText: 'f = (x² + 2y²)/2',
    gText: 'x + y = 1.5',
    note:
      'The road is straight, so it does not bend at all: c″ = 0 and every bit of the trail’s curvature comes from the bowl itself. The lowest point of the road is not the bottom of the bowl, and there ∇f is not zero, only square to the road.',
  },
  {
    id: 'plane-circle',
    label: 'Tilted plane and a circle',
    f: linear(1, -1),
    g: circleG(0, 0, 1.5),
    trail: circleTrail(0, 0, 1.5),
    fText: 'f = x − y',
    gText: 'x² + y² = 1.5²',
    note:
      'A flat plane has no curvature (∇²f = 0) and no maximum of its own. The trail still has a top and a bottom, and all of their curvature comes from the circle bending: φ″ = ∇f·c″ alone.',
  },
  {
    id: 'bowl-ring',
    label: 'Bowl and an off-centre circle',
    f: quad(1, 0, 1),
    g: circleG(0.8, 0, 1),
    trail: circleTrail(0.8, 0, 1),
    fText: 'f = (x² + y²)/2',
    gText: '(x − 0.8)² + y² = 1',
    note:
      'The bowl curves up in every direction (∇²f is positive definite), yet the trail has a peak. On the far side the circle turns away from the uphill direction faster than the bowl curves up, so the trail term wins and φ″ < 0.',
  },
  {
    id: 'saddle-circle',
    label: 'Saddle and a circle',
    f: quad(1, 0, -1),
    g: circleG(0, 0, 1.5),
    trail: circleTrail(0, 0, 1.5),
    fText: 'f = (x² − y²)/2',
    gText: 'x² + y² = 1.5²',
    note:
      'The saddle’s Hessian is indefinite: on its own the surface has no maximum or minimum. On the circle it has two clear tops and two clear bottoms. The Hessian of f alone cannot tell you what a constrained point is; only its curvature along the trail, plus the trail’s own bend, can.',
  },
];

export const PROBLEM_IDS = PROBLEMS.map((p) => p.id);

export function problemById(id: string): Problem {
  return PROBLEMS.find((p) => p.id === id) ?? PROBLEMS[0];
}


export interface TrailState {
  s: number;
  point: Vec2;
  /** φ(s) = f(c(s)), the height of the trail. */
  phi: number;
  v: Vec2;
  gradF: Vec2;
  gradG: Vec2;
  /** The multiplier that makes λ∇g the part of ∇f square to the trail. Exact at a critical point. */
  lambda: number;
  /** φ′(s) = ∇f·v, the slope along the trail. */
  slope: number;
  /** vᵀ∇²f v: how the surface curves in the direction of the trail. */
  surfaceBend: number;
  /** ∇f·c″: what the trail's own turning adds. Equals −λ vᵀ∇²g v at a critical point. */
  trailBend: number;
  /** φ″(s), the sum of the two. */
  curvature: number;
  /** vᵀ(∇²f − λ∇²g)v, the Lagrangian's Hessian along v. Equals φ″ at a critical point only. */
  lagrangianBend: number;
}

export function trailState(p: Problem, s: number): TrailState {
  const point = p.trail.c(s);
  const v = p.trail.d1(s);
  const c2 = p.trail.d2(s);
  const gradF = p.f.grad(point[0], point[1]);
  const gradG = p.g.grad(point[0], point[1]);
  const lambda = dot(gradF, gradG) / dot(gradG, gradG);
  const hf = p.f.hess(point[0], point[1]);
  const hg = p.g.hess(point[0], point[1]);
  const surfaceBend = quadForm(hf, v);
  const trailBend = dot(gradF, c2);
  return {
    s,
    point,
    phi: p.f.f(point[0], point[1]),
    v,
    gradF,
    gradG,
    lambda,
    slope: dot(gradF, v),
    surfaceBend,
    trailBend,
    curvature: surfaceBend + trailBend,
    lagrangianBend: quadForm([hf[0] - lambda * hg[0], hf[1] - lambda * hg[1], hf[2] - lambda * hg[2]], v),
  };
}

export interface Extremum {
  s: number;
  kind: 'max' | 'min';
  phi: number;
}

/**
 * Every interior point where the trail is level, φ′ = 0, found by a dense scan
 * for sign changes and bisection, and classified by the sign of φ″. The ends
 * of an open trail are where the picture stops, not where the problem does, so
 * they are never reported.
 */
export function extrema(p: Problem, samples = 2000): Extremum[] {
  const [s0, s1] = p.trail.range;
  const slope = (s: number) => trailState(p, s).slope;
  const out: Extremum[] = [];
  let prevS = s0;
  let prev = slope(s0);
  for (let i = 1; i <= samples; i++) {
    const s = s0 + ((s1 - s0) * i) / samples;
    const cur = slope(s);
    if (prev === 0 && i > 1) {
      push(prevS);
    } else if (prev * cur < 0) {
      let lo = prevS;
      let hi = s;
      let flo = prev;
      for (let k = 0; k < 60; k++) {
        const mid = 0.5 * (lo + hi);
        const fm = slope(mid);
        if (fm === 0) {
          lo = hi = mid;
          break;
        }
        if (flo * fm < 0) hi = mid;
        else {
          lo = mid;
          flo = fm;
        }
      }
      push(0.5 * (lo + hi));
    }
    prevS = s;
    prev = cur;
  }
  // On a loop, s₀ and s₁ are the same point; a level point exactly there shows
  // up as slope 0 at the start and is checked once.
  if (p.trail.closed && slope(s0) === 0) push(s0);

  function push(at: number) {
    // The loop's end is its start: a root found against s₁ is the one at s₀.
    const s = p.trail.closed && s1 - at < 1e-7 ? s0 : at;
    const st = trailState(p, s);
    if (st.curvature === 0) return;
    if (out.some((e) => Math.abs(e.s - s) < 1e-9)) return;
    out.push({ s, kind: st.curvature < 0 ? 'max' : 'min', phi: st.phi });
  }
  return out.sort((a, b) => a.s - b.s);
}

/** The highest or lowest level point, or null if the trail has none of that kind. */
export function best(list: Extremum[], kind: 'max' | 'min'): Extremum | null {
  let out: Extremum | null = null;
  for (const e of list) {
    if (e.kind !== kind) continue;
    if (!out || (kind === 'max' ? e.phi > out.phi : e.phi < out.phi)) out = e;
  }
  return out;
}
