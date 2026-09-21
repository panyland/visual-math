import { describe, expect, it } from 'vitest';
import { fieldById, integrandById } from './presets';
import { REGIONS, curveById, regionById, type Point } from './domains';
import { exactDouble, exactFlux, exactScalarLine, exactWork } from './exact';
import { band, curtain, densityPatches, fieldCurtain, quiver, solid, traceCurve, type Mesh, type Point3 } from './geometry';

const close = (a: number, b: number, eps = 1e-12) => expect(Math.abs(a - b)).toBeLessThan(eps);

const triangles = (mesh: Mesh): Point3[][] => {
  const out: Point3[][] = [];
  for (let k = 0; k < mesh.indices.length; k += 3) out.push([0, 1, 2].map((o) => mesh.vertices[mesh.indices[k + o]]));
  return out;
};

/** Volume between a mesh and the plane. Upright walls project to nothing, so only the top counts. */
const volume = (mesh: Mesh) =>
  triangles(mesh).reduce((s, [a, b, c]) => {
    const projected = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
    return s + (projected * (a[2] + b[2] + c[2])) / 3;
  }, 0);

const area = (mesh: Mesh) =>
  triangles(mesh).reduce((s, [a, b, c]) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    return s + Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
  }, 0);

const shoelace = (xs: number[], ys: number[]) =>
  Math.abs(xs.reduce((s, x, i) => s + x * ys[(i + 1) % xs.length] - xs[(i + 1) % xs.length] * ys[i], 0)) / 2;

describe('solid', () => {
  for (const region of REGIONS) {
    it(`${region.id}: its signed volume is the double integral`, () => {
      for (const id of ['hill', 'saddle']) {
        const f = integrandById(id).f;
        const { up, down } = solid(region, f);
        close(volume(up) + volume(down), exactDouble(f, region), 5e-3);
      }
    });
  }

  it('splits exactly at zero, so nothing orange hangs below the plane', () => {
    const { up, down } = solid(regionById('square'), integrandById('saddle').f);
    expect(up.vertices.every((v) => v[2] >= 0)).toBe(true);
    expect(down.vertices.every((v) => v[2] <= 0)).toBe(true);
    expect(Math.max(...up.indices)).toBeLessThan(up.vertices.length);
  });
});

describe('curtain', () => {
  it('has the area of the line integral, counting what hangs below as negative', () => {
    for (const id of ['one', 'hill', 'saddle']) {
      for (const cid of ['circle', 'bowed']) {
        const f = integrandById(id).f;
        const { up, down } = curtain(curveById(cid), f);
        close(area(up) - area(down), exactScalarLine(f, curveById(cid)), 1e-3);
      }
    }
  });
});

describe('fieldCurtain', () => {
  const signedArea = (m: { up: Mesh; down: Mesh }) => area(m.up) - area(m.down);

  it('has the area of the work, counting what hangs below as negative', () => {
    for (const [fid, curve] of [
      ['rotation', curveById('bowed')],
      ['whirlpool', curveById('straight')],
      ['whirlpool', regionById('square').boundary],
    ] as const) {
      const F = fieldById(fid);
      close(signedArea(fieldCurtain(F, curve, 'along')), exactWork(F, curve), 1e-3);
    }
  });

  it('has the area of the flux, corners included', () => {
    for (const [fid, curve] of [
      ['fountain', curveById('circle')],
      ['whirlpool', curveById('straight')],
      ['fountain', regionById('square').boundary],
      ['uniform', regionById('triangle').boundary],
    ] as const) {
      const F = fieldById(fid);
      close(signedArea(fieldCurtain(F, curve, 'across')), exactFlux(F, curve), 1e-3);
    }
  });
});

describe('solid without walls', () => {
  it('keeps the same volume and has no upright faces', () => {
    const f = fieldById('whirlpool').curl;
    const disc = regionById('disc');
    const bare = solid(disc, f, { walls: false });
    const full = solid(disc, f);
    close(volume(bare.up) + volume(bare.down), volume(full.up) + volume(full.down), 1e-12);
    expect(area(bare.up) + area(bare.down)).toBeLessThan(area(full.up) + area(full.down));
  });
});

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
