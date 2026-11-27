/**
 * Share-state lives in the URL hash after "?": `#/scheduling?w=0.24_0.3&a=fcfs&t=5`.
 * Values are built from short fields joined by "." (fields) and "_" (lists),
 * so every user-typed field is escaped with `esc`, which leaves only letters,
 * digits and %XX. Numbers therefore stay readable.
 */

/** Escapes everything except ASCII letters and digits. */
export function esc(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*._~-]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** Inverse of `esc`; malformed escapes are returned as they are. */
export function unesc(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** The parameters after "?" in a hash, values still escaped. */
export function readQuery(hash: string = typeof window === 'undefined' ? '' : window.location.hash): Map<string, string> {
  const query = hash.split('?').slice(1).join('?');
  const out = new Map<string, string>();
  for (const part of query.split('&')) {
    if (part === '') continue;
    const eq = part.indexOf('=');
    const key = eq === -1 ? part : part.slice(0, eq);
    out.set(key, eq === -1 ? '' : part.slice(eq + 1));
  }
  return out;
}

export type QueryParams = [key: string, value: string | null | undefined][];

/** `#/<path>?k=v&…`; entries with a null/undefined value are skipped. Values must already be safe. */
export function buildHash(path: string, params: QueryParams): string {
  const query = params
    .filter((p): p is [string, string] => p[1] !== null && p[1] !== undefined)
    .map(([k, v]) => (v === '' ? k : `${k}=${v}`))
    .join('&');
  return query === '' ? `#/${path}` : `#/${path}?${query}`;
}

/** Whole number in [min, max] from a query value, or null. */
export function readInt(value: string | undefined, min: number, max: number): number | null {
  if (value === undefined || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return n >= min && n <= max ? n : null;
}

/** True when a flag parameter is present (`present`, `present=1`), false for `=0`. */
export function readFlag(q: Map<string, string>, key: string): boolean {
  return q.has(key) && q.get(key) !== '0';
}
