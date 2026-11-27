import { routeHref } from '../state/route';

interface PlaceholderScreenProps {
  title: string;
}

/** Empty screen shell used until the real Intro / Lab / Challenge screens exist. */
export function PlaceholderScreen({ title }: PlaceholderScreenProps) {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col gap-6 px-6 py-12">
      <a
        href={routeHref('home')}
        className="w-fit font-semibold text-indigo-700 hover:underline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
      >
        ← Home
      </a>
      <h1 className="text-4xl font-extrabold tracking-tight text-slate-900">{title}</h1>
      <p className="text-lg text-slate-600">Coming soon.</p>
    </main>
  );
}
