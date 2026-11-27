/**
 * Scheduling Lab ⇄ URL hash.
 *
 * `#/scheduling?preset=convoy&w=0.24_0.3_0.3&a=fcfs&b=rr.q4&t=5&tech&present`
 * - `w`: workload, one `arrival.burst[.priority]` per process (priority omitted when 1)
 * - `a`: algorithm settings; `b`: second algorithm (compare mode)
 * - settings token: `kind[.q4][.age2][.lv2-4-f][.boost20][.cs1]`
 * - `t`: tick shown; `tech`: technical names; `preset`: preset id (shows its description)
 */
import type { AlgorithmKind, MfqLevelConfig } from '../core/scheduling/types';
import { ALGORITHMS, DEFAULT_SETTINGS, MAX_PROCESSES, PRESETS, type LabSettings, type ProcessRow } from '../screens/scheduling/labModel';
import { buildHash, esc, readFlag, readInt, unesc, type QueryParams } from './query';

export interface SchedulingShare {
  rows: ProcessRow[];
  a: LabSettings;
  /** Second algorithm, when comparing. */
  b: LabSettings | null;
  tick: number;
  presetId: string | null;
  technical: boolean;
}

const KINDS = new Set<string>(ALGORITHMS.map((a) => a.kind));

export function encodeSettings(s: LabSettings): string {
  const parts: string[] = [s.algorithm];
  if (s.algorithm === 'rr') parts.push(`q${s.quantum}`);
  if ((s.algorithm === 'priority-np' || s.algorithm === 'priority-p') && s.agingEnabled) parts.push(`age${s.agingInterval}`);
  if (s.algorithm === 'mfq') {
    parts.push(`lv${s.mfqLevels.map((l) => (l.quantum === null ? 'f' : String(l.quantum))).join('-')}`);
    if (s.boostEnabled) parts.push(`boost${s.boostInterval}`);
  }
  if (s.contextSwitch > 0) parts.push(`cs${s.contextSwitch}`);
  return parts.join('.');
}

function decodeLevels(text: string): MfqLevelConfig[] | null {
  const parts = text.split('-');
  if (parts.length < 2 || parts.length > 4) return null;
  const levels: MfqLevelConfig[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (parts[i] === 'f' && i === parts.length - 1) {
      levels.push({ quantum: null });
      continue;
    }
    const q = readInt(parts[i], 1, 20);
    if (q === null) return null;
    levels.push({ quantum: q });
  }
  return levels;
}

/** Settings from a token; unknown or out-of-range parts fall back to the defaults. Null if the algorithm is unknown. */
export function decodeSettings(token: string): LabSettings | null {
  const [kind, ...parts] = unesc(token).split('.');
  if (!KINDS.has(kind)) return null;
  const s: LabSettings = { ...DEFAULT_SETTINGS, algorithm: kind as AlgorithmKind };
  for (const p of parts) {
    let m: RegExpExecArray | null;
    if ((m = /^q(\d+)$/.exec(p))) s.quantum = readInt(m[1], 1, 10) ?? s.quantum;
    else if ((m = /^age(\d+)$/.exec(p))) {
      const n = readInt(m[1], 1, 20);
      if (n !== null) {
        s.agingEnabled = true;
        s.agingInterval = n;
      }
    } else if ((m = /^lv(.+)$/.exec(p))) s.mfqLevels = decodeLevels(m[1]) ?? s.mfqLevels;
    else if ((m = /^boost(\d+)$/.exec(p))) {
      const n = readInt(m[1], 1, 99);
      if (n !== null) {
        s.boostEnabled = true;
        s.boostInterval = n;
      }
    } else if ((m = /^cs(\d+)$/.exec(p))) s.contextSwitch = readInt(m[1], 0, 3) ?? s.contextSwitch;
  }
  return s;
}

export function encodeWorkload(rows: readonly ProcessRow[]): string {
  return rows
    .map((r) => {
      const fields = [esc(r.arrival.trim()), esc(r.burst.trim())];
      if (r.priority.trim() !== '1') fields.push(esc(r.priority.trim()));
      return fields.join('.');
    })
    .join('_');
}

/** Rows from `w`; cells are kept as text so invalid values show up as table errors. */
export function decodeWorkload(text: string): ProcessRow[] | null {
  if (text === '') return null;
  const rows = text
    .split('_')
    .slice(0, MAX_PROCESSES)
    .map((p) => {
      const [arrival = '', burst = '', priority = '1'] = p.split('.').map(unesc);
      return { arrival, burst, priority };
    });
  return rows.length > 0 ? rows : null;
}

export function schedulingParams(s: SchedulingShare): QueryParams {
  return [
    ['preset', s.presetId === null ? null : esc(s.presetId)],
    ['w', encodeWorkload(s.rows)],
    ['a', encodeSettings(s.a)],
    ['b', s.b === null ? null : encodeSettings(s.b)],
    ['t', String(s.tick)],
    ['tech', s.technical ? '' : null],
  ];
}

export function schedulingHref(s: SchedulingShare, presenter = false): string {
  return buildHash('scheduling', [...schedulingParams(s), ['present', presenter ? '' : null]]);
}

/** Whatever the query says, with null/undefined for missing or invalid parts. */
export function readSchedulingShare(q: Map<string, string>): Partial<SchedulingShare> {
  const out: Partial<SchedulingShare> = {};
  const rows = q.has('w') ? decodeWorkload(q.get('w')!) : null;
  if (rows) out.rows = rows;
  const a = q.has('a') ? decodeSettings(q.get('a')!) : null;
  if (a) out.a = a;
  if (q.has('b')) out.b = decodeSettings(q.get('b')!);
  const tick = readInt(q.get('t'), 0, 100_000);
  if (tick !== null) out.tick = tick;
  const preset = q.has('preset') ? unesc(q.get('preset')!) : null;
  if (preset !== null && PRESETS.some((p) => p.id === preset)) out.presetId = preset;
  if (readFlag(q, 'tech')) out.technical = true;
  return out;
}
