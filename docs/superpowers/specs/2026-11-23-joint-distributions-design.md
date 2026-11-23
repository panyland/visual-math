# Joint distributions — design

A new Probability tab, `joint-distributions`. 2D only. Approved approach: **A — slide one
slice, trace the marginal** (2026-11-23).

## Why
The user wants "a joint distribution and marginal + conditional distributions … in one
picture", and to see "how the integration works (for example to marginal)". The marginal is
an integral of the joint along one axis, so, as with the integral tabs, it must build up live
under a strip graph with the formula on screen, not be handed over as a finished curve.

## Goals
- One picture: the joint density f(x, y) as a heatmap and/or contours, the marginals on the
  plot's edges, and a slice through it.
- The marginal f_X(x₀) visibly *is* the area under the slice f(x₀, y), filling in as the
  integral runs up the slice, and the marginal curve traced point by point as x₀ moves.
- The conditional f(y | x₀) visibly *is* that same slice divided by its area.
- Either variable can be integrated out.

## Non-goals / anti-goals
- **Not** the covariance ellipse, eigen-axes or ρ-as-geometry: that stays its own module
  (user, 2026-11-23: "dont fold else into this").
- No samples, scatter or histograms: the object is the density itself. No 3D surface.
- Failure even if it works: marginals that are drawn from a formula rather than shown to be
  the area, or a conditional that is not visibly the same shape as the slice.

## The picture (pinned)
```
 ┌ f_X(x) along the top: traced up to x₀ ────────┐
 ┌──────────────────────────────────────┐ ┌────┐
 │ heatmap of f + contour lines         │ │f_Y │  right edge: the other marginal
 │            ┆ slice at x₀ (draggable)│ │    │
 └──────────────────────────────────────┘ └────┘
 [ strip: f(x₀, y) vs y, area filling to y  ] [ conditional f(y|x₀), area 1 ]
 readout · formula
```
- **Main plot** (fills): heatmap of f with contour lines; a toggle for each. A vertical slice
  line at x₀, draggable, click to place. The part of the slice already integrated is
  highlighted up to the current y.
- **Top edge**: f_X against x, sharing the main plot's x axis exactly. Traced from the left
  up to x₀ (like the Fourier response); a toggle shows the whole curve faintly. A dot at
  (x₀, f_X so far) rises while the integral runs.
- **Right edge**: f_Y against y (rotated), sharing the main plot's y axis, drawn whole for
  reference.
- **Strip** (`StripGraph`): f(x₀, y) against y; the area fills from the bottom up to the
  current y. Its total is f_X(x₀).
- **Conditional panel**, beside the strip on the same y range: f(y | x₀) = f(x₀, y)/f_X(x₀),
  area 1, with E[Y | x₀] marked, and the marginal f_Y dashed over it for comparison — the
  same shape everywhere exactly when X and Y are independent.
- **"integrate out"** selector: y (vertical slice at x₀, gives f_X, conditional f(y | x₀)) or
  x (horizontal slice at y₀, gives f_Y, conditional f(x | y₀)). Everything mirrors.
- **Toggle: conditional mean curve** E[Y | x] on the heatmap — a straight line for the normal
  (the regression line), curved otherwise.
- **Controls**: distribution; its few parameters; slice position; "run the integral up the
  slice" (progress + play, as in the integral tabs); "sweep the slice across" (traces the
  marginal); show toggles.
- **Readout**: x₀, f_X(x₀) so far, f_X(x₀), E[Y | x₀], sd(Y | x₀).
- **Formula**: f_X(x₀) so far = ∫_{−∞}^{y} f(x₀, y′) dy′ = … ; f(y | x₀) = f(x₀, y)/f_X(x₀),
  live values, colour-matched to the marks.

## Distributions
Each chosen to show one thing.
1. **Correlated normal** — σ_X, σ_Y, ρ. Conditionals are normal, with means on a straight
   line and a variance that does not depend on x₀.
2. **Two-bump mixture** — two normals; a separation slider. The conditional changes shape
   (one bump, two, one) as the slice moves.
3. **Ring** — dependent but uncorrelated: ρ = 0, yet every conditional is different.
4. **Independent product** — a skewed f_X times a normal f_Y: every conditional is the same
   shape as f_Y.

## Maths (`src/core/math/joint.ts`, pure, tested)
- Each distribution: density f(x, y), normalised to 1 (closed form where it exists, else a
  constant computed once by `integrate2`).
- Marginals by adaptive quadrature (`integrate` from `quadrature.ts`), closed form for the
  normal; conditional moments by quadrature.
- Tests: densities integrate to 1; normal marginals and conditional mean and variance match
  closed form; the ring's correlation is 0 while its conditionals differ; the product's
  conditionals equal its marginal; quadrature marginals checked against SciPy
  (`scipy.integrate.quad`) at a few points.

## Builder's calls
Plot window, colour range, exact presets and parameter ranges, the skewed marginal in (4),
how the edge panels are kept pixel-aligned with the main plot, legend and symbol wording
(plain, every mark defined), and the split between pinned and scrolling.
