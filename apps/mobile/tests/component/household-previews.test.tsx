import { fireEvent, render } from '@testing-library/react-native';
import { HouseholdPreviews } from '@/features/previews/HouseholdPreviews';
import type * as ThemeTokens from '@/features/appearance/tokens';

jest.mock('@/features/appearance', () => {
  const { getThemeTokens } = jest.requireActual<typeof ThemeTokens>('@/features/appearance/tokens');
  return {
    getThemeTokens,
    useAppearance: () => ({ themeId: 'sticker', tokens: getThemeTokens('sticker') }),
  };
});
jest.mock('@/localization/housegains', () => ({
  useHouseGainsTranslation: () => ({ locale: 'en-US', t: () => 'Close' }),
}));
it('keeps holiday cover, personal stickers and optional rewards in the preview only', async () => {
  const view = await render(<HouseholdPreviews />);
  const press = (id: string) => fireEvent.press(view.getByTestId('preview.' + id));
  await press('open');
  expect(view.getByText('Jo · 2 / Alex · 2')).toBeTruthy();
  await press('cover.1');
  expect(view.getByText('Jo · 3 / Alex · 1')).toBeTruthy();
  await press('stickers');
  await press('sun');
  expect(view.getByText('☀️ Kitchen finished')).toBeTruthy();
  await press('supporter');
  expect(view.getByText('♥ Jo · Kitchen finished')).toBeTruthy();
  await press('video');
  await press('skip');
  expect(view.queryByText('🌠 Kitchen finished')).toBeNull();
  await press('close');
  await press('open');
  expect(view.getByText('Jo · 2 / Alex · 2')).toBeTruthy();
  await press('video');
  await press('simulate');
  expect(view.getByText('🌠 Kitchen finished')).toBeTruthy();
  await press('close');
  expect(view.queryByText('🌠 Kitchen finished')).toBeNull();
});
