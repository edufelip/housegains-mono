import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { getThemeTokens } from '@/features/appearance/tokens';
import { THEME_IDS, type ThemeId } from '@/features/appearance/types';
import { TradeTurn, type TradeTurnProps, type TurnTrade } from '@/features/trades';

let mockTheme: ThemeId = 'arcade';

jest.mock('@/features/appearance', () => {
  const { getThemeTokens: tokensFor } = jest.requireActual('@/features/appearance/tokens');
  return {
    getThemeTokens: tokensFor,
    useAppearance: () => ({ themeId: mockTheme, tokens: tokensFor(mockTheme) }),
  };
});

const instance = {
  id: 'instance-1',
  choreId: 'chore-1',
  choreName: 'Wash dinner dishes',
  dueAt: '2026-12-30T01:30:00.000Z',
  assigneeIds: ['alice'],
};
const members = [
  { id: 'alice', name: 'Alice' },
  { id: 'bea', name: 'Bea' },
  { id: 'cara', name: 'Cara' },
];

async function renderTrade(overrides: Partial<TradeTurnProps> = {}) {
  const props: TradeTurnProps = {
    householdId: 'house-1',
    instance,
    currentUserId: 'alice',
    members,
    locale: 'en-US',
    timeZone: 'America/Sao_Paulo',
    now: Date.parse('2026-12-29T12:00:00.000Z'),
    onRequest: jest.fn(),
    onRespond: jest.fn(),
    ...overrides,
  };
  return { props, ...(await render(<TradeTurn {...props} />)) };
}

beforeEach(() => {
  mockTheme = 'arcade';
});

describe('TradeTurn', () => {
  test('shows the one-day chore context, recipient picker and household-local date', async () => {
    await renderTrade();
    expect(screen.getByTestId('housegains.tradeTurn.chore')).toHaveTextContent(
      'Wash dinner dishes',
    );
    expect(screen.getByTestId('housegains.tradeTurn.date')).toHaveTextContent(/Dec 29, 2026/);
    expect(screen.getByTestId('housegains.tradeTurn.recipient.bea')).toBeTruthy();
    expect(screen.getByText(/Your recurring assignment stays unchanged\./)).toBeTruthy();
  });

  test('sends only the generated instance and target uid, then waits for a confirmed receipt', async () => {
    const onRequest = jest.fn(async () => undefined);
    await renderTrade({ onRequest });
    await fireEvent.press(screen.getByTestId('housegains.tradeTurn.recipient.bea'));
    await fireEvent.press(screen.getByTestId('housegains.tradeTurn.request'));
    expect(onRequest).toHaveBeenCalledWith({
      householdId: 'house-1',
      instanceId: 'instance-1',
      toUid: 'bea',
    });
    expect(screen.queryByTestId('housegains.tradeTurn.status')).toBeNull();
  });

  test('renders a confirmed outgoing receipt and keeps it read-only', async () => {
    const response = {
      tradeId: 'trade-1',
      instanceId: 'instance-1',
      fromUid: 'alice',
      toUid: 'bea',
      status: 'pending' as const,
      expiresAt: '2026-12-30T01:30:00.000Z',
    };
    const onRequest = jest.fn(async () => response);
    await renderTrade({ onRequest });
    await fireEvent.press(screen.getByTestId('housegains.tradeTurn.recipient.bea'));
    await fireEvent.press(screen.getByTestId('housegains.tradeTurn.request'));
    expect(await screen.findByTestId('housegains.tradeTurn.status')).toHaveTextContent(
      /Waiting for Bea to respond\./,
    );
    expect(screen.queryByTestId('housegains.tradeTurn.requestForm')).toBeNull();
    expect(screen.queryByTestId('housegains.tradeTurn.accept')).toBeNull();
  });

  test('shows accept and decline only for an incoming pending trade', async () => {
    const trade: TurnTrade = {
      id: 'trade-1',
      instanceId: 'instance-1',
      fromUid: 'bea',
      toUid: 'alice',
      status: 'pending',
      expiresAt: '2026-12-30T01:30:00.000Z',
      createdAt: '2026-12-29T00:00:00.000Z',
    };
    const onRespond = jest.fn(async () => ({ ...trade, status: 'accepted' as const }));
    await renderTrade({ trade, onRespond });
    expect(screen.getByTestId('housegains.tradeTurn.accept')).toBeTruthy();
    expect(screen.getByTestId('housegains.tradeTurn.decline')).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByTestId('housegains.tradeTurn.accept'));
    });
    expect(onRespond).toHaveBeenCalledWith({
      householdId: 'house-1',
      tradeId: 'trade-1',
      decision: 'accept',
    });
    expect(await screen.findByTestId('housegains.tradeTurn.status')).toHaveTextContent(
      'Turn traded with Bea.',
    );
    expect(screen.queryByTestId('housegains.tradeTurn.accept')).toBeNull();
  });

  test('allows a different housemate after an early expiry, until the deadline', async () => {
    const trade: TurnTrade = {
      id: 'trade-1',
      instanceId: instance.id,
      fromUid: 'alice',
      toUid: 'bea',
      status: 'expired',
      expiresAt: instance.dueAt,
      createdAt: '2026-12-29T00:00:00.000Z',
    };
    const view = await renderTrade({ trade });
    expect(screen.queryByTestId('housegains.tradeTurn.recipient.bea')).toBeNull();
    await fireEvent.press(screen.getByTestId('housegains.tradeTurn.recipient.cara'));
    await fireEvent.press(screen.getByTestId('housegains.tradeTurn.request'));
    expect(view.props.onRequest).toHaveBeenCalledWith(expect.objectContaining({ toUid: 'cara' }));
    await view.rerender(<TradeTurn {...view.props} now={Date.parse(instance.dueAt)} />);
    expect(screen.queryByTestId('housegains.tradeTurn.requestForm')).toBeNull();
  });

  test('clears the selected member when a live block excludes them', async () => {
    const view = await renderTrade();
    await fireEvent.press(screen.getByTestId('housegains.tradeTurn.recipient.bea'));
    await view.rerender(<TradeTurn {...view.props} excludedRecipientIds={['bea']} />);
    expect(screen.getByTestId('housegains.tradeTurn.request')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('housegains.tradeTurn.request'));
    expect(view.props.onRequest).not.toHaveBeenCalled();
    await view.rerender(<TradeTurn {...view.props} />);
    expect(screen.getByTestId('housegains.tradeTurn.request')).toBeDisabled();
  });

  test('keeps a declined outcome visible while offering a different recipient only', async () => {
    const trade: TurnTrade = {
      id: 'trade-1',
      instanceId: 'instance-1',
      fromUid: 'alice',
      toUid: 'bea',
      status: 'declined',
      expiresAt: '2026-12-30T01:30:00.000Z',
      createdAt: '2026-12-29T00:00:00.000Z',
    };
    const view = await renderTrade({ trade, excludedRecipientIds: ['bea'] });
    expect(screen.getByTestId('housegains.tradeTurn.status')).toHaveTextContent(
      /The turn request was declined\./,
    );
    expect(screen.queryByTestId('housegains.tradeTurn.recipient.bea')).toBeNull();
    expect(screen.getByTestId('housegains.tradeTurn.recipient.cara')).toBeTruthy();
    expect(screen.getByTestId('housegains.tradeTurn.requestForm')).toBeTruthy();
    await view.rerender(<TradeTurn {...view.props} now={Date.parse(instance.dueAt)} />);
    expect(screen.queryByTestId('housegains.tradeTurn.requestForm')).toBeNull();
  });

  test.each(THEME_IDS)('uses %s theme tokens', async (themeId) => {
    mockTheme = themeId;
    await renderTrade();
    const card = screen.getByTestId('housegains.tradeTurn');
    expect(card.props.style).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          backgroundColor: getThemeTokens(themeId).surface,
        }),
      ]),
    );
  });
});
