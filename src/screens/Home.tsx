import type { ReactNode } from 'react';
import { DEMOS } from '../state/demos';
import { routeHref } from '../state/route';
import { useSyncHash } from '../state/useSyncHash';
import { Panel } from '../ui/Panel';
import { SiteLayout } from '../ui/SiteLayout';
import { Person } from '../ui/scheduling/Person';

/** Small drawing of a memory stick for the Memory card. */
function MemoryArt() {
  return (
    <svg aria-hidden="true" viewBox="0 0 120 60" width="120" height="60">
      <rect x="4" y="10" width="112" height="34" rx="2" fill="#2f7a3a" stroke="#1d4d24" strokeWidth="1.5" />
      {[10, 36, 62, 88].map((x, i) => (
        <rect key={x} x={x} y="16" width="22" height="20" fill={['#60a5fa', '#fbbf24', '#34d399', '#f472b6'][i]} stroke="#222" />
      ))}
      {Array.from({ length: 22 }, (_, i) => (
        <rect key={i} x={8 + i * 5} y="44" width="3" height="8" fill="#e8c35a" />
      ))}
    </svg>
  );
}

function TopicCard({ href, title, text, art }: { href: string; title: string; text: string; art: ReactNode }) {
  return (
    <a href={href} className="box group flex gap-3 p-3 no-underline hover:bg-[#fffbe6] focus-visible:outline-2 focus-visible:outline-[#1f56ac]">
      <div className="flex w-[124px] shrink-0 items-end justify-center">{art}</div>
      <div className="flex flex-col gap-1.5">
        <span className="font-[family-name:var(--font-display)] text-xl font-bold text-[#0033cc] underline">{title}</span>
        <span className="text-sm leading-relaxed text-slate-800">{text}</span>
        <span className="btn btn-go mt-auto w-fit">Start the lab »</span>
      </div>
    </a>
  );
}

export function Home() {
  useSyncHash('', []);
  return (
    <SiteLayout route="home">
      <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_330px]">
        <main className="flex flex-col gap-4">
          <section>
            <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold text-[#123672]">Welcome!</h1>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-800">
              An operating system has to share two things between all the programs on a computer: the <strong>CPU</strong> and
              the <strong>memory</strong>. This site lets you play with the rules it uses and see, step by step, why each
              decision happens. No experience needed: everything starts as an everyday story (a coffee shop, a parking street,
              posters on a wall, boxes on a shelf), and one checkbox shows you the real technical names.
            </p>
          </section>

          <nav aria-label="Topics" className="grid gap-3 xl:grid-cols-2">
            <TopicCard
              href={routeHref('scheduling')}
              title="CPU Scheduling"
              text="Who gets the CPU next? Run a coffee shop with one barista and try FCFS, SJF, Round Robin, Priority and multilevel queues."
              art={
                <span className="flex items-end">
                  <Person color="#fbbf24" label="2" height={52} mood="neutral" />
                  <Person color="#60a5fa" label="1" height={52} />
                  <Person color="#5d8fd6" barista height={60} />
                </span>
              }
            />
            <TopicCard
              href={routeHref('memory')}
              title="Memory Allocation"
              text="Where does a program live in memory? Park cars on a street, hang posters cut into tiles, and stack boxes on a shelf."
              art={<MemoryArt />}
            />
          </nav>

          <Panel title="How to use this simulator">
            <ol className="ml-5 list-decimal text-sm leading-relaxed text-slate-800">
              <li>Pick a topic above, or one of the ready-made demos on the right.</li>
              <li>
                Press <strong>▶ Play</strong> (or use the <strong>Step</strong> buttons) and watch what happens.
              </li>
              <li>Read the narrator: it explains every decision in plain words.</li>
              <li>Change the examples on the left side of each lab and see what changes.</li>
              <li>
                Tick <strong>Show technical names</strong> when you are ready for the real terms.
              </li>
            </ol>
          </Panel>
        </main>

        <aside className="flex flex-col gap-4">
          <Panel title="★ Demo scenarios">
            <ul className="flex flex-col gap-2">
              {DEMOS.map((d) => (
                <li key={d.id} className="text-sm">
                  <span className="mr-1 text-[10px] font-bold text-[#b86200] uppercase">{d.topic}</span>
                  <a href={d.href} className="font-bold">
                    {d.title}
                  </a>
                  <span className="block text-xs leading-snug text-slate-700">{d.description}</span>
                </li>
              ))}
            </ul>
          </Panel>
          <p className="note px-2 py-1.5 text-xs leading-snug text-slate-800">
            <strong>Tip:</strong> every screen has a <em>Copy link</em> button. The link opens exactly what you see, at the
            same step, so you can send a prepared example to a classmate.
          </p>
        </aside>
      </div>
    </SiteLayout>
  );
}
