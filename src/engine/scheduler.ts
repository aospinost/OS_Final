import { AlgorithmType, PCB } from './types';

export interface SchedulingDecision {
  nextProcess: PCB | null;
  shouldPreempt: boolean;
  preemptedProcess: PCB | null;
  reason: string;
}

/**
 * Ordena la cola de listos según el algoritmo activo para visualización y despacho.
 */
export function sortReadyQueue(readyQueue: PCB[], algorithm: AlgorithmType): PCB[] {
  const queue = [...readyQueue];
  switch (algorithm) {
    case 'FCFS':
      // FIFO basado en orden de llegada
      return queue.sort((a, b) => a.arrivalTick - b.arrivalTick);

    case 'ROUND_ROBIN':
      // En Round Robin se mantiene el orden de inserción en la cola circular
      return queue;

    case 'PRIORITY_PREEMPTIVE':
      // Menor número = mayor prioridad (1 es máxima, 4 es baja).
      // En caso de empate en prioridad, desempata por orden de llegada (FCFS).
      return queue.sort((a, b) => {
        if (a.priority !== b.priority) {
          return a.priority - b.priority;
        }
        return a.arrivalTick - b.arrivalTick;
      });

    default:
      return queue;
  }
}

/**
 * Evalúa si se debe realizar un cambio de contexto o continuar ejecutando el proceso actual.
 */
export function evaluateScheduling(
  currentProcess: PCB | null,
  currentQuantumUsed: number,
  readyQueue: PCB[],
  algorithm: AlgorithmType,
  quantum: number
): SchedulingDecision {
  // Caso 1: CPU libre (IDLE)
  if (!currentProcess) {
    if (readyQueue.length === 0) {
      return {
        nextProcess: null,
        shouldPreempt: false,
        preemptedProcess: null,
        reason: 'CPU ociosa, no hay procesos listos.',
      };
    }

    const sorted = sortReadyQueue(readyQueue, algorithm);
    return {
      nextProcess: sorted[0],
      shouldPreempt: false,
      preemptedProcess: null,
      reason: `Despachando PID ${sorted[0].pid} (${sorted[0].appName}) a CPU vacía.`,
    };
  }

  // Caso 2: El proceso actual ya terminó su ráfaga actual
  if (currentProcess.burstRemaining <= 0) {
    const sorted = sortReadyQueue(readyQueue, algorithm);
    const next = sorted.length > 0 ? sorted[0] : null;
    return {
      nextProcess: next,
      shouldPreempt: false,
      preemptedProcess: null,
      reason: `PID ${currentProcess.pid} terminó su ráfaga.`,
    };
  }

  // Caso 3: El proceso actual todavía tiene ráfaga pendiente (`burstRemaining > 0`)
  switch (algorithm) {
    case 'FCFS':
      // Sin desalojo: el proceso continúa hasta que termine o se bloquee por I/O.
      return {
        nextProcess: currentProcess,
        shouldPreempt: false,
        preemptedProcess: null,
        reason: `FCFS no apropiativo: PID ${currentProcess.pid} retiene la CPU.`,
      };

    case 'ROUND_ROBIN': {
      // Si alcanzó o superó el quantum y hay alguien esperando en la cola
      if (currentQuantumUsed >= quantum) {
        if (readyQueue.length > 0) {
          const next = readyQueue[0];
          return {
            nextProcess: next,
            shouldPreempt: true,
            preemptedProcess: currentProcess,
            reason: `Expiró el Quantum (${quantum} ticks). Desalojando PID ${currentProcess.pid} -> PID ${next.pid}.`,
          };
        } else {
          // Si no hay nadie más en la cola, renueva su quantum
          return {
            nextProcess: currentProcess,
            shouldPreempt: false,
            preemptedProcess: null,
            reason: `Quantum expiró pero cola de listos vacía. PID ${currentProcess.pid} continúa.`,
          };
        }
      }

      // No ha terminado su quantum
      return {
        nextProcess: currentProcess,
        shouldPreempt: false,
        preemptedProcess: null,
        reason: `Round Robin: PID ${currentProcess.pid} ejecuta tick ${currentQuantumUsed + 1}/${quantum}.`,
      };
    }

    case 'PRIORITY_PREEMPTIVE': {
      if (readyQueue.length > 0) {
        const sorted = sortReadyQueue(readyQueue, algorithm);
        const highestReady = sorted[0];

        // Menor número = mayor prioridad. Si el de la cola tiene prioridad estrictamente más alta:
        if (highestReady.priority < currentProcess.priority) {
          return {
            nextProcess: highestReady,
            shouldPreempt: true,
            preemptedProcess: currentProcess,
            reason: `Apropiación por prioridad: PID ${highestReady.pid} (Pri ${highestReady.priority}) desaloja a PID ${currentProcess.pid} (Pri ${currentProcess.priority}).`,
          };
        }
      }

      // No hay ningún proceso con mayor prioridad esperando
      return {
        nextProcess: currentProcess,
        shouldPreempt: false,
        preemptedProcess: null,
        reason: `PID ${currentProcess.pid} mantiene la CPU por tener prioridad más alta o igual.`,
      };
    }

    default:
      return {
        nextProcess: currentProcess,
        shouldPreempt: false,
        preemptedProcess: null,
        reason: 'Continuando ejecución por defecto.',
      };
  }
}
