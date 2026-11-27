import { describe, expect, it } from 'vitest';
import { parseHash, routeHref, ROUTES } from './route';

describe('parseHash', () => {
  it('falls back to home for empty or unknown hashes', () => {
    expect(parseHash('')).toBe('home');
    expect(parseHash('#')).toBe('home');
    expect(parseHash('#/')).toBe('home');
    expect(parseHash('#/not-a-screen')).toBe('home');
  });

  it('recognises known screens with or without a leading slash', () => {
    expect(parseHash('#/scheduling')).toBe('scheduling');
    expect(parseHash('#memory')).toBe('memory');
    expect(parseHash('#/Memory/')).toBe('memory');
  });

  it('ignores share-state after "?"', () => {
    expect(parseHash('#/scheduling?tick=4')).toBe('scheduling');
  });
});

describe('routeHref', () => {
  it('round-trips through parseHash', () => {
    for (const r of ROUTES) {
      expect(parseHash(routeHref(r))).toBe(r);
    }
  });
});
