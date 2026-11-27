import React from 'react';
import { FileCode2, Keyboard, AlertCircle, CheckCircle2 } from 'lucide-react';
import { PCB } from '../engine/types';

interface AppCardEditorProps {
  process: PCB;
}

export const AppCardEditor: React.FC<AppCardEditorProps> = ({ process }) => {
  const isRunning = process.state === 'RUNNING';
  const isTerminated = process.state === 'TERMINATED';
  const hasLag = process.editorLag;

  return (
    <div
      className={`rounded-xl border p-4 transition-all duration-300 shadow-lg ${
        hasLag
          ? 'bg-purple-950/30 border-purple-500/80 ring-1 ring-purple-400/40'
          : isRunning
          ? 'bg-purple-950/25 border-purple-500/60 ring-1 ring-purple-500/40'
          : 'bg-slate-900/80 border-slate-800'
      }`}
    >
      {/* Header bar */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold text-white transition-colors ${
              isRunning
                ? 'bg-purple-600 shadow-md shadow-purple-900/60 animate-pulse'
                : 'bg-purple-800/80'
            }`}
          >
            <FileCode2 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-sm text-white tracking-wide">
                {process.appName}
              </h3>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-950 border border-purple-700/50 text-purple-300">
                PID {process.pid}
              </span>
            </div>
            <p className="text-xs text-slate-400 font-mono">
              Editor de Código Interactivo
            </p>
          </div>
        </div>

        {/* Priority & State */}
        <div className="flex items-center gap-1.5 font-mono text-[11px]">
          <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300">
            Pri: 2 (Interactiva)
          </span>
          <span
            className={`px-2 py-0.5 rounded-full border ${
              isTerminated
                ? 'bg-slate-800 border-slate-700 text-slate-400'
                : isRunning
                ? 'bg-purple-950 border-purple-500 text-purple-300 font-bold animate-pulse'
                : 'bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            {process.state}
          </span>
        </div>
      </div>

      {/* Editor Mockup */}
      <div className="my-3 rounded-lg bg-slate-950/90 border border-slate-800/80 p-3 font-mono text-xs text-slate-300 flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[11px] text-slate-500 border-b border-slate-800 pb-1.5 mb-1">
          <span>main.rs &mdash; Buffer Activo</span>
          <span>UTF-8</span>
        </div>
        <div className="text-slate-400">
          <span className="text-purple-400">fn</span> <span className="text-cyan-300">handle_interrupt</span>(irq: u32) &#123;
        </div>
        <div className="pl-4 text-slate-300 flex items-center">
          <span>scheduler.dispatch();</span>
          <span className={`inline-block w-1.5 h-3.5 ml-1 bg-purple-400 ${isRunning ? 'animate-ping' : 'opacity-70'}`} />
        </div>
        <div className="text-slate-400">&#125;</div>
      </div>

      {/* Real-world lag symptom */}
      {hasLag ? (
        <div className="rounded-lg bg-purple-950/60 border border-purple-600/70 p-2.5 flex items-start gap-2.5 text-xs text-purple-200">
          <AlertCircle className="w-4 h-4 text-purple-400 shrink-0 mt-0.5 animate-pulse" />
          <div className="leading-tight">
            <p className="font-bold text-purple-300">
              LAG DE ENTRADA ({process.consecutiveStarveTicks} ticks en espera)
            </p>
            <p className="text-[11px] text-purple-300/80 mt-0.5">
              El usuario percibe retraso al teclear porque la CPU está ocupada atendiendo otro proceso sin desalojo.
            </p>
          </div>
        </div>
      ) : isRunning ? (
        <div className="rounded-lg bg-purple-950/40 border border-purple-800/40 p-2 flex items-center justify-between text-xs text-purple-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-purple-400" />
            <span>Respuesta táctil instantánea</span>
          </div>
          <span className="font-mono text-[11px] text-purple-400/80">0ms latencia</span>
        </div>
      ) : (
        <div className="rounded-lg bg-slate-800/50 border border-slate-700/50 p-2 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-slate-500" />
            <span>Esperando ráfaga de CPU</span>
          </div>
          <span className="font-mono text-[11px]">Espera: {process.waitTime} ticks</span>
        </div>
      )}
    </div>
  );
};
