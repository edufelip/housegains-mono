import type { ThemeId } from '@/features/appearance';
import type { Chore, Household, Instance, Member } from '@/features/household';
import type { ReactNode } from 'react';

export type AppTab = 'today' | 'feed' | 'add' | 'ranks' | 'me';

export type JoinInvite = { code: string; delivery?: string };

export type HouseGainsScreen =
  | { name: 'theme-picker' }
  | { name: 'create-household' }
  | { name: 'catalog'; mode: 'setup' | 'manage'; choreListReturnTo?: 'today' | 'settings' }
  | { name: 'invite'; returnTo?: 'setup' | 'settings' | 'today' }
  | { name: 'assignments' }
  | { name: 'join'; invite?: JoinInvite }
  | { name: 'today' }
  | { name: 'feed' }
  | { name: 'ranks' }
  | { name: 'wallet' }
  | { name: 'streak' }
  | { name: 'settings' }
  | { name: 'reports' }
  | { name: 'household-edit' }
  | { name: 'delete-account' }
  | { name: 'chore-list'; returnTo: 'today' | 'settings' }
  | { name: 'chore-detail'; instanceId: string; notice?: 'updated' | 'unconfirmed' }
  | { name: 'celebration'; instanceId: string; completionId: string }
  | {
      name: 'builder';
      choreId?: string;
      templateId?: string;
      returnTo: 'catalog' | 'chore-list';
      choreListReturnTo?: 'today' | 'settings';
    }
  | {
      name: 'catalog-detail';
      choreId: string;
      returnTo: 'catalog' | 'chore-list';
      choreListReturnTo?: 'today' | 'settings';
    };

export interface DashboardProps {
  weeklyGoalXp?: number | null;
  syncError?: ReactNode;
  scoreState?: ReactNode;
  scoreUnavailable?: boolean;
  trades?: ReactNode;
  onInvite?(): void;
  onStarter?(): void;
  actionsUnavailable?: boolean;
  workState?: ReactNode;
  workUnavailable?: boolean;
  instancesUnavailable?: boolean;
  levelUnavailable?: boolean;
  themeId: ThemeId;
  household: Household;
  members: Member[];
  currentMember: Member;
  chores: Chore[];
  instances: Instance[];
  weeklyTotals: Record<string, number>;
  totalXp: number;
  streak: number;
  onOpenInstance(instanceId: string): void;
  onNavigate(tab: AppTab): void;
  /** The Ganhos wallet chip; only passed while gamification is visible, so nothing else changes. */
  ganhosChip?: ReactNode;
  /** The "rate the app" banner; renders nothing unless it is due. */
  ratingBanner?: ReactNode;
}
