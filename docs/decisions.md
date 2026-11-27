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
