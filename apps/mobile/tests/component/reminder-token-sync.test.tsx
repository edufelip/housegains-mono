import { act, render } from '@testing-library/react-native';
import React from 'react';
import {
  disableReminders,
  enableReminders,
  useReminderTokenSync,
} from '@/features/notifications/reminders';

type User = { uid: string };
type Profile = { remindersEnabled: boolean; fcmTokens: string[] };
type Snapshot = { data: () => Profile | undefined };

const mockProfiles = new Map<string, Profile>();
const mockWatchers = new Map<string, (snapshot: Snapshot) => void>();
const mockRefreshListeners = new Set<(token: string) => void>();
const mockSnapshot = (path: string): Snapshot => {
  const profile = mockProfiles.get(path);
  return { data: () => profile };
};
const mockGet = jest.fn((path: string) => Promise.resolve(mockSnapshot(path)));
const mockUpdate = jest.fn((path: string, patch: Partial<Profile>) => {
  const profile = mockProfiles.get(path)!;
  mockProfiles.set(path, {
    ...profile,
    ...patch,
    fcmTokens: [...new Set([...profile.fcmTokens, ...(patch.fcmTokens ?? [])])],
  });
  mockWatchers.get(path)?.(mockSnapshot(path));
  return Promise.resolve();
});
const mockSubscribeRefresh = jest.fn((callback: (token: string) => void) => {
  mockRefreshListeners.add(callback);
  return () => mockRefreshListeners.delete(callback);
});
let mockAuthListener: ((user: User | null) => void) | undefined;
const mockAuth = {
  useEmulator: () => undefined,
  currentUser: null as User | null,
  onAuthStateChanged(callback: (user: User | null) => void) {
    mockAuthListener = callback;
    return () => {
      mockAuthListener = undefined;
    };
  },
};

// These tests exercise the standard Firebase service paths with mocks.
jest.mock('@/features/firebase/emulator-mode', () => ({ firebaseEmulatorsEnabled: false }));

jest.mock('@react-native-firebase/auth', () => ({ default: () => mockAuth, __esModule: true }));
jest.mock('@react-native-firebase/firestore', () => ({
  __esModule: true,
  default: Object.assign(
    () => ({
      useEmulator: () => undefined,
      doc: (path: string) => ({
        get: () => mockGet(path),
        update: (patch: Partial<Profile>) => mockUpdate(path, patch),
        onSnapshot: (callback: (snapshot: Snapshot) => void) => {
          mockWatchers.set(path, callback);
          callback(mockSnapshot(path));
          return () => mockWatchers.delete(path);
        },
      }),
    }),
    { FieldValue: { arrayUnion: (token: string) => [token] } },
  ),
}));
const mockGetToken = jest.fn(async () => 'initial');
const mockRegister = jest.fn(async () => undefined);

jest.mock('@react-native-firebase/messaging', () => ({
  __esModule: true,
  default: Object.assign(
    () => ({
      requestPermission: () => Promise.resolve(1),
      getToken: mockGetToken,
      registerDeviceForRemoteMessages: mockRegister,
      onTokenRefresh: (callback: (token: string) => void) => mockSubscribeRefresh(callback),
    }),
    { AuthorizationStatus: { AUTHORIZED: 1, PROVISIONAL: 2 } },
  ),
}));

function Probe() {
  useReminderTokenSync();
  return null;
}

function changeAccount(uid: string | null) {
  mockAuth.currentUser = uid ? { uid } : null;
  mockAuthListener!(mockAuth.currentUser);
}

beforeEach(() => {
  mockProfiles.clear();
  mockWatchers.clear();
  mockRefreshListeners.clear();
  mockAuth.currentUser = null;
});

it.each([false, true])(
  'with remindersEnabled=%s and no tokens, subscribes only after enabling reminders and stores the next rotation',
  async (remindersEnabled) => {
    const path = 'users/member';
    mockProfiles.set(path, { remindersEnabled, fcmTokens: [] });
    await render(<Probe />);
    await act(() => changeAccount('member'));
    expect(mockSubscribeRefresh).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();

    await act(async () => {
      expect(await enableReminders()).toBe(true);
    });
    expect(mockProfiles.get(path)?.fcmTokens).toEqual(['initial']);
    expect(mockSubscribeRefresh).toHaveBeenCalledTimes(1);
    expect(mockRefreshListeners.size).toBe(1);

    await act(async () => {
      for (const refresh of mockRefreshListeners) refresh('rotated');
      await Promise.resolve();
    });
    expect(mockUpdate).toHaveBeenCalledTimes(2);
    expect(mockUpdate).toHaveBeenLastCalledWith(path, { fcmTokens: ['rotated'] });
    expect(mockProfiles.get(path)).toEqual({
      remindersEnabled: true,
      fcmTokens: ['initial', 'rotated'],
    });
    expect(mockSubscribeRefresh).toHaveBeenCalledTimes(1);
  },
);

it('stores the next rotation when the server prunes the last token for an enabled account', async () => {
  const path = 'users/member';
  mockProfiles.set(path, { remindersEnabled: true, fcmTokens: ['expired'] });
  await render(<Probe />);
  await act(() => changeAccount('member'));
  const [initialRefresh] = mockRefreshListeners;

  await act(() => {
    mockProfiles.set(path, { remindersEnabled: true, fcmTokens: [] });
    mockWatchers.get(path)!(mockSnapshot(path));
  });

  await act(async () => {
    for (const refresh of mockRefreshListeners) refresh('rotated');
    await Promise.resolve();
  });
  expect(mockUpdate).toHaveBeenCalledTimes(1);
  expect(mockUpdate).toHaveBeenCalledWith(path, { fcmTokens: ['rotated'] });
  expect(mockProfiles.get(path)).toEqual({ remindersEnabled: true, fcmTokens: ['rotated'] });
  expect(mockSubscribeRefresh).toHaveBeenCalledTimes(1);
  expect([...mockRefreshListeners]).toEqual([initialRefresh]);
});

it('stops listening on opt-out and discards an in-flight read of the enabled preference', async () => {
  const path = 'users/member';
  mockProfiles.set(path, { remindersEnabled: true, fcmTokens: ['initial'] });
  await render(<Probe />);
  await act(() => changeAccount('member'));
  const [refresh] = mockRefreshListeners;
  const enabledSnapshot = mockSnapshot(path);
  let finishRead!: (snapshot: Snapshot) => void;
  mockGet.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finishRead = resolve;
      }),
  );
  await act(async () => {
    refresh('pending');
    await disableReminders();
    finishRead(enabledSnapshot);
  });
  expect(mockRefreshListeners.size).toBe(0);
  expect(mockUpdate.mock.calls).toEqual([[path, { remindersEnabled: false }]]);
});

it('cleans up on account switch, sign-out and unmount and ignores stale callbacks and reads', async () => {
  const firstPath = 'users/first';
  const secondPath = 'users/second';
  mockProfiles.set(firstPath, { remindersEnabled: true, fcmTokens: ['first'] });
  mockProfiles.set(secondPath, { remindersEnabled: true, fcmTokens: ['second'] });
  const view = await render(<Probe />);
  await act(() => changeAccount('first'));
  const [firstRefresh] = mockRefreshListeners;
  const firstSnapshot = mockWatchers.get(firstPath)!;
  await act(() => changeAccount('first'));
  expect(mockSubscribeRefresh).toHaveBeenCalledTimes(1);

  let finishRead!: (snapshot: Snapshot) => void;
  mockGet.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finishRead = resolve;
      }),
  );
  await act(async () => {
    firstRefresh('pending');
    changeAccount('second');
    finishRead(mockSnapshot(firstPath));
    firstSnapshot(mockSnapshot(firstPath));
    firstRefresh('stale');
    await Promise.resolve();
  });
  expect([...mockWatchers.keys()]).toEqual([secondPath]);
  expect(mockRefreshListeners.size).toBe(1);
  expect(mockRefreshListeners.has(firstRefresh)).toBe(false);
  expect(mockUpdate).not.toHaveBeenCalled();

  await act(() => changeAccount(null));
  expect(mockWatchers.size).toBe(0);
  expect(mockRefreshListeners.size).toBe(0);

  await act(() => changeAccount('second'));
  const [lastRefresh] = mockRefreshListeners;
  await view.unmount();
  await act(() => lastRefresh('after-unmount'));
  expect(mockAuthListener).toBeUndefined();
  expect(mockWatchers.size).toBe(0);
  expect(mockRefreshListeners.size).toBe(0);
  expect(mockUpdate).not.toHaveBeenCalled();
});

it('recovers when iOS grants permission before remote registration finishes', async () => {
  mockAuth.currentUser = { uid: 'member' };
  mockProfiles.set('users/member', { remindersEnabled: true, fcmTokens: [] });
  mockGetToken.mockRejectedValueOnce({ code: 'messaging/unregistered' });
  await expect(enableReminders()).resolves.toBe(true);
  expect(mockRegister).toHaveBeenCalledTimes(1);
  expect(mockGetToken).toHaveBeenCalledTimes(2);
  expect(mockUpdate).toHaveBeenCalledTimes(1);
  expect(mockProfiles.get('users/member')?.fcmTokens).toEqual(['initial']);
});

it('leaves the profile untouched if Apple registration fails', async () => {
  mockAuth.currentUser = { uid: 'member' };
  mockGetToken.mockRejectedValueOnce({ code: 'messaging/unregistered' });
  mockRegister.mockRejectedValueOnce(new Error('Registration failed'));
  await expect(enableReminders()).rejects.toThrow('Registration failed');
  expect(mockGetToken).toHaveBeenCalledTimes(1);
  expect(mockUpdate).not.toHaveBeenCalled();
});

it('does not write a token after the account changes during registration', async () => {
  mockAuth.currentUser = { uid: 'first' };
  mockGetToken.mockImplementationOnce(async () => {
    mockAuth.currentUser = { uid: 'second' };
    return 'stale';
  });
  await expect(enableReminders()).resolves.toBe(false);
  expect(mockUpdate).not.toHaveBeenCalled();
});
