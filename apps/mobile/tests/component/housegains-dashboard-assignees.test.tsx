import { fireEvent, render, within } from '@testing-library/react-native';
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
let mockLocale: Catalog.HouseGainsLocale = 'en-US';
jest.mock('@/features/appearance', () => {
  const { getThemeTokens } = jest.requireActual<typeof ThemeTokens>('@/features/appearance/tokens');
  return {
    getThemeTokens,
    useAppearance: () => ({ themeId: mockThemeId, tokens: getThemeTokens(mockThemeId) }),
  };
});
jest.mock('@/localization/housegains', () => {
  const { translateHouseGains } = jest.requireActual<typeof Catalog>(
    '@/localization/housegains/catalog',
  );
  return {
    useHouseGainsTranslation: () => ({
      locale: mockLocale,
      t: (key: string, params?: Record<string, string | number>) =>
        translateHouseGains(mockLocale, key, params),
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

describe('Portuguese Arcade routine card progress', () => {
  beforeEach(() => {
    mockThemeId = 'arcade';
    mockLocale = 'pt-BR';
  });

  afterEach(() => {
    mockLocale = 'en-US';
  });

  test.each([
    { done: 0, total: 1, label: '0 de 1 concluída' },
    { done: 1, total: 1, label: '1 de 1 concluída' },
    { done: 1, total: 2, label: '1 de 2 concluídas' },
  ])('renders "$label" inside the routine card', async ({ done, total, label }) => {
    const [routine, otherRoutine] = instances;
    const [step] = routine.subtasks;
    const twoSteps = [step, { ...step, id: 'dry', name: 'Dry', position: 1 }];
    const instance: DashboardProps['instances'][number] = {
      ...routine,
      subtasks: total === 1 ? [step] : twoSteps,
      completions:
        done === 0
          ? []
          : [
              {
                id: 'wipe-completion',
                instanceId: routine.id,
                subtaskId: step.id,
                memberId: member.id,
                xp: step.xp,
                completedAt: '2999-11-13T20:00:00.000Z',
                isAssist: false,
              },
            ],
    };
    const anotherInstance = {
      ...otherRoutine,
      subtasks: twoSteps,
    };
    const view = await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <ArcadeDashboard {...props} themeId="arcade" instances={[instance, anotherInstance]} />
      </SafeAreaProvider>,
    );

    const card = within(view.getByTestId(`housegains.dashboard.chore.${instance.id}`));
    expect(card.getByText(label)).toBeTruthy();
    expect(view.getByText(`${done} de ${total + 2} concluídas`)).toBeTruthy();
  });
});

test.each([
  ['arcade', ArcadeDashboard],
  ['sticker', StickerDashboard],
  ['soft', SoftDashboard],
] as const)(
  '%s opens one shared next step without hiding other work',
  async (themeId, Dashboard) => {
    mockThemeId = themeId;
    const onOpenInstance = jest.fn();
    const onInvite = jest.fn();
    const onStarter = jest.fn();
    const dashboard = (changes: Partial<DashboardProps>) => (
      <SafeAreaProvider initialMetrics={metrics}>
        <Dashboard
          {...props}
          themeId={themeId}
          instances={instances}
          onInvite={onInvite}
          onStarter={onStarter}
          onOpenInstance={onOpenInstance}
          {...changes}
        />
      </SafeAreaProvider>
    );
    const view = await render(dashboard({}));
    const next = view.getByTestId('housegains.today.next');
    expect(within(next).getByText('Wipe')).toBeTruthy();
    await fireEvent.press(next);
    expect(onOpenInstance).toHaveBeenCalledWith('shared');
    expect(view.queryByTestId('housegains.today.invite')).toBeNull();
    expect(view.getByTestId('housegains.dashboard.chore.other')).toBeTruthy();
    await view.rerender(dashboard({ members: [member], instances: [], workUnavailable: true }));
    expect(view.queryByTestId('housegains.today.starter')).toBeNull();
    await view.rerender(dashboard({ members: [member], instances: [] }));
    await fireEvent.press(view.getByTestId('housegains.today.invite'));
    await fireEvent.press(view.getByTestId('housegains.today.starter'));
    expect(onInvite).toHaveBeenCalledTimes(1);
    expect(onStarter).toHaveBeenCalledTimes(1);
    expect(view.queryByTestId('housegains.today.finished')).toBeNull();
    const done = {
      ...instances[0],
      status: 'done' as const,
      completions: [
        {
          id: 'receipt',
          instanceId: 'yours',
          subtaskId: 'wipe',
          memberId: 'me',
          xp: 10,
          completedAt: '2026-12-28T12:00:00Z',
          isAssist: false,
        },
      ],
    };
    await view.rerender(dashboard({ instances: [done] }));
    expect(view.getByTestId('housegains.today.finished')).toBeTruthy();
    await view.rerender(dashboard({ instances: [instances[0]] }));
    expect(view.queryByTestId('housegains.today.finished')).toBeNull();
  },
);
