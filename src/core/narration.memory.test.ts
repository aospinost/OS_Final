import { describe, expect, it } from 'vitest';
import { describeMemoryEvent, describeMemoryStep } from './narration';
import { simulateContiguous } from './memory/contiguous';
import type { MemoryEvent, MemoryEventType } from './memory/types';

/** One sample of every memory event type. The Record type makes this fail to compile if a type is missing. */
const samples: Record<MemoryEventType, MemoryEvent> = {
  'memory.alreadyAllocated': { type: 'memory.alreadyAllocated', params: { pid: 1 } },
  'memory.notAllocated': { type: 'memory.notAllocated', params: { pid: 2, action: 'free' } },
  'contiguous.init': { type: 'contiguous.init', params: { totalSize: 100, osSize: 10, strategy: 'first-fit' } },
  'contiguous.allocate': {
    type: 'contiguous.allocate',
    params: {
      pid: 6,
      size: 18,
      strategy: 'best-fit',
      start: 10,
      hole: { start: 10, size: 20 },
      leftover: 2,
      fitting: [
        { start: 10, size: 20 },
        { start: 45, size: 25 },
        { start: 80, size: 20 },
      ],
      tie: true,
    },
  },
  'contiguous.allocateFailed': {
    type: 'contiguous.allocateFailed',
    params: { pid: 6, size: 40, strategy: 'first-fit', reason: 'external-fragmentation', totalFree: 65, largestHole: 25 },
  },
  'contiguous.free': {
    type: 'contiguous.free',
    params: { pid: 2, start: 30, size: 30, merged: 'both', hole: { start: 0, size: 100 } },
  },
  'contiguous.compact': {
    type: 'contiguous.compact',
    params: {
      moves: [
        { pid: 2, from: 30, to: 10, size: 20 },
        { pid: 4, from: 70, to: 30, size: 30 },
      ],
      free: { start: 60, size: 40 },
    },
  },
  'paging.init': {
    type: 'paging.init',
    params: { memorySize: 32, pageSize: 4, frames: 8, osFrames: 1, placement: 'ascending' },
  },
  'paging.allocate': {
    type: 'paging.allocate',
    params: { pid: 3, size: 13, pageSize: 4, pages: 4, frames: [1, 2, 3, 6], internalFragmentation: 3, placement: 'ascending' },
  },
  'paging.allocateFailed': {
    type: 'paging.allocateFailed',
    params: { pid: 3, size: 13, pageSize: 4, pages: 4, freeFrames: 2 },
  },
  'paging.free': { type: 'paging.free', params: { pid: 1, frames: [1, 2, 3] } },
  'paging.translate': {
    type: 'paging.translate',
    params: {
      pid: 3,
      address: 13,
      pageSize: 4,
      page: 3,
      offset: 1,
      frame: 6,
      physical: 25,
      logicalBinary: { high: '011', offset: '01' },
      physicalBinary: { high: '110', offset: '01' },
    },
  },
  'paging.trap': {
    type: 'paging.trap',
    params: { pid: 3, address: 15, size: 13, pages: 4, page: 3, insideLastPage: true },
  },
  'segmentation.init': { type: 'segmentation.init', params: { memorySize: 100, osSize: 10, strategy: 'worst-fit' } },
  'segmentation.place': {
    type: 'segmentation.place',
    params: {
      pid: 1,
      segment: 0,
      name: 'code',
      size: 20,
      base: 10,
      strategy: 'first-fit',
      hole: { start: 10, size: 90 },
      fitting: [{ start: 10, size: 90 }],
      tie: false,
    },
  },
  'segmentation.allocate': { type: 'segmentation.allocate', params: { pid: 1, segments: 3, totalSize: 45 } },
  'segmentation.allocateFailed': {
    type: 'segmentation.allocateFailed',
    params: {
      pid: 3,
      segment: 1,
      name: 'b',
      size: 10,
      strategy: 'first-fit',
      reason: 'external-fragmentation',
      totalFree: 10,
      largestHole: 5,
      rolledBack: ['a'],
    },
  },
  'segmentation.free': {
    type: 'segmentation.free',
    params: {
      pid: 1,
      segments: [
        { name: 'code', base: 10, limit: 20 },
        { name: 'data', base: 30, limit: 10 },
      ],
    },
  },
  'segmentation.compact': {
    type: 'segmentation.compact',
    params: { moves: [{ pid: 2, segment: 'code', from: 55, to: 10, size: 30 }], free: { start: 50, size: 50 } },
  },
  'segmentation.translate': {
    type: 'segmentation.translate',
    params: { pid: 1, segment: 1, name: 'data', offset: 3, base: 30, limit: 10, physical: 33 },
  },
  'segmentation.fault': {
    type: 'segmentation.fault',
    params: { pid: 1, segment: 2, name: 'stack', offset: 15, limit: 15 },
  },
  'segmentation.invalidSegment': {
    type: 'segmentation.invalidSegment',
    params: { pid: 1, segment: 3, segmentCount: 3 },
  },
};

/** Variants that take a different wording branch. */
const variants: MemoryEvent[] = [
  { type: 'memory.notAllocated', params: { pid: 2, action: 'translate' } },
  { type: 'contiguous.init', params: { totalSize: 100, osSize: 0, strategy: 'worst-fit' } },
  { type: 'segmentation.init', params: { memorySize: 100, osSize: 0, strategy: 'best-fit' } },
  {
    type: 'contiguous.allocate',
    params: {
      pid: 1,
      size: 20,
      strategy: 'first-fit',
      start: 0,
      hole: { start: 0, size: 20 },
      leftover: 0,
      fitting: [{ start: 0, size: 20 }],
      tie: false,
    },
  },
  {
    type: 'contiguous.allocate',
    params: {
      pid: 1,
      size: 5,
      strategy: 'worst-fit',
      start: 45,
      hole: { start: 45, size: 25 },
      leftover: 20,
      fitting: [
        { start: 10, size: 20 },
        { start: 45, size: 25 },
      ],
      tie: false,
    },
  },
  {
    type: 'contiguous.allocateFailed',
    params: { pid: 6, size: 70, strategy: 'best-fit', reason: 'insufficient-memory', totalFree: 65, largestHole: 25 },
  },
  {
    type: 'contiguous.allocateFailed',
    params: { pid: 6, size: 7, strategy: 'best-fit', reason: 'insufficient-memory', totalFree: 0, largestHole: 0 },
  },
  { type: 'contiguous.free', params: { pid: 2, start: 30, size: 30, merged: 'none', hole: { start: 30, size: 30 } } },
  { type: 'contiguous.free', params: { pid: 2, start: 30, size: 30, merged: 'previous', hole: { start: 0, size: 60 } } },
  { type: 'contiguous.free', params: { pid: 2, start: 30, size: 30, merged: 'next', hole: { start: 30, size: 70 } } },
  { type: 'contiguous.compact', params: { moves: [], free: { start: 20, size: 80 } } },
  { type: 'contiguous.compact', params: { moves: [], free: null } },
  { type: 'contiguous.compact', params: { moves: [{ pid: 3, from: 20, to: 10, size: 10 }], free: null } },
  {
    type: 'paging.init',
    params: { memorySize: 64, pageSize: 8, frames: 8, osFrames: 0, placement: 'random' },
  },
  {
    type: 'paging.allocate',
    params: { pid: 1, size: 8, pageSize: 4, pages: 2, frames: [7, 2], internalFragmentation: 0, placement: 'random' },
  },
  {
    type: 'paging.allocate',
    params: { pid: 1, size: 1, pageSize: 4, pages: 1, frames: [0], internalFragmentation: 3, placement: 'ascending' },
  },
  { type: 'paging.trap', params: { pid: 3, address: 16, size: 13, pages: 4, page: 4, insideLastPage: false } },
  {
    type: 'segmentation.place',
    params: {
      pid: 4,
      segment: 0,
      name: 'x',
      size: 5,
      base: 95,
      strategy: 'best-fit',
      hole: { start: 95, size: 5 },
      fitting: [
        { start: 10, size: 45 },
        { start: 95, size: 5 },
      ],
      tie: true,
    },
  },
  {
    type: 'segmentation.place',
    params: {
      pid: 4,
      segment: 1,
      name: 'y',
      size: 40,
      base: 10,
      strategy: 'worst-fit',
      hole: { start: 10, size: 45 },
      fitting: [{ start: 10, size: 45 }],
      tie: false,
    },
  },
  { type: 'segmentation.allocate', params: { pid: 1, segments: 1, totalSize: 5 } },
  {
    type: 'segmentation.allocateFailed',
    params: {
      pid: 5,
      segment: 0,
      name: 'big',
      size: 200,
      strategy: 'first-fit',
      reason: 'insufficient-memory',
      totalFree: 90,
      largestHole: 90,
      rolledBack: [],
    },
  },
  {
    type: 'segmentation.allocateFailed',
    params: {
      pid: 5,
      segment: 2,
      name: 'stack',
      size: 50,
      strategy: 'first-fit',
      reason: 'external-fragmentation',
      totalFree: 60,
      largestHole: 30,
      rolledBack: ['code', 'data'],
    },
  },
  { type: 'segmentation.free', params: { pid: 1, segments: [{ name: 'code', base: 10, limit: 20 }] } },
  { type: 'segmentation.compact', params: { moves: [], free: null } },
  { type: 'segmentation.invalidSegment', params: { pid: 1, segment: 0, segmentCount: 1 } },
];

/** Words that belong to virtual memory, which is out of scope (CLAUDE.md §2). */
const VIRTUAL_MEMORY = /virtual|page fault|swap|backing store|demand|replacement|thrash|working set|lazy/i;

describe('describeMemoryEvent', () => {
  it.each([...Object.values(samples), ...variants].map((e) => [e.type, e] as const))(
    'explains %s in plain English',
    (_type, event) => {
      const text = describeMemoryEvent(event);
      expect(text.length).toBeGreaterThan(10);
      expect(text).toMatch(/^[A-Z]/);
      expect(text).toMatch(/[.!]$/);
      expect(text).not.toMatch(/undefined|NaN|\[object/);
      expect(text).not.toMatch(VIRTUAL_MEMORY);
    },
  );

  it('uses KB for contiguous allocation and bytes for paging and segmentation', () => {
    expect(describeMemoryEvent(samples['contiguous.allocate'])).toContain('KB');
    expect(describeMemoryEvent(samples['paging.allocate'])).toMatch(/bytes/);
    expect(describeMemoryEvent(samples['segmentation.place'])).toMatch(/bytes/);
  });

  it('names the strategy and why it chose that hole', () => {
    const text = describeMemoryEvent(samples['contiguous.allocate']);
    expect(text).toMatch(/Best Fit/);
    expect(text).toMatch(/smallest/);
    expect(text).toMatch(/lower address/);
  });

  it('distinguishes external fragmentation from a true lack of memory', () => {
    expect(describeMemoryEvent(samples['contiguous.allocateFailed'])).toMatch(/external fragmentation/i);
    expect(describeMemoryEvent(samples['contiguous.allocateFailed'])).toMatch(/65 KB/);
    expect(describeMemoryEvent(variants[5])).toMatch(/not enough free memory/i);
    expect(describeMemoryEvent(variants[5])).not.toMatch(/fragmentation/i);
  });

  it('explains that a failed allocation is not swapped out but simply fails', () => {
    expect(describeMemoryEvent(samples['paging.allocateFailed'])).toMatch(/fails/);
  });

  it('mentions coalescing when a freed block merges with neighbours', () => {
    expect(describeMemoryEvent(samples['contiguous.free'])).toMatch(/merge/i);
  });

  it('shows the binary split of page translations', () => {
    const text = describeMemoryEvent(samples['paging.translate']);
    expect(text).toContain('011 | 01');
    expect(text).toContain('110 | 01');
    expect(text).toMatch(/6 × 4 \+ 1 = 25/);
  });

  it('calls an out-of-bounds segment offset a segmentation fault', () => {
    expect(describeMemoryEvent(samples['segmentation.fault'])).toMatch(/segmentation fault/i);
  });

  it('explains all-or-nothing segment allocation', () => {
    expect(describeMemoryEvent(samples['segmentation.allocateFailed'])).toMatch(/undone|none of/i);
  });
});

describe('describeMemoryStep', () => {
  it('returns one sentence per event of the step', () => {
    const t = simulateContiguous({ totalSize: 100, strategy: 'first-fit' }, [{ kind: 'allocate', pid: 1, size: 10 }]);
    expect(describeMemoryStep(t.steps[1])).toEqual([describeMemoryEvent(t.steps[1].events[0])]);
  });
});

describe('metaphor vocabularies (technical names off)', () => {
  const styleFor = (type: string) =>
    type.startsWith('contiguous') ? 'street' : type.startsWith('paging') ? 'poster' : type.startsWith('segmentation') ? 'shelf' : 'street';

  it.each([...Object.values(samples), ...variants].map((e) => [e.type, e] as const))(
    'explains %s without process numbers',
    (type, event) => {
      const text = describeMemoryEvent(event, styleFor(type));
      expect(text).toMatch(/^[A-Z]/);
      expect(text).toMatch(/[.!]$/);
      expect(text).not.toMatch(/\bP\d|undefined|NaN|\[object/);
      expect(text).not.toMatch(VIRTUAL_MEMORY);
    },
  );

  it('uses cars and metres on the street, tiles on posters, boxes on the shelf', () => {
    expect(describeMemoryEvent(samples['contiguous.allocate'], 'street')).toMatch(/^Car \d+ is \d+ m long/);
    expect(describeMemoryEvent(samples['contiguous.allocateFailed'], 'street')).toMatch(/external fragmentation/);
    expect(describeMemoryEvent(samples['paging.allocate'], 'poster')).toMatch(/tiles? of/);
    expect(describeMemoryEvent(samples['segmentation.fault'], 'shelf')).toMatch(/^Segmentation fault! Client \d+ reaches/);
  });
});
