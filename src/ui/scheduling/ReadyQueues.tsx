/**
 * Ready queue(s), head first (adapted from the legacy ready-queue visualizer).
 * MFQ shows one lane per level.
 */
import { AlertTriangle, ArrowRight, ListOrdered } from 'lucide-react';
import type { AlgorithmConfig, ProcessView, Snapshot } from '../../core/scheduling/types';
import { Panel } from '../Panel';
import { processColor } from '../processColors';
import { isPriorityAlgorithm, STARVING_AFTER } from './snapshotHelpers';

interface ReadyQueuesProps {
  snapshot: Snapshot;
  algorithm: AlgorithmConfig;
}

function QueueCard({ p, isHead, showPriority }: { p: ProcessView; isHead: boolean; showPriority: boolean }) {
  const starving = p.currentWait >= STARVING_AFTER;
  const aged = p.effectivePriority !== undefined && p.effectivePriority !== p.priority;
  return (
    <div
      className={`flex min-w-[84px] flex-col gap-0.5 rounded-lg border-2 px-2 py-1 text-xs ${
        starving ? 'border-rose-500 bg-rose-50' : isHead ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white'
      }`}
    >
      <div className="flex items-center justify-between gap-1">
        <span
          className="rounded px-1 font-mono font-bold text-slate-900"
          style={{ backgroundColor: processColor(p.pid) }}
        >
          P{p.pid}
        </span>
        {isHead && <span className="font-semibold text-indigo-700">next</span>}
      </div>
      <span className="text-slate-700">{p.remaining} left</span>
      {showPriority && (
        <span className="text-slate-700">
          priority {aged ? `${p.priority}→${p.effectivePriority}` : p.priority}
        </span>
      )}
      <span className={`flex items-center gap-0.5 ${starving ? 'font-semibold text-rose-700' : 'text-slate-500'}`}>
        {starving && <AlertTriangle aria-hidden="true" size={12} />}
        waiting {p.currentWait}
      </span>
    </div>
  );
}

export function ReadyQueues({ snapshot, algorithm }: ReadyQueuesProps) {
  const byPid = new Map(snapshot.processes.map((p) => [p.pid, p]));
  const showPriority = isPriorityAlgorithm(algorithm);
  const notArrived = snapshot.processes.filter((p) => p.state === 'not-arrived');
  const done = snapshot.processes.filter((p) => p.state === 'done');

  return (
    <Panel title={snapshot.queues.length > 1 ? 'Ready queues' : 'Ready queue'} icon={<ListOrdered size={16} />}>
      <div className="flex flex-col gap-2">
        {snapshot.queues.map((q) => (
          <div key={q.id} className="flex flex-col gap-1">
            <div className="text-xs font-semibold text-slate-600">
              {q.label} <span className="font-normal text-slate-500">· head on the left</span>
            </div>
            <div className="flex min-h-[64px] flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1.5">
              {q.pids.length === 0 ? (
                <span className="px-1 text-xs text-slate-500">empty</span>
              ) : (
                q.pids.map((pid, i) => (
                  <div key={pid} className="flex items-center gap-1">
                    <QueueCard p={byPid.get(pid)!} isHead={i === 0} showPriority={showPriority} />
                    {i < q.pids.length - 1 && <ArrowRight aria-hidden="true" size={12} className="text-slate-400" />}
                  </div>
                ))
              )}
            </div>
          </div>
        ))}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
          <span>
            <span className="font-semibold">Not arrived yet:</span>{' '}
            {notArrived.length === 0 ? '—' : notArrived.map((p) => `P${p.pid} (at ${p.arrival})`).join(', ')}
          </span>
          <span>
            <span className="font-semibold">Finished:</span>{' '}
            {done.length === 0 ? '—' : done.map((p) => `P${p.pid}`).join(', ')}
          </span>
        </div>
      </div>
    </Panel>
  );
}
