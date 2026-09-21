/**
 * Seeded pseudo-random numbers.
 *
 * Determinism matters here: a visualization that reshuffles its data on every
 * React re-render is unusable, and reproducible noise makes a demonstration
 * repeatable.
 */

export interface Rng {
  /** Uniform on [0, 1). */
  next(): number;
  /** Uniform on [lo, hi). */
  uniform(lo: number, hi: number): number;
  /** Standard normal via the Box-Muller transform. */
  normal(mean?: number, std?: number): number;
}

/** mulberry32 — small, fast, good enough for visual noise. */
export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    uniform: (lo, hi) => lo + (hi - lo) * next(),
    normal: (mu = 0, sigma = 1) => {
      // Guard against log(0).
      const u1 = Math.max(next(), Number.MIN_VALUE);
      const u2 = next();
      return mu + sigma * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    },
  };
}

/**
 * Sample `f` at `n` points spread over `[lo, hi]`, with gaussian noise whose
 * spread may itself vary with `x`.
 *
 * The per-point `sigmas` are returned rather than left to be recomputed by the
 * caller: the oracle weighting and the plotted noise band both need them, and
 * deriving them twice invites the two copies to drift apart.
 */
export function sampleWithNoiseProfile(
  f: (x: number) => number,
  n: number,
  lo: number,
  hi: number,
  sigma: (x: number) => number,
  seed: number,
): { xs: number[]; ys: number[]; sigmas: number[] } {
  const rng = makeRng(seed);
  const xs: number[] = [];
  const ys: number[] = [];
  const sigmas: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? (lo + hi) / 2 : lo + ((hi - lo) * i) / (n - 1);
    const s = Math.max(0, sigma(x));
    xs.push(x);
    sigmas.push(s);
    ys.push(f(x) + (s > 0 ? rng.normal(0, s) : 0));
  }
  return { xs, ys, sigmas };
}

/** Sample `f` at `n` points spread over `[lo, hi]` with constant gaussian noise. */
export function sampleWithNoise(
  f: (x: number) => number,
  n: number,
  lo: number,
  hi: number,
  noise: number,
  seed: number,
): { xs: number[]; ys: number[] } {
  const { xs, ys } = sampleWithNoiseProfile(f, n, lo, hi, () => noise, seed);
  return { xs, ys };
}
