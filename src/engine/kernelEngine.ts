import {
  AlgorithmType,
  GanttEntry,
  KernelLogEntry,
  KernelMetrics,
  KernelState,
  PCB,
} from './types';
import { evaluateScheduling, sortReadyQueue } from './scheduler';
import {
  createInitialMemoryState,
  accessProcessPage,
  freeProcessMemory,
  resizeRamFrames,
  ReplacementAlgorithm,
} from './memoryManager';

export function createInitialKernelState(
  algorithm: AlgorithmType = 'ROUND_ROBIN',
  quantum: number = 3,
  ramFrames: number = 32,
  replacementAlgorithm: ReplacementAlgorithm = 'FIFO',
  enableSwap: boolean = true
): KernelState {
  return {
    tick: 0,
    algorithm,
    quantum,
    cpu: {
      currentProcess: null,
      quantumUsed: 0,
      isContextSwitch: false,
    },
    readyQueue: [],
    waitingQueue: [],
    terminatedQueue: [],
    allProcesses: [],
    ganttHistory: [],
    memory: createInitialMemoryState(ramFrames, replacementAlgorithm, enableSwap),
    metrics: {
      totalTicks: 0,
      idleTicks: 0,
      cpuUtilization: 0,
      contextSwitches: 0,
      avgWaitTime: 0,
      avgTurnaroundTime: 0,
      avgResponseTime: 0,
      completedProcessesCount: 0,
    },
    logs: [
      {
        id: 'init-0',
        tick: 0,
        message: `Kernel Linux-x86 inicializado. RAM física: ${ramFrames} marcos. Reemplazo: ${replacementAlgorithm}. Swap: ${enableSwap ? 'ON' : 'OFF'}. Planificador: ${algorithm}.`,
        type: 'info',
      },
    ],
  };
}

let logCounter = 1;

export function addKernelLog(
  logs: KernelLogEntry[],
  tick: number,
  message: string,
  type: KernelLogEntry['type'],
  pid?: number
): KernelLogEntry[] {
  const newEntry: KernelLogEntry = {
    id: `log-${logCounter++}`,
    tick,
    message,
    type,
    pid,
  };
  return [newEntry, ...logs].slice(0, 100);
}

/**
 * Agrega un nuevo proceso al Kernel y encola su petición inicial de memoria
 */
export function addProcessToKernel(state: KernelState, process: PCB): KernelState {
  const updatedReady = [...state.readyQueue, process];
  const sortedReady = sortReadyQueue(updatedReady, state.algorithm);

  let mem = state.memory;
  let newLogs = addKernelLog(
    state.logs,
    state.tick,
    `Fork: PID ${process.pid} (${process.appName}) registrado en READY. Requiere ${process.requiredPages} páginas de memoria.`,
    'info',
    process.pid
  );

  // Solicitar primer marco de memoria de código (Página 0) al crearse
  const memResult = accessProcessPage(
    mem,
    process.pid,
    process.appName,
    0,
    process.color,
    state.tick
  );
  mem = memResult.state;
  if (memResult.isPageFault) {
    newLogs = addKernelLog(newLogs, state.tick, memResult.logMessage, 'page_fault', process.pid);
  }

  // Actualizar páginas asignadas del proceso
  const procUpdated = {
    ...process,
    allocatedPages: mem.frames
      .filter((f) => f.pid === process.pid && f.pageNumber !== null)
      .map((f) => f.pageNumber!),
  };

  const finalAll = [...state.allProcesses.filter((p) => p.pid !== process.pid), procUpdated];

  return {
    ...state,
    readyQueue: sortedReady.map((p) => (p.pid === procUpdated.pid ? procUpdated : p)),
    allProcesses: finalAll,
    memory: mem,
    logs: newLogs,
  };
}

/**
 * Avanza exactamente 1 Tick de reloj en la Máquina Virtual
 */
export function stepKernel(state: KernelState): KernelState {
  const currentTick = state.tick;
  let readyQueue = [...state.readyQueue];
  let waitingQueue = [...state.waitingQueue];
  const terminatedQueue = [...state.terminatedQueue];
  let allProcesses = [...state.allProcesses];
  let currentProcess = state.cpu.currentProcess ? { ...state.cpu.currentProcess } : null;
  let quantumUsed = state.cpu.quantumUsed;
  let contextSwitches = state.metrics.contextSwitches;
  let idleTicks = state.metrics.idleTicks;
  let logs = [...state.logs];
  let mem = state.memory;

  // -------------------------------------------------------------
  // PASO 1: Procesar Cola de I/O (Waiting Queue)
  // -------------------------------------------------------------
  const nextWaitingQueue: PCB[] = [];
  for (const proc of waitingQueue) {
    const updated = { ...proc };
    updated.ioRemaining -= 1;

    if (updated.ioRemaining <= 0) {
      updated.state = 'READY';
      updated.consecutiveStarveTicks = 0;
      if (updated.appType === 'chrome') {
        updated.chromeStatus = 'rendering';
        updated.burstRemaining = 2;
        updated.totalBurst += 2;
      }
      readyQueue.push(updated);
      logs = addKernelLog(
        logs,
        currentTick,
        `I/O completado: PID ${updated.pid} (${updated.appName}) retorna a READY.`,
        'io',
        updated.pid
      );
    } else {
      nextWaitingQueue.push(updated);
    }
  }
  waitingQueue = nextWaitingQueue;

  // -------------------------------------------------------------
  // PASO 2: Evaluar si el proceso en CPU terminó su ráfaga en el tick anterior
  // -------------------------------------------------------------
  if (currentProcess && currentProcess.burstRemaining <= 0) {
    if (currentProcess.appType === 'spotify') {
      currentProcess.burstRemaining = 2;
      currentProcess.totalBurst += 2;
      currentProcess.state = 'READY';
      readyQueue.push(currentProcess);
      currentProcess = null;
      quantumUsed = 0;
    } else if (currentProcess.appType === 'chrome' && currentProcess.executedTicks < 8) {
      currentProcess.state = 'WAITING_IO';
      currentProcess.ioRemaining = 4;
      currentProcess.ioTotal = 4;
      currentProcess.chromeStatus = 'loading';
      waitingQueue.push(currentProcess);
      logs = addKernelLog(
        logs,
        currentTick,
        `PID ${currentProcess.pid} (${currentProcess.appName}) pasa a WAITING_IO (espera de red/disco: 4 ticks).`,
        'io',
        currentProcess.pid
      );
      currentProcess = null;
      quantumUsed = 0;
    } else {
      currentProcess.state = 'TERMINATED';
      currentProcess.completedTick = currentTick;
      currentProcess.turnaroundTime = currentTick - currentProcess.arrivalTick;
      terminatedQueue.push(currentProcess);

      // Liberar memoria del proceso terminado
      mem = freeProcessMemory(mem, currentProcess.pid);

      logs = addKernelLog(
        logs,
        currentTick,
        `Exit: PID ${currentProcess.pid} (${currentProcess.appName}) finalizado. Turnaround: ${currentProcess.turnaroundTime}t. Marcos liberados.`,
        'completed',
        currentProcess.pid
      );

      currentProcess = null;
      quantumUsed = 0;
    }
  }

  // -------------------------------------------------------------
  // PASO 3: Toma de decisión del Planificador de CPU
  // -------------------------------------------------------------
  readyQueue = sortReadyQueue(readyQueue, state.algorithm);

  const decision = evaluateScheduling(
    currentProcess,
    quantumUsed,
    readyQueue,
    state.algorithm,
    state.quantum
  );

  let isContextSwitch = false;

  if (decision.shouldPreempt && decision.preemptedProcess && decision.nextProcess) {
    contextSwitches += 1;
    isContextSwitch = true;

    const preempted = { ...decision.preemptedProcess, state: 'READY' as const };
    readyQueue.push(preempted);

    readyQueue = readyQueue.filter((p) => p.pid !== decision.nextProcess!.pid);
    currentProcess = { ...decision.nextProcess, state: 'RUNNING' as const };
    quantumUsed = 0;

    if (currentProcess.responseTime === null) {
      currentProcess.responseTime = currentTick - currentProcess.arrivalTick;
    }

    logs = addKernelLog(logs, currentTick, decision.reason, 'context_switch', currentProcess.pid);
  } else if (!currentProcess && decision.nextProcess) {
    contextSwitches += 1;
    isContextSwitch = true;

    readyQueue = readyQueue.filter((p) => p.pid !== decision.nextProcess!.pid);
    currentProcess = { ...decision.nextProcess, state: 'RUNNING' as const };
    quantumUsed = 0;

    if (currentProcess.responseTime === null) {
      currentProcess.responseTime = currentTick - currentProcess.arrivalTick;
    }

    logs = addKernelLog(
      logs,
      currentTick,
      `CPU despachada a PID ${currentProcess.pid} (${currentProcess.appName}).`,
      'context_switch',
      currentProcess.pid
    );
  }

  // -------------------------------------------------------------
  // PASO 4: Ejecución en CPU & Acceso a Memoria Paginada
  // -------------------------------------------------------------
  let ganttEntry: GanttEntry;

  if (currentProcess) {
    currentProcess.burstRemaining -= 1;
    currentProcess.executedTicks += 1;
    quantumUsed += 1;

    // Acceso a memoria: el proceso accede a una página según su avance
    const pageIndexToAccess = currentProcess.executedTicks % currentProcess.requiredPages;
    const memResult = accessProcessPage(
      mem,
      currentProcess.pid,
      currentProcess.appName,
      pageIndexToAccess,
      currentProcess.color,
      currentTick
    );
    mem = memResult.state;

    if (memResult.isPageFault) {
      currentProcess.pageFaultsCount += 1;
      logs = addKernelLog(
        logs,
        currentTick,
        memResult.logMessage,
        'page_fault',
        currentProcess.pid
      );
    }

    // Actualizar síntomas de la app
    if (currentProcess.appType === 'spotify') {
      currentProcess.consecutiveStarveTicks = 0;
      currentProcess.audioBufferPercent = Math.min(100, currentProcess.audioBufferPercent + 40);
      if (currentProcess.audioBufferPercent >= 30) {
        currentProcess.audioBufferUnderrun = false;
      }
    } else if (currentProcess.appType === 'compiler') {
      currentProcess.compilerProgress = Math.min(
        100,
        Math.round((currentProcess.executedTicks / currentProcess.totalBurst) * 100)
      );
      currentProcess.filesCompiled = Math.min(
        currentProcess.totalFiles,
        Math.floor((currentProcess.executedTicks / currentProcess.totalBurst) * currentProcess.totalFiles)
      );
      const filesList = ['sched.c', 'mmu.c', 'fork.c', 'irq.c', 'tty.c', 'ext2.c', 'libc.a', 'vmlinuz'];
      currentProcess.currentFile =
        currentProcess.filesCompiled < currentProcess.totalFiles
          ? filesList[currentProcess.filesCompiled]
          : 'vmlinuz (enlace)';
    } else if (currentProcess.appType === 'chrome') {
      currentProcess.chromeStatus = 'rendering';
    } else if (currentProcess.appType === 'editor') {
      currentProcess.editorLag = false;
      currentProcess.keystrokesProcessed += 1;
    }

    ganttEntry = {
      tick: currentTick,
      pid: currentProcess.pid,
      appName: currentProcess.appName,
      color: currentProcess.color,
      isContextSwitch,
    };
  } else {
    idleTicks += 1;
    ganttEntry = {
      tick: currentTick,
      pid: null,
      appName: 'IDLE (Ocioso)',
      color: '#A0A0A0',
    };
  }

  // -------------------------------------------------------------
  // PASO 5: Actualizar procesos en la Cola de Listos (READY)
  // -------------------------------------------------------------
  readyQueue = readyQueue.map((p) => {
    const updated = { ...p };
    updated.waitTime += 1;
    updated.consecutiveStarveTicks += 1;

    if (updated.appType === 'spotify') {
      updated.audioBufferPercent = Math.max(0, updated.audioBufferPercent - 20);
      if (updated.consecutiveStarveTicks >= 4 || updated.audioBufferPercent <= 10) {
        if (!updated.audioBufferUnderrun) {
          logs = addKernelLog(
            logs,
            currentTick,
            `[ERROR: Audio Buffer Underrun - Sonido entrecortado] Spotify PID ${updated.pid} sin CPU hace ${updated.consecutiveStarveTicks} ticks.`,
            'underrun',
            updated.pid
          );
        }
        updated.audioBufferUnderrun = true;
      }
    } else if (updated.appType === 'editor') {
      if (updated.consecutiveStarveTicks >= 2) {
        updated.editorLag = true;
      }
    } else if (updated.appType === 'chrome') {
      if (updated.consecutiveStarveTicks >= 6) {
        updated.chromeStatus = 'frozen';
      }
    }

    return updated;
  });

  readyQueue = sortReadyQueue(readyQueue, state.algorithm);

  // Sincronizar páginas de todos los procesos con el estado de la memoria
  const currentSnapshotMap = new Map<number, PCB>();
  if (currentProcess) currentSnapshotMap.set(currentProcess.pid, currentProcess);
  readyQueue.forEach((p) => currentSnapshotMap.set(p.pid, p));
  waitingQueue.forEach((p) => currentSnapshotMap.set(p.pid, p));
  terminatedQueue.forEach((p) => currentSnapshotMap.set(p.pid, p));

  allProcesses = allProcesses.map((p) => {
    const updatedProc = currentSnapshotMap.get(p.pid) || p;
    // Páginas en RAM física
    const allocatedPages = mem.frames
      .filter((f) => f.pid === p.pid && f.pageNumber !== null)
      .map((f) => f.pageNumber!);
    // Páginas en Swap
    const swappedPages = mem.swapPages
      .filter((s) => s.pid === p.pid)
      .map((s) => s.pageNumber);

    return {
      ...updatedProc,
      allocatedPages,
      swappedPages,
    };
  });

  // -------------------------------------------------------------
  // PASO 6: Métricas Globales del Kernel
  // -------------------------------------------------------------
  const totalTicks = currentTick + 1;
  const busyTicks = totalTicks - idleTicks;
  const cpuUtilization = totalTicks > 0 ? (busyTicks / totalTicks) * 100 : 0;

  const totalWaitTime = allProcesses.reduce((acc, p) => acc + p.waitTime, 0);
  const avgWaitTime = allProcesses.length > 0 ? totalWaitTime / allProcesses.length : 0;

  const completedProcs = allProcesses.filter((p) => p.turnaroundTime !== null);
  const totalTurnaround = completedProcs.reduce((acc, p) => acc + (p.turnaroundTime || 0), 0);
  const avgTurnaroundTime = completedProcs.length > 0 ? totalTurnaround / completedProcs.length : 0;

  const respondedProcs = allProcesses.filter((p) => p.responseTime !== null);
  const totalResponse = respondedProcs.reduce((acc, p) => acc + (p.responseTime || 0), 0);
  const avgResponseTime = respondedProcs.length > 0 ? totalResponse / respondedProcs.length : 0;

  const newGanttHistory = [...state.ganttHistory, ganttEntry].slice(-40);

  return {
    tick: currentTick + 1,
    algorithm: state.algorithm,
    quantum: state.quantum,
    cpu: {
      currentProcess,
      quantumUsed,
      isContextSwitch,
    },
    readyQueue,
    waitingQueue,
    terminatedQueue,
    allProcesses,
    ganttHistory: newGanttHistory,
    memory: mem,
    metrics: {
      totalTicks,
      idleTicks,
      cpuUtilization: Math.round(cpuUtilization * 10) / 10,
      contextSwitches,
      avgWaitTime: Math.round(avgWaitTime * 10) / 10,
      avgTurnaroundTime: Math.round(avgTurnaroundTime * 10) / 10,
      avgResponseTime: Math.round(avgResponseTime * 10) / 10,
      completedProcessesCount: terminatedQueue.length,
    },
    logs,
  };
}

/**
 * Modifica el tamaño de la memoria RAM en marcos
 */
export function setMemorySize(state: KernelState, newTotal: number): KernelState {
  const newMem = resizeRamFrames(state.memory, newTotal);
  return {
    ...state,
    memory: newMem,
    logs: addKernelLog(
      state.logs,
      state.tick,
      `Hardware reconfigurado: RAM física ajustada a ${newTotal} marcos.`,
      'info'
    ),
  };
}

/**
 * Modifica el algoritmo de reemplazo de páginas (FIFO vs LRU)
 */
export function setReplacementAlgo(state: KernelState, algo: ReplacementAlgorithm): KernelState {
  return {
    ...state,
    memory: {
      ...state.memory,
      replacementAlgorithm: algo,
    },
    logs: addKernelLog(
      state.logs,
      state.tick,
      `MMU: Algoritmo de reemplazo de páginas cambiado a ${algo}.`,
      'info'
    ),
  };
}

/**
 * Activa o desactiva la partición de Swap
 */
export function setSwapEnabled(state: KernelState, enabled: boolean): KernelState {
  return {
    ...state,
    memory: {
      ...state.memory,
      enableSwap: enabled,
    },
    logs: addKernelLog(
      state.logs,
      state.tick,
      `Disco de Paginación Swap: ${enabled ? 'ACTIVADO' : 'DESACTIVADO'}.`,
      'info'
    ),
  };
}
