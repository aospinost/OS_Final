/**
 * Right side of every screen header: demo scenarios, copy link, presenter
 * mode, and keyboard help.
 */
import { Check, ChevronDown, Keyboard, Link2, MonitorPlay, PanelLeft, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DEMOS } from '../state/demos';
import { usePresenter } from '../state/presenter';

const btn =
  'flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600';
const plain = `${btn} border-slate-300 bg-white text-slate-800 hover:bg-slate-100`;

export function DemoMenu() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const firstLink = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!open) return;
    firstLink.current?.focus();
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        rootRef.current?.querySelector('button')?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const topics = ['Scheduling', 'Memory'] as const;
  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="demo-menu"
        className={`${btn} border-indigo-700 bg-indigo-600 text-white hover:bg-indigo-500`}
      >
        <Sparkles aria-hidden="true" size={15} /> Demo scenarios <ChevronDown aria-hidden="true" size={14} />
      </button>
      {open && (
        <nav
          id="demo-menu"
          aria-label="Demo scenarios"
          className="absolute right-0 z-50 mt-1 w-[min(92vw,420px)] rounded-xl border border-slate-300 bg-white p-2 shadow-xl"
        >
          {topics.map((topic) => (
            <section key={topic} className="py-1">
              <h3 className="px-2 pb-1 text-xs font-bold tracking-wide text-slate-500 uppercase">{topic}</h3>
              <ul className="flex flex-col">
                {DEMOS.filter((d) => d.topic === topic).map((d, i) => (
                  <li key={d.id}>
                    <a
                      ref={topic === 'Scheduling' && i === 0 ? firstLink : undefined}
                      href={d.href}
                      onClick={() => setOpen(false)}
                      className="block rounded-lg px-2 py-1.5 hover:bg-indigo-50 focus-visible:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-600"
                    >
                      <span className="block text-sm font-semibold text-slate-900">{d.title}</span>
                      <span className="block text-xs leading-snug text-slate-600">{d.description}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
      )}
    </div>
  );
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for browsers that block the async clipboard API.
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

export function CopyLinkButton() {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const fallbackRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state !== 'copied') return;
    const id = window.setTimeout(() => setState('idle'), 2000);
    return () => window.clearTimeout(id);
  }, [state]);

  useEffect(() => {
    if (state === 'failed') fallbackRef.current?.select();
  }, [state]);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={async () => setState((await copyText(window.location.href)) ? 'copied' : 'failed')}
        className={plain}
        title="Copy a link that opens exactly this scenario, at this step"
      >
        {state === 'copied' ? <Check aria-hidden="true" size={15} className="text-emerald-700" /> : <Link2 aria-hidden="true" size={15} />}
        <span aria-live="polite">{state === 'copied' ? 'Copied!' : 'Copy link'}</span>
      </button>
      {state === 'failed' && (
        // The browser blocked the clipboard: show the link, selected, so Ctrl+C works.
        <div className="absolute right-0 z-50 mt-1 w-[min(92vw,460px)] rounded-xl border border-slate-300 bg-white p-2 shadow-xl">
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            The browser blocked copying. Press Ctrl+C (⌘C) to copy this link:
            <input
              ref={fallbackRef}
              readOnly
              value={window.location.href}
              onBlur={() => setState('idle')}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setState('idle');
              }}
              className="rounded-md border border-slate-300 px-2 py-1 font-mono text-xs font-normal text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-600"
            />
          </label>
        </div>
      )}
    </div>
  );
}

export function HeaderTools({ hasEditor = true }: { hasEditor?: boolean }) {
  const { presenter, togglePresenter, showEditor, toggleEditor, setHelpOpen } = usePresenter();
  return (
    <div className="ml-auto flex flex-wrap items-center gap-2">
      <DemoMenu />
      <CopyLinkButton />
      {presenter && hasEditor && (
        <button type="button" onClick={toggleEditor} aria-pressed={showEditor} className={plain} title="Show or hide the editor (E)">
          <PanelLeft aria-hidden="true" size={15} /> {showEditor ? 'Hide editor' : 'Show editor'}
        </button>
      )}
      <button
        type="button"
        onClick={togglePresenter}
        aria-pressed={presenter}
        className={presenter ? `${btn} border-amber-600 bg-amber-400 text-slate-950 hover:bg-amber-300` : plain}
        title="Presenter mode: large text, high contrast (P)"
      >
        <MonitorPlay aria-hidden="true" size={15} /> {presenter ? 'Exit presenter' : 'Presenter'}
      </button>
      <button type="button" onClick={() => setHelpOpen(true)} className={plain} title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">
        <Keyboard aria-hidden="true" size={15} />
      </button>
    </div>
  );
}
