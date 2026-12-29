import {
  displayedLevel,
  levelForXp,
  levelProgress,
  memberTitleKey,
  type MemberTitleKey,
} from '@/features/gamification/levels';
import { CATALOG, shortEffortMinutesForSubtask } from '@/features/household/catalog';
import type { Chore, Instance } from '@/features/household/types';

export type AssignableInstance = {
  id: string;
  assigneeIds: string[];
};

/**
 * A retired instance is a review record of a chore that was deleted or paused: it stays in
 * history (read-only) but is not work to do, so Today, dashboards and due lists leave it out.
 */
export function isRetiredInstance(instance: { retiredAt?: string }): boolean {
  return instance.retiredAt !== undefined;
}

export function filterInstancesForHouseholdDate<T extends { dueAt: string; retiredAt?: string }>(
  instances: readonly T[],
  date: Date,
  timeZone: string,
): T[] {
  const targetDate = householdDateKey(date, timeZone);
  return instances.filter((instance) => {
    if (isRetiredInstance(instance)) return false;
    const dueAt = new Date(instance.dueAt);
    return Number.isFinite(dueAt.getTime()) && householdDateKey(dueAt, timeZone) === targetDate;
  });
}

function householdDateKey(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    month: '2-digit',
    timeZone,
    year: 'numeric',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export type ScoreMember = {
  id: string;
  name: string;
};

export function dashboardAssigneeLabel(
  assigneeIds: readonly string[],
  currentMemberId: string,
  members: readonly ScoreMember[],
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (assigneeIds.length === 0) return t('housegains.screens.dashboard.unassigned');
  if (assigneeIds.length === 1 && assigneeIds[0] === currentMemberId) {
    return t('housegains.screens.dashboard.yours');
  }

  const names = assigneeIds.map(
    (id) =>
      members.find((member) => member.id === id)?.name ??
      t('housegains.screens.feed.memberUnavailable'),
  );
  if (names.length === 1) {
    return t('housegains.screens.dashboard.assignedTo', { member: names[0] });
  }
  return t('housegains.screens.dashboard.assignedToMultiple', { members: names.join(', ') });
}

export function deriveInstanceProgress(instance: {
  subtasks: readonly { id: string; xp: number }[];
  completions: readonly { subtaskId: string }[];
}) {
  const completedSubtaskIds = new Set(instance.completions.map(({ subtaskId }) => subtaskId));
  const completedCount = instance.subtasks.reduce(
    (count, subtask) => count + (completedSubtaskIds.has(subtask.id) ? 1 : 0),
    0,
  );
  const remainingXp = instance.subtasks.reduce(
    (xp, subtask) => xp + (completedSubtaskIds.has(subtask.id) ? 0 : subtask.xp),
    0,
  );

  return {
    completedCount,
    totalCount: instance.subtasks.length,
    completedSubtaskIds,
    remainingXp,
  };
}

export type DashboardInstance = AssignableInstance & {
  dueAt: string;
  retiredAt?: string;
  subtasks: readonly { id: string; xp: number }[];
  completions: readonly { subtaskId: string; memberId: string; xp: number }[];
  bonusAwards: Readonly<Record<string, number>>;
  bonusXp: number;
  status: 'open' | 'partial' | 'done';
};

export function deriveDashboardSummary<T extends DashboardInstance>(
  instances: readonly T[],
  members: readonly ScoreMember[],
  weeklyTotals: Readonly<Record<string, number>>,
  currentMemberId: string,
  now = new Date(),
) {
  const orderedInstances = orderTodayInstances(
    instances.filter((instance) => !isRetiredInstance(instance)),
    currentMemberId,
  );
  const score = deriveScoreSnapshot(members, weeklyTotals, currentMemberId);
  let completedSubtasks = 0;
  let totalSubtasks = 0;
  let remainingXp = 0;
  let pointsToday = 0;

  for (const instance of orderedInstances) {
    const progress = deriveInstanceProgress(instance);
    completedSubtasks += progress.completedCount;
    totalSubtasks += progress.totalCount;
    remainingXp += progress.remainingXp;
    if (
      progress.completedCount < progress.totalCount &&
      instance.status !== 'done' &&
      Date.parse(instance.dueAt) > now.getTime()
    ) {
      remainingXp += instance.bonusXp;
    }
    pointsToday += instance.completions.reduce(
      (points, completion) =>
        points + (completion.memberId === currentMemberId ? completion.xp : 0),
      0,
    );
    pointsToday += instance.bonusAwards[currentMemberId] ?? 0;
  }

  return {
    orderedInstances,
    completedSubtasks,
    totalSubtasks,
    remainingXp,
    pointsToday,
    weeklyPoints: score.points,
    rank: score.rank,
    leader: score.leader,
    pointsToOvertake: score.pointsToOvertake,
  };
}

export function deriveScoreSnapshot(
  members: readonly ScoreMember[],
  totals: Readonly<Record<string, number>>,
  currentMemberId: string,
): {
  points: number;
  rank: number;
  leader: (ScoreMember & { points: number }) | null;
  pointsToOvertake: number;
} {
  const points = totals[currentMemberId] ?? 0;
  const rank = members.filter((member) => (totals[member.id] ?? 0) > points).length + 1;
  const leader =
    [...members]
      .filter((member) => member.id !== currentMemberId)
      .sort((left, right) => (totals[right.id] ?? 0) - (totals[left.id] ?? 0))[0] ?? null;
  const leaderWithPoints = leader ? { ...leader, points: totals[leader.id] ?? 0 } : null;

  return {
    points,
    rank,
    leader: leaderWithPoints,
    pointsToOvertake: leaderWithPoints ? Math.max(0, leaderWithPoints.points - points + 1) : 0,
  };
}

export function deriveTotalXp(
  entries: readonly { memberId: string; amount: number }[],
  memberId: string,
): number {
  return Math.max(
    0,
    entries.reduce((total, entry) => total + (entry.memberId === memberId ? entry.amount : 0), 0),
  );
}

export function totalXpForMember(
  member: { xp?: number },
  entries: readonly { memberId: string; amount: number }[],
  memberId: string,
): number {
  return typeof member.xp === 'number' ? Math.max(0, member.xp) : deriveTotalXp(entries, memberId);
}

/**
 * Displayed member level and title (contract C6): max(levelFloor ?? floor(xp/100)+1, levelForXp(xpPeak ?? xp)).
 * Applies whether or not gamification is visible. A document without `levelFloor` keeps its
 * old-curve level so nobody drops before the backfill has run.
 */
export function deriveProgression(
  totalXp: number,
  member: { xpPeak?: number; levelFloor?: number } = {},
): {
  level: number;
  titleKey: MemberTitleKey;
  xpIntoLevel: number;
} {
  const earnedXp = Math.max(0, Math.floor(totalXp));
  const level = displayedLevel({
    xp: earnedXp,
    xpPeak: member.xpPeak,
    levelFloor: member.levelFloor,
  });
  const peak = typeof member.xpPeak === 'number' ? member.xpPeak : earnedXp;
  const onCurve = level <= levelForXp(peak);
  return {
    level,
    titleKey: memberTitleKey(level),
    // A level carried over from the old curve (floor(xp/100)+1) progresses in hundreds.
    xpIntoLevel: onCurve ? levelProgress(level, peak).xpIntoLevel : earnedXp % 100,
  };
}

export function makeChoreCopy(source: Chore, id: string): Chore {
  return {
    ...source,
    catalogId: source.catalogId ?? source.id,
    id,
    assigneeIds: [],
    isActive: true,
    subtasks: source.subtasks.map((subtask, index) => ({
      ...subtask,
      catalogSubtaskId: subtask.catalogSubtaskId ?? subtask.id,
      id: `${id}-step-${index + 1}`,
      position: index,
    })),
  };
}

/**
 * Groups a member's chores first, other assigned work second, and open work last.
 * Filtering preserves the provider's order inside each group.
 */
export function orderTodayInstances<T extends AssignableInstance>(
  instances: readonly T[],
  memberId: string,
): T[] {
  const yours: T[] = [];
  const shared: T[] = [];
  const unassigned: T[] = [];

  for (const instance of instances) {
    if (instance.assigneeIds.length === 0) {
      unassigned.push(instance);
    } else if (instance.assigneeIds.length === 1 && instance.assigneeIds[0] === memberId) {
      yours.push(instance);
    } else {
      shared.push(instance);
    }
  }

  return [...yours, ...shared, ...unassigned];
}

/** Keep earned history displayable after its definition is renamed or removed. */
export function resolveInstanceChore(
  instance: Instance,
  definitions: readonly Chore[],
): Chore | undefined {
  const current = definitions.find((chore) => chore.id === instance.choreId);
  if (!current && !instance.choreSnapshot) return undefined;
  return {
    id: instance.choreId,
    name: '',
    icon: '',
    category: '',
    recurrence: 'daily',
    dueTime: '00:00',
    isActive: false,
    ...current,
    ...instance.choreSnapshot,
    subtasks: instance.subtasks,
    bonusXp: instance.bonusXp,
    assigneeIds: instance.assigneeIds,
  };
}

export function choreDisplayName(chore: Chore, t: (key: string) => string): string {
  // Older copies can have catalog step IDs without the chore-level catalog ID.
  const template =
    CATALOG.find((candidate) => candidate.id === (chore.catalogId ?? chore.id)) ??
    (chore.catalogId === undefined
      ? CATALOG.find(
          (candidate) =>
            candidate.name === chore.name &&
            candidate.subtasks.every((original) =>
              chore.subtasks.some((step) => (step.catalogSubtaskId ?? step.id) === original.id),
            ),
        )
      : undefined);
  return template && template.name === chore.name
    ? t(`housegains.catalog.${template.id}.name`)
    : chore.name;
}

export function subtaskDisplayName(
  subtask: { id: string; name: string; catalogSubtaskId?: string },
  t: (key: string) => string,
): string {
  const original = CATALOG.flatMap((chore) => chore.subtasks).find(
    (candidate) => candidate.id === (subtask.catalogSubtaskId ?? subtask.id),
  );
  return original && original.name === subtask.name
    ? t(`housegains.catalog.subtask.${original.id}`)
    : subtask.name;
}

/** The visual scorecard tracks weekly XP; daily set completion is a separate metric. */
export function deriveWeeklyGoal(points: number, target: number | null = 400) {
  if (target === null || !Number.isFinite(target) || target <= 0)
    return { goal: null, ratio: 0, percent: null };
  const ratio = Math.max(0, Math.min(1, points / target));
  return { goal: target, ratio, percent: Math.round(ratio * 100) };
}

/** Input is already scoped to the household day. Never reorder the full dashboard. */
export function nextTodayStep(instances: readonly Instance[], memberId: string, now = new Date()) {
  const nowMs = now.getTime();
  const candidates = instances.filter(
    (i) =>
      !isRetiredInstance(i) &&
      i.status !== 'done' &&
      (!i.assigneeIds.length || i.assigneeIds.includes(memberId)) &&
      Number.isFinite(Date.parse(i.dueAt)) &&
      Date.parse(i.dueAt) > nowMs,
  );
  candidates.sort(
    (a, b) =>
      Number(!a.assigneeIds.length) - Number(!b.assigneeIds.length) ||
      Date.parse(a.dueAt) - Date.parse(b.dueAt) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  for (const instance of candidates) {
    const step = instance.subtasks.find(
      (s) => !instance.completions.some((c) => c.subtaskId === s.id),
    );
    if (step) return { instance, step };
  }
}

/**
 * A quiet completion acknowledgement is only safe when every visible occurrence has a
 * completed receipt for every defined step. The provider marks action data unavailable while
 * the occurrence snapshot is unconfirmed; callers should keep that state out of this helper.
 */
export function isTodayComplete(instances: readonly Instance[]): boolean {
  const activeInstances = instances.filter((instance) => !isRetiredInstance(instance));
  return (
    activeInstances.length > 0 &&
    activeInstances.every(
      (instance) =>
        instance.status === 'done' &&
        instance.subtasks.length > 0 &&
        instance.subtasks.every((step) =>
          instance.completions.some((completion) => completion.subtaskId === step.id),
        ),
    )
  );
}

export type TwoMinuteHelpStep = {
  instance: Instance;
  step: Instance['subtasks'][number];
  effortMinutes: number;
};

/**
 * Finds small assist opportunities without changing assignment state. Work solely assigned to
 * somebody else is not offered; unassigned work and shared work that includes this member remain
 * open for an assist. Partial instances still qualify when an individual step is open.
 */
export function twoMinuteHelpSteps(
  instances: readonly Instance[],
  memberId: string,
  now = new Date(),
): TwoMinuteHelpStep[] {
  const nowMs = now.getTime();
  const candidates: (TwoMinuteHelpStep & { position: number })[] = [];

  for (const instance of instances) {
    if (
      isRetiredInstance(instance) ||
      instance.status === 'done' ||
      (instance.assigneeIds.length === 1 && instance.assigneeIds[0] === memberId) ||
      (instance.assigneeIds.length > 0 && !instance.assigneeIds.includes(memberId)) ||
      !Number.isFinite(Date.parse(instance.dueAt)) ||
      Date.parse(instance.dueAt) <= nowMs
    ) {
      continue;
    }

    instance.subtasks.forEach((step, position) => {
      if (instance.completions.some((completion) => completion.subtaskId === step.id)) return;
      const effortMinutes = shortEffortMinutesForSubtask(step);
      if (effortMinutes === undefined || effortMinutes > 2) return;
      candidates.push({ instance, step, effortMinutes, position });
    });
  }

  candidates.sort(
    (left, right) =>
      Date.parse(left.instance.dueAt) - Date.parse(right.instance.dueAt) ||
      (left.instance.id < right.instance.id ? -1 : left.instance.id > right.instance.id ? 1 : 0) ||
      left.position - right.position,
  );

  return candidates;
}

export function twoMinuteHelpStep(
  instances: readonly Instance[],
  memberId: string,
  now = new Date(),
): TwoMinuteHelpStep | undefined {
  return twoMinuteHelpSteps(instances, memberId, now)[0];
}
