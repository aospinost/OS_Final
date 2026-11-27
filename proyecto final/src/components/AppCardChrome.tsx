import React from 'react';
import { Globe, Wifi, RotateCw, AlertCircle, CheckCircle2 } from 'lucide-react';
import { PCB } from '../engine/types';

interface AppCardChromeProps {
  process: PCB;
}

export const AppCardChrome: React.FC<AppCardChromeProps> = ({ process }) => {
  const isRunning = process.state === 'RUNNING';
  const isWaitingIO = process.state === 'WAITING_IO';
  const isTerminated = process.state === 'TERMINATED';
  const isFrozen = process.chromeStatus === 'frozen';

  return (
    <div
      className={`rounded-xl border p-4 transition-all duration-300 shadow-lg ${
        isFrozen
          ? 'bg-cyan-950/30 border-cyan-500/80 ring-1 ring-cyan-400/40'
          : isWaitingIO
          ? 'bg-blue-950/25 border-blue-600/60 ring-1 ring-blue-500/40'
          : isRunning
          ? 'bg-sky-950/25 border-sky-500/60 ring-1 ring-sky-500/40'
          : 'bg-slate-900/80 border-slate-800'
      }`}
    >
      {/* Header bar */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold text-white transition-colors ${
              isWaitingIO
                ? 'bg-blue-600'
                : isRunning
                ? 'bg-sky-500 shadow-md shadow-sky-900/60 animate-pulse'
                : 'bg-sky-700'
            }`}
          >
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-sm text-white tracking-wide">
                {process.appName}
              </h3>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-950 border border-sky-700/50 text-sky-300">
                PID {process.pid}
              </span>
            </div>
            <p className="text-xs text-slate-400 font-mono truncate max-w-[200px]">
              {process.chromeUrl}
            </p>
          </div>
        </div>

        {/* Priority & State */}
        <div className="flex items-center gap-1.5 font-mono text-[11px]">
          <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300">
            Pri: 3 (Normal)
          </span>
          <span
            className={`px-2 py-0.5 rounded-full border ${
              isWaitingIO
                ? 'bg-blue-950 border-blue-500 text-blue-300 font-bold'
                : isRunning
                ? 'bg-sky-950 border-sky-500 text-sky-300 font-bold animate-pulse'
                : isTerminated
                ? 'bg-slate-800 border-slate-700 text-slate-400'
                : 'bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            {process.state}
          </span>
        </div>
      </div>

      {/* Browser address bar mockup & status */}
      <div className="my-3 rounded-lg bg-slate-950/80 border border-slate-800/80 p-2.5 flex flex-col gap-2">
        <div className="flex items-center gap-2 bg-slate-900 px-2.5 py-1.5 rounded border border-slate-800 text-xs font-mono text-slate-300">
          <Globe className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span className="truncate flex-1">{process.chromeUrl}</span>
          {isWaitingIO ? (
            <RotateCw className="w-3.5 h-3.5 text-blue-400 animate-spin shrink-0" />
          ) : isRunning ? (
            <span className="w-2 h-2 rounded-full bg-sky-400 animate-ping" />
          ) : (
            <span className="w-2 h-2 rounded-full bg-slate-500" />
          )}
        </div>

        {/* Activity Details */}
        <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
          <span>
            {isWaitingIO
              ? 'Esperando I/O de red...'
              : isRunning
              ? 'Renderizando DOM / JS...'
              : 'Pestaña en segundo plano'}
          </span>
          {isWaitingIO && (
            <span className="text-blue-400 font-bold">
              I/O rest: {process.ioRemaining} ticks
            </span>
          )}
        </div>
      </div>

      {/* Status banner */}
      {isWaitingIO ? (
        <div className="rounded-lg bg-blue-950/40 border border-blue-800/40 p-2 flex items-center justify-between text-xs text-blue-300">
          <div className="flex items-center gap-2">
            <Wifi className="w-4 h-4 text-blue-400 shrink-0 animate-pulse" />
            <span>Bloqueado en I/O (no consume CPU)</span>
          </div>
          <span className="font-mono text-[11px] text-blue-300/80">Cola I/O</span>
        </div>
      ) : isFrozen ? (
        <div className="rounded-lg bg-rose-950/40 border border-rose-800/40 p-2 flex items-center gap-2 text-xs text-rose-300">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>Lag en UI: Esperando turno de CPU en cola de listos.</span>
        </div>
      ) : isRunning ? (
        <div className="rounded-lg bg-sky-950/40 border border-sky-800/40 p-2 flex items-center justify-between text-xs text-sky-300">
          <div className="flex items-center gap-1.5">
            <RotateCw className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
            <span>Ejecutando en CPU...</span>
          </div>
          <span className="font-mono text-[11px] text-sky-400/80">
            Ráfaga rest: {process.burstRemaining} ticks
          </span>
        </div>
      ) : (
        <div className="rounded-lg bg-slate-800/50 border border-slate-700/50 p-2 flex items-center justify-between text-xs text-slate-400">
          <span>En cola de listos</span>
          <span className="font-mono text-[11px]">Espera: {process.waitTime} ticks</span>
        </div>
      )}
    </div>
  );
};
