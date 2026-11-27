/**
 * The narrator: a character with a speech bubble that explains the current
 * moment in plain language, and underneath "the story so far", a log of every
 * earlier moment that can be clicked to jump back there.
 * Shared by the Scheduling Lab and the three Memory Lab tabs.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { Panel } from './Panel';
import { Person } from './scheduling/Person';

export interface NarratorEntry {
  /** Tick or step this entry belongs to. */
  at: number;
  heading: string;
  lines: string[];
}

interface NarratorProps {
  /** What is said right now. */
  current: NarratorEntry;
  /** Earlier entries (and the current one), oldest first. */
  history: NarratorEntry[];
  onSelect: (at: number) => void;
  /** Who is speaking: the barista, or a guide in a blue shirt. */
  speaker?: 'barista' | 'guide';
  aside?: ReactNode;
  className?: string;
}

const isBad = (line: string) => /^(Trap|Segmentation fault)!|fails|cannot (park|be hung)|does not fit/.test(line);

export function Narrator({ current, history, onSelect, speaker = 'guide', aside, className = '' }: NarratorProps) {
  const logRef = useRef<HTMLOListElement>(null);
  const bad = current.lines.some(isBad);

  useEffect(() => {
    // Keep the current entry in view inside the log, without scrolling the page.
    const log = logRef.current;
    const item = log?.querySelector<HTMLElement>('[aria-current="true"]');
    if (log && item) log.scrollTop = item.offsetTop - log.offsetTop - log.clientHeight / 2 + item.clientHeight / 2;
  }, [current.at, history.length]);

  return (
    <Panel title="Narrator: what is happening, and why" aside={aside} className={className}>
      <div className="flex items-start gap-2">
        <div className="flex shrink-0 flex-col items-center pt-1">
          <Person color={speaker === 'barista' ? '#5d8fd6' : '#3b6fc2'} barista={speaker === 'barista'} height={70} />
        </div>
        <div
          aria-live="polite"
          className={`relative flex-1 border-2 px-3 py-2 text-sm leading-relaxed text-slate-900 shadow-sm ${
            bad ? 'border-[#cc0000] bg-[#fff0f0]' : 'border-[#7f9db9] bg-white'
          }`}
        >
          {/* Speech-bubble tail pointing at the speaker. */}
          <span
            aria-hidden="true"
            className={`absolute top-5 -left-[11px] h-0 w-0 border-y-[8px] border-r-[10px] border-y-transparent ${
              bad ? 'border-r-[#cc0000]' : 'border-r-[#7f9db9]'
            }`}
          />
          <p className={`mb-1 font-[family-name:var(--font-display)] font-bold ${bad ? 'text-[#a00000]' : 'text-[#123672]'}`}>
            {current.heading}
          </p>
          {current.lines.map((line, i) => (
            <p key={`${current.at}-${i}`} className="mb-1 last:mb-0">
              {line}
            </p>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-0.5">
        <h3 className="text-xs font-bold text-slate-700">The story so far (click a line to go back there)</h3>
        <ol ref={logRef} className="max-h-40 overflow-y-auto border border-[#7f9db9] bg-white text-xs">
          {history.map((e) => {
            const here = e.at === current.at;
            return (
              <li key={e.at} aria-current={here ? 'true' : undefined} className="border-b border-dotted border-slate-300 last:border-b-0">
                <button
                  type="button"
                  onClick={() => onSelect(e.at)}
                  className={`block w-full px-2 py-1 text-left hover:bg-[#eef4fc] focus-visible:outline-1 focus-visible:outline-[#1f56ac] ${
                    here ? 'bg-[#ffffcc]' : ''
                  }`}
                >
                  <strong className={e.lines.some(isBad) ? 'text-[#a00000]' : 'text-[#123672]'}>{e.heading}:</strong>{' '}
                  <span className="text-slate-800">{e.lines.join(' ')}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </Panel>
  );
}
