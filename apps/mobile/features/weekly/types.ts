import type { Member, WeekStandings } from '@/features/household/types';
import type { SupportedLocale } from '@/localization/core';

/** The identity data the recap needs. User-authored member names stay literal. */
export type WeeklyMemberIdentity = Pick<Member, 'id' | 'name'>;

export type WeeklyRecapStatus = 'loading' | 'ready' | 'empty' | 'unavailable' | 'error';

export interface WeeklyContributor {
  memberId: string;
  /** Confirmed net completed subtasks in the closed week. */
  subtasks: number;
  /** Confirmed net XP in the closed week; never awarded by this feature. */
  xp: number;
}

export interface WeeklyRecapSummary {
  weekStart: string;
  weekEnd: string;
  totalSubtasks: number;
  totalXp: number;
  contributors: WeeklyContributor[];
  /** True when at least two members contributed in the same confirmed week. */
  sharedBadgeEligible: boolean;
}

export interface WeeklyHouseholdRecapProps {
  /** Latest confirmed closed-week snapshot. Pass null before the first close. */
  week: WeekStandings | null;
  members: readonly WeeklyMemberIdentity[];
  /** A stale/cache-only snapshot must never be rendered as a confirmed recap. */
  confirmed?: boolean;
  status?: WeeklyRecapStatus;
  locale?: SupportedLocale;
  /** This is intentionally local to the viewer; persistence belongs to the parent. */
  badgeOptedOut?: boolean;
  onBadgeOptOutChange?: (optedOut: boolean) => void;
  /** Opens the existing chore/assignment planning flow. */
  onAdjustPlan?: () => void;
  onRetry?: () => void;
  testID?: string;
}
