import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { RetroHeader } from './components/RetroHeader';
import { QueueColumn } from './components/QueueColumn';
import { VmScreenColumn } from './components/VmScreenColumn';
import { HistoryColumn } from './components/HistoryColumn';
import { AlgorithmType, AppType, KernelState } from './engine/types';
import {
  createInitialKernelState,
  addProcessToKernel,
  stepKernel,
  setMemorySize,
  setReplacementAlgo,
  setSwapEnabled,
} from './engine/kernelEngine';
import { createProcess, resetPidCounter } from './engine/profiles';
import { sortReadyQueue } from './engine/scheduler';
import { ReplacementAlgorithm } from './engine/memoryManager';

export const App: React.FC = () => {
  const [kernelState, setKernelState] = useState<KernelState>(() =>
    createInitialKernelState('FCFS', 3, 32, 'FIFO', true)
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(500); // 500ms por tick

  // Reloj de simulación discreto
  useEffect(() => {
    if (!isPlaying) return;

    const timer = setInterval(() => {
      setKernelState((prevState) => stepKernel(prevState));
    }, speed);

    return () => clearInterval(timer);
  }, [isPlaying, speed]);

  // Paso manual (+1 tick)
  const handleStep = useCallback(() => {
    setKernelState((prev) => stepKernel(prev));
  }, []);

  // Lanzar aplicaciones en la VM
  const handleLaunchApp = useCallback((type: AppType) => {
    setKernelState((prev) => {
      const proc = createProcess(type, prev.tick);
      return addProcessToKernel(prev, proc);
    });
  }, []);

  // Modificar algoritmo de CPU
  const handleChangeAlgorithm = useCallback((newAlgo: AlgorithmType) => {
    setKernelState((prev) => {
      const sortedReady = sortReadyQueue(prev.readyQueue, newAlgo);
      return {
        ...prev,
        algorithm: newAlgo,
        readyQueue: sortedReady,
      };
    });
  }, []);

  // Modificar quantum
  const handleChangeQuantum = useCallback((q: number) => {
    setKernelState((prev) => ({
      ...prev,
      quantum: q,
    }));
  }, []);

  // Modificar tamaño de RAM
  const handleChangeRamFrames = useCallback((frames: number) => {
    setKernelState((prev) => setMemorySize(prev, frames));
  }, []);

  // Modificar algoritmo de reemplazo de páginas
  const handleChangeReplacementAlgo = useCallback((algo: ReplacementAlgorithm) => {
    setKernelState((prev) => setReplacementAlgo(prev, algo));
  }, []);

  // Activar o desactivar Swap
  const handleToggleSwap = useCallback((enabled: boolean) => {
    setKernelState((prev) => setSwapEnabled(prev, enabled));
  }, []);

  // Reiniciar VM
  const handleReset = useCallback(() => {
    setIsPlaying(false);
    resetPidCounter();
    setKernelState(createInitialKernelState('FCFS', 3, 32, 'FIFO', true));
  }, []);

  // Escenarios educativos preconfigurados
  const handleRunScenario = useCallback(
    (scenario: 'fcfs_audio' | 'rr_audio' | 'mem_stress') => {
      if (scenario === 'fcfs_audio') {
        // Escenario 1: Compilador CPU-bound + Spotify en FCFS (Fallo de audio por inanición)
        setIsPlaying(false);
        resetPidCounter();
        let state = createInitialKernelState('FCFS', 3, 32, 'FIFO', true);

        const compiler = createProcess('compiler', 0, 'gcc -O2 linux-kernel.c');
        state = addProcessToKernel(state, compiler);

        const spotify = createProcess('spotify', 0, 'spotify-daemon');
        state = addProcessToKernel(state, spotify);

        setKernelState(state);
        setIsPlaying(true);
      } else if (scenario === 'rr_audio') {
        // Escenario 2: Cambiar a Round Robin Q=2 para recuperar audio
        setKernelState((prev) => {
          const sorted = sortReadyQueue(prev.readyQueue, 'ROUND_ROBIN');
          return {
            ...prev,
            algorithm: 'ROUND_ROBIN',
            quantum: 2,
            readyQueue: sorted,
          };
        });
        setIsPlaying(true);
      } else if (scenario === 'mem_stress') {
        // Escenario 3: Saturar RAM (16 marcos) con 4 pestañas Chrome (6 págs c/u = 24 págs > 16 marcos)
        setIsPlaying(false);
        resetPidCounter();
        let state = createInitialKernelState('ROUND_ROBIN', 2, 16, 'LRU', true);

        // Lanzar 4 pestañas de Chrome
        const c1 = createProcess('chrome', 0, 'chrome [kernel.org]');
        state = addProcessToKernel(state, c1);

        const c2 = createProcess('chrome', 0, 'chrome [rfc-editor.org]');
        state = addProcessToKernel(state, c2);

        const c3 = createProcess('chrome', 0, 'chrome [gnu.org]');
        state = addProcessToKernel(state, c3);

        const c4 = createProcess('chrome', 0, 'chrome [man7.org]');
        state = addProcessToKernel(state, c4);

        setKernelState(state);
        setIsPlaying(true);
      }
    },
    []
  );

  const activeProcesses = useMemo(() => {
    return kernelState.allProcesses.filter((p) => p.state !== 'TERMINATED');
  }, [kernelState.allProcesses]);

  return (
    <div
      style={{
        padding: '6px',
        maxWidth: '1750px',
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100vh',
        backgroundColor: '#C0C0C0',
      }}
    >
      {/* Header Panel with Controls & Config */}
      <RetroHeader
        algorithm={kernelState.algorithm}
        onChangeAlgorithm={handleChangeAlgorithm}
        quantum={kernelState.quantum}
        onChangeQuantum={handleChangeQuantum}
        ramFrames={kernelState.memory.totalFrames}
        onChangeRamFrames={handleChangeRamFrames}
        replacementAlgo={kernelState.memory.replacementAlgorithm}
        onChangeReplacementAlgo={handleChangeReplacementAlgo}
        enableSwap={kernelState.memory.enableSwap}
        onToggleSwap={handleToggleSwap}
        isPlaying={isPlaying}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onStep={handleStep}
        onReset={handleReset}
        speed={speed}
        onChangeSpeed={setSpeed}
        tick={kernelState.tick}
        metrics={kernelState.metrics}
        onLaunchApp={handleLaunchApp}
        onRunScenario={handleRunScenario}
      />

      {/* 3-Column Main Screen Layout */}
      <main
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: '6px',
          flex: 1,
          alignItems: 'stretch',
        }}
      >
        {/* Column 1: PENDING (Queue) */}
        <div>
          <QueueColumn
            readyQueue={kernelState.readyQueue}
            waitingQueue={kernelState.waitingQueue}
            memory={kernelState.memory}
            algorithm={kernelState.algorithm}
          />
        </div>

        {/* Column 2: RUNNING (VM Screen, CPU, Memory Frames) */}
        <div>
          <VmScreenColumn
            cpu={kernelState.cpu}
            activeProcesses={activeProcesses}
            memory={kernelState.memory}
            algorithm={kernelState.algorithm}
            quantum={kernelState.quantum}
          />
        </div>

        {/* Column 3: COMPLETED (History, Terminated, dmesg) */}
        <div>
          <HistoryColumn
            terminatedQueue={kernelState.terminatedQueue}
            ganttHistory={kernelState.ganttHistory}
            logs={kernelState.logs}
            metrics={kernelState.metrics}
          />
        </div>
      </main>

      {/* Classic Retro Status Bar */}
      <footer
        className="retro-panel-inset"
        style={{
          marginTop: '6px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '11px',
          fontFamily: 'Courier New, monospace',
          padding: '2px 6px',
        }}
      >
        <span>
          Sistema: <strong>Linux-i386 2.4.20-sim</strong> | Arquitectura: 32-bit Paging | MMU: Activa
        </span>
        <span>
          Page Faults: <strong style={{ color: '#CC0000' }}>{kernelState.memory.pageFaultCount}</strong> | Swap:{' '}
          <strong>{kernelState.memory.swapPages.length} págs</strong> | Ticks: {kernelState.tick}
        </span>
      </footer>
    </div>
  );
};

export default App;
