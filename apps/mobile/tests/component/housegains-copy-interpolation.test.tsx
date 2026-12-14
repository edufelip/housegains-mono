import { render, within } from '@testing-library/react-native';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useAppearance } from '@/features/appearance';
import { ChoreListScreen } from '@/features/housegains-screens/chore-management-screens';
import { HouseGainsSettingsScreen } from '@/features/housegains-screens/main-tab-screens';
import { LocaleProvider } from '@/localization/locale-context';
import type { Chore, Household, Member } from '@/features/household';
import type { ReactNode } from 'react';

let mockLocale: string;

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn((key: string) =>
      Promise.resolve(key === 'app.language.override' ? mockLocale : null),
    ),
  },
}));

const admin: Member = { id: 'ana', name: 'Ana', initials: 'AN', color: '#FFD33D', role: 'admin' };
const member: Member = { ...admin, id: 'ben', name: 'Ben', initials: 'BE', role: 'member' };
const creator: Member = { ...admin, id: 'lee', name: 'Lee', initials: 'LE', role: 'creator' };
const household: Household = {
  id: 'household-1',
  name: 'Willow House',
  icon: '🏠',
  color: '#FFD33D',
  members: [creator, admin, member],
  invite: {
    code: 'ABC234',
    expiresAt: '2030-01-01T00:00:00.000Z',
    uses: 0,
    maxUses: 8,
    revoked: false,
  },
};

const oneStep: Chore = {
  id: 'feed-dog',
  name: 'Feed the dog',
  icon: '🐾',
  category: 'pets',
  subtasks: [{ id: 'feed', name: 'Put out food', xp: 10, position: 0 }],
  bonusXp: 0,
  assigneeIds: [],
  recurrence: 'daily',
  dueTime: '21:00',
  isActive: true,
};
const multipleSteps: Chore = {
  ...oneStep,
  id: 'dog-care',
  name: 'Take care of the dog',
  subtasks: [...oneStep.subtasks, { id: 'water', name: 'Refill water', xp: 15, position: 1 }],
  bonusXp: 5,
};

function HydrationProbe() {
  const { hydrated } = useAppearance();
  return hydrated ? <Text testID="appearance-ready" /> : null;
}

function Providers({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, bottom: 0, left: 0, right: 0 },
      }}
    >
      <LocaleProvider>
        <ThemeProvider>
          <HydrationProbe />
          {children}
        </ThemeProvider>
      </LocaleProvider>
    </SafeAreaProvider>
  );
}

describe.each([
  ['en-US', 'Household admin', 'Member', 'subtask', 'subtasks'],
  ['pt-BR', 'Admin da casa', 'Pessoa participante', 'etapa', 'etapas'],
  ['es-ES', 'Admin del hogar', 'Miembro', 'paso', 'pasos'],
  ['fr-FR', 'Admin du foyer', 'Membre', 'étape', 'étapes'],
  ['de-DE', 'Haushalts-Admin', 'Mitglied', 'Teilschritt', 'Teilschritte'],
  ['it-IT', 'Admin della casa', 'Membro', 'passaggio', 'passaggi'],
])(
  '%s copy interpolation',
  (locale, adminLabel, memberLabel, singularStepLabel, pluralStepLabel) => {
    beforeEach(() => {
      mockLocale = locale;
    });

    it.each([
      { currentMember: admin, label: adminLabel },
      { currentMember: member, label: memberLabel },
    ])(
      'shows the current $currentMember.role role in the household summary',
      async ({ currentMember, label }) => {
        const view = await render(
          <Providers>
            <HouseGainsSettingsScreen
              currentMember={currentMember}
              hasError={false}
              household={household}
              onDeleteAccount={jest.fn()}
              onEditHousehold={jest.fn()}
              onError={jest.fn()}
              onLeftHousehold={jest.fn()}
              onNavigate={jest.fn()}
              onOpenChores={jest.fn()}
              onOpenInvite={jest.fn()}
              onOpenReports={jest.fn()}
              onSelectTheme={jest.fn()}
              onSetMemberRole={jest.fn()}
              openDisputeCount={0}
            />
          </Providers>,
        );

        await view.findByTestId('appearance-ready');
        expect(await view.findByText(`Willow House · ${label}`)).toBeTruthy();
        expect(view.queryByText(/\{role\}/)).toBeNull();
      },
    );

    it('shows the step count and total XP on each chore card', async () => {
      const view = await render(
        <Providers>
          <ChoreListScreen
            chores={[oneStep, multipleSteps]}
            currentMember={member}
            hasError={false}
            household={household}
            members={household.members}
            onAddCatalog={jest.fn()}
            onAssign={jest.fn()}
            onBack={jest.fn()}
            onBuildCustom={jest.fn()}
            onDelete={jest.fn()}
            onEdit={jest.fn()}
            onPause={jest.fn()}
          />
        </Providers>,
      );

      await view.findByTestId('appearance-ready');
      const oneStepCard = within(view.getByTestId('housegains.chores.item.feed-dog'));
      const multipleStepsCard = within(view.getByTestId('housegains.chores.item.dog-care'));
      expect(await oneStepCard.findByText(`1 ${singularStepLabel} · 10 XP`)).toBeTruthy();
      expect(multipleStepsCard.getByText(`2 ${pluralStepLabel} · 30 XP`)).toBeTruthy();
      if (locale === 'pt-BR') {
        expect(view.getByTestId('housegains.chores.status.active')).toHaveTextContent(
          '2 tarefas ativas',
        );
        expect(view.getByTestId('housegains.chores.status.paused')).toHaveTextContent(
          '0 tarefa pausada',
        );
      }
      expect(view.queryByText(/\{subtasks\}/)).toBeNull();
    });
  },
);
