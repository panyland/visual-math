/**
 * Numeric readouts.
 *
 * Values are rendered in a monospace grid with fixed decimals so a number does
 * not jitter sideways as it updates during a drag, which is otherwise the most
 * distracting thing on the screen.
 */

export interface ReadoutItem {
  label: string;
  value: number | string;
  /** Decimals for numeric values. */
  decimals?: number;
  /** Muted rendering for secondary quantities. */
  muted?: boolean;
  unit?: string;
}

export function formatValue(value: number | string, decimals = 4): string {
  if (typeof value === 'string') return value;
  if (!Number.isFinite(value)) return '—';
  const m = Math.abs(value);
  if (m !== 0 && (m >= 1e5 || m < 1e-4)) return value.toExponential(2);
  return value.toFixed(decimals);
}

export function Readout({ items }: { items: ReadoutItem[] }) {
  return (
    <div className="readout">
      {items.map((it) => (
        <div className={`readout-item${it.muted ? ' muted' : ''}`} key={it.label}>
          <span className="readout-label">{it.label}</span>
          <span className="readout-value">
            {formatValue(it.value, it.decimals)}
            {it.unit ? <span className="readout-unit">{it.unit}</span> : null}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Render a polynomial in the usual descending-power notation. */
export function polynomialText(coefficients: readonly number[], decimals = 3): string {
  const terms: string[] = [];
  for (let k = coefficients.length - 1; k >= 0; k--) {
    const c = coefficients[k];
    if (!Number.isFinite(c)) continue;
    if (Math.abs(c) < 5e-4 && coefficients.length > 1 && k !== 0) continue;
    const sign = c < 0 ? '−' : terms.length ? '+' : '';
    const mag = Math.abs(c).toFixed(decimals);
    const power = k === 0 ? '' : k === 1 ? 'x' : `x^${k}`;
    terms.push(`${sign} ${mag}${power ? '·' + power : ''}`.trim());
  }
  return terms.length ? `y = ${terms.join(' ')}` : 'y = 0';
}

export interface CoefficientRow {
  label: string;
  value: number;
  /** One entry per standard-error column, in the order of `columns`. */
  errors: (number | undefined)[];
}

/**
 * Coefficients against several standard-error estimates side by side.
 *
 * A flat row of tiles cannot show this: the point is the *comparison* between
 * columns for the same coefficient, which only reads as a grid.
 */
export function CoefficientTable({
  columns,
  rows,
  caption,
}: {
  columns: string[];
  rows: CoefficientRow[];
  caption?: string;
}) {
  return (
    <div className="table-wrap">
      <table className="coef-table">
        <thead>
          <tr>
            <th scope="col">coefficient</th>
            <th scope="col">estimate</th>
            {columns.map((c) => (
              <th scope="col" key={c}>
                se ({c})
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              <td>{formatValue(r.value, 4)}</td>
              {r.errors.map((e, i) => (
                <td key={columns[i]}>{e === undefined ? '—' : formatValue(e, 4)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {caption && <div className="table-caption">{caption}</div>}
    </div>
  );
}
