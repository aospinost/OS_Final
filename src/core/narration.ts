/**
 * The single place where structured narrator events become plain English
 * (CLAUDE.md §4.1). Written for someone who knows nothing about OS scheduling.
 */
import type { NarratorEvent, Pid, Snapshot, TieBreak } from './scheduling/types';

const P = (pid: Pid) => `P${pid}`;
const ticks = (n: number) => `${n} tick${n === 1 ? '' : 's'}`;

function list(pids: readonly Pid[]): string {
  const names = pids.map(P);
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function tieText(tieBreak: TieBreak | null): string {
  if (tieBreak === 'arrival') return ' There was a tie, so the one that arrived earlier wins.';
  if (tieBreak === 'pid') return ' There was a tie and they arrived at the same time, so the lower PID wins.';
  return '';
}

const PRIORITY_RULE = 'lower number = higher priority';

export function describeEvent(event: NarratorEvent): string {
  switch (event.type) {
    case 'process.arrive': {
      const { pid, burst, priority, level } = event.params;
      let text = `${P(pid)} arrives and joins the ready queue. It needs ${ticks(burst)} of CPU time.`;
      if (priority !== undefined) text += ` Its priority is ${priority} (${PRIORITY_RULE}).`;
      if (level !== undefined) text += ` It starts in Level ${level}, the top queue.`;
      return text;
    }
    case 'process.complete': {
      const { pid, time, turnaround, waiting } = event.params;
      return `${P(pid)} finishes at time ${time}. Turnaround (finish − arrival) is ${ticks(turnaround)}; it spent ${ticks(waiting)} waiting.`;
    }
    case 'cpu.idle': {
      return `The CPU is idle: no process is ready. The next one arrives at time ${event.params.nextArrival}.`;
    }
    case 'cpu.contextSwitch': {
      const { from, to, duration } = event.params;
      return `Context switch: the CPU saves ${P(from)}'s state and loads ${P(to)}'s. This takes ${ticks(duration)} of no useful work.`;
    }

    case 'fcfs.dispatch': {
      const { pid, arrival, tieBreak } = event.params;
      return `${P(pid)} gets the CPU because it is first in line (arrived at time ${arrival}). FCFS serves processes in order of arrival and never interrupts them.${tieText(tieBreak)}`;
    }
    case 'sjf.dispatch': {
      const { pid, burst, tieBreak, others } = event.params;
      const why =
        others.length === 0
          ? `${P(pid)} is the only ready process, so it gets the CPU.`
          : `${P(pid)} gets the CPU because its burst (${ticks(burst)}) is the shortest among the ready processes.`;
      return `${why} SJF does not interrupt it once it starts.${tieText(tieBreak)}`;
    }
    case 'srtf.dispatch': {
      const { pid, remaining, tieBreak, others } = event.params;
      const why =
        others.length === 0
          ? `${P(pid)} is the only ready process, so it gets the CPU (${ticks(remaining)} left).`
          : `${P(pid)} gets the CPU because it has the shortest remaining time (${ticks(remaining)} left).`;
      return why + tieText(tieBreak);
    }
    case 'srtf.preempt': {
      const { pid, remaining, preempted, preemptedRemaining } = event.params;
      return `${P(pid)} needs only ${ticks(remaining)}, strictly less than the ${ticks(preemptedRemaining)} ${P(preempted)} still needs, so ${P(pid)} preempts ${P(preempted)}. ${P(preempted)} goes back to the ready queue.`;
    }
    case 'srtf.keep': {
      const { running, remaining, challenger, challengerRemaining } = event.params;
      const cmp = challengerRemaining === remaining ? 'the same as' : 'more than';
      return `${P(challenger)} arrives needing ${ticks(challengerRemaining)}, ${cmp} the ${ticks(remaining)} ${P(running)} still needs, so ${P(running)} keeps the CPU. SRTF only preempts for a strictly shorter job.`;
    }

    case 'rr.dispatch': {
      const { pid, quantum } = event.params;
      return `${P(pid)} is at the front of the ready queue, so it gets the CPU for at most one quantum (${ticks(quantum)}).`;
    }
    case 'rr.quantumExpired': {
      const { pid, quantum, remaining } = event.params;
      return `${P(pid)} used its whole quantum (${ticks(quantum)}) and still needs ${ticks(remaining)}, so it goes to the back of the ready queue. Anyone arriving at this same moment gets in line before it.`;
    }
    case 'rr.quantumRenewed': {
      const { pid, quantum } = event.params;
      return `${P(pid)} used its whole quantum (${ticks(quantum)}), but nobody else is waiting, so it keeps the CPU with a fresh quantum.`;
    }

    case 'priority.dispatch': {
      const { pid, priority, tieBreak, others } = event.params;
      const why =
        others.length === 0
          ? `${P(pid)} is the only ready process, so it gets the CPU (priority ${priority}; ${PRIORITY_RULE}).`
          : `${P(pid)} gets the CPU because it has the best priority, ${priority} (${PRIORITY_RULE}).`;
      return why + tieText(tieBreak);
    }
    case 'priority.preempt': {
      const { pid, priority, preempted, preemptedPriority } = event.params;
      return `${P(pid)} has priority ${priority}, strictly better than ${P(preempted)}'s ${preemptedPriority} (${PRIORITY_RULE}), so ${P(pid)} preempts ${P(preempted)}. ${P(preempted)} goes back to the ready queue.`;
    }
    case 'priority.keep': {
      const { running, priority, challenger, challengerPriority } = event.params;
      return `${P(challenger)} arrives with priority ${challengerPriority}, which is not strictly better than ${P(running)}'s ${priority} (${PRIORITY_RULE}), so ${P(running)} keeps the CPU.`;
    }
    case 'priority.aged': {
      const { pid, from, to, waited } = event.params;
      return `Aging: ${P(pid)} has waited another ${ticks(waited)}, so its priority improves from ${from} to ${to}. This stops low-priority processes from starving forever.`;
    }

    case 'mfq.dispatch': {
      const { pid, level, quantum } = event.params;
      const rule =
        quantum === null
          ? 'This level is FCFS: it runs until it finishes or a higher level gets work.'
          : `It may run for up to ${ticks(quantum)}, this level's quantum.`;
      return `${P(pid)} gets the CPU from Level ${level}, the highest level with someone waiting. ${rule}`;
    }
    case 'mfq.demote': {
      const { pid, from, to, quantum } = event.params;
      return `${P(pid)} used its full quantum of ${ticks(quantum)} in Level ${from}, so it moves down to Level ${to}. Long jobs sink; short ones finish near the top.`;
    }
    case 'mfq.quantumExpiredAtBottom': {
      const { pid, level, quantum } = event.params;
      return `${P(pid)} used its full quantum of ${ticks(quantum)}, but Level ${level} is already the lowest, so it goes to the back of that level's queue.`;
    }
    case 'mfq.preempt': {
      const { pid, level, by, byLevel } = event.params;
      return `${P(by)} is waiting in Level ${byLevel}, which is above ${P(pid)}'s Level ${level}, so ${P(pid)} is preempted and goes to the back of Level ${level}.`;
    }
    case 'mfq.boost': {
      const { pids } = event.params;
      return `Priority boost: ${list(pids)} ${pids.length === 1 ? 'moves' : 'move'} back to Level 0, so long jobs cannot starve.`;
    }
  }
}

/**
 * Everything the narrator says about one snapshot: one sentence per event, or,
 * on a tick where nothing new happened, a sentence about what simply continues.
 */
export function describeTick(snapshot: Snapshot): string[] {
  if (snapshot.events.length > 0) return snapshot.events.map(describeEvent);
  const cpu = snapshot.cpu;
  if (cpu === null) return ['The run is over.'];
  if (cpu.kind === 'idle') return ['The CPU is still idle, waiting for the next process to arrive.'];
  if (cpu.kind === 'switch') return [`The context switch to ${P(cpu.pid)} continues. The CPU does no useful work yet.`];
  const remaining = snapshot.processes.find((p) => p.pid === cpu.pid)!.remaining;
  const after = remaining === 0 ? 'This is its last tick.' : `After this tick it still needs ${ticks(remaining)}.`;
  return [`Nothing new happens, so ${P(cpu.pid)} keeps the CPU. ${after}`];
}
