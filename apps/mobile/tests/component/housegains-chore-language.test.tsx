import { render, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StickerDashboard } from '@/components/housegains/variants/sticker-dashboard';
import {
  CelebrationScreen,
  ChoreDetailScreen,
} from '@/features/housegains-screens/chore-completion-screens';
import { resolveInstanceChore } from '@/features/housegains-screens/screen-model';
import { CATALOG } from '@/features/household/catalog';
import type * as AppearanceTokens from '@/features/appearance/tokens';
import type { Instance, Member } from '@/features/household';
import type { SupportedLocale } from '@/localization/core';
import type * as HouseGainsCatalog from '@/localization/housegains/catalog';

let mockLocale: SupportedLocale = 'pt-BR';

jest.mock('@/features/appearance', () => {
  const { getThemeTokens } = jest.requireActual<typeof AppearanceTokens>(
    '@/features/appearance/tokens',
  );
  return {
    getThemeTokens,
    useAppearance: () => ({ themeId: 'sticker', tokens: getThemeTokens('sticker') }),
  };
});
jest.mock('@/localization/housegains', () => {
  const { translateHouseGains } = jest.requireActual<typeof HouseGainsCatalog>(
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
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn().mockResolvedValue(null) },
}));

const member: Member = {
  id: 'bia',
  name: 'Bia',
  initials: 'BI',
  color: '#F58BB7',
  role: 'creator',
};
const members: Member[] = [member, { ...member, id: 'edu', name: 'Edu', role: 'member' }];
const template = CATALOG[0];
const { name, icon, category, recurrence, dueTime } = template;
const chore = { ...template, id: 'older-household-kitchen' };
const instance: Instance = {
  id: 'past-kitchen',
  choreId: chore.id,
  choreSnapshot: { name, icon, category, recurrence, dueTime },
  dueAt: '2026-11-14T00:00:00.000Z',
  subtasks: template.subtasks,
  bonusXp: 5,
  assigneeIds: [],
  status: 'done',
  completions: template.subtasks.map((step) => ({
    id: `completion-${step.id}`,
    instanceId: 'past-kitchen',
    subtaskId: step.id,
    memberId: member.id,
    xp: step.xp,
    completedAt: '2026-11-13T11:00:00.000Z',
    isAssist: true,
  })),
  bonusAwards: { bia: 5 },
};

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const people = { members, currentMember: member };
const chores = [chore];

test('Today and detail show Portuguese catalog copy for older household chore IDs', async () => {
  mockLocale = 'pt-BR';
  const open: Instance = { ...instance, status: 'open', completions: [], bonusAwards: {} };
  const today = await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <StickerDashboard
        {...people}
        themeId="sticker"
        household={{
          id: 'home',
          name: 'House',
          icon: '🏠',
          color: '#FFD33D',
          timeZone: 'UTC',
          members,
          invite: { code: 'HG7K2P', expiresAt: '2027-01-01', uses: 0, maxUses: 8, revoked: false },
        }}
        chores={chores}
        instances={[open]}
        weeklyTotals={{}}
        totalXp={0}
        streak={0}
        onOpenInstance={jest.fn()}
        onNavigate={jest.fn()}
      />
    </SafeAreaProvider>,
  );
  expect(
    within(today.getByTestId('housegains.dashboard.chore.past-kitchen')).getByText(
      'Sprint da cozinha',
    ),
  ).toBeTruthy();
  expect(
    within(today.getByTestId('housegains.dashboard.chore.past-kitchen')).getByText(
      /Lavar a louça do jantar/,
    ),
  ).toBeTruthy();
  await today.unmount();

  const detail = await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ChoreDetailScreen
        {...people}
        chore={resolveInstanceChore(open, chores)!}
        householdId="home"
        instance={open}
        hasError={false}
        onBack={jest.fn()}
        onComplete={jest.fn()}
        onUndo={jest.fn()}
      />
    </SafeAreaProvider>,
  );
  expect(detail.getByText(/Tarefa: .*Sprint da cozinha/)).toBeTruthy();
  expect(detail.getByText('Lavar a louça do jantar')).toBeTruthy();
});

const contributorCopy = [
  ['en-US', 'With 1 contributor', 'With 2 contributors'],
  ['pt-BR', 'Com 1 participante', 'Com 2 participantes'],
  ['es-ES', 'Con 1 participante', 'Con 2 participantes'],
  ['fr-FR', 'Avec 1 personne participante', 'Avec 2 personnes participantes'],
  ['de-DE', 'Mit 1 mitwirkenden Person', 'Mit 2 Mitwirkenden'],
  ['it-IT', 'Con 1 partecipante', 'Con 2 partecipanti'],
] as const;

test.each(contributorCopy)(
  '%s renders singular and plural contributor copy',
  async (locale, one, two) => {
    mockLocale = locale;
    // The definition was deleted. Celebration still resolves the catalog defaults from the snapshot.
    const historicalChore = resolveInstanceChore(instance, [])!;
    const props = {
      ...people,
      chore: historicalChore,
      hasError: false,
      onBack: jest.fn(),
      onPostToFeed: jest.fn(),
    };
    const view = await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <CelebrationScreen {...props} instance={instance} />
      </SafeAreaProvider>,
    );
    expect(view.getByText(one)).toBeTruthy();
    if (locale === 'pt-BR') {
      expect(view.getByText('Muito bem, Sprint da cozinha!')).toBeTruthy();
      expect(view.getByText('Lavar a louça do jantar · +20 XP · Ajuda')).toBeTruthy();
    }

    const shared: Instance = {
      ...instance,
      completions: instance.completions.map((completion, index) =>
        index === 0 ? { ...completion, memberId: 'edu' } : completion,
      ),
    };
    await view.rerender(
      <SafeAreaProvider initialMetrics={metrics}>
        <CelebrationScreen {...props} instance={shared} />
      </SafeAreaProvider>,
    );
    expect(view.getByText(two)).toBeTruthy();
  },
);
