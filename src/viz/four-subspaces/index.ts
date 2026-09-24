import { defineViz } from '../types';
import { View } from './View';
import { PRESETS, PRESET_IDS } from './geometry';

export interface Params extends Record<string, unknown> {
  shape: string;
  preset: string;
  a11: number; a12: number;
  a21: number; a22: number;
  /** The input vector, moved by dragging its tip. */
  x1: number;
  x2: number;
  /** The target, moved by dragging its tip. */
  b1: number;
  b2: number;
  showRows: boolean;
  showColumns: boolean;
  showSplitX: boolean;
  showLeastSquares: boolean;
}

const SUB = ['', '₁', '₂'];
const rowsOf = (p: Record<string, unknown>) => (p.shape === '1x2' ? 1 : 2);
const colsOf = (p: Record<string, unknown>) => (p.shape === '2x1' ? 1 : 2);

const entry = (i: number, j: number) =>
  ({
    kind: 'slider',
    key: `a${i}${j}`,
    label: `a${SUB[i]}${SUB[j]}`,
    min: -3,
    max: 3,
    step: 0.05,
    group: 'Matrix',
    visibleWhen: (p: Record<string, unknown>) => i <= rowsOf(p) && j <= colsOf(p),
  }) as const;

const start = PRESETS.rank1.matrix;

export default defineViz<Params>({
  id: 'four-subspaces',
  title: 'The four subspaces',
  category: 'Linear Algebra',
  blurb:
    'Every matrix splits its input space into the part it keeps (the row space) and the part it kills (the null space), and its output space into the part it can reach (the column space) and the part it never can (the left null space). The two pairs meet at right angles.',
  defaults: {
    shape: '2x2',
    preset: 'rank1',
    a11: start[0][0], a12: start[0][1],
    a21: start[1][0], a22: start[1][1],
    x1: 1.2,
    x2: 1.8,
    b1: -0.6,
    b2: 2.0,
    showRows: true,
    showColumns: true,
    showSplitX: true,
    showLeastSquares: true,
  },
  params: [
    {
      kind: 'select',
      key: 'shape',
      label: 'shape of A',
      options: [
        { value: '2x2', label: '2 × 2 — plane to plane' },
        { value: '1x2', label: '1 × 2 — plane to a line' },
        { value: '2x1', label: '2 × 1 — a line into the plane' },
      ],
      hint: 'A line is drawn as the x-axis of its plot.',
      group: 'Matrix',
    },
    {
      kind: 'select',
      key: 'preset',
      label: 'preset',
      options: PRESET_IDS.map((id) => ({ value: id, label: PRESETS[id].label })),
      hint: 'Or drag the column arrows (right) or row arrows (left). Near-parallel snaps to parallel.',
      group: 'Matrix',
    },
    entry(1, 1), entry(1, 2),
    entry(2, 1), entry(2, 2),

    { kind: 'toggle', key: 'showRows', label: 'row arrows', group: 'Show' },
    { kind: 'toggle', key: 'showColumns', label: 'column arrows', group: 'Show' },
    { kind: 'toggle', key: 'showSplitX', label: 'split of x', group: 'Show' },
    { kind: 'toggle', key: 'showLeastSquares', label: 'split of b (least squares)', group: 'Show' },
  ],
  legend: [
    {
      color: 'reference',
      mark: 'line',
      label: 'row space / column space',
      meaning:
        'Left: the row space, the inputs A keeps. Right: the column space, the outputs A can reach. Same dimension r. A line, a pale wash when it is the whole plane, a dot when it is only 0.',
    },
    {
      color: 'data',
      mark: 'line',
      label: 'null space',
      meaning: 'Left only: the inputs A sends to 0. At right angles to the row space.',
    },
    {
      color: 'residual',
      mark: 'line',
      label: 'left null space',
      meaning: 'Right only: the outputs A can never reach any part of. At right angles to the column space.',
    },
    {
      color: 'fit',
      mark: 'line',
      label: 'rows / columns',
      meaning: 'The rows of A (left) span the row space; the columns (right) span the column space. Drag the tips.',
      visibleWhen: (p) => Boolean(p.showRows) || Boolean(p.showColumns),
    },
    {
      color: 'highlight',
      mark: 'line',
      label: 'x and Ax',
      meaning: 'An input (drag it) and where A sends it.',
    },
    {
      color: 'reference',
      mark: 'line',
      label: 'xᵣ, xₙ',
      meaning: 'x cut into its row-space part (green) and null-space part (blue); the dashed lines complete the rectangle. Only xᵣ matters: Ax = Axᵣ.',
      visibleWhen: (p) => Boolean(p.showSplitX),
    },
    {
      color: 'secondary',
      mark: 'line',
      label: 'b',
      meaning: 'A target output. Drag it.',
      visibleWhen: (p) => Boolean(p.showLeastSquares),
    },
    {
      color: 'reference',
      mark: 'line',
      label: 'b̂',
      meaning: 'The part of b in the column space: the closest output A can reach.',
      visibleWhen: (p) => Boolean(p.showLeastSquares),
    },
    {
      color: 'residual',
      mark: 'line',
      label: 'e',
      meaning: 'b − b̂, the residual. It lies in the left null space, so no input can remove it.',
      visibleWhen: (p) => Boolean(p.showLeastSquares),
    },
    {
      color: 'secondary',
      mark: 'hollow',
      label: 'x̂',
      meaning: 'The shortest input with Ax̂ = b̂. It lies in the row space.',
      visibleWhen: (p) => Boolean(p.showLeastSquares),
    },
    {
      color: 'text',
      mark: 'line',
      label: '⌐ corner',
      meaning: 'A right angle: the two subspaces it joins are perpendicular.',
    },
  ],
  symbols: [
    { symbol: 'A', meaning: 'The m × n matrix. It maps inputs in Rⁿ (left) to outputs in Rᵐ (right).' },
    { symbol: 'r', meaning: 'The rank: how many independent directions survive. Same count for rows and columns.' },
    { symbol: 'C(Aᵀ)', meaning: 'Row space: all combinations of the rows. Dimension r.' },
    { symbol: 'N(A)', meaning: 'Null space: every x with Ax = 0. Dimension n − r.' },
    { symbol: 'C(A)', meaning: 'Column space: all combinations of the columns, so every reachable Ax. Dimension r.' },
    { symbol: 'N(Aᵀ)', meaning: 'Left null space: every y with Aᵀy = 0, i.e. perpendicular to every column. Dimension m − r.' },
    { symbol: 'xᵣ, xₙ', meaning: 'The row-space and null-space parts of x. x = xᵣ + xₙ.' },
    { symbol: 'b̂, e', meaning: 'The column-space and left-null-space parts of b. b = b̂ + e.' },
    { symbol: 'x̂ = A⁺b', meaning: 'The least-squares answer of smallest length. A⁺ is the pseudo-inverse.' },
    { symbol: '‖e‖', meaning: 'How far b is from the column space. Zero means Ax = b has a solution.' },
    { symbol: 'σ', meaning: 'Singular values, largest first. The rank is how many are non-zero.' },
  ],
  seeAlso: [
    {
      id: 'linear-transformations',
      why: 'The same map drawn in one plane: column space, null space and when Ax = b is solvable.',
    },
    {
      id: 'linear-regression-2d',
      why: 'Least squares is projection onto the column space: the fitted values are b̂, the residuals are e.',
    },
    {
      id: 'svd-pca',
      why: 'The SVD hands over all four bases at once: v’s for the row and null spaces, u’s for the column and left null spaces.',
    },
  ],
  View,
});
