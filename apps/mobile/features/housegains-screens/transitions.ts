import type { HouseGainsScreen } from './screen-types';

export type Route = HouseGainsScreen['name'];
export type Motion = 'forward' | 'back' | 'fade' | 'none';

// Each page declares where its Back, Cancel and Save actions can return.
// Keeping this exhaustive forces new destinations to choose their return path.
const returns: Record<Route, readonly Route[]> = {
  'theme-picker': [],
  'create-household': ['theme-picker'],
  catalog: ['create-household', 'chore-list', 'today', 'settings'],
  invite: ['catalog', 'today', 'settings'],
  assignments: ['invite'],
  join: ['create-household', 'catalog', 'today'],
  today: [],
  feed: [],
  ranks: [],
  settings: [],
  wallet: ['today'],
  streak: ['wallet', 'today'],
  reports: ['settings'],
  'household-edit': ['settings'],
  'delete-account': ['create-household', 'settings'],
  'chore-list': ['today', 'settings'],
  'chore-detail': ['today'],
  celebration: ['today'],
  builder: ['catalog', 'chore-list'],
  'catalog-detail': ['catalog', 'chore-list'],
};

// Add opens management, not a fifth persistent tab.
export const tabs: readonly Route[] = ['today', 'feed', 'ranks', 'settings'];

export function transitionFor(from: Route | null, to: Route | null): Motion {
  if (from === to) return 'none';
  if (!from || !to) return 'fade';
  if (
    (from === 'chore-detail' && to === 'celebration') ||
    (from === 'celebration' && to === 'chore-detail') ||
    (from === 'settings' && to === 'create-household')
  )
    return 'fade';
  if (tabs.includes(from) && tabs.includes(to)) {
    return tabs.indexOf(from) < tabs.indexOf(to) ? 'forward' : 'back';
  }
  return returns[from].includes(to) ? 'back' : 'forward';
}
