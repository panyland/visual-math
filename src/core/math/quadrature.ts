/**
 * Numerical integration.
 *
 * Adaptive Gauss–Kronrod on an interval, and a nested form for regions whose
 * inner limits depend on the outer variable. This is the "exact" that Riemann
 * sums are measured against, so it must not be a Riemann sum itself: an error
 * column that compared a method with a finer copy of the same method would
 * show convergence to the wrong answer just as happily as to the right one.
 *
 * The 15-point Kronrod rule integrates polynomials up to degree 22 exactly on
 * each panel, and the 7-point Gauss rule embedded in it shares seven of those
 * nodes. Their difference is a cheap, deliberately pessimistic estimate of the
 * Gauss error, so a panel is split in two until that estimate falls under its
 * share of the tolerance. The Kronrod value, far more accurate than the
 * estimate, is what gets kept.
 */

/** Kronrod nodes on [0, 1], descending; odd indices are the Gauss nodes. */
const XGK = [
  0.991455371120812639206854697526329, 0.949107912342758524526189684047851,
  0.864864423359769072789712788640926, 0.741531185599394439863864773280788,
  0.586087235467691130294144845693013, 0.405845151377397166906606412076961,
  0.207784955007898467600689403773245, 0,
];

const WGK = [
  0.02293532201052922496373200805897, 0.063092092629978553290700663189204,
  0.104790010322250183839876322541518, 0.140653259715525918745189590510238,
  0.16900472663926790282658342659855, 0.190350578064785409913256402421014,
  0.204432940075298892414161999234649, 0.209482141084727828012999174891714,
];

/** Gauss weights for XGK[1], XGK[3], XGK[5] and the centre, XGK[7]. */
const WG = [
  0.129484966168869693270611432679082, 0.27970539148927666790146777142378,
  0.381830050505118944950369775488975, 0.417959183673469387755102040816327,
];

/** Bisections allowed below the starting panel before a panel is accepted as it is. */
const MAX_DEPTH = 48;

interface Panel {
  value: number;
  error: number;
}

function gaussKronrod15(f: (x: number) => number, a: number, b: number): Panel {
  const centre = 0.5 * (a + b);
  const half = 0.5 * (b - a);
  const fc = f(centre);
  let kronrod = WGK[7] * fc;
  let gauss = WG[3] * fc;
  for (let i = 0; i < 7; i++) {
    const dx = half * XGK[i];
    const pair = f(centre - dx) + f(centre + dx);
    kronrod += WGK[i] * pair;
    if (i % 2 === 1) gauss += WG[(i - 1) / 2] * pair;
  }
  return { value: kronrod * half, error: Math.abs((kronrod - gauss) * half) };
}

/**
 * ∫ₐᵇ f(x) dx to within an absolute tolerance.
 *
 * The tolerance is shared out in proportion to panel width, so a region that
 * needs many panels cannot spend the whole budget on one of them. Reversed
 * limits give the negated integral, as the notation promises.
 */
export function integrate(f: (x: number) => number, a: number, b: number, tolerance = 1e-11): number {
  if (a === b) return 0;
  if (b < a) return -integrate(f, b, a, tolerance);

  const width = b - a;
  let total = 0;
  const stack: [number, number, number][] = [[a, b, 0]];
  while (stack.length > 0) {
    const [lo, hi, depth] = stack.pop()!;
    const panel = gaussKronrod15(f, lo, hi);
    const allowed = tolerance * ((hi - lo) / width);
    if (panel.error <= allowed || depth >= MAX_DEPTH || !Number.isFinite(panel.value)) {
      total += panel.value;
    } else {
      const mid = 0.5 * (lo + hi);
      stack.push([lo, mid, depth + 1], [mid, hi, depth + 1]);
    }
  }
  return total;
}

/**
 * ∫ₓ₀ˣ¹ ∫_{lo(x)}^{hi(x)} f(x, y) dy dx.
 *
 * Nested one-dimensional integration, which handles any region bounded above
 * and below by functions of x. A region with a better natural description —
 * a disc in polar coordinates — should be written in those coordinates instead,
 * rather than pushed through here with square-root limits whose infinite slope
 * at the ends makes the outer integral work much harder than it needs to.
 */
export function integrate2(
  f: (x: number, y: number) => number,
  x0: number,
  x1: number,
  lo: (x: number) => number,
  hi: (x: number) => number,
  tolerance = 1e-10,
): number {
  return integrate((x) => integrate((y) => f(x, y), lo(x), hi(x), tolerance), x0, x1, tolerance);
}
