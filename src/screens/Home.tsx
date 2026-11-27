import { Cpu, MemoryStick } from 'lucide-react';
import type { ReactNode } from 'react';
import { routeHref, type Route } from '../state/route';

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
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center gap-10 px-6 py-12">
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
    </main>
  );
}
