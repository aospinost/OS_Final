import { DEFAULT_MFQ_LEVELS, type AlgorithmConfig, type ProcessView, type Snapshot } from '../../core/scheduling/types';

/** The quantum that applies to the running process, or null if the algorithm has none (or nobody runs). */
export function runningQuantum(algorithm: AlgorithmConfig, running: ProcessView | undefined): number | null {
  if (!running) return null;
  if (algorithm.kind === 'rr') return algorithm.quantum;
  if (algorithm.kind === 'mfq') return (algorithm.levels ?? DEFAULT_MFQ_LEVELS)[running.level ?? 0]?.quantum ?? null;
  return null;
}

/** The process on the CPU (running or being switched in), if any. */
export function cpuProcess(snapshot: Snapshot): ProcessView | undefined {
  const cpu = snapshot.cpu;
  if (!cpu || cpu.kind === 'idle') return undefined;
  return snapshot.processes.find((p) => p.pid === cpu.pid);
}

export const isPriorityAlgorithm = (a: AlgorithmConfig) => a.kind === 'priority-np' || a.kind === 'priority-p';

/** Ticks of continuous waiting after which a process looks impatient / starving. */
export const IMPATIENT_AFTER = 5;
export const STARVING_AFTER = 10;
