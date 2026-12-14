import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { ArcadeDock, SoftDock, StickerDock } from '@/components/housegains/variants';
import { THEME_IDS, type ThemeId } from '@/features/appearance/types';
import { SUPPORTED_LOCALES } from '@/localization/core';
import { HOUSEGAINS_DICTIONARIES, translateHouseGains } from '@/localization/housegains/catalog';
import type { AppTab } from '@/features/housegains-screens/screen-types';

let mockTheme: ThemeId = 'arcade';
let mockLocale = 'en-US';

jest.mock('@/features/appearance', () => {
  const { getThemeTokens: tokensFor } = jest.requireActual('@/features/appearance/tokens');
  return {
    getThemeTokens: tokensFor,
    useAppearance: () => ({ themeId: mockTheme, tokens: tokensFor(mockTheme) }),
  };
});
jest.mock('@/localization/housegains', () => {
  const { translateHouseGains: translate } = jest.requireActual(
    '@/localization/housegains/catalog',
  );
  return {
    useHouseGainsTranslation: () => ({
      locale: mockLocale,
      t: (key: string, params?: Record<string, string | number>) =>
        translate(mockLocale, key, params),
    }),
  };
});

const DOCKS: Record<ThemeId, typeof ArcadeDock> = {
  arcade: ArcadeDock,
  sticker: StickerDock,
  soft: SoftDock,
};
const TABS: AppTab[] = ['today', 'feed', 'add', 'ranks', 'me'];

describe('bottom docks', () => {
  test.each(THEME_IDS)(
    '%s dock labels every tab with its real localized name, in all six languages',
    async (themeId) => {
      mockTheme = themeId;
      const Dock = DOCKS[themeId];
      for (const locale of SUPPORTED_LOCALES) {
        mockLocale = locale;
        const view = await render(<Dock active="today" onNavigate={jest.fn()} />);
        for (const tab of TABS) {
          const key = `housegains.screens.tabs.${tab}`;
          const expected = HOUSEGAINS_DICTIONARIES[locale][key];
          // the key must exist in the bundle: an unknown key would be humanized into "Screens tabs ..."
          expect(expected).toBeTruthy();
          const node = screen.getByTestId(`housegains.dock.${themeId}.${tab}`);
          expect(node.props.accessibilityLabel).toBe(expected);
          expect(node.props.accessibilityLabel).not.toMatch(/screens tabs/i);
        }
        expect(screen.queryByText(/Screens tabs/i)).toBeNull();
        await view.unmount();
      }
    },
  );

  test.each(THEME_IDS)('%s dock gives full Portuguese captions room to grow', async (themeId) => {
    mockTheme = themeId;
    mockLocale = 'pt-BR';
    const Dock = DOCKS[themeId];
    const onNavigate = jest.fn();
    const view = await render(<Dock active="today" onNavigate={onNavigate} />);

    // Rounded-up advance widths of the tested captions in the bundled Geist Medium at 12 dp.
    const captionWidths = { Atividade: 55, Classificação: 77, Configurações: 84 } as const;
    const dock = StyleSheet.flatten(
      screen.getByTestId(`housegains.dock.${themeId}`).props.style as StyleProp<ViewStyle>,
    );
    const sideInsets =
      Number(dock.marginHorizontal ?? 0) +
      Number(dock.paddingHorizontal ?? dock.padding ?? 0) +
      (dock.borderWidth ?? 0);
    let requiredWidth = 0;
    for (const tab of TABS) {
      const control = screen.getByTestId(`housegains.dock.${themeId}.${tab}`);
      const style = StyleSheet.flatten(control.props.style as StyleProp<ViewStyle>);
      expect(style.width).toBeUndefined();
      expect(style.height).toBeUndefined();
      expect(style.minWidth).toBeGreaterThanOrEqual(44);
      expect(style.minHeight).toBeGreaterThanOrEqual(44);
      expect(style.flexShrink).toBe(1);
      requiredWidth += Number(style.minWidth);
    }
    for (const [caption, width] of Object.entries(captionWidths)) {
      const label = screen.getByText(caption);
      expect(label.props.allowFontScaling).toBe(true);
      expect(label.props.maxFontSizeMultiplier).toBeUndefined();
      expect(label.props.numberOfLines).toBeUndefined();
      expect(StyleSheet.flatten(label.props.style as StyleProp<TextStyle>).fontSize).toBe(12);
      requiredWidth += width - 44;
    }
    expect(requiredWidth).toBeLessThanOrEqual(320 - 2 * sideInsets);
    expect(requiredWidth).toBeLessThanOrEqual(393 - 2 * sideInsets);

    for (const [active, caption] of [
      ['ranks', 'Classificação'],
      ['me', 'Configurações'],
    ] as const) {
      await view.rerender(<Dock active={active} onNavigate={onNavigate} />);
      expect(screen.getByText(caption)).toBeTruthy();
      expect(screen.getByRole('tab', { name: caption, selected: true })).toBeTruthy();
    }
  });

  test.each(THEME_IDS)(
    '%s dock shows each navigation tab name and marks the active tab',
    async (themeId) => {
      mockTheme = themeId;
      mockLocale = 'en-US';
      const Dock = DOCKS[themeId];
      const onNavigate = jest.fn();
      await render(<Dock active="ranks" onNavigate={onNavigate} />);
      // The create action is icon-only but retains its accessible name.
      for (const tab of TABS.filter((item) => item !== 'add')) {
        expect(
          screen.getByText(translateHouseGains('en-US', `housegains.screens.tabs.${tab}`)),
        ).toBeTruthy();
      }
      expect(
        screen.getByTestId(`housegains.dock.${themeId}.ranks`).props.accessibilityState.selected,
      ).toBe(true);
      expect(
        screen.getByTestId(`housegains.dock.${themeId}.today`).props.accessibilityState.selected,
      ).toBe(false);
      await fireEvent.press(screen.getByTestId(`housegains.dock.${themeId}.feed`));
      expect(onNavigate).toHaveBeenCalledWith('feed');
    },
  );
});
