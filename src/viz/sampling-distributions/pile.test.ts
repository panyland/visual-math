import { describe, expect, it } from 'vitest';
import { binCentre, binOf, buildPile, dotPositions, normalOverlay, observedSpread, pileWindow } from './pile';

const DOMAIN: [number, number] = [-2, 2];

describe('buildPile', () => {
  it('counts every value exactly once, on screen or off', () => {
    const values = [-3, -1.5, -0.2, 0, 0.1, 0.9, 2.5, 7];
    const pile = buildPile(values, DOMAIN, 8);
    const counted = pile.counts.reduce((a, b) => a + b, 0);
    expect(counted + pile.offScale).toBe(values.length);
    expect(pile.offScale).toBe(3);
  });

  it('puts a value in the bin whose range contains it', () => {
    const pile = buildPile([], DOMAIN, 4);
    expect(pile.width).toBe(1);
    expect(binOf(pile, -1.99)).toBe(0);
    expect(binOf(pile, -0.5)).toBe(1);
    expect(binOf(pile, 0)).toBe(2);
    expect(binOf(pile, 1.99)).toBe(3);
    // Outside the range is off-scale, never clamped into the edge bin.
    expect(binOf(pile, -2.01)).toBe(-1);
    expect(binOf(pile, 2)).toBe(-1);
    expect(binOf(pile, NaN)).toBe(-1);
  });

  it('reports the tallest column', () => {
    const pile = buildPile([0.1, 0.2, 0.3, -1.5], DOMAIN, 4);
    expect(pile.maxCount).toBe(3);
  });

  it('is the same pile whether it is built at once or extended', () => {
    const values = Array.from({ length: 300 }, (_, i) => Math.sin(i) * 1.5);
    const whole = buildPile(values, DOMAIN, 20);
    const first = buildPile(values.slice(0, 120), DOMAIN, 20);
    const rest = buildPile(values.slice(120), DOMAIN, 20);
    expect(whole.counts).toEqual(first.counts.map((c, i) => c + rest.counts[i]));
  });
});

describe('dotPositions', () => {
  it('stacks each bin from the bottom up, one count apart', () => {
    const values = [0.1, 0.2, 0.3];
    const pile = buildPile(values, DOMAIN, 4);
    const dots = dotPositions(values, pile);
    expect(dots.ys).toEqual([0.5, 1.5, 2.5]);
    expect(new Set(dots.xs).size).toBe(1);
    expect(dots.xs[0]).toBe(binCentre(pile, 2));
  });

  it('never moves a dot that has already landed', () => {
    const values = Array.from({ length: 80 }, (_, i) => Math.cos(i));
    const early = dotPositions(values.slice(0, 40), buildPile(values.slice(0, 40), DOMAIN, 16));
    const late = dotPositions(values, buildPile(values, DOMAIN, 16));
    expect(late.xs.slice(0, 40)).toEqual(early.xs);
    expect(late.ys.slice(0, 40)).toEqual(early.ys);
  });

  it('drops off-scale values rather than piling them on the edge', () => {
    const values = [0.1, 99, -99, 0.2];
    const pile = buildPile(values, DOMAIN, 4);
    const dots = dotPositions(values, pile);
    expect(dots.xs.length).toBe(2);
    expect(pile.offScale).toBe(2);
  });

  it('draws one dot per replicate that is on screen', () => {
    const values = Array.from({ length: 500 }, (_, i) => ((i * 37) % 100) / 30 - 1.6);
    const pile = buildPile(values, DOMAIN, 25);
    const dots = dotPositions(values, pile);
    expect(dots.xs.length).toBe(500 - pile.offScale);
    expect(Math.max(...dots.ys)).toBeCloseTo(pile.maxCount - 0.5, 10);
  });
});

describe('normalOverlay', () => {
  it('is scaled to the count axis, so a bin holds the dots it predicts', () => {
    const domain: [number, number] = [-5, 5];
    const binWidth = 0.1;
    const total = 2000;
    const samples = 4000;
    const curve = normalOverlay(0, 1, domain, total, binWidth, samples);
    let area = 0;
    const h = (domain[1] - domain[0]) / samples;
    for (let i = 0; i < curve.ys.length - 1; i++) area += 0.5 * h * (curve.ys[i] + curve.ys[i + 1]);
    expect(area / binWidth).toBeCloseTo(total, 0);
  });

  it('peaks at the predicted centre', () => {
    const curve = normalOverlay(1.3, 0.4, [-2, 4], 500, 0.05);
    const peak = curve.xs[curve.ys.indexOf(Math.max(...curve.ys))];
    expect(peak).toBeCloseTo(1.3, 1);
  });
});

describe('pileWindow', () => {
  it('keeps the population window until there is enough to fit', () => {
    expect(pileWindow([0.1, 0.2], DOMAIN)).toEqual(DOMAIN);
  });

  it('tightens around the middle of the estimates', () => {
    const values = Array.from({ length: 400 }, (_, i) => 0.001 * (i % 40));
    const [lo, hi] = pileWindow(values, DOMAIN);
    expect(hi - lo).toBeLessThan(0.1);
  });

  it('is not dragged away by one wild estimate', () => {
    const values = [...Array.from({ length: 400 }, (_, i) => 0.001 * (i % 40)), 1e6];
    const [lo, hi] = pileWindow(values, DOMAIN);
    expect(hi).toBeLessThan(1);
    expect(lo).toBeGreaterThan(-1);
  });
});

describe('observedSpread', () => {
  it('matches the sample standard deviation and interquartile range', () => {
    const { sd, iqr } = observedSpread([1, 2, 3, 4, 5]);
    expect(sd).toBeCloseTo(Math.sqrt(2.5), 12);
    expect(iqr).toBeCloseTo(2, 12);
  });

  it('has nothing to report from a single replicate', () => {
    expect(observedSpread([1]).sd).toBeNaN();
  });
});
