/** Where the tab draws, shared by the view and the legend that states the arrow scale. */

import type { Field } from '../calculus/fields';
import { arrowScale, type Box } from './flow';

/** The square that is always on screen; a wide plot shows more x beside it. */
export const VIEW: Box = { x: [-2, 2], y: [-2, 2] };

/** Where arrows, streamlines and the colour wash are computed: past the edges of any plot shape. */
export const REACH: Box = { x: [-6, 6], y: [-6, 6] };

/** Distance between neighbouring arrows. */
export const SPACING = 0.4;

/** Longest an arrow may be drawn over the always-visible square. */
const ROOM = 0.36;

export const scaleFor = (field: Field) => arrowScale(field, VIEW, SPACING, ROOM);

/** "at 1/8 of its true length", "at its true length", "at twice its true length". */
export function scalePhrase(field: Field): string {
  const { scale, text } = scaleFor(field);
  if (scale === 1) return 'at its true length';
  if (scale === 2) return 'at twice its true length';
  return `at ${text} of its true length`;
}
