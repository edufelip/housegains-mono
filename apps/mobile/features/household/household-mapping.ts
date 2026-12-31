import { z } from 'zod';
import { isValidInviteCode } from './household-rules';
import type {
  Chore,
  Dispute,
  FeedPost,
  Household,
  Instance,
  Invite,
  Member,
  WeekStandings,
  XpLedgerEntry,
} from './types';

export const DEFAULT_INVITE_MAX_USES = 8;
export const DEFAULT_MEMBER_COLOR = '#7c5cff';

function isTimestamp(value: unknown): value is { toDate(): unknown } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof value.toDate === 'function'
  );
}

export function isoOf(value: unknown): string {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString() : '';
  if (isTimestamp(value)) {
    const date: unknown = value.toDate();
    if (date instanceof Date) return isoOf(date);
  }
  return '';
}

const timestamp = z.unknown().transform(isoOf).pipe(z.string().min(1));
const id = z.string().min(1);
const ids = z.array(id).default([]);
const count = z.int().nonnegative();
const label = z.string().default('');
const color = z.string().default(DEFAULT_MEMBER_COLOR);
const profile = z.object({
  householdId: id.nullable().default(null),
  displayName: label,
  initials: label,
  color,
});
export function mapProfile(data: unknown) {
  return profile.parse(data ?? {});
}

const member = z.object({
  name: label,
  initials: label,
  color,
  role: z.enum(['creator', 'member', 'admin']).catch('member'),
  xp: z.int().optional(),
  xpPeak: count.optional(),
  levelFloor: count.optional(),
});

export function mapMember(id: string, data: unknown): Member {
  return { id, ...member.parse(data) };
}

export function splitMembers(docs: { id: string; data: unknown }[]): {
  roster: Member[];
  formerMembers: Member[];
} {
  const roster: Member[] = [];
  const formerMembers: Member[] = [];
  for (const { id, data } of docs) {
    const deleted = data && typeof data === 'object' && 'deleted' in data && data.deleted === true;
    (deleted ? formerMembers : roster).push(mapMember(id, data));
  }
  return { roster, formerMembers };
}

const inviteFields = z.object({
  code: z.unknown().optional(),
  expiresAt: z.unknown().optional(),
  uses: z.unknown().optional(),
  maxUses: z.unknown().optional(),
  revoked: z.unknown().optional(),
});

export function mapInvite(data: unknown): Invite {
  const {
    code,
    expiresAt: timestamp,
    uses,
    maxUses,
    revoked,
  } = inviteFields.safeParse(data).data ?? {};
  let expiresAt = '';
  try {
    expiresAt = isoOf(timestamp);
  } catch {
    // A malformed timestamp makes the invite unavailable.
  }

  const hasValidUses = typeof uses === 'number' && Number.isSafeInteger(uses) && uses >= 0;
  const hasValidMaxUses =
    typeof maxUses === 'number' && Number.isSafeInteger(maxUses) && maxUses > 0;
  const hasValidMetadata =
    typeof code === 'string' &&
    isValidInviteCode(code) &&
    typeof expiresAt === 'string' &&
    Number.isFinite(Date.parse(expiresAt)) &&
    hasValidUses &&
    hasValidMaxUses &&
    typeof revoked === 'boolean';

  return {
    code: hasValidMetadata ? code : '',
    expiresAt,
    uses: hasValidUses ? uses : 0,
    maxUses: hasValidMaxUses ? maxUses : DEFAULT_INVITE_MAX_USES,
    revoked: revoked === true,
  };
}

const subtask = z.object({
  id,
  name: id,
  xp: count,
  position: count,
  catalogSubtaskId: id.optional(),
});
const snapshot = z.object({
  name: id,
  icon: id,
  category: label,
  recurrence: id,
  dueTime: id,
  catalogId: id.optional(),
});
const chore = snapshot.extend({
  recurrenceAnchor: z.string().optional(),
  subtasks: z.array(subtask),
  bonusXp: count,
  assigneeIds: ids,
  isActive: z.boolean().default(true),
});
export function mapChore(id: string, data: unknown): Chore {
  return { id, ...chore.parse(data) };
}

export const completionReceipt = z.object({
  completionId: id,
  status: z.enum(['partial', 'done']),
});

const completion = z.object({
  id,
  instanceId: id,
  subtaskId: id,
  memberId: id,
  xp: count,
  completedAt: timestamp,
  isAssist: z.boolean().default(false),
});
const revocation = z.object({
  subtaskId: id,
  memberId: id,
  xp: count,
  actorUid: id,
  verdict: z.enum(['partial', 'not_done']),
  at: timestamp,
});
const disputeStatus = z.enum(['open', 'resolved', 'expired']);
const instance = z.object({
  choreId: id,
  dueAt: timestamp,
  subtasks: z.array(subtask),
  bonusXp: count,
  assigneeIds: ids,
  status: z.enum(['open', 'partial', 'done']),
  completions: z.array(completion).default([]),
  bonusAwards: z.record(id, count).default({}),
  choreSnapshot: snapshot.optional(),
  disputeStatus: disputeStatus.optional(),
  retiredAt: timestamp.optional(),
  revocations: z.array(revocation).optional(),
});
export function mapInstance(id: string, data: unknown): Instance {
  return { id, ...instance.parse(data) };
}

const ledgerEntry = z.object({
  instanceId: id,
  subtaskId: id.optional(),
  memberId: id,
  amount: z.int(),
  source: z.enum([
    'subtask',
    'bonus',
    'undo-subtask',
    'undo-bonus',
    'revoke-subtask',
    'revoke-bonus',
  ]),
  createdAt: timestamp,
  reversesEntryId: id.optional(),
});
export function mapLedgerEntry(id: string, data: unknown): XpLedgerEntry {
  return { id, ...ledgerEntry.parse(data) };
}

const feedPost = z.object({ instanceId: id, memberId: id, createdAt: timestamp });
export function mapFeedPost(id: string, data: unknown): FeedPost {
  return { id, ...feedPost.parse(data) };
}

const report = z.object({ uid: id, subtaskIds: ids, reason: label, createdAt: timestamp });
const dispute = z.object({
  instanceId: id.optional(),
  choreName: label,
  status: disputeStatus.catch('open'),
  subtaskIds: ids,
  completionIds: z.array(id).optional(),
  completerIds: ids,
  reports: z.array(report).default([]),
  verdict: z.enum(['done', 'partial', 'not_done']).optional(),
  revokedSubtaskIds: z.array(id).optional(),
  resolverUid: id.optional(),
  createdAt: timestamp.optional().default(''),
  resolvedAt: timestamp.optional(),
  expiresAt: timestamp.optional().default(''),
});
export function mapDispute(id: string, data: unknown): Dispute {
  const parsed = dispute.parse(data);
  return { id, ...parsed, instanceId: parsed.instanceId ?? id };
}

const weekMember = z.object({
  xp: z.int().default(0),
  // Reversals can land in a later week than the original credit.
  subtasks: z.int().default(0),
  assignedDue: count.default(0),
  missed: count.default(0),
});
const week = z.object({
  weekStart: id,
  weekEnd: label,
  topMember: weekMember
    .pick({ xp: true, subtasks: true })
    .extend({ memberId: id })
    .nullable()
    .default(null),
  wallOfShame: weekMember
    .pick({ missed: true, assignedDue: true })
    .extend({ memberId: id })
    .nullable()
    .default(null),
  members: z.record(id, weekMember).default({}),
});
export function mapWeekStandings(data: unknown): WeekStandings | null {
  if (data == null || (typeof data === 'object' && !('weekStart' in data))) return null;
  return week.parse(data);
}

const household = z.object({
  name: id,
  icon: id,
  color: id,
  timeZone: id.optional(),
  weeklyGoalXp: count.nullable().default(null),
  setupComplete: z.boolean().default(false),
});
export function mapHouseholdDoc(data: unknown) {
  return household.parse(data);
}
export function mapHousehold(
  id: string,
  data: ReturnType<typeof mapHouseholdDoc>,
  members: Member[],
  formerMembers: Member[],
  invite: Invite,
): Household {
  const { name, icon, color, timeZone, weeklyGoalXp } = data;
  return { id, name, icon, color, timeZone, weeklyGoalXp, members, formerMembers, invite };
}

/** The signed-in member before the household snapshot arrives (or when there is none). */
export function placeholderMember(
  uid: string,
  profile: { displayName: string; initials: string; color: string },
): Member {
  return {
    id: uid,
    name: profile.displayName,
    initials: profile.initials,
    color: profile.color,
    role: 'member',
  };
}

/**
 * Maps a callable failure to a translation key. The backend names every failure with an
 * HttpsError code; the few that share a code (e.g. failed-precondition) are told apart by
 * the message the callable sends, which is fixed in apps/firebase/functions/src/store.ts.
 */
export function callableErrorKey(code: string, message = ''): string {
  const name = code.replace(/^functions\//, '');
  switch (name) {
    case 'not-found':
      return /invite/i.test(message)
        ? 'housegains.auth.sync.inviteNotFound'
        : 'housegains.auth.sync.notFound';
    case 'failed-precondition':
      if (/expired/i.test(message)) return 'housegains.auth.sync.inviteExpired';
      if (/revoked/i.test(message)) return 'housegains.auth.sync.inviteRevoked';
      if (/use limit/i.test(message)) return 'housegains.auth.sync.inviteFull';
      if (/already belong/i.test(message)) return 'housegains.auth.sync.alreadyInHousehold';
      if (/already completed/i.test(message)) return 'housegains.auth.sync.alreadyCompleted';
      if (/deadline/i.test(message)) return 'housegains.auth.sync.deadlinePassed';
      if (/undo is available/i.test(message)) return 'housegains.auth.sync.undoExpired';
      if (/profile/i.test(message)) return 'housegains.auth.sync.profileMissing';
      // Moderation callables (contract A2): already reviewed, window closed, nothing to report.
      if (/already reviewed/i.test(message)) return 'housegains.auth.sync.alreadyReviewed';
      if (/72-hour/i.test(message)) return 'housegains.auth.sync.reviewWindowClosed';
      if (/disputed within 72 hours/i.test(message))
        return 'housegains.auth.sync.reviewWindowClosed';
      if (/nothing completed by another member/i.test(message))
        return 'housegains.auth.sync.nothingToReport';
      return 'housegains.auth.error.generic';
    case 'already-exists':
      if (/already reported/i.test(message)) return 'housegains.auth.sync.alreadyReported';
      return 'housegains.auth.sync.stepDone';
    case 'resource-exhausted':
      return 'housegains.auth.sync.householdFull';
    case 'permission-denied':
    case 'unauthenticated':
      // Moderation callables (contract A2): conflict of interest has its own copy.
      if (/another admin must review/i.test(message))
        return 'housegains.auth.sync.conflictOfInterest';
      return 'housegains.auth.sync.notAllowed';
    case 'unavailable':
    case 'deadline-exceeded':
      return 'housegains.auth.sync.offline';
    default:
      return 'housegains.auth.error.generic';
  }
}
