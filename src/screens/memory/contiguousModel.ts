/**
 * Data behind the Contiguous tab: operation kinds, row parsing, presets and
 * short labels. No React here so it can be unit-tested.
 */
import type { ContiguousOperation, ContiguousStep, FitStrategy } from '../../core/memory/types';
import { parseRows, parseWhole, type OpKindSpec, type OpRow, type ParseResult } from './opRows';

export const STRATEGY_LABEL: Record<FitStrategy, string> = {
  'first-fit': 'First Fit',
  'best-fit': 'Best Fit',
  'worst-fit': 'Worst Fit',
};

export const STRATEGY_RULE: Record<FitStrategy, string> = {
  'first-fit': 'Take the first gap that is long enough, starting from address 0.',
  'best-fit': 'Take the smallest gap that is long enough (the tightest spot).',
  'worst-fit': 'Take the largest gap (leave the biggest leftover).',
};

export const CONTIGUOUS_KINDS: readonly OpKindSpec[] = [
  {
    kind: 'allocate',
    label: 'Allocate',
    metaLabel: 'Car parks',
    hasPid: true,
    fields: [{ key: 'x', label: 'Size', suffix: 'KB', metaLabel: 'Length', metaSuffix: 'm' }],
    defaults: { x: '100', y: '' },
  },
  { kind: 'free', label: 'Free', metaLabel: 'Car leaves', hasPid: true, fields: [], defaults: { x: '', y: '' } },
  { kind: 'compact', label: 'Compact', metaLabel: 'Tow truck', hasPid: false, fields: [], defaults: { x: '', y: '' } },
];

export interface ContiguousSettings {
  totalSize: number;
  osSize: number;
}

export function parseContiguousRows(rows: readonly OpRow[]): ParseResult<ContiguousOperation> {
  return parseRows<ContiguousOperation>(
    rows,
    (row, pid, fail) => {
      if (row.kind === 'free') return { kind: 'free', pid };
      if (row.kind === 'compact') return { kind: 'compact' };
      const size = parseWhole(row.x, 1);
      return size === null ? fail(`P${pid}'s size must be a whole number ≥ 1 KB.`) : { kind: 'allocate', pid, size };
    },
    CONTIGUOUS_KINDS,
  );
}

/** Short label for one step, in OS terms or in the parking-street metaphor. */
export function contiguousOpLabel(op: ContiguousOperation | null, technical = true): string {
  if (op === null) return technical ? 'Start' : 'Empty street';
  if (op.kind === 'allocate') return technical ? `P${op.pid} needs ${op.size} KB` : `Car ${op.pid} (${op.size} m) wants to park`;
  if (op.kind === 'free') return technical ? `P${op.pid} leaves` : `Car ${op.pid} drives away`;
  return technical ? 'Compact' : 'Tow truck pushes the cars together';
}

export type StepOutcome = 'ok' | 'fail' | 'neutral';

/** Did this step's operation succeed, fail, or is there nothing to judge? */
export function contiguousOutcome(step: ContiguousStep): StepOutcome {
  if (step.events.some((e) => e.type === 'contiguous.allocateFailed')) return 'fail';
  if (step.events.some((e) => e.type === 'contiguous.allocate')) return 'ok';
  return 'neutral';
}

export interface ContiguousPreset {
  id: string;
  name: string;
  description: string;
  settings: ContiguousSettings;
  rows: OpRow[];
}

const alloc = (pid: number, size: number): OpRow => ({ kind: 'allocate', pid: String(pid), x: String(size), y: '' });
const free = (pid: number): OpRow => ({ kind: 'free', pid: String(pid), x: '', y: '' });
const compact = (): OpRow => ({ kind: 'compact', pid: '', x: '', y: '' });

export const CONTIGUOUS_PRESETS: readonly ContiguousPreset[] = [
  {
    id: 'best-fit-fails',
    name: 'Best Fit fails where First Fit succeeds',
    description:
      'Two gaps open up (200 KB and 150 KB). Then requests of 120, 80 and 150 KB arrive. Best Fit squeezes the small requests into tight spots and has no room left for the last one.',
    settings: { totalSize: 600, osSize: 0 },
    rows: [alloc(1, 200), alloc(2, 100), alloc(3, 150), alloc(4, 150), free(1), free(3), alloc(5, 120), alloc(6, 80), alloc(7, 150)],
  },
  {
    id: 'external-fragmentation',
    name: "The car doesn't fit (external fragmentation)",
    description:
      'After two processes leave, 260 KB are free in total, but split into three gaps. A 200 KB request fails anyway. Compaction slides everything together and the retry succeeds.',
    settings: { totalSize: 500, osSize: 100 },
    rows: [alloc(1, 100), alloc(2, 80), alloc(3, 120), alloc(4, 60), free(1), free(3), alloc(5, 200), compact(), alloc(5, 200)],
  },
  {
    id: 'coalescing',
    name: 'Freeing and merging gaps (coalescing)',
    description:
      'Memory fills up. When neighbours leave, their gaps merge into one bigger gap, so a large request fits again.',
    settings: { totalSize: 400, osSize: 0 },
    rows: [alloc(1, 100), alloc(2, 100), alloc(3, 100), alloc(4, 100), free(2), free(4), alloc(5, 250), free(3), alloc(5, 250)],
  },
  {
    id: 'textbook',
    name: 'Textbook: partitions 100/500/200/300/600',
    description:
      'The classic exercise: gaps of 100, 500, 200, 300 and 600 KB (in order) are created first, then requests of 212, 417, 112 and 426 KB arrive. Only Best Fit places all four.',
    settings: { totalSize: 1740, osSize: 0 },
    rows: [
      alloc(1, 100),
      alloc(2, 10),
      alloc(3, 500),
      alloc(4, 10),
      alloc(5, 200),
      alloc(6, 10),
      alloc(7, 300),
      alloc(8, 10),
      alloc(9, 600),
      free(1),
      free(3),
      free(5),
      free(7),
      free(9),
      alloc(10, 212),
      alloc(11, 417),
      alloc(12, 112),
      alloc(13, 426),
    ],
  },
];
