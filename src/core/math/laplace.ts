/**
 * The Laplace transform of a causal signal, X(s) = ∫₀^∞ x(t)·e^(−st) dt, for
 * signals built from exponential modes and a rectangular pulse.
 *
 * Pure functions over plain numbers, no DOM. Complex numbers are [re, im].
 *
 * Every signal here has a closed-form transform, so X(s) is exact rather than
 * integrated: the running integral the view draws is computed separately, by
 * the trapezoid rule over samples, and the two are checked against each other.
 */

export type C = [number, number];

const add = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]];
const sub = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]];
const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const scale = (a: C, k: number): C => [a[0] * k, a[1] * k];
function div(a: C, b: C): C {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
}
const cexp = (a: C): C => {
  const m = Math.exp(a[0]);
  return [m * Math.cos(a[1]), m * Math.sin(a[1])];
};

/**
 * One exponential mode, x(t) = c·e^(σ₀t)·cos(ω₀t) or c·e^(σ₀t)·sin(ω₀t) for
 * t ≥ 0. σ₀ < 0 decays, σ₀ > 0 grows; ω₀ is in radians per second.
 */
export interface Mode {
  c: number;
  sigma0: number;
  omega0: number;
  kind: 'cos' | 'sin';
}

/** A causal signal: a sum of modes, plus optionally a pulse of height 1 on [0, width). */
export interface CausalSignal {
  modes: Mode[];
  pulseWidth?: number;
}

/** A sine with ω₀ = 0, or any mode with c = 0, is the zero signal. */
const isLive = (m: Mode) => m.c !== 0 && !(m.kind === 'sin' && m.omega0 === 0);

export function evalSignal(sig: CausalSignal, t: number): number {
  if (t < 0) return 0;
  let v = 0;
  for (const m of sig.modes) {
    const e = m.c * Math.exp(m.sigma0 * t);
    v += m.kind === 'cos' ? e * Math.cos(m.omega0 * t) : e * Math.sin(m.omega0 * t);
  }
  if (sig.pulseWidth !== undefined && t < sig.pulseWidth) v += 1;
  return v;
}

/**
 * The closed form of X(s):
 *
 *   e^(σ₀t)cos(ω₀t)  →  (s − σ₀) / ((s − σ₀)² + ω₀²)
 *   e^(σ₀t)sin(ω₀t)  →  ω₀ / ((s − σ₀)² + ω₀²)
 *   1 on [0, w)      →  (1 − e^(−ws)) / s,  which is w at s = 0
 *
 * The formula is defined on the whole plane except the poles. It equals the
 * integral only inside the region of convergence, Re s > `rocAbscissa`;
 * outside it is the formula continued, and the integral itself diverges.
 */
export function transform(sig: CausalSignal, s: C): C {
  let X: C = [0, 0];
  for (const m of sig.modes) {
    if (!isLive(m)) continue;
    const u = sub(s, [m.sigma0, 0]);
    const den = add(mul(u, u), [m.omega0 * m.omega0, 0]);
    const num: C = m.kind === 'cos' ? u : [m.omega0, 0];
    X = add(X, scale(div(num, den), m.c));
  }
  if (sig.pulseWidth !== undefined) {
    const w = sig.pulseWidth;
    if (Math.hypot(s[0], s[1]) * w < 1e-6) {
      // (1 − e^(−ws))/s = w − w²s/2 + …: the removable point at the origin.
      X = add(X, sub([w, 0], scale(s, (w * w) / 2)));
    } else {
      X = add(X, div(sub([1, 0], cexp(scale(s, -w))), s));
    }
  }
  return X;
}

/**
 * The left edge of the region of convergence: the integral converges exactly
 * when Re s is greater than this. It is the largest σ₀ among the modes,
 * because the slowest-decaying (or fastest-growing) mode is the last one the
 * probe's e^(−σt) has to beat. A pulse lasts a finite time and converges
 * everywhere, so a pulse alone gives −∞.
 */
export function rocAbscissa(sig: CausalSignal): number {
  let edge = -Infinity;
  for (const m of sig.modes) if (isLive(m)) edge = Math.max(edge, m.sigma0);
  return edge;
}

/**
 * Where X(s) is infinite: σ₀ ± jω₀ for each mode, the point at which the probe
 * e^(−st) exactly undoes that mode. A mode with ω₀ = 0 has one pole, at σ₀.
 */
export function poles(sig: CausalSignal): C[] {
  const out: C[] = [];
  for (const m of sig.modes) {
    if (!isLive(m)) continue;
    if (m.omega0 === 0) out.push([m.sigma0, 0]);
    else out.push([m.sigma0, m.omega0], [m.sigma0, -m.omega0]);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Zeros
// ---------------------------------------------------------------------------

/** Real polynomial, lowest power first. */
type Poly = number[];

function polyMul(a: Poly, b: Poly): Poly {
  const out = new Array(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) out[i + j] += a[i] * b[j];
  return out;
}
function polyAdd(a: Poly, b: Poly): Poly {
  const out = new Array(Math.max(a.length, b.length)).fill(0);
  for (let i = 0; i < a.length; i++) out[i] += a[i];
  for (let i = 0; i < b.length; i++) out[i] += b[i];
  return out;
}

/** Every complex root of a real polynomial (lowest power first), by Durand–Kerner. */
export function polyRoots(p: Poly): C[] {
  const q = p.slice();
  while (q.length > 1 && Math.abs(q[q.length - 1]) < 1e-14) q.pop();
  const n = q.length - 1;
  if (n < 1) return [];
  const lead = q[n];
  const monic = q.map((v) => v / lead);
  const evalAt = (z: C): C => {
    let acc: C = [1, 0];
    for (let i = n - 1; i >= 0; i--) acc = add(mul(acc, z), [monic[i], 0]);
    return acc;
  };
  const r = Math.max(1, ...monic.slice(0, n).map(Math.abs)) + 1;
  let z: C[] = Array.from({ length: n }, (_, k) => scale(cexp([0, (2 * Math.PI * k) / n + 0.4]), r));
  for (let iter = 0; iter < 500; iter++) {
    let moved = 0;
    z = z.map((zi, i) => {
      let den: C = [1, 0];
      for (let j = 0; j < n; j++) if (j !== i) den = mul(den, sub(zi, z[j]));
      const step = div(evalAt(zi), den);
      moved = Math.max(moved, Math.hypot(step[0], step[1]));
      return sub(zi, step);
    });
    if (moved < 1e-14) break;
  }
  return z.map(([re, im]) => [re, Math.abs(im) < 1e-9 ? 0 : im]);
}

/**
 * Where X(s) is zero. For modes alone X is a ratio of polynomials and these
 * are the roots of its numerator over the common denominator, less any that a
 * pole cancels. For a pulse alone they are s = 2πjk/w, k ≠ 0, up to
 * |ω| = `omegaMax`: where e^(−ws) comes back round to 1. A pulse mixed with
 * modes has no closed form for its zeros, and none are returned.
 */
export function zeros(sig: CausalSignal, omegaMax = 100): C[] {
  const active = sig.modes.filter(isLive);
  if (sig.pulseWidth !== undefined) {
    if (active.length) return [];
    const out: C[] = [];
    const step = (2 * Math.PI) / sig.pulseWidth;
    for (let k = 1; k * step <= omegaMax; k++) out.push([0, k * step], [0, -k * step]);
    return out;
  }
  const dens: Poly[] = active.map((m) =>
    m.omega0 === 0 ? [-m.sigma0, 1] : [m.sigma0 * m.sigma0 + m.omega0 * m.omega0, -2 * m.sigma0, 1],
  );
  const nums: Poly[] = active.map((m) => {
    if (m.omega0 === 0) return [m.c];
    return m.kind === 'cos' ? [-m.c * m.sigma0, m.c] : [m.c * m.omega0];
  });
  let N: Poly = [0];
  for (let i = 0; i < active.length; i++) {
    let term = nums[i];
    for (let j = 0; j < active.length; j++) if (j !== i) term = polyMul(term, dens[j]);
    N = polyAdd(N, term);
  }
  const ps = poles(sig);
  return polyRoots(N).filter((z) => !ps.some((p) => Math.hypot(p[0] - z[0], p[1] - z[1]) < 1e-7));
}

// ---------------------------------------------------------------------------
// The integral, run up to t
// ---------------------------------------------------------------------------

/**
 * Samples x(i·T/n), i = 0..n, for `runningTransform`. Past t = 0 each sample
 * is the mean of the two one-sided limits, so a jump that lands on the grid
 * (the end of a pulse) counts half on each side and the trapezoid rule stays
 * second-order instead of losing a whole step's worth of area there.
 */
export function sampleCausal(sig: CausalSignal, T: number, n: number): Float64Array {
  const out = new Float64Array(n + 1);
  const eps = 1e-9 * T;
  out[0] = evalSignal(sig, 0);
  for (let i = 1; i <= n; i++) {
    const t = (i * T) / n;
    out[i] = 0.5 * (evalSignal(sig, t - eps) + evalSignal(sig, t + eps));
  }
  return out;
}

export interface RunningTransform {
  /** ∫₀^t x(τ)e^(−στ)cos(ωτ) dτ at each sample time: the real part so far. */
  re: Float64Array;
  /** −∫₀^t x(τ)e^(−στ)sin(ωτ) dτ: the imaginary part so far. */
  im: Float64Array;
}

/**
 * The Laplace integral taken only up to each sample time, by the cumulative
 * trapezoid rule over samples x(i·T/n), i = 0..n. Inside the region of
 * convergence it settles towards X(s) as t grows; outside it runs away.
 */
export function runningTransform(xs: ArrayLike<number>, T: number, s: C): RunningTransform {
  const n = xs.length - 1;
  const dt = T / n;
  const re = new Float64Array(n + 1);
  const im = new Float64Array(n + 1);
  let pr = xs[0];
  let pi = 0;
  for (let i = 1; i <= n; i++) {
    const t = i * dt;
    const e = Math.exp(-s[0] * t);
    const cr = xs[i] * e * Math.cos(s[1] * t);
    const ci = -xs[i] * e * Math.sin(s[1] * t);
    re[i] = re[i - 1] + 0.5 * dt * (pr + cr);
    im[i] = im[i - 1] + 0.5 * dt * (pi + ci);
    pr = cr;
    pi = ci;
  }
  return { re, im };
}

/**
 * X(s) written as a sum of its closed-form terms, signs folded in:
 * "1/(s + 1.50) + (s + 0.25)/((s + 0.25)² + 25.00)".
 */
export function transformText(sig: CausalSignal, d = 2): string {
  const shift = (v: number) => {
    if (Math.abs(v) < 0.5 * 10 ** -d) return 's';
    return v > 0 ? `s − ${v.toFixed(d)}` : `s + ${(-v).toFixed(d)}`;
  };
  const parts: string[] = [];
  for (const m of sig.modes) {
    if (!isLive(m)) continue;
    const u = shift(m.sigma0);
    const coef = m.c === 1 ? '' : `${m.c}·`;
    if (m.omega0 === 0) {
      parts.push(u === 's' ? `${coef}1/s` : `${coef}1/(${u})`);
    } else {
      const w2 = (m.omega0 * m.omega0).toFixed(d);
      const sq = u === 's' ? 's²' : `(${u})²`;
      const num = m.kind === 'cos' ? (u === 's' ? 's' : `(${u})`) : m.omega0.toFixed(d);
      parts.push(`${coef}${num}/(${sq} + ${w2})`);
    }
  }
  if (sig.pulseWidth !== undefined) {
    const w = sig.pulseWidth;
    parts.push(`(1 − e^(−${w === 1 ? '' : w}s))/s`);
  }
  return parts.join(' + ') || '0';
}
