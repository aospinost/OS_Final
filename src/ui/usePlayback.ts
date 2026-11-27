import { useCallback, useEffect, useState } from 'react';

export const SPEEDS = [
  { label: '0.5×', ms: 1600 },
  { label: '1×', ms: 800 },
  { label: '2×', ms: 400 },
  { label: '4×', ms: 200 },
] as const;

export interface Playback {
  tick: number;
  last: number;
  playing: boolean;
  speedIndex: number;
  setTick: (t: number) => void;
  setSpeedIndex: (i: number) => void;
  togglePlay: () => void;
  stepForward: () => void;
  stepBack: () => void;
  reset: () => void;
  toEnd: () => void;
}

/**
 * Chooses which precomputed snapshot is shown (0…last). The simulation itself
 * never changes; play/pause/step/scrub only move this index.
 * `initialTick` is where a shared link opens (clamped to the run).
 */
export function usePlayback(last: number, initialTick = 0): Playback {
  const [rawTick, setRawTick] = useState(initialTick);
  const [playing, setPlaying] = useState(false);
  const [speedIndex, setSpeedIndex] = useState(1);
  const tick = Math.min(rawTick, last);

  const setTick = useCallback((t: number) => setRawTick(Math.max(0, Math.min(t, last))), [last]);

  useEffect(() => {
    if (!playing) return;
    if (tick >= last) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => setRawTick(tick + 1), SPEEDS[speedIndex].ms);
    return () => window.clearTimeout(id);
  }, [playing, tick, last, speedIndex]);

  return {
    tick,
    last,
    playing,
    speedIndex,
    setTick: (t) => {
      setPlaying(false);
      setTick(t);
    },
    setSpeedIndex,
    togglePlay: () => {
      if (!playing && tick >= last) setRawTick(0);
      setPlaying((p) => !p);
    },
    stepForward: () => {
      setPlaying(false);
      setTick(tick + 1);
    },
    stepBack: () => {
      setPlaying(false);
      setTick(tick - 1);
    },
    reset: () => {
      setPlaying(false);
      setRawTick(0);
    },
    toEnd: () => {
      setPlaying(false);
      setRawTick(last);
    },
  };
}
