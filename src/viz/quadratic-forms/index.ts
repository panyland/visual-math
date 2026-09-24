import { defineViz } from '../types';
import { View } from './View';
import { QF_PRESETS, QF_PRESET_IDS, definiteness, eigenSym } from './geometry';

export interface Params extends Record<string, unknown> {
  preset: string;
  a: number;
  b: number;
  c: number;
  /** The probe point, moved by dragging. */
  px: number;
  py: number;
  showHeatmap: boolean;
  showLevels: boolean;
  showEigen: boolean;
  showGradient: boolean;
}

const kind = (p: Record<string, unknown>) =>
  definiteness(eigenSym({ a: Number(p.a), b: Number(p.b), c: Number(p.c) }).lambda);
const hasZeroLevel = (p: Record<string, unknown>) => {
  const k = kind(p);
  return k === 'indefinite' || k.endsWith('semidefinite');
};

const slider = (key: 'a' | 'b' | 'c', label: string) =>
  ({ kind: 'slider', key, label, min: -3, max: 3, step: 0.05, group: 'Matrix A = [a b; b c]' }) as const;

const start = QF_PRESETS.stretched.sym;

export default defineViz<Params>({
  id: 'quadratic-forms',
  title: 'Quadratic forms and conditioning',
  category: 'Linear Algebra',
  blurb:
    'xᵀAx for a symmetric A is a bowl, a saddle, a valley or a cap. In the eigenvector directions it has no cross term, so the eigenvectors are the axes of every level set and the eigenvalues set how steep it is along each.',
  defaults: {
    preset: 'stretched',
    a: start.a,
    b: start.b,
    c: start.c,
    px: 1.1,
    py: -0.6,
    showHeatmap: true,
    showLevels: true,
    showEigen: true,
    showGradient: true,
  },
  params: [
    {
      kind: 'select',
      key: 'preset',
      label: 'preset',
      options: QF_PRESET_IDS.map((id) => ({ value: id, label: QF_PRESETS[id].label })),
      hint: 'Or drag the two hollow handles on the eigen-axes: direction turns the axes, distance sets 1/√|λ|.',
      group: 'Matrix A = [a b; b c]',
    },
    slider('a', 'a'),
    slider('b', 'b'),
    slider('c', 'c'),
    { kind: 'toggle', key: 'showHeatmap', label: 'heatmap of xᵀAx', group: 'Show' },
    { kind: 'toggle', key: 'showLevels', label: 'level sets', group: 'Show' },
    { kind: 'toggle', key: 'showEigen', label: 'eigen-axes', group: 'Show' },
    { kind: 'toggle', key: 'showGradient', label: 'gradient at x', group: 'Show' },
  ],
  legend: [
    {
      color: 'fit',
      mark: 'band',
      label: 'heatmap',
      meaning: 'The value of xᵀAx: orange above zero, blue below, dark near zero.',
      visibleWhen: (p) => Boolean(p.showHeatmap),
    },
    {
      color: 'text',
      mark: 'line',
      label: 'level sets',
      meaning: 'Curves of equal value, evenly spaced along the steepest axis. Ellipses for a bowl or cap, hyperbolas for a saddle, parallel lines for a valley.',
      visibleWhen: (p) => Boolean(p.showLevels),
    },
    {
      color: 'secondary',
      mark: 'line',
      label: 'xᵀAx = ±1',
      meaning: 'The level set at 1 (and −1). Its semi-axes lie on the eigenvectors, with length 1/√|λ|.',
      visibleWhen: (p) => Boolean(p.showLevels),
    },
    {
      color: 'text',
      mark: 'dashed',
      label: 'xᵀAx = 0',
      meaning: 'Where the form is zero: the asymptotes of a saddle, the floor of a valley.',
      visibleWhen: (p) => Boolean(p.showLevels) && hasZeroLevel(p),
    },
    {
      color: 'fit',
      mark: 'line',
      label: 'eigen-axes',
      meaning: 'The eigenvector directions v₁ (orange, λ₁) and v₂ (green, λ₂). Along them q = λt²: no cross term.',
      visibleWhen: (p) => Boolean(p.showEigen),
    },
    {
      color: 'fit',
      mark: 'hollow',
      label: 'handles',
      meaning: 'At distance 1/√|λ| along each eigenvector — where the ±1 level set crosses it. Drag to turn A or change |λ|; drag to the edge for λ = 0.',
      visibleWhen: (p) => Boolean(p.showEigen),
    },
    { color: 'highlight', mark: 'dot', label: 'x', meaning: 'A point. Drag it.' },
    {
      color: 'highlight',
      mark: 'dashed',
      label: 'its level set',
      meaning: 'The level set through x, at q(x).',
      visibleWhen: (p) => Boolean(p.showLevels),
    },
    {
      color: 'residual',
      mark: 'line',
      label: '½∇q = Ax',
      meaning: 'Half the gradient, the way uphill. Always at right angles to the level set through x.',
      visibleWhen: (p) => Boolean(p.showGradient),
    },
  ],
  symbols: [
    { symbol: 'q(x) = xᵀAx', meaning: 'ax² + 2bxy + cy²: the quadratic form of the symmetric matrix A.' },
    { symbol: 'λ₁, λ₂', meaning: 'Eigenvalues of A, λ₁ ≥ λ₂. Along eigenvector vᵢ, q = λᵢt².' },
    {
      symbol: 'definite',
      meaning: 'Positive definite: q > 0 except at 0 (both λ > 0, a bowl). Negative: both λ < 0, a cap. Indefinite: signs differ, a saddle. Semidefinite: one λ = 0, a valley.',
    },
    { symbol: 'κ', meaning: '|λ|max / |λ|min, the condition number: how stretched the level sets are. 1 is round; ∞ when a λ is 0.' },
    { symbol: '1/√|λ|', meaning: 'Semi-axis of the level set q = ±1 along each eigenvector.' },
    { symbol: '∇q = 2Ax', meaning: 'The gradient of q at x: steepest ascent, perpendicular to the level set.' },
  ],
  seeAlso: [
    { id: 'eigenvectors', why: 'For a symmetric A the eigenlines are perpendicular, and they are the axes drawn here.' },
    { id: 'gradient-descent', why: 'Conditioning is why gradient descent zigzags: on a stretched bowl the gradient points across the valley, not down it.' },
    { id: 'linear-regression-2d', why: 'The error surface of least squares is a quadratic form in the coefficients, with A = XᵀX.' },
    { id: 'covariance-ellipse', why: 'The covariance ellipse is a level set xᵀΣ⁻¹x = const of this kind.' },
    { id: 'newton-method', why: 'Newton’s step solves the quadratic model exactly, so the conditioning here stops mattering.' },
    { id: 'svd-pca', why: 'For a symmetric positive definite A the singular values are the eigenvalues.' },
  ],
  View,
});
