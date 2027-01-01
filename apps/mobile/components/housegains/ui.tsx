import { Ionicons } from '@expo/vector-icons';
import { useContext, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type ScrollViewProps,
  type StyleProp,
  type TextProps,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaInsetsContext, SafeAreaView } from 'react-native-safe-area-context';
import {
  MotionPressable,
  StateView,
  useStateFade,
  type StateKey,
} from '@/components/housegains/transition';
import {
  getThemeTokens,
  useAppearance,
  type AppearanceTokens,
  type ThemeId,
  type TypeRole,
} from '@/features/appearance';
import type { ComponentProps, ReactNode } from 'react';

type SafeAreaEdge = 'top' | 'right' | 'bottom' | 'left';

// On Android a newly mounted native SafeAreaView can apply padding a frame
// after the slide starts. The root provider already has the current insets.
export function PageSafeArea({ edges, style, ...props }: ViewProps & { edges: SafeAreaEdge[] }) {
  const insets = useContext(SafeAreaInsetsContext);
  if (Platform.OS !== 'android' || !insets)
    return <SafeAreaView {...props} edges={edges} style={style} />;
  return (
    <View
      {...props}
      style={[
        style,
        {
          paddingTop: edges.includes('top') ? insets.top : 0,
          paddingBottom: edges.includes('bottom') ? insets.bottom : 0,
          paddingLeft: edges.includes('left') ? insets.left : 0,
          paddingRight: edges.includes('right') ? insets.right : 0,
        },
      ]}
    />
  );
}

export type ScreenProps = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  scrollable?: boolean;
  edges?: SafeAreaEdge[];
  testID?: string;
} & Omit<ScrollViewProps, 'children' | 'style' | 'contentContainerStyle'>;

export function Screen({
  children,
  style,
  contentContainerStyle,
  scrollable = true,
  edges = ['top', 'right', 'bottom', 'left'],
  testID,
  ...scrollProps
}: ScreenProps) {
  const { tokens } = useAppearance();
  return (
    <PageSafeArea
      edges={edges}
      style={[styles.screen, { backgroundColor: tokens.canvas }, style]}
      testID={testID}
    >
      {scrollable ? (
        <ScrollView
          {...scrollProps}
          style={styles.fill}
          contentContainerStyle={[
            styles.scrollContent,
            { maxWidth: tokens.layout.maxContentWidth },
            contentContainerStyle,
          ]}
          keyboardShouldPersistTaps={scrollProps.keyboardShouldPersistTaps ?? 'handled'}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.fill, contentContainerStyle]}>{children}</View>
      )}
    </PageSafeArea>
  );
}

export type CardProps = ViewProps & {
  change?: StateKey;
  children: ReactNode;
};

export function Card({ children, style, change, ...viewProps }: CardProps) {
  const { tokens } = useAppearance();
  const Container = change === undefined ? View : StateView;
  return (
    <Container
      {...(change === undefined ? {} : { change })}
      {...viewProps}
      style={[
        {
          padding: tokens.spacing.md,
          backgroundColor: tokens.surface,
          borderColor: tokens.border,
          borderRadius: tokens.radius,
          borderWidth: tokens.borderWidth,
          shadowColor: tokens.shadow.color,
          shadowOffset: tokens.shadow.offset,
          shadowOpacity: tokens.shadow.opacity,
          shadowRadius: tokens.shadow.radius,
          elevation: tokens.shadow.elevation,
        },
        style,
      ]}
    >
      {children}
    </Container>
  );
}

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost';

export type ButtonProps = {
  title: string;
  onPress: PressableProps['onPress'];
  disabled?: boolean;
  variant?: ButtonVariant;
  accessibilityLabel?: string;
  themeId?: ThemeId;
  tokens?: AppearanceTokens;
  textColor?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Button({
  title,
  onPress,
  disabled = false,
  variant = 'primary',
  accessibilityLabel,
  themeId,
  tokens: tokensOverride,
  textColor,
  style,
  testID,
}: ButtonProps) {
  const appearance = useAppearance();
  const tokens = tokensOverride ?? (themeId ? getThemeTokens(themeId) : appearance.tokens);
  const [focused, setFocused] = useState(false);
  const buttonType = tokens.type.button;

  const feedback = useStateFade(JSON.stringify([title, disabled, variant]));
  const variantStyle: ViewStyle =
    variant === 'primary'
      ? { backgroundColor: tokens.primary, borderColor: tokens.border }
      : variant === 'secondary'
        ? { backgroundColor: tokens.surface, borderColor: tokens.border }
        : variant === 'outline'
          ? { backgroundColor: 'transparent', borderColor: tokens.primary }
          : { backgroundColor: 'transparent', borderColor: 'transparent' };
  const labelColor = textColor ?? (variant === 'primary' ? tokens.onPrimary : tokens.text);
  // iOS can cast a transparent view's shadow from its text and border.
  const castsShadow = !disabled && (variant === 'primary' || variant === 'secondary');

  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      focusable
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={onPress}
      testID={testID}
      pressedOpacity={tokens.stateOpacity.pressed}
      pressScale={0.985}
      style={[
        styles.button,
        {
          minHeight: tokens.touchTarget.comfortable,
          borderColor: tokens.border,
          borderRadius: tokens.radius,
          borderWidth: tokens.borderWidth,
          shadowColor: tokens.shadow.color,
          shadowOffset: tokens.shadow.offset,
          shadowOpacity: castsShadow ? tokens.shadow.opacity : 0,
          shadowRadius: tokens.shadow.radius,
          elevation: castsShadow ? tokens.shadow.elevation : 0,
        },
        variantStyle,
        style,
        focused ? { borderColor: tokens.accent } : null,
        disabled ? { opacity: tokens.stateOpacity.disabled } : null,
      ]}
    >
      <Animated.Text
        allowFontScaling
        style={[styles.buttonLabel, buttonType, { color: labelColor }, feedback]}
      >
        {title}
      </Animated.Text>
    </MotionPressable>
  );
}

export type LabelVariant = Exclude<TypeRole, 'button'>;

export type LabelProps = Omit<TextProps, 'children'> & {
  children: ReactNode;
  variant?: LabelVariant;
  themeId?: ThemeId;
  tokens?: AppearanceTokens;
};

export function Label({
  children,
  variant = 'body',
  themeId,
  tokens: tokensOverride,
  style,
  ...textProps
}: LabelProps) {
  const appearance = useAppearance();
  const tokens = tokensOverride ?? (themeId ? getThemeTokens(themeId) : appearance.tokens);
  const quiet = variant === 'caption' || variant === 'eyebrow';

  return (
    <Text
      allowFontScaling
      {...textProps}
      style={[
        styles.label,
        { color: quiet ? tokens.muted : tokens.text },
        tokens.type[variant],
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export type StatePanelKind = 'loading' | 'empty' | 'error' | 'demo' | 'unavailable';

export type StatePanelProps = {
  kind: StatePanelKind;
  title: string;
  description?: string;
  actionTitle?: string;
  onAction?: () => void;
  testID?: string;
};

const STATE_ICONS: Record<
  Exclude<StatePanelKind, 'loading'>,
  ComponentProps<typeof Ionicons>['name']
> = {
  empty: 'file-tray-outline',
  error: 'alert-circle-outline',
  demo: 'flask-outline',
  unavailable: 'cloud-offline-outline',
};

/**
 * The one way to show loading, empty, error, demo, and unavailable states.
 * The kind is always conveyed by an icon and the title text, never color alone.
 * An action (retry, create) renders only when both `actionTitle` and `onAction` are set.
 */
export function StatePanel({
  kind,
  title,
  description,
  actionTitle,
  onAction,
  testID,
}: StatePanelProps) {
  const { tokens } = useAppearance();
  const iconColor = kind === 'error' ? tokens.danger : tokens.primary;
  return (
    <Card
      change={kind}
      accessibilityRole={kind === 'error' ? 'alert' : undefined}
      accessibilityLiveRegion={kind === 'loading' ? 'polite' : undefined}
      style={{ alignItems: 'center', gap: tokens.spacing.sm }}
      testID={testID}
    >
      {kind === 'loading' ? (
        <ActivityIndicator color={iconColor} size="large" />
      ) : (
        <Ionicons
          accessibilityElementsHidden
          color={iconColor}
          importantForAccessibility="no"
          name={STATE_ICONS[kind]}
          size={tokens.iconSize.lg}
        />
      )}
      <Label accessibilityRole="header" style={{ textAlign: 'center' }} variant="heading">
        {title}
      </Label>
      {description ? <Label style={{ textAlign: 'center' }}>{description}</Label> : null}
      {actionTitle && onAction ? (
        <Button
          onPress={onAction}
          testID={testID ? `${testID}.action` : undefined}
          title={actionTitle}
          variant={kind === 'error' ? 'primary' : 'secondary'}
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  fill: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignSelf: 'center',
    width: '100%',
  },
  button: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  buttonLabel: {
    textAlign: 'center',
    flexShrink: 1,
  },
  label: {
    flexShrink: 1,
  },
});
