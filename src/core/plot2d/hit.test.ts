import { describe, expect, it } from 'vitest';
import type { Layer } from './layers';
import { handleLayers } from './hit';

const line = (n: number): Layer => ({ kind: 'polyline', xs: [0, n], ys: [0, n] });
const ball: Layer = { kind: 'points', xs: [1], ys: [1], draggable: true, onDrag: () => {} };
const handles: Layer = { kind: 'points', xs: [0, 2], ys: [0, 2], draggable: true, onDrag: () => {} };
const tip: Layer = { kind: 'arrow', x1: 0, y1: 0, x2: 1, y2: 1, draggable: true, onDrag: () => {} };

describe('handleLayers', () => {
  it('lists only the layers that can be dragged, in drawing order', () => {
    expect(handleLayers([line(1), handles, line(2), tip, { kind: 'points', xs: [0], ys: [0] }, ball])).toEqual([1, 3, 5]);
  });

  it('keeps a handle findable when layers before it come and go', () => {
    // The work-along-a-curve bug: one coloured run per sign of F·T sits before
    // the ball, so a sign change mid-drag adds a layer and shifts its index.
    const before = [line(1), handles, line(2), ball];
    const after = [line(1), handles, line(2), line(3), ball];
    const grabbed = handleLayers(before).indexOf(3);
    expect(after[handleLayers(after)[grabbed]]).toBe(ball);
  });
});
