import { defineViz } from '../types';
import { View } from './View';
import { SIZES, type MapShape } from './geometry';

export interface Params extends Record<string, unknown> {
  shape: string;
  t: number;
  play: number;
  dropRank: number;
  a11: number; a12: number;
  a21: number; a22: number;
  b1: number;
  b2: number;
  showGrid: boolean;
  showUnitShape: boolean;
  showColumns: boolean;
  showImage: boolean;
  showKernel: boolean;
  showSolution: boolean;
}

const sizes = (p: Record<string, unknown>) => SIZES[p.shape as MapShape] ?? SIZES['1x2'];
const isSquare = (p: Record<string, unknown>) => p.shape === '2x2';

/** Subscript digits, so a slider is labelled the way the matrix is written. */
const SUB = ['', '₁', '₂'];
const AXIS = ['', 'x', 'y'];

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
    shape: '1x2',
    t: 0,
    play: 0,
    dropRank: 0,
    a11: 1, a12: 0.6,
    a21: 0.3, a22: 1.1,
    b1: 1.2,
    b2: 0.8,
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
        { value: '1x2', label: '1 × 2 — a plane onto a line' },
        { value: '2x1', label: '2 × 1 — a line into the plane' },
        { value: '2x2', label: '2 × 2 — the plane into itself' },
      ],
      hint: 'Both spaces share one plane: a line is drawn as the x-axis inside it, so the squish and the lift are one motion rather than two pictures.',
      group: 'Map',
    },

    entry(1, 1), entry(2, 1),
    entry(1, 2), entry(2, 2),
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
    {
      kind: 'slider',
      key: 'b2',
      label: 'b₂',
      min: -3,
      max: 3,
      step: 0.05,
      group: 'Target b',
      visibleWhen: (p) => sizes(p).rows === 2,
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

    { kind: 'toggle', key: 'showGrid', label: 'input grid', group: 'Show' },
    { kind: 'toggle', key: 'showUnitShape', label: 'unit segment or square', group: 'Show' },
    { kind: 'toggle', key: 'showColumns', label: 'column arrows', group: 'Show' },
    { kind: 'toggle', key: 'showImage', label: 'image', group: 'Show' },
    { kind: 'toggle', key: 'showKernel', label: 'null space', group: 'Show' },
    { kind: 'toggle', key: 'showSolution', label: 'target and solutions', group: 'Show' },
  ],
  legend: [
    {
      color: 'neutral',
      mark: 'line',
      label: 'input grid',
      meaning:
        'The space the matrix acts on, ruled evenly: a square lattice for a plane, or for a line a single ruled line with a tick at every half unit. Wherever it goes it stays straight and evenly spaced, which is what makes the map linear.',
      visibleWhen: (p) => Boolean(p.showGrid),
    },
    {
      color: 'secondary',
      mark: 'band',
      label: 'unit segment or square',
      meaning:
        'The segment from 0 to 1, or the square of side 1 in the corner, carried along. When the square ends up with no area, or the segment with no length, the map has thrown a direction away.',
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
      mark: 'line',
      label: 'image',
      meaning:
        'Every output the map can produce: the span of its columns. A line through the origin; a faint wash over everything when it is the whole plane; a lone dot at the origin when the map sends everything to zero. Nothing off it is reachable, whatever x you choose.',
      visibleWhen: (p) => Boolean(p.showImage),
    },
    {
      color: 'data',
      mark: 'line',
      label: 'null space',
      meaning:
        'The inputs sent to zero: a line, or a shaded patch when it is the whole input plane. Play the motion and watch it shrink to the origin. Anything in it can be added to a solution for free. Not drawn when it is only the origin.',
      visibleWhen: (p) => Boolean(p.showKernel),
    },
    {
      color: 'highlight',
      mark: 'line',
      label: 'target and solutions',
      meaning:
        'The arrow is b, the output asked for. The dot is x̂, and the line or patch through it, when there is one, is every x with Ax = b, or, when there is none, every x that comes equally close. Play the motion and watch them all land on b, or on the green dot when b is out of reach.',
      visibleWhen: (p) => Boolean(p.showSolution),
    },
    {
      color: 'residual',
      mark: 'line',
      label: 'gap',
      meaning:
        'Only when there is no solution: the arrow runs from the green dot, the closest output the map can reach, to b. Its length is what least squares makes as small as it can.',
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
        'Square case only: how much area is multiplied. Zero means the plane was flattened onto a line or a point, which is the same statement as rank below 2.',
      visibleWhen: isSquare,
    },
    { symbol: 't', meaning: 'How far along the motion is. 0 is untouched, 1 is the matrix fully applied.' },
  ],
  seeAlso: [
    {
      id: 'linear-regression-2d',
      why: 'Least squares is this picture with a tall matrix: the data vector sits off the column space, and the fit is the closest point on it.',
    },
  ],
  View,
});
