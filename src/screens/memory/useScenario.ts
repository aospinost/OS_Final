import { useMemo, useRef, useState } from 'react';
import type { OpRow, ParseResult } from './opRows';

export interface Scenario<Settings, Run> {
  rows: OpRow[];
  settings: Settings;
  presetId: string | null;
  setRows: (rows: OpRow[]) => void;
  setSettings: (settings: Settings) => void;
  loadPreset: (id: string) => void;
  /** The current run, or the last valid one while the input has an error. */
  run: Run | null;
  /** True when `run` is the last valid run, not the current input. */
  stale: boolean;
  errors: string[];
}

interface Preset<Settings> {
  id: string;
  settings: Settings;
  rows: OpRow[];
}

/**
 * Editable scenario for one Memory Lab tab: operation rows + settings + preset,
 * parsed and simulated on every change. Core input errors become messages.
 */
export function useScenario<Settings, Op, Run>(
  presets: readonly Preset<Settings>[],
  parse: (rows: readonly OpRow[]) => ParseResult<Op>,
  simulate: (settings: Settings, operations: Op[]) => Run,
  onLoad?: () => void,
): Scenario<Settings, Run> {
  const first = presets[0];
  const [rows, setRowsRaw] = useState<OpRow[]>(() => first.rows.map((r) => ({ ...r })));
  const [settings, setSettings] = useState<Settings>(first.settings);
  const [presetId, setPresetId] = useState<string | null>(first.id);

  const result = useMemo(() => {
    const { operations, errors } = parse(rows);
    if (errors.length > 0) return { run: null, errors };
    try {
      return { run: simulate(settings, operations), errors: [] as string[] };
    } catch (e) {
      return { run: null, errors: [e instanceof Error ? e.message : String(e)] };
    }
  }, [rows, settings, parse, simulate]);

  const lastGood = useRef<Run | null>(null);
  if (result.run !== null) lastGood.current = result.run;

  return {
    rows,
    settings,
    presetId,
    setRows: (r) => {
      setRowsRaw(r);
      setPresetId(null);
    },
    setSettings,
    loadPreset: (id) => {
      const p = presets.find((x) => x.id === id);
      if (!p) return;
      setPresetId(p.id);
      setRowsRaw(p.rows.map((r) => ({ ...r })));
      setSettings(p.settings);
      onLoad?.();
    },
    run: result.run ?? lastGood.current,
    stale: result.run === null,
    errors: result.errors,
  };
}
