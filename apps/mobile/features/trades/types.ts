import type { SupportedLocale } from '@/localization/core';

/** The lifecycle written by the turn-trade callable and its expiry worker. */
export type TurnTradeStatus = 'pending' | 'accepted' | 'declined' | 'expired';

export type TurnTradeDecision = 'accept' | 'decline';

/** A household member who can receive a one-day turn request. */
export interface TradeMember {
  id: string;
  name: string;
  initials?: string;
  color?: string;
}

/** The generated instance context shown by the standalone card. */
export interface TradeTurnInstance {
  id: string;
  /** Optional because the callable only needs the generated instance id. */
  choreId?: string;
  choreName: string;
  dueAt: string;
  assigneeIds: string[];
}

/**
 * Firestore shape for households/{householdId}/turnTrades/{tradeId}.
 *
 * `fromUid` and `toUid` intentionally describe this instance's handoff rather than
 * editing the recurring chore's assignee list.
 */
export interface TurnTrade {
  id: string;
  householdId?: string;
  instanceId: string;
  choreId?: string;
  dateKey?: string;
  fromUid: string;
  toUid: string;
  status: TurnTradeStatus;
  expiresAt: string;
  createdAt: string;
  respondedAt?: string;
}

export interface RequestTurnTradeInput {
  householdId: string;
  instanceId: string;
  toUid: string;
}

export interface RespondToTurnTradeInput {
  householdId: string;
  tradeId: string;
  decision: TurnTradeDecision;
}

/** Callable responses may be a complete document or a small mutation receipt. */
export type TurnTradeMutationResponse =
  | TurnTrade
  | {
      tradeId: string;
      instanceId: string;
      fromUid: string;
      toUid: string;
      status: TurnTradeStatus;
      expiresAt?: string;
      createdAt?: string;
      respondedAt?: string;
      created?: boolean;
    };

export interface TradeTurnProps {
  householdId: string;
  instance: TradeTurnInstance;
  currentUserId: string;
  members: readonly TradeMember[];
  /** The live trade for this instance, if one exists. */
  trade?: TurnTrade | null;
  /** Targets that already declined a request for this instance and must not be offered again. */
  excludedRecipientIds?: readonly string[];
  /** Optional explicit locale so this feature can remain independently localizable. */
  locale?: SupportedLocale | string;
  /** Household time zone used for the instance date and response deadline. */
  timeZone?: string;
  /** Injectable clock keeps expiry behavior deterministic in previews and tests. */
  now?: Date | number;
  onRequest?: (input: RequestTurnTradeInput) => Promise<unknown>;
  onRespond?: (input: RespondToTurnTradeInput) => Promise<unknown>;
  testID?: string;
}
