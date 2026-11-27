import React from 'react';
import { PCB } from '../engine/types';
import { MemoryState } from '../engine/memoryManager';

interface QueueColumnProps {
  readyQueue: PCB[];
  waitingQueue: PCB[];
  memory: MemoryState;
  algorithm: string;
}

export const QueueColumn: React.FC<QueueColumnProps> = ({
  readyQueue,
  waitingQueue,
  memory,
  algorithm,
}) => {
  return (
    <div className="retro-window" style={{ height: '100%', display: 'flex', flexDirection: 'column', gap: '6px' }}>
      {/* Title bar */}
      <div className="retro-titlebar" style={{ backgroundColor: '#5A005A' }}>
        <span>COL. 1: COLA: LO QUE VA A HACER EL SISTEMA (PENDIENTE)</span>
      </div>

      <div style={{ padding: '4px', display: 'flex', flexDirection: 'column', gap: '8px', flex: 1, overflowY: 'auto' }}>
        {/* Section A: Ready Queue */}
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
            <span>[1] COLA DE LISTOS (READY QUEUE)</span>
            <span style={{ fontFamily: 'Courier New, monospace', fontSize: '10px' }}>
              {readyQueue.length} {readyQueue.length === 1 ? 'proceso' : 'procesos'}
            </span>
          </div>
          <div style={{ fontSize: '10px', color: '#555', margin: '2px 0 4px 2px' }}>
            Orden de despacho según algoritmo activo: <strong>{algorithm}</strong>
          </div>

          <div style={{ maxHeight: '220px', overflowY: 'auto', border: '1px solid #808080' }}>
            <table className="retro-table">
              <thead>
                <tr>
                  <th style={{ width: '25px', textAlign: 'center' }}>#</th>
                  <th style={{ width: '45px' }}>PID</th>
                  <th>Proceso</th>
                  <th style={{ width: '35px', textAlign: 'center' }}>Pri</th>
                  <th style={{ width: '55px', textAlign: 'right' }}>Ráfaga</th>
                  <th style={{ width: '50px', textAlign: 'right' }}>Espera</th>
                </tr>
              </thead>
              <tbody>
                {readyQueue.length > 0 ? (
                  readyQueue.map((proc, idx) => {
                    const isNext = idx === 0;
                    return (
                      <tr
                        key={proc.pid}
                        style={{
                          backgroundColor: isNext ? '#FFFFCC' : '#FFFFFF',
                          fontWeight: isNext ? 'bold' : 'normal',
                        }}
                      >
                        <td style={{ textAlign: 'center', backgroundColor: isNext ? '#FFCC00' : '#EFEFEF' }}>
                          {isNext ? '▶1' : idx + 1}
                        </td>
                        <td>
                          <span
                            style={{
                              display: 'inline-block',
                              width: '8px',
                              height: '8px',
                              backgroundColor: proc.color,
                              marginRight: '3px',
                              verticalAlign: 'middle',
                            }}
                          />
                          {proc.pid}
                        </td>
                        <td style={{ whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden', maxWidth: '110px' }}>
                          {proc.appName}
                        </td>
                        <td style={{ textAlign: 'center' }}>{proc.priority}</td>
                        <td style={{ textAlign: 'right' }}>{proc.burstRemaining}t</td>
                        <td style={{ textAlign: 'right' }}>{proc.waitTime}t</td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '12px', color: '#666' }}>
                      [Cola de listos vacía. No hay procesos esperando CPU]
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Section B: Memory Requests Queue */}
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
            <span>[2] SOLICITUDES DE MEMORIA VIRTUAL (MMU)</span>
            <span style={{ fontFamily: 'Courier New, monospace', fontSize: '10px' }}>
              Algoritmo: {memory.replacementAlgorithm}
            </span>
          </div>
          <div style={{ fontSize: '10px', color: '#555', margin: '2px 0 4px 2px' }}>
            Páginas virtuales requeridas por los procesos en cola:
          </div>

          <div style={{ maxHeight: '140px', overflowY: 'auto', border: '1px solid #808080' }}>
            <table className="retro-table">
              <thead>
                <tr>
                  <th style={{ width: '45px' }}>PID</th>
                  <th>Proceso</th>
                  <th style={{ width: '60px', textAlign: 'center' }}>Páginas</th>
                  <th style={{ textAlign: 'center' }}>RAM / Swap</th>
                </tr>
              </thead>
              <tbody>
                {readyQueue.length > 0 ? (
                  readyQueue.map((proc) => {
                    return (
                      <tr key={`mem-${proc.pid}`}>
                        <td>{proc.pid}</td>
                        <td style={{ whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden', maxWidth: '120px' }}>
                          {proc.appName}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {proc.requiredPages} págs
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span style={{ color: '#006600', fontWeight: 'bold' }}>
                            {proc.allocatedPages.length} RAM
                          </span>
                          {proc.swappedPages.length > 0 && (
                            <span style={{ color: '#990000', marginLeft: '4px' }}>
                              / {proc.swappedPages.length} Swap
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: '8px', color: '#666' }}>
                      [Sin solicitudes pendientes]
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Section C: Waiting / IO Queue */}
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
            <span>[3] COLA DE BLOQUEADOS / I/O (WAITING QUEUE)</span>
            <span style={{ fontFamily: 'Courier New, monospace', fontSize: '10px' }}>
              {waitingQueue.length} bloqueados
            </span>
          </div>

          <div style={{ maxHeight: '110px', overflowY: 'auto', border: '1px solid #808080', marginTop: '2px' }}>
            <table className="retro-table">
              <thead>
                <tr>
                  <th style={{ width: '45px' }}>PID</th>
                  <th>Proceso</th>
                  <th style={{ width: '80px' }}>Evento I/O</th>
                  <th style={{ width: '55px', textAlign: 'right' }}>Espera</th>
                </tr>
              </thead>
              <tbody>
                {waitingQueue.length > 0 ? (
                  waitingQueue.map((proc) => (
                    <tr key={`io-${proc.pid}`} style={{ backgroundColor: '#E8F0FE' }}>
                      <td>{proc.pid}</td>
                      <td>{proc.appName}</td>
                      <td style={{ color: '#0000AA' }}>Petición HTTP</td>
                      <td style={{ textAlign: 'right', fontWeight: 'bold' }}>{proc.ioRemaining}t</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: '8px', color: '#666' }}>
                      [No hay procesos bloqueados en I/O]
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
