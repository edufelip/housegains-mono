import firestore from '@react-native-firebase/firestore';
import { callFunction } from '@/features/firebase';
import type {
  RequestTurnTradeInput,
  RespondToTurnTradeInput,
  TurnTrade,
  TurnTradeMutationResponse,
  TurnTradeStatus,
} from './types';

function isoValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === 'object') {
    const timestamp = value as { toDate?: () => Date; seconds?: number; _seconds?: number };
    if (typeof timestamp.toDate === 'function') return timestamp.toDate().toISOString();
    const seconds = timestamp.seconds ?? timestamp._seconds;
    if (typeof seconds === 'number') return new Date(seconds * 1000).toISOString();
  }
  return '';
}

function statusValue(value: unknown): TurnTradeStatus {
  return value === 'accepted' || value === 'declined' || value === 'expired' ? value : 'pending';
}

/** Decode a Firestore document or callable receipt without leaking provider timestamp objects. */
export function mapTurnTrade(id: string, raw: unknown, householdId?: string): TurnTrade {
  const data = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const tradeId =
    typeof data.id === 'string' ? data.id : typeof data.tradeId === 'string' ? data.tradeId : id;
  return {
    id: tradeId,
    householdId: typeof data.householdId === 'string' ? data.householdId : householdId,
    instanceId: typeof data.instanceId === 'string' ? data.instanceId : '',
    choreId: typeof data.choreId === 'string' ? data.choreId : undefined,
    dateKey: typeof data.dateKey === 'string' ? data.dateKey : undefined,
    fromUid: typeof data.fromUid === 'string' ? data.fromUid : '',
    toUid: typeof data.toUid === 'string' ? data.toUid : '',
    status: statusValue(data.status),
    expiresAt: isoValue(data.expiresAt),
    createdAt: isoValue(data.createdAt),
    respondedAt: data.respondedAt ? isoValue(data.respondedAt) : undefined,
  };
}

export const tradeCalls = {
  requestTurnTrade: (input: RequestTurnTradeInput) =>
    callFunction<TurnTradeMutationResponse>('requestTurnTrade', { ...input }),
  respondToTurnTrade: (input: RespondToTurnTradeInput) =>
    callFunction<TurnTradeMutationResponse>('respondToTurnTrade', { ...input }),
};

type TradeListener = (trade: TurnTrade[]) => void;
type Unsubscribe = () => void;

/**
 * Subscribe to both participant queries. Firestore does not have a portable OR query for the two
 * participant fields, so the adapter merges them and de-duplicates by trade id.
 */
export function subscribeToTurnTrades(
  householdId: string,
  uid: string,
  onNext: TradeListener,
  onError: () => void,
  dateKey: string,
): Unsubscribe {
  const collection = firestore()
    .collection('households')
    .doc(householdId)
    .collection('turnTrades')
    .where('dateKey', '==', dateKey);
  let from: TurnTrade[] = [];
  let to: TurnTrade[] = [];
  let fromReady = false;
  let toReady = false;
  let reportedError = false;
  const publish = () => {
    if (!fromReady || !toReady) return;
    const merged = new Map<string, TurnTrade>();
    [...from, ...to].forEach((trade) => merged.set(trade.id, trade));
    onNext([...merged.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
  };
  const reportError = () => {
    if (reportedError) return;
    reportedError = true;
    onError();
  };
  const unsubscribeFrom = collection.where('fromUid', '==', uid).onSnapshot(
    { includeMetadataChanges: true },
    (snapshot) => {
      // Do not publish one cached query while the other participant query is still unresolved.
      // The parent owns retry/error UI; this listener only delivers a complete confirmed pair.
      if (snapshot.metadata?.fromCache || snapshot.metadata?.hasPendingWrites) return;
      from = snapshot.docs.map((doc) => mapTurnTrade(doc.id, doc.data(), householdId));
      fromReady = true;
      publish();
    },
    reportError,
  );
  const unsubscribeTo = collection.where('toUid', '==', uid).onSnapshot(
    { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.metadata?.fromCache || snapshot.metadata?.hasPendingWrites) return;
      to = snapshot.docs.map((doc) => mapTurnTrade(doc.id, doc.data(), householdId));
      toReady = true;
      publish();
    },
    reportError,
  );
  return () => {
    unsubscribeFrom();
    unsubscribeTo();
  };
}
