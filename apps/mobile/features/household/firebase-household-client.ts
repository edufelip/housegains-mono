import firestore from '@react-native-firebase/firestore';
import { callFunction } from '@/features/firebase';
import { parseCelebrations } from '@/features/gamification/gamification-mapping';
import {
  completionReceipt,
  mapProfile,
  mapHouseholdDoc,
  mapChore,
  mapDispute,
  mapFeedPost,
  mapInstance,
  mapInvite,
  mapLedgerEntry,
  mapWeekStandings,
  splitMembers,
} from './household-mapping';
import { householdQueryWindow } from './household-query-window';
import type {
  Chore,
  CompletionResult,
  Dispute,
  FeedPost,
  Instance,
  Invite,
  Member,
  WeekStandings,
  XpLedgerEntry,
} from './types';
import type { ActionCelebrations } from '@/features/gamification/types';

// Firestore reads (live listeners) and callable writes. The shapes follow
// docs/implementation/firebase-contract.md, its moderation addendum
// (gamification-moderation-contract.md Parts A and B), and
// apps/firebase/functions/src/store.ts.

const FEED_LIMIT = 50;

export interface ProfileSnapshot {
  householdId: string | null;
  displayName: string;
  initials: string;
  color: string;
}

/** Each key is set once its listener has delivered; `householdDoc: null` means the household is gone. */
export interface HouseholdSlices {
  householdDoc: { id: string; data: ReturnType<typeof mapHouseholdDoc> } | null;
  members: Member[];
  formerMembers: Member[];
  invite: Invite;
  chores: Chore[];
  instances: Instance[];
  instancesUnconfirmed?: boolean;
  lastWeekUnconfirmed?: boolean;
  ledgerUnconfirmed?: boolean;
  ledger: XpLedgerEntry[];
  feed: FeedPost[];
  /** Open completion disputes (status == 'open'). */
  disputes: Dispute[];
  /** Latest closed week snapshot, or null before any week has closed. */
  lastWeek: WeekStandings | null;
}

export type HouseholdSlice = Exclude<
  keyof HouseholdSlices,
  'formerMembers' | 'instancesUnconfirmed' | 'lastWeekUnconfirmed' | 'ledgerUnconfirmed'
>;

type Unsubscribe = () => void;

// Snapshot decoding runs after subscription. Route malformed documents through the same
// retry path as a failed listener, without publishing a partially decoded collection.
function receive(decode: () => void, onError: () => void) {
  try {
    decode();
  } catch {
    onError();
  }
}

export function subscribeToProfile(
  uid: string,
  onNext: (profile: ProfileSnapshot) => void,
  onError: () => void,
): Unsubscribe {
  return firestore()
    .collection('users')
    .doc(uid)
    .onSnapshot(
      { includeMetadataChanges: true },
      (snap) => {
        const data: unknown = snap.data();
        // A cached profile without a household cannot establish confirmed absence.
        if (
          snap.metadata?.fromCache &&
          !(
            data &&
            typeof data === 'object' &&
            'householdId' in data &&
            typeof data.householdId === 'string'
          )
        ) {
          return;
        }
        receive(() => onNext(mapProfile(data)), onError);
      },
      onError,
    );
}

export function subscribeToInvite(
  householdId: string,
  onSnapshot: (invite: Invite | undefined) => void,
  onError: () => void,
): Unsubscribe {
  return firestore()
    .collection('households')
    .doc(householdId)
    .collection('meta')
    .doc('invite')
    .onSnapshot(
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata?.fromCache || snap.metadata?.hasPendingWrites) {
          onSnapshot(undefined);
          return;
        }
        receive(() => onSnapshot(mapInvite(snap.data())), onError);
      },
      onError,
    );
}

export function subscribeToHousehold(
  householdId: string,
  onPatch: (patch: Partial<HouseholdSlices>) => void,
  onError: (slice: HouseholdSlice) => void,
  uid?: string,
): Unsubscribe {
  const db = firestore();
  const household = db.collection('households').doc(householdId);
  const window = householdQueryWindow(new Date());
  let choresListenerFailed = false;

  const unsubscribes: Unsubscribe[] = [
    household.onSnapshot(
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata?.fromCache && !snap.exists()) return;
        receive(
          () => {
            onPatch({
              householdDoc: snap.exists()
                ? { id: householdId, data: mapHouseholdDoc(snap.data()) }
                : null,
            });
          },
          () => onError('householdDoc'),
        );
      },
      () => onError('householdDoc'),
    ),
    household
      .collection('members')
      .orderBy('joinedAt')
      .onSnapshot(
        { includeMetadataChanges: true },
        (snap) => {
          receive(
            () => {
              const { roster, formerMembers } = splitMembers(
                snap.docs.map((doc) => ({ id: doc.id, data: doc.data() })),
              );
              if (snap.metadata?.fromCache && !roster.some((member) => member.id === uid)) return;
              onPatch({ members: roster, formerMembers });
            },
            () => onError('members'),
          );
        },
        () => onError('members'),
      ),
    household.collection('chores').onSnapshot(
      { includeMetadataChanges: true },
      (snap) => {
        if (choresListenerFailed || snap.metadata?.fromCache || snap.metadata?.hasPendingWrites) {
          return;
        }
        receive(
          () => {
            onPatch({ chores: snap.docs.map((doc) => mapChore(doc.id, doc.data())) });
          },
          () => onError('chores'),
        );
      },
      () => {
        choresListenerFailed = true;
        onError('chores');
      },
    ),
    household
      .collection('instances')
      .where('dueAt', '>=', firestore.Timestamp.fromDate(window.instanceFrom))
      .where('dueAt', '<=', firestore.Timestamp.fromDate(window.instanceUntil))
      .orderBy('dueAt')
      .onSnapshot(
        { includeMetadataChanges: true },
        (snap) => {
          const instancesUnconfirmed = Boolean(
            snap.metadata?.fromCache || snap.metadata?.hasPendingWrites,
          );
          if (instancesUnconfirmed && snap.docs.length === 0) {
            onPatch({ instancesUnconfirmed });
            return;
          }
          receive(
            () => {
              onPatch({
                instancesUnconfirmed,
                instances: snap.docs.map((doc) => mapInstance(doc.id, doc.data())),
              });
            },
            () => onError('instances'),
          );
        },
        () => onError('instances'),
      ),
    household
      .collection('ledger')
      .where('createdAt', '>=', firestore.Timestamp.fromDate(window.ledgerFrom))
      .orderBy('createdAt', 'desc')
      .onSnapshot(
        { includeMetadataChanges: true },
        (snap) => {
          if (snap.metadata?.fromCache && snap.docs.length === 0) {
            onPatch({ ledgerUnconfirmed: true });
            return;
          }
          receive(
            () => {
              onPatch({
                ledgerUnconfirmed: Boolean(
                  snap.metadata?.fromCache || snap.metadata?.hasPendingWrites,
                ),
                ledger: snap.docs.map((doc) => mapLedgerEntry(doc.id, doc.data())),
              });
            },
            () => onError('ledger'),
          );
        },
        () => onError('ledger'),
      ),
    household
      .collection('feed')
      .orderBy('createdAt', 'desc')
      .limit(FEED_LIMIT)
      .onSnapshot(
        { includeMetadataChanges: true },
        (snap) => {
          if (snap.metadata?.fromCache && snap.docs.length === 0) return;
          receive(
            () => {
              onPatch({ feed: snap.docs.map((doc) => mapFeedPost(doc.id, doc.data())) });
            },
            () => onError('feed'),
          );
        },
        () => onError('feed'),
      ),
    // Open completion disputes only; resolved and expired disputes stay out of the app's
    // working set (contract A2, doc id = instance id).
    household
      .collection('disputes')
      .where('status', '==', 'open')
      .onSnapshot(
        { includeMetadataChanges: true },
        (snap) => {
          if (snap.metadata?.fromCache && snap.docs.length === 0) return;
          receive(
            () => {
              onPatch({ disputes: snap.docs.map((doc) => mapDispute(doc.id, doc.data())) });
            },
            () => onError('disputes'),
          );
        },
        () => onError('disputes'),
      ),
    // The latest closed week snapshot (contract Part B: Ranks "Last week" card).
    household
      .collection('weeks')
      .orderBy('weekStart', 'desc')
      .limit(1)
      .onSnapshot(
        { includeMetadataChanges: true },
        (snap) => {
          if (snap.metadata?.fromCache && snap.docs.length === 0) {
            onPatch({ lastWeekUnconfirmed: true });
            return;
          }
          receive(
            () => {
              const latest = snap.docs[0];
              onPatch({
                lastWeekUnconfirmed: Boolean(
                  snap.metadata?.fromCache || snap.metadata?.hasPendingWrites,
                ),
                lastWeek: latest ? mapWeekStandings(latest.data()) : null,
              });
            },
            () => onError('lastWeek'),
          );
        },
        () => onError('lastWeek'),
      ),
  ];

  return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
}

/** Callable writes. Each returns the callable's payload; failures throw CallableError. */
export const householdCalls = {
  ensureProfile: (input: { displayName: string; locale: string; themeId: string }) =>
    callFunction<ProfileSnapshot>('ensureProfile', input),
  createHousehold: (input: { name: string; icon: string; color: string; timeZone: string }) =>
    callFunction<{ householdId: string }>('createHousehold', input),
  updateHousehold: (input: { householdId: string; name: string; icon: string; color: string }) =>
    callFunction<{ ok: true }>('updateHousehold', input),
  joinHousehold: (input: { code: string }) =>
    callFunction<{ householdId: string }>('joinHousehold', input),
  rotateInvite: (input: { householdId: string }) =>
    callFunction<{ code: string; expiresAt: string }>('rotateInvite', input),
  saveChore: (input: { householdId: string; chore: Record<string, unknown> }) =>
    callFunction<{ choreId: string }>('saveChore', input),
  setAssignments: (input: { householdId: string; choreId: string; assigneeIds: string[] }) =>
    callFunction<unknown>('setAssignments', input),
  setChoreActive: (input: { householdId: string; choreId: string; isActive: boolean }) =>
    callFunction<unknown>('setChoreActive', input),
  deleteChore: (input: { householdId: string; choreId: string }) =>
    callFunction<unknown>('deleteChore', input),
  completeSubtask: async (input: {
    householdId: string;
    instanceId: string;
    subtaskId: string;
  }): Promise<CompletionResult> => {
    const response = await callFunction<unknown>('completeSubtask', input);
    return { ...completionReceipt.parse(response), celebrations: parseCelebrations(response) };
  },
  undoSubtask: (input: { householdId: string; instanceId: string; subtaskId: string }) =>
    callFunction<unknown>('undoSubtask', input),
  finishSetup: (input: { householdId: string }) => callFunction<unknown>('finishSetup', input),
  postCompletion: async (input: {
    householdId: string;
    instanceId: string;
  }): Promise<ActionCelebrations> =>
    // Response: { postId, created, celebrations } (contract C8).
    ({
      celebrations: parseCelebrations(await callFunction<unknown>('postCompletion', input)),
    }),
  // Moderation callables (gamification-moderation-contract.md Part A).
  setMemberRole: (input: { householdId: string; memberId: string; role: 'admin' | 'member' }) =>
    callFunction<{ memberId: string; role: 'admin' | 'member' }>('setMemberRole', input),
  reportCompletion: (input: {
    householdId: string;
    instanceId: string;
    subtaskIds?: string[];
    reason?: string;
  }) => callFunction<{ disputeId: string }>('reportCompletion', input),
  resolveDispute: (input: {
    householdId: string;
    disputeId: string;
    verdict: 'done' | 'partial' | 'not_done';
    subtaskIds?: string[];
  }) =>
    callFunction<{ disputeId: string; verdict: string; revokedSubtaskIds: string[] }>(
      'resolveDispute',
      input,
    ),
  moderateInstance: (input: {
    householdId: string;
    instanceId: string;
    verdict: 'partial' | 'not_done';
    subtaskIds?: string[];
  }) =>
    callFunction<{ instanceId: string; verdict: string; revokedSubtaskIds: string[] }>(
      'moderateInstance',
      input,
    ),
};
