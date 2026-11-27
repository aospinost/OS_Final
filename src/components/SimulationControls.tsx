import React from 'react';
import {
  Play,
  Pause,
  SkipForward,
  RotateCcw,
  Sliders,
  Sparkles,
  Zap,
} from 'lucide-react';
import { AlgorithmType } from '../engine/types';

interface SimulationControlsProps {
  isPlaying: boolean;
  onTogglePlay: () => void;
  onStep: () => void;
  onReset: () => void;
  speed: number;
  onChangeSpeed: (ms: number) => void;
  algorithm: AlgorithmType;
  onChangeAlgorithm: (algo: AlgorithmType) => void;
  quantum: number;
  onChangeQuantum: (q: number) => void;
  onRunScenario: (scenario: 'underrun_demo' | 'rr_fix' | 'priority_fix') => void;
}

export const SimulationControls: React.FC<SimulationControlsProps> = ({
  isPlaying,
  onTogglePlay,
  onStep,
  onReset,
  speed,
  onChangeSpeed,
  algorithm,
  onChangeAlgorithm,
  quantum,
  onChangeQuantum,
  onRunScenario,
}) => {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 backdrop-blur-sm shadow-xl flex flex-col gap-4">
      {/* Title & Section */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-950 border border-indigo-700/50 flex items-center justify-center text-indigo-400">
            <Sliders className="w-4 h-4" />
          </div>
          <h3 className="text-xs font-bold font-mono tracking-wider text-slate-200">
            CONTROL DEL RELOJ & PLANIFICADOR
          </h3>
        </div>

        {/* Quick demo presets button group */}
        <div className="hidden lg:flex items-center gap-1.5">
          <span className="text-[10px] font-mono text-slate-500 uppercase mr-1">Escenarios:</span>
          <button
            onClick={() => onRunScenario('underrun_demo')}
            className="px-2 py-1 rounded bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-700/50 text-[11px] font-mono flex items-center gap-1 transition-colors"
            title="Abre Compilador C++ y Spotify en FCFS para provocar el fallo de audio"
          >
            <Zap className="w-3 h-3 text-rose-400" />
            1. Fallo en FCFS
          </button>

          <button
            onClick={() => onRunScenario('rr_fix')}
            className="px-2 py-1 rounded bg-indigo-950/70 hover:bg-indigo-900 text-indigo-300 border border-indigo-700/50 text-[11px] font-mono flex items-center gap-1 transition-colors"
            title="Activa Round Robin con Quantum 2 para compartir la CPU y arreglar el audio"
          >
            <Sparkles className="w-3 h-3 text-indigo-400" />
            2. Solución RR (Q=2)
          </button>
        </div>
      </div>

      {/* Main Playback Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Play / Pause & Step */}
        <div className="flex items-center gap-2">
          <button
            onClick={onTogglePlay}
            className={`flex-1 py-2 px-3 rounded-lg font-bold text-xs font-mono flex items-center justify-center gap-2 transition-all shadow-md ${
              isPlaying
                ? 'bg-amber-600 hover:bg-amber-500 text-white shadow-amber-950/50'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-950/50'
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="w-4 h-4" />
                <span>PAUSAR</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-white" />
                <span>REANUDAR</span>
              </>
            )}
          </button>

          <button
            onClick={onStep}
            disabled={isPlaying}
            className="py-2 px-3 rounded-lg font-bold text-xs font-mono bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800 text-slate-200 border border-slate-700 flex items-center gap-1.5 transition-colors"
            title="Avanzar exactamente 1 Tick de reloj"
          >
            <SkipForward className="w-4 h-4 text-cyan-400" />
            <span>+1 TICK</span>
          </button>

          <button
            onClick={onReset}
            className="p-2 rounded-lg bg-slate-800 hover:bg-rose-950/60 hover:text-rose-300 hover:border-rose-700 text-slate-400 border border-slate-700 transition-colors"
            title="Reiniciar Simulación"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {/* Speed Selector */}
        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-mono text-slate-400 uppercase">
            Velocidad del Reloj
          </label>
          <div className="grid grid-cols-3 gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
            {[
              { label: '1.0s', val: 1000 },
              { label: '0.5s', val: 500 },
              { label: '0.2s', val: 200 },
            ].map((s) => (
              <button
                key={s.val}
                onClick={() => onChangeSpeed(s.val)}
                className={`py-1 text-[11px] font-mono rounded font-medium transition-colors ${
                  speed === s.val
                    ? 'bg-cyan-500 text-slate-950 font-bold shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Algorithm Selector */}
        <div className="flex flex-col gap-1 lg:col-span-2">
          <label className="text-[10px] font-mono text-slate-400 uppercase">
            Algoritmo de Planificación de CPU
          </label>
          <div className="grid grid-cols-3 gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
            <button
              onClick={() => onChangeAlgorithm('FCFS')}
              className={`py-1 px-1.5 text-[11px] font-mono rounded font-medium transition-colors text-center truncate ${
                algorithm === 'FCFS'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              FCFS (Sin Desalojo)
            </button>

            <button
              onClick={() => onChangeAlgorithm('ROUND_ROBIN')}
              className={`py-1 px-1.5 text-[11px] font-mono rounded font-medium transition-colors text-center truncate ${
                algorithm === 'ROUND_ROBIN'
                  ? 'bg-indigo-500 text-white font-bold shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Round Robin
            </button>

            <button
              onClick={() => onChangeAlgorithm('PRIORITY_PREEMPTIVE')}
              className={`py-1 px-1.5 text-[11px] font-mono rounded font-medium transition-colors text-center truncate ${
                algorithm === 'PRIORITY_PREEMPTIVE'
                  ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Prioridad Apropiativa
            </button>
          </div>
        </div>
      </div>

      {/* Live Quantum Slider (active when Round Robin is chosen) */}
      {algorithm === 'ROUND_ROBIN' && (
        <div className="rounded-lg bg-indigo-950/30 border border-indigo-700/50 p-3 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
            <span className="text-xs font-mono text-indigo-200">
              Quantum de Round Robin: <strong className="text-white text-sm">{quantum} ticks</strong>
            </span>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-64">
            <span className="text-[10px] font-mono text-slate-400">1t</span>
            <input
              type="range"
              min={1}
              max={10}
              step={1}
              value={quantum}
              onChange={(e) => onChangeQuantum(Number(e.target.value))}
              className="w-full accent-indigo-400 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
            />
            <span className="text-[10px] font-mono text-slate-400">10t</span>
          </div>
        </div>
      )}
    </div>
  );
};
