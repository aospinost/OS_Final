/**
 * The single place where structured narrator events become plain English
 * (CLAUDE.md §4.1). Written for someone who knows nothing about operating systems.
 * Covers CPU scheduling (`describeEvent`) and memory allocation (`describeMemoryEvent`).
 *
 * Every formatter speaks one of two vocabularies: the technical one (P1, CPU,
 * ready queue, ticks) or the metaphor shown on screen when "technical names" is
 * off (coffee shop, parking street, posters, shelf). In metaphor mode the OS
 * term is still named in brackets, so the two vocabularies stay linked.
 */
import type { NarratorEvent, Pid, Snapshot, TieBreak } from './scheduling/types';
import type { AllocationFailureReason, BlockMove, FitStrategy, Hole, MemoryEvent, MergeSide } from './memory/types';

/* ------------------------------------------------------------------------- */
/* CPU scheduling                                                             */
/* ------------------------------------------------------------------------- */

interface SchedulingWords {
  P: (pid: Pid) => string;
  ticks: (n: number) => string;
  level: (n: number) => string;
  priorityRule: string;
}

const TECH_WORDS: SchedulingWords = {
  P: (pid) => `P${pid}`,
  ticks: (n) => `${n} tick${n === 1 ? '' : 's'}`,
  level: (n) => `Level ${n}`,
  priorityRule: 'lower number = higher priority',
};

const COFFEE_WORDS: SchedulingWords = {
  P: (pid) => `Customer ${pid}`,
  ticks: (n) => `${n} minute${n === 1 ? '' : 's'}`,
  level: (n) => `Floor ${n}`,
  priorityRule: 'a lower VIP number is served first',
};

function list(pids: readonly Pid[], w: SchedulingWords): string {
  const names = pids.map(w.P);
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function tieText(tieBreak: TieBreak | null, technical: boolean): string {
  if (tieBreak === 'arrival') return ' There was a tie, so the one that arrived earlier wins.';
  if (tieBreak === 'pid') {
    return technical
      ? ' There was a tie and they arrived at the same time, so the lower PID wins.'
      : ' There was a tie and they arrived at the same time, so the lower customer number wins.';
  }
  return '';
}

/** One event as a sentence. `technical` picks the vocabulary (default: OS terms). */
export function describeEvent(event: NarratorEvent, technical = true): string {
  const w = technical ? TECH_WORDS : COFFEE_WORDS;
  const { P, ticks } = w;
  const tie = (t: TieBreak | null) => tieText(t, technical);
  switch (event.type) {
    case 'process.arrive': {
      const { pid, burst, priority, level } = event.params;
      if (technical) {
        let text = `${P(pid)} arrives and joins the ready queue. It needs ${ticks(burst)} of CPU time.`;
        if (priority !== undefined) text += ` Its priority is ${priority} (${w.priorityRule}).`;
        if (level !== undefined) text += ` It starts in Level ${level}, the top queue.`;
        return text;
      }
      let text = `${P(pid)} walks in and joins the line. Their order takes ${ticks(burst)} to make (its CPU burst).`;
      if (priority !== undefined) text += ` Their VIP number is ${priority} (${w.priorityRule}).`;
      if (level !== undefined) text += ` They start on ${w.level(level)}, the top floor.`;
      return text;
    }
    case 'process.complete': {
      const { pid, time, turnaround, waiting } = event.params;
      return technical
        ? `${P(pid)} finishes at time ${time}. Turnaround (finish − arrival) is ${ticks(turnaround)}; it spent ${ticks(waiting)} waiting.`
        : `${P(pid)} gets their coffee and leaves at minute ${time}. They were in the shop for ${ticks(turnaround)} (turnaround time) and spent ${ticks(waiting)} of it just waiting.`;
    }
    case 'cpu.idle':
      return technical
        ? `The CPU is idle: no process is ready. The next one arrives at time ${event.params.nextArrival}.`
        : `Nobody is waiting, so the barista has nothing to do (the CPU is idle). The next customer walks in at minute ${event.params.nextArrival}.`;
    case 'cpu.contextSwitch': {
      const { from, to, duration } = event.params;
      return technical
        ? `Context switch: the CPU saves ${P(from)}'s state and loads ${P(to)}'s. This takes ${ticks(duration)} of no useful work.`
        : `The barista puts ${P(from)}'s half-made order aside and sets up ${P(to)}'s (a context switch). That takes ${ticks(duration)} in which no coffee gets made.`;
    }

    case 'fcfs.dispatch': {
      const { pid, arrival, tieBreak } = event.params;
      return technical
        ? `${P(pid)} gets the CPU because it is first in line (arrived at time ${arrival}). FCFS serves processes in order of arrival and never interrupts them.${tie(tieBreak)}`
        : `${P(pid)} is served because they are first in line (arrived at minute ${arrival}). With FCFS the barista serves people in the order they came in and always finishes one order before starting the next.${tie(tieBreak)}`;
    }
    case 'sjf.dispatch': {
      const { pid, burst, tieBreak, others } = event.params;
      if (technical) {
        const why =
          others.length === 0
            ? `${P(pid)} is the only ready process, so it gets the CPU.`
            : `${P(pid)} gets the CPU because its burst (${ticks(burst)}) is the shortest among the ready processes.`;
        return `${why} SJF does not interrupt it once it starts.${tie(tieBreak)}`;
      }
      const why =
        others.length === 0
          ? `${P(pid)} is the only one waiting, so they are served.`
          : `${P(pid)} is served first because their order (${ticks(burst)}) is the quickest one in the line.`;
      return `${why} With SJF the barista does not stop once an order is started.${tie(tieBreak)}`;
    }
    case 'srtf.dispatch': {
      const { pid, remaining, tieBreak, others } = event.params;
      if (technical) {
        const why =
          others.length === 0
            ? `${P(pid)} is the only ready process, so it gets the CPU (${ticks(remaining)} left).`
            : `${P(pid)} gets the CPU because it has the shortest remaining time (${ticks(remaining)} left).`;
        return why + tie(tieBreak);
      }
      const why =
        others.length === 0
          ? `${P(pid)} is the only one waiting, so they are served (${ticks(remaining)} of their order left).`
          : `${P(pid)} is served because their order has the least work left (${ticks(remaining)}).`;
      return why + tie(tieBreak);
    }
    case 'srtf.preempt': {
      const { pid, remaining, preempted, preemptedRemaining } = event.params;
      return technical
        ? `${P(pid)} needs only ${ticks(remaining)}, strictly less than the ${ticks(preemptedRemaining)} ${P(preempted)} still needs, so ${P(pid)} preempts ${P(preempted)}. ${P(preempted)} goes back to the ready queue.`
        : `${P(pid)}'s order takes only ${ticks(remaining)}, less than the ${ticks(preemptedRemaining)} left on ${P(preempted)}'s, so the barista stops ${P(preempted)}'s order and serves ${P(pid)} first (preemption). ${P(preempted)} goes back to the line.`;
    }
    case 'srtf.keep': {
      const { running, remaining, challenger, challengerRemaining } = event.params;
      const cmp = challengerRemaining === remaining ? 'the same as' : 'more than';
      return technical
        ? `${P(challenger)} arrives needing ${ticks(challengerRemaining)}, ${cmp} the ${ticks(remaining)} ${P(running)} still needs, so ${P(running)} keeps the CPU. SRTF only preempts for a strictly shorter job.`
        : `${P(challenger)} walks in with an order of ${ticks(challengerRemaining)}, ${cmp} the ${ticks(remaining)} left on ${P(running)}'s, so the barista keeps going with ${P(running)}. They only switch for an order that is strictly quicker.`;
    }

    case 'rr.dispatch': {
      const { pid, quantum } = event.params;
      return technical
        ? `${P(pid)} is at the front of the ready queue, so it gets the CPU for at most one quantum (${ticks(quantum)}).`
        : `${P(pid)} is at the front of the line. The barista starts the kitchen timer: they get at most ${ticks(quantum)} (one quantum) before it is someone else's turn.`;
    }
    case 'rr.quantumExpired': {
      const { pid, quantum, remaining } = event.params;
      return technical
        ? `${P(pid)} used its whole quantum (${ticks(quantum)}) and still needs ${ticks(remaining)}, so it goes to the back of the ready queue. Anyone arriving at this same moment gets in line before it.`
        : `Ding! The ${ticks(quantum)} kitchen timer runs out and ${P(pid)}'s order still needs ${ticks(remaining)}, so they go to the back of the line. Anyone walking in at this same moment gets in line before them.`;
    }
    case 'rr.quantumRenewed': {
      const { pid, quantum } = event.params;
      return technical
        ? `${P(pid)} used its whole quantum (${ticks(quantum)}), but nobody else is waiting, so it keeps the CPU with a fresh quantum.`
        : `The ${ticks(quantum)} kitchen timer runs out, but nobody else is waiting, so the barista resets the timer and keeps working on ${P(pid)}'s order.`;
    }

    case 'priority.dispatch': {
      const { pid, priority, tieBreak, others } = event.params;
      if (technical) {
        const why =
          others.length === 0
            ? `${P(pid)} is the only ready process, so it gets the CPU (priority ${priority}; ${w.priorityRule}).`
            : `${P(pid)} gets the CPU because it has the best priority, ${priority} (${w.priorityRule}).`;
        return why + tie(tieBreak);
      }
      const why =
        others.length === 0
          ? `${P(pid)} is the only one waiting, so they are served (VIP number ${priority}).`
          : `${P(pid)} is served because they have the best VIP number in the line, ${priority} (${w.priorityRule}).`;
      return why + tie(tieBreak);
    }
    case 'priority.preempt': {
      const { pid, priority, preempted, preemptedPriority } = event.params;
      return technical
        ? `${P(pid)} has priority ${priority}, strictly better than ${P(preempted)}'s ${preemptedPriority} (${w.priorityRule}), so ${P(pid)} preempts ${P(preempted)}. ${P(preempted)} goes back to the ready queue.`
        : `${P(pid)} has VIP number ${priority}, better than ${P(preempted)}'s ${preemptedPriority}, so the barista stops ${P(preempted)}'s order and serves ${P(pid)} right away (preemption). ${P(preempted)} goes back to the line.`;
    }
    case 'priority.keep': {
      const { running, priority, challenger, challengerPriority } = event.params;
      return technical
        ? `${P(challenger)} arrives with priority ${challengerPriority}, which is not strictly better than ${P(running)}'s ${priority} (${w.priorityRule}), so ${P(running)} keeps the CPU.`
        : `${P(challenger)} walks in with VIP number ${challengerPriority}, which is not strictly better than ${P(running)}'s ${priority}, so the barista keeps going with ${P(running)}.`;
    }
    case 'priority.aged': {
      const { pid, from, to, waited } = event.params;
      return technical
        ? `Aging: ${P(pid)} has waited another ${ticks(waited)}, so its priority improves from ${from} to ${to}. This stops low-priority processes from starving forever.`
        : `${P(pid)} has waited another ${ticks(waited)}, so the shop moves them up from VIP number ${from} to ${to} (aging). Otherwise they might never be served (starvation).`;
    }

    case 'mfq.dispatch': {
      const { pid, level, quantum } = event.params;
      if (technical) {
        const rule =
          quantum === null
            ? 'This level is FCFS: it runs until it finishes or a higher level gets work.'
            : `It may run for up to ${ticks(quantum)}, this level's quantum.`;
        return `${P(pid)} gets the CPU from Level ${level}, the highest level with someone waiting. ${rule}`;
      }
      const rule =
        quantum === null
          ? 'This floor has no timer: the order is made until it is done, unless someone shows up on a higher floor.'
          : `The kitchen timer on this floor gives them up to ${ticks(quantum)}.`;
      return `${P(pid)} is served from ${w.level(level)}, the highest floor where someone is waiting. ${rule}`;
    }
    case 'mfq.demote': {
      const { pid, from, to, quantum } = event.params;
      return technical
        ? `${P(pid)} used its full quantum of ${ticks(quantum)} in Level ${from}, so it moves down to Level ${to}. Long jobs sink; short ones finish near the top.`
        : `${P(pid)} used the whole ${ticks(quantum)} timer on ${w.level(from)} and is still not done, so they are sent down to ${w.level(to)} (demotion). Big orders sink; quick ones finish near the top.`;
    }
    case 'mfq.quantumExpiredAtBottom': {
      const { pid, level, quantum } = event.params;
      return technical
        ? `${P(pid)} used its full quantum of ${ticks(quantum)}, but Level ${level} is already the lowest, so it goes to the back of that level's queue.`
        : `${P(pid)} used the whole ${ticks(quantum)} timer, but ${w.level(level)} is already the bottom floor, so they go to the back of that floor's line.`;
    }
    case 'mfq.preempt': {
      const { pid, level, by, byLevel } = event.params;
      return technical
        ? `${P(by)} is waiting in Level ${byLevel}, which is above ${P(pid)}'s Level ${level}, so ${P(pid)} is preempted and goes to the back of Level ${level}.`
        : `${P(by)} is waiting on ${w.level(byLevel)}, above ${P(pid)}'s ${w.level(level)}, so the barista stops ${P(pid)}'s order (preemption) and ${P(pid)} goes to the back of the line on ${w.level(level)}.`;
    }
    case 'mfq.boost': {
      const { pids } = event.params;
      return technical
        ? `Priority boost: ${list(pids, w)} ${pids.length === 1 ? 'moves' : 'move'} back to Level 0, so long jobs cannot starve.`
        : `Everyone goes back upstairs: ${list(pids, w)} ${pids.length === 1 ? 'moves' : 'move'} back to Floor 0 (a priority boost), so big orders are not forgotten downstairs.`;
    }
  }
}

/**
 * Everything the narrator says about one snapshot: one sentence per event, or,
 * on a tick where nothing new happened, a sentence about what simply continues.
 */
export function describeTick(snapshot: Snapshot, technical = true): string[] {
  if (snapshot.events.length > 0) return snapshot.events.map((e) => describeEvent(e, technical));
  const w = technical ? TECH_WORDS : COFFEE_WORDS;
  const cpu = snapshot.cpu;
  if (cpu === null) return [technical ? 'The run is over.' : 'Everyone has been served. The shop is empty.'];
  if (cpu.kind === 'idle') {
    return [technical ? 'The CPU is still idle, waiting for the next process to arrive.' : 'The barista is still waiting for the next customer.'];
  }
  if (cpu.kind === 'switch') {
    return [
      technical
        ? `The context switch to ${w.P(cpu.pid)} continues. The CPU does no useful work yet.`
        : `The barista is still setting up ${w.P(cpu.pid)}'s order. No coffee gets made yet.`,
    ];
  }
  const remaining = snapshot.processes.find((p) => p.pid === cpu.pid)!.remaining;
  if (technical) {
    const after = remaining === 0 ? 'This is its last tick.' : `After this tick it still needs ${w.ticks(remaining)}.`;
    return [`Nothing new happens, so ${w.P(cpu.pid)} keeps the CPU. ${after}`];
  }
  const after =
    remaining === 0 ? 'This is the last minute of their order.' : `After this minute their order still needs ${w.ticks(remaining)}.`;
  return [`Nothing new happens, so the barista keeps working on ${w.P(cpu.pid)}'s order. ${after}`];
}

/* ------------------------------------------------------------------------- */
/* Main-memory allocation                                                     */
/* ------------------------------------------------------------------------- */

/** Which vocabulary the memory narrator uses: OS terms, or the metaphor of each tab. */
export type MemoryStyle = 'technical' | 'street' | 'poster' | 'shelf';

const KB = (n: number) => `${n} KB`;
const meters = (n: number) => `${n} m`;
const bytes = (n: number) => `${n} byte${n === 1 ? '' : 's'}`;
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

const STRATEGY_NAME: Record<FitStrategy, string> = {
  'first-fit': 'First Fit',
  'best-fit': 'Best Fit',
  'worst-fit': 'Worst Fit',
};

function words(items: readonly string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** Nouns and phrases that change with the vocabulary. */
interface MemoryWords {
  technical: boolean;
  P: (pid: Pid) => string;
  hole: string;
  /** "at address 120" / "at the 120 m mark" / "at position 120". */
  at: (address: number) => string;
  /** Short position, used in lists: "120" / "120 m". */
  short: (address: number) => string;
  /** How First Fit searches. */
  scan: string;
  /** Where blocks slide during compaction. */
  start: string;
  inMemory: string;
  /** Name of one moved block in a compaction. */
  moved: (m: BlockMove) => string;
}

const TECH_MEMORY: MemoryWords = {
  technical: true,
  P: (pid) => `P${pid}`,
  hole: 'hole',
  at: (a) => `at address ${a}`,
  short: String,
  scan: 'scans from the lowest address',
  start: 'address 0',
  inMemory: 'in memory',
  moved: (m) => (m.segment === undefined ? `P${m.pid}` : `P${m.pid}'s ${m.segment} segment`),
};

const STREET: MemoryWords = {
  technical: false,
  P: (pid) => `Car ${pid}`,
  hole: 'gap',
  at: (a) => `at the ${a} m mark`,
  short: (a) => `${a} m`,
  scan: 'drives from the start of the street',
  start: 'the start of the street',
  inMemory: 'parked',
  moved: (m) => `Car ${m.pid}`,
};

const SHELF: MemoryWords = {
  technical: false,
  P: (pid) => `Client ${pid}`,
  hole: 'gap',
  at: (a) => `at position ${a}`,
  short: String,
  scan: 'looks from the left end of the shelf',
  start: 'the left end of the shelf',
  inMemory: 'on the shelf',
  moved: (m) => `Client ${m.pid}'s ${m.segment ?? ''} box`,
};

const POSTER: MemoryWords = {
  ...TECH_MEMORY,
  technical: false,
  P: (pid) => `Poster ${pid}`,
  inMemory: 'on the wall',
};

function memoryWords(style: MemoryStyle): MemoryWords {
  return style === 'street' ? STREET : style === 'shelf' ? SHELF : style === 'poster' ? POSTER : TECH_MEMORY;
}

/** Why the strategy picked this hole. `unit` formats sizes (KB, m or bytes). */
function fitReason(
  strategy: FitStrategy,
  hole: Hole,
  fitting: readonly Hole[],
  tie: boolean,
  unit: (n: number) => string,
  w: MemoryWords,
): string {
  const where = `the ${w.hole} of ${unit(hole.size)} ${w.at(hole.start)}`;
  let text: string;
  if (strategy === 'first-fit') {
    text = `First Fit ${w.scan} and takes the first ${w.hole} that is big enough: ${where}.`;
  } else {
    const kind = strategy === 'best-fit' ? 'smallest' : 'largest';
    const others = fitting.filter((h) => h.start !== hole.start);
    const alternatives =
      others.length === 0
        ? ` It is the only ${w.hole} big enough.`
        : ` Other ${w.hole}s big enough: ${words(others.map((h) => `${unit(h.size)} at ${w.short(h.start)}`))}.`;
    text = `${STRATEGY_NAME[strategy]} picks the ${kind} ${w.hole} that fits: ${where}.${alternatives}`;
  }
  if (tie) {
    text += w.technical
      ? ' Several holes were equally good, so the one at the lower address wins.'
      : ` Several ${w.hole}s were equally good, so the one closer to ${w.start} wins.`;
  }
  return text;
}

function failureReason(
  reason: AllocationFailureReason,
  size: number,
  totalFree: number,
  largestHole: number,
  unit: (n: number) => string,
  style: MemoryStyle,
): string {
  if (style === 'technical' || style === 'poster') {
    if (reason === 'external-fragmentation') {
      return `This is external fragmentation: ${unit(totalFree)} are free in total, but the largest single hole is only ${unit(largestHole)}. The free space is split into pieces that are each too small. Compaction would fix this.`;
    }
    if (totalFree === 0) return 'There is not enough free memory: memory is completely full.';
    return `There is not enough free memory: only ${unit(totalFree)} are free in total, less than the ${unit(size)} needed.`;
  }
  const place = style === 'street' ? 'street' : 'shelf';
  const things = style === 'street' ? 'cars' : 'boxes';
  if (reason === 'external-fragmentation') {
    return `${unit(totalFree)} of ${place} are free in total, but the longest single gap is only ${unit(largestHole)}: the free space is chopped into pieces that are each too short (external fragmentation). Pushing all the ${things} together (compaction) would fix this.`;
  }
  if (totalFree === 0) return `The ${place} is completely full.`;
  return `There really is not enough room: only ${unit(totalFree)} of ${place} are free in total, less than the ${unit(size)} needed.`;
}

function mergeText(merged: MergeSide, w: MemoryWords): string {
  const h = w.hole;
  return {
    none: `It has no free neighbours, so it becomes a ${h} on its own`,
    previous: `It merges with the free ${h} just before it`,
    next: `It merges with the free ${h} just after it`,
    both: `It merges with the free ${h}s on both sides`,
  }[merged];
}

function compactText(moves: readonly BlockMove[], free: Hole | null, unit: (n: number) => string, style: MemoryStyle): string {
  const w = memoryWords(style);
  if (style === 'technical' || style === 'poster') {
    const tail =
      free === null
        ? 'Memory is full, so there is no free space to gather.'
        : `All free memory is now one hole of ${unit(free.size)} at address ${free.start}.`;
    if (moves.length === 0) return `Compaction: every block is already packed toward address 0, so nothing moves. ${tail}`;
    const list = words(moves.map((m) => `${w.moved(m)} from ${m.from} to ${m.to}`));
    return `Compaction: blocks slide toward address 0, keeping their order. Moved ${list}. ${tail}`;
  }
  const street = style === 'street';
  const tail =
    free === null
      ? `The ${street ? 'street' : 'shelf'} is full, so there is no free space to gather.`
      : `All the free space is now one gap of ${unit(free.size)} ${w.at(free.start)}.`;
  const what = street ? 'A tow truck pushes every car' : 'Every box is pushed';
  if (moves.length === 0) return `Compaction: everything is already packed toward ${w.start}, so nothing moves. ${tail}`;
  const list = words(moves.map((m) => `${w.moved(m)} from ${m.from} to ${m.to}`));
  return `${what} toward ${w.start}, keeping their order (compaction). Moved ${list}. ${tail}`;
}

/** One memory event as a sentence. `style` picks the vocabulary (default: OS terms). */
export function describeMemoryEvent(event: MemoryEvent, style: MemoryStyle = 'technical'): string {
  const w = memoryWords(style);
  const P = w.P;
  const technical = style === 'technical';
  switch (event.type) {
    case 'memory.alreadyAllocated':
      return `${P(event.params.pid)} is already ${w.inMemory}, so this request is ignored.`;
    case 'memory.notAllocated': {
      const { pid, action } = event.params;
      if (technical) {
        const what = action === 'free' ? 'There is nothing to free' : 'Its addresses cannot be translated';
        return `${P(pid)} is not in memory (it was never allocated, its allocation failed, or it was freed). ${what}.`;
      }
      const what = action === 'free' ? 'There is nothing to remove' : 'There is nothing to look up';
      return `${P(pid)} is not ${w.inMemory} (it never got a place, its request failed, or it already left). ${what}.`;
    }

    case 'contiguous.init': {
      const { totalSize, osSize, strategy } = event.params;
      if (technical) {
        const os = osSize > 0 ? ` The operating system uses the first ${KB(osSize)}.` : '';
        return `Memory has ${KB(totalSize)}.${os} Each process needs one contiguous block, placed with ${STRATEGY_NAME[strategy]}.`;
      }
      const os = osSize > 0 ? ` The first ${meters(osSize)} are a no-parking zone (the operating system).` : '';
      return `The street is ${meters(totalSize)} long (that is the memory).${os} Each car (a process) needs one unbroken gap, chosen with ${STRATEGY_NAME[strategy]}.`;
    }
    case 'contiguous.allocate': {
      const { pid, size, strategy, start, hole, leftover, fitting, tie } = event.params;
      if (technical) {
        const rest = leftover === 0 ? 'It fills the hole exactly.' : `A smaller hole of ${KB(leftover)} is left behind.`;
        return `${P(pid)} needs ${KB(size)}. ${fitReason(strategy, hole, fitting, tie, KB, w)} ${P(pid)} is placed at address ${start}. ${rest}`;
      }
      const rest = leftover === 0 ? 'It fills the gap exactly.' : `A shorter gap of ${meters(leftover)} is left behind.`;
      return `${P(pid)} is ${meters(size)} long. ${fitReason(strategy, hole, fitting, tie, meters, w)} ${P(pid)} parks ${w.at(start)}. ${rest}`;
    }
    case 'contiguous.allocateFailed': {
      const { pid, size, strategy, reason, totalFree, largestHole } = event.params;
      if (technical) {
        return `${P(pid)} needs ${KB(size)}, but ${STRATEGY_NAME[strategy]} finds no hole big enough, so the allocation fails. ${failureReason(reason, size, totalFree, largestHole, KB, style)}`;
      }
      return `${P(pid)} is ${meters(size)} long, but ${STRATEGY_NAME[strategy]} finds no gap long enough, so it cannot park (the allocation fails). ${failureReason(reason, size, totalFree, largestHole, meters, style)}`;
    }
    case 'contiguous.free': {
      const { pid, start, size, merged, hole } = event.params;
      if (technical) {
        return `${P(pid)} leaves and its ${KB(size)} at address ${start} become free. ${mergeText(merged, w)}. The resulting hole is ${KB(hole.size)} at address ${hole.start}.`;
      }
      return `${P(pid)} drives away and its ${meters(size)} ${w.at(start)} become free. ${mergeText(merged, w)}. The resulting gap is ${meters(hole.size)} ${w.at(hole.start)}.`;
    }
    case 'contiguous.compact':
      return compactText(event.params.moves, event.params.free, technical ? KB : meters, style);

    case 'paging.init': {
      const { memorySize, pageSize, frames, osFrames, placement } = event.params;
      const how = placement === 'random' ? 'chosen at random (with a fixed seed)' : 'chosen in ascending order';
      if (technical) {
        const os =
          osFrames > 0 ? ` The operating system uses the first ${plural(osFrames, 'frame', `${osFrames} frames`)}.` : '';
        return `Memory has ${bytes(memorySize)}, cut into ${frames} frames of ${bytes(pageSize)}.${os} A process is cut into pages of the same size; free frames are ${how}.`;
      }
      const os = osFrames > 0 ? ` The operating system keeps the first ${plural(osFrames, 'frame', `${osFrames} frames`)}.` : '';
      return `The wall (memory, ${bytes(memorySize)}) has ${frames} numbered frames, each exactly one tile big (${bytes(pageSize)}).${os} Every poster (a process) is cut into tiles of that size (pages); empty frames are ${how}.`;
    }
    case 'paging.allocate': {
      const { pid, size, pageSize, pages, frames, internalFragmentation, placement } = event.params;
      if (technical) {
        const where = frames.map((f, page) => `page ${page} → frame ${f}`).join(', ');
        const how = placement === 'random' ? 'Free frames are picked at random' : 'Free frames are taken in ascending order';
        const frag =
          internalFragmentation === 0
            ? 'The last page is completely used, so there is no internal fragmentation.'
            : `The last page has ${bytes(internalFragmentation)} unused (internal fragmentation = ${pages} × ${pageSize} − ${size}).`;
        return `${P(pid)} needs ${bytes(size)}, which is ${pages} ${plural(pages, 'page', 'pages')} of ${bytes(pageSize)}. ${how}, and they do not need to be next to each other: ${where}. ${frag}`;
      }
      const where = frames.map((f, page) => `tile ${page} → frame ${f}`).join(', ');
      const how = placement === 'random' ? 'Empty frames are picked at random' : 'Empty frames are used from the lowest number up';
      const frag =
        internalFragmentation === 0
          ? 'The last tile is completely covered by the picture, so nothing is wasted.'
          : `The last tile has ${bytes(internalFragmentation)} of blank space that nobody else can use (internal fragmentation = ${pages} × ${pageSize} − ${size}).`;
      return `${P(pid)} is ${bytes(size)}, so it is cut into ${pages} ${plural(pages, 'tile', 'tiles')} of ${bytes(pageSize)} (pages). ${how}, and neighbouring tiles do not need neighbouring frames: ${where}. ${frag}`;
    }
    case 'paging.allocateFailed': {
      const { pid, size, pages, freeFrames } = event.params;
      if (technical) {
        return `${P(pid)} needs ${bytes(size)}, which is ${pages} pages, but only ${freeFrames} ${plural(freeFrames, 'frame is', 'frames are')} free, so the allocation fails. Every page must be in memory at once. Any free frame would do, so this is never caused by external fragmentation.`;
      }
      return `${P(pid)} needs ${pages} tiles, but only ${freeFrames} ${plural(freeFrames, 'frame is', 'frames are')} empty, so it cannot be hung (the allocation fails). All its tiles must go up at once. Any empty frame would do, so this is never caused by external fragmentation.`;
    }
    case 'paging.free': {
      const { pid, frames } = event.params;
      if (technical) {
        return `${P(pid)} leaves. ${plural(frames.length, 'Frame', 'Frames')} ${words(frames.map(String))} ${plural(frames.length, 'is', 'are')} free again and its page table is removed.`;
      }
      return `${P(pid)} comes down. ${plural(frames.length, 'Frame', 'Frames')} ${words(frames.map(String))} ${plural(frames.length, 'is', 'are')} empty again and its reassembly map (page table) is thrown away.`;
    }
    case 'paging.translate': {
      const { pid, address, pageSize, page, offset, frame, physical, logicalBinary, physicalBinary } = event.params;
      if (technical) {
        return `${P(pid)} accesses logical address ${address}. Page = ${address} ÷ ${pageSize} = ${page}, offset = ${address} mod ${pageSize} = ${offset}. The page table says page ${page} is in frame ${frame}, so the physical address is ${frame} × ${pageSize} + ${offset} = ${physical}. In binary, page | offset = ${logicalBinary.high} | ${logicalBinary.offset} becomes frame | offset = ${physicalBinary.high} | ${physicalBinary.offset}; the offset bits never change.`;
      }
      return `Someone looks for spot ${address} of ${P(pid)} (a logical address). Tile = ${address} ÷ ${pageSize} = ${page}, and the spot is ${offset} bytes into that tile (offset = ${address} mod ${pageSize}). The reassembly map says tile ${page} hangs in frame ${frame}, so on the wall the spot is at ${frame} × ${pageSize} + ${offset} = ${physical} (the physical address). In binary, tile | offset = ${logicalBinary.high} | ${logicalBinary.offset} becomes frame | offset = ${physicalBinary.high} | ${physicalBinary.offset}; the offset bits never change.`;
    }
    case 'paging.trap': {
      const { pid, address, size, pages, page, insideLastPage } = event.params;
      if (technical) {
        const why = insideLastPage
          ? `It falls inside page ${page}, which ${P(pid)} owns, but past the end of the process: those bytes are the unused tail of the last page.`
          : `It would be in page ${page}, but ${P(pid)} only has pages 0 to ${pages - 1}.`;
        return `Trap! ${P(pid)} tries to use address ${address}, but it is only ${bytes(size)} long (valid addresses are 0 to ${size - 1}). ${why} The OS stops the access.`;
      }
      const why = insideLastPage
        ? `It falls on tile ${page}, but in its blank tail, past the end of the picture.`
        : `It would be on tile ${page}, but ${P(pid)} only has tiles 0 to ${pages - 1}.`;
      return `Trap! Someone looks for spot ${address} of ${P(pid)}, but the poster is only ${bytes(size)} (spots 0 to ${size - 1}). ${why} The OS stops the access.`;
    }

    case 'segmentation.init': {
      const { memorySize, osSize, strategy } = event.params;
      if (technical) {
        const os = osSize > 0 ? ` The operating system uses the first ${bytes(osSize)}.` : '';
        return `Memory has ${bytes(memorySize)}.${os} Each segment of a process is placed in its own contiguous block with ${STRATEGY_NAME[strategy]}.`;
      }
      const os = osSize > 0 ? ` The first ${bytes(osSize)} are reserved for the operating system.` : '';
      return `The shelf (memory) is ${bytes(memorySize)} long.${os} Each client (a process) brings labelled boxes (segments), and every box gets its own gap, chosen with ${STRATEGY_NAME[strategy]}.`;
    }
    case 'segmentation.place': {
      const { pid, segment, name, size, base, strategy, hole, fitting, tie } = event.params;
      if (technical) {
        return `${P(pid)}'s segment ${segment} (${name}, ${bytes(size)}): ${fitReason(strategy, hole, fitting, tie, bytes, w)} Its base is ${base} and its limit is ${size}.`;
      }
      return `${P(pid)}'s box #${segment} (${name}, ${bytes(size)}): ${fitReason(strategy, hole, fitting, tie, bytes, w)} It starts at ${base} (its base) and is ${size} long (its limit).`;
    }
    case 'segmentation.allocate': {
      const { pid, segments, totalSize } = event.params;
      if (technical) {
        const which = segments === 1 ? 'Its only segment is' : `All ${segments} segments are`;
        return `${which} in memory (${bytes(totalSize)} in total), so ${P(pid)} is allocated. Its segment table records each segment's base and limit.`;
      }
      const which = segments === 1 ? 'Their only box is' : `All ${segments} boxes are`;
      return `${which} on the shelf (${bytes(totalSize)} in total), so ${P(pid)} is stored. Their box list (segment table) records where each box starts and how long it is.`;
    }
    case 'segmentation.allocateFailed': {
      const { pid, segment, name, size, strategy, reason, totalFree, largestHole, rolledBack } = event.params;
      const n = rolledBack.length;
      if (technical) {
        const undo =
          n === 0
            ? 'Nothing is allocated.'
            : `The ${words(rolledBack)} ${plural(n, 'segment had', 'segments had')} already been placed, but ${plural(n, 'it is', 'they are')} undone: a process gets all of its segments or none of them.`;
        return `${P(pid)}'s segment ${segment} (${name}, ${bytes(size)}) does not fit: ${STRATEGY_NAME[strategy]} finds no hole big enough, so the allocation fails. ${undo} ${failureReason(reason, size, totalFree, largestHole, bytes, style)}`;
      }
      const undo =
        n === 0
          ? 'Nothing is stored.'
          : `The ${words(rolledBack)} ${plural(n, 'box was', 'boxes were')} already on the shelf, but ${plural(n, 'it is', 'they are')} taken back off: a client stores all of their boxes or none of them.`;
      return `${P(pid)}'s box #${segment} (${name}, ${bytes(size)}) does not fit: ${STRATEGY_NAME[strategy]} finds no gap big enough, so the request fails. ${undo} ${failureReason(reason, size, totalFree, largestHole, bytes, style)}`;
    }
    case 'segmentation.free': {
      const { pid, segments } = event.params;
      if (technical) {
        const list = words(segments.map((s) => `${s.name} (${bytes(s.limit)} at ${s.base})`));
        return `${P(pid)} leaves. Its ${plural(segments.length, 'segment', 'segments')} ${list} ${plural(segments.length, 'becomes', 'become')} free and ${plural(segments.length, 'merges', 'merge')} with any free neighbours. Its segment table is removed.`;
      }
      const list = words(segments.map((s) => `${s.name} (${bytes(s.limit)} at ${s.base})`));
      return `${P(pid)} collects their ${plural(segments.length, 'box', 'boxes')}: ${list}. That space becomes free and merges with any free neighbours. Their box list is thrown away.`;
    }
    case 'segmentation.compact':
      return technical
        ? `${compactText(event.params.moves, event.params.free, bytes, style)} Segment tables are updated with the new bases.`
        : `${compactText(event.params.moves, event.params.free, bytes, style)} The box lists are updated with the new starting positions (bases).`;
    case 'segmentation.translate': {
      const { pid, segment, name, offset, base, limit, physical } = event.params;
      if (technical) {
        return `${P(pid)} accesses (segment ${segment}, offset ${offset}). Segment ${segment} is ${name}, with base ${base} and limit ${limit}. The offset is less than the limit, so the access is allowed: physical address = ${base} + ${offset} = ${physical}.`;
      }
      return `${P(pid)} reaches ${offset} bytes into box #${segment} (${name}). The box list says that box starts at ${base} and is ${limit} long. ${offset} is less than ${limit}, so the hand stays inside the box: on the shelf that is ${base} + ${offset} = ${physical} (the physical address).`;
    }
    case 'segmentation.fault': {
      const { pid, segment, name, offset, limit } = event.params;
      if (technical) {
        return `Segmentation fault! ${P(pid)} accesses offset ${offset} of segment ${segment} (${name}), but its limit is ${limit}, so valid offsets are 0 to ${limit - 1}. The hardware traps and the OS stops the access.`;
      }
      return `Segmentation fault! ${P(pid)} reaches ${offset} bytes into box #${segment} (${name}), but that box is only ${limit} long (0 to ${limit - 1}). The hand would come out of the box and grab someone else's things, so the hardware traps and the OS stops it.`;
    }
    case 'segmentation.invalidSegment': {
      const { pid, segment, segmentCount } = event.params;
      if (technical) {
        const valid = segmentCount === 1 ? 'only segment 0' : `segments 0 to ${segmentCount - 1}`;
        return `Trap! ${P(pid)} asks for segment ${segment}, but its segment table has ${valid}. The OS stops the access.`;
      }
      const valid = segmentCount === 1 ? 'only box #0' : `boxes #0 to #${segmentCount - 1}`;
      return `Trap! ${P(pid)} asks for box #${segment}, but their box list has ${valid}. The OS stops the access.`;
    }
  }
}

/** Everything the narrator says about one memory step: one sentence per event. */
export function describeMemoryStep(step: { readonly events: readonly MemoryEvent[] }, style: MemoryStyle = 'technical'): string[] {
  return step.events.map((e) => describeMemoryEvent(e, style));
}
