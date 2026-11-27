/**
 * Shortest Remaining Time First (preemptive SJF): always run the process with
 * the least remaining time; a process that is *strictly* shorter preempts.
 */
import type { RuntimeProcess, SchedulerPolicy } from '../policy';
import { byKey, findBest, pids, removeFrom } from './shared';

const remaining = (p: RuntimeProcess) => p.remaining;

export function createSrtf(): SchedulerPolicy {
  const ready: RuntimeProcess[] = [];
  return {
    admit(p) {
      ready.push(p);
    },
    shouldPreempt(running, ctx) {
      const found = findBest(ready, remaining);
      if (!found) return false;
      if (found.best.remaining < running.remaining) {
        ctx.emit({
          type: 'srtf.preempt',
          params: {
            pid: found.best.pid,
            remaining: found.best.remaining,
            preempted: running.pid,
            preemptedRemaining: running.remaining,
          },
        });
        ready.push(running);
        return true;
      }
      const challenger = findBest(ctx.arrivals, remaining)?.best;
      if (challenger) {
        ctx.emit({
          type: 'srtf.keep',
          params: {
            running: running.pid,
            remaining: running.remaining,
            challenger: challenger.pid,
            challengerRemaining: challenger.remaining,
          },
        });
      }
      return false;
    },
    pick(ctx) {
      const found = findBest(ready, remaining);
      if (!found) return null;
      removeFrom(ready, found.best);
      ctx.emit({
        type: 'srtf.dispatch',
        params: { pid: found.best.pid, remaining: found.best.remaining, tieBreak: found.tieBreak, others: pids(ready) },
      });
      return found.best;
    },
    queues: () => [
      { id: 'ready', label: 'Ready queue (shortest remaining first)', pids: pids([...ready].sort(byKey(remaining))) },
    ],
  };
}
