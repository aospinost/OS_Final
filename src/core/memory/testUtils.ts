// Small helpers shared by the memory tests. Not used by the app.
import type { FrameView, MemoryBlock, MemoryEvent, MemoryEventParams, MemoryEventType } from './types';

/** Compact memory-bar string, e.g. "OS[0-10] P1[10-30] free[30-100]" or "P1.code[10-30]". */
export function layoutString(blocks: readonly MemoryBlock[]): string {
  return blocks
    .map((b) => {
      const end = b.start + b.size;
      if (b.kind === 'os') return `OS[${b.start}-${end}]`;
      if (b.kind === 'hole') return `free[${b.start}-${end}]`;
      const name = b.segment === undefined ? `P${b.pid}` : `P${b.pid}.${b.segment}`;
      return `${name}[${b.start}-${end}]`;
    })
    .join(' ');
}

/** Compact frame-table string, e.g. "OS P1.0 P1.1 - -". */
export function frameString(frames: readonly FrameView[]): string {
  return frames
    .map((f) => (f.kind === 'os' ? 'OS' : f.kind === 'free' ? '-' : `P${f.pid}.${f.page}`))
    .join(' ');
}

/** The params of the only event of type `type` in `events` (fails if there is not exactly one). */
export function only<K extends MemoryEventType>(events: readonly MemoryEvent[], type: K): MemoryEventParams[K] {
  const found = events.filter((e) => e.type === type);
  if (found.length !== 1) {
    throw new Error(`Expected exactly one '${type}' event, got ${found.length}: ${events.map((e) => e.type).join(', ')}`);
  }
  return found[0].params as MemoryEventParams[K];
}
