import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button, Card, Label, Screen, StatePanel } from '@/components/housegains/ui';
import { ArcadeDashboard, SoftDashboard, StickerDashboard } from '@/components/housegains/variants';
import { useAppearance } from '@/features/appearance';
import {
  CelebrationHost,
  GanhosChip,
  OrganizerCard,
  WalletScreen,
  WeeklyStreakScreen,
  useGamification,
} from '@/features/gamification';
import { CATALOG, useHousehold } from '@/features/household';
import { ReminderOffer } from '@/features/notifications/reminder-offer';
import ThemePickerScreen from '@/features/onboarding/theme-picker-screen';
import { RatingBanner } from '@/features/rating';
import { useHouseGainsTranslation } from '@/localization/housegains';
import { DeleteAccountScreen } from './account-screens';
import { CatalogScreen } from './catalog-screen';
import {
  BuilderScreen,
  CatalogDetailScreen,
  CelebrationScreen,
  ChoreDetailScreen,
  ChoreListScreen,
} from './chore-screen-components';
import { CreateHouseholdScreen } from './create-household-screen';
import {
  AssignChoresScreen,
  InviteHousematesScreen,
  JoinHouseholdScreen,
} from './household-flow-screens';
import {
  HouseholdFeedScreen,
  HouseholdRanksScreen,
  HouseGainsSettingsScreen,
} from './main-tab-screens';
import { AdminReportsScreen } from './moderation-screens';
import { RouteFrame } from './route-frame';
import {
  resolveInstanceChore,
  totalXpForMember,
  filterInstancesForHouseholdDate,
  makeChoreCopy,
} from './screen-model';
import { TodayTrades } from './today-trades';
import { WeeklySummary } from './weekly-summary';
import type { AppTab, HouseGainsScreen, JoinInvite } from './screen-types';
import type { Member } from '@/features/household/types';

function makeLocalId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function LoadingScreen({ onBack }: { onBack?: () => void }) {
  const { tokens } = useAppearance();
  const { t } = useHouseGainsTranslation();
  return (
    <Screen scrollable={false} testID="housegains.loading">
      <View style={{ alignItems: 'center', flex: 1, gap: 12, justifyContent: 'center' }}>
        <ActivityIndicator color={tokens.primary} size="large" />
        <Label>{t('housegains.screens.common.loading')}</Label>
        {onBack ? (
          <Button
            testID="housegains.celebration.pendingBack"
            onPress={onBack}
            title={t('housegains.screens.celebration.backToToday')}
            variant="outline"
          />
        ) : null}
      </View>
    </Screen>
  );
}

function OfflineRetryScreen({ onRetry }: { onRetry(): Promise<void> }) {
  const { t } = useHouseGainsTranslation();
  const [busy, setBusy] = useState(false);
  const retry = async () => {
    setBusy(true);
    try {
      await onRetry();
    } catch {
      // The retry screen remains available after a storage failure.
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen
      contentContainerStyle={{ flexGrow: 1, gap: 14, justifyContent: 'center', padding: 24 }}
      testID="housegains.storageError"
    >
      <Card change={busy} style={{ gap: 12 }}>
        <Label variant="heading">{t('housegains.screens.common.loadErrorTitle')}</Label>
        <Label>{t('housegains.screens.common.loadErrorBody')}</Label>
        <Button
          disabled={busy}
          onPress={() => void retry()}
          title={t('housegains.screens.common.retry')}
          variant="outline"
        />
      </Card>
    </Screen>
  );
}

/** The app entry: screens plus the one-time reminder offer. */
export function HouseGainsApp() {
  const [offerRequested, setOfferRequested] = useState(false);
  const handleOfferDone = useCallback(() => setOfferRequested(false), []);
  return (
    <>
      <HouseGainsScreens onHouseholdReady={() => setOfferRequested(true)} />
      <CelebrationHost />
      <ReminderOffer onHandled={handleOfferDone} requested={offerRequested} />
    </>
  );
}

/** The app entry uses providers from the Expo Router root and reads invite paths from route params. */
function HouseGainsScreens({ onHouseholdReady }: { onHouseholdReady(): void }) {
  const model = useScreenModel(onHouseholdReady);
  return <RouteFrame route={model.screen?.name ?? null}>{renderScreen(model)}</RouteFrame>;
}

function useScreenModel(onHouseholdReady: () => void) {
  const routeParams = useLocalSearchParams<{
    code?: string | string[];
    inviteDelivery?: string | string[];
  }>();
  const routeCodeValue = Array.isArray(routeParams.code) ? routeParams.code[0] : routeParams.code;
  const routeInviteCode =
    typeof routeCodeValue === 'string' ? routeCodeValue.toUpperCase() : undefined;
  const routeInviteDelivery = Array.isArray(routeParams.inviteDelivery)
    ? routeParams.inviteDelivery.at(-1)
    : routeParams.inviteDelivery;
  const appearance = useAppearance();
  const householdData = useHousehold();
  const gamification = useGamification();
  const { t } = useHouseGainsTranslation();
  const data = useMemo(() => {
    // Translate generated local placeholders while keeping real names and storage intact.
    const displayMember = (member: Member): Member => {
      if (member.name === 'You' && member.initials === 'YO') {
        const name = t('housegains.preview.you');
        return { ...member, name, initials: name.slice(0, 2).toUpperCase() };
      }
      const number = /^Member (\d+)$/.exec(member.name)?.[1];
      return number && member.initials === `M${number}`
        ? { ...member, name: `${t('housegains.screens.common.role.member')} ${number}` }
        : member;
    };
    return {
      ...householdData,
      currentMember: displayMember(householdData.currentMember),
      household: householdData.household
        ? {
            ...householdData.household,
            members: householdData.household.members.map(displayMember),
          }
        : null,
    };
  }, [householdData, t]);
  const [screen, setScreen] = useState<HouseGainsScreen | null>(null);
  const [actionError, setActionError] = useState(false);
  const blockingError = Boolean(data.error && !data.household);
  const initialized = useRef(false);
  const openedInvite = useRef<JoinInvite | null>(null);

  // A snapshot can expose Undo before the callable returns. Leaving detail or
  // undoing a step invalidates any outstanding finish navigation from that view.
  const completionGeneration = useRef(0);
  const detail =
    screen?.name === 'chore-detail'
      ? data.instances.find(({ id }) => id === screen.instanceId)
      : undefined;
  // A housemate can also undo remotely while our finish response is in flight.
  // Only invalidate a previously observed finish, since a callable can arrive
  // before the first snapshot that contains its receipt.
  const observedFinish =
    detail?.status === 'done'
      ? JSON.stringify([detail.id, detail.completions.map(({ id }) => id).sort()])
      : null;
  useLayoutEffect(() => {
    if (!observedFinish) return;
    return () => {
      completionGeneration.current += 1;
    };
  }, [observedFinish]);
  const go = useCallback((next: HouseGainsScreen) => {
    completionGeneration.current += 1;
    setActionError(false);
    setScreen(next);
  }, []);

  const receipt = screen?.name === 'celebration' ? screen : null;
  const receiptInstance = receipt
    ? data.instances.find(({ id }) => id === receipt.instanceId)
    : undefined;
  const receiptReady =
    receiptInstance?.status === 'done' &&
    receiptInstance.completions.some(({ id }) => id === receipt?.completionId);
  const displayedReceipt = useRef<typeof receipt>(null);
  const { consumeCompletionBadges } = gamification;
  useLayoutEffect(() => {
    if (!receipt || receiptReady) {
      displayedReceipt.current = receipt;
      return;
    }
    const returnToDetail = (notice: 'updated' | 'unconfirmed') => {
      consumeCompletionBadges(receipt.instanceId);
      go({ name: 'chore-detail', instanceId: receipt.instanceId, notice });
    };
    // A receipt already seen and then withdrawn is a reversal, not listener lag.
    if (displayedReceipt.current === receipt) {
      returnToDetail('updated');
      return;
    }
    const timer = setTimeout(() => returnToDetail('unconfirmed'), 10_000);
    return () => clearTimeout(timer);
  }, [receipt, receiptReady, consumeCompletionBadges, go]);

  const openRouteInvite = useCallback(() => {
    if (!routeInviteCode) return false;
    const previous = openedInvite.current;
    if (previous?.code === routeInviteCode && previous.delivery === routeInviteDelivery) {
      return false;
    }
    const invite = { code: routeInviteCode, delivery: routeInviteDelivery };
    openedInvite.current = invite;
    initialized.current = true;
    go({ name: 'join', invite });
    return true;
  }, [go, routeInviteCode, routeInviteDelivery]);

  const perform = async <T,>(operation: () => Promise<T>): Promise<T> => {
    setActionError(false);
    try {
      return await operation();
    } catch (error) {
      setActionError(true);
      throw error;
    }
  };

  useEffect(() => {
    if (!appearance.hydrated || !data.hydrated || blockingError) return;
    if (!appearance.selected) {
      setScreen({ name: 'theme-picker' });
      return;
    }
    if (openRouteInvite() || initialized.current) return;
    initialized.current = true;
    if (!data.household) setScreen({ name: 'create-household' });
    else if (!data.setupComplete && data.currentMember.role === 'creator') {
      setScreen({ name: 'catalog', mode: 'setup' });
    } else setScreen({ name: 'today' });
  }, [
    appearance.hydrated,
    appearance.selected,
    blockingError,
    data.currentMember.role,
    data.hydrated,
    data.household,
    data.setupComplete,
    openRouteInvite,
  ]);

  const afterThemeContinue = () => {
    setScreen((current) => {
      // The hydration effect can open an invite as soon as the theme is saved.
      if (current?.name !== 'theme-picker') return current;
      if (!data.household) return { name: 'create-household' };
      if (!data.setupComplete && data.currentMember.role === 'creator') {
        return { name: 'catalog', mode: 'setup' };
      }
      return { name: 'today' };
    });
  };

  const navigateTab = (tab: AppTab) => {
    switch (tab) {
      case 'today':
        go({ name: 'today' });
        break;
      case 'feed':
        go({ name: 'feed' });
        break;
      case 'add':
        go({ name: 'chore-list', returnTo: 'today' });
        break;
      case 'ranks':
        go({ name: 'ranks' });
        break;
      case 'me':
        go({ name: 'settings' });
        break;
    }
  };

  const returnToMain = (destination: 'today' | 'settings') =>
    destination === 'settings' ? { name: 'settings' as const } : { name: 'today' as const };

  return {
    screen,
    appearance,
    data,
    gamification,
    go,
    t,
    blockingError,
    perform,
    onHouseholdReady,
    afterThemeContinue,
    navigateTab,
    returnToMain,
    actionError,
    setActionError,
    completionGeneration,
    receiptInstance,
    receiptReady,
  };
}

function renderScreen({
  screen,
  appearance,
  data,
  gamification,
  go,
  t,
  blockingError,
  perform,
  onHouseholdReady,
  afterThemeContinue,
  navigateTab,
  returnToMain,
  actionError,
  setActionError,
  completionGeneration,
  receiptInstance,
  receiptReady,
}: ReturnType<typeof useScreenModel>) {
  if (blockingError) return <OfflineRetryScreen onRetry={data.retryHydration} />;
  if (!appearance.hydrated || !data.hydrated || !screen) return <LoadingScreen />;

  type Slice = keyof NonNullable<typeof data.sliceStatus>;
  const status = (slice: Slice) => data.sliceStatus?.[slice];
  const failed = (slice: Slice) => status(slice) === 'error' || status(slice) === 'stale';
  const unavailable = (slice: Slice) => status(slice) === 'loading' || status(slice) === 'error';
  const loadingState = (...slices: Slice[]) =>
    slices.some((slice) => status(slice) === 'loading') &&
    !slices.some((slice) => status(slice) === 'error') ? (
      <StatePanel kind="loading" title={t('housegains.screens.common.loading')} />
    ) : undefined;
  const syncError = (...slices: Slice[]) =>
    data.profileFailed ||
    (['householdDoc', 'members', ...slices] satisfies Slice[]).some(failed) ? (
      <StatePanel
        kind="error"
        title={t('housegains.screens.common.loadErrorTitle')}
        description={t('housegains.screens.common.loadErrorBody')}
        actionTitle={t('housegains.screens.common.retry')}
        onAction={() => void data.retryHydration()}
      />
    ) : undefined;

  const choreReadGate =
    screen.name === 'catalog' ||
    screen.name === 'catalog-detail' ||
    screen.name === 'assignments' ||
    screen.name === 'chore-list';
  if (choreReadGate) {
    if (!data.household) return <FallbackScreen onBack={() => go({ name: 'create-household' })} />;
    if (failed('chores')) return <OfflineRetryScreen onRetry={data.retryHydration} />;
    if (status('chores') === 'loading') return <LoadingScreen />;
  }

  if (screen.name === 'theme-picker') return <ThemePickerScreen onContinue={afterThemeContinue} />;

  if (screen.name === 'create-household') {
    return (
      <CreateHouseholdScreen
        existingHousehold={data.household}
        hasError={actionError}
        onCancel={() => go({ name: 'theme-picker' })}
        onContinue={() => go({ name: 'catalog', mode: 'setup' })}
        onCreate={(name, icon, color) =>
          perform(async () => {
            await data.createHousehold(name, icon, color);
            onHouseholdReady();
            go({ name: 'catalog', mode: 'setup' });
          })
        }
        onDeleteAccount={() => go({ name: 'delete-account' })}
        onJoin={() => go({ name: 'join' })}
      />
    );
  }

  if (screen.name === 'catalog') {
    return (
      <CatalogScreen
        hasError={actionError}
        mode={screen.mode}
        onBack={() =>
          screen.mode === 'setup'
            ? go({ name: 'create-household' })
            : go(returnToMain(screen.choreListReturnTo ?? 'today'))
        }
        onBuildCustom={() =>
          go({
            name: 'builder',
            returnTo: screen.mode === 'setup' ? 'catalog' : 'chore-list',
            choreListReturnTo: screen.choreListReturnTo,
          })
        }
        onNext={() =>
          screen.mode === 'setup'
            ? go({ name: 'invite' })
            : go({ name: 'chore-list', returnTo: screen.choreListReturnTo ?? 'today' })
        }
        onOpenChore={(choreId) =>
          go({
            name: 'catalog-detail',
            choreId,
            returnTo: screen.mode === 'setup' ? 'catalog' : 'chore-list',
            choreListReturnTo: screen.choreListReturnTo,
          })
        }
        onToggle={(catalogChore, selected) =>
          perform(async () => {
            if (selected) {
              const saved = data.chores.find(
                (chore) => chore.id === catalogChore.id || chore.catalogId === catalogChore.id,
              );
              if (saved) await data.deleteChore(saved.id);
              return;
            }
            const copy =
              screen.mode === 'setup'
                ? { ...catalogChore, assigneeIds: [] }
                : makeChoreCopy(catalogChore, makeLocalId('chore'));
            await data.saveChore(copy);
          })
        }
        selectedChores={data.chores}
      />
    );
  }

  if (screen.name === 'invite') {
    if (!data.household)
      return (
        <CreateHouseholdScreen
          existingHousehold={null}
          onCreate={data.createHousehold}
          onJoin={() => go({ name: 'join' })}
          hasError={actionError}
        />
      );
    return (
      <InviteHousematesScreen
        household={data.household}
        currentMember={data.currentMember}
        hasError={actionError}
        onBack={() =>
          go(
            screen.returnTo && screen.returnTo !== 'setup'
              ? returnToMain(screen.returnTo)
              : { name: 'catalog', mode: 'setup' },
          )
        }
        inviteState={
          failed('invite') ? 'error' : status('invite') === 'loading' ? 'loading' : undefined
        }
        onRetryInvite={data.retryHydration}
        onRegenerate={() => perform(() => data.regenerateInvite())}
        onSkip={() =>
          go(
            screen.returnTo && screen.returnTo !== 'setup'
              ? returnToMain(screen.returnTo)
              : { name: 'assignments' },
          )
        }
        returnTo={screen.returnTo ?? 'setup'}
      />
    );
  }

  if (screen.name === 'assignments') {
    if (!data.household)
      return (
        <CreateHouseholdScreen
          existingHousehold={null}
          onCreate={data.createHousehold}
          onJoin={() => go({ name: 'join' })}
          hasError={actionError}
        />
      );
    return (
      <AssignChoresScreen
        household={data.household}
        chores={data.chores}
        members={data.household.members}
        currentMember={data.currentMember}
        hasError={actionError}
        onBack={() => go({ name: 'invite' })}
        onFinish={() =>
          perform(async () => {
            await data.finishSetup();
            go({ name: 'today' });
          })
        }
        onSetAssignments={(choreId, memberIds) =>
          perform(() => data.setAssignments(choreId, memberIds))
        }
      />
    );
  }

  if (screen.name === 'join') {
    return (
      <JoinHouseholdScreen
        initialCode={screen.invite?.code}
        inviteDelivery={screen.invite?.delivery}
        household={data.household}
        choreCount={data.chores.length}
        onBack={() => {
          if (data.household) {
            if (data.setupComplete) go({ name: 'today' });
            else go({ name: 'catalog', mode: 'setup' });
          } else go({ name: 'create-household' });
        }}
        onJoin={(code) =>
          perform(async () => {
            await data.joinHousehold(code);
            onHouseholdReady();
            go({ name: 'today' });
          })
        }
      />
    );
  }

  if (screen.name === 'today') {
    if (!data.household)
      return (
        <CreateHouseholdScreen
          existingHousehold={null}
          onCreate={data.createHousehold}
          onJoin={() => go({ name: 'join' })}
          hasError={actionError}
        />
      );
    const timeZone = data.household.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    const instancesUnavailable = unavailable('instances');
    const todayInstances = filterInstancesForHouseholdDate(data.instances, new Date(), timeZone);
    const totalXp = totalXpForMember(data.currentMember, data.xpLedger, data.currentMember.id);
    const props = {
      syncError: syncError('ledger', 'instances', 'chores'),
      scoreState: loadingState('ledger'),
      scoreUnavailable: unavailable('ledger'),
      workState: loadingState('instances', 'chores'),
      workUnavailable: instancesUnavailable || unavailable('chores'),
      instancesUnavailable,
      levelUnavailable: data.currentMember.xp == null && unavailable('ledger'),
      themeId: appearance.themeId,
      household: data.household,
      members: data.household.members,
      currentMember: data.currentMember,
      chores: data.chores,
      instances: todayInstances,
      actionsUnavailable: Boolean(
        status('members') || status('householdDoc') || data.error || data.instancesUnconfirmed,
      ),
      trades:
        data.household.members.length > 1 && todayInstances.some((i) => i.status === 'open') ? (
          <TodayTrades
            key={JSON.stringify([data.household.id, data.currentMember.id])}
            instances={todayInstances}
            chores={data.chores}
            currentMember={data.currentMember}
            household={data.household}
          />
        ) : undefined,
      onInvite: () => go({ name: 'invite', returnTo: 'today' }),
      onStarter: () =>
        go({
          name: 'builder',
          templateId: 'catalog-kitchen-blitz',
          returnTo: 'chore-list',
          choreListReturnTo: 'today',
        }),
      weeklyTotals: data.weeklyTotals,
      weeklyGoalXp: data.household.weeklyGoalXp ?? null,
      totalXp,
      streak: data.streak,
      onOpenInstance: (instanceId: string) => go({ name: 'chore-detail', instanceId }),
      onNavigate: navigateTab,
      ganhosChip: gamification.visible ? (
        <GanhosChip
          balance={gamification.wallet?.balance ?? 0}
          onPress={() => go({ name: 'wallet' })}
        />
      ) : undefined,
      ratingBanner: <RatingBanner />,
    };
    const Dashboard =
      appearance.themeId === 'arcade'
        ? ArcadeDashboard
        : appearance.themeId === 'sticker'
          ? StickerDashboard
          : SoftDashboard;
    return (
      <Screen scrollable={false} testID="housegains.tab.today">
        <Dashboard {...props} />
      </Screen>
    );
  }

  if (screen.name === 'feed') {
    if (!data.household)
      return (
        <CreateHouseholdScreen
          existingHousehold={null}
          onCreate={data.createHousehold}
          onJoin={() => go({ name: 'join' })}
          hasError={actionError}
        />
      );
    return (
      <HouseholdFeedScreen
        household={data.household}
        members={[...data.household.members, ...(data.household.formerMembers ?? [])]}
        chores={data.chores}
        instances={data.instances}
        feed={data.feed}
        syncError={syncError(
          'feed',
          ...(data.feed.length > 0 ? (['chores', 'instances'] as const) : []),
        )}
        feedState={loadingState('feed')}
        feedUnavailable={unavailable('feed')}
        detailState={data.feed.length > 0 ? loadingState('chores', 'instances') : undefined}
        onNavigate={navigateTab}
      />
    );
  }

  if (screen.name === 'ranks') {
    if (!data.household)
      return (
        <CreateHouseholdScreen
          existingHousehold={null}
          onCreate={data.createHousehold}
          onJoin={() => go({ name: 'join' })}
          hasError={actionError}
        />
      );
    return (
      <HouseholdRanksScreen
        household={data.household}
        members={data.household.members}
        weeklyTotals={data.weeklyTotals}
        currentMember={data.currentMember}
        weeklySummary={
          data.lastWeek &&
          !status('lastWeek') &&
          !data.lastWeekUnconfirmed &&
          !status('members') &&
          !data.profileFailed ? (
            <WeeklySummary
              key={JSON.stringify([data.household.id, data.currentMember.id])}
              household={data.household}
              uid={data.currentMember.id}
              week={data.lastWeek}
              onAdjustPlan={() => go({ name: 'chore-list', returnTo: 'today' })}
            />
          ) : undefined
        }
        lastWeek={data.lastWeek}
        syncError={syncError('ledger', 'lastWeek')}
        lastWeekState={loadingState('lastWeek')}
        lastWeekUnavailable={unavailable('lastWeek')}
        scoreState={loadingState('ledger')}
        scoreUnavailable={unavailable('ledger')}
        organizerCard={
          gamification.visible ? (
            <OrganizerCard
              creatorName={
                data.household.members.find((member) => member.role === 'creator')?.name ?? ''
              }
              onRetry={gamification.retry}
              organizer={gamification.organizer}
              status={gamification.organizerStatus}
            />
          ) : undefined
        }
        onNavigate={navigateTab}
      />
    );
  }

  if (screen.name === 'wallet') {
    if (!gamification.visible) return <FallbackScreen onBack={() => go({ name: 'today' })} />;
    return (
      <WalletScreen
        ledger={gamification.ledger}
        lastSeenBalance={gamification.lastSeenBalance}
        member={data.currentMember}
        onBack={() => go({ name: 'today' })}
        onBalanceSeen={gamification.markBalanceSeen}
        onOpenStreak={() => go({ name: 'streak' })}
        onRetry={gamification.retry}
        status={gamification.walletStatus}
        totalXp={totalXpForMember(data.currentMember, data.xpLedger, data.currentMember.id)}
        wallet={gamification.wallet}
      />
    );
  }

  if (screen.name === 'streak') {
    if (!gamification.visible) return <FallbackScreen onBack={() => go({ name: 'today' })} />;
    return (
      <WeeklyStreakScreen
        onBack={() => go({ name: 'wallet' })}
        onSaveAwayWeeks={gamification.setAwayWeeks}
        timeZone={data.household?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone}
        wallet={gamification.wallet}
      />
    );
  }

  if (screen.name === 'reports') {
    if (!data.household)
      return (
        <CreateHouseholdScreen
          existingHousehold={null}
          onCreate={data.createHousehold}
          onJoin={() => go({ name: 'join' })}
          hasError={actionError}
        />
      );
    return (
      <AdminReportsScreen
        currentMember={data.currentMember}
        disputes={data.disputes}
        members={[...data.household.members, ...(data.household.formerMembers ?? [])]}
        instances={data.instances}
        hasError={data.sliceStatus ? failed('disputes') : data.error !== null}
        onBack={() => go({ name: 'settings' })}
        onResolve={(disputeId, verdict, subtaskIds) =>
          data.resolveDispute(disputeId, verdict, subtaskIds)
        }
        onRetry={() => void data.retryHydration()}
        rosterMembers={data.household.members}
      />
    );
  }

  if (screen.name === 'settings') {
    if (!data.household)
      return (
        <CreateHouseholdScreen
          existingHousehold={null}
          onCreate={data.createHousehold}
          onJoin={() => go({ name: 'join' })}
          hasError={actionError}
        />
      );
    return (
      <HouseGainsSettingsScreen
        household={data.household}
        currentMember={data.currentMember}
        syncError={syncError()}
        previewLedger={!data.ledgerUnconfirmed && !status('ledger') ? data.xpLedger : undefined}
        openDisputeCount={data.disputes?.length ?? 0}
        hasError={actionError}
        onError={setActionError}
        onNavigate={navigateTab}
        onOpenChores={() => go({ name: 'chore-list', returnTo: 'settings' })}
        onOpenReports={() => go({ name: 'reports' })}
        onOpenInvite={() => go({ name: 'invite', returnTo: 'settings' })}
        onEditHousehold={() => go({ name: 'household-edit' })}
        onSelectTheme={(themeId) => appearance.selectTheme(themeId)}
        onDeleteAccount={() => go({ name: 'delete-account' })}
        onSetMemberRole={(memberId, role) => data.setMemberRole(memberId, role)}
        onLeftHousehold={() => go({ name: 'create-household' })}
      />
    );
  }

  if (screen.name === 'delete-account') {
    return (
      <DeleteAccountScreen
        household={data.household}
        currentMember={data.currentMember}
        onCancel={() => go(data.household ? { name: 'settings' } : { name: 'create-household' })}
      />
    );
  }

  if (screen.name === 'household-edit') {
    return (
      <CreateHouseholdScreen
        existingHousehold={data.household}
        editMode
        hasError={actionError}
        onCancel={() => go({ name: 'settings' })}
        onCreate={data.createHousehold}
        onSave={(name, icon, color) =>
          perform(async () => {
            await data.updateHousehold(name, icon, color);
            go({ name: 'settings' });
          })
        }
        onJoin={() => go({ name: 'join' })}
      />
    );
  }

  if (screen.name === 'chore-list') {
    if (!data.household)
      return (
        <CreateHouseholdScreen
          existingHousehold={null}
          onCreate={data.createHousehold}
          onJoin={() => go({ name: 'join' })}
          hasError={actionError}
        />
      );
    return (
      <ChoreListScreen
        household={data.household}
        currentMember={data.currentMember}
        chores={data.chores}
        members={data.household.members}
        hasError={actionError}
        onBack={() => go(returnToMain(screen.returnTo))}
        onAddCatalog={() =>
          go({ name: 'catalog', mode: 'manage', choreListReturnTo: screen.returnTo })
        }
        onBuildCustom={() =>
          go({ name: 'builder', returnTo: 'chore-list', choreListReturnTo: screen.returnTo })
        }
        onEdit={(choreId) =>
          go({
            name: 'builder',
            choreId,
            returnTo: 'chore-list',
            choreListReturnTo: screen.returnTo,
          })
        }
        onPause={(choreId) => {
          const chore = data.chores.find(({ id }) => id === choreId);
          if (!chore) return;
          const operation = chore.isActive
            ? () => data.pauseChore(choreId)
            : () => data.saveChore({ ...chore, isActive: true });
          void perform(operation).catch(() => undefined);
        }}
        onDelete={(choreId) => void perform(() => data.deleteChore(choreId)).catch(() => undefined)}
        onAssign={(choreId, memberIds) => perform(() => data.setAssignments(choreId, memberIds))}
      />
    );
  }

  if (screen.name === 'catalog-detail') {
    const chore = CATALOG.find(({ id }) => id === screen.choreId);
    if (!chore) return <FallbackScreen onBack={() => go({ name: 'catalog', mode: 'setup' })} />;
    const returnScreen = () =>
      screen.returnTo === 'catalog'
        ? { name: 'catalog' as const, mode: 'setup' as const }
        : { name: 'chore-list' as const, returnTo: screen.choreListReturnTo ?? 'today' };
    return (
      <CatalogDetailScreen
        chore={chore}
        onBack={() => go(returnScreen())}
        onCustomize={(template) =>
          go({
            name: 'builder',
            templateId: template.id,
            returnTo: screen.returnTo,
            choreListReturnTo: screen.choreListReturnTo,
          })
        }
        onUseAsIs={(template) =>
          perform(async () => {
            await data.saveChore(makeChoreCopy(template, makeLocalId('chore')));
            go(returnScreen());
          })
        }
      />
    );
  }

  if (screen.name === 'builder') {
    const initialChore = screen.choreId
      ? (data.chores.find(({ id }) => id === screen.choreId) ?? null)
      : null;
    const template = screen.templateId
      ? (CATALOG.find(({ id }) => id === screen.templateId) ?? null)
      : null;
    const returnScreen = () =>
      screen.returnTo === 'catalog'
        ? { name: 'catalog' as const, mode: 'setup' as const }
        : { name: 'chore-list' as const, returnTo: screen.choreListReturnTo ?? 'today' };
    const editing = Boolean(screen.choreId);
    if (editing && !initialChore) return <FallbackScreen onBack={() => go(returnScreen())} />;
    return (
      <View style={{ flex: 1 }}>
        {editing && failed('chores') ? syncError('chores') : null}
        <BuilderScreen
          initialChore={initialChore}
          template={template}
          members={data.household?.members ?? []}
          hasError={actionError}
          onCancel={() => go(returnScreen())}
          onSave={(chore) =>
            perform(async () => {
              if (editing && status('chores')) {
                throw new Error(t('housegains.screens.common.loadErrorTitle'));
              }
              await data.saveChore(chore);
              go(returnScreen());
            })
          }
        />
      </View>
    );
  }

  if (screen.name === 'chore-detail') {
    const instance = data.instances.find(({ id }) => id === screen.instanceId);
    const chore = instance ? resolveInstanceChore(instance, data.chores) : undefined;
    if (!instance || !chore || !data.household)
      return <FallbackScreen onBack={() => go({ name: 'today' })} />;
    return (
      <ChoreDetailScreen
        notice={screen.notice}
        householdId={data.household.id}
        instance={instance}
        chore={chore}
        members={[...data.household.members, ...(data.household.formerMembers ?? [])]}
        rosterMembers={data.household.members}
        currentMember={data.currentMember}
        disputes={data.disputes}
        hasError={actionError}
        onBack={() => go({ name: 'today' })}
        onComplete={(instanceId, subtaskId) => {
          return perform(async () => {
            const generation = completionGeneration.current;
            const result = await data.completeSubtask(instanceId, subtaskId);
            if (generation !== completionGeneration.current) return;
            const finished = result.status === 'done';
            // A badge earned by the action that finishes the chore shows inside the S3 screen.
            gamification.receiveActionCelebrations(result.celebrations, {
              instanceId,
              completesInstance: finished,
            });
            if (finished)
              go({ name: 'celebration', instanceId, completionId: result.completionId });
          });
        }}
        onUndo={(instanceId, subtaskId) => {
          completionGeneration.current += 1;
          return perform(() => data.undoSubtask(instanceId, subtaskId));
        }}
        onModerate={(instanceId, verdict, subtaskIds) =>
          data.moderateInstance(instanceId, verdict, subtaskIds)
        }
        onReport={(instanceId, subtaskIds, reason) =>
          data.reportCompletion(instanceId, subtaskIds, reason)
        }
      />
    );
  }

  if (screen.name === 'celebration') {
    const instance = receiptInstance;
    const chore = instance ? resolveInstanceChore(instance, data.chores) : undefined;
    const backToToday = () => {
      gamification.consumeCompletionBadges(screen.instanceId);
      go({ name: 'today' });
    };
    if (!instance || !chore || !data.household) return <FallbackScreen onBack={backToToday} />;
    // The callable may resolve before the listener publishes the award for this receipt.
    if (!receiptReady) {
      return <LoadingScreen onBack={backToToday} />;
    }
    return (
      <CelebrationScreen
        instance={instance}
        chore={chore}
        members={[...data.household.members, ...(data.household.formerMembers ?? [])]}
        currentMember={data.currentMember}
        hasError={actionError}
        badges={gamification.completionBadges(instance.id)}
        onBack={backToToday}
        onPostToFeed={(instanceId) =>
          perform(async () => {
            const result = await data.postCompletion(instanceId);
            gamification.receiveActionCelebrations(result.celebrations);
            gamification.consumeCompletionBadges(instanceId);
            go({ name: 'feed' });
          })
        }
      />
    );
  }

  return <FallbackScreen onBack={() => go({ name: 'today' })} />;
}

function FallbackScreen({ onBack }: { onBack(): void }) {
  const { t } = useHouseGainsTranslation();
  return (
    <Screen contentContainerStyle={{ flexGrow: 1, gap: 12, justifyContent: 'center', padding: 24 }}>
      <Card style={{ gap: 12 }}>
        <Label variant="heading">{t('housegains.screens.common.unavailableTitle')}</Label>
        <Label>{t('housegains.screens.common.unavailableBody')}</Label>
        <Button onPress={onBack} title={t('housegains.screens.common.back')} variant="outline" />
      </Card>
    </Screen>
  );
}
