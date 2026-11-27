/**
 * The contract between the generic tick engine (`simulate.ts`) and one
 * scheduling algorithm (`algorithms/*.ts`).
 *
 * Order of operations at every time boundary t (see simulate.ts):
 *   1. the running process completes if it has no time left;
 *   2. `onBoundary` (MFQ boost, priority aging);
 *   3. arrivals at t are `admit`ted, in PID order;
 *   4. if a process holds the CPU (and is not mid context switch), `shouldPreempt`;
 *   5. if the CPU is free, `pick`;
 *   6. the CPU executes tick [t, t+1); then `afterTick`.
 */
import type { NarratorEvent, Pid, ProcessSpec, ProcessState, ProcessView, QueueView } from './types';

/** Mutable per-process state owned by the engine. Policies may read it but only the engine writes it. */
export interface RuntimeProcess {
  readonly spec: ProcessSpec;
  readonly pid: Pid;
  readonly arrival: number;
  readonly burst: number;
  remaining: number;
  state: ProcessState;
  firstRun: number | null;
  completion: number | null;
  waited: number;
  currentWait: number;
}

export interface SchedContext {
  /** Current boundary. */
  readonly time: number;
  /** Process holding the CPU, if any. */
  readonly running: RuntimeProcess | null;
  /** Ticks the running process has executed since it was dispatched (or since its quantum was renewed). */
  readonly sliceUsed: number;
  /** Processes admitted at this boundary. */
  readonly arrivals: readonly RuntimeProcess[];
  emit(event: NarratorEvent): void;
  /** Give the running process a fresh quantum without a dispatch. */
  renewSlice(): void;
}

export interface SchedulerPolicy {
  onBoundary?(ctx: SchedContext): void;
  /** A process arrives: put it in a ready queue. */
  admit(p: RuntimeProcess, ctx: SchedContext): void;
  /**
   * Called with `ctx.running` set. Return true to take the CPU away; the policy
   * must already have put the running process back in a ready queue.
   */
  shouldPreempt(running: RuntimeProcess, ctx: SchedContext): boolean;
  /** Remove and return the next process to run (emitting a dispatch event), or null if nobody is ready. */
  pick(ctx: SchedContext): RuntimeProcess | null;
  afterTick?(ctx: SchedContext): void;
  queues(): QueueView[];
  /** Algorithm-specific fields for the process view. */
  extras?(p: RuntimeProcess): Pick<ProcessView, 'priority' | 'effectivePriority' | 'level'>;
}
