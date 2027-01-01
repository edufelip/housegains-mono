import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { Modal, Share, TextInput, View } from 'react-native';
import { MotionPressable, StateView, useReduceTravel } from '@/components/housegains/transition';
import { Button, Card, Label, Screen, StatePanel } from '@/components/housegains/ui';
import { useAppearance } from '@/features/appearance';
import { lettering } from '@/features/appearance/artwork';
import { isValidInviteCode, type Chore, type Household, type Member } from '@/features/household';
import { useHouseGainsTranslation } from '@/localization/housegains';
import { extractInviteCode, inviteUrl } from './invite-link';
import { InviteQrView } from './invite-qr-view';
import { ChoiceChip, HouseGainsGlyph, MemberBadge, ScreenTitle } from './screen-elements';
import { choreDisplayName } from './screen-model';

function inviteExpiry(invite: Household['invite'] | null | undefined): number {
  if (
    !invite ||
    typeof invite.code !== 'string' ||
    invite.code !== invite.code.trim().toUpperCase() ||
    !isValidInviteCode(invite.code) ||
    typeof invite.expiresAt !== 'string' ||
    invite.revoked !== false ||
    !Number.isSafeInteger(invite.uses) ||
    !Number.isSafeInteger(invite.maxUses) ||
    invite.uses < 0 ||
    invite.uses >= invite.maxUses
  ) {
    return NaN;
  }
  return Date.parse(invite.expiresAt);
}

export function InviteHousematesScreen({
  household,
  currentMember,
  returnTo,
  onBack,
  onSkip,
  onRegenerate,
  inviteState,
  onRetryInvite,
  hasError,
}: {
  household: Household;
  currentMember: Member;
  returnTo: 'setup' | 'settings' | 'today';
  onBack(): void;
  onSkip(): void;
  onRegenerate(): Promise<void>;
  inviteState?: 'loading' | 'error';
  onRetryInvite?(): Promise<void>;
  hasError: boolean;
}) {
  const { themeId, tokens } = useAppearance();
  const { t, locale } = useHouseGainsTranslation();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [, refreshExpiry] = useState(0);
  const invite = household.invite;
  const expiresAt = inviteState ? NaN : inviteExpiry(invite);
  const now = Date.now();
  const usable = expiresAt > now;
  const inviteLink = usable ? inviteUrl(invite.code) : '';
  const expiryDays = Math.ceil((expiresAt - now) / 86_400_000);
  const usesLeft = usable ? invite.maxUses - invite.uses : 0;
  const accentText = themeId === 'arcade' ? tokens.onPrimary : tokens.text;

  useEffect(() => {
    if (!usable) return;
    let timer: ReturnType<typeof setTimeout>;
    const waitForExpiry = () => {
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) {
        refreshExpiry((version) => version + 1);
      } else {
        timer = setTimeout(waitForExpiry, Math.min(remaining, 2_147_483_647));
      }
    };
    waitForExpiry();
    return () => clearTimeout(timer);
  }, [expiresAt, usable]);

  const copyValue = async (value: string, target: 'code' | 'link') => {
    if (busy || !(expiresAt > Date.now())) return;
    try {
      await Clipboard.setStringAsync(value);
      setCopied(target);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      setCopied(null);
    }
  };

  const shareInvite = async () => {
    if (busy || !(expiresAt > Date.now())) return;
    try {
      await Share.share({
        message: t('housegains.screens.invite.shareMessage', { link: inviteLink }),
        url: inviteLink,
      });
    } catch {
      setCopied(null);
    }
  };

  const regenerate = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onRegenerate();
    } catch {
      // The owning route displays the localized retry message.
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      contentContainerStyle={{ flexGrow: 1, gap: 16, padding: 18, paddingBottom: 24 }}
      testID="housegains.onboarding.invite"
    >
      <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}>
        <MotionPressable
          accessibilityLabel={t('housegains.screens.common.back')}
          accessibilityRole="button"
          onPress={onBack}
        >
          <Ionicons color={tokens.text} name="chevron-back" size={28} />
        </MotionPressable>
        {returnTo === 'setup' ? (
          <>
            <Label variant="eyebrow">
              {t('housegains.screens.onboarding.stepCount', { step: 3, total: 4 })}
            </Label>
            <MotionPressable
              accessibilityRole="button"
              onPress={onSkip}
              testID="housegains.invite.skip"
            >
              <Label
                style={{
                  color: tokens.primary,
                  fontWeight: '800',
                  textDecorationLine: 'underline',
                }}
              >
                {t('housegains.screens.common.skip')}
              </Label>
            </MotionPressable>
          </>
        ) : (
          <View style={{ width: 28 }} />
        )}
      </View>
      <ScreenTitle
        title={t('housegains.screens.invite.title')}
        description={usable ? t('housegains.screens.invite.description') : undefined}
      />

      {usable ? (
        <>
          <Card
            change={[busy, copied, inviteState, usable, usesLeft].join(':')}
            style={{ backgroundColor: tokens.primary, gap: 12, padding: 16 }}
          >
            <Label style={{ color: tokens.onPrimary, fontWeight: '800' }}>
              {t('housegains.screens.invite.codeLabel')}
            </Label>
            <View
              accessibilityLabel={t('housegains.screens.invite.codeLabel')}
              style={{ flexDirection: 'row', gap: 5, justifyContent: 'space-between' }}
            >
              {invite.code.split('').map((character, index) => (
                <View
                  key={`${character}-${index}`}
                  style={{
                    alignItems: 'center',
                    backgroundColor: tokens.accent,
                    borderColor: tokens.border,
                    borderRadius: 11,
                    borderWidth: tokens.borderWidth,
                    flex: 1,
                    justifyContent: 'center',
                    minHeight: 52,
                  }}
                >
                  <Label
                    style={{
                      color: accentText,
                      fontFamily: tokens.typography.mono,
                      fontSize: lettering.inviteCode,
                      fontWeight: '900',
                    }}
                  >
                    {character}
                  </Label>
                </View>
              ))}
            </View>
            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                justifyContent: 'space-between',
              }}
            >
              <Label style={{ color: tokens.onPrimary, flex: 1, fontSize: lettering.caption }}>
                {t('housegains.screens.invite.validity', {
                  days: expiryDays,
                  date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(expiresAt),
                  uses: usesLeft,
                })}
              </Label>
              <MotionPressable
                accessibilityLabel={t(
                  copied === 'code'
                    ? 'housegains.screens.invite.codeCopied'
                    : 'housegains.screens.invite.copyCode',
                )}
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void copyValue(invite.code, 'code')}
                style={{
                  alignItems: 'center',
                  backgroundColor: tokens.surface,
                  borderColor: tokens.border,
                  borderRadius: 11,
                  borderWidth: tokens.borderWidth,
                  flexDirection: 'row',
                  gap: 5,
                  minHeight: 44,
                  paddingHorizontal: 11,
                }}
                testID="housegains.invite.copyCode"
              >
                <Ionicons
                  color={tokens.text}
                  name={copied === 'code' ? 'checkmark' : 'copy-outline'}
                  size={16}
                />
                <Label
                  style={{ color: tokens.text, fontSize: lettering.caption, fontWeight: '800' }}
                >
                  {t(
                    copied === 'code'
                      ? 'housegains.screens.invite.copied'
                      : 'housegains.screens.invite.copy',
                  )}
                </Label>
              </MotionPressable>
              {currentMember.role === 'creator' ? (
                <MotionPressable
                  accessibilityLabel={t('housegains.screens.invite.regenerate')}
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => void regenerate()}
                  style={{
                    alignItems: 'center',
                    backgroundColor: tokens.surface,
                    borderColor: tokens.border,
                    borderRadius: 11,
                    borderWidth: tokens.borderWidth,
                    height: 44,
                    justifyContent: 'center',
                    marginLeft: 7,
                    width: 44,
                  }}
                  testID="housegains.invite.regenerate"
                >
                  <Ionicons color={tokens.text} name="refresh" size={20} />
                </MotionPressable>
              ) : null}
            </View>
          </Card>

          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
            <InviteQrView code={invite.code} label={t('housegains.screens.invite.qrLabel')} />
            <View style={{ flex: 1, gap: 9 }}>
              <Label variant="heading">{t('housegains.screens.invite.directLink')}</Label>
              <Card style={{ padding: 11 }}>
                <Label selectable style={{ fontSize: lettering.caption, textAlign: 'center' }}>
                  {inviteLink}
                </Label>
              </Card>
              <Button
                disabled={busy}
                onPress={() => void shareInvite()}
                title={t('housegains.screens.invite.shareLink')}
              />
              <Button
                disabled={busy}
                onPress={() => void copyValue(inviteLink, 'link')}
                title={t(
                  copied === 'link'
                    ? 'housegains.screens.invite.linkCopied'
                    : 'housegains.screens.invite.copyLink',
                )}
                variant="outline"
              />
            </View>
          </View>
        </>
      ) : inviteState === 'loading' ? (
        <StatePanel kind="loading" title={t('housegains.screens.common.loading')} />
      ) : inviteState === 'error' ? (
        <StatePanel
          kind="error"
          title={t('housegains.screens.common.loadErrorTitle')}
          description={t('housegains.screens.common.loadErrorBody')}
          actionTitle={t('housegains.screens.common.retry')}
          onAction={() => void onRetryInvite?.()}
        />
      ) : (
        <StatePanel
          actionTitle={
            currentMember.role === 'creator' ? t('housegains.screens.invite.regenerate') : undefined
          }
          kind="error"
          onAction={currentMember.role === 'creator' && !busy ? () => void regenerate() : undefined}
          testID="housegains.invite.unusable"
          title={t('housegains.screens.invite.unusable')}
        />
      )}

      <Card style={{ gap: 12 }}>
        <Label style={{ fontWeight: '800' }}>
          {t('housegains.screens.invite.memberCount', {
            household: household.name,
            count: household.members.length,
          })}
        </Label>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
          {household.members.map((member) => (
            <MemberBadge
              accessibilityLabel={member.name}
              color={member.color}
              initials={member.initials}
              key={member.id}
              size={40}
            />
          ))}
        </View>
        {usable ? (
          <Label variant="caption">
            {t('housegains.screens.invite.inviteCapacity', {
              uses: usesLeft,
              max: invite.maxUses,
            })}
          </Label>
        ) : null}
      </Card>

      {hasError ? (
        <Card change={hasError} style={{ borderColor: tokens.danger }}>
          <Label style={{ color: themeId === 'arcade' ? tokens.danger : tokens.text }}>
            {t('housegains.screens.common.actionError')}
          </Label>
        </Card>
      ) : null}
      <View style={{ flex: 1 }} />
      <Button
        onPress={onSkip}
        testID={
          returnTo === 'setup' ? 'housegains.invite.nextAssignments' : 'housegains.invite.done'
        }
        title={t(
          returnTo === 'setup'
            ? 'housegains.screens.invite.nextAssignments'
            : 'housegains.screens.invite.done',
        )}
      />
    </Screen>
  );
}

export function AssignChoresScreen({
  household,
  chores,
  members,
  currentMember,
  onBack,
  onFinish,
  onSetAssignments,
  hasError,
}: {
  household: Household;
  chores: Chore[];
  members: Member[];
  currentMember: Member;
  onBack(): void;
  onFinish(): Promise<void>;
  onSetAssignments(choreId: string, memberIds: string[]): Promise<void>;
  hasError: boolean;
}) {
  const { themeId, tokens } = useAppearance();
  const { t } = useHouseGainsTranslation();
  const accentText = themeId === 'arcade' ? tokens.onPrimary : tokens.text;
  const [pendingChores, setPendingChores] = useState<ReadonlySet<string>>(new Set());
  const pendingChoresRef = useRef(new Set<string>());
  const pendingAssignmentsRef = useRef(new Map<string, string[]>());
  useEffect(() => {
    for (const choreId of pendingChoresRef.current) {
      const chore = chores.find((item) => item.id === choreId);
      const expected = pendingAssignmentsRef.current.get(choreId);
      if (
        chore &&
        expected &&
        chore.assigneeIds.length === expected.length &&
        expected.every((id) => chore.assigneeIds.includes(id))
      ) {
        pendingChoresRef.current.delete(choreId);
        pendingAssignmentsRef.current.delete(choreId);
      }
    }
    setPendingChores(new Set(pendingChoresRef.current));
  }, [chores]);
  const unassignedCount = chores.filter((chore) => chore.assigneeIds.length === 0).length;
  const canAssign = currentMember.role === 'creator';

  const toggleAssignment = async (chore: Chore, member: Member) => {
    if (!canAssign || pendingChoresRef.current.has(chore.id)) return;
    const current = chore.assigneeIds;
    const next = current.includes(member.id)
      ? current.filter((id) => id !== member.id)
      : [...current, member.id];
    pendingChoresRef.current.add(chore.id);
    pendingAssignmentsRef.current.set(chore.id, next);
    setPendingChores(new Set(pendingChoresRef.current));
    const release = () => {
      if (pendingAssignmentsRef.current.get(chore.id) !== next) return;
      pendingChoresRef.current.delete(chore.id);
      pendingAssignmentsRef.current.delete(chore.id);
      setPendingChores(new Set(pendingChoresRef.current));
    };
    try {
      await onSetAssignments(chore.id, next);
      // Fallback when the snapshot never matches, e.g. a member was removed meanwhile.
      setTimeout(release, 5_000);
    } catch {
      // The provider keeps the last saved assignment and the route shows an error.
      release();
    }
  };

  const finish = async () => {
    try {
      await onFinish();
    } catch {
      // Keep the assignment screen open so the user can retry.
    }
  };

  return (
    <Screen
      contentContainerStyle={{ flexGrow: 1, gap: 16, padding: 18, paddingBottom: 24 }}
      testID="housegains.onboarding.assignments"
    >
      <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}>
        <MotionPressable
          accessibilityLabel={t('housegains.screens.common.back')}
          accessibilityRole="button"
          onPress={onBack}
          testID="housegains.assignments.back"
        >
          <Ionicons color={tokens.text} name="chevron-back" size={28} />
        </MotionPressable>
        <Label variant="eyebrow">
          {t('housegains.screens.onboarding.stepCount', { step: 4, total: 4 })}
        </Label>
        <Label>{t('housegains.screens.onboarding.stepLabel', { step: 4 })}</Label>
      </View>
      <ScreenTitle
        title={t('housegains.screens.assignments.title')}
        description={t('housegains.screens.assignments.description')}
      />

      {chores.length === 0 ? (
        <Card change={true} style={{ gap: 6 }}>
          <Label variant="heading">{t('housegains.screens.assignments.emptyTitle')}</Label>
          <Label>{t('housegains.screens.assignments.emptyBody')}</Label>
        </Card>
      ) : (
        chores.map((chore) => {
          const name = choreDisplayName(chore, t);
          return (
            <Card
              change={[pendingChores.has(chore.id), ...chore.assigneeIds].join(':')}
              key={chore.id}
              style={{ gap: 12, padding: 14 }}
            >
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
                <HouseGainsGlyph color={tokens.text} icon={chore.icon} size={21} />
                <Label style={{ flex: 1, fontWeight: '800' }}>{name}</Label>
                <Label
                  style={{
                    backgroundColor: tokens.accent,
                    borderRadius: 999,
                    color: accentText,
                    fontWeight: '800',
                    paddingHorizontal: 9,
                    paddingVertical: 5,
                  }}
                >
                  {t('housegains.screens.common.xp', {
                    xp:
                      chore.subtasks.reduce((sum, subtask) => sum + subtask.xp, 0) + chore.bonusXp,
                  })}
                </Label>
              </View>
              <View
                pointerEvents={pendingChores.has(chore.id) ? 'none' : 'auto'}
                style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
              >
                {members.map((member) => (
                  <ChoiceChip
                    accessibilityLabel={t('housegains.screens.assignments.assignTo', {
                      chore: name,
                      member: member.name,
                    })}
                    key={member.id}
                    onPress={() => void toggleAssignment(chore, member)}
                    selected={chore.assigneeIds.includes(member.id)}
                    testID={`housegains.assignments.${chore.id}.${member.id}`}
                    title={`${member.initials} · ${member.name}`}
                    style={{ opacity: pendingChores.has(chore.id) ? 0.62 : 1 }}
                  />
                ))}
              </View>
              <Label variant="caption">
                {chore.assigneeIds.length === 0
                  ? t('housegains.screens.dashboard.unassigned')
                  : t('housegains.screens.assignments.assignedCount', {
                      count: chore.assigneeIds.length,
                    })}
              </Label>
            </Card>
          );
        })
      )}

      <Card change={unassignedCount} style={{ backgroundColor: tokens.accent, gap: 5 }}>
        <Label
          style={{
            color: accentText,
            fontWeight: '800',
          }}
        >
          {t('housegains.screens.assignments.unassignedCount', { count: unassignedCount })}
        </Label>
        <Label style={{ color: accentText }}>
          {t('housegains.screens.assignments.anyoneCanHelp')}
        </Label>
      </Card>
      {hasError ? (
        <Card change={hasError} style={{ borderColor: tokens.danger }}>
          <Label style={{ color: themeId === 'arcade' ? tokens.danger : tokens.text }}>
            {t('housegains.screens.common.actionError')}
          </Label>
        </Card>
      ) : null}
      <View style={{ flex: 1 }} />
      <Button
        onPress={() => void finish()}
        testID="housegains.assignments.finish"
        title={t('housegains.screens.assignments.finish')}
      />
    </Screen>
  );
}

export function JoinHouseholdScreen({
  initialCode,
  inviteDelivery,
  household,
  choreCount,
  onBack,
  onJoin,
}: {
  initialCode?: string;
  inviteDelivery?: string;
  household: Household | null;
  choreCount: number;
  onBack(): void;
  onJoin(code: string): Promise<void>;
}) {
  const { themeId, tokens } = useAppearance();
  const errorColor = themeId === 'arcade' ? tokens.danger : tokens.text;
  const { t } = useHouseGainsTranslation();
  const incoming = initialCode?.trim().toUpperCase() ?? '';
  const validIncoming = isValidInviteCode(incoming);
  const [code, setCode] = useState(validIncoming ? incoming : '');
  const [badLink, setBadLink] = useState(Boolean(initialCode) && !validIncoming);
  const [permission, requestPermission] = useCameraPermissions();
  const reduced = useReduceTravel();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState(false);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const editVersion = useRef(0);
  const codeIsValid = isValidInviteCode(code);
  const localPreview =
    codeIsValid && household?.invite?.code === code && inviteExpiry(household.invite) > Date.now()
      ? household
      : null;
  const canShowScanner = permission?.granted === true;

  useEffect(() => {
    if (!initialCode) return;
    editVersion.current += 1;
    setBadLink(!validIncoming);
    setCode(validIncoming ? incoming : '');
    setJoinError(null);
  }, [initialCode, inviteDelivery, incoming, validIncoming]);

  const editCode = (nextCode: string) => {
    editVersion.current += 1;
    setBadLink(false);
    setCode(nextCode);
    setJoinError(null);
  };

  const startScan = async () => {
    setScannerError(false);
    try {
      const result = permission?.granted ? permission : await requestPermission();
      if (result.granted) setScannerOpen(true);
      else setScannerError(true);
    } catch {
      setScannerError(true);
    }
  };

  const handleScan = (value: string) => {
    const extracted = extractInviteCode(value);
    if (!extracted) {
      setScannerError(true);
      return;
    }
    editCode(extracted);
    setScannerError(false);
    setScannerOpen(false);
  };

  const submit = async () => {
    if (!codeIsValid || joining) return;
    const submittedVersion = editVersion.current;
    setJoinError(null);
    setJoining(true);
    try {
      await onJoin(code);
    } catch (error) {
      if (submittedVersion === editVersion.current) {
        setJoinError(
          error instanceof Error && error.message
            ? error.message
            : t('housegains.screens.join.invalidCode'),
        );
      }
    } finally {
      setJoining(false);
    }
  };

  const scanner = scannerOpen ? (
    <Modal
      animationType={reduced ? 'none' : 'slide'}
      onRequestClose={() => setScannerOpen(false)}
      visible
    >
      <Screen
        edges={['bottom', 'left', 'right']}
        testID="housegains.join.scanner"
        scrollable={false}
      >
        <View style={{ flex: 1 }}>
          {canShowScanner ? (
            <CameraView
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={(result) => handleScan(result.data)}
              style={{ flex: 1 }}
            />
          ) : null}
          <View style={{ gap: 12, padding: 18 }}>
            <Label style={{ color: tokens.text }}>{t('housegains.screens.join.scanFrame')}</Label>
            {scannerError ? (
              <StateView>
                <Label style={{ color: errorColor }}>
                  {t('housegains.screens.join.scanError')}
                </Label>
              </StateView>
            ) : null}
            <Button
              onPress={() => setScannerOpen(false)}
              title={t('housegains.screens.common.cancel')}
              testID="housegains.join.cancelScanner"
              variant="secondary"
            />
          </View>
        </View>
      </Screen>
    </Modal>
  ) : null;

  return (
    <>
      <Screen
        contentContainerStyle={{ flexGrow: 1, gap: 17, padding: 18, paddingBottom: 24 }}
        testID="housegains.join"
      >
        <MotionPressable
          accessibilityLabel={t('housegains.screens.common.back')}
          accessibilityRole="button"
          onPress={onBack}
          testID="housegains.join.back"
        >
          <Ionicons color={tokens.text} name="chevron-back" size={28} />
        </MotionPressable>
        <ScreenTitle
          title={t('housegains.screens.join.title')}
          description={t('housegains.screens.join.description')}
        />

        {localPreview ? (
          <Card change={localPreview.name} style={{ alignItems: 'center', gap: 11, padding: 18 }}>
            <View
              style={{
                alignItems: 'center',
                backgroundColor: localPreview.color,
                borderRadius: 18,
                height: 72,
                justifyContent: 'center',
                width: 72,
              }}
            >
              <HouseGainsGlyph color={tokens.text} icon={localPreview.icon} size={30} />
            </View>
            <Label variant="title">{localPreview.name}</Label>
            <Label style={{ textAlign: 'center' }}>
              {t('housegains.screens.join.householdPreview', {
                creator: localPreview.members[0]?.name ?? '',
                members: localPreview.members.length,
                chores: choreCount,
              })}
            </Label>
            <View style={{ flexDirection: 'row' }}>
              {localPreview.members.map((member) => (
                <MemberBadge
                  accessibilityLabel={member.name}
                  color={member.color}
                  initials={member.initials}
                  key={member.id}
                  size={36}
                />
              ))}
            </View>
          </Card>
        ) : codeIsValid ? (
          <StateView>
            <Label variant="caption">{t('housegains.screens.join.previewAfterJoining')}</Label>
          </StateView>
        ) : null}

        <StateView
          change={[inviteDelivery, incoming, codeIsValid, joining].join(':')}
          style={{ gap: 9 }}
        >
          <Label variant="eyebrow">{t('housegains.screens.join.codeLabel')}</Label>
          <View style={{ height: 58, position: 'relative' }}>
            {/* The opaque row covers native glyphs while the input stays focusable underneath. */}
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              pointerEvents="none"
              style={{ backgroundColor: tokens.canvas, flexDirection: 'row', gap: 6, zIndex: 1 }}
              testID="housegains.join.codeCells"
            >
              {Array.from({ length: 6 }, (_, index) => (
                <View
                  key={index}
                  style={{
                    alignItems: 'center',
                    backgroundColor: tokens.surface,
                    borderColor: tokens.border,
                    borderRadius: 12,
                    borderWidth: tokens.borderWidth,
                    flex: 1,
                    height: 54,
                    justifyContent: 'center',
                  }}
                >
                  <Label
                    style={{
                      color: tokens.text,
                      fontFamily: tokens.typography.mono,
                      fontSize: lettering.inviteCode,
                      fontWeight: '900',
                    }}
                  >
                    {code[index] ?? ''}
                  </Label>
                </View>
              ))}
            </View>
            <TextInput
              accessibilityHint={t('housegains.screens.join.codeHint')}
              accessibilityLabel={t('housegains.screens.join.codeLabel')}
              autoCapitalize="characters"
              autoCorrect={false}
              caretHidden
              maxLength={6}
              onChangeText={(text) =>
                editCode(
                  text
                    .toUpperCase()
                    .replace(/[^A-HJ-NP-Z2-9]/g, '')
                    .slice(0, 6),
                )
              }
              style={{
                backgroundColor: 'transparent',
                color: 'transparent',
                fontSize: lettering.inviteCode,
                height: 54,
                left: 0,
                letterSpacing: 22,
                padding: 0,
                position: 'absolute',
                right: 0,
                textAlign: 'center',
                top: 0,
                width: '100%',
              }}
              testID="housegains.join.codeInput"
              value={code}
            />
          </View>
        </StateView>

        {badLink || joinError ? (
          <Card
            change={joinError ?? badLink}
            accessibilityRole="alert"
            style={{ borderColor: tokens.danger }}
            testID="housegains.join.error"
          >
            <Label style={{ color: errorColor }}>
              {badLink ? t('housegains.screens.join.invalidCode') : joinError}
            </Label>
          </Card>
        ) : null}
        {scannerError ? (
          <StateView>
            <Label style={{ color: errorColor }}>
              {t('housegains.screens.join.scanUnavailable')}
            </Label>
          </StateView>
        ) : null}

        <Button
          onPress={() => void startScan()}
          title={t('housegains.screens.join.scanQr')}
          variant="outline"
        />
        <View style={{ flex: 1 }} />
        <Button
          disabled={!codeIsValid || joining}
          onPress={() => void submit()}
          testID="housegains.join.submit"
          title={t('housegains.screens.join.joinButton')}
        />
      </Screen>
      {scanner}
    </>
  );
}
