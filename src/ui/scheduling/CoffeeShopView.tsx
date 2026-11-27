/**
 * Coffee-shop metaphor (CLAUDE.md §5): one barista (CPU), customers
 * (processes) with orders of different sizes (bursts), lines (ready queues),
 * VIP numbers (priority), a kitchen timer (quantum) and floors of lines (MFQ
 * levels). Waiting customers get visibly impatient.
 * "Show technical names" swaps every metaphor word for the OS term.
 */
import { Angry, CheckCircle2, ChefHat, Coffee, Frown, Meh, RefreshCw, Smile, Timer } from 'lucide-react';
import type { AlgorithmConfig, ProcessView, Snapshot, Timeline } from '../../core/scheduling/types';
import { DEFAULT_MFQ_LEVELS } from '../../core/scheduling/types';
import { hatched, processColor } from '../processColors';
import { cpuProcess, IMPATIENT_AFTER, isPriorityAlgorithm, runningQuantum, STARVING_AFTER } from './snapshotHelpers';

interface CoffeeShopViewProps {
  timeline: Timeline;
  snapshot: Snapshot;
  technical: boolean;
}

type Terms = ReturnType<typeof terms>;

function terms(technical: boolean) {
  const t = (meta: string, tech: string) => (technical ? tech : meta);
  return {
    name: (pid: number) => t(`#${pid}`, `P${pid}`),
    fullName: (pid: number) => t(`Customer ${pid}`, `P${pid}`),
    cpu: t('Barista', 'CPU'),
    order: t('order', 'burst'),
    left: t('to go', 'left'),
    unit: t('min', 'ticks'),
    line: t('Line', 'Ready queue'),
    floor: (i: number) => t(`Floor ${i}`, `Level ${i}`),
    vip: t('VIP', 'priority'),
    timer: t('Kitchen timer', 'Quantum'),
    noTimer: t('no timer', 'FCFS'),
    street: t('On their way', 'Not arrived yet'),
    served: t('Served', 'Finished'),
    waited: t('waited', 'waiting'),
    idle: t('No customers. The barista waits.', 'Idle: no process is ready.'),
    switching: (pid: number) =>
      t(`Cleaning up and starting #${pid}'s order…`, `Context switch: loading P${pid}. No useful work.`),
    closed: t('Everyone has been served.', 'All processes finished.'),
    arrivesAt: (time: number) => t(`arrives at ${time}`, `arrives at ${time}`),
  };
}

function queueTitle(index: number, algorithm: AlgorithmConfig, T: Terms): string {
  if (algorithm.kind === 'mfq') {
    const quantum = (algorithm.levels ?? DEFAULT_MFQ_LEVELS)[index]?.quantum ?? null;
    const rule = quantum === null ? T.noTimer : `${T.timer.toLowerCase()} ${quantum} ${T.unit}`;
    return `${T.floor(index)} · ${rule}`;
  }
  if (algorithm.kind === 'rr') return `${T.line} · ${T.timer.toLowerCase()} ${algorithm.quantum} ${T.unit}`;
  if (isPriorityAlgorithm(algorithm)) return `${T.line} · best ${T.vip} first (lower number = served first)`;
  if (algorithm.kind === 'sjf-np') return `${T.line} · smallest ${T.order} first`;
  if (algorithm.kind === 'srtf') return `${T.line} · least ${T.order} left first`;
  return `${T.line} · first come, first served`;
}

function Mood({ wait }: { wait: number }) {
  const props = { 'aria-hidden': true, size: 16 } as const;
  if (wait >= STARVING_AFTER) return <Angry {...props} />;
  if (wait >= IMPATIENT_AFTER + 2) return <Frown {...props} />;
  if (wait >= IMPATIENT_AFTER) return <Meh {...props} />;
  return <Smile {...props} />;
}

function moodWord(wait: number): string {
  if (wait >= STARVING_AFTER) return 'starving';
  if (wait >= IMPATIENT_AFTER) return 'impatient';
  return 'happy';
}

function Customer({ p, T, showVip, faded }: { p: ProcessView; T: Terms; showVip: boolean; faded?: boolean }) {
  const waiting = p.state === 'ready';
  const starving = waiting && p.currentWait >= STARVING_AFTER;
  const impatient = waiting && p.currentWait >= IMPATIENT_AFTER;
  return (
    <div
      className={`flex w-[58px] flex-col items-center gap-0.5 ${faded ? 'opacity-60' : ''}`}
      title={`${T.fullName(p.pid)}: ${T.order} ${p.burst}, ${p.remaining} ${T.left}${
        waiting ? `, ${T.waited} ${p.currentWait} (${moodWord(p.currentWait)})` : ''
      }`}
    >
      <div
        className={`relative flex h-11 w-11 items-center justify-center rounded-full border-2 text-slate-900 ${
          starving ? 'animate-[shake_0.5s_ease-in-out_infinite] border-rose-600' : impatient ? 'border-amber-600' : 'border-slate-900/25'
        }`}
        style={{ backgroundColor: processColor(p.pid) }}
      >
        <span className="font-mono text-sm font-bold">{T.name(p.pid)}</span>
        {waiting && (
          <span className="absolute -right-1.5 -top-1.5 rounded-full border border-slate-300 bg-white p-0.5">
            <Mood wait={p.currentWait} />
          </span>
        )}
        {showVip && p.effectivePriority !== undefined && (
          <span className="absolute -bottom-1.5 -left-1.5 rounded-full border border-indigo-300 bg-indigo-50 px-1 font-mono text-[10px] font-bold text-indigo-800">
            {T.vip === 'VIP' ? 'VIP' : 'pri'} {p.effectivePriority}
          </span>
        )}
      </div>
      <span className="whitespace-nowrap text-[11px] text-slate-700">
        {p.remaining}/{p.burst} {T.left}
      </span>
      {impatient && (
        <span className={`whitespace-nowrap text-[11px] font-semibold ${starving ? 'text-rose-700' : 'text-amber-700'}`}>
          {T.waited} {p.currentWait}
        </span>
      )}
    </div>
  );
}

export function CoffeeShopView({ timeline, snapshot, technical }: CoffeeShopViewProps) {
  const T = terms(technical);
  const algorithm = timeline.config.algorithm;
  const showVip = isPriorityAlgorithm(algorithm);
  const byPid = new Map(snapshot.processes.map((p) => [p.pid, p]));
  const street = snapshot.processes.filter((p) => p.state === 'not-arrived');
  const served = snapshot.processes.filter((p) => p.state === 'done');
  const cpu = snapshot.cpu;
  const atCounter = cpuProcess(snapshot);
  const quantum = runningQuantum(algorithm, cpu?.kind === 'run' ? atCounter : undefined);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_200px] gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3 sm:grid-cols-[110px_minmax(0,1fr)_210px_110px]">
      {/* Street */}
      <div className="hidden flex-col gap-1 sm:flex">
        <h3 className="text-xs font-bold text-amber-900">{T.street}</h3>
        <div className="flex flex-wrap gap-1">
          {street.length === 0 && <span className="text-xs text-slate-500">nobody</span>}
          {street.map((p) => (
            <div key={p.pid} className="flex flex-col items-center">
              <Customer p={p} T={T} showVip={showVip} faded />
              <span className="text-[10px] text-slate-600">{T.arrivesAt(p.arrival)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Lines */}
      <div className="flex min-w-0 flex-col gap-2">
        {snapshot.queues.map((q, i) => (
          <div key={q.id} className="flex flex-col gap-1">
            <h3 className="text-xs font-bold text-amber-900">{queueTitle(i, algorithm, T)}</h3>
            <div className="flex min-h-[70px] flex-row-reverse flex-wrap items-start gap-1 rounded-lg border border-dashed border-amber-300 bg-white/70 p-1.5">
              {q.pids.length === 0 && <span className="self-center px-1 text-xs text-slate-500">empty</span>}
              {/* Reversed so the head of the line stands closest to the counter (right). */}
              {q.pids.map((pid) => (
                <Customer key={pid} p={byPid.get(pid)!} T={T} showVip={showVip} />
              ))}
            </div>
          </div>
        ))}
        <p className="text-[11px] text-slate-600">The first in line stands on the right, next to the counter.</p>
      </div>

      {/* Counter */}
      <div className="flex flex-col gap-1.5 rounded-lg border-2 border-amber-700/40 bg-white p-2">
        <h3 className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
          <ChefHat aria-hidden="true" size={16} /> {T.cpu}
        </h3>
        {cpu === null && (
          <p className="flex items-center gap-1 text-sm text-slate-700">
            <CheckCircle2 aria-hidden="true" size={16} className="text-emerald-700" /> {T.closed}
          </p>
        )}
        {cpu?.kind === 'idle' && (
          <p className="flex items-center gap-1 text-sm text-slate-700">
            <Coffee aria-hidden="true" size={16} /> {T.idle}
          </p>
        )}
        {cpu?.kind === 'switch' && atCounter && (
          <div className="flex items-center gap-2">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-300"
              style={{ background: hatched(processColor(atCounter.pid)) }}
            >
              <RefreshCw aria-hidden="true" size={16} className="rounded bg-white/80" />
            </span>
            <p className="text-xs text-slate-700">{T.switching(atCounter.pid)}</p>
          </div>
        )}
        {cpu?.kind === 'run' && atCounter && (
          <>
            <div className="flex items-center gap-2">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-emerald-700 font-mono text-sm font-bold text-slate-900"
                style={{ backgroundColor: processColor(atCounter.pid) }}
              >
                {T.name(atCounter.pid)}
              </div>
              <div className="text-xs text-slate-700">
                <div className="font-semibold">Serving {T.fullName(atCounter.pid)}</div>
                <div>
                  {T.order}: {atCounter.burst - atCounter.remaining}/{atCounter.burst} {T.unit} done
                </div>
              </div>
            </div>
            <div className="flex gap-0.5" aria-hidden="true">
              {Array.from({ length: atCounter.burst }, (_, i) => (
                <span
                  key={i}
                  className="h-2 flex-1 rounded-sm border border-slate-300"
                  style={{ backgroundColor: i < atCounter.burst - atCounter.remaining ? processColor(atCounter.pid) : 'white' }}
                />
              ))}
            </div>
            {quantum !== null && (
              <div className="flex items-center gap-1 text-xs text-slate-700">
                <Timer aria-hidden="true" size={14} className="text-indigo-700" />
                {T.timer}: <strong className="font-mono">{snapshot.sliceUsed}</strong>/{quantum} {T.unit}
              </div>
            )}
          </>
        )}
      </div>

      {/* Served */}
      <div className="hidden flex-col gap-1 sm:flex">
        <h3 className="text-xs font-bold text-amber-900">{T.served}</h3>
        <div className="flex flex-wrap gap-1">
          {served.length === 0 && <span className="text-xs text-slate-500">nobody yet</span>}
          {served.map((p) => (
            <span
              key={p.pid}
              className="flex items-center gap-0.5 rounded-full border border-slate-900/20 px-1.5 font-mono text-xs font-bold text-slate-900"
              style={{ backgroundColor: processColor(p.pid) }}
              title={`${T.fullName(p.pid)} finished at ${p.completion}`}
            >
              <CheckCircle2 aria-hidden="true" size={12} />
              {T.name(p.pid)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
