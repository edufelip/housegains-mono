import { useState, type ReactElement } from 'react';
import { Page, TabMotion } from '@/components/housegains/transition';
import { tabs, transitionFor, type Motion, type Route } from './transitions';

// Track the rendered surface as well as the route. A retry, missing record or
// delayed receipt can replace the screen without a navigation event.
export function RouteFrame({ route, children }: { route: Route | null; children: ReactElement }) {
  const surface = children.type;
  const [frame, setFrame] = useState<{
    route: Route | null;
    surface: typeof surface;
    motion: Motion;
    tabChange: boolean;
    key: number;
  }>({ route, surface, motion: 'none', tabChange: false, key: 0 });
  if (frame.route !== route || frame.surface !== surface) {
    const tabChange = !!(
      route &&
      frame.route &&
      frame.route !== route &&
      tabs.includes(route) &&
      tabs.includes(frame.route)
    );
    setFrame({
      route,
      surface,
      tabChange,
      motion: frame.route === route ? 'fade' : transitionFor(frame.route, route),
      key: frame.key + 1,
    });
  }
  const betweenTabs = frame.tabChange;
  return (
    <TabMotion.Provider value={betweenTabs ? frame.motion : 'none'}>
      <Page key={frame.key} motion={betweenTabs ? 'none' : frame.motion}>
        {children}
      </Page>
    </TabMotion.Provider>
  );
}
