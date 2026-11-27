import type { ReactNode } from 'react';

interface PanelProps {
  title: ReactNode;
  icon?: ReactNode;
  /** Right side of the title bar (badges, toggles). */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** A box with a gradient title bar, used by every Lab panel. */
export function Panel({ title, icon, aside, className = '', children }: PanelProps) {
  return (
    <section className={`box flex flex-col ${className}`}>
      <header className="box-title flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5">
          {icon && (
            <span aria-hidden="true" className="text-[#1f56ac]">
              {icon}
            </span>
          )}
          {title}
        </h2>
        {aside && <div className="font-sans text-xs font-normal text-slate-800">{aside}</div>}
      </header>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-2.5">{children}</div>
    </section>
  );
}
