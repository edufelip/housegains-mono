import { render, screen, userEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import HouseGainsEntry from '@/app/index';
import { ThemeProvider } from '@/features/appearance';
import { AuthContext, type AuthValue } from '@/features/auth';
import { LocaleProvider } from '@/localization/locale-context';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
  },
}));
jest.mock('@/features/appearance/picker-config-source', () => ({
  PICKER_CONFIG_PARAM: 'style_picker_config',
  loadActivatedPickerConfig: async () => null,
  refreshPickerConfigInBackground: jest.fn(),
}));
jest.mock('@/features/housegains-screens', () => ({ HouseGainsApp: () => null }));

test('returns from password reset to sign-in after choosing Sticker on a fresh boot', async () => {
  const authActions = {
    signInWithApple: jest.fn(),
    signInWithGoogle: jest.fn(),
    signInWithEmail: jest.fn(),
    createAccountWithEmail: jest.fn(),
    sendPasswordReset: jest.fn(),
    signOut: jest.fn(),
  };
  const auth: AuthValue = {
    status: 'signedOut',
    user: null,
    signInProblem: null,
    clearSignInProblem: jest.fn(),
    ...authActions,
  };
  const metrics = {
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 0, bottom: 0, left: 0, right: 0 },
  };

  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <LocaleProvider>
        <ThemeProvider>
          <AuthContext.Provider value={auth}>
            <HouseGainsEntry />
          </AuthContext.Provider>
        </ThemeProvider>
      </LocaleProvider>
    </SafeAreaProvider>,
  );

  const user = userEvent.setup();
  const chooseSticker = await screen.findByTestId('theme-choose.sticker');
  expect(screen.queryByTestId('housegains.auth.email')).toBeNull();
  await user.press(chooseSticker);
  expect(await screen.findByTestId('housegains.auth.email')).toBeTruthy();
  await user.press(screen.getByTestId('housegains.auth.forgot'));
  const back = await screen.findByTestId('housegains.auth.back');
  expect(screen.queryByTestId('housegains.auth.password')).toBeNull();
  await user.press(back);
  expect(await screen.findByTestId('housegains.auth.password')).toBeTruthy();

  for (const action of Object.values(authActions)) {
    expect(action).not.toHaveBeenCalled();
  }
});
