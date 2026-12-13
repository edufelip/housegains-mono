import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { useAuth } from '@/features/auth';
import { CallableError } from '@/features/firebase';
import { useHouseGainsTranslation } from '@/localization/housegains';
import {
  householdCalls,
  subscribeToHousehold,
  subscribeToInvite,
  subscribeToProfile,
  type HouseholdSlice,
  type HouseholdSlices,
  type ProfileSnapshot,
} from './firebase-household-client';
import { dayKey as currentDayKey, subscribeToDayTicks } from './household-day-clock';
import { callableErrorKey, mapHousehold, mapInvite, placeholderMember } from './household-mapping';
import { deriveMemberStreak, deriveWeeklyTotals } from './household-rules';
import type { Chore, Household, HouseholdViewModel, Member, XpLedgerEntry } from './types';

const HouseholdContext = createContext<HouseholdViewModel | undefined>(undefined);
const WAIT_FOR_SNAPSHOT_MS = 5000;
const NO_LEDGER: XpLedgerEntry[] = [];
const NO_SLICES: Partial<HouseholdSlices> = {};
// Member colors are household data, not theme tokens, so this fallback is exempt from the
// design-system color rule.
// eslint-disable-next-line no-restricted-syntax
const NO_MEMBER_COLOR = '#7c5cff';

/** Live household state from Firestore, with the writes the screens call. Demo mode is gone. */
export function HouseholdProvider({ children }: PropsWithChildren): React.JSX.Element {
  const { status, user } = useAuth();
  const uid = status === 'signedIn' ? (user?.uid ?? null) : null;
  return (
    <LiveHouseholdProvider key={uid ?? ''} uid={uid}>
      {children}
    </LiveHouseholdProvider>
  );
}

const HOUSEHOLD_SLICES: HouseholdSlice[] = [
  'householdDoc',
  'members',
  'chores',
  'instances',
  'ledger',
  'feed',
  'disputes',
  'lastWeek',
];

interface HouseholdRead {
  id: string;
  slices: Partial<HouseholdSlices>;
  failed: ReadonlySet<HouseholdSlice>;
}

function LiveHouseholdProvider({ uid, children }: PropsWithChildren<{ uid: string | null }>) {
  const { t } = useHouseGainsTranslation();
  const tRef = useRef(t);
  tRef.current = t;

  const [profile, setProfile] = useState<ProfileSnapshot | undefined>(undefined);
  const [read, setRead] = useState<HouseholdRead>();
  const [profileFailed, setProfileFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [dayKey, setDayKey] = useState(() => currentDayKey(new Date()));
  const timeZoneRef = useRef<string | undefined>(undefined);

  useEffect(
    () => subscribeToDayTicks(() => setDayKey(currentDayKey(new Date(), timeZoneRef.current))),
    [],
  );

  useEffect(() => {
    if (!uid) return undefined;
    let active = true;
    const timer = setTimeout(() => setProfileFailed(true), WAIT_FOR_SNAPSHOT_MS);
    const unsubscribe = subscribeToProfile(
      uid,
      (next) => {
        if (!active) return;
        clearTimeout(timer);
        setProfile(next);
        setRead((previous) => (previous?.id === next.householdId ? previous : undefined));
        setProfileFailed(false);
      },
      () => {
        if (!active) return;
        clearTimeout(timer);
        setProfileFailed(true);
      },
    );
    return () => {
      active = false;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [uid, attempt]);

  const householdId = profile?.householdId ?? null;
  const session = useMemo(() => ({ householdId }), [householdId]);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const [rotation, setRotation] = useState<{
    session: typeof session;
    pending: boolean;
    oldCode?: string;
  }>();
  const inviteRequest = useMemo(
    () => ({ session, attempt, rotation }),
    [session, attempt, rotation],
  );
  const [inviteRead, setInviteRead] = useState<{
    request: typeof inviteRequest;
    invite?: HouseholdSlices['invite'];
    failed?: boolean;
  }>();
  // A retired request can never make its invite visible on a retry, rotation, or switch.
  const currentInvite = inviteRead?.request === inviteRequest ? inviteRead : undefined;

  useEffect(() => {
    if (!householdId || !uid) return undefined;
    if (rotation?.session === session && rotation.pending) return undefined;
    let active = true;
    let confirmed = false;
    let terminal = false;
    const timer = setTimeout(() => {
      setInviteRead({ request: inviteRequest, failed: true });
    }, WAIT_FOR_SNAPSHOT_MS);
    const unsubscribe = subscribeToInvite(
      householdId,
      (invite) => {
        if (!active || terminal) return;
        if (!invite) {
          if (confirmed) setInviteRead({ request: inviteRequest, failed: true });
          return;
        }
        if (rotation?.session === session && rotation.oldCode && invite.code === rotation.oldCode) {
          return;
        }
        confirmed = true;
        clearTimeout(timer);
        setInviteRead({ request: inviteRequest, invite });
      },
      () => {
        if (!active) return;
        terminal = true;
        clearTimeout(timer);
        setInviteRead({ request: inviteRequest, failed: true });
      },
    );
    return () => {
      active = false;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [uid, householdId, inviteRequest, rotation, session]);

  const matchingRead = read?.id === householdId ? read : undefined;
  const slices = matchingRead?.slices ?? NO_SLICES;
  const failed = matchingRead?.failed;

  // A new day moves the query windows without discarding the last successful reads.
  useEffect(() => {
    if (!householdId || !uid) return undefined;
    let active = true;
    const updateRead = (update: (previous: HouseholdRead) => HouseholdRead) => {
      if (!active) return;
      setRead((previous) =>
        update(
          previous?.id === householdId
            ? previous
            : { id: householdId, slices: {}, failed: new Set() },
        ),
      );
    };
    const pending = new Set(HOUSEHOLD_SLICES);
    const timer = setTimeout(() => {
      if (!pending.size) return;
      updateRead((previous) => ({
        ...previous,
        failed: new Set([...previous.failed, ...pending]),
      }));
    }, WAIT_FOR_SNAPSHOT_MS);
    const unsubscribe = subscribeToHousehold(
      householdId,
      (patch) => {
        const received = HOUSEHOLD_SLICES.filter((slice) => slice in patch);
        for (const slice of received) pending.delete(slice);
        updateRead((previous) => ({
          ...previous,
          slices: { ...previous.slices, ...patch },
          failed: new Set([...previous.failed].filter((slice) => !received.includes(slice))),
        }));
      },
      (slice) => {
        pending.delete(slice);
        updateRead((previous) => ({ ...previous, failed: new Set([...previous.failed, slice]) }));
      },
      uid,
    );
    return () => {
      active = false;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [uid, householdId, attempt, dayKey]);

  const membership = slices.members?.find((member) => member.id === uid);
  const household = useMemo<Household | null>(() => {
    const doc = slices.householdDoc;
    if (!doc || !membership || !slices.members) return null;
    return mapHousehold(
      doc.id,
      doc.data,
      slices.members,
      slices.formerMembers ?? [],
      currentInvite?.invite ?? mapInvite(undefined),
    );
  }, [slices, membership, currentInvite?.invite]);

  const absent =
    profile !== undefined &&
    (householdId === null ||
      (slices.householdDoc !== undefined &&
        slices.members !== undefined &&
        (slices.householdDoc === null || !membership)));
  const blockingError =
    household === null &&
    (profileFailed || failed?.has('householdDoc') === true || failed?.has('members') === true);
  const hydrated = uid !== null && (absent || household !== null || blockingError);
  const error =
    blockingError || (household && (profileFailed || failed?.size || currentInvite?.failed))
      ? t('housegains.auth.sync.loadError')
      : null;
  const sliceStatus: HouseholdViewModel['sliceStatus'] = {};
  for (const slice of HOUSEHOLD_SLICES) {
    if (failed?.has(slice)) sliceStatus[slice] = slices[slice] === undefined ? 'error' : 'stale';
    else if (slices[slice] === undefined) sliceStatus[slice] = 'loading';
  }

  if (currentInvite?.failed) sliceStatus.invite = 'error';
  else if (!currentInvite?.invite) sliceStatus.invite = 'loading';

  const currentMember = useMemo<Member>(
    () =>
      household?.members.find((member) => member.id === uid) ??
      placeholderMember(uid ?? '', {
        displayName: profile?.displayName ?? '',
        initials: profile?.initials ?? '',
        color: profile?.color ?? NO_MEMBER_COLOR,
      }),
    [household, profile, uid],
  );

  const ledger = slices.ledger ?? NO_LEDGER;
  const weeklyTotals = useMemo(
    () =>
      deriveWeeklyTotals(
        ledger,
        household?.members.map((member) => member.id) ?? [],
        new Date(),
        household?.timeZone,
      ),
    [dayKey, household, ledger],
  );
  const streak = useMemo(
    () => deriveMemberStreak(ledger, currentMember.id, new Date(), household?.timeZone),
    [currentMember.id, dayKey, household?.timeZone, ledger],
  );

  // createHousehold and joinHousehold return before the listeners deliver the new household.
  // The screens move on only once it has arrived (or after a timeout).
  timeZoneRef.current = household?.timeZone;
  useEffect(() => setDayKey(currentDayKey(new Date(), household?.timeZone)), [household?.timeZone]);
  const latest = useRef({ hydrated, householdId: household?.id ?? null });
  latest.current = { hydrated, householdId: household?.id ?? null };
  const waiters = useRef(new Set<() => void>());
  useEffect(() => {
    waiters.current.forEach((check) => check());
  });
  const waitForHousehold = useCallback(
    (hid: string) =>
      new Promise<void>((resolve) => {
        const check = () => {
          if (latest.current.hydrated && latest.current.householdId === hid) finish();
        };
        const finish = () => {
          clearTimeout(timer);
          waiters.current.delete(check);
          resolve();
        };
        const timer = setTimeout(finish, WAIT_FOR_SNAPSHOT_MS);
        waiters.current.add(check);
        check();
      }),
    [],
  );

  const perform = async <T,>(operation: () => Promise<T>): Promise<T> => {
    try {
      return await operation();
    } catch (cause) {
      const message =
        cause instanceof CallableError
          ? tRef.current(callableErrorKey(cause.code, cause.message))
          : tRef.current('housegains.auth.error.generic');
      throw new Error(message);
    }
  };

  const requireHouseholdId = (): string => {
    const id = latest.current.householdId;
    if (!id) throw new CallableError('failed-precondition', 'You are not in a household.');
    return id;
  };

  const value: HouseholdViewModel = {
    hydrated,
    household,
    currentMember,
    chores: slices.chores ?? [],
    instances: slices.instances ?? [],
    error,
    sliceStatus,
    profileFailed,
    retryHydration: () => {
      setProfileFailed(false);
      if (!household) setProfile(undefined);
      setRead((previous) =>
        household && previous
          ? {
              ...previous,
              // Keep the edit source mounted, but leave chore writes gated until a fresh read.
              failed: new Set<HouseholdSlice>(
                previous.failed.has('chores') && previous.slices.chores ? ['chores'] : [],
              ),
            }
          : undefined,
      );
      setAttempt((count) => count + 1);
      return Promise.resolve();
    },
    createHousehold: (name, icon, color) =>
      perform(async () => {
        const { householdId: created } = await householdCalls.createHousehold({
          name,
          icon,
          color,
          timeZone: deviceTimeZone(),
        });
        await waitForHousehold(created);
      }),
    updateHousehold: (name, icon, color) =>
      perform(async () => {
        await householdCalls.updateHousehold({
          householdId: requireHouseholdId(),
          name,
          icon,
          color,
        });
      }),
    joinHousehold: (code) =>
      perform(async () => {
        const { householdId: joined } = await householdCalls.joinHousehold({
          code: code.trim().toUpperCase(),
        });
        await waitForHousehold(joined);
      }),
    saveChore: (chore) =>
      perform(async () => {
        const exists = (slices.chores ?? []).some((saved) => saved.id === chore.id);
        await householdCalls.saveChore({
          householdId: requireHouseholdId(),
          chore: choreInput(chore, exists),
        });
      }),
    setAssignments: (choreId, ids) =>
      perform(async () => {
        await householdCalls.setAssignments({
          householdId: requireHouseholdId(),
          choreId,
          assigneeIds: ids,
        });
      }),
    pauseChore: (id) =>
      perform(async () => {
        await householdCalls.setChoreActive({
          householdId: requireHouseholdId(),
          choreId: id,
          isActive: false,
        });
      }),
    deleteChore: (id) =>
      perform(async () => {
        await householdCalls.deleteChore({ householdId: requireHouseholdId(), choreId: id });
      }),
    completeSubtask: (instanceId, subtaskId) =>
      perform(() =>
        householdCalls.completeSubtask({
          householdId: requireHouseholdId(),
          instanceId,
          subtaskId,
        }),
      ),
    undoSubtask: (instanceId, subtaskId) =>
      perform(async () => {
        await householdCalls.undoSubtask({
          householdId: requireHouseholdId(),
          instanceId,
          subtaskId,
        });
      }),
    regenerateInvite: () =>
      perform(async () => {
        const id = requireHouseholdId();
        const oldCode = currentInvite?.invite?.code ?? '';
        // The server may commit even if the response is lost. Retire the current QR now
        // and require a new server snapshot before offering any code again.
        setRotation({ session, pending: true });
        let rotated = false;
        try {
          await householdCalls.rotateInvite({ householdId: id });
          rotated = true;
        } finally {
          if (sessionRef.current === session) {
            setRotation({ session, pending: false, oldCode: rotated ? oldCode : undefined });
          }
        }
      }),
    finishSetup: () =>
      perform(async () => {
        await householdCalls.finishSetup({ householdId: requireHouseholdId() });
      }),
    setupComplete: slices.householdDoc?.data.setupComplete === true,
    feed: slices.feed ?? [],
    postCompletion: (instanceId) =>
      perform(() =>
        householdCalls.postCompletion({
          householdId: requireHouseholdId(),
          instanceId,
        }),
      ),
    setMemberRole: (memberId, role) =>
      perform(async () => {
        await householdCalls.setMemberRole({
          householdId: requireHouseholdId(),
          memberId,
          role,
        });
      }),
    reportCompletion: (instanceId, subtaskIds, reason) =>
      perform(async () => {
        await householdCalls.reportCompletion({
          householdId: requireHouseholdId(),
          instanceId,
          ...(subtaskIds ? { subtaskIds } : {}),
          ...(reason ? { reason } : {}),
        });
      }),
    resolveDispute: (disputeId, verdict, subtaskIds) =>
      perform(async () => {
        await householdCalls.resolveDispute({
          householdId: requireHouseholdId(),
          disputeId,
          verdict,
          ...(subtaskIds ? { subtaskIds } : {}),
        });
      }),
    moderateInstance: (instanceId, verdict, subtaskIds) =>
      perform(async () => {
        await householdCalls.moderateInstance({
          householdId: requireHouseholdId(),
          instanceId,
          verdict,
          ...(subtaskIds ? { subtaskIds } : {}),
        });
      }),
    weeklyTotals,
    streak,
    xpLedger: ledger,
    disputes: slices.disputes ?? null,
    lastWeek: slices.lastWeek ?? null,
  };

  return <HouseholdContext.Provider value={value}>{children}</HouseholdContext.Provider>;
}

export function useHousehold(): HouseholdViewModel {
  const value = useContext(HouseholdContext);
  if (!value) throw new Error('useHousehold must be used inside HouseholdProvider.');
  return value;
}

export { HouseholdContext };

function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

/** The callable accepts an id only for a chore that already exists; new chores get a server id. */
function choreInput(chore: Chore, exists: boolean): Record<string, unknown> {
  return {
    ...(exists ? { id: chore.id } : {}),
    name: chore.name,
    icon: chore.icon,
    category: chore.category,
    ...(chore.catalogId ? { catalogId: chore.catalogId } : {}),
    subtasks: chore.subtasks.map((subtask) => ({
      id: subtask.id,
      name: subtask.name,
      xp: subtask.xp,
      position: subtask.position,
      ...(subtask.catalogSubtaskId ? { catalogSubtaskId: subtask.catalogSubtaskId } : {}),
    })),
    bonusXp: chore.bonusXp,
    assigneeIds: chore.assigneeIds,
    recurrence: chore.recurrence,
    dueTime: chore.dueTime,
    isActive: chore.isActive,
  };
}
