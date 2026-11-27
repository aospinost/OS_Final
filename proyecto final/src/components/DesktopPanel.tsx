import React from 'react';
import {
  Monitor,
  Plus,
  Music,
  Terminal,
  Globe,
  FileCode2,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';
import { AppType, PCB, AlgorithmType } from '../engine/types';
import { AppCardSpotify } from './AppCardSpotify';
import { AppCardCompiler } from './AppCardCompiler';
import { AppCardChrome } from './AppCardChrome';
import { AppCardEditor } from './AppCardEditor';
import { SimulationControls } from './SimulationControls';

interface DesktopPanelProps {
  processes: PCB[];
  onLaunchApp: (type: AppType) => void;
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

export const DesktopPanel: React.FC<DesktopPanelProps> = ({
  processes,
  onLaunchApp,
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
  // Filter active processes (running, ready, waiting) or recently finished
  const activeProcesses = processes.filter((p) => p.state !== 'TERMINATED');
  const finishedProcesses = processes.filter((p) => p.state === 'TERMINATED');

  return (
    <div className="flex flex-col gap-4">
      {/* Simulation & Clock Controls Header */}
      <SimulationControls
        isPlaying={isPlaying}
        onTogglePlay={onTogglePlay}
        onStep={onStep}
        onReset={onReset}
        speed={speed}
        onChangeSpeed={onChangeSpeed}
        algorithm={algorithm}
        onChangeAlgorithm={onChangeAlgorithm}
        quantum={quantum}
        onChangeQuantum={onChangeQuantum}
        onRunScenario={onRunScenario}
      />

      {/* App Launcher Bar */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 backdrop-blur-sm shadow-xl flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-cyan-950 border border-cyan-700/50 flex items-center justify-center text-cyan-400">
              <Monitor className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold font-mono tracking-wider text-slate-200">
                LANZADOR DE APLICACIONES (ESPACIO DE USUARIO)
              </h3>
              <p className="text-[11px] text-slate-400">
                Abre apps cotidianas para observar su comportamiento real bajo el planificador
              </p>
            </div>
          </div>
        </div>

        {/* Buttons Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {/* Spotify */}
          <button
            onClick={() => onLaunchApp('spotify')}
            className="group p-2.5 rounded-xl border border-emerald-800/60 bg-emerald-950/30 hover:bg-emerald-900/40 text-emerald-300 flex flex-col items-start gap-1.5 transition-all shadow-sm hover:scale-[1.02]"
          >
            <div className="flex items-center justify-between w-full">
              <div className="w-7 h-7 rounded-lg bg-emerald-600 flex items-center justify-center text-white shadow-md shadow-emerald-950/60">
                <Music className="w-4 h-4" />
              </div>
              <Plus className="w-4 h-4 text-emerald-400 opacity-60 group-hover:opacity-100 transition-opacity" />
            </div>
            <span className="font-bold text-xs text-white">Spotify</span>
            <span className="text-[10px] text-emerald-400/80 font-mono">
              Tiempo real (Pri 1)
            </span>
          </button>

          {/* C++ Compiler */}
          <button
            onClick={() => onLaunchApp('compiler')}
            className="group p-2.5 rounded-xl border border-amber-800/60 bg-amber-950/30 hover:bg-amber-900/40 text-amber-300 flex flex-col items-start gap-1.5 transition-all shadow-sm hover:scale-[1.02]"
          >
            <div className="flex items-center justify-between w-full">
              <div className="w-7 h-7 rounded-lg bg-amber-600 flex items-center justify-center text-white shadow-md shadow-amber-950/60">
                <Terminal className="w-4 h-4" />
              </div>
              <Plus className="w-4 h-4 text-amber-400 opacity-60 group-hover:opacity-100 transition-opacity" />
            </div>
            <span className="font-bold text-xs text-white">Compilador C++</span>
            <span className="text-[10px] text-amber-400/80 font-mono">
              CPU-Bound (Pri 4)
            </span>
          </button>

          {/* Chrome Tab */}
          <button
            onClick={() => onLaunchApp('chrome')}
            className="group p-2.5 rounded-xl border border-sky-800/60 bg-sky-950/30 hover:bg-sky-900/40 text-sky-300 flex flex-col items-start gap-1.5 transition-all shadow-sm hover:scale-[1.02]"
          >
            <div className="flex items-center justify-between w-full">
              <div className="w-7 h-7 rounded-lg bg-sky-500 flex items-center justify-center text-white shadow-md shadow-sky-950/60">
                <Globe className="w-4 h-4" />
              </div>
              <Plus className="w-4 h-4 text-sky-400 opacity-60 group-hover:opacity-100 transition-opacity" />
            </div>
            <span className="font-bold text-xs text-white">Pestaña Chrome</span>
            <span className="text-[10px] text-sky-400/80 font-mono">
              CPU + I/O Red (Pri 3)
            </span>
          </button>

          {/* Text Editor */}
          <button
            onClick={() => onLaunchApp('editor')}
            className="group p-2.5 rounded-xl border border-purple-800/60 bg-purple-950/30 hover:bg-purple-900/40 text-purple-300 flex flex-col items-start gap-1.5 transition-all shadow-sm hover:scale-[1.02]"
          >
            <div className="flex items-center justify-between w-full">
              <div className="w-7 h-7 rounded-lg bg-purple-600 flex items-center justify-center text-white shadow-md shadow-purple-950/60">
                <FileCode2 className="w-4 h-4" />
              </div>
              <Plus className="w-4 h-4 text-purple-400 opacity-60 group-hover:opacity-100 transition-opacity" />
            </div>
            <span className="font-bold text-xs text-white">Editor de Código</span>
            <span className="text-[10px] text-purple-400/80 font-mono">
              Interactiva (Pri 2)
            </span>
          </button>
        </div>
      </div>

      {/* Active User Apps Grid */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyan-400" />
            <h3 className="text-xs font-bold font-mono tracking-wider text-slate-200 uppercase">
              Aplicaciones del Usuario en Ejecución ({activeProcesses.length})
            </h3>
          </div>
          {activeProcesses.length > 0 && (
            <span className="text-[11px] text-slate-400 font-mono">
              Observa las reacciones en tiempo real
            </span>
          )}
        </div>

        {activeProcesses.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {activeProcesses.map((proc) => {
              switch (proc.appType) {
                case 'spotify':
                  return <AppCardSpotify key={proc.pid} process={proc} />;
                case 'compiler':
                  return <AppCardCompiler key={proc.pid} process={proc} />;
                case 'chrome':
                  return <AppCardChrome key={proc.pid} process={proc} />;
                case 'editor':
                  return <AppCardEditor key={proc.pid} process={proc} />;
                default:
                  return null;
              }
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 p-8 flex flex-col items-center justify-center text-center">
            <Monitor className="w-10 h-10 text-slate-600 mb-2.5" />
            <p className="font-medium text-slate-300 text-sm">
              No hay aplicaciones abiertas en el escritorio
            </p>
            <p className="text-xs text-slate-500 max-w-sm mt-1">
              Usa los botones superiores para abrir aplicaciones, o presiona{' '}
              <strong className="text-cyan-400 font-mono">"1. Fallo en FCFS"</strong> para
              observar inmediatamente la inanición de audio en Spotify.
            </p>
          </div>
        )}
      </div>

      {/* Recently Finished Batch Tasks */}
      {finishedProcesses.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-3 flex flex-col gap-2">
          <span className="text-[11px] font-mono text-slate-400 uppercase">
            Tareas Finalizadas recientemente ({finishedProcesses.length})
          </span>
          <div className="flex flex-wrap gap-2">
            {finishedProcesses.map((p) => (
              <span
                key={p.pid}
                className="text-xs font-mono px-2 py-1 rounded bg-slate-800 border border-slate-700 text-slate-300 flex items-center gap-1.5"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                PID {p.pid} ({p.appName}) &bull; Tr: {p.turnaroundTime}t
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
