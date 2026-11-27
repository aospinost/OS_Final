export type ReplacementAlgorithm = 'FIFO' | 'LRU';

export interface MemoryFrame {
  frameIndex: number;
  pid: number | null;
  pageNumber: number | null;
  appName: string;
  allocatedAtTick: number;
  lastAccessedTick: number;
  color: string;
}

export interface SwapPage {
  swapIndex: number;
  pid: number;
  pageNumber: number;
  appName: string;
  swappedAtTick: number;
  color: string;
}

export interface MemoryRequest {
  requestId: string;
  pid: number;
  appName: string;
  pageNumber: number;
  tick: number;
  type: 'ALLOCATE' | 'SWAP_IN';
}

export interface MemoryState {
  totalFrames: number; // 16, 32 o 64
  replacementAlgorithm: ReplacementAlgorithm;
  enableSwap: boolean;
  frames: MemoryFrame[];
  swapPages: SwapPage[];
  pendingRequests: MemoryRequest[];
  pageFaultCount: number;
  totalPageAccesses: number;
}

export function createInitialMemoryState(
  totalFrames: number = 32,
  replacementAlgorithm: ReplacementAlgorithm = 'FIFO',
  enableSwap: boolean = true
): MemoryState {
  const frames: MemoryFrame[] = [];
  for (let i = 0; i < totalFrames; i++) {
    frames.push({
      frameIndex: i,
      pid: null,
      pageNumber: null,
      appName: '',
      allocatedAtTick: 0,
      lastAccessedTick: 0,
      color: '#E0E0E0',
    });
  }

  return {
    totalFrames,
    replacementAlgorithm,
    enableSwap,
    frames,
    swapPages: [],
    pendingRequests: [],
    pageFaultCount: 0,
    totalPageAccesses: 0,
  };
}

export interface MemoryAccessResult {
  state: MemoryState;
  isHit: boolean;
  isPageFault: boolean;
  allocatedFrameIndex: number | null;
  evictedPage: { pid: number; pageNumber: number; appName: string } | null;
  logMessage: string;
}

/**
 * Acceso o solicitud de página para un proceso.
 * Realiza búsqueda en marcos físicos, detección de Page Fault,
 * asignación de marcos libres o reemplazo según FIFO / LRU con Swap.
 */
export function accessProcessPage(
  state: MemoryState,
  pid: number,
  appName: string,
  pageNumber: number,
  color: string,
  currentTick: number
): MemoryAccessResult {
  const newFrames = state.frames.map((f) => ({ ...f }));
  let newSwap = [...state.swapPages];
  let pageFaultCount = state.pageFaultCount;
  const totalPageAccesses = state.totalPageAccesses + 1;

  // 1. Comprobar si la página ya reside en un marco de RAM física (HIT)
  const existingFrameIndex = newFrames.findIndex(
    (f) => f.pid === pid && f.pageNumber === pageNumber
  );

  if (existingFrameIndex !== -1) {
    newFrames[existingFrameIndex].lastAccessedTick = currentTick;
    return {
      state: {
        ...state,
        frames: newFrames,
        totalPageAccesses,
      },
      isHit: true,
      isPageFault: false,
      allocatedFrameIndex: existingFrameIndex,
      evictedPage: null,
      logMessage: `[Tick ${currentTick}] Memory HIT: PID ${pid} (${appName}) Pag ${pageNumber} en Marco ${existingFrameIndex}.`,
    };
  }

  // 2. PAGE FAULT (MISS)
  pageFaultCount += 1;

  // Comprobar si estaba en Swap (Swap-In)
  const swapIndex = newSwap.findIndex((s) => s.pid === pid && s.pageNumber === pageNumber);
  const isSwapIn = swapIndex !== -1;
  if (isSwapIn) {
    newSwap = newSwap.filter((_, idx) => idx !== swapIndex);
  }

  // Buscar marco libre en memoria física
  const freeFrameIndex = newFrames.findIndex((f) => f.pid === null);

  if (freeFrameIndex !== -1) {
    // Asignar en marco libre
    newFrames[freeFrameIndex] = {
      frameIndex: freeFrameIndex,
      pid,
      pageNumber,
      appName,
      allocatedAtTick: currentTick,
      lastAccessedTick: currentTick,
      color,
    };

    const actionText = isSwapIn ? 'cargada desde Swap a' : 'asignada a';
    return {
      state: {
        ...state,
        frames: newFrames,
        swapPages: newSwap,
        pageFaultCount,
        totalPageAccesses,
      },
      isHit: false,
      isPageFault: true,
      allocatedFrameIndex: freeFrameIndex,
      evictedPage: null,
      logMessage: `[Tick ${currentTick}] PAGE FAULT: PID ${pid} (${appName}) Pag ${pageNumber} ${actionText} Marco ${freeFrameIndex}.`,
    };
  }

  // 3. Memoria Llena -> Requiere Algoritmo de Reemplazo (FIFO vs LRU)
  let victimFrameIndex = 0;
  if (state.replacementAlgorithm === 'FIFO') {
    // Primer marco en entrar (menor allocatedAtTick)
    victimFrameIndex = newFrames.reduce((oldestIdx, currentFrame, currentIdx) => {
      return currentFrame.allocatedAtTick < newFrames[oldestIdx].allocatedAtTick
        ? currentIdx
        : oldestIdx;
    }, 0);
  } else {
    // Menos recientemente usado (menor lastAccessedTick)
    victimFrameIndex = newFrames.reduce((leastIdx, currentFrame, currentIdx) => {
      return currentFrame.lastAccessedTick < newFrames[leastIdx].lastAccessedTick
        ? currentIdx
        : leastIdx;
    }, 0);
  }

  const victim = newFrames[victimFrameIndex];
  const evictedInfo = {
    pid: victim.pid!,
    pageNumber: victim.pageNumber!,
    appName: victim.appName,
  };

  // Si Swap está habilitado, mover víctima a disco Swap
  if (state.enableSwap) {
    newSwap.push({
      swapIndex: newSwap.length,
      pid: victim.pid!,
      pageNumber: victim.pageNumber!,
      appName: victim.appName,
      swappedAtTick: currentTick,
      color: victim.color,
    });
  }

  // Reemplazar víctima con la nueva página solicitada
  newFrames[victimFrameIndex] = {
    frameIndex: victimFrameIndex,
    pid,
    pageNumber,
    appName,
    allocatedAtTick: currentTick,
    lastAccessedTick: currentTick,
    color,
  };

  const swapText = state.enableSwap
    ? `-> Página desalojada movida a Swap (Disco)`
    : `-> Sin Swap: Página sobreescrita`;

  return {
    state: {
      ...state,
      frames: newFrames,
      swapPages: newSwap,
      pageFaultCount,
      totalPageAccesses,
    },
    isHit: false,
    isPageFault: true,
    allocatedFrameIndex: victimFrameIndex,
    evictedPage: evictedInfo,
    logMessage: `[Tick ${currentTick}] PAGE FAULT -> Reemplazo ${state.replacementAlgorithm}: Marco ${victimFrameIndex} (PID ${evictedInfo.pid} Pag ${evictedInfo.pageNumber}) ${swapText} para alojar PID ${pid} Pag ${pageNumber}.`,
  };
}

/**
 * Libera todos los marcos de RAM física y entradas de swap ocupadas por un proceso terminado.
 */
export function freeProcessMemory(state: MemoryState, pid: number): MemoryState {
  const newFrames = state.frames.map((f) => {
    if (f.pid === pid) {
      return {
        ...f,
        pid: null,
        pageNumber: null,
        appName: '',
        color: '#E0E0E0',
      };
    }
    return f;
  });

  const newSwap = state.swapPages.filter((s) => s.pid !== pid);

  return {
    ...state,
    frames: newFrames,
    swapPages: newSwap,
  };
}

/**
 * Cambia la configuración física de la memoria (número de marcos)
 */
export function resizeRamFrames(state: MemoryState, newTotal: number): MemoryState {
  if (newTotal === state.totalFrames) return state;

  const frames: MemoryFrame[] = [];
  for (let i = 0; i < newTotal; i++) {
    if (i < state.frames.length) {
      frames.push(state.frames[i]);
    } else {
      frames.push({
        frameIndex: i,
        pid: null,
        pageNumber: null,
        appName: '',
        allocatedAtTick: 0,
        lastAccessedTick: 0,
        color: '#E0E0E0',
      });
    }
  }

  return {
    ...state,
    totalFrames: newTotal,
    frames,
  };
}
