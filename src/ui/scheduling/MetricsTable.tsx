/**
 * Per-process metrics and averages at the current time
 * (adapted from the legacy PCB table).
 */
import { Table } from 'lucide-react';
import { computeMetrics } from '../../core/scheduling/metrics';
import type { ProcessState, Timeline } from '../../core/scheduling/types';
import { Panel } from '../Panel';
import { processColor } from '../processColors';
import { isPriorityAlgorithm } from './snapshotHelpers';

interface MetricsTableProps {
  timeline: Timeline;
  tick: number;
}

const STATE_STYLE: Record<ProcessState, string> = {
  'not-arrived': 'border-slate-300 bg-white text-slate-600',
  ready: 'border-amber-500 bg-amber-50 text-amber-900',
  running: 'border-emerald-600 bg-emerald-50 text-emerald-900',
  done: 'border-slate-400 bg-slate-100 text-slate-700',
};

const STATE_LABEL: Record<ProcessState, string> = {
  'not-arrived': 'not arrived',
  ready: 'ready',
  running: 'running',
  done: 'done',
};

const fmt = (n: number | null) => (n === null ? '—' : String(n));
const fmtAvg = (n: number | undefined) => (n === undefined ? '—' : String(Math.round(n * 100) / 100));

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="flex flex-col rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5" title={hint}>
      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">{label}</span>
      <span className="font-mono text-lg font-bold text-slate-900">{value}</span>
    </div>
  );
}

export function MetricsTable({ timeline, tick }: MetricsTableProps) {
  // Metrics count what happened before the end of the displayed tick.
  const at = Math.min(tick + 1, timeline.endTime);
  const m = computeMetrics(timeline, at);
  const snap = timeline.snapshots[tick];
  const views = new Map(snap.processes.map((p) => [p.pid, p]));
  const showPriority = isPriorityAlgorithm(timeline.config.algorithm);
  const showLevel = timeline.config.algorithm.kind === 'mfq';
  const th = 'px-2 py-1.5 font-semibold';

  return (
    <Panel
      title="Metrics"
      icon={<Table size={16} />}
      aside={<span className="text-xs text-slate-600">up to time {at} · averages over finished processes only</span>}
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Stat label="Avg waiting" value={fmtAvg(m.averages?.waiting)} hint="Waiting = turnaround − burst" />
        <Stat label="Avg turnaround" value={fmtAvg(m.averages?.turnaround)} hint="Turnaround = completion − arrival" />
        <Stat label="Avg response" value={fmtAvg(m.averages?.response)} hint="Response = first time on CPU − arrival" />
        <Stat
          label="CPU utilization"
          value={`${Math.round(m.cpuUtilization * 100)}%`}
          hint="Ticks spent running processes ÷ elapsed ticks"
        />
        <Stat label="Context switches" value={String(m.contextSwitches)} hint="Times the CPU changed process" />
      </div>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100 text-xs text-slate-700">
            <tr>
              <th className={th}>Process</th>
              <th className={th}>State</th>
              <th className={`${th} text-right`}>Arrival</th>
              <th className={`${th} text-right`}>Burst</th>
              {showPriority && <th className={`${th} text-right`}>Priority</th>}
              {showLevel && <th className={`${th} text-right`}>Level</th>}
              <th className={`${th} text-right`}>Left</th>
              <th className={`${th} text-right`}>Completion</th>
              <th className={`${th} text-right`} title="completion − arrival">
                Turnaround
              </th>
              <th className={`${th} text-right`} title="turnaround − burst">
                Waiting
              </th>
              <th className={`${th} text-right`} title="first time on CPU − arrival">
                Response
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-mono">
            {m.processes.map((p) => {
              const v = views.get(p.pid)!;
              const aged = v.effectivePriority !== undefined && v.effectivePriority !== v.priority;
              return (
                <tr key={p.pid} className={v.state === 'running' ? 'bg-emerald-50/60' : ''}>
                  <td className="px-2 py-1">
                    <span className="rounded px-1.5 font-bold text-slate-900" style={{ backgroundColor: processColor(p.pid) }}>
                      P{p.pid}
                    </span>
                  </td>
                  <td className="px-2 py-1 font-sans">
                    <span className={`rounded-full border px-2 text-xs ${STATE_STYLE[v.state]}`}>{STATE_LABEL[v.state]}</span>
                  </td>
                  <td className="px-2 py-1 text-right">{p.arrival}</td>
                  <td className="px-2 py-1 text-right">{p.burst}</td>
                  {showPriority && (
                    <td className="px-2 py-1 text-right">{aged ? `${v.priority}→${v.effectivePriority}` : v.priority}</td>
                  )}
                  {showLevel && <td className="px-2 py-1 text-right">{v.state === 'done' ? '—' : fmt(v.level ?? null)}</td>}
                  <td className="px-2 py-1 text-right">{v.remaining}</td>
                  <td className="px-2 py-1 text-right">{fmt(p.completion)}</td>
                  <td className="px-2 py-1 text-right">{fmt(p.turnaround)}</td>
                  <td className="px-2 py-1 text-right">{fmt(p.waiting)}</td>
                  <td className="px-2 py-1 text-right">{fmt(p.response)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
