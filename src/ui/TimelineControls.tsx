/**
 * Play / pause / step / step back / scrub / speed, as a classic toolbar.
 * Keyboard: Space play/pause, ←/→ step, R/Home reset, End jump to the end (ignored while typing in a field).
 */
import { useEffect } from 'react';
import { SPEEDS, type Playback } from './usePlayback';

interface TimelineControlsProps {
  playback: Playback;
  /** Shown next to the scrub bar, e.g. "Minute 3 of 12". */
  label: string;
}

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
    <div className="flex flex-wrap items-center gap-1.5 border border-[#8fa9d1] bg-[linear-gradient(180deg,#fbfcfe,#e4ecf7)] px-2 py-1.5">
      <button type="button" onClick={pb.reset} disabled={atStart} className="btn" title="Back to the start (R)">
        |◀ Start
      </button>
      <button type="button" onClick={pb.stepBack} disabled={atStart} className="btn" title="One step back (←)">
        ◀ Back
      </button>
      <button
        type="button"
        onClick={pb.togglePlay}
        className={`btn min-w-[84px] ${pb.playing ? 'btn-orange' : 'btn-go'}`}
        title="Play / pause (Space)"
      >
        {pb.playing ? '❚❚ Pause' : atEnd ? '↻ Replay' : '▶ Play'}
      </button>
      <button type="button" onClick={pb.stepForward} disabled={atEnd} className="btn" title="One step forward (→)">
        Step ▶
      </button>
      <button type="button" onClick={pb.toEnd} disabled={atEnd} className="btn" title="Jump to the end (End)">
        End ▶|
      </button>

      <label className="flex min-w-[200px] flex-1 items-center gap-2 text-sm">
        <span className="sr-only">Position</span>
        <input
          type="range"
          min={0}
          max={pb.last}
          value={pb.tick}
          onChange={(e) => pb.setTick(Number(e.target.value))}
          className="w-full cursor-pointer"
          aria-valuetext={label}
        />
        <span className="shrink-0 whitespace-nowrap border border-[#7f9db9] bg-white px-2 py-0.5 font-bold text-slate-900">
          {label}
        </span>
      </label>

      <label className="flex items-center gap-1 text-xs text-slate-800">
        Speed
        <select value={pb.speedIndex} onChange={(e) => pb.setSpeedIndex(Number(e.target.value))} className="bg-white px-1 py-0.5 text-xs">
          {SPEEDS.map((s, i) => (
            <option key={s.label} value={i}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
