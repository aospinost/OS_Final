// Small helpers shared by the scheduling tests. Not used by the app.
import type { GanttSegment, ProcessSpec, Timeline } from './types';

export function p(pid: number, arrival: number, burst: number, priority?: number): ProcessSpec {
  return priority === undefined ? { pid, arrival, burst } : { pid, arrival, burst, priority };
}

/** Compact Gantt string, e.g. "P1[0-4] P2[4-7] idle[7-9] cs>P3[9-10]". */
export function ganttString(segments: GanttSegment[] | Timeline): string {
  const segs = Array.isArray(segments) ? segments : segments.gantt;
  return segs
    .map((s) => {
      const name = s.kind === 'idle' ? 'idle' : s.kind === 'switch' ? `cs>P${s.pid}` : `P${s.pid}`;
      return `${name}[${s.start}-${s.end}]`;
    })
    .join(' ');
}
