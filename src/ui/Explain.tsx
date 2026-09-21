/**
 * The key to a visualization: what each mark on the plot is, and what each
 * number in the readouts means.
 *
 * This exists so modules do not explain themselves in paragraphs. A reader
 * looking at an unfamiliar plot wants a lookup table, not an essay.
 */

import { resolveColor } from '../core/color';
import type { LegendItem, SymbolItem } from '../viz/types';

/**
 * A small drawing of the mark itself.
 *
 * Drawn rather than described, because "dashed green line" is exactly the kind
 * of thing the reader should be able to match by eye instead of by reading.
 */
function Swatch({ item }: { item: LegendItem }) {
  const c = resolveColor(item.color, 'data');
  const w = 26;
  const h = 14;
  const mid = h / 2;

  return (
    <svg className="swatch" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {item.mark === 'dot' && <circle cx={w / 2} cy={mid} r={4} fill={c} />}
      {item.mark === 'hollow' && (
        <circle cx={w / 2} cy={mid} r={4} fill="none" stroke={c} strokeWidth={2} />
      )}
      {item.mark === 'line' && (
        <line x1={1} y1={mid} x2={w - 1} y2={mid} stroke={c} strokeWidth={2.5} />
      )}
      {item.mark === 'dashed' && (
        <line
          x1={1}
          y1={mid}
          x2={w - 1}
          y2={mid}
          stroke={c}
          strokeWidth={2.5}
          strokeDasharray="5 4"
        />
      )}
      {item.mark === 'band' && <rect x={1} y={2} width={w - 2} height={h - 4} fill={c} opacity={0.3} />}
      {item.mark === 'stem' && (
        <>
          <line x1={7} y1={h - 2} x2={7} y2={4} stroke={c} strokeWidth={2} />
          <line x1={14} y1={h - 2} x2={14} y2={7} stroke={c} strokeWidth={2} />
          <line x1={21} y1={h - 2} x2={21} y2={2} stroke={c} strokeWidth={2} />
        </>
      )}
      {item.mark === 'surface' && (
        <polygon points={`1,${h - 2} ${w - 8},${h - 2} ${w - 1},3 8,3`} fill={c} opacity={0.45} />
      )}
    </svg>
  );
}

export function Legend({
  items,
  params,
}: {
  items: LegendItem[];
  params: Record<string, unknown>;
}) {
  const shown = items.filter((i) => !i.visibleWhen || i.visibleWhen(params));
  if (shown.length === 0) return null;
  return (
    <section className="explain">
      <h2>What you see</h2>
      <dl className="legend">
        {shown.map((i) => (
          <div className="legend-row" key={i.label}>
            <dt>
              <Swatch item={i} />
              <span className="legend-label">{i.label}</span>
            </dt>
            <dd>{i.meaning}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function Symbols({
  items,
  params,
}: {
  items: SymbolItem[];
  params: Record<string, unknown>;
}) {
  const shown = items.filter((i) => !i.visibleWhen || i.visibleWhen(params));
  if (shown.length === 0) return null;
  return (
    <section className="explain">
      <h2>Symbols</h2>
      <dl className="symbols">
        {shown.map((i) => (
          <div className="symbol-row" key={i.symbol}>
            <dt>{i.symbol}</dt>
            <dd>{i.meaning}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
