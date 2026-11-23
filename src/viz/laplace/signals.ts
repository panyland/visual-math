/**
 * The signals the Laplace module transforms. Each is causal (zero before
 * t = 0) and built from pieces with a closed-form transform, so X(s), its
 * poles and its zeros are exact.
 */

import type { CausalSignal } from '../../core/math/laplace';

export const SIGNALS = [
  { value: 'mode', label: 'one mode  e^(σ₀t)·cos(ω₀t)' },
  { value: 'two', label: 'two modes  e^(−1.5t) + e^(−0.25t)·cos(5t)' },
  { value: 'pulse', label: 'pulse: 1 for the first second' },
];

export function buildSignal(kind: string, sigma0: number, omega0: number): CausalSignal {
  if (kind === 'two') {
    return {
      modes: [
        { c: 1, sigma0: -1.5, omega0: 0, kind: 'cos' },
        { c: 1, sigma0: -0.25, omega0: 5, kind: 'cos' },
      ],
    };
  }
  if (kind === 'pulse') return { modes: [], pulseWidth: 1 };
  return { modes: [{ c: 1, sigma0, omega0, kind: 'cos' }] };
}
