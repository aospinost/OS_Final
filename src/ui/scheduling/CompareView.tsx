/**
 * Compare mode (CLAUDE.md §5 feature 4): the same workload under two
 * algorithms, on one shared clock and one shared time axis, with a scoreboard.
 */
import { MessageSquareText, Scale, Trophy } from 'lucide-react';
import { describeTick } from '../../core/narration';
import { computeMetrics, type MetricsSummary } from '../../core/scheduling/metrics';
import type { Timeline } from '../../core/scheduling/types';
import { Panel } from '../Panel';
import { processColor } from '../processColors';
import { CpuView } from './CpuView';
import { GanttChart } from './GanttChart';
import { ReadyQueues } from './ReadyQueues';

export interface CompareSide {
  timeline: Timeline;
  label: string;
}

interface CompareViewProps {
  a: CompareSide;
  b: CompareSide;
  tick: number;
  onSelectTick: (tick: number) => void;
}

const SIDE_STYLE = {
  A: 'bg-indigo-600 text-white',
  B: 'bg-amber-400 text-slate-950',
} as const;

function SideBadge({ side }: { side: 'A' | 'B' }) {
  return (
    <span className={`inline-flex h-6 w-6 items-center justify-center rounded-md font-mono text-sm font-black ${SIDE_STYLE[side]}`}>
      {side}
    </span>
  );
}

interface ColumnProps {
  side: 'A' | 'B';
  data: CompareSide;
  tick: number;
}

function GanttPart({ side, data, tick, axisEnd, onSelectTick }: ColumnProps & { axisEnd: number; onSelectTick: (t: number) => void }) {
  const tl = data.timeline;
  return (
    <GanttChart
      timeline={tl}
      tick={tick}
      onSelectTick={onSelectTick}
      axisEnd={axisEnd}
      title={
        <span className="flex items-center gap-2">
          <SideBadge side={side} /> {data.label}
          {tick >= tl.endTime && (
            <span className="rounded bg-slate-200 px-1.5 text-xs font-semibold text-slate-800">all done at {tl.endTime}</span>
          )}
        </span>
      }
    />
  );
}

function DetailPart({ side, data, tick }: ColumnProps) {
  const tl = data.timeline;
  const t = Math.min(tick, tl.endTime);
  const snapshot = tl.snapshots[t];
  return (
    <section aria-label={`Algorithm ${side}: ${data.label}`} className="flex min-w-0 flex-col gap-3">
      <CpuView timeline={tl} snapshot={snapshot} />
      <ReadyQueues snapshot={snapshot} algorithm={tl.config.algorithm} />
      <Panel
        title={
          <span className="flex items-center gap-2">
            <SideBadge side={side} /> Why · time {t}
          </span>
        }
        icon={<MessageSquareText size={16} />}
      >
        <ul aria-live="polite" className="flex flex-col gap-1">
          {describeTick(snapshot).map((line, i) => (
            <li key={`${t}-${i}`} className="rounded-md border-l-4 border-indigo-500 bg-indigo-50 px-2 py-1 text-sm text-slate-800">
              {line}
            </li>
          ))}
        </ul>
      </Panel>
    </section>
  );
}

type Direction = 'lower' | 'higher';

interface Row {
  label: string;
  hint: string;
  a: number | null;
  b: number | null;
  better: Direction;
  format: (n: number) => string;
}

const round = (n: number) => String(Math.round(n * 100) / 100);
const percent = (n: number) => `${Math.round(n * 100)}%`;

function rows(ma: MetricsSummary, mb: MetricsSummary, a: Timeline, b: Timeline, final: boolean): Row[] {
  return [
    { label: 'Avg waiting', hint: 'turnaround − burst', a: ma.averages?.waiting ?? null, b: mb.averages?.waiting ?? null, better: 'lower', format: round },
    { label: 'Avg turnaround', hint: 'completion − arrival', a: ma.averages?.turnaround ?? null, b: mb.averages?.turnaround ?? null, better: 'lower', format: round },
    { label: 'Avg response', hint: 'first time on CPU − arrival', a: ma.averages?.response ?? null, b: mb.averages?.response ?? null, better: 'lower', format: round },
    { label: 'CPU utilization', hint: 'time running processes ÷ elapsed time', a: ma.cpuUtilization, b: mb.cpuUtilization, better: 'higher', format: percent },
    { label: 'Context switches', hint: 'times the CPU changed process', a: ma.contextSwitches, b: mb.contextSwitches, better: 'lower', format: String },
    { label: 'All done at', hint: 'time the last process finishes', a: final ? a.endTime : null, b: final ? b.endTime : null, better: 'lower', format: String },
  ];
}

function winner(r: Row): 'A' | 'B' | 'tie' | null {
  if (r.a === null || r.b === null) return null;
  const da = Math.round(r.a * 1000);
  const db = Math.round(r.b * 1000);
  if (da === db) return 'tie';
  return (r.better === 'lower' ? da < db : da > db) ? 'A' : 'B';
}

function Scoreboard({ a, b, tick }: { a: CompareSide; b: CompareSide; tick: number }) {
  const final = tick >= Math.max(a.timeline.endTime, b.timeline.endTime);
  const ma = computeMetrics(a.timeline, Math.min(tick + 1, a.timeline.endTime));
  const mb = computeMetrics(b.timeline, Math.min(tick + 1, b.timeline.endTime));
  const table = rows(ma, mb, a.timeline, b.timeline, final);
  const wins = { A: 0, B: 0 };
  if (final) for (const r of table) {
    const w = winner(r);
    if (w === 'A' || w === 'B') wins[w]++;
  }
  const fmt = (r: Row, v: number | null) => (v === null ? '—' : r.format(v));
  const per = (m: MetricsSummary) => new Map(m.processes.map((p) => [p.pid, p]));
  const pa = per(ma);
  const pb = per(mb);

  return (
    <Panel
      title="Scoreboard"
      icon={<Scale size={16} />}
      aside={
        <span className="text-xs text-slate-600">
          {final ? 'Final results' : `So far (up to time ${tick + 1}) · the winner is shown when both are done`}
        </span>
      }
    >
      <div className="grid gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="overflow-x-auto">
          <table className="w-full text-sm whitespace-nowrap">
            <caption className="sr-only">Algorithm A against algorithm B</caption>
            <thead className="text-xs text-slate-600">
              <tr>
                <th className="px-2 py-1 text-left font-semibold">Metric</th>
                <th className="px-2 py-1 text-right font-semibold" title={a.label}>
                  <SideBadge side="A" />
                  <span className="sr-only">{a.label}</span>
                </th>
                <th className="px-2 py-1 text-right font-semibold" title={b.label}>
                  <SideBadge side="B" />
                  <span className="sr-only">{b.label}</span>
                </th>
                <th className="px-2 py-1 text-left font-semibold">Better</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {table.map((r) => {
                const w = final ? winner(r) : null;
                const cell = (side: 'A' | 'B') =>
                  `px-2 py-1 text-right ${w === side ? 'bg-emerald-100 font-bold text-emerald-950' : ''}`;
                return (
                  <tr key={r.label} className="border-t border-slate-200">
                    <th scope="row" className="px-2 py-1 text-left font-sans font-semibold text-slate-800" title={r.hint}>
                      {r.label}
                      <span className="block text-[11px] font-normal text-slate-500">
                        {r.better} is better · {r.hint}
                      </span>
                    </th>
                    <td className={cell('A')}>{fmt(r, r.a)}</td>
                    <td className={cell('B')}>{fmt(r, r.b)}</td>
                    <td className="px-2 py-1 font-sans text-sm">
                      {w === 'tie' ? 'tie' : w ? (
                        <span className="inline-flex items-center gap-1">
                          <Trophy aria-hidden="true" size={13} className="text-emerald-700" /> <SideBadge side={w} />
                        </span>
                      ) : (
                        ''
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {final && (
            <p className="mt-1 text-sm font-semibold text-slate-800">
              A is better on {wins.A}, B on {wins.B}
              {table.length - wins.A - wins.B > 0 && `, tied on ${table.length - wins.A - wins.B}`}. No algorithm is best at
              everything.
            </p>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm whitespace-nowrap">
            <caption className="pb-1 text-left text-xs font-semibold text-slate-700">Per process: waiting and response time</caption>
            <thead className="text-xs text-slate-600">
              <tr>
                <th className="px-2 py-1 text-left font-semibold">Process</th>
                <th className="px-2 py-1 text-right font-semibold">Wait A</th>
                <th className="px-2 py-1 text-right font-semibold">Wait B</th>
                <th className="px-2 py-1 text-right font-semibold">Resp. A</th>
                <th className="px-2 py-1 text-right font-semibold">Resp. B</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {ma.processes.map((p) => {
                const q = pb.get(p.pid);
                const v = (n: number | null | undefined) => (n === null || n === undefined ? '—' : String(n));
                return (
                  <tr key={p.pid} className="border-t border-slate-200">
                    <td className="px-2 py-0.5">
                      <span className="rounded px-1.5 font-bold text-slate-900" style={{ backgroundColor: processColor(p.pid) }}>
                        P{p.pid}
                      </span>
                    </td>
                    <td className="px-2 py-0.5 text-right">{v(pa.get(p.pid)?.waiting)}</td>
                    <td className="px-2 py-0.5 text-right">{v(q?.waiting)}</td>
                    <td className="px-2 py-0.5 text-right">{v(p.response)}</td>
                    <td className="px-2 py-0.5 text-right">{v(q?.response)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="text-xs text-slate-600">— = not finished (waiting) or not started (response) yet.</p>
        </div>
      </div>
    </Panel>
  );
}

export function CompareView({ a, b, tick, onSelectTick }: CompareViewProps) {
  const axisEnd = Math.max(a.timeline.endTime, b.timeline.endTime);
  return (
    <>
      <div className="grid gap-3 lg:grid-cols-2">
        <GanttPart side="A" data={a} tick={tick} axisEnd={axisEnd} onSelectTick={onSelectTick} />
        <GanttPart side="B" data={b} tick={tick} axisEnd={axisEnd} onSelectTick={onSelectTick} />
      </div>
      <Scoreboard a={a} b={b} tick={tick} />
      <div className="grid gap-3 lg:grid-cols-2">
        <DetailPart side="A" data={a} tick={tick} />
        <DetailPart side="B" data={b} tick={tick} />
      </div>
    </>
  );
}
