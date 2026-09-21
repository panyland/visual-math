import { defineViz } from '../types';
import { View } from './View';
import { SIZES, type MapShape } from './geometry';

export interface Params extends Record<string, unknown> {
  shape: string;
  t: number;
  play: number;
  dropRank: number;
  a11: number; a12: number; a13: number;
  a21: number; a22: number; a23: number;
  a31: number; a32: number; a33: number;
  b1: number;
  b2: number;
  b3: number;
  showPlane: boolean;
  showGrid: boolean;
  showUnitShape: boolean;
  showColumns: boolean;
  showImage: boolean;
  showKernel: boolean;
  showSolution: boolean;
}

const sizes = (p: Record<string, unknown>) => SIZES[p.shape as MapShape] ?? SIZES['2x3'];
const isSquare = (p: Record<string, unknown>) => p.shape === '3x3';

/** Subscript digits, so a slider is labelled the way the matrix is written. */
const SUB = ['', '₁', '₂', '₃'];
const AXIS = ['', 'x', 'y', 'z'];

/** One matrix entry. Row `i` is the output axis it feeds, column `j` the input axis it reads. */
const entry = (i: number, j: number) =>
  ({
    kind: 'slider',
    key: `a${i}${j}`,
    label: `a${SUB[i]}${SUB[j]}   col ${j} → ${AXIS[i]}`,
    min: -3,
    max: 3,
    step: 0.05,
    group: 'Matrix',
    visibleWhen: (p: Record<string, unknown>) => i <= sizes(p).rows && j <= sizes(p).cols,
  }) as const;

export default defineViz<Params>({
  id: 'linear-transformations',
  title: 'Linear maps and Ax = b',
  category: 'Linear Algebra',
  blurb:
    'A matrix is a map between two spaces, and they need not be the same size. Whether Ax = b has one answer, none, or endlessly many is a fact about the shape of that map.',
  defaults: {
    shape: '2x3',
    t: 0,
    play: 0,
    dropRank: 0,
    a11: 1, a12: 0.6, a13: 0.4,
    a21: 0.3, a22: 1.1, a23: -0.5,
    a31: 0.2, a32: -0.3, a33: 1.4,
    b1: 1.2,
    b2: 0.8,
    b3: 1,
    showPlane: true,
    showGrid: true,
    showUnitShape: true,
    showColumns: true,
    showImage: true,
    showKernel: true,
    showSolution: true,
  },
  params: [
    {
      kind: 'select',
      key: 'shape',
      label: 'shape of A',
      options: [
        { value: '2x3', label: '2 × 3 — space onto a plane' },
        { value: '3x2', label: '3 × 2 — a plane into space' },
        { value: '3x3', label: '3 × 3 — space into space' },
      ],
      hint: 'Both spaces share one box: a plane is drawn as the flat z = 0 plane inside it, so the squish and the lift are one motion rather than two pictures.',
      group: 'Map',
    },

    entry(1, 1), entry(2, 1), entry(3, 1),
    entry(1, 2), entry(2, 2), entry(3, 2),
    entry(1, 3), entry(2, 3), entry(3, 3),
    {
      kind: 'action',
      key: 'dropRank',
      label: 'drop the rank by one',
      hint: 'Rewrites the trailing columns as the sum of the leading ones, so one direction stops being reachable. Sliders alone will never land on exact dependence, and exact is where the interesting cases live. Use reset to undo.',
      group: 'Matrix',
    },

    {
      kind: 'slider',
      key: 'b1',
      label: 'b₁',
      min: -3,
      max: 3,
      step: 0.05,
      hint: 'The output being asked for. Move it off what the map can reach and the solution disappears.',
      group: 'Target b',
    },
    { kind: 'slider', key: 'b2', label: 'b₂', min: -3, max: 3, step: 0.05, group: 'Target b' },
    {
      kind: 'slider',
      key: 'b3',
      label: 'b₃',
      min: -3,
      max: 3,
      step: 0.05,
      group: 'Target b',
      visibleWhen: (p) => sizes(p).rows === 3,
    },

    {
      kind: 'slider',
      key: 't',
      label: 'apply t',
      min: 0,
      max: 1,
      step: 0.01,
      hint: 'At 0 the input space sits where it started, which is where the null space and the solutions are easiest to see. At 1 the matrix is fully applied and they have collapsed. Press play to watch it happen.',
      group: 'Animate',
    },
    { kind: 'action', key: 'play', label: 'play', group: 'Animate' },

    { kind: 'toggle', key: 'showPlane', label: 'the flat plane', group: 'Show', visibleWhen: (p) => !isSquare(p) },
    { kind: 'toggle', key: 'showGrid', label: 'input grid', group: 'Show' },
    { kind: 'toggle', key: 'showUnitShape', label: 'unit square or cube', group: 'Show' },
    { kind: 'toggle', key: 'showColumns', label: 'column arrows', group: 'Show' },
    { kind: 'toggle', key: 'showImage', label: 'image', group: 'Show' },
    { kind: 'toggle', key: 'showKernel', label: 'null space', group: 'Show' },
    { kind: 'toggle', key: 'showSolution', label: 'target and solutions', group: 'Show' },
  ],
  legend: [
    {
      color: 'neutral',
      mark: 'band',
      label: 'the flat plane',
      meaning:
        'The z = 0 plane, drawn faintly. It marks which of the two spaces is only two-dimensional: the one the map starts from, or the one it lands in.',
      visibleWhen: (p) => !isSquare(p) && Boolean(p.showPlane),
    },
    {
      color: 'neutral',
      mark: 'line',
      label: 'input grid',
      meaning:
        'The space the matrix acts on, ruled evenly. The lines stay straight, parallel and evenly spaced wherever they go, which is what makes the map linear.',
      visibleWhen: (p) => Boolean(p.showGrid),
    },
    {
      color: 'secondary',
      mark: 'surface',
      label: 'unit square or cube',
      meaning:
        'The corner shape of side 1, carried along. When it ends up flat, the map has thrown a direction away.',
      visibleWhen: (p) => Boolean(p.showUnitShape),
    },
    {
      color: 'fit',
      mark: 'line',
      label: 'column arrows',
      meaning:
        'Where each input axis lands. Arrow j is column j of the matrix, which is the whole content of the matrix.',
      visibleWhen: (p) => Boolean(p.showColumns),
    },
    {
      color: 'reference',
      mark: 'surface',
      label: 'image',
      meaning:
        'Every output the map can produce: the span of its columns. A plane, a line, or all of space. Nothing outside it is reachable, whatever x you choose.',
      visibleWhen: (p) => Boolean(p.showImage),
    },
    {
      color: 'data',
      mark: 'line',
      label: 'null space',
      meaning:
        'The inputs sent to zero. Play the motion and watch this whole line, or plane, shrink to the origin. Everything it contains can be added to a solution for free.',
      visibleWhen: (p) => Boolean(p.showKernel),
    },
    {
      color: 'highlight',
      mark: 'line',
      label: 'target and solutions',
      meaning:
        'The arrow is b, the output asked for. The dot, and the line through it, are every x with Ax = b. Watch them all collapse onto the same output as the map is applied.',
      visibleWhen: (p) => Boolean(p.showSolution),
    },
    {
      color: 'residual',
      mark: 'line',
      label: 'gap',
      meaning:
        'From b to the closest point the map can reach. It appears only when there is no solution, and its length is what least squares makes as small as it can.',
      visibleWhen: (p) => Boolean(p.showSolution),
    },
  ],
  symbols: [
    {
      symbol: 'A',
      meaning:
        'The matrix. Its columns say where the input axes land, so a column is a direction in the output space.',
    },
    {
      symbol: 'm × n',
      meaning:
        'Its shape. n columns means n input dimensions, m rows means m output dimensions. Tall lifts a small space into a big one, wide crushes a big one into a small one.',
    },
    {
      symbol: 'rank',
      meaning:
        'How many dimensions come out the other side. It is the dimension of the image and the number of non-zero singular values, and it can never exceed either m or n.',
    },
    {
      symbol: 'nullity',
      meaning:
        'How many input dimensions are crushed to nothing. rank + nullity is always n, the number of columns: every input direction is either kept or lost.',
    },
    {
      symbol: 'σ',
      meaning:
        'The singular values: how far the map stretches along its own natural directions, largest first. A zero one is a direction that did not survive.',
    },
    { symbol: 'b', meaning: 'The output being asked for.' },
    {
      symbol: 'x̂',
      meaning:
        'The best input. When solutions exist this is the shortest one; when none exists it is the least-squares answer, the x whose output comes closest to b.',
    },
    {
      symbol: '‖b − Ax̂‖',
      meaning:
        'How far b is from anything the map can produce. Exactly zero means a solution exists; anything else means it does not.',
    },
    {
      symbol: 'det A',
      meaning:
        'Square case only: how much volume is multiplied. Zero means space was flattened, and that is the same statement as rank below 3.',
      visibleWhen: isSquare,
    },
    { symbol: 't', meaning: 'How far along the motion is. 0 is untouched, 1 is the matrix fully applied.' },
  ],
  seeAlso: [
    {
      id: 'linear-regression-2d',
      why: 'Least squares is this picture with a tall matrix: the data vector sits off the column space, and the fit is the closest point on it.',
    },
    {
      id: 'linear-regression-3d',
      why: 'Two predictors make the column space a plane in the space of observations, which is the tall case drawn here.',
    },
  ],
  View,
});
