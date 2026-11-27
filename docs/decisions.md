# Decisions

Conventions not fixed by `CLAUDE.md`. Each one is the rule the code follows and the tests check.

## CPU scheduling engine (Phase 1, 2026-11-27)

### Time model
- **Tick `t` is the interval `[t, t+1)`.** Snapshot `t` shows what the CPU does during that interval. Its `events` explain what happened at the boundary `t`.
- **Order of operations at each boundary `t`:**
  1. the running process completes if it has no time left;
  2. periodic work (aging, MFQ boost);
  3. arrivals at `t` join the ready queue(s), in PID order;
  4. preemption or quantum-expiry check for the running process;
  5. dispatch if the CPU is free;
  6. the CPU executes one tick.

  This order gives the CLAUDE.md RR rule: a new arrival is enqueued before the process whose quantum just expired.
- `remaining`, `waitedSoFar` and `currentWait` in a snapshot are values at the **end** of that tick.
- The timeline has one snapshot per tick plus a **final snapshot** at `endTime` with `cpu: null`.
- There is a `maxTicks` safety limit (default 10 000). If the run hits it, it is marked `truncated`. Metrics then average only over the processes that completed.

### Process identity
- A PID is an **integer** and is displayed as `P<pid>`. "Lower PID" means numerically lower, so P2 comes before P10.

### Context switches
- A **context switch** is counted when the CPU is given to a process different from the last process dispatched. The first dispatch of the run is not a switch. An idle gap in between does not matter: P1, then idle, then P2 counts as one switch. A process that is re-dispatched right after itself is not a switch (RR renewal, MFQ demotion of a process that is alone).
- Switches are counted even when the overhead is 0. The overhead ticks (`contextSwitch > 0`) happen **after** the dispatch decision. During them the incoming process is reserved (no preemption checks), it is not executing, and it counts as **waiting**. Its quantum starts only after the switch.
- **Response time** is measured to the first tick the process actually **executes**, not to the start of its context switch.
- **CPU utilization** = ticks executing processes ÷ elapsed time from **0** to the end. Idle ticks (including idle before the first arrival) and switch ticks are not useful work.

### Queue display
- For SJF, SRTF and Priority, the ready queue is shown **sorted in pick order** (key, then arrival, then PID). FCFS, RR and MFQ levels are shown in true FIFO order.

### SRTF / preemptive Priority
- When a process is preempted, it goes back into the ready set. Since these algorithms pick by key, its position does not matter.
- When a newcomer arrives and is *not* strictly better, the engine emits a `*.keep` event so the narrator can explain why there was no preemption. It is emitted only on ticks with arrivals, to avoid noise.

### Priority aging (optional)
- Config: `aging: { interval }`. After every `interval` **consecutive** ticks a process spends in the ready queue, its *effective* priority number drops by 1. It never goes below 0.
- The aged priority **is kept** until the process finishes. It is not reset when the process runs. This avoids constant ping-pong between processes in preemptive mode.
- The waiting counter restarts whenever the process leaves the ready queue (dispatched, or re-queued after preemption).
- Aging is applied at the start of a boundary, before arrivals and before the preemption check. So an aged process can preempt at that same boundary (only if it is now strictly better).
- The snapshot shows both `priority` (base) and `effectivePriority`.

### MFQ
- **Quantum expiry beats preemption.** If a process's quantum expires at the same boundary that a higher-level process appears, it is **demoted** (it did use its full quantum).
- A process preempted by a higher level gets a **fresh full quantum** the next time it is dispatched. Its unused quantum is not remembered.
- A process that is alone is still demoted when it uses its full quantum. It is then re-dispatched from the lower level with no context switch.
- If the **bottom level has a quantum** (custom configs), expiry there sends the process to the tail of the bottom level. If nobody else is waiting, it continues with a fresh quantum.
- **Boost** (`boostInterval: N`, off by default) runs at every boundary `t > 0` with `t % N == 0`. Processes in lower levels move to the tail of Level 0, behind processes already there and ahead of new arrivals at that boundary. The running process stays on the CPU, is moved to Level 0 and gets a fresh Level-0 quantum.

### Validation
- `simulate()` throws `SimulationInputError` for these inputs:
  - duplicate PIDs
  - non-integer or negative arrival
  - burst < 1
  - negative priority
  - missing priority under a Priority algorithm
  - quantum < 1
  - no MFQ levels
  - aging or boost interval < 1
  - negative context-switch time

  The messages are plain English so the UI can show them.

### Code layout
- Priority NP and Priority P share one file (`algorithms/priority.ts`). They differ only in whether `shouldPreempt` can return true.
- `policy.ts` defines the contract between the generic tick engine and each algorithm. Algorithm-specific state (MFQ levels, effective priorities) lives inside the policy.
- `narration.ts` (`describeEvent`) is the only place where English sentences are written.

## Memory allocation engine (Phase 3, 2026-11-27)

No virtual memory anywhere (CLAUDE.md §2). A process is placed completely when it is allocated. If it does not fit, the allocation fails and stays failed. Nothing is ever moved out of memory.

### Timeline model (same pattern as scheduling)
- `simulateContiguous`, `simulatePaging` and `simulateSegmentation` are pure. Each takes a config and an ordered list of operations and returns a timeline of **steps**. Memory has no clock, so a step is one operation, not a tick.
- `steps[0]` is the initial state, with an `*.init` event. `steps[i]` is the state **after** operation `i − 1`. Each step has the full memory picture (blocks or frames, tables), metrics, and structured narrator events.
- `narration.ts` (`describeMemoryEvent`, `describeMemoryStep`) is the only place where the English sentences are written, next to the scheduling formatter.

### Units
- **Contiguous** sizes and addresses are in **KB** (CLAUDE.md says KB).
- **Paging and segmentation** are in **bytes**, because they translate byte addresses. The shared contiguous primitives have no unit; only the narrator adds one.

### Contiguous allocation
- **Holes are derived, never stored.** They are the gaps between placed blocks (and after the OS region). So coalescing is automatic, and two holes can never sit side by side.
- A process is placed at the **start (lowest address) of the chosen hole**.
- **Ties** (Best Fit or Worst Fit with equal hole sizes) go to the lowest address, and the event says a tie happened. First Fit cannot tie.
- **Failure reason** is judged when the request is made:
  - `external-fragmentation` if total free ≥ request, but no single hole is big enough. A request equal to the total free memory but split across holes counts as this.
  - `insufficient-memory` otherwise. This includes a full memory and a request larger than all user memory.
- Freeing reports which neighbours it merged with: `none`, `previous`, `next` or `both`. The start and end of memory and the OS region are never holes.
- **Compaction is an operation** (`{ kind: 'compact' }`) in the same list as `allocate` and `free`, so it shows up in the timeline. Blocks keep their **relative order** and slide toward address 0 (just after the OS). The event lists every block that moved (`from`, `to`) so the UI can animate it. Blocks already in place do not move. Compacting already-compact memory is allowed and says that nothing moved.
- Failed allocations are **not retried** automatically, and compaction never happens by itself. To retry, add the allocate operation again later in the list.
- `compareFitStrategies(config, ops)` runs the same operations under all three strategies and returns the final metrics of each (including failures). It is for compare mode and the "make Best Fit fail where First Fit succeeds" puzzle.

### Paging
- Page size must be a power of 2 and **≥ 2**. Memory size must be a power of 2 and hold **at least two frames**. This keeps both parts of the binary address at least 1 bit wide.
- The OS can reserve the first `osFrames` frames (default 0). At least one frame must stay free for processes.
- **Random placement** (`{ kind: 'random', seed }`) uses a seeded PRNG (mulberry32). It is created **once per timeline**, so later allocations keep using the same random sequence. It picks distinct free frames uniformly (a partial Fisher–Yates shuffle). Page *i* goes to the *i*-th frame picked. Math.random is never used.
- **Translation is an operation** (`{ kind: 'translate', pid, address }`) so it can be stepped through and narrated. `translatePageAddress()` is also exported as a pure function, so the UI can translate on the fly.
- **Binary display:** the page number and the frame number use the **same width**, `ceil(log2(frames))` bits. A process can never have more pages than there are frames, so this is always enough. Logical and physical addresses then line up bit for bit. The offset uses `log2(pageSize)` bits.
- **Trap:** any address ≥ the process size traps (`beyond-process-size`). This includes addresses inside the unused tail of the last page; `insideLastPage` marks them so the narrator can link them to internal fragmentation. The trap is never called a "page fault".
- A paging allocation **never** fails because of external fragmentation: any free frames will do. The narrator says this.

### Segmentation
- A process lists named segments. A segment's **number** is its index in that list. Names must be unique within a process.
- Segments are placed **in list order**, each with the selected fit strategy. Every segment sees the memory left after the earlier ones are placed.
- **All or nothing:** if any segment does not fit, the segments already placed for that process are **undone**. The process is not allocated and the failure counts once. The event names the segment that failed and the ones that were undone. The failure reason is judged for the failing segment, against memory at that moment (earlier segments still placed).
- Logical address = (segment number, offset). Two traps:
  - `offset ≥ limit` → **segmentation fault** (offset = limit is already out of bounds);
  - a segment number not in the table → `invalid-segment` trap.
- Compaction works as in contiguous allocation and moves each segment on its own. Segment table bases are always read from the current placement, so after compaction they show the new addresses.

### Requests that do not make sense right now
- These are **not errors**; they become narrated steps, because the user edits the operation list and the order matters:
  - allocating a PID that is already in memory → `memory.alreadyAllocated`; the request is ignored and does not count as a failure;
  - freeing or translating for a PID that is not in memory → `memory.notAllocated`. This includes a PID whose allocation failed.
- Bad input throws `MemoryInputError` with a plain-English message:
  - non-whole sizes, PIDs or addresses;
  - an OS region that fills all of memory;
  - page or memory sizes that are not powers of 2;
  - empty or duplicate segment names;
  - negative offsets or segment numbers.

### Code layout
- `contiguous.ts` exports the shared primitives (`listHoles`, `chooseHole`, `compactMemory`, `layoutBlocks`, `holeMetrics`, validation helpers). `segmentation.ts` reuses them.
- `memory/types.ts` holds every type and the narrator-event map. Like the scheduling types, it is excluded from the coverage gate because it has no logic.

## Memory Lab UI (2026-11-27)

- One screen (`#/memory`) with three tabs; the tab is kept in the hash as `#/memory?tab=contiguous|paging|segmentation`.
- A **step** is one operation (memory has no clock). The shared timeline controls step through `steps[0…n]`; the step strip and the operation editor's step numbers jump there.
- **Contiguous** always runs the same operations under First, Best and Worst Fit side by side (the "race"). The narrator explains one strategy at a time (picked with the toggle or by clicking a street). The scoreboard marks the strategy with the fewest failures so far as "leading"; no badge while all are tied.
- Parking-street metaphor: **1 KB = 1 m**. "Show technical names" switches labels to KB, addresses and "hole".
- Compaction is animated with CSS transitions on each block's position. Blocks are rendered in a fixed DOM order (by PID and segment), because moving a DOM node restarts its entry animation and cancels the slide.
- Paging page-size slider offers powers of 2 giving **2 to 64 frames**, so the frame grid stays readable on a projector.
- Translation panels animate in stages (address → split → table lookup → result). "Try your own" translates any address against the current step's tables with the core's pure `translatePageAddress` / `translateSegmentAddress`; it is not added to the timeline.
- Segment lists are typed as `name size, name size` (`:` or `=` also accepted). A segment's number is its position in the list.

## Compare mode, shareable URLs (2026-11-27)

### Shareable URLs
- The whole scenario lives in the hash after `?`, readable and short: `#/scheduling?preset=convoy&w=0.24_0.3_0.3&a=fcfs&b=sjf-np&t=0`. Formats are documented at the top of `src/state/schedulingShare.ts` and `src/state/memoryShare.ts`.
- Fields are joined with `.` and lists with `_`; every user-typed field is escaped so only letters, digits and `%XX` remain (numbers stay readable).
- Screens keep the hash equal to their state with `history.replaceState` (no history entry per tick, no `hashchange`). So "Copy link" simply copies the address bar.
- A real navigation (clicked link, back/forward, pasted URL) fires `hashchange`; the app then **remounts** the screen, which reads its starting state from the hash. Missing or invalid parts fall back to the first preset or the defaults; invalid table cells are kept as text and shown as normal input errors.
- Only the scenario, step/tick, technical names and narrated strategy are shared. UI details (open log, decimal/binary toggle) are not.

### Compare mode (scheduling)
- Two algorithms run on the same workload with **one shared clock** (the tick runs to the later end) and **one shared Gantt time axis**.
- The scoreboard shows values "so far" while playing and marks the better side per metric only when both runs are finished, because partial averages cover different processes. Lower is better for times and switches, higher for CPU utilization; differences below 0.001 are ties.

### Presenter mode (removed)
- Built and then removed at the project owner's request: no presenter mode, no `present` URL flag, no P/E/? shortcuts. Timeline keys remain: Space, ←/→, R/Home, End (ignored while typing in a field).

### Demo scenarios
- Defined in `src/state/demos.ts` with the same encoders as "Copy link", and tested so every link opens an error-free scenario at the intended event.

## Redesign: 2005 look, metaphor language everywhere (2026-11-27)

- **Look.** A mid-2000s educational website, on purpose: Verdana/Trebuchet, a glossy blue banner, navigation tabs, boxes with gradient title bars, glossy buttons (green Play, orange Demo scenarios), square bevelled inputs, yellow "note" boxes, a centred page on a pale blue background. Implemented by remapping Tailwind tokens (fonts, radii, the indigo scale) and a few component classes in `src/index.css`, so existing utilities pick it up.
- **Intro window per module.** Scheduling, Contiguous, Paging and Segmentation each open with a short XP-style "Welcome" window (what the module is, the metaphor, one "try this"). It comes back every visit unless "Don't show this again" is ticked (stored in `localStorage`); "What is this?" reopens it.
- **Metaphor words in the editors.** With technical names off, the scheduling table speaks coffee shop (Customer, Walks in at, Order takes, VIP no., Kitchen timer, Floors) and the memory editors speak each tab's metaphor (Car parks / Car leaves / Tow truck; Hang poster / Take down / Find spot; Store boxes / Collect boxes / Reach into box). Values and URLs are identical in both modes. The "Show technical names" checkbox moved to the page bar so it clearly applies to the whole lab.
- **Narrator.** One component for every lab: a drawn character with a speech bubble for the current moment, and "the story so far" log below it, always visible, with the current line highlighted and every line clickable. `describeEvent`/`describeTick` take `technical`, and `describeMemoryEvent`/`describeMemoryStep` take a style (`technical`, `street`, `poster`, `shelf`). Metaphor sentences still name the OS term in brackets, e.g. "(preemption)", "(internal fragmentation)", so the two vocabularies stay linked.
- **Drawings.** Customers and the barista are drawn people, and their faces show their mood. Processes on the street are cars (body, cabin, wheels). Posters are pictures cut into tiles, and each frame on the wall shows the matching piece. Segments are cardboard boxes with labels on a wooden shelf. Technical mode keeps plain labelled blocks.
- **Removed as clutter.** The step-chip strip in the Memory Lab, since the narrator log and the numbered editor rows already let you jump to a step. Also the separate CPU and ready-queue panels next to the coffee shop in the single-algorithm view, since the shop already shows both and compare mode still has them. The Gantt chart and metrics table keep technical labels (P1…), because they are the "numbers" representation.
