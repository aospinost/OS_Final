/**
 * Contiguous allocation: the same requests run under First, Best and Worst
 * Fit side by side (a race on three parking streets), with animated compaction.
 */
import { Car, Trophy } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { simulateContiguous } from '../../core/memory/contiguous';
import { FIT_STRATEGIES, type ContiguousOperation, type ContiguousStep, type ContiguousTimeline, type FitStrategy } from '../../core/memory/types';
import { describeMemoryStep } from '../../core/narration';
import { Panel } from '../../ui/Panel';
import { usePlayback } from '../../ui/usePlayback';
import { MemoryBar } from '../../ui/memory/MemoryBar';
import { MemoryNarrator } from '../../ui/memory/MemoryNarrator';
import {
  CONTIGUOUS_KINDS,
  CONTIGUOUS_PRESETS,
  contiguousOpLabel,
  contiguousOutcome,
  parseContiguousRows,
  STRATEGY_LABEL,
  STRATEGY_RULE,
  type ContiguousSettings,
} from './contiguousModel';
import { memoryParams } from '../../state/memoryShare';
import { useSyncHash } from '../../state/useSyncHash';
import { NumberSetting, TabFrame } from './TabFrame';
import { useScenario, type InitialScenario } from './useScenario';

type Race = Record<FitStrategy, ContiguousTimeline>;

function runRace(settings: ContiguousSettings, ops: ContiguousOperation[]): Race {
  const entries = FIT_STRATEGIES.map(
    (strategy) => [strategy, simulateContiguous({ totalSize: settings.totalSize, osSize: settings.osSize, strategy }, ops)] as const,
  );
  return Object.fromEntries(entries) as Race;
}

/** One-line result of this step for a lane. */
function laneOutcome(step: ContiguousStep, technical: boolean): { tone: 'ok' | 'fail' | 'info'; text: string } | null {
  const m = technical ? 'KB' : 'm';
  for (const e of step.events) {
    if (e.type === 'contiguous.allocate') {
      const { pid, start, leftover } = e.params;
      return {
        tone: 'ok',
        text: `P${pid} ${technical ? 'placed' : 'parked'} at ${start}${leftover > 0 ? ` · ${leftover} ${m} gap left` : ' · exact fit'}`,
      };
    }
    if (e.type === 'contiguous.allocateFailed') {
      const { pid, size, reason, totalFree, largestHole } = e.params;
      return {
        tone: 'fail',
        text:
          reason === 'external-fragmentation'
            ? `P${pid} (${size} ${m}) doesn't fit, even though ${totalFree} ${m} are free! Longest ${technical ? 'hole' : 'gap'}: ${largestHole} ${m}.`
            : `P${pid} (${size} ${m}) doesn't fit: only ${totalFree} ${m} free in total.`,
      };
    }
    if (e.type === 'contiguous.compact') {
      return {
        tone: 'info',
        text: e.params.moves.length === 0 ? 'Compaction: nothing to move.' : `Compaction: ${e.params.moves.length} moved toward address 0.`,
      };
    }
    if (e.type === 'contiguous.free') return { tone: 'info', text: `P${e.params.pid} leaves.` };
  }
  return null;
}

interface ContiguousTabProps {
  technical: boolean;
  initial?: InitialScenario<ContiguousSettings> & { tick?: number; focus?: FitStrategy };
}

export function ContiguousTab({ technical, initial = {} }: ContiguousTabProps) {
  const simulate = useCallback(runRace, []);
  const [focus, setFocus] = useState<FitStrategy>(initial.focus ?? 'first-fit');
  const [resetKey, setResetKey] = useState(0);
  const scenario = useScenario(CONTIGUOUS_PRESETS, parseContiguousRows, simulate, () => setResetKey((k) => k + 1), initial);
  const race = scenario.run;
  const stepsCount = race ? race['first-fit'].steps.length : 1;
  const playback = usePlayback(stepsCount - 1, initial.tick ?? 0);
  const step = playback.tick;
  const [lastReset, setLastReset] = useState(resetKey);
  if (lastReset !== resetKey) {
    setLastReset(resetKey);
    playback.reset();
  }

  useSyncHash(
    'memory',
    memoryParams(
      { tab: 'contiguous', rows: scenario.rows, settings: scenario.settings, presetId: scenario.presetId, tick: step, focus },
      technical,
    ),
  );

  const strip = useMemo(
    () =>
      race === null
        ? []
        : race['first-fit'].steps.map((s, i) => {
            const outcomes = FIT_STRATEGIES.map((f) => contiguousOutcome(race[f].steps[i]));
            return {
              label: contiguousOpLabel(s.operation),
              outcome: outcomes.includes('fail') ? ('fail' as const) : outcomes.includes('ok') ? ('ok' as const) : ('neutral' as const),
            };
          }),
    [race],
  );

  const s = scenario.settings;
  const settings = (
    <div className="flex flex-col gap-2">
      <NumberSetting
        label="Total memory"
        value={s.totalSize}
        min={10}
        max={4096}
        suffix="KB"
        onChange={(n) => scenario.setSettings({ ...s, totalSize: n, osSize: Math.min(s.osSize, n - 1) })}
      />
      <NumberSetting
        label="OS region at address 0"
        value={s.osSize}
        min={0}
        max={s.totalSize - 1}
        suffix="KB"
        onChange={(n) => scenario.setSettings({ ...s, osSize: n })}
      />
    </div>
  );

  const help = (
    <p>
      {technical ? 'Each process needs one contiguous block.' : 'Each car needs one unbroken stretch of curb (1 KB = 1 m).'}{' '}
      All three strategies get exactly the same requests. Ties go to the lowest address. When a process leaves, its space
      merges with free neighbours. A failed request is not retried: add it again later.
    </p>
  );

  return (
    <TabFrame
      scenario={scenario}
      presets={CONTIGUOUS_PRESETS}
      kinds={CONTIGUOUS_KINDS}
      settings={settings}
      help={help}
      playback={playback}
      strip={strip}
    >
      {race && (
        <>
          <Panel
            title={technical ? 'Physical memory under each strategy' : 'The parking-street race'}
            icon={<Car size={16} />}
            aside={<span className="text-xs text-slate-600">Same requests · three strategies · click a street to narrate it</span>}
          >
            <div className="flex flex-col gap-3">
              {FIT_STRATEGIES.map((f) => {
                const st = race[f].steps[step];
                const outcome = laneOutcome(st, technical);
                const isCompact = st.operation?.kind === 'compact';
                const focused = focus === f;
                return (
                  <section
                    key={f}
                    aria-label={STRATEGY_LABEL[f]}
                    className={`rounded-lg border-2 p-2 transition-colors ${focused ? 'border-indigo-500 bg-indigo-50/40' : 'border-transparent'}`}
                  >
                    <div className="mb-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                      <button
                        type="button"
                        onClick={() => setFocus(f)}
                        aria-pressed={focused}
                        className="rounded text-base font-extrabold text-slate-900 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-600"
                        title="Narrate this strategy"
                      >
                        {STRATEGY_LABEL[f]}
                      </button>
                      <span className="text-xs text-slate-600">{STRATEGY_RULE[f]}</span>
                      {outcome && (
                        <span
                          className={`ml-auto rounded-md px-2 py-0.5 text-xs font-semibold ${
                            outcome.tone === 'ok'
                              ? 'bg-emerald-100 text-emerald-900'
                              : outcome.tone === 'fail'
                                ? 'animate-[shake_0.35s_ease-in-out_2] bg-rose-100 text-rose-900'
                                : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {outcome.tone === 'ok' ? '✓ ' : outcome.tone === 'fail' ? '✗ ' : ''}
                          {outcome.text}
                        </span>
                      )}
                    </div>
                    <MemoryBar
                      blocks={st.blocks}
                      total={race[f].config.totalSize}
                      metaphor="street"
                      technical={technical}
                      unit="KB"
                      label={`${STRATEGY_LABEL[f]} memory after step ${step}`}
                      compact
                    />
                    {isCompact && (
                      <p className="mt-1 text-xs font-semibold text-indigo-800">
                        {technical
                          ? '⇐ Compaction: every block slides toward address 0; free space becomes one hole at the end.'
                          : '⇐ Tow trucks push every car toward the start of the street, so all free curb ends up in one long gap.'}
                      </p>
                    )}
                  </section>
                );
              })}
            </div>
          </Panel>

          <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <MemoryNarrator
              entries={race[focus].steps.map((st) => ({
                index: st.index,
                label: contiguousOpLabel(st.operation),
                lines: describeMemoryStep(st),
              }))}
              current={step}
              onSelect={playback.setTick}
              aside={
                <div role="group" aria-label="Strategy to narrate" className="flex rounded-lg border border-slate-300 bg-slate-100 p-0.5">
                  {FIT_STRATEGIES.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFocus(f)}
                      aria-pressed={focus === f}
                      className={`rounded-md px-2 py-0.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                        focus === f ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-white'
                      }`}
                    >
                      {STRATEGY_LABEL[f]}
                    </button>
                  ))}
                </div>
              }
            />
            <Scoreboard race={race} step={step} technical={technical} />
          </div>
        </>
      )}
    </TabFrame>
  );
}

function Scoreboard({ race, step, technical }: { race: Race; step: number; technical: boolean }) {
  const unit = technical ? 'KB' : 'm';
  const rows = FIT_STRATEGIES.map((f) => {
    const steps = race[f].steps.slice(0, step + 1);
    const placed = steps.reduce((n, s) => n + s.events.filter((e) => e.type === 'contiguous.allocate').length, 0);
    return { f, placed, m: steps[steps.length - 1].metrics };
  });
  const attempted = rows[0].placed + rows[0].m.failures;
  const minFailures = Math.min(...rows.map((r) => r.m.failures));
  const allTied = rows.every((r) => r.m.failures === minFailures);

  return (
    <Panel title="Scoreboard" icon={<Trophy size={16} />}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm whitespace-nowrap">
          <caption className="sr-only">Results of each strategy up to step {step}</caption>
          <thead className="text-xs text-slate-600">
            <tr>
              <th className="px-2 py-1 text-left font-semibold">Strategy</th>
              <th className="px-2 py-1 text-right font-semibold">Placed</th>
              <th className="px-2 py-1 text-right font-semibold" title="Failed requests (because of fragmentation)">
                Failed
              </th>
              <th className="px-2 py-1 text-right font-semibold">{technical ? 'Holes' : 'Gaps'}</th>
              <th className="px-2 py-1 text-right font-semibold">Largest</th>
              <th className="px-2 py-1 text-right font-semibold">Free</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ f, placed, m }) => {
              const leading = attempted > 0 && !allTied && m.failures === minFailures;
              return (
                <tr key={f} className={`border-t border-slate-200 ${leading ? 'bg-emerald-50' : ''}`}>
                  <th scope="row" className="px-2 py-1 text-left font-semibold text-slate-900">
                    <span className="flex items-center gap-1">
                      {STRATEGY_LABEL[f]}
                      {leading && (
                        <span className="flex items-center gap-0.5 rounded bg-emerald-200 px-1 text-[11px] text-emerald-900">
                          <Trophy aria-hidden="true" size={11} /> leading
                        </span>
                      )}
                    </span>
                  </th>
                  <td className="px-2 py-1 text-right font-mono">{placed}</td>
                  <td className={`px-2 py-1 text-right font-mono ${m.failures > 0 ? 'font-bold text-rose-700' : ''}`}>
                    {m.failures}
                    {m.externalFragmentationFailures > 0 && (
                      <span className="font-normal text-slate-600"> ({m.externalFragmentationFailures} frag.)</span>
                    )}
                  </td>
                  <td className="px-2 py-1 text-right font-mono">{m.holes}</td>
                  <td className="px-2 py-1 text-right font-mono">
                    {m.largestHole} {unit}
                  </td>
                  <td className="px-2 py-1 text-right font-mono">
                    {m.totalFree} {unit}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-600">
        “frag.” = failed because of <strong>external fragmentation</strong>: enough memory was free in total, but no single{' '}
        {technical ? 'hole' : 'gap'} was big enough. {allTied && attempted > 0 && 'So far all three are tied.'}
      </p>
    </Panel>
  );
}
