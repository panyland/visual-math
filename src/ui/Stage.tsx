/**
 * The layout of a module's own area: what stays put, and what may scroll.
 *
 * The visualization is the product, so it is never allowed to leave the
 * screen. That rules out one long scrolling column — reaching a control at the
 * bottom of it would carry the plot away with it, which is exactly the fault
 * this component exists to remove.
 *
 * Two regions, and the rule for choosing between them is simple:
 *
 * - `pinned` is the plot and everything whose *value* changes as the reader
 *   moves a control: the readout tiles, the equation lines, the sentence that
 *   says what the numbers mean. These have to be legible at the same moment as
 *   the picture they describe, so they never scroll. The filling plot takes
 *   whatever height is left after them.
 * - `scrolling` is everything that is an *additional view* rather than a live
 *   commentary: coefficient tables, secondary plots, their labels. There can be
 *   a lot of it — the straight-line module draws three extra plots at once —
 *   so it gets a bounded strip of its own with its own scrollbar.
 *
 * A module with nothing in the second category omits it and the element is not
 * rendered at all.
 */

import type { ReactNode } from 'react';

export interface StageProps {
  /** The plot, then the numbers and words that read with it. Never scrolls. */
  pinned: ReactNode;
  /** Tables and secondary plots. Bounded height, scrolls on its own. */
  scrolling?: ReactNode;
}

export function Stage({ pinned, scrolling }: StageProps) {
  return (
    <>
      <div className="stage-pinned">{pinned}</div>
      {scrolling ? <div className="stage-scroll">{scrolling}</div> : null}
    </>
  );
}
