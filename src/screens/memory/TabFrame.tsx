/**
 * Layout shared by the three Memory Lab tabs: scenario editor on the left,
 * timeline controls + step strip + views on the right.
 */
import { ListOrdered, Settings2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEditorHidden } from '../../state/presenter';
import { Panel } from '../../ui/Panel';
import { TimelineControls } from '../../ui/TimelineControls';
import type { Playback } from '../../ui/usePlayback';
import { OperationEditor } from '../../ui/memory/OperationEditor';
import { OperationStrip, type StripItem } from '../../ui/memory/OperationStrip';
import type { OpKindSpec } from './opRows';
import type { Scenario } from './useScenario';

interface TabFrameProps {
  scenario: Pick<Scenario<unknown, unknown>, 'rows' | 'presetId' | 'setRows' | 'loadPreset' | 'run' | 'stale' | 'errors'>;
  presets: readonly { id: string; name: string; description: string }[];
  kinds: readonly OpKindSpec[];
  /** Settings controls (memory size, strategy, …). */
  settings: ReactNode;
  /** Short help under the editor. */
  help: ReactNode;
  playback: Playback;
  strip: StripItem[];
  children: ReactNode;
}

export function TabFrame({ scenario, presets, kinds, settings, help, playback, strip, children }: TabFrameProps) {
  const preset = presets.find((p) => p.id === scenario.presetId);
  const editorHidden = useEditorHidden();
  const step = playback.tick;
  const last = strip.length - 1;
  const label =
    scenario.run === null ? '' : step === 0 ? `step 0 of ${last} · start` : `step ${step} of ${last} · ${strip[step]?.label ?? ''}`;

  return (
    <div className={`grid gap-3 ${editorHidden ? '' : 'lg:grid-cols-[340px_minmax(0,1fr)]'}`}>
      <aside hidden={editorHidden} className="order-2 flex flex-col gap-3 lg:order-none">
        <Panel title="Scenario" icon={<ListOrdered size={16} />}>
          <label className="flex flex-col gap-1 text-sm font-semibold text-slate-700">
            Preset
            <select
              value={scenario.presetId ?? ''}
              onChange={(e) => scenario.loadPreset(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm font-normal focus-visible:outline-2 focus-visible:outline-indigo-600"
            >
              {scenario.presetId === null && <option value="">Custom scenario</option>}
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {preset && <p className="text-xs leading-snug text-slate-600">{preset.description}</p>}
          <h3 className="mt-1 text-xs font-bold tracking-wide text-slate-500 uppercase">Requests, in order</h3>
          <OperationEditor
            rows={scenario.rows}
            kinds={kinds}
            onChange={scenario.setRows}
            errors={scenario.errors}
            currentRow={step > 0 ? step - 1 : null}
            onSelectRow={(i) => playback.setTick(i + 1)}
          />
        </Panel>
        <Panel title="Memory settings" icon={<Settings2 size={16} />}>
          {settings}
        </Panel>
        <div className="px-1 text-xs leading-snug text-slate-600">{help}</div>
      </aside>

      <main className="flex min-w-0 flex-col gap-3">
        {scenario.run === null ? (
          <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-rose-800">
            Fix the scenario on the left to run the simulation.
          </p>
        ) : (
          <>
            <div className="sticky top-0 z-30 -mx-1 flex flex-col gap-1 bg-slate-50/95 px-1 pt-0.5 pb-1 backdrop-blur">
              <TimelineControls playback={playback} label={label} />
              <OperationStrip items={strip} current={step} onSelect={playback.setTick} />
              {scenario.stale && (
                <p className="text-xs font-semibold text-rose-700">
                  The scenario has an error, so this is still the last valid run.
                </p>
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
    <label className="flex items-center justify-between gap-2 text-sm text-slate-700">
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
          className="w-20 rounded-md border border-slate-300 bg-white px-1.5 py-1 text-right font-mono text-sm focus-visible:outline-2 focus-visible:outline-indigo-600"
        />
        {suffix && <span className="w-6 text-xs text-slate-500">{suffix}</span>}
      </span>
    </label>
  );
}
