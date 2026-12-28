import { Pressable } from 'react-native';
import { Button, Card, Label } from '@/components/housegains/ui';
import { useAppearance } from '@/features/appearance';
import { useHouseGainsTranslation } from '@/localization/housegains';
import {
  choreDisplayName,
  dashboardAssigneeLabel,
  resolveInstanceChore,
  subtaskDisplayName,
  nextTodayStep,
} from './screen-model';
import type { DashboardProps } from './screen-types';

export function TodayActions(props: DashboardProps) {
  const { tokens } = useAppearance();
  const { locale, t } = useHouseGainsTranslation();
  if (props.workUnavailable || props.syncError || props.actionsUnavailable) return null;
  const { instances, currentMember, members, chores } = props;
  const next = nextTodayStep(instances, currentMember.id);
  const chore = next && resolveInstanceChore(next.instance, chores);
  const complete =
    instances.length > 0 &&
    instances.every(
      (i) =>
        i.status === 'done' &&
        i.subtasks.length > 0 &&
        i.subtasks.every((step) => i.completions.some((c) => c.subtaskId === step.id)),
    );
  const creator = currentMember.role === 'creator';
  return (
    <>
      {next && chore ? (
        <Pressable
          accessibilityRole="button"
          testID="housegains.today.next"
          onPress={() => props.onOpenInstance(next.instance.id)}
        >
          <Card style={{ gap: tokens.spacing.xs }}>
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
          </Card>
        </Pressable>
      ) : complete ? (
        <Label testID="housegains.today.finished">
          ✓ {t('housegains.screens.dashboard.finished')}
        </Label>
      ) : null}
      {creator && members.length === 1 && members[0].id === currentMember.id && props.onInvite ? (
        <Button
          variant="outline"
          testID="housegains.today.invite"
          title={t('housegains.screens.invite.title')}
          onPress={props.onInvite}
        />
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
    </>
  );
}
