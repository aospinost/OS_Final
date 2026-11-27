/**
 * Global keyboard shortcuts (P presenter, E editor, ? help) and the help
 * dialog listing them. Timeline keys live in TimelineControls.
 */
import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { usePresenter } from '../state/presenter';

export const SHORTCUTS: readonly [keys: string, action: string][] = [
  ['Space', 'Play / pause'],
  ['← / →', 'Step back / forward'],
  ['Home / End', 'Jump to the start / end'],
  ['R', 'Reset to the start'],
  ['P', 'Presenter mode on / off'],
  ['E', 'Show / hide the editor (presenter mode)'],
  ['?', 'This list'],
  ['Esc', 'Close menus and this list'],
];

/** True when the key press belongs to a text field rather than the app. */
export function isTextEntry(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
}

export function GlobalShortcuts() {
  const { togglePresenter, toggleEditor, helpOpen, setHelpOpen } = usePresenter();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTextEntry(e.target)) return;
      if (e.key === 'Escape' && helpOpen) setHelpOpen(false);
      else if (e.key === '?') setHelpOpen(!helpOpen);
      else if (e.key === 'p' || e.key === 'P') togglePresenter();
      else if (e.key === 'e' || e.key === 'E') toggleEditor();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [helpOpen, setHelpOpen, togglePresenter, toggleEditor]);

  useEffect(() => {
    if (helpOpen) closeRef.current?.focus();
  }, [helpOpen]);

  if (!helpOpen) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4" onMouseDown={() => setHelpOpen(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 id="shortcuts-title" className="text-lg font-bold text-slate-900">
            Keyboard shortcuts
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={() => setHelpOpen(false)}
            className="rounded p-1 text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600"
            aria-label="Close"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          {SHORTCUTS.map(([k, a]) => (
            <div key={k} className="contents">
              <dt>
                <kbd className="rounded-md border border-slate-400 bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-900">
                  {k}
                </kbd>
              </dt>
              <dd className="text-slate-800">{a}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-slate-600">Shortcuts are ignored while you type in a field.</p>
      </div>
    </div>
  );
}
