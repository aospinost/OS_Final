/**
 * Memory Lab ⇄ URL hash.
 *
 * `#/memory?tab=paging&preset=tiles&m=256&ps=32&osf=1&ops=a1.70_r1.37&t=3`
 * - ops: `a<pid>.<size>` allocate, `f<pid>` free, `c` compact, `r<pid>.<address>` translate (paging),
 *   `r<pid>.<segment>.<offset>` translate (segmentation), `a<pid>.code.200.data.100` allocate segments
 * - contiguous: `m` total KB, `os` OS KB, `focus` narrated strategy
 * - paging: `m` bytes, `ps` page size, `osf` OS frames, `seed` (present = random placement)
 * - segmentation: `m` bytes, `os` OS bytes, `fit` strategy
 */
import { FIT_STRATEGIES, type FitStrategy } from '../core/memory/types';
import { CONTIGUOUS_PRESETS, type ContiguousSettings } from '../screens/memory/contiguousModel';
import { MAX_OPERATIONS, parseSegmentList, type OpRow } from '../screens/memory/opRows';
import { MEMORY_SIZES, normalizePagingSettings, PAGING_PRESETS, type PagingSettings } from '../screens/memory/pagingModel';
import { SEGMENTATION_PRESETS, type SegmentationSettings } from '../screens/memory/segmentationModel';
import { buildHash, esc, readFlag, readInt, unesc, type QueryParams } from './query';

export type MemoryTab = 'contiguous' | 'paging' | 'segmentation';
export const MEMORY_TABS: readonly MemoryTab[] = ['contiguous', 'paging', 'segmentation'];

export interface TabShare<Settings> {
  rows: OpRow[];
  settings: Settings;
  presetId: string | null;
  tick: number;
}

export type MemoryShare =
  | ({ tab: 'contiguous'; focus: FitStrategy } & TabShare<ContiguousSettings>)
  | ({ tab: 'paging' } & TabShare<PagingSettings>)
  | ({ tab: 'segmentation' } & TabShare<SegmentationSettings>);

const LETTER: Record<string, string> = { allocate: 'a', free: 'f', compact: 'c', translate: 'r' };
const KIND: Record<string, string> = { a: 'allocate', f: 'free', c: 'compact', r: 'translate' };

export function encodeOps(rows: readonly OpRow[]): string {
  return rows
    .map((r) => {
      const head = (LETTER[r.kind] ?? 'c') + esc(r.pid.trim());
      if (r.kind === 'free' || r.kind === 'compact') return head;
      if (r.kind === 'translate') return [head, esc(r.x.trim()), ...(r.y.trim() === '' ? [] : [esc(r.y.trim())])].join('.');
      // Allocate: a segment list becomes name.size pairs, anything else is one field.
      const list = /[A-Za-z_]/.test(r.x) ? parseSegmentList(r.x) : null;
      if (list && list.error === null) return [head, ...list.segments.flatMap((s) => [esc(s.name), String(s.size)])].join('.');
      return [head, esc(r.x.trim())].join('.');
    })
    .join('_');
}

export function decodeOps(text: string): OpRow[] | null {
  if (text === '') return null;
  const rows: OpRow[] = [];
  for (const part of text.split('_').slice(0, MAX_OPERATIONS)) {
    const [head, ...fields] = part.split('.');
    const kind = KIND[head.charAt(0)];
    if (kind === undefined) return null;
    const pid = unesc(head.slice(1));
    const values = fields.map(unesc);
    let x = values[0] ?? '';
    let y = values[1] ?? '';
    if (kind === 'allocate' && values.length >= 2) {
      const pairs: string[] = [];
      for (let i = 0; i < values.length; i += 2) pairs.push(`${values[i]} ${values[i + 1] ?? ''}`.trim());
      x = pairs.join(', ');
      y = '';
    }
    rows.push({ kind, pid, x, y });
  }
  return rows;
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

export function memoryParams(s: MemoryShare, technical: boolean): QueryParams {
  const common: QueryParams = [
    ['tab', s.tab],
    ['preset', s.presetId === null ? null : esc(s.presetId)],
  ];
  let specific: QueryParams;
  if (s.tab === 'contiguous') {
    specific = [
      ['m', String(s.settings.totalSize)],
      ['os', String(s.settings.osSize)],
      ['focus', s.focus === 'first-fit' ? null : s.focus],
    ];
  } else if (s.tab === 'paging') {
    specific = [
      ['m', String(s.settings.memorySize)],
      ['ps', String(s.settings.pageSize)],
      ['osf', String(s.settings.osFrames)],
      ['seed', s.settings.random ? String(s.settings.seed) : null],
    ];
  } else {
    specific = [
      ['m', String(s.settings.memorySize)],
      ['os', String(s.settings.osSize)],
      ['fit', s.settings.strategy],
    ];
  }
  return [...common, ...specific, ['ops', encodeOps(s.rows)], ['t', String(s.tick)], ['tech', technical ? '' : null]];
}

export function memoryHref(s: MemoryShare, technical = false, presenter = false): string {
  return buildHash('memory', [...memoryParams(s, technical), ['present', presenter ? '' : null]]);
}

export function readMemoryTab(q: Map<string, string>): MemoryTab {
  const t = q.get('tab');
  return (MEMORY_TABS as readonly string[]).includes(t ?? '') ? (t as MemoryTab) : 'contiguous';
}

/** Partial tab state from the query; settings are validated and clamped. */
export function readMemoryShare(q: Map<string, string>): {
  tab: MemoryTab;
  technical: boolean;
  rows?: OpRow[];
  presetId?: string;
  tick?: number;
  focus?: FitStrategy;
  contiguous?: ContiguousSettings;
  paging?: PagingSettings;
  segmentation?: SegmentationSettings;
} {
  const tab = readMemoryTab(q);
  const out: ReturnType<typeof readMemoryShare> = { tab, technical: readFlag(q, 'tech') };
  const rows = q.has('ops') ? decodeOps(q.get('ops')!) : null;
  if (rows) out.rows = rows;
  const tick = readInt(q.get('t'), 0, 1000);
  if (tick !== null) out.tick = tick;
  const presetIds = (tab === 'contiguous' ? CONTIGUOUS_PRESETS : tab === 'paging' ? PAGING_PRESETS : SEGMENTATION_PRESETS).map((p) => p.id);
  const preset = q.has('preset') ? unesc(q.get('preset')!) : null;
  if (preset !== null && presetIds.includes(preset)) out.presetId = preset;
  const m = q.get('m');

  if (tab === 'contiguous') {
    const focus = q.get('focus');
    if (focus && (FIT_STRATEGIES as readonly string[]).includes(focus)) out.focus = focus as FitStrategy;
    const total = readInt(m, 10, 4096);
    if (total !== null) out.contiguous = { totalSize: total, osSize: clamp(readInt(q.get('os'), 0, 4096) ?? 0, 0, total - 1) };
  } else if (tab === 'paging') {
    const memorySize = readInt(m, 1, 1 << 20);
    if (memorySize !== null && (MEMORY_SIZES as readonly number[]).includes(memorySize)) {
      const seed = readInt(q.get('seed'), 0, 9999);
      out.paging = normalizePagingSettings({
        memorySize,
        pageSize: readInt(q.get('ps'), 1, 1 << 20) ?? 32,
        osFrames: readInt(q.get('osf'), 0, 1000) ?? 0,
        random: seed !== null,
        seed: seed ?? 1,
      });
    }
  } else {
    const memorySize = readInt(m, 16, 8192);
    const fit = q.get('fit');
    if (memorySize !== null) {
      out.segmentation = {
        memorySize,
        osSize: clamp(readInt(q.get('os'), 0, 8192) ?? 0, 0, memorySize - 1),
        strategy: fit && (FIT_STRATEGIES as readonly string[]).includes(fit) ? (fit as FitStrategy) : 'first-fit',
      };
    }
  }
  return out;
}
