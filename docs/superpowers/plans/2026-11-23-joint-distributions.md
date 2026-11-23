# Joint distributions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `joint-distributions` Probability tab: joint density as heatmap + contours, marginals on the edges, a draggable slice whose area fills in live as the marginal, and the conditional as that slice renormalised.

**Architecture:** Pure numerics in `src/core/math/joint.ts` (densities, marginals, conditional moments) and `src/core/math/contour.ts` (marching squares). The view composes existing `Plot2D`, `StripGraph`, `usePlay`, `Formula`, `Readout`, in the module-default `Stage` layout.

**Tech Stack:** TypeScript, React, Vitest; NumPy/SciPy as reference values.

**Spec:** `docs/superpowers/specs/2026-11-23-joint-distributions-design.md`

## Global Constraints
- 2D only; no samples, scatter, histograms or 3D; no covariance ellipse / eigen-axes.
- Plot window [−4.5, 4.5] on both axes; parameter ranges keep mass outside the window below ~1e-3.
- Marginals are true integrals over the whole line (quadrature over [−12, 12]); the strip shows the window.
- Every mark in `legend`, every readout quantity in `symbols`, plain words.
- Must work identically in Chromium and Firefox; verify both in the browser.

## Review Focus
- Slice placed where the marginal is ~0 (far tails, outside the ring): conditional must not divide by ~0 — show "undefined, f_X(x₀) ≈ 0" instead of a spike. Test: `conditional is null when the marginal is below 1e-9`.
- ρ at ±0.95 (thin ridge): heatmap and contours must still show the ridge; conditional sd small but finite. Test: normal conditional sd at ρ = 0.95 matches σ_Y√(1−ρ²).
- Mixture at separation 0: reduces to one normal; contours still close.
- Switching "integrate out" mid-play: progress and slice position stay valid (same 0–1 / window ranges).
- Drag handle layer index stable while toggles change (all layers before the handle always present).

---

### Task 1: Joint-distribution maths

**Files:** Create `src/core/math/joint.ts`, `src/core/math/joint.test.ts`

**Interfaces — Produces:**
- `type JointKind = 'normal' | 'mixture' | 'ring' | 'product'`
- `interface JointParams { sx: number; sy: number; rho: number; sep: number }`
- `interface Joint { density(x: number, y: number): number; marginalX(x: number): number; marginalY(y: number): number }`
- `makeJoint(kind: JointKind, p: JointParams): Joint`
- `conditional(j: Joint, out: 'x' | 'y', at: number): { mass: number; mean: number; sd: number } | null` — slice through `at` of the variable kept; null when mass < 1e-9.
- `TAIL = 12`

Presets: normal(sx, sy, rho); mixture of two equal-weight normals at ±(sep/2)(1, 1), σ = (0.9, 0.45), uncorrelated; ring ∝ exp(−(r − 2.2)²/(2·0.35²)) normalised by 1-D radial quadrature; product of a gamma(k = 2, θ = 0.5) shifted to mean 0 in x and N(0, 0.8²) in y.

- [ ] Tests: each density integrates to 1 (`integrate2` over ±TAIL, 1e-6); normal marginals equal N(0, sx²), N(0, sy²); normal conditional mean = ρ·sy/sx·x₀ and sd = sy√(1−ρ²) (incl. ρ = 0.95); ring E[XY] = 0 yet conditional sd at x = 0 differs from x = 2; product conditional equals marginalY at two x₀; ring marginalX(0.5) against `scipy.integrate.quad`; conditional null far outside the ring.
- [ ] Run, see fail; implement; run, see pass.

### Task 2: Contours

**Files:** Create `src/core/math/contour.ts`, `contour.test.ts`

**Produces:** `contourSegments(z: number[][], xDomain: [number, number], yDomain: [number, number], level: number): { x1: number[]; y1: number[]; x2: number[]; y2: number[] }` — marching squares, `z[j][i]` at (x_i, y_j) as in `HeatmapLayer`.

- [ ] Tests: the level-1 set of x² + y² on a fine grid lies within 1e-2 of the unit circle; a level above max gives no segments.
- [ ] Implement; pass.

### Task 3: Module and view

**Files:** Create `src/viz/joint-distributions/{index.ts, View.tsx}`; modify `src/viz/registry.ts` (after `samplingDistributions`), `src/styles.css` (a `.joint-grid` 2×2 grid: top marginal / main / right marginal, filling like `.plot-pair`), `README.md` (strike Joint distributions).

**Params:** `dist`, `sx`, `sy`, `rho`, `sep`, `out` ('y' | 'x'), `at` (slice position), `progress`, `play`, `sweep`, `showHeat`, `showContours`, `showWhole`, `showMean`.

- [ ] Layout per spec; edge panels share the main plot's pixel margins on the shared axis.
- [ ] Browser-verify in Chromium and Firefox (default, each distribution, both `out` values, play, sweep, drag, key sheet; no console errors; panel does not scroll).
- [ ] Commit.
