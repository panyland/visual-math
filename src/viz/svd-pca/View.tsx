/**
 * SVD as rotate, stretch, rotate — and PCA as the same thing pointed at data.
 *
 * SVD view: the unit circle and the plane's grid are carried through Vᵀ, Σ
 * and U in turn by one slider. After Vᵀ the right singular vectors lie on the
 * axes; Σ stretches them by σ₁ and σ₂; U turns the resulting ellipse into
 * place. The two tracked arrows end as the ellipse's semi-axes, σᵢuᵢ. With the
 * rank-1 toggle σ₂ is set to zero and the ellipse collapses to a segment, the
 * image of A₁; the error ‖A − A₁‖₂ is printed and equals σ₂.
 *
 * PCA view: a cloud of points, centred at its mean. The principal axes are
 * the right singular vectors of the centred data matrix, and the one-sd
 * ellipse is the unit circle under V·diag(σ)/√(n − 1) — the SVD picture again.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Matrix } from '../../core/math/linalg';
import { matVec } from '../../core/math/linalg';
import { Plot2D } from '../../core/plot2d/Plot2D';
import type { Layer } from '../../core/plot2d/layers';
import { Readout } from '../../ui/Readout';
import { Stage } from '../../ui/Stage';
import { Formula, FormulaGap, Mark } from '../calculus/Formula';
import { usePlay } from '../calculus/usePlay';
import { gridSegments, mapPath, unitCircle } from '../eigenvectors/geometry';
import type { ViewProps } from '../types';
import type { Params } from './index';
import {
  SVD_PRESETS,
  generateCloud,
  pca,
  rankOneApprox,
  spectralNorm,
  stageMatrix,
  stageName,
  svd2,
  type Cloud,
  type SvdPresetId,
} from './geometry';

const VIEW = 3;
const GRID_REACH = 8;
const CIRCLE = unitCircle(160);
const PCA_VIEW = 4;

const fmt = (x: number, d = 2) => (Math.abs(x) < 5e-10 ? 0 : x).toFixed(d);
const deg = (r: number) => (r * 180) / Math.PI;
const mat = (m: Matrix) => `[${m.map((row) => row.map((v) => fmt(v)).join(' ')).join('; ')}]`;

/** Run `onFire` each time an action counter rises. Reset lowers it, which only resyncs. */
function useAction(count: number, onFire: () => void) {
  const cb = useRef(onFire);
  cb.current = onFire;
  const last = useRef(count);
  useEffect(() => {
    const clicked = count > last.current;
    last.current = count;
    if (clicked) cb.current();
  }, [count]);
}

export function View(props: ViewProps<Params>) {
  return props.params.mode === 'pca' ? <PcaView {...props} /> : <SvdView {...props} />;
}

function SvdView({ params, set }: ViewProps<Params>) {
  const { preset, a11, a12, a21, a22, stage, play, rankOne, showGrid } = params;

  const lastPreset = useRef(preset);
  useEffect(() => {
    if (preset === lastPreset.current) return;
    lastPreset.current = preset;
    const m = SVD_PRESETS[preset as SvdPresetId]?.matrix;
    if (m) set({ a11: m[0][0], a12: m[0][1], a21: m[1][0], a22: m[1][1] });
  }, [preset, set]);

  usePlay(play, (t) => set({ stage: Math.round(t * 300) / 100 }), 4500);

  const a = useMemo<Matrix>(
    () => [
      [a11, a12],
      [a21, a22],
    ],
    [a11, a12, a21, a22],
  );
  const d = useMemo(() => svd2(a), [a]);
  const m = useMemo(() => stageMatrix(d, stage, rankOne), [d, stage, rankOne]);
  const a1 = useMemo(() => rankOneApprox(d), [d]);
  const error = useMemo(() => spectralNorm(a.map((row, i) => row.map((v, j) => v - a1[i][j]))), [a, a1]);
  const atEnd = stage >= 3;

  const layers = useMemo<Layer[]>(() => {
    const out: Layer[] = [];
    if (showGrid) {
      out.push({ kind: 'segments', ...gridSegments([[1, 0], [0, 1]], GRID_REACH), color: 'neutral', width: 1, opacity: 0.14 });
      out.push({ kind: 'segments', ...gridSegments(m, GRID_REACH), color: 'neutral', width: 1, opacity: 0.45 });
    }
    out.push({ kind: 'polyline', xs: CIRCLE.map((p) => p[0]), ys: CIRCLE.map((p) => p[1]), color: 'secondary', width: 1.5, dash: [5, 4], opacity: 0.7 });
    if (rankOne) out.push({ kind: 'polyline', ...mapPath(a, CIRCLE), color: 'secondary', width: 1.5, dash: [3, 4], opacity: 0.55 });
    out.push({ kind: 'polyline', ...mapPath(m, CIRCLE), color: 'secondary', width: 2.5 });

    // The two right singular vectors, carried by the motion so far.
    const names = (i: number) =>
      stage < 1 ? `v${'₁₂'[i]}` : stage < 2 ? `e${'₁₂'[i]}` : stage < 3 ? `σ${'₁₂'[i]}e${'₁₂'[i]}` : `σ${'₁₂'[i]}u${'₁₂'[i]}`;
    [0, 1].forEach((i) => {
      const [x2, y2] = matVec(m, d.v[i]);
      out.push({ kind: 'arrow', x1: 0, y1: 0, x2, y2, color: i === 0 ? 'fit' : 'reference', width: 2.5, label: names(i) });
    });

    // The columns of A, grabbable only once A is fully applied; before that the
    // tips would not be where A sends e₁ and e₂.
    [0, 1].forEach((j) => {
      const tip = [m[0][j], m[1][j]];
      out.push({
        kind: 'points',
        xs: atEnd ? [tip[0]] : [],
        ys: atEnd ? [tip[1]] : [],
        color: 'text',
        radius: 5,
        hollow: true,
        draggable: atEnd && !rankOne,
        onDrag: (_i, x, y) => {
          const clamp = (v: number) => Math.round(Math.max(-3, Math.min(3, v)) * 100) / 100;
          set(j === 0 ? { a11: clamp(x), a21: clamp(y) } : { a12: clamp(x), a22: clamp(y) });
        },
      });
      out.push({
        kind: 'text',
        x: atEnd ? tip[0] : NaN,
        y: atEnd ? tip[1] : NaN,
        text: `Ae${'₁₂'[j]}`,
        color: 'text',
        dx: 8,
        dy: 12,
      });
    });
    return out;
  }, [a, d, m, stage, rankOne, showGrid, atEnd, set]);

  const [s1, s2] = d.sigma;
  const readout = [
    { label: 'σ₁', value: s1, decimals: 3 },
    { label: 'σ₂', value: d.rank < 2 ? 0 : s2, decimals: 3 },
    { label: 'rank', value: d.rank, decimals: 0 },
    { label: 'θ (V)', value: deg(d.theta), decimals: 1, unit: '°' },
    { label: 'φ (U)', value: deg(d.phi), decimals: 1, unit: '°' },
    { label: '|det A| = σ₁σ₂', value: d.rank < 2 ? 0 : s1 * s2, decimals: 3 },
    ...(rankOne ? [{ label: '‖A − A₁‖₂', value: d.rank < 2 ? 0 : error, decimals: 3 }] : []),
    { label: 'stage', value: stageName(stage), muted: true },
  ];

  return (
    <Stage
      pinned={
        <>
          <Plot2D
            xDomain={[-VIEW, VIEW]}
            yDomain={[-VIEW, VIEW]}
            layers={layers}
            xLabel="x"
            yLabel="y"
            equalAspect
            grid={false}
            height="fill"
          />
          <Readout items={readout} />
          <Formula>
            A = UΣVᵀ = R({fmt(deg(d.phi), 1)}°){d.flip ? '·reflect' : ''} · diag(
            <Mark color="fit">{fmt(s1, 3)}</Mark>, <Mark color="reference">{fmt(d.rank < 2 ? 0 : s2, 3)}</Mark>) · R(
            {fmt(-deg(d.theta), 1)}°)
            <FormulaGap />
            <Mark color="fit">v₁</Mark> = ({fmt(d.v[0][0])}, {fmt(d.v[0][1])})
            <FormulaGap />
            <Mark color="fit">u₁</Mark> = ({fmt(d.u[0][0])}, {fmt(d.u[0][1])})
          </Formula>
          {rankOne && (
            <Formula>
              A₁ = <Mark color="fit">σ₁u₁v₁ᵀ</Mark> = {mat(a1)}
              <FormulaGap />
              ‖A − A₁‖₂ = {fmt(d.rank < 2 ? 0 : error, 3)} = <Mark color="reference">σ₂</Mark>
            </Formula>
          )}
        </>
      }
    />
  );
}

function PcaView({ params, set }: ViewProps<Params>) {
  const { n, sdMajor, sdMinor, angle, seed, regenerate, showProjection, showEllipse } = params;

  useAction(regenerate, () => set({ seed: seed + 1 }));

  const key = `${n}|${seed}|${sdMajor}|${sdMinor}|${angle}`;
  const generated = useMemo(() => generateCloud(n, seed, sdMajor, sdMinor, angle), [n, seed, sdMajor, sdMinor, angle]);
  // A dragged point stays moved until the cloud is regenerated from new settings.
  const [edited, setEdited] = useState<{ key: string; cloud: Cloud } | null>(null);
  const cloud = edited && edited.key === key ? edited.cloud : generated;
  const cloudRef = useRef(cloud);
  cloudRef.current = cloud;

  const p = useMemo(() => pca(cloud), [cloud]);

  const layers = useMemo<Layer[]>(() => {
    const out: Layer[] = [];
    const [mx, my] = p.mean;
    const [v1, v2] = p.axes;
    const far = PCA_VIEW * 4;
    out.push({ kind: 'segments', x1: [mx - far * v1[0]], y1: [my - far * v1[1]], x2: [mx + far * v1[0]], y2: [my + far * v1[1]], color: 'fit', width: 1.5, opacity: 0.6 });
    out.push({ kind: 'segments', x1: [mx - far * v2[0]], y1: [my - far * v2[1]], x2: [mx + far * v2[0]], y2: [my + far * v2[1]], color: 'reference', width: 1.2, dash: [5, 5], opacity: 0.5 });

    if (showEllipse) {
      const e = CIRCLE.map(([c, s]) => [
        mx + v1[0] * p.sd[0] * c + v2[0] * p.sd[1] * s,
        my + v1[1] * p.sd[0] * c + v2[1] * p.sd[1] * s,
      ]);
      out.push({ kind: 'polyline', xs: e.map((q) => q[0]), ys: e.map((q) => q[1]), color: 'secondary', width: 2 });
    }

    const show = showProjection;
    out.push({
      kind: 'segments',
      x1: show ? cloud.xs : [],
      y1: show ? cloud.ys : [],
      x2: show ? p.projected.xs : [],
      y2: show ? p.projected.ys : [],
      color: 'residual',
      width: 1.2,
      opacity: 0.8,
    });
    out.push({ kind: 'points', xs: show ? p.projected.xs : [], ys: show ? p.projected.ys : [], color: 'fit', radius: 3, hollow: true });

    out.push({
      kind: 'points',
      xs: cloud.xs,
      ys: cloud.ys,
      color: 'data',
      radius: 4,
      draggable: true,
      onDrag: (i, x, y) => {
        const c = cloudRef.current;
        const xs = c.xs.slice();
        const ys = c.ys.slice();
        xs[i] = x;
        ys[i] = y;
        setEdited({ key, cloud: { xs, ys } });
      },
    });

    out.push({ kind: 'arrow', x1: mx, y1: my, x2: mx + v1[0] * p.sd[0], y2: my + v1[1] * p.sd[0], color: 'fit', width: 3, label: 'PC1' });
    out.push({ kind: 'arrow', x1: mx, y1: my, x2: mx + v2[0] * p.sd[1], y2: my + v2[1] * p.sd[1], color: 'reference', width: 3, label: 'PC2' });
    out.push({ kind: 'points', xs: [mx], ys: [my], color: 'highlight', radius: 6 });
    return out;
  }, [cloud, p, key, showEllipse, showProjection]);

  const [l1, l2] = [p.sd[0] ** 2, p.sd[1] ** 2];

  return (
    <Stage
      pinned={
        <>
          <Plot2D
            xDomain={[-PCA_VIEW, PCA_VIEW]}
            yDomain={[-PCA_VIEW, PCA_VIEW]}
            layers={layers}
            xLabel="x"
            yLabel="y"
            equalAspect
            height="fill"
          />
          <Readout
            items={[
              { label: 'n', value: cloud.xs.length, decimals: 0 },
              { label: 'mean', value: `(${fmt(p.mean[0])}, ${fmt(p.mean[1])})` },
              { label: 'σ₁, σ₂ of X', value: `${fmt(p.sigma[0])}, ${fmt(p.sigma[1])}` },
              { label: 'sd₁ = σ₁/√(n−1)', value: p.sd[0], decimals: 3 },
              { label: 'sd₂ = σ₂/√(n−1)', value: p.sd[1], decimals: 3 },
              { label: 'λ₁, λ₂ of cov', value: `${fmt(l1, 3)}, ${fmt(l2, 3)}` },
              { label: 'explained by PC1', value: `${(100 * p.explained).toFixed(1)}%` },
            ]}
          />
          <Formula>
            X − mean = UΣVᵀ
            <FormulaGap />
            <Mark color="fit">PC1 = v₁ = ({fmt(p.axes[0][0])}, {fmt(p.axes[0][1])})</Mark>
            <FormulaGap />
            <Mark color="reference">PC2 = v₂ = ({fmt(p.axes[1][0])}, {fmt(p.axes[1][1])})</Mark>
            <FormulaGap />
            σ₁²/(σ₁² + σ₂²) = {(100 * p.explained).toFixed(1)}%
          </Formula>
          <Formula>
            cov = XᵀX/(n − 1) = {mat(p.covariance)}
            <FormulaGap />
            eigenvalues λ = σ²/(n − 1) = {fmt(l1, 3)}, {fmt(l2, 3)}
            {showProjection && (
              <>
                <FormulaGap />
                <Mark color="residual">Σ residual²</Mark> = σ₂² = {fmt(p.sigma[1] ** 2, 3)}
              </>
            )}
          </Formula>
        </>
      }
    />
  );
}
