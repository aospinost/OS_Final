import { describe, expect, it } from 'vitest';
import {
  MemoryInputError,
  chooseHole,
  compareFitStrategies,
  listHoles,
  simulateContiguous,
} from './contiguous';
import { layoutString, only } from './testUtils';
import type { ContiguousConfig, ContiguousOperation, FitStrategy } from './types';

const alloc = (pid: number, size: number): ContiguousOperation => ({ kind: 'allocate', pid, size });
const free = (pid: number): ContiguousOperation => ({ kind: 'free', pid });
const compact: ContiguousOperation = { kind: 'compact' };

function run(strategy: FitStrategy, ops: ContiguousOperation[], totalSize = 100, osSize = 0) {
  return simulateContiguous({ totalSize, osSize, strategy }, ops);
}
const last = <T>(xs: readonly T[]): T => xs[xs.length - 1];

/**
 * OS = 10 KB. P1..P5 fill memory, then P1, P3 and P5 leave:
 *   OS[0-10] free[10-30] P2[30-45] free[45-70] P4[70-80] free[80-100]
 * Holes: 20 KB @10, 25 KB @45, 20 KB @80 (65 KB free).
 */
const threeHoles: ContiguousOperation[] = [
  alloc(1, 20),
  alloc(2, 15),
  alloc(3, 25),
  alloc(4, 10),
  alloc(5, 20),
  free(1),
  free(3),
  free(5),
];

describe('contiguous: timeline shape', () => {
  it('starts with an initial step and adds one step per operation', () => {
    const t = run('first-fit', [alloc(1, 30), free(1)], 100, 10);
    expect(t.steps).toHaveLength(3);
    expect(t.steps.map((s) => s.index)).toEqual([0, 1, 2]);
    expect(t.steps[0].operation).toBeNull();
    expect(t.steps[1].operation).toEqual(alloc(1, 30));
    expect(layoutString(t.steps[0].blocks)).toBe('OS[0-10] free[10-100]');
    expect(only(t.steps[0].events, 'contiguous.init')).toEqual({ totalSize: 100, osSize: 10, strategy: 'first-fit' });
    expect(t.config.strategy).toBe('first-fit');
    expect(t.operations).toHaveLength(2);
  });

  it('has no OS block when the OS size is 0 (the default)', () => {
    const t = simulateContiguous({ totalSize: 50, strategy: 'best-fit' }, []);
    expect(layoutString(t.steps[0].blocks)).toBe('free[0-50]');
    expect(only(t.steps[0].events, 'contiguous.init').osSize).toBe(0);
  });

  it('places a process at the start of the chosen hole', () => {
    const t = run('first-fit', [alloc(1, 30), alloc(2, 20)], 100, 10);
    expect(layoutString(last(t.steps).blocks)).toBe('OS[0-10] P1[10-40] P2[40-60] free[60-100]');
    expect(only(t.steps[2].events, 'contiguous.allocate')).toMatchObject({
      pid: 2,
      size: 20,
      start: 40,
      hole: { start: 40, size: 60 },
    });
  });

  it('builds the three-hole layout used below', () => {
    const t = run('first-fit', threeHoles, 100, 10);
    expect(layoutString(last(t.steps).blocks)).toBe('OS[0-10] free[10-30] P2[30-45] free[45-70] P4[70-80] free[80-100]');
    expect(last(t.steps).metrics).toEqual({
      holes: 3,
      largestHole: 25,
      totalFree: 65,
      used: 25,
      failures: 0,
      externalFragmentationFailures: 0,
      insufficientMemoryFailures: 0,
    });
  });

  it('does not mutate its inputs', () => {
    const config: ContiguousConfig = { totalSize: 100, osSize: 10, strategy: 'first-fit' };
    const ops = [alloc(1, 20), free(1)];
    const copy = JSON.stringify({ config, ops });
    simulateContiguous(config, ops);
    expect(JSON.stringify({ config, ops })).toBe(copy);
  });
});

describe('contiguous: fit strategies', () => {
  // Holes: 20 @10, 25 @45, 20 @80.
  it('First Fit takes the lowest-address hole that fits', () => {
    const t = run('first-fit', [...threeHoles, alloc(6, 22)], 100, 10);
    const e = only(last(t.steps).events, 'contiguous.allocate');
    expect(e.start).toBe(45);
    expect(e.tie).toBe(false);
    expect(e.fitting).toEqual([{ start: 45, size: 25 }]);
  });

  it('First Fit stops at the first hole that fits, without looking further', () => {
    const t = run('first-fit', [...threeHoles, alloc(6, 18)], 100, 10);
    expect(only(last(t.steps).events, 'contiguous.allocate')).toMatchObject({ start: 10, leftover: 2, tie: false });
  });

  it('Best Fit takes the smallest hole that fits', () => {
    // Keep P1: holes are 25 @45 and 20 @80. Best Fit must skip the first one.
    const ops = [alloc(1, 20), alloc(2, 15), alloc(3, 25), alloc(4, 10), alloc(5, 20), free(3), free(5), alloc(6, 18)];
    const best = only(last(run('best-fit', ops, 100, 10).steps).events, 'contiguous.allocate');
    expect(best).toMatchObject({ start: 80, leftover: 2, tie: false, strategy: 'best-fit' });
    expect(best.fitting).toEqual([
      { start: 45, size: 25 },
      { start: 80, size: 20 },
    ]);
    const first = only(last(run('first-fit', ops, 100, 10).steps).events, 'contiguous.allocate');
    expect(first.start).toBe(45);
  });

  it('Worst Fit takes the largest hole', () => {
    const t = run('worst-fit', [...threeHoles, alloc(6, 5)], 100, 10);
    expect(only(last(t.steps).events, 'contiguous.allocate')).toMatchObject({
      start: 45,
      hole: { start: 45, size: 25 },
      leftover: 20,
      tie: false,
    });
    expect(layoutString(last(t.steps).blocks)).toBe(
      'OS[0-10] free[10-30] P2[30-45] P6[45-50] free[50-70] P4[70-80] free[80-100]',
    );
  });

  it('an exact fit leaves no hole behind', () => {
    const t = run('best-fit', [...threeHoles, alloc(6, 25)], 100, 10);
    expect(only(last(t.steps).events, 'contiguous.allocate')).toMatchObject({ start: 45, leftover: 0 });
    expect(last(t.steps).metrics.holes).toBe(2);
  });
});

describe('contiguous: ties go to the lowest address', () => {
  it('Best Fit tie between two equal holes', () => {
    // Holes 20 @10, 25 @45, 20 @80: the two 20 KB holes tie.
    const e = only(last(run('best-fit', [...threeHoles, alloc(6, 18)], 100, 10).steps).events, 'contiguous.allocate');
    expect(e).toMatchObject({ start: 10, tie: true });
  });

  it('Worst Fit tie between two equal largest holes', () => {
    // Only P1 and P5 leave: holes 20 @10 and 20 @80.
    const ops = [alloc(1, 20), alloc(2, 15), alloc(3, 25), alloc(4, 10), alloc(5, 20), free(1), free(5), alloc(6, 15)];
    const e = only(last(run('worst-fit', ops, 100, 10).steps).events, 'contiguous.allocate');
    expect(e).toMatchObject({ start: 10, tie: true });
  });

  it('chooseHole handles each strategy and reports ties', () => {
    const holes = [
      { start: 0, size: 10 },
      { start: 20, size: 30 },
      { start: 60, size: 10 },
      { start: 80, size: 30 },
    ];
    expect(chooseHole(holes, 10, 'first-fit')).toMatchObject({ ok: true, hole: { start: 0 }, tie: false });
    expect(chooseHole(holes, 10, 'best-fit')).toMatchObject({ ok: true, hole: { start: 0 }, tie: true });
    expect(chooseHole(holes, 10, 'worst-fit')).toMatchObject({ ok: true, hole: { start: 20 }, tie: true });
    expect(chooseHole(holes, 11, 'best-fit')).toMatchObject({ ok: true, hole: { start: 20 }, tie: true });
    expect(chooseHole(holes, 31, 'first-fit')).toEqual({
      ok: false,
      reason: 'external-fragmentation',
      totalFree: 80,
      largestHole: 30,
    });
    expect(chooseHole(holes, 81, 'worst-fit')).toEqual({
      ok: false,
      reason: 'insufficient-memory',
      totalFree: 80,
      largestHole: 30,
    });
    expect(chooseHole([], 1, 'first-fit')).toEqual({
      ok: false,
      reason: 'insufficient-memory',
      totalFree: 0,
      largestHole: 0,
    });
  });
});

describe('contiguous: allocation failures', () => {
  it('external fragmentation: enough free memory in total, but no hole is big enough', () => {
    // Holes 20, 25, 20 → 65 KB free, largest 25.
    for (const strategy of ['first-fit', 'best-fit', 'worst-fit'] as const) {
      const t = run(strategy, [...threeHoles, alloc(6, 40)], 100, 10);
      const step = last(t.steps);
      expect(only(step.events, 'contiguous.allocateFailed')).toEqual({
        pid: 6,
        size: 40,
        strategy,
        reason: 'external-fragmentation',
        totalFree: 65,
        largestHole: 25,
      });
      expect(step.metrics).toMatchObject({ failures: 1, externalFragmentationFailures: 1, insufficientMemoryFailures: 0 });
      // Memory is unchanged.
      expect(step.blocks).toEqual(t.steps[t.steps.length - 2].blocks);
    }
  });

  it('insufficient memory: less free memory than requested in total', () => {
    const t = run('first-fit', [...threeHoles, alloc(6, 70)], 100, 10);
    expect(only(last(t.steps).events, 'contiguous.allocateFailed')).toMatchObject({
      reason: 'insufficient-memory',
      totalFree: 65,
      largestHole: 25,
    });
    expect(last(t.steps).metrics).toMatchObject({ failures: 1, externalFragmentationFailures: 0, insufficientMemoryFailures: 1 });
  });

  it('a request equal to the total free memory but split across holes is fragmentation', () => {
    const t = run('first-fit', [...threeHoles, alloc(6, 65)], 100, 10);
    expect(only(last(t.steps).events, 'contiguous.allocateFailed').reason).toBe('external-fragmentation');
  });

  it('full memory, and requests larger than all of user memory, are insufficient memory', () => {
    const t = run('first-fit', [alloc(1, 90), alloc(2, 1), alloc(3, 500)], 100, 10);
    expect(only(t.steps[2].events, 'contiguous.allocateFailed')).toMatchObject({
      reason: 'insufficient-memory',
      totalFree: 0,
      largestHole: 0,
    });
    expect(only(t.steps[3].events, 'contiguous.allocateFailed').reason).toBe('insufficient-memory');
    expect(last(t.steps).metrics).toMatchObject({ failures: 2, holes: 0, largestHole: 0, totalFree: 0, used: 90 });
  });

  it('a failed process can be allocated later, and freeing it before that is explained', () => {
    const t = run('first-fit', [alloc(1, 80), alloc(2, 30), free(2), free(1), alloc(2, 30)]);
    expect(only(t.steps[3].events, 'memory.notAllocated')).toEqual({ pid: 2, action: 'free' });
    expect(only(t.steps[5].events, 'contiguous.allocate').start).toBe(0);
  });

  it('allocating a process that is already in memory is rejected and explained', () => {
    const t = run('first-fit', [alloc(1, 10), alloc(1, 10)]);
    expect(only(t.steps[2].events, 'memory.alreadyAllocated')).toEqual({ pid: 1 });
    expect(t.steps[2].blocks).toEqual(t.steps[1].blocks);
    expect(t.steps[2].metrics.failures).toBe(0);
  });
});

describe('contiguous: freeing and coalescing', () => {
  // P1[0-30] P2[30-60] P3[60-100], no OS.
  const full = [alloc(1, 30), alloc(2, 30), alloc(3, 40)];

  it('a block between two processes becomes a hole on its own', () => {
    const t = run('first-fit', [...full, free(2)]);
    expect(only(last(t.steps).events, 'contiguous.free')).toEqual({
      pid: 2,
      start: 30,
      size: 30,
      merged: 'none',
      hole: { start: 30, size: 30 },
    });
  });

  it('memory edges are not holes: freeing the first and last blocks merges with nothing', () => {
    const t = run('first-fit', [...full, free(1), free(3)]);
    expect(only(t.steps[4].events, 'contiguous.free').merged).toBe('none');
    expect(only(t.steps[5].events, 'contiguous.free').merged).toBe('none');
    expect(layoutString(last(t.steps).blocks)).toBe('free[0-30] P2[30-60] free[60-100]');
  });

  it('merges with the previous hole', () => {
    const t = run('first-fit', [...full, free(1), free(2)]);
    expect(only(last(t.steps).events, 'contiguous.free')).toMatchObject({ merged: 'previous', hole: { start: 0, size: 60 } });
    expect(layoutString(last(t.steps).blocks)).toBe('free[0-60] P3[60-100]');
  });

  it('merges with the next hole', () => {
    const t = run('first-fit', [...full, free(2), free(1)]);
    expect(only(last(t.steps).events, 'contiguous.free')).toMatchObject({ merged: 'next', hole: { start: 0, size: 60 } });
  });

  it('merges with both neighbours into one hole', () => {
    const t = run('first-fit', [...full, free(1), free(3), free(2)]);
    expect(only(last(t.steps).events, 'contiguous.free')).toMatchObject({ merged: 'both', hole: { start: 0, size: 100 } });
    expect(layoutString(last(t.steps).blocks)).toBe('free[0-100]');
    expect(last(t.steps).metrics).toMatchObject({ holes: 1, largestHole: 100, totalFree: 100, used: 0 });
  });

  it('the OS region is never merged with a hole', () => {
    const t = run('first-fit', [alloc(1, 20), alloc(2, 20), free(1)], 100, 10);
    expect(only(last(t.steps).events, 'contiguous.free')).toMatchObject({ merged: 'none', hole: { start: 10, size: 20 } });
    expect(layoutString(last(t.steps).blocks)).toBe('OS[0-10] free[10-30] P2[30-50] free[50-100]');
  });

  it('listHoles returns maximal holes in address order', () => {
    expect(
      listHoles({
        totalSize: 100,
        osSize: 10,
        placements: [
          { pid: 1, start: 20, size: 10 },
          { pid: 2, start: 30, size: 10 },
          { pid: 3, start: 90, size: 10 },
        ],
      }),
    ).toEqual([
      { start: 10, size: 10 },
      { start: 40, size: 50 },
    ]);
  });
});

describe('contiguous: compaction', () => {
  // OS 10; P1..P4 fill memory; P1 and P3 leave → holes 20 @10 and 20 @50.
  const fragmented = [alloc(1, 20), alloc(2, 20), alloc(3, 20), alloc(4, 30), free(1), free(3)];

  it('fails by external fragmentation, then succeeds after compaction', () => {
    const t = run('first-fit', [...fragmented, alloc(5, 30), compact, alloc(5, 30)], 100, 10);
    const [failed, compacted, retried] = t.steps.slice(-3);
    expect(only(failed.events, 'contiguous.allocateFailed').reason).toBe('external-fragmentation');

    expect(only(compacted.events, 'contiguous.compact')).toEqual({
      moves: [
        { pid: 2, from: 30, to: 10, size: 20 },
        { pid: 4, from: 70, to: 30, size: 30 },
      ],
      free: { start: 60, size: 40 },
    });
    expect(layoutString(compacted.blocks)).toBe('OS[0-10] P2[10-30] P4[30-60] free[60-100]');
    expect(compacted.metrics).toMatchObject({ holes: 1, largestHole: 40, totalFree: 40 });

    expect(only(retried.events, 'contiguous.allocate').start).toBe(60);
    expect(layoutString(retried.blocks)).toBe('OS[0-10] P2[10-30] P4[30-60] P5[60-90] free[90-100]');
  });

  it('keeps blocks in their original order and only moves the ones that need to move', () => {
    const t = run('first-fit', [alloc(1, 10), alloc(2, 10), alloc(3, 10), free(2), compact]);
    expect(only(last(t.steps).events, 'contiguous.compact').moves).toEqual([{ pid: 3, from: 20, to: 10, size: 10 }]);
  });

  it('does nothing on memory that is already compact', () => {
    const t = run('first-fit', [alloc(1, 10), compact], 100, 10);
    expect(only(last(t.steps).events, 'contiguous.compact')).toEqual({ moves: [], free: { start: 20, size: 80 } });
    expect(last(t.steps).blocks).toEqual(t.steps[1].blocks);
  });

  it('reports no free hole when memory is full', () => {
    const t = run('first-fit', [alloc(1, 100), compact]);
    expect(only(last(t.steps).events, 'contiguous.compact')).toEqual({ moves: [], free: null });
  });
});

describe('contiguous: comparing strategies', () => {
  // Holes 20 @0 and 15 @50; then requests 12, 8, 15.
  const ops = [alloc(1, 20), alloc(2, 30), alloc(3, 15), alloc(4, 35), free(1), free(3), alloc(5, 12), alloc(6, 8), alloc(7, 15)];

  it('Best Fit and Worst Fit can fail where First Fit succeeds', () => {
    const result = compareFitStrategies({ totalSize: 100 }, ops);
    expect(result['first-fit'].failures).toBe(0);
    expect(result['best-fit']).toMatchObject({ failures: 1, externalFragmentationFailures: 1 });
    expect(result['worst-fit']).toMatchObject({ failures: 1, externalFragmentationFailures: 1 });
  });

  it('matches the final metrics of each individual run', () => {
    const result = compareFitStrategies({ totalSize: 100, osSize: 0 }, ops);
    for (const strategy of ['first-fit', 'best-fit', 'worst-fit'] as const) {
      expect(result[strategy]).toEqual(last(run(strategy, ops).steps).metrics);
    }
    expect(layoutString(last(run('best-fit', ops).steps).blocks)).toBe(
      'P6[0-8] free[8-20] P2[20-50] P5[50-62] free[62-65] P4[65-100]',
    );
  });
});

describe('contiguous: input validation', () => {
  const bad: [string, ContiguousConfig, ContiguousOperation[]][] = [
    ['zero memory', { totalSize: 0, strategy: 'first-fit' }, []],
    ['fractional memory', { totalSize: 10.5, strategy: 'first-fit' }, []],
    ['negative OS size', { totalSize: 100, osSize: -1, strategy: 'first-fit' }, []],
    ['OS fills all memory', { totalSize: 100, osSize: 100, strategy: 'first-fit' }, []],
    ['zero-size request', { totalSize: 100, strategy: 'first-fit' }, [alloc(1, 0)]],
    ['fractional request', { totalSize: 100, strategy: 'first-fit' }, [alloc(1, 1.5)]],
    ['non-integer PID', { totalSize: 100, strategy: 'first-fit' }, [alloc(1.5, 10)]],
    ['non-integer PID in free', { totalSize: 100, strategy: 'first-fit' }, [free(Number.NaN)]],
  ];
  it.each(bad)('rejects %s', (_name, config, ops) => {
    expect(() => simulateContiguous(config, ops)).toThrow(MemoryInputError);
  });

  it('uses plain-English messages', () => {
    expect(() => simulateContiguous({ totalSize: 100, strategy: 'first-fit' }, [alloc(1, 0)])).toThrow(
      /P1: size must be a whole number ≥ 1/,
    );
  });
});
