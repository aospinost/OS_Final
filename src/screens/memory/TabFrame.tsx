/**
 * Layout shared by the three Memory Lab tabs: scenario editor on the left,
 * timeline controls and the views on the right.
 */
import type { ReactNode } from 'react';
import { Panel } from '../../ui/Panel';
import { TimelineControls } from '../../ui/TimelineControls';
import type { Playback } from '../../ui/usePlayback';
import { OperationEditor } from '../../ui/memory/OperationEditor';
import type { OpKindSpec } from './opRows';
import type { Scenario } from './useScenario';

interface TabFrameProps {
  scenario: Pick<Scenario<unknown, unknown>, 'rows' | 'presetId' | 'setRows' | 'loadPreset' | 'run' | 'stale' | 'errors'>;
  presets: readonly { id: string; name: string; description: string }[];
  kinds: readonly OpKindSpec[];
  technical: boolean;
  /** What a process is called in this tab's metaphor: "Car", "Poster", "Client". */
  owner: string;
  /** Title of the settings box. */
  settingsTitle: string;
  /** Settings controls (memory size, strategy, …). */
  settings: ReactNode;
  /** Short help under the editor. */
  help: ReactNode;
  playback: Playback;
  /** Label of the step on screen, e.g. "Car 2 drives away". */
  stepLabel: string;
  children: ReactNode;
}

export function TabFrame({
  scenario,
  presets,
  kinds,
  technical,
  owner,
  settingsTitle,
  settings,
  help,
  playback,
  stepLabel,
  children,
}: TabFrameProps) {
  const preset = presets.find((p) => p.id === scenario.presetId);
  const step = playback.tick;
  const label = scenario.run === null ? '' : `Step ${step} of ${playback.last} · ${stepLabel}`;

  return (
    <div className="grid gap-3 lg:grid-cols-[330px_minmax(0,1fr)]">
      <aside className="order-2 flex flex-col gap-3 lg:order-none">
        <Panel title={technical ? 'Requests, in order' : 'What happens, in order'}>
          <label className="flex flex-col gap-1 text-sm font-bold text-slate-800">
            Load an example
            <select
              value={scenario.presetId ?? ''}
              onChange={(e) => scenario.loadPreset(e.target.value)}
              className="bg-white px-1.5 py-0.5 text-sm font-normal"
            >
              {scenario.presetId === null && <option value="">(your own)</option>}
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {preset && <p className="text-xs leading-snug text-slate-700">{preset.description}</p>}
          <OperationEditor
            rows={scenario.rows}
            kinds={kinds}
            onChange={scenario.setRows}
            errors={scenario.errors}
            currentRow={step > 0 ? step - 1 : null}
            onSelectRow={(i) => playback.setTick(i + 1)}
            technical={technical}
            owner={owner}
          />
        </Panel>
        <Panel title={settingsTitle}>{settings}</Panel>
        <div className="note px-2 py-1.5 text-xs leading-snug text-slate-800">{help}</div>
      </aside>

      <main className="flex min-w-0 flex-col gap-3">
        {scenario.run === null ? (
          <p role="alert" className="border border-[#cc0000] bg-[#fff0f0] p-4 text-[#a00000]">
            Fix the list on the left to run the simulation.
          </p>
        ) : (
          <>
            <div className="sticky top-0 z-30 bg-white pb-1">
              <TimelineControls playback={playback} label={label} />
              {scenario.stale && (
                <p className="mt-1 text-xs font-bold text-[#a00000]">The list has an error, so this is still the last valid run.</p>
              )}
            </div>
            {children}
          </>
        )}
      </main>
    </div>
  );
}

/** Small labelled number input used in the settings panels. */
export function NumberSetting({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
}) {
  return (
    <label className="flex items-center justify-between gap-2 text-sm text-slate-800">
      {label}
      <span className="flex items-center gap-1">
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n)) onChange(Math.max(min, Math.min(max, Math.round(n))));
          }}
          className="w-20 bg-white px-1.5 py-0.5 text-right font-mono text-sm"
        />
        {suffix && <span className="w-6 text-xs text-slate-600">{suffix}</span>}
      </span>
    </label>
  );
}
