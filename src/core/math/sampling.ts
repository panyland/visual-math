/**
 * Populations, the statistics computed from a sample, and what their spread
 * should be.
 *
 * One sample gives one number. That number is a random variable, and the only
 * way to see its distribution is to draw the sample again — which is what this
 * file supports: `replicate(pop, n, stat, seed, k)` is the k-th independent
 * repetition of the whole experiment, depending on nothing but its arguments.
 * Replicate k is drawn from a stream seeded by (seed, k) rather than by
 * continuing one stream, so a pile of estimates can be extended one at a time
 * and is identical to the pile built in one go. The view relies on that;
 * `sampling.test.ts` checks it.
 *
 * Every population here is standardised to mean 0 and standard deviation 1
 * where those exist, so switching population changes the *shape* a sample
 * comes from and nothing else: the sampling distribution of the mean has
 * spread 1/√n in all of them, and the reader watches the central limit theorem
 * pull four different shapes to the same normal curve.
 *
 * The Cauchy is the exception that earns its place: it has no mean and no
 * standard deviation, its sample mean is no better than a single draw however
 * large n is, and the theorem does not apply to it. Its median behaves
 * perfectly well, which is the cleanest way to show that the CLT is a claim
 * about sums and not about estimates in general.
 */

import { makeRng, type Rng } from './random';
import { mean as meanOf, quantile, std } from './stats';

const SQRT3 = Math.sqrt(3);
const INV_SQRT_2PI = 1 / Math.sqrt(2 * Math.PI);

/** Density of N(mu, sigma) at x. */
export function normalPdf(x: number, mu = 0, sigma = 1): number {
  const z = (x - mu) / sigma;
  return (INV_SQRT_2PI / sigma) * Math.exp(-0.5 * z * z);
}

/** The two components of the bimodal population: ±BIMODAL_MU with spread BIMODAL_SD. */
const BIMODAL_MU = 0.9;
const BIMODAL_SD = Math.sqrt(1 - BIMODAL_MU * BIMODAL_MU);

export interface Population {
  id: string;
  label: string;
  /** Density at x, for the drawn curve and for the median's standard error. */
  pdf(x: number): number;
  /** One draw. */
  sample(rng: Rng): number;
  /** True mean, or undefined where it does not exist. */
  mean: number | undefined;
  /** True standard deviation, or undefined where it does not exist. */
  sd: number | undefined;
  /** True median. Every population here has one, the Cauchy included. */
  median: number;
  /** μ₄/σ⁴, needed for the standard error of a sample standard deviation. */
  kurtosis: number | undefined;
  /** A sensible x window: wide enough to show the shape, tight enough to fill it. */
  view: [number, number];
  /** One line saying what this shape is and why it is here. */
  note: string;
}

export const POPULATIONS: Population[] = [
  {
    id: 'normal',
    label: 'normal',
    pdf: (x) => normalPdf(x),
    sample: (rng) => rng.normal(),
    mean: 0,
    sd: 1,
    median: 0,
    kurtosis: 3,
    view: [-4, 4],
    note: 'The bell. The mean of a sample from it is exactly normal for every n, so here the central limit theorem has nothing left to do.',
  },
  {
    id: 'uniform',
    label: 'uniform',
    // Half-width √3 makes the variance 1, so it is as wide as the normal.
    pdf: (x) => (Math.abs(x) <= SQRT3 ? 1 / (2 * SQRT3) : 0),
    sample: (rng) => rng.uniform(-SQRT3, SQRT3),
    mean: 0,
    sd: 1,
    median: 0,
    kurtosis: 1.8,
    view: [-2.4, 2.4],
    note: 'A flat block with hard edges: nothing about a single draw is bell-shaped. The mean of a handful of them already is.',
  },
  {
    id: 'exponential',
    label: 'exponential (skewed)',
    // Exp(1) shifted to mean 0, so it shares the axis with the others.
    pdf: (x) => (x >= -1 ? Math.exp(-(x + 1)) : 0),
    sample: (rng) => -Math.log(Math.max(rng.next(), Number.MIN_VALUE)) - 1,
    mean: 0,
    sd: 1,
    median: Math.LN2 - 1,
    kurtosis: 9,
    view: [-1.4, 5],
    note: 'Strongly right-skewed: a hard edge on the left, a long tail on the right. The skew survives into the sampling distribution at small n and fades as n grows.',
  },
  {
    id: 'bimodal',
    label: 'bimodal',
    pdf: (x) => 0.5 * normalPdf(x, -BIMODAL_MU, BIMODAL_SD) + 0.5 * normalPdf(x, BIMODAL_MU, BIMODAL_SD),
    sample: (rng) => rng.normal(rng.next() < 0.5 ? -BIMODAL_MU : BIMODAL_MU, BIMODAL_SD),
    mean: 0,
    sd: 1,
    median: 0,
    // μ₄ = a⁴ + 6a²s² + 3s⁴ for an even mixture of N(±a, s).
    kurtosis: BIMODAL_MU ** 4 + 6 * BIMODAL_MU ** 2 * BIMODAL_SD ** 2 + 3 * BIMODAL_SD ** 4,
    view: [-3.2, 3.2],
    note: 'Two humps with a valley between them, where a single draw rarely lands. The mean of a sample lands there constantly: the sampling distribution peaks exactly where the population dips.',
  },
  {
    id: 'cauchy',
    label: 'Cauchy (heavy tails)',
    pdf: (x) => 1 / (Math.PI * (1 + x * x)),
    sample: (rng) => Math.tan(Math.PI * (rng.next() - 0.5)),
    mean: undefined,
    sd: undefined,
    median: 0,
    kurtosis: undefined,
    view: [-8, 8],
    note: 'Tails so heavy that the mean and the standard deviation do not exist. The average of a million draws is distributed exactly like one draw, so the central limit theorem does not apply — but the median is perfectly well behaved.',
  },
];

export function populationById(id: string): Population {
  return POPULATIONS.find((p) => p.id === id) ?? POPULATIONS[0];
}

export interface Statistic {
  id: string;
  label: string;
  /** How it is written in the formula line. */
  symbol: string;
  compute(sample: readonly number[]): number;
  /** The number the statistic is estimating, where the population has one. */
  trueValue(pop: Population): number | undefined;
  /** The spread the sampling distribution should have, where theory gives one. */
  se(pop: Population, n: number): number | undefined;
  /** Whether the sampling distribution goes normal as n grows. */
  clt(pop: Population): boolean;
  /**
   * True when `se` is a large-n approximation rather than exact at every n.
   *
   * It matters on screen: the sample mean's σ/√n is exact for any n, but the
   * median's 1/(2f(m)√n) is only approached, and slowly when the population is
   * thin at its median — the bimodal needs a few hundred draws before the
   * predicted curve fits the pile. The view says so rather than letting the
   * reader think the picture is broken.
   */
  asymptotic: boolean;
  note: string;
}

export const STATISTICS: Statistic[] = [
  {
    id: 'mean',
    label: 'mean  x̄',
    symbol: 'x̄',
    compute: (xs) => meanOf(xs),
    trueValue: (pop) => pop.mean,
    se: (pop, n) => (pop.sd === undefined ? undefined : pop.sd / Math.sqrt(n)),
    clt: (pop) => pop.sd !== undefined,
    asymptotic: false,
    note: 'The sample mean. Its spread is σ/√n: to halve it, take four times as much data.',
  },
  {
    id: 'median',
    label: 'median',
    symbol: 'm̂',
    compute: (xs) => quantile(xs, 0.5),
    trueValue: (pop) => pop.median,
    // 1/(2 f(m) √n): the denser the population is at its median, the more tightly
    // the sample median is pinned there.
    se: (pop, n) => {
      const f = pop.pdf(pop.median);
      return f > 0 ? 1 / (2 * f * Math.sqrt(n)) : undefined;
    },
    clt: () => true,
    asymptotic: true,
    note: 'The middle value of the sample. It goes normal even for the Cauchy, where the mean never settles at all.',
  },
  {
    id: 'sd',
    label: 'standard deviation  s',
    symbol: 's',
    compute: (xs) => std(xs),
    trueValue: (pop) => pop.sd,
    // Var(s) ≈ σ²(κ − 1)/(4n): a heavy tail makes s itself unstable.
    se: (pop, n) =>
      pop.sd === undefined || pop.kurtosis === undefined
        ? undefined
        : pop.sd * Math.sqrt((pop.kurtosis - 1) / (4 * n)),
    clt: (pop) => pop.kurtosis !== undefined,
    asymptotic: true,
    note: 'The spread of the sample. It is an estimate like any other, with a sampling distribution of its own — and it needs the fourth moment to exist, not just the second.',
  },
  {
    id: 'max',
    label: 'maximum',
    symbol: 'max',
    compute: (xs) => {
      let m = -Infinity;
      for (const x of xs) if (x > m) m = x;
      return m;
    },
    trueValue: () => undefined,
    se: () => undefined,
    clt: () => false,
    asymptotic: false,
    note: 'The largest value in the sample. It is not an average of anything, so no amount of data makes it normal: it stays skewed and drifts right as n grows. The central limit theorem is a claim about sums, not about estimates in general.',
  },
];

export function statisticById(id: string): Statistic {
  return STATISTICS.find((s) => s.id === id) ?? STATISTICS[0];
}

/**
 * The seed of replicate k.
 *
 * Mixing both arguments matters: seeding with `seed + k` would make one run's
 * samples overlap the next run's, and two piles would be visibly related.
 */
function replicateSeed(seed: number, k: number): number {
  return (Math.imul(k + 1, 0x9e3779b1) ^ Math.imul(seed + 1, 0x85ebca6b)) >>> 0;
}

/** The k-th sample of size n: n independent draws from the population. */
export function drawSample(pop: Population, n: number, seed: number, k: number): number[] {
  const rng = makeRng(replicateSeed(seed, k));
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) out[i] = pop.sample(rng);
  return out;
}

export interface Replicate {
  /** The estimate this sample produced. */
  value: number;
  /** A 95% confidence interval from this sample alone, or NaN where there is none. */
  lo: number;
  hi: number;
}

/**
 * One repetition of the whole experiment: draw a sample, compute the estimate,
 * and — for the mean — the interval that sample alone claims for the truth.
 *
 * The interval uses the sample's own s, not the population's σ. That is the
 * honest version and the reason some intervals miss: a sample that happens to
 * come out tight reports a small s, and its interval is too short.
 */
export function replicate(pop: Population, n: number, stat: Statistic, seed: number, k: number): Replicate {
  const sample = drawSample(pop, n, seed, k);
  const value = stat.compute(sample);
  if (stat.id !== 'mean' || n < 2) return { value, lo: NaN, hi: NaN };
  const half = studentQuantile(0.975, n - 1) * (std(sample) / Math.sqrt(n));
  return { value, lo: value - half, hi: value + half };
}

/** log Γ(x), Lanczos approximation with the standard g = 7, n = 9 coefficients. */
function logGamma(x: number): number {
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  const z = x - 1;
  let a = c[0];
  const t = z + 7.5;
  for (let i = 1; i < 9; i++) a += c[i] / (z + i);
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Continued fraction for the incomplete beta function, by Lentz's method. */
function betaContinuedFraction(x: number, a: number, b: number): number {
  const TINY = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < 3e-15) break;
  }
  return h;
}

/** Regularised incomplete beta I_x(a, b). */
export function incompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x),
  );
  return x < (a + 1) / (a + b + 2)
    ? (front * betaContinuedFraction(x, a, b)) / a
    : 1 - (front * betaContinuedFraction(1 - x, b, a)) / b;
}

/** P(T ≤ t) for Student's t with `df` degrees of freedom. */
export function studentCdf(t: number, df: number): number {
  const p = 0.5 * incompleteBeta(df / (df + t * t), df / 2, 0.5);
  return t > 0 ? 1 - p : p;
}

/**
 * The t value with probability `p` below it.
 *
 * Bisection rather than Newton: the derivative buys little here, the bracket is
 * known, and the handful of calls a frame makes cost nothing.
 */
export function studentQuantile(p: number, df: number): number {
  if (df <= 0) return NaN;
  let lo = -400;
  let hi = 400;
  for (let i = 0; i < 120; i++) {
    const mid = 0.5 * (lo + hi);
    if (studentCdf(mid, df) < p) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}
