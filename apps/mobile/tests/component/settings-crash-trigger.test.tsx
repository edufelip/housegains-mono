import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { Platform, Text } from 'react-native';
import { SettingsCrashTrigger as StubTrigger } from '@/features/observability/settings-crash-trigger';
import {
  devFirebaseAppIds,
  SettingsCrashTrigger as DevTrigger,
} from '@/features/observability/settings-crash-trigger.dev';

const mockCrash = jest.fn();
const mockLoadCrashlytics = jest.fn();
const mockGetApp = jest.fn();

jest.mock('@react-native-firebase/app', () => ({
  getApp: () => mockGetApp(),
}));
jest.mock('@/features/firebase/emulator-mode', () => ({ firebaseEmulatorsEnabled: false }));
jest.mock('@react-native-firebase/crashlytics', () => {
  mockLoadCrashlytics();
  return { default: () => ({ crash: mockCrash }) };
});
jest.mock('expo/metro-config', () => ({
  getDefaultConfig: () => ({
    resolver: {},
    server: { rewriteRequestUrl: (url: string) => url.replace('virtual', 'resolved') },
  }),
}));

it('leaves the default household label inert without loading Crashlytics', async () => {
  await render(
    <StubTrigger>
      <Text>Household</Text>
    </StubTrigger>,
  );
  await fireEvent(screen.getByText('Household'), 'longPress');
  expect(mockLoadCrashlytics).not.toHaveBeenCalled();
  expect(mockCrash).not.toHaveBeenCalled();
});

it('keeps a shared-project app with a different native app ID inert on dev Metro', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  mockGetApp.mockReturnValue({ options: { projectId: 'housegains', appId: 'different-app-id' } });
  await render(
    <DevTrigger>
      <Text>Household</Text>
    </DevTrigger>,
  );
  await fireEvent(screen.getByText('Household'), 'longPress');
  expect(mockLoadCrashlytics).not.toHaveBeenCalled();
  expect(mockCrash).not.toHaveBeenCalled();
});

it.each(['android', 'ios'] as const)(
  'loads Crashlytics lazily and calls crash only on the dev long press on %s',
  async (platform) => {
    jest.replaceProperty(Platform, 'OS', platform);
    mockGetApp.mockReturnValue({
      options: { projectId: 'housegains', appId: devFirebaseAppIds[platform] },
    });
    await render(
      <DevTrigger>
        <Text>Household</Text>
      </DevTrigger>,
    );
    jest.useFakeTimers();
    try {
      const household = screen.getByText('Household');
      const user = userEvent.setup();
      await user.press(household);
      await user.longPress(household, { duration: 4999 });
      expect(mockLoadCrashlytics).not.toHaveBeenCalled();
      expect(mockCrash).not.toHaveBeenCalled();
      await user.longPress(household, { duration: 5000 });
      expect(mockCrash).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  },
);

it.each([
  ['dev', 'dev', undefined, undefined, 'ios', true],
  ['dev', undefined, undefined, undefined, 'android', true],
  ['prod', 'dev', undefined, undefined, 'android', false],
  ['prod', 'prod', undefined, undefined, 'ios', false],
  ['dev', 'prod', undefined, undefined, 'ios', false],
  ['dev', 'dev', '1', undefined, 'android', false],
  [undefined, 'dev', undefined, undefined, 'ios', false],
  ['typo', 'dev', undefined, undefined, 'android', false],
  ['dev', 'dev', undefined, undefined, 'web', false],
  ['dev', 'dev', undefined, 'com.housegains.app', 'ios', false],
  ['dev', 'dev', undefined, 'com.housegains.app.dev', 'ios', true],
] as const)(
  'resolves the gesture for %s/%s/%s/%s on %s only when enabled',
  (variant, environment, emulators, iosBundleId, platform, enabled) => {
    const env = { ...process.env };
    const overrides = {
      APP_VARIANT: variant,
      PRODUCT_BUNDLE_IDENTIFIER: iosBundleId,
      EXPO_PUBLIC_ENV: environment,
      EXPO_PUBLIC_USE_FIREBASE_EMULATORS: emulators,
    };
    try {
      for (const [key, value] of Object.entries(overrides)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      jest.isolateModules(() => {
        const config = require('../../metro.config');
        const moduleName = '../observability/settings-crash-trigger';
        const stub = require.resolve('@/features/observability/settings-crash-trigger');
        const context = {
          resolveRequest: jest.fn(() => ({ type: 'sourceFile', filePath: stub })),
        };
        const result = config.resolver.resolveRequest(context, moduleName, platform);
        expect(result).toEqual({
          type: 'sourceFile',
          filePath: enabled ? stub.replace(/\.tsx$/, '.dev.tsx') : stub,
        });
        if (enabled) expect(context.resolveRequest).not.toHaveBeenCalled();
        else expect(context.resolveRequest).toHaveBeenCalledWith(context, moduleName, platform);
      });
    } finally {
      for (const key of Object.keys(overrides)) {
        if (env[key] === undefined) delete process.env[key];
        else process.env[key] = env[key];
      }
    }
  },
);

it.each([
  ['dev', 'dev', '1', '1', 'ios', true],
  ['dev', 'dev', '1', '1', 'android', false],
  ['dev', 'dev', '1', '0', 'ios', false],
  ['dev', 'dev', '0', '1', 'ios', false],
  ['dev', 'prod', '1', '1', 'ios', false],
  ['prod', 'dev', '1', '1', 'ios', false],
] as const)(
  'limits the Metro dev flag override to the iOS test session (%s/%s/%s/%s/%s)',
  (variant, environment, emulators, runner, platform, active) => {
    const env = jest.replaceProperty(process, 'env', {
      ...process.env,
      APP_VARIANT: variant,
      EXPO_PUBLIC_ENV: environment,
      EXPO_PUBLIC_USE_FIREBASE_EMULATORS: emulators,
      HOUSEGAINS_ASHNAZG_IOS: runner,
    });
    try {
      jest.isolateModules(() => {
        const config = require('../../metro.config');
        const rewrite = config.server.rewriteRequestUrl;
        expect(rewrite(`/virtual.bundle?dev=true&platform=${platform}`)).toBe(
          `/resolved.bundle?dev=${!active}&platform=${platform}`,
        );
        expect(rewrite('/asset?platform=ios&otherdev=true')).toBe(
          '/asset?platform=ios&otherdev=true',
        );
      });
    } finally {
      env.restore();
    }
  },
);
