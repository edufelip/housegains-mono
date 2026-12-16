import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { Share, View as MockCamera } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { contrastRatio, getThemeTokens, ThemeProvider } from '@/features/appearance';
import { AuthContext, type AuthValue } from '@/features/auth';
import { HouseGainsApp } from '@/features/housegains-screens';
import {
  AssignChoresScreen,
  InviteHousematesScreen,
} from '@/features/housegains-screens/household-flow-screens';
import {
  CATALOG,
  type Chore,
  type Household,
  type HouseholdViewModel,
  type Instance,
  type Member,
} from '@/features/household';
import { HouseholdContext } from '@/features/household/household-provider';
import { LocaleProvider } from '@/localization/locale-context';
import type { ReactNode } from 'react';

const NOW = '2026-11-13T12:00:00.000Z';
const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

let mockCameraGranted = false;
let mockThemeId = 'arcade';
let mockRouteParams: { code?: string | string[] } = {};

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) =>
      key === 'housegains.appearance.v1'
        ? JSON.stringify({ version: 1, themeId: mockThemeId })
        : key === 'app.language.override'
          ? 'en-US'
          : null,
    ),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockRouteParams,
}));

jest.mock('expo-camera', () => ({
  CameraView: (props: object) => <MockCamera {...props} testID="mock-camera" />,
  useCameraPermissions: () => [
    { granted: mockCameraGranted },
    jest.fn(() => Promise.resolve({ granted: mockCameraGranted })),
  ],
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => undefined),
}));

jest.mock('@expo/vector-icons', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const Icon = (props: { name: string; color?: string; size?: number }) =>
    React.createElement(Text, { style: { color: props.color, fontSize: props.size } }, props.name);
  return { Ionicons: Icon, MaterialIcons: Icon };
});

const me: Member = { id: 'me', name: 'Edu', initials: 'ED', color: '#FFD33D', role: 'creator' };
const template = CATALOG.find((chore) => chore.id === 'catalog-kitchen-blitz')!;
const chore: Chore = { ...template, assigneeIds: ['me'], isActive: true };
// Due after the fake clock, so the step is still open.
const DUE_AT = '2026-11-13T15:00:00.000Z';
const instance: Instance = {
  id: `${chore.id}:${DUE_AT}`,
  choreId: chore.id,
  dueAt: DUE_AT,
  subtasks: chore.subtasks,
  bonusXp: 0,
  assigneeIds: ['me'],
  status: 'open',
  completions: [],
  bonusAwards: {},
};
const household: Household = {
  id: 'home',
  name: 'Willow House',
  icon: '🏠',
  color: '#FFD33D',
  timeZone: 'UTC',
  members: [me],
  invite: {
    code: 'HG7K2P',
    expiresAt: '2027-01-01T00:00:00.000Z',
    uses: 0,
    maxUses: 8,
    revoked: false,
  },
};

/** A signed-in view model with every action stubbed, so tests assert the calls the screens make. */
function fakeModel(overrides: Partial<HouseholdViewModel> = {}): HouseholdViewModel {
  const noop = async () => undefined;
  return {
    hydrated: true,
    household,
    currentMember: me,
    chores: [chore],
    instances: [instance],
    error: null,
    retryHydration: noop,
    createHousehold: noop,
    updateHousehold: noop,
    joinHousehold: noop,
    saveChore: noop,
    setAssignments: noop,
    pauseChore: noop,
    deleteChore: noop,
    completeSubtask: async () => ({ completionId: 'new-id', status: 'partial', celebrations: [] }),
    undoSubtask: noop,
    regenerateInvite: noop,
    finishSetup: noop,
    setupComplete: true,
    feed: [],
    postCompletion: async () => ({ celebrations: [] }),
    weeklyTotals: { me: 0 },
    streak: 0,
    xpLedger: [],
    disputes: [],
    lastWeek: null,
    setMemberRole: noop,
    reportCompletion: noop,
    resolveDispute: noop,
    moderateInstance: noop,
    ...overrides,
  };
}

function signedIn(): AuthValue {
  const noop = async () => undefined;
  return {
    status: 'signedIn',
    user: null,
    signInProblem: null,
    clearSignInProblem: () => undefined,
    signInWithApple: noop,
    signInWithGoogle: noop,
    signInWithEmail: noop,
    createAccountWithEmail: noop,
    sendPasswordReset: noop,
    signOut: noop,
  };
}

function screenTree(children: ReactNode) {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <LocaleProvider>
        <ThemeProvider>{children}</ThemeProvider>
      </LocaleProvider>
    </SafeAreaProvider>
  );
}

async function renderScreen(children: ReactNode) {
  return render(screenTree(children));
}

function appTree(model: HouseholdViewModel) {
  return screenTree(
    <AuthContext.Provider value={signedIn()}>
      <HouseholdContext.Provider value={model}>
        <HouseGainsApp />
      </HouseholdContext.Provider>
    </AuthContext.Provider>,
  );
}

async function renderApp(model: HouseholdViewModel) {
  return render(appTree(model));
}

async function renderInvite(
  invite: Household['invite'],
  onRegenerate = jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
) {
  return renderScreen(
    <InviteHousematesScreen
      household={{ ...household, invite }}
      currentMember={me}
      returnTo="settings"
      onBack={jest.fn()}
      onSkip={jest.fn()}
      onRegenerate={onRegenerate}
      hasError={false}
    />,
  );
}

async function findByTestId(view: Awaited<ReturnType<typeof render>>, testId: string | RegExp) {
  let match: ReturnType<typeof view.getByTestId> | undefined;
  await waitFor(() => {
    match = view.getByTestId(testId);
  });
  return match!;
}

beforeEach(() => {
  jest.useFakeTimers({
    now: new Date(NOW),
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'performance',
      'hrtime',
    ],
  });
  mockRouteParams = {};
  mockThemeId = 'arcade';
  mockCameraGranted = false;
});

afterEach(() => jest.useRealTimers());

describe('HouseGains signed-in flow', () => {
  test('completing a chore step on today’s dashboard calls completeSubtask with the instance and step', async () => {
    const model = fakeModel({
      completeSubtask: jest.fn(async () => ({
        completionId: 'new-id',
        status: 'partial' as const,
        celebrations: [],
      })),
    });
    const view = await renderApp(model);

    const todayChore = await findByTestId(
      view,
      /^housegains\.dashboard\.chore\.catalog-kitchen-blitz:/,
    );
    await fireEvent.press(todayChore);
    await findByTestId(view, 'housegains.choreDetail');

    const firstStep = chore.subtasks[0].id;
    await fireEvent.press(await findByTestId(view, `housegains.choreDetail.done.${firstStep}`));

    await waitFor(() => expect(model.completeSubtask).toHaveBeenCalledWith(instance.id, firstStep));
  });

  test('a signed-in member with no household starts onboarding at the create step', async () => {
    const view = await renderApp(
      fakeModel({ household: null, instances: [], chores: [], setupComplete: false }),
    );

    await findByTestId(view, 'housegains.onboarding.createHousehold');
    expect(view.queryByTestId('housegains.join')).toBeNull();
  });

  test('an invite deep link opens the join screen for a member with no household', async () => {
    mockRouteParams = { code: 'HG7K2P' };
    const view = await renderApp(
      fakeModel({ household: null, instances: [], chores: [], setupComplete: false }),
    );

    await findByTestId(view, 'housegains.join');
  });
});

describe('HouseGains invitations', () => {
  const joinModel = {
    household: null,
    instances: [],
    chores: [],
    setupComplete: false,
  };
  const previewCopy = 'Join to see this household’s members and chores.';

  test('shows the post-join preview only for a valid code and displays the provider rejection until edit', async () => {
    mockRouteParams = { code: 'HG7K2P' };
    const providerMessage = 'This invite has expired. Ask for a new code.';
    const joinHousehold = jest.fn().mockRejectedValueOnce(new Error(providerMessage));
    const view = await renderApp(fakeModel({ ...joinModel, joinHousehold }));
    const input = await findByTestId(view, 'housegains.join.codeInput');
    const submit = view.getByTestId('housegains.join.submit');

    expect(view.getByText(previewCopy)).toBeTruthy();
    await fireEvent.press(submit);
    await findByTestId(view, 'housegains.join.error');
    expect(view.getByText(providerMessage)).toBeTruthy();
    expect(input).toHaveDisplayValue('HG7K2P');

    await fireEvent.changeText(input, 'HG');
    expect(view.queryByTestId('housegains.join.error')).toBeNull();
    expect(view.queryByText(previewCopy)).toBeNull();
    expect(submit).toBeDisabled();

    await fireEvent.changeText(input, 'CD2345');
    expect(view.getByText(previewCopy)).toBeTruthy();
    await fireEvent.press(submit);
    expect(joinHousehold.mock.calls).toEqual([['HG7K2P'], ['CD2345']]);

    // A membership update after the corrected code succeeds must not replay the expired link.
    await view.rerender(appTree(fakeModel()));
    expect(view.queryByTestId('housegains.join')).toBeNull();
    expect(view.getByTestId(/^housegains\.dashboard\.chore\.catalog-kitchen-blitz:/)).toBeTruthy();
  });

  test('Sticker Pop uses readable text for join and scanner errors', async () => {
    mockThemeId = 'sticker';
    mockRouteParams = { code: 'HG7K2P' };
    const joinHousehold = jest.fn().mockRejectedValue(new Error('Expired invite'));
    const view = await renderApp(fakeModel({ ...joinModel, joinHousehold }));
    await fireEvent.press(await findByTestId(view, 'housegains.join.submit'));
    const tokens = getThemeTokens('sticker');
    expect(view.getByText('Expired invite')).toHaveStyle({ color: tokens.text });
    expect(contrastRatio(tokens.text, tokens.surface)).toBeGreaterThanOrEqual(4.5);

    await fireEvent.press(view.getByText('Scan invite QR code'));
    expect(view.getByText('Camera unavailable. Enter the code instead.')).toHaveStyle({
      color: tokens.text,
    });
    mockCameraGranted = true;
    await fireEvent.press(view.getByText('Scan invite QR code'));
    await fireEvent(view.getByTestId('mock-camera'), 'barcodeScanned', { data: 'invalid' });
    expect(view.getByText('The camera could not scan this code.')).toHaveStyle({
      color: tokens.text,
    });
    expect(contrastRatio(tokens.text, tokens.canvas)).toBeGreaterThanOrEqual(4.5);
  });

  test('the scanner cancel button uses a filled secondary surface and closes the scanner', async () => {
    mockRouteParams = { code: 'HG7K2P' };
    mockCameraGranted = true;
    const view = await renderApp(fakeModel(joinModel));
    await findByTestId(view, 'housegains.join');

    await fireEvent.press(view.getByText('Scan invite QR code'));
    const cancel = await findByTestId(view, 'housegains.join.cancelScanner');
    const scanner = view.getByTestId('housegains.join.scanner');
    expect(scanner).toHaveProp('edges', expect.objectContaining({ bottom: 'additive' }));
    expect(cancel).toHaveStyle({ backgroundColor: getThemeTokens('arcade').surface });
    await fireEvent.press(cancel);
    expect(view.queryByTestId('housegains.join.scanner')).toBeNull();
  });

  test.each([
    ['missing invite', undefined],
    ['missing metadata', { code: 'HG7K2P' }],
    ['invalid alphabet', { ...household.invite, code: 'ABCIO1' }],
    ['malformed expiry', { ...household.invite, expiresAt: 'invalid' }],
    ['expired', { ...household.invite, expiresAt: NOW }],
    ['revoked', { ...household.invite, revoked: true }],
    ['fully used', { ...household.invite, uses: 8 }],
    ['negative use count', { ...household.invite, uses: -1 }],
  ])('offers regeneration without rendering share controls for a %s', async (_, invite) => {
    const regenerate = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
    const view = await renderInvite(invite as Household['invite'], regenerate);

    expect(view.getByText('Invite code unavailable')).toBeTruthy();
    expect(view.queryByTestId('housegains.invite.qrCard')).toBeNull();
    expect(view.queryByTestId('housegains.invite.copyCode')).toBeNull();
    expect(view.queryByText('Share invite link')).toBeNull();
    await fireEvent.press(view.getByText('Generate a new code'));
    expect(regenerate).toHaveBeenCalledTimes(1);
  });

  test('lets the creator retry regeneration after a failure', async () => {
    const regenerate = jest
      .fn<Promise<void>, []>()
      .mockRejectedValueOnce(new Error('Unavailable'))
      .mockResolvedValueOnce(undefined);
    const view = await renderInvite({ ...household.invite, revoked: true }, regenerate);

    await fireEvent.press(view.getByText('Generate a new code'));
    await fireEvent.press(view.getByText('Generate a new code'));

    expect(regenerate).toHaveBeenCalledTimes(2);
  });

  test('displays a shareable code in Arcade and removes sharing when it expires while open', async () => {
    jest.useFakeTimers({ now: new Date(NOW) });
    const expiresAt = new Date(Date.parse(NOW) + 1_000).toISOString();
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    try {
      const view = await renderInvite({ ...household.invite, expiresAt });

      expect(view.getByTestId('housegains.invite.qrCard')).toBeTruthy();
      expect(view.queryByText(/demo mode/)).toBeNull();
      const tokens = getThemeTokens('arcade');
      expect(view.getByText('H')).toHaveStyle({ color: tokens.onPrimary });
      expect(contrastRatio(tokens.onPrimary, tokens.accent)).toBeGreaterThanOrEqual(4.5);

      await fireEvent.press(view.getByText('Share invite link'));
      expect(share).toHaveBeenCalledWith(
        expect.objectContaining({ url: 'https://housegains.web.app/j/HG7K2P' }),
      );

      await act(() => jest.advanceTimersByTimeAsync(1_000));
      expect(view.getByText('Invite code unavailable')).toBeTruthy();
      expect(view.queryByTestId('housegains.invite.qrCard')).toBeNull();
      expect(view.queryByText('Share invite link')).toBeNull();
    } finally {
      share.mockRestore();
    }
  });

  test('uses Arcade on-primary text for the assignment summary', async () => {
    const view = await renderScreen(
      <AssignChoresScreen
        household={household}
        chores={[chore]}
        members={[me]}
        currentMember={me}
        onBack={jest.fn()}
        onFinish={jest.fn()}
        onSetAssignments={jest.fn()}
        hasError={false}
      />,
    );
    for (const text of [
      '0 chores have no assignee',
      'Any household member can still help with any chore.',
    ]) {
      expect(view.getByText(text)).toHaveStyle({ color: getThemeTokens('arcade').onPrimary });
    }
  });
});

describe('completion navigation follows the committed status', () => {
  test.each([
    [1, 'done'],
    [2, 'partial'],
    [2, 'done'],
    [1, 'partial'],
  ] as const)('visible steps left %i, server returned %s', async (left, status) => {
    // The second step is completed or undone by a housemate before our write commits.
    // Keep the client's last snapshot frozen while the callable resolves.
    const subtasks = chore.subtasks.slice(0, 2);
    const other: Member = { ...me, id: 'other', role: 'member', name: 'Jo' };
    const shown: Instance = {
      ...instance,
      subtasks,
      bonusXp: 5,
      status: left === 1 ? 'partial' : 'open',
      completions:
        left === 1
          ? [
              {
                id: 'previous',
                instanceId: instance.id,
                subtaskId: subtasks[1].id,
                memberId: other.id,
                xp: subtasks[1].xp,
                completedAt: NOW,
                isAssist: true,
              },
            ]
          : [],
    };
    expect(shown.subtasks.length - shown.completions.length).toBe(left);
    const step = shown.subtasks[0].id;
    const completeSubtask = jest.fn(async () => ({
      instanceId: shown.id,
      subtaskId: step,
      status,
      completionId: 'new-id',
      celebrations: [],
    }));
    const model = fakeModel({
      household: { ...household, members: [me, other] },
      chores: [{ ...chore, subtasks, bonusXp: 5 }],
      instances: [shown],
      completeSubtask,
    });
    const view = await renderApp(model);
    await fireEvent.press(await findByTestId(view, 'housegains.dashboard.chore.' + shown.id));
    await fireEvent.press(await findByTestId(view, 'housegains.choreDetail.done.' + step));
    await waitFor(() => expect(completeSubtask).toHaveBeenCalledWith(shown.id, step));
    if (status === 'partial') {
      expect(view.getByTestId('housegains.choreDetail')).toBeTruthy();
      expect(view.queryByTestId('housegains.celebration')).toBeNull();
      return;
    }
    expect(view.queryByTestId('housegains.celebration.bonus')).toBeNull();
    expect(view.getByTestId('housegains.celebration.pendingBack')).toBeTruthy();
    const completed: Instance = {
      ...shown,
      status: 'done',
      completions: subtasks.map(({ id, xp }, index) => ({
        id: index === 0 ? 'new-id' : 'previous',
        instanceId: shown.id,
        subtaskId: id,
        memberId: index === 0 ? me.id : other.id,
        xp,
        completedAt: NOW,
        isAssist: false,
      })),
      bonusAwards: { me: 3, other: 2 },
    };
    const stale = {
      ...completed,
      completions: completed.completions.map((c) => ({ ...c, id: 'old-' + c.id })),
    };
    await view.rerender(appTree({ ...model, instances: [stale] }));
    expect(view.queryByTestId('housegains.celebration.bonus')).toBeNull();
    await view.rerender(appTree({ ...model, instances: [completed] }));
    expect(view.getByTestId('housegains.celebration.bonus')).toHaveTextContent(/\+3\b/);
    expect(view.getByTestId('housegains.celebration.contributor.other.bonus')).toHaveTextContent(
      /\+2\b/,
    );
    // A concurrent reversal may leave the receipt absent indefinitely.
    await view.rerender(appTree(model));
    await fireEvent.press(view.getByTestId('housegains.celebration.pendingBack'));
    expect(view.getByTestId('housegains.dashboard.chore.' + shown.id)).toBeTruthy();
  });
});
