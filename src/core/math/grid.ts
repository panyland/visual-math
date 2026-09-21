/** Sampling helpers shared by every visualization that draws a curve or surface. */

/** `n` equally spaced values from `lo` to `hi`, both endpoints included. */
export function linspace(lo: number, hi: number, n: number): number[] {
  if (n <= 0) return [];
  if (n === 1) return [lo];
  const out = new Array<number>(n);
  const step = (hi - lo) / (n - 1);
  for (let i = 0; i < n; i++) out[i] = lo + step * i;
  // Guard against floating point drift on the last sample.
  out[n - 1] = hi;
  return out;
}

/** Values from `lo` up to but excluding `hi`, spaced by `step`. */
export function arange(lo: number, hi: number, step: number): number[] {
  const out: number[] = [];
  for (let x = lo; x < hi - 1e-12; x += step) out.push(x);
  return out;
}

/** Sample `f` over `[lo, hi]` at `n` points, returning parallel arrays. */
export function sampleFunction(
  f: (x: number) => number,
  lo: number,
  hi: number,
  n: number,
): { xs: number[]; ys: number[] } {
  const xs = linspace(lo, hi, n);
  return { xs, ys: xs.map(f) };
}

/**
 * Evaluate `f(x, y)` on a regular grid.
 * `z` is row-major with row `j` holding the values at `ys[j]`.
 */
export function evalOnGrid(
  f: (x: number, y: number) => number,
  xDomain: [number, number],
  yDomain: [number, number],
  nx: number,
  ny: number,
): { xs: number[]; ys: number[]; z: number[][] } {
  const xs = linspace(xDomain[0], xDomain[1], nx);
  const ys = linspace(yDomain[0], yDomain[1], ny);
  const z = ys.map((y) => xs.map((x) => f(x, y)));
  return { xs, ys, z };
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
