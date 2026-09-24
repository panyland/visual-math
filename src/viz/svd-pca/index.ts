import { defineViz } from '../types';
import { View } from './View';
import { SVD_PRESETS, SVD_PRESET_IDS } from './geometry';

export interface Params extends Record<string, unknown> {
  mode: string;
  preset: string;
  a11: number;
  a12: number;
  a21: number;
  a22: number;
  /** How far through Vᵀ, Σ, U: 0 to 3. */
  stage: number;
  play: number;
  rankOne: boolean;
  showGrid: boolean;
  n: number;
  sdMajor: number;
  sdMinor: number;
  angle: number;
  seed: number;
  regenerate: number;
  showProjection: boolean;
  showEllipse: boolean;
}

const isSvd = (p: Record<string, unknown>) => p.mode !== 'pca';
const isPca = (p: Record<string, unknown>) => p.mode === 'pca';

const entry = (key: 'a11' | 'a12' | 'a21' | 'a22', label: string) =>
  ({ kind: 'slider', key, label, min: -3, max: 3, step: 0.05, group: 'Matrix', visibleWhen: isSvd }) as const;

const start = SVD_PRESETS.general.matrix;

export default defineViz<Params>({
  id: 'svd-pca',
  title: 'SVD and PCA',
  category: 'Linear Algebra',
  blurb:
    'Every 2 × 2 matrix is a rotation, a stretch along the axes, and another rotation. The stretches are the singular values; they turn the unit circle into an ellipse. PCA is the same decomposition applied to a centred cloud of points.',
  defaults: {
    mode: 'svd',
    preset: 'general',
    a11: start[0][0],
    a12: start[0][1],
    a21: start[1][0],
    a22: start[1][1],
    stage: 3,
    play: 0,
    rankOne: false,
    showGrid: true,
    n: 60,
    sdMajor: 1.4,
    sdMinor: 0.45,
    angle: 30,
    seed: 1,
    regenerate: 0,
    showProjection: true,
    showEllipse: true,
  },
  params: [
    {
      kind: 'select',
      key: 'mode',
      label: 'view',
      options: [
        { value: 'svd', label: 'SVD of a matrix' },
        { value: 'pca', label: 'PCA of a point cloud' },
      ],
    },

    {
      kind: 'select',
      key: 'preset',
      label: 'preset',
      options: SVD_PRESET_IDS.map((id) => ({ value: id, label: SVD_PRESETS[id].label })),
      hint: 'Or drag the Ae₁, Ae₂ tips when the motion is at the end.',
      group: 'Matrix',
      visibleWhen: isSvd,
    },
    entry('a11', 'a₁₁'),
    entry('a12', 'a₁₂'),
    entry('a21', 'a₂₁'),
    entry('a22', 'a₂₂'),
    {
      kind: 'slider',
      key: 'stage',
      label: 'stage',
      min: 0,
      max: 3,
      step: 0.01,
      hint: '0 → 1 applies Vᵀ, 1 → 2 applies Σ, 2 → 3 applies U.',
      group: 'Motion',
      visibleWhen: isSvd,
    },
    { kind: 'action', key: 'play', label: 'play', group: 'Motion', visibleWhen: isSvd },
    {
      kind: 'toggle',
      key: 'rankOne',
      label: 'rank-1 approximation',
      hint: 'Set σ₂ to 0: the best rank-1 matrix A₁.',
      group: 'Motion',
      visibleWhen: isSvd,
    },
    { kind: 'toggle', key: 'showGrid', label: 'grid', group: 'Motion', visibleWhen: isSvd },

    {
      kind: 'slider',
      key: 'n',
      label: 'points n',
      min: 5,
      max: 200,
      step: 1,
      decimals: 0,
      group: 'Cloud',
      visibleWhen: isPca,
    },
    {
      kind: 'slider',
      key: 'sdMajor',
      label: 'spread along its long axis',
      min: 0.1,
      max: 2,
      step: 0.05,
      group: 'Cloud',
      visibleWhen: isPca,
    },
    {
      kind: 'slider',
      key: 'sdMinor',
      label: 'spread across it',
      min: 0.05,
      max: 2,
      step: 0.05,
      group: 'Cloud',
      visibleWhen: isPca,
    },
    {
      kind: 'slider',
      key: 'angle',
      label: 'angle of the long axis',
      min: -90,
      max: 90,
      step: 1,
      decimals: 0,
      hint: 'What the cloud is drawn from. PCA sees only the points, then drag them.',
      group: 'Cloud',
      visibleWhen: isPca,
    },
    { kind: 'action', key: 'regenerate', label: 'new sample', group: 'Cloud', visibleWhen: isPca },
    { kind: 'toggle', key: 'showProjection', label: 'projection onto PC1', group: 'Show', visibleWhen: isPca },
    { kind: 'toggle', key: 'showEllipse', label: 'one-sd ellipse', group: 'Show', visibleWhen: isPca },
  ],
  legend: [
    {
      color: 'neutral',
      mark: 'line',
      label: 'grid',
      meaning: 'The plane, carried by the part of the motion done so far.',
      visibleWhen: (p) => isSvd(p) && Boolean(p.showGrid),
    },
    {
      color: 'secondary',
      mark: 'dashed',
      label: 'unit circle',
      meaning: 'Every vector of length 1.',
      visibleWhen: isSvd,
    },
    {
      color: 'secondary',
      mark: 'line',
      label: 'its image',
      meaning: 'Where the circle has been carried. At the end, an ellipse with semi-axes σ₁ and σ₂ — or a segment if σ₂ = 0.',
      visibleWhen: isSvd,
    },
    {
      color: 'secondary',
      mark: 'dashed',
      label: 'full ellipse',
      meaning: 'The image under A itself, for comparison with the rank-1 segment.',
      visibleWhen: (p) => isSvd(p) && Boolean(p.rankOne),
    },
    {
      color: 'fit',
      mark: 'line',
      label: 'v₁ → σ₁u₁',
      meaning: 'The first right singular vector, carried along: turned onto the x-axis, stretched by σ₁, turned to u₁. The long semi-axis.',
      visibleWhen: isSvd,
    },
    {
      color: 'reference',
      mark: 'line',
      label: 'v₂ → σ₂u₂',
      meaning: 'The second one, at right angles to v₁. Ends as the short semi-axis.',
      visibleWhen: isSvd,
    },
    {
      color: 'text',
      mark: 'hollow',
      label: 'Ae₁, Ae₂',
      meaning: 'The columns of A. Drag them to change A (only at the end of the motion).',
      visibleWhen: (p) => isSvd(p) && Number(p.stage) >= 3,
    },
    { color: 'data', mark: 'dot', label: 'points', meaning: 'The data. Drag any point.', visibleWhen: isPca },
    { color: 'highlight', mark: 'dot', label: 'mean', meaning: 'The centre of the cloud. PCA measures everything from here.', visibleWhen: isPca },
    {
      color: 'fit',
      mark: 'line',
      label: 'PC1',
      meaning: 'The direction the data spreads most: v₁ of the centred data. The arrow is one standard deviation long.',
      visibleWhen: isPca,
    },
    {
      color: 'reference',
      mark: 'line',
      label: 'PC2',
      meaning: 'At right angles to PC1: v₂. Its arrow is one standard deviation along it.',
      visibleWhen: isPca,
    },
    {
      color: 'secondary',
      mark: 'line',
      label: 'one-sd ellipse',
      meaning: 'The unit circle carried by V·diag(σ₁, σ₂)/√(n − 1): the same circle-to-ellipse picture as the SVD view.',
      visibleWhen: (p) => isPca(p) && Boolean(p.showEllipse),
    },
    {
      color: 'fit',
      mark: 'hollow',
      label: 'projections',
      meaning: 'Each point moved onto PC1: the best one-number summary of it.',
      visibleWhen: (p) => isPca(p) && Boolean(p.showProjection),
    },
    {
      color: 'residual',
      mark: 'line',
      label: 'residuals',
      meaning: 'What that summary loses. Their squares add up to σ₂², the least any line through the mean can lose.',
      visibleWhen: (p) => isPca(p) && Boolean(p.showProjection),
    },
  ],
  symbols: [
    { symbol: 'A = UΣVᵀ', meaning: 'The singular value decomposition: rotate by Vᵀ, stretch by Σ, rotate by U.', visibleWhen: isSvd },
    { symbol: 'σ₁, σ₂', meaning: 'Singular values, σ₁ ≥ σ₂ ≥ 0: the stretch along each axis, and the ellipse’s semi-axes.', visibleWhen: isSvd },
    { symbol: 'v₁, v₂', meaning: 'Right singular vectors: the two perpendicular inputs that stay perpendicular after A.', visibleWhen: isSvd },
    { symbol: 'u₁, u₂', meaning: 'Left singular vectors: the directions of the ellipse’s axes. Avᵢ = σᵢuᵢ.', visibleWhen: isSvd },
    { symbol: 'θ, φ', meaning: 'The turns: V rotates by θ, U by φ.', visibleWhen: isSvd },
    {
      symbol: 'reflect',
      meaning: 'When det A < 0, U must also flip. A flip cannot be done by turning, so it happens at once when the last stage begins; the ellipse, lying on the axes then, does not change.',
      visibleWhen: isSvd,
    },
    { symbol: 'rank', meaning: 'The number of non-zero singular values.', visibleWhen: isSvd },
    { symbol: '|det A|', meaning: 'σ₁σ₂: the area factor.', visibleWhen: isSvd },
    {
      symbol: 'A₁',
      meaning: 'σ₁u₁v₁ᵀ, the closest matrix of rank 1 to A.',
      visibleWhen: (p) => isSvd(p) && Boolean(p.rankOne),
    },
    {
      symbol: '‖A − A₁‖₂',
      meaning: 'The error, measured as the largest stretch of A − A₁. It always equals σ₂.',
      visibleWhen: (p) => isSvd(p) && Boolean(p.rankOne),
    },
    { symbol: 'X', meaning: 'The n × 2 data matrix, one row per point, with the mean subtracted.', visibleWhen: isPca },
    { symbol: 'σ₁, σ₂', meaning: 'Singular values of X.', visibleWhen: isPca },
    { symbol: 'sd', meaning: 'σ/√(n − 1): the standard deviation of the data along each principal axis.', visibleWhen: isPca },
    { symbol: 'λ₁, λ₂', meaning: 'Eigenvalues of the covariance matrix XᵀX/(n − 1). Equal to sd², so PCA = eigenvectors of the covariance.', visibleWhen: isPca },
    { symbol: 'explained', meaning: 'σ₁²/(σ₁² + σ₂²): the share of the total variance along PC1.', visibleWhen: isPca },
  ],
  seeAlso: [
    { id: 'eigenvectors', why: 'For a symmetric positive matrix the SVD is the eigen-decomposition: U = V are the eigenvectors, σ = λ.' },
    { id: 'covariance-ellipse', why: 'The one-sd ellipse is the covariance ellipse; its axes are the principal components.' },
    { id: 'four-subspaces', why: 'The v’s and u’s are orthonormal bases for the row, null, column and left null spaces.' },
    { id: 'linear-regression-2d', why: 'PCA minimises perpendicular distances to the line; regression minimises vertical ones.' },
  ],
  View,
});
