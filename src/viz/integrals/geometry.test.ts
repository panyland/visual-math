import { describe, expect, it } from 'vitest';
import { fieldById, integrandById } from './presets';
import { curveById, regionById, type Point } from './domains';
import { band, densityPatches, quiver, scalarBand, traceCurve } from './geometry';

const close = (a: number, b: number, eps = 1e-12) => expect(Math.abs(a - b)).toBeLessThan(eps);

const shoelace = (xs: number[], ys: number[]) =>
  Math.abs(xs.reduce((s, x, i) => s + x * ys[(i + 1) % xs.length] - xs[(i + 1) % xs.length] * ys[i], 0)) / 2;

describe('band', () => {
  it('is as wide as the push: a constant push round the circle is a ring of even width', () => {
    const runs = band(fieldById('rotation'), curveById('circle'), 'along', 0.2);
    expect(runs).toHaveLength(1);
    // A ring of width w centred on the unit circle has area 2πw.
    close(shoelace(runs[0].xs, runs[0].ys), 2 * Math.PI * 0.2, 1e-3);
  });

  it('is blue where the field fights the motion', () => {
    const runs = band(fieldById('rotation'), curveById('straight'), 'along', 0.2);
    expect(runs.some((r) => r.sign < 0)).toBe(true);
  });

  it('lies outside a closed curve when the flow leaves it', () => {
    const runs = band(fieldById('fountain'), curveById('circle'), 'across', 0.2);
    expect(runs.every((r) => r.sign > 0)).toBe(true);
    const radii = runs.flatMap((r) => r.xs.map((x, i) => Math.hypot(x, r.ys[i])));
    expect(Math.min(...radii)).toBeGreaterThan(1 - 1e-9);
  });

  it('is empty when nothing crosses', () => {
    expect(band(fieldById('rotation'), curveById('circle'), 'across', 0.2)).toHaveLength(0);
  });

  it('turns polygon corners instead of cutting across them', () => {
    const runs = band(fieldById('fountain'), regionById('square').boundary, 'across', 0.2);
    const corner = runs.flatMap((r) => r.xs.map((x, i): Point => [x, r.ys[i]])).some(([x, y]) => x > 1 + 1e-6 && Math.abs(y + 1) < 1e-9);
    expect(corner).toBe(true);
  });
});

describe('scalarBand', () => {
  it('with f = 1 round the circle is one positive ring of even width', () => {
    const runs = scalarBand(integrandById('one').f, curveById('circle'), 0.2);
    expect(runs).toHaveLength(1);
    expect(runs[0].sign).toBe(1);
    close(shoelace(runs[0].xs, runs[0].ys), 2 * Math.PI * 0.2, 1e-3);
  });

  it('alternates sign round the circle for the saddle', () => {
    const runs = scalarBand(integrandById('saddle').f, curveById('circle'), 0.2);
    expect(runs).toHaveLength(4);
    for (let k = 0; k < runs.length; k++) expect(runs[k].sign).toBe(-runs[(k + 1) % runs.length].sign);
  });

  it('is empty when f is zero', () => {
    expect(scalarBand(() => 0, curveById('bowed'), 0.2)).toHaveLength(0);
  });
});

describe('quiver', () => {
  it('scales the strongest arrow to most of a cell', () => {
    const arrows = quiver(fieldById('rotation'), 1, 10);
    const longest = Math.max(...arrows.map((a) => Math.hypot(a.x2 - a.x1, a.y2 - a.y1)));
    close(longest, 0.8 * 0.2, 1e-12);
  });
});

describe('densityPatches', () => {
  it('colours a field with no curl in one neutral colour', () => {
    const { fills } = densityPatches(regionById('square'), fieldById('uniform').curl);
    expect(new Set(fills).size).toBe(1);
  });

  it('spreads a changing density over many colours', () => {
    const { fills } = densityPatches(regionById('disc'), fieldById('whirlpool').curl);
    expect(new Set(fills).size).toBeGreaterThan(20);
  });
});

describe('traceCurve', () => {
  it('closes a closed curve', () => {
    const pts = traceCurve(curveById('circle'), 40);
    close(pts[0][0], pts[40][0]);
    close(pts[0][1], pts[40][1]);
  });
});
