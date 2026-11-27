/**
 * Types for the main-memory allocation engines (CLAUDE.md §4.4).
 *
 * Same pattern as scheduling: each `simulate*()` function is pure and
 * precomputes the whole run as an array of steps. `steps[0]` is the initial
 * state; `steps[i]` is the state right after operation `i - 1`. Every step
 * carries structured narrator events; `narration.ts` turns them into English.
 *
 * Units: contiguous allocation works in KB. Paging and segmentation work in
 * bytes, because they translate byte addresses.
 *
 * There is no virtual memory here: everything a process needs is placed when it
 * is allocated, and if it does not fit, the allocation fails.
 */

/** Process identifier. Displayed as `P${pid}`. */
export type Pid = number;

export type FitStrategy = 'first-fit' | 'best-fit' | 'worst-fit';

export const FIT_STRATEGIES: readonly FitStrategy[] = ['first-fit', 'best-fit', 'worst-fit'];

/** A free region of memory. */
export interface Hole {
  start: number;
  size: number;
}

/** A region of memory owned by a process (or by one of its segments). */
export interface Placement {
  pid: Pid;
  /** Segment name (segmentation only). */
  segment?: string;
  start: number;
  size: number;
}

/** One piece of the memory bar, in address order. Together the blocks cover all of memory. */
export type MemoryBlock =
  | { kind: 'os'; start: number; size: number }
  | { kind: 'hole'; start: number; size: number }
  | { kind: 'process'; start: number; size: number; pid: Pid; segment?: string };

/** A block moved by compaction (for animation). */
export interface BlockMove {
  pid: Pid;
  segment?: string;
  from: number;
  to: number;
  size: number;
}

/**
 * Why an allocation failed.
 * - `external-fragmentation`: enough memory is free in total, but no single hole is big enough.
 * - `insufficient-memory`: there is not enough free memory in total.
 */
export type AllocationFailureReason = 'external-fragmentation' | 'insufficient-memory';

/** Which neighbouring holes a freed block merged with. */
export type MergeSide = 'none' | 'previous' | 'next' | 'both';

/** Hole metrics shared by contiguous allocation and segmentation. */
export interface ContiguousMetrics {
  /** Number of holes. */
  holes: number;
  /** Size of the largest hole (0 if memory is full). */
  largestHole: number;
  /** Total free memory. */
  totalFree: number;
  /** Memory used by processes (not counting the OS). */
  used: number;
  /** Failed allocations so far. */
  failures: number;
  externalFragmentationFailures: number;
  insufficientMemoryFailures: number;
}

/* ------------------------------------------------------------------------- */
/* Contiguous allocation                                                      */
/* ------------------------------------------------------------------------- */

export interface ContiguousConfig {
  /** Total memory size in KB (whole number ≥ 1). */
  totalSize: number;
  /** Size of the OS region at address 0, in KB (default 0). */
  osSize?: number;
  strategy: FitStrategy;
}

export type ContiguousOperation =
  | { kind: 'allocate'; pid: Pid; size: number }
  | { kind: 'free'; pid: Pid }
  | { kind: 'compact' };

export interface ContiguousStep {
  /** steps[i].index === i. */
  index: number;
  /** The operation applied to reach this step; `null` for the initial step. */
  operation: ContiguousOperation | null;
  blocks: MemoryBlock[];
  events: MemoryEvent[];
  metrics: ContiguousMetrics;
}

export interface ContiguousTimeline {
  config: ContiguousConfig;
  operations: ContiguousOperation[];
  steps: ContiguousStep[];
}

/* ------------------------------------------------------------------------- */
/* Paging                                                                     */
/* ------------------------------------------------------------------------- */

export type PagingPlacement = { kind: 'ascending' } | { kind: 'random'; seed: number };

export interface PagingConfig {
  /** Physical memory size in bytes (a power of 2, at least two pages). */
  memorySize: number;
  /** Page size = frame size, in bytes (a power of 2, ≥ 2). */
  pageSize: number;
  /** Frames reserved for the OS, starting at frame 0 (default 0). */
  osFrames?: number;
  /** How free frames are chosen (default ascending frame order). */
  placement?: PagingPlacement;
}

export type PagingOperation =
  | { kind: 'allocate'; pid: Pid; size: number }
  | { kind: 'free'; pid: Pid }
  | { kind: 'translate'; pid: Pid; address: number };

export type FrameView =
  | { frame: number; kind: 'os' }
  | { frame: number; kind: 'free' }
  | { frame: number; kind: 'process'; pid: Pid; page: number };

export interface PageTableView {
  pid: Pid;
  /** Process size in bytes. */
  size: number;
  /** frames[page] = frame number. */
  frames: number[];
  /** pages × pageSize − size. */
  internalFragmentation: number;
}

export interface BinaryAddress {
  /** Page number (logical) or frame number (physical), in binary. */
  high: string;
  /** Offset, in binary. */
  offset: string;
}

export type PagingTranslation =
  | {
      ok: true;
      pid: Pid;
      address: number;
      page: number;
      offset: number;
      frame: number;
      physical: number;
      /** Logical address split as page bits | offset bits. */
      logicalBinary: BinaryAddress;
      /** Physical address split as frame bits | offset bits. */
      physicalBinary: BinaryAddress;
    }
  | {
      ok: false;
      trap: 'beyond-process-size';
      pid: Pid;
      address: number;
      page: number;
      offset: number;
      /** Process size in bytes. */
      size: number;
      /** Pages the process owns. */
      pages: number;
      /** True if the address falls in the unused tail of the process's last page. */
      insideLastPage: boolean;
    };

export interface PagingMetrics {
  frames: number;
  freeFrames: number;
  usedFrames: number;
  osFrames: number;
  /** Sum of the internal fragmentation of every process in memory. */
  internalFragmentation: number;
  failures: number;
}

export interface PagingStep {
  index: number;
  operation: PagingOperation | null;
  frames: FrameView[];
  /** One entry per process in memory, by ascending PID. */
  pageTables: PageTableView[];
  events: MemoryEvent[];
  metrics: PagingMetrics;
  /** Result of this step's `translate` operation, if it reached the page table. */
  translation: PagingTranslation | null;
}

export interface PagingTimeline {
  config: PagingConfig;
  operations: PagingOperation[];
  frameCount: number;
  /** Bits of the page / frame number (both use the same width). */
  frameBits: number;
  offsetBits: number;
  steps: PagingStep[];
}

/* ------------------------------------------------------------------------- */
/* Segmentation                                                               */
/* ------------------------------------------------------------------------- */

export interface SegmentationConfig {
  /** Physical memory size in bytes. */
  memorySize: number;
  /** Size of the OS region at address 0, in bytes (default 0). */
  osSize?: number;
  strategy: FitStrategy;
}

export interface SegmentSpec {
  /** e.g. 'code', 'data', 'heap', 'stack'. Unique within a process. */
  name: string;
  size: number;
}

export type SegmentationOperation =
  | { kind: 'allocate'; pid: Pid; segments: SegmentSpec[] }
  | { kind: 'free'; pid: Pid }
  | { kind: 'compact' }
  /** Logical address (segment number, offset). */
  | { kind: 'translate'; pid: Pid; segment: number; offset: number };

export interface SegmentTableEntry {
  /** Segment number = index in the process's segment list. */
  segment: number;
  name: string;
  base: number;
  limit: number;
}

export interface SegmentTableView {
  pid: Pid;
  entries: SegmentTableEntry[];
}

export type SegmentationTranslation =
  | { ok: true; pid: Pid; segment: number; name: string; offset: number; base: number; limit: number; physical: number }
  | { ok: false; trap: 'segmentation-fault'; pid: Pid; segment: number; name: string; offset: number; limit: number }
  | { ok: false; trap: 'invalid-segment'; pid: Pid; segment: number; offset: number; segmentCount: number };

export interface SegmentationStep {
  index: number;
  operation: SegmentationOperation | null;
  blocks: MemoryBlock[];
  /** One table per process in memory, by ascending PID. */
  segmentTables: SegmentTableView[];
  events: MemoryEvent[];
  metrics: ContiguousMetrics;
  translation: SegmentationTranslation | null;
}

export interface SegmentationTimeline {
  config: SegmentationConfig;
  operations: SegmentationOperation[];
  steps: SegmentationStep[];
}

/* ------------------------------------------------------------------------- */
/* Narrator events                                                            */
/* ------------------------------------------------------------------------- */

export interface PlacedSegment {
  name: string;
  base: number;
  limit: number;
}

/** Parameters of every memory narrator event, keyed by event type. */
export interface MemoryEventParams {
  'memory.alreadyAllocated': { pid: Pid };
  'memory.notAllocated': { pid: Pid; action: 'free' | 'translate' };

  'contiguous.init': { totalSize: number; osSize: number; strategy: FitStrategy };
  'contiguous.allocate': {
    pid: Pid;
    size: number;
    strategy: FitStrategy;
    start: number;
    /** The hole that was used, before the allocation. */
    hole: Hole;
    /** Size of the smaller hole left behind (0 = exact fit). */
    leftover: number;
    /** Every hole big enough, in address order (including the chosen one). */
    fitting: Hole[];
    /** True if another fitting hole was equally good and the lower address won. */
    tie: boolean;
  };
  'contiguous.allocateFailed': {
    pid: Pid;
    size: number;
    strategy: FitStrategy;
    reason: AllocationFailureReason;
    totalFree: number;
    largestHole: number;
  };
  'contiguous.free': { pid: Pid; start: number; size: number; merged: MergeSide; hole: Hole };
  'contiguous.compact': { moves: BlockMove[]; free: Hole | null };

  'paging.init': {
    memorySize: number;
    pageSize: number;
    frames: number;
    osFrames: number;
    placement: PagingPlacement['kind'];
  };
  'paging.allocate': {
    pid: Pid;
    size: number;
    pageSize: number;
    pages: number;
    frames: number[];
    internalFragmentation: number;
    placement: PagingPlacement['kind'];
  };
  'paging.allocateFailed': { pid: Pid; size: number; pageSize: number; pages: number; freeFrames: number };
  'paging.free': { pid: Pid; frames: number[] };
  'paging.translate': {
    pid: Pid;
    address: number;
    pageSize: number;
    page: number;
    offset: number;
    frame: number;
    physical: number;
    logicalBinary: BinaryAddress;
    physicalBinary: BinaryAddress;
  };
  'paging.trap': {
    pid: Pid;
    address: number;
    size: number;
    pages: number;
    page: number;
    insideLastPage: boolean;
  };

  'segmentation.init': { memorySize: number; osSize: number; strategy: FitStrategy };
  'segmentation.place': {
    pid: Pid;
    segment: number;
    name: string;
    size: number;
    base: number;
    strategy: FitStrategy;
    hole: Hole;
    fitting: Hole[];
    tie: boolean;
  };
  'segmentation.allocate': { pid: Pid; segments: number; totalSize: number };
  'segmentation.allocateFailed': {
    pid: Pid;
    segment: number;
    name: string;
    size: number;
    strategy: FitStrategy;
    reason: AllocationFailureReason;
    totalFree: number;
    largestHole: number;
    /** Segments that had been placed before the failure and were undone. */
    rolledBack: string[];
  };
  'segmentation.free': { pid: Pid; segments: PlacedSegment[] };
  'segmentation.compact': { moves: BlockMove[]; free: Hole | null };
  'segmentation.translate': {
    pid: Pid;
    segment: number;
    name: string;
    offset: number;
    base: number;
    limit: number;
    physical: number;
  };
  'segmentation.fault': { pid: Pid; segment: number; name: string; offset: number; limit: number };
  'segmentation.invalidSegment': { pid: Pid; segment: number; segmentCount: number };
}

export type MemoryEventType = keyof MemoryEventParams;

export type MemoryEvent = {
  [K in MemoryEventType]: { type: K; params: MemoryEventParams[K] };
}[MemoryEventType];
