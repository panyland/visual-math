/**
 * The pile: estimates dropped into bins and stacked, one dot per replicate.
 *
 * A bar chart would hide the thing the module is about. Every dot here is one
 * repetition of the whole experiment — one sample drawn, one number computed —
 * so the distribution is visibly *made of* samples rather than drawn as a
 * shape. Nothing switches mode as the pile grows: the dots keep their pixel
 * size while the count axis rises under them, so a column that is a row of
 * beads at fifty replicates is a solid bar at five thousand, and the reader is
 * never shown a different kind of picture for the same thing.
 *
 * Counts, not density, are on the y axis, so the normal curve theory predicts
 * has to be scaled to match: `normalOverlay` multiplies the density by
 * (replicates × bin width), which is the number of dots a bin should hold.
 */

import { normalPdf } from '../../core/math/sampling';
import { quantile } from '../../core/math/stats';

export interface Pile {
  /** Left edge of bin 0. */
  lo: number;
  /** Bin width in data units. */
  width: number;
  /** How many estimates landed in each bin. */
  counts: number[];
  /** Tallest column, for the y axis. */
  maxCount: number;
  /** Estimates outside the drawn range, counted but not drawn. */
  offScale: number;
}

/** Centre of bin i. */
export function binCentre(pile: Pile, i: number): number {
  return pile.lo + (i + 0.5) * pile.width;
}

/** Which bin a value falls in, or -1 when it is off the drawn range. */
export function binOf(pile: Pile, value: number): number {
  if (!Number.isFinite(value)) return -1;
  const i = Math.floor((value - pile.lo) / pile.width);
  return i >= 0 && i < pile.counts.length ? i : -1;
}

export function buildPile(values: readonly number[], domain: [number, number], bins: number): Pile {
  const [lo, hi] = domain;
  const width = (hi - lo) / bins;
  const pile: Pile = { lo, width, counts: new Array<number>(bins).fill(0), maxCount: 0, offScale: 0 };
  for (const v of values) {
    const i = binOf(pile, v);
    if (i < 0) pile.offScale++;
    else pile.counts[i]++;
  }
  for (const c of pile.counts) if (c > pile.maxCount) pile.maxCount = c;
  return pile;
}

/**
 * Where each dot sits: its bin's centre, stacked in the order the replicates
 * arrived, so a dot never moves once it has landed.
 *
 * Off-scale values are dropped rather than pushed against the edge: piling
 * them onto the last bin would draw a spike that is not there, and the Cauchy —
 * where they are common — would grow two horns it does not have.
 */
export function dotPositions(values: readonly number[], pile: Pile): { xs: number[]; ys: number[] } {
  const filled = new Array<number>(pile.counts.length).fill(0);
  const xs: number[] = [];
  const ys: number[] = [];
  for (const v of values) {
    const i = binOf(pile, v);
    if (i < 0) continue;
    xs.push(binCentre(pile, i));
    ys.push(filled[i] + 0.5);
    filled[i]++;
  }
  return { xs, ys };
}

/**
 * The normal curve theory predicts for the estimate, scaled to the count axis.
 *
 * `total` is every replicate including the off-scale ones: the curve is what
 * the whole run should look like, and quietly renormalising it to the dots
 * that happen to be on screen would hide exactly the disagreement worth seeing.
 */
export function normalOverlay(
  mu: number,
  se: number,
  domain: [number, number],
  total: number,
  binWidth: number,
  samples = 240,
): { xs: number[]; ys: number[] } {
  const xs: number[] = [];
  const ys: number[] = [];
  const [lo, hi] = domain;
  for (let i = 0; i <= samples; i++) {
    const x = lo + ((hi - lo) * i) / samples;
    xs.push(x);
    ys.push(normalPdf(x, mu, se) * total * binWidth);
  }
  return { xs, ys };
}

/**
 * A window that fits the pile rather than the population.
 *
 * Quantiles rather than the extremes: one Cauchy estimate in the thousands
 * would otherwise squash every other dot into a single column.
 */
export function pileWindow(values: readonly number[], fallback: [number, number]): [number, number] {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length < 12) return fallback;
  const lo = quantile(finite, 0.005);
  const hi = quantile(finite, 0.995);
  const span = hi - lo;
  if (!(span > 0)) {
    const pad = Math.max(Math.abs(lo) * 0.05, 1e-6);
    return [lo - pad, hi + pad];
  }
  return [lo - 0.08 * span, hi + 0.08 * span];
}

/** Spread of the estimates actually seen, to set beside the spread theory predicted. */
export function observedSpread(values: readonly number[]): { sd: number; iqr: number } {
  if (values.length < 2) return { sd: NaN, iqr: NaN };
  let sum = 0;
  for (const v of values) sum += v;
  const m = sum / values.length;
  let ss = 0;
  for (const v of values) ss += (v - m) * (v - m);
  return {
    sd: Math.sqrt(ss / (values.length - 1)),
    iqr: quantile(values, 0.75) - quantile(values, 0.25),
  };
}
