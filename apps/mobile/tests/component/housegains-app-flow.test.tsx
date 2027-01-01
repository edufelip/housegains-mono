import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { Linking, Share, View as MockCamera } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import appConfig from '@/app.config';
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
import { subscribeToTurnTrades, tradeCalls } from '@/features/trades';
import { translateHouseGains } from '@/localization/housegains/catalog';
import { LocaleProvider } from '@/localization/locale-context';
import { redirectSystemPath } from '../../housegains-app/+native-intent';
import InviteEntry from '../../housegains-app/j/[code]';
import LegacyInviteEntry from '../../housegains-app/join/[code]';
import type * as ExpoConstantsModule from 'expo-constants';
import type { ReactNode } from 'react';

const NOW = '2026-11-13T12:00:00.000Z';
const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

let mockCameraGranted = false;
let mockThemeId: string | null = 'arcade';
let mockLocale = 'en-US';
let mockExpoConfig: ReturnType<typeof appConfig> | undefined;
let mockRouteParams: { code?: string | string[]; inviteDelivery?: string } = {};

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) =>
      key === 'housegains.appearance.v1'
        ? mockThemeId && JSON.stringify({ version: 1, themeId: mockThemeId })
        : key === 'app.language.override'
          ? mockLocale
          : null,
    ),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

jest.mock('@/features/trades', () => ({
  ...jest.requireActual<typeof import('@/features/trades')>('@/features/trades'),
  subscribeToTurnTrades: jest.fn(() => () => undefined),
  tradeCalls: { requestTurnTrade: jest.fn(), respondToTurnTrade: jest.fn() },
}));

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockRouteParams,
}));

jest.mock('expo-constants', () => {
  const actual = jest.requireActual<typeof ExpoConstantsModule>('expo-constants');
  return {
    __esModule: true,
    ...actual,
    default: {
      ...actual.default,
      get expoConfig() {
        return mockExpoConfig ?? actual.default.expoConfig;
      },
    },
  };
});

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

function appTree(model: HouseholdViewModel, { Entry = HouseGainsApp, auth = signedIn() } = {}) {
  return screenTree(
    <AuthContext.Provider value={auth}>
      <HouseholdContext.Provider value={model}>
        <Entry />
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
  mockLocale = 'en-US';
  mockExpoConfig = undefined;
  mockCameraGranted = false;
});

afterEach(() => jest.useRealTimers());

it.each(['arcade', 'soft', 'sticker'])(
  'keeps one active dock during repeated %s tab changes',
  async (theme) => {
    mockThemeId = theme;
    const view = await renderApp(fakeModel());
    for (const tab of ['feed', 'ranks', 'me', 'me', 'today', 'ranks', 'feed', 'today']) {
      await fireEvent.press(await findByTestId(view, 'housegains.dock.' + theme + '.' + tab));
      expect(view.getByTestId('housegains.tab.' + tab)).toBeTruthy();
      expect(view.getAllByRole('tab', { selected: true })).toHaveLength(1);
    }
    await fireEvent.press(view.getByTestId('housegains.dock.' + theme + '.add'));
    expect(view.getByTestId('housegains.chores')).toBeTruthy();
    expect(view.queryByRole('tab')).toBeNull();
  },
);

describe('Household participation', () => {
  const other: Member = { ...me, id: 'other', name: 'Jo', role: 'member' };
  const pair = { ...household, members: [me, other] };
  it('keeps the recap off cached data, scopes the badge preference, then opens planning', async () => {
    const stats = { assignedDue: 1, missed: 0, subtasks: 1, xp: 10 };
    const model = fakeModel({
      household: pair,
      lastWeek: {
        weekStart: '2026-11-02',
        weekEnd: '2026-11-08',
        members: { me: stats, other: stats },
        topMember: null,
        wallOfShame: null,
      },
    });
    const view = await renderApp({ ...model, lastWeekUnconfirmed: true });
    await fireEvent.press(await findByTestId(view, 'housegains.dock.arcade.ranks'));
    expect(view.queryByTestId('housegains.weekly.recap.content')).toBeNull();
    await view.rerender(appTree(model));
    expect(await findByTestId(view, 'housegains.weekly.recap.achievement.badge')).toBeTruthy();
    await fireEvent.press(view.getByTestId('housegains.weekly.recap.achievement.opt-out'));
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(
      JSON.stringify(['housegains.weekly.hideBadge', 'home', 'me']),
      '1',
    );
    expect(view.queryByTestId('housegains.weekly.recap.achievement.badge')).toBeNull();
    await fireEvent.press(view.getByTestId('housegains.weekly.recap.plan.adjust'));
    expect(await findByTestId(view, 'housegains.chores')).toBeTruthy();
  });
  it('omits blocked recipients while still offering other housemates', async () => {
    const { docs } = (
      globalThis as unknown as {
        mockFirebase: { docs: Record<string, unknown> };
      }
    ).mockFirebase;
    const path = 'users/me/private/blocks';
    docs[path] = { uids: ['other'] };
    try {
      jest.mocked(subscribeToTurnTrades).mockImplementationOnce((_hid, _uid, next) => {
        next([]);
        return jest.fn();
      });
      const third = { ...other, id: 'third', name: 'Alex' };
      const view = await renderApp(
        fakeModel({ household: { ...pair, members: [me, other, third] } }),
      );
      await fireEvent.press(await findByTestId(view, 'housegains.trades.toggle'));
      expect(view.queryByTestId('housegains.tradeTurn.recipient.other')).toBeNull();
      expect(view.getByTestId('housegains.tradeTurn.recipient.third')).toBeTruthy();
    } finally {
      delete docs[path];
    }
  });
  it('routes an incoming turn to the correct household and recipient from Today', async () => {
    const request = {
      id: 'turn',
      instanceId: instance.id,
      fromUid: 'me',
      toUid: 'other',
      createdAt: NOW,
      expiresAt: DUE_AT,
      status: 'pending' as const,
    };
    const stop = jest.fn();
    jest.mocked(subscribeToTurnTrades).mockImplementationOnce((_hid, _uid, next) => {
      next([request]);
      return stop;
    });
    const view = await renderApp(fakeModel({ household: pair, currentMember: other }));
    await fireEvent.press(await findByTestId(view, 'housegains.trades.toggle'));
    expect(view.getByTestId('housegains.tradeTurn.chore')).toHaveTextContent('Kitchen Blitz');
    await fireEvent.press(view.getByTestId('housegains.tradeTurn.accept'));
    expect(tradeCalls.respondToTurnTrade).toHaveBeenCalledWith({
      householdId: 'home',
      tradeId: 'turn',
      decision: 'accept',
    });
    await fireEvent.press(view.getByTestId('housegains.dock.arcade.ranks'));
    expect(stop).toHaveBeenCalled();
  });
});

describe('Settings account deletion help', () => {
  it.each([
    ['en-US', 'Delete your HouseGains account', 'Delete in the app', 'Delete by email'],
    ['pt-BR', 'Exclua sua conta do HouseGains', 'Excluir pelo app', 'Excluir por e-mail'],
    ['es-ES', 'Elimina tu cuenta de HouseGains', 'Eliminar desde la app', 'Eliminar por correo'],
    [
      'fr-FR',
      'Supprimer votre compte HouseGains',
      "Supprimer depuis l'application",
      'Supprimer par e-mail',
    ],
    ['de-DE', 'Dein HouseGains-Konto löschen', 'In der App löschen', 'Per E-Mail löschen'],
    ['it-IT', 'Elimina il tuo account HouseGains', "Elimina dall'app", 'Elimina via email'],
  ] as const)(
    'opens %s help separately from review and recovers after a failed opening',
    async (locale, heading, inApp, byEmail) => {
      mockLocale = locale;
      const environment = jest.replaceProperty(process, 'env', {
        NODE_ENV: 'test',
        APP_VARIANT: 'prod',
        EXPO_PUBLIC_GOOGLE_OAUTH_WEB_CLIENT_ID: 'unused-test-client',
      });
      try {
        const projectRoot = resolve(__dirname, '../..');
        mockExpoConfig = appConfig({
          config: { name: 'HouseGains', slug: 'housegains' },
          projectRoot,
          staticConfigPath: resolve(projectRoot, 'app.json'),
          packageJsonPath: resolve(projectRoot, 'package.json'),
        });
      } finally {
        environment.restore();
      }
      expect(mockExpoConfig.extra?.deleteAccountUrl).toBe(
        'https://housegains.web.app/delete-account/',
      );
      const t = (key: string) => translateHouseGains(locale, key);
      const open = jest
        .spyOn(Linking, 'openURL')
        .mockRejectedValueOnce(new Error('No app can open this URL'))
        .mockResolvedValue(true);

      const view = await renderApp(fakeModel());
      await fireEvent.press(await findByTestId(view, 'housegains.dock.arcade.me'));
      const about = await findByTestId(view, 'housegains.settings.about');
      const help = within(about).getByTestId('housegains.settings.about.deleteAccountHelp');
      expect(help).toHaveTextContent(t('housegains.account.about.deleteAccountHelp'));
      const error = t('housegains.account.about.openError');
      const prefix = locale === 'en-US' ? '' : `/${locale}`;
      const expectedUrl = `https://housegains.web.app${prefix}/delete-account/`;

      await fireEvent.press(help);
      expect(await view.findByText(error)).toBeTruthy();
      expect(view.queryByTestId('housegains.deleteAccount')).toBeNull();

      await fireEvent.press(help);
      await waitFor(() => expect(view.queryByText(error)).toBeNull());
      expect(open.mock.calls).toEqual([[expectedUrl], [expectedUrl]]);
      expect(view.queryByTestId('housegains.deleteAccount')).toBeNull();

      const opened = new URL(open.mock.calls[1][0]);
      const html = readFileSync(
        resolve(__dirname, '../../../firebase/hosting/public', `.${opened.pathname}index.html`),
        'utf8',
      );
      expect(html).toContain(`<html lang="${locale}">`);
      expect(html).toContain(`<h1>${heading}</h1>`);
      expect(html).toContain(`<h2>${inApp}</h2>`);
      expect(html).toContain(`<h2>${byEmail}</h2>`);
      expect(html).toMatch(
        /href="mailto:eduardofelipi@gmail\.com\?subject=[^"]+">eduardofelipi@gmail\.com<\/a>/,
      );

      await fireEvent.press(view.getByTestId('housegains.settings.deleteAccount'));
      expect(await findByTestId(view, 'housegains.deleteAccount')).toBeTruthy();
      expect(view.getByText(t('housegains.account.delete.title'))).toBeTruthy();
      expect(view.getByTestId('housegains.deleteAccount.confirm')).toBeTruthy();
      expect(view.queryByTestId('housegains.settings.about')).toBeNull();
      expect(open).toHaveBeenCalledTimes(2);
      await fireEvent.press(view.getByTestId('housegains.deleteAccount.cancel'));
      expect(await findByTestId(view, 'housegains.settings.about')).toBeTruthy();
      expect(view.queryByTestId('housegains.deleteAccount')).toBeNull();
    },
  );
});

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

  function deliverInvite(path: string, initial: boolean) {
    // The router mock exposes the path code and query params on the active entry.
    const routed = new URL(redirectSystemPath({ path, initial }));
    mockRouteParams = {
      code: routed.pathname.split('/').at(-1),
      inviteDelivery: routed.searchParams.get('inviteDelivery') ?? undefined,
    };
  }

  test.each([
    ['j', 'HG7K2P', InviteEntry],
    ['join', 'TST234', LegacyInviteEntry],
  ] as const)(
    'reopens a dismissed /%s invite only when the same link is delivered again',
    async (route, code, Entry) => {
      const path = `https://housegains.web.app/${route}/${code}`;
      const joinHousehold = jest.fn();
      const tree = () => appTree(fakeModel({ joinHousehold }), { Entry });
      deliverInvite(path, true);
      const view = await render(tree());
      const input = await findByTestId(view, 'housegains.join.codeInput');
      expect(input).toHaveDisplayValue(code);

      await fireEvent.changeText(input, 'CD2345');
      await view.rerender(tree());
      expect(input).toHaveDisplayValue('CD2345');
      await fireEvent.press(view.getByTestId('housegains.join.back'));

      await view.rerender(tree());
      expect(view.queryByTestId('housegains.join')).toBeNull();

      // Expo Router can reuse the same route for a second native link event.
      deliverInvite(path, false);
      await view.rerender(tree());
      expect(view.getByTestId('housegains.join.codeInput')).toHaveDisplayValue(code);
      expect(joinHousehold).not.toHaveBeenCalled();
    },
  );

  test('holds a native invite through sign-in and leaves a later manual entry blank', async () => {
    const joinHousehold = jest.fn();
    const model = fakeModel({ ...joinModel, joinHousehold });
    deliverInvite('https://housegains.web.app/j/HG7K2P', true);
    const view = await render(
      appTree(model, { Entry: InviteEntry, auth: { ...signedIn(), status: 'signedOut' } }),
    );
    await findByTestId(view, 'housegains.auth.signIn');
    expect(view.queryByTestId('housegains.join')).toBeNull();

    await view.rerender(appTree(model, { Entry: InviteEntry }));
    expect(await findByTestId(view, 'housegains.join.codeInput')).toHaveDisplayValue('HG7K2P');
    await fireEvent.press(view.getByTestId('housegains.join.back'));
    await fireEvent.press(view.getByText('Join a household instead'));
    expect(view.getByTestId('housegains.join.codeInput')).toHaveDisplayValue('');
    expect(joinHousehold).not.toHaveBeenCalled();
  });

  test('holds an invite through first-run theme selection', async () => {
    mockThemeId = null;
    deliverInvite('https://housegains.web.app/j/HG7K2P', true);
    const view = await render(appTree(fakeModel(joinModel), { Entry: InviteEntry }));
    const choose = await findByTestId(view, 'theme-choose.sticker');
    expect(view.queryByTestId('housegains.join')).toBeNull();

    await fireEvent.press(choose);
    expect(await findByTestId(view, 'housegains.join.codeInput')).toHaveDisplayValue('HG7K2P');
  });

  test.each(['arcade', 'sticker', 'soft'] as const)(
    '%s shows only the decorative code glyphs over one accessible editable input',
    async (themeId) => {
      mockThemeId = themeId;
      mockRouteParams = { code: 'HG7K2P' };
      const view = await renderApp(fakeModel(joinModel));
      const input = await findByTestId(view, 'housegains.join.codeInput');
      expect(input).toHaveDisplayValue('HG7K2P');
      expect(view.getAllByLabelText(input.props.accessibilityLabel)).toEqual([input]);

      expect(view.queryByText('H')).toBeNull();
      const cells = view.getByTestId('housegains.join.codeCells', { includeHiddenElements: true });
      expect(cells).toHaveStyle({ backgroundColor: getThemeTokens(themeId).canvas, zIndex: 1 });
      expect(cells).toHaveProp('pointerEvents', 'none');
      expect(within(cells).getAllByText('H', { includeHiddenElements: true })).toHaveLength(1);

      await fireEvent.changeText(input, 'CD2345');
      expect(input).toHaveDisplayValue('CD2345');
      expect(within(cells).getAllByText('C', { includeHiddenElements: true })).toHaveLength(1);
    },
  );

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

  test('a malformed invite opens an empty editable code and never submits the visible prefix', async () => {
    mockRouteParams = { code: 'HG7K2P-extra' };
    const joinHousehold = jest.fn();
    const view = await renderApp(fakeModel({ ...joinModel, joinHousehold }));
    const input = await findByTestId(view, 'housegains.join.codeInput');
    expect(input).toHaveDisplayValue('');
    expect(view.getByTestId('housegains.join.error')).toBeTruthy();
    expect(view.getByTestId('housegains.join.submit')).toBeDisabled();
    await fireEvent.changeText(input, 'CD2345');
    expect(view.queryByTestId('housegains.join.error')).toBeNull();
    await fireEvent.press(view.getByTestId('housegains.join.submit'));
    expect(joinHousehold.mock.calls).toEqual([['CD2345']]);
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
  test.each(['local', 'remote'])(
    'a %s undo cannot trigger a late finish screen',
    async (source) => {
      let resolve!: () => void;
      const delayed = new Promise<void>((done) => {
        resolve = done;
      });
      const step = instance.subtasks[0];
      const second = instance.subtasks[1];
      const other = { ...me, id: 'other', name: 'Jo', role: 'member' as const };
      const shown: Instance = {
        ...instance,
        subtasks: [step, second],
        status: 'partial',
        completions: [
          {
            id: 'earlier',
            instanceId: instance.id,
            subtaskId: second.id,
            memberId: other.id,
            xp: second.xp,
            completedAt: NOW,
            isAssist: false,
          },
        ],
      };
      const model = fakeModel({
        household: { ...household, members: [me, other] },
        instances: [shown],
        completeSubtask: async () => {
          await delayed;
          return { completionId: 'first', status: 'done', celebrations: [] };
        },
        undoSubtask: jest.fn(async () => {}),
      });
      const view = await renderApp(model);
      await fireEvent.press(await findByTestId(view, 'housegains.dashboard.chore.' + shown.id));
      await fireEvent.press(await findByTestId(view, 'housegains.choreDetail.done.' + step.id));
      const finished: Instance = {
        ...shown,
        status: 'done',
        completions: [
          ...shown.completions,
          {
            id: 'first',
            instanceId: shown.id,
            subtaskId: step.id,
            memberId: me.id,
            xp: step.xp,
            completedAt: NOW,
            isAssist: false,
          },
        ],
      };
      await view.rerender(appTree({ ...model, instances: [finished] }));
      if (source === 'local') {
        await fireEvent.press(await findByTestId(view, 'housegains.choreDetail.undo.' + step.id));
        expect(model.undoSubtask).toHaveBeenCalledWith(shown.id, step.id);
        await view.rerender(appTree(model));
      } else {
        const reverted = { ...shown, completions: finished.completions.slice(1) };
        await view.rerender(appTree({ ...model, instances: [reverted] }));
        expect(model.undoSubtask).not.toHaveBeenCalled();
      }
      await act(async () => resolve());
      expect(view.getByTestId('housegains.choreDetail')).toBeTruthy();
      expect(view.queryByTestId('housegains.celebration.pendingBack')).toBeNull();
    },
  );

  test('returns to live detail if the completion snapshot never arrives', async () => {
    jest.useFakeTimers({ now: new Date(NOW) });
    const model = fakeModel({
      completeSubtask: async () => ({ completionId: 'missing', status: 'done', celebrations: [] }),
    });
    const view = await renderApp(model);
    await fireEvent.press(await findByTestId(view, 'housegains.dashboard.chore.' + instance.id));
    await fireEvent.press(
      await findByTestId(view, 'housegains.choreDetail.done.' + instance.subtasks[0].id),
    );
    expect(view.getByTestId('housegains.celebration.pendingBack')).toBeTruthy();
    await act(() => jest.advanceTimersByTimeAsync(10000));
    expect(view.getByTestId('housegains.choreDetail.unconfirmed')).toBeTruthy();
    expect(view.queryByTestId('housegains.loading')).toBeNull();
  });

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
    // A peer undoes their step while my own receipt is still present.
    const reopened: Instance = {
      ...completed,
      status: 'partial',
      completions: completed.completions.slice(0, 1),
      bonusAwards: {},
    };
    await view.rerender(appTree({ ...model, instances: [reopened] }));
    expect(view.getByTestId('housegains.choreDetail.updated')).toBeTruthy();
    expect(view.getByTestId('housegains.choreDetail.done.' + subtasks[1].id)).toBeTruthy();
    expect(view.queryByTestId('housegains.celebration.pendingBack')).toBeNull();
    await view.rerender(appTree({ ...model, instances: [completed] }));
    expect(view.getByTestId('housegains.choreDetail')).toBeTruthy();
    await fireEvent.press(view.getByTestId('housegains.choreDetail.back'));
    expect(view.getByTestId('housegains.dashboard.chore.' + shown.id)).toBeTruthy();
  });
});
