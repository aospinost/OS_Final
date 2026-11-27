/**
 * Data behind the Paging tab: operation kinds, row parsing, presets and
 * labels. No React here so it can be unit-tested.
 */
import type { PagingConfig, PagingOperation, PagingStep } from '../../core/memory/types';
import type { StepOutcome } from './contiguousModel';
import { parseRows, parseWhole, type OpKindSpec, type OpRow, type ParseResult } from './opRows';

export const PAGING_KINDS: readonly OpKindSpec[] = [
  {
    kind: 'allocate',
    label: 'Allocate',
    metaLabel: 'Hang poster',
    hasPid: true,
    fields: [{ key: 'x', label: 'Size', suffix: 'B', metaLabel: 'Size', metaSuffix: 'B' }],
    defaults: { x: '50', y: '' },
  },
  { kind: 'free', label: 'Free', metaLabel: 'Take down', hasPid: true, fields: [], defaults: { x: '', y: '' } },
  {
    kind: 'translate',
    label: 'Translate',
    metaLabel: 'Find spot',
    hasPid: true,
    fields: [{ key: 'x', label: 'Address', metaLabel: 'Spot' }],
    defaults: { x: '0', y: '' },
  },
];

export const MEMORY_SIZES = [64, 128, 256, 512, 1024] as const;

export interface PagingSettings {
  memorySize: number;
  pageSize: number;
  osFrames: number;
  random: boolean;
  seed: number;
}

/** Most frames the frame grid shows; keeps it readable on a projector. */
export const MAX_FRAMES = 64;

/**
 * Page sizes the slider offers for a memory size: powers of 2, at least 2,
 * giving between 2 and MAX_FRAMES frames.
 */
export function pageSizeOptions(memorySize: number): number[] {
  const out: number[] = [];
  for (let p = Math.max(2, memorySize / MAX_FRAMES); p <= memorySize / 2; p *= 2) out.push(p);
  return out;
}

/** Keeps settings valid after the memory or page size changes. */
export function normalizePagingSettings(s: PagingSettings): PagingSettings {
  const options = pageSizeOptions(s.memorySize);
  const pageSize = options.includes(s.pageSize)
    ? s.pageSize
    : options.reduce((best, p) => (Math.abs(p - s.pageSize) < Math.abs(best - s.pageSize) ? p : best), options[0]);
  const frames = s.memorySize / pageSize;
  const osFrames = Math.max(0, Math.min(s.osFrames, frames - 1));
  return { ...s, pageSize, osFrames };
}

export function toPagingConfig(s: PagingSettings): PagingConfig {
  return {
    memorySize: s.memorySize,
    pageSize: s.pageSize,
    osFrames: s.osFrames,
    placement: s.random ? { kind: 'random', seed: s.seed } : { kind: 'ascending' },
  };
}

export function parsePagingRows(rows: readonly OpRow[]): ParseResult<PagingOperation> {
  return parseRows<PagingOperation>(
    rows,
    (row, pid, fail) => {
      if (row.kind === 'free') return { kind: 'free', pid };
      if (row.kind === 'translate') {
        const address = parseWhole(row.x, 0);
        return address === null ? fail('the address must be a whole number ≥ 0.') : { kind: 'translate', pid, address };
      }
      const size = parseWhole(row.x, 1);
      return size === null ? fail(`P${pid}'s size must be a whole number ≥ 1 byte.`) : { kind: 'allocate', pid, size };
    },
    PAGING_KINDS,
  );
}

export function pagingOpLabel(op: PagingOperation | null, technical = true): string {
  if (op === null) return technical ? 'Start' : 'Empty wall';
  if (op.kind === 'allocate') return technical ? `P${op.pid} needs ${op.size} B` : `Hang Poster ${op.pid} (${op.size} B)`;
  if (op.kind === 'free') return technical ? `P${op.pid} leaves` : `Take down Poster ${op.pid}`;
  return technical ? `P${op.pid} reads ${op.address}` : `Find spot ${op.address} of Poster ${op.pid}`;
}

export function pagingOutcome(step: PagingStep): StepOutcome {
  if (step.events.some((e) => e.type === 'paging.allocateFailed' || e.type === 'paging.trap')) return 'fail';
  if (step.events.some((e) => e.type === 'paging.allocate' || e.type === 'paging.translate')) return 'ok';
  return 'neutral';
}

export interface PagingPreset {
  id: string;
  name: string;
  description: string;
  settings: PagingSettings;
  rows: OpRow[];
}

const alloc = (pid: number, size: number): OpRow => ({ kind: 'allocate', pid: String(pid), x: String(size), y: '' });
const free = (pid: number): OpRow => ({ kind: 'free', pid: String(pid), x: '', y: '' });
const read = (pid: number, address: number): OpRow => ({ kind: 'translate', pid: String(pid), x: String(address), y: '' });

export const PAGING_PRESETS: readonly PagingPreset[] = [
  {
    id: 'tiles',
    name: 'Posters cut into tiles',
    description:
      'Processes are cut into equal pages and placed in any free frames. Pages of one process do not need to be next to each other. Watch P3 fail, then fit in scattered frames once P1 leaves.',
    settings: { memorySize: 256, pageSize: 32, osFrames: 1, random: false, seed: 7 },
    rows: [alloc(1, 70), alloc(2, 40), read(1, 37), alloc(3, 100), free(1), alloc(3, 100), read(3, 99), read(2, 45)],
  },
  {
    id: 'binary',
    name: 'Address translation in binary',
    description:
      'One process, several addresses. The low bits (offset) are copied as they are; only the high bits (page → frame) change. Try the page-size slider and watch the split move.',
    settings: { memorySize: 128, pageSize: 16, osFrames: 2, random: true, seed: 3 },
    rows: [alloc(1, 60), read(1, 0), read(1, 17), read(1, 35), read(1, 59), read(1, 60)],
  },
  {
    id: 'internal-fragmentation',
    name: 'Internal fragmentation',
    description:
      'Every process gets whole pages, so the last page is usually only partly used. Bigger pages mean more waste per process. Move the page-size slider to compare.',
    settings: { memorySize: 512, pageSize: 64, osFrames: 0, random: false, seed: 1 },
    rows: [alloc(1, 65), alloc(2, 130), alloc(3, 10), alloc(4, 200)],
  },
];
