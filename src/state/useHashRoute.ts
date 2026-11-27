import { useEffect, useState } from 'react';
import { parseHash, type Route } from './route';

/**
 * Current route, kept in sync with `window.location.hash`. `navKey` changes on
 * every real navigation (a clicked link, back/forward, a pasted URL), so the
 * screen can remount and load the scenario from the new hash. Screens update
 * the hash with replaceState, which fires no event and so never remounts.
 */
export function useHashRoute(): { route: Route; navKey: number } {
  const [state, setState] = useState(() => ({ route: parseHash(window.location.hash), navKey: 0 }));

  useEffect(() => {
    const onChange = () => setState((s) => ({ route: parseHash(window.location.hash), navKey: s.navKey + 1 }));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return state;
}
