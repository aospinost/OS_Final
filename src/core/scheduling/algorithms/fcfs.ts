/** First-Come, First-Served: one FIFO queue, never preempts. */
import type { RuntimeProcess, SchedulerPolicy } from '../policy';
import { pids } from './shared';

export function createFcfs(): SchedulerPolicy {
  const queue: RuntimeProcess[] = [];
  return {
    admit(p) {
      queue.push(p);
    },
    shouldPreempt() {
      return false;
    },
    pick(ctx) {
      const next = queue.shift();
      if (!next) return null;
      // Arrivals are admitted in PID order, so an equal-arrival process still queued lost on PID.
      const tieBreak = queue.some((p) => p.arrival === next.arrival) ? 'pid' : null;
      ctx.emit({ type: 'fcfs.dispatch', params: { pid: next.pid, arrival: next.arrival, tieBreak } });
      return next;
    },
    queues: () => [{ id: 'ready', label: 'Ready queue', pids: pids(queue) }],
  };
}
