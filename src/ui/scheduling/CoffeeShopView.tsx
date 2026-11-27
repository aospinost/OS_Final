/**
 * Coffee-shop metaphor (CLAUDE.md §5): one barista (CPU), customers
 * (processes) with orders of different sizes (bursts), lines (ready queues),
 * VIP numbers (priority), a kitchen timer (quantum) and floors of lines (MFQ
 * levels). Waiting customers get visibly impatient.
 * "Show technical names" swaps the drawing for plain labelled discs and every
 * metaphor word for the OS term.
 */
import type { AlgorithmConfig, ProcessView, Snapshot, Timeline } from '../../core/scheduling/types';
import { DEFAULT_MFQ_LEVELS } from '../../core/scheduling/types';
import { hatched, processColor } from '../processColors';
import { Person, type Mood } from './Person';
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
    technical,
    name: (pid: number) => t(`Customer ${pid}`, `P${pid}`),
    cpu: t('Barista', 'CPU'),
    order: t('order', 'burst'),
    left: t('min left', 'left'),
    unit: t('min', 'ticks'),
    line: t('Line', 'Ready queue'),
    floor: (i: number) => t(`Floor ${i}`, `Level ${i}`),
    timer: t('Kitchen timer', 'Quantum'),
    street: t('Outside (not here yet)', 'Not arrived yet'),
    served: t('Served, leaving', 'Finished'),
    waited: t('waiting', 'waiting'),
    idle: t('No customers. The barista waits.', 'Idle: no process is ready.'),
    switching: (pid: number) =>
      t(`Putting the last order aside and setting up Customer ${pid}'s…`, `Context switch: loading P${pid}. No useful work.`),
    closed: t('Everyone has been served.', 'All processes finished.'),
  };
}

function queueTitle(index: number, algorithm: AlgorithmConfig, T: Terms): string {
  if (algorithm.kind === 'mfq') {
    const quantum = (algorithm.levels ?? DEFAULT_MFQ_LEVELS)[index]?.quantum ?? null;
    const rule = quantum === null ? (T.technical ? 'FCFS' : 'no timer') : `${T.timer.toLowerCase()} ${quantum} ${T.unit}`;
    return `${T.floor(index)} · ${rule}`;
  }
  if (algorithm.kind === 'rr') return `${T.line} · ${T.timer.toLowerCase()} ${algorithm.quantum} ${T.unit}`;
  if (isPriorityAlgorithm(algorithm))
    return T.technical ? `${T.line} · best priority first (lower number = higher priority)` : `${T.line} · best VIP number first (1 before 2)`;
  if (algorithm.kind === 'sjf-np') return `${T.line} · smallest ${T.order} first`;
  if (algorithm.kind === 'srtf') return `${T.line} · least ${T.order} left first`;
  return `${T.line} · first come, first served`;
}

function moodOf(p: ProcessView): Mood {
  if (p.state !== 'ready') return 'happy';
  if (p.currentWait >= STARVING_AFTER) return 'angry';
  if (p.currentWait >= IMPATIENT_AFTER + 2) return 'sad';
  if (p.currentWait >= IMPATIENT_AFTER) return 'neutral';
  return 'happy';
}

const MOOD_WORD: Record<Mood, string> = { happy: 'happy', neutral: 'impatient', sad: 'impatient', angry: 'starving' };

function Customer({ p, T, showVip, faded, cup }: { p: ProcessView; T: Terms; showVip: boolean; faded?: boolean; cup?: boolean }) {
  const waiting = p.state === 'ready';
  const mood = moodOf(p);
  const starving = mood === 'angry';
  const impatient = waiting && p.currentWait >= IMPATIENT_AFTER;
  const vip = showVip && p.effectivePriority !== undefined;
  return (
    <div
      className={`relative flex w-[62px] flex-col items-center ${faded ? 'opacity-55' : ''}`}
      title={`${T.name(p.pid)}: ${T.order} ${p.burst}, ${p.remaining} ${T.left}${
        waiting ? `, ${T.waited} ${p.currentWait} (${MOOD_WORD[mood]})` : ''
      }`}
    >
      {T.technical ? (
        <div
          className={`flex h-11 w-11 items-center justify-center rounded-full border-2 font-mono text-sm font-bold text-slate-900 ${
            starving ? 'animate-[shake_0.5s_ease-in-out_infinite] border-rose-600' : impatient ? 'border-amber-600' : 'border-slate-700/40'
          }`}
          style={{ backgroundColor: processColor(p.pid) }}
        >
          P{p.pid}
        </div>
      ) : (
        <Person
          color={processColor(p.pid)}
          label={String(p.pid)}
          mood={mood}
          cup={cup}
          height={58}
          className={starving ? 'animate-[shake_0.5s_ease-in-out_infinite]' : ''}
        />
      )}
      {vip && (
        <span className="absolute top-0 -right-1 border border-[#b8860b] bg-[#ffe066] px-0.5 font-mono text-[10px] font-bold text-slate-900">
          {T.technical ? `pri ${p.effectivePriority}` : `VIP ${p.effectivePriority}`}
        </span>
      )}
      <span className="whitespace-nowrap text-[10px] text-slate-800">
        {p.remaining}/{p.burst} {T.technical ? 'left' : 'min'}
      </span>
      {impatient && (
        <span className={`whitespace-nowrap text-[10px] font-bold ${starving ? 'text-rose-700' : 'text-amber-800'}`}>
          {starving && !T.technical ? 'starving! ' : ''}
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

  const scene = technical
    ? 'border border-[#8fa9d1] bg-white'
    : // Cream wall over a checkered floor.
      'cafe-scene';
  const label = technical ? 'text-[#123672]' : 'w-fit bg-[#fbf3e2] px-1 text-[#5a3410]';

  return (
    <div className={`grid grid-cols-[minmax(0,1fr)_190px] gap-3 p-2.5 sm:grid-cols-[120px_minmax(0,1fr)_200px_120px] ${scene}`}>
      {!technical && (
        <div className="col-span-full -mb-1 flex justify-center">
          <span className="border-2 border-[#5a3410] bg-[#3b2311] px-3 py-0.5 font-[family-name:var(--font-display)] text-sm font-bold tracking-wide text-[#ffe6a8] shadow-md">
            ☕ The CPU Café
          </span>
        </div>
      )}

      {/* Outside */}
      <div className="hidden flex-col gap-1 sm:flex">
        <h3 className={`text-xs font-bold ${label}`}>{T.street}</h3>
        <div className="flex flex-wrap gap-1">
          {street.length === 0 && <span className="text-xs text-slate-600">nobody</span>}
          {street.map((p) => (
            <div key={p.pid} className="flex flex-col items-center">
              <Customer p={p} T={T} showVip={showVip} faded />
              <span className="text-[10px] text-slate-700">
                at {technical ? 't=' : 'minute '}
                {p.arrival}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Lines */}
      <div className="flex min-w-0 flex-col gap-2">
        {snapshot.queues.map((q, i) => (
          <div key={q.id} className="flex flex-col gap-0.5">
            <h3 className={`text-xs font-bold ${label}`}>{queueTitle(i, algorithm, T)}</h3>
            <div
              className={`flex min-h-[86px] flex-row-reverse flex-wrap items-end gap-1 px-1.5 py-1 ${
                technical ? 'border border-dashed border-[#8fa9d1] bg-[#f6f9fd]' : 'border-b-4 border-[#b08a5a] bg-white/40'
              }`}
            >
              {q.pids.length === 0 && <span className="self-center px-1 text-xs text-slate-600">empty</span>}
              {/* Reversed so the head of the line stands closest to the counter (right). */}
              {q.pids.map((pid) => (
                <Customer key={pid} p={byPid.get(pid)!} T={T} showVip={showVip} />
              ))}
            </div>
          </div>
        ))}
        <p className="text-[11px] text-slate-700">First in line stands on the right, next to the counter →</p>
      </div>

      {/* Counter */}
      <div className={`flex flex-col gap-1.5 p-2 ${technical ? 'border border-[#8fa9d1] bg-[#f6f9fd]' : ''}`}>
        <h3 className={`text-xs font-bold ${label}`}>{T.cpu}</h3>
        {!technical && (
          <div className="relative flex h-[92px] items-end justify-center gap-1">
            {cpu?.kind === 'run' && atCounter && (
              <div className="z-10 -mr-2">
                <Person color={processColor(atCounter.pid)} label={String(atCounter.pid)} height={66} />
              </div>
            )}
            <div className="relative flex flex-col items-center">
              <Person color="#5d8fd6" barista height={66} mood={cpu?.kind === 'idle' ? 'neutral' : 'happy'} />
              {/* The counter hides the barista's legs. */}
              <div className="absolute inset-x-[-18px] bottom-0 h-7 border-2 border-[#5a3410] bg-[linear-gradient(180deg,#a8743f,#7a4e22)]" />
            </div>
          </div>
        )}
        {cpu === null && <p className="text-sm text-slate-800">✔ {T.closed}</p>}
        {cpu?.kind === 'idle' && <p className="text-sm text-slate-800">{T.idle}</p>}
        {cpu?.kind === 'switch' && atCounter && (
          <div className="flex items-center gap-2">
            <span className="h-8 w-8 shrink-0 border border-slate-400" style={{ background: hatched(processColor(atCounter.pid)) }} />
            <p className="text-xs text-slate-800">{T.switching(atCounter.pid)}</p>
          </div>
        )}
        {cpu?.kind === 'run' && atCounter && (
          <>
            <div className="text-xs text-slate-900">
              <div className="font-bold">
                {technical ? `Running ${T.name(atCounter.pid)}` : `Making ${T.name(atCounter.pid)}'s order`}
              </div>
              <div>
                {T.order}: {atCounter.burst - atCounter.remaining}/{atCounter.burst} {T.unit} done
              </div>
            </div>
            <div className="flex gap-px border border-slate-500 bg-white p-px" aria-hidden="true">
              {Array.from({ length: atCounter.burst }, (_, i) => (
                <span
                  key={i}
                  className="h-2.5 flex-1"
                  style={{ backgroundColor: i < atCounter.burst - atCounter.remaining ? processColor(atCounter.pid) : '#eeeeee' }}
                />
              ))}
            </div>
            {quantum !== null && (
              <div className="text-xs text-slate-900">
                ⏲ {T.timer}: <strong className="font-mono">{snapshot.sliceUsed}</strong>/{quantum} {T.unit}
              </div>
            )}
          </>
        )}
      </div>

      {/* Served */}
      <div className="hidden flex-col gap-1 sm:flex">
        <h3 className={`text-xs font-bold ${label}`}>{T.served}</h3>
        <div className="flex flex-wrap gap-1">
          {served.length === 0 && <span className="text-xs text-slate-600">nobody yet</span>}
          {served.map((p) =>
            technical ? (
              <span
                key={p.pid}
                className="h-fit border border-slate-500 px-1.5 font-mono text-xs font-bold text-slate-900"
                style={{ backgroundColor: processColor(p.pid) }}
                title={`${T.name(p.pid)} finished at ${p.completion}`}
              >
                ✔ P{p.pid}
              </span>
            ) : (
              <span key={p.pid} title={`${T.name(p.pid)} was served at minute ${p.completion}`}>
                <Person color={processColor(p.pid)} label={String(p.pid)} cup height={44} />
              </span>
            ),
          )}
        </div>
      </div>
    </div>
  );
}
