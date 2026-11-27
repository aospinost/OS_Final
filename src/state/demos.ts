/**
 * Ready-made demo links (CLAUDE.md §5 feature 5). Each one opens a prepared
 * scenario at a chosen step, built with the same encoders as "Copy link", so
 * the links can never drift from the URL format.
 */
import { CONTIGUOUS_PRESETS } from '../screens/memory/contiguousModel';
import { PAGING_PRESETS } from '../screens/memory/pagingModel';
import { SEGMENTATION_PRESETS } from '../screens/memory/segmentationModel';
import { DEFAULT_SETTINGS, PRESETS, presetRows, presetSettings, type LabSettings, type ProcessRow } from '../screens/scheduling/labModel';
import { memoryHref } from './memoryShare';
import { schedulingHref } from './schedulingShare';

export interface Demo {
  id: string;
  topic: 'Scheduling' | 'Memory';
  title: string;
  description: string;
  href: string;
}

function preset<T extends { id: string }>(list: readonly T[], id: string): T {
  const p = list.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown preset ${id}`);
  return p;
}

const rows = (workload: [number, number, number?][]): ProcessRow[] =>
  workload.map(([arrival, burst, priority]) => ({ arrival: String(arrival), burst: String(burst), priority: String(priority ?? 1) }));
const settings = (patch: Partial<LabSettings> & Pick<LabSettings, 'algorithm'>): LabSettings => ({ ...DEFAULT_SETTINGS, ...patch });

function schedulingDemo(presetId: string | null, r: ProcessRow[], a: LabSettings, b: LabSettings | null) {
  return schedulingHref({ rows: r, a, b, tick: 0, presetId, technical: false });
}

const convoy = preset(PRESETS, 'convoy');
const starvation = preset(PRESETS, 'starvation');
const mfq = preset(PRESETS, 'mfq');

export const DEMOS: readonly Demo[] = [
  {
    id: 'convoy',
    topic: 'Scheduling',
    title: 'Convoy effect (FCFS)',
    description: 'A long job arrives first; two short ones wait behind it. FCFS next to SJF on the same customers.',
    href: schedulingDemo(convoy.id, presetRows(convoy), presetSettings(convoy), settings({ algorithm: 'sjf-np' })),
  },
  {
    id: 'sjf-vs-rr',
    topic: 'Scheduling',
    title: 'SJF vs Round Robin: response time',
    description: 'SJF wins on waiting time, but Round Robin (q = 2) gets every process started much sooner.',
    href: schedulingDemo(
      null,
      rows([
        [0, 8],
        [0, 4],
        [0, 6],
        [0, 2],
      ]),
      settings({ algorithm: 'sjf-np' }),
      settings({ algorithm: 'rr', quantum: 2 }),
    ),
  },
  {
    id: 'starvation',
    topic: 'Scheduling',
    title: 'Starvation under Priority, with and without aging',
    description: 'P1 has a poor priority and important jobs keep coming. Left: it starves. Right: aging rescues it.',
    href: schedulingDemo(
      starvation.id,
      presetRows(starvation),
      presetSettings(starvation),
      { ...presetSettings(starvation), agingEnabled: true, agingInterval: 2 },
    ),
  },
  {
    id: 'mfq',
    topic: 'Scheduling',
    title: 'MFQ demotion',
    description: 'A long job uses its full quantum and sinks level by level; short newcomers are served from Level 0.',
    href: schedulingDemo(mfq.id, presetRows(mfq), presetSettings(mfq), null),
  },
  {
    id: 'external-fragmentation',
    topic: 'Memory',
    title: 'External fragmentation in First Fit',
    description: '260 KB are free, but a 200 KB car does not fit in any gap. Then compaction saves the day.',
    href: (() => {
      const p = preset(CONTIGUOUS_PRESETS, 'external-fragmentation');
      return memoryHref({ tab: 'contiguous', rows: p.rows, settings: p.settings, presetId: p.id, tick: 7, focus: 'first-fit' });
    })(),
  },
  {
    id: 'paging-translation',
    topic: 'Memory',
    title: 'Paging address translation',
    description: 'Logical address 37 is split into page and offset, looked up in the page table, and rebuilt as 69.',
    href: (() => {
      const p = preset(PAGING_PRESETS, 'tiles');
      return memoryHref({ tab: 'paging', rows: p.rows, settings: p.settings, presetId: p.id, tick: 3 });
    })(),
  },
  {
    id: 'segfault',
    topic: 'Memory',
    title: 'Segmentation fault',
    description: 'Offset 80 in a stack segment whose limit is 80: one byte too far, and the hardware traps.',
    href: (() => {
      const p = preset(SEGMENTATION_PRESETS, 'segfault');
      return memoryHref({ tab: 'segmentation', rows: p.rows, settings: p.settings, presetId: p.id, tick: 5 });
    })(),
  },
];
