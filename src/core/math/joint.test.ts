import { describe, expect, it } from 'vitest';
import { conditional, integrateLine, integrateUpTo, type JointKind, makeJoint, TAIL } from './joint';
import { normalPdf } from './sampling';

const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps);
const P = { sx: 1.1, sy: 0.8, rho: 0.6, sep: 2.5 };
const KINDS: JointKind[] = ['normal', 'mixture', 'ring', 'product'];

describe('joint densities', () => {
  it.each(KINDS)('%s: each marginal is the joint integrated along the other axis', (kind) => {
    const j = makeJoint(kind, P);
    for (const v of [-1.7, -0.3, 0.4, 2.1]) {
      close(j.marginalX(v), integrateLine((y) => j.density(v, y)), 1e-9);
      close(j.marginalY(v), integrateLine((x) => j.density(x, v)), 1e-9);
    }
  });

  it.each(KINDS)('%s: total mass is 1', (kind) => {
    const j = makeJoint(kind, P);
    close(integrateLine(j.marginalX), 1, 1e-8);
    close(integrateLine(j.marginalY), 1, 1e-8);
  });

  it('normal marginals are N(0, σ²)', () => {
    const j = makeJoint('normal', P);
    close(j.marginalX(0.7), normalPdf(0.7, 0, 1.1), 1e-14);
    close(j.marginalY(-0.4), normalPdf(-0.4, 0, 0.8), 1e-14);
  });

  it('the integral up to u reaches the marginal, and is half of it at the centre of a symmetric slice', () => {
    const j = makeJoint('normal', { ...P, rho: 0 });
    const f = (y: number) => j.density(0.3, y);
    close(integrateUpTo(f, TAIL), j.marginalX(0.3), 1e-12);
    close(integrateUpTo(f, 0), j.marginalX(0.3) / 2, 1e-12);
    close(integrateUpTo(f, -TAIL), 0, 1e-15);
  });

  it('ring marginal matches scipy.integrate.quad', () => {
    const j = makeJoint('ring', P);
    close(j.marginalX(0.5), 0.14896091121934768, 1e-9);
    close(j.marginalX(2.0), 0.26825560423131356, 1e-9);
  });
});

describe('conditional', () => {
  it.each([0.6, 0.95, -0.95])('normal at ρ = %s: mean on the regression line, sd σ_Y√(1 − ρ²)', (rho) => {
    const j = makeJoint('normal', { ...P, rho });
    for (const x0 of [-1.2, 0, 0.9]) {
      const c = conditional(j, 'y', x0)!;
      close(c.mass, normalPdf(x0, 0, 1.1), 1e-12);
      close(c.mean, ((rho * 0.8) / 1.1) * x0, 1e-8);
      close(c.sd, 0.8 * Math.sqrt(1 - rho * rho), 1e-8);
    }
  });

  it('integrating out x mirrors it: E[X | y] = ρ·σ_X/σ_Y·y', () => {
    const j = makeJoint('normal', P);
    const c = conditional(j, 'x', 0.5)!;
    close(c.mean, ((0.6 * 1.1) / 0.8) * 0.5, 1e-8);
    close(c.sd, 1.1 * Math.sqrt(1 - 0.36), 1e-8);
  });

  it('ring: uncorrelated, yet the conditionals depend on x', () => {
    const j = makeJoint('ring', P);
    const exy = integrateLine((x) => x * integrateLine((y) => y * j.density(x, y)));
    close(exy, 0, 1e-10);
    const mid = conditional(j, 'y', 0)!;
    const edge = conditional(j, 'y', 2)!;
    expect(mid.sd - edge.sd).toBeGreaterThan(1);
  });

  it('product: every conditional is the marginal of Y', () => {
    const j = makeJoint('product', P);
    for (const x0 of [-0.8, 0.5, 2]) {
      const c = conditional(j, 'y', x0)!;
      close(c.mean, 0, 1e-10);
      close(c.sd, 0.8, 1e-8);
      close(j.density(x0, 0.3) / c.mass, j.marginalY(0.3), 1e-12);
    }
  });

  it('mixture at separation 0 is one product normal', () => {
    const j = makeJoint('mixture', { ...P, sep: 0 });
    close(j.density(0.4, -0.2), normalPdf(0.4, 0, 0.9) * normalPdf(-0.2, 0, 0.45), 1e-14);
  });

  it('is null where the slice has no mass', () => {
    expect(conditional(makeJoint('ring', P), 'y', 9)).toBeNull();
    expect(conditional(makeJoint('product', P), 'y', -3)).toBeNull();
  });
});
