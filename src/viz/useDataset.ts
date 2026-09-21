/**
 * A scatter dataset the reader can drag around.
 *
 * Shared by every module whose story starts with "here are some points".
 * The data regenerates whenever the generating parameters change, but a point
 * the reader has moved stays moved until then.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { makeRng, sampleWithNoiseProfile } from '../core/math/random';

export interface Dataset {
  xs: number[];
  ys: number[];
  /** The error spread each point was actually drawn with. */
  sigmas: number[];
}

export interface DatasetOptions {
  count: number;
  /**
   * Overall noise level. Only read through `sigma`, but kept here so that
   * changing it resamples — the regeneration effect watches this list, not the
   * identity of the function.
   */
  noise: number;
  seed: number;
  xRange: [number, number];
  /** The signal the noisy samples are drawn around. */
  truth: (x: number) => number;
  /**
   * Error spread as a function of x. Omit for constant noise at `noise`.
   * Returning the per-point spread lets a view show the true noise band and
   * compute inverse-variance weights without deriving it a second time.
   *
   * **Must be memoized by the caller.** Unlike `truth`, this is a real
   * regeneration dependency: changing the shape of the noise has to resample.
   * Reading it through a ref instead would leave a noise-shape selector doing
   * nothing at all, silently. Pass the result of `noiseProfile(...)` wrapped in
   * a `useMemo` keyed on the profile name and the noise level.
   */
  sigma?: (x: number) => number;
}

export interface DatasetHandle extends Dataset {
  /** Move one point to new data coordinates. */
  move: (index: number, x: number, y: number) => void;
  /** Append a point, for click-to-add. */
  add: (x: number, y: number) => void;
  /** Remove a point by index. */
  remove: (index: number) => void;
  /** Discard edits and resample from the current options. */
  regenerate: () => void;
}

export function useDataset(options: DatasetOptions): DatasetHandle {
  const { count, noise, seed, xRange, truth, sigma } = options;

  // `truth` is typically an inline arrow, so a new identity every render. It is
  // read through a ref: moving the true line should redraw it, not resample.
  // `sigma` is the opposite case and is a real dependency — see its doc comment.
  const truthRef = useRef(truth);
  truthRef.current = truth;

  const generate = useCallback(
    (): Dataset =>
      sampleWithNoiseProfile(
        (x) => truthRef.current(x),
        count,
        xRange[0],
        xRange[1],
        sigma ?? (() => noise),
        seed,
      ),
    [count, noise, seed, xRange[0], xRange[1], sigma],
  );

  const [data, setData] = useState<Dataset>(generate);

  // Resample when the generating parameters change, discarding manual edits —
  // which is the expected behaviour: changing the noise level means asking for
  // a different sample, not a nudge to the one on screen.
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    setData(generate());
  }, [generate]);

  const move = useCallback((index: number, x: number, y: number) => {
    setData((d) => {
      if (index < 0 || index >= d.xs.length) return d;
      const xs = d.xs.slice();
      const ys = d.ys.slice();
      xs[index] = x;
      ys[index] = y;
      // `sigmas` deliberately does not follow a dragged point. It records the
      // spread the point was *drawn* with, and a reader moving it by hand is
      // not redrawing it from the noise model.
      return { ...d, xs, ys };
    });
  }, []);

  const add = useCallback((x: number, y: number) => {
    setData((d) => ({
      xs: [...d.xs, x],
      ys: [...d.ys, y],
      sigmas: [...d.sigmas, d.sigmas.length ? d.sigmas[d.sigmas.length - 1] : 1],
    }));
  }, []);

  const remove = useCallback((index: number) => {
    setData((d) => ({
      xs: d.xs.filter((_, i) => i !== index),
      ys: d.ys.filter((_, i) => i !== index),
      sigmas: d.sigmas.filter((_, i) => i !== index),
    }));
  }, []);

  const regenerate = useCallback(() => setData(generate()), [generate]);

  return { ...data, move, add, remove, regenerate };
}

export interface Dataset3D {
  xs: number[];
  ys: number[];
  /** The response. */
  zs: number[];
  /** The error spread each point was drawn with. */
  sigmas: number[];
}

export interface Dataset3DOptions {
  count: number;
  noise: number;
  seed: number;
  xRange: [number, number];
  yRange: [number, number];
  /** The plane or surface the samples are drawn around. */
  truth: (x: number, y: number) => number;
  /** Error spread as a function of the first predictor. Must be memoized — see `DatasetOptions.sigma`. */
  sigma: (x: number) => number;
}

export interface Dataset3DHandle extends Dataset3D {
  /** Move one point along the response axis, which is the only unambiguous drag in 3D. */
  moveZ: (index: number, z: number) => void;
  regenerate: () => void;
}

/**
 * The 3D counterpart of `useDataset`.
 *
 * Predictors are scattered rather than gridded: a regular lattice would make
 * the fitted plane look better determined than it is, and hides what happens
 * when the predictors are correlated.
 */
export function useDataset3D(options: Dataset3DOptions): Dataset3DHandle {
  const { count, noise, seed, xRange, yRange, truth, sigma } = options;

  const truthRef = useRef(truth);
  truthRef.current = truth;

  const generate = useCallback((): Dataset3D => {
    const rng = makeRng(seed);
    const xs: number[] = [];
    const ys: number[] = [];
    const zs: number[] = [];
    const sigmas: number[] = [];
    for (let i = 0; i < count; i++) {
      const x = rng.uniform(xRange[0], xRange[1]);
      const y = rng.uniform(yRange[0], yRange[1]);
      const s = Math.max(0, sigma(x));
      xs.push(x);
      ys.push(y);
      sigmas.push(s);
      zs.push(truthRef.current(x, y) + (s > 0 ? rng.normal(0, s) : 0));
    }
    return { xs, ys, zs, sigmas };
    // `noise` is not read directly — it reaches this through `sigma` — but it
    // stays listed so that changing the level resamples too.
  }, [count, noise, seed, xRange[0], xRange[1], yRange[0], yRange[1], sigma]);

  const [data, setData] = useState<Dataset3D>(generate);

  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    setData(generate());
  }, [generate]);

  const moveZ = useCallback((index: number, z: number) => {
    setData((d) => {
      if (index < 0 || index >= d.zs.length || !Number.isFinite(z)) return d;
      const zs = d.zs.slice();
      zs[index] = z;
      return { ...d, zs };
    });
  }, []);

  const regenerate = useCallback(() => setData(generate()), [generate]);

  return { ...data, moveZ, regenerate };
}
