/**
 * Play / pause / step / step back / scrub / speed
 * (adapted from the legacy simulation controls).
 * Keyboard: Space play/pause, ←/→ step, R/Home reset, End jump to the end (ignored while typing in a field).
 */
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react';
import { useEffect } from 'react';
import { SPEEDS, type Playback } from './usePlayback';

interface TimelineControlsProps {
  playback: Playback;
  /** Shown next to the scrub bar, e.g. "time 3 → 4". */
  label: string;
}

const btn =
  'flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-40';

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName))
  );
}

export function TimelineControls({ playback: pb, label }: TimelineControlsProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      if (e.key === ' ') pb.togglePlay();
      else if (e.key === 'ArrowRight') pb.stepForward();
      else if (e.key === 'ArrowLeft') pb.stepBack();
      else if (e.key === 'r' || e.key === 'R' || e.key === 'Home') pb.reset();
      else if (e.key === 'End') pb.toEnd();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pb]);

  const atStart = pb.tick <= 0;
  const atEnd = pb.tick >= pb.last;

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
      <button
        type="button"
        onClick={pb.reset}
        disabled={atStart}
        className={`${btn} border-slate-300 bg-white text-slate-700 hover:bg-slate-100`}
        title="Back to time 0 (R)"
        aria-label="Reset to time 0"
      >
        <RotateCcw aria-hidden="true" size={16} />
      </button>
      <button
        type="button"
        onClick={pb.stepBack}
        disabled={atStart}
        className={`${btn} border-slate-300 bg-white text-slate-700 hover:bg-slate-100`}
        title="Step back one tick (←)"
      >
        <SkipBack aria-hidden="true" size={16} /> Back
      </button>
      <button
        type="button"
        onClick={pb.togglePlay}
        className={`${btn} min-w-[96px] ${
          pb.playing
            ? 'border-amber-600 bg-amber-500 text-slate-900 hover:bg-amber-400'
            : 'border-emerald-700 bg-emerald-600 text-white hover:bg-emerald-500'
        }`}
        title="Play / pause (Space)"
      >
        {pb.playing ? <Pause aria-hidden="true" size={16} /> : <Play aria-hidden="true" size={16} />}
        {pb.playing ? 'Pause' : atEnd ? 'Replay' : 'Play'}
      </button>
      <button
        type="button"
        onClick={pb.stepForward}
        disabled={atEnd}
        className={`${btn} border-slate-300 bg-white text-slate-700 hover:bg-slate-100`}
        title="Step forward one tick (→)"
      >
        Step <SkipForward aria-hidden="true" size={16} />
      </button>

      <label className="flex min-w-[200px] flex-1 items-center gap-2 text-sm text-slate-700">
        <span className="sr-only">Time</span>
        <input
          type="range"
          min={0}
          max={pb.last}
          value={pb.tick}
          onChange={(e) => pb.setTick(Number(e.target.value))}
          className="w-full cursor-pointer accent-indigo-600"
          aria-valuetext={label}
        />
        <span className="shrink-0 whitespace-nowrap font-mono font-semibold text-slate-900">{label}</span>
      </label>

      <div role="group" aria-label="Speed" className="flex rounded-lg border border-slate-300 bg-slate-100 p-0.5">
        {SPEEDS.map((s, i) => (
          <button
            key={s.label}
            type="button"
            onClick={() => pb.setSpeedIndex(i)}
            aria-pressed={pb.speedIndex === i}
            className={`rounded-md px-2 py-1 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-indigo-600 ${
              pb.speedIndex === i ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-white'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}
