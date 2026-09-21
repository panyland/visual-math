/**
 * The contract every visualization implements.
 *
 * A module declares its parameters; the shell turns that declaration into a
 * control panel, owns the parameter state, and passes it back down. A module's
 * `View` is therefore a pure function of its params — no local slider state to
 * keep in sync, and no two modules building the same controls twice.
 */

import type { ComponentType } from 'react';

/**
 * The seven areas the library is growing into. See the Roadmap in README.md for
 * the modules planned under each.
 *
 * Most of these are empty today, which renders as nothing at all — the sidebar
 * only shows a category that has modules in it. They are declared up front so
 * that a new module has an obvious home rather than inventing a category of its
 * own, and so the order the reader meets them in is a decision rather than an
 * accident.
 */
export type Category =
  | 'Linear Algebra'
  | 'Multivariable Calculus'
  | 'Probability'
  | 'Regression'
  | 'Classification'
  | 'Optimization'
  | 'Signals & Systems';

// Linear algebra first: every other area draws on it.
export const categoryOrder: Category[] = [
  'Linear Algebra',
  'Multivariable Calculus',
  'Probability',
  'Regression',
  'Classification',
  'Optimization',
  'Signals & Systems',
];

interface ParamBase {
  /** Key into the module's params object. */
  key: string;
  label: string;
  /** One short line shown under the control. */
  hint?: string;
  /** Hide the control unless this predicate passes, for dependent options. */
  visibleWhen?: (params: Record<string, unknown>) => boolean;
  /**
   * Heading this control sits under. Controls are shown in the order given,
   * with a heading printed each time the group changes, so a long panel stays
   * readable without anything to open and close.
   */
  group?: string;
}

export interface SliderParam extends ParamBase {
  kind: 'slider';
  min: number;
  max: number;
  step: number;
  /** Decimals in the value readout; inferred from `step` when omitted. */
  decimals?: number;
}

export interface ToggleParam extends ParamBase {
  kind: 'toggle';
}

export interface SelectParam extends ParamBase {
  kind: 'select';
  options: { value: string; label: string }[];
}

export interface NumberParam extends ParamBase {
  kind: 'number';
  min?: number;
  max?: number;
  step?: number;
}

/** A button. The module reads `params[key]` as a counter that increments on click. */
export interface ActionParam extends ParamBase {
  kind: 'action';
}

export type ParamSpec = SliderParam | ToggleParam | SelectParam | NumberParam | ActionParam;

/**
 * One mark on a plot: how it is drawn and what it means.
 *
 * Every mark a module draws gets an entry. The reader should never have to
 * guess what a colour stands for, and a module should never have to explain it
 * in a paragraph underneath.
 */
export interface LegendItem {
  /** Palette role from `src/core/color.ts`, such as 'data', 'fit', 'residual'. */
  color: string;
  mark: 'dot' | 'hollow' | 'line' | 'dashed' | 'band' | 'stem' | 'surface';
  label: string;
  /** One short sentence in plain words. */
  meaning: string;
  /** Drop the entry when the mark is switched off, so the key matches the screen. */
  visibleWhen?: (params: Record<string, unknown>) => boolean;
}

/** One quantity in a readout or table, and what it means. */
export interface SymbolItem {
  symbol: string;
  meaning: string;
  visibleWhen?: (params: Record<string, unknown>) => boolean;
}

export interface ViewProps<P> {
  params: P;
  set: (patch: Partial<P>) => void;
}

export interface VizModule<P extends Record<string, unknown> = Record<string, unknown>> {
  /** Stable identifier; also the URL hash. */
  id: string;
  title: string;
  category: Category;
  /** One sentence saying what the reader should notice. */
  blurb: string;
  params: ParamSpec[];
  defaults: P;
  /** Every mark drawn on this module's plots. */
  legend?: LegendItem[];
  /** Every quantity shown in this module's readouts and tables. */
  symbols?: SymbolItem[];
  /**
   * Other modules that are this one in different clothes.
   *
   * The library is meant to be a web of connected ideas rather than a list of
   * separate pictures, and the connections only land if they are said out loud:
   * least squares *is* projection onto a column space, an error surface *is* a
   * quadratic form, Fourier *is* a change of basis.
   */
  seeAlso?: { id: string; why: string }[];
  View: ComponentType<ViewProps<P>>;
}

/**
 * A module as the shell sees it, with the parameter shape erased.
 *
 * The shell handles a heterogeneous list, so it cannot know each module's
 * parameter type — but `defineViz` has already checked that type inside the
 * module, which is where a mistake would actually be made.
 */
export type AnyVizModule = Omit<VizModule, 'View' | 'defaults'> & {
  defaults: Record<string, unknown>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  View: ComponentType<ViewProps<any>>;
};

/**
 * Identity helper that pins the parameter type to the shape of `defaults`, so
 * a typo in a `View` referencing `params.degre` is a compile error.
 */
export function defineViz<P extends Record<string, unknown>>(m: VizModule<P>): VizModule<P> {
  return m;
}
