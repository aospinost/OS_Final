/**
 * A strip of memory from address 0 (left) to the end (right).
 * - `street`: the parking-street metaphor (cars park in gaps, 1 KB = 1 m).
 * - `shelf`: the segmentation metaphor (labelled cardboard boxes on a shelf).
 * With `technical`, the same strip is drawn as plain blocks with addresses,
 * KB/bytes and "hole".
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
const NO_PARKING = 'repeating-linear-gradient(135deg, #d32f2f 0 7px, #ffffff 7px 14px)';
const SLIDE = 'transition-[left,width] duration-700 ease-in-out';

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

/** A side view of a car: body, cabin with a window, two wheels. */
function CarDrawing({ color, text, ring }: { color: string; text: string | null; ring: string }) {
  return (
    <span className={`relative block h-full w-full ${ring}`}>
      <span
        aria-hidden="true"
        className="absolute top-[6%] right-[30%] left-[22%] h-[40%] rounded-t-[14px] border-[1.5px] border-b-0 border-[#222]"
        style={{ backgroundColor: color }}
      >
        <span className="absolute inset-x-[10%] top-[18%] bottom-0 rounded-t-[10px] border border-[#333] bg-[#cfe8ff]" />
      </span>
      <span
        className="absolute top-[42%] right-0 bottom-[20%] left-0 flex items-center justify-center overflow-hidden rounded-[6px_12px_5px_5px] border-[1.5px] border-[#222] text-center leading-none font-bold text-slate-950"
        style={{ backgroundColor: color }}
      >
        <span aria-hidden="true" className="absolute top-[22%] right-[2px] h-[30%] w-[4px] rounded-sm bg-[#ffe066]" />
        {text && <span className="px-1 text-[11px] whitespace-nowrap">{text}</span>}
      </span>
      <span aria-hidden="true" className="absolute bottom-[2%] left-[13%] aspect-square h-[30%] rounded-full border-[3px] border-[#9a9a9a] bg-[#1d1d1d]" />
      <span aria-hidden="true" className="absolute right-[13%] bottom-[2%] aspect-square h-[30%] rounded-full border-[3px] border-[#9a9a9a] bg-[#1d1d1d]" />
    </span>
  );
}

/** A cardboard box with tape and a coloured label. */
function BoxDrawing({ color, name, size, ring }: { color: string; name: string | null; size: string | null; ring: string }) {
  return (
    <span
      className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden border-[1.5px] border-[#6b4a1f] bg-[linear-gradient(180deg,#d8ab6a,#c4914f)] ${ring}`}
    >
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[16%] border-b border-[#8a6430] bg-[#e2bd84]" />
      <span aria-hidden="true" className="absolute top-0 left-1/2 h-[30%] w-[12%] -translate-x-1/2 bg-[#ecd3a3]/90" />
      {name && (
        <span className="relative z-10 mt-[10%] max-w-[92%] border border-[#555] bg-white px-1 text-center leading-tight" style={{ borderLeft: `6px solid ${color}` }}>
          <strong className="block truncate text-[11px] text-slate-950">{name}</strong>
          {size && <span className="block text-[10px] text-slate-700">{size}</span>}
        </span>
      )}
    </span>
  );
}

export function MemoryBar({ blocks, total, metaphor, technical, unit, highlight, marker, label, compact }: MemoryBarProps) {
  const street = metaphor === 'street';
  const sizeUnit = street && !technical ? 'm' : unit;
  const height = technical ? (compact ? 'h-14' : 'h-20') : street ? (compact ? 'h-[78px]' : 'h-24') : 'h-28';
  const scene = technical ? 'border border-[#7f9db9] bg-white' : street ? 'street-scene' : 'shelf-scene';
  // Where blocks sit vertically inside the scene.
  const lane = technical ? 'inset-y-0' : street ? 'top-[14px] bottom-[6px]' : 'top-[10px] bottom-[14px]';

  const describe = (b: MemoryBlock) => {
    const where = `${b.start}–${b.start + b.size - 1}`;
    if (b.kind === 'os') return `Operating system, ${b.size} ${unit} at ${where}`;
    if (b.kind === 'hole') return `Free, ${b.size} ${unit} at ${where}`;
    return `P${b.pid}${b.segment ? ` ${b.segment} segment` : ''}, ${b.size} ${unit} at ${where}`;
  };

  return (
    <div className="flex flex-col gap-0.5">
      <ul aria-label={label} className={`relative ${height} overflow-hidden ${scene}`}>
        {stableOrder(blocks).map((b) => {
          const style = { left: pct(b.start, total), width: pct(b.size, total) };
          const share = b.size / total;
          const showText = share >= 0.06;
          const showShort = share >= 0.025;
          const title = describe(b);

          if (b.kind === 'os') {
            const bg = technical ? OS_STRIPES : street ? NO_PARKING : OS_STRIPES;
            return (
              <li
                key="os"
                title={title}
                aria-label={title}
                className={`absolute ${lane} flex items-center justify-center border-r-2 border-slate-600 text-xs font-bold text-slate-800 ${SLIDE}`}
                style={{ ...style, backgroundImage: bg }}
              >
                {showText && (
                  <span className="border border-slate-500 bg-white px-1 text-center leading-tight">
                    {technical ? 'OS' : street ? 'NO PARKING (OS)' : 'Reserved (OS)'}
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
                className={`absolute ${lane} flex animate-[fade-in_0.5s_ease-out] items-center justify-center p-[3px] ${SLIDE}`}
                style={style}
              >
                <span
                  className={`flex h-full w-full items-center justify-center border-2 border-dashed text-center text-xs leading-tight ${
                    technical ? 'border-slate-300 text-slate-600' : street ? 'border-white/70 text-white' : 'border-[#a07c4f] text-[#5a3410]'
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
              ? 'z-10 outline-4 outline-[#cc0000] animate-[shake_0.35s_ease-in-out_3]'
              : 'z-10 outline-4 outline-[#1f56ac]'
            : '';
          const color = processColor(b.pid);

          let body;
          if (technical) {
            body = (
              <span
                className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden border border-slate-700 text-center leading-tight text-slate-950 ${ring}`}
                style={{ backgroundColor: color }}
              >
                {showShort && <strong className="font-mono text-sm">{showText ? `P${b.pid}${b.segment ? ` ${b.segment}` : ''}` : `P${b.pid}`}</strong>}
                {showText && (
                  <span className="text-[11px]">
                    {b.size} {sizeUnit} @{b.start}
                  </span>
                )}
              </span>
            );
          } else if (street) {
            body = <CarDrawing color={color} ring={ring} text={showText ? `Car ${b.pid} · ${b.size} m` : showShort ? `${b.pid}` : null} />;
          } else {
            body = (
              <BoxDrawing
                color={color}
                ring={ring}
                name={showShort ? (showText ? `#${b.pid} ${b.segment ?? ''}` : `#${b.pid}`) : null}
                size={showText ? `${b.size} B` : null}
              />
            );
          }

          return (
            <li
              key={`p${b.pid}-${b.segment ?? ''}`}
              title={title}
              aria-label={title}
              className={`absolute ${lane} animate-[drop-in_0.45s_ease-out] px-[2px] ${technical ? 'py-1' : ''} ${SLIDE}`}
              style={style}
            >
              {body}
            </li>
          );
        })}
        {marker && (
          <li
            aria-label={marker.label}
            className="pointer-events-none absolute inset-y-0 z-20 w-0 transition-[left] duration-500"
            style={{ left: pct(Math.min(marker.address, total - 0.5), total) }}
          >
            <span className={`absolute inset-y-0 -left-[1.5px] w-[3px] ${marker.tone === 'fault' ? 'bg-[#cc0000]' : 'bg-[#123672]'}`} />
            <span
              className={`absolute top-0 -left-1.5 h-0 w-0 border-x-[6px] border-t-[8px] border-x-transparent ${
                marker.tone === 'fault' ? 'border-t-[#cc0000]' : 'border-t-[#123672]'
              }`}
            />
          </li>
        )}
      </ul>
      {technical && (
        <div aria-hidden="true" className="relative h-4 font-mono text-[10px] text-slate-600">
          {blocks
            .filter((b) => b.start === 0 || b.size / total >= 0.04)
            .map((b) => (
              <span key={`a${b.start}`} className="absolute -translate-x-1/2 first:translate-x-0" style={{ left: pct(b.start, total) }}>
                {b.start}
              </span>
            ))}
          <span className="absolute right-0">{total}</span>
        </div>
      )}
    </div>
  );
}
