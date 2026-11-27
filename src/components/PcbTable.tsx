import React from 'react';
import { Table, Activity, Clock, Zap, CheckCircle2 } from 'lucide-react';
import { KernelMetrics, PCB } from '../engine/types';

interface PcbTableProps {
  processes: PCB[];
  metrics: KernelMetrics;
}

export const PcbTable: React.FC<PcbTableProps> = ({ processes, metrics }) => {
  const getStateBadge = (state: PCB['state']) => {
    switch (state) {
      case 'RUNNING':
        return (
          <span className="px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-700/60 font-bold text-[10px] animate-pulse">
            RUNNING
          </span>
        );
      case 'READY':
        return (
          <span className="px-2 py-0.5 rounded-full bg-amber-950 text-amber-300 border border-amber-700/60 font-semibold text-[10px]">
            READY
          </span>
        );
      case 'WAITING_IO':
        return (
          <span className="px-2 py-0.5 rounded-full bg-blue-950 text-blue-300 border border-blue-700/60 font-semibold text-[10px]">
            WAITING_IO
          </span>
        );
      case 'TERMINATED':
        return (
          <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700 font-normal text-[10px]">
            TERMINATED
          </span>
        );
    }
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 backdrop-blur-sm shadow-xl flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-cyan-950 border border-cyan-700/50 flex items-center justify-center text-cyan-400">
            <Table className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold font-mono tracking-wider text-slate-200">
              TABLA DE BLOQUES DE CONTROL DE PROCESOS (PCB)
            </h3>
            <p className="text-[11px] text-slate-400">
              Estructuras de datos del Kernel y métricas individuales
            </p>
          </div>
        </div>

        <span className="text-[11px] font-mono text-slate-400">
          Total: <strong className="text-white">{processes.length}</strong> procesos registrados
        </span>
      </div>

      {/* PCB Table */}
      <div className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/70">
        <table className="w-full text-left font-mono text-xs">
          <thead className="bg-slate-900/80 text-slate-400 border-b border-slate-800 uppercase text-[10px]">
            <tr>
              <th className="py-2.5 px-3">PID</th>
              <th className="py-2.5 px-3">Aplicación</th>
              <th className="py-2.5 px-3">Estado</th>
              <th className="py-2.5 px-3 text-center">Pri</th>
              <th className="py-2.5 px-3 text-right">Ráfaga Rest.</th>
              <th className="py-2.5 px-3 text-right">T. Espera (W)</th>
              <th className="py-2.5 px-3 text-right">T. Respuesta (R)</th>
              <th className="py-2.5 px-3 text-right">T. Retorno (Tr)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 text-slate-300">
            {processes.length > 0 ? (
              processes.map((proc) => (
                <tr
                  key={proc.pid}
                  className={`hover:bg-slate-900/50 transition-colors ${
                    proc.state === 'RUNNING'
                      ? 'bg-cyan-950/20'
                      : proc.audioBufferUnderrun
                      ? 'bg-rose-950/20'
                      : ''
                  }`}
                >
                  <td className="py-2 px-3 font-bold text-white flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: proc.color }}
                    />
                    {proc.pid}
                  </td>
                  <td className="py-2 px-3 font-medium text-slate-200">
                    {proc.appName}
                  </td>
                  <td className="py-2 px-3">{getStateBadge(proc.state)}</td>
                  <td className="py-2 px-3 text-center text-indigo-300">
                    {proc.priority}
                  </td>
                  <td className="py-2 px-3 text-right text-slate-200">
                    <span className="font-bold">{proc.burstRemaining}</span> / {proc.totalBurst}t
                  </td>
                  <td className="py-2 px-3 text-right text-amber-300 font-semibold">
                    {proc.waitTime}t
                  </td>
                  <td className="py-2 px-3 text-right text-cyan-300">
                    {proc.responseTime !== null ? `${proc.responseTime}t` : '-'}
                  </td>
                  <td className="py-2 px-3 text-right text-emerald-400">
                    {proc.turnaroundTime !== null ? `${proc.turnaroundTime}t` : '-'}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={8} className="py-6 text-center text-slate-500 text-xs">
                  No hay procesos instanciados en la memoria del Kernel.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Global Average Metrics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
        <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-2.5 flex flex-col">
          <span className="text-[10px] font-mono text-slate-400 uppercase">Espera Promedio</span>
          <span className="text-base font-mono font-bold text-amber-300">
            {metrics.avgWaitTime} <span className="text-xs font-normal text-slate-400">ticks</span>
          </span>
        </div>

        <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-2.5 flex flex-col">
          <span className="text-[10px] font-mono text-slate-400 uppercase">Respuesta Promedio</span>
          <span className="text-base font-mono font-bold text-cyan-300">
            {metrics.avgResponseTime} <span className="text-xs font-normal text-slate-400">ticks</span>
          </span>
        </div>

        <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-2.5 flex flex-col">
          <span className="text-[10px] font-mono text-slate-400 uppercase">Retorno Promedio</span>
          <span className="text-base font-mono font-bold text-emerald-400">
            {metrics.avgTurnaroundTime} <span className="text-xs font-normal text-slate-400">ticks</span>
          </span>
        </div>

        <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-2.5 flex flex-col">
          <span className="text-[10px] font-mono text-slate-400 uppercase">Cambios de Contexto</span>
          <span className="text-base font-mono font-bold text-indigo-400">
            {metrics.contextSwitches} <span className="text-xs font-normal text-slate-400">veces</span>
          </span>
        </div>
      </div>
    </div>
  );
};
