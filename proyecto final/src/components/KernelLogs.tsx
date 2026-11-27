import React, { useState } from 'react';
import { Terminal, ChevronDown, ChevronUp, AlertTriangle, RotateCcw, CheckCircle2, Info } from 'lucide-react';
import { KernelLogEntry } from '../engine/types';

interface KernelLogsProps {
  logs: KernelLogEntry[];
}

export const KernelLogs: React.FC<KernelLogsProps> = ({ logs }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const getLogIcon = (type: KernelLogEntry['type']) => {
    switch (type) {
      case 'underrun':
        return <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />;
      case 'context_switch':
        return <RotateCcw className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
      case 'completed':
        return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
      case 'io':
        return <Terminal className="w-3.5 h-3.5 text-blue-400 shrink-0" />;
      default:
        return <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
    }
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 backdrop-blur-sm shadow-xl overflow-hidden">
      {/* Accordion Header */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-800/40 transition-colors"
      >
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-slate-800 flex items-center justify-center text-slate-400">
            <Terminal className="w-3.5 h-3.5" />
          </div>
          <span className="text-xs font-bold font-mono text-slate-200">
            REGISTRO DE EVENTOS DEL KERNEL (SYSLOG)
          </span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-400">
            {logs.length} eventos
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
          <span>{isExpanded ? 'Ocultar' : 'Ver registro'}</span>
          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {/* Log entries */}
      {isExpanded && (
        <div className="border-t border-slate-800 bg-slate-950 p-3 max-h-56 overflow-y-auto font-mono text-xs space-y-1.5 divide-y divide-slate-900">
          {logs.map((log) => (
            <div
              key={log.id}
              className={`pt-1.5 flex items-start gap-2 ${
                log.type === 'underrun'
                  ? 'text-rose-300'
                  : log.type === 'context_switch'
                  ? 'text-amber-300'
                  : log.type === 'completed'
                  ? 'text-emerald-300'
                  : 'text-slate-300'
              }`}
            >
              <div className="mt-0.5">{getLogIcon(log.type)}</div>
              <span className="text-slate-500 font-bold shrink-0">[T:{log.tick}]</span>
              <span className="leading-snug">{log.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
