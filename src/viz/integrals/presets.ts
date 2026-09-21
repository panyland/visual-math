/**
 * The functions the integrals module integrates, and its fields, which now
 * live in `../calculus/fields.ts` and are re-exported here so this module
 * still compiles until it is removed.
 *
 * Each one is on the list because it teaches a particular thing, not to give
 * the reader variety for its own sake.
 */

import type { Scalar2 } from '../calculus/fields';

export { FIELDS, fieldById } from '../calculus/fields';
export type { Field, Scalar2, Vector2 } from '../calculus/fields';

export interface Integrand {
  id: string;
  label: string;
  f: Scalar2;
}

export const INTEGRANDS: Integrand[] = [
  // Integrating 1 measures the domain itself: area of a region, length of a curve.
  { id: 'one', label: 'f = 1  (measures the domain)', f: () => 1 },
  { id: 'hill', label: 'hill  e^(−x²−y²)', f: (x, y) => Math.exp(-(x * x + y * y)) },
  // Positive along x, negative along y, so parts of the integral cancel.
  { id: 'saddle', label: 'saddle  x² − y²', f: (x, y) => x * x - y * y },
];

export const integrandById = (id: string): Integrand => INTEGRANDS.find((i) => i.id === id) ?? INTEGRANDS[0];
