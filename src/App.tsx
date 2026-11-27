import { useEffect } from 'react';
import { Home } from './screens/Home';
import { MemoryScreen } from './screens/MemoryScreen';
import { SchedulingScreen } from './screens/SchedulingScreen';
import { PresenterProvider } from './state/presenter';
import type { Route } from './state/route';
import { useHashRoute } from './state/useHashRoute';
import { GlobalShortcuts } from './ui/ShortcutsHelp';

const TITLES: Record<Route, string> = {
  home: 'OS Simulator',
  scheduling: 'Scheduling · OS Simulator',
  memory: 'Memory · OS Simulator',
};

function Screen({ route }: { route: Route }) {
  switch (route) {
    case 'scheduling':
      return <SchedulingScreen />;
    case 'memory':
      return <MemoryScreen />;
    case 'home':
      return <Home />;
  }
}

export default function App() {
  const { route, navKey } = useHashRoute();

  useEffect(() => {
    document.title = TITLES[route];
  }, [route]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [navKey]);

  return (
    <PresenterProvider>
      {/* Remount on navigation so the screen loads the scenario from the new link. */}
      <Screen key={navKey} route={route} />
      <GlobalShortcuts />
    </PresenterProvider>
  );
}
