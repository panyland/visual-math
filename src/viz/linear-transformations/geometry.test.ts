import { describe, expect, it } from 'vitest';
import {
  SIZES,
  reduceToRank,
  carry,
  domainGrid,
  embed2,
  flat,
  place,
  reach,
  sceneMap,
  unitShape,
  type Point2,
} from './geometry';
import { identity, matVec, norm, shape, type Matrix } from '../../core/math/linalg';
import { rankOf, svd } from '../../core/math/svd';

const TALL: Matrix = [[1], [0.3]];
const WIDE: Matrix = [[1, 0.6]];
const SQUARE: Matrix = [
  [1, 0.6],
  [0.3, 1.1],
];

describe('SIZES', () => {
  it('reads rows then columns, the way the label does', () => {
    expect(SIZES['1x2']).toEqual({ rows: 1, cols: 2 });
    expect(SIZES['2x1']).toEqual({ rows: 2, cols: 1 });
    expect(SIZES['2x2']).toEqual({ rows: 2, cols: 2 });
  });
});

describe('embed2', () => {
  it('lays a line vector on the x-axis', () => {
    expect(embed2([2])).toEqual([2, 0]);
  });

  it('leaves a plane vector alone', () => {
    expect(embed2([2, -1])).toEqual([2, -1]);
  });
});

describe('sceneMap', () => {
  it('is the plain inclusion at t = 0, whatever the matrix says', () => {
    expect(sceneMap(TALL, 0)).toEqual([[1], [0]]);
    expect(sceneMap(WIDE, 0)).toEqual(identity(2));
    expect(sceneMap(SQUARE, 0)).toEqual(identity(2));
  });

  it('is the matrix itself at t = 1 when the output is the plane', () => {
    expect(sceneMap(SQUARE, 1)).toEqual(SQUARE);
    expect(sceneMap(TALL, 1)).toEqual(TALL);
  });

  it('adds a zero row at t = 1 when the output is a line', () => {
    expect(sceneMap(WIDE, 1)).toEqual([...WIDE, [0, 0]]);
  });

  it('always has two rows and one column per input dimension', () => {
    for (const [a, cols] of [[TALL, 1], [WIDE, 2], [SQUARE, 2]] as const) {
      for (const t of [0, 0.4, 1]) expect(shape(sceneMap(a, t))).toEqual([2, cols]);
    }
  });

  it('stays linear in between, so the blend is a matrix at every t', () => {
    const e = sceneMap(SQUARE, 0.37);
    const u = [1, -2];
    const v = [0.25, 3];
    const sum = matVec(e, u.map((x, i) => x + 2 * v[i]));
    const parts = matVec(e, u).map((x, i) => x + 2 * matVec(e, v)[i]);
    for (let i = 0; i < 2; i++) expect(sum[i]).toBeCloseTo(parts[i], 12);
  });

  it('sends the kernel to the origin once the map is fully applied', () => {
    const d = svd(WIDE);
    const kernel = d.v[rankOf(d)];
    for (const value of place(sceneMap(WIDE, 1), kernel)) expect(value).toBeCloseTo(0, 12);
  });

  it('only shrinks the kernel on the way, never turns it', () => {
    const d = svd(WIDE);
    const kernel = d.v[rankOf(d)];
    const p = place(sceneMap(WIDE, 0.6), kernel);
    expect(p[0]).toBeCloseTo(0.4 * kernel[0], 12);
    expect(p[1]).toBeCloseTo(0.4 * kernel[1], 12);
  });
});

describe('carry', () => {
  it('reads a line input off the x-axis', () => {
    expect(carry(sceneMap(TALL, 1), [2, 0])).toEqual([2, 0.6]);
  });

  it('is place for a plane input', () => {
    expect(carry(sceneMap(SQUARE, 1), [1, 1])).toEqual(place(SQUARE, [1, 1]));
  });
});

describe('domainGrid', () => {
  it('starts on the x-axis when the input is a line', () => {
    const points = domainGrid(sceneMap(TALL, 0), 2, 1);
    // The ruled segment itself, ahead of the ticks.
    expect(points.slice(0, 2)).toEqual([
      [-2, 0],
      [2, 0],
    ]);
  });

  it('lands on the image line once a tall map is applied', () => {
    const [[a], [c]] = TALL;
    const [p, q] = domainGrid(sceneMap(TALL, 1), 2, 1);
    for (const point of [p, q]) expect(c * point[0] - a * point[1]).toBeCloseTo(0, 12);
  });

  it('ticks every step, square to the carried line', () => {
    const points = domainGrid(sceneMap(TALL, 1), 2, 1);
    // One pair for the line, then one pair for each of k = -2, -1, 0, 1, 2.
    expect(points).toHaveLength(2 + 2 * 5);
    const [dx, dy] = [TALL[0][0], TALL[1][0]];
    for (let i = 2; i < points.length; i += 2) {
      const [x1, y1] = points[i];
      const [x2, y2] = points[i + 1];
      expect((x2 - x1) * dx + (y2 - y1) * dy).toBeCloseTo(0, 12);
    }
  });

  it('flattens onto the x-axis once a wide map is applied', () => {
    for (const p of domainGrid(sceneMap(WIDE, 1), 2, 1)) expect(p[1]).toBeCloseTo(0, 12);
  });

  it('emits endpoint pairs', () => {
    for (const a of [TALL, WIDE, SQUARE]) expect(domainGrid(sceneMap(a, 0.5), 2, 1).length % 2).toBe(0);
  });
});

describe('unitShape', () => {
  it('is a segment for a line input and a square for a plane input', () => {
    expect(unitShape(sceneMap(TALL, 1))).toHaveLength(2);
    expect(unitShape(sceneMap(SQUARE, 1))).toHaveLength(4);
  });

  it('starts as the plain unit shape at t = 0', () => {
    expect(unitShape(sceneMap(SQUARE, 0))).toEqual([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]);
    expect(unitShape(sceneMap(TALL, 0))).toEqual([
      [0, 0],
      [1, 0],
    ]);
  });

  it('carries the far corner to the sum of the columns', () => {
    const v = unitShape(sceneMap(SQUARE, 1));
    expect(v[2][0]).toBeCloseTo(SQUARE[0][0] + SQUARE[0][1], 12);
    expect(v[2][1]).toBeCloseTo(SQUARE[1][0] + SQUARE[1][1], 12);
    expect(unitShape(sceneMap(TALL, 1))[1]).toEqual([TALL[0][0], TALL[1][0]]);
  });

  it('collapses every corner onto the x-axis for a wide map', () => {
    for (const v of unitShape(sceneMap(WIDE, 1))) expect(v[1]).toBeCloseTo(0, 12);
  });
});

describe('flat', () => {
  it('is a point for an empty basis, or for a basis that has shrunk to nothing', () => {
    expect(flat([], 2)).toEqual({ kind: 'point', at: [0, 0] });
    expect(flat([[0, 0]], 2, [1, -1])).toEqual({ kind: 'point', at: [1, -1] });
  });

  it('is the whole square for two vectors', () => {
    const f = flat([[1, 0], [0, 1]], 2);
    expect(f.kind).toBe('plane');
    if (f.kind === 'plane') for (const c of f.corners) expect(Math.max(...c.map(Math.abs))).toBe(2);
  });

  it('runs a line through the origin from wall to wall', () => {
    expect(flat([[0, 1]], 2)).toEqual({ kind: 'line', from: [0, -2], to: [0, 2] });
  });

  it('clips a slanted line where it first meets a wall', () => {
    const f = flat([[1, 0.5]], 2);
    expect(f).toEqual({ kind: 'line', from: [-2, -1], to: [2, 1] });
  });

  it('offsets by the origin, which is how a solution set is drawn', () => {
    const origin: Point2 = [1, 0.5];
    expect(flat([[1, 0]], 2, origin)).toEqual({ kind: 'line', from: [-2, 0.5], to: [2, 0.5] });
  });

  it('ignores the length of the direction', () => {
    expect(flat([[0, 0.1]], 2)).toEqual(flat([[0, 5]], 2));
  });

  it('draws nothing for a line that misses the square', () => {
    expect(flat([[1, 0]], 1, [0, 3])).toEqual({ kind: 'none' });
    expect(flat([[1, 1]], 1, [5, -5])).toEqual({ kind: 'none' });
  });

  it('keeps both ends inside the square', () => {
    const f = flat([[0.3, -1.7]], 1.5, [0.4, 0.2]);
    expect(f.kind).toBe('line');
    if (f.kind === 'line') {
      for (const p of [f.from, f.to]) expect(Math.max(...p.map(Math.abs))).toBeLessThanOrEqual(1.5 + 1e-12);
    }
  });
});

describe('reach', () => {
  it('is the extent itself for the identity', () => {
    expect(reach(identity(2), 2)).toBeCloseTo(2, 12);
  });

  it('grows with a stretching map', () => {
    expect(reach(sceneMap([[3], [1]], 1), 2)).toBeCloseTo(6, 12);
    expect(reach(sceneMap([[1, 0.6]], 1), 2)).toBeCloseTo(3.2, 12);
  });

  it('takes in extra points so a distant target still fits', () => {
    expect(reach(identity(2), 1, [[0, 9]])).toBeCloseTo(9, 12);
  });
});

describe('reduceToRank', () => {
  it('drops a square map to exactly the rank asked for', () => {
    for (const target of [1, 0]) {
      expect(rankOf(svd(reduceToRank(SQUARE, target)))).toBe(target);
    }
  });

  it('drops a wide map below what its single row already limits it to', () => {
    expect(rankOf(svd(WIDE))).toBe(1);
    expect(rankOf(svd(reduceToRank(WIDE, 0)))).toBe(0);
  });

  it('drops a tall map to nothing', () => {
    expect(rankOf(svd(reduceToRank(TALL, 0)))).toBe(0);
  });

  it('leaves the columns it keeps exactly as they were', () => {
    const r = reduceToRank(SQUARE, 1);
    for (let i = 0; i < 2; i++) expect(r[i][0]).toBe(SQUARE[i][0]);
  });

  it('makes every later column the sum of the kept ones', () => {
    const r = reduceToRank(SQUARE, 1);
    for (let i = 0; i < 2; i++) expect(r[i][1]).toBe(SQUARE[i][0]);
  });

  it('opens a kernel direction that really is sent to zero', () => {
    const c = reduceToRank(SQUARE, 1);
    const d = svd(c);
    const kernel = d.v[rankOf(d)];
    expect(norm(matVec(c, kernel))).toBeCloseTo(0, 10);
  });

  it('grows the kernel by one dimension each time the rank drops', () => {
    for (const a of [TALL, WIDE, SQUARE]) {
      const before = rankOf(svd(a));
      const d = svd(reduceToRank(a, before - 1));
      expect(d.v.length - rankOf(d)).toBe(a[0].length - (before - 1));
    }
  });

  it('is a no-op when every column is already kept', () => {
    expect(reduceToRank(SQUARE, 2)).toEqual(SQUARE);
  });
});
