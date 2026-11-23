import { describe, expect, it } from 'vitest';
import { contourSegments } from './contour';

function grid(f: (x: number, y: number) => number, n: number, lo: number, hi: number): number[][] {
  const z: number[][] = [];
  for (let j = 0; j < n; j++) {
    const y = lo + ((hi - lo) * j) / (n - 1);
    const row: number[] = [];
    for (let i = 0; i < n; i++) row.push(f(lo + ((hi - lo) * i) / (n - 1), y));
    z.push(row);
  }
  return z;
}

describe('contourSegments', () => {
  it('traces the unit circle as the level-1 set of x² + y²', () => {
    const z = grid((x, y) => x * x + y * y, 121, -2, 2);
    const s = contourSegments(z, [-2, 2], [-2, 2], 1);
    expect(s.x1.length).toBeGreaterThan(100);
    for (let k = 0; k < s.x1.length; k++) {
      expect(Math.abs(Math.hypot(s.x1[k], s.y1[k]) - 1)).toBeLessThan(1e-2);
      expect(Math.abs(Math.hypot(s.x2[k], s.y2[k]) - 1)).toBeLessThan(1e-2);
    }
  });

  it('closes up: every endpoint is shared by exactly two segments', () => {
    const z = grid((x, y) => x * x + 2 * y * y, 61, -2, 2);
    const s = contourSegments(z, [-2, 2], [-2, 2], 1.3);
    const key = (x: number, y: number) => `${x.toFixed(9)},${y.toFixed(9)}`;
    const count = new Map<string, number>();
    for (let k = 0; k < s.x1.length; k++) {
      for (const p of [key(s.x1[k], s.y1[k]), key(s.x2[k], s.y2[k])]) count.set(p, (count.get(p) ?? 0) + 1);
    }
    for (const c of count.values()) expect(c).toBe(2);
  });

  it('gives nothing for a level outside the range', () => {
    const z = grid((x, y) => x * x + y * y, 21, -1, 1);
    expect(contourSegments(z, [-1, 1], [-1, 1], 5).x1).toHaveLength(0);
  });
});
