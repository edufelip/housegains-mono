import type { EventKind } from '../../firebase/functions/src/domain/gamification/types';

export type {
  EventKind,
  Track,
  Tier,
  CapPool,
  CapScope,
  CapWindow,
  CapRule,
  AwardOverride,
  AwardSpec,
  ClawbackRule,
  EarnRule,
  AchievementDef,
  MemberStreakRule,
  OrganizerStreakRule,
  QuestDef,
  CampaignDef,
  RuleSet,
} from '../../firebase/functions/src/domain/gamification/types';

export const EVENT_KINDS = [
  'ledger.subtask',
  'ledger.bonus',
  'ledger.undo-subtask',
  'ledger.undo-bonus',
  'ledger.revoke-subtask',
  'ledger.revoke-bonus',
  'feed.post',
  'instance.completed_on_time',
  'member.joined',
  'member.activated',
  'member.removed',
  'household.setup_finished',
  'chore.created',
  'chore.deleted',
  'household.week_closed',
] as const satisfies readonly EventKind[];
