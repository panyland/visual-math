import { describe, expect, it } from 'vitest';
import { buildPlane, buildSurface } from './surface';
import { evalOnGrid } from '../math/grid';

describe('buildSurface', () => {
  const { xs, ys, z } = evalOnGrid((x, y) => x * x + y * y, [-1, 1], [-1, 1], 5, 4);

  it('emits one vertex per grid node and two triangles per cell', () => {
    const m = buildSurface(xs, ys, z);
    expect(m.positions.length).toBe(5 * 4 * 3);
    expect(m.colors.length).toBe(5 * 4 * 3);
    expect(m.indices.length).toBe(4 * 3 * 6);
  });

  it('puts the scalar field on the y axis with the grid on x and z', () => {
    const m = buildSurface(xs, ys, z);
    // Vertex (j=0, i=0) is the corner (xs[0], z[0][0], ys[0]).
    expect(m.positions[0]).toBeCloseTo(xs[0], 12);
    expect(m.positions[1]).toBeCloseTo(z[0][0], 12);
    expect(m.positions[2]).toBeCloseTo(ys[0], 12);
  });

  it('reports the height range it found', () => {
    const m = buildSurface(xs, ys, z);
    // The 4-point y grid straddles zero without landing on it, so the lowest
    // sampled height is (1/3)², not 0.
    expect(m.zRange[0]).toBeCloseTo(1 / 9, 12);
    expect(m.zRange[1]).toBeCloseTo(2, 12);
  });

  it('keeps every index inside the vertex array', () => {
    const m = buildSurface(xs, ys, z);
    const vertexCount = m.positions.length / 3;
    for (const i of m.indices) expect(i).toBeLessThan(vertexCount);
  });

  it('clamps non-finite heights instead of tearing the mesh', () => {
    const bad = [
      [0, 1],
      [NaN, 2],
    ];
    const m = buildSurface([0, 1], [0, 1], bad, [0, 2]);
    expect(m.positions.every(Number.isFinite)).toBe(true);
    expect(m.colors.every((c) => c >= 0 && c <= 1)).toBe(true);
  });

  it('returns an empty mesh for a degenerate grid', () => {
    const m = buildSurface([0], [0], [[1]]);
    expect(m.indices.length).toBe(0);
  });
});

describe('buildPlane', () => {
  it('places every corner on the plane', () => {
    const [a, b, c] = [1, 2, -0.5];
    const v = buildPlane(a, b, c, [-2, 3], [0, 4]);
    expect(v.length).toBe(18);
    for (let i = 0; i < v.length; i += 3) {
      expect(v[i + 1]).toBeCloseTo(a + b * v[i] + c * v[i + 2], 5);
    }
  });
});
