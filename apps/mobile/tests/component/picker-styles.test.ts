import { BUNDLED_PICKER_CONFIG, contrastRatio } from '@/features/appearance/picker-config';
import {
  bundledPickerStyles,
  findStyleForSelection,
  resolvePickerStyles,
} from '@/features/appearance/picker-styles';
import { FontFamily, getThemeTokens } from '@/features/appearance/tokens';

test('bundled Soft Home uses the base primary and meets AA for primary text pairings', () => {
  const soft = bundledPickerStyles().visible.find((style) => style.id === 'soft');
  if (!soft) throw new Error('bundled picker has no visible soft style');
  const { primary, onPrimary, surface, canvas } = soft.tokens;

  expect(primary).toBe('#585BDD');
  expect(primary).toBe(getThemeTokens('soft').primary);
  expect(contrastRatio(onPrimary, primary)).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(primary, surface)).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(primary, canvas)).toBeGreaterThanOrEqual(4.5);
});

function remoteWith(order: string[], disabled: string[] = []) {
  const config = structuredClone(BUNDLED_PICKER_CONFIG);
  config.styles = config.styles
    .filter((style) => order.includes(style.id) || disabled.includes(style.id))
    .map((style) => ({
      ...style,
      enabled: !disabled.includes(style.id),
      order: order.includes(style.id) ? order.indexOf(style.id) + 1 : 99,
    }));
  return resolvePickerStyles(config);
}

describe('findStyleForSelection (rule R6)', () => {
  test('a saved style hidden by the config is still used from the config', () => {
    const resolved = remoteWith(['soft', 'sticker'], ['arcade']);
    expect(resolved.visible.map((style) => style.id)).toEqual(['soft', 'sticker']);
    expect(findStyleForSelection('arcade', undefined, resolved).id).toBe('arcade');
  });

  test('an old record without composition resolves through the bundled id', () => {
    const resolved = remoteWith(['soft', 'sticker']);
    expect(findStyleForSelection('arcade', undefined, resolved).id).toBe('arcade');
  });

  test('an unknown id falls back to the bundled style with the saved composition', () => {
    const resolved = remoteWith(['soft', 'sticker']);
    expect(findStyleForSelection('midnight', 'arcade', resolved).id).toBe('arcade');
  });

  test('an unknown id without composition falls back to the first bundled style, not a remote one', () => {
    const resolved = remoteWith(['soft', 'sticker']);
    expect(findStyleForSelection('ghost', undefined, resolved).id).toBe('sticker');
  });

  test('no selection uses the first visible page of the active config', () => {
    const resolved = remoteWith(['soft', 'sticker']);
    expect(findStyleForSelection(null, undefined, resolved).id).toBe('soft');
  });
});

describe('role type scale follows the configured heading font', () => {
  test('a soft style configured with a sans heading gets sans Label headings', () => {
    const config = structuredClone(BUNDLED_PICKER_CONFIG);
    const soft = config.styles.find((style) => style.composition === 'soft');
    if (!soft) throw new Error('bundled config has no soft style');
    soft.headingFont = 'sans';
    const style = resolvePickerStyles(config).all.find((item) => item.id === soft.id);

    expect(style?.tokens.typography.heading).toBe(FontFamily.bold);
    expect(style?.tokens.type.heading.fontFamily).toBe(FontFamily.bold);
    expect(style?.tokens.type.title.fontFamily).toBe(FontFamily.bold);
  });
});
