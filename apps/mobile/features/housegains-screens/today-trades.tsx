import { useEffect, useState } from 'react';
import { Button, StatePanel } from '@/components/housegains/ui';
import { useBlocks } from '@/features/account/use-blocks';
import { dateKeyInTimeZone, deviceTimeZone } from '@/features/household/household-rules';
import {
  effectiveTradeStatus,
  subscribeToTurnTrades,
  tradeCalls,
  tradeCopy,
  TradeTurn,
  type TurnTrade,
} from '@/features/trades';
import { useHouseGainsTranslation } from '@/localization/housegains';
import { choreDisplayName, resolveInstanceChore } from './screen-model';
import { useTodayClock } from './use-today-clock';
import type { DashboardProps } from './screen-types';

type TradeContext = Pick<DashboardProps, 'instances' | 'chores' | 'currentMember' | 'household'>;

export function TodayTrades({ instances, chores, currentMember, household }: TradeContext) {
  const { t, locale } = useHouseGainsTranslation();
  const [expanded, setExpanded] = useState(false);
  const [retry, setRetry] = useState(0);
  const [trades, setTrades] = useState<TurnTrade[] | 'error'>();
  const uid = currentMember.id;
  const blocks = useBlocks(uid);
  const day = dateKeyInTimeZone(new Date(), household.timeZone ?? deviceTimeZone());
  useEffect(() => {
    let active = true;
    const stop = subscribeToTurnTrades(
      household.id,
      uid,
      (rows) => {
        if (active) setTrades(rows);
      },
      () => {
        if (active) {
          active = false;
          setTrades('error');
        }
      },
      day,
    );
    return () => {
      active = false;
      stop();
    };
  }, [day, household.id, uid, retry]);
  const now = useTodayClock(instances);
  if (trades === 'error' || blocks.failed)
    return (
      <StatePanel
        kind="error"
        title={tradeCopy(locale).title}
        description={t('housegains.screens.common.loadErrorBody')}
        actionTitle={t('housegains.screens.common.retry')}
        onAction={() => {
          if (blocks.failed) blocks.reload();
          setTrades(undefined);
          setRetry((n) => n + 1);
        }}
      />
    );
  if (!trades || !blocks.ids) return null;
  const blocked = blocks.ids;
  const rows = instances.flatMap((instance) => {
    if (
      instance.status !== 'open' ||
      instance.retiredAt ||
      instance.completions.length ||
      instance.revocations?.length ||
      instance.disputeStatus ||
      !Number.isFinite(Date.parse(instance.dueAt))
    )
      return [];
    const chore = resolveInstanceChore(instance, chores);
    if (!chore) return [];
    const matching = trades.filter(
      (row) =>
        !blocked.includes(row.fromUid) &&
        !blocked.includes(row.toUid) &&
        row.instanceId === instance.id &&
        (row.toUid === uid || row.fromUid === uid),
    );
    // A reassignment may arrive before the request snapshot. Never offer consent for
    // an old assignment or surface a losing request as pending after another acceptance.
    const current = matching.filter(
      (row) =>
        row.status !== 'pending' ||
        (instance.assigneeIds.includes(row.fromUid) &&
          !instance.assigneeIds.includes(row.toUid) &&
          household.members.some((m) => m.id === row.fromUid) &&
          household.members.some((m) => m.id === row.toUid) &&
          Date.parse(row.expiresAt) === Date.parse(instance.dueAt)),
    );
    const trade = current.find((row) => row.status === 'pending') ?? current.at(-1);
    if (
      !trade &&
      (matching.length > 0 ||
        Date.parse(instance.dueAt) <= now ||
        instance.assigneeIds.length !== 1 ||
        instance.assigneeIds[0] !== uid)
    )
      return [];
    const excludedRecipientIds = matching
      .filter((row) => row.fromUid === uid)
      .map((row) => row.toUid);
    return [
      { instance, chore, trade, excludedRecipientIds: [...blocked, ...excludedRecipientIds] },
    ];
  });
  if (!rows.length) return null;
  const incoming = rows.filter(
    ({ trade }) => trade && effectiveTradeStatus(trade, now) === 'pending' && trade.toUid === uid,
  ).length;
  return (
    <>
      <Button
        title={
          expanded
            ? t('housegains.screens.common.close')
            : tradeCopy(locale).title + (incoming ? ' (' + incoming + ')' : '')
        }
        testID="housegains.trades.toggle"
        variant="outline"
        onPress={() => setExpanded(!expanded)}
      />
      {expanded &&
        rows.map(({ instance, chore, trade, excludedRecipientIds }) => (
          <TradeTurn
            key={JSON.stringify([instance.id, trade?.id, trade?.status])}
            householdId={household.id}
            currentUserId={uid}
            members={household.members}
            locale={locale}
            timeZone={household.timeZone}
            instance={{ ...instance, choreName: choreDisplayName(chore, t) }}
            trade={trade}
            excludedRecipientIds={excludedRecipientIds}
            onRequest={tradeCalls.requestTurnTrade}
            onRespond={tradeCalls.respondToTurnTrade}
          />
        ))}
    </>
  );
}
