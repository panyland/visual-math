/**
 * The integral written out, with live numbers, under the plots.
 *
 * Plain text in the page's equation style. Pieces of it are coloured to match
 * the marks they name, so "s(t)" in the formula is the same green as the
 * traced path and the shaded area it measures.
 */

import type { ReactNode } from 'react';
import { resolveColor } from '../../core/color';

/** One line of formula. Children are text, `Mark`s and `Integral`s. */
export function Formula({ children }: { children: ReactNode }) {
  return <div className="equation formula">{children}</div>;
}

/** Text in a palette role's colour (or any CSS colour), matching a mark on a plot. */
export function Mark({ color, children }: { color: string; children: ReactNode }) {
  return <span style={{ color: resolveColor(color, 'text') }}>{children}</span>;
}

/** Space between two statements on one line, such as "so far" and "total". */
export function FormulaGap() {
  return <span className="formula-gap" />;
}

/** An integral sign with its limits, ∫ with `from` below and `to` above. */
export function Integral({ from, to }: { from: ReactNode; to: ReactNode }) {
  return (
    <span className="formula-integral">
      ∫
      <span className="formula-limits">
        <sup>{to}</sup>
        <sub>{from}</sub>
      </span>
    </span>
  );
}
