/**
 * The drawing side of the integrals module: everything the picture needs, as
 * plain data, with no React and no renderer.
 *
 * Every shape drawn is the integral itself, not an approximation to it: a
 * region coloured by the integrand, a band along a path as wide as the
 * integrand. Nothing is cut into pieces the reader has to add up.
 */

import { diverging } from '../../core/color';
import type { Curve, Point, Region } from './domains';
import type { Field, Scalar2 } from './presets';

/** Samples along a curve for bands. A multiple of 3 and 4, so polygon corners are hit. */
const CURVE_SAMPLES = 240;

/** Points along a curve, closing the loop for a closed one. */
export function traceCurve(curve: Curve, samples = 160): Point[] {
  return Array.from({ length: samples + 1 }, (_, k) => curve.r(k / samples));
}

export interface Arrow2 {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * The field sampled on a grid, scaled so the strongest arrow nearly fills its cell.
 *
 * The scale is shared by every arrow, so relative length is honest: an arrow
 * half as long is a push half as strong.
 */
export function quiver(field: Field, extent: number, perSide: number): Arrow2[] {
  const spacing = (2 * extent) / perSide;
  const centres: Point[] = [];
  for (let j = 0; j < perSide; j++) {
    for (let i = 0; i < perSide; i++) centres.push([-extent + (i + 0.5) * spacing, -extent + (j + 0.5) * spacing]);
  }
  const values = centres.map(([x, y]) => field.F(x, y));
  const strongest = Math.max(...values.map(([p, q]) => Math.hypot(p, q)));
  if (!(strongest > 0)) return [];
  const scale = (0.8 * spacing) / strongest;
  return centres.map(([x, y], k) => {
    const [p, q] = values[k];
    return { x1: x - 0.5 * scale * p, y1: y - 0.5 * scale * q, x2: x + 0.5 * scale * p, y2: y + 0.5 * scale * q };
  });
}

/** What a band measures along a path: the push along it, or the flow across it. */
export type BandMode = 'along' | 'across';

/** One stretch of a band where the integrand keeps one sign, as a closed outline. */
export interface BandRun {
  xs: number[];
  ys: number[];
  sign: 1 | -1;
}

interface BandSample {
  p: Point;
  /** Unit normal on the right of the direction of travel. */
  n: Point;
  g: number;
}

/** What is integrated along a curve, read at a point with its unit tangent T and right normal n. */
type AlongIntegrand = (p: Point, T: Point, n: Point) => number;

/** The integrand along a curve at evenly spaced points. */
function sampleAlong(curve: Curve, g: AlongIntegrand): BandSample[] {
  // Sample each corner twice, once with each side's direction, so the band
  // turns the corner instead of cutting across it.
  const ts: { t: number; side: number }[] = [];
  const cuts = new Set(curve.breaks);
  for (let k = 0; k <= CURVE_SAMPLES; k++) {
    const t = k / CURVE_SAMPLES;
    const onBreak = [...cuts].some((b) => Math.abs(b - t) < 1e-12);
    if (onBreak) ts.push({ t, side: t - 1e-9 }, { t, side: t });
    else ts.push({ t, side: Math.min(t, 1 - 1e-12) });
  }
  // Position and direction are read at the same parameter; reading them a hair
  // apart leaves a sliver of F·n on a curve the field never crosses.
  return ts.map(({ side }): BandSample => {
    const p = curve.r(side);
    const [dx, dy] = curve.dr(side);
    const len = Math.hypot(dx, dy);
    const T: Point = [dx / len, dy / len];
    const n: Point = [T[1], -T[0]];
    return { p, n, g: g(p, T, n) };
  });
}

/**
 * A band along a curve, as wide as the integrand at every point.
 *
 * `along` reads F·T, the push in the direction of travel, and centres the band
 * on the curve: a thick line whose thickness is the push. `across` reads F·n,
 * the flow through the curve toward its right, and lays the band on the side
 * the flow goes to. Either way its area is a fixed multiple of ∫ |g| ds, split
 * into runs of one sign so a colour can say whether a stretch adds or subtracts.
 *
 * The width scale is shared along the whole curve, and set so the widest point
 * is `maxWidth`.
 */
export function band(field: Field, curve: Curve, mode: BandMode, maxWidth: number): BandRun[] {
  const g: AlongIntegrand = (p, T, n) => {
    const [P, Q] = field.F(p[0], p[1]);
    const dir = mode === 'along' ? T : n;
    return P * dir[0] + Q * dir[1];
  };
  return bandOf(sampleAlong(curve, g), curve, mode, maxWidth);
}

/**
 * A band centred on a curve, as wide as |f| at every point, in runs of one
 * sign. Its area is a fixed multiple of ∫ |f| ds, and the signed total of the
 * runs is ∫ f ds.
 */
export const scalarBand = (f: Scalar2, curve: Curve, maxWidth: number): BandRun[] =>
  bandOf(
    sampleAlong(curve, (p) => f(p[0], p[1])),
    curve,
    'along',
    maxWidth,
  );

/** The band's outline from samples: centred on the curve (`along`) or laid on the side g points to (`across`). */
function bandOf(samples: BandSample[], curve: Curve, mode: BandMode, maxWidth: number): BandRun[] {
  const largest = Math.max(...samples.map((s) => Math.abs(s.g)));
  if (!(largest > 1e-9)) return [];
  const scale = maxWidth / largest;

  // Break into runs of one sign, starting and ending each at the zero crossing.
  const runs: BandSample[][] = [];
  let current: BandSample[] = [];
  for (let k = 0; k < samples.length; k++) {
    const s = samples[k];
    const prev = samples[k - 1];
    if (prev && prev.g * s.g < 0) {
      const t = prev.g / (prev.g - s.g);
      const zero: BandSample = {
        p: [prev.p[0] + t * (s.p[0] - prev.p[0]), prev.p[1] + t * (s.p[1] - prev.p[1])],
        n: prev.n,
        g: 0,
      };
      current.push(zero);
      runs.push(current);
      current = [zero];
    }
    current.push(s);
    if (Math.abs(s.g) < 1e-12 && current.length > 1) {
      runs.push(current);
      current = [s];
    }
  }
  if (current.length > 0) runs.push(current);

  // Round a closed curve, the run through t = 0 was cut in two by the start.
  if (curve.closed && runs.length > 1) {
    const first = runs[0];
    const last = runs[runs.length - 1];
    const sFirst = Math.sign(first.reduce((a, s) => a + s.g, 0));
    const sLast = Math.sign(last.reduce((a, s) => a + s.g, 0));
    if (sFirst === sLast && sFirst !== 0) {
      runs[0] = [...last, ...first];
      runs.pop();
    }
  }

  const out: BandRun[] = [];
  for (const run of runs) {
    const total = run.reduce((a, s) => a + s.g, 0);
    if (run.length < 2 || Math.abs(total) < 1e-12) continue;
    const outer: Point[] = [];
    const inner: Point[] = [];
    for (const { p, n, g } of run) {
      if (mode === 'along') {
        const half = (Math.abs(g) * scale) / 2;
        outer.push([p[0] + n[0] * half, p[1] + n[1] * half]);
        inner.push([p[0] - n[0] * half, p[1] - n[1] * half]);
      } else {
        outer.push([p[0] + n[0] * g * scale, p[1] + n[1] * g * scale]);
        inner.push(p);
      }
    }
    const outline = [...outer, ...inner.reverse()];
    out.push({ xs: outline.map((q) => q[0]), ys: outline.map((q) => q[1]), sign: total > 0 ? 1 : -1 });
  }
  return out;
}

/**
 * The region finely triangulated and coloured by a signed density, on a scale
 * symmetric about zero, so zero is always the neutral middle.
 */
export function densityPatches(region: Region, density: Scalar2): { polygons: { xs: number[]; ys: number[] }[]; fills: string[] } {
  // The disc's n rings of 2n sectors already has twice the pieces of the others at the same n.
  const pieces = region.pieces(region.id === 'disc' ? 48 : 96);
  const values = pieces.map((p) => density(p.sample[0], p.sample[1]));
  const largest = Math.max(0, ...values.map(Math.abs));
  return {
    polygons: pieces.map((p) => ({ xs: p.polygon.map((q) => q[0]), ys: p.polygon.map((q) => q[1]) })),
    fills: values.map((v) => diverging(largest > 1e-12 ? 0.5 + (0.5 * v) / largest : 0.5)),
  };
}
