/**
 * Plain data behind the Scheduling Lab: the editable workload, the algorithm
 * settings, and the presets. No React here so it can be unit-tested.
 */
import type { AlgorithmConfig, AlgorithmKind, MfqLevelConfig, ProcessSpec, SimulationConfig } from '../../core/scheduling/types';

/** One row of the editable process table. Cells are strings so the user can type freely. */
export interface ProcessRow {
  arrival: string;
  burst: string;
  priority: string;
}

export interface LabSettings {
  algorithm: AlgorithmKind;
  /** Round Robin quantum. */
  quantum: number;
  agingEnabled: boolean;
  agingInterval: number;
  /** MFQ levels, top (Level 0) first. `quantum: null` = FCFS. */
  mfqLevels: MfqLevelConfig[];
  boostEnabled: boolean;
  boostInterval: number;
  /** Context-switch overhead in ticks. */
  contextSwitch: number;
}

export const MAX_PROCESSES = 10;
export const MAX_VALUE = 99;

export const DEFAULT_SETTINGS: LabSettings = {
  algorithm: 'fcfs',
  quantum: 4,
  agingEnabled: false,
  agingInterval: 3,
  mfqLevels: [{ quantum: 2 }, { quantum: 4 }, { quantum: null }],
  boostEnabled: false,
  boostInterval: 20,
  contextSwitch: 0,
};

export interface AlgorithmInfo {
  kind: AlgorithmKind;
  name: string;
  short: string;
  description: string;
}

export const ALGORITHMS: readonly AlgorithmInfo[] = [
  {
    kind: 'fcfs',
    name: 'First-Come, First-Served',
    short: 'FCFS',
    description: 'Serve processes in the order they arrive. A process keeps the CPU until it finishes.',
  },
  {
    kind: 'sjf-np',
    name: 'Shortest Job First (non-preemptive)',
    short: 'SJF',
    description: 'When the CPU is free, pick the process with the shortest burst. Once it starts, it is never interrupted.',
  },
  {
    kind: 'srtf',
    name: 'Shortest Remaining Time First (preemptive SJF)',
    short: 'SRTF',
    description:
      'Always run the process with the least time left. A newcomer that needs strictly less time takes the CPU away.',
  },
  {
    kind: 'rr',
    name: 'Round Robin',
    short: 'RR',
    description:
      'Take turns. Each process runs for at most one quantum, then goes to the back of the line if it still needs time.',
  },
  {
    kind: 'priority-np',
    name: 'Priority (non-preemptive)',
    short: 'Priority NP',
    description: 'When the CPU is free, pick the best priority. Lower number = higher priority. No interruptions.',
  },
  {
    kind: 'priority-p',
    name: 'Priority (preemptive)',
    short: 'Priority P',
    description:
      'Always run the best priority (lower number = higher priority). A newcomer with a strictly better priority takes the CPU.',
  },
  {
    kind: 'mfq',
    name: 'Multilevel Feedback Queue',
    short: 'MFQ',
    description:
      'Several queues, one per level. New processes start at Level 0. Using a whole quantum moves a process one level down, so long jobs sink and short ones finish quickly.',
  },
];

export function algorithmInfo(kind: AlgorithmKind): AlgorithmInfo {
  return ALGORITHMS.find((a) => a.kind === kind)!;
}

export const usesPriority = (kind: AlgorithmKind) => kind === 'priority-np' || kind === 'priority-p';

export function toAlgorithmConfig(s: LabSettings): AlgorithmConfig {
  switch (s.algorithm) {
    case 'rr':
      return { kind: 'rr', quantum: s.quantum };
    case 'priority-np':
    case 'priority-p':
      return s.agingEnabled ? { kind: s.algorithm, aging: { interval: s.agingInterval } } : { kind: s.algorithm };
    case 'mfq':
      return s.boostEnabled
        ? { kind: 'mfq', levels: s.mfqLevels, boostInterval: s.boostInterval }
        : { kind: 'mfq', levels: s.mfqLevels };
    default:
      return { kind: s.algorithm };
  }
}

export function toSimulationConfig(s: LabSettings): SimulationConfig {
  return { algorithm: toAlgorithmConfig(s), contextSwitch: s.contextSwitch };
}

/** Default MFQ levels for a given number of levels: quanta 2, 4, 8, … and an FCFS bottom level. */
export function defaultMfqLevels(count: number): MfqLevelConfig[] {
  return Array.from({ length: count }, (_, i) => ({ quantum: i === count - 1 ? null : 2 ** (i + 1) }));
}

export interface ParsedWorkload {
  processes: ProcessSpec[];
  /** One plain-English message per invalid cell. */
  errors: string[];
}

function parseCell(value: string, min: number): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return n >= min && n <= MAX_VALUE ? n : null;
}

/** Rows become P1, P2, … in table order. */
export function parseRows(rows: readonly ProcessRow[], needsPriority: boolean): ParsedWorkload {
  const processes: ProcessSpec[] = [];
  const errors: string[] = [];
  rows.forEach((row, i) => {
    const pid = i + 1;
    const arrival = parseCell(row.arrival, 0);
    const burst = parseCell(row.burst, 1);
    const priorityEmpty = row.priority.trim() === '';
    const priority = priorityEmpty ? null : parseCell(row.priority, 0);
    if (arrival === null) errors.push(`P${pid}: arrival must be a whole number from 0 to ${MAX_VALUE}.`);
    if (burst === null) errors.push(`P${pid}: burst must be a whole number from 1 to ${MAX_VALUE}.`);
    if (priorityEmpty && needsPriority) errors.push(`P${pid}: the Priority algorithms need a priority.`);
    if (!priorityEmpty && priority === null) errors.push(`P${pid}: priority must be a whole number from 0 to ${MAX_VALUE}.`);
    if (arrival === null || burst === null) return;
    processes.push(priority === null ? { pid, arrival, burst } : { pid, arrival, burst, priority });
  });
  return { processes, errors };
}

/* ------------------------------------------------------------------------- */
/* Presets                                                                    */
/* ------------------------------------------------------------------------- */

export interface Preset {
  id: string;
  name: string;
  /** What to look at. Shown under the preset picker. */
  description: string;
  /** [arrival, burst, priority?] per process, P1 first. */
  workload: readonly (readonly [number, number, number?])[];
  settings: Partial<LabSettings> & Pick<LabSettings, 'algorithm'>;
  /** Expected average waiting time, for the classic textbook exercises. */
  expectedAvgWaiting?: number;
}

export const PRESETS: readonly Preset[] = [
  {
    id: 'convoy',
    name: 'Convoy effect (FCFS)',
    description:
      'One long job arrives first and two short ones wait behind it. Average waiting time is 17. Try SJF or Round Robin on the same workload.',
    workload: [
      [0, 24],
      [0, 3],
      [0, 3],
    ],
    settings: { algorithm: 'fcfs' },
    expectedAvgWaiting: 17,
  },
  {
    id: 'sjf',
    name: 'Shortest Job First',
    description: 'Four jobs arrive together; SJF runs the shortest first. Average waiting time is 7.',
    workload: [
      [0, 6],
      [0, 8],
      [0, 7],
      [0, 3],
    ],
    settings: { algorithm: 'sjf-np' },
    expectedAvgWaiting: 7,
  },
  {
    id: 'srtf',
    name: 'SRTF preemption',
    description: 'Jobs arrive one tick apart. Watch P2 interrupt P1 at time 1. Average waiting time is 6.5.',
    workload: [
      [0, 8],
      [1, 4],
      [2, 9],
      [3, 5],
    ],
    settings: { algorithm: 'srtf' },
    expectedAvgWaiting: 6.5,
  },
  {
    id: 'rr',
    name: 'Round Robin (q = 4)',
    description:
      'The convoy workload again, but everyone takes turns of 4 ticks. Average waiting time drops from 17 to about 5.67.',
    workload: [
      [0, 24],
      [0, 3],
      [0, 3],
    ],
    settings: { algorithm: 'rr', quantum: 4 },
    expectedAvgWaiting: 17 / 3,
  },
  {
    id: 'priority',
    name: 'Priority (non-preemptive)',
    description: 'Five jobs with priorities; lower number = higher priority. Average waiting time is 8.2.',
    workload: [
      [0, 10, 3],
      [0, 1, 1],
      [0, 2, 4],
      [0, 1, 5],
      [0, 5, 2],
    ],
    settings: { algorithm: 'priority-np' },
    expectedAvgWaiting: 8.2,
  },
  {
    id: 'starvation',
    name: 'Starvation and aging',
    description:
      'P1 has a poor priority and important jobs keep arriving, so P1 starves until time 15. Turn on aging to rescue it.',
    workload: [
      [1, 4, 5],
      [0, 3, 1],
      [2, 3, 1],
      [5, 3, 1],
      [8, 3, 1],
      [11, 3, 1],
    ],
    settings: { algorithm: 'priority-p', agingEnabled: false, agingInterval: 2 },
  },
  {
    id: 'mfq',
    name: 'MFQ: short jobs stay on top',
    description:
      'A long job sinks to the lower levels while short newcomers are served quickly from Level 0.',
    workload: [
      [0, 12],
      [1, 3],
      [3, 2],
      [6, 5],
    ],
    settings: { algorithm: 'mfq', mfqLevels: [{ quantum: 2 }, { quantum: 4 }, { quantum: null }] },
  },
];

export function presetRows(preset: Preset): ProcessRow[] {
  return preset.workload.map(([arrival, burst, priority]) => ({
    arrival: String(arrival),
    burst: String(burst),
    priority: String(priority ?? 1),
  }));
}

/** Settings after loading a preset: defaults, then the preset's own choices. */
export function presetSettings(preset: Preset): LabSettings {
  return { ...DEFAULT_SETTINGS, ...preset.settings };
}

/** Short name of an algorithm with the settings that matter, e.g. "RR (q = 4)", "Priority P + aging/2". */
export function settingsLabel(s: LabSettings): string {
  const base = algorithmInfo(s.algorithm).short;
  const parts: string[] = [];
  if (s.algorithm === 'rr') parts.push(`q = ${s.quantum}`);
  if (usesPriority(s.algorithm)) parts.push(s.agingEnabled ? `aging every ${s.agingInterval}` : 'no aging');
  if (s.algorithm === 'mfq') {
    parts.push(s.mfqLevels.map((l) => (l.quantum === null ? 'FCFS' : `q${l.quantum}`)).join(' / '));
    if (s.boostEnabled) parts.push(`boost every ${s.boostInterval}`);
  }
  if (s.contextSwitch > 0) parts.push(`CS ${s.contextSwitch}`);
  return parts.length === 0 ? base : `${base} (${parts.join(', ')})`;
}
