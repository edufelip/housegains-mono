import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { Button, Card, Label, StatePanel } from '@/components/housegains/ui';
import { useAppearance } from '@/features/appearance';
import { useLocale } from '@/localization/locale-context';
import { weeklyCopy, weeklyCountCopy } from './copy';
import { summarizeWeeklyHousehold } from './weekly-recap';
import type { WeeklyHouseholdRecapProps, WeeklyRecapStatus } from './types';

function parseWeekDate(value: string): Date | null {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) ? date : null;
}

function formatDate(value: string, locale: string): string {
  const date = parseWeekDate(value);
  if (!date) return value;
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(date);
}

function Metric({
  icon,
  label,
  testID,
}: {
  icon: 'checkmark-circle-outline' | 'people-outline';
  label: string;
  testID: string;
}) {
  const { tokens } = useAppearance();
  return (
    <View
      accessibilityLabel={label}
      style={{
        alignItems: 'center',
        borderColor: tokens.border,
        borderRadius: tokens.radius,
        borderWidth: tokens.borderWidth,
        flex: 1,
        flexDirection: 'row',
        gap: tokens.spacing.xs,
        minWidth: 140,
        padding: tokens.spacing.sm,
      }}
      testID={testID}
    >
      <Ionicons
        accessibilityElementsHidden
        color={tokens.primary}
        name={icon}
        size={tokens.iconSize.md}
      />
      <Label style={{ flex: 1 }}>{label}</Label>
    </View>
  );
}

function statusFor(
  status: WeeklyRecapStatus | undefined,
  confirmed: boolean,
  week: WeeklyHouseholdRecapProps['week'],
): WeeklyRecapStatus {
  if (status) return status === 'ready' && !confirmed ? 'unavailable' : status;
  if (!confirmed) return 'unavailable';
  return week ? 'ready' : 'empty';
}

/**
 * A mountable recap card for Today, Ranks, or a future planning screen. The parent owns the data
 * listener and privacy persistence; this component only renders confirmed data and emits intent.
 */
export function WeeklyHouseholdRecap({
  week,
  members,
  confirmed = false,
  status,
  locale: localeOverride,
  badgeOptedOut = false,
  onBadgeOptOutChange,
  onAdjustPlan,
  onRetry,
  testID = 'housegains.weekly.recap',
}: WeeklyHouseholdRecapProps) {
  const { tokens } = useAppearance();
  const { activeLocale } = useLocale();
  const locale = localeOverride ?? activeLocale;
  const copy = (key: Parameters<typeof weeklyCopy>[1], params?: Record<string, string | number>) =>
    weeklyCopy(locale, key, params);
  const state = statusFor(status, confirmed, week);

  if (state === 'loading') {
    return (
      <StatePanel
        kind="loading"
        description={copy('loadingBody')}
        testID={`${testID}.loading`}
        title={copy('loadingTitle')}
      />
    );
  }
  if (state === 'error') {
    return (
      <StatePanel
        actionTitle={onRetry ? copy('retry') : undefined}
        description={copy('errorBody')}
        kind="error"
        onAction={onRetry}
        testID={`${testID}.error`}
        title={copy('errorTitle')}
      />
    );
  }
  if (state === 'unavailable') {
    return (
      <StatePanel
        description={copy('unavailableBody')}
        kind="unavailable"
        testID={`${testID}.unavailable`}
        title={copy('unavailableTitle')}
      />
    );
  }
  if (state === 'empty' || !week) {
    return (
      <StatePanel
        description={copy('emptyBody')}
        kind="empty"
        testID={`${testID}.empty`}
        title={copy('emptyTitle')}
      />
    );
  }

  const summary = summarizeWeeklyHousehold(week, members);
  const dateRange = copy('weekRange', {
    start: formatDate(summary.weekStart, locale),
    end: formatDate(summary.weekEnd, locale),
  });

  return (
    <View style={{ gap: tokens.spacing.md }} testID={`${testID}.content`}>
      <View style={{ gap: tokens.spacing.xs }}>
        <Label variant="eyebrow">{copy('eyebrow')}</Label>
        <Label accessibilityRole="header" variant="title">
          {copy('title')}
        </Label>
        <Label>{copy('description')}</Label>
        <Label testID={`${testID}.range`} variant="caption">
          {dateRange}
        </Label>
        <Label testID={`${testID}.confirmed`} variant="caption">
          {copy('confirmedActivity')}
        </Label>
      </View>

      <Card style={{ gap: tokens.spacing.sm }} testID={`${testID}.shared-work`}>
        <Label variant="heading">{copy('sharedWorkTitle')}</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: tokens.spacing.sm }}>
          <Metric
            icon="checkmark-circle-outline"
            label={weeklyCountCopy(
              locale,
              'sharedStepsOne',
              'sharedStepsOther',
              summary.totalSubtasks,
            )}
            testID={`${testID}.steps`}
          />
          <Metric
            icon="people-outline"
            label={weeklyCountCopy(
              locale,
              'contributorsOne',
              'contributorsOther',
              summary.contributors.length,
            )}
            testID={`${testID}.contributors`}
          />
        </View>
      </Card>

      {summary.sharedBadgeEligible ? (
        <Card style={{ gap: tokens.spacing.sm }} testID={`${testID}.achievement`}>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: tokens.spacing.xs }}>
            <Ionicons
              accessibilityElementsHidden
              color={tokens.accent}
              name="ribbon-outline"
              size={tokens.iconSize.md}
            />
            <Label variant="heading">{copy('achievementTitle')}</Label>
          </View>
          <Label>{badgeOptedOut ? copy('badgePrivate') : copy('achievementBody')}</Label>
          {!badgeOptedOut ? (
            <View
              accessibilityLabel={copy('achievementBadge')}
              style={{
                alignItems: 'center',
                alignSelf: 'flex-start',
                borderColor: tokens.accent,
                borderRadius: tokens.radius,
                borderWidth: tokens.borderWidth,
                flexDirection: 'row',
                gap: tokens.spacing.xs,
                paddingHorizontal: tokens.spacing.sm,
                paddingVertical: tokens.spacing.xs,
              }}
              testID={`${testID}.achievement.badge`}
            >
              <Ionicons
                accessibilityElementsHidden
                color={tokens.accent}
                name="people-circle-outline"
                size={tokens.iconSize.md}
              />
              <Label>{copy('achievementBadge')}</Label>
            </View>
          ) : null}
          {onBadgeOptOutChange ? (
            <Button
              onPress={() => onBadgeOptOutChange(!badgeOptedOut)}
              testID={`${testID}.achievement.opt-out`}
              title={copy(badgeOptedOut ? 'showBadge' : 'keepBadgePrivate')}
              variant="outline"
            />
          ) : null}
        </Card>
      ) : null}

      <Card style={{ gap: tokens.spacing.sm }} testID={`${testID}.plan`}>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: tokens.spacing.xs }}>
          <Ionicons
            accessibilityElementsHidden
            color={tokens.primary}
            name="calendar-outline"
            size={tokens.iconSize.md}
          />
          <Label variant="heading">{copy('planTitle')}</Label>
        </View>
        <Label>{copy('planBody')}</Label>
        {onAdjustPlan ? (
          <Button
            onPress={onAdjustPlan}
            testID={`${testID}.plan.adjust`}
            title={copy('planAction')}
            variant="secondary"
          />
        ) : null}
      </Card>
    </View>
  );
}
