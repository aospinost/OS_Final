/**
 * Narrator for the Memory Lab: plain-English explanation of the current step
 * plus a clickable log of every step so far. Same look as the scheduling narrator.
 */
import { ChevronDown, ChevronUp, MessageSquareText } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Panel } from '../Panel';

export interface NarratorEntry {
  index: number;
  label: string;
  lines: string[];
}

interface MemoryNarratorProps {
  /** One entry per step, in order (all of them; only those up to `current` are shown). */
  entries: NarratorEntry[];
  current: number;
  onSelect: (index: number) => void;
  /** Extra controls in the header (e.g. which strategy to narrate). */
  aside?: ReactNode;
}

export function MemoryNarrator({ entries, current, onSelect, aside }: MemoryNarratorProps) {
  const [showLog, setShowLog] = useState(false);
  const logRef = useRef<HTMLOListElement>(null);
  const entry = entries[current];

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [current, showLog]);

  const history = entries.slice(0, current + 1);

  return (
    <Panel
      title={<span>Narrator · step {current}: what happened, and why</span>}
      icon={<MessageSquareText size={16} />}
      aside={aside}
      className="h-full"
    >
      <ul aria-live="polite" className="flex flex-col gap-1.5">
        {entry?.lines.map((line, i) => (
          <li
            key={`${current}-${i}`}
            className={`rounded-lg border-l-4 px-3 py-1.5 text-sm text-slate-800 ${
              /^(Trap|Segmentation fault)!|fails/.test(line) ? 'border-rose-500 bg-rose-50' : 'border-indigo-500 bg-indigo-50'
            }`}
          >
            {line}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => setShowLog((s) => !s)}
        aria-expanded={showLog}
        className="flex w-fit items-center gap-1 rounded text-xs font-semibold text-indigo-700 hover:underline focus-visible:outline-2 focus-visible:outline-indigo-600"
      >
        {showLog ? <ChevronUp aria-hidden="true" size={14} /> : <ChevronDown aria-hidden="true" size={14} />}
        {showLog ? 'Hide' : 'Show'} full log ({history.length} steps)
      </button>
      {showLog && (
        <ol ref={logRef} className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs">
          {history.map((e) => (
            <li key={e.index} className="flex gap-2 py-0.5">
              <button
                type="button"
                onClick={() => onSelect(e.index)}
                className={`h-fit shrink-0 rounded px-1 font-mono font-bold hover:bg-indigo-100 ${
                  e.index === current ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'text-indigo-700'
                }`}
                title={`Go to step ${e.index}`}
              >
                #{e.index}
              </button>
              <span className="text-slate-700">
                <strong>{e.label}.</strong> {e.lines.join(' ')}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
