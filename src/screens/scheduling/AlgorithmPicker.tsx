/** Algorithm choice plus the settings that matter for it (quantum, aging, MFQ levels, boost). */
import type { AlgorithmKind } from '../../core/scheduling/types';
import { ALGORITHMS, algorithmInfo, defaultMfqLevels, type LabSettings } from './labModel';

interface AlgorithmPickerProps {
  settings: LabSettings;
  onChange: (settings: LabSettings) => void;
  technical: boolean;
}

const field = 'bg-white px-1.5 py-0.5 text-sm';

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
        className="h-4 w-4"
      />
      {label}
    </label>
  );
}

export function AlgorithmPicker({ settings: s, onChange, technical }: AlgorithmPickerProps) {
  const set = (patch: Partial<LabSettings>) => onChange({ ...s, ...patch });
  const t = (tech: string, meta: string) => (technical ? tech : meta);
  const unit = t('ticks', 'min');
  const lvl = (i: number) => t(`Level ${i}`, `Floor ${i}`);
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
        <div className="flex flex-col gap-1 border border-[#c8d6ea] bg-[#f4f7fb] p-2">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <span className="shrink-0">{t('Quantum', 'Kitchen timer')}</span>
            <input
              type="range"
              min={1}
              max={10}
              value={s.quantum}
              onChange={(e) => set({ quantum: Number(e.target.value) })}
              className="w-full"
            />
            <span className="w-14 shrink-0 text-right font-mono font-semibold">
              {s.quantum} {technical ? `tick${s.quantum === 1 ? '' : 's'}` : 'min'}
            </span>
          </label>
        </div>
      )}

      {(s.algorithm === 'priority-np' || s.algorithm === 'priority-p') && (
        <div className="flex flex-col gap-1.5 border border-[#c8d6ea] bg-[#f4f7fb] p-2">
          <Toggle
            label={t('Aging (waiting improves priority)', 'Aging: waiting customers move up the VIP list')}
            checked={s.agingEnabled}
            onChange={(b) => set({ agingEnabled: b })}
          />
          {s.agingEnabled && (
            <NumberField
              label={t('Improve by 1 every', 'Move up by 1 every')}
              value={s.agingInterval}
              min={1}
              max={20}
              onChange={(n) => set({ agingInterval: n })}
              suffix={unit}
            />
          )}
        </div>
      )}

      {s.algorithm === 'mfq' && (
        <div className="flex flex-col gap-1.5 border border-[#c8d6ea] bg-[#f4f7fb] p-2">
          <label className="flex items-center justify-between gap-2 text-sm text-slate-700">
            {t('Levels', 'Floors (levels)')}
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
          {levels.map((level, i) =>
            i < bottom ? (
              <NumberField
                key={i}
                label={`${lvl(i)} ${t('quantum', 'timer')}`}
                value={level.quantum ?? 1}
                suffix={unit}
                min={1}
                max={20}
                onChange={(n) => set({ mfqLevels: levels.map((l, j) => (j === i ? { quantum: n } : l)) })}
              />
            ) : (
              <div key={i} className="flex flex-col gap-1">
                <label className="flex items-center justify-between gap-2 text-sm text-slate-700">
                  <span>{lvl(i)} (bottom)</span>
                  <select
                    value={level.quantum === null ? 'fcfs' : 'rr'}
                    onChange={(e) =>
                      set({
                        mfqLevels: levels.map((l, j) =>
                          j === i ? { quantum: e.target.value === 'fcfs' ? null : 8 } : l,
                        ),
                      })
                    }
                    className={field}
                  >
                    <option value="fcfs">{t('FCFS', 'FCFS (no timer)')}</option>
                    <option value="rr">{t('Round Robin', 'Round Robin (timer)')}</option>
                  </select>
                </label>
                {level.quantum !== null && (
                  <NumberField
                    label={`${lvl(i)} ${t('quantum', 'timer')}`}
                    suffix={unit}
                    value={level.quantum}
                    min={1}
                    max={20}
                    onChange={(n) => set({ mfqLevels: levels.map((l, j) => (j === i ? { quantum: n } : l)) })}
                  />
                )}
              </div>
            ),
          )}
          <Toggle
            label={t('Priority boost (everyone back to Level 0)', 'Boost: everyone back up to Floor 0')}
            checked={s.boostEnabled}
            onChange={(b) => set({ boostEnabled: b })}
          />
          {s.boostEnabled && (
            <NumberField
              label="Boost every"
              value={s.boostInterval}
              min={1}
              max={99}
              suffix={unit}
              onChange={(n) => set({ boostInterval: n })}
            />
          )}
        </div>
      )}

      <NumberField
        label={t('Context-switch time', 'Time to switch orders')}
        suffix={unit}
        value={s.contextSwitch}
        min={0}
        max={3}
        onChange={(n) => set({ contextSwitch: n })}
      />
    </div>
  );
}
