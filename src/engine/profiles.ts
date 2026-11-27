import { AppType, PCB } from './types';

let nextPid = 100;

export function resetPidCounter() {
  nextPid = 100;
}

export function createProcess(
  appType: AppType,
  arrivalTick: number,
  customName?: string
): PCB {
  const pid = nextPid++;

  switch (appType) {
    case 'spotify':
      return {
        pid,
        appName: customName || 'spotify-daemon',
        appType: 'spotify',
        state: 'READY',
        priority: 1, // Máxima prioridad (multimedia tiempo real)
        burstRemaining: 2,
        totalBurst: 2,
        executedTicks: 0,
        waitTime: 0,
        responseTime: null,
        turnaroundTime: null,
        arrivalTick,
        completedTick: null,
        color: '#008800', // Verde clásico

        requiredPages: 3, // Requiere 3 marcos de memoria
        allocatedPages: [],
        swappedPages: [],
        pageFaultsCount: 0,

        consecutiveStarveTicks: 0,
        audioBufferUnderrun: false,
        audioBufferPercent: 100,
        trackTitle: 'Ode to Joy - Synth Stream',
        artist: 'ALSA Sound Server',

        compilerProgress: 0,
        totalFiles: 0,
        filesCompiled: 0,

        ioRemaining: 0,
        ioTotal: 0,
        chromeStatus: 'idle',

        editorLag: false,
        keystrokesProcessed: 0,
      };

    case 'compiler': {
      const totalBurst = 24; // 24 ticks CPU-bound pesado
      return {
        pid,
        appName: customName || `gcc -O2 linux-kernel.c`,
        appType: 'compiler',
        state: 'READY',
        priority: 4, // Baja prioridad (tarea batch de cómputo intensivo)
        burstRemaining: totalBurst,
        totalBurst,
        executedTicks: 0,
        waitTime: 0,
        responseTime: null,
        turnaroundTime: null,
        arrivalTick,
        completedTick: null,
        color: '#884400', // Marrón / Ámbar clásico

        requiredPages: 4, // Requiere 4 páginas de memoria
        allocatedPages: [],
        swappedPages: [],
        pageFaultsCount: 0,

        consecutiveStarveTicks: 0,
        audioBufferUnderrun: false,
        audioBufferPercent: 100,

        compilerProgress: 0,
        currentFile: 'sched.c',
        totalFiles: 8,
        filesCompiled: 0,

        ioRemaining: 0,
        ioTotal: 0,
        chromeStatus: 'idle',

        editorLag: false,
        keystrokesProcessed: 0,
      };
    }

    case 'chrome': {
      const initialBurst = 3;
      const websites = [
        'kernel.org/pub/linux',
        'rfc-editor.org/rfc791',
        'gnu.org/software/gcc',
        'man7.org/linux/man-pages',
      ];
      const randomUrl = websites[Math.floor(Math.random() * websites.length)];
      return {
        pid,
        appName: customName || `chrome [${randomUrl.split('/')[0]}]`,
        appType: 'chrome',
        state: 'READY',
        priority: 3, // Prioridad normal
        burstRemaining: initialBurst,
        totalBurst: initialBurst,
        executedTicks: 0,
        waitTime: 0,
        responseTime: null,
        turnaroundTime: null,
        arrivalTick,
        completedTick: null,
        color: '#0055AA', // Azul clásico X11

        requiredPages: 6, // Consume mucha memoria RAM (6 páginas)
        allocatedPages: [],
        swappedPages: [],
        pageFaultsCount: 0,

        consecutiveStarveTicks: 0,
        audioBufferUnderrun: false,
        audioBufferPercent: 100,

        compilerProgress: 0,
        totalFiles: 0,
        filesCompiled: 0,

        ioRemaining: 0,
        ioTotal: 0,
        chromeUrl: `http://${randomUrl}`,
        chromeStatus: 'loading',

        editorLag: false,
        keystrokesProcessed: 0,
      };
    }

    case 'editor':
      return {
        pid,
        appName: customName || 'vi /etc/fstab',
        appType: 'editor',
        state: 'READY',
        priority: 2, // Prioridad interactiva alta
        burstRemaining: 2,
        totalBurst: 2,
        executedTicks: 0,
        waitTime: 0,
        responseTime: null,
        turnaroundTime: null,
        arrivalTick,
        completedTick: null,
        color: '#880088', // Magenta / Púrpura retro

        requiredPages: 1, // Ultra-ligero (1 página)
        allocatedPages: [],
        swappedPages: [],
        pageFaultsCount: 0,

        consecutiveStarveTicks: 0,
        audioBufferUnderrun: false,
        audioBufferPercent: 100,

        compilerProgress: 0,
        totalFiles: 0,
        filesCompiled: 0,

        ioRemaining: 0,
        ioTotal: 0,
        chromeStatus: 'idle',

        editorLag: false,
        keystrokesProcessed: 1,
      };
  }
}
