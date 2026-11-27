/**
 * Multilevel Feedback Queue (CLAUDE.md §4.2).
 * - New processes enter level 0. The CPU always serves the highest non-empty level.
 * - Using a full quantum demotes the process one level (at the bottom level it
 *   just goes to the tail of that level).
 * - A process waiting at a higher level preempts the running one, which goes to
 *   the tail of its *current* level. Quantum expiry wins over preemption when
 *   both happen at the same boundary (the process did use its full quantum).
 * - A preempted process gets a fresh quantum next time it is dispatched.
 * - Optional boost: every `boostInterval` ticks every process returns to level 0
 *   (behind the ones already there); the running one keeps the CPU with a fresh level-0 quantum.
 */
import type { RuntimeProcess, SchedulerPolicy } from '../policy';
import type { MfqLevelConfig } from '../types';
import { pids } from './shared';

export function createMfq(levels: readonly MfqLevelConfig[], boostInterval?: number): SchedulerPolicy {
  const queues: RuntimeProcess[][] = levels.map(() => []);
  const levelOf = new Map<number, number>();
  const bottom = levels.length - 1;

  const highestNonEmpty = (): number => queues.findIndex((q) => q.length > 0);

  return {
    onBoundary(ctx) {
      if (!boostInterval || ctx.time === 0 || ctx.time % boostInterval !== 0) return;
      const moved: RuntimeProcess[] = [];
      for (let lvl = 1; lvl < queues.length; lvl++) moved.push(...queues[lvl].splice(0));
      const running = ctx.running;
      if (running && (levelOf.get(running.pid) ?? 0) > 0) {
        levelOf.set(running.pid, 0);
        ctx.renewSlice();
        moved.push(running);
      }
      if (moved.length === 0) return;
      for (const p of moved) {
        levelOf.set(p.pid, 0);
        if (p !== running) queues[0].push(p);
      }
      ctx.emit({ type: 'mfq.boost', params: { pids: pids(moved) } });
    },
    admit(p) {
      levelOf.set(p.pid, 0);
      queues[0].push(p);
    },
    shouldPreempt(running, ctx) {
      const level = levelOf.get(running.pid) ?? 0;
      const quantum = levels[level].quantum;
      if (quantum !== null && ctx.sliceUsed >= quantum) {
        if (level < bottom) {
          levelOf.set(running.pid, level + 1);
          queues[level + 1].push(running);
          ctx.emit({ type: 'mfq.demote', params: { pid: running.pid, from: level, to: level + 1, quantum } });
          return true;
        }
        if (highestNonEmpty() === -1) {
          ctx.renewSlice();
          return false;
        }
        queues[level].push(running);
        ctx.emit({ type: 'mfq.quantumExpiredAtBottom', params: { pid: running.pid, level, quantum } });
        return true;
      }
      const higher = highestNonEmpty();
      if (higher !== -1 && higher < level) {
        queues[level].push(running);
        ctx.emit({
          type: 'mfq.preempt',
          params: { pid: running.pid, level, by: queues[higher][0].pid, byLevel: higher },
        });
        return true;
      }
      return false;
    },
    pick(ctx) {
      const level = highestNonEmpty();
      if (level === -1) return null;
      const next = queues[level].shift();
      if (!next) return null;
      ctx.emit({ type: 'mfq.dispatch', params: { pid: next.pid, level, quantum: levels[level].quantum } });
      return next;
    },
    queues: () =>
      queues.map((q, i) => ({
        id: `q${i}`,
        label: levels[i].quantum === null ? `Level ${i} (FCFS)` : `Level ${i} (RR, q=${levels[i].quantum})`,
        pids: pids(q),
      })),
    extras: (p) => ({ level: levelOf.get(p.pid) ?? 0 }),
  };
}
