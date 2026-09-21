/**
 * Application frame: a list of visualizations on the left, the selected one on
 * the right with its generated control panel.
 *
 * Parameter state lives here, one bag per module, so switching away and back
 * keeps a module exactly where it was left. Folded control groups are kept the
 * same way and for the same reason.
 *
 * The frame is height-locked and never scrolls as a whole. The plot is the
 * product, so nothing the reader does to reach a control is allowed to move
 * it: the panel's controls scroll inside themselves under a heading that stays
 * put, the stage's tail scrolls inside itself, and the key opens over the top
 * rather than pushing anything down.
 */

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Controls } from './controls/Controls';
import { Legend, Symbols } from './Explain';
import { Sheet } from './Sheet';
import { modules } from '../viz/registry';
import { categoryOrder, type AnyVizModule } from '../viz/types';

type ParamBag = Record<string, unknown>;

function moduleFromHash(): AnyVizModule | undefined {
  const id = window.location.hash.replace(/^#\/?/, '');
  return modules.find((m) => m.id === id);
}

export function AppShell() {
  const [activeId, setActiveId] = useState<string>(() => moduleFromHash()?.id ?? modules[0].id);
  const [paramsById, setParamsById] = useState<Record<string, ParamBag>>(() =>
    Object.fromEntries(modules.map((m) => [m.id, { ...m.defaults }])),
  );
  const [foldedById, setFoldedById] = useState<Record<string, Record<string, boolean>>>({});
  const [keyOpen, setKeyOpen] = useState(false);

  // Keep the hash in step so a particular visualization can be linked directly.
  useEffect(() => {
    if (window.location.hash.replace(/^#\/?/, '') !== activeId) {
      window.history.replaceState(null, '', `#/${activeId}`);
    }
  }, [activeId]);

  useEffect(() => {
    const onHash = () => {
      const m = moduleFromHash();
      if (m) setActiveId(m.id);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const active = useMemo(
    () => modules.find((m) => m.id === activeId) ?? modules[0],
    [activeId],
  );

  const params = paramsById[active.id];
  const folded = foldedById[active.id] ?? {};

  const set = useCallback(
    (patch: ParamBag) => {
      setParamsById((prev) => ({ ...prev, [active.id]: { ...prev[active.id], ...patch } }));
    },
    [active.id],
  );

  const reset = useCallback(() => {
    setParamsById((prev) => ({ ...prev, [active.id]: { ...active.defaults } }));
  }, [active]);

  const toggleGroup = useCallback(
    (group: string) => {
      setFoldedById((prev) => {
        const mine = prev[active.id] ?? {};
        return { ...prev, [active.id]: { ...mine, [group]: !mine[group] } };
      });
    },
    [active.id],
  );

  // The key describes the module on screen, so switching module while it is
  // open would leave the reader looking at the wrong key.
  useEffect(() => setKeyOpen(false), [activeId]);

  const grouped = useMemo(() => {
    return categoryOrder
      .map((c) => ({ category: c, items: modules.filter((m) => m.category === c) }))
      .filter((g) => g.items.length > 0);
  }, []);

  const View = active.View;

  return (
    <div className="app">
      <nav className="sidebar">
        <div className="brand">Visual Math</div>
        {grouped.map((g) => (
          <div className="nav-group" key={g.category}>
            <div className="nav-category">{g.category}</div>
            {g.items.map((m) => (
              <button
                type="button"
                key={m.id}
                className={`nav-item${m.id === active.id ? ' active' : ''}`}
                onClick={() => setActiveId(m.id)}
              >
                {m.title}
              </button>
            ))}
          </div>
        ))}
      </nav>

      <main className="main">
        <header className="main-header">
          <h1>{active.title}</h1>
          <button type="button" className="key-button" onClick={() => setKeyOpen(true)}>
            key
          </button>
        </header>
        <div className="main-body">
          <section className="stage">
            {/* Remounting on module change keeps one module's internal state
                from leaking into the next. Modules that carry a heavy
                dependency load lazily, so the boundary is needed here. */}
            <Suspense fallback={<div className="note">Loading…</div>}>
              <View key={active.id} params={params} set={set} />
            </Suspense>
          </section>
          <aside className="panel">
            <div className="panel-header">
              <span>Parameters</span>
              <button type="button" className="link" onClick={reset}>
                reset
              </button>
            </div>
            <div className="panel-scroll">
              <Controls
                specs={active.params}
                values={params}
                onChange={set}
                folded={folded}
                onToggleGroup={toggleGroup}
              />
            </div>
          </aside>
        </div>
      </main>

      <Sheet open={keyOpen} title={active.title} onClose={() => setKeyOpen(false)}>
        <p className="sheet-blurb">{active.blurb}</p>
        {active.legend && <Legend items={active.legend} params={params} />}
        {active.symbols && <Symbols items={active.symbols} params={params} />}
        {active.seeAlso && active.seeAlso.length > 0 && (
          <section className="explain">
            <h2>See also</h2>
            <ul className="see-also">
              {active.seeAlso.map((link) => {
                const target = modules.find((m) => m.id === link.id);
                if (!target) return null;
                return (
                  <li key={link.id}>
                    <button
                      type="button"
                      className="link"
                      onClick={() => {
                        setKeyOpen(false);
                        setActiveId(link.id);
                      }}
                    >
                      {target.title}
                    </button>
                    <span>{link.why}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </Sheet>
    </div>
  );
}
