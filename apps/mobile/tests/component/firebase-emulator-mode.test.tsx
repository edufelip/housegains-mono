import { getApp } from '@react-native-firebase/app';
import messaging from '@react-native-firebase/messaging';
import remoteConfig from '@react-native-firebase/remote-config';
import { fireEvent, render, renderHook, waitFor } from '@testing-library/react-native';
import { Platform, Text } from 'react-native';
import { signOut } from '@/features/account/account-api';
import { ThemeProvider, useAppearance } from '@/features/appearance';
import { enableReminders, useReminderTokenSync } from '@/features/notifications/reminders';
import { HouseGainsCrashBoundary } from '@/features/observability/crashlytics';
import { SettingsCrashTrigger } from '@/features/observability/settings-crash-trigger.dev';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: async () => null },
}));

jest.mock('@react-native-firebase/app', () => ({
  getApp: jest.fn(() => ({ options: { projectId: 'demo-housegains' } })),
}));

jest.mock('@react-native-firebase/crashlytics', () => {
  throw new Error('Crashlytics must not load in emulator mode');
});
jest.mock('@react-native-firebase/messaging', () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock('@react-native-firebase/remote-config', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const firebase = (
  globalThis as unknown as {
    mockFirebase: {
      currentUser: { uid: string } | null;
      signOuts: number;
      emulatorRoutes: unknown[][];
      authStateListener?: unknown;
    };
  }
).mockFirebase;

it('routes the native demo project to the local Auth, Firestore, and Functions emulators', () => {
  const host = Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
  expect(firebase.emulatorRoutes).toEqual([
    ['auth', `http://${host}:9099`],
    ['firestore', host, 8080],
    ['functions', host, 5001, 'us-central1'],
  ]);
});

it('hydrates the ThemeProvider with bundled styles and leaves Remote Config idle', async () => {
  const { result } = await renderHook(useAppearance, { wrapper: ThemeProvider });

  await waitFor(() => expect(result.current.hydrated).toBe(true));
  expect(result.current.configReport.source).toBe('bundled');
  expect(remoteConfig).not.toHaveBeenCalled();
});

it('skips messaging on reminder setup, token sync, and sign-out while clearing Auth', async () => {
  firebase.currentUser = { uid: 'emulator-user' };
  const priorSignOuts = firebase.signOuts;
  const { unmount } = await renderHook(useReminderTokenSync);

  expect(firebase.authStateListener).toBeUndefined();
  await expect(enableReminders()).resolves.toBe(false);
  await signOut();
  expect(firebase.currentUser).toBeNull();
  expect(firebase.signOuts).toBe(priorSignOuts + 1);
  expect(messaging).not.toHaveBeenCalled();
  await unmount();
});

it('keeps the error boundary while skipping crash reporting', () => {
  const boundary = new HouseGainsCrashBoundary({ children: null });
  expect(HouseGainsCrashBoundary.getDerivedStateFromError()).toEqual({ failed: true });
  boundary.componentDidCatch(new Error('test render failure'), { componentStack: '' });
});

it('leaves the household name inert on the native demo project even with the dev module', async () => {
  const { getByText } = await render(
    <SettingsCrashTrigger>
      <Text>Household</Text>
    </SettingsCrashTrigger>,
  );
  await fireEvent(getByText('Household'), 'longPress');
  expect(getApp).not.toHaveBeenCalled();
});

it('requires a native demo rebuild when Metro requests emulators for a shared-project app', () => {
  const previousFlag = process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS;
  const routeCount = firebase.emulatorRoutes.length;
  const demoApp = getApp();
  try {
    process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS = '1';

    jest.mocked(getApp).mockReturnValueOnce({
      ...demoApp,
      options: { ...demoApp.options, projectId: 'housegains' },
    });
    jest.isolateModules(() => {
      expect(() => require('@/features/firebase')).toThrow(
        /native demo-housegains app.*rebuild.*bun run android:dev or bun run ios:dev/,
      );
    });
    expect(firebase.emulatorRoutes).toHaveLength(routeCount);
  } finally {
    if (previousFlag === undefined) delete process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS;
    else process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS = previousFlag;
  }
});
