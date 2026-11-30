import { describe, expect, it } from 'vitest';
import { makeScale } from './scene';

const close = (a: number, b: number, eps = 1e-12) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe('makeScale', () => {
  const s = makeScale([0, 10], [-2, 2], [100, 300]);

  it('maps each domain onto the box independently', () => {
    close(s.sceneX(0), -1);
    close(s.sceneX(10), 1);
    close(s.sceneX(5), 0);
    close(s.sceneZ(-2), -1);
    close(s.sceneZ(2), 1);
    close(s.sceneY(100), -1);
    close(s.sceneY(300), 1);
    close(s.sceneY(200), 0);
  });

  it('puts the response on the scene up axis and the second predictor on depth', () => {
    const [sx, sy, sz] = s.toScene(10, 2, 300);
    close(sx, 1);
    close(sy, 1); // response
    close(sz, 1); // second predictor
  });

  it('round-trips the response axis, which is what dragging needs', () => {
    for (const z of [100, 137.5, 200, 299, 300]) close(s.fromSceneY(s.sceneY(z)), z, 1e-10);
  });

  it('extrapolates linearly outside the domain rather than clamping', () => {
    // A dragged point must be able to leave the current box; the caller decides
    // when to re-fit the domains.
    close(s.sceneY(400), 2);
    close(s.fromSceneY(2), 400, 1e-10);
  });

  it('honours a custom half-extent', () => {
    const big = makeScale([0, 10], [0, 10], [0, 10], 5);
    close(big.sceneX(10), 5);
    close(big.sceneX(0), -5);
    close(big.fromSceneY(big.sceneY(7)), 7, 1e-10);
  });

  it('opens a window around a zero-span domain instead of dividing by zero', () => {
    const flat = makeScale([3, 3], [0, 1], [5, 5]);
    expect(Number.isFinite(flat.sceneX(3))).toBe(true);
    close(flat.sceneX(3), 0);
    close(flat.sceneY(5), 0);
    expect(Number.isFinite(flat.fromSceneY(0.5))).toBe(true);
  });

  it('falls back to a finite box for non-finite domains', () => {
    const bad = makeScale([NaN, 5], [0, 1], [Infinity, -Infinity]);
    expect(Number.isFinite(bad.sceneX(0))).toBe(true);
    expect(Number.isFinite(bad.sceneY(0))).toBe(true);
  });
});
