import {
  canRequestTurnTrade,
  effectiveTradeStatus,
  formatTradeDate,
  isIncomingTrade,
  isOutgoingTrade,
} from './trade-rules';
import type { TurnTrade } from './types';

const pending: TurnTrade = {
  id: 'trade-1',
  instanceId: 'instance-1',
  fromUid: 'alice',
  toUid: 'bea',
  status: 'pending',
  expiresAt: '2026-12-30T00:00:00.000Z',
  createdAt: '2026-12-29T00:00:00.000Z',
};

describe('turn trade rules', () => {
  test('derives expired display state at the deadline but preserves terminal states', () => {
    expect(effectiveTradeStatus(pending, Date.parse('2026-12-29T23:59:59.999Z'))).toBe('pending');
    expect(effectiveTradeStatus(pending, Date.parse('2026-12-30T00:00:00.000Z'))).toBe('expired');
    expect(effectiveTradeStatus({ ...pending, status: 'declined' }, Date.now())).toBe('declined');
  });

  test('only the single current assignee may start a request', () => {
    expect(canRequestTurnTrade('instance-1', ['alice'], 'alice', undefined)).toBe(true);
    expect(canRequestTurnTrade('instance-1', ['alice', 'bea'], 'alice', undefined)).toBe(false);
    expect(canRequestTurnTrade('instance-1', ['alice'], 'bea', undefined)).toBe(false);
    expect(canRequestTurnTrade('instance-1', ['alice'], 'alice', pending)).toBe(false);
  });

  test('identifies the request sides and formats a household-local date', () => {
    expect(isOutgoingTrade(pending, 'alice')).toBe(true);
    expect(isIncomingTrade(pending, 'bea')).toBe(true);
    expect(formatTradeDate('2026-12-30T01:30:00.000Z', 'en-US', 'America/Sao_Paulo')).toBe(
      'Dec 29, 2026',
    );
  });
});
