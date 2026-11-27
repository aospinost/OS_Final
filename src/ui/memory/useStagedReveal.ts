import { useCallback, useEffect, useState } from 'react';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/**
 * Walks through `count` animation stages (0 … count − 1), one every `ms`
 * milliseconds, restarting whenever `key` changes. With reduced motion the
 * last stage is shown at once. `replay()` starts again from stage 0.
 */
export function useStagedReveal(key: string, count: number, ms = 750): { stage: number; replay: () => void } {
  const last = Math.max(0, count - 1);
  const [state, setState] = useState({ key, stage: prefersReducedMotion() ? last : 0, run: 0 });

  // Restart synchronously when the key changes, so a stale stage is never shown.
  let current = state;
  if (state.key !== key) {
    current = { key, stage: prefersReducedMotion() ? last : 0, run: state.run };
    setState(current);
  }

  useEffect(() => {
    if (current.stage >= last) return;
    const id = window.setTimeout(() => setState((s) => ({ ...s, stage: Math.min(s.stage + 1, last) })), ms);
    return () => window.clearTimeout(id);
  }, [current.stage, current.run, last, ms]);

  const replay = useCallback(() => setState((s) => ({ ...s, stage: 0, run: s.run + 1 })), []);
  return { stage: Math.min(current.stage, last), replay };
}
