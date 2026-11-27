/**
 * Editable operation lists shared by the three Memory Lab tabs. Cells are
 * strings so the user can type freely; each tab's model turns rows into core
 * operations and reports plain-English errors. No React here.
 */

/** One row of the operation editor. `x` and `y` mean different things per kind. */
export interface OpRow {
  kind: string;
  pid: string;
  x: string;
  y: string;
}

export interface OpField {
  key: 'x' | 'y';
  label: string;
  /** Short unit or hint shown after the input. */
  suffix?: string;
  /** Label and unit in the tab's metaphor (when technical names are off). */
  metaLabel?: string;
  metaSuffix?: string;
  /** Free text (segment lists) instead of a number. */
  text?: boolean;
  placeholder?: string;
}

export interface OpKindSpec {
  kind: string;
  /** Button / select label, e.g. "Allocate". */
  label: string;
  /** The same operation in the tab's metaphor, e.g. "Car parks". */
  metaLabel: string;
  hasPid: boolean;
  fields: OpField[];
  /** Values for a freshly added row. */
  defaults: { x: string; y: string };
}

export const MAX_OPERATIONS = 24;
export const MAX_PID = 99;

export interface ParseResult<Op> {
  operations: Op[];
  errors: string[];
}

/** Parses a whole number ≥ min, or returns null. */
export function parseWhole(value: string, min: number): number | null {
  const t = value.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return Number.isSafeInteger(n) && n >= min ? n : null;
}

/** Shared row loop: each tab supplies the per-row conversion. */
export function parseRows<Op>(
  rows: readonly OpRow[],
  convert: (row: OpRow, pid: number, fail: (msg: string) => null) => Op | null,
  specs: readonly OpKindSpec[],
): ParseResult<Op> {
  const operations: Op[] = [];
  const errors: string[] = [];
  rows.forEach((row, i) => {
    const prefix = `Step ${i + 1}: `;
    const fail = (msg: string) => {
      errors.push(prefix + msg);
      return null;
    };
    const spec = specs.find((s) => s.kind === row.kind);
    if (spec === undefined) {
      fail(`unknown operation "${row.kind}".`);
      return;
    }
    let pid = 0;
    if (spec.hasPid) {
      const p = parseWhole(row.pid, 1);
      if (p === null || p > MAX_PID) {
        fail(`the process number must be a whole number from 1 to ${MAX_PID}.`);
        return;
      }
      pid = p;
    }
    const op = convert(row, pid, fail);
    if (op !== null) operations.push(op);
  });
  return { operations, errors };
}

/** Parses "code 300, data 200" or "code:300, data:200" into named sizes. */
export function parseSegmentList(text: string): { segments: { name: string; size: number }[]; error: string | null } {
  const parts = text
    .split(/[,;]/)
    .map((p) => p.trim())
    .filter((p) => p !== '');
  if (parts.length === 0) return { segments: [], error: 'list at least one segment, e.g. "code 200, data 100".' };
  const segments: { name: string; size: number }[] = [];
  for (const part of parts) {
    const m = /^([A-Za-z_][\w-]*)\s*[:=\s]\s*(\d+)$/.exec(part);
    if (m === null) return { segments: [], error: `"${part}" should look like "name size", e.g. "code 200".` };
    const size = Number(m[2]);
    if (size < 1) return { segments: [], error: `segment "${m[1]}" must be at least 1 byte.` };
    if (segments.some((s) => s.name === m[1])) return { segments: [], error: `the segment name "${m[1]}" is used twice.` };
    segments.push({ name: m[1], size });
  }
  return { segments, error: null };
}

export function formatSegmentList(segments: readonly { name: string; size: number }[]): string {
  return segments.map((s) => `${s.name} ${s.size}`).join(', ');
}

/** Next unused PID for a new "allocate" row. */
export function nextPid(rows: readonly OpRow[]): number {
  const used = rows.map((r) => parseWhole(r.pid, 1) ?? 0);
  return Math.min(MAX_PID, Math.max(0, ...used) + 1);
}

/** A new row of the given kind, with sensible defaults. */
export function newRow(spec: OpKindSpec, rows: readonly OpRow[]): OpRow {
  let pid = '';
  if (spec.hasPid) {
    // Allocate a new process; free/translate the most recent one.
    const last = [...rows].reverse().find((r) => r.pid.trim() !== '');
    pid = spec.kind === 'allocate' || last === undefined ? String(nextPid(rows)) : last.pid;
  }
  return { kind: spec.kind, pid, ...spec.defaults };
}
