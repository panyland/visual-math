/**
 * Every visualization the app knows about.
 *
 * Adding one: create `src/viz/<id>/` with an `index.ts` default-exporting a
 * `defineViz({...})` and a `View.tsx`, then add the import and one line here.
 * Nothing else in the app needs to change — the sidebar entry, the control
 * panel and the deep link all follow from the module definition.
 */

import type { AnyVizModule } from './types';
import linearTransformations from './linear-transformations';
import integrals from './integrals';
import linearRegression2d from './linear-regression-2d';
import linearRegression3d from './linear-regression-3d';
import polynomialRegression from './polynomial-regression';

export const modules: AnyVizModule[] = [
  linearTransformations,
  integrals,
  linearRegression2d,
  linearRegression3d,
  polynomialRegression,
];
