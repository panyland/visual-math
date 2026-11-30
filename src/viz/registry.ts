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
import eigenvectors from './eigenvectors';
import fourSubspaces from './four-subspaces';
import svdPca from './svd-pca';
import hessian from './hessian';
import parametricCurves from './parametric-curves';
import vectorFields from './vector-fields';
import workIntegral from './work-integral';
import fluxIntegral from './flux-integral';
import samplingDistributions from './sampling-distributions';
import jointDistributions from './joint-distributions';
import linearRegression2d from './linear-regression-2d';
import polynomialRegression from './polynomial-regression';
import samplingAliasing from './sampling-aliasing';
import convolution from './convolution';
import fourier from './fourier';
import laplace from './laplace';
import gradientDescent from './gradient-descent';
import constrainedOptimization from './constrained-optimization';

export const modules: AnyVizModule[] = [
  linearTransformations,
  eigenvectors,
  fourSubspaces,
  svdPca,
  parametricCurves,
  vectorFields,
  workIntegral,
  fluxIntegral,
  hessian,
  samplingDistributions,
  jointDistributions,
  linearRegression2d,
  polynomialRegression,
  samplingAliasing,
  convolution,
  fourier,
  laplace,
  gradientDescent,
  constrainedOptimization,
];
