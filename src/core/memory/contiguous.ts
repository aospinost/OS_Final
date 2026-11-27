/**
 * Contiguous memory allocation (CLAUDE.md §4.4): First Fit, Best Fit and
 * Worst Fit, freeing with coalescing, and compaction.
 *
 * Holes are never stored: they are always derived as the gaps between
 * placements. That makes coalescing automatic (two adjacent gaps are one gap).
 *
 * The primitives exported here (`listHoles`, `chooseHole`, `compactMemory`,
 * `layoutBlocks`, …) are reused by segmentation, which places every segment
 * contiguously.
 */
import type {
  AllocationFailureReason,
  BlockMove,
  ContiguousConfig,
  ContiguousMetrics,
  ContiguousOperation,
  ContiguousStep,
  ContiguousTimeline,
  FitStrategy,
  Hole,
  MemoryBlock,
  MemoryEvent,
  MergeSide,
  Placement,
} from './types';
import { FIT_STRATEGIES } from './types';

export class MemoryInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MemoryInputError';
  }
}

/** Throws a `MemoryInputError` with a plain-English message. */
export function inputError(message: string): never {
  throw new MemoryInputError(message);
}

/** True if `n` is a whole number ≥ `min`. */
export function isWhole(n: number, min: number): boolean {
  return Number.isInteger(n) && n >= min;
}

/** A memory region of fixed size with an optional OS region at address 0. */
export interface ContiguousMemory {
  readonly totalSize: number;
  readonly osSize: number;
  /** Sorted by start address, non-overlapping, all at or after `osSize`. */
  readonly placements: readonly Placement[];
}

/** Every hole (maximal free region), in address order. */
export function listHoles(memory: ContiguousMemory): Hole[] {
  const holes: Hole[] = [];
  let cursor = memory.osSize;
  for (const p of memory.placements) {
    if (p.start > cursor) holes.push({ start: cursor, size: p.start - cursor });
    cursor = p.start + p.size;
  }
  if (cursor < memory.totalSize) holes.push({ start: cursor, size: memory.totalSize - cursor });
  return holes;
}

export type HoleChoice =
  | { ok: true; hole: Hole; fitting: Hole[]; tie: boolean }
  | { ok: false; reason: AllocationFailureReason; totalFree: number; largestHole: number };

/**
 * Picks the hole for a request of `size` (holes must be in address order).
 * Ties between equally good holes go to the lowest address.
 */
export function chooseHole(holes: readonly Hole[], size: number, strategy: FitStrategy): HoleChoice {
  const fitting = holes.filter((h) => h.size >= size);
  if (fitting.length === 0) {
    const totalFree = holes.reduce((sum, h) => sum + h.size, 0);
    const largestHole = holes.reduce((max, h) => Math.max(max, h.size), 0);
    const reason: AllocationFailureReason = totalFree >= size ? 'external-fragmentation' : 'insufficient-memory';
    return { ok: false, reason, totalFree, largestHole };
  }
  if (strategy === 'first-fit') return { ok: true, hole: fitting[0], fitting, tie: false };
  const sizes = fitting.map((h) => h.size);
  const target = strategy === 'best-fit' ? Math.min(...sizes) : Math.max(...sizes);
  const best = fitting.filter((h) => h.size === target);
  return { ok: true, hole: best[0], fitting, tie: best.length > 1 };
}

/** Adds a placement, keeping placements sorted by address. */
export function addPlacement(memory: ContiguousMemory, placement: Placement): ContiguousMemory {
  const placements = [...memory.placements, placement].sort((a, b) => a.start - b.start);
  return { ...memory, placements };
}

/** Removes the placements matching `predicate`. */
export function removePlacements(
  memory: ContiguousMemory,
  predicate: (p: Placement) => boolean,
): ContiguousMemory {
  return { ...memory, placements: memory.placements.filter((p) => !predicate(p)) };
}

/** Moves every placement toward address 0, keeping their order. */
export function compactMemory(memory: ContiguousMemory): {
  memory: ContiguousMemory;
  moves: BlockMove[];
  free: Hole | null;
} {
  const moves: BlockMove[] = [];
  let cursor = memory.osSize;
  const placements = memory.placements.map((p) => {
    const moved = { ...p, start: cursor };
    if (p.start !== cursor) {
      const move: BlockMove = { pid: p.pid, from: p.start, to: cursor, size: p.size };
      if (p.segment !== undefined) move.segment = p.segment;
      moves.push(move);
    }
    cursor += p.size;
    return moved;
  });
  const free = cursor < memory.totalSize ? { start: cursor, size: memory.totalSize - cursor } : null;
  return { memory: { ...memory, placements }, moves, free };
}

/** The memory bar: OS, processes and holes in address order, covering all of memory. */
export function layoutBlocks(memory: ContiguousMemory): MemoryBlock[] {
  const blocks: MemoryBlock[] = [];
  if (memory.osSize > 0) blocks.push({ kind: 'os', start: 0, size: memory.osSize });
  for (const p of memory.placements) {
    const block: MemoryBlock = { kind: 'process', start: p.start, size: p.size, pid: p.pid };
    if (p.segment !== undefined) block.segment = p.segment;
    blocks.push(block);
  }
  for (const h of listHoles(memory)) blocks.push({ kind: 'hole', ...h });
  return blocks.sort((a, b) => a.start - b.start);
}

export interface FailureCounters {
  external: number;
  insufficient: number;
}

export function holeMetrics(memory: ContiguousMemory, failures: FailureCounters): ContiguousMetrics {
  const holes = listHoles(memory);
  return {
    holes: holes.length,
    largestHole: holes.reduce((max, h) => Math.max(max, h.size), 0),
    totalFree: holes.reduce((sum, h) => sum + h.size, 0),
    used: memory.placements.reduce((sum, p) => sum + p.size, 0),
    failures: failures.external + failures.insufficient,
    externalFragmentationFailures: failures.external,
    insufficientMemoryFailures: failures.insufficient,
  };
}

export function countFailure(failures: FailureCounters, reason: AllocationFailureReason): void {
  if (reason === 'external-fragmentation') failures.external++;
  else failures.insufficient++;
}

/** Validates the memory size and OS region shared by contiguous allocation and segmentation. */
export function validateRegion(totalSize: number, osSize: number, unit: string): void {
  if (!isWhole(totalSize, 1)) inputError(`Memory size must be a whole number of ${unit} ≥ 1.`);
  if (!isWhole(osSize, 0) || osSize >= totalSize)
    inputError(`The OS region must be a whole number of ${unit}, at least 0 and smaller than memory.`);
}

export function validatePid(pid: number): void {
  if (!Number.isInteger(pid)) inputError(`PID ${pid} must be a whole number.`);
}

/* ------------------------------------------------------------------------- */
/* Timeline                                                                   */
/* ------------------------------------------------------------------------- */

export function simulateContiguous(
  config: ContiguousConfig,
  operations: readonly ContiguousOperation[],
): ContiguousTimeline {
  const osSize = config.osSize ?? 0;
  validateRegion(config.totalSize, osSize, 'KB');
  for (const op of operations) {
    if (op.kind === 'compact') continue;
    validatePid(op.pid);
    if (op.kind === 'allocate' && !isWhole(op.size, 1)) inputError(`P${op.pid}: size must be a whole number ≥ 1 KB.`);
  }

  let memory: ContiguousMemory = { totalSize: config.totalSize, osSize, placements: [] };
  const failures: FailureCounters = { external: 0, insufficient: 0 };
  const steps: ContiguousStep[] = [];
  const record = (operation: ContiguousOperation | null, events: MemoryEvent[]) => {
    steps.push({
      index: steps.length,
      operation: operation === null ? null : { ...operation },
      blocks: layoutBlocks(memory),
      events,
      metrics: holeMetrics(memory, failures),
    });
  };

  record(null, [{ type: 'contiguous.init', params: { totalSize: config.totalSize, osSize, strategy: config.strategy } }]);

  for (const op of operations) {
    const events: MemoryEvent[] = [];
    if (op.kind === 'allocate') {
      if (memory.placements.some((p) => p.pid === op.pid)) {
        events.push({ type: 'memory.alreadyAllocated', params: { pid: op.pid } });
      } else {
        const choice = chooseHole(listHoles(memory), op.size, config.strategy);
        if (choice.ok) {
          memory = addPlacement(memory, { pid: op.pid, start: choice.hole.start, size: op.size });
          events.push({
            type: 'contiguous.allocate',
            params: {
              pid: op.pid,
              size: op.size,
              strategy: config.strategy,
              start: choice.hole.start,
              hole: choice.hole,
              leftover: choice.hole.size - op.size,
              fitting: choice.fitting,
              tie: choice.tie,
            },
          });
        } else {
          countFailure(failures, choice.reason);
          events.push({
            type: 'contiguous.allocateFailed',
            params: {
              pid: op.pid,
              size: op.size,
              strategy: config.strategy,
              reason: choice.reason,
              totalFree: choice.totalFree,
              largestHole: choice.largestHole,
            },
          });
        }
      }
    } else if (op.kind === 'free') {
      const block = memory.placements.find((p) => p.pid === op.pid);
      if (block === undefined) {
        events.push({ type: 'memory.notAllocated', params: { pid: op.pid, action: 'free' } });
      } else {
        const before = listHoles(memory);
        const end = block.start + block.size;
        const previous = before.some((h) => h.start + h.size === block.start);
        const next = before.some((h) => h.start === end);
        const merged: MergeSide = previous ? (next ? 'both' : 'previous') : next ? 'next' : 'none';
        memory = removePlacements(memory, (p) => p.pid === op.pid);
        const hole = listHoles(memory).find((h) => h.start <= block.start && block.start < h.start + h.size)!;
        events.push({
          type: 'contiguous.free',
          params: { pid: op.pid, start: block.start, size: block.size, merged, hole },
        });
      }
    } else {
      const result = compactMemory(memory);
      memory = result.memory;
      events.push({ type: 'contiguous.compact', params: { moves: result.moves, free: result.free } });
    }
    record(op, events);
  }

  return { config: { ...config }, operations: operations.map((op) => ({ ...op })), steps };
}

/** Runs the same operations under every fit strategy and returns each one's final metrics. */
export function compareFitStrategies(
  config: Omit<ContiguousConfig, 'strategy'>,
  operations: readonly ContiguousOperation[],
): Record<FitStrategy, ContiguousMetrics> {
  const entries = FIT_STRATEGIES.map((strategy) => {
    const steps = simulateContiguous({ ...config, strategy }, operations).steps;
    return [strategy, steps[steps.length - 1].metrics] as const;
  });
  return Object.fromEntries(entries) as Record<FitStrategy, ContiguousMetrics>;
}
