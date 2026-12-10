import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Flame, Heart, Sparkles } from 'lucide-react-native';

import { useI18n } from '@/i18n';
import { scalePx } from '../../../hooks/useViewport';
import {
  CHART_RUN_CORRECT_TO_HEAL,
  CHART_RUN_MAX_HEARTS,
  CHART_RUN_STARTING_HEARTS,
} from '../../../services/scoring';
import type { ChartRunDifficultyTierId } from '../../../services/types';

interface HeartsHudProps {
  hearts: number;
  startingHearts?: number;
  maxHearts?: number;
  heartRecoveryProgress: number;
  recoveryTarget?: number;
  difficultyTierId: ChartRunDifficultyTierId;
  heartLost?: boolean;
  heartRestored?: boolean;
  goldenHeartEarned?: boolean;
  goldenHeartLost?: boolean;
  feedbackEventKey?: number | null;
  desktopScale?: number;
}

const TIER_STYLES: Record<
  ChartRunDifficultyTierId,
  { pill: string; text: string; iconColor: string }
> = {
  warmup: {
    pill: 'border-emerald-400/30 bg-emerald-500/12',
    text: 'text-emerald-300',
    iconColor: '#34D399',
  },
  rising: {
    pill: 'border-sky-400/30 bg-sky-500/12',
    text: 'text-sky-300',
    iconColor: '#38BDF8',
  },
  veteran: {
    pill: 'border-violet-400/35 bg-violet-500/15',
    text: 'text-violet-300',
    iconColor: '#A78BFA',
  },
  tight: {
    pill: 'border-amber-400/35 bg-amber-500/15',
    text: 'text-amber-300',
    iconColor: '#FBBF24',
  },
  razor: {
    pill: 'border-orange-400/40 bg-orange-500/15',
    text: 'text-orange-300',
    iconColor: '#FB923C',
  },
  sudden: {
    pill: 'border-rose-400/45 bg-rose-500/15',
    text: 'text-rose-300',
    iconColor: '#FB7185',
  },
};

interface HeartSlotProps {
  isFilled: boolean;
  isGold: boolean;
  isChargingSlot: boolean;
  justLost: boolean;
  justRestored: boolean;
  eventKey: number | null;
  heartSize: number;
  isDesktop: boolean;
}

function HeartSlot({
  isFilled,
  isGold,
  isChargingSlot,
  justLost,
  justRestored,
  eventKey,
  heartSize,
  isDesktop,
}: HeartSlotProps) {
  const slotOpacity = useSharedValue(1);
  const iconScale = useSharedValue(1);
  const ringScale = useSharedValue(0.8);
  const ringOpacity = useSharedValue(0);
  const floatY = useSharedValue(0);
  const floatOpacity = useSharedValue(0);

  useEffect(() => {
    if (eventKey === null) return;

    if (justRestored) {
      slotOpacity.value = 1;
      // Inflating balloon swell + bouncy lock-in (extra dramatic for surprise gold heart!)
      iconScale.value = isGold ? 0.22 : 0.32;
      iconScale.value = withSequence(
        withTiming(isGold ? 1.5 : 1.42, { duration: 310, easing: Easing.out(Easing.cubic) }),
        withSpring(1, { damping: 7, stiffness: 210 })
      );

      // Expanding glowing halo ring
      ringScale.value = 0.7;
      ringOpacity.value = 0.95;
      ringScale.value = withTiming(isGold ? 2.25 : 2.05, {
        duration: 560,
        easing: Easing.out(Easing.quad),
      });
      ringOpacity.value = withTiming(0, { duration: 560, easing: Easing.out(Easing.quad) });

      // Floating "+1" sparkle rising above the restored/golden heart
      floatY.value = 2;
      floatOpacity.value = 1;
      floatY.value = withTiming(-25, { duration: 700, easing: Easing.out(Easing.cubic) });
      floatOpacity.value = withSequence(
        withTiming(1, { duration: 340 }),
        withTiming(0, { duration: 360 })
      );
    } else if (justLost) {
      // Quick pop swell -> snap down (or vanish completely if it was a bonus gold heart)
      iconScale.value = 1;
      if (isGold) {
        iconScale.value = withSequence(
          withTiming(1.38, { duration: 70, easing: Easing.out(Easing.quad) }),
          withTiming(0.05, { duration: 180, easing: Easing.in(Easing.quad) })
        );
        slotOpacity.value = withSequence(
          withTiming(1, { duration: 90 }),
          withTiming(0, { duration: 220 })
        );
      } else {
        slotOpacity.value = 1;
        iconScale.value = withSequence(
          withTiming(1.34, { duration: 65, easing: Easing.out(Easing.quad) }),
          withTiming(0.5, { duration: 95, easing: Easing.in(Easing.quad) }),
          withSpring(1, { damping: 12, stiffness: 240 })
        );
      }

      // Sharp pop-ring burst
      ringScale.value = 0.85;
      ringOpacity.value = 0.92;
      ringScale.value = withTiming(1.85, { duration: 280, easing: Easing.out(Easing.quad) });
      ringOpacity.value = withTiming(0, { duration: 280, easing: Easing.out(Easing.quad) });
    }
  }, [
    eventKey,
    floatOpacity,
    floatY,
    iconScale,
    isGold,
    justLost,
    justRestored,
    ringOpacity,
    ringScale,
    slotOpacity,
  ]);

  const slotAnimatedStyle = useAnimatedStyle(() => ({
    opacity: slotOpacity.value,
  }));

  const iconAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: iconScale.value }],
  }));

  const ringAnimatedStyle = useAnimatedStyle(() => ({
    opacity: ringOpacity.value,
    transform: [{ scale: ringScale.value }],
  }));

  const floatAnimatedStyle = useAnimatedStyle(() => ({
    opacity: floatOpacity.value,
    transform: [{ translateY: floatY.value }],
  }));

  const heartColor = isGold
    ? '#FDE047'
    : isFilled
      ? '#FB7185'
      : isChargingSlot
        ? '#34D399'
        : '#475569';
  const heartFill = isGold ? '#F59E0B' : isFilled ? '#F43F5E' : 'transparent';

  return (
    <View style={{ overflow: 'visible' }} className="relative items-center justify-center">
      {/* Expanding Halo / Pop Burst Ring */}
      <Animated.View
        pointerEvents="none"
        style={[
          ringAnimatedStyle,
          {
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            borderRadius: 12,
            borderWidth: 2,
            borderColor: isGold ? '#FBBF24' : justRestored ? '#34D399' : '#FB7185',
            backgroundColor: isGold
              ? 'rgba(251, 191, 36, 0.28)'
              : justRestored
                ? 'rgba(52, 211, 153, 0.22)'
                : 'rgba(244, 63, 94, 0.22)',
          },
        ]}
      />

      {/* Floating +1 Sparkle on Restore / Surprise Gold Heart */}
      <Animated.View
        pointerEvents="none"
        style={[
          floatAnimatedStyle,
          {
            position: 'absolute',
            top: -12,
            zIndex: 30,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 2,
            borderRadius: 9999,
            borderWidth: 1,
            borderColor: isGold ? 'rgba(254, 240, 138, 0.9)' : 'rgba(110, 231, 183, 0.75)',
            backgroundColor: isGold ? '#F59E0B' : '#10B981',
            paddingHorizontal: 6,
            paddingVertical: 2,
          },
        ]}>
        <Sparkles size={9} color={isGold ? '#451A03' : '#052E16'} />
        <Text className={`text-[10px] font-black ${isGold ? 'text-[#451A03]' : 'text-[#052E16]'}`}>
          +1
        </Text>
      </Animated.View>

      {/* Heart Slot Box */}
      <Animated.View style={slotAnimatedStyle}>
        <View
          className={`items-center justify-center rounded-xl border ${
            isDesktop ? 'p-1.5' : 'p-1.5'
          } ${
            isGold
              ? 'border-amber-400/80 bg-amber-500/20'
              : justRestored
                ? 'border-emerald-400/80 bg-emerald-500/20'
                : isFilled
                  ? 'border-rose-400/45 bg-rose-500/15'
                  : isChargingSlot
                    ? 'border-emerald-400/35 bg-emerald-500/10'
                    : 'border-slate-700/80 bg-[#090D16]'
          }`}>
          <Animated.View style={iconAnimatedStyle}>
            <Heart size={heartSize} color={heartColor} fill={heartFill} strokeWidth={2.2} />
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
}

export function HeartsHud({
  hearts,
  startingHearts = CHART_RUN_STARTING_HEARTS,
  maxHearts = CHART_RUN_MAX_HEARTS,
  heartRecoveryProgress,
  recoveryTarget = CHART_RUN_CORRECT_TO_HEAL,
  difficultyTierId,
  heartLost = false,
  heartRestored = false,
  goldenHeartEarned = false,
  goldenHeartLost = false,
  feedbackEventKey = null,
  desktopScale,
}: HeartsHudProps) {
  const { t } = useI18n();
  const isDesktop = typeof desktopScale === 'number';
  const scale = desktopScale ?? 1;

  const shakeX = useSharedValue(0);

  useEffect(() => {
    if (!heartLost || feedbackEventKey === null) return;
    shakeX.value = withSequence(
      withTiming(-5, { duration: 45 }),
      withTiming(5, { duration: 45 }),
      withTiming(-3, { duration: 45 }),
      withTiming(3, { duration: 45 }),
      withTiming(0, { duration: 45 })
    );
  }, [feedbackEventKey, heartLost, shakeX]);

  const rowShakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }],
  }));

  const tierStyle = TIER_STYLES[difficultyTierId];
  const tierLabel = t.chartRun.difficultyTiers[difficultyTierId];
  const canGainHeart = hearts > 0 && hearts < maxHearts;
  const isRecoveringBaseHeart = hearts < startingHearts && hearts > 0;
  const isAtMaxHearts = hearts >= maxHearts;
  const heartSize = isDesktop ? scalePx(21, scale, 18, 25) : 16;

  // Never show empty placeholder slots for golden bonus hearts (#4 and #5).
  // Keep a just-popped golden heart visible for the brief feedback pop animation before removing it.
  const displayedHeartSlots = Math.max(
    startingHearts,
    heartLost && goldenHeartLost ? hearts + 1 : hearts
  );

  const lostSlotIndex = heartLost ? hearts : -1;
  const restoredSlotIndex = heartRestored ? hearts - 1 : -1;

  return (
    <View
      style={[
        { overflow: 'visible' },
        isDesktop
          ? {
              paddingHorizontal: scalePx(16, scale, 14, 22),
              paddingVertical: scalePx(9, scale, 8, 12),
            }
          : undefined,
      ]}
      className={
        isDesktop
          ? 'flex-row flex-nowrap items-center justify-between gap-3 rounded-2xl border border-[#1E293B] bg-[#111827]/95'
          : 'flex-row flex-nowrap items-center justify-between gap-2 rounded-2xl border border-[#1E293B] bg-[#111827]/95 px-2.5 py-2'
      }>
      {/* Left: Hearts Row + Inline 5-pip Progress Controls on ONE single horizontal line */}
      <View
        style={{
          overflow: 'visible',
          flexDirection: 'row',
          flexWrap: 'nowrap',
          alignItems: 'center',
          gap: isDesktop ? 14 : 8,
        }}
        className="min-w-0 flex-1">
        <Animated.View
          accessible
          accessibilityLabel={t.chartRun.heartsA11y(hearts, maxHearts)}
          style={[
            rowShakeStyle,
            {
              overflow: 'visible',
              flexDirection: 'row',
              flexWrap: 'nowrap',
              alignItems: 'center',
              flexShrink: 0,
              gap: isDesktop ? 9 : 6,
            },
          ]}>
          {Array.from({ length: displayedHeartSlots }, (_, idx) => {
            const isGoldSlot = idx >= startingHearts;
            const isFilled = idx < hearts || (isGoldSlot && idx === lostSlotIndex);
            const isChargingSlot = !isGoldSlot && !isFilled && idx === hearts && isRecoveringBaseHeart;
            return (
              <HeartSlot
                key={idx}
                isFilled={isFilled}
                isGold={isGoldSlot}
                isChargingSlot={isChargingSlot}
                justLost={idx === lostSlotIndex}
                justRestored={idx === restoredSlotIndex}
                eventKey={feedbackEventKey}
                heartSize={heartSize}
                isDesktop={isDesktop}
              />
            );
          })}
        </Animated.View>

        {/* Inline 5-pip Progress (active immediately even at 3 hearts!) / Surprise Gold Toast */}
        {heartRestored ? (
          <View
            className={`min-w-0 shrink flex-row items-center gap-1 rounded-full border px-2 py-0.5 ${
              goldenHeartEarned
                ? 'border-amber-400/60 bg-amber-500/20'
                : 'border-emerald-400/50 bg-emerald-500/20'
            }`}>
            <Sparkles
              size={isDesktop ? scalePx(13, scale, 12, 15) : 11}
              color={goldenHeartEarned ? '#FCD34D' : '#34D399'}
            />
            <Text
              style={isDesktop ? { fontSize: scalePx(12, scale, 11, 14) } : undefined}
              className={
                isDesktop
                  ? `shrink font-extrabold uppercase tracking-wider ${
                      goldenHeartEarned ? 'text-amber-200' : 'text-emerald-200'
                    }`
                  : `shrink text-[10px] font-extrabold uppercase tracking-wider ${
                      goldenHeartEarned ? 'text-amber-200' : 'text-emerald-200'
                    }`
              }
              numberOfLines={1}>
              {goldenHeartEarned
                ? t.chartRun.goldHeartEarnedToast
                : t.chartRun.heartRestoredToast}
            </Text>
          </View>
        ) : canGainHeart ? (
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'nowrap',
              alignItems: 'center',
              gap: isDesktop ? 8 : 5,
            }}
            className="min-w-0">
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'nowrap',
                alignItems: 'center',
                gap: isDesktop ? 4 : 2,
                flexShrink: 0,
              }}>
              {Array.from({ length: recoveryTarget }, (_, pipIdx) => {
                const filled = pipIdx < heartRecoveryProgress;
                return (
                  <View
                    key={pipIdx}
                    style={
                      isDesktop
                        ? {
                            width: scalePx(14, scale, 11, 18),
                            height: scalePx(7, scale, 6, 9),
                          }
                        : undefined
                    }
                    className={`${isDesktop ? 'rounded-full' : 'h-1.5 w-2 rounded-full'} ${
                      filled ? 'bg-emerald-400' : 'bg-slate-700/90'
                    }`}
                  />
                );
              })}
            </View>
            <Text
              style={
                isDesktop
                  ? { fontSize: scalePx(12, scale, 11, 14), fontVariant: ['tabular-nums'] }
                  : { fontVariant: ['tabular-nums'] }
              }
              className={
                isDesktop
                  ? 'shrink font-bold text-emerald-300'
                  : 'shrink text-[10px] font-extrabold text-emerald-300'
              }
              numberOfLines={1}>
              {isDesktop && isRecoveringBaseHeart
                ? t.chartRun.heartRecoveryLabel(heartRecoveryProgress, recoveryTarget)
                : `${heartRecoveryProgress}/${recoveryTarget}`}
            </Text>
          </View>
        ) : isAtMaxHearts ? (
          <View className="shrink-0 flex-row items-center gap-1 rounded-full border border-amber-400/45 bg-amber-500/15 px-2 py-0.5">
            <Sparkles size={isDesktop ? scalePx(12, scale, 11, 14) : 10} color="#FCD34D" />
            <Text
              style={isDesktop ? { fontSize: scalePx(11, scale, 10, 13) } : undefined}
              className={
                isDesktop
                  ? 'font-extrabold uppercase tracking-wider text-amber-200'
                  : 'hidden text-[10px] font-extrabold uppercase tracking-wider text-amber-200 sm:flex'
              }
              numberOfLines={1}>
              {t.chartRun.maxHeartsLabel}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Right: Dynamic Difficulty Tier Indicator */}
      <View
        className={`shrink-0 flex-row items-center gap-1 rounded-full border px-2 py-0.5 ${tierStyle.pill}`}>
        <Flame size={isDesktop ? scalePx(13, scale, 12, 15) : 11} color={tierStyle.iconColor} />
        <Text
          style={isDesktop ? { fontSize: scalePx(12, scale, 11, 14) } : undefined}
          className={
            isDesktop
              ? `font-extrabold uppercase tracking-wider ${tierStyle.text}`
              : `text-[10px] font-extrabold uppercase tracking-wider ${tierStyle.text}`
          }
          numberOfLines={1}>
          {tierLabel}
        </Text>
      </View>
    </View>
  );
}
