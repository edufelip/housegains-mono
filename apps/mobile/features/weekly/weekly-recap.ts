import type { WeeklyMemberIdentity, WeeklyRecapSummary } from './types';
import type { WeekStandings } from '@/features/household/types';

function nonNegativeInteger(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/**
 * Builds a recap from the server-created closed-week snapshot. It deliberately does not read
 * `topMember`, `wallOfShame`, or live client totals: those fields are ranking/shaming surfaces and
 * could make a stale local view look like a confirmed week.
 */
export function summarizeWeeklyHousehold(
  week: WeekStandings,
  _members: readonly WeeklyMemberIdentity[] = [],
): WeeklyRecapSummary {
  const contributors = Object.entries(week.members)
    .map(([memberId, stats]) => ({
      memberId,
      subtasks: nonNegativeInteger(stats.subtasks),
      xp: Number.isFinite(stats.xp) ? stats.xp : 0,
    }))
    .filter((member) => member.subtasks > 0)
    .sort((left, right) => left.memberId.localeCompare(right.memberId));

  return {
    weekStart: week.weekStart,
    weekEnd: week.weekEnd,
    totalSubtasks: contributors.reduce((total, member) => total + member.subtasks, 0),
    totalXp: Object.values(week.members).reduce(
      (total, member) => total + (Number.isFinite(member.xp) ? member.xp : 0),
      0,
    ),
    contributors,
    sharedBadgeEligible: contributors.length >= 2,
  };
}
