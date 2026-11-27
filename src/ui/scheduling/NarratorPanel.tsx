/**
 * Plain-English explanation of the current tick, plus a log of everything so
 * far (adapted from the legacy kernel log).
 */
import { ChevronDown, ChevronUp, MessageSquareText } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { describeEvent, describeTick } from '../../core/narration';
import type { Timeline } from '../../core/scheduling/types';
import { Panel } from '../Panel';

interface NarratorPanelProps {
  timeline: Timeline;
  tick: number;
  onSelectTick: (tick: number) => void;
}

export function NarratorPanel({ timeline, tick, onSelectTick }: NarratorPanelProps) {
  const [showLog, setShowLog] = useState(false);
  const snapshot = timeline.snapshots[tick];
  const lines = describeTick(snapshot);
  const logRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    // Keep the newest entry visible without scrolling the page.
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [tick, showLog]);

  const history = timeline.snapshots.slice(0, tick + 1).filter((s) => s.events.length > 0);

  return (
    <Panel
      title={<span>Narrator · what happens at time {tick}, and why</span>}
      icon={<MessageSquareText size={16} />}
      className="h-full"
    >
      <ul aria-live="polite" className="flex flex-col gap-1.5">
        {lines.map((line, i) => (
          <li key={`${tick}-${i}`} className="rounded-lg border-l-4 border-indigo-500 bg-indigo-50 px-3 py-1.5 text-sm text-slate-800">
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
        {showLog ? 'Hide' : 'Show'} full log ({history.reduce((n, s) => n + s.events.length, 0)} events)
      </button>
      {showLog && (
        <ol ref={logRef} className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs">
          {history.map((s) => (
            <li key={s.tick} className="flex gap-2 py-0.5">
              <button
                type="button"
                onClick={() => onSelectTick(s.tick)}
                className={`h-fit shrink-0 rounded px-1 font-mono font-bold hover:bg-indigo-100 ${
                  s.tick === tick ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'text-indigo-700'
                }`}
                title={`Go to time ${s.tick}`}
              >
                t={s.tick}
              </button>
              <span className="text-slate-700">{s.events.map(describeEvent).join(' ')}</span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
