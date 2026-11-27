/**
 * The frame around every screen: glossy banner, navigation tabs, a page
 * heading bar with the screen's own tools, and a footer.
 */
import type { ReactNode } from 'react';
import { routeHref, type Route } from '../state/route';
import { CopyLinkButton, DemoMenu } from './HeaderTools';

const NAV: readonly { route: Route; label: string }[] = [
  { route: 'home', label: 'Home' },
  { route: 'scheduling', label: 'CPU Scheduling' },
  { route: 'memory', label: 'Memory Allocation' },
];

/** A little drawn chip, the site logo. */
function Logo() {
  return (
    <svg aria-hidden="true" width="44" height="44" viewBox="0 0 44 44" className="shrink-0 drop-shadow">
      {[10, 18, 26, 34].map((p) => (
        <g key={p} stroke="#e6eefb" strokeWidth="2">
          <line x1={p} y1="2" x2={p} y2="8" />
          <line x1={p} y1="36" x2={p} y2="42" />
          <line x1="2" y1={p} x2="8" y2={p} />
          <line x1="36" y1={p} x2="42" y2={p} />
        </g>
      ))}
      <rect x="7" y="7" width="30" height="30" rx="3" fill="url(#chip)" stroke="#0f346e" />
      <defs>
        <linearGradient id="chip" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd27a" />
          <stop offset="1" stopColor="#f28100" />
        </linearGradient>
      </defs>
      <text x="22" y="27" textAnchor="middle" fontFamily="Trebuchet MS, sans-serif" fontWeight="bold" fontSize="12" fill="#5a2d00">
        OS
      </text>
    </svg>
  );
}

interface SiteLayoutProps {
  route: Route;
  /** Heading of the page bar. Omitted on the home page. */
  title?: ReactNode;
  /** Controls on the right of the page bar. */
  tools?: ReactNode;
  children: ReactNode;
}

export function SiteLayout({ route, title, tools, children }: SiteLayoutProps) {
  return (
    <div className="page">
      <header className="banner flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
        <a href={routeHref('home')} className="flex items-center gap-3 text-white no-underline">
          <Logo />
          <span className="flex flex-col">
            <span className="banner-title text-[1.75rem] leading-none">OS Simulator</span>
            <span className="text-xs text-[#dbe7f8]">Interactive lessons on CPU scheduling and memory allocation</span>
          </span>
        </a>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <DemoMenu />
          <CopyLinkButton />
        </div>
      </header>

      <nav aria-label="Sections" className="navbar flex flex-wrap">
        {NAV.map((n) => (
          <a key={n.route} href={routeHref(n.route)} className="navtab" aria-current={route === n.route ? 'page' : undefined}>
            {n.label}
          </a>
        ))}
      </nav>

      {title && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-[#c8d6ea] bg-[#f4f7fb] px-3 py-1.5">
          <h1 className="font-[family-name:var(--font-display)] text-xl font-bold text-[#123672]">{title}</h1>
          {tools && <div className="ml-auto flex flex-wrap items-center gap-3 text-sm">{tools}</div>}
        </div>
      )}

      <div className="flex-1">{children}</div>

      <footer className="border-t border-[#c8d6ea] bg-[#f4f7fb] px-4 py-2 text-center text-[11px] text-slate-600">
        OS Simulator · Operating Systems final project · Universidad del Rosario · Best viewed at 1280×720 or larger
      </footer>
    </div>
  );
}

/** "Show technical names" checkbox, shared by the labs. */
export function TechnicalToggle({ technical, onChange }: { technical: boolean; onChange: (b: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-1.5 text-sm text-slate-800">
      <input type="checkbox" checked={technical} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4" />
      Show technical names
    </label>
  );
}
