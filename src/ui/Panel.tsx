import type { ReactNode } from 'react';

interface PanelProps {
  title: ReactNode;
  icon?: ReactNode;
  /** Right side of the header (badges, toggles). */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** White card with a small header, used by every Lab panel. */
export function Panel({ title, icon, aside, className = '', children }: PanelProps) {
  return (
    <section className={`flex min-w-0 flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm ${className}`}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800">
          {icon && (
            <span aria-hidden="true" className="text-indigo-600">
              {icon}
            </span>
          )}
          {title}
        </h2>
        {aside}
      </header>
      {children}
    </section>
  );
}
