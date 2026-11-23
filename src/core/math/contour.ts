/**
 * Level sets of a scalar field sampled on a grid, by marching squares.
 *
 * Pure, no DOM. The grid matches `HeatmapLayer`: `z[j][i]` is the value at
 * x_i = x0 + i·dx, y_j = y0 + j·dy across the two domains. The output is loose
 * segments, ready for a `segments` plot layer; they join up into curves on
 * screen without being chained.
 */

export interface Segments {
  x1: number[];
  y1: number[];
  x2: number[];
  y2: number[];
}

export function contourSegments(
  z: readonly (readonly number[])[],
  xDomain: [number, number],
  yDomain: [number, number],
  level: number,
): Segments {
  const out: Segments = { x1: [], y1: [], x2: [], y2: [] };
  const ny = z.length;
  const nx = ny ? z[0].length : 0;
  if (nx < 2 || ny < 2) return out;
  const dx = (xDomain[1] - xDomain[0]) / (nx - 1);
  const dy = (yDomain[1] - yDomain[0]) / (ny - 1);
  const X = (i: number) => xDomain[0] + i * dx;
  const Y = (j: number) => yDomain[0] + j * dy;
  // Where the level crosses the edge between two corners, by linear interpolation.
  const t = (a: number, b: number) => (level - a) / (b - a);
  const seg = (p: [number, number], q: [number, number]) => {
    out.x1.push(p[0]);
    out.y1.push(p[1]);
    out.x2.push(q[0]);
    out.y2.push(q[1]);
  };

  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = z[j][i]; // bottom left
      const b = z[j][i + 1]; // bottom right
      const c = z[j + 1][i + 1]; // top right
      const d = z[j + 1][i]; // top left
      const code = (a > level ? 1 : 0) | (b > level ? 2 : 0) | (c > level ? 4 : 0) | (d > level ? 8 : 0);
      if (code === 0 || code === 15) continue;
      const bottom: [number, number] = [X(i) + t(a, b) * dx, Y(j)];
      const right: [number, number] = [X(i + 1), Y(j) + t(b, c) * dy];
      const top: [number, number] = [X(i) + t(d, c) * dx, Y(j + 1)];
      const left: [number, number] = [X(i), Y(j) + t(a, d) * dy];
      switch (code) {
        case 1:
        case 14:
          seg(left, bottom);
          break;
        case 2:
        case 13:
          seg(bottom, right);
          break;
        case 3:
        case 12:
          seg(left, right);
          break;
        case 4:
        case 11:
          seg(right, top);
          break;
        case 6:
        case 9:
          seg(bottom, top);
          break;
        case 7:
        case 8:
          seg(left, top);
          break;
        default: {
          // 5 or 10, a saddle: the centre value decides which corners connect.
          const centreHigh = (a + b + c + d) / 4 > level;
          if ((code === 5) === centreHigh) {
            seg(left, top);
            seg(bottom, right);
          } else {
            seg(left, bottom);
            seg(right, top);
          }
        }
      }
    }
  }
  return out;
}
