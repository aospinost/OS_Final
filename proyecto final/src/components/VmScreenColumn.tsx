import React from 'react';
import { CPUState, PCB, AlgorithmType } from '../engine/types';
import { MemoryState } from '../engine/memoryManager';

interface VmScreenColumnProps {
  cpu: CPUState;
  activeProcesses: PCB[];
  memory: MemoryState;
  algorithm: AlgorithmType;
  quantum: number;
}

export const VmScreenColumn: React.FC<VmScreenColumnProps> = ({
  cpu,
  activeProcesses,
  memory,
  algorithm,
  quantum,
}) => {
  const current = cpu.currentProcess;

  // Calculo de marcos ocupados
  const occupiedFramesCount = memory.frames.filter((f) => f.pid !== null).length;
  const memoryUtilization = Math.round((occupiedFramesCount / memory.totalFrames) * 100);

  // Paleta de colores planos clásicos para marcos
  const getAppFrameColor = (pid: number | null) => {
    if (pid === null) return '#FFFFFF';
    const proc = activeProcesses.find((p) => p.pid === pid);
    if (!proc) return '#E0E0E0';
    switch (proc.appType) {
      case 'spotify':
        return '#C8E6C9'; // Verde suave
      case 'compiler':
        return '#FFE0B2'; // Naranja/Ámbar suave
      case 'chrome':
        return '#BBDEFB'; // Azul suave
      case 'editor':
        return '#E1BEE7'; // Magenta suave
      default:
        return '#E0E0E0';
    }
  };

  return (
    <div className="retro-window" style={{ height: '100%', display: 'flex', flexDirection: 'column', gap: '6px' }}>
      {/* Title bar */}
      <div className="retro-titlebar" style={{ backgroundColor: '#000080' }}>
        <span>COL. 2: PANTALLA DE LA MÁQUINA VIRTUAL (EN EJECUCIÓN)</span>
      </div>

      <div style={{ padding: '4px', display: 'flex', flexDirection: 'column', gap: '8px', flex: 1, overflowY: 'auto' }}>
        {/* Section 1: CPU Actual */}
        <div
          style={{
            border: '2px solid #000000',
            backgroundColor: current ? '#FFFFD8' : '#F0F0F0',
            padding: '6px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #808080', paddingBottom: '3px', marginBottom: '4px' }}>
            <span style={{ fontWeight: 'bold', fontSize: '11px', color: '#000080' }}>
              PROCESADOR CENTRAL (CPU 0)
            </span>
            <span
              style={{
                fontFamily: 'Courier New, monospace',
                fontWeight: 'bold',
                padding: '1px 6px',
                border: '1px solid #000',
                backgroundColor: current ? '#008800' : '#808080',
                color: '#FFFFFF',
              }}
            >
              {current ? 'ESTADO: OCUPADO (BUSY)' : 'ESTADO: OCIOSO (IDLE)'}
            </span>
          </div>

          {current ? (
            <div style={{ fontFamily: 'Courier New, monospace', fontSize: '11px', lineHeight: '1.4' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>
                  <strong>PID:</strong> {current.pid} | <strong>Proceso:</strong>{' '}
                  <span style={{ color: '#000080', fontWeight: 'bold' }}>{current.appName}</span>
                </span>
                <span>
                  <strong>Prioridad:</strong> {current.priority}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2px' }}>
                <span>
                  <strong>Ráfaga restante:</strong> {current.burstRemaining} ticks (Total: {current.totalBurst}t)
                </span>
                {algorithm === 'ROUND_ROBIN' && (
                  <span style={{ color: '#880000', fontWeight: 'bold' }}>
                    Quantum Usado: {cpu.quantumUsed} / {quantum}t
                  </span>
                )}
              </div>
              {cpu.isContextSwitch && (
                <div style={{ marginTop: '3px', padding: '2px', backgroundColor: '#FFCCCC', border: '1px solid #FF0000', color: '#990000', fontWeight: 'bold' }}>
                  ⚡ [INTERRUPCIÓN: CAMBIO DE CONTEXTO REALIZADO EN ESTE TICK]
                </div>
              )}
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '6px', color: '#666', fontFamily: 'Courier New, monospace' }}>
              [CPU sin tareas asignadas en este tick. Esperando interrupción o proceso en READY]
            </div>
          )}
        </div>

        {/* Section 2: Ventanas de Apps Abiertas y Síntomas en Tiempo Real */}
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
            <span>VENTANAS DE APLICACIONES EN EJECUCIÓN ({activeProcesses.length})</span>
            <span style={{ fontSize: '10px' }}>Síntomas del Usuario en Vivo</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
            {activeProcesses.length > 0 ? (
              activeProcesses.map((proc) => {
                // Spotify
                if (proc.appType === 'spotify') {
                  const isUnderrun = proc.audioBufferUnderrun;
                  return (
                    <div
                      key={proc.pid}
                      style={{
                        border: isUnderrun ? '2px solid #CC0000' : '1px solid #008800',
                        backgroundColor: isUnderrun ? '#FFE6E6' : '#FFFFFF',
                        padding: '4px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', borderBottom: '1px solid #CCC', paddingBottom: '2px' }}>
                        <span>
                          <span style={{ color: '#008800' }}>[MUSIC]</span> Spotify Audio Daemon (PID {proc.pid})
                        </span>
                        <span style={{ fontSize: '10px', color: '#555' }}>Pri: 1 (Tiempo Real)</span>
                      </div>
                      <div style={{ fontFamily: 'Courier New, monospace', fontSize: '11px', marginTop: '3px' }}>
                        <div>
                          Audio DAC Buffer: [{proc.audioBufferPercent}%]{' '}
                          <span style={{ color: '#008800' }}>
                            {'|'.repeat(Math.floor(proc.audioBufferPercent / 10))}
                            {'.'.repeat(10 - Math.floor(proc.audioBufferPercent / 10))}
                          </span>
                        </div>
                        {isUnderrun ? (
                          <div
                            style={{
                              marginTop: '3px',
                              padding: '2px 4px',
                              backgroundColor: '#CC0000',
                              color: '#FFFFFF',
                              fontWeight: 'bold',
                            }}
                          >
                            [ERROR: Audio Buffer Underrun - Sonido entrecortado]
                            <div style={{ fontSize: '10px', fontWeight: 'normal', color: '#FFEEEE' }}>
                              Causa: Proceso sin CPU por {proc.consecutiveStarveTicks} ticks seguidos. ¡Cambia a Round Robin!
                            </div>
                          </div>
                        ) : (
                          <div style={{ color: '#006600', fontWeight: 'bold', marginTop: '2px' }}>
                            [ESTADO: OK - Sonido fluido a 44.1kHz]
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }

                // Compilador C
                if (proc.appType === 'compiler') {
                  const barLength = 20;
                  const filled = Math.round((proc.compilerProgress / 100) * barLength);
                  const empty = barLength - filled;
                  return (
                    <div
                      key={proc.pid}
                      style={{
                        border: '1px solid #884400',
                        backgroundColor: '#FFFFFF',
                        padding: '4px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', borderBottom: '1px solid #CCC', paddingBottom: '2px' }}>
                        <span>
                          <span style={{ color: '#884400' }}>[GCC]</span> {proc.appName} (PID {proc.pid})
                        </span>
                        <span style={{ fontSize: '10px', color: '#555' }}>Pri: 4 (Batch/CPU-Bound)</span>
                      </div>
                      <div style={{ fontFamily: 'Courier New, monospace', fontSize: '11px', marginTop: '3px' }}>
                        <div>
                          Progreso: [{'='.repeat(filled)}&gt;{'-'.repeat(empty)}] {proc.compilerProgress}%
                        </div>
                        <div style={{ color: '#555', marginTop: '2px' }}>
                          Archivo actual: <strong>{proc.currentFile}</strong> ({proc.filesCompiled}/{proc.totalFiles} objetos)
                        </div>
                      </div>
                    </div>
                  );
                }

                // Chrome
                if (proc.appType === 'chrome') {
                  return (
                    <div
                      key={proc.pid}
                      style={{
                        border: '1px solid #0055AA',
                        backgroundColor: '#FFFFFF',
                        padding: '4px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', borderBottom: '1px solid #CCC', paddingBottom: '2px' }}>
                        <span>
                          <span style={{ color: '#0055AA' }}>[WWW]</span> {proc.appName} (PID {proc.pid})
                        </span>
                        <span style={{ fontSize: '10px', color: '#555' }}>Pri: 3 (Web)</span>
                      </div>
                      <div style={{ fontFamily: 'Courier New, monospace', fontSize: '11px', marginTop: '3px' }}>
                        <div>URL: {proc.chromeUrl}</div>
                        <div style={{ marginTop: '2px' }}>
                          Memoria: <strong>6 páginas requeridas</strong> ({proc.allocatedPages.length} en RAM, {proc.swappedPages.length} en Swap)
                        </div>
                        <div style={{ color: proc.state === 'WAITING_IO' ? '#0000AA' : '#333', marginTop: '2px' }}>
                          Estado: {proc.state === 'WAITING_IO' ? 'En espera de socket de red (I/O)' : 'Renderizando layout'}
                        </div>
                      </div>
                    </div>
                  );
                }

                // Editor vi
                if (proc.appType === 'editor') {
                  return (
                    <div
                      key={proc.pid}
                      style={{
                        border: '1px solid #880088',
                        backgroundColor: '#FFFFFF',
                        padding: '4px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', borderBottom: '1px solid #CCC', paddingBottom: '2px' }}>
                        <span>
                          <span style={{ color: '#880088' }}>[VI]</span> {proc.appName} (PID {proc.pid})
                        </span>
                        <span style={{ fontSize: '10px', color: '#555' }}>Pri: 2 (Interactiva)</span>
                      </div>
                      <div style={{ fontFamily: 'Courier New, monospace', fontSize: '11px', marginTop: '3px' }}>
                        <div>Buffer: /etc/fstab (1 página RAM)</div>
                        {proc.editorLag ? (
                          <div style={{ color: '#990000', fontWeight: 'bold', marginTop: '2px' }}>
                            [ALERTA: Lag al teclear - Esperando turno de CPU]
                          </div>
                        ) : (
                          <div style={{ color: '#006600', fontWeight: 'bold', marginTop: '2px' }}>
                            [-- INSERT --] Latencia: 0ms (Respuesta táctil instantánea)
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }

                return null;
              })
            ) : (
              <div style={{ textAlign: 'center', padding: '12px', border: '1px dashed #808080', backgroundColor: '#FFF', color: '#777' }}>
                [No hay ventanas activas. Presiona los botones del panel superior para abrir aplicaciones]
              </div>
            )}
          </div>
        </div>

        {/* Section 3: Mapa Físico de Memoria RAM */}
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
            <span>MAPA FÍSICO DE MEMORIA RAM ({memory.totalFrames} MARCOS)</span>
            <span style={{ color: '#CC0000', fontWeight: 'bold', fontFamily: 'Courier New, monospace' }}>
              FALLOS DE PÁGINA (PAGE FAULTS): {memory.pageFaultCount}
            </span>
          </div>

          <div style={{ padding: '4px', backgroundColor: '#FFFFFF', border: '1px solid #808080', marginTop: '2px' }}>
            {/* Grid of frames */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${memory.totalFrames <= 16 ? 4 : 8}, 1fr)`,
                gap: '2px',
              }}
            >
              {memory.frames.map((frame) => {
                const isOccupied = frame.pid !== null;
                const bgColor = getAppFrameColor(frame.pid);
                return (
                  <div
                    key={`frame-${frame.frameIndex}`}
                    className="ram-cell"
                    style={{
                      backgroundColor: bgColor,
                      border: isOccupied ? '1px solid #000000' : '1px solid #CCCCCC',
                    }}
                    title={
                      isOccupied
                        ? `Marco ${frame.frameIndex}: PID ${frame.pid} (${frame.appName}) Página ${frame.pageNumber}`
                        : `Marco ${frame.frameIndex}: Libre`
                    }
                  >
                    <span style={{ fontSize: '8px', color: '#555' }}>F{frame.frameIndex}</span>
                    <span style={{ fontSize: '9px', color: isOccupied ? '#000' : '#888' }}>
                      {isOccupied ? `P${frame.pid}.${frame.pageNumber}` : 'FREE'}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* RAM Legend & Stats */}
            <div
              style={{
                marginTop: '4px',
                paddingTop: '4px',
                borderTop: '1px solid #CCCCCC',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '4px',
                fontFamily: 'Courier New, monospace',
                fontSize: '10px',
              }}
            >
              <div style={{ display: 'flex', gap: '8px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                  <span style={{ width: '10px', height: '10px', backgroundColor: '#BBDEFB', border: '1px solid #000' }} />
                  Chrome
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                  <span style={{ width: '10px', height: '10px', backgroundColor: '#C8E6C9', border: '1px solid #000' }} />
                  Spotify
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                  <span style={{ width: '10px', height: '10px', backgroundColor: '#FFE0B2', border: '1px solid #000' }} />
                  GCC
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                  <span style={{ width: '10px', height: '10px', backgroundColor: '#E1BEE7', border: '1px solid #000' }} />
                  vi
                </span>
              </div>
              <div>
                Ocupación: <strong>{occupiedFramesCount}/{memory.totalFrames}</strong> ({memoryUtilization}%)
              </div>
            </div>
          </div>
        </div>

        {/* Section 4: Swap (Disco) */}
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
            <span>PARTICIÓN DE SWAP EN DISCO (/dev/swap)</span>
            <span style={{ fontFamily: 'Courier New, monospace', fontSize: '10px' }}>
              {memory.enableSwap ? `Estado: ON (${memory.swapPages.length} págs)` : 'Estado: DESACTIVADO'}
            </span>
          </div>

          <div
            style={{
              padding: '4px',
              backgroundColor: '#FFFFFF',
              border: '1px solid #808080',
              marginTop: '2px',
              minHeight: '36px',
              fontFamily: 'Courier New, monospace',
              fontSize: '10px',
            }}
          >
            {memory.enableSwap ? (
              memory.swapPages.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px' }}>
                  {memory.swapPages.map((page, idx) => (
                    <span
                      key={`swap-${idx}`}
                      style={{
                        padding: '1px 4px',
                        border: '1px solid #800000',
                        backgroundColor: '#FFCCCC',
                        color: '#800000',
                      }}
                      title={`PID ${page.pid} (${page.appName}) Pag ${page.pageNumber}`}
                    >
                      P{page.pid}.{page.pageNumber}
                    </span>
                  ))}
                </div>
              ) : (
                <span style={{ color: '#777' }}>[Swap vacío. Ninguna página ha sido expulsada a disco]</span>
              )
            ) : (
              <span style={{ color: '#900', fontWeight: 'bold' }}>
                [Swap deshabilitado. Si la RAM se satura, ocurrirá Out-Of-Memory / Thrashing]
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
