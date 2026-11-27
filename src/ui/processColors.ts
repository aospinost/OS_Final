/**
 * One colour per process. Every coloured element also shows the PID as text,
 * so colour is never the only way to tell processes apart.
 * All colours are light enough for dark (slate-900) text on top.
 */
const PALETTE = [
  '#60a5fa', // blue
  '#fbbf24', // amber
  '#34d399', // emerald
  '#f472b6', // pink
  '#a78bfa', // violet
  '#fb923c', // orange
  '#2dd4bf', // teal
  '#a3e635', // lime
  '#f87171', // red
  '#94a3b8', // slate
];

export function processColor(pid: number): string {
  return PALETTE[(((pid - 1) % PALETTE.length) + PALETTE.length) % PALETTE.length];
}

/** Diagonal stripes in the process colour, used for context-switch time. */
export function hatched(color: string): string {
  return `repeating-linear-gradient(135deg, ${color} 0 4px, #ffffff 4px 8px)`;
}
