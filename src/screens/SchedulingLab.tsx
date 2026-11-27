/**
 * Scheduling Lab (CLAUDE.md §5, features 1–5): every algorithm, an editable
 * workload with presets, linked views (coffee shop ⇄ Gantt ⇄ numbers), a
 * narrator explaining each decision, compare mode and shareable URLs.
 */
import { useMemo, useRef, useState } from 'react';
import { describeTick } from '../core/narration';
import { simulate } from '../core/scheduling/simulate';
import type { Snapshot, Timeline } from '../core/scheduling/types';
import { readQuery } from '../state/query';
import { readSchedulingShare, schedulingParams } from '../state/schedulingShare';
import { useSyncHash } from '../state/useSyncHash';
import { IntroDialog, useIntro, WhatIsThisButton } from '../ui/IntroDialog';
import { Narrator } from '../ui/Narrator';
import { Panel } from '../ui/Panel';
import { SiteLayout, TechnicalToggle } from '../ui/SiteLayout';
import { TimelineControls } from '../ui/TimelineControls';
import { usePlayback } from '../ui/usePlayback';
import { CoffeeShopView } from '../ui/scheduling/CoffeeShopView';
import { CompareView } from '../ui/scheduling/CompareView';
import { GanttChart } from '../ui/scheduling/GanttChart';
import { MetricsTable } from '../ui/scheduling/MetricsTable';
import { AlgorithmPicker } from './scheduling/AlgorithmPicker';
import {
  algorithmInfo,
  DEFAULT_SETTINGS,
  parseRows,
  PRESETS,
  presetRows,
  presetSettings,
  settingsLabel,
  toSimulationConfig,
  usesPriority,
  type LabSettings,
  type ProcessRow,
} from './scheduling/labModel';
import { ProcessTable } from './scheduling/ProcessTable';

const FIRST_PRESET = PRESETS[0];

function runOrError(rows: ProcessRow[], settings: LabSettings, needsPriority: boolean): { timeline: Timeline | null; errors: string[] } {
  const { processes, errors } = parseRows(rows, needsPriority);
  if (errors.length > 0) return { timeline: null, errors };
  try {
    return { timeline: simulate(processes, toSimulationConfig(settings)), errors: [] };
  } catch (e) {
    return { timeline: null, errors: [e instanceof Error ? e.message : String(e)] };
  }
}

/** A sensible second algorithm to compare against. */
function defaultOther(a: LabSettings): LabSettings {
  if (a.algorithm === 'fcfs') return { ...DEFAULT_SETTINGS, algorithm: 'sjf-np' };
  if (a.algorithm === 'rr') return { ...DEFAULT_SETTINGS, algorithm: 'fcfs' };
  if (usesPriority(a.algorithm)) return { ...a, agingEnabled: !a.agingEnabled };
  return { ...DEFAULT_SETTINGS, algorithm: 'rr', quantum: 4 };
}

export function SchedulingLab() {
  // A shared link decides the starting state; anything missing comes from the first preset.
  const [initial] = useState(() => readSchedulingShare(readQuery()));
  const [rows, setRows] = useState<ProcessRow[]>(() => initial.rows ?? presetRows(FIRST_PRESET));
  const [settings, setSettings] = useState<LabSettings>(() => initial.a ?? presetSettings(FIRST_PRESET));
  const [other, setOther] = useState<LabSettings | null>(() => initial.b ?? null);
  const [presetId, setPresetId] = useState<string | null>(() =>
    initial.presetId !== undefined ? initial.presetId : initial.rows ? null : FIRST_PRESET.id,
  );
  const [technical, setTechnical] = useState(initial.technical ?? false);
  const intro = useIntro('scheduling');

  const needsPriority = usesPriority(settings.algorithm) || (other !== null && usesPriority(other.algorithm));
  const result = useMemo(() => runOrError(rows, settings, needsPriority), [rows, settings, needsPriority]);
  const resultB = useMemo(() => (other === null ? null : runOrError(rows, other, needsPriority)), [rows, other, needsPriority]);

  // While the table has an error, keep showing the last valid run.
  const lastGood = useRef<Timeline | null>(null);
  if (result.timeline) lastGood.current = result.timeline;
  const timeline = result.timeline ?? lastGood.current;
  const lastGoodB = useRef<Timeline | null>(null);
  if (resultB?.timeline) lastGoodB.current = resultB.timeline;
  const timelineB = other === null ? null : (resultB?.timeline ?? lastGoodB.current);
  const comparing = timeline !== null && timelineB !== null;

  const endTime = Math.max(timeline?.endTime ?? 0, comparing ? timelineB.endTime : 0);
  const playback = usePlayback(endTime, initial.tick ?? 0);
  const preset = PRESETS.find((p) => p.id === presetId);
  const tick = playback.tick;

  useSyncHash('scheduling', schedulingParams({ rows, a: settings, b: other, tick, presetId, technical }));

  const loadPreset = (id: string) => {
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    setPresetId(p.id);
    setRows(presetRows(p));
    setSettings(presetSettings(p));
    if (other !== null) setOther(defaultOther(presetSettings(p)));
    playback.reset();
  };

  const snapshot = timeline?.snapshots[Math.min(tick, timeline.endTime)];
  const done = tick >= endTime;
  const unit = technical ? 'Time' : 'Minute';
  const label = timeline === null ? '' : done ? `${unit} ${endTime} · all done` : `${unit} ${tick} of ${endTime}`;
  const errors = [...result.errors, ...(resultB?.errors ?? []).filter((e) => !result.errors.includes(e))];
  const stale = result.timeline === null || (other !== null && resultB?.timeline === null);
  const entry = (s: Snapshot) => ({ at: s.tick, heading: `${unit} ${s.tick}`, lines: describeTick(s, technical) });
  const workloadWord = technical ? 'workload' : 'customer list';

  return (
    <SiteLayout
      route="scheduling"
      title="CPU Scheduling Lab"
      tools={
        <>
          <span className="text-sm text-slate-700">
            {other === null ? algorithmInfo(settings.algorithm).name : `${settingsLabel(settings)} vs ${settingsLabel(other)}`}
          </span>
          <TechnicalToggle technical={technical} onChange={setTechnical} />
          <WhatIsThisButton onClick={intro.show} />
        </>
      }
    >
      {intro.open && <IntroDialog id="scheduling" onClose={intro.close} />}
      <div className="grid gap-3 p-3 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="order-2 flex flex-col gap-3 lg:order-none">
          <Panel title={technical ? 'Workload (processes)' : 'Customers'}>
            <label className="flex flex-col gap-1 text-sm font-bold text-slate-800">
              Load an example
              <select value={presetId ?? ''} onChange={(e) => loadPreset(e.target.value)} className="bg-white px-1.5 py-0.5 text-sm font-normal">
                {presetId === null && <option value="">(your own)</option>}
                {PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            {preset && <p className="text-xs leading-snug text-slate-700">{preset.description}</p>}
            <ProcessTable
              rows={rows}
              onChange={(r) => {
                setRows(r);
                setPresetId(null);
              }}
              priorityUsed={needsPriority}
              errors={errors}
              technical={technical}
            />
          </Panel>
          <Panel title={other !== null ? 'Algorithm A' : technical ? 'Algorithm' : 'How the barista picks'}>
            <AlgorithmPicker settings={settings} onChange={setSettings} technical={technical} />
          </Panel>
          {other === null ? (
            <button type="button" onClick={() => setOther(defaultOther(settings))} className="btn py-1 font-bold">
              ⇄ Compare with another algorithm
            </button>
          ) : (
            <Panel
              title="Algorithm B"
              aside={
                <button type="button" onClick={() => setOther(null)} className="btn">
                  ✕ Stop comparing
                </button>
              }
            >
              <AlgorithmPicker settings={other} onChange={setOther} technical={technical} />
            </Panel>
          )}
          <p className="note px-2 py-1.5 text-xs leading-snug text-slate-800">
            <strong>House rules: </strong>
            {technical
              ? 'a process arriving at time t can run at time t. Ties go to the earlier arrival, then the lower PID. Preemption only happens for a strictly better newcomer.'
              : 'a customer who walks in at minute t can be served at minute t. Ties go to whoever came first, then the lower customer number. The barista only interrupts an order for someone strictly better.'}
          </p>
        </aside>

        <main className="flex min-w-0 flex-col gap-3">
          {timeline === null || snapshot === undefined ? (
            <p role="alert" className="border border-[#cc0000] bg-[#fff0f0] p-4 text-[#a00000]">
              Fix the {workloadWord} on the left to run the simulation.
            </p>
          ) : (
            <>
              <div className="sticky top-0 z-20 bg-white pb-1">
                <TimelineControls playback={playback} label={label} />
                {stale && (
                  <p className="mt-1 text-xs font-bold text-[#a00000]">
                    The {workloadWord} has an error, so this is still the last valid run.
                  </p>
                )}
              </div>

              {comparing ? (
                <CompareView
                  a={{ timeline, label: settingsLabel(settings) }}
                  b={{ timeline: timelineB, label: settingsLabel(other!) }}
                  tick={tick}
                  onSelectTick={playback.setTick}
                  technical={technical}
                />
              ) : (
                <>
                  <Panel title={technical ? 'The CPU and its ready queue' : 'The coffee shop'}>
                    <CoffeeShopView timeline={timeline} snapshot={snapshot} technical={technical} />
                  </Panel>
                  <Narrator
                    speaker="barista"
                    current={entry(snapshot)}
                    history={timeline.snapshots
                      .slice(0, snapshot.tick + 1)
                      .filter((s) => s.events.length > 0 || s.tick === snapshot.tick)
                      .map(entry)}
                    onSelect={playback.setTick}
                  />
                  <GanttChart timeline={timeline} tick={tick} onSelectTick={playback.setTick} />
                  <MetricsTable timeline={timeline} tick={tick} />
                </>
              )}
            </>
          )}
        </main>
      </div>
    </SiteLayout>
  );
}
