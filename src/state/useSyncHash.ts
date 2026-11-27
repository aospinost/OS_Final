import { useEffect } from 'react';
import { usePresenter } from './presenter';
import { buildHash, type QueryParams } from './query';

/**
 * Keeps the URL hash equal to the screen's current state, so the address bar
 * (and "Copy link") always reproduces what is on screen. Uses replaceState:
 * no history entry per tick, and no `hashchange` event (which would remount).
 */
export function useSyncHash(path: string, params: QueryParams): void {
  const { presenter } = usePresenter();
  const hash = buildHash(path, [...params, ['present', presenter ? '' : null]]);
  useEffect(() => {
    if (window.location.hash !== hash) window.history.replaceState(null, '', hash);
  }, [hash]);
}
