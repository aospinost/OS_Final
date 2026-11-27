/**
 * Scheduling Lab (CLAUDE.md §5, features 1–6): every algorithm, an editable
 * workload with presets, linked views (coffee shop ⇄ CPU/queues ⇄ Gantt ⇄
 * numbers), a narrator explaining each decision, compare mode, shareable URLs
 * and presenter mode.
 */
import { Coffee, GitCompareArrows, Settings2, Users, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { simulate } from '../core/scheduling/simulate';
import type { Timeline } from '../core/scheduling/types';
import { useEditorHidden } from '../state/presenter';
import { readQuery } from '../state/query';
import { readSchedulingShare, schedulingParams } from '../state/schedulingShare';
import { useSyncHash } from '../state/useSyncHash';
import { routeHref } from '../state/route';
import { HeaderTools } from '../ui/HeaderTools';
import { Panel } from '../ui/Panel';
import { TimelineControls } from '../ui/TimelineControls';
import { usePlayback } from '../ui/usePlayback';
import { CoffeeShopView } from '../ui/scheduling/CoffeeShopView';
import { CompareView } from '../ui/scheduling/CompareView';
import { CpuView } from '../ui/scheduling/CpuView';
import { GanttChart } from '../ui/scheduling/GanttChart';
import { MetricsTable } from '../ui/scheduling/MetricsTable';
import { NarratorPanel } from '../ui/scheduling/NarratorPanel';
import { ReadyQueues } from '../ui/scheduling/ReadyQueues';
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
  const editorHidden = useEditorHidden();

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
  const label = timeline === null ? '' : done ? `time ${endTime} · done` : `time ${tick} → ${tick + 1} of ${endTime}`;
  const errors = [...result.errors, ...(resultB?.errors ?? []).filter((e) => !result.errors.includes(e))];
  const stale = result.timeline === null || (other !== null && resultB?.timeline === null);

  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-200 bg-white px-4 py-2">
        <a
          href={routeHref('home')}
          className="rounded font-semibold text-indigo-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          ← Home
        </a>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900">CPU Scheduling · Lab</h1>
        <span className="text-sm text-slate-600">
          {other === null ? algorithmInfo(settings.algorithm).name : `${settingsLabel(settings)} vs ${settingsLabel(other)}`}
        </span>
        <HeaderTools />
      </header>

      <div className={`grid gap-3 p-3 ${editorHidden ? '' : 'lg:grid-cols-[300px_minmax(0,1fr)]'}`}>
        {!editorHidden && (
          <aside className="order-2 flex flex-col gap-3 lg:order-none">
            <Panel title="Workload" icon={<Users size={16} />}>
              <label className="flex flex-col gap-1 text-sm font-semibold text-slate-700">
                Preset
                <select
                  value={presetId ?? ''}
                  onChange={(e) => loadPreset(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm font-normal focus-visible:outline-2 focus-visible:outline-indigo-600"
                >
                  {presetId === null && <option value="">Custom workload</option>}
                  {PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              {preset && <p className="text-xs leading-snug text-slate-600">{preset.description}</p>}
              <ProcessTable
                rows={rows}
                onChange={(r) => {
                  setRows(r);
                  setPresetId(null);
                }}
                priorityUsed={needsPriority}
                errors={errors}
              />
            </Panel>
            <Panel
              title={other === null ? 'Algorithm' : <span>Algorithm A</span>}
              icon={<Settings2 size={16} />}
            >
              <AlgorithmPicker settings={settings} onChange={setSettings} />
            </Panel>
            {other === null ? (
              <button
                type="button"
                onClick={() => setOther(defaultOther(settings))}
                className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-indigo-400 bg-white px-3 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
              >
                <GitCompareArrows aria-hidden="true" size={16} /> Compare with another algorithm
              </button>
            ) : (
              <Panel
                title="Algorithm B"
                icon={<GitCompareArrows size={16} />}
                aside={
                  <button
                    type="button"
                    onClick={() => setOther(null)}
                    className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600"
                  >
                    <X aria-hidden="true" size={13} /> Stop comparing
                  </button>
                }
              >
                <AlgorithmPicker settings={other} onChange={setOther} />
              </Panel>
            )}
            <p className="px-1 text-xs leading-snug text-slate-600">
              Rules: a process arriving at time t can run at time t. Ties go to the earlier arrival, then the lower PID.
              Preemption only happens for a strictly better newcomer.
            </p>
          </aside>
        )}

        <main className="flex min-w-0 flex-col gap-3">
          {timeline === null || snapshot === undefined ? (
            <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-rose-800">
              Fix the workload on the left to run the simulation.
            </p>
          ) : (
            <>
              <div className="sticky top-0 z-20 -mx-1 bg-slate-50/95 px-1 pt-0.5 pb-1 backdrop-blur">
                <TimelineControls playback={playback} label={label} />
                {stale && (
                  <p className="mt-1 text-xs font-semibold text-rose-700">
                    The workload has an error, so this is still the last valid run.
                  </p>
                )}
              </div>

              {comparing ? (
                <CompareView
                  a={{ timeline, label: settingsLabel(settings) }}
                  b={{ timeline: timelineB, label: settingsLabel(other!) }}
                  tick={tick}
                  onSelectTick={playback.setTick}
                />
              ) : (
                <>
                  <Panel
                    title={technical ? 'The CPU and its ready queue' : 'The coffee shop'}
                    icon={<Coffee size={16} />}
                    aside={
                      <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                        <input
                          type="checkbox"
                          checked={technical}
                          onChange={(e) => setTechnical(e.target.checked)}
                          className="h-4 w-4 accent-indigo-600"
                        />
                        Show technical names
                      </label>
                    }
                  >
                    <CoffeeShopView timeline={timeline} snapshot={snapshot} technical={technical} />
                  </Panel>

                  <GanttChart timeline={timeline} tick={tick} onSelectTick={playback.setTick} />

                  <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                    <NarratorPanel timeline={timeline} tick={tick} onSelectTick={playback.setTick} />
                    <div className="flex min-w-0 flex-col gap-3">
                      <CpuView timeline={timeline} snapshot={snapshot} />
                      <ReadyQueues snapshot={snapshot} algorithm={timeline.config.algorithm} />
                    </div>
                  </div>

                  <MetricsTable timeline={timeline} tick={tick} />
                </>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
