/**
 * Banner tools on every screen: the demo scenarios menu and "Copy link".
 */
import { useEffect, useRef, useState } from 'react';
import { DEMOS } from '../state/demos';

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
        className="btn btn-orange"
      >
        ★ Demo scenarios ▾
      </button>
      {open && (
        <nav
          id="demo-menu"
          aria-label="Demo scenarios"
          className="absolute right-0 z-50 mt-1 w-[min(92vw,420px)] border border-[#6d8fc4] bg-white text-slate-900 shadow-xl"
        >
          {topics.map((topic) => (
            <section key={topic}>
              <h3 className="box-title">{topic}</h3>
              <ul className="flex flex-col p-1">
                {DEMOS.filter((d) => d.topic === topic).map((d, i) => (
                  <li key={d.id}>
                    <a
                      ref={topic === 'Scheduling' && i === 0 ? firstLink : undefined}
                      href={d.href}
                      onClick={() => setOpen(false)}
                      className="block px-2 py-1 no-underline hover:bg-[#ffffcc] focus-visible:bg-[#ffffcc] focus-visible:outline-1 focus-visible:outline-[#1f56ac]"
                    >
                      <span className="block text-sm font-bold text-[#0033cc] underline">{d.title}</span>
                      <span className="block text-xs leading-snug text-slate-700">{d.description}</span>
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
        className="btn"
        title="Copy a link that opens exactly this scenario, at this step"
      >
        <span aria-live="polite">{state === 'copied' ? '✔ Copied!' : 'Copy link'}</span>
      </button>
      {state === 'failed' && (
        // The browser blocked the clipboard: show the link, selected, so Ctrl+C works.
        <div className="absolute right-0 z-50 mt-1 w-[min(92vw,460px)] border border-[#6d8fc4] bg-white p-2 text-slate-900 shadow-xl">
          <label className="flex flex-col gap-1 text-xs font-bold">
            The browser blocked copying. Press Ctrl+C (⌘C) to copy this link:
            <input
              ref={fallbackRef}
              type="text"
              readOnly
              value={window.location.href}
              onBlur={() => setState('idle')}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setState('idle');
              }}
              className="px-2 py-1 font-mono text-xs font-normal"
            />
          </label>
        </div>
      )}
    </div>
  );
}
