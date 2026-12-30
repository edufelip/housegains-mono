import type { TurnTrade, TurnTradeStatus } from './types';

export function tradeNow(now?: Date | number): number {
  if (now instanceof Date) return now.getTime();
  if (typeof now === 'number') return now;
  return Date.now();
}

export function timestampMillis(value?: string): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Expiry is derived client-side as a display safeguard; the server remains authoritative. */
export function effectiveTradeStatus(trade: TurnTrade, now?: Date | number): TurnTradeStatus {
  if (trade.status === 'pending') {
    const expiresAt = timestampMillis(trade.expiresAt);
    if (expiresAt !== null && expiresAt <= tradeNow(now)) return 'expired';
  }
  return trade.status;
}

export function canRequestTurnTrade(
  instanceId: string,
  assigneeIds: readonly string[],
  currentUserId: string,
  trade: TurnTrade | null | undefined,
  now?: Date | number,
): boolean {
  if (!instanceId || assigneeIds.length !== 1 || assigneeIds[0] !== currentUserId) return false;
  if (!trade) return true;
  return (
    (trade.status === 'declined' || trade.status === 'expired') &&
    (timestampMillis(trade.expiresAt) ?? 0) > tradeNow(now)
  );
}

export function isIncomingTrade(trade: TurnTrade, currentUserId: string): boolean {
  return trade.toUid === currentUserId;
}

export function isOutgoingTrade(trade: TurnTrade, currentUserId: string): boolean {
  return trade.fromUid === currentUserId;
}

export function formatTradeDate(
  value: string | undefined,
  locale: string,
  timeZone?: string,
): string {
  const parsed = value ? new Date(value) : null;
  if (!parsed || !Number.isFinite(parsed.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      ...(timeZone ? { timeZone } : {}),
    }).format(parsed);
  } catch {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(parsed);
  }
}
