import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { MotionPressable, StateView } from '@/components/housegains/transition';
import { Button, Card, Label } from '@/components/housegains/ui';
import { useAppearance } from '@/features/appearance';
import { shortEffortMinutesForSubtask } from '@/features/household/catalog';
import { useHouseGainsTranslation } from '@/localization/housegains';
import {
  choreDisplayName,
  dashboardAssigneeLabel,
  isTodayComplete,
  resolveInstanceChore,
  subtaskDisplayName,
  nextTodayStep,
  twoMinuteHelpSteps,
} from './screen-model';
import { useTodayClock } from './use-today-clock';
import type { DashboardProps } from './screen-types';

const SOLO_INVITE_DISMISSED_PREFIX = 'housegains.today.invite.dismissed.v1';

export function todayInviteDismissalKey(householdId: string): string {
  return `${SOLO_INVITE_DISMISSED_PREFIX}.${householdId}`;
}

export function TodayActions(props: DashboardProps) {
  const { tokens } = useAppearance();
  const { locale, t } = useHouseGainsTranslation();
  const { instances, currentMember, members, chores } = props;
  const soloInvite =
    currentMember.role === 'creator' && members.length === 1 && members[0].id === currentMember.id;
  const [inviteDismissed, setInviteDismissed] = useState(false);
  const inviteDismissedRef = useRef(false);
  const nowMs = useTodayClock(instances);

  useEffect(() => {
    let active = true;
    inviteDismissedRef.current = false;
    setInviteDismissed(false);
    if (!soloInvite) return undefined;
    void AsyncStorage.getItem(todayInviteDismissalKey(props.household.id))
      .then((value) => {
        if (active && !inviteDismissedRef.current) {
          inviteDismissedRef.current = value === '1';
          setInviteDismissed(value === '1');
        }
      })
      .catch(() => {
        // A storage failure should not hide a useful household invite.
      });
    return () => {
      active = false;
    };
  }, [props.household.id, soloInvite]);

  if (props.workUnavailable || props.syncError || props.actionsUnavailable) return null;
  const now = new Date(nowMs);
  const next = nextTodayStep(instances, currentMember.id, now);
  const chore = next && resolveInstanceChore(next.instance, chores);
  const nextEffort = next && shortEffortMinutesForSubtask(next.step);
  const quickHelp = twoMinuteHelpSteps(instances, currentMember.id, now).find(
    (candidate) =>
      !next || candidate.instance.id !== next.instance.id || candidate.step.id !== next.step.id,
  );
  const creator = currentMember.role === 'creator';
  return (
    <>
      {next && chore ? (
        <MotionPressable
          accessibilityRole="button"
          testID="housegains.today.next"
          onPress={() => props.onOpenInstance(next.instance.id)}
        >
          <Card change={next.step.id} style={{ gap: tokens.spacing.xs }}>
            <Label variant="eyebrow">{t('housegains.screens.dashboard.nextUp')}</Label>
            <Label variant="heading">{subtaskDisplayName(next.step, t)}</Label>
            <Label>{choreDisplayName(chore, t)}</Label>
            <Label variant="caption">
              {dashboardAssigneeLabel(next.instance.assigneeIds, currentMember.id, members, t)}
            </Label>
            <Label variant="caption">
              {t('housegains.screens.choreDetail.dueAt', {
                dateTime: new Intl.DateTimeFormat(locale, {
                  hour: '2-digit',
                  minute: '2-digit',
                  timeZone: props.household.timeZone,
                }).format(new Date(next.instance.dueAt)),
              })}
            </Label>
            {nextEffort !== undefined ? (
              <Label variant="caption">
                {t('housegains.screens.dashboard.nextEffortMinutes', { minutes: nextEffort })}
              </Label>
            ) : null}
          </Card>
        </MotionPressable>
      ) : isTodayComplete(instances) ? (
        <FinishedToday />
      ) : null}
      {quickHelp ? (
        <MotionPressable
          accessibilityHint={t('housegains.screens.dashboard.quickHelpAccessibilityHint')}
          accessibilityLabel={t('housegains.screens.dashboard.quickHelpOpen', {
            step: subtaskDisplayName(quickHelp.step, t),
          })}
          accessibilityRole="button"
          testID="housegains.today.quickHelp"
          onPress={() => props.onOpenInstance(quickHelp.instance.id)}
        >
          <Card change={quickHelp.step.id} style={{ gap: tokens.spacing.xs }}>
            <Label variant="eyebrow">{t('housegains.screens.dashboard.quickHelp')}</Label>
            <Label variant="heading">{subtaskDisplayName(quickHelp.step, t)}</Label>
            <Label>
              {resolveInstanceChore(quickHelp.instance, chores)
                ? choreDisplayName(resolveInstanceChore(quickHelp.instance, chores)!, t)
                : t('housegains.screens.feed.choreUnavailable')}
            </Label>
            <Label variant="caption">
              {t('housegains.screens.dashboard.quickHelpEffort', {
                minutes: quickHelp.effortMinutes,
              })}
            </Label>
            <Label variant="caption">
              {dashboardAssigneeLabel(quickHelp.instance.assigneeIds, currentMember.id, members, t)}
            </Label>
          </Card>
        </MotionPressable>
      ) : null}
      {creator && soloInvite && !inviteDismissed && props.onInvite ? (
        <Card
          change={inviteDismissed}
          style={{ gap: tokens.spacing.xs }}
          testID="housegains.today.inviteCard"
        >
          <Label variant="heading">{t('housegains.screens.invite.title')}</Label>
          <Label variant="caption">{t('housegains.screens.dashboard.inviteBody')}</Label>
          <View style={{ gap: tokens.spacing.xs }}>
            <Button
              variant="outline"
              testID="housegains.today.invite"
              title={t('housegains.screens.dashboard.inviteAction')}
              onPress={props.onInvite}
            />
            <Button
              variant="ghost"
              testID="housegains.today.invite.dismiss"
              title={t('housegains.screens.dashboard.inviteDismiss')}
              onPress={() => {
                inviteDismissedRef.current = true;
                setInviteDismissed(true);
                void AsyncStorage.setItem(todayInviteDismissalKey(props.household.id), '1').catch(
                  () => undefined,
                );
              }}
            />
          </View>
        </Card>
      ) : null}
      {creator &&
      instances.length === 0 &&
      !chores.some(
        (c) => c.catalogId === 'catalog-kitchen-blitz' || c.id === 'catalog-kitchen-blitz',
      ) &&
      props.onStarter ? (
        <Button
          variant="outline"
          testID="housegains.today.starter"
          title={t('housegains.screens.dashboard.starter')}
          onPress={props.onStarter}
        />
      ) : null}
      {props.trades}
    </>
  );
}

function FinishedToday() {
  const { t } = useHouseGainsTranslation();
  const [showCheck, setShowCheck] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setShowCheck(false), 5000);
    return () => clearTimeout(timer);
  }, []);
  const message = t('housegains.screens.dashboard.finished');
  return (
    <StateView change={showCheck}>
      <Label
        accessibilityLabel={message}
        accessibilityLiveRegion="polite"
        accessibilityRole="text"
        testID="housegains.today.finished"
        variant="caption"
      >
        {showCheck ? '✓ ' : ''}
        {message}
      </Label>
    </StateView>
  );
}
