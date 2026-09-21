/**
 * Named shapes for how the error spread varies across the predictor.
 *
 * Shared by the weighted least squares module and the 3D one. Each profile is
 * normalised so its root-mean-square σ over the sampled range equals the noise
 * slider, which means switching profile changes only the *shape* of the noise
 * and not its overall level — otherwise no comparison between two profiles is
 * a fair one.
 *
 * Which profile to reach for depends on what is being shown, and the two are
 * not the same question:
 *
 * - `funnel` and `grouped` are where **weighting** pays off most visibly. They
 *   are the textbook pictures of heteroscedasticity.
 * - `edges` and `middle` are where the **classical standard errors break**,
 *   because there the error variance lines up with leverage. `edges` makes
 *   them far too small and `middle` makes them far too large. The plain funnel
 *   barely moves them at all, which is not what the textbook picture suggests.
 *
 * `src/core/math/inference.test.ts` pins all of that down by Monte Carlo.
 */

import { clamp, linspace } from '../core/math/grid';

export type ProfileName = 'constant' | 'funnel' | 'edges' | 'middle' | 'grouped';

export interface ProfileInfo {
  name: ProfileName;
  label: string;
  /** What this shape is good for demonstrating. */
  note: string;
}

export const profiles: ProfileInfo[] = [
  { name: 'constant', label: 'constant', note: 'Homoscedastic. Every estimator agrees.' },
  {
    name: 'funnel',
    label: 'funnel (grows with x)',
    note: 'The textbook picture. Weighting helps a lot here; the classical standard errors barely notice.',
  },
  {
    name: 'edges',
    label: 'noisy at both ends',
    note: 'Noise on the high-leverage points. The classical standard errors come out far too small.',
  },
  {
    name: 'middle',
    label: 'noisy in the middle',
    note: 'Noise on the low-leverage points. The classical standard errors come out far too large.',
  },
  {
    name: 'grouped',
    label: 'two variance regimes',
    note: 'A sharp split. Weighting helps; the standard errors are largely unaffected.',
  },
];

/** Unnormalised shapes on a domain mapped to u ∈ [0, 1]. */
function shape(name: ProfileName, u: number): number {
  switch (name) {
    case 'constant':
      return 1;
    case 'funnel':
      return 0.1 + 1.9 * u;
    case 'edges': {
      // Symmetric about the centre, so the noisiest points are the two with
      // the most leverage over the slope.
      const c = 2 * u - 1;
      return 0.12 + 1.9 * c * c;
    }
    case 'middle': {
      const c = 2 * u - 1;
      return Math.abs(c) < 0.28 ? 2.4 : 0.12;
    }
    case 'grouped':
      return u < 0.5 ? 0.25 : 1.75;
  }
}

/**
 * Build σ(x) for a profile over `[lo, hi]`, scaled so that its root-mean-square
 * value across the range is exactly `sigma`.
 */
export function noiseProfile(
  name: ProfileName,
  sigma: number,
  lo: number,
  hi: number,
): (x: number) => number {
  const span = hi - lo || 1;
  // Clamped, so a point dragged outside the sampled range holds the boundary
  // spread rather than extrapolating the shape into a negative one.
  const u = (x: number) => clamp((x - lo) / span, 0, 1);

  // Root-mean-square of the raw shape, sampled finely enough that the answer
  // does not depend on where the discontinuous profiles happen to be cut.
  const grid = linspace(0, 1, 2001);
  let sumSq = 0;
  for (const g of grid) {
    const s = shape(name, g);
    sumSq += s * s;
  }
  const rms = Math.sqrt(sumSq / grid.length);
  const k = rms > 0 ? sigma / rms : 0;

  return (x) => k * shape(name, u(x));
}

export const profileOptions = profiles.map((p) => ({ value: p.name, label: p.label }));

export function profileNote(name: string): string {
  return profiles.find((p) => p.name === name)?.note ?? '';
}
