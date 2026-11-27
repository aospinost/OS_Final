/**
 * Paging allocation (CLAUDE.md §4.4). Allocation only: every page of a process
 * is placed in a frame when the process is allocated. If there are not enough
 * free frames, the allocation fails. Nothing is ever moved out of memory.
 */
import type {
  BinaryAddress,
  FrameView,
  MemoryEvent,
  PageTableView,
  PagingConfig,
  PagingMetrics,
  PagingOperation,
  PagingStep,
  PagingTimeline,
  PagingTranslation,
  Pid,
} from './types';
import { inputError, isWhole, validatePid } from './contiguous';

const isPowerOfTwo = (n: number): boolean => isWhole(n, 1) && (n & (n - 1)) === 0;

/** Bits needed to write any number in [0, count). At least 1. */
export function bitsFor(count: number): number {
  return Math.max(1, Math.ceil(Math.log2(count)));
}

function toBinary(n: number, bits: number): string {
  return n.toString(2).padStart(bits, '0');
}

/**
 * Deterministic PRNG (mulberry32). `src/core` never uses Math.random:
 * the same seed always gives the same placement.
 */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Translates a logical address of a process with the given page table.
 * Pure: the UI can call it directly for interactive translation.
 * Page and frame numbers are both written with `bitsFor(frameCount)` bits.
 */
export function translatePageAddress(
  table: Pick<PageTableView, 'pid' | 'size' | 'frames'>,
  pageSize: number,
  frameCount: number,
  address: number,
): PagingTranslation {
  const page = Math.floor(address / pageSize);
  const offset = address % pageSize;
  const pages = table.frames.length;
  if (address >= table.size) {
    return {
      ok: false,
      trap: 'beyond-process-size',
      pid: table.pid,
      address,
      page,
      offset,
      size: table.size,
      pages,
      insideLastPage: page === pages - 1,
    };
  }
  const frame = table.frames[page];
  const physical = frame * pageSize + offset;
  const highBits = bitsFor(frameCount);
  const offsetBits = Math.log2(pageSize);
  const split = (high: number): BinaryAddress => ({
    high: toBinary(high, highBits),
    offset: toBinary(offset, offsetBits),
  });
  return {
    ok: true,
    pid: table.pid,
    address,
    page,
    offset,
    frame,
    physical,
    logicalBinary: split(page),
    physicalBinary: split(frame),
  };
}

function validate(config: PagingConfig, operations: readonly PagingOperation[]): void {
  const { memorySize, pageSize } = config;
  if (!isPowerOfTwo(pageSize) || pageSize < 2) inputError('Page size must be a power of 2 (2, 4, 8, …) bytes.');
  if (!isPowerOfTwo(memorySize)) inputError('Memory size must be a power of 2 bytes.');
  if (memorySize < 2 * pageSize) inputError('Memory must hold at least two frames.');
  const frameCount = memorySize / pageSize;
  const osFrames = config.osFrames ?? 0;
  if (!isWhole(osFrames, 0) || osFrames >= frameCount)
    inputError('OS frames must be a whole number, at least 0 and fewer than the number of frames.');
  if (config.placement?.kind === 'random' && !Number.isInteger(config.placement.seed))
    inputError('The random seed must be a whole number.');
  for (const op of operations) {
    validatePid(op.pid);
    if (op.kind === 'allocate' && !isWhole(op.size, 1)) inputError(`P${op.pid}: size must be a whole number ≥ 1 byte.`);
    if (op.kind === 'translate' && !isWhole(op.address, 0))
      inputError(`P${op.pid}: the address must be a whole number ≥ 0.`);
  }
}

interface Resident {
  size: number;
  frames: number[];
}

export function simulatePaging(config: PagingConfig, operations: readonly PagingOperation[]): PagingTimeline {
  validate(config, operations);
  const { memorySize, pageSize } = config;
  const frameCount = memorySize / pageSize;
  const osFrames = config.osFrames ?? 0;
  const placement = config.placement ?? { kind: 'ascending' };
  const random = placement.kind === 'random' ? seededRandom(placement.seed) : null;

  /** owner[frame] = null (free), 'os', or the process and page in it. */
  const owner: (null | 'os' | { pid: Pid; page: number })[] = Array.from({ length: frameCount }, (_, f) =>
    f < osFrames ? 'os' : null,
  );
  const residents = new Map<Pid, Resident>();
  let failures = 0;

  const freeFrames = () => owner.flatMap((o, f) => (o === null ? [f] : []));
  const internal = (r: Resident) => r.frames.length * pageSize - r.size;

  /** Picks `n` free frames: ascending, or a seeded random sample (partial Fisher–Yates). */
  const pickFrames = (n: number): number[] => {
    const pool = freeFrames();
    if (random !== null) {
      for (let i = 0; i < n; i++) {
        const j = i + Math.floor(random() * (pool.length - i));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
    }
    return pool.slice(0, n);
  };

  const pageTables = (): PageTableView[] =>
    [...residents.entries()]
      .sort(([a], [b]) => a - b)
      .map(([pid, r]) => ({ pid, size: r.size, frames: [...r.frames], internalFragmentation: internal(r) }));

  const frames = (): FrameView[] =>
    owner.map((o, frame): FrameView => {
      if (o === null) return { frame, kind: 'free' };
      if (o === 'os') return { frame, kind: 'os' };
      return { frame, kind: 'process', pid: o.pid, page: o.page };
    });

  const metrics = (): PagingMetrics => {
    const free = freeFrames().length;
    return {
      frames: frameCount,
      freeFrames: free,
      usedFrames: frameCount - free - osFrames,
      osFrames,
      internalFragmentation: [...residents.values()].reduce((sum, r) => sum + internal(r), 0),
      failures,
    };
  };

  const steps: PagingStep[] = [];
  const record = (operation: PagingOperation | null, events: MemoryEvent[], translation: PagingTranslation | null) => {
    steps.push({
      index: steps.length,
      operation: operation === null ? null : { ...operation },
      frames: frames(),
      pageTables: pageTables(),
      events,
      metrics: metrics(),
      translation,
    });
  };

  record(
    null,
    [{ type: 'paging.init', params: { memorySize, pageSize, frames: frameCount, osFrames, placement: placement.kind } }],
    null,
  );

  for (const op of operations) {
    const events: MemoryEvent[] = [];
    let translation: PagingTranslation | null = null;
    const resident = residents.get(op.pid);

    if (op.kind === 'allocate') {
      if (resident !== undefined) {
        events.push({ type: 'memory.alreadyAllocated', params: { pid: op.pid } });
      } else {
        const pages = Math.ceil(op.size / pageSize);
        const available = freeFrames().length;
        if (available < pages) {
          failures++;
          events.push({
            type: 'paging.allocateFailed',
            params: { pid: op.pid, size: op.size, pageSize, pages, freeFrames: available },
          });
        } else {
          const chosen = pickFrames(pages);
          chosen.forEach((frame, page) => (owner[frame] = { pid: op.pid, page }));
          const r: Resident = { size: op.size, frames: chosen };
          residents.set(op.pid, r);
          events.push({
            type: 'paging.allocate',
            params: {
              pid: op.pid,
              size: op.size,
              pageSize,
              pages,
              frames: [...chosen],
              internalFragmentation: internal(r),
              placement: placement.kind,
            },
          });
        }
      }
    } else if (resident === undefined) {
      events.push({ type: 'memory.notAllocated', params: { pid: op.pid, action: op.kind } });
    } else if (op.kind === 'free') {
      for (const f of resident.frames) owner[f] = null;
      residents.delete(op.pid);
      events.push({ type: 'paging.free', params: { pid: op.pid, frames: [...resident.frames] } });
    } else {
      translation = translatePageAddress({ pid: op.pid, ...resident }, pageSize, frameCount, op.address);
      if (translation.ok) {
        const { ok: _ok, ...rest } = translation;
        events.push({ type: 'paging.translate', params: { ...rest, pageSize } });
      } else {
        const { pid, address, size, pages, page, insideLastPage } = translation;
        events.push({ type: 'paging.trap', params: { pid, address, size, pages, page, insideLastPage } });
      }
    }
    record(op, events, translation);
  }

  return {
    config: { ...config },
    operations: operations.map((op) => ({ ...op })),
    frameCount,
    frameBits: bitsFor(frameCount),
    offsetBits: Math.log2(pageSize),
    steps,
  };
}
