/**
 * Round Robin: FIFO queue, each dispatch gets up to `quantum` ticks.
 * When the quantum expires, processes that arrived at that same boundary are
 * already in the queue (the engine admits arrivals first), so they go ahead of
 * the preempted process. With an empty queue the process keeps a fresh quantum.
 */
import type { RuntimeProcess, SchedulerPolicy } from '../policy';
import { pids } from './shared';

export function createRoundRobin(quantum: number): SchedulerPolicy {
  const queue: RuntimeProcess[] = [];
  return {
    admit(p) {
      queue.push(p);
    },
    shouldPreempt(running, ctx) {
      if (ctx.sliceUsed < quantum) return false;
      if (queue.length === 0) {
        ctx.emit({ type: 'rr.quantumRenewed', params: { pid: running.pid, quantum } });
        ctx.renewSlice();
        return false;
      }
      ctx.emit({ type: 'rr.quantumExpired', params: { pid: running.pid, quantum, remaining: running.remaining } });
      queue.push(running);
      return true;
    },
    pick(ctx) {
      const next = queue.shift();
      if (!next) return null;
      ctx.emit({ type: 'rr.dispatch', params: { pid: next.pid, quantum } });
      return next;
    },
    queues: () => [{ id: 'ready', label: `Ready queue (RR, q=${quantum})`, pids: pids(queue) }],
  };
}
