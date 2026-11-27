import React from 'react';
import { Terminal, Cpu, CheckCircle2, Zap } from 'lucide-react';
import { PCB } from '../engine/types';

interface AppCardCompilerProps {
  process: PCB;
}

export const AppCardCompiler: React.FC<AppCardCompilerProps> = ({ process }) => {
  const isRunning = process.state === 'RUNNING';
  const isTerminated = process.state === 'TERMINATED';

  return (
    <div
      className={`rounded-xl border p-4 transition-all duration-300 shadow-lg ${
        isTerminated
          ? 'bg-slate-900/40 border-slate-800 opacity-70'
          : isRunning
          ? 'bg-amber-950/25 border-amber-500/60 shadow-amber-950/40 ring-1 ring-amber-500/40'
          : 'bg-slate-900/80 border-slate-800'
      }`}
    >
      {/* Header bar */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold text-white transition-colors ${
              isTerminated
                ? 'bg-slate-700'
                : isRunning
                ? 'bg-amber-600 shadow-md shadow-amber-900/60 animate-pulse'
                : 'bg-amber-700/80'
            }`}
          >
            <Terminal className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-sm text-white tracking-wide">
                {process.appName}
              </h3>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-950 border border-amber-700/50 text-amber-300">
                PID {process.pid}
              </span>
            </div>
            <p className="text-xs text-slate-400 font-mono">
              Compilación C++ (CPU-Bound intensivo)
            </p>
          </div>
        </div>

        {/* Priority & State */}
        <div className="flex items-center gap-1.5 font-mono text-[11px]">
          <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-400">
            Pri: 4 (Batch)
          </span>
          <span
            className={`px-2 py-0.5 rounded-full border ${
              isTerminated
                ? 'bg-emerald-950 border-emerald-600 text-emerald-400'
                : isRunning
                ? 'bg-amber-950 border-amber-500 text-amber-300 font-bold'
                : 'bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            {process.state}
          </span>
        </div>
      </div>

      {/* Progress & Current File */}
      <div className="my-3 rounded-lg bg-slate-950/80 border border-slate-800/80 p-3 flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs font-mono">
          <div className="flex items-center gap-1.5 text-slate-300">
            <Cpu className={`w-4 h-4 ${isRunning ? 'text-amber-400 animate-spin' : 'text-slate-500'}`} />
            <span>Compilando: <span className="text-amber-300">{process.currentFile || 'main.cpp'}</span></span>
          </div>
          <span className="font-bold text-amber-400">{process.compilerProgress}%</span>
        </div>

        {/* Progress bar */}
        <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              isTerminated ? 'bg-emerald-500' : 'bg-gradient-to-r from-amber-500 to-orange-400'
            }`}
            style={{ width: `${process.compilerProgress}%` }}
          />
        </div>

        {/* Ticks and Files */}
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mt-0.5">
          <span>
            Archivos: {process.filesCompiled} / {process.totalFiles}
          </span>
          <span>
            Ráfaga restante: <strong className="text-slate-200">{process.burstRemaining} ticks</strong>
          </span>
        </div>
      </div>

      {/* Context info */}
      {isTerminated ? (
        <div className="rounded-lg bg-emerald-950/40 border border-emerald-800/40 p-2 flex items-center gap-2 text-xs text-emerald-300">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Compilación terminada en Tick {process.completedTick} (Turnaround: {process.turnaroundTime} ticks)</span>
        </div>
      ) : isRunning ? (
        <div className="rounded-lg bg-amber-950/40 border border-amber-800/40 p-2 flex items-center justify-between text-xs text-amber-300">
          <div className="flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-amber-400 shrink-0 animate-pulse" />
            <span>Monopolizando núcleos CPU...</span>
          </div>
          <span className="font-mono text-[11px] text-amber-400/80">
            Ejecutados: {process.executedTicks} ticks
          </span>
        </div>
      ) : (
        <div className="rounded-lg bg-slate-800/50 border border-slate-700/50 p-2 flex items-center justify-between text-xs text-slate-400">
          <span>En espera en Cola de Listos</span>
          <span className="font-mono text-[11px]">Espera: {process.waitTime} ticks</span>
        </div>
      )}
    </div>
  );
};
