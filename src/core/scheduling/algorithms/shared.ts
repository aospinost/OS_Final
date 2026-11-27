import type { RuntimeProcess } from '../policy';
import type { TieBreak } from '../types';

/** The universal tie-break (CLAUDE.md §4.2): earlier arrival first, then lower PID. */
export function byArrivalThenPid(a: RuntimeProcess, b: RuntimeProcess): number {
  return a.arrival - b.arrival || a.pid - b.pid;
}

/** Comparator: lower key first, then the universal tie-break. */
export function byKey(key: (p: RuntimeProcess) => number) {
  return (a: RuntimeProcess, b: RuntimeProcess): number => key(a) - key(b) || byArrivalThenPid(a, b);
}

export interface BestPick {
  best: RuntimeProcess;
  /** Which tie-break rule decided, or null if the key alone decided. */
  tieBreak: TieBreak | null;
}

/** Find the process with the lowest key (without removing it). */
export function findBest(list: readonly RuntimeProcess[], key: (p: RuntimeProcess) => number): BestPick | null {
  if (list.length === 0) return null;
  const best = [...list].sort(byKey(key))[0];
  const tied = list.filter((p) => p !== best && key(p) === key(best));
  return { best, tieBreak: tieBreakUsed(best, tied) };
}

/** Which rule made `winner` beat processes that tied with it on the algorithm's own criterion. */
export function tieBreakUsed(winner: RuntimeProcess, tied: readonly RuntimeProcess[]): TieBreak | null {
  if (tied.length === 0) return null;
  return tied.some((p) => p.arrival === winner.arrival) ? 'pid' : 'arrival';
}

export function removeFrom(list: RuntimeProcess[], p: RuntimeProcess): void {
  const i = list.indexOf(p);
  if (i >= 0) list.splice(i, 1);
}

export const pids = (list: readonly RuntimeProcess[]): number[] => list.map((p) => p.pid);
