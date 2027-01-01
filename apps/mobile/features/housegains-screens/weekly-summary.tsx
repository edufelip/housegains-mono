import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import { StateView } from '@/components/housegains/transition';
import { Label } from '@/components/housegains/ui';
import { WeeklyHouseholdRecap } from '@/features/weekly';
import { useHouseGainsTranslation } from '@/localization/housegains';
import type { Household, WeekStandings } from '@/features/household/types';

export function WeeklySummary({
  household,
  uid,
  week,
  onAdjustPlan,
}: {
  household: Household;
  uid: string;
  week: WeekStandings;
  onAdjustPlan: () => void;
}) {
  const key = JSON.stringify(['housegains.weekly.hideBadge', household.id, uid]);
  const { locale, t } = useHouseGainsTranslation();
  const [hidden, setHidden] = useState<boolean>();
  const [failed, setFailed] = useState(false);
  const version = useRef(0);
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(key)
      .then((value) => {
        if (active) setHidden(value === '1');
      })
      .catch(() => {
        if (active) {
          setHidden(true);
          setFailed(true);
        }
      });
    return () => {
      active = false;
    };
  }, [key]);
  function update(value: boolean) {
    const request = ++version.current;
    setHidden(value);
    setFailed(false);
    void AsyncStorage.setItem(key, value ? '1' : '0').catch(() => {
      if (version.current === request) setFailed(true);
    });
  }
  if (hidden === undefined) return null;
  return (
    <StateView change={[hidden, failed].join(':')}>
      <WeeklyHouseholdRecap
        week={week}
        members={household.members}
        confirmed
        locale={locale}
        badgeOptedOut={hidden}
        onBadgeOptOutChange={update}
        onAdjustPlan={onAdjustPlan}
      />
      {failed ? (
        <Label accessibilityRole="alert">{t('housegains.screens.common.actionError')}</Label>
      ) : null}
    </StateView>
  );
}
