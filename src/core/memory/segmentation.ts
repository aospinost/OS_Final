/**
 * Segmentation allocation (CLAUDE.md §4.4). A process is a list of named
 * segments. Each segment is placed contiguously with the selected fit strategy
 * (reusing the contiguous-allocation primitives). A process gets all of its
 * segments or none of them.
 */
import type {
  MemoryEvent,
  Pid,
  SegmentationConfig,
  SegmentationOperation,
  SegmentationStep,
  SegmentationTimeline,
  SegmentationTranslation,
  SegmentTableView,
} from './types';
import type { ContiguousMemory, FailureCounters } from './contiguous';
import {
  addPlacement,
  chooseHole,
  compactMemory,
  countFailure,
  holeMetrics,
  inputError,
  isWhole,
  layoutBlocks,
  listHoles,
  removePlacements,
  validatePid,
  validateRegion,
} from './contiguous';

/**
 * Translates the logical address (segment, offset) with a segment table.
 * Pure: the UI can call it directly for interactive translation.
 */
export function translateSegmentAddress(
  table: SegmentTableView,
  segment: number,
  offset: number,
): SegmentationTranslation {
  const entry = table.entries[segment];
  if (entry === undefined) {
    return { ok: false, trap: 'invalid-segment', pid: table.pid, segment, offset, segmentCount: table.entries.length };
  }
  const { name, base, limit } = entry;
  if (offset >= limit) return { ok: false, trap: 'segmentation-fault', pid: table.pid, segment, name, offset, limit };
  return { ok: true, pid: table.pid, segment, name, offset, base, limit, physical: base + offset };
}

function validate(config: SegmentationConfig, operations: readonly SegmentationOperation[]): void {
  validateRegion(config.memorySize, config.osSize ?? 0, 'bytes');
  for (const op of operations) {
    if (op.kind === 'compact') continue;
    validatePid(op.pid);
    if (op.kind === 'allocate') {
      if (op.segments.length === 0) inputError(`P${op.pid}: a process needs at least one segment.`);
      const names = new Set<string>();
      for (const s of op.segments) {
        if (s.name.trim() === '') inputError(`P${op.pid}: every segment needs a name.`);
        if (names.has(s.name)) inputError(`P${op.pid}: the segment name "${s.name}" is used twice.`);
        names.add(s.name);
        if (!isWhole(s.size, 1)) inputError(`P${op.pid}: segment "${s.name}" must be a whole number ≥ 1 byte.`);
      }
    }
    if (op.kind === 'translate') {
      if (!isWhole(op.segment, 0)) inputError(`P${op.pid}: the segment number must be a whole number ≥ 0.`);
      if (!isWhole(op.offset, 0)) inputError(`P${op.pid}: the offset must be a whole number ≥ 0.`);
    }
  }
}

export function simulateSegmentation(
  config: SegmentationConfig,
  operations: readonly SegmentationOperation[],
): SegmentationTimeline {
  validate(config, operations);
  const osSize = config.osSize ?? 0;
  const { memorySize, strategy } = config;

  let memory: ContiguousMemory = { totalSize: memorySize, osSize, placements: [] };
  /** Segment names of each process in memory, in segment-number order. */
  const residents = new Map<Pid, string[]>();
  const failures: FailureCounters = { external: 0, insufficient: 0 };

  const tableOf = (pid: Pid, names: readonly string[]): SegmentTableView => ({
    pid,
    entries: names.map((name, segment) => {
      const p = memory.placements.find((q) => q.pid === pid && q.segment === name)!;
      return { segment, name, base: p.start, limit: p.size };
    }),
  });
  const tables = (): SegmentTableView[] =>
    [...residents.entries()].sort(([a], [b]) => a - b).map(([pid, names]) => tableOf(pid, names));

  const steps: SegmentationStep[] = [];
  const record = (
    operation: SegmentationOperation | null,
    events: MemoryEvent[],
    translation: SegmentationTranslation | null,
  ) => {
    steps.push({
      index: steps.length,
      operation: operation === null ? null : structuredClone(operation),
      blocks: layoutBlocks(memory),
      segmentTables: tables(),
      events,
      metrics: holeMetrics(memory, failures),
      translation,
    });
  };

  record(null, [{ type: 'segmentation.init', params: { memorySize, osSize, strategy } }], null);

  for (const op of operations) {
    const events: MemoryEvent[] = [];
    let translation: SegmentationTranslation | null = null;

    if (op.kind === 'compact') {
      const result = compactMemory(memory);
      memory = result.memory;
      events.push({ type: 'segmentation.compact', params: { moves: result.moves, free: result.free } });
    } else if (op.kind === 'allocate') {
      if (residents.has(op.pid)) {
        events.push({ type: 'memory.alreadyAllocated', params: { pid: op.pid } });
      } else {
        // Place segments one by one on a tentative copy; commit only if all fit.
        let tentative = memory;
        const placed: MemoryEvent[] = [];
        let failed: MemoryEvent | null = null;
        for (const [segment, s] of op.segments.entries()) {
          const choice = chooseHole(listHoles(tentative), s.size, strategy);
          if (!choice.ok) {
            countFailure(failures, choice.reason);
            failed = {
              type: 'segmentation.allocateFailed',
              params: {
                pid: op.pid,
                segment,
                name: s.name,
                size: s.size,
                strategy,
                reason: choice.reason,
                totalFree: choice.totalFree,
                largestHole: choice.largestHole,
                rolledBack: op.segments.slice(0, segment).map((x) => x.name),
              },
            };
            break;
          }
          tentative = addPlacement(tentative, { pid: op.pid, segment: s.name, start: choice.hole.start, size: s.size });
          placed.push({
            type: 'segmentation.place',
            params: {
              pid: op.pid,
              segment,
              name: s.name,
              size: s.size,
              base: choice.hole.start,
              strategy,
              hole: choice.hole,
              fitting: choice.fitting,
              tie: choice.tie,
            },
          });
        }
        if (failed !== null) {
          events.push(failed);
        } else {
          memory = tentative;
          residents.set(
            op.pid,
            op.segments.map((s) => s.name),
          );
          const totalSize = op.segments.reduce((sum, s) => sum + s.size, 0);
          events.push(...placed, {
            type: 'segmentation.allocate',
            params: { pid: op.pid, segments: op.segments.length, totalSize },
          });
        }
      }
    } else {
      const names = residents.get(op.pid);
      if (names === undefined) {
        events.push({ type: 'memory.notAllocated', params: { pid: op.pid, action: op.kind } });
      } else if (op.kind === 'free') {
        const segments = tableOf(op.pid, names).entries.map(({ name, base, limit }) => ({ name, base, limit }));
        memory = removePlacements(memory, (p) => p.pid === op.pid);
        residents.delete(op.pid);
        events.push({ type: 'segmentation.free', params: { pid: op.pid, segments } });
      } else {
        translation = translateSegmentAddress(tableOf(op.pid, names), op.segment, op.offset);
        if (translation.ok) {
          const { ok: _ok, ...params } = translation;
          events.push({ type: 'segmentation.translate', params });
        } else if (translation.trap === 'segmentation-fault') {
          const { pid, segment, name, offset, limit } = translation;
          events.push({ type: 'segmentation.fault', params: { pid, segment, name, offset, limit } });
        } else {
          const { pid, segment, segmentCount } = translation;
          events.push({ type: 'segmentation.invalidSegment', params: { pid, segment, segmentCount } });
        }
      }
    }
    record(op, events, translation);
  }

  return { config: { ...config }, operations: operations.map((op) => structuredClone(op)), steps };
}
