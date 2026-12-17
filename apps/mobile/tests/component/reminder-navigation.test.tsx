import { render } from '@testing-library/react-native';
import * as React from 'react';
import { Text as MockScreenText } from 'react-native';
import RootLayout from '../../housegains-app/_layout';
import MockStackHomeEntry from '../../housegains-app/index';
import MockStackInviteEntry from '../../housegains-app/j/[code]';

const mockRouteCode = React.createContext<string | undefined>(undefined);
const mockShowInvite = React.createContext(false);
const mockRefreshListeners = new Set<(token: string) => void>();

// These tests exercise the standard Firebase service paths with mocks.
jest.mock('@/features/firebase/emulator-mode', () => ({ firebaseEmulatorsEnabled: false }));

jest.mock('expo-router', () => {
  const { useContext } = jest.requireActual<typeof React>('react');
  return {
    Stack: function MockStack() {
      const showInvite = useContext(mockShowInvite);
      // Opening the invite adds a route while the home entry stays mounted.
      return (
        <>
          <MockStackHomeEntry />
          {showInvite && (
            <mockRouteCode.Provider value="ABC234">
              <MockStackInviteEntry />
            </mockRouteCode.Provider>
          )}
        </>
      );
    },
    useLocalSearchParams: () => ({ code: useContext(mockRouteCode) }),
  };
});

function mockProvider({ children }: React.PropsWithChildren) {
  return children;
}

jest.mock('@expo-google-fonts/geist', () => ({ useFonts: () => [true] }));
jest.mock('@expo-google-fonts/geist-mono', () => ({}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaProvider: mockProvider }));
jest.mock('@/features/appearance', () => ({
  ThemeProvider: mockProvider,
  statusBarStyleFor: () => 'dark',
  useAppearance: () => ({ hydrated: true, selected: true, tokens: {} }),
}));
jest.mock('@/features/auth', () => ({
  AuthProvider: mockProvider,
  useAuth: () => ({ status: 'signedIn' }),
}));
jest.mock('@/features/gamification', () => ({
  GamificationProvider: mockProvider,
  CelebrationHost: () => null,
  useGamification: () => ({}),
}));
jest.mock('@/features/household', () => ({
  HouseholdProvider: mockProvider,
  useHousehold: () => ({
    hydrated: true,
    household: null,
    currentMember: { name: 'Test member' },
    chores: [],
  }),
}));
jest.mock('@/features/observability/crashlytics', () => ({
  HouseGainsCrashBoundary: mockProvider,
}));
jest.mock('@/localization/locale-context', () => ({
  LocaleProvider: mockProvider,
  useLocale: () => ({ diagnostic: { hydration: 'ready' } }),
}));
jest.mock('@/localization/housegains', () => ({
  useHouseGainsTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('@/components/housegains/ui', () => ({
  Screen: mockProvider,
  Label: MockScreenText,
}));
jest.mock('@/components/housegains/variants', () => ({}));
jest.mock('@/features/notifications/reminder-offer', () => ({ ReminderOffer: () => null }));
jest.mock('@/features/onboarding/theme-picker-screen', () => () => null);
jest.mock('@/features/rating', () => ({}));
jest.mock('@/features/housegains-screens/account-screens', () => ({}));
jest.mock('@/features/housegains-screens/catalog-screen', () => ({}));
jest.mock('@/features/housegains-screens/chore-screen-components', () => ({}));
jest.mock('@/features/housegains-screens/main-tab-screens', () => ({}));
jest.mock('@/features/housegains-screens/moderation-screens', () => ({}));
jest.mock('@/features/housegains-screens/create-household-screen', () => ({
  CreateHouseholdScreen: () => <MockScreenText testID="home-entry" />,
}));
jest.mock('@/features/housegains-screens/household-flow-screens', () => ({
  JoinHouseholdScreen: ({ initialCode }: { initialCode: string }) => (
    <MockScreenText testID="invite-entry">{initialCode}</MockScreenText>
  ),
}));

jest.mock('@react-native-firebase/auth', () => {
  const user = { uid: 'signed-in-user' };
  return () => ({
    useEmulator: () => undefined,
    currentUser: user,
    onAuthStateChanged: (listener: (currentUser: typeof user) => void) => {
      listener(user);
      return () => undefined;
    },
  });
});
jest.mock('@react-native-firebase/firestore', () => () => ({
  useEmulator: () => undefined,
  doc: () => ({
    onSnapshot: (
      listener: (snapshot: { data(): { remindersEnabled: boolean; fcmTokens: string[] } }) => void,
    ) => {
      listener({ data: () => ({ remindersEnabled: true, fcmTokens: ['registered-token'] }) });
      return () => undefined;
    },
  }),
}));
jest.mock('@react-native-firebase/messaging', () => () => ({
  onTokenRefresh: (listener: (token: string) => void) => {
    mockRefreshListeners.add(listener);
    return () => mockRefreshListeners.delete(listener);
  },
}));

function app(showInvite: boolean) {
  return (
    <mockShowInvite.Provider value={showInvite}>
      <RootLayout />
    </mockShowInvite.Provider>
  );
}

test('keeps a single token refresh listener when a warm invite retains the home entry', async () => {
  const view = await render(app(false));
  expect(view.getByTestId('home-entry')).toBeTruthy();
  expect(mockRefreshListeners.size).toBe(1);
  const homeListeners = new Set(mockRefreshListeners);

  await view.rerender(app(true));
  expect(view.getByTestId('home-entry')).toBeTruthy();
  expect(view.getByTestId('invite-entry')).toHaveTextContent('ABC234');
  expect(mockRefreshListeners).toEqual(homeListeners);

  await view.rerender(app(false));
  expect(view.queryByTestId('invite-entry')).toBeNull();
  expect(mockRefreshListeners).toEqual(homeListeners);

  await view.unmount();
  expect(mockRefreshListeners.size).toBe(0);
});
