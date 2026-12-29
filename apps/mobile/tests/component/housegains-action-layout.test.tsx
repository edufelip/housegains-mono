import { render, screen, within } from '@testing-library/react-native';
import { StyleSheet, View, type TextStyle, type ViewStyle } from 'react-native';
import { Button } from '@/components/housegains/ui';
import { getThemeTokens } from '@/features/appearance/tokens';
import { THEME_IDS, type ThemeId } from '@/features/appearance/types';
import { ChoreDetailScreen } from '@/features/housegains-screens/chore-completion-screens';
import type { Chore, Instance, Member } from '@/features/household';
import type * as AsyncStorageMock from '@react-native-async-storage/async-storage/jest/async-storage-mock';
import type { SafeAreaView } from 'react-native-safe-area-context';

let mockTheme: ThemeId = 'arcade';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual<typeof AsyncStorageMock>(
    '@react-native-async-storage/async-storage/jest/async-storage-mock',
  ),
);
jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual<{ SafeAreaView: typeof SafeAreaView }>(
    'react-native-safe-area-context',
  );
  return {
    ...actual,
    SafeAreaView: jest.requireActual<{ View: typeof View }>('react-native').View,
  };
});
jest.mock('@/features/appearance', () => {
  const { getThemeTokens: tokensFor } = jest.requireActual<{
    getThemeTokens: typeof getThemeTokens;
  }>('@/features/appearance/tokens');
  return {
    useAppearance: () => ({ themeId: mockTheme, tokens: tokensFor(mockTheme) }),
  };
});

const member: Member = {
  id: 'member',
  name: 'Alex',
  initials: 'AL',
  color: '#FFD33D',
  role: 'member',
};
const chore: Chore = {
  id: 'kitchen',
  name: 'Kitchen cleanup',
  icon: '🍽️',
  category: 'home',
  subtasks: [
    { id: 'dishes', name: 'Wash and put away all dishes and utensils', position: 0, xp: 10 },
    { id: 'stove', name: 'Clean the countertops and stovetop thoroughly', position: 1, xp: 10 },
  ],
  bonusXp: 0,
  assigneeIds: [],
  recurrence: 'daily',
  dueTime: '21:00',
  isActive: true,
};
const instance: Instance = {
  id: 'kitchen-today',
  choreId: chore.id,
  dueAt: '2026-12-13T21:00:00.000Z',
  subtasks: chore.subtasks,
  bonusXp: 0,
  assigneeIds: [],
  status: 'open',
  completions: [
    {
      id: 'completion',
      instanceId: 'kitchen-today',
      subtaskId: 'dishes',
      memberId: member.id,
      xp: 10,
      completedAt: '2026-12-13T11:59:00.000Z',
      isAssist: false,
    },
  ],
  bonusAwards: {},
};

describe.each(THEME_IDS)('%s action styles', (theme) => {
  beforeEach(() => {
    mockTheme = theme;
    jest.useFakeTimers({ now: new Date('2026-12-13T12:00:00.000Z') });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test.each(['primary', 'secondary', 'outline', 'ghost'] as const)(
    '%s preserves its fill and label colors, with elevation only on filled buttons',
    async (variant) => {
      const tokens = getThemeTokens(theme);
      const title = 'Read the invitation QR code';
      const onPress = jest.fn();
      const { rerender } = await render(
        <Button title={title} onPress={onPress} variant={variant} />,
      );
      const fill = {
        primary: tokens.primary,
        secondary: tokens.surface,
        outline: 'transparent',
        ghost: 'transparent',
      }[variant];
      const raised = variant === 'primary' || variant === 'secondary';
      const button = screen.getByRole('button', { name: title });
      expect(StyleSheet.flatten(button.props.style)).toMatchObject({
        backgroundColor: fill,
        shadowOpacity: raised ? tokens.shadow.opacity : 0,
        elevation: raised ? tokens.shadow.elevation : 0,
      });
      expect(StyleSheet.flatten(screen.getByText(title).props.style as TextStyle).color).toBe(
        variant === 'primary' ? tokens.onPrimary : tokens.text,
      );

      await rerender(<Button disabled title={title} onPress={onPress} variant={variant} />);
      const disabledButton = screen.getByRole('button', { name: title, disabled: true });
      expect(StyleSheet.flatten(disabledButton.props.style)).toMatchObject({
        shadowOpacity: 0,
        elevation: 0,
      });
    },
  );

  test('gives each subtask action its own line at a narrow width', async () => {
    await render(
      <View style={{ width: 320 }}>
        <ChoreDetailScreen
          chore={chore}
          currentMember={member}
          hasError={false}
          householdId="household"
          instance={instance}
          members={[member]}
          onBack={jest.fn()}
          onComplete={jest.fn()}
          onUndo={jest.fn()}
        />
      </View>,
    );

    for (const [index, actionId] of ['undo.dishes', 'done.stove'].entries()) {
      const subtask = chore.subtasks[index];
      const card = screen.getByTestId(`housegains.choreDetail.subtask.${subtask.id}`);
      const action = within(card).getByTestId(`housegains.choreDetail.${actionId}`);
      const heading = within(card).getByText(subtask.name);
      expect(action.parent).toBe(card);
      expect(StyleSheet.flatten(card.props.style as ViewStyle).flexDirection).not.toBe('row');
      expect(StyleSheet.flatten(action.props.style as ViewStyle).width).toBeUndefined();
      expect(StyleSheet.flatten(action.props.style as ViewStyle).height).toBeUndefined();
      expect(heading.props.allowFontScaling).toBe(true);
      expect(heading.props.numberOfLines).toBeUndefined();
      const visible =
        index === 0 ? 'Undo available for 04:00' : (action.props.accessibilityLabel as string);
      if (index === 0)
        expect(action.props.accessibilityLabel).toBe(
          'Undo ' + subtask.name + ' completion. ' + visible,
        );
      const label = within(action).getByText(visible);
      expect(label.props.allowFontScaling).toBe(true);
      expect(label.props.numberOfLines).toBeUndefined();
    }
  });
});
