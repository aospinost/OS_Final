/**
 * Editable, ordered list of memory requests (allocate / free / compact /
 * translate). Shared by the three Memory Lab tabs; each tab passes its own
 * kinds. With technical names off, every label uses the tab's metaphor
 * ("Car 2 parks, length 120 m") while the values stay the same.
 */
import { MAX_OPERATIONS, MAX_PID, newRow, parseWhole, type OpKindSpec, type OpRow } from '../../screens/memory/opRows';
import { processColor } from '../processColors';

interface OperationEditorProps {
  rows: OpRow[];
  kinds: readonly OpKindSpec[];
  onChange: (rows: OpRow[]) => void;
  errors: string[];
  /** Row of the operation shown right now (step index − 1), highlighted. */
  currentRow: number | null;
  onSelectRow: (row: number) => void;
  technical: boolean;
  /** What a process is called in the metaphor: "Car", "Poster", "Client". */
  owner: string;
}

const input = 'bg-white px-1 py-0.5 font-mono text-sm';
const iconBtn = 'px-1 text-xs font-bold text-slate-600 hover:bg-[#eef4fc] hover:text-black disabled:text-slate-300';

export function OperationEditor({ rows, kinds, onChange, errors, currentRow, onSelectRow, technical, owner }: OperationEditorProps) {
  const update = (i: number, patch: Partial<OpRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const remove = (i: number) => onChange(rows.filter((_, j) => j !== i));
  const move = (i: number, d: -1 | 1) => {
    const next = [...rows];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  const changeKind = (i: number, kind: string) => {
    const spec = kinds.find((k) => k.kind === kind)!;
    update(i, { kind, ...spec.defaults, pid: spec.hasPid ? rows[i].pid || '1' : '' });
  };
  const hasError = (i: number) => errors.some((e) => e.startsWith(`Step ${i + 1}: `));
  const kindLabel = (k: OpKindSpec) => (technical ? k.label : k.metaLabel);
  const who = technical ? 'Process' : owner;
  const shortWho = technical ? 'P' : owner;

  return (
    <div className="flex flex-col gap-2">
      <ol className="flex max-h-[420px] flex-col overflow-y-auto border border-[#b9cbe5]">
        {rows.map((row, i) => {
          const spec = kinds.find((k) => k.kind === row.kind) ?? kinds[0];
          const pid = parseWhole(row.pid, 1);
          const current = currentRow === i;
          return (
            <li
              key={i}
              className={`flex flex-wrap items-center gap-1 border-b border-[#d5e0ef] px-1 py-1 last:border-b-0 ${
                current ? 'bg-[#ffffcc]' : hasError(i) ? 'bg-[#fff0f0]' : i % 2 ? 'bg-[#f6f9fd]' : 'bg-white'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectRow(i)}
                className={`w-6 shrink-0 text-center font-mono text-xs font-bold underline ${current ? 'text-black' : 'text-[#0033cc]'}`}
                title={`Show what happens at step ${i + 1}`}
                aria-label={`Go to step ${i + 1}`}
              >
                {i + 1}
              </button>
              <select
                value={row.kind}
                onChange={(e) => changeKind(i, e.target.value)}
                aria-label={`Step ${i + 1}: what happens`}
                className="bg-white px-0.5 py-0.5 text-sm"
              >
                {kinds.map((k) => (
                  <option key={k.kind} value={k.kind}>
                    {kindLabel(k)}
                  </option>
                ))}
              </select>
              {spec.hasPid && (
                <span className="flex items-center gap-0.5">
                  <span
                    aria-hidden="true"
                    className="border border-slate-500 px-1 text-xs font-bold text-slate-900"
                    style={{ backgroundColor: pid === null ? '#e2e8f0' : processColor(pid) }}
                  >
                    {shortWho}
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_PID}
                    value={row.pid}
                    onChange={(e) => update(i, { pid: e.target.value })}
                    aria-label={`Step ${i + 1}: ${who.toLowerCase()} number`}
                    aria-invalid={hasError(i) && pid === null}
                    className={`${input} w-11 text-right`}
                  />
                </span>
              )}
              {spec.fields.map((f) => {
                const label = technical ? f.label : (f.metaLabel ?? f.label);
                const suffix = technical ? f.suffix : (f.metaSuffix ?? f.suffix);
                return (
                  <label key={f.key} className="flex min-w-0 items-center gap-1 text-xs text-slate-700" title={label}>
                    <span className={f.text ? 'sr-only' : ''}>{label}</span>
                    <input
                      type={f.text ? 'text' : 'number'}
                      inputMode={f.text ? 'text' : 'numeric'}
                      min={0}
                      value={row[f.key]}
                      placeholder={f.placeholder}
                      onChange={(e) => update(i, { [f.key]: e.target.value })}
                      aria-label={`Step ${i + 1}: ${label.toLowerCase()}`}
                      aria-invalid={hasError(i)}
                      className={`${input} ${f.text ? 'w-full min-w-[180px] flex-1' : 'w-14 text-right'}`}
                    />
                    {suffix && <span>{suffix}</span>}
                  </label>
                );
              })}
              <span className="ml-auto flex items-center">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className={iconBtn} aria-label={`Move step ${i + 1} up`} title="Move up">
                  ▲
                </button>
                <button
                  type="button"
                  onClick={() => move(i, 1)}
                  disabled={i === rows.length - 1}
                  className={iconBtn}
                  aria-label={`Move step ${i + 1} down`}
                  title="Move down"
                >
                  ▼
                </button>
                <button
                  type="button"
                  onClick={() => remove(i)}
                  className={`${iconBtn} text-[#cc0000] hover:text-[#cc0000]`}
                  aria-label={`Remove step ${i + 1}`}
                  title="Remove"
                >
                  ✕
                </button>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap gap-1">
        {kinds.map((k) => (
          <button
            key={k.kind}
            type="button"
            onClick={() => onChange([...rows, newRow(k, rows)])}
            disabled={rows.length >= MAX_OPERATIONS}
            className="btn"
          >
            + {kindLabel(k)}
          </button>
        ))}
      </div>
      {errors.length > 0 && (
        <ul role="alert" className="border border-[#cc0000] bg-[#fff0f0] p-2 text-xs text-[#a00000]">
          {errors.map((e) => (
            <li key={e}>{technical ? e : e.replace(/\bP(\d+)/g, `${owner} $1`).replace(/the process number/, `the ${owner.toLowerCase()} number`)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
