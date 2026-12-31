import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { MotionPressable } from '@/components/housegains/transition';
import { Button, Card, Label } from '@/components/housegains/ui';
import { useAppearance } from '@/features/appearance';
import { interpolateTradeCopy, tradeCopy } from './copy';
import { mapTurnTrade } from './trade-api';
import {
  canRequestTurnTrade,
  effectiveTradeStatus,
  formatTradeDate,
  isIncomingTrade,
  isOutgoingTrade,
  timestampMillis,
  tradeNow,
} from './trade-rules';
import type {
  RequestTurnTradeInput,
  RespondToTurnTradeInput,
  TradeMember,
  TradeTurnInstance,
  TradeTurnProps,
  TurnTrade,
} from './types';

const DEFAULT_TEST_ID = 'housegains.tradeTurn';

function memberName(members: readonly TradeMember[], id: string): string {
  return members.find((member) => member.id === id)?.name ?? '';
}

function formatDateForInstance(
  instance: TradeTurnInstance,
  locale: string,
  timeZone?: string,
): string {
  return formatTradeDate(instance.dueAt, locale, timeZone);
}

function statusMessage(
  trade: TurnTrade,
  currentUserId: string,
  members: readonly TradeMember[],
  locale: string,
  now: number,
) {
  const copy = tradeCopy(locale);
  const status = effectiveTradeStatus(trade, now);
  const otherId = isOutgoingTrade(trade, currentUserId) ? trade.toUid : trade.fromUid;
  const name = memberName(members, otherId) || copy.unknownPerson;
  if (status === 'pending') {
    return isIncomingTrade(trade, currentUserId)
      ? interpolateTradeCopy(copy.pendingIncoming, { name })
      : interpolateTradeCopy(copy.pendingOutgoing, { name });
  }
  if (status === 'accepted') return interpolateTradeCopy(copy.accepted, { name });
  if (status === 'declined') return copy.declined;
  return copy.expired;
}

function visibleRecipientMembers(
  members: readonly TradeMember[],
  currentUserId: string,
  instance: TradeTurnInstance,
  excludedRecipientIds: readonly string[],
): TradeMember[] {
  const assigned = new Set(instance.assigneeIds);
  const excluded = new Set(excludedRecipientIds);
  return members.filter(
    (member) => member.id !== currentUserId && !assigned.has(member.id) && !excluded.has(member.id),
  );
}

function confirmedTradeFromResponse(
  response: unknown,
  householdId: string,
  instanceId: string,
): TurnTrade | null {
  if (!response || typeof response !== 'object') return null;
  const data = response as Record<string, unknown>;
  if (
    (typeof data.id !== 'string' && typeof data.tradeId !== 'string') ||
    typeof data.instanceId !== 'string' ||
    data.instanceId !== instanceId ||
    typeof data.fromUid !== 'string' ||
    typeof data.toUid !== 'string' ||
    (data.status !== 'pending' &&
      data.status !== 'accepted' &&
      data.status !== 'declined' &&
      data.status !== 'expired')
  ) {
    return null;
  }
  return mapTurnTrade(String(data.id ?? data.tradeId), data, householdId);
}

export function TradeTurn({
  householdId,
  instance,
  currentUserId,
  members,
  trade,
  excludedRecipientIds = [],
  locale,
  timeZone,
  now,
  onRequest,
  onRespond,
  testID = DEFAULT_TEST_ID,
}: TradeTurnProps) {
  const { tokens } = useAppearance();
  const copy = tradeCopy(locale);
  const currentTime = tradeNow(now);
  const [selectedUid, setSelectedUid] = useState('');
  /** Only a complete callable receipt can populate this; no synthetic success is shown. */
  const [confirmedTrade, setConfirmedTrade] = useState<TurnTrade | null>(null);
  const [busy, setBusy] = useState<'request' | 'accept' | 'decline' | null>(null);
  const [error, setError] = useState<'request' | 'response' | null>(null);
  const [, setClockTick] = useState(0);

  // A live snapshot supersedes the local callable receipt once it carries the same outcome.
  useEffect(() => {
    if (!trade || !confirmedTrade) return;
    if (trade.id === confirmedTrade.id && trade.status === confirmedTrade.status) {
      setConfirmedTrade(null);
    }
  }, [trade, confirmedTrade]);

  const visibleTrade = confirmedTrade ?? trade;
  const recipientExclusions = useMemo(() => {
    const excluded = new Set(excludedRecipientIds);
    // Keep the target of the previous outgoing request blocked even if the parent has not
    // yet folded its history into excludedRecipientIds.
    if (
      (trade?.status === 'declined' || trade?.status === 'expired') &&
      trade.fromUid === currentUserId
    ) {
      excluded.add(trade.toUid);
    }
    return [...excluded];
  }, [excludedRecipientIds, trade, currentUserId]);
  const recipients = useMemo(
    () => visibleRecipientMembers(members, currentUserId, instance, recipientExclusions),
    [members, currentUserId, instance, recipientExclusions],
  );
  const selectionValid = recipients.some((member) => member.id === selectedUid);
  useEffect(() => {
    if (selectedUid && !selectionValid) setSelectedUid('');
  }, [selectedUid, selectionValid]);
  const beforeDeadline = (timestampMillis(instance.dueAt) ?? 0) > currentTime;
  const requestAllowed =
    beforeDeadline &&
    canRequestTurnTrade(
      instance.id,
      instance.assigneeIds,
      currentUserId,
      visibleTrade,
      currentTime,
    );
  const visibleStatus = visibleTrade ? effectiveTradeStatus(visibleTrade, currentTime) : null;
  const incomingPending =
    visibleTrade && visibleStatus === 'pending' && isIncomingTrade(visibleTrade, currentUserId);

  // Re-render once at the server-provided deadline so an open card cannot remain misleadingly
  // pending while it is on screen. The backend still authoritatively rejects late responses.
  useEffect(() => {
    if (now !== undefined) return;
    const deadline = timestampMillis(visibleTrade?.expiresAt ?? instance.dueAt);
    if (deadline === null || deadline <= Date.now() || deadline - Date.now() >= 2_147_483_646)
      return;
    const timer = setTimeout(() => setClockTick((tick) => tick + 1), deadline - Date.now() + 1);
    return () => clearTimeout(timer);
  }, [visibleTrade, instance.dueAt, now]);

  const runRequest = async () => {
    if (!onRequest || !selectionValid || !requestAllowed || busy) return;
    const input: RequestTurnTradeInput = {
      householdId,
      instanceId: instance.id,
      toUid: selectedUid,
    };
    setBusy('request');
    setError(null);
    try {
      const response = await onRequest(input);
      const confirmed = confirmedTradeFromResponse(response, householdId, instance.id);
      if (confirmed) {
        setConfirmedTrade(confirmed);
        setSelectedUid('');
      }
    } catch {
      setError('request');
    } finally {
      setBusy(null);
    }
  };

  const runResponse = async (decision: 'accept' | 'decline') => {
    if (!visibleTrade || !onRespond || visibleStatus !== 'pending' || busy) return;
    const input: RespondToTurnTradeInput = {
      householdId,
      tradeId: visibleTrade.id,
      decision,
    };
    setBusy(decision);
    setError(null);
    try {
      const response = await onRespond(input);
      const confirmed = confirmedTradeFromResponse(response, householdId, instance.id);
      if (confirmed) setConfirmedTrade(confirmed);
    } catch {
      setError('response');
    } finally {
      setBusy(null);
    }
  };

  const dueDate = formatDateForInstance(instance, locale ?? 'en-US', timeZone);
  const expiryDate = visibleTrade
    ? formatTradeDate(visibleTrade.expiresAt, locale ?? 'en-US', timeZone)
    : '';
  const isAssignedToCurrentUser = instance.assigneeIds.includes(currentUserId);
  const hasOtherMember = recipients.length > 0;
  const unavailable =
    !beforeDeadline || !isAssignedToCurrentUser || instance.assigneeIds.length !== 1;
  const showRequestForm = requestAllowed && !unavailable;

  const requestForm = (
    <View style={{ gap: tokens.spacing.sm }} testID={`${testID}.requestForm`}>
      <Label variant="eyebrow">{copy.choosePerson}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: tokens.spacing.xs }}>
        {recipients.map((member) => {
          const selected = selectedUid === member.id;
          return (
            <MotionPressable
              accessibilityLabel={member.name}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              key={member.id}
              onPress={() => setSelectedUid(member.id)}
              pressedOpacity={tokens.stateOpacity.pressed}
              style={{
                alignItems: 'center',
                backgroundColor: selected ? tokens.primary : tokens.surface,
                borderColor: selected ? tokens.primary : tokens.border,
                borderRadius: 999,
                borderWidth: tokens.borderWidth,
                minHeight: tokens.touchTarget.min,
                justifyContent: 'center',
                maxWidth: '100%',
                opacity: 1,
                paddingHorizontal: tokens.spacing.md,
              }}
              testID={`${testID}.recipient.${member.id}`}
            >
              <Label
                style={{ color: selected ? tokens.onPrimary : tokens.text, fontWeight: '700' }}
              >
                {member.name}
              </Label>
            </MotionPressable>
          );
        })}
      </View>
      <Button
        disabled={!selectionValid || busy !== null || !onRequest}
        onPress={() => void runRequest()}
        testID={`${testID}.request`}
        title={busy === 'request' ? copy.requestPending : copy.request}
      />
    </View>
  );

  return (
    <Card
      change={[visibleStatus, selectedUid, busy, error, requestAllowed].join(':')}
      style={{ gap: tokens.spacing.md }}
      testID={testID}
    >
      <View style={{ flexDirection: 'row', gap: tokens.spacing.sm, alignItems: 'flex-start' }}>
        <Ionicons
          accessibilityElementsHidden
          color={tokens.primary}
          importantForAccessibility="no"
          name="swap-horizontal-outline"
          size={tokens.iconSize.lg}
        />
        <View style={{ flex: 1, gap: tokens.spacing.xxs }}>
          <Label variant="eyebrow">{copy.eyebrow}</Label>
          <Label accessibilityRole="header" variant="heading">
            {copy.title}
          </Label>
          <Label testID={`${testID}.chore`} variant="body">
            {instance.choreName}
          </Label>
          <Label variant="body">{copy.scope}</Label>
          {dueDate ? (
            <Label testID={`${testID}.date`} variant="caption">
              {interpolateTradeCopy(copy.forDate, { date: dueDate })}
            </Label>
          ) : null}
        </View>
      </View>

      {visibleTrade ? (
        <View style={{ gap: tokens.spacing.sm }} testID={`${testID}.status`}>
          <Label
            accessibilityLiveRegion={visibleStatus === 'pending' ? 'polite' : 'assertive'}
            style={
              visibleStatus === 'expired' || visibleStatus === 'declined'
                ? { color: tokens.danger }
                : visibleStatus === 'accepted'
                  ? { color: tokens.success }
                  : undefined
            }
            variant="body"
          >
            {statusMessage(visibleTrade, currentUserId, members, locale ?? 'en-US', currentTime)}
          </Label>
          {visibleStatus === 'pending' && expiryDate ? (
            <Label variant="caption">
              {interpolateTradeCopy(copy.expires, { date: expiryDate })}
            </Label>
          ) : null}
          {incomingPending ? (
            <View style={{ flexDirection: 'row', gap: tokens.spacing.sm }}>
              <Button
                disabled={busy !== null}
                onPress={() => void runResponse('accept')}
                testID={`${testID}.accept`}
                title={busy === 'accept' ? '…' : copy.accept}
                variant="primary"
              />
              <Button
                disabled={busy !== null}
                onPress={() => void runResponse('decline')}
                testID={`${testID}.decline`}
                title={busy === 'decline' ? '…' : copy.decline}
                variant="outline"
              />
            </View>
          ) : null}
          {showRequestForm ? (
            hasOtherMember ? (
              requestForm
            ) : (
              <Label testID={`${testID}.empty`} variant="caption">
                {copy.noRecipients}
              </Label>
            )
          ) : null}
        </View>
      ) : unavailable ? (
        <Label testID={`${testID}.unavailable`} variant="caption">
          {copy.unavailable}
        </Label>
      ) : !hasOtherMember ? (
        <Label testID={`${testID}.empty`} variant="caption">
          {copy.noRecipients}
        </Label>
      ) : (
        requestForm
      )}

      {error ? (
        <Label
          accessibilityRole="alert"
          style={{ color: tokens.danger }}
          testID={`${testID}.error`}
        >
          {error === 'request' ? copy.error : copy.responseError}
        </Label>
      ) : null}
    </Card>
  );
}
