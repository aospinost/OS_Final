/**
 * Paging views: processes as posters cut into tiles (logical pages), the page
 * tables (reassembly maps), the frame grid (physical memory), and the
 * animated address translation.
 */
import { ArrowRight, RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import type { FrameView, PageTableView, PagingTranslation } from '../../core/memory/types';
import { processColor } from '../processColors';

const UNUSED = 'repeating-linear-gradient(135deg, #ffffff 0 4px, #e2e8f0 4px 8px)';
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
            <span className="rounded px-1 font-mono text-slate-900" style={{ backgroundColor: processColor(t.pid) }}>
              P{t.pid}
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
          <strong className="font-mono">P{t.pid}</strong> reads logical address
        </span>
        <Bits value={logical} tone="plain" label={binary ? `${addrBits} bits` : 'logical'} />
        {stage >= 1 && (
          <>
            <ArrowRight aria-hidden="true" className="mb-5 text-slate-400" size={18} />
            <Bits value={pageVal} tone="page" label={binary ? `${pageWord} (${frameBits} bits)` : pageWord} />
            <Bits value={offsetVal} tone="offset" label={binary ? `offset (${offsetBits} bits)` : 'offset'} />
          </>
        )}
        <button
          type="button"
          onClick={onReplay}
          className="mb-4 ml-auto flex items-center gap-1 rounded-md border border-slate-300 px-2 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600"
        >
          <RotateCcw aria-hidden="true" size={12} /> Replay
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
            {technical ? 'Page table' : 'Reassembly map'} of P{t.pid}: {pageWord} <strong>{t.page}</strong> is in frame{' '}
            <strong>{t.frame}</strong>.
          </p>
        ) : (
          <p
            role="alert"
            className="animate-[shake_0.35s_ease-in-out_3] rounded-lg border-2 border-rose-500 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-900"
          >
            Trap! P{t.pid} is only {t.size} B long, so valid addresses are 0 to {t.size - 1}. Address {t.address} is out of
            bounds
            {t.insideLastPage
              ? ` — it lands in the unused tail of ${pageWord} ${t.page} (internal fragmentation), which still does not belong to the process.`
              : ` — ${pageWord} ${t.page} does not exist (P${t.pid} has ${t.pages} ${t.pages === 1 ? pageWord : `${pageWord}s`}).`}
          </p>
        ))}

      {stage >= 3 && t.ok && (
        <div className="flex animate-[fade-in_0.4s_ease-out] flex-wrap items-end gap-2">
          <span className="pb-4 text-sm text-slate-700">Physical address</span>
          <Bits value={binary ? t.physicalBinary.high : t.frame} tone="frame" label={binary ? `frame (${frameBits} bits)` : 'frame'} />
          <Bits value={binary ? t.physicalBinary.offset : t.offset} tone="offset" label="same offset" />
          <ArrowRight aria-hidden="true" className="mb-5 text-slate-400" size={18} />
          <Bits value={t.physical} tone="plain" label="physical" />
          <span className="pb-4 text-sm text-slate-700">
            = {t.frame} × {pageSize} + {t.offset}
          </span>
        </div>
      )}
    </div>
  );
}
