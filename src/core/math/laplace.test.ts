import { describe, expect, it } from 'vitest';
import {
  type C,
  type CausalSignal,
  evalSignal,
  poles,
  polyRoots,
  rocAbscissa,
  runningTransform,
  sampleCausal,
  transform,
  transformText,
  zeros,
} from './laplace';

const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps);
const closeC = (a: C, b: C, eps = 1e-9) => {
  close(a[0], b[0], eps);
  close(a[1], b[1], eps);
};

const damped: CausalSignal = { modes: [{ c: 1, sigma0: -0.5, omega0: 4, kind: 'cos' }] };
const twoModes: CausalSignal = {
  modes: [
    { c: 1, sigma0: -1.5, omega0: 0, kind: 'cos' },
    { c: 1, sigma0: -0.25, omega0: 5, kind: 'cos' },
  ],
};
const pulse: CausalSignal = { modes: [], pulseWidth: 1 };

function samples(sig: CausalSignal, T: number, n: number): Float64Array {
  const out = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) out[i] = evalSignal(sig, (i * T) / n);
  return out;
}

describe('transform', () => {
  // References from scipy.integrate.quad of x(t)e^(−st) over [0, ∞).
  it('matches quadrature for a damped cosine', () => {
    closeC(transform(damped, [0.3, 2]), [0.09712392711528078, 0.1336395121213771], 1e-9);
  });

  it('matches quadrature for a scaled damped sine', () => {
    const sig: CausalSignal = { modes: [{ c: 0.7, sigma0: -0.5, omega0: 4, kind: 'sin' }] };
    closeC(transform(sig, [0.3, 2]), [0.20817647944519246, -0.05270290619076231], 1e-9);
  });

  it('gives (1 − e^(−s))/s for a unit pulse, and w at the origin', () => {
    closeC(transform(pulse, [-1, 3]), [-0.25402667531964, -1.145683979500051], 1e-12);
    closeC(transform(pulse, [0, 0]), [1, 0]);
    closeC(transform({ modes: [], pulseWidth: 2.5 }, [1e-9, 0]), [2.5, 0], 1e-8);
  });

  it('is conjugate-symmetric, as for any real signal', () => {
    for (const sig of [damped, twoModes, pulse]) {
      const a = transform(sig, [0.4, 2.7]);
      const b = transform(sig, [0.4, -2.7]);
      closeC(a, [b[0], -b[1]], 1e-12);
    }
  });

  it('grows without bound towards a pole', () => {
    const near = transform(damped, [-0.5 + 1e-6, 4]);
    expect(Math.hypot(near[0], near[1])).toBeGreaterThan(1e5);
  });
});

describe('region of convergence, poles and zeros', () => {
  it('puts the ROC edge at the slowest mode, and nowhere for a pulse', () => {
    expect(rocAbscissa(damped)).toBe(-0.5);
    expect(rocAbscissa(twoModes)).toBe(-0.25);
    expect(rocAbscissa(pulse)).toBe(-Infinity);
  });

  it('places poles at σ₀ ± jω₀', () => {
    expect(poles(damped)).toEqual([
      [-0.5, 4],
      [-0.5, -4],
    ]);
    expect(poles(twoModes)).toHaveLength(3);
    expect(poles(pulse)).toEqual([]);
  });

  it('finds the zero of a damped cosine at σ₀', () => {
    const z = zeros(damped);
    expect(z).toHaveLength(1);
    closeC(z[0], [-0.5, 0], 1e-10);
  });

  it('finds the two-mode zeros numpy.roots gives', () => {
    // numpy.roots of (s + 0.25)(s + 1.5) + (s + 0.25)² + 25.
    const z = zeros(twoModes).sort((a, b) => b[1] - a[1]);
    expect(z).toHaveLength(2);
    closeC(z[0], [-0.5625, 3.52169615], 1e-8);
    closeC(z[1], [-0.5625, -3.52169615], 1e-8);
    for (const q of z) {
      const X = transform(twoModes, q);
      expect(Math.hypot(X[0], X[1])).toBeLessThan(1e-9);
    }
  });

  it('puts a pulse’s zeros at 2πjk/w', () => {
    const z = zeros(pulse, 13);
    expect(z).toHaveLength(4);
    for (const q of z) {
      const X = transform(pulse, q);
      expect(Math.hypot(X[0], X[1])).toBeLessThan(1e-12);
    }
  });

  it('roots a cubic', () => {
    // (s − 1)(s² + 4) = s³ − s² + 4s − 4
    const r = polyRoots([-4, 4, -1, 1]).sort((a, b) => a[1] - b[1]);
    closeC(r[0], [0, -2], 1e-10);
    closeC(r[1], [1, 0], 1e-10);
    closeC(r[2], [0, 2], 1e-10);
  });
});

describe('runningTransform', () => {
  it('matches the exact partial integral up to T', () => {
    // cos(ω₀t)e^(σ₀t) is the average of e^(pt) and e^(p̄t), p = σ₀ + jω₀, and
    // ∫₀^T e^((p − s)t) dt = (e^((p − s)T) − 1)/(p − s).
    const T = 6;
    const s: C = [0.2, 1.5];
    const run = runningTransform(samples(damped, T, 6000), T, s);
    const part = (pr: number, pi: number): C => {
      const a = pr - s[0];
      const b = pi - s[1];
      const m = Math.exp(a * T);
      const er = m * Math.cos(b * T) - 1;
      const ei = m * Math.sin(b * T);
      const d = a * a + b * b;
      return [(er * a + ei * b) / d, (ei * a - er * b) / d];
    };
    const p1 = part(-0.5, 4);
    const p2 = part(-0.5, -4);
    closeC([run.re[6000], run.im[6000]], [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2], 1e-5);
  });

  it('settles on X(s) inside the region of convergence', () => {
    const T = 40;
    const s: C = [0.5, 3];
    const run = runningTransform(samples(twoModes, T, 40000), T, s);
    closeC([run.re[40000], run.im[40000]], transform(twoModes, s), 1e-5);
  });

  it('matches a pulse exactly, jump included, with the midpoint samples', () => {
    const T = 6;
    const s: C = [-1, 3];
    const run = runningTransform(sampleCausal(pulse, T, 3000), T, s);
    closeC([run.re[3000], run.im[3000]], transform(pulse, s), 1e-5);
  });

  it('runs away outside it', () => {
    const T = 20;
    const run = runningTransform(samples(damped, T, 20000), T, [-1, 0]);
    expect(Math.hypot(run.re[20000], run.im[20000])).toBeGreaterThan(1e3);
  });
});

describe('transformText', () => {
  it('folds signs and squares', () => {
    expect(transformText(twoModes)).toBe('1/(s + 1.50) + (s + 0.25)/((s + 0.25)² + 25.00)');
    expect(transformText({ modes: [{ c: 1, sigma0: 0, omega0: 0, kind: 'cos' }] })).toBe('1/s');
    expect(transformText(pulse)).toBe('(1 − e^(−s))/s');
  });
});
