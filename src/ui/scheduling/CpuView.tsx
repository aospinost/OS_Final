/** What the CPU is doing during the current tick (adapted from the legacy CPU core visualizer). */
import { Clock, Cpu, RefreshCw } from 'lucide-react';
import type { Snapshot, Timeline } from '../../core/scheduling/types';
import { Panel } from '../Panel';
import { ProcessChip } from '../ProcessChip';
import { hatched, processColor } from '../processColors';
import { cpuProcess, runningQuantum } from './snapshotHelpers';

interface CpuViewProps {
  timeline: Timeline;
  snapshot: Snapshot;
}

function Bar({ value, max, color, label }: { value: number; max: number; color: string; label: string }) {
  return (
    <div
      className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      <div className="h-full rounded-full transition-[width]" style={{ width: `${(value / max) * 100}%`, background: color }} />
    </div>
  );
}

export function CpuView({ timeline, snapshot }: CpuViewProps) {
  const cpu = snapshot.cpu;
  const proc = cpuProcess(snapshot);
  const quantum = runningQuantum(timeline.config.algorithm, cpu?.kind === 'run' ? proc : undefined);

  const status =
    cpu === null ? 'Finished' : cpu.kind === 'idle' ? 'Idle' : cpu.kind === 'switch' ? 'Context switch' : 'Busy';

  return (
    <Panel
      title="CPU"
      icon={<Cpu size={16} />}
      aside={
        <span
          className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
            status === 'Busy'
              ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
              : status === 'Context switch'
                ? 'border-amber-600 bg-amber-50 text-amber-800'
                : 'border-slate-300 bg-slate-100 text-slate-700'
          }`}
        >
          {status}
        </span>
      }
    >
      <div className="flex min-h-[92px] flex-col justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
        {cpu === null && (
          <p className="text-sm text-slate-700">
            {timeline.truncated
              ? `The run was stopped at the time limit (${timeline.endTime}).`
              : `All processes finished at time ${timeline.endTime}.`}
          </p>
        )}
        {cpu?.kind === 'idle' && <p className="text-sm text-slate-700">No process is ready. The CPU waits.</p>}
        {cpu?.kind === 'switch' && proc && (
          <div className="flex items-center gap-3">
            <span
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300"
              style={{ background: hatched(processColor(proc.pid)) }}
            >
              <RefreshCw aria-hidden="true" size={18} className="rounded bg-white/80 text-slate-800" />
            </span>
            <p className="text-sm text-slate-700">
              Saving the old state and loading <ProcessChip pid={proc.pid} />. No useful work this tick.
            </p>
          </div>
        )}
        {cpu?.kind === 'run' && proc && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ProcessChip pid={proc.pid} size="md" />
                {proc.level !== undefined && <span className="text-xs text-slate-600">from Level {proc.level}</span>}
                {proc.effectivePriority !== undefined && (
                  <span className="text-xs text-slate-600">priority {proc.effectivePriority}</span>
                )}
              </div>
              <span className="text-sm text-slate-700">
                <strong className="font-mono">{proc.burst - proc.remaining}</strong> of {proc.burst} done ·{' '}
                <strong className="font-mono">{proc.remaining}</strong> left after this tick
              </span>
            </div>
            <Bar
              value={proc.burst - proc.remaining}
              max={proc.burst}
              color={processColor(proc.pid)}
              label={`P${proc.pid} progress`}
            />
            {quantum !== null && (
              <div className="flex items-center gap-2 text-xs text-slate-700">
                <Clock aria-hidden="true" size={14} className="shrink-0 text-indigo-600" />
                <span className="shrink-0">
                  Quantum: <strong className="font-mono">{snapshot.sliceUsed}</strong> / {quantum}
                </span>
                <Bar value={snapshot.sliceUsed} max={quantum} color="#6366f1" label="Quantum used" />
              </div>
            )}
          </>
        )}
      </div>
    </Panel>
  );
}
