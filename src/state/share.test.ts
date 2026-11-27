import { describe, expect, it } from 'vitest';
import { computeMetrics } from '../core/scheduling/metrics';
import { simulate } from '../core/scheduling/simulate';
import { simulateContiguous } from '../core/memory/contiguous';
import { simulatePaging } from '../core/memory/paging';
import { simulateSegmentation } from '../core/memory/segmentation';
import { CONTIGUOUS_PRESETS, parseContiguousRows } from '../screens/memory/contiguousModel';
import { PAGING_PRESETS, parsePagingRows, toPagingConfig } from '../screens/memory/pagingModel';
import { parseSegmentationRows, SEGMENTATION_PRESETS } from '../screens/memory/segmentationModel';
import { DEFAULT_SETTINGS, parseRows, PRESETS, presetRows, presetSettings, toSimulationConfig } from '../screens/scheduling/labModel';
import { DEMOS } from './demos';
import { decodeOps, encodeOps, memoryHref, readMemoryShare } from './memoryShare';
import { buildHash, esc, readQuery, unesc } from './query';
import { parseHash } from './route';
import {
  decodeSettings,
  decodeWorkload,
  encodeSettings,
  encodeWorkload,
  readSchedulingShare,
  schedulingHref,
} from './schedulingShare';

describe('query helpers', () => {
  it('escapes everything but letters and digits, and round-trips', () => {
    expect(esc('abc123')).toBe('abc123');
    expect(esc('a.b_c-d e')).toBe('a%2Eb%5Fc%2Dd%20e');
    for (const v of ['1.5', 'code 200, data 100', '&=?#', 'ü']) expect(unesc(esc(v))).toBe(v);
    expect(unesc('%E0%A4%A')).toBe('%E0%A4%A');
  });

  it('reads and builds hash queries', () => {
    const q = readQuery('#/memory?tab=paging&t=3&tech&x=');
    expect([...q]).toEqual([
      ['tab', 'paging'],
      ['t', '3'],
      ['tech', ''],
      ['x', ''],
    ]);
    expect(buildHash('memory', [['tab', 'paging'], ['skip', null], ['tech', '']])).toBe('#/memory?tab=paging&tech');
    expect(buildHash('scheduling', [])).toBe('#/scheduling');
    expect(readQuery('#/scheduling').size).toBe(0);
  });
});

describe('scheduling share state', () => {
  it('round-trips every algorithm setting', () => {
    const cases = [
      { ...DEFAULT_SETTINGS, algorithm: 'fcfs' as const },
      { ...DEFAULT_SETTINGS, algorithm: 'rr' as const, quantum: 3, contextSwitch: 1 },
      { ...DEFAULT_SETTINGS, algorithm: 'priority-p' as const, agingEnabled: true, agingInterval: 4 },
      {
        ...DEFAULT_SETTINGS,
        algorithm: 'mfq' as const,
        mfqLevels: [{ quantum: 1 }, { quantum: 3 }, { quantum: 6 }, { quantum: 9 }],
        boostEnabled: true,
        boostInterval: 15,
      },
    ];
    for (const s of cases) expect(decodeSettings(encodeSettings(s))).toEqual(s);
    expect(encodeSettings(cases[1])).toBe('rr.q3.cs1');
  });

  it('ignores bad setting parts and rejects unknown algorithms', () => {
    expect(decodeSettings('nope')).toBeNull();
    const s = decodeSettings('rr.q99.cs7.zzz')!;
    expect(s.quantum).toBe(DEFAULT_SETTINGS.quantum);
    expect(s.contextSwitch).toBe(0);
    expect(decodeSettings('mfq.lvf-2')!.mfqLevels).toEqual(DEFAULT_SETTINGS.mfqLevels);
  });

  it('round-trips the workload, keeping invalid cells as text', () => {
    const rows = [
      { arrival: '0', burst: '24', priority: '1' },
      { arrival: '2', burst: '3', priority: '4' },
      { arrival: '1.5', burst: '', priority: '1' },
    ];
    expect(encodeWorkload(rows)).toBe('0.24_2.3.4_1%2E5.');
    expect(decodeWorkload(encodeWorkload(rows))).toEqual(rows);
    expect(decodeWorkload('')).toBeNull();
  });

  it('round-trips a full lab state through the URL', () => {
    const share = {
      rows: presetRows(PRESETS[0]),
      a: presetSettings(PRESETS[0]),
      b: { ...DEFAULT_SETTINGS, algorithm: 'rr' as const, quantum: 4 },
      tick: 7,
      presetId: 'convoy',
      technical: true,
    };
    const href = schedulingHref(share, true);
    expect(parseHash(href)).toBe('scheduling');
    expect(href).toBe('#/scheduling?preset=convoy&w=0.24_0.3_0.3&a=fcfs&b=rr.q4&t=7&tech&present');
    expect(readSchedulingShare(readQuery(href))).toEqual(share);
  });

  it('drops unknown presets and bad ticks', () => {
    const r = readSchedulingShare(readQuery('#/scheduling?preset=nope&t=-1&b=zzz'));
    expect(r.presetId).toBeUndefined();
    expect(r.tick).toBeUndefined();
    expect(r.b).toBeNull();
  });
});

describe('memory share state', () => {
  it('round-trips operations of every kind', () => {
    const rows = [
      { kind: 'allocate', pid: '1', x: '120', y: '' },
      { kind: 'allocate', pid: '2', x: 'code 200, data_seg 100', y: '' },
      { kind: 'allocate', pid: '3', x: 'not a list', y: '' },
      { kind: 'free', pid: '1', x: '', y: '' },
      { kind: 'compact', pid: '', x: '', y: '' },
      { kind: 'translate', pid: '2', x: '1', y: '80' },
      { kind: 'translate', pid: '2', x: '37', y: '' },
    ];
    const text = encodeOps(rows);
    expect(text).toBe('a1.120_a2.code.200.data%5Fseg.100_a3.not%20a%20list_f1_c_r2.1.80_r2.37');
    expect(decodeOps(text)).toEqual(rows);
    expect(decodeOps('')).toBeNull();
    expect(decodeOps('z1')).toBeNull();
  });

  it('round-trips each tab and validates settings', () => {
    const c = CONTIGUOUS_PRESETS[1];
    const href = memoryHref({ tab: 'contiguous', rows: c.rows, settings: c.settings, presetId: c.id, tick: 7, focus: 'best-fit' }, true);
    const r = readMemoryShare(readQuery(href));
    expect(r).toEqual({ tab: 'contiguous', technical: true, rows: c.rows, presetId: c.id, tick: 7, focus: 'best-fit', contiguous: c.settings });

    const p = PAGING_PRESETS[1];
    const rp = readMemoryShare(readQuery(memoryHref({ tab: 'paging', rows: p.rows, settings: p.settings, presetId: p.id, tick: 2 })));
    expect(rp.paging).toEqual(p.settings);
    expect(rp.rows).toEqual(p.rows);

    const s = SEGMENTATION_PRESETS[0];
    const rs = readMemoryShare(readQuery(memoryHref({ tab: 'segmentation', rows: s.rows, settings: s.settings, presetId: s.id, tick: 5 })));
    expect(rs.segmentation).toEqual(s.settings);
    expect(rs.rows).toEqual(s.rows);

    expect(readMemoryShare(readQuery('#/memory?tab=paging&m=100')).paging).toBeUndefined();
    expect(readMemoryShare(readQuery('#/memory?tab=paging&m=64&ps=1024&osf=99')).paging).toMatchObject({ pageSize: 32, osFrames: 1 });
    expect(readMemoryShare(readQuery('#/memory?tab=bogus')).tab).toBe('contiguous');
  });
});

describe('demo scenarios', () => {
  it('every demo link opens a valid, error-free scenario', () => {
    for (const d of DEMOS) {
      const q = readQuery(d.href);
      if (parseHash(d.href) === 'scheduling') {
        const s = readSchedulingShare(q);
        for (const settings of [s.a!, ...(s.b ? [s.b] : [])]) {
          const { processes, errors } = parseRows(s.rows!, true);
          expect(errors, d.id).toEqual([]);
          expect(() => simulate(processes, toSimulationConfig(settings))).not.toThrow();
        }
      } else {
        const m = readMemoryShare(q);
        expect(m.rows, d.id).toBeDefined();
        if (m.tab === 'contiguous') {
          const ops = parseContiguousRows(m.rows!);
          expect(ops.errors).toEqual([]);
          const steps = simulateContiguous({ ...m.contiguous!, strategy: m.focus ?? 'first-fit' }, ops.operations).steps;
          expect(steps[m.tick!].events.some((e) => e.type === 'contiguous.allocateFailed')).toBe(true);
        } else if (m.tab === 'paging') {
          const ops = parsePagingRows(m.rows!);
          const steps = simulatePaging(toPagingConfig(m.paging!), ops.operations).steps;
          expect(steps[m.tick!].events.some((e) => e.type === 'paging.translate')).toBe(true);
        } else {
          const ops = parseSegmentationRows(m.rows!);
          const steps = simulateSegmentation(m.segmentation!, ops.operations).steps;
          expect(steps[m.tick!].events.some((e) => e.type === 'segmentation.fault')).toBe(true);
        }
      }
    }
  });

  it('SJF vs RR demo: SJF waits less, RR responds sooner', () => {
    const s = readSchedulingShare(readQuery(DEMOS.find((d) => d.id === 'sjf-vs-rr')!.href));
    const { processes } = parseRows(s.rows!, false);
    const sjf = computeMetrics(simulate(processes, toSimulationConfig(s.a!))).averages!;
    const rr = computeMetrics(simulate(processes, toSimulationConfig(s.b!))).averages!;
    expect(sjf.waiting).toBeLessThan(rr.waiting);
    expect(rr.response).toBeLessThan(sjf.response);
  });

  it('starvation demo: aging finishes P1 earlier', () => {
    const s = readSchedulingShare(readQuery(DEMOS.find((d) => d.id === 'starvation')!.href));
    const { processes } = parseRows(s.rows!, true);
    const done = (cfg: typeof s.a) =>
      computeMetrics(simulate(processes, toSimulationConfig(cfg!))).processes.find((p) => p.pid === 1)!.completion!;
    expect(done(s.b!)).toBeLessThan(done(s.a!));
  });
});
