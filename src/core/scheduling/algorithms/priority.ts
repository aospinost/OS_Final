/**
 * Priority scheduling, non-preemptive and preemptive (one file: they differ
 * only in `shouldPreempt`). Lower number = higher priority.
 *
 * Optional aging: every `interval` consecutive ticks a process spends in the
 * ready queue, its effective priority number drops by 1 (never below 0). The
 * aged priority is kept until the process finishes; the counter restarts
 * whenever the process leaves the ready queue.
 */
import type { RuntimeProcess, SchedulerPolicy } from '../policy';
import type { AgingConfig } from '../types';
import { byKey, findBest, pids, removeFrom } from './shared';

export function createPriority(preemptive: boolean, aging?: AgingConfig): SchedulerPolicy {
  const ready: RuntimeProcess[] = [];
  const effective = new Map<number, number>();
  const ageCounter = new Map<number, number>();

  const prio = (p: RuntimeProcess): number => effective.get(p.pid) ?? basePriority(p);

  const enqueue = (p: RuntimeProcess) => {
    ready.push(p);
    ageCounter.set(p.pid, 0);
  };

  return {
    onBoundary(ctx) {
      if (!aging) return;
      for (const p of [...ready].sort(byKey(prio))) {
        if ((ageCounter.get(p.pid) ?? 0) < aging.interval) continue;
        ageCounter.set(p.pid, 0);
        const from = prio(p);
        const to = Math.max(0, from - 1);
        if (to === from) continue;
        effective.set(p.pid, to);
        ctx.emit({ type: 'priority.aged', params: { pid: p.pid, from, to, waited: aging.interval } });
      }
    },
    admit(p) {
      effective.set(p.pid, basePriority(p));
      enqueue(p);
    },
    shouldPreempt(running, ctx) {
      if (!preemptive) return false;
      const found = findBest(ready, prio);
      if (!found) return false;
      if (prio(found.best) < prio(running)) {
        ctx.emit({
          type: 'priority.preempt',
          params: {
            pid: found.best.pid,
            priority: prio(found.best),
            preempted: running.pid,
            preemptedPriority: prio(running),
          },
        });
        enqueue(running);
        return true;
      }
      const challenger = findBest(ctx.arrivals, prio)?.best;
      if (challenger) {
        ctx.emit({
          type: 'priority.keep',
          params: {
            running: running.pid,
            priority: prio(running),
            challenger: challenger.pid,
            challengerPriority: prio(challenger),
          },
        });
      }
      return false;
    },
    pick(ctx) {
      const found = findBest(ready, prio);
      if (!found) return null;
      removeFrom(ready, found.best);
      ctx.emit({
        type: 'priority.dispatch',
        params: { pid: found.best.pid, priority: prio(found.best), tieBreak: found.tieBreak, others: pids(ready) },
      });
      return found.best;
    },
    afterTick() {
      if (!aging) return;
      for (const p of ready) ageCounter.set(p.pid, (ageCounter.get(p.pid) ?? 0) + 1);
    },
    queues: () => [
      { id: 'ready', label: 'Ready queue (best priority first)', pids: pids([...ready].sort(byKey(prio))) },
    ],
    extras: (p) => ({ priority: basePriority(p), effectivePriority: prio(p) }),
  };
}

function basePriority(p: RuntimeProcess): number {
  // simulate() validates that every process has a priority for these algorithms.
  return p.spec.priority ?? 0;
}
