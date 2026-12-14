import { render, screen, userEvent } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { StatePanel, type StatePanelKind } from '@/components/housegains/ui';
import { ThemeProvider, useAppearance } from '@/features/appearance';
import type { ReactNode } from 'react';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null, MaterialIcons: () => null }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

function HydrationProbe() {
  const { hydrated } = useAppearance();
  return hydrated ? <Text testID="appearance-ready" /> : null;
}

async function renderPanel(children: ReactNode) {
  await render(
    <ThemeProvider>
      <HydrationProbe />
      {children}
    </ThemeProvider>,
  );
  await screen.findByTestId('appearance-ready');
}

const KINDS: StatePanelKind[] = ['loading', 'empty', 'error', 'demo', 'unavailable'];

describe('StatePanel', () => {
  test.each(KINDS)('%s shows its title as text, not color alone', async (kind) => {
    await renderPanel(
      <StatePanel kind={kind} title={`Title ${kind}`} description="Why this happened" />,
    );
    expect(screen.getByText(`Title ${kind}`)).toBeTruthy();
    expect(screen.getByText('Why this happened')).toBeTruthy();
  });

  test('announces an error as an alert', async () => {
    await renderPanel(<StatePanel kind="error" testID="panel" title="Could not load" />);
    expect(screen.getByTestId('panel').props.accessibilityRole).toBe('alert');
  });

  test('only the error kind is an alert, and only loading is a live region', async () => {
    await renderPanel(
      <>
        <StatePanel kind="empty" testID="empty" title="Nothing here" />
        <StatePanel kind="loading" testID="loading" title="Loading" />
      </>,
    );
    expect(screen.getByTestId('empty').props.accessibilityRole).toBeUndefined();
    expect(screen.getByTestId('loading').props.accessibilityLiveRegion).toBe('polite');
    expect(screen.getByTestId('empty').props.accessibilityLiveRegion).toBeUndefined();
  });

  test('the title is a heading for screen readers', async () => {
    await renderPanel(<StatePanel kind="empty" title="Nothing here" />);
    expect(screen.getByRole('header', { name: 'Nothing here' })).toBeTruthy();
  });

  test('the action is primary for an error and secondary otherwise', async () => {
    await renderPanel(
      <>
        <StatePanel
          kind="error"
          testID="e"
          title="Offline"
          actionTitle="Retry"
          onAction={() => undefined}
        />
        <StatePanel
          kind="empty"
          testID="m"
          title="Empty"
          actionTitle="Create"
          onAction={() => undefined}
        />
      </>,
    );
    const flat = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);
    expect(flat('e.action').backgroundColor).not.toBe(flat('m.action').backgroundColor);
  });

  test('renders the action only when both a title and a handler are provided', async () => {
    const onAction = jest.fn();
    await renderPanel(
      <>
        <StatePanel
          kind="error"
          testID="with"
          title="Offline"
          actionTitle="Retry"
          onAction={onAction}
        />
        <StatePanel kind="empty" testID="title-only" title="Nothing here" actionTitle="Create" />
        <StatePanel kind="empty" testID="handler-only" title="Nothing here" onAction={onAction} />
      </>,
    );
    expect(screen.getByTestId('with.action')).toBeTruthy();
    expect(screen.queryByTestId('title-only.action')).toBeNull();
    expect(screen.queryByTestId('handler-only.action')).toBeNull();

    await userEvent.setup().press(screen.getByTestId('with.action'));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});
