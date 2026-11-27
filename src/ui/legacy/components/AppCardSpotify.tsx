import React from 'react';
import { Music, Volume2, AlertTriangle, CheckCircle2, Flame } from 'lucide-react';
import { PCB } from '../engine/types';

interface AppCardSpotifyProps {
  process: PCB;
  onKill?: (pid: number) => void;
}

export const AppCardSpotify: React.FC<AppCardSpotifyProps> = ({ process, onKill }) => {
  const isUnderrun = process.audioBufferUnderrun;
  const isRunning = process.state === 'RUNNING';

  return (
    <div
      className={`relative rounded-xl border p-4 transition-all duration-300 shadow-lg ${
        isUnderrun
          ? 'bg-rose-950/30 border-rose-600/80 shadow-rose-950/50 ring-1 ring-rose-500/50'
          : isRunning
          ? 'bg-emerald-950/25 border-emerald-500/60 shadow-emerald-950/40 ring-1 ring-emerald-500/40'
          : 'bg-slate-900/80 border-slate-800'
      }`}
    >
      {/* Header bar */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold text-white transition-colors ${
              isUnderrun
                ? 'bg-rose-600 shadow-md shadow-rose-900/60 animate-pulse'
                : 'bg-emerald-600 shadow-md shadow-emerald-900/60'
            }`}
          >
            <Music className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-sm text-white tracking-wide">
                {process.appName}
              </h3>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-700/50 text-emerald-300">
                PID {process.pid}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {process.trackTitle} &bull; {process.artist}
            </p>
          </div>
        </div>

        {/* Priority & State */}
        <div className="flex items-center gap-1.5 font-mono text-[11px]">
          <span className="px-2 py-0.5 rounded-full bg-indigo-950 border border-indigo-700/60 text-indigo-300">
            Pri: 1 (Alta)
          </span>
          <span
            className={`px-2 py-0.5 rounded-full border ${
              isRunning
                ? 'bg-emerald-950 border-emerald-500 text-emerald-300 font-bold animate-pulse'
                : 'bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            {process.state}
          </span>
        </div>
      </div>

      {/* Visual Audio Waveform */}
      <div className="my-3 rounded-lg bg-slate-950/80 border border-slate-800/80 p-3 flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5">
            <Volume2 className={`w-4 h-4 ${isUnderrun ? 'text-rose-400' : 'text-emerald-400'}`} />
            <span className="text-slate-300 font-medium">Búfer de Audio Hardware:</span>
          </div>
          <span
            className={`font-mono font-bold ${
              isUnderrun ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {process.audioBufferPercent}%
          </span>
        </div>

        {/* Buffer Gauge Bar */}
        <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              isUnderrun
                ? 'bg-rose-500'
                : process.audioBufferPercent < 40
                ? 'bg-amber-500'
                : 'bg-emerald-400'
            }`}
            style={{ width: `${process.audioBufferPercent}%` }}
          />
        </div>

        {/* Animated Waveform Bars */}
        <div className="h-8 flex items-center justify-center gap-1.5 px-4 bg-slate-900/50 rounded mt-1 overflow-hidden">
          {isUnderrun ? (
            <div className="flex items-center gap-2 text-rose-400 font-mono text-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping" />
              <span>[ GLITCH ] REPRODUCCIÓN INTERRUMPIDA</span>
            </div>
          ) : isRunning ? (
            <>
              <div className="w-1.5 bg-emerald-400 rounded-full animate-wave-1" />
              <div className="w-1.5 bg-emerald-400 rounded-full animate-wave-2" />
              <div className="w-1.5 bg-emerald-400 rounded-full animate-wave-3" />
              <div className="w-1.5 bg-emerald-400 rounded-full animate-wave-4" />
              <div className="w-1.5 bg-emerald-400 rounded-full animate-wave-5" />
              <div className="w-1.5 bg-emerald-400 rounded-full animate-wave-6" />
              <div className="w-1.5 bg-emerald-400 rounded-full animate-wave-2" />
              <div className="w-1.5 bg-emerald-400 rounded-full animate-wave-4" />
            </>
          ) : (
            <div className="flex items-center gap-1">
              {[40, 20, 60, 30, 70, 40, 20].map((h, i) => (
                <div
                  key={i}
                  className="w-1.5 bg-slate-600 rounded-full"
                  style={{ height: `${(h * process.audioBufferPercent) / 100}%` }}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Real-world symptom alert */}
      {isUnderrun ? (
        <div className="rounded-lg bg-rose-950/80 border border-rose-500/60 p-2.5 flex items-start gap-2.5 text-xs text-rose-200">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5 animate-bounce" />
          <div className="leading-tight">
            <p className="font-bold text-rose-300">
              AUDIO BUFFER UNDERRUN ({process.consecutiveStarveTicks} ticks sin CPU)
            </p>
            <p className="text-[11px] text-rose-300/80 mt-0.5">
              El búfer DAC se vació por falta de atención de la CPU. El usuario escucha sonido
              entrecortado y chirridos. ¡Cambia a <strong>Round Robin</strong> o{' '}
              <strong>Prioridad Apropiativa</strong> para rescatarlo!
            </p>
          </div>
        </div>
      ) : (
        <div className="rounded-lg bg-emerald-950/40 border border-emerald-800/40 p-2 flex items-center justify-between text-xs text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Audio fluido en tiempo real</span>
          </div>
          <span className="font-mono text-[11px] text-emerald-400/80">
            Sin CPU: {process.consecutiveStarveTicks} ticks
          </span>
        </div>
      )}
    </div>
  );
};
