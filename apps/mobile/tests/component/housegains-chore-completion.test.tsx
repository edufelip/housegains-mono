import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { useSyncExternalStore } from 'react';
import { DeviceEventEmitter, Dimensions, View } from 'react-native';
import { APPEARANCE_STORAGE_KEY, getThemeTokens, ThemeProvider } from '@/features/appearance';
import {
  CelebrationScreen,
  ChoreDetailScreen,
} from '@/features/housegains-screens/chore-completion-screens';
import { LocaleProvider } from '@/localization/locale-context';
import type { Chore, Instance, Member } from '@/features/household';

const mockStorage: Record<string, string> = {};

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn((key: string) => Promise.resolve(mockStorage[key] ?? null)),
    setItem: jest.fn((key: string, value: string) => {
      mockStorage[key] = value;
      return Promise.resolve();
    }),
    removeItem: jest.fn((key: string) => {
      delete mockStorage[key];
      return Promise.resolve();
    }),
  },
}));

const members: Member[] = [
  { id: 'bia', name: 'Bia', initials: 'BI', color: '#F58BB7', role: 'member' },
  { id: 'rafa', name: 'Rafa', initials: 'RA', color: '#25DDA3', role: 'member' },
  { id: 'edu', name: 'Edu', initials: 'ED', color: '#FFD33D', role: 'creator' },
];

const currentMember = members[2];

function isDisabled(node: { props: unknown }): boolean {
  const props = node.props as { accessibilityState?: { disabled?: boolean } };
  return props.accessibilityState?.disabled === true;
}

const chore: Chore = {
  id: 'dog-care',
  name: 'Take care of the dog',
  icon: '🐕',
  category: 'home',
  subtasks: [
    { id: 'feed', name: 'Feed', xp: 10, position: 0 },
    { id: 'walk', name: 'Walk', xp: 20, position: 1 },
    { id: 'paws', name: 'Wash paws', xp: 15, position: 2 },
  ],
  bonusXp: 15,
  assigneeIds: ['bia', 'rafa'],
  recurrence: 'daily',
  dueTime: '21:00',
  isActive: true,
};

const openInstance: Instance = {
  id: 'dog-care-today',
  choreId: chore.id,
  dueAt: '2026-11-14T00:00:00.000Z',
  subtasks: chore.subtasks,
  bonusXp: chore.bonusXp,
  assigneeIds: chore.assigneeIds,
  status: 'open',
  completions: [],
  bonusAwards: {},
};

async function renderWithTheme(element: React.ReactElement) {
  return render(<ThemeProvider>{element}</ThemeProvider>);
}

describe('HouseGains chore completion screens', () => {
  // Pin the clock before the fixture's dueAt so the chore stays open on any real date.
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-11-13T12:00:00.000Z') });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  test.each(['arcade', 'sticker', 'soft'] as const)(
    '%s reflows both mounted clients and restores their progress from a single undo',
    async (themeId) => {
      mockStorage[APPEARANCE_STORAGE_KEY] = JSON.stringify({ version: 1, themeId });
      mockStorage['app.language.override'] = 'pt-BR';
      const originalDimensions = {
        window: Dimensions.get('window'),
        screen: Dimensions.get('screen'),
      };
      const defaultWindow = { width: 375, height: 667, fontScale: 1, scale: 2 };
      const tokens = getThemeTokens(themeId);
      const sprint: Chore = {
        ...chore,
        name: 'Sprint da cozinha',
        subtasks: [
          { ...chore.subtasks[0], name: 'Lavar a louça do jantar' },
          { ...chore.subtasks[1], name: 'Limpar bancadas e pia' },
        ],
      };
      const instance: Instance = {
        ...openInstance,
        status: 'partial',
        subtasks: sprint.subtasks,
        completions: [
          {
            id: 'sprint-first',
            instanceId: openInstance.id,
            subtaskId: 'feed',
            memberId: currentMember.id,
            xp: 10,
            completedAt: new Date().toISOString(),
            isAssist: false,
          },
        ],
      };

      let snapshot = instance;
      const listeners = new Set<() => void>();
      const subscribe = (listener: () => void) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      };
      const getSnapshot = () => snapshot;
      const undo = jest.fn(async (instanceId: string, subtaskId: string) => {
        if (snapshot.id !== instanceId) throw new Error('Unexpected instance');
        const completions = snapshot.completions.filter((entry) => entry.subtaskId !== subtaskId);
        snapshot = {
          ...snapshot,
          completions,
          status: completions.length ? 'partial' : 'open',
        };
        for (const listener of listeners) listener();
      });
      const observerUndo = jest.fn();

      function Client({ member, onUndo }: { member: Member; onUndo: typeof undo }) {
        const liveInstance = useSyncExternalStore(subscribe, getSnapshot);
        return (
          <View testID={`client.${member.id}`}>
            <ChoreDetailScreen
              householdId="household-1"
              chore={sprint}
              currentMember={member}
              hasError={false}
              instance={liveInstance}
              notice={
                liveInstance !== instance && member.id !== currentMember.id ? 'updated' : undefined
              }
              members={members}
              onBack={jest.fn()}
              onComplete={jest.fn()}
              onUndo={onUndo}
            />
          </View>
        );
      }

      try {
        DeviceEventEmitter.emit('didUpdateDimensions', { window: defaultWindow });
        const view = await renderWithTheme(
          <LocaleProvider>
            <Client member={currentMember} onUndo={undo} />
            <Client member={members[0]} onUndo={observerUndo} />
          </LocaleProvider>,
        );
        const actor = within(view.getByTestId(`client.${currentMember.id}`));
        const observer = within(view.getByTestId(`client.${members[0].id}`));
        const clients = [actor, observer];
        const titles = await Promise.all(
          clients.map((client) =>
            client.findByRole('header', { name: /Tarefa:.*Sprint da cozinha/ }),
          ),
        );
        const getSummary = (client: typeof actor) =>
          client.getByTestId('housegains.choreDetail.subtask.walk.summary');
        const summaries = clients.map(getSummary);
        const initialProgress = '1 de 2 etapas concluídas';
        const totalXp = sprint.subtasks.reduce((total, step) => total + step.xp, 0);
        const completionXp = instance.completions[0].xp;
        for (const [index, client] of clients.entries()) {
          expect(titles[index]).toHaveStyle({ fontSize: tokens.type.title.fontSize });
          expect(summaries[index]).toHaveStyle({ flexDirection: 'row' });
          expect(client.getByRole('progressbar', { name: initialProgress })).toHaveProp(
            'accessibilityValue',
            { min: 0, max: 2, now: 1 },
          );
          expect(client.getByText(`${completionXp} de ${totalXp} XP ganhos`)).toBeVisible();
        }

        await act(async () => {
          DeviceEventEmitter.emit('didUpdateDimensions', {
            window: { ...defaultWindow, fontScale: 3.571 },
          });
        });
        for (const [index, client] of clients.entries()) {
          const title = client.getByRole('header', { name: /Tarefa:.*Sprint da cozinha/ });
          const stepTitle = client.getByRole('header', { name: 'Limpar bancadas e pia' });
          expect(title).toBe(titles[index]);
          expect(title).toHaveStyle({ fontSize: tokens.type.heading.fontSize });
          expect(stepTitle).toHaveStyle({ fontSize: tokens.type.body.fontSize });
          expect(title).toHaveProp('allowFontScaling', true);
          expect(stepTitle).toHaveProp('allowFontScaling', true);
          expect(getSummary(client)).toBe(summaries[index]);
          expect(getSummary(client)).toHaveStyle({
            flexDirection: 'column',
            alignItems: 'stretch',
          });
          expect(client.getByText(initialProgress)).toHaveStyle({
            fontSize: tokens.type.body.fontSize,
            fontWeight: tokens.type.body.fontWeight,
          });
        }

        expect(observer.queryByTestId(/^housegains\.choreDetail\.undo\./)).toBeNull();
        const undoButtons = actor.getAllByTestId(/^housegains\.choreDetail\.undo\./);
        expect(undoButtons).toHaveLength(1);
        const [undoButton] = undoButtons;
        expect(undoButton).toBeVisible();
        expect(undoButton).toHaveTextContent(/Você pode desfazer por mais 05:00/);
        await act(async () => fireEvent.press(undoButton));
        expect(undo).toHaveBeenCalledTimes(1);
        expect(undo).toHaveBeenCalledWith(instance.id, 'feed');
        expect(observerUndo).not.toHaveBeenCalled();
        const notice = observer.getByTestId('housegains.choreDetail.updated');
        expect(notice).toHaveTextContent(
          'Uma etapa foi desfeita. Veja a tarefa atualizada abaixo.',
        );
        expect(notice).toHaveProp('allowFontScaling', true);
        expect(notice).toHaveProp('accessibilityLiveRegion', 'polite');

        for (const [index, client] of clients.entries()) {
          expect(client.getByRole('progressbar', { name: '0 de 2 etapas concluídas' })).toHaveProp(
            'accessibilityValue',
            { min: 0, max: 2, now: 0 },
          );
          expect(client.getByText(`0 de ${totalXp} XP ganhos`)).toBeVisible();
          expect(client.queryByTestId(/^housegains\.choreDetail\.undo\./)).toBeNull();
          expect(client.getByTestId('housegains.choreDetail.done.feed')).toBeVisible();
          expect(getSummary(client)).toBe(summaries[index]);
          expect(getSummary(client)).toHaveStyle({ flexDirection: 'column' });
        }
      } finally {
        await act(async () => {
          DeviceEventEmitter.emit('didUpdateDimensions', originalDimensions);
        });
        delete mockStorage[APPEARANCE_STORAGE_KEY];
        delete mockStorage['app.language.override'];
      }
    },
  );

  test('uses Portuguese singular progress copy for an open one-step chore', async () => {
    mockStorage['app.language.override'] = 'pt-BR';
    try {
      const oneStep = { ...openInstance, bonusXp: 0, subtasks: chore.subtasks.slice(0, 1) };
      await renderWithTheme(
        <LocaleProvider>
          <ChoreDetailScreen
            householdId="household-1"
            chore={chore}
            currentMember={currentMember}
            hasError={false}
            instance={oneStep}
            members={members}
            onBack={jest.fn()}
            onComplete={jest.fn()}
            onUndo={jest.fn()}
          />
        </LocaleProvider>,
      );
      expect(await screen.findByText('0 de 1 etapa concluída')).toBeTruthy();
      expect(screen.getByRole('progressbar', { name: '0 de 1 etapa concluída' })).toBeTruthy();
    } finally {
      delete mockStorage['app.language.override'];
    }
  });

  test.each(['sticker', 'soft'] as const)(
    '%s uses text for XP, assist, and errors',
    async (themeId) => {
      mockStorage[APPEARANCE_STORAGE_KEY] = JSON.stringify({ version: 1, themeId });
      const tokens = getThemeTokens(themeId);
      const instance: Instance = {
        ...openInstance,
        dueAt: '2026-11-12T00:00:00.000Z',
        completions: [
          {
            id: 'completion-edu-feed',
            instanceId: openInstance.id,
            subtaskId: 'feed',
            memberId: currentMember.id,
            xp: 10,
            completedAt: '2026-11-11T20:00:00.000Z',
            isAssist: true,
          },
        ],
      };

      const detail = (instance: Instance) => (
        <ChoreDetailScreen
          householdId="household-1"
          chore={chore}
          currentMember={currentMember}
          hasError
          instance={instance}
          members={members}
          onBack={jest.fn()}
          onComplete={jest.fn()}
          onUndo={jest.fn()}
        />
      );

      try {
        const view = await renderWithTheme(detail(instance));

        expect(view.getByTestId('housegains.choreDetail.subtask.feed.receipt')).toHaveStyle({
          color: tokens.text,
        });
        expect(view.getByText('Assist')).toHaveStyle({ color: tokens.text });
        expect(view.getByText('Past due')).toHaveStyle({ color: tokens.text });
        expect(view.getByText('Could not update this chore. Try again.')).toHaveStyle({
          color: tokens.text,
        });
        expect(view.getByText('10 of 45 XP earned')).toHaveStyle({ color: tokens.onPrimary });

        await view.rerender(
          <ThemeProvider>
            {detail({ ...instance, status: 'done', bonusAwards: { edu: 15 } })}
          </ThemeProvider>,
        );
        expect(view.getByText('Completion bonus: +15 XP')).toHaveStyle({ color: tokens.text });
        expect(view.getByTestId('housegains.choreDetail.bonusAwarded')).toHaveStyle({
          backgroundColor: themeId === 'soft' ? tokens.surface : tokens.success,
        });
      } finally {
        delete mockStorage[APPEARANCE_STORAGE_KEY];
      }
    },
  );

  test('lets an unassigned helper complete a subtask and prevents duplicate taps while pending', async () => {
    let finishCompletion: (() => void) | undefined;
    const onComplete = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          finishCompletion = resolve;
        }),
    );

    const view = await renderWithTheme(
      <ChoreDetailScreen
        householdId="household-1"
        chore={chore}
        currentMember={currentMember}
        hasError={false}
        instance={{ ...openInstance, assigneeIds: [] }}
        members={members}
        onBack={jest.fn()}
        onComplete={onComplete}
        onUndo={jest.fn()}
      />,
    );

    const done = screen.getByTestId('housegains.choreDetail.done.paws');
    await act(async () => {
      await fireEvent.press(done);
    });

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith(openInstance.id, 'paws');
    expect(isDisabled(screen.getByTestId('housegains.choreDetail.done.paws'))).toBe(true);

    await act(async () => {
      await fireEvent.press(done);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);

    await act(async () => {
      finishCompletion?.();
      await Promise.resolve();
    });
    expect(isDisabled(screen.getByTestId('housegains.choreDetail.done.paws'))).toBe(true);
    expect(screen.getByTestId('housegains.choreDetail.syncPending')).toHaveTextContent(
      /Waiting for household confirmation/,
    );

    await view.rerender(
      <ThemeProvider>
        <ChoreDetailScreen
          householdId="household-1"
          chore={chore}
          currentMember={currentMember}
          hasError={false}
          instance={{
            ...openInstance,
            completions: [
              {
                id: 'completion-edu-paws',
                instanceId: openInstance.id,
                subtaskId: 'paws',
                memberId: currentMember.id,
                xp: 15,
                completedAt: new Date().toISOString(),
                isAssist: false,
              },
            ],
          }}
          members={members}
          onBack={jest.fn()}
          onComplete={onComplete}
          onUndo={jest.fn()}
        />
      </ThemeProvider>,
    );
    await waitFor(() =>
      expect(isDisabled(screen.getByTestId('housegains.choreDetail.undo.paws'))).toBe(false),
    );
  });

  test('settles a stale completion lock as a visible conflict, including colon-delimited subtask IDs', async () => {
    const subtask = { id: 'feed:counter', name: 'Feed counter', xp: 10, position: 0 };
    const conflictChore = { ...chore, subtasks: [subtask] };
    const conflictInstance = { ...openInstance, subtasks: [subtask] };
    const onComplete = jest.fn().mockResolvedValue(undefined);

    const view = await renderWithTheme(
      <ChoreDetailScreen
        householdId="household-1"
        chore={conflictChore}
        currentMember={currentMember}
        hasError={false}
        instance={conflictInstance}
        members={members}
        onBack={jest.fn()}
        onComplete={onComplete}
        onUndo={jest.fn()}
      />,
    );

    await act(async () => {
      await fireEvent.press(screen.getByTestId('housegains.choreDetail.done.feed:counter'));
    });
    expect(isDisabled(screen.getByTestId('housegains.choreDetail.done.feed:counter'))).toBe(true);

    await view.rerender(
      <ThemeProvider>
        <ChoreDetailScreen
          householdId="household-1"
          chore={conflictChore}
          currentMember={currentMember}
          hasError={false}
          instance={{
            ...conflictInstance,
            completions: [
              {
                id: 'completion-bia-feed-counter',
                instanceId: conflictInstance.id,
                subtaskId: subtask.id,
                memberId: 'bia',
                xp: 10,
                completedAt: new Date().toISOString(),
                isAssist: false,
              },
            ],
          }}
          members={members}
          onBack={jest.fn()}
          onComplete={onComplete}
          onUndo={jest.fn()}
        />
      </ThemeProvider>,
    );

    await waitFor(() =>
      expect(
        screen.getByTestId('housegains.choreDetail.subtask.feed:counter.saveConflict'),
      ).toHaveTextContent(/Bia completed this step first/),
    );
    expect(screen.queryByTestId('housegains.choreDetail.syncPending')).toBeNull();
    expect(screen.queryByTestId('housegains.choreDetail.done.feed:counter')).toBeNull();
  });

  test('settles an undo lock when another member receipt wins the race', async () => {
    const ownCompletion = {
      id: 'completion-edu-feed',
      instanceId: openInstance.id,
      subtaskId: 'feed',
      memberId: currentMember.id,
      xp: 10,
      completedAt: new Date().toISOString(),
      isAssist: false,
    };
    const onUndo = jest.fn().mockResolvedValue(undefined);
    const view = await renderWithTheme(
      <ChoreDetailScreen
        householdId="household-1"
        chore={chore}
        currentMember={currentMember}
        hasError={false}
        instance={{ ...openInstance, completions: [ownCompletion] }}
        members={members}
        onBack={jest.fn()}
        onComplete={jest.fn()}
        onUndo={onUndo}
      />,
    );

    await act(async () => {
      await fireEvent.press(screen.getByTestId('housegains.choreDetail.undo.feed'));
    });
    expect(isDisabled(screen.getByTestId('housegains.choreDetail.undo.feed'))).toBe(true);

    await view.rerender(
      <ThemeProvider>
        <ChoreDetailScreen
          householdId="household-1"
          chore={chore}
          currentMember={currentMember}
          hasError={false}
          instance={{
            ...openInstance,
            completions: [
              {
                ...ownCompletion,
                id: 'completion-bia-feed',
                memberId: 'bia',
              },
            ],
          }}
          members={members}
          onBack={jest.fn()}
          onComplete={jest.fn()}
          onUndo={onUndo}
        />
      </ThemeProvider>,
    );

    await waitFor(() =>
      expect(
        screen.getByTestId('housegains.choreDetail.subtask.feed.saveConflict'),
      ).toHaveTextContent(/Bia completed this step first/),
    );
    expect(screen.queryByTestId('housegains.choreDetail.syncPending')).toBeNull();
    expect(screen.queryByTestId('housegains.choreDetail.undo.feed')).toBeNull();
  });

  test('does not resurrect a completed action after receipt, undo, and a late callable response', async () => {
    let resolveComplete: (() => void) | undefined;
    const onComplete = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveComplete = resolve;
        }),
    );
    const onUndo = jest.fn().mockResolvedValue(undefined);
    const ownCompletion = {
      id: 'completion-edu-feed',
      instanceId: openInstance.id,
      subtaskId: 'feed',
      memberId: currentMember.id,
      xp: 10,
      completedAt: new Date().toISOString(),
      isAssist: false,
    };
    const view = await renderWithTheme(
      <ChoreDetailScreen
        householdId="household-1"
        chore={chore}
        currentMember={currentMember}
        hasError={false}
        instance={openInstance}
        members={members}
        onBack={jest.fn()}
        onComplete={onComplete}
        onUndo={onUndo}
      />,
    );

    await act(async () => {
      await fireEvent.press(screen.getByTestId('housegains.choreDetail.done.feed'));
    });
    expect(onComplete).toHaveBeenCalledTimes(1);

    // The listener confirms the completion before the original callable resolves.
    await view.rerender(
      <ThemeProvider>
        <ChoreDetailScreen
          householdId="household-1"
          chore={chore}
          currentMember={currentMember}
          hasError={false}
          instance={{ ...openInstance, completions: [ownCompletion] }}
          members={members}
          onBack={jest.fn()}
          onComplete={onComplete}
          onUndo={onUndo}
        />
      </ThemeProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('housegains.choreDetail.undo.feed')).toBeTruthy(),
    );
    expect(screen.queryByTestId('housegains.choreDetail.syncPending')).toBeNull();

    // Undo the confirmed receipt, then let the old completion callable resolve.
    await act(async () => {
      await fireEvent.press(screen.getByTestId('housegains.choreDetail.undo.feed'));
    });
    await view.rerender(
      <ThemeProvider>
        <ChoreDetailScreen
          householdId="household-1"
          chore={chore}
          currentMember={currentMember}
          hasError={false}
          instance={openInstance}
          members={members}
          onBack={jest.fn()}
          onComplete={onComplete}
          onUndo={onUndo}
        />
      </ThemeProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('housegains.choreDetail.done.feed')).toBeTruthy(),
    );
    const firstResponse = resolveComplete;
    await fireEvent.press(screen.getByTestId('housegains.choreDetail.done.feed'));
    expect(onComplete).toHaveBeenCalledTimes(2);
    await act(async () => firstResponse?.());
    // The first response must leave the second submission locked.
    await fireEvent.press(screen.getByTestId('housegains.choreDetail.done.feed'));
    expect(onComplete).toHaveBeenCalledTimes(2);
    await act(async () => resolveComplete?.());
  });

  test('allows the remaining subtasks on a partial instance before its due date', async () => {
    const onComplete = jest.fn().mockResolvedValue(undefined);
    const partiallyCompleted: Instance = {
      ...openInstance,
      status: 'partial',
      completions: [
        {
          id: 'completion-bia-feed',
          instanceId: openInstance.id,
          subtaskId: 'feed',
          memberId: 'bia',
          xp: 10,
          completedAt: '2026-11-13T11:00:00.000Z',
          isAssist: false,
        },
      ],
    };

    const view = await renderWithTheme(
      <ChoreDetailScreen
        householdId="household-1"
        chore={chore}
        currentMember={currentMember}
        hasError={false}
        instance={partiallyCompleted}
        members={members}
        onBack={jest.fn()}
        onComplete={onComplete}
        onUndo={jest.fn()}
      />,
    );

    const walk = screen.getByTestId('housegains.choreDetail.done.walk');
    expect(isDisabled(walk)).toBe(false);
    await act(async () => {
      await fireEvent.press(walk);
    });
    expect(onComplete).toHaveBeenCalledWith(openInstance.id, 'walk');

    await view.rerender(
      <ThemeProvider>
        <ChoreDetailScreen
          householdId="household-1"
          chore={chore}
          currentMember={currentMember}
          hasError={false}
          instance={{ ...openInstance, status: 'partial', dueAt: '2026-11-12T00:00:00.000Z' }}
          members={members}
          onBack={jest.fn()}
          onComplete={jest.fn()}
          onUndo={jest.fn()}
        />
      </ThemeProvider>,
    );

    expect(isDisabled(screen.getByTestId('housegains.choreDetail.done.walk'))).toBe(true);
  });

  test('ticks new undo countdowns after idle, including a future-dated receipt', async () => {
    const detail = (instance: Instance) => (
      <ThemeProvider>
        <ChoreDetailScreen
          householdId="household-1"
          chore={chore}
          currentMember={currentMember}
          hasError={false}
          instance={instance}
          members={members}
          onBack={jest.fn()}
          onComplete={jest.fn()}
          onUndo={jest.fn()}
        />
      </ThemeProvider>
    );
    const instance = { ...openInstance, dueAt: new Date(Date.now() + 61_500).toISOString() };
    const view = await render(detail(instance));
    const advance = (milliseconds: number) =>
      act(async () => {
        jest.advanceTimersByTime(milliseconds);
      });

    await advance(49_000);
    const feed = {
      id: 'completion-edu-feed',
      instanceId: instance.id,
      subtaskId: 'feed',
      memberId: currentMember.id,
      xp: 10,
      completedAt: new Date(Date.now()).toISOString(),
      isAssist: true,
    };
    await view.rerender(detail({ ...instance, completions: [feed] }));
    expect(screen.getByTestId('housegains.choreDetail.undo.feed')).toHaveTextContent(/05:00$/);

    await advance(1_000);
    expect(screen.getByTestId('housegains.choreDetail.undo.feed')).toHaveTextContent(/04:59$/);

    const walk = {
      ...feed,
      id: 'completion-edu-walk',
      subtaskId: 'walk',
      completedAt: new Date(Date.now() + 7_000).toISOString(),
    };
    await view.rerender(detail({ ...instance, completions: [feed, walk] }));
    expect(screen.getByTestId('housegains.choreDetail.undo.walk')).toHaveTextContent(/05:00$/);

    await advance(1_000);
    expect(screen.getByTestId('housegains.choreDetail.undo.feed')).toHaveTextContent(/04:58$/);
    expect(screen.getByTestId('housegains.choreDetail.undo.walk')).toHaveTextContent(/04:59$/);

    await advance(10_499);
    expect(screen.getByTestId('housegains.choreDetail.undo.feed')).toHaveTextContent(/04:48$/);
    expect(isDisabled(screen.getByTestId('housegains.choreDetail.done.paws'))).toBe(false);
    await advance(1);
    expect(isDisabled(screen.getByTestId('housegains.choreDetail.done.paws'))).toBe(true);

    await advance(287_501);
    expect(screen.queryByTestId('housegains.choreDetail.undo.feed')).toBeNull();
    const walkUndo = () => screen.getByTestId('housegains.choreDetail.undo.walk');
    expect(walkUndo()).toHaveTextContent(/00:01$/);
    await advance(999);
    expect(walkUndo()).toHaveTextContent('Undo completion');
    await advance(7_000);
    expect(walkUndo()).toHaveTextContent('Undo completion');
    expect(isDisabled(walkUndo())).toBe(false);
    await advance(1);
    expect(screen.queryByTestId('housegains.choreDetail.undo.walk')).toBeNull();
  });

  test('expires the current member undo control at the five-minute deadline', async () => {
    const now = new Date('2026-11-13T12:00:00.000Z');
    jest.useFakeTimers();
    jest.setSystemTime(now);
    const ownCompletion = {
      id: 'completion-edu-feed',
      instanceId: openInstance.id,
      subtaskId: 'feed',
      memberId: currentMember.id,
      xp: 10,
      completedAt: new Date(now.getTime() - 299_000).toISOString(),
      isAssist: true,
    };

    await renderWithTheme(
      <ChoreDetailScreen
        householdId="household-1"
        chore={chore}
        currentMember={currentMember}
        hasError={false}
        instance={{ ...openInstance, completions: [ownCompletion] }}
        members={members}
        onBack={jest.fn()}
        onComplete={jest.fn()}
        onUndo={jest.fn().mockResolvedValue(undefined)}
      />,
    );

    expect(isDisabled(screen.getByTestId('housegains.choreDetail.undo.feed'))).toBe(false);
    expect(screen.getByTestId('housegains.choreDetail.subtask.feed.assist')).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(1_001);
      await Promise.resolve();
    });

    expect(screen.queryByTestId('housegains.choreDetail.undo.feed')).toBeNull();
    expect(screen.getByTestId('housegains.choreDetail.subtask.feed.undoExpired')).toBeTruthy();
  });

  test('shows each contributor’s subtask XP, allocated bonus, and combined total', async () => {
    const completed: Instance = {
      ...openInstance,
      status: 'done',
      completions: [
        {
          id: 'completion-bia-feed',
          instanceId: openInstance.id,
          subtaskId: 'feed',
          memberId: 'bia',
          xp: 10,
          completedAt: '2026-11-13T11:02:00.000Z',
          isAssist: false,
        },
        {
          id: 'completion-rafa-walk',
          instanceId: openInstance.id,
          subtaskId: 'walk',
          memberId: 'rafa',
          xp: 20,
          completedAt: '2026-11-13T11:04:00.000Z',
          isAssist: false,
        },
        {
          id: 'completion-edu-paws',
          instanceId: openInstance.id,
          subtaskId: 'paws',
          memberId: 'edu',
          xp: 15,
          completedAt: '2026-11-13T11:06:00.000Z',
          isAssist: true,
        },
      ],
      bonusAwards: { bia: 5, rafa: 5, edu: 5 },
    };

    await renderWithTheme(
      <CelebrationScreen
        chore={chore}
        currentMember={currentMember}
        hasError={false}
        instance={completed}
        members={members}
        onBack={jest.fn()}
        onPostToFeed={jest.fn().mockResolvedValue(undefined)}
      />,
    );

    expect(screen.getByTestId('housegains.celebration.contributor.bia')).toHaveTextContent(/Bia/);
    expect(screen.getByTestId('housegains.celebration.contributor.bia.subtasks')).toHaveTextContent(
      /Feed/,
    );
    expect(screen.getByTestId('housegains.celebration.contributor.bia.bonus')).toHaveTextContent(
      /\+5/,
    );
    expect(screen.getByTestId('housegains.celebration.contributor.bia.total')).toHaveTextContent(
      /15/,
    );

    expect(screen.getByTestId('housegains.celebration.contributor.edu.subtasks')).toHaveTextContent(
      /Wash paws/,
    );
    expect(screen.getByTestId('housegains.celebration.contributor.edu.subtasks')).toHaveTextContent(
      /assist/i,
    );
    expect(screen.getByTestId('housegains.celebration.contributor.edu.bonus')).toHaveTextContent(
      /\+5/,
    );
    expect(screen.getByTestId('housegains.celebration.contributor.edu.total')).toHaveTextContent(
      /20/,
    );
  });

  test('keeps feed posting pending, avoids duplicate posts, and allows retry after failure', async () => {
    let rejectPost: ((error: Error) => void) | undefined;
    const onPostToFeed = jest.fn(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectPost = reject;
        }),
    );
    const completed: Instance = {
      ...openInstance,
      status: 'done',
      completions: [],
      bonusAwards: {},
    };

    await renderWithTheme(
      <CelebrationScreen
        chore={chore}
        currentMember={currentMember}
        hasError={false}
        instance={completed}
        members={members}
        onBack={jest.fn()}
        onPostToFeed={onPostToFeed}
      />,
    );

    const post = screen.getByTestId('housegains.celebration.postToFeed');
    await act(async () => {
      await fireEvent.press(post);
    });
    expect(isDisabled(screen.getByTestId('housegains.celebration.postToFeed'))).toBe(true);

    await act(async () => {
      await fireEvent.press(post);
    });
    expect(onPostToFeed).toHaveBeenCalledTimes(1);

    await act(async () => {
      rejectPost?.(new Error('feed unavailable'));
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.getByTestId('housegains.celebration.postError')).toBeTruthy(),
    );

    onPostToFeed.mockImplementationOnce(() => Promise.resolve());
    await act(async () => {
      await fireEvent.press(screen.getByTestId('housegains.celebration.postToFeed'));
    });
    await waitFor(() => expect(screen.getByTestId('housegains.celebration.posted')).toBeTruthy());
    expect(onPostToFeed).toHaveBeenCalledTimes(2);
  });
});
