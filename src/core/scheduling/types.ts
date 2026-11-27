/**
 * Types for the CPU-scheduling engine (CLAUDE.md §4.1–4.2).
 *
 * Time is discrete. "Tick t" is the time interval [t, t + 1). Everything that
 * happens at the *boundary* t (completions, arrivals, preemptions, dispatches)
 * is reported in the events of snapshot t, and snapshot t then shows what the
 * CPU does during [t, t + 1).
 */

/** Process identifier. Displayed as `P${pid}`. Lower pid wins tie-breaks. */
export type Pid = number;

/** One process of the workload, as typed by the user. */
export interface ProcessSpec {
  pid: Pid;
  /** Tick at which the process becomes ready (integer ≥ 0). */
  arrival: number;
  /** Total CPU time needed (integer ≥ 1). */
  burst: number;
  /** Lower number = higher priority. Required by the Priority algorithms only. */
  priority?: number;
}

export interface AgingConfig {
  /** A process that has waited this many ticks in the ready queue gets its priority number lowered by 1. */
  interval: number;
}

export interface MfqLevelConfig {
  /** Quantum of this level, or `null` for FCFS (run to completion unless preempted by a higher level). */
  quantum: number | null;
}

export type AlgorithmConfig =
  | { kind: 'fcfs' }
  | { kind: 'sjf-np' }
  | { kind: 'srtf' }
  | { kind: 'rr'; quantum: number }
  | { kind: 'priority-np'; aging?: AgingConfig }
  | { kind: 'priority-p'; aging?: AgingConfig }
  | { kind: 'mfq'; levels?: readonly MfqLevelConfig[]; boostInterval?: number };

export type AlgorithmKind = AlgorithmConfig['kind'];

export interface SimulationConfig {
  algorithm: AlgorithmConfig;
  /** Ticks spent switching between two different processes (default 0). */
  contextSwitch?: number;
  /** Safety limit; the run stops (truncated) after this many ticks (default 10 000). */
  maxTicks?: number;
}

/** Default MFQ levels (CLAUDE.md §4.2): Q0 = RR q=2, Q1 = RR q=4, Q2 = FCFS. */
export const DEFAULT_MFQ_LEVELS: readonly MfqLevelConfig[] = [
  { quantum: 2 },
  { quantum: 4 },
  { quantum: null },
];

export const DEFAULT_MAX_TICKS = 10_000;

/* ------------------------------------------------------------------------- */
/* Output                                                                     */
/* ------------------------------------------------------------------------- */

/** What the CPU does during one tick. */
export type CpuSlot =
  | { kind: 'idle' }
  | { kind: 'run'; pid: Pid }
  /** Context-switch overhead before `pid` can run. */
  | { kind: 'switch'; pid: Pid };

export interface GanttSegment {
  kind: CpuSlot['kind'];
  /** Present for 'run' and 'switch'. */
  pid?: Pid;
  start: number;
  /** Exclusive. */
  end: number;
}

export type ProcessState = 'not-arrived' | 'ready' | 'running' | 'done';

export interface ProcessView {
  pid: Pid;
  arrival: number;
  burst: number;
  state: ProcessState;
  remaining: number;
  /** Base priority (Priority algorithms). */
  priority?: number;
  /** Priority after aging (Priority algorithms). */
  effectivePriority?: number;
  /** Current queue level (MFQ). */
  level?: number;
  /** Ticks spent waiting (ready, or during a context switch) up to the end of this tick. */
  waitedSoFar: number;
  /** Consecutive ticks waited since arrival or since it last ran (0 while running). Useful for "impatience". */
  currentWait: number;
  /** First tick at which the process actually executed, if it already has. */
  firstRun: number | null;
  /** Completion time, if done. */
  completion: number | null;
}

export interface QueueView {
  /** Stable id, e.g. 'ready' or 'q0'. */
  id: string;
  /** Human label, e.g. 'Ready queue' or 'Level 0 (RR, q=2)'. */
  label: string;
  /** Contents in the order they would be picked (head first). */
  pids: Pid[];
}

export type TieBreak = 'arrival' | 'pid';

/** Parameters of every narrator event, keyed by event type. */
export interface NarratorEventParams {
  'process.arrive': { pid: Pid; burst: number; priority?: number; level?: number };
  'process.complete': { pid: Pid; time: number; turnaround: number; waiting: number };
  'cpu.idle': { nextArrival: number };
  'cpu.contextSwitch': { from: Pid; to: Pid; duration: number };

  'fcfs.dispatch': { pid: Pid; arrival: number; tieBreak: TieBreak | null };
  'sjf.dispatch': { pid: Pid; burst: number; tieBreak: TieBreak | null; others: Pid[] };
  'srtf.dispatch': { pid: Pid; remaining: number; tieBreak: TieBreak | null; others: Pid[] };
  'srtf.preempt': { pid: Pid; remaining: number; preempted: Pid; preemptedRemaining: number };
  'srtf.keep': { running: Pid; remaining: number; challenger: Pid; challengerRemaining: number };

  'rr.dispatch': { pid: Pid; quantum: number };
  'rr.quantumExpired': { pid: Pid; quantum: number; remaining: number };
  'rr.quantumRenewed': { pid: Pid; quantum: number };

  'priority.dispatch': { pid: Pid; priority: number; tieBreak: TieBreak | null; others: Pid[] };
  'priority.preempt': { pid: Pid; priority: number; preempted: Pid; preemptedPriority: number };
  'priority.keep': { running: Pid; priority: number; challenger: Pid; challengerPriority: number };
  'priority.aged': { pid: Pid; from: number; to: number; waited: number };

  'mfq.dispatch': { pid: Pid; level: number; quantum: number | null };
  'mfq.demote': { pid: Pid; from: number; to: number; quantum: number };
  'mfq.quantumExpiredAtBottom': { pid: Pid; level: number; quantum: number };
  'mfq.preempt': { pid: Pid; level: number; by: Pid; byLevel: number };
  'mfq.boost': { pids: Pid[] };
}

export type NarratorEventType = keyof NarratorEventParams;

/** A structured explanation produced by the core; `narration.ts` turns it into English. */
export type NarratorEvent = {
  [K in NarratorEventType]: { type: K; params: NarratorEventParams[K] };
}[NarratorEventType];

export interface Snapshot {
  tick: number;
  /** What the CPU does during [tick, tick + 1). `null` in the final snapshot (everything finished or truncated). */
  cpu: CpuSlot | null;
  /** Queue contents during this tick (after this boundary's decisions). */
  queues: QueueView[];
  processes: ProcessView[];
  /** Gantt chart up to and including this tick. */
  gantt: GanttSegment[];
  /** What happened at boundary `tick`, and why. */
  events: NarratorEvent[];
  /** Context switches so far. */
  contextSwitches: number;
  /**
   * Ticks the running process has used of its current quantum, counting this
   * tick. 0 when the CPU is idle, switching, or the run is over.
   */
  sliceUsed: number;
}

export interface Timeline {
  processes: ProcessSpec[];
  config: SimulationConfig;
  /** snapshots[t].tick === t. The last snapshot is the final state (cpu === null). */
  snapshots: Snapshot[];
  /** Full Gantt chart. */
  gantt: GanttSegment[];
  /** Time at which the run ended. */
  endTime: number;
  /** True if `maxTicks` was reached before every process completed. */
  truncated: boolean;
}
