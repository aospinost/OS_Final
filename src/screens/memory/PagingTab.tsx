/**
 * Paging: processes are posters cut into equal tiles (pages) placed into
 * numbered frames; the page table is the reassembly map. Includes an animated
 * logical → physical translation with a decimal/binary toggle and a page-size slider.
 */
import { Binary, Grid3x3, Image as ImageIcon, Map as MapIcon } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { simulatePaging, translatePageAddress } from '../../core/memory/paging';
import type { PagingOperation, PagingTimeline, PagingTranslation } from '../../core/memory/types';
import { describeMemoryStep } from '../../core/narration';
import { Panel } from '../../ui/Panel';
import { usePlayback } from '../../ui/usePlayback';
import { MemoryNarrator } from '../../ui/memory/MemoryNarrator';
import {
  FrameGrid,
  PageTables,
  PagingTranslationView,
  PosterView,
  type PageHighlight,
} from '../../ui/memory/PagingViews';
import { useStagedReveal } from '../../ui/memory/useStagedReveal';
import { parseWhole } from './opRows';
import {
  MEMORY_SIZES,
  normalizePagingSettings,
  PAGING_KINDS,
  PAGING_PRESETS,
  pageSizeOptions,
  pagingOpLabel,
  pagingOutcome,
  parsePagingRows,
  toPagingConfig,
  type PagingSettings,
} from './pagingModel';
import { memoryParams } from '../../state/memoryShare';
import { useSyncHash } from '../../state/useSyncHash';
import { NumberSetting, TabFrame } from './TabFrame';
import { useScenario, type InitialScenario } from './useScenario';

function runPaging(settings: PagingSettings, ops: PagingOperation[]): PagingTimeline {
  return simulatePaging(toPagingConfig(settings), ops);
}

interface CustomQuery {
  step: number;
  pid: number;
  address: number;
}

export function PagingTab({ technical, initial = {} }: { technical: boolean; initial?: InitialScenario<PagingSettings> & { tick?: number } }) {
  const simulate = useCallback(runPaging, []);
  const [resetKey, setResetKey] = useState(0);
  const scenario = useScenario(PAGING_PRESETS, parsePagingRows, simulate, () => setResetKey((k) => k + 1), initial);
  const timeline = scenario.run;
  const playback = usePlayback(timeline ? timeline.steps.length - 1 : 0, initial.tick ?? 0);
  const [lastReset, setLastReset] = useState(resetKey);
  if (lastReset !== resetKey) {
    setLastReset(resetKey);
    playback.reset();
  }
  const stepIndex = playback.tick;
  const step = timeline?.steps[stepIndex];
  useSyncHash(
    'memory',
    memoryParams({ tab: 'paging', rows: scenario.rows, settings: scenario.settings, presetId: scenario.presetId, tick: stepIndex }, technical),
  );

  const [binary, setBinary] = useState(false);
  const [custom, setCustom] = useState<CustomQuery | null>(null);
  const [draftPid, setDraftPid] = useState('');
  const [draftAddress, setDraftAddress] = useState('0');

  const pageSize = timeline?.config.pageSize ?? 1;
  const tables = step?.pageTables ?? [];

  // The step's own translation, unless the user typed an address for this step.
  const translation: PagingTranslation | null = useMemo(() => {
    if (!timeline || !step) return null;
    if (custom && custom.step === stepIndex) {
      const table = step.pageTables.find((t) => t.pid === custom.pid);
      return table ? translatePageAddress(table, pageSize, timeline.frameCount, custom.address) : null;
    }
    return step.translation;
  }, [timeline, step, custom, stepIndex, pageSize]);

  const revealKey = translation ? `${stepIndex}:${translation.pid}:${translation.address}:${pageSize}` : 'none';
  const { stage, replay } = useStagedReveal(revealKey, 4);

  let highlight: PageHighlight | null = null;
  if (translation && stage >= 2) {
    highlight = translation.ok
      ? { pid: translation.pid, page: translation.page, frame: stage >= 3 ? translation.frame : undefined, tone: 'ok' }
      : { pid: translation.pid, page: translation.page, tone: 'fault' };
  }

  const strip = useMemo(
    () => (timeline ? timeline.steps.map((s) => ({ label: pagingOpLabel(s.operation), outcome: pagingOutcome(s) })) : []),
    [timeline],
  );

  const s = scenario.settings;
  const set = (patch: Partial<PagingSettings>) => scenario.setSettings(normalizePagingSettings({ ...s, ...patch }));
  const options = pageSizeOptions(s.memorySize);
  const frames = s.memorySize / s.pageSize;

  const settings = (
    <div className="flex flex-col gap-2.5">
      <label className="flex items-center justify-between gap-2 text-sm text-slate-700">
        Physical memory
        <select
          value={s.memorySize}
          onChange={(e) => set({ memorySize: Number(e.target.value) })}
          className="rounded-md border border-slate-300 bg-white px-1.5 py-1 font-mono text-sm focus-visible:outline-2 focus-visible:outline-indigo-600"
        >
          {MEMORY_SIZES.map((m) => (
            <option key={m} value={m}>
              {m} B
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm text-slate-700">
        <span className="flex justify-between">
          Page size (= frame size)
          <strong className="font-mono">{s.pageSize} B</strong>
        </span>
        <input
          type="range"
          min={0}
          max={options.length - 1}
          value={Math.max(0, options.indexOf(s.pageSize))}
          onChange={(e) => set({ pageSize: options[Number(e.target.value)] })}
          aria-valuetext={`${s.pageSize} bytes per page, ${frames} frames`}
          className="w-full cursor-pointer accent-indigo-600"
        />
        <span className="flex justify-between font-mono text-[11px] text-slate-500">
          <span>{options[0]} B</span>
          <span>{frames} frames</span>
          <span>{options[options.length - 1]} B</span>
        </span>
      </label>
      <NumberSetting label="Frames for the OS" value={s.osFrames} min={0} max={frames - 1} onChange={(n) => set({ osFrames: n })} />
      <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={s.random} onChange={(e) => set({ random: e.target.checked })} className="h-4 w-4 accent-indigo-600" />
        Random placement (seeded)
      </label>
      {s.random && <NumberSetting label="Seed" value={s.seed} min={0} max={9999} onChange={(n) => set({ seed: n })} />}
    </div>
  );

  const help = (
    <p>
      Sizes and addresses are in bytes. A process gets <strong>all</strong> of its pages when it is allocated; if there are
      not enough free frames, the request fails (nothing is ever swapped out). Addresses ≥ the process size trap.
    </p>
  );

  const draft = parseWhole(draftPid, 1);
  const customPid = tables.some((t) => t.pid === draft) ? draft : (tables[0]?.pid ?? null);
  const tryAddress = () => {
    const address = parseWhole(draftAddress, 0);
    if (customPid === null || address === null) return;
    setCustom({ step: stepIndex, pid: customPid, address });
  };

  return (
    <TabFrame
      scenario={scenario}
      presets={PAGING_PRESETS}
      kinds={PAGING_KINDS}
      settings={settings}
      help={help}
      playback={playback}
      strip={strip}
    >
      {timeline && step && (
        <>
          <div className="grid gap-3 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <Panel title={technical ? 'Logical memory (pages)' : 'Posters cut into tiles'} icon={<ImageIcon size={16} />}>
              <PosterView tables={tables} pageSize={pageSize} technical={technical} highlight={highlight} />
            </Panel>
            <Panel
              title={technical ? 'Physical memory (frames)' : 'The wall of numbered frames'}
              icon={<Grid3x3 size={16} />}
              aside={
                <span className="text-xs text-slate-600">
                  {step.metrics.freeFrames} free · {step.metrics.usedFrames} used
                  {step.metrics.osFrames > 0 && ` · ${step.metrics.osFrames} OS`}
                </span>
              }
            >
              <FrameGrid frames={step.frames} tables={tables} pageSize={pageSize} technical={technical} highlight={highlight} />
            </Panel>
          </div>

          <div className="grid gap-3 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <Panel title={technical ? 'Page tables' : 'Reassembly maps (page tables)'} icon={<MapIcon size={16} />}>
              <PageTables tables={tables} technical={technical} highlight={highlight} />
            </Panel>
            <Panel
              title="Address translation"
              icon={<Binary size={16} />}
              aside={
                <div role="group" aria-label="Number format" className="flex rounded-lg border border-slate-300 bg-slate-100 p-0.5">
                  {[false, true].map((b) => (
                    <button
                      key={String(b)}
                      type="button"
                      onClick={() => setBinary(b)}
                      aria-pressed={binary === b}
                      className={`rounded-md px-2 py-0.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                        binary === b ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-white'
                      }`}
                    >
                      {b ? 'Binary' : 'Decimal'}
                    </button>
                  ))}
                </div>
              }
            >
              {translation ? (
                <PagingTranslationView
                  translation={translation}
                  stage={stage}
                  binary={binary}
                  pageSize={pageSize}
                  frameBits={timeline.frameBits}
                  offsetBits={timeline.offsetBits}
                  technical={technical}
                  onReplay={replay}
                />
              ) : (
                <p className="text-sm text-slate-600">
                  This step does not translate an address. Pick a process and type an address below to try one.
                </p>
              )}
              <form
                className="mt-1 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2 text-sm text-slate-700"
                onSubmit={(e) => {
                  e.preventDefault();
                  tryAddress();
                }}
              >
                <span className="font-semibold">Try your own:</span>
                <label className="flex items-center gap-1">
                  Process
                  <select
                    value={customPid ?? ''}
                    onChange={(e) => setDraftPid(e.target.value)}
                    disabled={tables.length === 0}
                    className="rounded-md border border-slate-300 bg-white px-1 py-1 font-mono text-sm focus-visible:outline-2 focus-visible:outline-indigo-600"
                  >
                    {tables.map((t) => (
                      <option key={t.pid} value={t.pid}>
                        P{t.pid} ({t.size} B)
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-1">
                  Address
                  <input
                    type="number"
                    min={0}
                    value={draftAddress}
                    onChange={(e) => setDraftAddress(e.target.value)}
                    className="w-20 rounded-md border border-slate-300 bg-white px-1.5 py-1 text-right font-mono text-sm focus-visible:outline-2 focus-visible:outline-indigo-600"
                  />
                </label>
                <button
                  type="submit"
                  disabled={tables.length === 0 || parseWhole(draftAddress, 0) === null}
                  className="rounded-md border border-indigo-700 bg-indigo-600 px-2.5 py-1 text-sm font-semibold text-white hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-40"
                >
                  Translate
                </button>
                {tables.length === 0 && <span className="text-xs text-slate-500">No process is in memory at this step.</span>}
              </form>
            </Panel>
          </div>

          <div className="grid gap-3 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <MemoryNarrator
              entries={timeline.steps.map((st) => ({
                index: st.index,
                label: pagingOpLabel(st.operation),
                lines: describeMemoryStep(st),
              }))}
              current={stepIndex}
              onSelect={playback.setTick}
            />
            <Panel title="Numbers" icon={<Grid3x3 size={16} />}>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                <dt className="text-slate-600">Frames (total)</dt>
                <dd className="text-right font-mono">{step.metrics.frames}</dd>
                <dt className="text-slate-600">Free frames</dt>
                <dd className="text-right font-mono">{step.metrics.freeFrames}</dd>
                <dt className="text-slate-600">Used by processes</dt>
                <dd className="text-right font-mono">{step.metrics.usedFrames}</dd>
                <dt className="text-slate-600">Internal fragmentation</dt>
                <dd className="text-right font-mono">{step.metrics.internalFragmentation} B</dd>
                <dt className="text-slate-600">Failed requests</dt>
                <dd className={`text-right font-mono ${step.metrics.failures > 0 ? 'font-bold text-rose-700' : ''}`}>
                  {step.metrics.failures}
                </dd>
                <dt className="text-slate-600">Address bits</dt>
                <dd className="text-right font-mono">
                  {timeline.frameBits} + {timeline.offsetBits}
                </dd>
              </dl>
              <p className="text-xs text-slate-600">
                Internal fragmentation = pages × page size − process size, summed over the processes in memory. Paging never
                suffers external fragmentation: any free frame will do.
              </p>
            </Panel>
          </div>
        </>
      )}
    </TabFrame>
  );
}
