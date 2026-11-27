/** Algorithm choice plus the settings that matter for it (quantum, aging, MFQ levels, boost). */
import type { AlgorithmKind } from '../../core/scheduling/types';
import { ALGORITHMS, algorithmInfo, defaultMfqLevels, type LabSettings } from './labModel';

interface AlgorithmPickerProps {
  settings: LabSettings;
  onChange: (settings: LabSettings) => void;
}

const field =
  'rounded-md border border-slate-300 bg-white px-2 py-1 text-sm focus-visible:outline-2 focus-visible:outline-indigo-600';

function NumberField({
  label,
  value,
  min,
  max,
  onChange,
  suffix = 'ticks',
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  suffix?: string;
}) {
  return (
    <label className="flex items-center justify-between gap-2 text-sm text-slate-700">
      <span>{label}</span>
      <span className="flex items-center gap-1">
        <input
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={value}
          onChange={(e) => {
            const n = Math.round(Number(e.target.value));
            if (Number.isFinite(n)) onChange(Math.max(min, Math.min(max, n)));
          }}
          className={`${field} w-16 text-right font-mono`}
        />
        <span className="w-9 text-xs text-slate-500">{suffix}</span>
      </span>
    </label>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (b: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-indigo-600"
      />
      {label}
    </label>
  );
}

export function AlgorithmPicker({ settings: s, onChange }: AlgorithmPickerProps) {
  const set = (patch: Partial<LabSettings>) => onChange({ ...s, ...patch });
  const info = algorithmInfo(s.algorithm);
  const levels = s.mfqLevels;
  const bottom = levels.length - 1;

  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-sm font-semibold text-slate-700">
        Algorithm
        <select
          value={s.algorithm}
          onChange={(e) => set({ algorithm: e.target.value as AlgorithmKind })}
          className={`${field} font-normal`}
        >
          {ALGORITHMS.map((a) => (
            <option key={a.kind} value={a.kind}>
              {a.short} — {a.name}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs leading-snug text-slate-600">{info.description}</p>

      {s.algorithm === 'rr' && (
        <div className="flex flex-col gap-1 rounded-lg bg-indigo-50 p-2">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <span className="shrink-0">Quantum</span>
            <input
              type="range"
              min={1}
              max={10}
              value={s.quantum}
              onChange={(e) => set({ quantum: Number(e.target.value) })}
              className="w-full accent-indigo-600"
            />
            <span className="w-14 shrink-0 text-right font-mono font-semibold">{s.quantum} tick{s.quantum === 1 ? '' : 's'}</span>
          </label>
        </div>
      )}

      {(s.algorithm === 'priority-np' || s.algorithm === 'priority-p') && (
        <div className="flex flex-col gap-1.5 rounded-lg bg-indigo-50 p-2">
          <Toggle label="Aging (waiting improves priority)" checked={s.agingEnabled} onChange={(b) => set({ agingEnabled: b })} />
          {s.agingEnabled && (
            <NumberField
              label="Improve by 1 every"
              value={s.agingInterval}
              min={1}
              max={20}
              onChange={(n) => set({ agingInterval: n })}
              suffix="ticks"
            />
          )}
        </div>
      )}

      {s.algorithm === 'mfq' && (
        <div className="flex flex-col gap-1.5 rounded-lg bg-indigo-50 p-2">
          <label className="flex items-center justify-between gap-2 text-sm text-slate-700">
            Levels
            <select
              value={levels.length}
              onChange={(e) => set({ mfqLevels: defaultMfqLevels(Number(e.target.value)) })}
              className={field}
            >
              {[2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          {levels.map((lvl, i) =>
            i < bottom ? (
              <NumberField
                key={i}
                label={`Level ${i} quantum`}
                value={lvl.quantum ?? 1}
                min={1}
                max={20}
                onChange={(n) => set({ mfqLevels: levels.map((l, j) => (j === i ? { quantum: n } : l)) })}
              />
            ) : (
              <div key={i} className="flex flex-col gap-1">
                <label className="flex items-center justify-between gap-2 text-sm text-slate-700">
                  <span>Level {i} (bottom)</span>
                  <select
                    value={lvl.quantum === null ? 'fcfs' : 'rr'}
                    onChange={(e) =>
                      set({
                        mfqLevels: levels.map((l, j) =>
                          j === i ? { quantum: e.target.value === 'fcfs' ? null : 8 } : l,
                        ),
                      })
                    }
                    className={field}
                  >
                    <option value="fcfs">FCFS</option>
                    <option value="rr">Round Robin</option>
                  </select>
                </label>
                {lvl.quantum !== null && (
                  <NumberField
                    label={`Level ${i} quantum`}
                    value={lvl.quantum}
                    min={1}
                    max={20}
                    onChange={(n) => set({ mfqLevels: levels.map((l, j) => (j === i ? { quantum: n } : l)) })}
                  />
                )}
              </div>
            ),
          )}
          <Toggle label="Priority boost (everyone back to Level 0)" checked={s.boostEnabled} onChange={(b) => set({ boostEnabled: b })} />
          {s.boostEnabled && (
            <NumberField label="Boost every" value={s.boostInterval} min={1} max={99} onChange={(n) => set({ boostInterval: n })} />
          )}
        </div>
      )}

      <NumberField
        label="Context-switch time"
        value={s.contextSwitch}
        min={0}
        max={3}
        onChange={(n) => set({ contextSwitch: n })}
      />
    </div>
  );
}
