/**
 * Geometry builders for 3D scenes.
 *
 * Separated from the renderer so they stay pure and testable: a surface is a
 * function of a scalar field, not of a WebGL context.
 */

import { viridisRgb } from '../color';

export interface SurfaceMesh {
  /** Interleaved xyz positions. */
  positions: Float32Array;
  /** Interleaved rgb colours in [0, 1], one per vertex. */
  colors: Float32Array;
  /** Triangle indices. */
  indices: Uint32Array;
  zRange: [number, number];
}

/**
 * Triangulate `z[j][i]` over the grid `xs` x `ys`, colouring each vertex by
 * height. `z` is row-major with row `j` at `ys[j]`, matching `evalOnGrid`.
 *
 * Non-finite heights are clamped to the range rather than dropped, so a pole
 * in the field cannot tear a hole in the mesh.
 */
export function buildSurface(
  xs: readonly number[],
  ys: readonly number[],
  z: readonly (readonly number[])[],
  zDomain?: [number, number],
): SurfaceMesh {
  const nx = xs.length;
  const ny = ys.length;
  if (nx < 2 || ny < 2) {
    return {
      positions: new Float32Array(0),
      colors: new Float32Array(0),
      indices: new Uint32Array(0),
      zRange: [0, 1],
    };
  }

  let lo = zDomain?.[0] ?? Infinity;
  let hi = zDomain?.[1] ?? -Infinity;
  if (zDomain === undefined) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const v = z[j][i];
        if (!Number.isFinite(v)) continue;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
      lo = 0;
      hi = 1;
    }
  }
  const span = hi - lo || 1;

  const positions = new Float32Array(nx * ny * 3);
  const colors = new Float32Array(nx * ny * 3);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const raw = z[j][i];
      const v = Number.isFinite(raw) ? Math.min(hi, Math.max(lo, raw)) : lo;
      const o = (j * nx + i) * 3;
      positions[o] = xs[i];
      // three.js treats y as up, so the scalar field becomes the y axis and
      // the grid's second axis becomes depth.
      positions[o + 1] = v;
      positions[o + 2] = ys[j];
      const [r, g, b] = viridisRgb((v - lo) / span);
      colors[o] = r / 255;
      colors[o + 1] = g / 255;
      colors[o + 2] = b / 255;
    }
  }

  const indices = new Uint32Array((nx - 1) * (ny - 1) * 6);
  let k = 0;
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      const b = a + 1;
      const c = a + nx;
      const d = c + 1;
      indices[k++] = a;
      indices[k++] = c;
      indices[k++] = b;
      indices[k++] = b;
      indices[k++] = c;
      indices[k++] = d;
    }
  }

  return { positions, colors, indices, zRange: [lo, hi] };
}

/** Vertices of a plane `z = a + b·x + c·y` over a rectangle, as two triangles. */
export function buildPlane(
  a: number,
  b: number,
  c: number,
  xDomain: [number, number],
  yDomain: [number, number],
): Float32Array {
  const at = (x: number, y: number) => [x, a + b * x + c * y, y];
  const [x0, x1] = xDomain;
  const [y0, y1] = yDomain;
  const corners = [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
  const tri = [corners[0], corners[1], corners[2], corners[0], corners[2], corners[3]];
  return new Float32Array(tri.flat());
}
