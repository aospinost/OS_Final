import { describe, expect, it } from 'vitest';
import { simulateContiguous } from '../../core/memory/contiguous';
import { simulatePaging } from '../../core/memory/paging';
import { simulateSegmentation } from '../../core/memory/segmentation';
import { FIT_STRATEGIES } from '../../core/memory/types';
import { CONTIGUOUS_KINDS, CONTIGUOUS_PRESETS, contiguousOutcome, parseContiguousRows } from './contiguousModel';
import { newRow, nextPid, parseSegmentList, parseWhole, type OpRow } from './opRows';
import {
  normalizePagingSettings,
  PAGING_PRESETS,
  pageSizeOptions,
  parsePagingRows,
  toPagingConfig,
} from './pagingModel';
import { parseSegmentationRows, SEGMENTATION_PRESETS } from './segmentationModel';

const row = (kind: string, pid: string, x = '', y = ''): OpRow => ({ kind, pid, x, y });

describe('opRows', () => {
  it('parses whole numbers only', () => {
    expect(parseWhole(' 12 ', 0)).toBe(12);
    expect(parseWhole('0', 1)).toBeNull();
    expect(parseWhole('1.5', 0)).toBeNull();
    expect(parseWhole('-3', 0)).toBeNull();
    expect(parseWhole('', 0)).toBeNull();
  });

  it('parses segment lists in both notations', () => {
    expect(parseSegmentList('code 200, data:100; stack=50').segments).toEqual([
      { name: 'code', size: 200 },
      { name: 'data', size: 100 },
      { name: 'stack', size: 50 },
    ]);
    expect(parseSegmentList('').error).toMatch(/at least one/);
    expect(parseSegmentList('code').error).toMatch(/name size/);
    expect(parseSegmentList('code 0').error).toMatch(/at least 1 byte/);
    expect(parseSegmentList('a 1, a 2').error).toMatch(/used twice/);
  });

  it('suggests the next PID and reuses the last one for free', () => {
    const rows = [row('allocate', '1', '10'), row('allocate', '4', '10')];
    expect(nextPid(rows)).toBe(5);
    expect(newRow(CONTIGUOUS_KINDS[0], rows).pid).toBe('5');
    expect(newRow(CONTIGUOUS_KINDS[1], rows).pid).toBe('4');
    expect(newRow(CONTIGUOUS_KINDS[2], rows).pid).toBe('');
  });
});

describe('contiguous model', () => {
  it('turns rows into operations and reports errors per step', () => {
    const ok = parseContiguousRows([row('allocate', '1', '100'), row('free', '1'), row('compact', '')]);
    expect(ok.errors).toEqual([]);
    expect(ok.operations).toEqual([{ kind: 'allocate', pid: 1, size: 100 }, { kind: 'free', pid: 1 }, { kind: 'compact' }]);

    const bad = parseContiguousRows([row('allocate', '1', '0'), row('free', 'x'), row('nope', '1')]);
    expect(bad.operations).toEqual([]);
    expect(bad.errors).toEqual([
      "Step 1: P1's size must be a whole number ≥ 1 KB.",
      'Step 2: the process number must be a whole number from 1 to 99.',
      'Step 3: unknown operation "nope".',
    ]);
  });

  it('every preset runs under all three strategies', () => {
    for (const p of CONTIGUOUS_PRESETS) {
      const { operations, errors } = parseContiguousRows(p.rows);
      expect(errors).toEqual([]);
      for (const strategy of FIT_STRATEGIES) {
        expect(() => simulateContiguous({ ...p.settings, strategy }, operations)).not.toThrow();
      }
    }
  });

  it('"Best Fit fails" preset: only Best Fit fails the last request', () => {
    const p = CONTIGUOUS_PRESETS.find((x) => x.id === 'best-fit-fails')!;
    const ops = parseContiguousRows(p.rows).operations;
    const last = (strategy: (typeof FIT_STRATEGIES)[number]) => {
      const steps = simulateContiguous({ ...p.settings, strategy }, ops).steps;
      return contiguousOutcome(steps[steps.length - 1]);
    };
    expect(last('first-fit')).toBe('ok');
    expect(last('best-fit')).toBe('fail');
    expect(last('worst-fit')).toBe('fail');
  });

  it('textbook preset: only Best Fit places all four requests', () => {
    const p = CONTIGUOUS_PRESETS.find((x) => x.id === 'textbook')!;
    const ops = parseContiguousRows(p.rows).operations;
    const failures = FIT_STRATEGIES.map((strategy) => {
      const steps = simulateContiguous({ ...p.settings, strategy }, ops).steps;
      return steps[steps.length - 1].metrics.failures;
    });
    expect(failures).toEqual([1, 0, 1]);
  });
});

describe('paging model', () => {
  it('offers page sizes that give 2 to 64 frames', () => {
    expect(pageSizeOptions(64)).toEqual([2, 4, 8, 16, 32]);
    expect(pageSizeOptions(1024)).toEqual([16, 32, 64, 128, 256, 512]);
  });

  it('normalizes settings after a memory change', () => {
    const s = normalizePagingSettings({ memorySize: 64, pageSize: 256, osFrames: 9, random: false, seed: 1 });
    expect(s.pageSize).toBe(32);
    expect(s.osFrames).toBe(1);
  });

  it('parses translate rows and rejects bad addresses', () => {
    expect(parsePagingRows([row('translate', '2', '37')]).operations).toEqual([{ kind: 'translate', pid: 2, address: 37 }]);
    expect(parsePagingRows([row('translate', '2', '-1')]).errors[0]).toMatch(/address/);
    expect(parsePagingRows([row('allocate', '2', '')]).errors[0]).toMatch(/size/);
  });

  it('every preset runs', () => {
    for (const p of PAGING_PRESETS) {
      const { operations, errors } = parsePagingRows(p.rows);
      expect(errors).toEqual([]);
      expect(() => simulatePaging(toPagingConfig(p.settings), operations)).not.toThrow();
    }
  });
});

describe('segmentation model', () => {
  it('parses allocate and translate rows', () => {
    const r = parseSegmentationRows([row('allocate', '1', 'code 10, data 5'), row('translate', '1', '1', '4')]);
    expect(r.errors).toEqual([]);
    expect(r.operations).toEqual([
      { kind: 'allocate', pid: 1, segments: [{ name: 'code', size: 10 }, { name: 'data', size: 5 }] },
      { kind: 'translate', pid: 1, segment: 1, offset: 4 },
    ]);
    expect(parseSegmentationRows([row('translate', '1', 'a', '4')]).errors[0]).toMatch(/segment number/);
    expect(parseSegmentationRows([row('translate', '1', '0', '')]).errors[0]).toMatch(/offset/);
    expect(parseSegmentationRows([row('allocate', '1', 'code')]).errors[0]).toMatch(/^Step 1: P1: /);
  });

  it('every preset runs, and the segfault preset faults', () => {
    for (const p of SEGMENTATION_PRESETS) {
      const { operations, errors } = parseSegmentationRows(p.rows);
      expect(errors).toEqual([]);
      const steps = simulateSegmentation(p.settings, operations).steps;
      if (p.id === 'segfault') {
        expect(steps.some((s) => s.events.some((e) => e.type === 'segmentation.fault'))).toBe(true);
      }
    }
  });
});
