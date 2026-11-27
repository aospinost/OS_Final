import React from 'react';
import { Cpu, Activity, Clock, Layers } from 'lucide-react';
import { AlgorithmType, KernelMetrics } from '../engine/types';

interface HeaderProps {
  algorithm: AlgorithmType;
  quantum: number;
  tick: number;
  metrics: KernelMetrics;
}

export const Header: React.FC<HeaderProps> = ({
  algorithm,
  quantum,
  tick,
  metrics,
}) => {
  const getAlgoName = (algo: AlgorithmType) => {
    switch (algo) {
      case 'FCFS':
        return 'FCFS (First-Come, First-Served)';
      case 'ROUND_ROBIN':
        return `Round Robin (Quantum = ${quantum} ticks)`;
      case 'PRIORITY_PREEMPTIVE':
        return 'Prioridad Apropiativa (Preemptive Priority)';
    }
  };

  return (
    <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur-md px-6 py-3.5 sticky top-0 z-30 flex flex-wrap items-center justify-between gap-4">
      {/* Brand & Title */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500/20 via-blue-500/10 to-indigo-500/20 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shadow-lg shadow-cyan-950/40">
          <Cpu className="w-5 h-5" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-bold text-white tracking-wide flex items-center gap-2">
              KERNEL<span className="text-cyan-400">OS</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-950/80 border border-cyan-700/50 text-cyan-300 font-normal">
                v1.0-sim
              </span>
            </h1>
            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-950/60 border border-emerald-800/40 px-2 py-0.5 rounded-full font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              SISTEMA ACTIVO
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Simulador Interactivo de Planificación de CPU & Experiencia de Usuario
          </p>
        </div>
      </div>

      {/* Real-time Status Badges */}
      <div className="flex items-center gap-3 font-mono text-xs">
        {/* Tick counter */}
        <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-lg text-slate-300">
          <Clock className="w-4 h-4 text-cyan-400" />
          <span>RELOJ:</span>
          <span className="text-cyan-300 font-bold text-sm tracking-wider">
            Tick {tick}
          </span>
        </div>

        {/* Current Algorithm */}
        <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-lg text-slate-300">
          <Layers className="w-4 h-4 text-indigo-400" />
          <span className="text-slate-400 hidden sm:inline">ALGORITMO:</span>
          <span className="text-indigo-300 font-semibold">{getAlgoName(algorithm)}</span>
        </div>

        {/* CPU Utilization */}
        <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-lg text-slate-300">
          <Activity className="w-4 h-4 text-amber-400" />
          <span className="text-slate-400 hidden sm:inline">USO CPU:</span>
          <span
            className={`font-bold ${
              metrics.cpuUtilization > 85
                ? 'text-rose-400'
                : metrics.cpuUtilization > 40
                ? 'text-amber-300'
                : 'text-emerald-400'
            }`}
          >
            {metrics.cpuUtilization}%
          </span>
        </div>
      </div>
    </header>
  );
};
