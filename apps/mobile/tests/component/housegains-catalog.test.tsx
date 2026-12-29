import { act, fireEvent, render, within } from '@testing-library/react-native';
import { APPEARANCE_STORAGE_KEY, getThemeTokens, ThemeProvider } from '@/features/appearance';
import { CatalogScreen } from '@/features/housegains-screens/catalog-screen';
import { CATALOG } from '@/features/household';

const mockStorage: Record<string, string> = {};

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn((key: string) => Promise.resolve(mockStorage[key] ?? null)),
    setItem: jest.fn((key: string, value: string) => {
      mockStorage[key] = value;
      return Promise.resolve();
    }),
    removeItem: jest.fn((key: string) => {
      delete mockStorage[key];
      return Promise.resolve();
    }),
  },
}));

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null, MaterialIcons: () => null }));

describe('HouseGains catalog screen', () => {
  test.each(['sticker', 'soft'] as const)(
    '%s uses text for XP and error messages',
    async (themeId) => {
      mockStorage[APPEARANCE_STORAGE_KEY] = JSON.stringify({ version: 1, themeId });
      const chore = CATALOG[0];
      const xp = chore.subtasks.reduce((sum, subtask) => sum + subtask.xp, chore.bonusXp);
      const tokens = getThemeTokens(themeId);

      try {
        const view = await render(
          <ThemeProvider>
            <CatalogScreen
              selectedChores={[chore]}
              onToggle={jest.fn()}
              onOpenChore={jest.fn()}
              onBuildCustom={jest.fn()}
              onBack={jest.fn()}
              onNext={jest.fn()}
              hasError
            />
          </ThemeProvider>,
        );

        const item = within(view.getByTestId(`housegains.catalog.item.${chore.id}`));
        expect(item.getByText(`${xp} XP`)).toHaveStyle({
          backgroundColor: tokens.accent,
          color: tokens.text,
        });
        expect(view.getByText(`${xp} XP total`)).toHaveStyle({ color: tokens.text });
        expect(view.getByRole('alert', { name: 'Something went wrong. Try again.' })).toHaveStyle({
          color: tokens.text,
        });
      } finally {
        delete mockStorage[APPEARANCE_STORAGE_KEY];
      }
    },
  );

  test('does not save the same catalog chore again before its snapshot arrives', async () => {
    jest.useFakeTimers();
    const selectedChores: typeof CATALOG = [];
    const onToggle = jest.fn().mockResolvedValue(undefined);
    const chore = CATALOG[0];

    const view = await render(
      <ThemeProvider>
        <CatalogScreen
          selectedChores={[...selectedChores]}
          onToggle={onToggle}
          onOpenChore={jest.fn()}
          onBuildCustom={jest.fn()}
          onBack={jest.fn()}
          onNext={jest.fn()}
          hasError={false}
        />
      </ThemeProvider>,
    );

    const toggleId = `housegains.catalog.toggle.${chore.id}`;
    await fireEvent.press(view.getByTestId(toggleId));
    await fireEvent.press(view.getByTestId(toggleId));

    expect(onToggle).toHaveBeenCalledTimes(1);
    await act(() => jest.advanceTimersByTimeAsync(5_000));
  });

  test('unlocks a saved chore after 5 seconds when its snapshot never matches', async () => {
    jest.useFakeTimers();
    const onToggle = jest.fn().mockResolvedValue(undefined);
    const chore = CATALOG[0];
    const view = await render(
      <ThemeProvider>
        <CatalogScreen
          selectedChores={[]}
          onToggle={onToggle}
          onOpenChore={jest.fn()}
          onBuildCustom={jest.fn()}
          onBack={jest.fn()}
          onNext={jest.fn()}
          hasError={false}
        />
      </ThemeProvider>,
    );
    const press = () => fireEvent.press(view.getByTestId(`housegains.catalog.toggle.${chore.id}`));

    await press();
    await act(() => jest.advanceTimersByTimeAsync(5_000));
    await press();

    expect(onToggle).toHaveBeenCalledTimes(2);
    await act(() => jest.advanceTimersByTimeAsync(5_000));
  });

  test('shows the editable starter routines alongside Kitchen Blitz', async () => {
    const onOpenChore = jest.fn();
    const view = await render(
      <ThemeProvider>
        <CatalogScreen
          selectedChores={[]}
          onToggle={jest.fn()}
          onOpenChore={onOpenChore}
          onBuildCustom={jest.fn()}
          onBack={jest.fn()}
          onNext={jest.fn()}
          hasError={false}
        />
      </ThemeProvider>,
    );

    for (const id of [
      'catalog-kitchen-blitz',
      'catalog-after-dinner-cleanup',
      'catalog-weekend-reset',
    ]) {
      expect(view.getByTestId(`housegains.catalog.item.${id}`)).toBeTruthy();
    }

    await fireEvent.press(view.getByLabelText('View After-Dinner Cleanup details'));
    expect(onOpenChore).toHaveBeenCalledWith('catalog-after-dinner-cleanup');
  });
});
