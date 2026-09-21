# Curves and line integrals — design

Replaces the single `integrals` tab (approved 2026-09-21). 2D only; no double integrals or
Green's theorem yet (integrals over a region are deferred with 3D).

## Why
The old tab put five integrals behind one selector, each a static picture with a number.
Nothing moved and nothing accumulated, so it built no intuition.

## The one idea every tab shares
Walk the curve with t. Pinned under the main plot is a **strip graph** of the integrand
against t, with the area under it shaded up to the current t. That area *is* the integral,
filling in live. The integral **formula is always on screen**, written out, with live
values ("so far" and "total") and colour-matched to the marks it names.

## Shared foundation — `src/viz/calculus/`
- `curves.ts` — curve presets: circle, ellipse, segment, parabola, cycloid, spiral,
  figure-eight, cubic Bézier. Each has named drag handles (e.g. centre + radius point,
  segment ends, Bézier control points), a t range, and exact `r`, `r′`, `r″` from the
  formula. Pure, tested.
- `fields.ts` — vector fields moved from `integrals/presets.ts` (with div and curl in
  closed form), extended as needed.
- `walk.ts` — pure helpers: the running integral `∫ₐᵗ g(τ) dτ` sampled on a grid for the
  strip graph (adaptive quadrature from `core/math/quadrature.ts` for totals),
  reparametrisation, direction reversal.
- `useWalk` hook / shared pieces: the t param, play, and the strip graph component (a
  second `Plot2D` with an `area` layer up to t and a draggable t marker).
- `Plot2D` gains an optional `onBackgroundClick(x, y)` for dropping particles; a click
  that is not a drag does not pan.

## Tabs (category Multivariable Calculus, in this order)
1. **Parametric curves** (`parametric-curves`): the point r(t), velocity r′(t) arrow
   (acceleration r″ as a toggle), traced part highlighted, drag handles reshape the
   curve. Strip: speed |r′(t)|; shaded area = arc length s(t). "Same path, different
   speed" toggle (t → t² style reparametrisation) changes the speed graph and motion but
   not the length. Formula `s(t) = ∫ₐᵗ |r′(τ)| dτ`.
2. **Vector fields** (`vector-fields`): quiver, optional streamlines, click to drop
   particles that flow (RK4), optional div / curl colour wash. No integral; it is the
   vocabulary for 3 and 4.
3. **Work** (`work-integral`): field + curve; at the moving point F, unit tangent T and F's
   projection on T. Strip: F(r(t))·r′(t), orange helps / blue fights. Formula
   `W = ∫ₐᵇ F(r(t))·r′(t) dt`. Reverse-direction toggle flips the sign; two paths with the
   same ends show path (in)dependence.
4. **Flux** (`flux-integral`): as 3 with the right normal n and F's projection on n.
   Strip: F·n |r′|. Formula `Φ = ∫ₐᵇ F·n |r′(t)| dt`. On a closed curve it reads as net
   outflow.

Layout per module: the standing `<Stage pinned>` pattern; plot + strip + readout + formula
pinned. Every mark and quantity has a legend/symbols entry in plain words.

## Tests
Arc length vs closed forms (circle 2πr, cycloid arch 8a, segment length); reparametrised
length unchanged; running integral at t = b equals the adaptive total; work round a loop
is 0 for a conservative field and equals the Green's value for rotation on the circle
(2·area); reversal flips sign; flux of the fountain / rotation across the circle.
Then drive every tab in Chromium.

## Removed
`src/viz/integrals/` (after the reusable pieces move). `quadrature.ts` stays in core.
