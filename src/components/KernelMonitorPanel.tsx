import React from 'react';
import { CPUState, AlgorithmType, PCB, GanttEntry, KernelMetrics, KernelLogEntry } from '../engine/types';
import { CpuCoreVisualizer } from './CpuCoreVisualizer';
import { ReadyQueueVisualizer } from './ReadyQueueVisualizer';
import { GanttChart } from './GanttChart';
import { PcbTable } from './PcbTable';
import { KernelLogs } from './KernelLogs';

interface KernelMonitorPanelProps {
  cpu: CPUState;
  algorithm: AlgorithmType;
  quantum: number;
  readyQueue: PCB[];
  waitingQueue: PCB[];
  allProcesses: PCB[];
  ganttHistory: GanttEntry[];
  metrics: KernelMetrics;
  logs: KernelLogEntry[];
}

export const KernelMonitorPanel: React.FC<KernelMonitorPanelProps> = ({
  cpu,
  algorithm,
  quantum,
  readyQueue,
  waitingQueue,
  allProcesses,
  ganttHistory,
  metrics,
  logs,
}) => {
  return (
    <div className="flex flex-col gap-4">
      {/* CPU Core & Ready Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <CpuCoreVisualizer cpu={cpu} algorithm={algorithm} quantum={quantum} />
        <ReadyQueueVisualizer
          readyQueue={readyQueue}
          waitingQueue={waitingQueue}
          algorithm={algorithm}
        />
      </div>

      {/* Live Gantt Chart */}
      <GanttChart history={ganttHistory} />

      {/* Real-time Process Control Blocks Table */}
      <PcbTable processes={allProcesses} metrics={metrics} />

      {/* Kernel Syslog / Events */}
      <KernelLogs logs={logs} />
    </div>
  );
};
