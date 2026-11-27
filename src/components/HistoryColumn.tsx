import React, { useRef, useEffect } from 'react';
import { PCB, GanttEntry, KernelLogEntry, KernelMetrics } from '../engine/types';

interface HistoryColumnProps {
  terminatedQueue: PCB[];
  ganttHistory: GanttEntry[];
  logs: KernelLogEntry[];
  metrics: KernelMetrics;
}

export const HistoryColumn: React.FC<HistoryColumnProps> = ({
  terminatedQueue,
  ganttHistory,
  logs,
  metrics,
}) => {
  const consoleRef = useRef<HTMLDivElement>(null);

  // Auto-scroll dmesg log to bottom or top
  useEffect(() => {
    if (consoleRef.current) {
      consoleRef.current.scrollTop = 0;
    }
  }, [logs]);

  return (
    <div className="retro-window" style={{ height: '100%', display: 'flex', flexDirection: 'column', gap: '6px' }}>
      {/* Title bar */}
      <div className="retro-titlebar" style={{ backgroundColor: '#005A5A' }}>
        <span>COL. 3: HISTORIAL: LO QUE YA HIZO (COMPLETADO Y LOGS)</span>
      </div>

      <div style={{ padding: '4px', display: 'flex', flexDirection: 'column', gap: '8px', flex: 1, overflowY: 'auto' }}>
        {/* Section 1: Tabla de Procesos Terminados */}
        <div>
          <div
            style={{
              fontWeight: 'bold',
              backgroundColor: '#D4D0C8',
              border: '1px solid #808080',
              padding: '2px 4px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>[1] PROCESOS TERMINADOS (EXIT 0)</span>
            <span style={{ fontFamily: 'Courier New, monospace', fontSize: '10px' }}>
              Total: {terminatedQueue.length}
            </span>
          </div>

          <div style={{ maxHeight: '160px', overflowY: 'auto', border: '1px solid #808080', marginTop: '2px' }}>
            <table className="retro-table">
              <thead>
                <tr>
                  <th style={{ width: '40px' }}>PID</th>
                  <th>Proceso</th>
                  <th style={{ width: '45px', textAlign: 'right' }}>Llegada</th>
                  <th style={{ width: '45px', textAlign: 'right' }}>Fin</th>
                  <th style={{ width: '50px', textAlign: 'right' }}>Espera</th>
                  <th style={{ width: '50px', textAlign: 'right' }}>Resp.</th>
                  <th style={{ width: '50px', textAlign: 'right' }}>Retorno</th>
                </tr>
              </thead>
              <tbody>
                {terminatedQueue.length > 0 ? (
                  terminatedQueue.map((proc) => (
                    <tr key={`term-${proc.pid}`}>
                      <td>{proc.pid}</td>
                      <td style={{ whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden', maxWidth: '100px' }}>
                        {proc.appName}
                      </td>
                      <td style={{ textAlign: 'right' }}>{proc.arrivalTick}t</td>
                      <td style={{ textAlign: 'right' }}>{proc.completedTick}t</td>
                      <td style={{ textAlign: 'right', color: '#884400', fontWeight: 'bold' }}>{proc.waitTime}t</td>
                      <td style={{ textAlign: 'right', color: '#000088' }}>
                        {proc.responseTime !== null ? `${proc.responseTime}t` : '-'}
                      </td>
                      <td style={{ textAlign: 'right', color: '#006600', fontWeight: 'bold' }}>
                        {proc.turnaroundTime}t
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '10px', color: '#666' }}>
                      [Ningún proceso ha terminado todavía]
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Average summary row */}
          <div
            style={{
              backgroundColor: '#FFFFFF',
              border: '1px solid #808080',
              borderTop: 'none',
              padding: '3px 6px',
              fontFamily: 'Courier New, monospace',
              fontSize: '10px',
              display: 'flex',
              justifyContent: 'space-between',
              fontWeight: 'bold',
            }}
          >
            <span>T. Espera Prom: {metrics.avgWaitTime}t</span>
            <span>T. Respuesta Prom: {metrics.avgResponseTime}t</span>
            <span>T. Retorno Prom: {metrics.avgTurnaroundTime}t</span>
          </div>
        </div>

        {/* Section 2: Diagrama de Gantt Clásico */}
        <div>
          <div
            style={{
              fontWeight: 'bold',
              backgroundColor: '#D4D0C8',
              border: '1px solid #808080',
              padding: '2px 4px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>[2] HISTORIAL GANTT (ÚLTIMOS TICKS)</span>
            <span style={{ fontSize: '10px' }}>Asignación de CPU</span>
          </div>

          <div
            style={{
              padding: '4px',
              backgroundColor: '#FFFFFF',
              border: '1px solid #808080',
              marginTop: '2px',
              overflowX: 'auto',
            }}
          >
            {ganttHistory.length > 0 ? (
              <div style={{ display: 'flex', gap: '1px', minWidth: '320px', height: '24px' }}>
                {ganttHistory.map((g, idx) => (
                  <div
                    key={`gantt-${g.tick}-${idx}`}
                    style={{
                      flex: 1,
                      backgroundColor: g.color || '#C0C0C0',
                      border: '1px solid #000000',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: 'Courier New, monospace',
                      fontSize: '8px',
                      fontWeight: 'bold',
                      color: '#000000',
                      position: 'relative',
                    }}
                    title={`Tick ${g.tick}: ${g.appName} ${g.pid ? `(PID ${g.pid})` : ''} ${g.isContextSwitch ? '[CAMBIO DE CONTEXTO]' : ''}`}
                  >
                    {g.pid ? `P${g.pid}` : '-'}
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '6px', color: '#666', fontFamily: 'Courier New, monospace' }}>
                [Sin actividad de CPU registrada]
              </div>
            )}
          </div>
        </div>

        {/* Section 3: dmesg / Syslog Retro Console */}
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: '180px' }}>
          <div
            style={{
              fontWeight: 'bold',
              backgroundColor: '#D4D0C8',
              border: '1px solid #808080',
              padding: '2px 4px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>[3] REGISTRO DEL KERNEL (/var/log/dmesg)</span>
            <span style={{ fontFamily: 'Courier New, monospace', fontSize: '10px' }}>
              {logs.length} eventos
            </span>
          </div>

          <div
            ref={consoleRef}
            className="retro-console"
            style={{
              flex: 1,
              maxHeight: '260px',
              marginTop: '2px',
            }}
          >
            {logs.map((log) => {
              let color = '#00FF00'; // Verde estándar
              if (log.type === 'underrun') color = '#FF5555'; // Rojo alerta
              else if (log.type === 'page_fault') color = '#FFFF55'; // Amarillo fallo
              else if (log.type === 'context_switch') color = '#55FFFF'; // Cyan
              else if (log.type === 'completed') color = '#FFFFFF'; // Blanco

              return (
                <div key={log.id} style={{ color }}>
                  {log.message}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
