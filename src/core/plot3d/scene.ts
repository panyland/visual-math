/**
 * The mapping between data coordinates and scene coordinates.
 *
 * The 3D analogue of `plot2d/viewport.ts`, and pure for the same reason: the
 * transform is the part worth testing, and it has nothing to do with WebGL.
 *
 * Each axis is scaled independently onto a fixed box. A response spanning
 * hundreds of units against a predictor spanning five would otherwise render
 * as a vertical wall, and no amount of orbiting makes that readable.
 *
 * Axis convention: three.js has Y up, so the **response becomes scene Y** and
 * the second predictor becomes depth (scene Z). `buildSurface` in `surface.ts`
 * already writes its vertices this way.
 */

export interface Scene3DScale {
  xDomain: [number, number];
  yDomain: [number, number];
  zDomain: [number, number];
  /** Half-extent of the rendered box on each axis. */
  half: number;
  /** Data (x, y, response) to scene (x, up, depth). */
  toScene(x: number, y: number, z: number): [number, number, number];
  /** Data to scene on one axis at a time, for building geometry piecemeal. */
  sceneX(x: number): number;
  sceneY(z: number): number;
  sceneZ(y: number): number;
  /** Scene height back to a response value, for dragging. */
  fromSceneY(sceneY: number): number;
}

/** A domain with no span would divide by zero; open it to a unit window instead. */
function safeDomain(d: [number, number]): [number, number] {
  const [lo, hi] = d;
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [-1, 1];
  if (Math.abs(hi - lo) < 1e-12) {
    const mid = (lo + hi) / 2;
    return [mid - 0.5, mid + 0.5];
  }
  return [lo, hi];
}

export function makeScale(
  xDomain: [number, number],
  yDomain: [number, number],
  zDomain: [number, number],
  half = 1,
): Scene3DScale {
  const xd = safeDomain(xDomain);
  const yd = safeDomain(yDomain);
  const zd = safeDomain(zDomain);

  const map = (v: number, d: [number, number]) => ((v - d[0]) / (d[1] - d[0]) - 0.5) * 2 * half;

  const sceneX = (x: number) => map(x, xd);
  const sceneY = (z: number) => map(z, zd);
  const sceneZ = (y: number) => map(y, yd);

  return {
    xDomain: xd,
    yDomain: yd,
    zDomain: zd,
    half,
    sceneX,
    sceneY,
    sceneZ,
    toScene: (x, y, z) => [sceneX(x), sceneY(z), sceneZ(y)],
    fromSceneY: (s) => zd[0] + (s / (2 * half) + 0.5) * (zd[1] - zd[0]),
  };
}
