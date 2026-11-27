import { describe, expect, it } from 'vitest';
import { MemoryInputError } from './contiguous';
import { simulatePaging, translatePageAddress } from './paging';
import { frameString, only } from './testUtils';
import type { PagingConfig, PagingOperation } from './types';

const alloc = (pid: number, size: number): PagingOperation => ({ kind: 'allocate', pid, size });
const free = (pid: number): PagingOperation => ({ kind: 'free', pid });
const tr = (pid: number, address: number): PagingOperation => ({ kind: 'translate', pid, address });
const last = <T>(xs: readonly T[]): T => xs[xs.length - 1];

/** 32-byte memory, 4-byte pages → 8 frames; frame 0 belongs to the OS. */
const small: PagingConfig = { memorySize: 32, pageSize: 4, osFrames: 1 };

describe('paging: allocation', () => {
  it('starts with the OS frames reserved and every other frame free', () => {
    const t = simulatePaging(small, []);
    expect(t.frameCount).toBe(8);
    expect(t.frameBits).toBe(3);
    expect(t.offsetBits).toBe(2);
    expect(frameString(t.steps[0].frames)).toBe('OS - - - - - - -');
    expect(only(t.steps[0].events, 'paging.init')).toEqual({
      memorySize: 32,
      pageSize: 4,
      frames: 8,
      osFrames: 1,
      placement: 'ascending',
    });
    expect(t.steps[0].metrics).toEqual({
      frames: 8,
      freeFrames: 7,
      usedFrames: 0,
      osFrames: 1,
      internalFragmentation: 0,
      failures: 0,
    });
    expect(t.steps[0].translation).toBeNull();
  });

  it('needs ceil(size / pageSize) frames and takes free frames in ascending order', () => {
    const t = simulatePaging(small, [alloc(1, 10), alloc(2, 8)]);
    expect(only(t.steps[1].events, 'paging.allocate')).toEqual({
      pid: 1,
      size: 10,
      pageSize: 4,
      pages: 3,
      frames: [1, 2, 3],
      internalFragmentation: 2,
      placement: 'ascending',
    });
    expect(frameString(t.steps[2].frames)).toBe('OS P1.0 P1.1 P1.2 P2.0 P2.1 - -');
    expect(t.steps[2].pageTables).toEqual([
      { pid: 1, size: 10, frames: [1, 2, 3], internalFragmentation: 2 },
      { pid: 2, size: 8, frames: [4, 5], internalFragmentation: 0 },
    ]);
  });

  it('internal fragmentation = pages × pageSize − size, summed over processes in memory', () => {
    const t = simulatePaging(small, [alloc(1, 10), alloc(2, 8), alloc(3, 1)]);
    expect(last(t.steps).metrics.internalFragmentation).toBe(2 + 0 + 3);
    expect(only(last(t.steps).events, 'paging.allocate').internalFragmentation).toBe(3);
  });

  it('fails when there are not enough free frames (no swapping), and memory is unchanged', () => {
    const t = simulatePaging(small, [alloc(1, 10), alloc(2, 8), alloc(3, 13)]);
    expect(only(last(t.steps).events, 'paging.allocateFailed')).toEqual({
      pid: 3,
      size: 13,
      pageSize: 4,
      pages: 4,
      freeFrames: 2,
    });
    expect(last(t.steps).frames).toEqual(t.steps[2].frames);
    expect(last(t.steps).pageTables.map((p) => p.pid)).toEqual([1, 2]);
    expect(last(t.steps).metrics.failures).toBe(1);
  });

  it('uses non-contiguous free frames: there is no external fragmentation', () => {
    const t = simulatePaging(small, [alloc(1, 10), alloc(2, 8), alloc(3, 13), free(1), alloc(3, 13)]);
    expect(only(t.steps[4].events, 'paging.free')).toEqual({ pid: 1, frames: [1, 2, 3] });
    expect(only(t.steps[5].events, 'paging.allocate').frames).toEqual([1, 2, 3, 6]);
    expect(frameString(t.steps[5].frames)).toBe('OS P3.0 P3.1 P3.2 P2.0 P2.1 P3.3 -');
    expect(t.steps[5].metrics).toEqual({
      frames: 8,
      freeFrames: 1,
      usedFrames: 6,
      osFrames: 1,
      internalFragmentation: 3,
      failures: 1,
    });
  });

  it('page tables are listed by ascending PID', () => {
    const t = simulatePaging(small, [alloc(5, 4), alloc(2, 4)]);
    expect(last(t.steps).pageTables.map((p) => p.pid)).toEqual([2, 5]);
  });

  it('explains duplicate allocations and frees of processes that are not in memory', () => {
    const t = simulatePaging(small, [alloc(1, 4), alloc(1, 4), free(9)]);
    expect(only(t.steps[2].events, 'memory.alreadyAllocated')).toEqual({ pid: 1 });
    expect(t.steps[2].frames).toEqual(t.steps[1].frames);
    expect(only(t.steps[3].events, 'memory.notAllocated')).toEqual({ pid: 9, action: 'free' });
  });

  it('works without OS frames (the default)', () => {
    const t = simulatePaging({ memorySize: 16, pageSize: 8 }, [alloc(1, 16)]);
    expect(frameString(last(t.steps).frames)).toBe('P1.0 P1.1');
    expect(last(t.steps).metrics.osFrames).toBe(0);
  });
});

describe('paging: seeded random placement', () => {
  const config = (seed: number): PagingConfig => ({
    memorySize: 64,
    pageSize: 4,
    osFrames: 2,
    placement: { kind: 'random', seed },
  });
  const frames = (seed: number) => {
    const t = simulatePaging(config(seed), [alloc(1, 20), alloc(2, 12)]);
    return [only(t.steps[1].events, 'paging.allocate'), only(t.steps[2].events, 'paging.allocate')];
  };

  it('is reproducible for the same seed', () => {
    expect(frames(42)).toEqual(frames(42));
  });

  it('picks distinct free frames, never OS frames, and never reuses a taken frame', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const [a, b] = frames(seed);
      expect(a.placement).toBe('random');
      expect(a.frames).toHaveLength(5);
      expect(b.frames).toHaveLength(3);
      const all = [...a.frames, ...b.frames];
      expect(new Set(all).size).toBe(8);
      for (const f of all) {
        expect(f).toBeGreaterThanOrEqual(2);
        expect(f).toBeLessThan(16);
      }
    }
  });

  it('actually differs from ascending order', () => {
    const ascending = [2, 3, 4, 5, 6];
    const results = [1, 2, 3, 4, 5].map((seed) => frames(seed)[0].frames);
    expect(results.some((r) => r.join() !== ascending.join())).toBe(true);
    expect(new Set(results.map((r) => r.join())).size).toBeGreaterThan(1);
  });

  it('reports the placement mode in the init event', () => {
    expect(only(simulatePaging(config(7), []).steps[0].events, 'paging.init').placement).toBe('random');
  });
});

describe('paging: address translation', () => {
  // P3 (13 bytes) ends up in frames [1, 2, 3, 6]; P2 (8 bytes) in [4, 5].
  const setup = [alloc(1, 10), alloc(2, 8), alloc(3, 13), free(1), alloc(3, 13)];

  it('splits the address into page and offset and maps the page to its frame', () => {
    // P3 is 13 bytes, so 12 is its last valid address.
    const t = simulatePaging(small, [...setup, tr(3, 12)]);
    const expected = {
      ok: true,
      pid: 3,
      address: 12,
      page: 3,
      offset: 0,
      frame: 6,
      physical: 24,
      logicalBinary: { high: '011', offset: '00' },
      physicalBinary: { high: '110', offset: '00' },
    };
    expect(last(t.steps).translation).toEqual(expected);
    const { ok: _ok, ...params } = expected;
    expect(only(last(t.steps).events, 'paging.translate')).toEqual({ ...params, pageSize: 4 });
    // Translating does not change memory.
    expect(last(t.steps).frames).toEqual(t.steps[5].frames);
  });

  it('translates the first and last byte of a page', () => {
    const t = simulatePaging(small, [...setup, tr(2, 0), tr(2, 7)]);
    expect(t.steps[6].translation).toMatchObject({ ok: true, page: 0, offset: 0, frame: 4, physical: 16 });
    expect(t.steps[7].translation).toMatchObject({
      ok: true,
      page: 1,
      offset: 3,
      frame: 5,
      physical: 23,
      logicalBinary: { high: '001', offset: '11' },
      physicalBinary: { high: '101', offset: '11' },
    });
  });

  it('traps an address in the unused tail of the last page (internal fragmentation)', () => {
    const t = simulatePaging(small, [...setup, tr(3, 13), tr(3, 15)]);
    expect(t.steps[6].translation).toMatchObject({ ok: false, address: 13, insideLastPage: true });
    expect(last(t.steps).translation).toEqual({
      ok: false,
      trap: 'beyond-process-size',
      pid: 3,
      address: 15,
      page: 3,
      offset: 3,
      size: 13,
      pages: 4,
      insideLastPage: true,
    });
    expect(only(last(t.steps).events, 'paging.trap')).toEqual({
      pid: 3,
      address: 15,
      size: 13,
      pages: 4,
      page: 3,
      insideLastPage: true,
    });
  });

  it('traps an address beyond the last page', () => {
    const t = simulatePaging(small, [...setup, tr(3, 16), tr(2, 8)]);
    expect(t.steps[6].translation).toMatchObject({ ok: false, page: 4, offset: 0, insideLastPage: false });
    // P2 is exactly 2 pages: address 8 is the first byte past it.
    expect(t.steps[7].translation).toMatchObject({ ok: false, page: 2, insideLastPage: false });
  });

  it('explains a translation for a process that is not in memory', () => {
    const t = simulatePaging(small, [...setup, tr(1, 0)]);
    expect(only(last(t.steps).events, 'memory.notAllocated')).toEqual({ pid: 1, action: 'translate' });
    expect(last(t.steps).translation).toBeNull();
  });

  it('reproduces the Silberschatz paging example (page table 5, 6, 1, 2)', () => {
    const table = { pid: 1, size: 16, frames: [5, 6, 1, 2] };
    const physical = (a: number) => {
      const r = translatePageAddress(table, 4, 8, a);
      return r.ok ? r.physical : -1;
    };
    expect(physical(0)).toBe(20);
    expect(physical(3)).toBe(23);
    expect(physical(4)).toBe(24);
    expect(physical(13)).toBe(9);
    expect(translatePageAddress(table, 4, 8, 13)).toMatchObject({
      logicalBinary: { high: '011', offset: '01' },
      physicalBinary: { high: '010', offset: '01' },
    });
  });

  it('uses enough bits for any frame count, even one that is not a power of 2', () => {
    const r = translatePageAddress({ pid: 1, size: 8, frames: [4, 0] }, 4, 5, 2);
    expect(r).toMatchObject({ ok: true, physical: 18, physicalBinary: { high: '100', offset: '10' } });
  });
});

describe('paging: input validation', () => {
  const bad: [string, PagingConfig, PagingOperation[]][] = [
    ['a page size that is not a power of 2', { memorySize: 32, pageSize: 3 }, []],
    ['a page size of 1', { memorySize: 32, pageSize: 1 }, []],
    ['a memory size that is not a power of 2', { memorySize: 48, pageSize: 4 }, []],
    ['memory with a single frame', { memorySize: 4, pageSize: 4 }, []],
    ['memory smaller than a page', { memorySize: 2, pageSize: 4 }, []],
    ['OS frames filling all memory', { memorySize: 32, pageSize: 4, osFrames: 8 }, []],
    ['negative OS frames', { memorySize: 32, pageSize: 4, osFrames: -1 }, []],
    ['a fractional seed', { memorySize: 32, pageSize: 4, placement: { kind: 'random', seed: 1.5 } }, []],
    ['a zero-size process', small, [alloc(1, 0)]],
    ['a negative address', small, [alloc(1, 4), tr(1, -1)]],
    ['a fractional address', small, [alloc(1, 4), tr(1, 1.5)]],
    ['a non-integer PID', small, [alloc(0.5, 4)]],
  ];
  it.each(bad)('rejects %s', (_name, config, ops) => {
    expect(() => simulatePaging(config, ops)).toThrow(MemoryInputError);
  });
});
