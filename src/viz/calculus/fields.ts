/**
 * The vector fields the calculus modules draw and integrate along curves.
 *
 * Every field carries its divergence and curl in closed form. Anything that
 * compares a boundary integral with an interior one sums them directly, so a
 * finite-difference approximation here would put a numerical error into the
 * very number a theorem says must match.
 */

export type Scalar2 = (x: number, y: number) => number;
export type Vector2 = [number, number];

export interface Field {
  id: string;
  label: string;
  F: (x: number, y: number) => Vector2;
  /** ∂P/∂x + ∂Q/∂y: how much the field spreads out of a point. */
  div: Scalar2;
  /** ∂Q/∂x − ∂P/∂y: how much it spins about a point, counter-clockwise positive. */
  curl: Scalar2;
  /** Curl is zero everywhere, so work between two points ignores the path. */
  conservative: boolean;
}

/**
 * How quickly the whirlpool and fountain die away from the origin.
 *
 * The flow itself never reverses: the whirlpool always circles counter-clockwise
 * and the fountain always heads outward. What changes sign, at radius
 * 1/√DECAY ≈ 0.707, is the local spin and spreading. Out there the flow weakens
 * with distance, so a small piece is carried round faster on its inner side than
 * its outer side and turns the other way, and takes in more than it sends out.
 * That radius lies inside the unit disc, so Green's theorem has a core and a
 * ring of opposite sign to cancel rather than one flat colour.
 */
const DECAY = 2;
const envelope = (x: number, y: number) => Math.exp(-DECAY * (x * x + y * y));
const shaped = (x: number, y: number) => 2 * envelope(x, y) * (1 - DECAY * (x * x + y * y));

export const FIELDS: Field[] = [
  {
    id: 'uniform',
    label: 'uniform  (1, 0)',
    F: () => [1, 0],
    div: () => 0,
    curl: () => 0,
    conservative: true,
  },
  {
    id: 'rotation',
    label: 'rotation  (−y, x)',
    F: (x, y) => [-y, x],
    div: () => 0,
    curl: () => 2,
    conservative: false,
  },
  {
    id: 'whirlpool',
    label: 'whirlpool  swirl that fades outward',
    F: (x, y) => {
      const g = envelope(x, y);
      return [-y * g, x * g];
    },
    div: () => 0,
    curl: shaped,
    conservative: false,
  },
  {
    id: 'fountain',
    label: 'fountain  outflow that fades outward',
    F: (x, y) => {
      const g = envelope(x, y);
      return [x * g, y * g];
    },
    div: shaped,
    curl: () => 0,
    conservative: true,
  },
  {
    id: 'sink',
    label: 'sink  (−x, −y)',
    F: (x, y) => [-x, -y],
    div: () => -2,
    curl: () => 0,
    conservative: true,
  },
  {
    id: 'saddle',
    label: 'saddle  (x, −y)',
    F: (x, y) => [x, -y],
    div: () => 0,
    curl: () => 0,
    conservative: true,
  },
  {
    id: 'shear',
    label: 'shear  (y, 0)',
    F: (_x, y) => [y, 0],
    div: () => 0,
    curl: () => -1,
    conservative: false,
  },
];

export const fieldById = (id: string): Field => FIELDS.find((f) => f.id === id) ?? FIELDS[0];
