/**
 * Segmentation views: segment tables (base + limit) and the animated
 * (segment, offset) → physical translation with its bounds check.
 */
import { ArrowRight } from 'lucide-react';
import type { SegmentTableView, SegmentationTranslation } from '../../core/memory/types';
import { processColor } from '../processColors';

export interface SegmentHighlight {
  pid: number;
  segment: number;
  tone: 'ok' | 'fault';
}

export function SegmentTables({
  tables,
  technical,
  highlight,
}: {
  tables: SegmentTableView[];
  technical: boolean;
  highlight: SegmentHighlight | null;
}) {
  if (tables.length === 0) return <p className="text-sm text-slate-600">No segment tables: no process is in memory.</p>;
  return (
    <div className="flex flex-wrap items-start gap-3">
      {tables.map((t) => (
        <table key={t.pid} className="border-collapse text-sm">
          <caption className="pb-1 text-left text-xs font-bold text-slate-700">
            <span className="border border-slate-500 px-1 text-slate-900" style={{ backgroundColor: processColor(t.pid) }}>
              {technical ? `P${t.pid}` : `Client ${t.pid}`}
            </span>{' '}
            {technical ? 'segment table' : 'box list (segment table)'}
          </caption>
          <thead className="text-xs text-slate-600">
            <tr>
              {['#', 'Name', 'Base', 'Limit'].map((h) => (
                <th key={h} className="border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="font-mono">
            {t.entries.map((e) => {
              const hl = highlight?.pid === t.pid && highlight.segment === e.segment;
              const cls = hl
                ? highlight!.tone === 'fault'
                  ? 'bg-rose-100 font-bold text-rose-950'
                  : 'bg-indigo-100 font-bold text-indigo-950'
                : '';
              return (
                <tr key={e.segment} className={cls}>
                  <td className="border border-slate-200 px-2 py-0.5 text-center">{e.segment}</td>
                  <td className="border border-slate-200 px-2 py-0.5">{e.name}</td>
                  <td className="border border-slate-200 px-2 py-0.5 text-right transition-colors">{e.base}</td>
                  <td className="border border-slate-200 px-2 py-0.5 text-right">{e.limit}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ))}
    </div>
  );
}

function Box({ value, label, tone }: { value: string | number; label: string; tone: 'seg' | 'offset' | 'plain' | 'base' }) {
  const cls = {
    seg: 'border-violet-400 bg-violet-100 text-violet-950',
    offset: 'border-teal-500 bg-teal-100 text-teal-950',
    base: 'border-sky-500 bg-sky-100 text-sky-950',
    plain: 'border-slate-300 bg-white text-slate-900',
  }[tone];
  return (
    <span className="inline-flex animate-[fade-in_0.4s_ease-out] flex-col items-center">
      <span className={`rounded-md border-2 px-2 py-0.5 font-mono text-base font-bold ${cls}`}>{value}</span>
      <span className="text-[11px] text-slate-600">{label}</span>
    </span>
  );
}

/** A ruler for the segment (0 … limit) with a pointer at the offset. */
function BoundsRuler({ limit, offset, name }: { limit: number; offset: number; name: string }) {
  const span = Math.max(limit, offset + 1) * 1.15;
  const inside = offset < limit;
  const pos = (n: number) => `${(n / span) * 100}%`;
  return (
    <div className="flex flex-col gap-0.5" aria-hidden="true">
      <div className="relative h-9">
        <div className="absolute inset-y-1 left-0 rounded-md border-2 border-sky-500 bg-sky-100" style={{ width: pos(limit) }}>
          <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold text-sky-950">
            {name}: offsets 0 – {limit - 1}
          </span>
        </div>
        <div
          className="absolute inset-y-1 rounded-r-md"
          style={{
            left: pos(limit),
            right: 0,
            backgroundImage: 'repeating-linear-gradient(135deg, #fecdd3 0 6px, #fff1f2 6px 12px)',
          }}
        />
        <div
          className={`absolute -top-0.5 -bottom-0.5 w-[3px] transition-[left] duration-700 ${inside ? 'bg-indigo-700' : 'bg-rose-600'}`}
          style={{ left: pos(offset) }}
        />
      </div>
      <div className="relative h-4 font-mono text-[10px] text-slate-600">
        <span className="absolute left-0">0</span>
        <span className="absolute -translate-x-1/2" style={{ left: pos(limit) }}>
          limit {limit}
        </span>
      </div>
    </div>
  );
}

export function SegmentTranslationView({
  translation,
  stage,
  technical,
  onReplay,
}: {
  translation: SegmentationTranslation;
  /** 0 address · 1 table lookup · 2 bounds check · 3 result. */
  stage: number;
  technical: boolean;
  onReplay: () => void;
}) {
  const t = translation;
  const box = technical ? 'segment' : 'box';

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
              <strong>Client {t.pid}</strong> reaches into
            </>
          )}
        </span>
        <Box value={t.segment} label={`${box} #`} tone="seg" />
        <Box value={t.offset} label={technical ? 'offset' : 'how deep'} tone="offset" />
        <button type="button" onClick={onReplay} className="btn mb-4 ml-auto">
          ↻ Replay
        </button>
      </div>

      {stage >= 1 &&
        (t.ok === false && t.trap === 'invalid-segment' ? (
          <p
            role="alert"
            className="animate-[shake_0.35s_ease-in-out_3] border-2 border-[#cc0000] bg-[#fff0f0] px-3 py-2 text-sm font-bold text-[#a00000]"
          >
            {technical
              ? `Trap! P${t.pid}'s segment table has no segment ${t.segment} (it has ${t.segmentCount === 1 ? 'only segment 0' : `segments 0 to ${t.segmentCount - 1}`}). The OS stops the access.`
              : `Trap! Client ${t.pid} has no box #${t.segment} (their box list has ${t.segmentCount === 1 ? 'only box #0' : `boxes #0 to #${t.segmentCount - 1}`}). The OS stops the access.`}
          </p>
        ) : (
          <p className="animate-[fade-in_0.4s_ease-out] text-sm text-slate-800">
            {technical ? 'Segment table' : 'Box list'}, row {t.segment}: <strong>{t.name}</strong>
            {t.ok && (
              <>
                , {technical ? 'base' : 'starts at'} <strong>{t.base}</strong>
              </>
            )}
            , {technical ? 'limit' : 'length'} <strong>{t.limit}</strong>.
          </p>
        ))}

      {stage >= 2 && !(t.ok === false && t.trap === 'invalid-segment') && (
        <div className="animate-[fade-in_0.4s_ease-out]">
          <p className="text-sm text-slate-800">
            {technical ? `Bounds check: is offset ${t.offset} < limit ${t.limit}?` : `Is the hand still inside the box? Is ${t.offset} < ${t.limit}?`}{' '}
            <strong className={t.ok ? 'text-emerald-800' : 'text-rose-800'}>{t.ok ? 'Yes ✓' : 'No ✗'}</strong>
          </p>
          <BoundsRuler limit={t.limit} offset={t.offset} name={t.name} />
        </div>
      )}

      {stage >= 3 &&
        (t.ok ? (
          <div className="flex animate-[fade-in_0.4s_ease-out] flex-wrap items-end gap-2">
            <span className="pb-4 text-sm text-slate-700">{technical ? 'Physical address' : 'On the shelf'}</span>
            <Box value={t.base} label={technical ? 'base' : 'box start'} tone="base" />
            <span className="pb-4 font-bold">+</span>
            <Box value={t.offset} label={technical ? 'offset' : 'how deep'} tone="offset" />
            <ArrowRight aria-hidden="true" className="mb-5 text-slate-400" size={18} />
            <Box value={t.physical} label={technical ? 'physical' : 'shelf position'} tone="plain" />
          </div>
        ) : (
          t.trap === 'segmentation-fault' && (
            <div
              role="alert"
              className="animate-[shake_0.35s_ease-in-out_4,pulse-ring_1s_ease-in-out_2] border-4 border-[#7a0000] bg-[#cc0000] px-4 py-3 text-center text-white"
            >
              <p className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-wide">⚠ SEGMENTATION FAULT</p>
              <p className="text-sm">
                {technical
                  ? `Offset ${t.offset} is past the end of ${t.name} (limit ${t.limit}, so the last valid offset is ${t.limit - 1}). The hardware traps before memory is touched, and the OS stops the access.`
                  : `The ${t.name} box is only ${t.limit} long (0 to ${t.limit - 1}), so reaching ${t.offset} deep would grab something outside it. The hardware traps before anything is touched, and the OS stops it.`}
              </p>
            </div>
          )
        ))}
    </div>
  );
}
