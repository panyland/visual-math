/**
 * Colours used by the plotting layer.
 *
 * Plot colours are named by role rather than by hue so a module asks for
 * "the fit line" and stays consistent with every other module.
 */

export const palette = {
  bg: '#12141a',
  panel: '#1a1d26',
  grid: '#262a36',
  axis: '#4c5468',
  text: '#c7ccd8',
  muted: '#7a8298',

  data: '#4fa3ff',
  fit: '#ff8a3d',
  residual: '#e0567a',
  reference: '#5ad18f',
  highlight: '#ffd24a',
  secondary: '#a97bff',
  neutral: '#7a8298',
} as const;

export type ColorRole = keyof typeof palette;

/** Resolve a role name, or pass through anything the canvas already understands. */
export function resolveColor(c: string | undefined, fallback: ColorRole = 'data'): string {
  if (!c) return palette[fallback];
  return c in palette ? palette[c as ColorRole] : c;
}

/** Series colours for modules that draw an indexed family of curves. */
export const series = [
  palette.data,
  palette.fit,
  palette.reference,
  palette.secondary,
  palette.highlight,
  palette.residual,
];

export function seriesColor(i: number): string {
  return series[((i % series.length) + series.length) % series.length];
}

// Viridis, sampled at 16 stops and linearly interpolated. Perceptually uniform
// and readable for viewers with colour vision deficiency, which matters for
// error surfaces where the shape of the valley is the whole point.
const VIRIDIS: [number, number, number][] = [
  [68, 1, 84],
  [72, 26, 108],
  [71, 47, 125],
  [65, 68, 135],
  [57, 86, 140],
  [49, 104, 142],
  [42, 120, 142],
  [35, 136, 142],
  [31, 152, 139],
  [34, 168, 132],
  [53, 183, 121],
  [84, 197, 104],
  [122, 209, 81],
  [165, 219, 54],
  [210, 226, 27],
  [253, 231, 37],
];

/** Map `t` in [0, 1] to a viridis colour. Values outside the range are clamped. */
export function viridis(t: number): string {
  const u = t <= 0 ? 0 : t >= 1 ? 1 : t;
  const pos = u * (VIRIDIS.length - 1);
  const i = Math.min(Math.floor(pos), VIRIDIS.length - 2);
  const f = pos - i;
  const a = VIRIDIS[i];
  const b = VIRIDIS[i + 1];
  const r = Math.round(a[0] + (b[0] - a[0]) * f);
  const g = Math.round(a[1] + (b[1] - a[1]) * f);
  const bl = Math.round(a[2] + (b[2] - a[2]) * f);
  return `rgb(${r},${g},${bl})`;
}

/** Same as `viridis` but returning the raw channels, for typed-array image data. */
export function viridisRgb(t: number): [number, number, number] {
  const u = t <= 0 ? 0 : t >= 1 ? 1 : t;
  const pos = u * (VIRIDIS.length - 1);
  const i = Math.min(Math.floor(pos), VIRIDIS.length - 2);
  const f = pos - i;
  const a = VIRIDIS[i];
  const b = VIRIDIS[i + 1];
  return [
    Math.round(a[0] + (b[0] - a[0]) * f),
    Math.round(a[1] + (b[1] - a[1]) * f),
    Math.round(a[2] + (b[2] - a[2]) * f),
  ];
}

/** Add an alpha channel to a hex colour from the palette. */
export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

/**
 * A diverging colour map for signed quantities such as divergence and curl.
 *
 * `t` in [0, 1], with 0.5 as zero. Negative runs to the palette's blue and
 * positive to its orange, through the grid colour at the middle, so on this
 * dark background a value's size reads as brightness and its sign as hue. The
 * neutral end is dark on purpose: a region where nothing happens should recede,
 * not glow. Viridis cannot do this job, because it has no middle to mean zero.
 */
const DIVERGING_NEGATIVE: [number, number, number] = [79, 163, 255];
const DIVERGING_NEUTRAL: [number, number, number] = [38, 42, 54];
const DIVERGING_POSITIVE: [number, number, number] = [255, 138, 61];

export function divergingRgb(t: number): [number, number, number] {
  const u = t <= 0 ? 0 : t >= 1 ? 1 : t;
  const [end, f] = u < 0.5 ? [DIVERGING_NEGATIVE, (0.5 - u) * 2] : [DIVERGING_POSITIVE, (u - 0.5) * 2];
  return [
    Math.round(DIVERGING_NEUTRAL[0] + (end[0] - DIVERGING_NEUTRAL[0]) * f),
    Math.round(DIVERGING_NEUTRAL[1] + (end[1] - DIVERGING_NEUTRAL[1]) * f),
    Math.round(DIVERGING_NEUTRAL[2] + (end[2] - DIVERGING_NEUTRAL[2]) * f),
  ];
}

/** CSS form of `divergingRgb`, for canvas fills. */
export function diverging(t: number): string {
  const [r, g, b] = divergingRgb(t);
  return `rgb(${r},${g},${b})`;
}
