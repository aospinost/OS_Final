/**
 * The single place where structured narrator events become plain English
 * (CLAUDE.md §4.1). Written for someone who knows nothing about operating systems.
 * Covers CPU scheduling (`describeEvent`) and memory allocation (`describeMemoryEvent`).
 */
import type { NarratorEvent, Pid, Snapshot, TieBreak } from './scheduling/types';
import type { AllocationFailureReason, BlockMove, FitStrategy, Hole, MemoryEvent, MergeSide } from './memory/types';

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

/* ------------------------------------------------------------------------- */
/* Main-memory allocation                                                     */
/* ------------------------------------------------------------------------- */

const KB = (n: number) => `${n} KB`;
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

/** Why the strategy picked this hole. `unit` formats sizes (KB or bytes). */
function fitReason(
  strategy: FitStrategy,
  hole: Hole,
  fitting: readonly Hole[],
  tie: boolean,
  unit: (n: number) => string,
): string {
  const where = `the hole of ${unit(hole.size)} at address ${hole.start}`;
  let text: string;
  if (strategy === 'first-fit') {
    text = `First Fit scans from the lowest address and takes the first hole that is big enough: ${where}.`;
  } else {
    const kind = strategy === 'best-fit' ? 'smallest' : 'largest';
    const others = fitting.filter((h) => h.start !== hole.start);
    const alternatives =
      others.length === 0
        ? ' It is the only hole big enough.'
        : ` Other holes big enough: ${words(others.map((h) => `${unit(h.size)} at ${h.start}`))}.`;
    text = `${STRATEGY_NAME[strategy]} picks the ${kind} hole that fits: ${where}.${alternatives}`;
  }
  if (tie) text += ' Several holes were equally good, so the one at the lower address wins.';
  return text;
}

function failureReason(
  reason: AllocationFailureReason,
  size: number,
  totalFree: number,
  largestHole: number,
  unit: (n: number) => string,
): string {
  if (reason === 'external-fragmentation') {
    return `This is external fragmentation: ${unit(totalFree)} are free in total, but the largest single hole is only ${unit(largestHole)}. The free space is split into pieces that are each too small. Compaction would fix this.`;
  }
  if (totalFree === 0) return 'There is not enough free memory: memory is completely full.';
  return `There is not enough free memory: only ${unit(totalFree)} are free in total, less than the ${unit(size)} needed.`;
}

const MERGE_TEXT: Record<MergeSide, string> = {
  none: 'It has no free neighbours, so it becomes a hole on its own',
  previous: 'It merges with the free hole just before it',
  next: 'It merges with the free hole just after it',
  both: 'It merges with the free holes on both sides',
};

function compactText(moves: readonly BlockMove[], free: Hole | null, unit: (n: number) => string): string {
  const name = (m: BlockMove) => (m.segment === undefined ? P(m.pid) : `${P(m.pid)}'s ${m.segment} segment`);
  const tail =
    free === null
      ? 'Memory is full, so there is no free space to gather.'
      : `All free memory is now one hole of ${unit(free.size)} at address ${free.start}.`;
  if (moves.length === 0) return `Compaction: every block is already packed toward address 0, so nothing moves. ${tail}`;
  const list = words(moves.map((m) => `${name(m)} from ${m.from} to ${m.to}`));
  return `Compaction: blocks slide toward address 0, keeping their order. Moved ${list}. ${tail}`;
}

export function describeMemoryEvent(event: MemoryEvent): string {
  switch (event.type) {
    case 'memory.alreadyAllocated':
      return `${P(event.params.pid)} is already in memory, so this request is ignored.`;
    case 'memory.notAllocated': {
      const { pid, action } = event.params;
      const what = action === 'free' ? 'There is nothing to free' : 'Its addresses cannot be translated';
      return `${P(pid)} is not in memory (it was never allocated, its allocation failed, or it was freed). ${what}.`;
    }

    case 'contiguous.init': {
      const { totalSize, osSize, strategy } = event.params;
      const os = osSize > 0 ? ` The operating system uses the first ${KB(osSize)}.` : '';
      return `Memory has ${KB(totalSize)}.${os} Each process needs one contiguous block, placed with ${STRATEGY_NAME[strategy]}.`;
    }
    case 'contiguous.allocate': {
      const { pid, size, strategy, start, hole, leftover, fitting, tie } = event.params;
      const rest = leftover === 0 ? 'It fills the hole exactly.' : `A smaller hole of ${KB(leftover)} is left behind.`;
      return `${P(pid)} needs ${KB(size)}. ${fitReason(strategy, hole, fitting, tie, KB)} ${P(pid)} is placed at address ${start}. ${rest}`;
    }
    case 'contiguous.allocateFailed': {
      const { pid, size, strategy, reason, totalFree, largestHole } = event.params;
      return `${P(pid)} needs ${KB(size)}, but ${STRATEGY_NAME[strategy]} finds no hole big enough, so the allocation fails. ${failureReason(reason, size, totalFree, largestHole, KB)}`;
    }
    case 'contiguous.free': {
      const { pid, start, size, merged, hole } = event.params;
      return `${P(pid)} leaves and its ${KB(size)} at address ${start} become free. ${MERGE_TEXT[merged]}. The resulting hole is ${KB(hole.size)} at address ${hole.start}.`;
    }
    case 'contiguous.compact':
      return compactText(event.params.moves, event.params.free, KB);

    case 'paging.init': {
      const { memorySize, pageSize, frames, osFrames, placement } = event.params;
      const os =
        osFrames > 0 ? ` The operating system uses the first ${plural(osFrames, 'frame', `${osFrames} frames`)}.` : '';
      const how = placement === 'random' ? 'chosen at random (with a fixed seed)' : 'chosen in ascending order';
      return `Memory has ${bytes(memorySize)}, cut into ${frames} frames of ${bytes(pageSize)}.${os} A process is cut into pages of the same size; free frames are ${how}.`;
    }
    case 'paging.allocate': {
      const { pid, size, pageSize, pages, frames, internalFragmentation, placement } = event.params;
      const where = frames.map((f, page) => `page ${page} → frame ${f}`).join(', ');
      const how = placement === 'random' ? 'Free frames are picked at random' : 'Free frames are taken in ascending order';
      const frag =
        internalFragmentation === 0
          ? 'The last page is completely used, so there is no internal fragmentation.'
          : `The last page has ${bytes(internalFragmentation)} unused (internal fragmentation = ${pages} × ${pageSize} − ${size}).`;
      return `${P(pid)} needs ${bytes(size)}, which is ${pages} ${plural(pages, 'page', 'pages')} of ${bytes(pageSize)}. ${how}, and they do not need to be next to each other: ${where}. ${frag}`;
    }
    case 'paging.allocateFailed': {
      const { pid, size, pages, freeFrames } = event.params;
      return `${P(pid)} needs ${bytes(size)}, which is ${pages} pages, but only ${freeFrames} ${plural(freeFrames, 'frame is', 'frames are')} free, so the allocation fails. Every page must be in memory at once. Any free frame would do, so this is never caused by external fragmentation.`;
    }
    case 'paging.free': {
      const { pid, frames } = event.params;
      return `${P(pid)} leaves. ${plural(frames.length, 'Frame', 'Frames')} ${words(frames.map(String))} ${plural(frames.length, 'is', 'are')} free again and its page table is removed.`;
    }
    case 'paging.translate': {
      const { pid, address, pageSize, page, offset, frame, physical, logicalBinary, physicalBinary } = event.params;
      return `${P(pid)} accesses logical address ${address}. Page = ${address} ÷ ${pageSize} = ${page}, offset = ${address} mod ${pageSize} = ${offset}. The page table says page ${page} is in frame ${frame}, so the physical address is ${frame} × ${pageSize} + ${offset} = ${physical}. In binary, page | offset = ${logicalBinary.high} | ${logicalBinary.offset} becomes frame | offset = ${physicalBinary.high} | ${physicalBinary.offset}; the offset bits never change.`;
    }
    case 'paging.trap': {
      const { pid, address, size, pages, page, insideLastPage } = event.params;
      const why = insideLastPage
        ? `It falls inside page ${page}, which ${P(pid)} owns, but past the end of the process: those bytes are the unused tail of the last page.`
        : `It would be in page ${page}, but ${P(pid)} only has pages 0 to ${pages - 1}.`;
      return `Trap! ${P(pid)} tries to use address ${address}, but it is only ${bytes(size)} long (valid addresses are 0 to ${size - 1}). ${why} The OS stops the access.`;
    }

    case 'segmentation.init': {
      const { memorySize, osSize, strategy } = event.params;
      const os = osSize > 0 ? ` The operating system uses the first ${bytes(osSize)}.` : '';
      return `Memory has ${bytes(memorySize)}.${os} Each segment of a process is placed in its own contiguous block with ${STRATEGY_NAME[strategy]}.`;
    }
    case 'segmentation.place': {
      const { pid, segment, name, size, base, strategy, hole, fitting, tie } = event.params;
      return `${P(pid)}'s segment ${segment} (${name}, ${bytes(size)}): ${fitReason(strategy, hole, fitting, tie, bytes)} Its base is ${base} and its limit is ${size}.`;
    }
    case 'segmentation.allocate': {
      const { pid, segments, totalSize } = event.params;
      const which = segments === 1 ? 'Its only segment is' : `All ${segments} segments are`;
      return `${which} in memory (${bytes(totalSize)} in total), so ${P(pid)} is allocated. Its segment table records each segment's base and limit.`;
    }
    case 'segmentation.allocateFailed': {
      const { pid, segment, name, size, strategy, reason, totalFree, largestHole, rolledBack } = event.params;
      const n = rolledBack.length;
      const undo =
        n === 0
          ? 'Nothing is allocated.'
          : `The ${words(rolledBack)} ${plural(n, 'segment had', 'segments had')} already been placed, but ${plural(n, 'it is', 'they are')} undone: a process gets all of its segments or none of them.`;
      return `${P(pid)}'s segment ${segment} (${name}, ${bytes(size)}) does not fit: ${STRATEGY_NAME[strategy]} finds no hole big enough, so the allocation fails. ${undo} ${failureReason(reason, size, totalFree, largestHole, bytes)}`;
    }
    case 'segmentation.free': {
      const { pid, segments } = event.params;
      const list = words(segments.map((s) => `${s.name} (${bytes(s.limit)} at ${s.base})`));
      return `${P(pid)} leaves. Its ${plural(segments.length, 'segment', 'segments')} ${list} ${plural(segments.length, 'becomes', 'become')} free and ${plural(segments.length, 'merges', 'merge')} with any free neighbours. Its segment table is removed.`;
    }
    case 'segmentation.compact':
      return `${compactText(event.params.moves, event.params.free, bytes)} Segment tables are updated with the new bases.`;
    case 'segmentation.translate': {
      const { pid, segment, name, offset, base, limit, physical } = event.params;
      return `${P(pid)} accesses (segment ${segment}, offset ${offset}). Segment ${segment} is ${name}, with base ${base} and limit ${limit}. The offset is less than the limit, so the access is allowed: physical address = ${base} + ${offset} = ${physical}.`;
    }
    case 'segmentation.fault': {
      const { pid, segment, name, offset, limit } = event.params;
      return `Segmentation fault! ${P(pid)} accesses offset ${offset} of segment ${segment} (${name}), but its limit is ${limit}, so valid offsets are 0 to ${limit - 1}. The hardware traps and the OS stops the access.`;
    }
    case 'segmentation.invalidSegment': {
      const { pid, segment, segmentCount } = event.params;
      const valid = segmentCount === 1 ? 'only segment 0' : `segments 0 to ${segmentCount - 1}`;
      return `Trap! ${P(pid)} asks for segment ${segment}, but its segment table has ${valid}. The OS stops the access.`;
    }
  }
}

/** Everything the narrator says about one memory step: one sentence per event. */
export function describeMemoryStep(step: { readonly events: readonly MemoryEvent[] }): string[] {
  return step.events.map(describeMemoryEvent);
}
