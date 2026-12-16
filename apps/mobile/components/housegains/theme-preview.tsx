import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { getThemeTokens, type AppearanceTokens, type ThemeId } from '@/features/appearance';
import { palette, lettering } from '@/features/appearance/artwork';
import { useHouseGainsTranslation } from '@/localization/housegains';
import type { ReactNode } from 'react';

type PreviewVariant = 'card' | 'phone';

type ThemePreviewProps = {
  themeId: ThemeId;
  tokens?: AppearanceTokens;
  variant?: PreviewVariant;
  styleId?: string;
  style?: StyleProp<ViewStyle>;
};

function previewContainerStyle(
  tokens: AppearanceTokens,
  variant: PreviewVariant,
): StyleProp<ViewStyle> {
  return variant === 'phone'
    ? [styles.preview, styles.phonePreview, { backgroundColor: tokens.canvas }]
    : [styles.preview, { backgroundColor: tokens.canvas, padding: 13 }];
}

function MiniText({
  children,
  style,
  lines = 1,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  lines?: number;
}) {
  return (
    <Text allowFontScaling={false} numberOfLines={lines} style={style}>
      {children}
    </Text>
  );
}

type CompositionProps = { tokens: AppearanceTokens; variant: PreviewVariant };

function ArcadePreview({ tokens, variant }: CompositionProps) {
  const { t } = useHouseGainsTranslation();
  const phone = variant === 'phone';
  return (
    <View style={previewContainerStyle(tokens, variant)}>
      <View style={styles.headerRow}>
        <View style={[styles.arcadeAvatar, { backgroundColor: tokens.primary }]}>
          <MiniText style={[styles.initials, { color: tokens.onPrimary }]}>
            {t('housegains.preview.member_initials')}
          </MiniText>
        </View>
        <View style={styles.flexOne}>
          <MiniText style={[styles.memberName, { color: tokens.text }]}>
            {t('housegains.preview.member_name')}
          </MiniText>
          <MiniText style={[styles.level, { color: tokens.muted }]}>
            {t('housegains.preview.level')}
          </MiniText>
        </View>
        <View style={[styles.arcadeStreak, { borderColor: tokens.accent }]}>
          <MiniText style={[styles.streakGlyph, { color: tokens.accent }]}>🔥</MiniText>
          <MiniText style={[styles.streakText, { color: tokens.text }]}>
            {t('housegains.preview.streak')}
          </MiniText>
        </View>
      </View>

      <View
        style={[
          styles.arcadeScore,
          { backgroundColor: tokens.surface, borderColor: tokens.border },
        ]}
      >
        <MiniText style={[styles.overline, { color: tokens.muted }]}>
          {t('housegains.preview.week')}
        </MiniText>
        <View style={styles.scoreLine}>
          <MiniText style={[styles.arcadeNumber, { color: tokens.primary }]}>320</MiniText>
          <MiniText style={[styles.scoreUnit, { color: tokens.muted }]}>
            {t('housegains.preview.points_unit')}
          </MiniText>
        </View>
        <View style={styles.progressSegments}>
          {Array.from({ length: 10 }, (_, index) => (
            <View
              key={index}
              style={{
                flex: 1,
                height: 7,
                borderRadius: 4,
                marginRight: index === 9 ? 0 : 3,
                backgroundColor: index < 8 ? tokens.primary : palette.arcadeRim,
              }}
            />
          ))}
        </View>
        <View style={[styles.arcadeCallout, { backgroundColor: palette.arcadeWell }]}>
          <MiniText style={[styles.rankNumber, { color: tokens.text }]}>#2</MiniText>
          <MiniText lines={2} style={[styles.calloutText, { color: tokens.text }]}>
            {t('housegains.preview.arcade_delta', {
              member: t('housegains.preview.member_rafa'),
              lead: 45,
              pointsToPass: 46,
            })}
          </MiniText>
        </View>
      </View>

      <View style={styles.sectionHeading}>
        <MiniText style={[styles.sectionTitle, { color: tokens.text }]}>
          {t('housegains.preview.arcade_tasks')}
        </MiniText>
        <MiniText style={[styles.count, { color: tokens.muted }]}>
          {t('housegains.preview.done_count', { done: 2, total: 5 })}
        </MiniText>
      </View>
      <View style={styles.taskStack}>
        <View
          style={[
            styles.arcadeTask,
            { borderColor: tokens.border, backgroundColor: tokens.surface },
          ]}
        >
          <View style={[styles.check, { backgroundColor: tokens.success }]}>
            <MiniText style={[styles.checkGlyph, { color: tokens.onPrimary }]}>✓</MiniText>
          </View>
          <View style={styles.flexOne}>
            <MiniText style={[styles.taskName, styles.struck, { color: tokens.muted }]}>
              {t('housegains.preview.task_recycling')}
            </MiniText>
            <MiniText style={[styles.taskSub, { color: tokens.muted }]}>
              {t('housegains.preview.task_done_time')}
            </MiniText>
          </View>
          <MiniText style={[styles.xp, { color: tokens.primary }]}>+15</MiniText>
        </View>
        <View
          style={[
            styles.arcadeTask,
            styles.activeQuest,
            { borderColor: tokens.primary, backgroundColor: tokens.surface },
          ]}
        >
          <View style={[styles.emptyCheck, { borderColor: palette.arcadeMuted }]} />
          <View style={styles.flexOne}>
            <MiniText style={[styles.taskName, { color: tokens.text }]}>
              {t('housegains.preview.task_dishes')}
            </MiniText>
            <MiniText style={[styles.taskSub, { color: tokens.muted }]}>
              {t('housegains.preview.task_dishes_hint')}
            </MiniText>
          </View>
          <View style={[styles.xpBadge, { backgroundColor: tokens.primary }]}>
            <MiniText style={[styles.xpBadgeText, { color: tokens.onPrimary }]}>+20</MiniText>
          </View>
        </View>
        {phone ? (
          <>
            <View
              style={[
                styles.arcadeTask,
                { borderColor: tokens.border, backgroundColor: tokens.surface },
              ]}
            >
              <View style={[styles.emptyCheck, { borderColor: palette.arcadeMuted }]} />
              <View style={styles.flexOne}>
                <MiniText style={[styles.taskName, { color: tokens.text }]}>
                  {t('housegains.preview.task_vacuum')}
                </MiniText>
                <MiniText style={[styles.taskSub, { color: tokens.muted }]}>
                  {t('housegains.preview.task_vacuum_hint')}
                </MiniText>
              </View>
              <View style={[styles.xpBadge, { backgroundColor: tokens.primary }]}>
                <MiniText style={[styles.xpBadgeText, { color: tokens.onPrimary }]}>+25</MiniText>
              </View>
            </View>
            <View
              style={[
                styles.arcadeTask,
                { borderColor: tokens.border, backgroundColor: tokens.surface },
              ]}
            >
              <View style={[styles.emptyCheck, { borderColor: palette.arcadeMuted }]} />
              <View style={styles.flexOne}>
                <MiniText style={[styles.taskName, { color: tokens.text }]}>
                  {t('housegains.preview.task_plants')}
                </MiniText>
                <MiniText style={[styles.taskSub, { color: tokens.muted }]}>
                  {t('housegains.preview.bounty_hint')}
                </MiniText>
              </View>
              <View style={[styles.ctaPill, { borderWidth: 1, borderColor: tokens.accent }]}>
                <MiniText style={[styles.ctaText, { color: tokens.accent }]}>
                  {t('housegains.preview.claim')}
                </MiniText>
              </View>
            </View>
          </>
        ) : null}
      </View>
      <MiniDock themeId="arcade" tokens={tokens} variant={variant} />
    </View>
  );
}

function StickerPreview({ tokens, variant }: CompositionProps) {
  const { t } = useHouseGainsTranslation();
  const phone = variant === 'phone';
  return (
    <View style={previewContainerStyle(tokens, variant)}>
      <View style={styles.stickerHeader}>
        <View style={styles.flexOne}>
          <MiniText style={[styles.houseName, { color: tokens.text }]}>
            {t('housegains.preview.home_name')}
          </MiniText>
          <MiniText style={[styles.stickerGreeting, { color: tokens.text }]}>
            {t('housegains.preview.sticker_greeting', {
              name: t('housegains.preview.member_name'),
            })}
          </MiniText>
        </View>
        <View
          style={[
            styles.streakSticker,
            { backgroundColor: tokens.accent, borderColor: tokens.border },
          ]}
        >
          <MiniText style={[styles.stickerStreak, { color: tokens.text }]}>
            🔥 {t('housegains.preview.streak')}
          </MiniText>
        </View>
      </View>

      <View style={styles.hardShadowWrap}>
        <View style={[styles.hardShadow, { backgroundColor: tokens.border, borderRadius: 18 }]} />
        <View
          style={[
            styles.stickerScore,
            { backgroundColor: palette.stickerLink, borderColor: tokens.border },
          ]}
        >
          <MiniText style={styles.pointsWhite}>{t('housegains.preview.points')}</MiniText>
          <MiniText style={styles.stickerNumber}>320</MiniText>
          <View style={styles.stickerProgressOuter}>
            <View style={[styles.stickerProgress, { backgroundColor: tokens.accent }]} />
          </View>
          <MiniText lines={2} style={styles.stickerDelta}>
            {t('housegains.preview.sticker_delta', {
              member: t('housegains.preview.member_rafa'),
              pointsToPass: 46,
            })}
          </MiniText>
        </View>
        <View
          style={[
            styles.rankSticker,
            { backgroundColor: tokens.success, borderColor: tokens.border },
          ]}
        >
          <MiniText style={[styles.rankStickerLabel, { color: tokens.text }]}>
            {t('housegains.preview.rank')}
          </MiniText>
          <MiniText style={[styles.rankStickerValue, { color: tokens.text }]}>#2</MiniText>
        </View>
      </View>

      <View style={styles.sectionHeading}>
        <MiniText style={[styles.stickerTaskHeading, { color: tokens.text }]}>
          {t('housegains.preview.sticker_tasks')}
        </MiniText>
        <MiniText style={[styles.count, { color: tokens.text }]}>
          {t('housegains.preview.done_count', { done: 2, total: 5 })}
        </MiniText>
      </View>
      <View style={styles.taskStack}>
        <View
          style={[
            styles.stickerTask,
            { backgroundColor: tokens.success, borderColor: tokens.border },
          ]}
        >
          <View style={[styles.stickerCheck, { backgroundColor: tokens.text }]}>
            <MiniText style={[styles.stickerCheckGlyph, { color: tokens.success }]}>✓</MiniText>
          </View>
          <MiniText
            lines={2}
            style={[styles.taskName, styles.struck, styles.flexOne, { color: tokens.text }]}
          >
            {t('housegains.preview.task_recycling')}
          </MiniText>
          <MiniText style={[styles.xp, { color: tokens.text }]}>+15</MiniText>
        </View>
        <View
          style={[
            styles.stickerTask,
            { backgroundColor: tokens.surface, borderColor: tokens.border },
          ]}
        >
          <View style={[styles.stickerEmpty, { borderColor: tokens.border }]} />
          <MiniText lines={2} style={[styles.taskName, styles.flexOne, { color: tokens.text }]}>
            {t('housegains.preview.task_dishes')}
          </MiniText>
          <View
            style={[
              styles.stickerXp,
              { backgroundColor: tokens.accent, borderColor: tokens.border },
            ]}
          >
            <MiniText style={[styles.stickerXpText, { color: tokens.text }]}>+20</MiniText>
          </View>
        </View>
        {phone ? (
          <>
            <View
              style={[
                styles.stickerTask,
                { backgroundColor: tokens.surface, borderColor: tokens.border },
              ]}
            >
              <View style={[styles.stickerEmpty, { borderColor: tokens.border }]} />
              <View style={styles.flexOne}>
                <MiniText lines={2} style={[styles.taskName, { color: tokens.text }]}>
                  {t('housegains.preview.task_vacuum')}
                </MiniText>
                <MiniText style={[styles.taskSub, { color: tokens.muted }]}>
                  {t('housegains.preview.task_vacuum_hint')}
                </MiniText>
              </View>
              <View
                style={[
                  styles.stickerXp,
                  { backgroundColor: tokens.accent, borderColor: tokens.border },
                ]}
              >
                <MiniText style={[styles.stickerXpText, { color: tokens.text }]}>+25</MiniText>
              </View>
            </View>
            <View
              style={[
                styles.stickerTask,
                { backgroundColor: tokens.surface, borderColor: tokens.border },
              ]}
            >
              <View style={[styles.stickerEmpty, { borderColor: tokens.border }]} />
              <View style={styles.flexOne}>
                <MiniText lines={2} style={[styles.taskName, { color: tokens.text }]}>
                  {t('housegains.preview.task_plants')}
                </MiniText>
                <MiniText style={[styles.taskSub, { color: tokens.muted }]}>
                  {t('housegains.preview.bounty_hint')}
                </MiniText>
              </View>
              <View
                style={[
                  styles.ctaPill,
                  {
                    borderWidth: 2,
                    borderColor: tokens.border,
                    backgroundColor: tokens.primary,
                  },
                ]}
              >
                <MiniText style={[styles.ctaText, { color: tokens.onPrimary }]}>
                  {t('housegains.preview.grab_it')}
                </MiniText>
              </View>
            </View>
          </>
        ) : null}
      </View>
      <MiniDock themeId="sticker" tokens={tokens} variant={variant} />
    </View>
  );
}

function SoftPreview({ tokens, variant }: CompositionProps) {
  const { t } = useHouseGainsTranslation();
  const phone = variant === 'phone';
  const ringCircumference = 2 * Math.PI * 29;
  return (
    <View style={previewContainerStyle(tokens, variant)}>
      <View style={styles.softHeader}>
        <View style={styles.flexOne}>
          <MiniText style={[styles.softGreeting, { color: tokens.text }]}>
            {t('housegains.preview.greeting')}
          </MiniText>
          <MiniText style={[styles.softName, { color: tokens.text }]}>
            {t('housegains.preview.member_name')}
          </MiniText>
        </View>
        <View style={[styles.softAvatar, { backgroundColor: palette.peach }]}>
          <MiniText style={[styles.softAvatarText, { color: palette.clay }]}>
            {t('housegains.preview.member_initials')}
          </MiniText>
        </View>
      </View>

      <View style={[styles.softScore, { backgroundColor: tokens.surface }]}>
        <View style={styles.ringWrap}>
          <Svg width={74} height={74} viewBox="0 0 74 74" accessibilityElementsHidden>
            <Circle cx="37" cy="37" r="29" fill="none" stroke={palette.lavender} strokeWidth="8" />
            <Circle
              cx="37"
              cy="37"
              r="29"
              fill="none"
              stroke={tokens.primary}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={`${ringCircumference * 0.8} ${ringCircumference}`}
              transform="rotate(-90 37 37)"
            />
          </Svg>
          <View style={styles.ringCenter}>
            <MiniText style={[styles.softNumber, { color: tokens.text }]}>320</MiniText>
            <MiniText style={[styles.ringCaption, { color: tokens.muted }]}>
              {t('housegains.preview.points_fraction', { goal: 400 })}
            </MiniText>
          </View>
        </View>
        <View style={styles.softScoreDetails}>
          <MiniText style={[styles.softGoal, { color: tokens.muted }]}>
            {t('housegains.preview.goal')}
          </MiniText>
          <MiniText style={[styles.softGoalProgress, { color: tokens.text }]}>
            {t('housegains.preview.goal_progress', { percent: 80 })}
          </MiniText>
          <View style={[styles.softStreak, { backgroundColor: palette.oatmeal }]}>
            <MiniText style={[styles.softStreakGlyph, { color: palette.honey }]}>🔥</MiniText>
            <MiniText style={[styles.softStreakText, { color: palette.cocoa }]}>
              {t('housegains.preview.streak')}
            </MiniText>
          </View>
        </View>
      </View>

      <View style={styles.memberChips}>
        <MemberChip
          name={t('housegains.preview.member_rafa')}
          points={365}
          fill={palette.mint}
          tokens={tokens}
        />
        <MemberChip
          name={t('housegains.preview.you')}
          points={320}
          fill={palette.violet}
          active
          tokens={tokens}
        />
        <MemberChip
          name={t('housegains.preview.member_bia')}
          points={290}
          fill={palette.coral}
          tokens={tokens}
        />
        <MemberChip
          name={t('housegains.preview.member_thiago')}
          points={140}
          fill={palette.sky}
          tokens={tokens}
        />
      </View>

      <View style={styles.sectionHeading}>
        <MiniText style={[styles.softTaskHeading, { color: tokens.text }]}>
          {t('housegains.preview.soft_tasks')}
        </MiniText>
        <MiniText style={[styles.count, { color: tokens.muted }]}>
          {t('housegains.preview.done_count', { done: 2, total: 5 })}
        </MiniText>
      </View>
      <View style={styles.taskStack}>
        <View style={[styles.softTask, { backgroundColor: tokens.surface }]}>
          <View style={[styles.softCheck, { backgroundColor: tokens.primary }]}>
            <MiniText style={[styles.checkGlyph, { color: palette.white }]}>✓</MiniText>
          </View>
          <MiniText
            lines={2}
            style={[styles.taskName, styles.struck, styles.flexOne, { color: tokens.muted }]}
          >
            {t('housegains.preview.task_recycling')}
          </MiniText>
          <MiniText style={[styles.xp, { color: tokens.muted }]}>+15</MiniText>
        </View>
        <View style={[styles.softTask, { backgroundColor: tokens.surface }]}>
          <View style={[styles.softEmpty, { borderColor: palette.softOutline }]} />
          <View style={styles.flexOne}>
            <MiniText lines={1} style={[styles.taskName, { color: tokens.text }]}>
              {t('housegains.preview.task_dishes')}
            </MiniText>
            <MiniText style={[styles.taskSub, { color: tokens.muted }]}>
              {t('housegains.preview.task_dishes_hint')}
            </MiniText>
          </View>
          <MiniText
            style={[styles.softXp, { color: tokens.primary, backgroundColor: palette.softBadge }]}
          >
            +20
          </MiniText>
        </View>
        {phone ? (
          <>
            <View style={[styles.softTask, { backgroundColor: tokens.surface }]}>
              <View style={[styles.softEmpty, { borderColor: palette.softOutline }]} />
              <View style={styles.flexOne}>
                <MiniText lines={1} style={[styles.taskName, { color: tokens.text }]}>
                  {t('housegains.preview.task_vacuum')}
                </MiniText>
                <MiniText style={[styles.taskSub, { color: tokens.muted }]}>
                  {t('housegains.preview.task_vacuum_hint')}
                </MiniText>
              </View>
              <MiniText
                style={[
                  styles.softXp,
                  { color: tokens.primary, backgroundColor: palette.softBadge },
                ]}
              >
                +25
              </MiniText>
            </View>
            <View style={[styles.softTask, { backgroundColor: tokens.surface }]}>
              <View style={[styles.softEmpty, { borderColor: palette.softOutline }]} />
              <View style={styles.flexOne}>
                <MiniText lines={1} style={[styles.taskName, { color: tokens.text }]}>
                  {t('housegains.preview.task_plants')}
                </MiniText>
                <MiniText style={[styles.taskSub, { color: tokens.muted }]}>
                  {t('housegains.preview.bounty_hint')}
                </MiniText>
              </View>
              <View style={[styles.ctaPill, { backgroundColor: palette.peach }]}>
                <MiniText style={[styles.ctaText, { color: palette.clay }]}>
                  {t('housegains.preview.claim')}
                </MiniText>
              </View>
            </View>
          </>
        ) : null}
      </View>
      <MiniDock themeId="soft" tokens={tokens} variant={variant} />
    </View>
  );
}

function MemberChip({
  name,
  points,
  fill,
  active = false,
  tokens,
}: {
  name: string;
  points: number;
  fill: string;
  active?: boolean;
  tokens: AppearanceTokens;
}) {
  return (
    <View
      style={[
        styles.memberChip,
        { backgroundColor: fill },
        active ? { borderColor: tokens.primary, borderWidth: 1.5 } : null,
      ]}
    >
      <MiniText style={[styles.memberChipName, { color: tokens.text }]}>{name}</MiniText>
      <MiniText style={[styles.memberChipPoints, { color: tokens.text }]}>{points}</MiniText>
    </View>
  );
}

function MiniDock({
  themeId,
  tokens,
  variant,
}: {
  themeId: ThemeId;
  tokens: AppearanceTokens;
  variant: PreviewVariant;
}) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.dock,
        themeId === 'arcade'
          ? { backgroundColor: palette.arcadeCard, borderColor: palette.arcadePanel }
          : themeId === 'sticker'
            ? {
                backgroundColor: palette.white,
                borderColor: tokens.border,
                borderWidth: 2,
                borderRadius: 15,
              }
            : { backgroundColor: palette.softInk, borderColor: palette.softInk, borderRadius: 24 },
        variant === 'phone' ? { marginTop: 'auto' } : null,
      ]}
    >
      {['⌂', '▧'].map((icon, index) => (
        <MiniText
          key={icon}
          style={[
            styles.dockGlyph,
            { color: index === 0 ? tokens.primary : tokens.muted },
            themeId === 'soft' ? { color: palette.softTrack } : null,
          ]}
        >
          {icon}
        </MiniText>
      ))}
      <View
        style={[
          styles.addDock,
          {
            backgroundColor:
              themeId === 'arcade'
                ? tokens.primary
                : themeId === 'sticker'
                  ? tokens.accent
                  : tokens.primary,
          },
          themeId === 'sticker'
            ? { borderColor: tokens.border, borderWidth: 2, transform: [{ translateY: -4 }] }
            : null,
        ]}
      >
        <MiniText style={[styles.addDockText, { color: tokens.onPrimary }]}>+</MiniText>
      </View>
      {['♜', '♙'].map((icon) => (
        <MiniText
          key={icon}
          style={[
            styles.dockGlyph,
            { color: tokens.muted },
            themeId === 'soft' ? { color: palette.softTrack } : null,
          ]}
        >
          {icon}
        </MiniText>
      ))}
    </View>
  );
}

export function ThemePreview({
  themeId,
  tokens,
  variant = 'card',
  styleId,
  style,
}: ThemePreviewProps) {
  const { t } = useHouseGainsTranslation();
  const resolvedTokens = tokens ?? getThemeTokens(themeId);
  const Preview =
    themeId === 'arcade' ? ArcadePreview : themeId === 'sticker' ? StickerPreview : SoftPreview;
  return (
    <View
      accessible={false}
      testID={`housegains.theme-preview.${styleId ?? themeId}`}
      style={[
        styles.previewFrame,
        variant === 'phone' ? styles.phoneFrame : styles.cardFrame,
        style,
      ]}
      accessibilityLabel={t('housegains.appearance.preview_hint')}
    >
      <Preview tokens={resolvedTokens} variant={variant} />
    </View>
  );
}

const styles = StyleSheet.create({
  previewFrame: {
    overflow: 'hidden',
    borderRadius: 18,
  },
  cardFrame: {
    height: 270,
  },
  phoneFrame: {
    flex: 1,
    borderRadius: 0,
  },
  preview: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: 18,
    justifyContent: 'space-between',
  },
  phonePreview: {
    justifyContent: 'flex-start',
    gap: 10,
    paddingTop: 30,
    paddingBottom: 14,
    paddingHorizontal: 13,
    borderRadius: 0,
  },
  ctaPill: {
    minHeight: 18,
    paddingHorizontal: 6,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    fontSize: lettering.previewLabel,
    lineHeight: 10,
    fontFamily: lettering.bold,
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  arcadeAvatar: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontSize: lettering.micro,
    fontFamily: lettering.bold,
  },
  memberName: {
    fontSize: lettering.eyebrow,
    lineHeight: 15,
    fontFamily: lettering.bold,
  },
  level: {
    marginTop: 1,
    fontSize: lettering.previewLabel,
    lineHeight: 11,
    fontFamily: lettering.medium,
  },
  arcadeStreak: {
    minHeight: 28,
    maxWidth: 122,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 7,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 3,
  },
  streakGlyph: {
    fontSize: lettering.micro,
  },
  streakText: {
    fontSize: lettering.previewCaption,
    lineHeight: 13,
    fontFamily: lettering.bold,
    flexShrink: 1,
  },
  arcadeScore: {
    borderRadius: 13,
    borderWidth: 1,
    padding: 10,
    gap: 3,
  },
  overline: {
    fontSize: lettering.previewLabel,
    lineHeight: 10,
    fontFamily: lettering.bold,
    textTransform: 'uppercase',
  },
  scoreLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  arcadeNumber: {
    fontSize: lettering.softDisplay,
    lineHeight: 34,
    fontFamily: lettering.bold,
    letterSpacing: -1.4,
  },
  scoreUnit: {
    fontSize: lettering.previewCaption,
    fontFamily: lettering.bold,
  },
  progressSegments: {
    flexDirection: 'row',
  },
  arcadeCallout: {
    minHeight: 23,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 4,
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rankNumber: {
    fontSize: lettering.previewCaption,
    lineHeight: 13,
    fontFamily: lettering.bold,
  },
  calloutText: {
    flex: 1,
    fontSize: lettering.previewLabel,
    lineHeight: 10,
    fontFamily: lettering.medium,
  },
  sectionHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    fontSize: lettering.caption,
    lineHeight: 17,
    fontFamily: lettering.bold,
    flexShrink: 1,
  },
  count: {
    fontSize: lettering.previewLabel,
    lineHeight: 11,
    fontFamily: lettering.bold,
  },
  taskStack: {
    gap: 4,
  },
  arcadeTask: {
    minHeight: 33,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderWidth: 1,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  activeQuest: {
    borderWidth: 1.5,
  },
  check: {
    width: 20,
    height: 20,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkGlyph: {
    fontSize: lettering.compact,
    lineHeight: 15,
    fontFamily: lettering.bold,
  },
  emptyCheck: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
  },
  taskName: {
    fontSize: lettering.previewCaption,
    lineHeight: 12,
    fontFamily: lettering.bold,
  },
  taskSub: {
    fontSize: lettering.previewSmall,
    lineHeight: 9,
    fontFamily: lettering.medium,
  },
  struck: {
    textDecorationLine: 'line-through',
  },
  xp: {
    fontSize: lettering.previewCaption,
    lineHeight: 13,
    fontFamily: lettering.bold,
  },
  xpBadge: {
    minWidth: 31,
    paddingHorizontal: 5,
    paddingVertical: 3,
    alignItems: 'center',
    borderRadius: 6,
  },
  xpBadgeText: {
    fontSize: lettering.previewCaption,
    lineHeight: 12,
    fontFamily: lettering.bold,
  },
  dock: {
    height: 30,
    borderWidth: 1,
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 9,
  },
  dockGlyph: {
    fontSize: lettering.eyebrow,
    lineHeight: 16,
  },
  addDock: {
    width: 27,
    height: 27,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addDockText: {
    fontSize: lettering.rank,
    lineHeight: 21,
    fontFamily: lettering.medium,
  },
  stickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  houseName: {
    fontSize: lettering.previewLabel,
    lineHeight: 11,
    fontFamily: lettering.bold,
  },
  stickerGreeting: {
    fontSize: lettering.rank,
    lineHeight: 21,
    fontFamily: lettering.bold,
    letterSpacing: -0.6,
  },
  streakSticker: {
    maxWidth: 120,
    minHeight: 29,
    borderWidth: 2,
    borderRadius: 11,
    paddingHorizontal: 7,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '4deg' }],
  },
  stickerStreak: {
    fontSize: lettering.previewLabel,
    lineHeight: 11,
    fontFamily: lettering.bold,
    flexShrink: 1,
  },
  hardShadowWrap: {
    position: 'relative',
    height: 100,
    marginRight: 4,
    marginBottom: 3,
  },
  hardShadow: {
    ...StyleSheet.absoluteFillObject,
    transform: [{ translateX: 4 }, { translateY: 4 }],
  },
  stickerScore: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 2.5,
    borderRadius: 18,
    padding: 8,
    justifyContent: 'space-between',
  },
  pointsWhite: {
    color: palette.white,
    fontSize: lettering.previewCaption,
    lineHeight: 12,
    fontFamily: lettering.bold,
  },
  stickerNumber: {
    color: palette.white,
    fontSize: lettering.softDisplay,
    lineHeight: 34,
    fontFamily: lettering.bold,
    letterSpacing: -1.1,
  },
  stickerProgressOuter: {
    height: 11,
    backgroundColor: palette.white,
    borderColor: palette.ink,
    borderWidth: 2,
    borderRadius: 8,
    overflow: 'hidden',
  },
  stickerProgress: {
    width: '80%',
    height: '100%',
  },
  stickerDelta: {
    color: palette.white,
    fontSize: lettering.previewLabel,
    lineHeight: 10,
    fontFamily: lettering.bold,
    maxWidth: '88%',
  },
  rankSticker: {
    position: 'absolute',
    top: -10,
    right: 20,
    width: 41,
    height: 41,
    borderWidth: 2,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '8deg' }],
  },
  rankStickerLabel: {
    fontSize: lettering.previewTiny,
    lineHeight: 8,
    fontFamily: lettering.bold,
  },
  rankStickerValue: {
    fontSize: lettering.small,
    lineHeight: 16,
    fontFamily: lettering.bold,
  },
  stickerTaskHeading: {
    fontSize: lettering.small,
    lineHeight: 17,
    fontFamily: lettering.bold,
  },
  stickerTask: {
    minHeight: 33,
    borderWidth: 2,
    borderRadius: 12,
    paddingHorizontal: 7,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stickerCheck: {
    width: 20,
    height: 20,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickerCheckGlyph: {
    fontSize: lettering.eyebrow,
    lineHeight: 15,
    fontFamily: lettering.bold,
  },
  stickerEmpty: {
    width: 20,
    height: 20,
    borderRadius: 13,
    borderWidth: 2,
  },
  stickerXp: {
    minWidth: 30,
    minHeight: 23,
    paddingHorizontal: 5,
    borderWidth: 2,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickerXpText: {
    fontSize: lettering.previewCaption,
    lineHeight: 11,
    fontFamily: lettering.bold,
  },
  softHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  softGreeting: {
    fontSize: lettering.compact,
    lineHeight: 14,
    fontFamily: lettering.serif,
  },
  softName: {
    fontSize: lettering.heading,
    lineHeight: 25,
    fontFamily: lettering.serif,
  },
  softAvatar: {
    width: 34,
    height: 34,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  softAvatarText: {
    fontSize: lettering.micro,
    lineHeight: 13,
    fontFamily: lettering.bold,
  },
  softScore: {
    borderRadius: 22,
    paddingHorizontal: 8,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    shadowColor: palette.softHeading,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 1,
  },
  ringWrap: {
    width: 74,
    height: 74,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
  },
  softNumber: {
    fontSize: lettering.previewBody,
    lineHeight: 18,
    fontFamily: lettering.serif,
  },
  ringCaption: {
    fontSize: lettering.previewTiny,
    lineHeight: 8,
    fontFamily: lettering.medium,
  },
  softScoreDetails: {
    flex: 1,
    gap: 3,
  },
  softGoal: {
    fontSize: lettering.previewLabel,
    lineHeight: 11,
    fontFamily: lettering.medium,
  },
  softGoalProgress: {
    fontSize: lettering.eyebrow,
    lineHeight: 16,
    fontFamily: lettering.serif,
  },
  softStreak: {
    alignSelf: 'flex-start',
    minHeight: 19,
    paddingHorizontal: 6,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  softStreakGlyph: {
    fontSize: lettering.previewLabel,
  },
  softStreakText: {
    fontSize: lettering.previewSmall,
    lineHeight: 10,
    fontFamily: lettering.bold,
  },
  memberChips: {
    flexDirection: 'row',
    gap: 4,
  },
  memberChip: {
    flex: 1,
    minHeight: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  memberChipName: {
    fontSize: lettering.previewSmall,
    lineHeight: 9,
    fontFamily: lettering.medium,
  },
  memberChipPoints: {
    fontSize: lettering.previewCaption,
    lineHeight: 12,
    fontFamily: lettering.bold,
  },
  softTaskHeading: {
    fontSize: lettering.previewBody,
    lineHeight: 19,
    fontFamily: lettering.serif,
  },
  softTask: {
    minHeight: 33,
    borderRadius: 13,
    paddingHorizontal: 7,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  softCheck: {
    width: 20,
    height: 20,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  softEmpty: {
    width: 20,
    height: 20,
    borderRadius: 11,
    borderWidth: 1.5,
  },
  softXp: {
    overflow: 'hidden',
    borderRadius: 8,
    paddingHorizontal: 5,
    paddingVertical: 3,
    fontSize: lettering.previewCaption,
    lineHeight: 12,
    fontFamily: lettering.bold,
  },
});
