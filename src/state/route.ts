/** Screens reachable through hash-based routing (e.g. `#/scheduling`). */
export const ROUTES = ['home', 'scheduling', 'memory'] as const;
export type Route = (typeof ROUTES)[number];

/**
 * Parses `location.hash` into a route. Anything after `?` is reserved for
 * share-state and ignored here. Unknown or empty hashes fall back to `home`.
 */
export function parseHash(hash: string): Route {
  const path = hash
    .replace(/^#\/?/, '')
    .split('?')[0]
    .replace(/\/+$/, '')
    .toLowerCase();
  return (ROUTES as readonly string[]).includes(path) ? (path as Route) : 'home';
}

/** Builds the `href` for a route. */
export function routeHref(route: Route): string {
  return route === 'home' ? '#/' : `#/${route}`;
}
