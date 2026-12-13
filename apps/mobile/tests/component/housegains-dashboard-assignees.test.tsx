import { render, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ArcadeDashboard } from '@/components/housegains/variants/arcade-dashboard';
import { SoftDashboard } from '@/components/housegains/variants/soft-dashboard';
import { StickerDashboard } from '@/components/housegains/variants/sticker-dashboard';
import type * as ThemeTokens from '@/features/appearance/tokens';
import type { DashboardProps } from '@/features/housegains-screens/screen-types';
import type * as Catalog from '@/localization/housegains/catalog';
import type * as ReactModule from 'react';
import type * as ReactNative from 'react-native';

let mockThemeId: DashboardProps['themeId'];
jest.mock('@/features/appearance', () => {
  const { getThemeTokens } = jest.requireActual<typeof ThemeTokens>('@/features/appearance/tokens');
  return {
    getThemeTokens,
    useAppearance: () => ({ themeId: mockThemeId, tokens: getThemeTokens(mockThemeId) }),
  };
});
jest.mock('@/localization/housegains', () => {
  const { translateHouseGains } = jest.requireActual<typeof Catalog>('@/localization/housegains/catalog');
  return {
    useHouseGainsTranslation: () => ({
      locale: 'en-US',
      t: (key: string, params?: Record<string, string | number>) =>
        translateHouseGains('en-US', key, params),
    }),
  };
});
jest.mock('@expo/vector-icons', () => {
  const React = jest.requireActual<typeof ReactModule>('react');
  const { Text } = jest.requireActual<typeof ReactNative>('react-native');
  return { Ionicons: ({ name }: { name: string }) => React.createElement(Text, null, name) };
});
const member = {
  id: 'me',
  name: 'Edu',
  initials: 'ED',
  color: '#FFD33D',
  role: 'creator' as const,
};
const members = [member, { ...member, id: 'other' }, { ...member, id: 'bia', name: 'Bia' }];
const props: DashboardProps = {
  themeId: 'soft',
  household: {
    id: 'home',
    name: 'House',
    icon: '🏠',
    color: '#FFD33D',
    timeZone: 'UTC',
    members,
    invite: { code: 'HG7K2P', expiresAt: '2027-01-01', uses: 0, maxUses: 8, revoked: false },
  },
  members,
  currentMember: member,
  chores: [],
  instances: [],
  weeklyTotals: { me: 320 },
  weeklyGoalXp: 400,
  totalXp: 320,
  streak: 0,
  onOpenInstance: jest.fn(),
  onNavigate: jest.fn(),
};
const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const assignmentCases = [
  { id: 'yours', assigneeIds: ['me'], label: 'Yours' },
  { id: 'other', assigneeIds: ['other'], label: 'Assigned to Edu' },
  { id: 'shared', assigneeIds: ['me', 'other', 'bia'], label: 'Assigned to Edu, Edu, Bia' },
  { id: 'open', assigneeIds: [], label: 'Open to anyone' },
];

const instances: DashboardProps['instances'] = assignmentCases.map(({ id, assigneeIds }) => ({
  id,
  choreId: id,
  dueAt: '2999-11-13T21:00:00.000Z',
  subtasks: [{ id: 'wipe', name: 'Wipe', xp: 10, position: 0 }],
  bonusXp: 0,
  assigneeIds,
  status: 'open',
  completions: [],
  bonusAwards: {},
  choreSnapshot: {
    name: 'Dishes',
    icon: '🍽️',
    category: 'kitchen',
    recurrence: 'daily',
    dueTime: '21:00',
  },
}));

test.each([
  ['arcade', ArcadeDashboard],
  ['sticker', StickerDashboard],
  ['soft', SoftDashboard],
] as const)('%s renders all four assignee states using member IDs', async (themeId, Dashboard) => {
  mockThemeId = themeId;
  const view = await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <Dashboard {...props} themeId={themeId} instances={instances} />
    </SafeAreaProvider>,
  );

  for (const { id, label } of assignmentCases) {
    const card = within(view.getByTestId(`housegains.dashboard.chore.${id}`));
    expect(card.getByText(label)).toBeTruthy();
    expect(card.queryByText(/Helped by/)).toBeNull();
  }
});
