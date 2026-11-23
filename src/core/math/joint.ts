/**
 * Joint densities of two variables, their marginals and their conditionals.
 *
 * Pure functions, no DOM. A marginal is the joint integrated along one axis,
 * f_X(x) = ∫ f(x, y) dy; a conditional is one slice of the joint divided by
 * that integral, f(y | x) = f(x, y) / f_X(x). Marginals are computed in closed
 * form where one exists and otherwise by adaptive quadrature over [−TAIL, TAIL],
 * far enough out that every density here has no mass left beyond it.
 */

import { integrate } from './quadrature';
import { normalPdf } from './sampling';

/** Integration limit standing in for ±∞. */
export const TAIL = 12;

/**
 * ∫ f over [−TAIL, TAIL], in half-unit pieces. One adaptive panel across the
 * whole line samples it 1.6 apart and can step straight over a bump as narrow
 * as the ones here, accepting 0 with a small error estimate.
 */
export function integrateLine(f: (u: number) => number): number {
  let total = 0;
  for (let a = -TAIL; a < TAIL; a += 0.5) total += integrate(f, a, a + 0.5, 1e-13);
  return total;
}

/** ∫ f over [−TAIL, u], in the same pieces: the integral so far, up to u. */
export function integrateUpTo(f: (u: number) => number, u: number): number {
  const end = Math.min(u, TAIL);
  let total = 0;
  for (let a = -TAIL; a < end; a += 0.5) total += integrate(f, a, Math.min(a + 0.5, end), 1e-13);
  return total;
}

export type JointKind = 'normal' | 'mixture' | 'ring' | 'product';

export interface JointParams {
  /** Normal: standard deviations of X and Y, and their correlation. */
  sx: number;
  sy: number;
  rho: number;
  /** Mixture: distance between the two bumps along each axis. */
  sep: number;
}

export interface Joint {
  density(x: number, y: number): number;
  marginalX(x: number): number;
  marginalY(y: number): number;
}

/** The bivariate normal with means 0. */
function bivariateNormal(sx: number, sy: number, rho: number): Joint {
  const q = 1 - rho * rho;
  const c = 1 / (2 * Math.PI * sx * sy * Math.sqrt(q));
  return {
    density: (x, y) => {
      const u = x / sx;
      const v = y / sy;
      return c * Math.exp(-(u * u - 2 * rho * u * v + v * v) / (2 * q));
    },
    marginalX: (x) => normalPdf(x, 0, sx),
    marginalY: (y) => normalPdf(y, 0, sy),
  };
}

/** Bumps for the mixture: independent within each, so each is a product of normals. */
const MIX_SX = 0.9;
const MIX_SY = 0.45;

function mixture(sep: number): Joint {
  const m = sep / 2;
  return {
    density: (x, y) =>
      0.5 * normalPdf(x, -m, MIX_SX) * normalPdf(y, -m, MIX_SY) + 0.5 * normalPdf(x, m, MIX_SX) * normalPdf(y, m, MIX_SY),
    marginalX: (x) => 0.5 * normalPdf(x, -m, MIX_SX) + 0.5 * normalPdf(x, m, MIX_SX),
    marginalY: (y) => 0.5 * normalPdf(y, -m, MIX_SY) + 0.5 * normalPdf(y, m, MIX_SY),
  };
}

const RING_R = 2.2;
const RING_S = 0.35;

function ring(): Joint {
  const g = (r: number) => Math.exp(-((r - RING_R) ** 2) / (2 * RING_S * RING_S));
  // Normalise in polar coordinates: ∫∫ g(r) r dr dθ.
  const Z = 2 * Math.PI * integrateLine((r) => (r > 0 ? r * g(r) : 0));
  const density = (x: number, y: number) => g(Math.hypot(x, y)) / Z;
  return {
    density,
    marginalX: (x) => integrateLine((y) => density(x, y)),
    marginalY: (y) => integrateLine((x) => density(x, y)),
  };
}

/**
 * Gamma(2, θ) shifted to mean 0: a hard left edge at −2θ and a long right tail.
 * θ = 0.5 puts the edge, where the slope jumps, at −1: on a boundary of
 * `integrateLine`'s pieces, so no piece has a kink inside it. Its right tail
 * leaves only ~1e−10 of mass beyond TAIL.
 */
const GAMMA_THETA = 0.5;
const PRODUCT_SY = 0.8;

function skewedPdf(x: number): number {
  const u = x + 2 * GAMMA_THETA;
  return u <= 0 ? 0 : (u / (GAMMA_THETA * GAMMA_THETA)) * Math.exp(-u / GAMMA_THETA);
}

function product(): Joint {
  return {
    density: (x, y) => skewedPdf(x) * normalPdf(y, 0, PRODUCT_SY),
    marginalX: skewedPdf,
    marginalY: (y) => normalPdf(y, 0, PRODUCT_SY),
  };
}

export function makeJoint(kind: JointKind, p: JointParams): Joint {
  switch (kind) {
    case 'mixture':
      return mixture(p.sep);
    case 'ring':
      return ring();
    case 'product':
      return product();
    default:
      return bivariateNormal(p.sx, p.sy, p.rho);
  }
}

/**
 * The slice through `at` of the variable kept, as a function of the variable
 * integrated out. `out = 'y'`: u ↦ f(at, u). `out = 'x'`: u ↦ f(u, at).
 */
export function slice(j: Joint, out: 'x' | 'y', at: number): (u: number) => number {
  return out === 'y' ? (u) => j.density(at, u) : (u) => j.density(u, at);
}

/** The marginal of the variable kept: f_X when y is integrated out, f_Y when x is. */
export function keptMarginal(j: Joint, out: 'x' | 'y'): (v: number) => number {
  return out === 'y' ? (v) => j.marginalX(v) : (v) => j.marginalY(v);
}

/** The other marginal: the distribution of the integrated-out variable on its own. */
export function otherMarginal(j: Joint, out: 'x' | 'y'): (u: number) => number {
  return out === 'y' ? (u) => j.marginalY(u) : (u) => j.marginalX(u);
}

export interface ConditionalSummary {
  /** The area under the slice: the kept marginal at `at`. */
  mass: number;
  mean: number;
  sd: number;
}

/**
 * The conditional distribution of the integrated-out variable given the kept
 * one equals `at`: its normalising mass, mean and standard deviation. Null
 * where the slice has (numerically) no mass, since dividing by it means nothing.
 */
export function conditional(j: Joint, out: 'x' | 'y', at: number): ConditionalSummary | null {
  const f = slice(j, out, at);
  const mass = keptMarginal(j, out)(at);
  if (!(mass > 1e-9)) return null;
  const mean = integrateLine((u) => u * f(u)) / mass;
  const second = integrateLine((u) => (u - mean) ** 2 * f(u)) / mass;
  return { mass, mean, sd: Math.sqrt(Math.max(0, second)) };
}
