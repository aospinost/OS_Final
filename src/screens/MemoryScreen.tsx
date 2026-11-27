/**
 * Memory Lab (CLAUDE.md §5): contiguous allocation, paging and segmentation,
 * each with the same step controls and narrator as the Scheduling Lab.
 * No virtual memory: a process is placed completely or the request fails.
 * The active tab keeps its whole scenario in the URL (see state/memoryShare.ts).
 */
import { useState } from 'react';
import { readMemoryShare, type MemoryTab } from '../state/memoryShare';
import { readQuery } from '../state/query';
import { IntroDialog, useIntro, WhatIsThisButton } from '../ui/IntroDialog';
import { SiteLayout, TechnicalToggle } from '../ui/SiteLayout';
import { ContiguousTab } from './memory/ContiguousTab';
import { PagingTab } from './memory/PagingTab';
import { SegmentationTab } from './memory/SegmentationTab';

const TABS: readonly { id: MemoryTab; label: string; metaphor: string }[] = [
  { id: 'contiguous', label: 'Contiguous', metaphor: 'cars on a street' },
  { id: 'paging', label: 'Paging', metaphor: 'posters in frames' },
  { id: 'segmentation', label: 'Segmentation', metaphor: 'boxes on a shelf' },
];

export function MemoryScreen() {
  const [shared] = useState(() => readMemoryShare(readQuery()));
  const [tab, setTab] = useState<MemoryTab>(shared.tab);
  const [technical, setTechnical] = useState(shared.technical);
  const intro = useIntro(tab);

  // Only the tab named in the link starts from the shared scenario.
  const initialFor = (t: MemoryTab) =>
    t !== shared.tab
      ? {}
      : { rows: shared.rows, presetId: shared.presetId, tick: shared.tick, focus: shared.focus };

  return (
    <SiteLayout
      route="memory"
      title="Memory Allocation Lab"
      tools={
        <>
          <TechnicalToggle technical={technical} onChange={setTechnical} />
          <WhatIsThisButton onClick={intro.show} />
        </>
      }
    >
      {intro.open && <IntroDialog id={tab} onClose={intro.close} />}
      {/* Classic folder tabs. */}
      <div role="tablist" aria-label="Allocation method" className="flex items-end gap-1 border-b border-[#8fa9d1] px-3 pt-3">
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={active}
              aria-controls="memory-tabpanel"
              onClick={() => setTab(t.id)}
              className={`-mb-px rounded-t-[5px] border border-[#8fa9d1] px-4 text-sm font-bold ${
                active
                  ? 'border-b-white bg-white py-1.5 text-black shadow-[inset_0_3px_0_#ff9900]'
                  : 'bg-[linear-gradient(180deg,#f6f9fd,#d8e3f3)] py-1 text-[#17458f] hover:bg-[linear-gradient(180deg,#fffbe6,#ffe9a6)]'
              }`}
            >
              {t.label}
              <span className="ml-1 hidden text-xs font-normal text-slate-600 sm:inline">({t.metaphor})</span>
            </button>
          );
        })}
      </div>

      <div id="memory-tabpanel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="p-3">
        {tab === 'contiguous' && (
          <ContiguousTab technical={technical} initial={{ ...initialFor('contiguous'), settings: shared.contiguous }} />
        )}
        {tab === 'paging' && <PagingTab technical={technical} initial={{ ...initialFor('paging'), settings: shared.paging }} />}
        {tab === 'segmentation' && (
          <SegmentationTab technical={technical} initial={{ ...initialFor('segmentation'), settings: shared.segmentation }} />
        )}
      </div>
    </SiteLayout>
  );
}
