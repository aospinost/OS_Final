import { describe, expect, it } from 'vitest';
import { computeMetrics } from '../../core/scheduling/metrics';
import { simulate } from '../../core/scheduling/simulate';
import {
  ALGORITHMS,
  DEFAULT_SETTINGS,
  defaultMfqLevels,
  parseRows,
  PRESETS,
  presetRows,
  presetSettings,
  settingsLabel as label,
  toAlgorithmConfig,
  usesPriority,
} from './labModel';

describe('presets', () => {
  it.each(PRESETS.map((p) => [p.name, p] as const))('%s runs to completion', (_name, preset) => {
    const settings = presetSettings(preset);
    const { processes, errors } = parseRows(presetRows(preset), usesPriority(settings.algorithm));
    expect(errors).toEqual([]);
    const tl = simulate(processes, { algorithm: toAlgorithmConfig(settings), contextSwitch: settings.contextSwitch });
    expect(tl.truncated).toBe(false);
    if (preset.expectedAvgWaiting !== undefined) {
      expect(computeMetrics(tl).averages!.waiting).toBeCloseTo(preset.expectedAvgWaiting, 10);
    }
  });

  it('includes every golden-test workload', () => {
    const golden = PRESETS.filter((p) => p.expectedAvgWaiting !== undefined).map((p) => p.settings.algorithm);
    expect(golden).toEqual(['fcfs', 'sjf-np', 'srtf', 'rr', 'priority-np']);
  });

  it('starvation preset: aging lets P1 finish earlier', () => {
    const preset = PRESETS.find((p) => p.id === 'starvation')!;
    const { processes } = parseRows(presetRows(preset), true);
    const completion = (agingEnabled: boolean) => {
      const tl = simulate(processes, { algorithm: toAlgorithmConfig({ ...presetSettings(preset), agingEnabled }) });
      return computeMetrics(tl).processes[0].completion!;
    };
    expect(completion(false)).toBe(19);
    expect(completion(true)).toBeLessThan(19);
  });
});

describe('parseRows', () => {
  it('numbers processes P1, P2, … and drops an empty priority', () => {
    const { processes, errors } = parseRows(
      [
        { arrival: '0', burst: '5', priority: '' },
        { arrival: ' 2 ', burst: '3', priority: '1' },
      ],
      false,
    );
    expect(errors).toEqual([]);
    expect(processes).toEqual([
      { pid: 1, arrival: 0, burst: 5 },
      { pid: 2, arrival: 2, burst: 3, priority: 1 },
    ]);
  });

  it('reports every invalid cell in plain English', () => {
    const { processes, errors } = parseRows(
      [
        { arrival: '-1', burst: '0', priority: 'x' },
        { arrival: '1', burst: '2', priority: '' },
      ],
      true,
    );
    expect(processes).toEqual([{ pid: 2, arrival: 1, burst: 2 }]);
    expect(errors).toEqual([
      'P1: arrival must be a whole number from 0 to 99.',
      'P1: burst must be a whole number from 1 to 99.',
      'P1: priority must be a whole number from 0 to 99.',
      'P2: the Priority algorithms need a priority.',
    ]);
  });
});

describe('toAlgorithmConfig', () => {
  it('only includes the settings the algorithm uses', () => {
    const s = { ...DEFAULT_SETTINGS, agingEnabled: true, boostEnabled: true };
    expect(toAlgorithmConfig({ ...s, algorithm: 'fcfs' })).toEqual({ kind: 'fcfs' });
    expect(toAlgorithmConfig({ ...s, algorithm: 'rr', quantum: 3 })).toEqual({ kind: 'rr', quantum: 3 });
    expect(toAlgorithmConfig({ ...s, algorithm: 'priority-p' })).toEqual({ kind: 'priority-p', aging: { interval: 3 } });
    expect(toAlgorithmConfig({ ...s, algorithm: 'priority-np', agingEnabled: false })).toEqual({ kind: 'priority-np' });
    expect(toAlgorithmConfig({ ...s, algorithm: 'mfq' })).toEqual({
      kind: 'mfq',
      levels: DEFAULT_SETTINGS.mfqLevels,
      boostInterval: 20,
    });
    expect(toAlgorithmConfig({ ...s, algorithm: 'mfq', boostEnabled: false })).toEqual({
      kind: 'mfq',
      levels: DEFAULT_SETTINGS.mfqLevels,
    });
  });

  it('has a description for every algorithm', () => {
    expect(ALGORITHMS.map((a) => a.kind)).toEqual(['fcfs', 'sjf-np', 'srtf', 'rr', 'priority-np', 'priority-p', 'mfq']);
  });

  it('builds default MFQ levels with an FCFS bottom level', () => {
    expect(defaultMfqLevels(3)).toEqual([{ quantum: 2 }, { quantum: 4 }, { quantum: null }]);
    expect(defaultMfqLevels(1)).toEqual([{ quantum: null }]);
  });
});

describe('settingsLabel', () => {
  it('names the algorithm with the settings that matter', () => {
    expect(label({ ...DEFAULT_SETTINGS, algorithm: 'fcfs' })).toBe('FCFS');
    expect(label({ ...DEFAULT_SETTINGS, algorithm: 'rr', quantum: 4 })).toBe('RR (q = 4)');
    expect(label({ ...DEFAULT_SETTINGS, algorithm: 'priority-p', agingEnabled: true, agingInterval: 2 })).toBe(
      'Priority P (aging every 2)',
    );
    expect(label({ ...DEFAULT_SETTINGS, algorithm: 'mfq', boostEnabled: true, boostInterval: 9, contextSwitch: 1 })).toBe(
      'MFQ (q2 / q4 / FCFS, boost every 9, CS 1)',
    );
  });
});
