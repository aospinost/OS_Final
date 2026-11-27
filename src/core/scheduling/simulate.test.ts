import { describe, expect, it } from 'vitest';
import { simulate, SimulationInputError } from './simulate';
import { computeMetrics } from './metrics';
import { ganttString, p } from './testUtils';
import type { NarratorEventType, ProcessSpec, SimulationConfig, Timeline } from './types';

function run(processes: ProcessSpec[], algorithm: SimulationConfig['algorithm'], extra: Partial<SimulationConfig> = {}): Timeline {
  return simulate(processes, { algorithm, ...extra });
}

function avgWaiting(tl: Timeline): number {
  const m = computeMetrics(tl);
  if (m.averages === null) throw new Error('no completed processes');
  return m.averages.waiting;
}

function completionOf(tl: Timeline, pid: number): number | null {
  return computeMetrics(tl).processes.find((x) => x.pid === pid)?.completion ?? null;
}

function eventTypesAt(tl: Timeline, tick: number): NarratorEventType[] {
  return tl.snapshots[tick].events.map((e) => e.type);
}

/* ------------------------------------------------------------------------- */
/* Golden tests — Silberschatz examples (CLAUDE.md §4.3)                       */
/* ------------------------------------------------------------------------- */

describe('golden tests (Silberschatz)', () => {
  it('FCFS: P1:0,24 · P2:0,3 · P3:0,3 → avg waiting 17', () => {
    const tl = run([p(1, 0, 24), p(2, 0, 3), p(3, 0, 3)], { kind: 'fcfs' });
    expect(ganttString(tl)).toBe('P1[0-24] P2[24-27] P3[27-30]');
    expect(avgWaiting(tl)).toBe(17);
  });

  it('SJF-NP: P1:0,6 · P2:0,8 · P3:0,7 · P4:0,3 → avg waiting 7', () => {
    const tl = run([p(1, 0, 6), p(2, 0, 8), p(3, 0, 7), p(4, 0, 3)], { kind: 'sjf-np' });
    expect(ganttString(tl)).toBe('P4[0-3] P1[3-9] P3[9-16] P2[16-24]');
    expect(avgWaiting(tl)).toBe(7);
  });

  it('SRTF: P1:0,8 · P2:1,4 · P3:2,9 · P4:3,5 → avg waiting 6.5', () => {
    const tl = run([p(1, 0, 8), p(2, 1, 4), p(3, 2, 9), p(4, 3, 5)], { kind: 'srtf' });
    expect(ganttString(tl)).toBe('P1[0-1] P2[1-5] P4[5-10] P1[10-17] P3[17-26]');
    expect(avgWaiting(tl)).toBe(6.5);
    expect(eventTypesAt(tl, 1)).toContain('srtf.preempt');
  });

  it('RR q=4: P1:0,24 · P2:0,3 · P3:0,3 → avg waiting 17/3', () => {
    const tl = run([p(1, 0, 24), p(2, 0, 3), p(3, 0, 3)], { kind: 'rr', quantum: 4 });
    expect(ganttString(tl)).toBe('P1[0-4] P2[4-7] P3[7-10] P1[10-30]');
    expect(avgWaiting(tl)).toBeCloseTo(17 / 3, 10);
  });

  it('Priority NP: P1:0,10,3 · P2:0,1,1 · P3:0,2,4 · P4:0,1,5 · P5:0,5,2 → avg waiting 8.2', () => {
    const tl = run([p(1, 0, 10, 3), p(2, 0, 1, 1), p(3, 0, 2, 4), p(4, 0, 1, 5), p(5, 0, 5, 2)], {
      kind: 'priority-np',
    });
    expect(ganttString(tl)).toBe('P2[0-1] P5[1-6] P1[6-16] P3[16-18] P4[18-19]');
    expect(avgWaiting(tl)).toBeCloseTo(8.2, 10);
  });
});

/* ------------------------------------------------------------------------- */
/* Hand-verified edge cases                                                   */
/* ------------------------------------------------------------------------- */

describe('preemptive Priority', () => {
  // P1:0,5,3 · P2:1,3,1 · P3:2,2,1 · P4:3,1,3
  // t=1 P2 (1) strictly beats P1 (3) → preempt. t=2 P3 (1) ties P2 (1) → no preemption.
  // t=4 P3 (1) runs. t=6 P1 vs P4 both priority 3 → earlier arrival (P1) wins.
  const procs = [p(1, 0, 5, 3), p(2, 1, 3, 1), p(3, 2, 2, 1), p(4, 3, 1, 3)];

  it('preempts only for a strictly better priority, ties broken by arrival', () => {
    const tl = run(procs, { kind: 'priority-p' });
    expect(ganttString(tl)).toBe('P1[0-1] P2[1-4] P3[4-6] P1[6-10] P4[10-11]');
    expect(eventTypesAt(tl, 1)).toContain('priority.preempt');
    expect(eventTypesAt(tl, 2)).toContain('priority.keep');
    const m = computeMetrics(tl);
    expect(m.processes.map((x) => x.waiting)).toEqual([5, 0, 2, 7]);
    expect(m.averages?.waiting).toBe(3.5);
    expect(m.contextSwitches).toBe(4);
  });

  it('the preempted process goes back to the ready queue', () => {
    const tl = run(procs, { kind: 'priority-p' });
    expect(tl.snapshots[1].queues[0].pids).toEqual([1]);
    expect(tl.snapshots[1].processes.find((x) => x.pid === 1)?.state).toBe('ready');
  });
});

describe('Priority with aging', () => {
  // P1:0,4,1 · P2:0,2,5 · P3:1,4,4, aging interval 2.
  // Without aging: P1, then P3 (4) before P2 (5).
  // With aging: P2 5→4 at t=2, 4→3 at t=4; P3 4→3 at t=3. At t=4 both are 3 → P2 (earlier arrival).
  const procs = [p(1, 0, 4, 1), p(2, 0, 2, 5), p(3, 1, 4, 4)];

  it('without aging the low-priority process waits', () => {
    const tl = run(procs, { kind: 'priority-np' });
    expect(ganttString(tl)).toBe('P1[0-4] P3[4-8] P2[8-10]');
  });

  it('with aging a waiting process climbs and gets the CPU earlier', () => {
    const tl = run(procs, { kind: 'priority-np', aging: { interval: 2 } });
    expect(ganttString(tl)).toBe('P1[0-4] P2[4-6] P3[6-10]');
    expect(eventTypesAt(tl, 2)).toContain('priority.aged');
    expect(tl.snapshots[4].processes.find((x) => x.pid === 2)?.effectivePriority).toBe(3);
    expect(tl.snapshots[4].processes.find((x) => x.pid === 2)?.priority).toBe(5);
  });

  it('aging can trigger a preemption in preemptive mode', () => {
    // P1:0,6,3 runs; P2:1,2,4 arrives worse. Aging interval 1: P2 4→3 at t=2 (tie, no preempt), 3→2 at t=3 → preempt.
    const tl = run([p(1, 0, 6, 3), p(2, 1, 2, 4)], { kind: 'priority-p', aging: { interval: 1 } });
    expect(ganttString(tl)).toBe('P1[0-3] P2[3-5] P1[5-8]');
  });
});

describe('MFQ', () => {
  it('demotes a process that uses its full quantum, and a higher-level arrival preempts it', () => {
    // P1:0,10 · P2:5,3, default levels Q0 q=2, Q1 q=4, Q2 FCFS.
    // P1 Q0 0-2 → demoted to Q1. Runs 2-5, P2 arrives at Q0 at 5 → P1 preempted (stays in Q1, tail).
    // P2 Q0 5-7 → demoted to Q1 (1 left). Q1 = [P1, P2]. P1 7-11 (full q=4) → demoted to Q2.
    // P2 Q1 11-12 done. P1 Q2 12-13 done.
    const tl = run([p(1, 0, 10), p(2, 5, 3)], { kind: 'mfq' });
    expect(ganttString(tl)).toBe('P1[0-5] P2[5-7] P1[7-11] P2[11-12] P1[12-13]');
    expect(eventTypesAt(tl, 2)).toContain('mfq.demote');
    expect(eventTypesAt(tl, 5)).toContain('mfq.preempt');
    expect(tl.snapshots[5].queues.map((q) => q.pids)).toEqual([[], [1], []]);
    expect(tl.snapshots[11].processes.find((x) => x.pid === 1)?.level).toBe(2);
    const m = computeMetrics(tl);
    expect(m.processes.map((x) => x.completion)).toEqual([13, 12]);
    expect(m.contextSwitches).toBe(4);
  });

  it('periodic boost moves everyone back to Q0 with a fresh quantum', () => {
    const tl = run([p(1, 0, 10)], { kind: 'mfq', boostInterval: 5 });
    expect(tl.snapshots[4].processes[0].level).toBe(1);
    expect(eventTypesAt(tl, 5)).toContain('mfq.boost');
    expect(tl.snapshots[5].processes[0].level).toBe(0);
    expect(tl.snapshots[7].processes[0].level).toBe(1);
    expect(completionOf(tl, 1)).toBe(10);
  });

  it('a lone process keeps running across demotions without context switches', () => {
    const tl = run([p(1, 0, 9)], { kind: 'mfq' });
    expect(ganttString(tl)).toBe('P1[0-9]');
    expect(tl.snapshots[8].processes[0].level).toBe(2);
    expect(computeMetrics(tl).contextSwitches).toBe(0);
  });

  it('supports custom levels; a bottom RR level keeps the process at the bottom', () => {
    const tl = run([p(1, 0, 3), p(2, 0, 3)], { kind: 'mfq', levels: [{ quantum: 1 }, { quantum: 1 }] });
    expect(ganttString(tl)).toBe('P1[0-1] P2[1-2] P1[2-3] P2[3-4] P1[4-5] P2[5-6]');
    expect(eventTypesAt(tl, 4)).toContain('mfq.quantumExpiredAtBottom');
  });

  it('a lone process at a bottom RR level keeps the CPU with a fresh quantum', () => {
    const tl = run([p(1, 0, 3)], { kind: 'mfq', levels: [{ quantum: 1 }, { quantum: 1 }] });
    expect(ganttString(tl)).toBe('P1[0-3]');
    expect(tl.snapshots.flatMap((s) => s.events.map((e) => e.type))).not.toContain('mfq.quantumExpiredAtBottom');
    expect(computeMetrics(tl).contextSwitches).toBe(0);
  });

  it('boost leaves a running Level-0 process alone and lifts the others', () => {
    // P1 demoted to Q1 at 2, preempted by P2 (Q0) at 3. Boost at 4 lifts only P1.
    const tl = run([p(1, 0, 6), p(2, 3, 2)], { kind: 'mfq', boostInterval: 4 });
    expect(tl.snapshots[4].events).toContainEqual({ type: 'mfq.boost', params: { pids: [1] } });
    expect(tl.snapshots[4].queues[0].pids).toEqual([1]);
    expect(tl.snapshots[4].cpu).toEqual({ kind: 'run', pid: 2 });
    expect(ganttString(tl)).toBe('P1[0-3] P2[3-5] P1[5-8]');
  });
});

describe('Round Robin', () => {
  it('a new arrival enters the ready queue before the process whose quantum just expired', () => {
    // q=2. P1:0,4 · P2:1,3 · P3:2,2. At t=2: P3 arrives AND P1 expires → queue [P2, P3, P1].
    const tl = run([p(1, 0, 4), p(2, 1, 3), p(3, 2, 2)], { kind: 'rr', quantum: 2 });
    expect(tl.snapshots[2].queues[0].pids).toEqual([3, 1]); // P2 was dispatched from the head
    expect(ganttString(tl)).toBe('P1[0-2] P2[2-4] P3[4-6] P1[6-8] P2[8-9]');
    const types = eventTypesAt(tl, 2);
    expect(types.indexOf('process.arrive')).toBeLessThan(types.indexOf('rr.quantumExpired'));
  });

  it('renews the quantum when the ready queue is empty', () => {
    const tl = run([p(1, 0, 5)], { kind: 'rr', quantum: 2 });
    expect(ganttString(tl)).toBe('P1[0-5]');
    expect(eventTypesAt(tl, 2)).toContain('rr.quantumRenewed');
    expect(computeMetrics(tl).contextSwitches).toBe(0);
  });

  it('reports how much of the quantum is used, and resets it on renewal', () => {
    const tl = run([p(1, 0, 5)], { kind: 'rr', quantum: 2 });
    expect(tl.snapshots.map((s) => s.sliceUsed)).toEqual([1, 2, 1, 2, 1, 0]);
  });
});

describe('idle gaps', () => {
  it('leaves the CPU idle until the first arrival and between bursts', () => {
    const tl = run([p(1, 2, 3), p(2, 10, 2)], { kind: 'fcfs' });
    expect(ganttString(tl)).toBe('idle[0-2] P1[2-5] idle[5-10] P2[10-12]');
    expect(tl.snapshots[0].cpu).toEqual({ kind: 'idle' });
    expect(tl.snapshots[0].events).toEqual([{ type: 'cpu.idle', params: { nextArrival: 2 } }]);
    expect(tl.snapshots[0].processes[0].state).toBe('not-arrived');
    expect(eventTypesAt(tl, 5)).toContain('cpu.idle');
    expect(eventTypesAt(tl, 6)).not.toContain('cpu.idle');
    const m = computeMetrics(tl);
    expect(m.averages?.waiting).toBe(0);
    expect(m.cpuUtilization).toBeCloseTo(5 / 12, 10);
  });

  it('works for every algorithm', () => {
    const algos: SimulationConfig['algorithm'][] = [
      { kind: 'fcfs' },
      { kind: 'sjf-np' },
      { kind: 'srtf' },
      { kind: 'rr', quantum: 2 },
      { kind: 'priority-np' },
      { kind: 'priority-p' },
      { kind: 'mfq' },
    ];
    for (const algorithm of algos) {
      const tl = run([p(1, 3, 2, 1)], algorithm);
      expect(ganttString(tl)).toBe('idle[0-3] P1[3-5]');
    }
  });
});

describe('identical arrivals and tie-breaking', () => {
  it('FCFS breaks identical arrivals by lower PID regardless of input order', () => {
    const tl = run([p(3, 0, 2), p(1, 0, 2), p(2, 0, 2)], { kind: 'fcfs' });
    expect(ganttString(tl)).toBe('P1[0-2] P2[2-4] P3[4-6]');
    expect(tl.snapshots[0].events.find((e) => e.type === 'fcfs.dispatch')?.params).toMatchObject({
      pid: 1,
      tieBreak: 'pid',
    });
  });

  it('SJF breaks equal bursts by earlier arrival, then PID', () => {
    const tl = run([p(1, 0, 4), p(3, 1, 2), p(2, 2, 2), p(4, 2, 2)], { kind: 'sjf-np' });
    expect(ganttString(tl)).toBe('P1[0-4] P3[4-6] P2[6-8] P4[8-10]');
  });

  it('SRTF does not preempt on equal remaining time', () => {
    const tl = run([p(1, 0, 4), p(2, 2, 2)], { kind: 'srtf' });
    expect(ganttString(tl)).toBe('P1[0-4] P2[4-6]');
    expect(eventTypesAt(tl, 2)).toContain('srtf.keep');
  });

  it('Priority breaks equal priorities by PID when arrivals are equal', () => {
    const tl = run([p(2, 0, 1, 1), p(1, 0, 1, 1)], { kind: 'priority-np' });
    expect(ganttString(tl)).toBe('P1[0-1] P2[1-2]');
  });

  it('RR enqueues simultaneous arrivals by PID', () => {
    const tl = run([p(2, 0, 1), p(1, 0, 1)], { kind: 'rr', quantum: 3 });
    expect(ganttString(tl)).toBe('P1[0-1] P2[1-2]');
  });
});

describe('context-switch overhead', () => {
  it('charges overhead between different processes, not before the first dispatch', () => {
    const tl = run([p(1, 0, 2), p(2, 0, 2)], { kind: 'fcfs' }, { contextSwitch: 1 });
    expect(ganttString(tl)).toBe('P1[0-2] cs>P2[2-3] P2[3-5]');
    expect(tl.snapshots[2].cpu).toEqual({ kind: 'switch', pid: 2 });
    const m = computeMetrics(tl);
    expect(m.processes.map((x) => x.waiting)).toEqual([0, 3]);
    expect(m.processes[1].response).toBe(3);
    expect(m.contextSwitches).toBe(1);
    expect(m.cpuUtilization).toBeCloseTo(4 / 5, 10);
  });

  it('starts the RR quantum only after the switch', () => {
    const tl = run([p(1, 0, 3), p(2, 0, 2)], { kind: 'rr', quantum: 2 }, { contextSwitch: 1 });
    expect(ganttString(tl)).toBe('P1[0-2] cs>P2[2-3] P2[3-5] cs>P1[5-6] P1[6-7]');
  });

  it('counts switches even with zero overhead', () => {
    const tl = run([p(1, 0, 2), p(2, 0, 2)], { kind: 'fcfs' });
    expect(tl.snapshots[2].contextSwitches).toBe(1);
    expect(eventTypesAt(tl, 2)).not.toContain('cpu.contextSwitch');
  });
});

describe('timeline structure', () => {
  const tl = run([p(1, 0, 3), p(2, 1, 2)], { kind: 'fcfs' });

  it('has one snapshot per tick plus a final one', () => {
    expect(tl.endTime).toBe(5);
    expect(tl.snapshots).toHaveLength(6);
    tl.snapshots.forEach((s, i) => expect(s.tick).toBe(i));
    expect(tl.snapshots[5].cpu).toBeNull();
    expect(tl.truncated).toBe(false);
  });

  it('records the Gantt so far in each snapshot', () => {
    expect(ganttString(tl.snapshots[0].gantt)).toBe('P1[0-1]');
    expect(ganttString(tl.snapshots[3].gantt)).toBe('P1[0-3] P2[3-4]');
    expect(ganttString(tl.snapshots[5].gantt)).toBe(ganttString(tl));
  });

  it('tracks per-process state, remaining and waiting', () => {
    const s1 = tl.snapshots[1];
    expect(s1.processes).toMatchObject([
      { pid: 1, state: 'running', remaining: 1 },
      { pid: 2, state: 'ready', remaining: 2, waitedSoFar: 1, currentWait: 1 },
    ]);
    expect(tl.snapshots[3].events.map((e) => e.type)).toEqual(['process.complete', 'fcfs.dispatch']);
    expect(tl.snapshots[5].processes.every((x) => x.state === 'done')).toBe(true);
  });

  it('does not mutate the input', () => {
    const input = [p(2, 0, 3), p(1, 0, 3)];
    const copy = structuredClone(input);
    simulate(input, { algorithm: { kind: 'srtf' } });
    expect(input).toEqual(copy);
  });

  it('reports sliceUsed as 0 while idle or switching', () => {
    const idle = run([p(1, 2, 1)], { kind: 'fcfs' });
    expect(idle.snapshots.map((s) => s.sliceUsed)).toEqual([0, 0, 1, 0]);
    const sw = run([p(1, 0, 1), p(2, 0, 1)], { kind: 'fcfs' }, { contextSwitch: 1 });
    expect(sw.snapshots.map((s) => s.sliceUsed)).toEqual([1, 0, 1, 0]);
  });

  it('handles an empty workload', () => {
    const empty = run([], { kind: 'fcfs' });
    expect(empty.snapshots).toHaveLength(1);
    expect(empty.endTime).toBe(0);
    expect(computeMetrics(empty).averages).toBeNull();
  });

  it('stops at maxTicks and marks the run as truncated', () => {
    const t = run([p(1, 0, 50)], { kind: 'fcfs' }, { maxTicks: 10 });
    expect(t.truncated).toBe(true);
    expect(t.endTime).toBe(10);
    expect(computeMetrics(t).averages).toBeNull();
  });
});

describe('input validation', () => {
  it.each([
    ['duplicate pid', [p(1, 0, 1), p(1, 0, 2)], { kind: 'fcfs' } as const],
    ['zero burst', [p(1, 0, 0)], { kind: 'fcfs' } as const],
    ['negative arrival', [p(1, -1, 2)], { kind: 'fcfs' } as const],
    ['fractional burst', [p(1, 0, 1.5)], { kind: 'fcfs' } as const],
    ['missing priority', [p(1, 0, 1)], { kind: 'priority-np' } as const],
    ['zero quantum', [p(1, 0, 1)], { kind: 'rr', quantum: 0 } as const],
    ['no MFQ levels', [p(1, 0, 1)], { kind: 'mfq', levels: [] } as const],
    ['bad aging interval', [p(1, 0, 1, 1)], { kind: 'priority-p', aging: { interval: 0 } } as const],
    ['non-integer pid', [p(1.5, 0, 1)], { kind: 'fcfs' } as const],
    ['negative priority', [p(1, 0, 1, -1)], { kind: 'fcfs' } as const],
    ['zero MFQ quantum', [p(1, 0, 1)], { kind: 'mfq', levels: [{ quantum: 0 }] } as const],
    ['zero boost interval', [p(1, 0, 1)], { kind: 'mfq', boostInterval: 0 } as const],
  ])('rejects %s', (_name, procs, algorithm) => {
    expect(() => simulate(procs, { algorithm })).toThrow();
  });

  it('rejects a negative context switch', () => {
    expect(() => simulate([p(1, 0, 1)], { algorithm: { kind: 'fcfs' }, contextSwitch: -1 })).toThrow();
  });

  it('rejects a negative maxTicks', () => {
    expect(() => simulate([p(1, 0, 1)], { algorithm: { kind: 'fcfs' }, maxTicks: -1 })).toThrow(SimulationInputError);
  });
});

describe('consistency across algorithms', () => {
  const workload = [p(1, 0, 7, 3), p(2, 2, 4, 1), p(3, 4, 1, 4), p(4, 5, 4, 2), p(5, 5, 3, 2)];
  const algos: SimulationConfig['algorithm'][] = [
    { kind: 'fcfs' },
    { kind: 'sjf-np' },
    { kind: 'srtf' },
    { kind: 'rr', quantum: 3 },
    { kind: 'priority-np' },
    { kind: 'priority-p' },
    { kind: 'priority-p', aging: { interval: 2 } },
    { kind: 'mfq' },
    { kind: 'mfq', boostInterval: 6 },
  ];

  it.each(algos.map((a) => [a.kind, a] as const))('%s runs every process exactly its burst', (_k, algorithm) => {
    for (const cs of [0, 1]) {
      const tl = run(workload, algorithm, { contextSwitch: cs });
      for (const proc of workload) {
        const ran = tl.gantt
          .filter((s) => s.kind === 'run' && s.pid === proc.pid)
          .reduce((sum, s) => sum + s.end - s.start, 0);
        expect(ran).toBe(proc.burst);
      }
      // A process never runs before it arrives, and the final waited counter equals the metric.
      const m = computeMetrics(tl);
      const final = tl.snapshots[tl.snapshots.length - 1];
      for (const pm of m.processes) {
        const proc = workload.find((x) => x.pid === pm.pid)!;
        const firstRun = tl.gantt.find((s) => s.kind === 'run' && s.pid === proc.pid)!.start;
        expect(firstRun).toBeGreaterThanOrEqual(proc.arrival);
        expect(final.processes.find((x) => x.pid === pm.pid)?.waitedSoFar).toBe(pm.waiting);
      }
    }
  });
});
