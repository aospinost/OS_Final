import React from 'react';
import { ListOrdered, ArrowRight, Clock, AlertTriangle, Wifi, Music, Terminal, Globe, FileCode2 } from 'lucide-react';
import { AlgorithmType, PCB } from '../engine/types';

interface ReadyQueueVisualizerProps {
  readyQueue: PCB[];
  waitingQueue: PCB[];
  algorithm: AlgorithmType;
}

export const ReadyQueueVisualizer: React.FC<ReadyQueueVisualizerProps> = ({
  readyQueue,
  waitingQueue,
  algorithm,
}) => {
  const getAppIcon = (proc: PCB) => {
    switch (proc.appType) {
      case 'spotify':
        return <Music className="w-3.5 h-3.5 text-emerald-400" />;
      case 'compiler':
        return <Terminal className="w-3.5 h-3.5 text-amber-400" />;
      case 'chrome':
        return <Globe className="w-3.5 h-3.5 text-sky-400" />;
      case 'editor':
        return <FileCode2 className="w-3.5 h-3.5 text-purple-400" />;
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Ready Queue Container */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 backdrop-blur-sm shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-indigo-950 border border-indigo-700/50 flex items-center justify-center text-indigo-400">
              <ListOrdered className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold font-mono tracking-wider text-slate-200">
                COLA DE LISTOS (READY QUEUE)
              </h3>
              <p className="text-[11px] text-slate-400">
                {algorithm === 'PRIORITY_PREEMPTIVE'
                  ? 'Ordenada por Prioridad (1 > 2 > 3 > 4)'
                  : 'Ordenada por Llegada (FIFO)'}
              </p>
            </div>
          </div>

          <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300">
            {readyQueue.length} {readyQueue.length === 1 ? 'proceso' : 'procesos'}
          </span>
        </div>

        {/* Horizontal queue strip */}
        {readyQueue.length > 0 ? (
          <div className="flex items-center gap-2 overflow-x-auto pb-2 pt-1">
            {readyQueue.map((proc, index) => {
              const isSpotifyStarving =
                proc.appType === 'spotify' && proc.consecutiveStarveTicks >= 3;

              return (
                <div key={proc.pid} className="flex items-center shrink-0">
                  <div
                    className={`rounded-xl border p-2.5 min-w-[170px] flex flex-col gap-1.5 transition-all ${
                      isSpotifyStarving
                        ? 'bg-rose-950/40 border-rose-600/80 shadow-rose-950/40 ring-1 ring-rose-500/50'
                        : index === 0
                        ? 'bg-slate-900 border-indigo-500/70 shadow-md ring-1 ring-indigo-500/30'
                        : 'bg-slate-950/80 border-slate-800'
                    }`}
                  >
                    {/* Position & PID */}
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span
                        className={`font-bold px-1.5 py-0.5 rounded ${
                          index === 0
                            ? 'bg-indigo-950 text-indigo-300 border border-indigo-700/50'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        #{index + 1} {index === 0 && 'Siguiente'}
                      </span>
                      <span className="text-slate-400">PID {proc.pid}</span>
                    </div>

                    {/* App icon & name */}
                    <div className="flex items-center gap-1.5">
                      <div
                        className="w-5 h-5 rounded flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${proc.color}25` }}
                      >
                        {getAppIcon(proc)}
                      </div>
                      <span className="text-xs font-semibold text-white truncate">
                        {proc.appName}
                      </span>
                    </div>

                    {/* Badges: Priority & Wait Time */}
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 pt-1 border-t border-slate-800/80">
                      <span className="text-indigo-300">Pri: {proc.priority}</span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-500" />
                        {proc.waitTime}t
                      </span>
                    </div>

                    {/* Starvation alert indicator */}
                    {isSpotifyStarving && (
                      <div className="text-[10px] text-rose-300 font-mono flex items-center gap-1 bg-rose-950/80 rounded px-1.5 py-0.5 border border-rose-700/50">
                        <AlertTriangle className="w-3 h-3 text-rose-400 shrink-0" />
                        <span>¡{proc.consecutiveStarveTicks}t sin CPU!</span>
                      </div>
                    )}
                  </div>

                  {index < readyQueue.length - 1 && (
                    <ArrowRight className="w-4 h-4 text-slate-600 shrink-0 mx-1" />
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-4 text-center rounded-lg bg-slate-950/40 border border-slate-800/60 text-slate-500 text-xs font-mono">
            Cola de listos vacía
          </div>
        )}
      </div>

      {/* Waiting / I/O Queue (Only rendered or highlighted when Chrome or other process is in I/O) */}
      {waitingQueue.length > 0 && (
        <div className="rounded-xl border border-blue-900/60 bg-blue-950/20 p-3.5 backdrop-blur-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Wifi className="w-4 h-4 text-blue-400 animate-pulse" />
              <h4 className="text-xs font-bold font-mono text-blue-300">
                COLA DE BLOQUEADOS / I/O (WAITING QUEUE)
              </h4>
            </div>
            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-blue-950 border border-blue-800 text-blue-300">
              {waitingQueue.length} bloqueado(s)
            </span>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto">
            {waitingQueue.map((proc) => (
              <div
                key={proc.pid}
                className="rounded-lg bg-slate-900 border border-blue-800/50 p-2 min-w-[160px] flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2">
                  {getAppIcon(proc)}
                  <div>
                    <p className="font-semibold text-slate-200 text-xs">{proc.appName}</p>
                    <p className="text-[10px] font-mono text-blue-400">PID {proc.pid}</p>
                  </div>
                </div>
                <div className="text-right font-mono text-[10px] text-blue-300">
                  <span>I/O rest:</span>
                  <p className="font-bold">{proc.ioRemaining} ticks</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
