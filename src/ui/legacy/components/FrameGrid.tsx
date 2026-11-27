// Legacy frame-grid visual, extracted verbatim from the old VmScreenColumn.tsx
// (section "Mapa Físico de Memoria RAM"). The page-fault counter and the swap
// section that surrounded it were removed (virtual memory is out of scope).
// Still has Spanish text; translate when this is adapted into src/ui.
import React from 'react';

interface LegacyFrame {
  frameIndex: number;
  pid: number | null;
  appName: string | null;
  pageNumber: number | null;
}

interface FrameGridProps {
  frames: LegacyFrame[];
  totalFrames: number;
  getAppFrameColor: (pid: number | null) => string;
}

export const FrameGrid: React.FC<FrameGridProps> = ({ frames, totalFrames, getAppFrameColor }) => {
  return (
    <div style={{ padding: '4px', backgroundColor: '#FFFFFF', border: '1px solid #808080', marginTop: '2px' }}>
      {/* Grid of frames */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${totalFrames <= 16 ? 4 : 8}, 1fr)`,
          gap: '2px',
        }}
      >
        {frames.map((frame) => {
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
    </div>
  );
};
