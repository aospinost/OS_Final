import { describe, expect, it } from 'vitest';
import { describeEvent, describeTick } from './narration';
import { simulate } from './scheduling/simulate';
import { p } from './scheduling/testUtils';
import type { NarratorEvent, NarratorEventType } from './scheduling/types';

/** One sample of every event type. The Record type makes this fail to compile if a type is missing. */
const samples: Record<NarratorEventType, NarratorEvent> = {
  'process.arrive': { type: 'process.arrive', params: { pid: 1, burst: 5, priority: 2, level: 0 } },
  'process.complete': { type: 'process.complete', params: { pid: 1, time: 9, turnaround: 9, waiting: 4 } },
  'cpu.idle': { type: 'cpu.idle', params: { nextArrival: 4 } },
  'cpu.contextSwitch': { type: 'cpu.contextSwitch', params: { from: 1, to: 2, duration: 1 } },
  'fcfs.dispatch': { type: 'fcfs.dispatch', params: { pid: 1, arrival: 0, tieBreak: 'pid' } },
  'sjf.dispatch': { type: 'sjf.dispatch', params: { pid: 1, burst: 3, tieBreak: null, others: [2, 3] } },
  'srtf.dispatch': { type: 'srtf.dispatch', params: { pid: 1, remaining: 3, tieBreak: 'arrival', others: [2] } },
  'srtf.preempt': { type: 'srtf.preempt', params: { pid: 2, remaining: 4, preempted: 1, preemptedRemaining: 7 } },
  'srtf.keep': { type: 'srtf.keep', params: { running: 1, remaining: 2, challenger: 2, challengerRemaining: 2 } },
  'rr.dispatch': { type: 'rr.dispatch', params: { pid: 1, quantum: 4 } },
  'rr.quantumExpired': { type: 'rr.quantumExpired', params: { pid: 1, quantum: 4, remaining: 20 } },
  'rr.quantumRenewed': { type: 'rr.quantumRenewed', params: { pid: 1, quantum: 4 } },
  'priority.dispatch': { type: 'priority.dispatch', params: { pid: 2, priority: 1, tieBreak: null, others: [] } },
  'priority.preempt': { type: 'priority.preempt', params: { pid: 2, priority: 1, preempted: 1, preemptedPriority: 3 } },
  'priority.keep': { type: 'priority.keep', params: { running: 2, priority: 1, challenger: 3, challengerPriority: 1 } },
  'priority.aged': { type: 'priority.aged', params: { pid: 3, from: 5, to: 4, waited: 2 } },
  'mfq.dispatch': { type: 'mfq.dispatch', params: { pid: 1, level: 2, quantum: null } },
  'mfq.demote': { type: 'mfq.demote', params: { pid: 1, from: 0, to: 1, quantum: 2 } },
  'mfq.quantumExpiredAtBottom': { type: 'mfq.quantumExpiredAtBottom', params: { pid: 1, level: 2, quantum: 8 } },
  'mfq.preempt': { type: 'mfq.preempt', params: { pid: 1, level: 1, by: 2, byLevel: 0 } },
  'mfq.boost': { type: 'mfq.boost', params: { pids: [1, 2] } },
};

describe('describeEvent', () => {
  it.each(Object.entries(samples))('explains %s in plain English', (_type, event) => {
    const text = describeEvent(event);
    expect(text.length).toBeGreaterThan(10);
    expect(text).toMatch(/^[A-Z]/);
    expect(text).toMatch(/[.!]$/);
    expect(text).not.toMatch(/undefined|NaN|\[object/);
  });

  it('names processes as P<pid>', () => {
    expect(describeEvent(samples['srtf.preempt'])).toContain('P2');
    expect(describeEvent(samples['srtf.preempt'])).toContain('P1');
  });

  it('explains why a tie did not cause a preemption', () => {
    expect(describeEvent(samples['srtf.keep'])).toMatch(/strictly/);
    expect(describeEvent(samples['priority.keep'])).toMatch(/strictly/);
  });

  it('reminds that a lower number means higher priority', () => {
    expect(describeEvent(samples['priority.dispatch'])).toMatch(/lower number/i);
  });

  it('mentions the tie-break rule when one was used', () => {
    expect(describeEvent(samples['fcfs.dispatch'])).toMatch(/lower PID/i);
    expect(describeEvent(samples['srtf.dispatch'])).toMatch(/arrived earlier/i);
  });

  it('says when a process was the only one ready', () => {
    expect(describeEvent({ type: 'sjf.dispatch', params: { pid: 1, burst: 3, tieBreak: null, others: [] } })).toMatch(
      /only ready process/,
    );
    expect(
      describeEvent({ type: 'srtf.dispatch', params: { pid: 1, remaining: 3, tieBreak: null, others: [] } }),
    ).toMatch(/only ready process/);
    expect(
      describeEvent({ type: 'priority.dispatch', params: { pid: 1, priority: 2, tieBreak: null, others: [3] } }),
    ).toMatch(/best priority, 2/);
  });

  it('explains a longer newcomer that does not preempt', () => {
    const text = describeEvent({
      type: 'srtf.keep',
      params: { running: 1, remaining: 2, challenger: 2, challengerRemaining: 5 },
    });
    expect(text).toMatch(/more than the 2 ticks P1 still needs/);
  });

  it('lists boosted processes in readable English', () => {
    expect(describeEvent({ type: 'mfq.boost', params: { pids: [4] } })).toMatch(/^Priority boost: P4 moves back/);
    expect(describeEvent({ type: 'mfq.boost', params: { pids: [1, 2, 3] } })).toMatch(/P1, P2 and P3 move back/);
  });

  it('describes every event a real run produces', () => {
    const tl = simulate([p(1, 0, 10), p(2, 5, 3), p(3, 20, 1)], { algorithm: { kind: 'mfq' }, contextSwitch: 1 });
    for (const snap of tl.snapshots) for (const e of snap.events) expect(describeEvent(e)).toBeTruthy();
  });
});

describe('describeTick', () => {
  it('uses the events when there are any', () => {
    const tl = simulate([p(1, 0, 2)], { algorithm: { kind: 'fcfs' } });
    expect(describeTick(tl.snapshots[0])).toEqual(tl.snapshots[0].events.map((e) => describeEvent(e)));
  });

  it('explains a quiet tick of the running process', () => {
    const tl = simulate([p(1, 0, 3)], { algorithm: { kind: 'fcfs' } });
    expect(describeTick(tl.snapshots[1])).toEqual([
      'Nothing new happens, so P1 keeps the CPU. After this tick it still needs 1 tick.',
    ]);
    expect(describeTick(tl.snapshots[2])[0]).toMatch(/This is its last tick\.$/);
  });

  it('explains continuing idle time and context switches', () => {
    const idle = simulate([p(1, 3, 1)], { algorithm: { kind: 'fcfs' } });
    expect(describeTick(idle.snapshots[1])[0]).toMatch(/still idle/);
    const sw = simulate([p(1, 0, 1), p(2, 0, 1)], { algorithm: { kind: 'fcfs' }, contextSwitch: 2 });
    expect(describeTick(sw.snapshots[2])[0]).toMatch(/^The context switch to P2 continues/);
  });

  it('says the run is over on a final snapshot without events', () => {
    const empty = simulate([], { algorithm: { kind: 'fcfs' } });
    expect(describeTick(empty.snapshots[0])).toEqual(['The run is over.']);
  });
});

describe('coffee-shop vocabulary (technical names off)', () => {
  it.each(Object.values(samples).map((e) => [e.type, e] as const))('explains %s without OS names', (_type, event) => {
    const text = describeEvent(event, false);
    expect(text).toMatch(/^[A-Z]/);
    expect(text).toMatch(/[.!)]$/);
    expect(text).not.toMatch(/\bP\d|\bticks?\b|ready queue|\bCPU time\b|undefined|NaN/);
  });

  it('names customers, minutes and the barista', () => {
    expect(describeEvent(samples['process.arrive'], false)).toMatch(/^Customer 1 walks in/);
    expect(describeEvent(samples['rr.quantumExpired'], false)).toMatch(/kitchen timer/);
    expect(describeEvent(samples['srtf.preempt'], false)).toMatch(/\(preemption\)/);
    expect(describeEvent(samples['mfq.demote'], false)).toMatch(/Floor 1/);
  });

  it('describes quiet ticks in the same vocabulary', () => {
    const tl = simulate([p(1, 0, 2)], { algorithm: { kind: 'fcfs' } });
    expect(describeTick(tl.snapshots[1], false)[0]).toMatch(/barista keeps working on Customer 1's order/);
    const empty = simulate([], { algorithm: { kind: 'fcfs' } });
    expect(describeTick(empty.snapshots[0], false)).toEqual(['Everyone has been served. The shop is empty.']);
  });
});
