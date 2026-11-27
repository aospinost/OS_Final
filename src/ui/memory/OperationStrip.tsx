/**
 * The memory "timeline": one chip per step, in order. Click a chip to jump
 * there. Outcome is shown with an icon and text, not colour alone.
 */
import { Check, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { StepOutcome } from '../../screens/memory/contiguousModel';

export interface StripItem {
  label: string;
  outcome: StepOutcome;
}

interface OperationStripProps {
  items: StripItem[];
  current: number;
  onSelect: (index: number) => void;
}

export function OperationStrip({ items, current, onSelect }: OperationStripProps) {
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const el = listRef.current?.children[current] as HTMLElement | undefined;
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [current]);

  return (
    <ol ref={listRef} aria-label="Steps" className="flex gap-1 overflow-x-auto pb-1">
      {items.map((item, i) => {
        const active = i === current;
        const past = i < current;
        return (
          <li key={i} className="shrink-0">
            <button
              type="button"
              onClick={() => onSelect(i)}
              aria-current={active ? 'step' : undefined}
              className={`flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-600 ${
                active
                  ? 'border-indigo-700 bg-indigo-600 text-white'
                  : past
                    ? 'border-slate-300 bg-white text-slate-700 hover:bg-indigo-50'
                    : 'border-dashed border-slate-300 bg-slate-50 text-slate-500 hover:bg-indigo-50'
              }`}
            >
              <span className="font-mono opacity-80">{i}</span>
              {item.label}
              {item.outcome === 'ok' && (
                <Check aria-label="succeeded" size={13} className={active ? 'text-white' : 'text-emerald-700'} />
              )}
              {item.outcome === 'fail' && (
                <X aria-label="failed or trapped" size={13} className={active ? 'text-white' : 'text-rose-700'} />
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
