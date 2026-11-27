/**
 * simulate(processes, config) -> Timeline (CLAUDE.md §4.1).
 *
 * A pure function: it precomputes the whole run as per-tick snapshots so the
 * UI can play, pause, step, rewind and scrub by just choosing an index.
 */
import type { RuntimeProcess, SchedContext, SchedulerPolicy } from './policy';
import type {
  AlgorithmConfig,
  CpuSlot,
  GanttSegment,
  NarratorEvent,
  ProcessSpec,
  ProcessView,
  SimulationConfig,
  Snapshot,
  Timeline,
} from './types';
import { DEFAULT_MAX_TICKS, DEFAULT_MFQ_LEVELS } from './types';
import { createFcfs } from './algorithms/fcfs';
import { createSjfNonPreemptive } from './algorithms/sjfNonPreemptive';
import { createSrtf } from './algorithms/srtf';
import { createRoundRobin } from './algorithms/roundRobin';
import { createPriority } from './algorithms/priority';
import { createMfq } from './algorithms/mfq';
import { byArrivalThenPid } from './algorithms/shared';

export class SimulationInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SimulationInputError';
  }
}

export function createPolicy(algorithm: AlgorithmConfig): SchedulerPolicy {
  switch (algorithm.kind) {
    case 'fcfs':
      return createFcfs();
    case 'sjf-np':
      return createSjfNonPreemptive();
    case 'srtf':
      return createSrtf();
    case 'rr':
      return createRoundRobin(algorithm.quantum);
    case 'priority-np':
      return createPriority(false, algorithm.aging);
    case 'priority-p':
      return createPriority(true, algorithm.aging);
    case 'mfq':
      return createMfq(algorithm.levels ?? DEFAULT_MFQ_LEVELS, algorithm.boostInterval);
  }
}

export function simulate(processes: readonly ProcessSpec[], config: SimulationConfig): Timeline {
  validate(processes, config);
  const switchCost = config.contextSwitch ?? 0;
  const maxTicks = config.maxTicks ?? DEFAULT_MAX_TICKS;
  const policy = createPolicy(config.algorithm);

  const procs: RuntimeProcess[] = processes
    .map((spec) => ({
      spec: { ...spec },
      pid: spec.pid,
      arrival: spec.arrival,
      burst: spec.burst,
      remaining: spec.burst,
      state: 'not-arrived' as const,
      firstRun: null,
      completion: null,
      waited: 0,
      currentWait: 0,
    }))
    .sort(byArrivalThenPid);
  const byPid = [...procs].sort((a, b) => a.pid - b.pid);

  let time = 0;
  let running: RuntimeProcess | null = null;
  let sliceUsed = 0;
  let switchLeft = 0;
  let lastDispatched: number | null = null;
  let contextSwitches = 0;
  let completed = 0;
  let wasIdle = false;
  let arrivals: RuntimeProcess[] = [];
  let events: NarratorEvent[] = [];
  const gantt: GanttSegment[] = [];
  const snapshots: Snapshot[] = [];

  const ctx: SchedContext = {
    get time() {
      return time;
    },
    get running() {
      return running;
    },
    get sliceUsed() {
      return sliceUsed;
    },
    get arrivals() {
      return arrivals;
    },
    emit(event) {
      events.push(event);
    },
    renewSlice() {
      sliceUsed = 0;
    },
  };

  const view = (p: RuntimeProcess): ProcessView => ({
    pid: p.pid,
    arrival: p.arrival,
    burst: p.burst,
    state: p.state,
    remaining: p.remaining,
    ...policy.extras?.(p),
    waitedSoFar: p.waited,
    currentWait: p.currentWait,
    firstRun: p.firstRun,
    completion: p.completion,
  });

  const snapshot = (cpu: CpuSlot | null): Snapshot => ({
    tick: time,
    cpu,
    queues: policy.queues(),
    processes: byPid.map(view),
    gantt: gantt.map((s) => ({ ...s })),
    events,
    contextSwitches,
    sliceUsed: cpu?.kind === 'run' ? sliceUsed : 0,
  });

  for (; ; time++) {
    events = [];

    // 1. Completion of the process that just ran.
    if (running && running.remaining === 0) {
      running.state = 'done';
      running.completion = time;
      completed++;
      const turnaround = time - running.arrival;
      ctx.emit({
        type: 'process.complete',
        params: { pid: running.pid, time, turnaround, waiting: turnaround - running.burst },
      });
      running = null;
    }

    if (completed === procs.length || time >= maxTicks) {
      snapshots.push(snapshot(null));
      break;
    }

    // 2. Periodic policy work (aging, boost).
    policy.onBoundary?.(ctx);

    // 3. Arrivals, in PID order.
    arrivals = procs.filter((p) => p.arrival === time);
    for (const p of arrivals) {
      p.state = 'ready';
      policy.admit(p, ctx);
      const extras = policy.extras?.(p);
      ctx.emit({
        type: 'process.arrive',
        params: {
          pid: p.pid,
          burst: p.burst,
          ...(extras?.priority !== undefined && { priority: extras.priority }),
          ...(extras?.level !== undefined && { level: extras.level }),
        },
      });
    }

    // 4. Preemption / quantum expiry (not during a context switch).
    if (running && switchLeft === 0 && policy.shouldPreempt(running, ctx)) {
      running.state = 'ready';
      running = null;
    }

    // 5. Dispatch.
    if (!running) {
      const next = policy.pick(ctx);
      if (next) {
        running = next;
        next.state = 'running';
        sliceUsed = 0;
        if (lastDispatched !== null && lastDispatched !== next.pid) {
          contextSwitches++;
          if (switchCost > 0) {
            switchLeft = switchCost;
            ctx.emit({ type: 'cpu.contextSwitch', params: { from: lastDispatched, to: next.pid, duration: switchCost } });
          }
        }
        lastDispatched = next.pid;
      } else if (!wasIdle) {
        // The CPU can only be idle while some process has not arrived yet (otherwise the run is over).
        const upcoming = procs.find((p) => p.state === 'not-arrived')!;
        ctx.emit({ type: 'cpu.idle', params: { nextArrival: upcoming.arrival } });
      }
    }

    // 6. Execute tick [time, time + 1).
    let cpu: CpuSlot;
    if (running && switchLeft > 0) {
      switchLeft--;
      cpu = { kind: 'switch', pid: running.pid };
    } else if (running) {
      if (running.firstRun === null) running.firstRun = time;
      running.remaining--;
      sliceUsed++;
      running.currentWait = 0;
      cpu = { kind: 'run', pid: running.pid };
    } else {
      cpu = { kind: 'idle' };
    }
    wasIdle = cpu.kind === 'idle';

    for (const p of procs) {
      if (p.state === 'not-arrived' || p.state === 'done') continue;
      if (cpu.kind === 'run' && p === running) continue;
      p.waited++;
      p.currentWait++;
    }
    policy.afterTick?.(ctx);

    const last = gantt[gantt.length - 1];
    const pid = cpu.kind === 'idle' ? undefined : cpu.pid;
    if (last && last.kind === cpu.kind && last.pid === pid && last.end === time) {
      last.end = time + 1;
    } else {
      gantt.push(pid === undefined ? { kind: cpu.kind, start: time, end: time + 1 } : { kind: cpu.kind, pid, start: time, end: time + 1 });
    }

    snapshots.push(snapshot(cpu));
  }

  return {
    processes: processes.map((p) => ({ ...p })),
    config,
    snapshots,
    gantt: gantt.map((s) => ({ ...s })),
    endTime: time,
    truncated: completed < procs.length,
  };
}

/* ------------------------------------------------------------------------- */

const isInt = (n: number, min: number) => Number.isInteger(n) && n >= min;

function validate(processes: readonly ProcessSpec[], config: SimulationConfig): void {
  const fail = (msg: string): never => {
    throw new SimulationInputError(msg);
  };
  const algo = config.algorithm;
  const needsPriority = algo.kind === 'priority-np' || algo.kind === 'priority-p';
  const seen = new Set<number>();
  for (const p of processes) {
    if (!Number.isInteger(p.pid)) fail(`PID ${p.pid} must be an integer.`);
    if (seen.has(p.pid)) fail(`PID ${p.pid} is used twice.`);
    seen.add(p.pid);
    if (!isInt(p.arrival, 0)) fail(`P${p.pid}: arrival time must be a whole number ≥ 0.`);
    if (!isInt(p.burst, 1)) fail(`P${p.pid}: burst must be a whole number ≥ 1.`);
    if (p.priority !== undefined && !isInt(p.priority, 0)) fail(`P${p.pid}: priority must be a whole number ≥ 0.`);
    if (needsPriority && p.priority === undefined) fail(`P${p.pid}: the Priority algorithm needs a priority.`);
  }
  if (config.contextSwitch !== undefined && !isInt(config.contextSwitch, 0))
    fail('Context-switch time must be a whole number ≥ 0.');
  if (config.maxTicks !== undefined && !isInt(config.maxTicks, 0)) fail('maxTicks must be a whole number ≥ 0.');
  if (algo.kind === 'rr' && !isInt(algo.quantum, 1)) fail('The quantum must be a whole number ≥ 1.');
  if ((algo.kind === 'priority-np' || algo.kind === 'priority-p') && algo.aging && !isInt(algo.aging.interval, 1))
    fail('The aging interval must be a whole number ≥ 1.');
  if (algo.kind === 'mfq') {
    const levels = algo.levels ?? DEFAULT_MFQ_LEVELS;
    if (levels.length === 0) fail('MFQ needs at least one level.');
    for (const l of levels) if (l.quantum !== null && !isInt(l.quantum, 1)) fail('Every MFQ quantum must be ≥ 1.');
    if (algo.boostInterval !== undefined && !isInt(algo.boostInterval, 1))
      fail('The boost interval must be a whole number ≥ 1.');
  }
}
