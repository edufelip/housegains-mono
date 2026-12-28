import { act, render, renderHook } from '@testing-library/react-native';
import { ThemeProvider } from '@/features/appearance';
import { ReminderSection } from '@/features/housegains-screens/account-screens';
import { disableReminders, useReminderTokenSync } from '@/features/notifications/reminders';
import { translateHouseGains } from '@/localization/housegains/catalog';

const mockUpdate = jest.fn<Promise<void>, [Record<string, unknown>]>();
const mockRead = jest.fn();
const mockSubscribe = jest.fn<
  () => void,
  [(snapshot: { data(): Record<string, unknown> }) => void, () => void]
>();
let mockRefresh: (token: string) => void;
const mockStopRefresh = jest.fn();

// These tests exercise the standard Firebase service paths with mocks.
jest.mock('@/features/firebase/emulator-mode', () => ({ firebaseEmulatorsEnabled: false }));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn().mockResolvedValue(null) },
}));

jest.mock('@react-native-firebase/auth', () => ({
  __esModule: true,
  default: () => ({
    useEmulator: () => undefined,
    currentUser: { uid: 'test-user' },
    onAuthStateChanged: (listener: (user: { uid: string }) => void) => {
      listener({ uid: 'test-user' });
      return jest.fn();
    },
  }),
}));

jest.mock('@react-native-firebase/firestore', () => ({
  __esModule: true,
  default: Object.assign(
    () => ({
      useEmulator: () => undefined,
      doc: () => ({ get: mockRead, update: mockUpdate, onSnapshot: mockSubscribe }),
    }),
    { FieldValue: { arrayUnion: (token: string) => [token] } },
  ),
}));

jest.mock('@react-native-firebase/messaging', () => ({
  __esModule: true,
  default: () => ({
    onTokenRefresh: (listener: typeof mockRefresh) => {
      mockRefresh = listener;
      return mockStopRefresh;
    },
  }),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

it('writes tokens only when a refresh overlaps a reminder opt-out', async () => {
  const registered = { remindersEnabled: true, fcmTokens: ['previous-token'] };
  mockSubscribe.mockImplementation((onNext) => {
    onNext({ data: () => registered });
    return jest.fn();
  });
  const { unmount } = await renderHook(() => useReminderTokenSync());
  const data = { ...registered };
  mockUpdate.mockImplementation((patch) => {
    Object.assign(data, patch);
    return Promise.resolve();
  });

  await act(async () => {
    mockRead.mockResolvedValueOnce({ data: () => ({ ...data, remindersEnabled: true }) });
    mockRefresh('new-token');
    await disableReminders();
  });

  expect(mockUpdate.mock.calls).toEqual([
    [{ remindersEnabled: false }],
    [{ fcmTokens: ['new-token'] }],
  ]);
  expect(data.remindersEnabled).toBe(false);

  await act(async () => {
    mockRead.mockResolvedValueOnce({ data: () => data });
    mockRefresh('after-disable');
    await Promise.resolve();
  });
  expect(mockUpdate).toHaveBeenCalledTimes(2);

  await unmount();
  expect(mockStopRefresh).toHaveBeenCalledTimes(1);
});

it('replaces an already enabled control with an unavailable message when the subscription fails', async () => {
  let failSubscription: () => void = () => undefined;
  mockSubscribe.mockImplementation((onNext, onError) => {
    failSubscription = onError;
    onNext({ data: () => ({ remindersEnabled: true, fcmTokens: ['device-token'] }) });
    return jest.fn();
  });

  const view = await render(
    <ThemeProvider>
      <ReminderSection />
    </ThemeProvider>,
  );
  expect(view.getByRole('button', { name: 'Turn off chore reminders' })).toBeTruthy();

  await act(() => failSubscription());
  const unavailable = translateHouseGains('en-US', 'housegains.account.reminders.unavailable');
  expect(view.getByText(unavailable)).toBeTruthy();
  expect(view.queryByTestId('housegains.settings.reminders')).toBeNull();
  expect(mockUpdate).not.toHaveBeenCalled();
});
