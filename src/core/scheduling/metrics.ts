/**
 * Scheduling metrics (CLAUDE.md §4.2):
 *   turnaround = completion − arrival
 *   waiting    = turnaround − burst
 *   response   = first time on CPU − arrival
 * Averages are over completed processes only.
 */
import type { Pid, Timeline } from './types';

export interface ProcessMetrics {
  pid: Pid;
  arrival: number;
  burst: number;
  completion: number | null;
  turnaround: number | null;
  waiting: number | null;
  /** Known as soon as the process has run once, even if not completed. */
  response: number | null;
}

export interface MetricsSummary {
  /** Sorted by PID. */
  processes: ProcessMetrics[];
  completed: number;
  /** Averages over completed processes; null if none has completed. */
  averages: { turnaround: number; waiting: number; response: number } | null;
  /** Ticks spent executing processes / elapsed ticks (idle and context-switch ticks are not useful work). */
  cpuUtilization: number;
  contextSwitches: number;
  /** Time covered by these metrics. */
  elapsed: number;
  /** Completed processes per tick. */
  throughput: number;
}

/**
 * Metrics at time `atTick` (default: end of the run), i.e. counting only what
 * happened before that boundary. Values outside [0, endTime] are clamped.
 */
export function computeMetrics(timeline: Timeline, atTick: number = timeline.endTime): MetricsSummary {
  const t = Math.min(Math.max(Math.floor(atTick), 0), timeline.endTime);
  const snap = timeline.snapshots[t];

  const processes: ProcessMetrics[] = snap.processes.map((p) => {
    const done = p.completion !== null && p.completion <= t;
    const completion = done ? p.completion : null;
    const turnaround = completion === null ? null : completion - p.arrival;
    return {
      pid: p.pid,
      arrival: p.arrival,
      burst: p.burst,
      completion,
      turnaround,
      waiting: turnaround === null ? null : turnaround - p.burst,
      response: p.firstRun !== null && p.firstRun < t ? p.firstRun - p.arrival : null,
    };
  });

  const done = processes.filter((p) => p.completion !== null);
  // Completed processes always have turnaround, waiting and response.
  const avg = (f: (p: ProcessMetrics) => number | null) => done.reduce((s, p) => s + f(p)!, 0) / done.length;

  let busy = 0;
  for (let i = 0; i < t; i++) if (timeline.snapshots[i].cpu?.kind === 'run') busy++;

  return {
    processes,
    completed: done.length,
    averages:
      done.length === 0
        ? null
        : { turnaround: avg((p) => p.turnaround), waiting: avg((p) => p.waiting), response: avg((p) => p.response) },
    cpuUtilization: t > 0 ? busy / t : 0,
    contextSwitches: snap.contextSwitches,
    elapsed: t,
    throughput: t > 0 ? done.length / t : 0,
  };
}
