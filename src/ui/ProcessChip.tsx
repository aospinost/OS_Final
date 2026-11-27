import { processColor } from './processColors';

interface ProcessChipProps {
  pid: number;
  /** Text after the PID, e.g. "5 left". */
  detail?: string;
  size?: 'sm' | 'md';
}

/** Small coloured badge with the PID, the shared visual identity of a process. */
export function ProcessChip({ pid, detail, size = 'sm' }: ProcessChipProps) {
  const pad = size === 'md' ? 'px-2.5 py-1 text-base' : 'px-1.5 py-0.5 text-xs';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border border-slate-900/20 font-mono font-bold text-slate-900 ${pad}`}
      style={{ backgroundColor: processColor(pid) }}
    >
      P{pid}
      {detail && <span className="font-normal">{detail}</span>}
    </span>
  );
}
