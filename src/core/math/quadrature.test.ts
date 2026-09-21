import { describe, expect, it } from 'vitest';
import { integrate, integrate2 } from './quadrature';

const close = (a: number, b: number, eps = 1e-10) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe('integrate', () => {
  it('is exact for a polynomial within the rule’s degree', () => {
    close(integrate((x) => x ** 10, 0, 1), 1 / 11, 1e-14);
  });

  it('integrates the textbook cases', () => {
    close(integrate(Math.sin, 0, Math.PI), 2);
    close(integrate(Math.exp, 0, 1), Math.E - 1);
    close(integrate((x) => 1 / x, 1, Math.E), 1);
  });

  it('adapts to a sharply peaked integrand', () => {
    // Runge's function: smooth, but with a narrow peak a single panel misses.
    close(integrate((x) => 1 / (1 + 25 * x * x), -1, 1), 0.4 * Math.atan(5));
  });

  it('copes with an infinite slope at an endpoint', () => {
    close(integrate(Math.sqrt, 0, 1), 2 / 3, 1e-9);
  });

  it('matches SciPy on a Gaussian tail', () => {
    // (√π / 2)·erf(2), from scipy.special.erf, SciPy 1.16.3.
    close(integrate((x) => Math.exp(-x * x), 0, 2), 0.8820813907624215);
  });

  it('negates the integral when the limits are reversed', () => {
    close(integrate(Math.exp, 1, 0), -(Math.E - 1));
  });

  it('is zero over an empty interval', () => {
    expect(integrate(Math.exp, 2, 2)).toBe(0);
  });
});

describe('integrate2', () => {
  it('integrates over a rectangle', () => {
    // ∫₀¹ ∫₀² (x² + y²) dy dx = 10/3; scipy.integrate.dblquad agrees, SciPy 1.16.3.
    close(integrate2((x, y) => x * x + y * y, 0, 1, () => 0, () => 2), 10 / 3);
  });

  it('follows inner limits that depend on x', () => {
    // The area under y = x on [0, 1], written as a region.
    close(integrate2(() => 1, 0, 1, () => 0, (x) => x), 0.5);
  });

  it('recovers π as the area of the unit disc despite the square-root limits', () => {
    const edge = (x: number) => Math.sqrt(Math.max(0, 1 - x * x));
    close(integrate2(() => 1, -1, 1, (x) => -edge(x), edge), Math.PI, 1e-8);
  });
});
