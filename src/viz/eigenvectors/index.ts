import { defineViz } from '../types';
import { View } from './View';
import { determinant } from '../../core/math/linalg';
import { PRESETS, PRESET_IDS, eigenStructure, interpolate, matrixOf } from './geometry';

export interface Params extends Record<string, unknown> {
  preset: string;
  a11: number;
  a12: number;
  a21: number;
  a22: number;
  t: number;
  play: number;
  /** The probe vector, moved by dragging its tip. */
  vx: number;
  vy: number;
  showGrid: boolean;
  showCircle: boolean;
  showSquare: boolean;
  showEigenlines: boolean;
}

const kindOf = (p: Record<string, unknown>) =>
  eigenStructure(matrixOf(p as { a11: number; a12: number; a21: number; a22: number })).kind;
const isComplex = (p: Record<string, unknown>) => kindOf(p) === 'complex';
/** Whether the square drawn now, the image under M(t), is turned over. */
const isFlippedNow = (p: Record<string, unknown>) =>
  determinant(interpolate(matrixOf(p as { a11: number; a12: number; a21: number; a22: number }), Number(p.t))) < 0;

const entry = (key: 'a11' | 'a12' | 'a21' | 'a22', label: string) =>
  ({ kind: 'slider', key, label, min: -3, max: 3, step: 0.05, group: 'Matrix' }) as const;

const start = PRESETS.symmetric.matrix;

export default defineViz<Params>({
  id: 'eigenvectors',
  title: 'Eigenvectors',
  category: 'Linear Algebra',
  blurb:
    'Most directions are turned by a matrix. The few that are not, only stretched along their own line, are its eigenvectors, and the stretch is the eigenvalue.',
  defaults: {
    preset: 'symmetric',
    a11: start[0][0],
    a12: start[0][1],
    a21: start[1][0],
    a22: start[1][1],
    t: 1,
    play: 0,
    vx: 1.5,
    vy: 0.5,
    showGrid: true,
    showCircle: true,
    showSquare: true,
    showEigenlines: true,
  },
  params: [
    {
      kind: 'select',
      key: 'preset',
      label: 'preset',
      options: PRESET_IDS.map((id) => ({ value: id, label: PRESETS[id].label })),
      hint: 'Sets the four entries below. Move them afterwards to explore nearby.',
      group: 'Matrix',
    },
    entry('a11', 'a₁₁'),
    entry('a12', 'a₁₂'),
    entry('a21', 'a₂₁'),
    entry('a22', 'a₂₂'),

    {
      kind: 'slider',
      key: 't',
      label: 'apply t',
      min: 0,
      max: 1,
      step: 0.01,
      hint: 'Slides from doing nothing to applying A. The eigenlines never move.',
      group: 'Animate',
    },
    { kind: 'action', key: 'play', label: 'play', group: 'Animate' },

    { kind: 'toggle', key: 'showGrid', label: 'grid', group: 'Show' },
    { kind: 'toggle', key: 'showCircle', label: 'unit circle', group: 'Show' },
    { kind: 'toggle', key: 'showSquare', label: 'unit square', group: 'Show' },
    { kind: 'toggle', key: 'showEigenlines', label: 'eigenlines', group: 'Show' },
  ],
  legend: [
    {
      color: 'neutral',
      mark: 'line',
      label: 'grid',
      meaning: 'The faint square lattice is the plane before the map; the brighter one is where it has been carried.',
      visibleWhen: (p) => Boolean(p.showGrid),
    },
    {
      color: 'secondary',
      mark: 'dashed',
      label: 'unit circle',
      meaning: 'Every vector of length 1.',
      visibleWhen: (p) => Boolean(p.showCircle),
    },
    {
      color: 'secondary',
      mark: 'line',
      label: 'image of the circle',
      meaning: 'Where those vectors land: an ellipse, or a segment when a direction is crushed.',
      visibleWhen: (p) => Boolean(p.showCircle),
    },
    {
      color: 'neutral',
      mark: 'dashed',
      label: 'unit square',
      meaning: 'The square with corners (0, 0) and (1, 1), area 1.',
      visibleWhen: (p) => Boolean(p.showSquare),
    },
    {
      color: 'reference',
      mark: 'band',
      label: 'image of the square',
      meaning: 'Where the square lands. Its area is |det A|.',
      visibleWhen: (p) => Boolean(p.showSquare),
    },
    {
      color: 'residual',
      mark: 'band',
      label: 'flipped square',
      meaning: 'The same, when det M(t) < 0 (det A at t = 1): the square has been turned over, so its corners run the other way round.',
      visibleWhen: (p) => Boolean(p.showSquare) && isFlippedNow(p),
    },
    {
      color: 'fit',
      mark: 'line',
      label: 'eigenline',
      meaning:
        'A line through the origin the map leaves alone: points on it stay on it, only stretched by the λ written beside it. Absent when λ is complex.',
      visibleWhen: (p) => Boolean(p.showEigenlines),
    },
    {
      color: 'data',
      mark: 'line',
      label: 'v',
      meaning: 'A probe vector. Drag its tip.',
    },
    {
      color: 'text',
      mark: 'line',
      label: 'Av',
      meaning: 'Where the map sends v, at the current t. Usually pointing somewhere else.',
    },
    {
      color: 'highlight',
      mark: 'line',
      label: 'v on an eigenline',
      meaning: 'Both arrows turn this colour when v lies on an eigenline: then Av is v scaled by λ, on the same line.',
      visibleWhen: (p) => !isComplex(p),
    },
  ],
  symbols: [
    { symbol: 'A', meaning: 'The 2 × 2 matrix. Its columns are where the two axis arrows land.' },
    {
      symbol: 'λ₁, λ₂',
      meaning:
        'The eigenvalues: the stretch along each eigenline. Negative means flipped through the origin, zero means crushed to it. They solve λ² − (tr A)λ + det A = 0.',
      visibleWhen: (p) => !isComplex(p),
    },
    {
      symbol: 'a ± bi',
      meaning: 'Complex eigenvalues. They come in a pair, and mean no real direction is left alone: every one turns.',
      visibleWhen: isComplex,
    },
    {
      symbol: 'θ',
      meaning:
        'The angle of the complex eigenvalue, arg λ. Up to a change of basis, A turns by θ each time it is applied (exactly θ when A is a pure rotation-and-scale).',
      visibleWhen: isComplex,
    },
    {
      symbol: '|λ|',
      meaning:
        'The size of the complex eigenvalue. Up to a change of basis, A scales by |λ| each time it is applied (exactly |λ| when A is a pure rotation-and-scale). Above 1 spirals out, below 1 spirals in, exactly 1 goes round a closed loop.',
      visibleWhen: isComplex,
    },
    {
      symbol: 'det A',
      meaning: 'The signed area of the image of the unit square. Negative means the plane was flipped over.',
    },
    { symbol: 'λ₁λ₂', meaning: 'The product of the eigenvalues. Always equal to det A.' },
    { symbol: 'tr A', meaning: 'The trace: a₁₁ + a₂₂, the sum of the diagonal.' },
    { symbol: 'λ₁ + λ₂', meaning: 'The sum of the eigenvalues. Always equal to tr A.' },
    { symbol: 'v, Av', meaning: 'The probe vector and its image.' },
    {
      symbol: 'M(t)',
      meaning: '(1 − t)I + tA: the map partway applied. It has the same eigenlines as A, stretching by 1 − t + tλ.',
    },
    { symbol: 't', meaning: 'How far along the motion is. 0 is untouched, 1 is A fully applied.' },
  ],
  seeAlso: [
    {
      id: 'linear-transformations',
      why: 'The square case of that picture. det A = 0 is exactly when a direction is crushed to zero and the null space appears.',
    },
  ],
  View,
});
