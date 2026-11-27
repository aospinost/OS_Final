# Prompts for Claude Code — paste one phase per session

How to use:
1. Put `CLAUDE.md` in the repository root (it is read automatically).
2. Open Claude Code in the repo root. Start each phase in a **fresh session** (`/clear`).
3. For Phase 0, press **Shift+Tab** to enter plan mode first, review the plan, then approve.
4. After each phase: run the site yourself (`npm run dev`), skim the diff, and only then move on.
5. Tell your partner about the plan before Phase 0, since it moves and deletes their files (they stay in git history).

---

## Phase 0 — Clean up, restructure, deploy an empty shell (≈1 session)

```
Read CLAUDE.md completely. Then:
1. Use branch `andres`.
2. Move the Vite/React app out of "proyecto final/" to the repository root, per CLAUDE.md §3 layout.
3. Apply the legacy salvage policy in CLAUDE.md §8: delete what it says to delete; move components it says to reuse into src/ui/legacy/ untouched for now. List exactly what you deleted.
4. Set up Vitest, `.node-version`, `.gitignore`, `wrangler.jsonc` and package scripts exactly as in CLAUDE.md §7 (use today's date for compatibility_date). Add the virtual environment to the .gitignore and set it up as well.
5. Replace App with a minimal Home screen (English only) that links to empty "Scheduling" and "Memory" screens (hash-based routing, no router library).
6. Verify `npm run build` and `npm test` pass and `npx wrangler deploy --dry-run` succeeds.
Commit in small steps. Then give me the exact Cloudflare dashboard settings to connect the repo.
```

## Phase 1 — Scheduling core engine, test-first (≈1 session)

```
Implement src/core/scheduling per CLAUDE.md §4.1–4.3. Test-first:
1. Write the golden tests from §4.3 and the extra edge-case tests listed there. Confirm they fail.
2. Implement simulate() returning a full per-tick Timeline with structured narrator events, then FCFS, SJF-NP, SRTF, RR, Priority (NP and P, optional aging) and MFQ, one file each.
3. Implement metrics.ts.
No UI in this phase. Done = all tests pass, build passes, no `any` in src/core. Summarize every convention you had to decide that wasn't in CLAUDE.md, and record it in docs/decisions.md.
```

## Phase 2 — Scheduling Lab screen (≈1–2 sessions)

```
Build the Scheduling Lab screen (CLAUDE.md §5, features 1–3) on top of src/core/scheduling:
- Editable process table with presets, including the golden-test workloads.
- Algorithm picker with quantum, MFQ and aging settings shown only when relevant.
- Gantt chart, ready queue(s) (MFQ shows one lane per level), CPU view, metrics table, narrator panel.
- Timeline controls: play, pause, step, step back, scrub bar, speed.
- Coffee-shop metaphor view with a "show technical names" toggle.
Reuse and adapt components from src/ui/legacy (translating all their Spanish text, comments and identifiers to English), then delete that folder when nothing imports it.
Check it in the dev server at 1280×720. Build and tests must pass.
```

## Phase 3 — Memory core engine, test-first (≈1 session)

```
Implement src/core/memory (contiguous, paging, segmentation) per CLAUDE.md §4.4. Write the tests first, covering every fit strategy, ties, coalescing, external-fragmentation failure vs. out-of-memory, compaction, page translation (decimal and binary), internal fragmentation, segment table translation and every trap. Same timeline + narrator pattern as scheduling. Nothing related to virtual memory (CLAUDE.md §2). No UI. Record decisions in docs/decisions.md.
```

## Phase 4 — Memory Lab screens (≈1–2 sessions)

```
Build the Memory Lab with three tabs: Contiguous (parking-street metaphor; First/Best/Worst Fit side-by-side race on the same request sequence; animated compaction), Paging (tiles into frames; page table; address-translation animation with decimal/binary toggle; page-size slider), Segmentation (labelled boxes; segment table; out-of-bounds offset → segmentation-fault animation). Same timeline controls and narrator as scheduling. Check each tab in the dev server.
```

## Phase 5 — Demo features (≈1 session)

```
Implement CLAUDE.md §5 features 4–6: compare mode for scheduling (two algorithms on the same workload, side-by-side scoreboards), shareable URLs (scenario + screen + tick in the hash, with a "copy link" button), and presenter mode (large fonts, high contrast, keyboard shortcuts). Add a "Demo scenarios" menu with links for: convoy effect (FCFS), SJF vs RR response time, starvation under Priority (with and without aging), MFQ demotion, external fragmentation in First Fit, paging translation, segmentation fault.
```

## Phase 6 — Intro and Challenge screens (only if time allows)

```
Implement CLAUDE.md §5 features 7–8: short guided Intro screens (one concept each), then Challenges: predict-then-reveal Gantt, "you are the scheduler" game scored against the optimal schedule, and the reverse puzzles listed in §5. Reuse the core engines; no new simulation logic in the UI.
```

## Phase 7 — Final check before the presentation

```
Do a release review: run build and tests; open every screen and every demo link in the dev server; search the whole codebase for leftover Spanish text (UI, comments, identifiers) and translate it to English; proofread all narrator explanations; check there are no references to page faults, swap, page replacement or virtual memory anywhere in the UI or i18n files; check that the layout works at 1280×720 and on a phone in landscape. Fix what you find, then open a PR from `andres` to `main` summarizing the project.
```
