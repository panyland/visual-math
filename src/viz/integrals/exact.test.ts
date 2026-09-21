import { describe, expect, it } from 'vitest';
import { FIELDS, fieldById, integrandById } from './presets';
import { PATH_END, PATH_START, REGIONS, curveById, regionById, type Point } from './domains';
import { exactDouble, exactFlux, exactScalarLine, exactWork } from './exact';

const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps);

/** Twice the signed area of a polygon; positive when it runs counter-clockwise. */
const signedArea2 = (p: Point[]) =>
  p.reduce((s, [x, y], i) => {
    const [nx, ny] = p[(i + 1) % p.length];
    return s + x * ny - nx * y;
  }, 0);

describe('pieces', () => {
  for (const region of REGIONS) {
    it(`${region.id}: piece areas add up to the region's area exactly`, () => {
      for (const n of [1, 3, 8]) {
        close(region.pieces(n).reduce((s, p) => s + p.area, 0), region.area, 1e-12);
      }
    });

    it(`${region.id}: every piece runs counter-clockwise and samples inside the region`, () => {
      for (const piece of region.pieces(5)) {
        expect(signedArea2(piece.polygon)).toBeGreaterThan(0);
        const [x, y] = piece.sample;
        const inside =
          region.id === 'disc' ? x * x + y * y <= 1 : region.id === 'triangle' ? y >= -1 && y <= 1 - 2 * Math.abs(x) : true;
        expect(inside).toBe(true);
      }
    });
  }

  it('squares and triangles are drawn at exactly the area they are counted with', () => {
    for (const id of ['square', 'triangle']) {
      for (const piece of regionById(id).pieces(4)) close(signedArea2(piece.polygon) / 2, piece.area, 1e-12);
    }
  });

  it('the disc is cut into n rings of 2n sectors', () => {
    expect(regionById('disc').pieces(6)).toHaveLength(72);
  });
});

describe('integrating 1 measures the domain', () => {
  const one = integrandById('one').f;
  it('gives each region its area', () => {
    for (const region of REGIONS) close(exactDouble(one, region), region.area, 1e-9);
  });
  it('gives each curve its length', () => {
    close(exactScalarLine(one, curveById('circle')), 2 * Math.PI);
    close(exactScalarLine(one, curveById('straight')), Math.hypot(PATH_END[0] - PATH_START[0], PATH_END[1] - PATH_START[1]));
    expect(exactScalarLine(one, curveById('bowed'))).toBeGreaterThan(exactScalarLine(one, curveById('straight')));
  });
});

describe('exact values against SciPy 1.16.3', () => {
  const hill = integrandById('hill').f;
  it('hill over the disc is π(1 − 1/e)', () => close(exactDouble(hill, regionById('disc')), Math.PI * (1 - Math.exp(-1))));
  it('hill over the triangle', () => close(exactDouble(hill, regionById('triangle')), 1.308091430909, 1e-11));
  it('saddle round the circle cancels to zero', () => close(exactScalarLine(integrandById('saddle').f, curveById('circle')), 0));
  it('whirlpool circulation round the disc', () => close(exactWork(fieldById('whirlpool'), regionById('disc').boundary), 0.8503366632, 1e-9));
  it('fountain flux out of the square', () => close(exactFlux(fieldById('fountain'), regionById('square').boundary), 0.6475999085, 1e-9));
});

describe("Green's theorem: the edge knows the inside", () => {
  for (const field of FIELDS) {
    for (const region of REGIONS) {
      it(`${field.id} on the ${region.id}: circulation round the edge equals curl summed inside`, () => {
        close(exactWork(field, region.boundary), exactDouble(field.curl, region), 1e-9);
      });
      it(`${field.id} on the ${region.id}: flux out of the edge equals divergence summed inside`, () => {
        close(exactFlux(field, region.boundary), exactDouble(field.div, region), 1e-9);
      });
    }
  }
});

describe('path independence', () => {
  it('a conservative field does the same work on both routes', () => {
    for (const id of ['uniform', 'fountain']) {
      const F = fieldById(id);
      close(exactWork(F, curveById('straight')), exactWork(F, curveById('bowed')));
    }
    close(exactWork(fieldById('uniform'), curveById('straight')), 1.7);
  });

  it('a spinning field does not', () => {
    const F = fieldById('rotation');
    close(exactWork(F, curveById('straight')), -0.14);
    close(exactWork(F, curveById('bowed')), -1.5579624707, 1e-9);
  });
});

describe('piece triangulations and edges', () => {
  const triArea2 = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);

  for (const region of REGIONS) {
    it(`${region.id}: triangles are counter-clockwise and tile the drawn outline exactly`, () => {
      for (const n of [1, 2, 5]) {
        for (const piece of region.pieces(n)) {
          let total = 0;
          for (let k = 0; k < piece.triangles.length; k += 3) {
            const [a, b, c] = [0, 1, 2].map((o) => piece.polygon[piece.triangles[k + o]]);
            const t = triArea2(a, b, c);
            expect(t).toBeGreaterThan(0);
            total += t;
          }
          close(total, signedArea2(piece.polygon), 1e-12);
        }
      }
    });

    it(`${region.id}: edge directions are unit length`, () => {
      for (const piece of region.pieces(3)) {
        for (const e of piece.edges) close(Math.hypot(e.direction[0], e.direction[1]), 1, 1e-12);
      }
    });
  }

  it('squares and triangles have their corners as sides; sectors have four, or three at the centre', () => {
    expect(regionById('square').pieces(2).every((p) => p.edges.length === 4)).toBe(true);
    expect(regionById('triangle').pieces(2).every((p) => p.edges.length === 3)).toBe(true);
    const disc = regionById('disc').pieces(2);
    expect(disc.filter((p) => p.edges.length === 3)).toHaveLength(4);
    expect(disc.filter((p) => p.edges.length === 4)).toHaveLength(4);
  });
});
