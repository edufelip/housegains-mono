import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import HouseGainsEntry from '@/app/index';
import { THEME_IDS, type ThemeId } from '@/features/appearance/types';
import { HouseholdProvider } from '@/features/household';
import { householdCalls } from '@/features/household/firebase-household-client';
import type * as ThemeTokens from '@/features/appearance/tokens';
import type * as HouseGainsCatalog from '@/localization/housegains/catalog';
import type * as ReactNative from 'react-native';
import type * as SafeAreaContext from 'react-native-safe-area-context';

interface Listener {
  next(snapshot: object): void;
  fail(error: Error): void;
}

const mockListeners = new Map<string, Listener>();
let mockSelected: ThemeId | null;
let mockUid: string;
let mockInvite: string | undefined;

jest.mock('@react-native-firebase/firestore', () => {
  const query = (path: string) => ({
    collection: (name: string) => query(`${path}/${name}`),
    doc: (id: string) => query(`${path}/${id}`),
    where: () => query(path),
    orderBy: () => query(path),
    limit: () => query(path),
    onSnapshot: (
      first: Listener['next'] | object,
      second: Listener['next'] | Listener['fail'],
      third?: Listener['fail'],
    ) => {
      const listener = third
        ? { next: second, fail: third }
        : { next: first as Listener['next'], fail: second };
      mockListeners.set(path, listener);
      return () => {
        if (mockListeners.get(path) === listener) mockListeners.delete(path);
      };
    },
  });
  const firestore = () => ({
    useEmulator: () => undefined,
    collection: (name: string) => query(name),
  });
  firestore.Timestamp = { fromDate: (date: Date) => date };
  return firestore;
});

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<typeof SafeAreaContext>('react-native-safe-area-context'),
  SafeAreaView: jest.requireActual<typeof ReactNative>('react-native').View,
}));
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({ code: mockInvite }) }));
jest.mock('@/features/auth', () => ({
  useAuth: () => ({ status: 'signedIn', user: { uid: mockUid } }),
}));
jest.mock('@/features/appearance', () => {
  const { getThemeTokens } = jest.requireActual<typeof ThemeTokens>('@/features/appearance/tokens');
  return {
    useAppearance: () => ({
      hydrated: true,
      selected: mockSelected,
      themeId: mockSelected ?? 'arcade',
      tokens: getThemeTokens(mockSelected ?? 'arcade'),
    }),
  };
});
jest.mock('@/localization/locale-context', () => ({
  useLocale: () => ({ diagnostic: { hydration: 'hydrated' } }),
}));
jest.mock('@/localization/housegains', () => {
  const { translateHouseGains } = jest.requireActual<typeof HouseGainsCatalog>(
    '@/localization/housegains/catalog',
  );
  return {
    useHouseGainsTranslation: () => ({
      locale: 'en-US',
      t: (key: string, params?: Record<string, string | number>) =>
        translateHouseGains('en-US', key, params),
    }),
  };
});
jest.mock('@/features/onboarding/theme-picker-screen', () => ({
  __esModule: true,
  default: () => {
    const { Text } = jest.requireActual<typeof ReactNative>('react-native');
    return <Text>Appearance picker</Text>;
  },
}));
jest.mock('@/features/rating', () => ({ RatingBanner: () => null }));
jest.mock('@/features/notifications/reminders', () => ({ useReminderTokenSync: () => undefined }));
jest.mock('@/features/notifications/reminder-offer', () => ({ ReminderOffer: () => null }));
jest.mock('@/features/gamification', () => ({
  CelebrationHost: () => null,
  useGamification: () => ({ visible: false }),
}));

const HOME = 'households/home';
const LOAD_ERROR = 'Could not load this screen';
const initialMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 56, bottom: 34, left: 9, right: 9 },
};

function App() {
  return (
    <SafeAreaProvider initialMetrics={initialMetrics}>
      <HouseholdProvider>
        <HouseGainsEntry />
      </HouseholdProvider>
    </SafeAreaProvider>
  );
}

function doc(path: string, data?: object, fromCache = false) {
  mockListeners.get(path)!.next({
    exists: () => data !== undefined,
    data: () => data,
    metadata: { fromCache },
  });
}

function collection(path: string, records: Record<string, object> = {}, fromCache = false) {
  mockListeners.get(`${HOME}/${path}`)!.next({
    docs: Object.entries(records).map(([id, data]) => ({ id, data: () => data })),
    metadata: { fromCache },
  });
}

function fail(path: string) {
  mockListeners.get(path)!.fail(new Error('permission-denied'));
}

async function profile() {
  await act(() => doc(`users/${mockUid}`, { householdId: 'home' }));
}

const householdData = {
  name: 'Willow House',
  icon: '🏠',
  color: '#7c5cff',
  timeZone: 'UTC',
};

function household() {
  doc(HOME, { ...householdData, setupComplete: true });
}

function members() {
  collection('members', { [mockUid]: { name: 'Riley', initials: 'RI', xp: 20 } });
}

const choreName = 'Clean the hallway';
const choreSnapshot = {
  name: choreName,
  icon: '🧹',
  category: 'cleaning',
  recurrence: 'daily',
  dueTime: '18:00',
};
const subtasks = [{ id: 'sweep', name: 'Sweep', xp: 10, position: 0 }];

function choreData() {
  return { ...choreSnapshot, subtasks, bonusXp: 0, assigneeIds: [mockUid], isActive: true };
}

function instances() {
  collection('instances', {
    work: {
      choreId: 'hallway',
      choreSnapshot,
      status: 'open',
      dueAt: new Date(new Date().setUTCHours(23, 59, 59, 999)),
      assigneeIds: [mockUid],
      subtasks,
      bonusXp: 0,
    },
  });
}

function ledger() {
  collection('ledger', {
    earn: {
      instanceId: 'previous-work',
      subtaskId: 'sweep',
      memberId: mockUid,
      amount: 20,
      source: 'subtask',
      createdAt: new Date(),
    },
  });
}

beforeEach(() => {
  mockListeners.clear();
  mockSelected = 'arcade';
  mockUid = 'member';
  mockInvite = undefined;
});

it('blocks onboarding on profile failure with no theme chosen and resumes after confirmed absence', async () => {
  mockSelected = null;
  await render(<App />);
  await act(() => doc('users/member', undefined, true));
  expect(screen.getByTestId('housegains.loading')).toBeTruthy();
  expect(screen.queryByText('Appearance picker')).toBeNull();
  await act(() => fail('users/member'));
  expect(screen.getByTestId('housegains.storageError')).toBeTruthy();
  await fireEvent.press(screen.getByText('Try again'));
  expect(screen.getByTestId('housegains.loading')).toBeTruthy();
  await act(() => doc('users/member', { householdId: null }));
  expect(screen.getByText('Appearance picker')).toBeTruthy();
  expect(screen.queryByText(LOAD_ERROR)).toBeNull();
});

it.each([HOME, `${HOME}/members`])(
  'blocks existing household startup when %s fails and resumes Today after retry',
  async (path) => {
    await render(<App />);
    await profile();
    await act(() => {
      if (path === HOME) members();
      else household();
      fail(path);
    });
    expect(screen.getByTestId('housegains.storageError')).toBeTruthy();
    expect(screen.queryByTestId('housegains.tab.today')).toBeNull();
    await fireEvent.press(screen.getByText('Try again'));
    await profile();
    await act(() => {
      household();
      members();
      collection('chores');
      collection('instances');
      collection('ledger');
    });
    expect(screen.getByTestId('housegains.tab.today')).toBeTruthy();
    expect(screen.queryByText(LOAD_ERROR)).toBeNull();
  },
);

it('routes confirmed absence to create and a pending invite to join after retry', async () => {
  const app = await render(<App />);
  await act(() => doc('users/member', { householdId: null }));
  expect(screen.getByTestId('housegains.onboarding.createHousehold')).toBeTruthy();
  mockUid = 'other';
  mockInvite = 'ABC234';
  await app.rerender(<App />);
  await act(() => fail('users/other'));
  expect(screen.getByTestId('housegains.storageError')).toBeTruthy();
  await fireEvent.press(screen.getByText('Try again'));
  await act(() => doc('users/other', { householdId: null }));
  expect(screen.getByDisplayValue('ABC234')).toBeTruthy();
});

it.each(THEME_IDS)(
  'keeps %s work and its fixed dock inside the Today safe area when scores fail',
  async (theme) => {
    mockSelected = theme;
    await render(<App />);
    await profile();
    await act(() => {
      household();
      members();
      instances();
      collection('chores');
      fail(`${HOME}/ledger`);
    });

    const safeArea = screen.getByTestId('housegains.tab.today');
    expect(safeArea.props.edges).toEqual(['top', 'right', 'bottom', 'left']);
    const scroll = safeArea.queryAll((node) => node.type === 'RCTScrollView')[0];
    const dock = screen.getByTestId(`housegains.dock.${theme}`);
    expect(scroll.queryAll((node) => node === dock)).toHaveLength(0);
    expect(safeArea.queryAll((node) => node === dock)).toHaveLength(1);
    expect(scroll.queryAll((node) => node === screen.getByText(choreName))).toHaveLength(1);
    expect(screen.getByText(choreName)).toBeTruthy();
    expect(screen.getByText(LOAD_ERROR)).toBeTruthy();
    expect(screen.queryByText('#1')).toBeNull();

    await fireEvent.press(screen.getByText('Try again'));
    expect(screen.getAllByText(choreName)).toHaveLength(2);
    await act(() => collection('ledger'));
    expect(screen.queryByText(LOAD_ERROR)).toBeNull();
  },
);

it('preserves available feed posts and closed-week results with section-level retries', async () => {
  await render(<App />);
  await profile();
  await act(() => {
    household();
    members();
    fail(`${HOME}/instances`);
    collection('chores');
    fail(`${HOME}/ledger`);
    collection('feed', { post: { instanceId: 'work', memberId: mockUid, createdAt: new Date() } });
    collection('weeks', {
      closed: { weekStart: '2026-11-23', topMember: { memberId: mockUid, xp: 20, subtasks: 2 } },
    });
  });
  await fireEvent.press(screen.getByTestId('housegains.dock.arcade.feed'));
  expect(screen.getByTestId('housegains.feed.post.post')).toBeTruthy();
  expect(screen.getByText(LOAD_ERROR)).toBeTruthy();
  await fireEvent.press(screen.getByText('Try again'));
  await act(() => instances());
  expect(screen.getByText(new RegExp(choreName))).toBeTruthy();
  expect(screen.queryByText(LOAD_ERROR)).toBeNull();

  await act(() => {
    fail(`${HOME}/feed`);
    fail(`${HOME}/instances`);
  });
  expect(screen.getByText(new RegExp(choreName))).toBeTruthy();
  expect(screen.getAllByText('Try again')).toHaveLength(1);
  await fireEvent.press(screen.getByText('Try again'));
  expect(screen.getByText(new RegExp(choreName))).toBeTruthy();
  await act(() => collection('feed'));
  expect(screen.getByText('No activity yet')).toBeTruthy();

  await act(() => fail(`${HOME}/ledger`));
  await fireEvent.press(screen.getByTestId('housegains.dock.arcade.ranks'));
  expect(screen.getByTestId('housegains.ranks.lastWeek.topName')).toHaveTextContent('Riley');
  expect(screen.getByText(LOAD_ERROR)).toBeTruthy();
  expect(screen.queryByText('#1')).toBeNull();
});

it('does not carry a failed session or a retired listener callback across accounts', async () => {
  const app = await render(<App />);
  const previous = mockListeners.get('users/member')!;
  await act(() => fail('users/member'));
  expect(screen.getByTestId('housegains.storageError')).toBeTruthy();
  mockUid = 'other';
  await app.rerender(<App />);
  await act(() => previous.fail(new Error('old session')));
  expect(screen.queryByTestId('housegains.storageError')).toBeNull();
  await act(() => doc('users/other', { householdId: null }));
  expect(screen.getByTestId('housegains.onboarding.createHousehold')).toBeTruthy();
});

it('suppresses false Today, Feed, and last-week empties while their listeners are unavailable', async () => {
  await render(<App />);
  await profile();
  await act(() => {
    household();
    members();
    collection('chores');
    ledger();
    fail(`${HOME}/instances`);
    collection('feed', {}, true);
    fail(`${HOME}/feed`);
    fail(`${HOME}/weeks`);
  });

  expect(screen.getByText(LOAD_ERROR)).toBeTruthy();
  expect(screen.getByText('#1')).toBeTruthy();
  expect(screen.queryByText('No chores yet')).toBeNull();
  await fireEvent.press(screen.getByTestId('housegains.dock.arcade.feed'));
  expect(screen.getByText(LOAD_ERROR)).toBeTruthy();
  expect(screen.queryByText('No activity yet')).toBeNull();
  await fireEvent.press(screen.getByText('Try again'));
  await act(() => collection('feed'));
  expect(screen.getByText('No activity yet')).toBeTruthy();
  await act(() => fail(`${HOME}/weeks`));
  await fireEvent.press(screen.getByTestId('housegains.dock.arcade.ranks'));
  expect(screen.getByText(LOAD_ERROR)).toBeTruthy();
  expect(screen.getByText('#1')).toBeTruthy();
  expect(screen.queryByText('No week has closed yet.')).toBeNull();
});

it('waits for confirmation before routing a cached missing membership to create', async () => {
  await render(<App />);
  await profile();
  await act(() => {
    household();
    collection('members', {}, true);
  });
  expect(screen.getByTestId('housegains.loading')).toBeTruthy();
  await act(() => collection('members'));
  expect(screen.getByTestId('housegains.onboarding.createHousehold')).toBeTruthy();
});

it('offers retry when the profile listener stays offline with only a cache miss', async () => {
  jest.useFakeTimers();
  try {
    await render(<App />);
    await act(() => doc('users/member', undefined, true));
    expect(screen.getByTestId('housegains.loading')).toBeTruthy();
    await act(() => jest.advanceTimersByTime(5000));
    expect(screen.getByTestId('housegains.storageError')).toBeTruthy();
  } finally {
    jest.useRealTimers();
  }
});

it.each(THEME_IDS)('keeps %s Today work and scores through failure and retry', async (theme) => {
  mockSelected = theme;
  await render(<App />);
  await profile();
  await act(() => {
    household();
    members();
    instances();
    collection('chores');
    ledger();
  });

  await act(() => {
    fail('users/member');
    fail(HOME);
    fail(`${HOME}/members`);
    fail(`${HOME}/instances`);
    fail(`${HOME}/ledger`);
  });
  expect(screen.getByText(choreName)).toBeTruthy();
  expect(screen.getAllByText('20').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Try again')).toHaveLength(1);
  expect(screen.queryByTestId('housegains.storageError')).toBeNull();

  await fireEvent.press(screen.getByText('Try again'));
  expect(screen.getAllByText(choreName)).toHaveLength(2);
  expect(screen.getAllByText('20').length).toBeGreaterThan(0);
  await profile();
  await act(() => {
    household();
    members();
    collection('instances');
    collection('ledger');
  });
  expect(screen.queryByText(choreName)).toBeNull();
  expect(screen.queryByText(LOAD_ERROR)).toBeNull();
});

it('keeps both Ranks snapshots through failure and retry', async () => {
  await render(<App />);
  await profile();
  await act(() => {
    household();
    members();
    ledger();
    collection('weeks', {
      closed: { weekStart: '2026-11-23', topMember: { memberId: mockUid, xp: 20, subtasks: 2 } },
    });
  });
  await fireEvent.press(screen.getByTestId('housegains.dock.arcade.ranks'));
  const expectRanks = () => {
    expect(screen.getAllByText('#1').length).toBeGreaterThan(0);
    expect(screen.getByTestId('housegains.ranks.lastWeek.topName')).toHaveTextContent('Riley');
  };

  await act(() => {
    fail(`${HOME}/ledger`);
    fail(`${HOME}/weeks`);
  });
  expectRanks();
  expect(screen.getAllByText('Try again')).toHaveLength(1);

  await fireEvent.press(screen.getByText('Try again'));
  expectRanks();
  await act(() => {
    collection('ledger');
    collection('weeks');
  });
  expect(screen.getByTestId('housegains.ranks.lastWeek.empty')).toBeTruthy();
  expect(screen.queryByText(LOAD_ERROR)).toBeNull();
});

it('prioritizes a first membership error over a missing household document', async () => {
  await render(<App />);
  await profile();
  await act(() => doc(HOME));
  expect(screen.getByTestId('housegains.loading')).toBeTruthy();
  await act(() => fail(`${HOME}/members`));
  expect(screen.getByTestId('housegains.storageError')).toBeTruthy();
  expect(screen.queryByTestId('housegains.onboarding.createHousehold')).toBeNull();

  await fireEvent.press(screen.getByText('Try again'));
  await profile();
  expect(screen.getByTestId('housegains.loading')).toBeTruthy();
  await act(() => {
    household();
    members();
  });
  expect(screen.getByTestId('housegains.tab.today')).toBeTruthy();
});

it.each(['users/member', HOME, `${HOME}/members`])(
  'shows a retry when %s fails on its own after hydration',
  async (path) => {
    await render(<App />);
    await profile();
    await act(() => {
      household();
      members();
      instances();
    });
    await act(() => fail(path));
    expect(screen.getByText(choreName)).toBeTruthy();
    expect(screen.getAllByText('Try again')).toHaveLength(1);
    expect(screen.queryByTestId('housegains.storageError')).toBeNull();
  },
);

const INVITE_PATH = `${HOME}/meta/invite`;
const CATALOG_TOGGLE = 'housegains.catalog.toggle.catalog-kitchen-blitz';

function incompleteCreator() {
  doc(HOME, { ...householdData, setupComplete: false });
  collection('members', { [mockUid]: { name: 'Riley', role: 'creator' } });
}

function inviteData(code: string) {
  return {
    code,
    expiresAt: new Date(Date.now() + 86_400_000),
    uses: 0,
    maxUses: 8,
    revoked: false,
  };
}

async function openSetupInvite() {
  await render(<App />);
  await profile();
  await act(() => {
    incompleteCreator();
    collection('chores');
  });
  await fireEvent.press(screen.getByTestId('housegains.catalog.next'));
}

it.each([false, true])(
  'waits for saved setup selections when the chore read fails = %s',
  async (fails) => {
    await render(<App />);
    await profile();
    await act(() => {
      incompleteCreator();
      collection('chores', {}, true);
    });
    expect(screen.getByTestId('housegains.loading')).toBeTruthy();
    expect(screen.queryByTestId(CATALOG_TOGGLE)).toBeNull();
    if (fails) {
      const previous = mockListeners.get(`${HOME}/chores`)!;
      await act(() => fail(`${HOME}/chores`));
      expect(screen.getByTestId('housegains.storageError')).toBeTruthy();
      expect(screen.queryByTestId(CATALOG_TOGGLE)).toBeNull();
      await fireEvent.press(screen.getByText('Try again'));
      await act(() => previous.next({ docs: [], metadata: { fromCache: false } }));
      expect(screen.getByTestId('housegains.loading')).toBeTruthy();
    }
    await act(() =>
      collection('chores', { saved: { ...choreData(), catalogId: 'catalog-kitchen-blitz' } }),
    );
    expect(screen.getByTestId(CATALOG_TOGGLE)).toBeSelected();
  },
);

it('hides a delivered invite after listener failure and restores sharing on confirmed retry', async () => {
  await openSetupInvite();
  expect(screen.queryByText('Generate a new code')).toBeNull();
  await act(() => doc(INVITE_PATH, inviteData('ABC234'), true));
  expect(screen.queryByTestId('housegains.invite.qrCard')).toBeNull();
  await act(() => doc(INVITE_PATH, inviteData('ABC234')));
  expect(screen.getByText('https://housegains.web.app/j/ABC234')).toBeTruthy();
  const retired = mockListeners.get(INVITE_PATH)!;
  await act(() => fail(INVITE_PATH));
  expect(screen.queryByTestId('housegains.invite.qrCard')).toBeNull();
  expect(screen.queryByText('Generate a new code')).toBeNull();
  expect(screen.getByTestId('housegains.invite.nextAssignments')).toBeTruthy();

  await fireEvent.press(screen.getByText('Try again'));
  await act(() => {
    retired.next({ data: () => inviteData('ABC234') });
    doc(INVITE_PATH, inviteData('ABC234'), true);
  });
  expect(screen.queryByTestId('housegains.invite.qrCard')).toBeNull();
  await act(() => doc(INVITE_PATH, inviteData('DEF567')));
  expect(screen.getByText('https://housegains.web.app/j/DEF567')).toBeTruthy();

  await act(() => doc(INVITE_PATH));
  expect(screen.getByText('Generate a new code')).toBeTruthy();
  expect(screen.queryByTestId('housegains.invite.qrCard')).toBeNull();
});

it('retires the rotated invite until the new listener confirms metadata', async () => {
  const rotate = jest.spyOn(householdCalls, 'rotateInvite').mockResolvedValue({
    code: 'DEF567',
    expiresAt: inviteData('DEF567').expiresAt.toISOString(),
  });
  try {
    await openSetupInvite();
    await act(() => doc(INVITE_PATH, inviteData('ABC234')));
    const retired = mockListeners.get(INVITE_PATH)!;
    await fireEvent.press(screen.getByTestId('housegains.invite.regenerate'));
    expect(rotate).toHaveBeenCalledWith({ householdId: 'home' });
    expect(mockListeners.get(INVITE_PATH)).not.toBe(retired);
    await act(() => {
      retired.next({ data: () => inviteData('DEF567') });
      retired.fail(new Error('retired listener'));
      doc(INVITE_PATH, inviteData('ABC234'), true);
      doc(INVITE_PATH, inviteData('ABC234'));
    });
    expect(screen.queryByTestId('housegains.invite.qrCard')).toBeNull();
    expect(screen.queryByText('Generate a new code')).toBeNull();
    expect(screen.queryByText('Try again')).toBeNull();
    await act(() => doc(INVITE_PATH, inviteData('DEF567')));
    expect(screen.getByText('https://housegains.web.app/j/DEF567')).toBeTruthy();
  } finally {
    rotate.mockRestore();
  }
});

it('requires server confirmation after rotation loses its response', async () => {
  let rejectRotation!: (error: Error) => void;
  const request = new Promise<never>((_, reject) => {
    rejectRotation = reject;
  });
  const rotate = jest.spyOn(householdCalls, 'rotateInvite').mockReturnValue(request);
  try {
    await openSetupInvite();
    await act(() => doc(INVITE_PATH, inviteData('ABC234')));
    const prior = mockListeners.get(INVITE_PATH)!;
    await fireEvent.press(screen.getByTestId('housegains.invite.regenerate'));
    expect(screen.queryByTestId('housegains.invite.qrCard')).toBeNull();
    await act(async () => {
      rejectRotation(new Error('Connection lost'));
      await Promise.resolve();
    });
    expect(mockListeners.get(INVITE_PATH)).not.toBe(prior);
    await act(() => {
      prior.next({ data: () => inviteData('ABC234') });
      doc(INVITE_PATH, inviteData('ABC234'), true);
    });
    expect(screen.queryByText('Share invite link')).toBeNull();
    await act(() => doc(INVITE_PATH, inviteData('DEF567')));
    expect(screen.getByText('https://housegains.web.app/j/DEF567')).toBeTruthy();
  } finally {
    rotate.mockRestore();
  }
});

it('ignores an old invite listener after a household switch', async () => {
  await openSetupInvite();
  await act(() => doc(INVITE_PATH, inviteData('ABC234')));
  const retired = mockListeners.get(INVITE_PATH)!;
  await act(() => doc('users/member', { householdId: 'new' }));
  expect(mockListeners.has(INVITE_PATH)).toBe(false);
  await act(() => {
    doc('households/new', { ...householdData, name: 'New House' });
    mockListeners.get('households/new/members')!.next({
      docs: [{ id: mockUid, data: () => ({ name: 'Riley', role: 'creator' }) }],
    });
    retired.next({ data: () => inviteData('ABC234') });
    retired.fail(new Error('retired household'));
  });
  expect(screen.getByTestId('housegains.onboarding.invite')).toBeTruthy();
  expect(screen.queryByTestId('housegains.invite.qrCard')).toBeNull();
  expect(screen.queryByText('Try again')).toBeNull();
  await act(() => doc('households/new/meta/invite', inviteData('DEF567')));
  expect(screen.getByText('https://housegains.web.app/j/DEF567')).toBeTruthy();
});

it('preserves a chore draft when its source read fails and is retried', async () => {
  await render(<App />);
  await profile();
  const savedChore = choreData();
  await act(() => {
    household();
    collection('members', { [mockUid]: { name: 'Riley', role: 'creator' } });
    collection('chores', { hallway: savedChore });
  });
  await fireEvent.press(screen.getByTestId('housegains.dock.arcade.add'));
  await fireEvent.press(screen.getByTestId('housegains.chores.edit.hallway'));
  await fireEvent.changeText(screen.getByTestId('housegains.builder.name'), 'Sweep the hallway');
  await act(() => fail(`${HOME}/chores`));
  expect(screen.getByDisplayValue('Sweep the hallway')).toBeTruthy();
  await fireEvent.press(screen.getByText('Try again'));
  expect(screen.getByDisplayValue('Sweep the hallway')).toBeTruthy();
  await act(() => collection('chores', { hallway: savedChore }));
  expect(screen.getByDisplayValue('Sweep the hallway')).toBeTruthy();
  expect(screen.queryByText(LOAD_ERROR)).toBeNull();
});

it('keeps prior Today work but suppresses suggestions until Firestore confirms it again', async () => {
  await render(<App />);
  await profile();
  await act(() => {
    household();
    members();
    instances();
    collection('chores');
    ledger();
  });
  expect(screen.getByTestId('housegains.today.next')).toBeTruthy();
  await act(() => collection('instances', {}, true));
  expect(screen.queryByTestId('housegains.today.next')).toBeNull();
  expect(screen.getByText(choreName)).toBeTruthy();
  expect(screen.queryByTestId('housegains.today.starter')).toBeNull();
  await act(() => instances());
  expect(screen.getByTestId('housegains.today.next')).toBeTruthy();
});

it('withdraws confirmed recap copy on a cache miss until the closed week is confirmed again', async () => {
  await render(<App />);
  await profile();
  const weeks = {
    closed: {
      weekStart: '2026-11-23',
      weekEnd: '2026-11-29',
      members: { [mockUid]: { xp: 20, subtasks: 2 } },
    },
  };
  await act(() => {
    household();
    members();
    ledger();
    collection('weeks', weeks);
  });
  await fireEvent.press(screen.getByTestId('housegains.dock.arcade.ranks'));
  expect(await screen.findByTestId('housegains.weekly.recap.confirmed')).toBeTruthy();
  await act(() => collection('weeks', {}, true));
  expect(screen.queryByTestId('housegains.weekly.recap.confirmed')).toBeNull();
  await act(() => collection('weeks', weeks));
  expect(await screen.findByTestId('housegains.weekly.recap.confirmed')).toBeTruthy();
});
