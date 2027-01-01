import { act, fireEvent, render } from '@testing-library/react-native';
import { useContext, useState } from 'react';
import { AccessibilityInfo, Text, TextInput } from 'react-native';
import * as animation from '@/components/housegains/gamification/motion';
import {
  MotionPressable,
  MotionProvider,
  StateView,
  TabMotion,
  useReduceTravel,
} from '@/components/housegains/transition';
import { RouteFrame } from '@/features/housegains-screens/route-frame';
import type { Route } from '@/features/housegains-screens/transitions';

function Draft({ status }: { status: string }) {
  const [draft, setDraft] = useState('');
  const direction = useContext(TabMotion);
  const reduced = useReduceTravel();
  return (
    <StateView change={status}>
      <Text>{reduced ? 'static' : direction}</Text>
      <TextInput testID="draft" value={draft} onChangeText={setDraft} />
    </StateView>
  );
}

function scene(route: Route, status = 'idle') {
  return (
    <MotionProvider>
      <RouteFrame route={route}>
        <Draft status={status} />
      </RouteFrame>
    </MotionProvider>
  );
}

test('only tab changes travel inside the dock, even with back-to-back presses', async () => {
  const app = await render(scene('today'));
  expect(app.getByText('none')).toBeTruthy();
  await app.rerender(scene('settings'));
  expect(app.getByText('forward')).toBeTruthy();
  await app.rerender(scene('ranks'));
  expect(app.getByText('back')).toBeTruthy();
  await app.rerender(scene('chore-list'));
  expect(app.getByText('none')).toBeTruthy();
  await app.rerender(scene('today'));
  expect(app.getByText('none')).toBeTruthy();
});

test('reselecting a tab or changing local state preserves input, navigating replaces it', async () => {
  const app = await render(scene('today'));
  await fireEvent.changeText(app.getByTestId('draft'), 'unfinished');
  for (const state of ['idle', 'pending', 'error', 'retry', 'saved']) {
    await app.rerender(scene('today', state));
    expect(app.getByDisplayValue('unfinished')).toBeTruthy();
  }
  await app.rerender(scene('feed'));
  expect(app.queryByDisplayValue('unfinished')).toBeNull();
});

// React Native's Jest preset stubs the event bridge. Drive the listener the
// production provider registered, including its public event name.
function toggle(enabled: boolean) {
  const api: {
    addEventListener(
      event: 'reduceMotionChanged',
      listener: (on: boolean) => void,
    ): { remove(): void };
  } = AccessibilityInfo;
  const subscription = jest
    .mocked(api.addEventListener)
    .mock.calls.find(([name]) => name === 'reduceMotionChanged');
  if (!subscription) throw new Error('No Reduce Motion subscription');
  subscription[1](enabled);
}

test('changing Reduce Motion while mounted takes effect without a restart', async () => {
  const app = await render(scene('today'));
  await act(() => toggle(true));
  await app.rerender(scene('feed'));
  expect(app.getByText('static')).toBeTruthy();
  await act(() => toggle(false));
  await app.rerender(scene('today'));
  expect(app.getByText('back')).toBeTruthy();
});

test('only real state edges start the fade, and Reduce Motion suppresses it', async () => {
  const timing = jest.spyOn(animation, 'timed');
  const app = await render(scene('today'));
  await app.rerender(scene('today', 'pending'));
  expect(timing).toHaveBeenCalledWith(1, 170);
  timing.mockClear();
  await app.rerender(scene('today', 'pending'));
  expect(timing).not.toHaveBeenCalled();
  await act(() => toggle(true));
  await app.rerender(scene('today', 'success'));
  expect(timing).not.toHaveBeenCalled();
});

test('feedback never delays the action, fires twice, or animates under Reduce Motion', async () => {
  const timing = jest.spyOn(animation, 'timed');
  const perform = jest.fn();
  const app = await render(
    <MotionProvider>
      <MotionPressable testID="tap" onPress={perform} pressScale={0.985}>
        <Text>Open</Text>
      </MotionPressable>
    </MotionProvider>,
  );
  const button = app.getByTestId('tap');
  await fireEvent(button, 'pressIn');
  expect(timing).toHaveBeenCalledWith(1, 85);
  await fireEvent.press(button);
  expect(perform).toHaveBeenCalledTimes(1);
  await fireEvent(button, 'pressOut');
  expect(timing).toHaveBeenCalledWith(0, 120);
  await act(() => toggle(true));
  timing.mockClear();
  await fireEvent(button, 'pressIn');
  await fireEvent.press(button);
  await fireEvent(button, 'pressOut');
  expect(perform).toHaveBeenCalledTimes(2);
  expect(timing).not.toHaveBeenCalled();
});
