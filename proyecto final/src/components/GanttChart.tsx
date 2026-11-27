import React from 'react';
import { BarChart3 } from 'lucide-react';
import { GanttEntry } from '../engine/types';

interface GanttChartProps {
  history: GanttEntry[];
}

export const GanttChart: React.FC<GanttChartProps> = ({ history }) => {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 backdrop-blur-sm shadow-xl">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-cyan-950 border border-cyan-700/50 flex items-center justify-center text-cyan-400">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold font-mono tracking-wider text-slate-200">
              DIAGRAMA DE GANTT EN VIVO (ÚLTIMOS 40 TICKS)
            </h3>
            <p className="text-[11px] text-slate-400">
              Visualización temporal de asignación de CPU y cambios de contexto
            </p>
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400 flex-wrap">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
            <span>Spotify</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
            <span>Compilador</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-sky-400" />
            <span>Chrome</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-purple-500" />
            <span>Editor</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-slate-700" />
            <span>Idle</span>
          </div>
        </div>
      </div>

      {/* Gantt Timeline Bar */}
      <div className="rounded-lg bg-slate-950 border border-slate-800 p-2 overflow-x-auto">
        {history.length > 0 ? (
          <div className="flex items-center gap-0.5 min-w-[600px] h-10">
            {history.map((entry, idx) => (
              <div
                key={`${entry.tick}-${idx}`}
                className="flex-1 h-full rounded-sm flex flex-col items-center justify-center relative group cursor-pointer transition-transform hover:scale-110 hover:z-20 border border-slate-900/60"
                style={{
                  backgroundColor: entry.color,
                }}
              >
                {/* Process PID label inside bar */}
                <span className="font-mono text-[9px] font-bold text-slate-950 select-none">
                  {entry.pid ? `P${entry.pid}` : 'IDL'}
                </span>

                {/* Context Switch divider badge if flagged */}
                {entry.isContextSwitch && (
                  <span className="absolute -top-1.5 w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                )}

                {/* Tooltip on hover */}
                <div className="absolute bottom-full mb-1.5 hidden group-hover:flex flex-col items-center pointer-events-none z-30">
                  <div className="rounded bg-slate-900 border border-slate-700 px-2 py-1 text-[10px] font-mono text-white whitespace-nowrap shadow-lg">
                    <p className="font-bold text-cyan-300">Tick {entry.tick}</p>
                    <p>
                      {entry.appName} {entry.pid && `(PID ${entry.pid})`}
                    </p>
                    {entry.isContextSwitch && (
                      <p className="text-amber-400">⚡ Cambio de Contexto</p>
                    )}
                  </div>
                  <div className="w-1.5 h-1.5 bg-slate-900 border-r border-b border-slate-700 rotate-45 -mt-1" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="h-10 flex items-center justify-center text-slate-600 text-xs font-mono">
            Inicia la simulación para registrar el uso de la CPU en el Diagrama de Gantt
          </div>
        )}

        {/* Axis Ticks Labels */}
        {history.length > 0 && (
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 mt-1 px-1">
            <span>Tick {history[0]?.tick}</span>
            <span className="text-slate-600">&larr; Tiempo de ejecución &rarr;</span>
            <span>Tick {history[history.length - 1]?.tick}</span>
          </div>
        )}
      </div>
    </div>
  );
};
