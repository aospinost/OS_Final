/** Shortest Job First, non-preemptive: pick the smallest burst; once started, run to completion. */
import type { RuntimeProcess, SchedulerPolicy } from '../policy';
import { byKey, findBest, pids, removeFrom } from './shared';

const burst = (p: RuntimeProcess) => p.burst;

export function createSjfNonPreemptive(): SchedulerPolicy {
  const ready: RuntimeProcess[] = [];
  return {
    admit(p) {
      ready.push(p);
    },
    shouldPreempt() {
      return false;
    },
    pick(ctx) {
      const found = findBest(ready, burst);
      if (!found) return null;
      removeFrom(ready, found.best);
      ctx.emit({
        type: 'sjf.dispatch',
        params: { pid: found.best.pid, burst: found.best.burst, tieBreak: found.tieBreak, others: pids(ready) },
      });
      return found.best;
    },
    queues: () => [{ id: 'ready', label: 'Ready queue (shortest burst first)', pids: pids([...ready].sort(byKey(burst))) }],
  };
}
