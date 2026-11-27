/**
 * The picture printed on each poster in the paging metaphor. A poster with N
 * tiles is laid out as a grid (up to 4 tiles per row); each tile is a 100×100
 * window onto the same picture, so the tile hanging in a frame on the wall
 * shows exactly its piece of the poster.
 */
import { processColor } from '../processColors';

export const TILES_PER_ROW = 4;

export function posterGrid(pages: number): { cols: number; rows: number } {
  const cols = Math.max(1, Math.min(pages, TILES_PER_ROW));
  return { cols, rows: Math.max(1, Math.ceil(pages / cols)) };
}

/** Where tile `page` sits in its poster's grid. */
export function tileCell(page: number, pages: number): { col: number; row: number } {
  const { cols } = posterGrid(pages);
  return { col: page % cols, row: Math.floor(page / cols) };
}

interface PosterArtProps {
  pid: number;
  pages: number;
  /** Show only this tile; omit for the whole poster. */
  page?: number;
  className?: string;
}

export function PosterArt({ pid, pages, page, className = '' }: PosterArtProps) {
  const { cols, rows } = posterGrid(pages);
  const W = cols * 100;
  const H = rows * 100;
  const m = Math.min(W, H);
  const cell = page === undefined ? null : tileCell(page, pages);
  const viewBox = cell ? `${cell.col * 100} ${cell.row * 100} 100 100` : `0 0 ${W} ${H}`;
  const theme = (pid - 1) % 3;
  const color = processColor(pid);

  return (
    <svg aria-hidden="true" viewBox={viewBox} preserveAspectRatio="xMidYMid slice" className={className}>
      <rect x="0" y="0" width={W} height={H} fill={color} />
      {theme === 0 && (
        <>
          <circle cx={W * 0.78} cy={H * 0.24} r={m * 0.13} fill="#fff4a3" stroke="#e0b800" strokeWidth="2" />
          <polygon points={`0,${H} ${W * 0.3},${H * 0.32} ${W * 0.62},${H}`} fill="#5b6b7a" stroke="#2f3a44" strokeWidth="2" />
          <polygon points={`${W * 0.32},${H} ${W * 0.7},${H * 0.45} ${W},${H * 0.85} ${W},${H}`} fill="#44525e" stroke="#2f3a44" strokeWidth="2" />
          <polygon points={`${W * 0.3},${H * 0.32} ${W * 0.25},${H * 0.42} ${W * 0.35},${H * 0.42}`} fill="#ffffff" />
          <rect x="0" y={H * 0.92} width={W} height={H * 0.08} fill="#3f7d3a" />
        </>
      )}
      {theme === 1 && (
        <>
          <circle cx={W * 0.25} cy={H * 0.55} r={m * 0.16} fill="#ffcf5c" stroke="#d98e00" strokeWidth="2" />
          <rect x="0" y={H * 0.6} width={W} height={H * 0.4} fill="#2b6cb0" />
          {[0.7, 0.8, 0.9].map((y) => (
            <path
              key={y}
              d={`M0 ${H * y} ${Array.from({ length: cols * 4 }, () => `q 12.5 -6 25 0`).join(' ')}`}
              fill="none"
              stroke="#9ecbff"
              strokeWidth="2"
            />
          ))}
          <polygon points={`${W * 0.62},${H * 0.58} ${W * 0.62},${H * 0.25} ${W * 0.8},${H * 0.58}`} fill="#ffffff" stroke="#333" strokeWidth="2" />
          <path d={`M${W * 0.52} ${H * 0.6} L${W * 0.86} ${H * 0.6} L${W * 0.8} ${H * 0.67} L${W * 0.57} ${H * 0.67} Z`} fill="#8b4513" stroke="#333" strokeWidth="2" />
        </>
      )}
      {theme === 2 && (
        <>
          <rect x="0" y="0" width={W} height={H} fill="#13204a" opacity="0.55" />
          <circle cx={W * 0.8} cy={H * 0.22} r={m * 0.11} fill="#fffbe0" />
          <circle cx={W * 0.84} cy={H * 0.19} r={m * 0.1} fill={color} opacity="0.9" />
          {Array.from({ length: cols * rows * 4 }, (_, i) => (
            <circle key={i} cx={((i * 37) % W) + 8} cy={((i * 53) % (H * 0.55)) + 6} r="1.8" fill="#ffffff" />
          ))}
          {Array.from({ length: cols * 3 }, (_, i) => {
            const h = H * (0.18 + ((i * 7) % 5) * 0.07);
            return <rect key={i} x={i * 33.3} y={H - h} width="30" height={h} fill="#1d2433" stroke="#0b0f18" strokeWidth="1.5" />;
          })}
        </>
      )}
      <text
        x={W * 0.06}
        y={Math.min(H * 0.22, 46)}
        fontFamily="Trebuchet MS, Verdana, sans-serif"
        fontWeight="bold"
        fontSize={Math.min(m * 0.22, 40)}
        fill="#ffffff"
        stroke="#1a1a1a"
        strokeWidth="1.5"
      >
        #{pid}
      </text>
    </svg>
  );
}
