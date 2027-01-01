import AsyncStorage from '@react-native-async-storage/async-storage';
import auth from '@react-native-firebase/auth';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import * as Apple from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import {
  Alert,
  Linking,
  Platform,
  StyleSheet,
  Text,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { signOut } from '@/features/account/account-api';
import { contrastRatio, getThemeTokens, ThemeProvider, useAppearance } from '@/features/appearance';
import { DeleteAccountScreen } from '@/features/housegains-screens/account-screens';
import { HouseGainsSettingsScreen } from '@/features/housegains-screens/main-tab-screens';
import { disableReminders, enableReminders } from '@/features/notifications/reminders';
import { translateHouseGains } from '@/localization/housegains/catalog';
import { LocaleProvider } from '@/localization/locale-context';
import type { Household, Member } from '@/features/household';

// These tests exercise the standard Firebase service paths with mocks.
jest.mock('@/features/firebase/emulator-mode', () => ({ firebaseEmulatorsEnabled: false }));

jest.mock('@expo/vector-icons', () => {
  const React = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');
  const Icon = ({ name }: { name: string }) => React.createElement(Text, null, name);
  return { Ionicons: Icon, MaterialIcons: Icon };
});

const mockStorage: Record<string, string> = {};

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStorage[key] ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStorage[key] = value;
    }),
    removeItem: jest.fn(async (key: string) => {
      delete mockStorage[key];
    }),
  },
}));

type FirebaseFake = {
  currentUser: null | {
    uid: string;
    email: string | null;
    displayName: string | null;
    providerData: { providerId: string; uid: string }[];
  };
  docs: Record<string, Record<string, unknown>>;
  updates: { path: string; data: Record<string, unknown> }[];
  reads: string[];
  calls: { name: string; data: unknown }[];
  failures: Record<string, { code: string; message?: string }>;
  signOuts: number;
  permission: number;
  deletedTokens: number;
  hangUpdates: boolean;
};
const fake = (globalThis as unknown as { mockFirebase: FirebaseFake }).mockFirebase;

const en = (key: string, params?: Record<string, string | number>) =>
  translateHouseGains('en-US', key, params);

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, bottom: 0, left: 0, right: 0 },
};

const ANA: Member = {
  id: 'me-uid',
  name: 'Ana',
  initials: 'AN',
  color: '#FFD33D',
  role: 'creator',
};
const BEN: Member = {
  id: 'other-uid',
  name: 'Ben',
  initials: 'BE',
  color: '#4568FF',
  role: 'member',
};

function makeHousehold(members: Member[]): Household {
  return {
    id: 'hh-1',
    name: 'Apto 302',
    icon: '🏠',
    color: '#FFD33D',
    members,
    invite: {
      code: 'ABC234',
      expiresAt: '2030-01-01T00:00:00.000Z',
      uses: 0,
      maxUses: 8,
      revoked: false,
    },
  };
}

function HydrationProbe() {
  const { hydrated } = useAppearance();
  return hydrated ? <Text testID="appearance-ready" /> : null;
}

function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <LocaleProvider>
        <ThemeProvider>
          <HydrationProbe />
          {children}
        </ThemeProvider>
      </LocaleProvider>
    </SafeAreaProvider>
  );
}

async function renderAccount(children: React.ReactElement) {
  const view = await render(children, { wrapper: Providers });
  await view.findByTestId('appearance-ready');
  return view;
}

async function renderSettings({
  members = [ANA, BEN],
  currentMember = ANA,
  onDeleteAccount = jest.fn(),
}: {
  members?: Member[];
  currentMember?: Member;
  onDeleteAccount?: () => void;
} = {}) {
  const view = await renderAccount(
    <HouseGainsSettingsScreen
      currentMember={currentMember}
      hasError={false}
      household={makeHousehold(members)}
      onDeleteAccount={onDeleteAccount}
      onEditHousehold={jest.fn()}
      onError={jest.fn()}
      onLeftHousehold={jest.fn()}
      onNavigate={jest.fn()}
      onOpenChores={jest.fn()}
      onOpenInvite={jest.fn()}
      onOpenReports={jest.fn()}
      onSelectTheme={jest.fn(async () => undefined)}
      onSetMemberRole={jest.fn(async () => undefined)}
      openDisputeCount={0}
    />,
  );
  await waitFor(() => expect(view.getByTestId('housegains.tab.me')).toBeTruthy());
  return view;
}

/** The buttons of the most recent Alert.alert call, for pressing a confirmation button. */
function lastAlert(spy: jest.SpyInstance) {
  const [title, message, buttons] = spy.mock.calls.at(-1) as [
    string,
    string,
    { text: string; style?: string; onPress?(): void }[],
  ];
  return { title, message, buttons };
}

beforeEach(() => {
  for (const key of Object.keys(mockStorage)) delete mockStorage[key];
  mockStorage['app.language.override'] = 'en-US';
  fake.currentUser = {
    uid: 'me-uid',
    email: 'ana@example.com',
    displayName: 'Ana',
    providerData: [{ providerId: 'password', uid: 'ana@example.com' }],
  };
  fake.docs = { 'users/me-uid': { fcmTokens: [], remindersEnabled: true } };
  fake.updates = [];
  fake.reads = [];
  fake.calls = [];
  fake.failures = {};
  fake.signOuts = 0;
  fake.permission = 1;
  fake.deletedTokens = 0;
  fake.hangUpdates = false;
});

describe('account deletion', () => {
  it.each(['en-US', 'pt-BR', 'es-ES', 'fr-FR', 'de-DE', 'it-IT'] as const)(
    'shows the appropriate household consequences in %s',
    async (locale) => {
      mockStorage['app.language.override'] = locale;
      const t = (key: string) => translateHouseGains(locale, `housegains.account.${key}`);
      const dialog = (household: Household | null, currentMember: Member) => (
        <DeleteAccountScreen
          household={household}
          currentMember={currentMember}
          onCancel={jest.fn()}
        />
      );
      const view = await renderAccount(dialog(makeHousehold([ANA]), ANA));
      expect(await view.findByText(t('delete.lastMember'))).toBeTruthy();
      expect(view.getByText(t('delete.removed'))).toBeTruthy();
      expect(view.queryByText(t('delete.keptTitle'))).toBeNull();
      expect(view.queryByText(t('leave.bodyCreator'))).toBeNull();

      await view.rerender(dialog(makeHousehold([ANA, BEN]), ANA));
      expect(view.getByText(t('delete.kept'))).toBeTruthy();
      expect(view.getByText(t('leave.bodyCreator'))).toBeTruthy();

      await view.rerender(dialog(makeHousehold([ANA, BEN]), BEN));
      expect(view.getByText(t('delete.kept'))).toBeTruthy();
      expect(view.queryByText(t('leave.bodyCreator'))).toBeNull();

      await view.rerender(dialog(null, ANA));
      expect(view.queryByText(t('delete.kept'))).toBeNull();
      expect(view.queryByText(t('delete.lastMember'))).toBeNull();
      expect(view.queryByText(t('leave.bodyCreator'))).toBeNull();
    },
  );

  it.each(['arcade', 'sticker', 'soft'] as const)(
    'has readable danger button text in %s',
    async (themeId) => {
      mockStorage['housegains.appearance.v1'] = JSON.stringify({ version: 1, themeId });
      const view = await renderAccount(
        <DeleteAccountScreen household={null} currentMember={ANA} onCancel={jest.fn()} />,
      );
      const button = view.getByTestId('housegains.deleteAccount.confirm');
      const label = view.getByText(en('housegains.account.delete.confirm'));
      const { backgroundColor } = StyleSheet.flatten(button.props.style as ViewStyle);
      const { color } = StyleSheet.flatten(label.props.style as TextStyle);
      if (typeof color !== 'string' || typeof backgroundColor !== 'string') {
        throw new Error('Expected string colors for the danger button');
      }
      expect(backgroundColor).toBe(getThemeTokens(themeId).danger);
      expect(contrastRatio(color, backgroundColor)).toBeGreaterThanOrEqual(4.5);
    },
  );

  describe('Apple-linked deletion', () => {
    const appleResponse = {
      user: 'apple-user',
      identityToken: 'identity',
      authorizationCode: 'fresh-code',
      realUserStatus: 1,
      email: null,
      fullName: null,
      state: null,
    };
    const revoke = jest.mocked(auth().revokeToken);
    const reauth = jest.fn();
    const sheet = jest.mocked(Apple.signInAsync);
    const open = () =>
      renderAccount(
        <DeleteAccountScreen household={null} currentMember={ANA} onCancel={jest.fn()} />,
      );

    beforeEach(() => {
      jest.replaceProperty(Platform, 'OS', 'ios');
      // Apple need not be the primary sign-in provider.
      fake.currentUser!.providerData.push({ providerId: 'apple.com', uid: 'apple-user' });
      Object.assign(fake.currentUser!, { reauthenticateWithCredential: reauth });
      reauth.mockResolvedValue({ user: { uid: ANA.id } });
      revoke.mockResolvedValue(undefined);
      sheet.mockResolvedValue(appleResponse);
      jest.mocked(Crypto.randomUUID).mockReturnValue('12345678-1234-4234-8234-1234567890ab');
      jest.mocked(Crypto.digestStringAsync).mockResolvedValue('hashed');
    });

    it('reauthenticates the linked user and waits for Apple revocation before deleting', async () => {
      const view = await open();
      expect(sheet).not.toHaveBeenCalled();
      let release!: () => void;
      revoke.mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            release = resolve;
          }),
      );
      await fireEvent.press(view.getByTestId('housegains.deleteAccount.confirm'));
      await waitFor(() => expect(revoke).toHaveBeenCalledWith('fresh-code'));
      expect(sheet).toHaveBeenCalledWith({ nonce: 'hashed', requestedScopes: [] });
      expect(Crypto.digestStringAsync).toHaveBeenCalledWith(
        'SHA-256',
        '123456781234423482341234567890ab',
      );
      expect(reauth).toHaveBeenCalledWith({
        identityToken: 'identity',
        rawNonce: '123456781234423482341234567890ab',
      });
      expect(auth().signInWithCredential).not.toHaveBeenCalled();
      expect(fake.calls).toEqual([]);
      expect(fake.signOuts).toBe(0);
      expect(
        view.getByTestId('housegains.deleteAccount.confirm').props.accessibilityState.disabled,
      ).toBe(true);
      await act(async () => release());
      await waitFor(() => expect(fake.signOuts).toBe(1));
      expect(fake.calls).toEqual([{ name: 'deleteAccount', data: {} }]);
    });

    it('cancels without deleting or showing an error and permits a new confirmation', async () => {
      sheet.mockRejectedValueOnce({ code: 'ERR_REQUEST_CANCELED' });
      const view = await open();
      await fireEvent.press(view.getByTestId('housegains.deleteAccount.confirm'));
      await waitFor(() =>
        expect(
          view.getByTestId('housegains.deleteAccount.confirm').props.accessibilityState.disabled,
        ).toBe(false),
      );
      expect(view.queryByTestId('housegains.deleteAccount.error')).toBeNull();
      expect(fake.calls).toEqual([]);
      expect(revoke).not.toHaveBeenCalled();
      await fireEvent.press(view.getByTestId('housegains.deleteAccount.confirm'));
      await waitFor(() => expect(fake.signOuts).toBe(1));
      expect(sheet).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['wrong Apple account', { user: 'another-apple-user' }],
      ['missing identity token', { identityToken: null }],
      ['missing authorization code', { authorizationCode: null }],
    ] as const)('does not revoke or delete on %s', async (_, overrides) => {
      sheet.mockResolvedValueOnce({ ...appleResponse, ...overrides });
      const view = await open();
      await fireEvent.press(view.getByTestId('housegains.deleteAccount.confirm'));
      expect(await view.findByTestId('housegains.deleteAccount.error')).toBeTruthy();
      expect(reauth).not.toHaveBeenCalled();
      expect(revoke).not.toHaveBeenCalled();
      expect(fake.calls).toEqual([]);
      expect(fake.signOuts).toBe(0);
    });

    it.each(['reauth', 'different Firebase user', 'revoke', 'session changed'] as const)(
      'stops deletion on %s',
      async (stage) => {
        if (stage === 'reauth') reauth.mockRejectedValueOnce({ code: 'auth/user-mismatch' });
        if (stage === 'different Firebase user')
          reauth.mockResolvedValueOnce({ user: { uid: 'other' } });
        if (stage === 'revoke')
          revoke.mockRejectedValueOnce({ code: 'auth/network-request-failed' });
        if (stage === 'session changed')
          revoke.mockImplementationOnce(async () => {
            fake.currentUser = { ...fake.currentUser!, uid: 'other' };
          });
        const view = await open();
        await fireEvent.press(view.getByTestId('housegains.deleteAccount.confirm'));
        expect(await view.findByTestId('housegains.deleteAccount.error')).toBeTruthy();
        if (stage === 'reauth' || stage === 'different Firebase user')
          expect(revoke).not.toHaveBeenCalled();
        expect(fake.calls).toEqual([]);
        expect(fake.signOuts).toBe(0);
      },
    );

    it('does not start an Apple request from a stale deletion screen', async () => {
      const view = await open();
      fake.currentUser = { ...fake.currentUser!, uid: 'changed' };
      await fireEvent.press(view.getByTestId('housegains.deleteAccount.confirm'));
      expect(await view.findByText(en('housegains.account.error.unauthenticated'))).toBeTruthy();
      expect(sheet).not.toHaveBeenCalled();
      expect(fake.calls).toEqual([]);
    });

    it('does not reauthenticate a replacement session after the sheet returns', async () => {
      sheet.mockImplementationOnce(async () => {
        fake.currentUser = { ...fake.currentUser!, uid: 'other' };
        return appleResponse;
      });
      const view = await open();
      await fireEvent.press(view.getByTestId('housegains.deleteAccount.confirm'));
      expect(await view.findByText(en('housegains.account.error.unauthenticated'))).toBeTruthy();
      expect(reauth).not.toHaveBeenCalled();
      expect(revoke).not.toHaveBeenCalled();
      expect(fake.calls).toEqual([]);
    });

    it('requests a new code after a failed deletion instead of reusing a revoked one', async () => {
      fake.failures.deleteAccount = { code: 'functions/unavailable' };
      sheet
        .mockResolvedValueOnce(appleResponse)
        .mockResolvedValueOnce({ ...appleResponse, authorizationCode: 'retry-code' });
      const view = await open();
      await fireEvent.press(view.getByTestId('housegains.deleteAccount.confirm'));
      expect(await view.findByTestId('housegains.deleteAccount.error')).toBeTruthy();
      expect(fake.signOuts).toBe(0);
      delete fake.failures.deleteAccount;
      await fireEvent.press(view.getByTestId('housegains.deleteAccount.confirm'));
      await waitFor(() => expect(fake.signOuts).toBe(1));
      expect(revoke.mock.calls).toEqual([['fresh-code'], ['retry-code']]);
    });

    it('offers localized deletion help when Apple confirmation is unavailable', async () => {
      jest.replaceProperty(Platform, 'OS', 'android');
      const link = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
      mockStorage['app.language.override'] = 'pt-BR';
      const view = await open();
      await fireEvent.press(view.getByTestId('housegains.deleteAccount.confirm'));
      await fireEvent.press(await view.findByTestId('housegains.deleteAccount.help'));
      expect(link).toHaveBeenCalledWith('https://housegains.web.app/pt-BR/delete-account/');
      expect(fake.calls).toEqual([]);
    });

    it('keeps deletion help available when iOS cannot offer Sign in with Apple', async () => {
      jest.mocked(Apple.isAvailableAsync).mockResolvedValueOnce(false);
      const view = await open();
      await fireEvent.press(view.getByTestId('housegains.deleteAccount.confirm'));
      expect(await view.findByTestId('housegains.deleteAccount.help')).toBeTruthy();
      expect(sheet).not.toHaveBeenCalled();
      expect(fake.calls).toEqual([]);
    });

    it('never bypasses revocation on an unsupported platform', async () => {
      jest.replaceProperty(Platform, 'OS', 'android');
      const view = await open();
      await fireEvent.press(view.getByTestId('housegains.deleteAccount.confirm'));
      expect(await view.findByText(en('housegains.account.error.appleDeletion'))).toBeTruthy();
      expect(sheet).not.toHaveBeenCalled();
      expect(fake.calls).toEqual([]);
      expect(fake.signOuts).toBe(0);
    });
  });

  it('confirm calls deleteAccount and then signs out', async () => {
    const onCancel = jest.fn();
    const view = await renderAccount(
      <DeleteAccountScreen household={null} currentMember={ANA} onCancel={onCancel} />,
    );
    await fireEvent.press(view.getByTestId('housegains.deleteAccount.confirm'));
    await waitFor(() => expect(fake.signOuts).toBe(1));
    expect(fake.calls.map(({ name }) => name)).toEqual(['deleteAccount']);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it.each(['arcade', 'sticker', 'soft'] as const)(
    'a failed deletion shows a readable error and keeps the account in %s',
    async (themeId) => {
      mockStorage['housegains.appearance.v1'] = JSON.stringify({ version: 1, themeId });
      fake.failures.deleteAccount = { code: 'functions/unavailable' };
      const view = await renderAccount(
        <DeleteAccountScreen household={null} currentMember={ANA} onCancel={jest.fn()} />,
      );
      await fireEvent.press(view.getByTestId('housegains.deleteAccount.confirm'));
      const message = await view.findByText(en('housegains.account.error.network'));
      const card = view.getByTestId('housegains.deleteAccount.error');
      const { backgroundColor } = StyleSheet.flatten(card.props.style as ViewStyle);
      const { color } = StyleSheet.flatten(message.props.style as TextStyle);
      if (typeof color !== 'string' || typeof backgroundColor !== 'string') {
        throw new Error('Expected string colors for the deletion error');
      }
      expect(backgroundColor).toBe(getThemeTokens(themeId).surface);
      expect(contrastRatio(color, backgroundColor)).toBeGreaterThanOrEqual(4.5);
      expect(fake.signOuts).toBe(0);
      expect(
        view.getByTestId('housegains.deleteAccount.confirm').props.accessibilityState.disabled,
      ).toBe(false);
    },
  );

  it('keep my account returns without calling the backend', async () => {
    const onCancel = jest.fn();
    const view = await renderAccount(
      <DeleteAccountScreen household={null} currentMember={ANA} onCancel={onCancel} />,
    );
    await fireEvent.press(view.getByTestId('housegains.deleteAccount.cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(fake.calls).toEqual([]);
  });
});

describe('household roles', () => {
  it('the creator sees Remove on other members; a member does not', async () => {
    const asCreator = await renderSettings({ currentMember: ANA });
    expect(asCreator.queryByTestId('housegains.members.remove.other-uid')).toBeTruthy();
    expect(asCreator.queryByTestId('housegains.members.remove.me-uid')).toBeNull();
    await asCreator.unmount();

    const asMember = await renderSettings({ currentMember: BEN });
    expect(asMember.queryByTestId('housegains.members.remove.me-uid')).toBeNull();
    expect(asMember.queryByTestId('housegains.members.remove.other-uid')).toBeNull();
    expect(asMember.queryByTestId('housegains.members.report.me-uid')).toBeTruthy();
    expect(asMember.queryByTestId('housegains.members.report.other-uid')).toBeNull();
  });

  it('remove asks first and then calls removeMember with the member uid', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    const view = await renderSettings({ currentMember: ANA });
    await fireEvent.press(view.getByTestId('housegains.members.remove.other-uid'));
    const { title, message, buttons } = lastAlert(alert);
    expect(message).toContain(en('housegains.account.members.removeRotatesInvite'));
    expect(title).toBe(en('housegains.account.members.removeTitle', { name: 'Ben' }));
    expect(fake.calls).toEqual([]);
    await act(async () => {
      buttons.find(({ style }) => style === 'destructive')?.onPress?.();
    });
    await waitFor(() =>
      expect(fake.calls).toEqual([
        { name: 'removeMember', data: { householdId: 'hh-1', uid: 'other-uid' } },
      ]),
    );
  });

  it('leave copy differs for the creator, the last member and a plain member', async () => {
    const alert = jest.spyOn(Alert, 'alert');

    const creatorWithOthers = await renderSettings({ members: [ANA, BEN], currentMember: ANA });
    await fireEvent.press(creatorWithOthers.getByTestId('housegains.household.leave'));
    expect(lastAlert(alert).message).toContain(en('housegains.account.leave.bodyCreator'));
    await creatorWithOthers.unmount();

    const lastMember = await renderSettings({ members: [ANA], currentMember: ANA });
    await fireEvent.press(lastMember.getByTestId('housegains.household.leave'));
    const lastCopy = lastAlert(alert).message;
    expect(lastCopy).toBe(en('housegains.account.leave.bodyLast'));
    expect(lastCopy).not.toContain(en('housegains.account.leave.bodyCreator'));
    await lastMember.unmount();

    const plainMember = await renderSettings({ members: [ANA, BEN], currentMember: BEN });
    await fireEvent.press(plainMember.getByTestId('housegains.household.leave'));
    const plainCopy = lastAlert(alert).message;
    expect(plainCopy).toBe(en('housegains.account.leave.body'));
  });
});

describe('report sheet', () => {
  it('sends the chosen reason and note for a member', async () => {
    const view = await renderSettings({ currentMember: ANA });
    await fireEvent.press(view.getByTestId('housegains.members.report.other-uid'));
    await fireEvent.press(view.getByTestId('housegains.report.reason.harassment'));
    await fireEvent.changeText(view.getByTestId('housegains.report.note'), 'Rude nickname');
    await fireEvent.press(view.getByTestId('housegains.report.submit'));
    await waitFor(() =>
      expect(fake.calls).toEqual([
        {
          name: 'reportContent',
          data: {
            householdId: 'hh-1',
            kind: 'member',
            targetId: 'other-uid',
            reason: 'harassment: Rude nickname',
          },
        },
      ]),
    );
    expect(await view.findByText(en('housegains.account.report.sent'))).toBeTruthy();
  });

  it('a household report needs a reason before it is sent', async () => {
    const view = await renderSettings();
    await fireEvent.press(view.getByTestId('housegains.household.report'));
    await fireEvent.press(view.getByTestId('housegains.report.submit'));
    expect(await view.findByText(en('housegains.account.report.reasonRequired'))).toBeTruthy();
    expect(fake.calls).toEqual([]);
  });
});

describe('settings', () => {
  it.each(['arcade', 'sticker', 'soft'] as const)('renders in the %s theme', async (themeId) => {
    mockStorage['housegains.appearance.v1'] = JSON.stringify({ version: 1, themeId });
    const view = await renderSettings();
    await waitFor(() =>
      expect(
        view.getByTestId(`housegains.settings.theme.${themeId}`).props.accessibilityState.selected,
      ).toBe(true),
    );
    expect(view.getByText('ana@example.com')).toBeTruthy();
    expect(view.getByTestId('housegains.settings.deleteAccount')).toBeTruthy();
    expect(view.getByRole('button', { name: 'Turn on chore reminders' })).toBeTruthy();
    expect(view.getByTestId('housegains.settings.about')).toBeTruthy();
  });

  it('offers a visible first opt-in without enrolling a zero-token profile automatically', async () => {
    fake.permission = 0;
    const view = await renderSettings();
    const enable = view.getByRole('button', { name: 'Turn on chore reminders' });
    expect(view.getByText('Turn on chore reminders')).toBeTruthy();
    expect(fake.updates).toEqual([]);
    await fireEvent.press(enable);
    expect(await view.findByText(en('housegains.account.reminders.denied'))).toBeTruthy();
    expect(fake.updates).toEqual([]);
    fake.permission = 1;
    await fireEvent.press(enable);
    await waitFor(() => expect(fake.updates).toHaveLength(1));
    expect(fake.updates[0].data).toMatchObject({ remindersEnabled: true });
  });

  it('turns reminders off from the iOS button without removing tokens', async () => {
    fake.docs['users/me-uid'] = { fcmTokens: ['registered'], remindersEnabled: true };
    const view = await renderSettings();
    await fireEvent.press(view.getByRole('button', { name: 'Turn off chore reminders' }));
    expect(fake.updates).toEqual([{ path: 'users/me-uid', data: { remindersEnabled: false } }]);
  });

  it('turning reminders on with the Android switch stores the token and preference', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    fake.docs['users/me-uid'] = { fcmTokens: ['old-token'], remindersEnabled: false };
    const view = await renderSettings();
    await fireEvent(view.getByTestId('housegains.settings.reminders'), 'valueChange', true);
    await waitFor(() =>
      expect(fake.updates).toEqual([
        {
          path: 'users/me-uid',
          data: {
            fcmTokens: { op: 'arrayUnion', value: 'device-token' },
            remindersEnabled: true,
          },
        },
      ]),
    );
  });

  it('trims an over-limit token list while keeping at most ten devices', async () => {
    fake.docs['users/me-uid'] = {
      fcmTokens: Array.from({ length: 10 }, (_, index) => `token-${index}`),
      remindersEnabled: false,
    };
    await enableReminders();
    const update = fake.updates[0]?.data as { fcmTokens: string[] };
    expect(update.fcmTokens).toHaveLength(10);
    expect(update.fcmTokens).not.toContain('token-0');
    expect(update.fcmTokens.at(-1)).toBe('device-token');
  });

  it('disables reminders without reading or rewriting the token list', async () => {
    await disableReminders();
    expect(fake.reads).toEqual([]);
    expect(fake.updates).toEqual([{ path: 'users/me-uid', data: { remindersEnabled: false } }]);
  });

  it('starts token removal in the background and deletes the messaging token before sign-out', async () => {
    fake.hangUpdates = true;
    await signOut();
    expect(fake.deletedTokens).toBe(1);
    expect(fake.signOuts).toBe(1);
  });

  it.each(['en-US', 'pt-BR', 'es-ES', 'fr-FR', 'de-DE', 'it-IT'] as const)(
    'opens the public deletion help separately from account deletion in %s',
    async (locale) => {
      mockStorage['app.language.override'] = locale;
      const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
      try {
        const onDeleteAccount = jest.fn();
        const view = await renderSettings({ onDeleteAccount });
        const label = translateHouseGains(locale, 'housegains.account.about.deleteAccountHelp');
        expect(await view.findByText(label)).toBeTruthy();
        const internalDelete = view.getByTestId('housegains.settings.deleteAccount');
        await fireEvent.press(internalDelete);
        expect(onDeleteAccount).toHaveBeenCalledTimes(1);
        expect(open).not.toHaveBeenCalled();
        await fireEvent.press(view.getByTestId('housegains.settings.about.deleteAccountHelp'));
        const prefix = locale === 'en-US' ? '' : `/${locale}`;
        expect(open).toHaveBeenCalledTimes(1);
        expect(open).toHaveBeenCalledWith(`https://housegains.web.app${prefix}/delete-account/`);
        expect(onDeleteAccount).toHaveBeenCalledTimes(1);
        expect(fake.calls).toEqual([]);
      } finally {
        open.mockRestore();
      }
    },
  );

  it('privacy opens the localized HouseGains page', async () => {
    mockStorage['app.language.override'] = 'pt-BR';
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const view = await renderSettings();
    await fireEvent.press(view.getByTestId('housegains.settings.about.privacy'));
    expect(open).toHaveBeenCalledWith('https://housegains.web.app/pt-BR/privacy/');
  });
});

it.each([false, true])(
  'confirms a private block change and keeps reporting available (blocked=%s)',
  async (blocked) => {
    fake.docs['users/me-uid/private/blocks'] = { uids: blocked ? ['other-uid'] : [] };
    const alert = jest.spyOn(Alert, 'alert');
    const view = await renderSettings();
    expect(view.queryByTestId('housegains.members.block.me-uid')).toBeNull();
    expect(view.getByTestId('housegains.members.report.other-uid')).toBeTruthy();
    const action = blocked ? 'unblock' : 'block';
    await fireEvent.press(view.getByTestId(`housegains.members.${action}.other-uid`));
    expect(fake.calls).toEqual([]);
    const { buttons, message } = lastAlert(alert);
    expect(message).toContain('both ways');
    await act(async () => {
      buttons[1].onPress?.();
    });
    expect(fake.calls).toEqual([
      {
        name: 'setMemberBlocked',
        data: { householdId: 'hh-1', targetUid: 'other-uid', blocked: !blocked },
      },
    ]);
  },
);
