import React from 'react';
import { Cpu, Zap, RotateCcw, Clock, Music, Terminal, Globe, FileCode2 } from 'lucide-react';
import { AlgorithmType, CPUState, PCB } from '../engine/types';

interface CpuCoreVisualizerProps {
  cpu: CPUState;
  algorithm: AlgorithmType;
  quantum: number;
}

export const CpuCoreVisualizer: React.FC<CpuCoreVisualizerProps> = ({
  cpu,
  algorithm,
  quantum,
}) => {
  const current = cpu.currentProcess;
  const isContextSwitch = cpu.isContextSwitch;

  const getAppIcon = (proc: PCB) => {
    switch (proc.appType) {
      case 'spotify':
        return <Music className="w-5 h-5 text-emerald-400" />;
      case 'compiler':
        return <Terminal className="w-5 h-5 text-amber-400" />;
      case 'chrome':
        return <Globe className="w-5 h-5 text-sky-400" />;
      case 'editor':
        return <FileCode2 className="w-5 h-5 text-purple-400" />;
    }
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 relative overflow-hidden backdrop-blur-sm shadow-xl">
      {/* Context Switch banner highlight */}
      {isContextSwitch && (
        <div className="absolute top-0 inset-x-0 bg-gradient-to-r from-amber-500/30 via-rose-500/30 to-purple-500/30 text-amber-300 text-[10px] font-mono font-bold py-0.5 px-3 flex items-center justify-center gap-1.5 border-b border-amber-500/40 animate-pulse z-10">
          <RotateCcw className="w-3 h-3 animate-spin" />
          <span>¡CAMBIO DE CONTEXTO EN EL KERNEL! (Guardando PCB y cargando nuevo proceso)</span>
        </div>
      )}

      {/* Header */}
      <div className={`flex items-center justify-between mb-3 ${isContextSwitch ? 'mt-4' : ''}`}>
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-cyan-950 border border-cyan-700/50 flex items-center justify-center text-cyan-400">
            <Cpu className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold font-mono tracking-wider text-slate-200">
              UNIDAD CENTRAL DE PROCESAMIENTO (CPU 0)
            </h3>
            <p className="text-[11px] text-slate-400">
              {current ? `Ejecutando hilo de usuario` : `Modo ocioso (Sin interrupciones pendientes)`}
            </p>
          </div>
        </div>

        <span
          className={`font-mono text-[11px] px-2.5 py-0.5 rounded-full border ${
            current
              ? 'bg-emerald-950/80 border-emerald-500/80 text-emerald-300 animate-pulse font-bold'
              : 'bg-slate-800 border-slate-700 text-slate-400'
          }`}
        >
          {current ? 'OCUPADA (BUSY)' : 'OCIOSA (IDLE)'}
        </span>
      </div>

      {/* Core Body Container */}
      <div
        className={`rounded-xl border p-4 transition-all duration-300 ${
          current
            ? 'bg-slate-950/90 border-cyan-500/40 shadow-inner ring-1 ring-cyan-500/20'
            : 'bg-slate-950/50 border-slate-800 border-dashed'
        }`}
      >
        {current ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shadow-lg"
                  style={{ backgroundColor: `${current.color}25`, borderColor: current.color, borderWidth: 1 }}
                >
                  {getAppIcon(current)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-sm text-white">{current.appName}</h4>
                    <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                      PID: {current.pid}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 font-mono">
                    Prioridad: {current.priority} &bull; Ticks ejecutados: {current.executedTicks}
                  </p>
                </div>
              </div>

              <div className="text-right font-mono">
                <span className="text-xs text-slate-400">Ráfaga restante:</span>
                <p className="text-base font-bold text-cyan-400">{current.burstRemaining} ticks</p>
              </div>
            </div>

            {/* Quantum usage progress bar (for Round Robin) */}
            {algorithm === 'ROUND_ROBIN' && (
              <div className="rounded-lg bg-slate-900 border border-slate-800 p-2.5 flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-indigo-400" />
                    Consumo de Quantum (RR):
                  </span>
                  <span className="text-indigo-300 font-bold">
                    {cpu.quantumUsed} / {quantum} ticks
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-300"
                    style={{
                      width: `${Math.min(100, (cpu.quantumUsed / quantum) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="py-6 flex flex-col items-center justify-center text-center text-slate-500">
            <Cpu className="w-8 h-8 mb-2 opacity-40 text-slate-400" />
            <p className="font-mono text-xs text-slate-400">CPU EN ESPERA DE PROCESOS</p>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Haz clic en cualquier botón de la izquierda para lanzar aplicaciones
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
