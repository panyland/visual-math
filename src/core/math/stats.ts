/** Descriptive statistics. All functions are pure and allocate nothing large. */

export function mean(xs: readonly number[]): number {
  if (xs.length === 0) return NaN;
  let s = 0;
  for (const x of xs) s += x;
  return s / xs.length;
}

/** Sample variance (divides by n - 1). Population variance divides by n. */
export function variance(xs: readonly number[], population = false): number {
  const n = xs.length;
  const d = population ? n : n - 1;
  if (d <= 0) return NaN;
  const m = mean(xs);
  let s = 0;
  for (const x of xs) s += (x - m) * (x - m);
  return s / d;
}

export function std(xs: readonly number[], population = false): number {
  return Math.sqrt(variance(xs, population));
}

export function covariance(xs: readonly number[], ys: readonly number[], population = false): number {
  const n = xs.length;
  if (n !== ys.length) throw new Error('covariance: length mismatch');
  const d = population ? n : n - 1;
  if (d <= 0) return NaN;
  const mx = mean(xs);
  const my = mean(ys);
  let s = 0;
  for (let i = 0; i < n; i++) s += (xs[i] - mx) * (ys[i] - my);
  return s / d;
}

/** Pearson correlation coefficient. */
export function correlation(xs: readonly number[], ys: readonly number[]): number {
  const sx = std(xs);
  const sy = std(ys);
  if (sx === 0 || sy === 0) return NaN;
  return covariance(xs, ys) / (sx * sy);
}

export function sum(xs: readonly number[]): number {
  let s = 0;
  for (const x of xs) s += x;
  return s;
}

export function extent(xs: readonly number[]): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const x of xs) {
    if (x < lo) lo = x;
    if (x > hi) hi = x;
  }
  return [lo, hi];
}

/** Linear-interpolated quantile, matching NumPy's default method. */
export function quantile(xs: readonly number[], q: number): number {
  if (xs.length === 0) return NaN;
  const sorted = [...xs].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (pos - lo) * (sorted[hi] - sorted[lo]);
}
