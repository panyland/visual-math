/**
 * The value of every integral the module draws, computed by adaptive
 * quadrature to about ten digits.
 *
 * Kept free of drawing so the claims the module makes — that integrating 1
 * measures the domain, and that Green's two sides really are equal — can be
 * tested as arithmetic.
 */

import type { Field, Integrand, Scalar2, Vector2 } from './presets';
import { integrateAlong, type Curve, type Point, type Region } from './domains';

export type Kind = 'double' | 'line' | 'work' | 'flux' | 'green';
export type GreenForm = 'circulation' | 'flux';

const dot = (a: Vector2, b: Point) => a[0] * b[0] + a[1] * b[1];

export const exactDouble = (f: Scalar2, region: Region): number => region.integrate(f);

export const exactScalarLine = (f: Scalar2, curve: Curve): number =>
  integrateAlong(curve, (p, d) => f(p[0], p[1]) * Math.hypot(d[0], d[1]));

export const exactWork = (field: Field, curve: Curve): number =>
  integrateAlong(curve, (p, d) => dot(field.F(p[0], p[1]), d));

/** Flux across a curve, taking the normal on the right-hand side of the direction of travel. */
export const exactFlux = (field: Field, curve: Curve): number =>
  integrateAlong(curve, (p, d) => dot(field.F(p[0], p[1]), [d[1], -d[0]]));

export interface Case {
  kind: Kind;
  form: GreenForm;
  integrand: Integrand;
  field: Field;
  region: Region;
  curve: Curve;
}

/** What Green's theorem integrates over the inside for the chosen form. */
export const greenDensity = (c: Case): Scalar2 => (c.form === 'circulation' ? c.field.curl : c.field.div);

/** The value of the case's integral. For Green's theorem, the inside half. */
export function exactFor(c: Case): number {
  switch (c.kind) {
    case 'double':
      return exactDouble(c.integrand.f, c.region);
    case 'line':
      return exactScalarLine(c.integrand.f, c.curve);
    case 'work':
      return exactWork(c.field, c.curve);
    case 'flux':
      return exactFlux(c.field, c.curve);
    case 'green':
      return exactDouble(greenDensity(c), c.region);
  }
}

/** Green's theorem only: the edge half, computed independently of the inside. */
export const exactEdge = (c: Case): number =>
  c.form === 'circulation' ? exactWork(c.field, c.region.boundary) : exactFlux(c.field, c.region.boundary);

/** Is the integrand a region's, as opposed to a curve's? Decides domain options and which plot is drawn. */
export const usesRegion = (kind: Kind): boolean => kind === 'double' || kind === 'green';
