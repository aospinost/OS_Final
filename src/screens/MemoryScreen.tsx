/**
 * Memory Lab (CLAUDE.md §5): contiguous allocation, paging and segmentation,
 * each with the same step controls and narrator as the Scheduling Lab.
 * No virtual memory: a process is placed completely or the request fails.
 * The active tab keeps its whole scenario in the URL (see state/memoryShare.ts).
 */
import { useState } from 'react';
import { readMemoryShare, type MemoryTab } from '../state/memoryShare';
import { readQuery } from '../state/query';
import { routeHref } from '../state/route';
import { HeaderTools } from '../ui/HeaderTools';
import { ContiguousTab } from './memory/ContiguousTab';
import { PagingTab } from './memory/PagingTab';
import { SegmentationTab } from './memory/SegmentationTab';

const TABS: readonly { id: MemoryTab; label: string; metaphor: string }[] = [
  { id: 'contiguous', label: 'Contiguous', metaphor: 'parking street' },
  { id: 'paging', label: 'Paging', metaphor: 'poster tiles' },
  { id: 'segmentation', label: 'Segmentation', metaphor: 'boxes on a shelf' },
];

export function MemoryScreen() {
  const [shared] = useState(() => readMemoryShare(readQuery()));
  const [tab, setTab] = useState<MemoryTab>(shared.tab);
  const [technical, setTechnical] = useState(shared.technical);

  // Only the tab named in the link starts from the shared scenario.
  const initialFor = (t: MemoryTab) =>
    t !== shared.tab
      ? {}
      : { rows: shared.rows, presetId: shared.presetId, tick: shared.tick, focus: shared.focus };

  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-200 bg-white px-4 py-2">
        <a
          href={routeHref('home')}
          className="rounded font-semibold text-indigo-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          ← Home
        </a>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900">Memory Allocation · Lab</h1>
        <div role="tablist" aria-label="Allocation method" className="flex rounded-lg border border-slate-300 bg-slate-100 p-0.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls="memory-tabpanel"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                tab === t.id ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-700 hover:bg-white'
              }`}
            >
              {t.label}
              <span className={`ml-1 hidden text-xs font-normal sm:inline ${tab === t.id ? 'text-indigo-100' : 'text-slate-500'}`}>
                · {t.metaphor}
              </span>
            </button>
          ))}
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={technical}
            onChange={(e) => setTechnical(e.target.checked)}
            className="h-4 w-4 accent-indigo-600"
          />
          Show technical names
        </label>
        <HeaderTools />
      </header>

      <div id="memory-tabpanel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="p-3">
        {tab === 'contiguous' && (
          <ContiguousTab technical={technical} initial={{ ...initialFor('contiguous'), settings: shared.contiguous }} />
        )}
        {tab === 'paging' && <PagingTab technical={technical} initial={{ ...initialFor('paging'), settings: shared.paging }} />}
        {tab === 'segmentation' && (
          <SegmentationTab technical={technical} initial={{ ...initialFor('segmentation'), settings: shared.segmentation }} />
        )}
      </div>
    </div>
  );
}
