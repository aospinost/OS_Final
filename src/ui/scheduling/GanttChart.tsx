/**
 * Gantt chart of CPU use (adapted from the legacy live Gantt chart).
 * The axis always spans the whole run so the chart does not jump while
 * playing; only the part up to the current tick is drawn.
 */
import { BarChart3 } from 'lucide-react';
import type { ReactNode } from 'react';
import type { GanttSegment, Timeline } from '../../core/scheduling/types';
import { Panel } from '../Panel';
import { hatched, processColor } from '../processColors';

interface GanttChartProps {
  timeline: Timeline;
  tick: number;
  onSelectTick?: (tick: number) => void;
  /** Draw the axis up to this time instead of this run's end (compare mode: same scale on both sides). */
  axisEnd?: number;
  title?: ReactNode;
}

const MIN_TICK_PX = 18;

function segmentStyle(s: GanttSegment) {
  if (s.kind === 'idle') return { backgroundColor: '#e2e8f0' };
  const color = processColor(s.pid!);
  return { background: s.kind === 'switch' ? hatched(color) : color };
}

function segmentLabel(s: GanttSegment): string {
  if (s.kind === 'idle') return 'idle';
  if (s.kind === 'switch') return 'CS';
  return `P${s.pid}`;
}

function segmentTitle(s: GanttSegment): string {
  const span = `from ${s.start} to ${s.end}`;
  if (s.kind === 'idle') return `CPU idle ${span}`;
  if (s.kind === 'switch') return `Context switch to P${s.pid} ${span}`;
  return `P${s.pid} runs ${span}`;
}

export function GanttChart({ timeline, tick: rawTick, onSelectTick, axisEnd, title = 'Gantt chart' }: GanttChartProps) {
  const total = Math.max(axisEnd ?? timeline.endTime, timeline.endTime, 1);
  const tick = Math.min(rawTick, timeline.endTime);
  const segments = timeline.snapshots[tick].gantt;
  const isFinal = tick >= timeline.endTime;
  const pct = (t: number) => `${(t / total) * 100}%`;

  // Axis labels at every boundary drawn so far (classic Gantt), plus the end of the run.
  const boundaries = new Set<number>([0]);
  for (const s of segments) boundaries.add(s.end);

  return (
    <Panel
      title={title}
      icon={<BarChart3 size={16} />}
      aside={
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="flex items-center gap-1">
            <span className="h-3 w-4 rounded-sm border border-slate-300 bg-slate-200" /> idle
          </span>
          {(timeline.config.contextSwitch ?? 0) > 0 && (
            <span className="flex items-center gap-1">
              <span className="h-3 w-4 rounded-sm border border-slate-300" style={{ background: hatched('#94a3b8') }} />{' '}
              CS = context switch
            </span>
          )}
        </div>
      }
    >
      <div className="overflow-x-auto px-3 pb-1">
        <div className="relative" style={{ minWidth: `${total * MIN_TICK_PX}px` }}>
          {/* Bars */}
          <div
            className="relative h-11 rounded-md border border-dashed border-slate-300 bg-slate-50"
            role="img"
            aria-label={`Gantt chart up to time ${Math.min(tick + 1, timeline.endTime)}: ${segments
              .map((s) => `${segmentLabel(s)} ${s.start}–${s.end}`)
              .join(', ')}`}
          >
            {segments.map((s) => (
              <div
                key={`${s.start}-${s.kind}`}
                title={segmentTitle(s)}
                className="absolute inset-y-0 flex items-center justify-center overflow-hidden border-r-2 border-white font-mono text-xs font-bold text-slate-900"
                style={{ left: pct(s.start), width: pct(s.end - s.start), ...segmentStyle(s) }}
              >
                <span className={s.kind === 'switch' ? 'rounded bg-white/85 px-0.5' : ''}>{segmentLabel(s)}</span>
              </div>
            ))}
            {/* Current tick */}
            {!isFinal && (
              <div
                className="pointer-events-none absolute -inset-y-1 rounded-sm ring-2 ring-indigo-600"
                style={{ left: pct(tick), width: pct(1) }}
              />
            )}
            {/* Click to jump */}
            {onSelectTick && (
              <div className="absolute inset-0 flex">
                {Array.from({ length: total }, (_, t) => (
                  <button
                    key={t}
                    type="button"
                    tabIndex={-1}
                    aria-hidden="true"
                    title={`Go to time ${t}`}
                    className="h-full flex-1 cursor-pointer hover:bg-indigo-500/10"
                    onClick={() => onSelectTick(t)}
                  />
                ))}
              </div>
            )}
          </div>
          {/* Axis */}
          <div className="relative mt-1 h-4 font-mono text-[11px] text-slate-600">
            {[...boundaries].map((b) => (
              <span key={b} className="absolute -translate-x-1/2" style={{ left: pct(b) }}>
                {b}
              </span>
            ))}
            {!boundaries.has(timeline.endTime) && (
              <span className="absolute -translate-x-1/2 text-slate-400" style={{ left: pct(timeline.endTime) }}>
                {timeline.endTime}
              </span>
            )}
          </div>
        </div>
      </div>
    </Panel>
  );
}
