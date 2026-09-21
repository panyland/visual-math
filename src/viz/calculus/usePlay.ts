/**
 * The play button of a walk: animate a progress value from 0 to 1 once.
 *
 * The action param is a click counter, so a rise in it is the signal to start.
 * Reset sends it back to 0, which only resyncs the count and does not play.
 * The animation stops on unmount and when a new click restarts it.
 */

import { useEffect, useRef } from 'react';

/**
 * Calls `onProgress` every frame with a value rising from 0 to 1 over
 * `duration` milliseconds, each time `play` increases. `onProgress` may change
 * between renders; the latest one is always called.
 */
export function usePlay(play: number, onProgress: (progress: number) => void, duration = 5000): void {
  const callback = useRef(onProgress);
  callback.current = onProgress;
  const lastPlay = useRef(play);

  useEffect(() => {
    const clicked = play > lastPlay.current;
    lastPlay.current = play;
    if (!clicked) return;
    let raf = 0;
    const started = performance.now();
    const step = () => {
      const progress = Math.min(1, (performance.now() - started) / duration);
      callback.current(progress);
      if (progress < 1) raf = requestAnimationFrame(step);
    };
    callback.current(0);
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [play, duration]);
}
