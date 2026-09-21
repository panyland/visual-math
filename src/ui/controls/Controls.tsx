/**
 * Renders a module's `ParamSpec[]` into a control panel.
 *
 * This is the only place a slider or a dropdown is built. A new visualization
 * gets its whole panel for free by declaring parameters.
 *
 * Controls are gathered into the groups their specs name, and each group folds
 * away behind its heading. Nothing is folded until the reader folds it: the
 * panel opens showing everything, and hiding a section is a choice rather than
 * a puzzle. The transformations module declares twenty-three parameters, which
 * is more than one screen of column however tightly they are packed, so being
 * able to put the matrix away while working the target vector is the
 * difference between a usable panel and a long scroll.
 */

import type { ParamSpec } from '../../viz/types';

interface ControlsProps {
  specs: ParamSpec[];
  values: Record<string, unknown>;
  onChange: (patch: Record<string, unknown>) => void;
  /** Group names the reader has folded away. */
  folded: Record<string, boolean>;
  onToggleGroup: (group: string) => void;
}

function decimalsOf(step: number): number {
  const s = String(step);
  const dot = s.indexOf('.');
  return dot < 0 ? 0 : s.length - dot - 1;
}

/** Ungrouped controls come first; a group appears where its first control does. */
function groupSpecs(specs: ParamSpec[]): { name: string; items: ParamSpec[] }[] {
  const out: { name: string; items: ParamSpec[] }[] = [];
  for (const spec of specs) {
    const name = spec.group ?? '';
    const last = out[out.length - 1];
    if (last && last.name === name) last.items.push(spec);
    else out.push({ name, items: [spec] });
  }
  return out;
}

export function Controls({ specs, values, onChange, folded, onToggleGroup }: ControlsProps) {
  // Hidden controls are filtered out before grouping, so a group whose every
  // control is hidden by the current parameters prints no heading at all.
  const visible = specs.filter((s) => !s.visibleWhen || s.visibleWhen(values));

  return (
    <div className="controls">
      {groupSpecs(visible).map((group) => {
        const isFolded = Boolean(group.name && folded[group.name]);
        return (
          <section className="control-section" key={group.name || '(ungrouped)'}>
            {group.name && (
              <button
                type="button"
                className="control-group"
                aria-expanded={!isFolded}
                onClick={() => onToggleGroup(group.name)}
              >
                <span className={`control-chevron${isFolded ? ' folded' : ''}`} aria-hidden="true">
                  ▾
                </span>
                {group.name}
              </button>
            )}
            {!isFolded &&
              group.items.map((spec) => (
                <div className="control" key={spec.key}>
                  {renderControl(spec, values, onChange)}
                  {spec.hint && <div className="control-hint">{spec.hint}</div>}
                </div>
              ))}
          </section>
        );
      })}
    </div>
  );
}

function renderControl(
  spec: ParamSpec,
  values: Record<string, unknown>,
  onChange: (patch: Record<string, unknown>) => void,
) {
  switch (spec.kind) {
    case 'slider': {
      const value = Number(values[spec.key] ?? spec.min);
      const decimals = spec.decimals ?? decimalsOf(spec.step);
      return (
        <>
          <label className="control-label" htmlFor={spec.key}>
            <span>{spec.label}</span>
            <span className="control-value">{value.toFixed(decimals)}</span>
          </label>
          <input
            id={spec.key}
            type="range"
            min={spec.min}
            max={spec.max}
            step={spec.step}
            value={value}
            onChange={(e) => onChange({ [spec.key]: Number(e.target.value) })}
          />
        </>
      );
    }

    case 'toggle': {
      const value = Boolean(values[spec.key]);
      return (
        <label className="control-toggle">
          <input
            type="checkbox"
            checked={value}
            onChange={(e) => onChange({ [spec.key]: e.target.checked })}
          />
          <span>{spec.label}</span>
        </label>
      );
    }

    case 'select': {
      const value = String(values[spec.key] ?? spec.options[0]?.value ?? '');
      return (
        <>
          <label className="control-label" htmlFor={spec.key}>
            <span>{spec.label}</span>
          </label>
          <select
            id={spec.key}
            value={value}
            onChange={(e) => onChange({ [spec.key]: e.target.value })}
          >
            {spec.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </>
      );
    }

    case 'number': {
      const value = Number(values[spec.key] ?? 0);
      return (
        <>
          <label className="control-label" htmlFor={spec.key}>
            <span>{spec.label}</span>
          </label>
          <input
            id={spec.key}
            type="number"
            min={spec.min}
            max={spec.max}
            step={spec.step ?? 1}
            value={value}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (Number.isFinite(n)) onChange({ [spec.key]: n });
            }}
          />
        </>
      );
    }

    case 'action': {
      // The value is a click counter, so a module can react by watching it change.
      const count = Number(values[spec.key] ?? 0);
      return (
        <button type="button" onClick={() => onChange({ [spec.key]: count + 1 })}>
          {spec.label}
        </button>
      );
    }
  }
}
