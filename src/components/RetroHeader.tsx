import React from 'react';
import { AlgorithmType, KernelMetrics } from '../engine/types';
import { ReplacementAlgorithm } from '../engine/memoryManager';

interface RetroHeaderProps {
  algorithm: AlgorithmType;
  onChangeAlgorithm: (algo: AlgorithmType) => void;
  quantum: number;
  onChangeQuantum: (q: number) => void;
  ramFrames: number;
  onChangeRamFrames: (frames: number) => void;
  replacementAlgo: ReplacementAlgorithm;
  onChangeReplacementAlgo: (algo: ReplacementAlgorithm) => void;
  enableSwap: boolean;
  onToggleSwap: (enabled: boolean) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onStep: () => void;
  onReset: () => void;
  speed: number;
  onChangeSpeed: (ms: number) => void;
  tick: number;
  metrics: KernelMetrics;
  onLaunchApp: (type: 'chrome' | 'spotify' | 'compiler' | 'editor') => void;
  onRunScenario: (scenario: 'fcfs_audio' | 'rr_audio' | 'mem_stress') => void;
}

export const RetroHeader: React.FC<RetroHeaderProps> = ({
  algorithm,
  onChangeAlgorithm,
  quantum,
  onChangeQuantum,
  ramFrames,
  onChangeRamFrames,
  replacementAlgo,
  onChangeReplacementAlgo,
  enableSwap,
  onToggleSwap,
  isPlaying,
  onTogglePlay,
  onStep,
  onReset,
  speed,
  onChangeSpeed,
  tick,
  metrics,
  onLaunchApp,
  onRunScenario,
}) => {
  return (
    <div className="retro-window" style={{ marginBottom: '6px' }}>
      {/* Title Bar */}
      <div className="retro-titlebar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span>[EMULADOR DE SISTEMA OPERATIVO & MONITOR DE KERNEL LINUX-X86]</span>
        <span style={{ fontFamily: 'Courier New, monospace', fontSize: '11px', color: '#FFFF00' }}>
          TICK: {tick} | CPU: {metrics.cpuUtilization}% | CAMBIOS DE CONTEXTO: {metrics.contextSwitches}
        </span>
      </div>

      <div className="retro-panel-inset" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {/* Row 1: Clock & VM Controls */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ fontWeight: 'bold' }}>RELOJ VM:</span>
            <button
              onClick={onTogglePlay}
              className="retro-button"
              style={{
                backgroundColor: isPlaying ? '#FFCCCC' : '#CCFFCC',
                color: isPlaying ? '#990000' : '#006600',
              }}
            >
              {isPlaying ? '[❚❚ Pausar]' : '[▶ Iniciar VM]'}
            </button>
            <button
              onClick={onStep}
              disabled={isPlaying}
              className="retro-button"
              title="Avanzar 1 solo tick discreto"
            >
              [Paso +1 Tick]
            </button>
            <button onClick={onReset} className="retro-button">
              [Reiniciar]
            </button>

            <span style={{ marginLeft: '6px', fontWeight: 'bold' }}>Velocidad:</span>
            <select
              value={speed}
              onChange={(e) => onChangeSpeed(Number(e.target.value))}
              className="retro-select"
            >
              <option value={1000}>1000 ms (Didáctico)</option>
              <option value={500}>500 ms (Normal)</option>
              <option value={200}>200 ms (Rápido)</option>
              <option value={75}>75 ms (Turbo)</option>
            </select>
          </div>

          {/* Quick Scenario Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ fontWeight: 'bold' }}>Escenarios de Prueba:</span>
            <button
              onClick={() => onRunScenario('fcfs_audio')}
              className="retro-button"
              style={{ backgroundColor: '#FFD7D7', color: '#900' }}
              title="Lanza Compilador pesado + Spotify en FCFS para provocar Buffer Underrun de audio"
            >
              [1. Fallo Audio en FCFS]
            </button>
            <button
              onClick={() => onRunScenario('rr_audio')}
              className="retro-button"
              style={{ backgroundColor: '#D7FFD7', color: '#060' }}
              title="Cambia a Round Robin con Quantum 2 para resolver el audio en tiempo compartido"
            >
              [2. Solución Round Robin]
            </button>
            <button
              onClick={() => onRunScenario('mem_stress')}
              className="retro-button"
              style={{ backgroundColor: '#D7E7FF', color: '#005' }}
              title="Lanza múltiples pestañas Chrome para llenar la RAM y forzar Page Faults y Swap"
            >
              [3. Saturar RAM (Page Faults)]
            </button>
          </div>
        </div>

        {/* Row 2: Live Kernel Configuration */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid #808080',
            padding: '4px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          {/* CPU Scheduler Config */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontWeight: 'bold', color: '#000080' }}>PLANIFICADOR CPU:</span>
            <select
              value={algorithm}
              onChange={(e) => onChangeAlgorithm(e.target.value as AlgorithmType)}
              className="retro-select"
            >
              <option value="FCFS">FCFS (First-Come, First-Served)</option>
              <option value="ROUND_ROBIN">Round Robin</option>
              <option value="PRIORITY_PREEMPTIVE">Prioridad Apropiativa</option>
            </select>

            {algorithm === 'ROUND_ROBIN' && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                <span style={{ fontWeight: 'bold' }}>Quantum:</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={quantum}
                  onChange={(e) => onChangeQuantum(Math.max(1, Number(e.target.value)))}
                  className="retro-input"
                  style={{ width: '45px', textAlign: 'center' }}
                />
                <span>ticks</span>
              </span>
            )}
          </div>

          {/* Memory Management Config */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontWeight: 'bold', color: '#800000' }}>GESTIÓN DE MEMORIA:</span>
            <label style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
              <span>RAM:</span>
              <select
                value={ramFrames}
                onChange={(e) => onChangeRamFrames(Number(e.target.value))}
                className="retro-select"
              >
                <option value={16}>16 Marcos</option>
                <option value={32}>32 Marcos</option>
                <option value={64}>64 Marcos</option>
              </select>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
              <span>Reemplazo:</span>
              <select
                value={replacementAlgo}
                onChange={(e) => onChangeReplacementAlgo(e.target.value as ReplacementAlgorithm)}
                className="retro-select"
              >
                <option value="FIFO">FIFO (First-In, First-Out)</option>
                <option value="LRU">LRU (Least Recently Used)</option>
              </select>
            </label>

            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
                cursor: 'pointer',
                fontWeight: 'bold',
                backgroundColor: enableSwap ? '#E6FFE6' : '#FFE6E6',
                border: '1px solid #808080',
                padding: '1px 4px',
              }}
            >
              <input
                type="checkbox"
                checked={enableSwap}
                onChange={(e) => onToggleSwap(e.target.checked)}
              />
              <span>Swap (Disco Paginado)</span>
            </label>
          </div>
        </div>

        {/* Row 3: Application Launcher Bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 'bold' }}>LANZAR PROCESOS EN VM:</span>
          <button
            onClick={() => onLaunchApp('chrome')}
            className="retro-button"
            style={{ borderLeft: '4px solid #0055AA' }}
          >
            [+ Abrir Pestaña Chrome (6 Pags)]
          </button>
          <button
            onClick={() => onLaunchApp('spotify')}
            className="retro-button"
            style={{ borderLeft: '4px solid #008800' }}
          >
            [+ Abrir Spotify (Audio RT)]
          </button>
          <button
            onClick={() => onLaunchApp('compiler')}
            className="retro-button"
            style={{ borderLeft: '4px solid #884400' }}
          >
            [+ Compilar Kernel en C (CPU-bound)]
          </button>
          <button
            onClick={() => onLaunchApp('editor')}
            className="retro-button"
            style={{ borderLeft: '4px solid #880088' }}
          >
            [+ Editor vi (1 Pag)]
          </button>
        </div>
      </div>
    </div>
  );
};
