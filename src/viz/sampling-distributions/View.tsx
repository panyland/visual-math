/**
 * Draw a sample, compute one number, drop it in the pile. Then do it again.
 *
 * Four claims, each visible rather than asserted:
 *
 * 1. An estimate is a random variable. The top plot shows the population and
 *    the sample actually drawn from it; the tick is the one number that sample
 *    produced, and it moves every time the sample is redrawn.
 * 2. Its distribution is narrower than the population, by √n. The pile below
 *    shares the population's x axis for exactly this reason: the same units,
 *    directly underneath, so σ/√n is something the reader sees rather than
 *    reads.
 * 3. That distribution goes normal whatever the population looked like — a
 *    block, a skew, two humps — which is the central limit theorem, and the
 *    predicted bell is drawn over the pile to be checked against it.
 * 4. It is a claim about averages, not about estimates in general. The maximum
 *    never goes normal and the Cauchy's mean never settles at all: switch to
 *    either and the prediction is withdrawn rather than quietly drawn wrong.
 *
 * The pile is built from replicates that depend only on (seed, k), so it is a
 * pure function of the parameters. The ref cache below only avoids recomputing
 * what the last frame already computed; dropping it would change the speed and
 * nothing else.
 */

import { useEffect, useMemo, useRef } from 'react';
import { Plot2D } from '../../core/plot2d/Plot2D';
import type { Layer } from '../../core/plot2d/layers';
import { defaultMargin } from '../../core/plot2d/viewport';
import { Readout, type ReadoutItem } from '../../ui/Readout';
import { Stage } from '../../ui/Stage';
import type { ViewProps } from '../types';
import type { Params } from './index';
import { Formula, FormulaGap, Mark } from '../calculus/Formula';
import {
  drawSample,
  populationById,
  replicate,
  statisticById,
  type Population,
  type Replicate,
  type Statistic,
} from '../../core/math/sampling';
import { binCentre, binOf, buildPile, dotPositions, normalOverlay, observedSpread, pileWindow } from './pile';

/** Bins across the drawn range. Fine enough to show shape, coarse enough to stack. */
const BINS = 61;

/** Replicates one press of "run" adds, and how long it takes to add them. */
const BURST = 600;
const BURST_MS = 3000;

/** Beyond this the pile stops growing: the picture is long settled and the frame cost is not. */
const MAX_REPLICATES = 20000;

/** Sample dots are laid in this many rows, so a large n is not one solid line. */
const SAMPLE_ROWS = 3;

/** Intervals drawn in the tail, newest last. */
const INTERVALS_SHOWN = 40;

const fmt = (x: number | undefined, decimals = 3) =>
  x === undefined || !Number.isFinite(x) ? '—' : x.toFixed(decimals);

/** How the standard error of each statistic is written. */
const SE_FORMULA: Record<string, string> = {
  mean: 'σ/√n',
  median: '1/(2·f(m)·√n)',
  sd: 'σ·√((κ−1)/(4n))',
  max: '—',
};

/**
 * Run `onFire` once each time an action counter rises.
 *
 * The counter only increases on a click, so a remount — which React's strict
 * mode does on purpose — resyncs without firing.
 */
function useAction(count: number, onFire: () => void): void {
  const callback = useRef(onFire);
  callback.current = onFire;
  const last = useRef(count);
  useEffect(() => {
    const clicked = count > last.current;
    last.current = count;
    if (clicked) callback.current();
  }, [count]);
}

/** Add `BURST` replicates over `BURST_MS`, a frame at a time, on each press. */
function useBurst(count: number, from: () => number, onCount: (replicates: number) => void): void {
  const start = useRef(from);
  start.current = from;
  const emit = useRef(onCount);
  emit.current = onCount;
  const last = useRef(count);
  useEffect(() => {
    const clicked = count > last.current;
    last.current = count;
    if (!clicked) return;
    const base = start.current();
    const began = performance.now();
    let raf = 0;
    const step = () => {
      const p = Math.min(1, (performance.now() - began) / BURST_MS);
      emit.current(Math.min(MAX_REPLICATES, base + Math.round(p * BURST)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [count]);
}

/** The replicates of one (population, n, statistic, seed), grown as the pile grows. */
function useReplicates(pop: Population, n: number, stat: Statistic, seed: number, replicates: number): Replicate[] {
  const key = `${pop.id}|${n}|${stat.id}|${seed}`;
  const cache = useRef<{ key: string; items: Replicate[] }>({ key, items: [] });
  if (cache.current.key !== key) cache.current = { key, items: [] };
  const items = cache.current.items;
  for (let k = items.length; k < replicates; k++) items.push(replicate(pop, n, stat, seed, k));
  return items.slice(0, replicates);
}

/** A wider left margin than the default: counts on the pile run to four digits. */
const PILE_MARGIN = { ...defaultMargin, left: 64 };

export function View({ params, set }: ViewProps<Params>) {
  const { n, seed, replicates, showNormal, showSE, zoomPile, showCI } = params;
  const pop = populationById(params.population);
  const stat = statisticById(params.statistic);

  const replicatesRef = useRef(replicates);
  replicatesRef.current = replicates;

  useAction(params.drawOne, () => set({ replicates: Math.min(MAX_REPLICATES, replicatesRef.current + 1) }));
  useAction(params.reset, () => set({ replicates: 0 }));
  useBurst(
    params.run,
    () => replicatesRef.current,
    (value) => set({ replicates: value }),
  );

  const items = useReplicates(pop, n, stat, seed, replicates);
  const values = useMemo(() => items.map((r) => r.value), [items]);

  const trueValue = stat.trueValue(pop);
  const se = stat.se(pop, n);
  const hasPrediction = trueValue !== undefined && se !== undefined && stat.clt(pop);

  // The most recent sample, shown under the population it came from.
  const sample = useMemo(
    () => (replicates > 0 ? drawSample(pop, n, seed, replicates - 1) : []),
    [pop, n, seed, replicates],
  );
  const estimate = replicates > 0 ? values[values.length - 1] : undefined;

  const popDomain = pop.view;
  const pileDomain = useMemo<[number, number]>(
    () => (zoomPile ? pileWindow(values, popDomain) : popDomain),
    [zoomPile, values, popDomain],
  );

  const density = useMemo(() => {
    const xs: number[] = [];
    const ys: number[] = [];
    const [lo, hi] = popDomain;
    for (let i = 0; i <= 400; i++) {
      const x = lo + ((hi - lo) * i) / 400;
      xs.push(x);
      ys.push(pop.pdf(x));
    }
    return { xs, ys, peak: Math.max(...ys) };
  }, [pop, popDomain]);

  const topLayers = useMemo<Layer[]>(() => {
    const { xs, ys, peak } = density;
    const out: Layer[] = [
      { kind: 'area', xs, y1: ys, y2: xs.map(() => 0), color: 'data', opacity: 0.16 },
      { kind: 'polyline', xs, ys, color: 'data', width: 2 },
    ];
    if (trueValue !== undefined) {
      out.push({ kind: 'vline', x: trueValue, color: 'reference', width: 1.5, dash: [6, 4] });
    }
    if (sample.length) {
      // Rows rather than one line, so 200 dots are still countable.
      out.push({
        kind: 'points',
        xs: sample,
        ys: sample.map((_, i) => -peak * (0.07 + 0.055 * (i % SAMPLE_ROWS))),
        color: 'secondary',
        radius: 3,
        opacity: 0.85,
      });
    }
    if (estimate !== undefined && Number.isFinite(estimate)) {
      out.push(
        { kind: 'vline', x: estimate, color: 'highlight', width: 1.5 },
        {
          kind: 'text',
          x: estimate,
          y: peak,
          text: `${stat.symbol} = ${fmt(estimate)}`,
          color: 'highlight',
          dx: 6,
          dy: -4,
        },
      );
    }
    return out;
  }, [density, trueValue, sample, estimate, stat]);

  const pile = useMemo(() => buildPile(values, pileDomain, BINS), [values, pileDomain]);
  const dots = useMemo(() => dotPositions(values, pile), [values, pile]);
  const pileTop = Math.max(12, pile.maxCount * 1.2);

  const pileLayers = useMemo<Layer[]>(() => {
    const out: Layer[] = [];
    if (showSE && hasPrediction) {
      const lo = (trueValue as number) - (se as number);
      const hi = (trueValue as number) + (se as number);
      out.push({ kind: 'area', xs: [lo, hi], y1: [pileTop, pileTop], y2: [0, 0], color: 'secondary', opacity: 0.12 });
    }
    if (trueValue !== undefined) {
      out.push({ kind: 'vline', x: trueValue, color: 'reference', width: 1.5, dash: [6, 4] });
    }
    if (dots.xs.length) {
      out.push({ kind: 'points', xs: dots.xs, ys: dots.ys, color: 'fit', radius: 2.6, opacity: 0.9 });
      const i = dots.xs.length - 1;
      out.push({ kind: 'points', xs: [dots.xs[i]], ys: [dots.ys[i]], color: 'highlight', radius: 4.5 });
    }
    if (showNormal && hasPrediction && replicates > 0) {
      const curve = normalOverlay(trueValue as number, se as number, pileDomain, replicates, pile.width);
      out.push({ kind: 'polyline', ...curve, color: 'reference', width: 2 });
    }
    if (estimate !== undefined && binOf(pile, estimate) >= 0) {
      out.push({
        kind: 'vline',
        x: binCentre(pile, binOf(pile, estimate)),
        color: 'highlight',
        width: 1,
        dash: [3, 3],
      });
    }
    return out;
  }, [showSE, hasPrediction, trueValue, se, pileTop, dots, showNormal, replicates, pileDomain, pile, estimate]);

  const spread = useMemo(() => observedSpread(values), [values]);

  const coverage = useMemo(() => {
    if (stat.id !== 'mean' || trueValue === undefined) return { covered: 0, of: 0 };
    let covered = 0;
    let of = 0;
    for (const r of items) {
      if (!Number.isFinite(r.lo)) continue;
      of++;
      if (r.lo <= trueValue && trueValue <= r.hi) covered++;
    }
    return { covered, of };
  }, [items, stat, trueValue]);

  const intervalLayers = useMemo<Layer[]>(() => {
    const shown = items.slice(Math.max(0, items.length - INTERVALS_SHOWN));
    const out: Layer[] = [];
    if (trueValue !== undefined) {
      out.push({ kind: 'vline', x: trueValue, color: 'reference', width: 1.5, dash: [6, 4] });
    }
    const covers = { x1: [] as number[], y1: [] as number[], x2: [] as number[], y2: [] as number[] };
    const misses = { x1: [] as number[], y1: [] as number[], x2: [] as number[], y2: [] as number[] };
    shown.forEach((r, i) => {
      if (!Number.isFinite(r.lo)) return;
      const row = i + 1;
      const hit = trueValue !== undefined && r.lo <= trueValue && trueValue <= r.hi;
      const into = hit ? covers : misses;
      into.x1.push(r.lo);
      into.y1.push(row);
      into.x2.push(r.hi);
      into.y2.push(row);
    });
    out.push(
      { kind: 'segments', ...covers, color: 'reference', width: 2 },
      { kind: 'segments', ...misses, color: 'residual', width: 2.5 },
      {
        kind: 'points',
        xs: shown.map((r) => r.value),
        ys: shown.map((_, i) => i + 1),
        color: 'fit',
        radius: 2.4,
      },
    );
    return out;
  }, [items, trueValue]);

  const readout: ReadoutItem[] = [
    { label: 'repeats', value: replicates, decimals: 0 },
    { label: `estimate  ${stat.symbol}`, value: estimate === undefined ? '—' : estimate, decimals: 3 },
    { label: 'true value', value: trueValue === undefined ? '—' : trueValue, decimals: 3 },
    { label: 'SE predicted', value: se === undefined ? '—' : se, decimals: 3 },
    { label: 'spread seen', value: replicates > 1 ? spread.sd : '—', decimals: 3 },
  ];
  if (showCI && coverage.of > 0) {
    readout.push({ label: 'coverage', value: `${((100 * coverage.covered) / coverage.of).toFixed(1)}%` });
  }
  if (pile.offScale > 0) readout.push({ label: 'off scale', value: pile.offScale, decimals: 0 });

  const notes: string[] = [pop.note, stat.note];
  if (!hasPrediction) {
    notes.push(
      stat.id === 'max'
        ? 'No bell is drawn here because there is none to draw: the maximum is not an average, so the central limit theorem says nothing about it. Watch it drift right as n grows instead of tightening.'
        : 'No prediction is drawn: this population has no finite standard deviation, so σ/√n does not exist. Raising n does not help — try the median, which behaves perfectly well here.',
    );
  } else if (stat.asymptotic) {
    notes.push(
      'The predicted curve is a large-n approximation rather than an exact answer at every n. Where the population is thin at its median — the bimodal especially — the pile stays tighter than the prediction until n reaches a few hundred.',
    );
  }
  if (replicates === 0) {
    notes.push('Press “draw one sample” to take one, or “run 600 more” to watch the pile build.');
  }

  return (
    <Stage
      pinned={
        <>
          <Plot2D
            xDomain={popDomain}
            yDomain={[-density.peak * 0.26, density.peak * 1.14]}
            layers={topLayers}
            xLabel="x"
            yLabel="density"
            height="fill"
            fixedView
          />
          <Plot2D
            xDomain={pileDomain}
            yDomain={[0, pileTop]}
            layers={pileLayers}
            xLabel={zoomPile ? `${stat.symbol} (zoomed)` : `${stat.symbol}, on the population’s axis`}
            yLabel="repeats"
            height={240}
            margin={PILE_MARGIN}
            tickCount={4}
            fixedView
          />
          <Readout items={readout} />
          <Formula>
            <Mark color="highlight">{stat.symbol}</Mark> from one sample of n = {n}
            {estimate === undefined ? '' : ` = ${fmt(estimate)}`}
            <FormulaGap />
            SE(<Mark color="highlight">{stat.symbol}</Mark>) ={' '}
            {se === undefined ? (
              <Mark color="reference">— no formula here</Mark>
            ) : (
              <>
                {SE_FORMULA[stat.id] ?? '—'} = <Mark color="reference">{fmt(se)}</Mark>
              </>
            )}
            <FormulaGap />
            spread of <Mark color="fit">{replicates}</Mark> repeats ={' '}
            <Mark color="fit">{replicates > 1 ? fmt(spread.sd) : '—'}</Mark>
          </Formula>
          <div className="note">{notes.join(' ')}</div>
        </>
      }
      scrolling={
        showCI && stat.id === 'mean' ? (
          <>
            <div className="note">
              What “95% confident” claims. Each line is one repeat’s interval, x̄ ± t·s/√n, computed from that sample
              alone — its own s, not the population’s σ. Green lines contain the true value, red ones miss it. Nothing
              about a single interval says which it is; only the long run does.
            </div>
            <Plot2D
              xDomain={pileDomain}
              yDomain={[0, INTERVALS_SHOWN + 1]}
              layers={intervalLayers}
              xLabel="x̄ ± t·s/√n"
              yLabel="last 40 repeats"
              height={300}
              margin={PILE_MARGIN}
              tickCount={4}
              fixedView
            />
            <Readout
              items={[
                { label: 'intervals', value: coverage.of, decimals: 0 },
                { label: 'covered the truth', value: coverage.covered, decimals: 0 },
                {
                  label: 'coverage',
                  value: coverage.of ? `${((100 * coverage.covered) / coverage.of).toFixed(1)}%` : '—',
                },
                { label: 'claimed', value: '95.0%', muted: true },
              ]}
            />
          </>
        ) : undefined
      }
    />
  );
}
