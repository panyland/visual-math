/**
 * Layer descriptors for the 3D plot.
 *
 * Same contract as `plot2d/layers.ts`: a layer is a plain object, never a
 * component, so a visualization stays a pure function of its state and the
 * renderer owns no data of its own.
 *
 * Every coordinate is in data space as `[x, y, height]`. The renderer maps
 * height to scene "up", so a module never has to know three.js is Y-up.
 */

export type Point3 = readonly [number, number, number];

/** A height field over a grid, coloured by height. */
export interface Surface3DLayer {
  kind: 'surface';
  xs: readonly number[];
  ys: readonly number[];
  /** Row-major, `z[j][i]` at `(xs[i], ys[j])`, as `evalOnGrid` returns it. */
  z: readonly (readonly number[])[];
  opacity?: number;
}

/** Round markers. */
export interface Spheres3DLayer {
  kind: 'spheres';
  points: readonly Point3[];
  color?: string;
  /** Radius in scene units, where the box is 2 across. */
  radius?: number;
}

/**
 * A thick line through points, drawn as a tube.
 *
 * WebGL draws `LineBasicMaterial` at one pixel whatever width is asked for,
 * which is too thin for the curve a picture is about. A tube has real width.
 */
export interface Tube3DLayer {
  kind: 'tube';
  points: readonly Point3[];
  color?: string;
  /** Radius in scene units. */
  radius?: number;
  opacity?: number;
}

/** A vector drawn as a shaft with a cone head. */
export interface Arrow3DLayer {
  kind: 'arrow';
  from: Point3;
  to: Point3;
  color?: string;
  /** Shaft radius in scene units. */
  radius?: number;
  label?: string;
  opacity?: number;
}

/** Thin line segments, for contours and guides: `[[p, q], [p, q], …]`. */
export interface Segments3DLayer {
  kind: 'segments';
  pairs: readonly (readonly [Point3, Point3])[];
  color?: string;
  opacity?: number;
}

/** An explicit triangle mesh, for a shape with no simpler description. */
export interface Mesh3DLayer {
  kind: 'mesh';
  vertices: readonly Point3[];
  /** Triangle indices into `vertices`. */
  indices: readonly number[];
  color?: string;
  opacity?: number;
}

/** The boxed axes, their ticks and their labels. */
export interface BoxLayer {
  kind: 'box';
}

export type Layer3D =
  | Surface3DLayer
  | Spheres3DLayer
  | Tube3DLayer
  | Arrow3DLayer
  | Segments3DLayer
  | Mesh3DLayer
  | BoxLayer;
