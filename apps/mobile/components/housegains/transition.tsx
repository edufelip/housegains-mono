import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  AccessibilityInfo,
  StyleSheet,
  I18nManager,
  Pressable,
  ScrollView,
  View,
  type ScrollViewProps,
  type PressableProps,
  type ViewProps,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInLeft,
  LayoutAnimationConfig,
  FadeOut,
  FadeInRight,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import { timed } from './gamification/motion';
import type { Motion } from '@/features/housegains-screens/transitions';

const Reduced = createContext<boolean | null>(null);
export function MotionProvider({ children }: { children: ReactNode }) {
  const [reduced, setReduced] = useState(useReducedMotion());
  useEffect(() => {
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => listener.remove();
  }, []);
  return <Reduced.Provider value={reduced}>{children}</Reduced.Provider>;
}

export function useReduceTravel() {
  const system = useReducedMotion();
  const live = useContext(Reduced);
  return live ?? system;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// Animate feedback on the UI thread without delaying onPress or re-keying controls.
export function MotionPressable({
  style,
  pressedOpacity = 0.76,
  pressScale,
  ...props
}: Omit<PressableProps, 'style' | 'onPressIn' | 'onPressOut'> &
  Pick<ViewProps, 'style'> & { pressedOpacity?: number; pressScale?: number }) {
  const reduced = useReduceTravel();
  const progress = useSharedValue(0);
  const opacity = StyleSheet.flatten(style)?.opacity;
  const base = typeof opacity === 'number' ? opacity : 1;
  const disabled = !!props.disabled;
  useLayoutEffect(() => {
    if (disabled) progress.value = 0;
  }, [disabled, progress]);
  const feedback = useAnimatedStyle(() => {
    const amount = disabled ? 0 : progress.value;
    return {
      opacity: base + (pressedOpacity - base) * amount,
      ...(pressScale == null
        ? {}
        : { transform: [{ scale: reduced ? 1 : 1 + (pressScale - 1) * amount }] }),
    };
  });
  return (
    <AnimatedPressable
      {...props}
      style={[style, feedback]}
      onPressIn={() => {
        progress.value = reduced ? 1 : timed(1, 85);
      }}
      onPressOut={() => {
        progress.value = reduced ? 0 : timed(0, 120);
      }}
    />
  );
}

const ease = Easing.out(Easing.cubic);
const dismiss = FadeOut.duration(125)
  .easing(Easing.in(Easing.cubic))
  .reduceMotion(ReduceMotion.System);
const enter = {
  forward: FadeInRight.duration(270)
    .easing(ease)
    .withInitialValues({ opacity: 1, transform: [{ translateX: 64 }] })
    .reduceMotion(ReduceMotion.System),
  back: FadeInLeft.duration(220)
    .easing(ease)
    .withInitialValues({ opacity: 1, transform: [{ translateX: -64 }] })
    .reduceMotion(ReduceMotion.System),
  fade: FadeIn.duration(170).easing(ease).reduceMotion(ReduceMotion.System),
  none: undefined,
};

export function Page({ motion, children }: { motion: Motion; children: ReactNode }) {
  const reduced = useReduceTravel();
  const direction =
    I18nManager.isRTL && motion !== 'fade' && motion !== 'none'
      ? motion === 'forward'
        ? 'back'
        : 'forward'
      : motion;
  return (
    <View style={{ flex: 1, overflow: 'hidden' }}>
      <Animated.View style={{ flex: 1 }} entering={reduced ? undefined : enter[direction]}>
        {/* A page owns its entrance. Child rows fade only when they change
            later, and never hang over a page after it has been dismissed. */}
        <LayoutAnimationConfig skipEntering={motion !== 'none'} skipExiting>
          {children}
        </LayoutAnimationConfig>
      </Animated.View>
    </View>
  );
}

export const TabMotion = createContext<Motion>('none');
export function TabScrollView(props: ScrollViewProps) {
  const motion = useContext(TabMotion);
  return (
    <Page motion={motion}>
      <ScrollView {...props} />
    </Page>
  );
}

// Update in place. Changing a React key here would discard focus, drafts and scroll offsets.
export type StateKey = string | number | boolean | null;
export function useStateFade(value?: StateKey, base = 1) {
  const previous = useRef(value);
  const opacity = useSharedValue(1);
  const reduced = useReduceTravel();
  useLayoutEffect(() => {
    if (previous.current !== value && !reduced) {
      opacity.value = 0.55;
      opacity.value = timed(1, 170);
    } else if (reduced) {
      opacity.value = 1;
    }
    previous.current = value;
  }, [value, reduced, opacity]);
  return useAnimatedStyle(() => ({ opacity: opacity.value * base }));
}

export function StateView({ change, style, ...props }: ViewProps & { change?: StateKey }) {
  const base = StyleSheet.flatten(style)?.opacity;
  const fade = useStateFade(change, typeof base === 'number' ? base : 1);
  const reduced = useReduceTravel();
  return (
    <Animated.View
      {...props}
      entering={reduced ? undefined : enter.fade}
      exiting={reduced ? undefined : dismiss}
      style={[style, fade]}
    />
  );
}
