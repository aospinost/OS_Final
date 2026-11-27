import { describe, expect, it } from 'vitest';
import { simulate } from './simulate';
import { computeMetrics } from './metrics';
import { p } from './testUtils';

describe('computeMetrics', () => {
  // FCFS: P1 0-24, P2 24-27, P3 27-30
  const tl = simulate([p(1, 0, 24), p(2, 0, 3), p(3, 0, 3)], { algorithm: { kind: 'fcfs' } });

  it('computes per-process completion, turnaround, waiting and response', () => {
    const m = computeMetrics(tl);
    expect(m.processes).toEqual([
      { pid: 1, arrival: 0, burst: 24, completion: 24, turnaround: 24, waiting: 0, response: 0 },
      { pid: 2, arrival: 0, burst: 3, completion: 27, turnaround: 27, waiting: 24, response: 24 },
      { pid: 3, arrival: 0, burst: 3, completion: 30, turnaround: 30, waiting: 27, response: 27 },
    ]);
    expect(m.averages).toEqual({ turnaround: 27, waiting: 17, response: 17 });
    expect(m.completed).toBe(3);
    expect(m.elapsed).toBe(30);
    expect(m.cpuUtilization).toBe(1);
    expect(m.contextSwitches).toBe(2);
    expect(m.throughput).toBeCloseTo(3 / 30, 10);
  });

  it('averages only over processes completed by the given tick', () => {
    const m = computeMetrics(tl, 25);
    expect(m.completed).toBe(1);
    expect(m.processes[1]).toEqual({
      pid: 2,
      arrival: 0,
      burst: 3,
      completion: null,
      turnaround: null,
      waiting: null,
      response: 24,
    });
    expect(m.processes[2].response).toBeNull();
    expect(m.averages).toEqual({ turnaround: 24, waiting: 0, response: 0 });
    expect(m.elapsed).toBe(25);
    expect(m.contextSwitches).toBe(1);
  });

  it('returns null averages and zero utilization at tick 0', () => {
    const m = computeMetrics(tl, 0);
    expect(m.averages).toBeNull();
    expect(m.cpuUtilization).toBe(0);
    expect(m.throughput).toBe(0);
  });

  it('clamps ticks outside the timeline', () => {
    expect(computeMetrics(tl, 999)).toEqual(computeMetrics(tl));
    expect(computeMetrics(tl, -5)).toEqual(computeMetrics(tl, 0));
  });

  it('measures response from arrival to first execution', () => {
    // SRTF golden: P3 arrives at 2 and first runs at 17.
    const srtf = simulate([p(1, 0, 8), p(2, 1, 4), p(3, 2, 9), p(4, 3, 5)], { algorithm: { kind: 'srtf' } });
    const m = computeMetrics(srtf);
    expect(m.processes.map((x) => x.response)).toEqual([0, 0, 15, 2]);
  });
});
