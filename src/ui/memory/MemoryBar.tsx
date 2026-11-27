/**
 * A strip of memory from address 0 (left) to the end (right).
 * - `street`: the parking-street metaphor (cars park in gaps, 1 KB = 1 m).
 * - `shelf`: the segmentation metaphor (labelled boxes on a shelf).
 * With `technical`, the same picture shows addresses, KB/bytes and "hole".
 *
 * Blocks are keyed by owner, so when compaction changes their start address
 * they slide (CSS transition) instead of jumping.
 */
import type { MemoryBlock } from '../../core/memory/types';
import { processColor } from '../processColors';

export interface BlockHighlight {
  pid: number;
  segment?: string;
  tone: 'ok' | 'fault';
}

export interface AddressMarker {
  address: number;
  tone: 'ok' | 'fault';
  label: string;
}

interface MemoryBarProps {
  blocks: MemoryBlock[];
  total: number;
  metaphor: 'street' | 'shelf';
  technical: boolean;
  /** Unit of sizes and addresses. */
  unit: 'KB' | 'B';
  highlight?: BlockHighlight | null;
  marker?: AddressMarker | null;
  /** Accessible name of the whole strip. */
  label: string;
  compact?: boolean;
}

const pct = (n: number, total: number) => `${(n / total) * 100}%`;
const OS_STRIPES = 'repeating-linear-gradient(135deg, #cbd5e1 0 6px, #e2e8f0 6px 12px)';

/**
 * DOM order that never changes for blocks that stay in memory: OS, holes, then
 * processes by PID and segment. Positions are absolute, so this does not change
 * the picture. If React had to move a node (address order changes after
 * compaction), the browser would restart its entry animation and skip the slide.
 */
function stableOrder(blocks: readonly MemoryBlock[]): MemoryBlock[] {
  const rank = (b: MemoryBlock) => (b.kind === 'os' ? 0 : b.kind === 'hole' ? 1 : 2);
  return [...blocks].sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (a.kind === 'process' && b.kind === 'process') {
      return a.pid - b.pid || (a.segment ?? '').localeCompare(b.segment ?? '');
    }
    return a.start - b.start;
  });
}

export function MemoryBar({ blocks, total, metaphor, technical, unit, highlight, marker, label, compact }: MemoryBarProps) {
  const street = metaphor === 'street';
  const sizeUnit = street && !technical ? 'm' : unit;
  const height = compact ? 'h-14' : 'h-20';

  const describe = (b: MemoryBlock) => {
    const where = `${b.start}–${b.start + b.size - 1}`;
    if (b.kind === 'os') return `Operating system, ${b.size} ${unit} at ${where}`;
    if (b.kind === 'hole') return `Free, ${b.size} ${unit} at ${where}`;
    return `P${b.pid}${b.segment ? ` ${b.segment} segment` : ''}, ${b.size} ${unit} at ${where}`;
  };

  return (
    <div className="flex flex-col gap-0.5">
      <ul
        aria-label={label}
        className={`relative ${height} overflow-hidden rounded-lg ${
          technical
            ? 'border border-slate-300 bg-white'
            : street
              ? 'border-b-8 border-slate-400 bg-slate-700'
              : 'border-b-8 border-amber-800 bg-amber-50'
        }`}
      >
        {stableOrder(blocks).map((b) => {
          const left = pct(b.start, total);
          const width = pct(b.size, total);
          const share = b.size / total;
          const showText = share >= 0.06;
          const showShort = share >= 0.025;
          const style = { left, width };
          const title = describe(b);

          if (b.kind === 'os') {
            return (
              <li
                key="os"
                title={title}
                aria-label={title}
                className="absolute inset-y-0 flex items-center justify-center border-r-2 border-slate-500 text-xs font-bold text-slate-700 transition-[left,width] duration-700 ease-in-out"
                style={{ ...style, backgroundImage: OS_STRIPES }}
              >
                {showText && (
                  <span className="rounded bg-white/85 px-1 text-center leading-tight">
                    {technical ? 'OS' : street ? 'No parking · OS' : 'OS'}
                    <br />
                    <span className="font-normal">
                      {b.size} {sizeUnit}
                    </span>
                  </span>
                )}
              </li>
            );
          }

          if (b.kind === 'hole') {
            return (
              <li
                key={`hole-${b.start}`}
                title={title}
                aria-label={title}
                className={`absolute inset-y-0 flex animate-[fade-in_0.5s_ease-out] items-center justify-center p-1 transition-[left,width] duration-700 ease-in-out`}
                style={style}
              >
                <span
                  className={`flex h-full w-full items-center justify-center rounded-md border-2 border-dashed text-center text-xs leading-tight ${
                    technical
                      ? 'border-slate-300 text-slate-500'
                      : street
                        ? 'border-white/60 text-white'
                        : 'border-amber-300 text-amber-900'
                  }`}
                >
                  {showText ? (
                    <span>
                      {technical ? 'hole' : 'free'}
                      <br />
                      <strong>
                        {b.size} {sizeUnit}
                      </strong>
                    </span>
                  ) : showShort ? (
                    <strong>{b.size}</strong>
                  ) : null}
                </span>
              </li>
            );
          }

          const isHighlighted =
            highlight != null && highlight.pid === b.pid && (highlight.segment === undefined || highlight.segment === b.segment);
          const ring = isHighlighted
            ? highlight!.tone === 'fault'
              ? 'z-10 ring-4 ring-rose-600 animate-[shake_0.35s_ease-in-out_3]'
              : 'z-10 ring-4 ring-indigo-600'
            : '';
          const name = b.segment ? (technical ? `P${b.pid} ${b.segment}` : `P${b.pid} ${b.segment}`) : `P${b.pid}`;

          return (
            <li
              key={`p${b.pid}-${b.segment ?? ''}`}
              title={title}
              aria-label={title}
              className="absolute inset-y-0 animate-[drop-in_0.45s_ease-out] px-[1px] py-1.5 transition-[left,width] duration-700 ease-in-out"
              style={style}
            >
              <span
                className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden border border-slate-900/40 text-center leading-tight text-slate-900 ${
                  technical ? 'rounded-sm' : street ? 'rounded-xl' : 'rounded-sm border-b-4'
                } ${ring}`}
                style={{ backgroundColor: processColor(b.pid) }}
              >
                {!technical && !street && (
                  // Packing tape across the top of the box.
                  <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5 bg-amber-200/70" />
                )}
                {showShort && <strong className="font-mono text-sm">{showText ? name : `P${b.pid}`}</strong>}
                {showText && (
                  <span className="text-[11px]">
                    {b.size} {sizeUnit}
                    {technical && ` @${b.start}`}
                  </span>
                )}
                {!technical && street && (
                  <>
                    <span aria-hidden="true" className="absolute bottom-0.5 left-[12%] h-2 w-2 rounded-full bg-slate-900" />
                    <span aria-hidden="true" className="absolute right-[12%] bottom-0.5 h-2 w-2 rounded-full bg-slate-900" />
                  </>
                )}
              </span>
            </li>
          );
        })}
        {marker && (
          <li
            aria-label={marker.label}
            className="pointer-events-none absolute inset-y-0 z-20 w-0 transition-[left] duration-500"
            style={{ left: pct(Math.min(marker.address, total - 0.5), total) }}
          >
            <span
              className={`absolute inset-y-0 -left-[1.5px] w-[3px] ${marker.tone === 'fault' ? 'bg-rose-600' : 'bg-indigo-700'}`}
            />
            <span
              className={`absolute top-0 -left-1.5 h-0 w-0 border-x-[6px] border-t-[8px] border-x-transparent ${
                marker.tone === 'fault' ? 'border-t-rose-600' : 'border-t-indigo-700'
              }`}
            />
          </li>
        )}
      </ul>
      {technical && (
        <div aria-hidden="true" className="relative h-4 font-mono text-[10px] text-slate-500">
          {blocks
            .filter((b) => b.start === 0 || b.size / total >= 0.04)
            .map((b) => (
              <span
                key={`a${b.start}`}
                className="absolute -translate-x-1/2 first:translate-x-0"
                style={{ left: pct(b.start, total) }}
              >
                {b.start}
              </span>
            ))}
          <span className="absolute right-0">{total}</span>
        </div>
      )}
    </div>
  );
}
