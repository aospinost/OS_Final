import { Cpu, MemoryStick, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { DEMOS } from '../state/demos';
import { routeHref, type Route } from '../state/route';
import { useSyncHash } from '../state/useSyncHash';
import { HeaderTools } from '../ui/HeaderTools';

interface TopicCardProps {
  route: Route;
  title: string;
  description: string;
  icon: ReactNode;
}

function TopicCard({ route, title, description, icon }: TopicCardProps) {
  return (
    <a
      href={routeHref(route)}
      className="group flex flex-col gap-3 rounded-2xl border-2 border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-400 hover:shadow-md focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
        {icon}
      </span>
      <span className="text-2xl font-bold text-slate-900">{title}</span>
      <span className="text-base text-slate-600">{description}</span>
      <span className="mt-auto font-semibold text-indigo-700 group-hover:underline">Open →</span>
    </a>
  );
}

export function Home() {
  useSyncHash('', []);
  return (
    <div className="min-h-screen">
      <div className="flex justify-end px-4 py-2">
        <HeaderTools hasEditor={false} />
      </div>
      <main className="mx-auto flex max-w-4xl flex-col gap-10 px-6 pt-4 pb-12">
        <header className="flex flex-col gap-3">
          <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">OS Simulator</h1>
          <p className="max-w-2xl text-lg text-slate-600">
            Play with the algorithms an operating system uses to share the CPU and the memory between
            programs, and see why each decision happens.
          </p>
        </header>
        <nav aria-label="Topics" className="grid gap-6 sm:grid-cols-2">
          <TopicCard
            route="scheduling"
            title="Scheduling"
            description="Who gets the CPU next? FCFS, SJF, Round Robin, Priority and multilevel queues."
            icon={<Cpu aria-hidden="true" size={28} />}
          />
          <TopicCard
            route="memory"
            title="Memory"
            description="Where does a program live in RAM? Contiguous allocation, paging and segmentation."
            icon={<MemoryStick aria-hidden="true" size={28} />}
          />
        </nav>
        <section aria-labelledby="demos-title" className="flex flex-col gap-3">
          <h2 id="demos-title" className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <Sparkles aria-hidden="true" size={20} className="text-indigo-600" /> Demo scenarios
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {DEMOS.map((d) => (
              <li key={d.id}>
                <a
                  href={d.href}
                  className="flex h-full flex-col gap-1 rounded-xl border border-slate-200 bg-white p-3 hover:border-indigo-400 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                >
                  <span className="text-xs font-bold tracking-wide text-indigo-700 uppercase">{d.topic}</span>
                  <span className="font-semibold text-slate-900">{d.title}</span>
                  <span className="text-sm text-slate-600">{d.description}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
