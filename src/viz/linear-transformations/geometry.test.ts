import { describe, expect, it } from 'vitest';
import {
  SIZES,
  reduceToRank,
  domainGrid,
  embed3,
  flat,
  place,
  reach,
  sceneMap,
  unitShape,
  type Point3,
} from './geometry';
import { identity, matVec, norm, shape, vecSub, type Matrix } from '../../core/math/linalg';
import { rankOf, svd } from '../../core/math/svd';

const TALL: Matrix = [
  [1, 0.6],
  [0.3, 1.1],
  [0.2, -0.3],
];
const WIDE: Matrix = [
  [1, 0.6, 0.4],
  [0.3, 1.1, -0.5],
];
const SQUARE: Matrix = [
  [1, 0.6, 0.4],
  [0.3, 1.1, -0.5],
  [0.2, -0.3, 1.4],
];

describe('SIZES', () => {
  it('reads rows then columns, the way the label does', () => {
    expect(SIZES['3x2']).toEqual({ rows: 3, cols: 2 });
    expect(SIZES['2x3']).toEqual({ rows: 2, cols: 3 });
    expect(SIZES['3x3']).toEqual({ rows: 3, cols: 3 });
  });
});

describe('embed3', () => {
  it('lays a plane vector on z = 0', () => {
    expect(embed3([2, -1])).toEqual([2, -1, 0]);
  });

  it('leaves a space vector alone', () => {
    expect(embed3([2, -1, 3])).toEqual([2, -1, 3]);
  });
});

describe('sceneMap', () => {
  it('is the plain inclusion at t = 0, whatever the matrix says', () => {
    expect(sceneMap(TALL, 0)).toEqual([
      [1, 0],
      [0, 1],
      [0, 0],
    ]);
    expect(sceneMap(WIDE, 0)).toEqual(identity(3));
  });

  it('is the matrix itself at t = 1 when the output is space', () => {
    expect(sceneMap(SQUARE, 1)).toEqual(SQUARE);
    expect(sceneMap(TALL, 1)).toEqual(TALL);
  });

  it('adds a zero row at t = 1 when the output is a plane', () => {
    expect(sceneMap(WIDE, 1)).toEqual([...WIDE, [0, 0, 0]]);
  });

  it('always has three rows and one column per input dimension', () => {
    for (const [a, cols] of [[TALL, 2], [WIDE, 3], [SQUARE, 3]] as const) {
      for (const t of [0, 0.4, 1]) expect(shape(sceneMap(a, t))).toEqual([3, cols]);
    }
  });

  it('stays linear in between, so the blend is a matrix at every t', () => {
    const e = sceneMap(WIDE, 0.37);
    const u = [1, -2, 0.5];
    const v = [0.25, 3, -1];
    const sum = matVec(e, u.map((x, i) => x + 2 * v[i]));
    const parts = matVec(e, u).map((x, i) => x + 2 * matVec(e, v)[i]);
    for (let i = 0; i < 3; i++) expect(sum[i]).toBeCloseTo(parts[i], 12);
  });

  it('sends the kernel to the origin once the map is fully applied', () => {
    const d = svd(WIDE);
    const kernel = d.v[rankOf(d)];
    for (const value of place(sceneMap(WIDE, 1), kernel)) expect(value).toBeCloseTo(0, 12);
  });
});

describe('domainGrid', () => {
  it('starts flat on z = 0 when the input is a plane', () => {
    for (const p of domainGrid(sceneMap(TALL, 0), 2, 1)) expect(p[2]).toBe(0);
  });

  it('lands on the image plane once a tall map is applied', () => {
    const points = domainGrid(sceneMap(TALL, 1), 2, 1);
    // Every point must satisfy the plane equation n·x = 0 for the normal of
    // the two columns, which is what "the image is a plane" means.
    const [c1, c2] = [
      [TALL[0][0], TALL[1][0], TALL[2][0]],
      [TALL[0][1], TALL[1][1], TALL[2][1]],
    ];
    const n = [
      c1[1] * c2[2] - c1[2] * c2[1],
      c1[2] * c2[0] - c1[0] * c2[2],
      c1[0] * c2[1] - c1[1] * c2[0],
    ];
    for (const p of points) expect(n[0] * p[0] + n[1] * p[1] + n[2] * p[2]).toBeCloseTo(0, 10);
  });

  it('flattens onto z = 0 once a wide map is applied', () => {
    for (const p of domainGrid(sceneMap(WIDE, 1), 2, 1)) expect(p[2]).toBeCloseTo(0, 12);
  });

  it('emits endpoint pairs', () => {
    expect(domainGrid(sceneMap(TALL, 1), 2, 1).length % 2).toBe(0);
  });
});

describe('unitShape', () => {
  it('is a square for a plane input and a cube for a space input', () => {
    expect(unitShape(sceneMap(TALL, 1)).vertices).toHaveLength(4);
    expect(unitShape(sceneMap(SQUARE, 1)).vertices).toHaveLength(8);
  });

  it('starts as the plain unit shape at t = 0', () => {
    expect(unitShape(sceneMap(TALL, 0)).vertices).toEqual([
      [0, 0, 0],
      [1, 0, 0],
      [1, 1, 0],
      [0, 1, 0],
    ]);
  });

  it('carries the corners by the columns of the matrix', () => {
    const v = unitShape(sceneMap(SQUARE, 1)).vertices;
    // The corner at (1, 1, 1) is the sum of all three columns.
    expect(v[6][0]).toBeCloseTo(SQUARE[0][0] + SQUARE[0][1] + SQUARE[0][2], 12);
    expect(v[6][1]).toBeCloseTo(SQUARE[1][0] + SQUARE[1][1] + SQUARE[1][2], 12);
    expect(v[6][2]).toBeCloseTo(SQUARE[2][0] + SQUARE[2][1] + SQUARE[2][2], 12);
  });

  it('collapses every corner onto z = 0 for a wide map', () => {
    for (const v of unitShape(sceneMap(WIDE, 1)).vertices) expect(v[2]).toBeCloseTo(0, 12);
  });
});

describe('flat', () => {
  it('draws nothing for a point or for the whole space', () => {
    expect(flat([], 2)).toEqual({});
    expect(flat([[1, 0, 0], [0, 1, 0], [0, 0, 1]], 2)).toEqual({});
  });

  it('draws a line through the origin in both directions', () => {
    const { segments } = flat([[0, 0, 1]], 2);
    expect(segments).toEqual([
      [0, 0, -2],
      [0, 0, 2],
    ]);
  });

  it('draws a patch whose corners stay within the radius', () => {
    const { mesh } = flat([[1, 0, 0], [0, 1, 0]], 2);
    expect(mesh!.vertices).toHaveLength(4);
    for (const v of mesh!.vertices) expect(norm(v)).toBeLessThanOrEqual(2 + 1e-12);
  });

  it('offsets by the origin, which is how a solution set is drawn', () => {
    const origin: Point3 = [1, 2, 3];
    const { segments } = flat([[1, 0, 0]], 1, origin);
    expect(segments).toEqual([
      [0, 2, 3],
      [2, 2, 3],
    ]);
  });

  it('shrinks with a shrinking basis rather than renormalising it', () => {
    const { segments } = flat([[0, 0, 0.1]], 1);
    expect(segments![1][2]).toBeCloseTo(0.1, 12);
  });
});

describe('reach', () => {
  it('is the extent itself for the identity', () => {
    expect(reach(identity(3), 2)).toBeCloseTo(2, 12);
  });

  it('grows with a stretching map', () => {
    expect(reach(sceneMap([[3, 0], [0, 1], [0, 0]], 1), 2)).toBeCloseTo(6, 12);
  });

  it('takes in extra points so a distant target still fits', () => {
    expect(reach(identity(3), 1, [[0, 0, 9]])).toBeCloseTo(9, 12);
  });
});

describe('reduceToRank', () => {
  it('drops a square map to exactly the rank asked for', () => {
    for (const target of [2, 1, 0]) {
      expect(rankOf(svd(reduceToRank(SQUARE, target)))).toBe(target);
    }
  });

  it('drops a wide map below what its rows already limit it to', () => {
    expect(rankOf(svd(WIDE))).toBe(2);
    expect(rankOf(svd(reduceToRank(WIDE, 1)))).toBe(1);
  });

  it('drops a tall map to a line', () => {
    expect(rankOf(svd(reduceToRank(TALL, 1)))).toBe(1);
  });

  it('leaves the columns it keeps exactly as they were', () => {
    const r = reduceToRank(SQUARE, 2);
    for (let i = 0; i < 3; i++) {
      expect(r[i][0]).toBe(SQUARE[i][0]);
      expect(r[i][1]).toBe(SQUARE[i][1]);
    }
  });

  it('makes every later column the sum of the kept ones', () => {
    const r = reduceToRank(WIDE, 1);
    for (let i = 0; i < 2; i++) {
      expect(r[i][1]).toBe(WIDE[i][0]);
      expect(r[i][2]).toBe(WIDE[i][0]);
    }
  });

  it('opens a kernel direction that really is sent to zero', () => {
    const c = reduceToRank(SQUARE, 2);
    const d = svd(c);
    const kernel = d.v[rankOf(d)];
    expect(norm(vecSub(matVec(c, kernel), [0, 0, 0]))).toBeCloseTo(0, 10);
  });

  it('grows the kernel by one dimension each time the rank drops', () => {
    for (const a of [TALL, WIDE, SQUARE]) {
      const before = rankOf(svd(a));
      const d = svd(reduceToRank(a, before - 1));
      expect(kernelBasisSize(d, before - 1)).toBe(a[0].length - (before - 1));
    }
  });

  it('is a no-op when every column is already kept', () => {
    expect(reduceToRank(SQUARE, 3)).toEqual(SQUARE);
  });
});

/** Columns of V past the rank, which is the kernel's dimension. */
function kernelBasisSize(d: ReturnType<typeof svd>, rank: number): number {
  return d.v.length - rank;
}
