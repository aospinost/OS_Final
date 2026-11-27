
export type AppType = 'chrome' | 'spotify' | 'compiler' | 'editor';

export type ProcessState = 'READY' | 'RUNNING' | 'WAITING_IO' | 'TERMINATED';

export type AlgorithmType = 'FCFS' | 'ROUND_ROBIN' | 'PRIORITY_PREEMPTIVE';

export interface PCB {
  pid: number;
  appName: string;
  appType: AppType;
  state: ProcessState;
  /**
   * Prioridad del proceso: 1 es la más alta (tiempo real interactivo),
   * 4 es la más baja (batch / cómputo en segundo plano).
   */
  priority: number;
  burstRemaining: number;
  totalBurst: number;
  executedTicks: number;
  waitTime: number;
  responseTime: number | null;
  turnaroundTime: number | null;
  arrivalTick: number;
  completedTick: number | null;
  color: string;


  // --- Síntomas Reales de Comportamiento ---
  consecutiveStarveTicks: number;

  // Spotify: Audio Buffer & Underrun
  audioBufferUnderrun: boolean;
  audioBufferPercent: number; // 0% a 100%
  trackTitle?: string;
  artist?: string;

  // Compilador C: Progreso
  compilerProgress: number; // 0 a 100%
  currentFile?: string;
  totalFiles: number;
  filesCompiled: number;

  // Chrome: Pestañas que alternan CPU e I/O y memoria pesada
  ioRemaining: number;
  ioTotal: number;
  chromeUrl?: string;
  chromeStatus: 'loading' | 'rendering' | 'idle' | 'frozen';

  // Editor vi: Interactivo rápido
  editorLag: boolean;
  keystrokesProcessed: number;
}

export interface CPUState {
  currentProcess: PCB | null;
  quantumUsed: number;
  isContextSwitch: boolean;
}

export interface GanttEntry {
  tick: number;
  pid: number | null; // null = CPU ociosa (IDLE)
  appName: string;
  color: string;
  isContextSwitch?: boolean;
}

export interface KernelMetrics {
  totalTicks: number;
  idleTicks: number;
  cpuUtilization: number;
  contextSwitches: number;
  avgWaitTime: number;
  avgTurnaroundTime: number;
  avgResponseTime: number;
  completedProcessesCount: number;
}

export interface KernelLogEntry {
  id: string;
  tick: number;
  message: string;
  type: 'info' | 'context_switch' | 'underrun' | 'io' | 'completed';
  pid?: number;
}

export interface KernelState {
  tick: number;
  algorithm: AlgorithmType;
  quantum: number;
  cpu: CPUState;
  readyQueue: PCB[];
  waitingQueue: PCB[];
  terminatedQueue: PCB[];
  allProcesses: PCB[];
  ganttHistory: GanttEntry[];
  metrics: KernelMetrics;
  logs: KernelLogEntry[];
}
