/**
 * Editable, ordered list of memory requests (allocate / free / compact /
 * translate). Shared by the three Memory Lab tabs; each tab passes its own kinds.
 */
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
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
}

const input =
  'rounded-md border border-slate-300 bg-white px-1.5 py-1 font-mono text-sm focus-visible:outline-2 focus-visible:outline-indigo-600 aria-[invalid=true]:border-rose-500 aria-[invalid=true]:bg-rose-50';
const iconBtn =
  'rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-600 disabled:opacity-25';

export function OperationEditor({ rows, kinds, onChange, errors, currentRow, onSelectRow }: OperationEditorProps) {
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

  return (
    <div className="flex flex-col gap-2">
      <ol className="flex max-h-[420px] flex-col gap-1 overflow-y-auto pr-1">
        {rows.map((row, i) => {
          const spec = kinds.find((k) => k.kind === row.kind) ?? kinds[0];
          const pid = parseWhole(row.pid, 1);
          const current = currentRow === i;
          return (
            <li
              key={i}
              className={`flex flex-wrap items-center gap-1 rounded-lg border px-1.5 py-1 ${
                current ? 'border-indigo-500 bg-indigo-50' : hasError(i) ? 'border-rose-300 bg-rose-50' : 'border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectRow(i)}
                className={`w-7 shrink-0 rounded text-center font-mono text-xs font-bold focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                  current ? 'bg-indigo-600 text-white' : 'text-indigo-700 hover:bg-indigo-100'
                }`}
                title={`Show the memory right after step ${i + 1}`}
                aria-label={`Go to step ${i + 1}`}
              >
                {i + 1}
              </button>
              <select
                value={row.kind}
                onChange={(e) => changeKind(i, e.target.value)}
                aria-label={`Step ${i + 1} operation`}
                className="rounded-md border border-slate-300 bg-white px-1 py-1 text-sm focus-visible:outline-2 focus-visible:outline-indigo-600"
              >
                {kinds.map((k) => (
                  <option key={k.kind} value={k.kind}>
                    {k.label}
                  </option>
                ))}
              </select>
              {spec.hasPid && (
                <span className="flex items-center gap-0.5">
                  <span
                    aria-hidden="true"
                    className="rounded px-1 font-mono text-sm font-bold text-slate-900"
                    style={{ backgroundColor: pid === null ? '#e2e8f0' : processColor(pid) }}
                  >
                    P
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_PID}
                    value={row.pid}
                    onChange={(e) => update(i, { pid: e.target.value })}
                    aria-label={`Step ${i + 1} process number`}
                    aria-invalid={hasError(i) && pid === null}
                    className={`${input} w-12 text-right`}
                  />
                </span>
              )}
              {spec.fields.map((f) => (
                <label key={f.key} className="flex min-w-0 items-center gap-1 text-xs text-slate-600" title={f.label}>
                  <span className={f.text ? 'sr-only' : ''}>{f.label}</span>
                  <input
                    type={f.text ? 'text' : 'number'}
                    inputMode={f.text ? 'text' : 'numeric'}
                    min={0}
                    value={row[f.key]}
                    placeholder={f.placeholder}
                    onChange={(e) => update(i, { [f.key]: e.target.value })}
                    aria-label={`Step ${i + 1} ${f.label.toLowerCase()}`}
                    aria-invalid={hasError(i)}
                    className={`${input} ${f.text ? 'w-full min-w-[180px] flex-1' : 'w-16 text-right'}`}
                  />
                  {f.suffix && <span>{f.suffix}</span>}
                </label>
              ))}
              <span className="ml-auto flex items-center">
                <button
                  type="button"
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                  className={iconBtn}
                  aria-label={`Move step ${i + 1} up`}
                  title="Move up"
                >
                  <ArrowUp aria-hidden="true" size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => move(i, 1)}
                  disabled={i === rows.length - 1}
                  className={iconBtn}
                  aria-label={`Move step ${i + 1} down`}
                  title="Move down"
                >
                  <ArrowDown aria-hidden="true" size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => remove(i)}
                  className={`${iconBtn} hover:bg-rose-50 hover:text-rose-700`}
                  aria-label={`Remove step ${i + 1}`}
                  title="Remove"
                >
                  <Trash2 aria-hidden="true" size={14} />
                </button>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap gap-1.5">
        {kinds.map((k) => (
          <button
            key={k.kind}
            type="button"
            onClick={() => onChange([...rows, newRow(k, rows)])}
            disabled={rows.length >= MAX_OPERATIONS}
            className="flex items-center gap-1 rounded-lg border border-dashed border-slate-400 px-2 py-1 text-xs font-semibold text-slate-700 hover:border-indigo-500 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-600 disabled:opacity-40"
          >
            <Plus aria-hidden="true" size={13} /> {k.label}
          </button>
        ))}
      </div>
      {errors.length > 0 && (
        <ul role="alert" className="rounded-lg border border-rose-300 bg-rose-50 p-2 text-xs text-rose-800">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
