import { useEffect } from 'react';
import { Home } from './screens/Home';
import { MemoryScreen } from './screens/MemoryScreen';
import { SchedulingScreen } from './screens/SchedulingScreen';
import type { Route } from './state/route';
import { useHashRoute } from './state/useHashRoute';

const TITLES: Record<Route, string> = {
  home: 'OS Simulator',
  scheduling: 'Scheduling · OS Simulator',
  memory: 'Memory · OS Simulator',
};

export default function App() {
  const route = useHashRoute();

  useEffect(() => {
    document.title = TITLES[route];
    window.scrollTo(0, 0);
  }, [route]);

  switch (route) {
    case 'scheduling':
      return <SchedulingScreen />;
    case 'memory':
      return <MemoryScreen />;
    case 'home':
      return <Home />;
  }
}
