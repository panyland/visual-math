/**
 * Layer descriptors for the 3D plot.
 *
 * Same contract as `plot2d/layers.ts`: a layer is a plain object, never a
 * component, so a visualization stays a pure function of its state and the
 * renderer owns no data of its own.
 */

export interface Scatter3DLayer {
  kind: 'scatter';
  xs: readonly number[];
  ys: readonly number[];
  /** The response. */
  zs: readonly number[];
  color?: string;
  /** Base radius in scene units. */
  radius?: number;
  /** Per-point multiplier on the radius, used to show weights. */
  sizes?: readonly number[];
  draggable?: boolean;
  /** Called with the new response value while a point is being dragged. */
  onDragZ?: (index: number, z: number) => void;
}

/** A plane `z = a + b·x + c·y`, drawn across the whole box. */
export interface PlaneLayer {
  kind: 'plane';
  a: number;
  b: number;
  c: number;
  color?: string;
  opacity?: number;
  /** Draw as a wireframe grid rather than a filled surface. */
  wireframe?: boolean;
}

/** A height field over a grid, via `buildSurface`. */
export interface Surface3DLayer {
  kind: 'surface';
  xs: readonly number[];
  ys: readonly number[];
  z: readonly (readonly number[])[];
  opacity?: number;
  /**
   * Keep a translucent surface out of the depth buffer, so a solid drawn under
   * or against it still shows through instead of being hidden or striped.
   */
  seeThrough?: boolean;
}

/** Vertical segments, one per point — residual sticks down to a fitted surface. */
export interface SticksLayer {
  kind: 'sticks';
  xs: readonly number[];
  ys: readonly number[];
  z1: readonly number[];
  z2: readonly number[];
  color?: string;
  opacity?: number;
}

/**
 * A vector drawn as a shaft with a cone head.
 *
 * Coordinates are in data space, so an arrow stretches with the axes the same
 * way the scene does. The head is sized in scene units, which keeps it in
 * proportion to the box rather than to the data.
 */
export interface Arrow3DLayer {
  kind: 'arrow';
  /** Start, in data coordinates. Defaults to the origin. */
  from?: [number, number, number];
  /** Tip, in data coordinates: `[x, y, response]`. */
  to: [number, number, number];
  color?: string;
  /** Shaft radius in scene units. */
  radius?: number;
  label?: string;
  opacity?: number;
}

/** Arbitrary line segments in data space, for a transformed grid. */
export interface Segments3DLayer {
  kind: 'segments';
  /** Flat list of endpoint pairs: `[[x1,y1,z1],[x2,y2,z2], ...]`. */
  points: readonly [number, number, number][];
  color?: string;
  opacity?: number;
}

/**
 * An explicit triangle mesh in data space, for a shape with no simpler
 * description — the parallelepiped a transformation carries the unit cube to.
 */
export interface Mesh3DLayer {
  kind: 'mesh';
  /** Vertices in data coordinates. */
  vertices: readonly [number, number, number][];
  /** Triangle indices into `vertices`. */
  indices: readonly number[];
  color?: string;
  opacity?: number;
  /** Draw the triangle edges as lines too. */
  edges?: boolean;
  /**
   * Smallest angle in degrees between two faces for their shared edge to be
   * drawn. A curved wall built from flat facets would otherwise draw a line at
   * every facet and read as a cage; raising this keeps only the real corners.
   */
  edgeAngle?: number;
}

/** The boxed axes, their ticks and their labels. */
export interface BoxLayer {
  kind: 'box';
  xLabel?: string;
  yLabel?: string;
  zLabel?: string;
}

export type Layer3D =
  | Scatter3DLayer
  | PlaneLayer
  | Surface3DLayer
  | SticksLayer
  | Arrow3DLayer
  | Segments3DLayer
  | Mesh3DLayer
  | BoxLayer;
