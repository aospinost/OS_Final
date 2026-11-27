import { describe, expect, it } from 'vitest';
import { MemoryInputError } from './contiguous';
import { simulateSegmentation, translateSegmentAddress } from './segmentation';
import { layoutString, only } from './testUtils';
import type { FitStrategy, SegmentationConfig, SegmentationOperation, SegmentSpec, SegmentTableView } from './types';

const alloc = (pid: number, segments: [string, number][]): SegmentationOperation => ({
  kind: 'allocate',
  pid,
  segments: segments.map(([name, size]): SegmentSpec => ({ name, size })),
});
const free = (pid: number): SegmentationOperation => ({ kind: 'free', pid });
const tr = (pid: number, segment: number, offset: number): SegmentationOperation => ({
  kind: 'translate',
  pid,
  segment,
  offset,
});
const compact: SegmentationOperation = { kind: 'compact' };
const last = <T>(xs: readonly T[]): T => xs[xs.length - 1];

const cfg = (strategy: FitStrategy = 'first-fit'): SegmentationConfig => ({ memorySize: 100, osSize: 10, strategy });

/**
 * P1 = code 20, data 10, stack 15 → [10-30] [30-40] [40-55]
 * P2 = code 30, heap 10          → [55-85] [85-95]; free [95-100]
 */
const twoProcs = [
  alloc(1, [
    ['code', 20],
    ['data', 10],
    ['stack', 15],
  ]),
  alloc(2, [
    ['code', 30],
    ['heap', 10],
  ]),
];

describe('segmentation: placing segments', () => {
  it('starts with only the OS in memory', () => {
    const t = simulateSegmentation(cfg(), []);
    expect(layoutString(t.steps[0].blocks)).toBe('OS[0-10] free[10-100]');
    expect(only(t.steps[0].events, 'segmentation.init')).toEqual({ memorySize: 100, osSize: 10, strategy: 'first-fit' });
    expect(t.steps[0].segmentTables).toEqual([]);
    expect(t.steps[0].translation).toBeNull();
  });

  it('has no OS block when the OS size is 0 (the default)', () => {
    const t = simulateSegmentation({ memorySize: 50, strategy: 'first-fit' }, [alloc(1, [['code', 10]])]);
    expect(layoutString(last(t.steps).blocks)).toBe('P1.code[0-10] free[10-50]');
    expect(only(t.steps[0].events, 'segmentation.init').osSize).toBe(0);
  });

  it('places each segment contiguously, in order, with the fit strategy', () => {
    const t = simulateSegmentation(cfg(), twoProcs);
    expect(layoutString(last(t.steps).blocks)).toBe(
      'OS[0-10] P1.code[10-30] P1.data[30-40] P1.stack[40-55] P2.code[55-85] P2.heap[85-95] free[95-100]',
    );
    const places = t.steps[1].events.filter((e) => e.type === 'segmentation.place');
    expect(places.map((e) => e.params)).toMatchObject([
      { pid: 1, segment: 0, name: 'code', size: 20, base: 10, strategy: 'first-fit', hole: { start: 10, size: 90 } },
      { pid: 1, segment: 1, name: 'data', size: 10, base: 30, hole: { start: 30, size: 70 } },
      { pid: 1, segment: 2, name: 'stack', size: 15, base: 40, hole: { start: 40, size: 60 } },
    ]);
    expect(only(t.steps[1].events, 'segmentation.allocate')).toEqual({ pid: 1, segments: 3, totalSize: 45 });
    expect(last(t.steps).metrics).toEqual({
      holes: 1,
      largestHole: 5,
      totalFree: 5,
      used: 85,
      failures: 0,
      externalFragmentationFailures: 0,
      insufficientMemoryFailures: 0,
    });
  });

  it('builds a segment table (base + limit) per process, by ascending PID', () => {
    const t = simulateSegmentation(cfg(), [...twoProcs].reverse());
    expect(last(t.steps).segmentTables).toEqual([
      {
        pid: 1,
        entries: [
          { segment: 0, name: 'code', base: 50, limit: 20 },
          { segment: 1, name: 'data', base: 70, limit: 10 },
          { segment: 2, name: 'stack', base: 80, limit: 15 },
        ],
      },
      {
        pid: 2,
        entries: [
          { segment: 0, name: 'code', base: 10, limit: 30 },
          { segment: 1, name: 'heap', base: 40, limit: 10 },
        ],
      },
    ]);
  });

  it('Best Fit and First Fit place the same segments differently', () => {
    // After P1 leaves: holes 45 @10 and 5 @95.
    const ops = [...twoProcs, free(1), alloc(4, [['x', 5], ['y', 40]])];
    const best = simulateSegmentation(cfg('best-fit'), ops);
    expect(layoutString(last(best.steps).blocks)).toBe(
      'OS[0-10] P4.y[10-50] free[50-55] P2.code[55-85] P2.heap[85-95] P4.x[95-100]',
    );
    const first = simulateSegmentation(cfg('first-fit'), ops);
    expect(layoutString(last(first.steps).blocks)).toBe(
      'OS[0-10] P4.x[10-15] P4.y[15-55] P2.code[55-85] P2.heap[85-95] free[95-100]',
    );
    const worst = simulateSegmentation(cfg('worst-fit'), ops);
    expect(last(worst.steps).events.find((e) => e.type === 'segmentation.place')?.params).toMatchObject({
      name: 'x',
      base: 10,
      fitting: [
        { start: 10, size: 45 },
        { start: 95, size: 5 },
      ],
      tie: false,
    });
  });

  it('reports a tie between equally good holes', () => {
    // After P1 and P3 leave: holes 5 @10, 5 @25 and 5 @95. All tie under Best Fit.
    const ops = [alloc(1, [['a', 5]]), alloc(2, [['b', 10]]), alloc(3, [['c', 5]]), alloc(4, [['d', 65]]), free(1), free(3)];
    const t = simulateSegmentation(cfg('best-fit'), [...ops, alloc(5, [['e', 5]])]);
    expect(only(last(t.steps).events, 'segmentation.place')).toMatchObject({ base: 10, tie: true });
  });
});

describe('segmentation: allocation failures are all-or-nothing', () => {
  it('undoes the segments already placed when a later one does not fit (external fragmentation)', () => {
    // After P1 leaves: holes 45 @10 and 5 @95. a=40 fits at 10, then b=10 finds holes 5 @50 and 5 @95.
    const ops = [...twoProcs, free(1), alloc(3, [['a', 40], ['b', 10]])];
    const t = simulateSegmentation(cfg(), ops);
    const step = last(t.steps);
    expect(only(step.events, 'segmentation.allocateFailed')).toEqual({
      pid: 3,
      segment: 1,
      name: 'b',
      size: 10,
      strategy: 'first-fit',
      reason: 'external-fragmentation',
      totalFree: 10,
      largestHole: 5,
      rolledBack: ['a'],
    });
    expect(step.events.some((e) => e.type === 'segmentation.place')).toBe(false);
    expect(step.blocks).toEqual(t.steps[3].blocks);
    expect(step.segmentTables.map((s) => s.pid)).toEqual([2]);
    expect(step.metrics).toMatchObject({ failures: 1, externalFragmentationFailures: 1 });
  });

  it('fails with insufficient memory when there is not enough free memory', () => {
    const t = simulateSegmentation(cfg(), [alloc(5, [['big', 200]])]);
    expect(only(last(t.steps).events, 'segmentation.allocateFailed')).toMatchObject({
      segment: 0,
      reason: 'insufficient-memory',
      totalFree: 90,
      largestHole: 90,
      rolledBack: [],
    });
    expect(last(t.steps).metrics).toMatchObject({ failures: 1, insufficientMemoryFailures: 1 });
  });

  it('explains duplicate allocations and frees of processes that are not in memory', () => {
    const t = simulateSegmentation(cfg(), [alloc(1, [['code', 5]]), alloc(1, [['code', 5]]), free(7)]);
    expect(only(t.steps[2].events, 'memory.alreadyAllocated')).toEqual({ pid: 1 });
    expect(only(t.steps[3].events, 'memory.notAllocated')).toEqual({ pid: 7, action: 'free' });
  });
});

describe('segmentation: freeing and compaction', () => {
  it('frees every segment of the process and coalesces the space', () => {
    const t = simulateSegmentation(cfg(), [...twoProcs, free(1)]);
    expect(only(last(t.steps).events, 'segmentation.free')).toEqual({
      pid: 1,
      segments: [
        { name: 'code', base: 10, limit: 20 },
        { name: 'data', base: 30, limit: 10 },
        { name: 'stack', base: 40, limit: 15 },
      ],
    });
    expect(layoutString(last(t.steps).blocks)).toBe('OS[0-10] free[10-55] P2.code[55-85] P2.heap[85-95] free[95-100]');
    expect(last(t.steps).segmentTables.map((s) => s.pid)).toEqual([2]);
  });

  it('compaction moves segments down and updates the segment table bases', () => {
    const t = simulateSegmentation(cfg(), [...twoProcs, free(1), compact]);
    expect(only(last(t.steps).events, 'segmentation.compact')).toEqual({
      moves: [
        { pid: 2, segment: 'code', from: 55, to: 10, size: 30 },
        { pid: 2, segment: 'heap', from: 85, to: 40, size: 10 },
      ],
      free: { start: 50, size: 50 },
    });
    expect(layoutString(last(t.steps).blocks)).toBe('OS[0-10] P2.code[10-40] P2.heap[40-50] free[50-100]');
    expect(last(t.steps).segmentTables[0].entries.map((e) => e.base)).toEqual([10, 40]);
  });
});

describe('segmentation: address translation', () => {
  it('physical = base + offset when offset < limit', () => {
    const t = simulateSegmentation(cfg(), [...twoProcs, tr(1, 1, 3), tr(1, 2, 14), tr(2, 0, 0)]);
    expect(t.steps[3].translation).toEqual({
      ok: true,
      pid: 1,
      segment: 1,
      name: 'data',
      offset: 3,
      base: 30,
      limit: 10,
      physical: 33,
    });
    expect(only(t.steps[3].events, 'segmentation.translate')).toEqual({
      pid: 1,
      segment: 1,
      name: 'data',
      offset: 3,
      base: 30,
      limit: 10,
      physical: 33,
    });
    expect(t.steps[4].translation).toMatchObject({ ok: true, physical: 54 });
    expect(t.steps[5].translation).toMatchObject({ ok: true, physical: 55 });
    expect(t.steps[5].blocks).toEqual(t.steps[2].blocks);
  });

  it('offset ≥ limit is a segmentation fault (offset = limit included)', () => {
    const t = simulateSegmentation(cfg(), [...twoProcs, tr(1, 2, 15), tr(1, 2, 99)]);
    expect(t.steps[3].translation).toEqual({
      ok: false,
      trap: 'segmentation-fault',
      pid: 1,
      segment: 2,
      name: 'stack',
      offset: 15,
      limit: 15,
    });
    expect(only(t.steps[3].events, 'segmentation.fault')).toEqual({
      pid: 1,
      segment: 2,
      name: 'stack',
      offset: 15,
      limit: 15,
    });
    expect(t.steps[4].translation).toMatchObject({ ok: false, trap: 'segmentation-fault', offset: 99 });
  });

  it('a segment number that is not in the table is a trap too', () => {
    const t = simulateSegmentation(cfg(), [...twoProcs, tr(1, 3, 0)]);
    expect(last(t.steps).translation).toEqual({
      ok: false,
      trap: 'invalid-segment',
      pid: 1,
      segment: 3,
      offset: 0,
      segmentCount: 3,
    });
    expect(only(last(t.steps).events, 'segmentation.invalidSegment')).toEqual({ pid: 1, segment: 3, segmentCount: 3 });
  });

  it('translation uses the bases after compaction', () => {
    const t = simulateSegmentation(cfg(), [...twoProcs, free(1), compact, tr(2, 1, 4)]);
    expect(last(t.steps).translation).toMatchObject({ ok: true, base: 40, physical: 44 });
  });

  it('explains a translation for a process that is not in memory', () => {
    const t = simulateSegmentation(cfg(), [tr(4, 0, 0)]);
    expect(only(last(t.steps).events, 'memory.notAllocated')).toEqual({ pid: 4, action: 'translate' });
    expect(last(t.steps).translation).toBeNull();
  });

  it('reproduces the Silberschatz segmentation example', () => {
    const table: SegmentTableView = {
      pid: 1,
      entries: [
        { segment: 0, name: 's0', base: 1400, limit: 1000 },
        { segment: 1, name: 's1', base: 6300, limit: 400 },
        { segment: 2, name: 's2', base: 4300, limit: 400 },
        { segment: 3, name: 's3', base: 3200, limit: 1100 },
        { segment: 4, name: 's4', base: 4700, limit: 1000 },
      ],
    };
    expect(translateSegmentAddress(table, 2, 53)).toMatchObject({ ok: true, physical: 4353 });
    expect(translateSegmentAddress(table, 3, 852)).toMatchObject({ ok: true, physical: 4052 });
    expect(translateSegmentAddress(table, 0, 1222)).toMatchObject({ ok: false, trap: 'segmentation-fault', limit: 1000 });
    expect(translateSegmentAddress(table, 1, 399)).toMatchObject({ ok: true, physical: 6699 });
    expect(translateSegmentAddress(table, 5, 0)).toMatchObject({ ok: false, trap: 'invalid-segment', segmentCount: 5 });
  });
});

describe('segmentation: input validation', () => {
  const bad: [string, SegmentationConfig, SegmentationOperation[]][] = [
    ['zero memory', { memorySize: 0, strategy: 'first-fit' }, []],
    ['an OS filling all memory', { memorySize: 100, osSize: 100, strategy: 'first-fit' }, []],
    ['a process with no segments', cfg(), [alloc(1, [])]],
    ['a segment with no name', cfg(), [alloc(1, [[' ', 5]])]],
    ['duplicate segment names', cfg(), [alloc(1, [['code', 5], ['code', 6]])]],
    ['a zero-size segment', cfg(), [alloc(1, [['code', 0]])]],
    ['a negative offset', cfg(), [alloc(1, [['code', 5]]), tr(1, 0, -1)]],
    ['a fractional offset', cfg(), [alloc(1, [['code', 5]]), tr(1, 0, 0.5)]],
    ['a negative segment number', cfg(), [alloc(1, [['code', 5]]), tr(1, -1, 0)]],
    ['a non-integer PID', cfg(), [free(1.5)]],
  ];
  it.each(bad)('rejects %s', (_name, config, ops) => {
    expect(() => simulateSegmentation(config, ops)).toThrow(MemoryInputError);
  });
});
