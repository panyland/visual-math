# Visual Math

Interactive visualizations for methods in mathematics, statistics, signal processing and
machine learning. Everything on screen is computed for real: the fits are solved, the
transforms are transformed, and the behaviour you see is emergent rather than drawn.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # math core unit tests
npm run build
```

## What is here

| Module | Shows |
| --- | --- |
| Linear maps and Ax = b | A matrix as a map between spaces of different size: 1 × 2, 2 × 1 and 2 × 2, with the line drawn as the x-axis inside the plane. Rank, image and null space, and why a system has one solution, none, or endlessly many |
| Eigenvectors | The directions a 2 × 2 leaves alone, the determinant as an area factor, and complex eigenvalues as rotation |
| Parametric curves | A point walking r(t), its velocity and acceleration, and arc length as the area under the speed graph. Same path at a different speed, same length |
| Vector fields | Arrows, streamlines and particles you drop in; divergence and curl as a colour wash, with a paddle wheel for spin |
| Work along a curve | ∫ F·dr as the area under F·r′(t) building up while the point walks the curve; the part of F along the path drawn as a projection |
| Flux across a curve | ∫ F·n ds the same way, with the part of F crossing the curve; net outflow through a closed curve |
| The Hessian and curvature | The surface sliced in any direction through a point curves by vᵀHv; the curvature rose shows the eigenvectors as the directions of extreme curvature and the eigenvalues as those curvatures. Bowl, dome, saddle, and the points where the test is silent |
| Sampling and the CLT | An estimate as a random variable: the same experiment repeated until the estimates pile up into a distribution of their own, narrowing by √n and going normal whatever shape the data came from — and the two cases where it does not |
| Linear regression | Least squares, the error surface it sits at the bottom of, varying noise, weighting, and three kinds of standard error |
| Polynomial regression | The bias-variance tradeoff, with training and held-out error side by side |
| Gradient descent | Gradient descent and momentum on one contour map: the zigzag and the 2/λmax step limit on a stretched bowl, with the error factor per step shown live |

The Fourier and histogram modules were removed to be rebuilt from a different starting
point. **Their maths is deliberately still here** — `src/core/math/fft.ts` and
`src/core/math/fourier.ts`, with their tests — so the rebuild starts from numerics already
pinned against NumPy. They currently have no caller. Do not delete them as dead code.

## Roadmap

Where this is going.

**2D first.** Every module is drawn in the plane. The 3D views (a regression plane, linear
maps in a 3D box, integrals as solids and curtains) were removed on 2026-09-21, together with
three.js. three.js returned on 2026-11-26 for constrained optimization, and then the Hessian, where the
surface's height is what the module is about. Everything that fits in the plane stays in the plane.

Seven categories, declared in `Category` in `src/viz/types.ts`; the
empty ones render as nothing until they have a module in them.

Two rules keep twenty subjects from becoming sixty tabs:

- **A module is a subject, not a picture.** Related ideas live inside one module behind
  toggles, the way weighted least squares lives inside linear regression.
- **Connections are stated, not implied.** Where two modules are the same idea in different
  clothes, each says so through `seeAlso`.

### Linear Algebra

First, because every other area draws on it.

- ~~**Linear maps and Ax = b**~~ — built, in 2D. 1 × 2, 2 × 1 and 2 × 2 in one plane, with the
  line drawn as the x-axis inside it so the squish and the lift are a single motion. Covers
  the column space, the null space, rank and nullity, and existence and uniqueness of solutions.
- ~~**Eigenvectors and the directions left alone**~~ — built, for the 2 × 2. Invariant lines,
  the determinant as an area factor, complex eigenvalues as rotation.
- ~~**The four subspaces**~~ — built. The row space and null space split the input, the
  column space and left null space split the output, and each pair meets at right angles.
- ~~**SVD and PCA**~~ — built. Any 2 × 2 as rotate, stretch, rotate; the singular values turn
  the unit circle into an ellipse. PCA is the same picture pointed at centred data.

### Multivariable Calculus

- **Scalar fields** — `f(x, y)` as a heatmap and its level sets, the gradient as steepest ascent,
  directional derivatives.
Split into one tab per subject on 2026-09-21. Every integral tab shares one picture: walk the
curve with t, and a strip graph under the plot shows the integrand against t, with the area
filling in as the integral. The formula is always on screen with live values. Shared code
lives in `src/viz/calculus/`.

- ~~**Parametric curves**~~ — built. Velocity, acceleration, speed, arc length.
- ~~**Vector fields**~~ — built. Streamlines, particles, divergence and curl.
- ~~**Work along a curve**~~ — built. Path dependence, and zero round a loop for a
  conservative field.
- ~~**Flux across a curve**~~ — built. Net outflow through a closed curve.
- **Conservative fields and potentials** — path independence and the fundamental theorem for
  line integrals.
- **Green's theorem and double integrals** — *deferred.* Integrals over a region wait until
  the curve-based tabs are settled.
- **Integrals, in space** — *deferred with the rest of 3D.* Surface integrals, volume
  integrals, the divergence theorem and Stokes.
- ~~**The Hessian and curvature**~~ — built, in 3D with a map beside it. The local quadratic
  model at a point, the slice along any direction with its curvature vᵀHv, the curvature rose,
  and ∇f(p + d) ≈ ∇f(p) + Hd.
- **Local approximation** — the Jacobian, and first-order Taylor for maps ℝ² → ℝ².

### Probability

- ~~**Joint distributions**~~ — built. The joint density as a heatmap with contours, the
  marginals on the edges, and a slice whose area fills in live as the marginal at that point;
  sweep it and the marginal is traced out. The conditional is the same slice renormalised,
  drawn over the other marginal so independence is a matter of matching shapes. Four
  densities: a correlated normal, two bumps, a ring (uncorrelated but dependent), and an
  independent product.
- **Covariance and the normal ellipse** — the ellipse axes are the eigenvectors of the
  covariance matrix, the lengths the square roots of its eigenvalues. Correlation and
  independence read straight off the picture.
- ~~**Sampling distributions and the central limit theorem**~~ — built. The population and the
  pile of estimates share one x axis, so σ/√n is seen rather than read; the predicted normal is
  drawn over the pile to be checked against it, and confidence intervals from single samples are
  stacked with the fraction that cover the truth counted live. Five populations, four statistics,
  including the two failures worth knowing: the Cauchy mean, which never settles, and the sample
  maximum, which is not an average and never goes normal.

### Regression

Built. Still to come:

- **Regularization geometry** — ridge and lasso as constraint balls, and why a corner makes
  lasso zero a coefficient.

### Classification

- **Logistic regression** — the sigmoid, the decision boundary, log-odds as a linear function.
  The missing rung between a linear model and a classifier.
- **Linear discriminant analysis** — class means, shared covariance, the projection direction
  that separates best.
- **Support vector machines** — margin, support vectors, slack, and the kernel lift.

### Optimization

- ~~**Gradient descent**~~ — built, on a contour map with a convergence strip. Step size
  against 2/λmax, the zigzag on a stretched bowl, momentum, the slow escape from a saddle, and
  ending in whichever well the start leads to.
- **More first-order variants** — Nesterov, RMSProp, Adam, batch against stochastic.
- ~~**Constrained optimization**~~ — built, and the first 3D module since 2D first. The
  objective is a surface, the constraint a trail lifted onto it, and the trail's height profile
  φ(s) is drawn underneath. ∇f splits at the walker into λ∇g and the part along the trail, which
  vanishes at the optimum, and φ″ splits into the surface's curvature along the trail plus the
  trail's own bend. That sum is the Lagrangian's Hessian along the tangent at a level point.
  Equality constraints only; inequalities (KKT) are still to come.

### Signals & Systems

The rebuild of what was deliberately removed, in dependency order.

- ~~**Sampling and aliasing**~~ — built. Every frequency folds into [0, fs/2]; a 9 Hz tone
  sampled at 10 Hz traces out 1 Hz.
- ~~**Convolution**~~ — built. Flip, slide, multiply, take the area. The same operation adds
  random variables and becomes multiplication in frequency.
- ~~**Fourier transform**~~ — built, as probing the signal with sinusoids: the total answers only
  at the frequencies the signal is made of.
- ~~**Laplace and the s-plane**~~ — built, as the Fourier probe allowed to grow or decay. Drag
  s = σ + jω over the plane and the strip, the running arrow and the slice along ω all follow;
  poles are where the probe undoes one of the signal's own modes, the region of convergence is
  where the running integral settles, and σ = 0 is the Fourier probe. How pole position
  dictates an impulse response belongs with transfer functions, below.
- **Transfer functions and frequency response** — Bode plots and resonance, driven by the
  pole-zero picture.
- **z-transform and digital filters** — the unit circle as the discrete s-plane.

### The connections worth naming

These are the spine of the library. Each should become a `seeAlso` link once both ends exist.

| this | is the same thing as |
| --- | --- |
| Least squares | projection onto the column space |
| The error surface | a quadratic form, whose conditioning is why gradient descent zigzags |
| The covariance ellipse | the eigenvectors of a symmetric matrix, and PCA |
| Fourier | a change of basis |
| Convolution | the sum of two random variables |
| Polynomial regression's extra columns | widening the column space |
| The SVM margin | a constrained optimum via Lagrange multipliers |
| Standard errors | a sampling distribution |

## Layout

```
src/
  core/
    math/      pure numerics, no DOM — the layer with the tests
    plot2d/    canvas plotting: viewport, axes, layers, hit testing
    color.ts   palette and the viridis colormap
  viz/         one folder per visualization, plus the registry
  ui/          shell, generated control panel, readouts and tables
```

The split that matters is `core/math` against everything else. Those files are pure
functions over plain arrays, they import nothing from React or the DOM, and they are the
only things under test. A bug in a formula shows up in `npm test`; a bug in a picture shows
up on screen.

## Adding a visualization

Create `src/viz/<your-id>/` with two files.

`index.ts` declares the module. The parameters listed here become the control panel, so
there are no sliders to wire up by hand:

```ts
import { defineViz } from '../types';
import { View } from './View';

export interface Params extends Record<string, unknown> {
  bins: number;
  normalise: boolean;
}

export default defineViz<Params>({
  id: 'histogram',
  title: 'Histogram',
  category: 'Statistics',
  blurb: 'One sentence saying what the reader should notice.',
  defaults: { bins: 20, normalise: false },
  params: [
    { kind: 'slider', key: 'bins', label: 'bins', min: 2, max: 100, step: 1 },
    { kind: 'toggle', key: 'normalise', label: 'normalise to density' },
  ],
  View,
});
```

`View.tsx` is a pure function of those parameters. It builds an array of layer descriptors
and hands them to `Plot2D`:

```tsx
export function View({ params }: ViewProps<Params>) {
  const layers: Layer[] = [
    { kind: 'bars', xs: centres, ys: counts, width: binWidth },
  ];
  return <Plot2D xDomain={[0, 10]} yDomain={[0, 1]} layers={layers} xLabel="x" yLabel="count" />;
}
```

Then add one line to `src/viz/registry.ts`. The sidebar entry, the control panel, the state
handling and the `#/histogram` deep link all follow from the module definition.

Available parameter kinds: `slider`, `toggle`, `select`, `number`, `action` (a button whose
value is a click counter). Any of them can take a `visibleWhen` predicate to appear only
when another parameter is set, and a `group` name, which prints a heading in the panel each
time it changes.

A module should also declare `legend`, `symbols` and, where it applies, `seeAlso`. These render in the right-hand column
as **What you see** and **Symbols**, and they are how a module explains itself: one entry
per mark drawn on a plot, one per quantity shown in a readout or table. Both accept
`visibleWhen`, so the key matches what is actually on screen. Write them in plain words and
define the term — the goal is that nothing on the screen is unexplained, and that no module
needs a paragraph of prose underneath it.

`seeAlso` is a list of `{ id, why }` naming other modules this one is secretly the same as.
It renders as **See also** under the key, and it is how the library stays a web of connected
ideas rather than a list of separate pictures. See the connections table in the Roadmap.

Available 2D layer kinds: `points` (optionally draggable), `polyline`, `function`,
`arrow` (tip optionally draggable), `polygon`, `patches` (many polygons, one fill each),
`segments`, `area`, `bars`, `stems`, `hline`, `vline`, `text`, `heatmap`. Adding another
means one variant in `core/plot2d/layers.ts` and one case in `drawLayer`.

For a dataset the reader can drag around, use `useDataset` in `src/viz/useDataset.ts`. If you pass a `sigma` function for varying noise, **memoize it** —
it is a real regeneration dependency, and an unmemoized one resamples on every render.

## Testing new numerics

Two kinds of test, both in `src/core/math/*.test.ts`:

- **Reference values** generated with NumPy or SciPy and pasted in as constants.
- **Invariants**, which tend to catch more: residuals orthogonal to the design matrix,
  Parseval's identity, a transform round-tripping through its inverse, an exact fit when the
  model has as many parameters as points.

Write the invariants first. They are what stops a plausible-looking picture from being wrong.

For anything that makes a claim about *uncertainty*, add a third kind: a Monte Carlo check
that draws the data again several hundred times and compares the reported standard error
against the spread actually observed. `src/core/math/inference.test.ts` does this, and it is
what caught the fact that the textbook funnel picture of heteroscedasticity barely disturbs
the classical standard errors, while noise concentrated at the ends or the middle of the
predictor range breaks them badly in opposite directions.
