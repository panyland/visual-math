import { describe, expect, it } from 'vitest';
import { convolveShapes, curveArea, sampleShape, shapeArea, shapeSpectrum, sumDensity, valueAt } from './conv';
import { densityById, shapeById, stretched } from '../signals/shapes';

const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe('convolveShapes', () => {
  const dt = 0.005;

  it('box * box is exactly the triangle at the grid points', () => {
    const box = shapeById('box');
    const c = convolveShapes(box, box, dt);
    close(c.t0, 0);
    for (let j = 0; j < c.values.length; j++) {
      const t = c.t0 + j * dt;
      close(c.values[j], t <= 1 ? t : 2 - t, 1e-10);
    }
    close(valueAt(c, 0.7321), 0.7321, 1e-10);
    close(valueAt(c, -0.5), 0);
    close(valueAt(c, 2.5), 0);
  });

  it('e^(−t) * e^(−t) is t·e^(−t)', () => {
    const e = shapeById('exp');
    const c = convolveShapes(e, e, dt);
    for (const t of [0.3, 1, 2, 4]) close(valueAt(c, t), t * Math.exp(-t), 1e-4);
  });

  it('box * e^(−t) matches the closed form', () => {
    // (1 − e^(−t)) on [0, 1], (e − 1)e^(−t) after.
    const c = convolveShapes(shapeById('box'), shapeById('exp'), dt);
    for (const t of [0.25, 0.8, 1.5, 3]) {
      const exact = t < 1 ? 1 - Math.exp(-t) : (Math.E - 1) * Math.exp(-t);
      close(valueAt(c, t), exact, 1e-4);
    }
  });

  it('is commutative', () => {
    const f = shapeById('noisy');
    const g = stretched(shapeById('triangle'), 0.7);
    const fg = convolveShapes(f, g, dt);
    const gf = convolveShapes(g, f, dt);
    expect(fg.values.length).toBe(gf.values.length);
    close(fg.t0, gf.t0, 1e-12);
    fg.values.forEach((v, i) => close(v, gf.values[i], 1e-9));
  });

  it('area of f * g is area f times area g', () => {
    for (const [a, b] of [
      ['noisy', 'average'],
      ['spikes', 'exp'],
      ['triangle', 'box'],
    ]) {
      const f = shapeById(a);
      const g = shapeById(b);
      close(curveArea(convolveShapes(f, g, dt)), shapeArea(f, dt) * shapeArea(g, dt), 1e-9);
    }
  });

  it('a stretched moving average keeps area 1', () => {
    close(shapeArea(stretched(shapeById('average'), 2.4), dt), 1, 1e-9);
  });

  it('|F·G| is the spectrum of f * g', () => {
    const f = shapeById('box');
    const g = shapeById('triangle');
    const c = convolveShapes(f, g, dt);
    const F = shapeSpectrum(sampleShape(f, dt).values, dt, 4, 8192);
    const G = shapeSpectrum(sampleShape(g, dt).values, dt, 4, 8192);
    const FG = shapeSpectrum(c.values, dt, 4, 8192);
    for (let k = 0; k < F.freqs.length; k++) close(FG.mags[k], F.mags[k] * G.mags[k], 1e-9);
    // The box's spectrum is |sinc ν|.
    close(F.mags[0], 1, 1e-12);
  });
});

describe('sumDensity', () => {
  const dt = 0.005;

  it('three uniforms give the Irwin–Hall density', () => {
    const s3 = sumDensity(densityById('uniform'), 3, dt);
    close(s3.f(0.5), 0.125, 1e-4);
    close(s3.f(1.5), 0.75, 1e-4);
    close(s3.f(2.5), 0.125, 1e-4);
  });

  it('four exponentials give the Gamma(4, 1) density', () => {
    const s4 = sumDensity(densityById('exponential'), 4, 0.01);
    for (const t of [1, 3, 6]) close(s4.f(t), (t ** 3 * Math.exp(-t)) / 6, 5e-4);
  });

  it('keeps area 1', () => {
    const s = sumDensity(densityById('ramp'), 5, dt);
    const [a, b] = s.support;
    let area = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) area += s.f(a + ((i + 0.5) * (b - a)) / n);
    close((area * (b - a)) / n, 1, 1e-6);
  });
});
