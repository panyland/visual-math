/**
 * The surfaces the Hessian module offers. Each is there to show one thing the
 * Hessian does or fails to do.
 */

import {
  type Domain2,
  type Field2,
  type Vec2,
  himmelblau,
  monkeySaddle,
  quadratic,
  quarticBowl,
  rosenbrock,
  twoWells,
} from '../../core/math/field2';

export interface Surface {
  id: string;
  label: string;
  field: Field2;
  domain: Domain2;
  text: string;
  note: string;
  /** Given outright where Newton's search cannot find them, as on a quadratic with a zero eigenvalue. */
  critical?: Vec2[];
}

export interface QuadraticKnobs {
  l1: number;
  l2: number;
  /** Degrees. */
  angle: number;
}

const square = (h: number): Domain2 => ({ x: [-h, h], y: [-h, h] });

export const SURFACE_IDS = ['quadratic', 'wells', 'rosenbrock', 'himmelblau', 'monkey', 'quartic'] as const;

export const SURFACE_LABELS: Record<(typeof SURFACE_IDS)[number], string> = {
  quadratic: 'Quadratic: choose H',
  wells: 'Two wells',
  rosenbrock: 'Banana valley (Rosenbrock)',
  himmelblau: 'Four valleys (Himmelblau)',
  monkey: 'Monkey saddle',
  quartic: 'Flat-bottomed bowl',
};

export function surfaceById(id: string, q: QuadraticKnobs): Surface {
  switch (id) {
    case 'quadratic':
      return {
        id,
        label: SURFACE_LABELS.quadratic,
        field: quadratic(q.l1, q.l2, (q.angle * Math.PI) / 180),
        domain: square(2),
        text: 'f = ½ xᵀHx',
        note:
          'A quadratic has the same Hessian everywhere, so moving p changes nothing about the curvature. Set λ₁ and λ₂ to opposite signs for a saddle, or one of them to 0 for a trough.',
        critical: [[0, 0]],
      };
    case 'rosenbrock':
      return {
        id,
        label: SURFACE_LABELS.rosenbrock,
        field: rosenbrock(5),
        domain: { x: [-2, 2], y: [-1, 3] },
        text: 'f = (1 − x)² + 5(y − x²)²',
        note:
          'Across the valley the walls are steep (large λ₁). Along the valley floor the curvature is small (small λ₂). Moving along the floor turns the eigenvectors, because the valley bends.',
      };
    case 'himmelblau':
      return {
        id,
        label: SURFACE_LABELS.himmelblau,
        field: himmelblau(0.02),
        domain: square(5),
        text: 'f = 0.02[(x² + y − 11)² + (x + y² − 7)²]',
        note:
          'Nine critical points: four minima, one maximum, and four saddles on the passes between the valleys. At each one the Hessian alone tells you which kind it is.',
      };
    case 'monkey':
      return {
        id,
        label: SURFACE_LABELS.monkey,
        field: monkeySaddle,
        domain: square(1.5),
        text: 'f = x³ − 3xy²',
        note:
          'Everywhere except the origin this is a saddle, with λ₁ = −λ₂. At the origin H = 0, so the curvature is zero in every direction and the second-derivative test says nothing. The point is not a minimum or a maximum: three valleys and three ridges meet there.',
      };
    case 'quartic':
      return {
        id,
        label: SURFACE_LABELS.quartic,
        field: quarticBowl,
        domain: square(1.5),
        text: 'f = x⁴ + y⁴',
        note:
          'At the origin H = 0, exactly as at the monkey saddle, yet this is a true minimum. Zero curvature cannot tell the two apart: the shape there is decided by the fourth derivatives.',
      };
    case 'wells':
    default:
      return {
        id: 'wells',
        label: SURFACE_LABELS.wells,
        field: twoWells,
        domain: square(2.5),
        text: 'f = 0.06|x|² − e^(−|x − a|²/0.8) − 0.7e^(−|x − b|²/0.5)',
        note:
          'At the bottom of each well the surface is a bowl. Climb the side and one curvature turns negative, because the wall rolls over. On the pass between the wells it is a saddle.',
      };
  }
}
