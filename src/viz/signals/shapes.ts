/**
 * Pulse shapes: signals that are zero outside a finite stretch of time.
 *
 * The convolution module slides one of these across another, and the later
 * Signals & Systems modules can reuse them as inputs and impulse responses.
 * Each is a plain function of t with the interval it lives on, so it can be
 * drawn continuously and sampled onto a grid from the same definition.
 */

import { makeRng } from '../../core/math/random';

export interface Shape {
  id: string;
  label: string;
  /** Zero outside [a, b]. */
  support: [number, number];
  /**
   * Where the shape is visibly finished, for choosing a view. Equal to the end
   * of the support except for a decaying tail, which is kept longer than it is
   * drawn so no mass is lost.
   */
  visibleEnd: number;
  f: (t: number) => number;
  /** Area 1: a density, or a filter that averages rather than scales. */
  unitArea?: boolean;
}

const box = (a: number, b: number, h: number) => (t: number) => (t >= a && t < b ? h : 0);

/** Short pulses at irregular times: each copies the other signal to its own position. */
const SPIKES = [0, 1.2, 2];
const SPIKE_WIDTH = 0.1;

/**
 * A step at t = 0 buried in noise: seeded Gaussian values, fixed once,
 * linearly interpolated between knots every 0.05 so it is a function of t
 * rather than of a grid.
 */
const NOISE_SPACING = 0.05;
const NOISE_FROM = -1;
const NOISE_TO = 6;
const noiseKnots = (() => {
  const rng = makeRng(20260924);
  const n = Math.round((NOISE_TO - NOISE_FROM) / NOISE_SPACING) + 1;
  return Array.from({ length: n }, () => rng.normal(0, 0.28));
})();
function noisyStep(t: number): number {
  if (t < NOISE_FROM || t >= NOISE_TO) return 0;
  const u = (t - NOISE_FROM) / NOISE_SPACING;
  const i = Math.min(noiseKnots.length - 2, Math.floor(u));
  const s = u - i;
  const noise = noiseKnots[i] * (1 - s) + noiseKnots[i + 1] * s;
  return (t >= 0 ? 1 : 0) + noise;
}

export const SHAPES: Shape[] = [
  { id: 'box', label: 'box', support: [0, 1], visibleEnd: 1, f: box(0, 1, 1) },
  {
    id: 'triangle',
    label: 'triangle',
    support: [0, 2],
    visibleEnd: 2,
    f: (t) => (t <= 0 || t >= 2 ? 0 : 1 - Math.abs(t - 1)),
  },
  {
    id: 'exp',
    label: 'exponential decay',
    support: [0, 12],
    visibleEnd: 5,
    f: (t) => (t >= 0 && t < 12 ? Math.exp(-t) : 0),
  },
  {
    id: 'spikes',
    label: 'spike train',
    support: [0, SPIKES[SPIKES.length - 1] + SPIKE_WIDTH],
    visibleEnd: SPIKES[SPIKES.length - 1] + SPIKE_WIDTH,
    f: (t) => (SPIKES.some((s) => t >= s && t < s + SPIKE_WIDTH) ? 1 : 0),
  },
  { id: 'noisy', label: 'noisy step', support: [NOISE_FROM, NOISE_TO], visibleEnd: NOISE_TO, f: noisyStep },
  {
    id: 'average',
    label: 'moving average (area 1)',
    support: [0, 0.5],
    visibleEnd: 0.5,
    f: box(0, 0.5, 2),
    unitArea: true,
  },
];

export const shapeById = (id: string): Shape => SHAPES.find((s) => s.id === id) ?? SHAPES[0];

/**
 * The shape stretched in time by s > 0: t ↦ f(t/s). A unit-area shape is also
 * divided by s, so a wider moving average still averages rather than sums.
 */
export function stretched(shape: Shape, s: number): Shape {
  if (s === 1) return shape;
  const k = shape.unitArea ? 1 / s : 1;
  return {
    ...shape,
    support: [shape.support[0] * s, shape.support[1] * s],
    visibleEnd: shape.visibleEnd * s,
    f: (t) => k * shape.f(t / s),
  };
}

/** A density on the line, with the mean and variance the CLT picture needs. */
export interface Density extends Shape {
  mean: number;
  variance: number;
}

export const DENSITIES: Density[] = [
  {
    id: 'uniform',
    label: 'uniform on [0, 1]',
    support: [0, 1],
    visibleEnd: 1,
    f: box(0, 1, 1),
    unitArea: true,
    mean: 0.5,
    variance: 1 / 12,
  },
  {
    id: 'exponential',
    label: 'exponential, rate 1',
    support: [0, 14],
    visibleEnd: 5,
    f: (t) => (t >= 0 && t < 14 ? Math.exp(-t) : 0),
    unitArea: true,
    mean: 1,
    variance: 1,
  },
  {
    id: 'ramp',
    label: 'ramp 2(1 − x) on [0, 1]',
    support: [0, 1],
    visibleEnd: 1,
    f: (t) => (t >= 0 && t < 1 ? 2 * (1 - t) : 0),
    unitArea: true,
    mean: 1 / 3,
    variance: 1 / 18,
  },
];

export const densityById = (id: string): Density => DENSITIES.find((d) => d.id === id) ?? DENSITIES[0];
