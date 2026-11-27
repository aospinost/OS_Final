/**
 * Segmentation: each process is a set of labelled boxes (segments) of different
 * sizes placed on a shelf with a fit strategy. The segment table holds base +
 * limit; an offset past the limit is a segmentation fault.
 */
import { Archive, Calculator, Settings, TableProperties } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { simulateSegmentation, translateSegmentAddress } from '../../core/memory/segmentation';
import {
  FIT_STRATEGIES,
  type SegmentationOperation,
  type SegmentationStep,
  type SegmentationTimeline,
  type SegmentationTranslation,
} from '../../core/memory/types';
import { describeMemoryStep } from '../../core/narration';
import { Panel } from '../../ui/Panel';
import { usePlayback } from '../../ui/usePlayback';
import { MemoryBar, type AddressMarker, type BlockHighlight } from '../../ui/memory/MemoryBar';
import { Narrator } from '../../ui/Narrator';
import { SegmentTables, SegmentTranslationView, type SegmentHighlight } from '../../ui/memory/SegmentationViews';
import { useStagedReveal } from '../../ui/memory/useStagedReveal';
import { STRATEGY_LABEL, STRATEGY_RULE } from './contiguousModel';
import { parseWhole } from './opRows';
import {
  parseSegmentationRows,
  SEGMENTATION_KINDS,
  SEGMENTATION_PRESETS,
  segmentationOpLabel,
  type SegmentationSettings,
} from './segmentationModel';
import { memoryParams } from '../../state/memoryShare';
import { useSyncHash } from '../../state/useSyncHash';
import { NumberSetting, TabFrame } from './TabFrame';
import { useScenario, type InitialScenario } from './useScenario';

function runSegmentation(settings: SegmentationSettings, ops: SegmentationOperation[]): SegmentationTimeline {
  return simulateSegmentation(settings, ops);
}

interface CustomQuery {
  step: number;
  pid: number;
  segment: number;
  offset: number;
}

export function SegmentationTab({
  technical,
  initial = {},
}: {
  technical: boolean;
  initial?: InitialScenario<SegmentationSettings> & { tick?: number };
}) {
  const simulate = useCallback(runSegmentation, []);
  const [resetKey, setResetKey] = useState(0);
  const scenario = useScenario(SEGMENTATION_PRESETS, parseSegmentationRows, simulate, () => setResetKey((k) => k + 1), initial);
  const timeline = scenario.run;
  const playback = usePlayback(timeline ? timeline.steps.length - 1 : 0, initial.tick ?? 0);
  const [lastReset, setLastReset] = useState(resetKey);
  if (lastReset !== resetKey) {
    setLastReset(resetKey);
    playback.reset();
  }
  const stepIndex = playback.tick;
  const step = timeline?.steps[stepIndex];
  const tables = step?.segmentTables ?? [];
  useSyncHash(
    'memory',
    memoryParams(
      { tab: 'segmentation', rows: scenario.rows, settings: scenario.settings, presetId: scenario.presetId, tick: stepIndex },
      technical,
    ),
  );

  const [custom, setCustom] = useState<CustomQuery | null>(null);
  const [draftPid, setDraftPid] = useState('');
  const [draftSegment, setDraftSegment] = useState('0');
  const [draftOffset, setDraftOffset] = useState('0');

  const translation: SegmentationTranslation | null = useMemo(() => {
    if (!step) return null;
    if (custom && custom.step === stepIndex) {
      const table = step.segmentTables.find((t) => t.pid === custom.pid);
      return table ? translateSegmentAddress(table, custom.segment, custom.offset) : null;
    }
    return step.translation;
  }, [step, custom, stepIndex]);

  const revealKey = translation ? `${stepIndex}:${translation.pid}:${translation.segment}:${translation.offset}` : 'none';
  const { stage, replay } = useStagedReveal(revealKey, 4);

  // What to emphasise on the shelf and in the tables, following the animation.
  let tableHighlight: SegmentHighlight | null = null;
  let boxHighlight: BlockHighlight | null = null;
  let marker: AddressMarker | null = null;
  if (translation && stage >= 1 && !(translation.ok === false && translation.trap === 'invalid-segment')) {
    const fault = !translation.ok && stage >= 3;
    tableHighlight = { pid: translation.pid, segment: translation.segment, tone: !translation.ok && stage >= 2 ? 'fault' : 'ok' };
    boxHighlight = { pid: translation.pid, segment: translation.name, tone: fault ? 'fault' : 'ok' };
    if (translation.ok && stage >= 3) {
      marker = { address: translation.physical, tone: 'ok', label: `Physical address ${translation.physical}` };
    }
  }

  const s = scenario.settings;
  const settings = (
    <div className="flex flex-col gap-2">
      <NumberSetting
        label={technical ? 'Physical memory' : 'Shelf length'}
        value={s.memorySize}
        min={16}
        max={8192}
        suffix="B"
        onChange={(n) => scenario.setSettings({ ...s, memorySize: n, osSize: Math.min(s.osSize, n - 1) })}
      />
      <NumberSetting
        label={technical ? 'OS region at address 0' : 'Reserved for the OS'}
        value={s.osSize}
        min={0}
        max={s.memorySize - 1}
        suffix="B"
        onChange={(n) => scenario.setSettings({ ...s, osSize: n })}
      />
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm text-slate-800">Where each {technical ? 'segment' : 'box'} goes</legend>
        {FIT_STRATEGIES.map((f) => (
          <label key={f} className="flex cursor-pointer items-start gap-2 text-sm text-slate-700">
            <input
              type="radio"
              name="segmentation-strategy"
              checked={s.strategy === f}
              onChange={() => scenario.setSettings({ ...s, strategy: f })}
              className="mt-0.5 h-4 w-4"
            />
            <span>
              <strong>{STRATEGY_LABEL[f]}</strong>
              <span className="block text-xs text-slate-500">{STRATEGY_RULE[f]}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </div>
  );

  const help = (
    <p>
      {technical ? (
        <>
          Sizes, offsets and addresses are in bytes. Write segments as <code>name size</code>, separated by commas. A
          segment&apos;s number is its position in that list (0, 1, 2…). A process gets all its segments or none. Valid offsets
          are 0 to limit − 1.
        </>
      ) : (
        <>
          Sizes are in bytes. Write a client&apos;s boxes as <code>label size</code>, separated by commas (for example{' '}
          <code>code 120, data 60</code>). Box numbers follow that order: #0, #1, #2… A client stores all their boxes or none.
          &quot;How deep&quot; must be less than the box length.
        </>
      )}
    </p>
  );

  const draft = parseWhole(draftPid, 1);
  const customPid = tables.some((t) => t.pid === draft) ? draft : (tables[0]?.pid ?? null);
  const customTable = tables.find((t) => t.pid === customPid);
  const tryAddress = () => {
    const segment = parseWhole(draftSegment, 0);
    const offset = parseWhole(draftOffset, 0);
    if (customPid === null || segment === null || offset === null) return;
    setCustom({ step: stepIndex, pid: customPid, segment, offset });
  };

  const failed = step?.events.find((e) => e.type === 'segmentation.allocateFailed');

  const entryOf = (st: SegmentationStep) => ({
    at: st.index,
    heading: `Step ${st.index} · ${segmentationOpLabel(st.operation, technical)}`,
    lines: describeMemoryStep(st, technical ? 'technical' : 'shelf'),
  });

  return (
    <TabFrame
      scenario={scenario}
      presets={SEGMENTATION_PRESETS}
      kinds={SEGMENTATION_KINDS}
      technical={technical}
      owner="Client"
      settingsTitle={technical ? 'Memory settings' : 'The shelf'}
      settings={settings}
      help={help}
      playback={playback}
      stepLabel={step ? segmentationOpLabel(step.operation, technical) : ''}
    >
      {timeline && step && (
        <>
          <Panel
            title={technical ? 'Physical memory' : 'The shelf'}
            icon={<Archive size={16} />}
            aside={
              <span>
                {STRATEGY_LABEL[timeline.config.strategy]} · {step.metrics.holes} {technical ? 'hole' : 'gap'}{step.metrics.holes === 1 ? '' : 's'} · largest{' '}
                {step.metrics.largestHole} B · {step.metrics.totalFree} B free
              </span>
            }
          >
            <MemoryBar
              blocks={step.blocks}
              total={timeline.config.memorySize}
              metaphor="shelf"
              technical={technical}
              unit="B"
              highlight={boxHighlight}
              marker={marker}
              label={`Memory after step ${stepIndex}`}
            />
            {step.operation?.kind === 'compact' && (
              <p className="text-xs font-semibold text-indigo-800">
                ⇐ Compaction: every {technical ? 'segment' : 'box'} slides toward address 0. Look at the bases in the segment
                tables: they changed, the limits did not.
              </p>
            )}
            {failed && failed.type === 'segmentation.allocateFailed' && (
              <p role="status" className="rounded-md bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-900">
                ✗ P{failed.params.pid}'s {failed.params.name} ({failed.params.size} B) does not fit
                {failed.params.reason === 'external-fragmentation'
                  ? `, even though ${failed.params.totalFree} B are free (largest gap ${failed.params.largestHole} B).`
                  : ` (only ${failed.params.totalFree} B free).`}
                {failed.params.rolledBack.length > 0 && ` Its other boxes are taken back off the shelf: all or nothing.`}
              </p>
            )}
          </Panel>

          <div className="grid gap-3 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <Panel title={technical ? 'Segment tables' : 'Segment tables (where each box is)'} icon={<TableProperties size={16} />}>
              <SegmentTables tables={tables} technical={technical} highlight={tableHighlight} />
            </Panel>
            <Panel title="Address translation" icon={<Calculator size={16} />}>
              {translation ? (
                <SegmentTranslationView translation={translation} stage={stage} technical={technical} onReplay={replay} />
              ) : (
                <p className="text-sm text-slate-700">
                  {technical
                    ? 'This step does not translate an address. Pick a process, a segment and an offset below to try one.'
                    : 'Nobody reaches into a box at this step. Pick a client, a box and a depth below to try it.'}
                </p>
              )}
              <form
                className="mt-1 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2 text-sm text-slate-700"
                onSubmit={(e) => {
                  e.preventDefault();
                  tryAddress();
                }}
              >
                <span className="font-bold">Try your own:</span>
                <label className="flex items-center gap-1">
                  {technical ? 'Process' : 'Client'}
                  <select
                    value={customPid ?? ''}
                    onChange={(e) => setDraftPid(e.target.value)}
                    disabled={tables.length === 0}
                    className="bg-white px-1 py-0.5 font-mono text-sm"
                  >
                    {tables.map((t) => (
                      <option key={t.pid} value={t.pid}>
                        {technical ? 'P' : '#'}
                        {t.pid}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-1">
                  {technical ? 'Segment' : 'Box'}
                  <select
                    value={draftSegment}
                    onChange={(e) => setDraftSegment(e.target.value)}
                    disabled={!customTable}
                    className="bg-white px-1 py-0.5 font-mono text-sm"
                  >
                    {customTable?.entries.map((e) => (
                      <option key={e.segment} value={e.segment}>
                        {e.segment} · {e.name}
                      </option>
                    ))}
                    {customTable && <option value={customTable.entries.length}>{customTable.entries.length} · (none)</option>}
                  </select>
                </label>
                <label className="flex items-center gap-1">
                  {technical ? 'Offset' : 'How deep'}
                  <input
                    type="number"
                    min={0}
                    value={draftOffset}
                    onChange={(e) => setDraftOffset(e.target.value)}
                    className="w-20 bg-white px-1.5 py-0.5 text-right font-mono text-sm"
                  />
                </label>
                <button type="submit" disabled={!customTable || parseWhole(draftOffset, 0) === null} className="btn btn-go">
                  {technical ? 'Translate' : 'Reach in'}
                </button>
                {tables.length === 0 && (
                  <span className="text-xs text-slate-600">{technical ? 'No process is in memory at this step.' : 'The shelf is empty at this step.'}</span>
                )}
              </form>
            </Panel>
          </div>

          <div className="grid gap-3 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <Narrator
              current={entryOf(step)}
              history={timeline.steps.slice(0, stepIndex + 1).map(entryOf)}
              onSelect={playback.setTick}
            />
            <Panel title="Numbers" icon={<Settings size={16} />}>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                <dt className="text-slate-600">Used by processes</dt>
                <dd className="text-right font-mono">{step.metrics.used} B</dd>
                <dt className="text-slate-600">Free (total)</dt>
                <dd className="text-right font-mono">{step.metrics.totalFree} B</dd>
                <dt className="text-slate-600">{technical ? 'Holes' : 'Gaps'}</dt>
                <dd className="text-right font-mono">{step.metrics.holes}</dd>
                <dt className="text-slate-600">Largest {technical ? 'hole' : 'gap'}</dt>
                <dd className="text-right font-mono">{step.metrics.largestHole} B</dd>
                <dt className="text-slate-600">Failed requests</dt>
                <dd className={`text-right font-mono ${step.metrics.failures > 0 ? 'font-bold text-rose-700' : ''}`}>
                  {step.metrics.failures}
                  {step.metrics.externalFragmentationFailures > 0 &&
                    ` (${step.metrics.externalFragmentationFailures} frag.)`}
                </dd>
              </dl>
              <p className="text-xs text-slate-600">
                Segments have different sizes, so segmentation can suffer <strong>external fragmentation</strong>, like
                contiguous allocation. There is no internal fragmentation: each box is exactly as big as it needs to be.
              </p>
            </Panel>
          </div>
        </>
      )}
    </TabFrame>
  );
}
