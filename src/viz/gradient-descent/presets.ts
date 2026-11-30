/**
 * The landscapes the descent module runs on. Each has a known global minimum
 * x*, whose largest curvature λmax sets the step-size scale: the α slider is
 * read as αλmax, so 2 is the stability limit on every preset.
 */

import {
  type Domain2,
  type Field2,
  type Sym2,
  type Vec2,
  criticalPoints,
  quadratic,
  rosenbrock,
  sym2Eigen,
  twoWells,
} from '../../core/math/field2';

export interface Landscape {
  id: string;
  label: string;
  field: Field2;
  domain: Domain2;
  text: string;
  note: string;
  /** The global minimum. */
  xStar: Vec2;
  fStar: number;
  /** H at the global minimum. */
  hStar: Sym2;
  /** Its largest eigenvalue: the step-size scale. */
  lMax: number;
  /** Where a run starts when this landscape is chosen: picked so the preset's point shows. */
  start: Vec2;
}

/** ½x² + ¼y⁴ − ½y²: a saddle at the origin between two valleys at y = ±1. */
export const saddleValleys: Field2 = {
  f: (x, y) => 0.5 * x * x + 0.25 * y ** 4 - 0.5 * y * y,
  grad: (x, y) => [x, y ** 3 - y],
  hess: (_x, y) => [1, 0, 3 * y * y - 1],
};

export const LANDSCAPE_IDS = ['bowl', 'rosenbrock', 'saddle', 'wells'] as const;

export const LANDSCAPE_LABELS: Record<(typeof LANDSCAPE_IDS)[number], string> = {
  bowl: 'Stretched bowl',
  rosenbrock: 'Banana valley (Rosenbrock)',
  saddle: 'Saddle between two valleys',
  wells: 'Two wells',
};

function finish(base: Omit<Landscape, 'xStar' | 'fStar' | 'hStar' | 'lMax'>, xStar?: Vec2): Landscape {
  let best = xStar;
  if (!best) {
    let fb = Infinity;
    for (const c of criticalPoints(base.field, base.domain)) {
      if (c.shape !== 'bowl') continue;
      const v = base.field.f(c.p[0], c.p[1]);
      if (v < fb) {
        fb = v;
        best = c.p;
      }
    }
  }
  const x = best ?? [0, 0];
  const hStar = base.field.hess(x[0], x[1]);
  return { ...base, xStar: x, fStar: base.field.f(x[0], x[1]), hStar, lMax: sym2Eigen(hStar).l1 };
}

const cache = new Map<string, Landscape>();

/** `kappa` is the bowl's condition number λmax/λmin; the other presets ignore it. */
export function landscapeById(id: string, kappa: number): Landscape {
  const key = id === 'bowl' ? `bowl:${kappa}` : id;
  const hit = cache.get(key);
  if (hit) return hit;
  let out: Landscape;
  switch (id) {
    case 'rosenbrock':
      out = finish(
        {
          id,
          label: LANDSCAPE_LABELS.rosenbrock,
          field: rosenbrock(10),
          domain: { x: [-2, 2], y: [-1, 3] },
          text: 'f = (1 − x)² + 10(y − x²)²',
          start: [-1.2, 1],
          note:
            'The valley floor bends, so no single direction stays downhill for long. Gradient descent drops to the floor in a few steps, then creeps along it. Momentum builds up speed along the floor.',
        },
        [1, 1],
      );
      break;
    case 'saddle':
      out = finish(
        {
          id,
          label: LANDSCAPE_LABELS.saddle,
          field: saddleValleys,
          domain: { x: [-2, 2], y: [-2, 2] },
          text: 'f = ½x² + ¼y⁴ − ½y²',
          start: [1.5, 0.02],
          note:
            'Started almost on the line y = 0, gradient descent slides into the saddle first. There the push off it is tiny and grows only by 1 + α per step, so the strip runs flat for a while, then drops once the run escapes into a valley.',
        },
        [0, 1],
      );
      break;
    case 'wells':
      out = finish({
        id,
        label: LANDSCAPE_LABELS.wells,
        field: twoWells,
        domain: { x: [-2.5, 2.5], y: [-2.5, 2.5] },
        text: 'f = 0.06|x|² − e^(−|x − a|²/0.8) − 0.7e^(−|x − b|²/0.5)',
        start: [0.2, 1.6],
        note:
          'Gradient descent only knows the slope where it stands, so the well it ends in depends on where it starts. From here it settles in the shallower well, not the deepest one. Drag the start to change that.',
      });
      break;
    case 'bowl':
    default: {
      out = finish(
        {
          id: 'bowl',
          label: LANDSCAPE_LABELS.bowl,
          field: quadratic(1, 1 / kappa, Math.PI / 6),
          domain: { x: [-2, 2], y: [-2, 2] },
          text: `f = ½xᵀHx, λ = 1 and 1/${kappa}`,
          start: [-1.4, 1.12],
          note:
            'A quadratic, so the factors above hold at every step, not only near x*. Raise κ and the flat factor creeps towards 1.',
        },
        [0, 0],
      );
    }
  }
  cache.set(key, out);
  return out;
}
