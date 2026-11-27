/**
 * Contiguous allocation: the same requests run under First, Best and Worst
 * Fit side by side (a race on three parking streets), with animated compaction.
 */
import { useCallback, useState } from 'react';
import { simulateContiguous } from '../../core/memory/contiguous';
import { FIT_STRATEGIES, type ContiguousOperation, type ContiguousStep, type ContiguousTimeline, type FitStrategy } from '../../core/memory/types';
import { describeMemoryStep } from '../../core/narration';
import { Panel } from '../../ui/Panel';
import { usePlayback } from '../../ui/usePlayback';
import { MemoryBar } from '../../ui/memory/MemoryBar';
import { Narrator } from '../../ui/Narrator';
import {
  CONTIGUOUS_KINDS,
  CONTIGUOUS_PRESETS,
  contiguousOpLabel,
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
  const P = (pid: number) => (technical ? `P${pid}` : `Car ${pid}`);
  for (const e of step.events) {
    if (e.type === 'contiguous.allocate') {
      const { pid, start, leftover } = e.params;
      return {
        tone: 'ok',
        text: `${P(pid)} ${technical ? 'placed' : 'parked'} at ${start}${leftover > 0 ? ` · ${leftover} ${m} ${technical ? 'hole' : 'gap'} left` : ' · exact fit'}`,
      };
    }
    if (e.type === 'contiguous.allocateFailed') {
      const { pid, size, reason, totalFree, largestHole } = e.params;
      return {
        tone: 'fail',
        text:
          reason === 'external-fragmentation'
            ? `${P(pid)} (${size} ${m}) doesn't fit, even though ${totalFree} ${m} are free! Longest ${technical ? 'hole' : 'gap'}: ${largestHole} ${m}.`
            : `${P(pid)} (${size} ${m}) doesn't fit: only ${totalFree} ${m} free in total.`,
      };
    }
    if (e.type === 'contiguous.compact') {
      const n = e.params.moves.length;
      return {
        tone: 'info',
        text: n === 0 ? 'Nothing to move.' : technical ? `Compaction: ${n} moved toward address 0.` : `Tow truck moved ${n} car${n === 1 ? '' : 's'}.`,
      };
    }
    if (e.type === 'contiguous.free') return { tone: 'info', text: `${P(e.params.pid)} ${technical ? 'leaves' : 'drives away'}.` };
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

  const s = scenario.settings;
  const unit = technical ? 'KB' : 'm';
  const settings = (
    <div className="flex flex-col gap-2">
      <NumberSetting
        label={technical ? 'Total memory' : 'Street length'}
        value={s.totalSize}
        min={10}
        max={4096}
        suffix={unit}
        onChange={(n) => scenario.setSettings({ ...s, totalSize: n, osSize: Math.min(s.osSize, n - 1) })}
      />
      <NumberSetting
        label={technical ? 'OS region at address 0' : 'No-parking zone (OS)'}
        value={s.osSize}
        min={0}
        max={s.totalSize - 1}
        suffix={unit}
        onChange={(n) => scenario.setSettings({ ...s, osSize: n })}
      />
    </div>
  );

  const help = (
    <p>
      {technical
        ? 'Each process needs one contiguous block. All three strategies get exactly the same requests. Ties go to the lowest address. When a process leaves, its space merges with free neighbours. A failed request is not retried: add it again later.'
        : 'Each car needs one unbroken gap (1 m here = 1 KB of memory). All three streets get exactly the same cars. Ties go to the gap closer to the start. When a car leaves, its space joins any free gap next to it. A car that could not park does not try again: add it again later.'}
    </p>
  );

  const entryOf = (st: ContiguousStep) => ({
    at: st.index,
    heading: `Step ${st.index} · ${contiguousOpLabel(st.operation, technical)}`,
    lines: describeMemoryStep(st, technical ? 'technical' : 'street'),
  });

  return (
    <TabFrame
      scenario={scenario}
      presets={CONTIGUOUS_PRESETS}
      kinds={CONTIGUOUS_KINDS}
      technical={technical}
      owner="Car"
      settingsTitle={technical ? 'Memory settings' : 'The street'}
      settings={settings}
      help={help}
      playback={playback}
      stepLabel={race ? contiguousOpLabel(race['first-fit'].steps[step].operation, technical) : ''}
    >
      {race && (
        <>
          <Panel
            title={technical ? 'Physical memory under each strategy' : 'The parking-street race'}
            aside={<span>Same {technical ? 'requests' : 'cars'} · three strategies · click a name to narrate it</span>}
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
                    className={`border p-2 ${focused ? 'border-[#3b6fc2] bg-[#f4f7fb]' : 'border-transparent'}`}
                  >
                    <div className="mb-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                      <button
                        type="button"
                        onClick={() => setFocus(f)}
                        aria-pressed={focused}
                        className={`font-[family-name:var(--font-display)] text-base font-bold underline ${focused ? 'text-black' : 'text-[#0033cc]'}`}
                        title="Narrate this strategy"
                      >
                        {STRATEGY_LABEL[f]}
                      </button>
                      <span className="text-xs text-slate-600">{STRATEGY_RULE[f]}</span>
                      {outcome && (
                        <span
                          className={`ml-auto border px-2 py-0.5 text-xs font-bold ${
                            outcome.tone === 'ok'
                              ? 'border-[#5aa02c] bg-[#ecf9e3] text-[#1d5200]'
                              : outcome.tone === 'fail'
                                ? 'animate-[shake_0.35s_ease-in-out_2] border-[#cc0000] bg-[#fff0f0] text-[#a00000]'
                                : 'border-slate-300 bg-slate-50 text-slate-700'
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
                      <p className="mt-1 text-xs font-bold text-[#17458f]">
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
            <Narrator
              current={entryOf(race[focus].steps[step])}
              history={race[focus].steps.slice(0, step + 1).map(entryOf)}
              onSelect={playback.setTick}
              aside={
                <label className="flex items-center gap-1">
                  Narrate
                  <select value={focus} onChange={(e) => setFocus(e.target.value as FitStrategy)} className="bg-white px-1 py-0 text-xs">
                    {FIT_STRATEGIES.map((f) => (
                      <option key={f} value={f}>
                        {STRATEGY_LABEL[f]}
                      </option>
                    ))}
                  </select>
                </label>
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
    <Panel title="Scoreboard">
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
                <tr key={f} className={`border-t border-slate-200 ${leading ? 'bg-[#ffffcc]' : ''}`}>
                  <th scope="row" className="px-2 py-1 text-left font-semibold text-slate-900">
                    <span className="flex items-center gap-1">
                      {STRATEGY_LABEL[f]}
                      {leading && (
                        <span className="text-[11px] text-[#1d5200]">🏆 leading</span>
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
