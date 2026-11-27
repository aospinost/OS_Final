/**
 * Paging views: processes as posters cut into tiles (logical pages), the page
 * tables (reassembly maps), the frame grid (physical memory), and the
 * animated address translation.
 */
import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import type { FrameView, PageTableView, PagingTranslation } from '../../core/memory/types';
import { processColor } from '../processColors';
import { PosterArt, posterGrid } from './PosterArt';

const UNUSED = 'repeating-linear-gradient(135deg, #ffffff 0 4px, #e2e8f0 4px 8px)';
/** Blank paper at the end of a poster's last tile (internal fragmentation). */
const BLANK = 'repeating-linear-gradient(135deg, #ffffff 0 5px, #e6e6e6 5px 10px)';

/** One tile of a poster: its piece of the picture, with blank paper past the end. */
function Tile({ pid, pages, page, used, pageSize }: { pid: number; pages: number; page: number; used: number; pageSize: number }) {
  return (
    <span className="relative block aspect-square w-full overflow-hidden bg-white">
      <PosterArt pid={pid} pages={pages} page={page} className="absolute inset-0 h-full w-full" />
      {used < pageSize && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 right-0 border-l-2 border-dashed border-slate-500"
          style={{ width: `${((pageSize - used) / pageSize) * 100}%`, backgroundImage: BLANK }}
        />
      )}
    </span>
  );
}
const OS_STRIPES = 'repeating-linear-gradient(135deg, #cbd5e1 0 6px, #e2e8f0 6px 12px)';

/** Bytes of `page` actually used by a process of `size` bytes. */
function usedInPage(size: number, page: number, pageSize: number): number {
  return Math.max(0, Math.min(pageSize, size - page * pageSize));
}

export interface PageHighlight {
  pid: number;
  page: number;
  /** Set once the lookup has found the frame. */
  frame?: number;
  tone: 'ok' | 'fault';
}

/* ------------------------------------------------------------------------- */

export function PosterView({
  tables,
  pageSize,
  technical,
  highlight,
}: {
  tables: PageTableView[];
  pageSize: number;
  technical: boolean;
  highlight: PageHighlight | null;
}) {
  if (tables.length === 0) {
    return <p className="text-sm text-slate-600">{technical ? 'No process is in memory.' : 'No posters yet.'}</p>;
  }
  if (!technical) {
    return (
      <ul className="flex flex-wrap items-start gap-4">
        {tables.map((t) => {
          const pages = t.frames.length;
          const { cols } = posterGrid(pages);
          return (
            <li key={t.pid} className="flex flex-col gap-1">
              <span className="text-xs text-slate-800">
                <strong>Poster {t.pid}</strong> · {t.size} B → {pages} {pages === 1 ? 'tile' : 'tiles'} of {pageSize} B
              </span>
              {/* The poster, with dashed cut lines between its tiles. */}
              <ol
                aria-label={`Poster ${t.pid} tiles`}
                className="grid w-fit gap-[3px] border-2 border-[#333] bg-[#333] p-0 shadow-md"
                style={{ gridTemplateColumns: `repeat(${cols}, 58px)` }}
              >
                {t.frames.map((frame, page) => {
                  const used = usedInPage(t.size, page, pageSize);
                  const hl = highlight?.pid === t.pid && highlight.page === page;
                  return (
                    <li
                      key={page}
                      className={`relative ${hl ? (highlight!.tone === 'fault' ? 'z-10 outline-4 outline-[#cc0000]' : 'z-10 outline-4 outline-[#1f56ac]') : ''}`}
                      title={`Tile ${page}: ${used} of ${pageSize} B used, hanging in frame ${frame}`}
                    >
                      <Tile pid={t.pid} pages={pages} page={page} used={used} pageSize={pageSize} />
                      <span className="absolute top-0 left-0 bg-white/90 px-0.5 font-mono text-[10px] font-bold text-slate-900">
                        {page}
                      </span>
                      <span className="absolute right-0 bottom-0 bg-black/70 px-0.5 font-mono text-[10px] text-white">→F{frame}</span>
                    </li>
                  );
                })}
              </ol>
              {t.internalFragmentation > 0 && (
                <span className="text-[11px] text-slate-700">Striped = {t.internalFragmentation} B of blank paper (internal fragmentation)</span>
              )}
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {tables.map((t) => (
        <li key={t.pid} className="flex flex-col gap-1">
          <span className="text-xs text-slate-700">
            <strong className="font-mono">P{t.pid}</strong> · {t.size} B →{' '}
            {technical ? `${t.frames.length} pages of ${pageSize} B` : `cut into ${t.frames.length} tiles of ${pageSize} B`}
            {t.internalFragmentation > 0 && (
              <span className="text-slate-500"> · {t.internalFragmentation} B unused (internal fragmentation)</span>
            )}
          </span>
          <ol className="flex flex-wrap gap-1" aria-label={`P${t.pid} pages`}>
            {t.frames.map((frame, page) => {
              const used = usedInPage(t.size, page, pageSize);
              const hl = highlight?.pid === t.pid && highlight.page === page;
              return (
                <li
                  key={page}
                  className={`flex w-14 flex-col items-center rounded-md ${hl ? (highlight!.tone === 'fault' ? 'ring-4 ring-rose-600' : 'ring-4 ring-indigo-600') : ''}`}
                  title={`Page ${page}: ${used} of ${pageSize} B used, in frame ${frame}`}
                >
                  <span
                    className="relative flex h-10 w-full overflow-hidden rounded-md border border-slate-900/40"
                    style={{ backgroundImage: UNUSED }}
                  >
                    <span className="h-full" style={{ width: `${(used / pageSize) * 100}%`, backgroundColor: processColor(t.pid) }} />
                    <span className="absolute inset-0 flex items-center justify-center font-mono text-xs font-bold text-slate-900">
                      {technical ? `page ${page}` : `tile ${page}`}
                    </span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-600">→ F{frame}</span>
                </li>
              );
            })}
          </ol>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------------- */

export function PageTables({
  tables,
  technical,
  highlight,
}: {
  tables: PageTableView[];
  technical: boolean;
  highlight: PageHighlight | null;
}) {
  if (tables.length === 0) return <p className="text-sm text-slate-600">No page tables: no process is in memory.</p>;
  return (
    <div className="flex flex-wrap items-start gap-3">
      {tables.map((t) => (
        <table key={t.pid} className="border-collapse text-sm">
          <caption className="pb-1 text-left text-xs font-bold text-slate-700">
            <span className="border border-slate-500 px-1 text-slate-900" style={{ backgroundColor: processColor(t.pid) }}>
              {technical ? `P${t.pid}` : `Poster ${t.pid}`}
            </span>{' '}
            {technical ? 'page table' : 'reassembly map'}
          </caption>
          <thead className="text-xs text-slate-600">
            <tr>
              <th className="border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold">{technical ? 'Page' : 'Tile'}</th>
              <th className="border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold">Frame</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {t.frames.map((frame, page) => {
              const hl = highlight?.pid === t.pid && highlight.page === page;
              return (
                <tr key={page} className={hl ? 'bg-indigo-100 font-bold text-indigo-950' : ''}>
                  <td className="border border-slate-200 px-2 py-0.5 text-center">
                    {hl && <span className="sr-only">Looking up: </span>}
                    {page}
                  </td>
                  <td className="border border-slate-200 px-2 py-0.5 text-center">{frame}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------------- */

export function FrameGrid({
  frames,
  tables,
  pageSize,
  technical,
  highlight,
}: {
  frames: FrameView[];
  tables: PageTableView[];
  pageSize: number;
  technical: boolean;
  highlight: PageHighlight | null;
}) {
  const sizeOf = new Map(tables.map((t) => [t.pid, t.size]));
  const pagesOf = new Map(tables.map((t) => [t.pid, t.frames.length]));
  if (!technical) {
    return (
      <ol className="grid grid-cols-[repeat(auto-fill,minmax(74px,1fr))] gap-2 bg-[#f3e6c8] p-2" aria-label="Frames on the wall">
        {frames.map((f) => {
          const hl = highlight?.frame === f.frame;
          const ring = hl ? (highlight!.tone === 'fault' ? 'outline-4 outline-[#cc0000]' : 'z-10 outline-4 outline-[#1f56ac]') : '';
          const plaque = (
            <span className="mx-auto mt-0.5 block w-fit border border-[#8a6d2b] bg-[#f5d77a] px-1 font-mono text-[10px] font-bold text-slate-900">
              Frame {f.frame}
            </span>
          );
          const frameCls = `border-[5px] border-[#7a4a1d] bg-[#fdf8ee] shadow-[inset_0_0_0_1px_#3d240c,2px_2px_3px_rgb(0_0_0/0.3)] ${ring}`;
          if (f.kind === 'os') {
            return (
              <li key={`${f.frame}-os`} title={`Frame ${f.frame}: kept by the operating system`}>
                <span className={`flex aspect-square items-center justify-center text-xs font-bold text-slate-800 ${frameCls}`} style={{ backgroundImage: OS_STRIPES }}>
                  OS
                </span>
                {plaque}
              </li>
            );
          }
          if (f.kind === 'free') {
            return (
              <li key={`${f.frame}-free`} title={`Frame ${f.frame}: empty`}>
                <span className={`flex aspect-square items-center justify-center text-[11px] text-slate-500 ${frameCls}`}>empty</span>
                {plaque}
              </li>
            );
          }
          const used = usedInPage(sizeOf.get(f.pid) ?? pageSize, f.page, pageSize);
          return (
            <li
              key={`${f.frame}-${f.pid}-${f.page}`}
              className="animate-[drop-in_0.45s_ease-out]"
              title={`Frame ${f.frame}: tile ${f.page} of Poster ${f.pid}`}
            >
              <span className={`relative block ${frameCls}`}>
                <Tile pid={f.pid} pages={pagesOf.get(f.pid) ?? 1} page={f.page} used={used} pageSize={pageSize} />
                <span className="absolute top-0 left-0 bg-white/90 px-0.5 font-mono text-[10px] font-bold text-slate-900">
                  #{f.pid}·{f.page}
                </span>
              </span>
              {plaque}
            </li>
          );
        })}
      </ol>
    );
  }
  return (
    <ol className="grid grid-cols-[repeat(auto-fill,minmax(68px,1fr))] gap-1" aria-label="Physical memory frames">
      {frames.map((f) => {
        const hl = highlight?.frame === f.frame;
        const ring = hl ? (highlight!.tone === 'fault' ? 'ring-4 ring-rose-600' : 'z-10 ring-4 ring-indigo-600') : '';
        const header = (
          <span className="flex items-baseline justify-between px-1 font-mono text-[11px] text-slate-600">
            <strong className="text-slate-800">F{f.frame}</strong>
            {technical && <span>{f.frame * pageSize}</span>}
          </span>
        );
        if (f.kind === 'os') {
          return (
            <li key={`${f.frame}-os`} className={`rounded-md border border-slate-300 ${ring}`} title={`Frame ${f.frame}: operating system`}>
              {header}
              <span
                className="flex h-9 items-center justify-center rounded-b-md text-xs font-bold text-slate-700"
                style={{ backgroundImage: OS_STRIPES }}
              >
                OS
              </span>
            </li>
          );
        }
        if (f.kind === 'free') {
          return (
            <li key={`${f.frame}-free`} className={`rounded-md border-2 border-dashed border-slate-300 ${ring}`} title={`Frame ${f.frame}: free`}>
              {header}
              <span className="flex h-8 items-center justify-center text-xs text-slate-500">free</span>
            </li>
          );
        }
        const used = usedInPage(sizeOf.get(f.pid) ?? pageSize, f.page, pageSize);
        return (
          <li
            key={`${f.frame}-${f.pid}-${f.page}`}
            className={`animate-[drop-in_0.45s_ease-out] rounded-md border border-slate-900/40 bg-white ${ring}`}
            title={`Frame ${f.frame}: P${f.pid} page ${f.page} (${used} of ${pageSize} B used)`}
          >
            {header}
            <span className="relative flex h-9 overflow-hidden rounded-b-md" style={{ backgroundImage: UNUSED }}>
              <span className="h-full" style={{ width: `${(used / pageSize) * 100}%`, backgroundColor: processColor(f.pid) }} />
              <span className="absolute inset-0 flex items-center justify-center font-mono text-xs font-bold text-slate-900">
                P{f.pid}·{technical ? 'p' : 't'}
                {f.page}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/* ------------------------------------------------------------------------- */

function Bits({ value, tone, label }: { value: ReactNode; tone: 'page' | 'frame' | 'offset' | 'plain' | 'fault'; label: string }) {
  const cls = {
    page: 'border-violet-400 bg-violet-100 text-violet-950',
    frame: 'border-sky-500 bg-sky-100 text-sky-950',
    offset: 'border-teal-500 bg-teal-100 text-teal-950',
    plain: 'border-slate-300 bg-white text-slate-900',
    fault: 'border-rose-500 bg-rose-100 text-rose-950',
  }[tone];
  return (
    <span className="inline-flex animate-[fade-in_0.4s_ease-out] flex-col items-center">
      <span className={`rounded-md border-2 px-2 py-0.5 font-mono text-base font-bold ${cls}`}>{value}</span>
      <span className="text-[11px] text-slate-600">{label}</span>
    </span>
  );
}

const toBin = (n: number, bits: number) => n.toString(2).padStart(bits, '0');

export function PagingTranslationView({
  translation,
  stage,
  binary,
  pageSize,
  frameBits,
  offsetBits,
  technical,
  onReplay,
}: {
  translation: PagingTranslation;
  /** 0 address · 1 split · 2 table lookup · 3 physical address. */
  stage: number;
  binary: boolean;
  pageSize: number;
  frameBits: number;
  offsetBits: number;
  technical: boolean;
  onReplay: () => void;
}) {
  const t = translation;
  const pageWord = technical ? 'page' : 'tile';
  const addrBits = frameBits + offsetBits;
  const logical = binary ? toBin(t.address, Math.max(addrBits, t.address.toString(2).length)) : t.address;
  const pageVal = binary ? (t.ok ? t.logicalBinary.high : toBin(t.page, frameBits)) : t.page;
  const offsetVal = binary ? (t.ok ? t.logicalBinary.offset : toBin(t.offset, offsetBits)) : t.offset;

  return (
    <div className="flex flex-col gap-2" aria-live="polite">
      <div className="flex flex-wrap items-end gap-2">
        <span className="pb-4 text-sm text-slate-700">
          {technical ? (
            <>
              <strong className="font-mono">P{t.pid}</strong> reads logical address
            </>
          ) : (
            <>
              Someone looks for this spot on <strong>Poster {t.pid}</strong>
            </>
          )}
        </span>
        <Bits value={logical} tone="plain" label={binary ? `${addrBits} bits` : technical ? 'logical' : 'spot'} />
        {stage >= 1 && (
          <>
            <ArrowRight aria-hidden="true" className="mb-5 text-slate-400" size={18} />
            <Bits value={pageVal} tone="page" label={binary ? `${pageWord} (${frameBits} bits)` : pageWord} />
            <Bits value={offsetVal} tone="offset" label={binary ? `offset (${offsetBits} bits)` : 'offset'} />
          </>
        )}
        <button type="button" onClick={onReplay} className="btn mb-4 ml-auto">
          ↻ Replay
        </button>
      </div>

      {stage >= 1 && (
        <p className="animate-[fade-in_0.4s_ease-out] text-sm text-slate-700">
          {binary ? (
            <>
              The page size is {pageSize} = 2<sup>{offsetBits}</sup>, so the lowest {offsetBits} bits are the offset and the
              rest is the {pageWord} number.
            </>
          ) : (
            <>
              {pageWord} = {t.address} ÷ {pageSize} = <strong>{t.page}</strong>, offset = {t.address} mod {pageSize} ={' '}
              <strong>{t.offset}</strong>
            </>
          )}
        </p>
      )}

      {stage >= 2 &&
        (t.ok ? (
          <p className="animate-[fade-in_0.4s_ease-out] text-sm text-slate-800">
            {technical ? `Page table of P${t.pid}` : `Reassembly map of Poster ${t.pid}`}: {pageWord} <strong>{t.page}</strong>{' '}
            {technical ? 'is in' : 'hangs in'} frame <strong>{t.frame}</strong>.
          </p>
        ) : (
          <p
            role="alert"
            className="animate-[shake_0.35s_ease-in-out_3] border-2 border-[#cc0000] bg-[#fff0f0] px-3 py-2 text-sm font-bold text-[#a00000]"
          >
            {technical ? (
              <>
                Trap! P{t.pid} is only {t.size} B long, so valid addresses are 0 to {t.size - 1}. Address {t.address} is out of
                bounds
                {t.insideLastPage
                  ? ` — it lands in the unused tail of page ${t.page} (internal fragmentation), which still does not belong to the process.`
                  : ` — page ${t.page} does not exist (P${t.pid} has ${t.pages} ${t.pages === 1 ? 'page' : 'pages'}).`}
              </>
            ) : (
              <>
                Trap! Poster {t.pid} is only {t.size} B, so its spots go from 0 to {t.size - 1}. Spot {t.address} is off the poster
                {t.insideLastPage
                  ? ` — it lands on the blank paper at the end of tile ${t.page}, which is not part of the picture.`
                  : ` — tile ${t.page} does not exist (Poster ${t.pid} has ${t.pages} ${t.pages === 1 ? 'tile' : 'tiles'}).`}
              </>
            )}
          </p>
        ))}

      {stage >= 3 && t.ok && (
        <div className="flex animate-[fade-in_0.4s_ease-out] flex-wrap items-end gap-2">
          <span className="pb-4 text-sm text-slate-700">{technical ? 'Physical address' : 'On the wall'}</span>
          <Bits value={binary ? t.physicalBinary.high : t.frame} tone="frame" label={binary ? `frame (${frameBits} bits)` : 'frame'} />
          <Bits value={binary ? t.physicalBinary.offset : t.offset} tone="offset" label="same offset" />
          <ArrowRight aria-hidden="true" className="mb-5 text-slate-400" size={18} />
          <Bits value={t.physical} tone="plain" label={technical ? 'physical' : 'wall position'} />
          <span className="pb-4 text-sm text-slate-700">
            = {t.frame} × {pageSize} + {t.offset}
          </span>
        </div>
      )}
    </div>
  );
}
