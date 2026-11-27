# Legacy components (salvaged, not yet adapted)

Kept per CLAUDE.md §8 as a starting point. They are **excluded from type-checking**
(see `tsconfig.app.json`) and are not imported anywhere. When a component is adapted,
translate it to English, wire it to `src/core` types and move it into `src/ui/`.

- `components/GanttChart.tsx`, `ReadyQueueVisualizer.tsx`, `PcbTable.tsx`,
  `SimulationControls.tsx`, `KernelLogs.tsx` (→ narrator), `CpuCoreVisualizer.tsx`
- `components/FrameGrid.tsx` — frame-grid visual extracted from the old `VmScreenColumn.tsx`
- `components/AppCard*.tsx` + `engine/profiles.ts` — the "app symptoms" story-skin idea
- `engine/types.ts`, `engine/scheduler.ts` — old types/ordering the components depend on
  (virtual-memory fields removed); the real engine will be rewritten in `src/core`
- `legacy.css` — the retro CSS classes (`retro-*`, `ram-cell`) these components use
