# OS Simulator — Project Spec for Claude Code

This file is the source of truth for this repository. Read it fully before every task. If a request conflicts with this file, stop and ask.

## 1. What we are building

A **PhET-style interactive web simulator** that teaches Operating Systems algorithms to someone who knows **nothing** about them. It is the final project for the Operating Systems course (Universidad del Rosario, Prof. Pedro Wightman) and will be **demonstrated live** from a public URL hosted on **Cloudflare Workers (static assets)**, deployed automatically from this GitHub repo.

Design principles (PhET):
- Play first, theory second. Few, obvious controls. Every change gives immediate visual feedback.
- Multiple linked representations of the same idea (metaphor view ⇄ technical view ⇄ numbers).
- Each topic has three screens: **Intro** (one concept, almost no controls) → **Lab** (all controls) → **Challenge** (game/puzzle).
- Every decision the simulator makes is **explained in plain language** by a narrator panel ("why did this happen?").

## 2. Scope

### In scope
**CPU scheduling** (CPU bursts only, no I/O):
- FCFS (baseline/reference)
- SJF non-preemptive (SJF-NP)
- SJF preemptive / Shortest Remaining Time First (SJF-P / SRTF)
- Round Robin (configurable quantum)
- Priority — non-preemptive AND preemptive (optional aging toggle)
- Multilevel Feedback Queue (MFQ)

**Main memory allocation** (no virtual memory):
- Contiguous allocation: First Fit, Best Fit, Worst Fit, with free/coalescing, external fragmentation, and compaction
- Paging allocation: page table, frames, logical → physical address translation, internal fragmentation
- Segmentation allocation: segment table (base/limit), address translation, out-of-bounds trap

### Explicitly OUT of scope — never implement, never mention in UI
- **Anything about virtual memory**: demand paging, page faults, swap/backing store, page replacement (FIFO/LRU/OPT/Clock), thrashing, working sets, lazy loading.
- If a process does not fit in memory, the allocation **fails** and the UI explains why. It is never swapped out.
- Real-OS monitoring (psutil, real process priorities, real memory loads).
- Backend, accounts, databases. The site is 100% static and client-side.

## 3. Tech stack and repository layout

- Vite + React + TypeScript (strict) + Tailwind CSS v4. Vitest for tests. No other UI framework.
- Keep dependencies minimal. Ask before adding any runtime dependency besides `lucide-react`.
- The app lives at the **repository root** (not in a subfolder; no spaces in any path).

```
/
├─ CLAUDE.md
├─ wrangler.jsonc            # Cloudflare Workers static-assets config
├─ .node-version             # 22
├─ package.json / vite.config.ts / tsconfig*.json / index.html
├─ docs/                     # notes, prompts, legacy-code notes
└─ src/
   ├─ core/                  # PURE TypeScript. No React, no DOM, no Math.random without a seed.
   │  ├─ scheduling/
   │  │  ├─ types.ts
   │  │  ├─ algorithms/      # one file per algorithm
   │  │  ├─ simulate.ts      # simulate(processes, config) -> Timeline
   │  │  └─ metrics.ts
   │  ├─ memory/
   │  │  ├─ contiguous.ts
   │  │  ├─ paging.ts
   │  │  └─ segmentation.ts
   │  └─ narration.ts        # structured narrator events -> plain-English explanations
   ├─ ui/                    # reusable React components (Gantt, queues, memory bar, tables...)
   ├─ screens/               # Home, Scheduling{Intro,Lab,Challenge}, Memory{...}
   ├─ state/                 # URL share-state encode/decode
   └─ main.tsx / App.tsx
```

## 4. Core engine rules (correctness matters more than visuals)

### 4.1 Architecture
- `simulate()` is a **pure function** that precomputes the **entire run** as an array of per-tick snapshots (`Timeline`). The UI never mutates simulation state; it only chooses which tick to display. This gives play/pause/step/**rewind**/scrub for free and makes everything testable.
- Each snapshot contains: tick, running process (or idle), every queue's contents in order, per-process state, the Gantt so far, and a list of narrator events explaining what happened at that tick and **why**.
- Narrator events are structured data (`{ type: 'srtf.preempt', params: {...} }`) produced by the core; a single formatter in `narration.ts` turns them into plain-English sentences. This keeps the core testable and the wording in one place.

### 4.2 Scheduling conventions (state these in the UI help, too)
- Discrete time. A process with arrival time `t` can be scheduled at tick `t`.
- **Tie-breaking everywhere**: earlier arrival first, then lower PID.
- **Priority**: lower number = higher priority. Show this clearly in the UI.
- **Preemption** (SRTF, preemptive Priority) happens only when the newcomer is **strictly** better.
- **Round Robin**: when a quantum expires at the same tick a new process arrives, the **new arrival enters the ready queue before** the preempted process. If the ready queue is empty when the quantum expires, the same process continues with a fresh quantum.
- **MFQ** (configurable; default 3 levels): Q0 = RR q=2, Q1 = RR q=4, Q2 = FCFS. New processes enter Q0. A process that uses its full quantum is demoted one level. A process in a lower level is preempted when a process arrives at a higher level; the preempted process goes to the tail of its **current** level. Optional periodic priority boost (all processes back to Q0 every N ticks), off by default.
- Optional context-switch overhead (default 0 ticks), shown as a hatched block in the Gantt when > 0.
- Metrics per process: completion time; **turnaround = completion − arrival**; **waiting = turnaround − burst**; **response = first time on CPU − arrival**. Averages are computed **only over completed processes**. Also report CPU utilization and number of context switches.

### 4.3 Required golden tests (Silberschatz examples — must pass exactly)
| Case | Input (PID: arrival, burst[, priority]) | Expected avg waiting time |
|---|---|---|
| FCFS | P1:0,24 · P2:0,3 · P3:0,3 | 17 |
| SJF-NP | P1:0,6 · P2:0,8 · P3:0,7 · P4:0,3 | 7 |
| SRTF | P1:0,8 · P2:1,4 · P3:2,9 · P4:3,5 | 6.5 |
| RR q=4 | P1:0,24 · P2:0,3 · P3:0,3 | 17/3 ≈ 5.67 |
| Priority NP | P1:0,10,3 · P2:0,1,1 · P3:0,2,4 · P4:0,1,5 · P5:0,5,2 | 8.2 |

Also add hand-verified tests for: preemptive Priority, MFQ demotion and preemption, RR arrival/expiry tie, idle gaps (no process arrived yet), and identical arrivals (tie-break by PID).

### 4.4 Memory conventions
**Contiguous**
- Memory has a total size (KB) with an optional OS region at address 0.
- Input is an ordered list of operations: `allocate(pid, size)` / `free(pid)`.
- First Fit = lowest-address hole that fits. Best Fit = smallest hole that fits. Worst Fit = largest hole. Ties → lowest address.
- Freeing coalesces adjacent holes. Allocation failure must report whether it is **external fragmentation** (total free ≥ request, but no single hole fits) or a true lack of memory.
- Compaction moves all allocated blocks toward address 0 (animated) and merges free space.
- Metrics: holes count, largest hole, total free, failures per strategy.

**Paging** (allocation only — all pages are loaded at allocation time)
- Page size is a power of 2; frame size = page size.
- Allocation needs `ceil(size / pageSize)` free frames; otherwise it fails (no swapping). Free frames are chosen in ascending frame order unless "random placement (seeded)" is toggled.
- Translation: `page = floor(addr / pageSize)`, `offset = addr mod pageSize`, `physical = frame × pageSize + offset`. Addresses ≥ process size → trap with explanation. Show decimal and binary (page bits | offset bits).
- Internal fragmentation = `pages × pageSize − size`.

**Segmentation**
- A process is a list of named segments (code, data, heap, stack, …) with sizes.
- Each segment is placed contiguously using the selected fit strategy (reuse `contiguous.ts`).
- Segment table = base + limit. Logical address = (segment, offset). If `offset ≥ limit` → **segmentation fault** trap, explained by the narrator.

Write unit tests for every strategy, coalescing, compaction, translation and every trap.

## 5. Presentation layer (what makes it engaging)

Metaphors (toggle "show technical names"):
- Scheduling → **coffee shop**: one barista (CPU), customers (processes), order size (burst), VIP line (priority), kitchen timer (quantum), floors of lines (MFQ levels). A starving customer visibly gets impatient.
- Contiguous → **parking street**: cars of different lengths parking in gaps; "the car doesn't fit even though 40 m are free!" moment for external fragmentation.
- Paging → **poster cut into equal tiles** placed into numbered frames; page table = reassembly map.
- Segmentation → **labelled boxes** of different sizes placed on a shelf.

Features, in priority order:
1. Lab screens with all algorithms, Gantt chart, queue views, metrics table, narrator panel.
2. Timeline controls: play / pause / step / step back / scrub / speed.
3. Editable input table (arrival, burst, priority; or memory requests) **plus** presets that reproduce classic exercises.
4. **Compare mode**: same workload, two algorithms side by side with scoreboards.
5. **Shareable URLs**: full scenario + screen + tick encoded in the URL hash, so a single link opens a prepared demo.
6. ~~Presenter mode~~ — removed at the project owner's request (2026-11-27). Keyboard shortcuts on the timeline stay (Space play/pause, ←/→ step, R reset).
7. Intro screens (one concept each, guided).
8. Challenge screens: **predict-then-reveal** Gantt, **"you are the scheduler"** game scored against the optimum, and reverse puzzles ("make P3 starve under Priority", "create the convoy effect", "make Best Fit fail where First Fit succeeds").

Visual style: a deliberate mid-2000s educational-website look (Verdana, glossy gradient buttons, boxes with gradient title bars, centred page; see `src/index.css`), still readable on a projector. In metaphor mode the scenes are drawn (people, cars, posters, boxes), and the editors and narrator use the metaphor's words. Accessible colors (not color alone to convey meaning), visible focus states, works at 1280×720 and on a phone in landscape.

## 6. Engineering rules
- **English only.** The course is taught in English: all UI text, narrator explanations, code identifiers, comments, tests, commit messages and docs are in English. No language toggle. Translate any Spanish text that comes from legacy code.
- TypeScript strict; no `any` in `src/core`.
- `src/core` must have **no React imports** and be fully covered by Vitest tests.
- Before saying a task is done: `npm run build` and `npm test` both pass, and you have checked the affected screen in the dev server.
- Small, focused commits with clear messages. Work on a feature branch; don't push to `main` without being asked.
- Don't delete legacy code without saying what you are deleting and why. Git history preserves it.
- When unsure about an OS-theory convention, ask rather than guess, and note the decision in `docs/decisions.md`.

## 7. Deployment (Cloudflare Workers + static assets, Git integration)
- `wrangler.jsonc` at repo root:
  ```jsonc
  {
    "$schema": "./node_modules/wrangler/config-schema.json",
    "name": "os-simulator",
    "compatibility_date": "<today's date, YYYY-MM-DD>",
    "assets": {
      "directory": "./dist",
      "not_found_handling": "single-page-application"
    }
  }
  ```
- `wrangler` is a devDependency. Scripts: `dev`, `build` (`tsc -b && vite build`), `test` (`vitest run`), `preview`, `deploy` (`npm run build && wrangler deploy`).
- `.node-version` = `22`. Add `.wrangler` to `.gitignore`.
- Cloudflare dashboard (done by a human): Workers & Pages → Create → Import a repository → this repo; build command `npm run build`; deploy command `npx wrangler deploy`; root directory `/`. Pushes to `main` deploy production; other branches get preview URLs.
- No secrets or environment variables are needed.

## 8. Legacy code (from the previous attempt)
Previously in `proyecto final/`. Salvage policy:
- **Reuse as a starting point (then adapt)**: `GanttChart`, `ReadyQueueVisualizer`, `PcbTable`, `SimulationControls`, `KernelLogs` (→ narrator), `CpuCoreVisualizer`, the frame-grid visual, and the "app symptoms" idea (e.g. audio stuttering when starved) as an optional story skin.
- **Delete**: `os_monitor.py`, `requirements.txt`, old README, `memoryManager.ts` and every FIFO/LRU/swap/page-fault reference, the `mem_stress` scenario, and the app-specific logic inside `kernelEngine.ts`.
- The old engine's tick-by-tick idea is kept, but the logic is rewritten per section 4.
- Legacy code has Spanish UI text, comments and identifiers (e.g. "DIAGRAMA DE GANTT", "Ocioso"). Translate everything you reuse into English.
