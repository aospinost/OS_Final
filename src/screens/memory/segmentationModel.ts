/**
 * Data behind the Segmentation tab: operation kinds, row parsing, presets and
 * labels. No React here so it can be unit-tested.
 */
import type { FitStrategy, SegmentationOperation, SegmentationStep } from '../../core/memory/types';
import type { StepOutcome } from './contiguousModel';
import { parseRows, parseSegmentList, parseWhole, type OpKindSpec, type OpRow, type ParseResult } from './opRows';

export const SEGMENTATION_KINDS: readonly OpKindSpec[] = [
  {
    kind: 'allocate',
    label: 'Allocate',
    metaLabel: 'Store boxes',
    hasPid: true,
    fields: [{ key: 'x', label: 'Segments', metaLabel: 'Boxes', text: true, placeholder: 'code 200, data 100' }],
    defaults: { x: 'code 120, data 60, stack 40', y: '' },
  },
  { kind: 'free', label: 'Free', metaLabel: 'Collect boxes', hasPid: true, fields: [], defaults: { x: '', y: '' } },
  { kind: 'compact', label: 'Compact', metaLabel: 'Push together', hasPid: false, fields: [], defaults: { x: '', y: '' } },
  {
    kind: 'translate',
    label: 'Translate',
    metaLabel: 'Reach into box',
    hasPid: true,
    fields: [
      { key: 'x', label: 'Segment #', metaLabel: 'Box #' },
      { key: 'y', label: 'Offset', metaLabel: 'How deep' },
    ],
    defaults: { x: '0', y: '0' },
  },
];

export interface SegmentationSettings {
  memorySize: number;
  osSize: number;
  strategy: FitStrategy;
}

export function parseSegmentationRows(rows: readonly OpRow[]): ParseResult<SegmentationOperation> {
  return parseRows<SegmentationOperation>(
    rows,
    (row, pid, fail) => {
      if (row.kind === 'free') return { kind: 'free', pid };
      if (row.kind === 'compact') return { kind: 'compact' };
      if (row.kind === 'translate') {
        const segment = parseWhole(row.x, 0);
        if (segment === null) return fail('the segment number must be a whole number ≥ 0.');
        const offset = parseWhole(row.y, 0);
        if (offset === null) return fail('the offset must be a whole number ≥ 0.');
        return { kind: 'translate', pid, segment, offset };
      }
      const { segments, error } = parseSegmentList(row.x);
      return error !== null ? fail(`P${pid}: ${error}`) : { kind: 'allocate', pid, segments };
    },
    SEGMENTATION_KINDS,
  );
}

export function segmentationOpLabel(op: SegmentationOperation | null, technical = true): string {
  if (op === null) return technical ? 'Start' : 'Empty shelf';
  if (op.kind === 'allocate') {
    const n = op.segments.length;
    return technical ? `P${op.pid} needs ${n} segment${n === 1 ? '' : 's'}` : `Client ${op.pid} stores ${n} box${n === 1 ? '' : 'es'}`;
  }
  if (op.kind === 'free') return technical ? `P${op.pid} leaves` : `Client ${op.pid} collects their boxes`;
  if (op.kind === 'compact') return technical ? 'Compact' : 'Push all boxes together';
  return technical ? `P${op.pid} reads (${op.segment}, ${op.offset})` : `Client ${op.pid} reaches into box #${op.segment}`;
}

export function segmentationOutcome(step: SegmentationStep): StepOutcome {
  if (
    step.events.some(
      (e) => e.type === 'segmentation.allocateFailed' || e.type === 'segmentation.fault' || e.type === 'segmentation.invalidSegment',
    )
  )
    return 'fail';
  if (step.events.some((e) => e.type === 'segmentation.allocate' || e.type === 'segmentation.translate')) return 'ok';
  return 'neutral';
}

export interface SegmentationPreset {
  id: string;
  name: string;
  description: string;
  settings: SegmentationSettings;
  rows: OpRow[];
}

const alloc = (pid: number, segments: string): OpRow => ({ kind: 'allocate', pid: String(pid), x: segments, y: '' });
const free = (pid: number): OpRow => ({ kind: 'free', pid: String(pid), x: '', y: '' });
const compact = (): OpRow => ({ kind: 'compact', pid: '', x: '', y: '' });
const read = (pid: number, segment: number, offset: number): OpRow => ({
  kind: 'translate',
  pid: String(pid),
  x: String(segment),
  y: String(offset),
});

export const SEGMENTATION_PRESETS: readonly SegmentationPreset[] = [
  {
    id: 'segfault',
    name: 'Boxes on a shelf, and a segmentation fault',
    description:
      'Each process is a set of labelled boxes (code, data, stack…) placed separately. An address is (box number, position inside the box). Reaching past the end of a box is a segmentation fault.',
    settings: { memorySize: 1024, osSize: 128, strategy: 'first-fit' },
    rows: [
      alloc(1, 'code 200, data 100, stack 80'),
      alloc(2, 'code 150, heap 120'),
      read(1, 0, 50),
      read(1, 2, 79),
      read(1, 2, 80),
      read(2, 1, 200),
      read(2, 3, 0),
    ],
  },
  {
    id: 'compaction',
    name: 'Fragmented shelf and compaction',
    description:
      'Boxes leave gaps when a process frees them. A big box no longer fits even though enough shelf is free in total. Compaction slides the boxes together and updates every base in the segment tables.',
    settings: { memorySize: 1024, osSize: 64, strategy: 'best-fit' },
    rows: [
      alloc(1, 'code 160, data 120'),
      alloc(2, 'code 200, stack 100'),
      alloc(3, 'code 140, heap 80'),
      free(1),
      free(3),
      alloc(4, 'code 100, heap 400'),
      compact(),
      alloc(4, 'code 100, heap 400'),
      read(2, 1, 99),
      read(4, 1, 400),
    ],
  },
];
