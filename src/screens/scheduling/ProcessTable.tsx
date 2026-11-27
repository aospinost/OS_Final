/**
 * The workload editor. With technical names off it speaks the coffee-shop
 * language (customers, minutes, orders, VIP numbers); the values are the same.
 */
import { processColor } from '../../ui/processColors';
import { MAX_PROCESSES, MAX_VALUE, type ProcessRow } from './labModel';

interface ProcessTableProps {
  rows: ProcessRow[];
  onChange: (rows: ProcessRow[]) => void;
  /** Priority column is greyed out when the algorithm ignores it. */
  priorityUsed: boolean;
  errors: string[];
  technical: boolean;
}

const cell = 'w-full bg-white px-1.5 py-0.5 text-right font-mono text-sm';

export function ProcessTable({ rows, onChange, priorityUsed, errors, technical }: ProcessTableProps) {
  const update = (i: number, key: keyof ProcessRow, value: string) =>
    onChange(rows.map((r, j) => (j === i ? { ...r, [key]: value } : r)));
  const remove = (i: number) => onChange(rows.filter((_, j) => j !== i));
  const add = () => {
    const lastArrival = Number(rows[rows.length - 1]?.arrival) || 0;
    onChange([...rows, { arrival: String(lastArrival + 1), burst: '3', priority: '1' }]);
  };
  const invalid = (pid: number, word: string) => errors.some((e) => e.startsWith(`P${pid}: `) && e.includes(word));

  const W = technical
    ? { who: 'Process', name: (pid: number) => `P${pid}`, arrival: 'Arrival', burst: 'Burst', priority: 'Priority', add: 'Add process' }
    : {
        who: 'Customer',
        name: (pid: number) => `#${pid}`,
        arrival: 'Walks in at',
        burst: 'Order takes',
        priority: 'VIP no.',
        add: 'Add customer',
      };
  const nameOf = (pid: number) => (technical ? `P${pid}` : `Customer ${pid}`);

  return (
    <div className="flex flex-col gap-2">
      <table className="w-full border-collapse text-sm">
        <thead className="text-xs text-slate-800">
          <tr className="bg-[#e4ecf7]">
            <th className="border border-[#b9cbe5] px-1 py-0.5 text-left">{W.who}</th>
            <th className="border border-[#b9cbe5] px-1 py-0.5 text-right">{W.arrival}</th>
            <th className="border border-[#b9cbe5] px-1 py-0.5 text-right">{W.burst}</th>
            <th
              className={`border border-[#b9cbe5] px-1 py-0.5 text-right ${priorityUsed ? '' : 'text-slate-400'}`}
              title={technical ? 'Lower number = higher priority' : 'A lower VIP number is served first'}
            >
              {W.priority}
            </th>
            <th className="w-7 border border-[#b9cbe5]">
              <span className="sr-only">Remove</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const pid = i + 1;
            return (
              <tr key={i}>
                <td className="border border-[#d5e0ef] px-1 py-0.5">
                  <span className="border border-slate-500 px-1 font-mono text-sm font-bold text-slate-900" style={{ backgroundColor: processColor(pid) }}>
                    {W.name(pid)}
                  </span>
                </td>
                <td className="border border-[#d5e0ef] px-1 py-0.5">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={MAX_VALUE}
                    value={r.arrival}
                    onChange={(e) => update(i, 'arrival', e.target.value)}
                    aria-label={technical ? `P${pid} arrival time` : `Minute customer ${pid} walks in`}
                    aria-invalid={invalid(pid, 'arrival')}
                    className={cell}
                  />
                </td>
                <td className="border border-[#d5e0ef] px-1 py-0.5">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_VALUE}
                    value={r.burst}
                    onChange={(e) => update(i, 'burst', e.target.value)}
                    aria-label={technical ? `P${pid} burst (CPU time needed)` : `Minutes customer ${pid}'s order takes`}
                    aria-invalid={invalid(pid, 'burst')}
                    className={cell}
                  />
                </td>
                <td className="border border-[#d5e0ef] px-1 py-0.5">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={MAX_VALUE}
                    value={r.priority}
                    onChange={(e) => update(i, 'priority', e.target.value)}
                    aria-label={
                      technical ? `P${pid} priority (lower number = higher priority)` : `Customer ${pid}'s VIP number (lower is served first)`
                    }
                    aria-invalid={invalid(pid, 'priority')}
                    className={`${cell} ${priorityUsed ? '' : 'text-slate-400'}`}
                  />
                </td>
                <td className="border border-[#d5e0ef] text-center">
                  <button
                    type="button"
                    onClick={() => remove(i)}
                    disabled={rows.length <= 1}
                    className="px-1 font-bold text-[#cc0000] hover:bg-[#fff0f0] disabled:text-slate-300"
                    aria-label={`Remove ${nameOf(pid)}`}
                    title={`Remove ${nameOf(pid)}`}
                  >
                    ✕
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <button type="button" onClick={add} disabled={rows.length >= MAX_PROCESSES} className="btn w-fit">
        + {W.add}
      </button>
      <p className="text-xs leading-snug text-slate-700">
        {technical ? (
          <>
            Times are in ticks. Burst = CPU time needed.{' '}
            {priorityUsed ? 'Priority: lower number = higher priority.' : 'Priority is only used by the Priority algorithms.'}
          </>
        ) : (
          <>
            Times are in minutes. "Order takes" is how long the barista needs for that customer (the CPU burst).{' '}
            {priorityUsed
              ? 'VIP no.: a lower number is served first (1 before 2).'
              : 'VIP numbers only matter for the Priority algorithms.'}
          </>
        )}
      </p>
      {errors.length > 0 && (
        <ul role="alert" className="border border-[#cc0000] bg-[#fff0f0] p-2 text-xs text-[#a00000]">
          {errors.map((e) => (
            <li key={e}>
              {technical
                ? e
                : e
                    .replace(/^P(\d+): /, 'Customer $1: ')
                    .replace(/^(Customer \d+: )arrival/, '$1the walk-in minute')
                    .replace(/^(Customer \d+: )burst/, '$1the order time')
                    .replace(/the Priority algorithms need a priority/, 'the Priority algorithms need a VIP number')
                    .replace(/^(Customer \d+: )priority/, '$1the VIP number')}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
