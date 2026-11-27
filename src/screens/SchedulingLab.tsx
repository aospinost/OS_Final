/**
 * Scheduling Lab (CLAUDE.md §5, features 1–3): every algorithm, an editable
 * workload with presets, linked views (coffee shop ⇄ CPU/queues ⇄ Gantt ⇄
 * numbers) and a narrator explaining each decision.
 */
import { Coffee, Settings2, Users } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { simulate } from '../core/scheduling/simulate';
import type { Timeline } from '../core/scheduling/types';
import { Panel } from '../ui/Panel';
import { TimelineControls } from '../ui/TimelineControls';
import { usePlayback } from '../ui/usePlayback';
import { CoffeeShopView } from '../ui/scheduling/CoffeeShopView';
import { CpuView } from '../ui/scheduling/CpuView';
import { GanttChart } from '../ui/scheduling/GanttChart';
import { MetricsTable } from '../ui/scheduling/MetricsTable';
import { NarratorPanel } from '../ui/scheduling/NarratorPanel';
import { ReadyQueues } from '../ui/scheduling/ReadyQueues';
import { routeHref } from '../state/route';
import { AlgorithmPicker } from './scheduling/AlgorithmPicker';
import {
  algorithmInfo,
  parseRows,
  PRESETS,
  presetRows,
  presetSettings,
  toSimulationConfig,
  usesPriority,
  type LabSettings,
  type ProcessRow,
} from './scheduling/labModel';
import { ProcessTable } from './scheduling/ProcessTable';

const FIRST_PRESET = PRESETS[0];

function runOrError(rows: ProcessRow[], settings: LabSettings): { timeline: Timeline | null; errors: string[] } {
  const { processes, errors } = parseRows(rows, usesPriority(settings.algorithm));
  if (errors.length > 0) return { timeline: null, errors };
  try {
    return { timeline: simulate(processes, toSimulationConfig(settings)), errors: [] };
  } catch (e) {
    return { timeline: null, errors: [e instanceof Error ? e.message : String(e)] };
  }
}

export function SchedulingLab() {
  const [rows, setRows] = useState<ProcessRow[]>(() => presetRows(FIRST_PRESET));
  const [settings, setSettings] = useState<LabSettings>(() => presetSettings(FIRST_PRESET));
  const [presetId, setPresetId] = useState<string | null>(FIRST_PRESET.id);
  const [technical, setTechnical] = useState(false);

  const result = useMemo(() => runOrError(rows, settings), [rows, settings]);
  // While the table has an error, keep showing the last valid run.
  const lastGood = useRef<Timeline | null>(null);
  if (result.timeline) lastGood.current = result.timeline;
  const timeline = result.timeline ?? lastGood.current;

  const playback = usePlayback(timeline?.endTime ?? 0);
  const preset = PRESETS.find((p) => p.id === presetId);

  const loadPreset = (id: string) => {
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    setPresetId(p.id);
    setRows(presetRows(p));
    setSettings(presetSettings(p));
    playback.reset();
  };

  const tick = playback.tick;
  const snapshot = timeline?.snapshots[tick];
  const done = timeline !== null && tick >= timeline.endTime;
  const label = timeline === null ? '' : done ? `time ${timeline.endTime} · done` : `time ${tick} → ${tick + 1} of ${timeline.endTime}`;

  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-200 bg-white px-4 py-2">
        <a
          href={routeHref('home')}
          className="rounded font-semibold text-indigo-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          ← Home
        </a>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900">CPU Scheduling · Lab</h1>
        <span className="text-sm text-slate-600">{algorithmInfo(settings.algorithm).name}</span>
      </header>

      <div className="grid gap-3 p-3 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="flex flex-col gap-3">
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
              priorityUsed={usesPriority(settings.algorithm)}
              errors={result.errors}
            />
          </Panel>
          <Panel title="Algorithm" icon={<Settings2 size={16} />}>
            <AlgorithmPicker settings={settings} onChange={setSettings} />
          </Panel>
          <p className="px-1 text-xs leading-snug text-slate-600">
            Rules: a process arriving at time t can run at time t. Ties go to the earlier arrival, then the lower PID.
            Preemption only happens for a strictly better newcomer.
          </p>
        </aside>

        <main className="flex min-w-0 flex-col gap-3">
          {timeline === null || snapshot === undefined ? (
            <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-rose-800">
              Fix the workload on the left to run the simulation.
            </p>
          ) : (
            <>
              <div className="sticky top-0 z-20 -mx-1 bg-slate-50/95 px-1 pb-1 pt-0.5 backdrop-blur">
                <TimelineControls playback={playback} label={label} />
                {result.timeline === null && (
                  <p className="mt-1 text-xs font-semibold text-rose-700">
                    The workload has an error, so this is still the last valid run.
                  </p>
                )}
              </div>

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
        </main>
      </div>
    </div>
  );
}
