import { Plus, Trash2 } from 'lucide-react';
import { processColor } from '../../ui/processColors';
import { MAX_PROCESSES, MAX_VALUE, type ProcessRow } from './labModel';

interface ProcessTableProps {
  rows: ProcessRow[];
  onChange: (rows: ProcessRow[]) => void;
  /** Priority column is greyed out when the algorithm ignores it. */
  priorityUsed: boolean;
  errors: string[];
}

const cell =
  'w-full rounded-md border border-slate-300 bg-white px-1.5 py-1 text-right font-mono text-sm focus-visible:outline-2 focus-visible:outline-indigo-600 aria-[invalid=true]:border-rose-500 aria-[invalid=true]:bg-rose-50';

export function ProcessTable({ rows, onChange, priorityUsed, errors }: ProcessTableProps) {
  const update = (i: number, key: keyof ProcessRow, value: string) =>
    onChange(rows.map((r, j) => (j === i ? { ...r, [key]: value } : r)));
  const remove = (i: number) => onChange(rows.filter((_, j) => j !== i));
  const add = () => {
    const lastArrival = Number(rows[rows.length - 1]?.arrival) || 0;
    onChange([...rows, { arrival: String(lastArrival + 1), burst: '3', priority: '1' }]);
  };
  const invalid = (pid: number, word: string) => errors.some((e) => e.startsWith(`P${pid}: `) && e.includes(word));

  return (
    <div className="flex flex-col gap-2">
      <table className="w-full text-sm">
        <thead className="text-xs text-slate-600">
          <tr>
            <th className="px-1 pb-1 text-left font-semibold">Process</th>
            <th className="px-1 pb-1 text-right font-semibold">Arrival</th>
            <th className="px-1 pb-1 text-right font-semibold">Burst</th>
            <th
              className={`px-1 pb-1 text-right font-semibold ${priorityUsed ? '' : 'text-slate-400'}`}
              title="Lower number = higher priority"
            >
              Priority
            </th>
            <th className="w-8">
              <span className="sr-only">Remove</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const pid = i + 1;
            return (
              <tr key={i}>
                <td className="px-1 py-0.5">
                  <span
                    className="rounded px-1.5 py-0.5 font-mono text-sm font-bold text-slate-900"
                    style={{ backgroundColor: processColor(pid) }}
                  >
                    P{pid}
                  </span>
                </td>
                <td className="px-1 py-0.5">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={MAX_VALUE}
                    value={r.arrival}
                    onChange={(e) => update(i, 'arrival', e.target.value)}
                    aria-label={`P${pid} arrival time`}
                    aria-invalid={invalid(pid, 'arrival')}
                    className={cell}
                  />
                </td>
                <td className="px-1 py-0.5">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_VALUE}
                    value={r.burst}
                    onChange={(e) => update(i, 'burst', e.target.value)}
                    aria-label={`P${pid} burst (CPU time needed)`}
                    aria-invalid={invalid(pid, 'burst')}
                    className={cell}
                  />
                </td>
                <td className="px-1 py-0.5">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={MAX_VALUE}
                    value={r.priority}
                    onChange={(e) => update(i, 'priority', e.target.value)}
                    aria-label={`P${pid} priority (lower number = higher priority)`}
                    aria-invalid={invalid(pid, 'priority')}
                    className={`${cell} ${priorityUsed ? '' : 'text-slate-400'}`}
                  />
                </td>
                <td className="px-1 py-0.5 text-center">
                  <button
                    type="button"
                    onClick={() => remove(i)}
                    disabled={rows.length <= 1}
                    className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-indigo-600 disabled:opacity-30"
                    aria-label={`Remove P${pid}`}
                    title={`Remove P${pid}`}
                  >
                    <Trash2 aria-hidden="true" size={15} />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <button
        type="button"
        onClick={add}
        disabled={rows.length >= MAX_PROCESSES}
        className="flex w-fit items-center gap-1 rounded-lg border border-dashed border-slate-400 px-2.5 py-1 text-sm font-semibold text-slate-700 hover:border-indigo-500 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-600 disabled:opacity-40"
      >
        <Plus aria-hidden="true" size={15} /> Add process
      </button>
      <p className="text-xs text-slate-600">
        Times are in ticks. Burst = CPU time needed.{' '}
        {priorityUsed ? 'Priority: lower number = higher priority.' : 'Priority is only used by the Priority algorithms.'}
      </p>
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
