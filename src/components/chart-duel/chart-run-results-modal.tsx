import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  Check,
  Copy,
  Flame,
  Heart,
  Home,
  Infinity as InfinityIcon,
  MessageSquare,
  RotateCcw,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react-native';

import { useI18n } from '@/i18n';
import { scalePx, useViewport } from '../../../hooks/useViewport';
import { copyTextToClipboard } from '../../../services/clipboard';
import { trackFeatureUsed } from '../../../services/monitoring';

interface ChartRunResultsModalProps {
  visible: boolean;
  score: number;
  highScore: number;
  isNewHighScore: boolean;
  roundsPlayed: number;
  bestStreak: number;
  heartsRestored: number;
  onPlayAgain: () => void;
  onHome: () => void;
  onOpenFeedback?: () => void;
}

export function ChartRunResultsModal({
  visible,
  score,
  highScore,
  isNewHighScore,
  roundsPlayed,
  bestStreak,
  heartsRestored,
  onPlayAgain,
  onHome,
  onOpenFeedback,
}: ChartRunResultsModalProps) {
  const { t, formatNumber } = useI18n();
  const { isDesktop, width, scale } = useViewport();
  const shareContextKey = `${score}:${roundsPlayed}:${highScore}`;
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [manualShareEntry, setManualShareEntry] = useState<{ key: string; text: string } | null>(
    null
  );
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const copied = visible && copiedKey === shareContextKey;
  const manualShareText =
    visible && manualShareEntry?.key === shareContextKey ? manualShareEntry.text : null;

  const badgeScale = useSharedValue(0.75);
  const badgeGlow = useSharedValue(1);

  useEffect(() => {
    if (!visible) return;

    badgeScale.value = 0.72;
    badgeScale.value = withSpring(1, { damping: 10, stiffness: 150 });
    badgeGlow.value = withRepeat(
      withSequence(
        withTiming(1.06, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, [badgeGlow, badgeScale, visible]);

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current !== null) {
        clearTimeout(toastTimeoutRef.current);
      }
    };
  }, []);

  const animatedBadgeStyle = useAnimatedStyle(() => ({
    transform: [{ scale: badgeScale.value * badgeGlow.value }],
  }));

  const accuracy = roundsPlayed > 0 ? Math.round((score / roundsPlayed) * 100) : 0;

  const handleShare = async () => {
    trackFeatureUsed('chart_run_share', {
      score,
      high_score: highScore,
      is_new_high_score: isNewHighScore,
    });

    const shareText = t.chartRun.shareRunMessage({
      formattedScore: formatNumber(score),
      formattedHighScore: formatNumber(highScore),
      roundsPlayed,
      bestStreak,
    });

    const copiedOk = await copyTextToClipboard(shareText);
    if (toastTimeoutRef.current !== null) {
      clearTimeout(toastTimeoutRef.current);
    }

    if (copiedOk) {
      setManualShareEntry(null);
      setCopiedKey(shareContextKey);
      toastTimeoutRef.current = setTimeout(() => setCopiedKey(null), 2400);
    } else {
      setCopiedKey(null);
      setManualShareEntry({ key: shareContextKey, text: shareText });
    }
  };

  const modalMaxWidth = isDesktop ? Math.min(width - 48, scalePx(640, scale, 520, 740)) : 460;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onHome}>
      <View className="flex-1 bg-black/80">
        <ScrollView
          contentContainerClassName="flex-grow items-center justify-center px-4 py-6"
          showsVerticalScrollIndicator={false}>
          <View
            style={{
              width: '100%',
              maxWidth: modalMaxWidth,
              padding: isDesktop ? scalePx(32, scale, 24, 40) : 22,
            }}
            className="rounded-3xl border border-[#2A2E47] bg-[#141625] shadow-2xl">
            {/* Top Badge */}
            <View className="items-center">
              <View className="mb-3 flex-row items-center gap-1.5 rounded-full border border-violet-400/35 bg-violet-500/15 px-3 py-1">
                <InfinityIcon size={13} color="#C4B5FD" />
                <Text className="text-[11px] font-extrabold uppercase tracking-widest text-violet-200">
                  {t.chartRun.gameOverBadge}
                </Text>
              </View>

              {/* Animated Emblem */}
              <Animated.View style={[animatedBadgeStyle, { marginBottom: 12 }]}>
                <View
                  className={`h-20 w-20 items-center justify-center rounded-3xl border-2 ${
                    isNewHighScore
                      ? 'border-amber-400/70 bg-amber-500/20'
                      : 'border-rose-400/50 bg-rose-500/15'
                  }`}>
                  {isNewHighScore ? (
                    <Trophy size={38} color="#FBBF24" />
                  ) : (
                    <Heart size={36} color="#FB7185" />
                  )}
                </View>
              </Animated.View>

              {isNewHighScore && (
                <View className="mb-1.5 flex-row items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/20 px-3 py-0.5">
                  <Sparkles size={12} color="#FCD34D" />
                  <Text className="text-[11px] font-black uppercase tracking-widest text-amber-200">
                    {t.chartRun.newBestBadge}
                  </Text>
                </View>
              )}

              <Text
                style={isDesktop ? { fontSize: scalePx(30, scale, 24, 36) } : undefined}
                className={
                  isDesktop
                    ? 'text-center font-black text-white'
                    : 'text-center text-2xl font-black text-white'
                }>
                {isNewHighScore ? t.chartRun.newHighScoreTitle : t.chartRun.gameOverTitle}
              </Text>
            </View>

            {/* Hero Score + High Score Pair */}
            <View className="mt-5 flex-row gap-3">
              <View className="flex-1 items-center rounded-2xl border border-emerald-400/30 bg-[#0E111E] p-4">
                <Text className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
                  {t.chartRun.finalScoreLabel}
                </Text>
                <Text
                  style={{ fontVariant: ['tabular-nums'] }}
                  className="mt-1 text-4xl font-black text-white">
                  {formatNumber(score)}
                </Text>
              </View>

              <View
                className={`flex-1 items-center rounded-2xl border p-4 ${
                  isNewHighScore
                    ? 'border-amber-400/50 bg-amber-500/10'
                    : 'border-[#1E293B] bg-[#0E111E]'
                }`}>
                <View className="flex-row items-center gap-1">
                  <Trophy size={12} color="#FBBF24" />
                  <Text className="text-[11px] font-extrabold uppercase tracking-widest text-amber-300">
                    {t.chartRun.highScoreLabel}
                  </Text>
                </View>
                <Text
                  style={{ fontVariant: ['tabular-nums'] }}
                  className="mt-1 text-4xl font-black text-amber-300">
                  {formatNumber(highScore)}
                </Text>
              </View>
            </View>

            {/* Secondary Run Stats */}
            <View className="mt-3 flex-row gap-2">
              <View className="flex-1 items-center rounded-2xl border border-[#1E293B] bg-[#0E111E] px-2 py-2.5">
                <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {t.chartRun.roundsSurvivedLabel}
                </Text>
                <Text
                  style={{ fontVariant: ['tabular-nums'] }}
                  className="mt-0.5 text-lg font-black text-slate-100">
                  {formatNumber(roundsPlayed)}
                </Text>
              </View>

              <View className="flex-1 items-center rounded-2xl border border-[#1E293B] bg-[#0E111E] px-2 py-2.5">
                <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {t.chartRun.accuracyLabel}
                </Text>
                <Text
                  style={{ fontVariant: ['tabular-nums'] }}
                  className="mt-0.5 text-lg font-black text-emerald-400">
                  {accuracy}%
                </Text>
              </View>

              <View className="flex-1 items-center rounded-2xl border border-[#1E293B] bg-[#0E111E] px-2 py-2.5">
                <View className="flex-row items-center gap-0.5">
                  <Flame size={10} color="#F59E0B" />
                  <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {t.chartRun.bestStreakLabel}
                  </Text>
                </View>
                <Text
                  style={{ fontVariant: ['tabular-nums'] }}
                  className="mt-0.5 text-lg font-black text-amber-300">
                  {formatNumber(bestStreak)}
                </Text>
              </View>

              <View className="flex-1 items-center rounded-2xl border border-[#1E293B] bg-[#0E111E] px-2 py-2.5">
                <View className="flex-row items-center gap-0.5">
                  <Heart size={10} color="#FB7185" fill="#F43F5E" />
                  <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {t.chartRun.heartsRestoredLabel}
                  </Text>
                </View>
                <Text
                  style={{ fontVariant: ['tabular-nums'] }}
                  className="mt-0.5 text-lg font-black text-rose-300">
                  +{formatNumber(heartsRestored)}
                </Text>
              </View>
            </View>

            {/* Manual Copy Fallback */}
            {manualShareText ? (
              <View className="mt-4 rounded-2xl border border-amber-400/35 bg-amber-500/10 p-3">
                <View className="mb-1.5 flex-row items-center justify-between gap-2">
                  <Text className="text-xs font-extrabold text-amber-200">
                    {t.results.manualCopyTitle}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.results.manualCopyDismissA11y}
                    onPress={() => setManualShareEntry(null)}
                    className="rounded-full bg-white/10 p-1 hover:bg-white/20">
                    <X size={13} color="#FDE68A" />
                  </Pressable>
                </View>
                <TextInput
                  value={manualShareText}
                  editable={false}
                  multiline
                  selectTextOnFocus
                  className="rounded-xl border border-amber-400/25 bg-[#090D16] px-3 py-2 text-xs leading-5 text-slate-100"
                />
              </View>
            ) : null}

            {/* Primary CTA: Play Again */}
            <View className="mt-5 gap-2.5">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.chartRun.playAgainA11y}
                onPress={onPlayAgain}
                className="flex-row items-center justify-center gap-2.5 rounded-2xl border-b-4 border-emerald-700 bg-[#22C55E] py-4 shadow-lg active:scale-[0.98] hover:bg-[#16A34A]">
                <RotateCcw size={19} color="#052E16" />
                <Text className="text-base font-black tracking-wide text-[#052E16]">
                  {t.chartRun.playAgainButton}
                </Text>
              </Pressable>

              <View className="flex-row gap-2.5">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.chartRun.shareRunA11y}
                  onPress={handleShare}
                  className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-violet-400/40 bg-violet-500/15 py-3.5 hover:bg-violet-500/25">
                  {copied ? (
                    <Check size={17} color="#C4B5FD" />
                  ) : (
                    <Copy size={17} color="#C4B5FD" />
                  )}
                  <Text className="text-sm font-extrabold text-violet-200">
                    {copied ? t.results.copiedScorecard : t.chartRun.shareRunButton}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.results.homeButton}
                  onPress={onHome}
                  className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-[#2A2E47] bg-[#0E111E] py-3.5 hover:bg-[#1E293B]">
                  <Home size={17} color="#CBD5E1" />
                  <Text className="text-sm font-extrabold text-slate-200">
                    {t.results.homeButton}
                  </Text>
                </Pressable>
              </View>

              {onOpenFeedback && (
                <Pressable
                  accessibilityRole="button"
                  onPress={onOpenFeedback}
                  className="mt-1 flex-row items-center justify-center gap-1.5 py-1.5">
                  <MessageSquare size={13} color="#94A3B8" />
                  <Text className="text-xs font-semibold text-slate-400 hover:text-slate-200">
                    {t.results.reportFeedbackButton}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
