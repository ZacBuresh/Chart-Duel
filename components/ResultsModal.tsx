import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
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
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Eye,
  Flame,
  Home,
  Menu,
  MessageSquare,
  Smartphone,
  Trophy,
  X,
  XCircle,
} from 'lucide-react-native';

import { DailyGamesCarousel } from '@/components/chart-duel/daily-games-carousel';
import { ScrollDownIndicator } from '@/components/chart-duel/scroll-down-indicator';
import { SocialLinksBar } from '@/components/chart-duel/social-links-bar';
import { useI18n } from '@/i18n';
import { useMidnightCountdown } from '../hooks/useMidnightCountdown';
import { usePwaInstallPrompt } from '../hooks/usePwaInstallPrompt';
import { scalePx, useViewport } from '../hooks/useViewport';
import { copyTextToClipboard } from '../services/clipboard';
import { trackFeatureUsed } from '../services/monitoring';
import { getRankGrade, type RankGrade } from '../services/scoring';
import {
  getActivePlayStreak,
  type DuelGuess,
  type DuelOutcome,
} from '../services/storage';
import {
  DUEL_CATEGORIES,
  type DuelCategory,
  type Matchup,
} from '../services/supabase';

export { getRankGrade, type RankGrade };

interface RankStyle {
  grade: RankGrade;
  badgeClass: string;
  ringClass: string;
  letterClass: string;
  pillClass: string;
  pillTextClass: string;
}

function getRankStyle(score: number, correctCount: number, totalCards: number): RankStyle {
  const grade = getRankGrade(score, correctCount, totalCards);

  switch (grade) {
    case 'S':
      return {
        grade,
        badgeClass: 'border-amber-400/60 bg-amber-500/20',
        ringClass: 'border-amber-300/50 bg-amber-400/15',
        letterClass: 'text-amber-300',
        pillClass: 'border-amber-400/40 bg-amber-500/20',
        pillTextClass: 'text-amber-200',
      };
    case 'A':
      return {
        grade,
        badgeClass: 'border-emerald-400/60 bg-emerald-500/20',
        ringClass: 'border-emerald-300/50 bg-emerald-400/15',
        letterClass: 'text-emerald-300',
        pillClass: 'border-emerald-400/40 bg-emerald-500/20',
        pillTextClass: 'text-emerald-200',
      };
    case 'B':
      return {
        grade,
        badgeClass: 'border-sky-400/60 bg-sky-500/20',
        ringClass: 'border-sky-300/50 bg-sky-400/15',
        letterClass: 'text-sky-300',
        pillClass: 'border-sky-400/40 bg-sky-500/20',
        pillTextClass: 'text-sky-200',
      };
    case 'C':
      return {
        grade,
        badgeClass: 'border-violet-400/60 bg-violet-500/20',
        ringClass: 'border-violet-300/50 bg-violet-400/15',
        letterClass: 'text-violet-300',
        pillClass: 'border-violet-400/40 bg-violet-500/20',
        pillTextClass: 'text-violet-200',
      };
    case 'D':
      return {
        grade,
        badgeClass: 'border-orange-400/60 bg-orange-500/20',
        ringClass: 'border-orange-300/50 bg-orange-400/15',
        letterClass: 'text-orange-300',
        pillClass: 'border-orange-400/40 bg-orange-500/20',
        pillTextClass: 'text-orange-200',
      };
    case 'F':
      return {
        grade,
        badgeClass: 'border-rose-500/60 bg-rose-500/20',
        ringClass: 'border-rose-400/50 bg-rose-500/15',
        letterClass: 'text-rose-400',
        pillClass: 'border-rose-500/40 bg-rose-500/20',
        pillTextClass: 'text-rose-200',
      };
  }
}

function outcomeToEmoji(outcome: DuelOutcome): string {
  if (outcome === 'correct') return '🟢';
  if (outcome === 'timeout') return '⏱️';
  return '🔴';
}

interface ResultsModalProps {
  visible: boolean;
  category: DuelCategory;
  completedCategories: Record<DuelCategory, boolean>;
  playDate: string;
  score: number;
  matchups: Matchup[];
  results: DuelOutcome[];
  guesses: DuelGuess[];
  pointsByCard: (number | null)[];
  answerTimesMs: number[];
  onInspectCard: (cardIndex: number) => void;
  onSelectCategory: (category: DuelCategory) => void;
  onHome: () => void;
  onOpenFeedback?: () => void;
}

export function ResultsModal({
  visible,
  category,
  completedCategories,
  playDate,
  score,
  matchups,
  results,
  guesses,
  pointsByCard,
  answerTimesMs,
  onInspectCard,
  onSelectCategory,
  onHome,
  onOpenFeedback,
}: ResultsModalProps) {
  const { t, formatNumber, formatSeconds, formatIsoDate } = useI18n();
  const { isDesktop, width, scale } = useViewport();
  const [toastStatus, setToastStatus] = useState<'copied' | null>(null);
  const [manualShareEntry, setManualShareEntry] = useState<{ key: string; text: string } | null>(
    null
  );
  const [showBreakdown, setShowBreakdown] = useState(false);
  const resultsScrollKey = `${category}:${playDate}:${isDesktop ? 'd' : 'm'}`;
  const [scrollHintState, setScrollHintState] = useState({
    key: '',
    mobile: false,
    desktopLeft: false,
    desktopRight: false,
  });
  const showMobileScrollHint =
    visible && scrollHintState.key === resultsScrollKey && scrollHintState.mobile;
  const showDesktopLeftHint =
    visible && scrollHintState.key === resultsScrollKey && scrollHintState.desktopLeft;
  const showDesktopRightHint =
    visible && scrollHintState.key === resultsScrollKey && scrollHintState.desktopRight;
  const mobileScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const desktopLeftScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const desktopRightScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const mobileMetricsRef = useRef({ layoutHeight: 0, contentHeight: 0, offsetY: 0 });
  const desktopLeftMetricsRef = useRef({ layoutHeight: 0, contentHeight: 0, offsetY: 0 });
  const desktopRightMetricsRef = useRef({ layoutHeight: 0, contentHeight: 0, offsetY: 0 });
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const installShownTrackedRef = useRef(false);

  const checkCanScrollMore = (m: { layoutHeight: number; contentHeight: number; offsetY: number }) =>
    m.layoutHeight > 0 &&
    m.contentHeight > m.layoutHeight + 24 &&
    m.offsetY + m.layoutHeight < m.contentHeight - 36;

  const updateScrollHint = useCallback(
    (slot: 'mobile' | 'desktopLeft' | 'desktopRight', show: boolean) => {
      setScrollHintState((prev) => {
        const base =
          prev.key === resultsScrollKey
            ? prev
            : { key: resultsScrollKey, mobile: false, desktopLeft: false, desktopRight: false };
        if (base[slot] === show && prev.key === resultsScrollKey) return prev;
        return { ...base, [slot]: show };
      });
    },
    [resultsScrollKey]
  );

  const handleMobileScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      mobileMetricsRef.current = {
        offsetY: event.nativeEvent.contentOffset.y,
        layoutHeight: event.nativeEvent.layoutMeasurement.height,
        contentHeight: event.nativeEvent.contentSize.height,
      };
      updateScrollHint('mobile', checkCanScrollMore(mobileMetricsRef.current));
    },
    [updateScrollHint]
  );

  const handleDesktopLeftScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      desktopLeftMetricsRef.current = {
        offsetY: event.nativeEvent.contentOffset.y,
        layoutHeight: event.nativeEvent.layoutMeasurement.height,
        contentHeight: event.nativeEvent.contentSize.height,
      };
      updateScrollHint('desktopLeft', checkCanScrollMore(desktopLeftMetricsRef.current));
    },
    [updateScrollHint]
  );

  const handleDesktopRightScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      desktopRightMetricsRef.current = {
        offsetY: event.nativeEvent.contentOffset.y,
        layoutHeight: event.nativeEvent.layoutMeasurement.height,
        contentHeight: event.nativeEvent.contentSize.height,
      };
      updateScrollHint('desktopRight', checkCanScrollMore(desktopRightMetricsRef.current));
    },
    [updateScrollHint]
  );

  useEffect(() => {
    mobileMetricsRef.current.offsetY = 0;
    desktopLeftMetricsRef.current.offsetY = 0;
    desktopRightMetricsRef.current.offsetY = 0;
    if (!visible) return;
    mobileScrollRef.current?.scrollTo({ y: 0, animated: false });
    desktopLeftScrollRef.current?.scrollTo({ y: 0, animated: false });
    desktopRightScrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [visible, resultsScrollKey]);
  const midnightCountdown = useMidnightCountdown(visible);
  const playStreakDays = visible ? Math.max(1, getActivePlayStreak(playDate).streakDays) : 1;
  const {
    canShow: canShowInstallPrompt,
    mode: installPromptMode,
    isPrompting: isInstallPrompting,
    triggerInstall,
    dismiss: dismissInstallPrompt,
  } = usePwaInstallPrompt();

  useEffect(() => {
    if (!visible || !canShowInstallPrompt || !installPromptMode || installShownTrackedRef.current) {
      return;
    }
    installShownTrackedRef.current = true;
    trackFeatureUsed('pwa_install_prompt_shown', {
      mode: installPromptMode,
      category,
    });
  }, [canShowInstallPrompt, category, installPromptMode, visible]);

  const shareContextKey = `${category}:${playDate}`;
  const manualShareText =
    visible && manualShareEntry?.key === shareContextKey ? manualShareEntry.text : null;
  const isBreakdownOpen = visible && showBreakdown;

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

  const categoryLabel = t.categories[category].label;
  const emojiList = results.map(outcomeToEmoji);
  const emojiRow = emojiList.join('');
  const correctCount = results.filter((outcome) => outcome === 'correct').length;
  const totalCards = matchups.length || results.length || 10;
  const rankStyle = getRankStyle(score, correctCount, totalCards);
  const rankCopy = t.results.ranks[rankStyle.grade];

  const formatGuessLabel = (guess: DuelGuess | undefined, outcome: DuelOutcome): string => {
    if (guess === 'UP') return t.results.pickedHigher;
    if (guess === 'DOWN') return t.results.pickedLower;
    if (guess === 'TIMEOUT' || outcome === 'timeout') return t.results.timedOut;
    return outcome === 'correct' ? t.results.correct : t.results.wrong;
  };

  const avgSpeedDisplay =
    answerTimesMs.length > 0
      ? formatSeconds(answerTimesMs.reduce((sum, ms) => sum + ms, 0) / answerTimesMs.length)
      : '—';

  const handleRequestClose = () => {
    if (showBreakdown) {
      setShowBreakdown(false);
      return;
    }
    onHome();
  };

  const handleInspectFromBreakdown = (cardIndex: number) => {
    setShowBreakdown(false);
    onInspectCard(cardIndex);
  };

  const handleSelectCategoryWithReset = (nextCategory: DuelCategory) => {
    setShowBreakdown(false);
    onSelectCategory(nextCategory);
  };

  const handleShare = async () => {
    trackFeatureUsed('results_share', {
      category,
      rank_grade: rankStyle.grade,
    });

    const shareText = t.results.shareModalMessage({
      category: categoryLabel,
      formattedScore: formatNumber(score),
      rankLabel: rankCopy.label,
      emojiRow,
      playStreakDays,
    });

    const copiedOk = await copyTextToClipboard(shareText);

    if (toastTimeoutRef.current !== null) {
      clearTimeout(toastTimeoutRef.current);
    }

    if (copiedOk) {
      setManualShareEntry(null);
      setToastStatus('copied');
      toastTimeoutRef.current = setTimeout(() => {
        setToastStatus(null);
      }, 2500);
    } else {
      setToastStatus(null);
      setManualShareEntry({ key: shareContextKey, text: shareText });
    }
  };

  const breakdownPopup =
    isBreakdownOpen && matchups.length > 0 ? (
      <View className="absolute inset-0 z-50 items-center justify-center bg-black/75 px-4 py-6">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.howToPlay.closeA11y}
          onPress={() => setShowBreakdown(false)}
          className="absolute inset-0"
        />
        <View
          style={{
            width: '100%',
            maxWidth: isDesktop ? scalePx(620, scale, 500, 720) : 432,
            maxHeight: '86%',
          }}
          className="overflow-hidden rounded-3xl border border-[#334155] bg-[#0B101D] shadow-2xl">
          {/* Pop-up Header */}
          <View className="flex-row items-center justify-between gap-3 border-b border-[#1E293B] bg-[#090D16] px-5 py-4">
            <View className="min-w-0 flex-1">
              <Text
                style={isDesktop ? { fontSize: scalePx(14, scale, 13, 16) } : undefined}
                className="text-xs font-extrabold uppercase tracking-widest text-white">
                {t.results.roundBreakdownTitle}
              </Text>
              <Text
                style={isDesktop ? { fontSize: scalePx(12, scale, 11, 14) } : undefined}
                className="mt-0.5 text-[11px] font-medium text-slate-400">
                {t.results.tapRowToInspect}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.howToPlay.closeA11y}
              onPress={() => setShowBreakdown(false)}
              className="h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#111827] hover:border-slate-500 hover:bg-[#1E293B]">
              <X size={16} color="#E2E8F0" />
            </Pressable>
          </View>

          {/* Scrollable Matchup List */}
          <ScrollView
            className="flex-1"
            contentContainerStyle={{
              padding: isDesktop ? scalePx(20, scale, 16, 24) : 16,
              gap: isDesktop ? scalePx(10, scale, 8, 12) : 8,
            }}
            showsVerticalScrollIndicator={false}>
            {matchups.map((matchup, idx) => {
              const outcome = results[idx] ?? 'wrong';
              const guess = guesses[idx];
              const pts = pointsByCard[idx];
              const timeMs = answerTimesMs[idx];
              const answerLabel =
                matchup.correct_direction === 'UP'
                  ? t.results.answerHigherShort
                  : t.results.answerLowerShort;

              return (
                <Pressable
                  key={matchup.card_index}
                  accessibilityRole="button"
                  accessibilityLabel={t.results.inspectRoundA11y(
                    idx + 1,
                    matchup.track_a.title,
                    matchup.track_b.title
                  )}
                  onPress={() => handleInspectFromBreakdown(idx)}
                  style={
                    isDesktop
                      ? {
                          paddingHorizontal: scalePx(16, scale, 14, 20),
                          paddingVertical: scalePx(12, scale, 10, 14),
                        }
                      : undefined
                  }
                  className="flex-row items-center justify-between gap-2.5 rounded-2xl border border-[#1E293B] bg-[#111827] px-3.5 py-2.5 hover:border-slate-500 active:scale-[0.99]">
                  <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
                    <View className="items-center justify-center">
                      {outcome === 'correct' ? (
                        <CheckCircle2
                          size={isDesktop ? scalePx(20, scale, 18, 22) : 18}
                          color="#34D399"
                        />
                      ) : outcome === 'timeout' ? (
                        <Clock
                          size={isDesktop ? scalePx(20, scale, 18, 22) : 18}
                          color="#FB923C"
                        />
                      ) : (
                        <XCircle
                          size={isDesktop ? scalePx(20, scale, 18, 22) : 18}
                          color="#FB7185"
                        />
                      )}
                    </View>

                    <View className="min-w-0 flex-1">
                      <Text
                        style={isDesktop ? { fontSize: scalePx(14, scale, 13, 16) } : undefined}
                        className="text-xs font-bold text-white"
                        numberOfLines={1}>
                        #{idx + 1} {matchup.track_a.title} ({matchup.track_a.popularity}){' '}
                        {t.results.vsSeparator} {matchup.track_b.title} (
                        {matchup.track_b.popularity})
                      </Text>
                      <Text
                        style={isDesktop ? { fontSize: scalePx(12, scale, 11, 14) } : undefined}
                        className="mt-0.5 text-[11px] text-slate-400"
                        numberOfLines={1}>
                        {formatGuessLabel(guess, outcome)} • {t.results.answerPrefixShort}{' '}
                        {answerLabel}
                        {typeof timeMs === 'number' ? ` • ${formatSeconds(timeMs)}` : ''}
                      </Text>
                    </View>
                  </View>

                  <View className="flex-row items-center gap-1.5">
                    <Text
                      style={{
                        ...(isDesktop ? { fontSize: scalePx(14, scale, 13, 16) } : {}),
                        fontVariant: ['tabular-nums'],
                      }}
                      className={`text-xs font-extrabold ${
                        outcome === 'correct' ? 'text-emerald-300' : 'text-rose-300'
                      }`}>
                      {outcome === 'correct'
                        ? typeof pts === 'number'
                          ? `+${formatNumber(pts)}`
                          : t.results.hitLabel
                        : '0'}
                    </Text>
                    <ChevronRight size={isDesktop ? 16 : 14} color="#64748B" />
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>
    ) : null;

  if (isDesktop) {
    const modalMaxWidth = Math.min(width - 48, scalePx(1080, scale, 820, 1220));
    const badgeOuterSize = scalePx(120, scale, 100, 144);
    const badgeInnerSize = scalePx(98, scale, 82, 118);
    const timelineTileHeight = scalePx(34, scale, 30, 40);

    return (
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={handleRequestClose}>
        <View className="flex-1 items-center justify-center bg-black/80 px-6 py-6">
          <View
            style={{
              width: '100%',
              maxWidth: modalMaxWidth,
              maxHeight: '92%',
            }}
            className="relative flex-row overflow-hidden rounded-3xl border border-[#1E293B] bg-[#090D16] shadow-2xl">
            {/* Left Column: Header + Timer & Streak, Rank, Category Switch, Score & Speed, Deck Timeline + Share */}
            <View style={{ flex: 1, minHeight: 0 }} className="relative">
              <ScrollView
                ref={desktopLeftScrollRef}
                className="flex-1"
                onLayout={(event) => {
                  desktopLeftMetricsRef.current.layoutHeight = event.nativeEvent.layout.height;
                  updateScrollHint('desktopLeft', checkCanScrollMore(desktopLeftMetricsRef.current));
                }}
                onContentSizeChange={(_w, h) => {
                  desktopLeftMetricsRef.current.contentHeight = h;
                  updateScrollHint('desktopLeft', checkCanScrollMore(desktopLeftMetricsRef.current));
                }}
                onScroll={handleDesktopLeftScroll}
                scrollEventThrottle={60}
                contentContainerStyle={{
                  padding: scalePx(24, scale, 18, 32),
                  gap: scalePx(14, scale, 10, 18),
                }}
                showsVerticalScrollIndicator={false}>
                {/* Header: Date + Timer & Streak Pill Row + Category */}
                <View className="items-center gap-1.5">
                  <Text
                    style={{ fontSize: scalePx(12, scale, 11, 14) }}
                    className="font-extrabold uppercase tracking-widest text-emerald-400">
                    {t.results.headerComplete(formatIsoDate(playDate))}
                  </Text>
                  <View className="flex-row flex-wrap items-center justify-center gap-2">
                    <View
                      accessibilityLabel={`${t.results.nextDuelLabel}: ${midnightCountdown ?? '—:—:—'}`}
                      className="flex-row items-center gap-1.5 rounded-full border border-violet-400/25 bg-violet-500/10 px-3 py-1">
                      <Clock size={scalePx(12, scale, 11, 14)} color="#A78BFA" />
                      <Text
                        style={{ fontSize: scalePx(10, scale, 9, 12) }}
                        className="font-bold uppercase tracking-wider text-slate-300">
                        {t.results.nextDuelLabel}
                      </Text>
                      <Text
                        style={{
                          fontSize: scalePx(12, scale, 11, 14),
                          fontVariant: ['tabular-nums'],
                        }}
                        className="font-mono font-extrabold text-violet-200">
                        {midnightCountdown ?? '—:—:—'}
                      </Text>
                    </View>

                    <View
                      accessibilityLabel={`${t.results.streakLabel}: ${t.results.streakBadgeLabel(playStreakDays)}`}
                      className="flex-row items-center gap-1 rounded-full border border-amber-400/45 bg-amber-500/15 px-3 py-1">
                      <Flame size={scalePx(12, scale, 11, 14)} color="#F59E0B" />
                      <Text
                        style={{
                          fontSize: scalePx(11, scale, 10, 13),
                          fontVariant: ['tabular-nums'],
                        }}
                        className="font-extrabold text-amber-300"
                        numberOfLines={1}>
                        {t.results.streakBadgeLabel(playStreakDays)}
                      </Text>
                    </View>
                  </View>
                  <Text
                    style={{ fontSize: scalePx(16, scale, 14, 19) }}
                    className="text-center font-extrabold text-white">
                    {t.results.categoryLabel(categoryLabel)}
                  </Text>
                </View>

                {/* Animated Rank Badge */}
                <View className="items-center py-0.5">
                  <Animated.View
                    style={[
                      animatedBadgeStyle,
                      { height: badgeOuterSize, width: badgeOuterSize },
                    ]}
                    className={`items-center justify-center rounded-full border-2 shadow-lg ${rankStyle.badgeClass}`}>
                    <View
                      style={{ height: badgeInnerSize, width: badgeInnerSize }}
                      className={`items-center justify-center rounded-full border ${rankStyle.ringClass}`}>
                      <Text
                        style={{
                          fontSize: scalePx(46, scale, 38, 56),
                          lineHeight: scalePx(48, scale, 40, 58),
                        }}
                        className={`font-black ${rankStyle.letterClass}`}>
                        {rankStyle.grade}
                      </Text>
                      <Text
                        style={{
                          fontSize: scalePx(10, scale, 9, 12),
                          lineHeight: scalePx(12, scale, 11, 14),
                        }}
                        className={`mt-0.5 font-black uppercase tracking-widest ${rankStyle.pillTextClass}`}>
                        {t.results.rankBadgeWord}
                      </Text>
                    </View>
                  </Animated.View>

                  <Text
                    style={{ fontSize: scalePx(14, scale, 12, 16) }}
                    className="mt-2.5 text-center font-medium text-slate-400">
                    {rankCopy.tagline}
                  </Text>
                </View>

                {/* Switch Today's Category (above Final Score & Avg Speed) */}
                <View
                  style={{ padding: scalePx(13, scale, 11, 16) }}
                  className="rounded-2xl border border-[#1E293B] bg-[#111827]">
                  <Text
                    style={{ fontSize: scalePx(11, scale, 10, 13) }}
                    className="mb-2 text-center font-bold uppercase tracking-widest text-slate-400">
                    {t.results.switchCategoryTitle}
                  </Text>
                  <View className="flex-row gap-2">
                    {DUEL_CATEGORIES.map((cat) => {
                      const isCurrent = cat.id === category;
                      const isDone = Boolean(completedCategories[cat.id]);
                      const catLabel = t.categories[cat.id].label;
                      return (
                        <Pressable
                          key={cat.id}
                          accessibilityRole="button"
                          accessibilityLabel={t.results.switchCategoryA11y(catLabel)}
                          disabled={isCurrent}
                          onPress={() => handleSelectCategoryWithReset(cat.id)}
                          style={{ paddingVertical: scalePx(9, scale, 8, 11) }}
                          className={`flex-1 flex-row items-center justify-center gap-1 rounded-xl border ${
                            isCurrent
                              ? 'border-emerald-400/60 bg-emerald-500/20'
                              : 'border-[#1E293B] bg-[#090D16] hover:border-slate-500'
                          }`}>
                          {isDone && (
                            <CheckCircle2 size={scalePx(13, scale, 11, 15)} color="#4ADE80" />
                          )}
                          <Text
                            style={{ fontSize: scalePx(12, scale, 11, 14) }}
                            className={`font-extrabold ${
                              isCurrent ? 'text-emerald-200' : 'text-slate-300'
                            }`}>
                            {catLabel}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {/* Final Score & Average Speed */}
                <View className="flex-row gap-3">
                  <View
                    style={{ padding: scalePx(15, scale, 12, 18) }}
                    className="flex-1 items-center rounded-2xl border border-[#1E293B] bg-[#111827]">
                    <View className="flex-row items-center gap-1.5">
                      <Trophy size={scalePx(16, scale, 14, 18)} color="#4ADE80" />
                      <Text
                        style={{ fontSize: scalePx(12, scale, 11, 14) }}
                        className="font-bold uppercase tracking-wider text-slate-400">
                        {t.results.finalScoreLabel}
                      </Text>
                    </View>
                    <Text
                      style={{
                        fontSize: scalePx(28, scale, 23, 34),
                        fontVariant: ['tabular-nums'],
                      }}
                      className="mt-1 font-black text-white">
                      {formatNumber(score)}
                    </Text>
                    <Text
                      style={{ fontSize: scalePx(12, scale, 11, 14) }}
                      className="text-slate-500">
                      {t.results.correctCount(correctCount, results.length || 10)}
                    </Text>
                  </View>

                  <View
                    style={{ padding: scalePx(15, scale, 12, 18) }}
                    className="flex-1 items-center rounded-2xl border border-[#1E293B] bg-[#111827]">
                    <View className="flex-row items-center gap-1.5">
                      <Clock size={scalePx(16, scale, 14, 18)} color="#38BDF8" />
                      <Text
                        style={{ fontSize: scalePx(12, scale, 11, 14) }}
                        className="font-bold uppercase tracking-wider text-slate-400">
                        {t.results.avgSpeedLabel}
                      </Text>
                    </View>
                    <Text
                      style={{
                        fontSize: scalePx(28, scale, 23, 34),
                        fontVariant: ['tabular-nums'],
                      }}
                      className="mt-1 font-black text-sky-300">
                      {avgSpeedDisplay}
                    </Text>
                    <Text
                      style={{ fontSize: scalePx(12, scale, 11, 14) }}
                      className="text-slate-500">
                      {t.results.perCardLabel}
                    </Text>
                  </View>
                </View>

                {/* 1-Line Deck Timeline + Integrated Daily Run Actions ([Eye] & [Menu]) */}
                <View
                  style={{ padding: scalePx(14, scale, 12, 18) }}
                  className="rounded-2xl border border-[#1E293B] bg-[#111827]">
                  <Text
                    style={{ fontSize: scalePx(11, scale, 10, 13) }}
                    className="mb-2.5 text-center font-bold uppercase tracking-widest text-slate-400">
                    {t.results.timelineTitle}
                  </Text>

                  <View className="flex-row items-center gap-1">
                    {emojiList.map((emoji, index) => (
                      <Pressable
                        key={index}
                        accessibilityRole="button"
                        accessibilityLabel={t.results.inspectCardA11y(index + 1)}
                        onPress={() => onInspectCard(index)}
                        style={{ height: timelineTileHeight }}
                        className="flex-1 items-center justify-center rounded-lg border border-[#1E293B] bg-[#090D16] hover:border-slate-500 active:scale-95">
                        <Text style={{ fontSize: scalePx(15, scale, 13, 18) }}>{emoji}</Text>
                      </Pressable>
                    ))}
                  </View>

                  <View className="mt-3 flex-row gap-2 border-t border-[#1E293B] pt-3">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t.results.inspectCardsButton}
                      onPress={() => onInspectCard(0)}
                      style={{ paddingVertical: scalePx(9, scale, 8, 11) }}
                      className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-500/15 px-2.5 hover:bg-sky-500/25 active:scale-[0.99]">
                      <Eye size={scalePx(15, scale, 14, 17)} color="#7DD3FC" />
                      <Text
                        style={{ fontSize: scalePx(12, scale, 11, 14) }}
                        className="font-extrabold uppercase tracking-wider text-sky-200"
                        numberOfLines={1}>
                        {t.results.inspectCardsButton}
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t.results.roundBreakdownTitle}
                      disabled={matchups.length === 0}
                      onPress={() => setShowBreakdown(true)}
                      style={{ paddingVertical: scalePx(9, scale, 8, 11) }}
                      className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-slate-600/60 bg-[#090D16] px-2.5 hover:border-slate-400 hover:bg-[#1E293B] active:scale-[0.99] ${
                        matchups.length === 0 ? 'opacity-40' : ''
                      }`}>
                      <Menu size={scalePx(15, scale, 14, 17)} color="#E2E8F0" />
                      <Text
                        style={{ fontSize: scalePx(12, scale, 11, 14) }}
                        className="font-extrabold uppercase tracking-wider text-slate-200"
                        numberOfLines={1}>
                        {t.results.roundBreakdownShortTitle}
                      </Text>
                    </Pressable>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.results.shareResultsA11y}
                    onPress={handleShare}
                    style={{ paddingVertical: scalePx(14, scale, 12, 17) }}
                    className="mt-2.5 w-full items-center justify-center rounded-xl border-b-4 border-emerald-700 bg-[#22C55E] px-3 hover:bg-[#16A34A] active:translate-y-0.5">
                    <Text
                      style={{ fontSize: scalePx(15, scale, 14, 18) }}
                      className="font-black tracking-wide text-[#052E16]"
                      numberOfLines={1}>
                      {t.results.shareResultsButton}
                    </Text>
                  </Pressable>
                </View>

                {/* Toast / Manual Copy Fallback */}
                {toastStatus === 'copied' && (
                  <View className="flex-row items-center justify-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3.5 py-2.5">
                    <Check size={16} color="#34D399" />
                    <Text
                      style={{ fontSize: scalePx(13, scale, 12, 15) }}
                      className="font-extrabold text-emerald-200">
                      {t.results.copiedToast}
                    </Text>
                  </View>
                )}
                {manualShareText ? (
                  <View className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-3.5">
                    <View className="mb-1.5 flex-row items-center justify-between gap-2">
                      <View className="flex-row items-center gap-1.5">
                        <AlertCircle size={15} color="#FBBF24" />
                        <Text
                          style={{ fontSize: scalePx(12, scale, 11, 14) }}
                          className="font-extrabold text-amber-200">
                          {t.results.manualCopyTitle}
                        </Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t.results.manualCopyDismissA11y}
                        onPress={() => setManualShareEntry(null)}
                        className="rounded-full bg-white/10 p-1 hover:bg-white/20">
                        <X size={14} color="#FDE68A" />
                      </Pressable>
                    </View>
                    <Text
                      style={{ fontSize: scalePx(11, scale, 10, 13) }}
                      className="mb-2 leading-4 text-amber-100/85">
                      {t.results.manualCopyHint}
                    </Text>
                    <TextInput
                      value={manualShareText}
                      editable={false}
                      multiline
                      selectTextOnFocus
                      style={{ fontSize: scalePx(12, scale, 11, 14) }}
                      className="rounded-xl border border-amber-400/25 bg-[#090D16] px-3 py-2.5 leading-5 text-slate-100"
                    />
                  </View>
                ) : null}
              </ScrollView>

              <ScrollDownIndicator
                visible={showDesktopLeftHint}
                onPress={() => {
                  desktopLeftScrollRef.current?.scrollTo({
                    y: desktopLeftMetricsRef.current.offsetY + 220,
                    animated: true,
                  });
                }}
                positionMode="absolute"
                bottomOffset={12}
              />
            </View>

            {/* Right Column: Home Action Row + More Daily Games -> Install -> Follow Chart Duel -> Feedback */}
            <View
              style={{ flex: 0.95, minHeight: 0 }}
              className="relative border-l border-[#1E293B] bg-[#0B101D]">
              {/* Dedicated Top-Right Home Button Row (never overlaps More Daily Games) */}
              <View
                style={{
                  paddingHorizontal: scalePx(24, scale, 18, 32),
                  paddingTop: scalePx(16, scale, 14, 20),
                  paddingBottom: scalePx(10, scale, 8, 12),
                }}
                className="flex-row items-center justify-end">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.results.homeButton}
                  onPress={onHome}
                  style={{
                    height: scalePx(38, scale, 34, 44),
                    width: scalePx(38, scale, 34, 44),
                  }}
                  className="items-center justify-center rounded-xl border border-[#1E293B] bg-[#111827] hover:border-slate-500 hover:bg-[#1E293B] active:scale-95">
                  <Home size={scalePx(18, scale, 16, 20)} color="#E2E8F0" />
                </Pressable>
              </View>

              <ScrollView
                ref={desktopRightScrollRef}
                className="flex-1"
                onLayout={(event) => {
                  desktopRightMetricsRef.current.layoutHeight = event.nativeEvent.layout.height;
                  updateScrollHint('desktopRight', checkCanScrollMore(desktopRightMetricsRef.current));
                }}
                onContentSizeChange={(_w, h) => {
                  desktopRightMetricsRef.current.contentHeight = h;
                  updateScrollHint('desktopRight', checkCanScrollMore(desktopRightMetricsRef.current));
                }}
                onScroll={handleDesktopRightScroll}
                scrollEventThrottle={60}
                contentContainerStyle={{
                  paddingHorizontal: scalePx(24, scale, 18, 32),
                  paddingTop: scalePx(4, scale, 2, 6),
                  paddingBottom: scalePx(24, scale, 18, 30),
                  gap: scalePx(16, scale, 12, 20),
                }}
                showsVerticalScrollIndicator={false}>
                {/* More Daily Games Cross-Promo Carousel (prominent at top of right column) */}
                <DailyGamesCarousel
                  visible={visible}
                  category={category}
                  refreshKey={`${category}:${playDate}`}
                  desktopScale={scale}
                />

                {/* Add to Home Screen Prompt (Web PWA / iOS Safari) */}
                {canShowInstallPrompt ? (
                  <View
                    style={{ padding: scalePx(16, scale, 14, 20) }}
                    className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10">
                    <View className="mb-1.5 flex-row items-center justify-between gap-2">
                      <View className="flex-1 flex-row items-center gap-2">
                        <Smartphone size={scalePx(16, scale, 14, 18)} color="#34D399" />
                        <Text
                          style={{ fontSize: scalePx(13, scale, 12, 15) }}
                          className="flex-1 font-extrabold text-emerald-200">
                          {t.results.installPromptTitle}
                        </Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t.results.installPromptDismissA11y}
                        onPress={dismissInstallPrompt}
                        className="rounded-full bg-white/10 p-1 hover:bg-white/20">
                        <X size={14} color="#A7F3D0" />
                      </Pressable>
                    </View>
                    <Text
                      style={{
                        fontSize: scalePx(13, scale, 12, 15),
                        lineHeight: scalePx(19, scale, 17, 22),
                      }}
                      className="text-emerald-100/85">
                      {t.results.installPromptBody}
                    </Text>
                    {installPromptMode === 'native' ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t.results.installPromptButton}
                        disabled={isInstallPrompting}
                        onPress={() => {
                          void triggerInstall();
                        }}
                        style={{ paddingVertical: scalePx(10, scale, 9, 12) }}
                        className="mt-3 flex-row items-center justify-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/25 hover:bg-emerald-500/35 active:scale-[0.99]">
                        <Download size={scalePx(15, scale, 14, 17)} color="#A7F3D0" />
                        <Text
                          style={{ fontSize: scalePx(13, scale, 12, 15) }}
                          className="font-extrabold text-emerald-100">
                          {t.results.installPromptButton}
                        </Text>
                      </Pressable>
                    ) : (
                      <Text
                        style={{ fontSize: scalePx(12, scale, 11, 14) }}
                        className="mt-2 font-semibold text-emerald-200">
                        {t.results.installPromptIosHint}
                      </Text>
                    )}
                  </View>
                ) : null}

                <SocialLinksBar screen="results" variant="card" desktopScale={scale} />

                {onOpenFeedback ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.results.reportFeedbackButton}
                    onPress={onOpenFeedback}
                    style={{ paddingVertical: scalePx(13, scale, 11, 16) }}
                    className="flex-row items-center justify-center gap-2 rounded-2xl border border-[#1E293B] bg-[#111827] hover:border-emerald-500/40 hover:bg-[#162033]">
                    <MessageSquare size={scalePx(16, scale, 14, 18)} color="#4ADE80" />
                    <Text
                      style={{ fontSize: scalePx(13, scale, 12, 15) }}
                      className="font-extrabold text-slate-200">
                      {t.results.reportFeedbackButton}
                    </Text>
                  </Pressable>
                ) : null}
              </ScrollView>

              <ScrollDownIndicator
                visible={showDesktopRightHint}
                onPress={() => {
                  desktopRightScrollRef.current?.scrollTo({
                    y: desktopRightMetricsRef.current.offsetY + 220,
                    animated: true,
                  });
                }}
                positionMode="absolute"
                bottomOffset={12}
              />
            </View>
          </View>

          {breakdownPopup}
        </View>
      </Modal>
    );
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleRequestClose}>
      <View
        className="flex-1 items-center justify-center bg-black/80 px-4 pt-4 pb-8"
        style={
          Platform.OS === 'web'
            ? ({
                paddingBottom: 'calc(24px + env(safe-area-inset-bottom, 0px))',
              } as unknown as object)
            : undefined
        }>
        <View className="relative max-h-full w-full max-w-[448px] overflow-hidden rounded-3xl border border-[#1E293B] bg-[#090D16] shadow-2xl">
          {/* Top-Right Icon-Only Home Button */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.results.homeButton}
            onPress={onHome}
            className="absolute right-4 top-4 z-20 h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#111827] hover:border-slate-500 hover:bg-[#1E293B] active:scale-95">
            <Home size={16} color="#E2E8F0" />
          </Pressable>

          <ScrollView
            ref={mobileScrollRef}
            onLayout={(event) => {
              mobileMetricsRef.current.layoutHeight = event.nativeEvent.layout.height;
              updateScrollHint('mobile', checkCanScrollMore(mobileMetricsRef.current));
            }}
            onContentSizeChange={(_w, h) => {
              mobileMetricsRef.current.contentHeight = h;
              updateScrollHint('mobile', checkCanScrollMore(mobileMetricsRef.current));
            }}
            onScroll={handleMobileScroll}
            scrollEventThrottle={60}
            contentContainerClassName="p-5 gap-3.5"
            showsVerticalScrollIndicator={false}>
            {/* Header: Date + Timer & Streak Pill Row + Category */}
            <View className="items-center gap-1.5">
              <Text className="px-10 text-center text-[11px] font-extrabold uppercase tracking-widest text-emerald-400">
                {t.results.headerComplete(formatIsoDate(playDate))}
              </Text>
              <View className="flex-row flex-wrap items-center justify-center gap-1.5">
                <View
                  accessibilityLabel={`${t.results.nextDuelLabel}: ${midnightCountdown ?? '—:—:—'}`}
                  className="flex-row items-center gap-1 rounded-full border border-violet-400/25 bg-violet-500/10 px-2.5 py-0.5">
                  <Clock size={11} color="#A78BFA" />
                  <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                    {t.results.nextDuelLabel}
                  </Text>
                  <Text
                    style={{ fontVariant: ['tabular-nums'] }}
                    className="font-mono text-[11px] font-extrabold text-violet-200">
                    {midnightCountdown ?? '—:—:—'}
                  </Text>
                </View>

                <View
                  accessibilityLabel={`${t.results.streakLabel}: ${t.results.streakBadgeLabel(playStreakDays)}`}
                  className="flex-row items-center gap-1 rounded-full border border-amber-400/45 bg-amber-500/15 px-2.5 py-0.5">
                  <Flame size={11} color="#F59E0B" />
                  <Text
                    style={{ fontVariant: ['tabular-nums'] }}
                    className="text-[11px] font-extrabold text-amber-300"
                    numberOfLines={1}>
                    {t.results.streakBadgeLabel(playStreakDays)}
                  </Text>
                </View>
              </View>
              <Text className="text-center text-sm font-extrabold text-white">
                {t.results.categoryLabel(categoryLabel)}
              </Text>
            </View>

            {/* Large Animated Rank Badge */}
            <View className="items-center py-0.5">
              <Animated.View
                style={animatedBadgeStyle}
                className={`h-28 w-28 items-center justify-center rounded-full border-2 shadow-lg ${rankStyle.badgeClass}`}>
                <View
                  style={{ height: 92, width: 92 }}
                  className={`items-center justify-center rounded-full border ${rankStyle.ringClass}`}>
                  <Text
                    style={{ fontSize: 44, lineHeight: 46 }}
                    className={`font-black ${rankStyle.letterClass}`}>
                    {rankStyle.grade}
                  </Text>
                  <Text
                    style={{ fontSize: 10, lineHeight: 12 }}
                    className={`mt-0.5 font-black uppercase tracking-widest ${rankStyle.pillTextClass}`}>
                    {t.results.rankBadgeWord}
                  </Text>
                </View>
              </Animated.View>

              <Text className="mt-2.5 text-center text-xs font-medium text-slate-400">
                {rankCopy.tagline}
              </Text>
            </View>

            {/* Switch Today's Category (above Final Score & Avg Speed) */}
            <View className="rounded-2xl border border-[#1E293B] bg-[#111827] p-3">
              <Text className="mb-2 text-center text-[11px] font-bold uppercase tracking-widest text-slate-400">
                {t.results.switchCategoryTitle}
              </Text>
              <View className="flex-row gap-1.5">
                {DUEL_CATEGORIES.map((cat) => {
                  const isCurrent = cat.id === category;
                  const isDone = Boolean(completedCategories[cat.id]);
                  const catLabel = t.categories[cat.id].label;
                  return (
                    <Pressable
                      key={cat.id}
                      accessibilityRole="button"
                      accessibilityLabel={t.results.switchCategoryA11y(catLabel)}
                      disabled={isCurrent}
                      onPress={() => handleSelectCategoryWithReset(cat.id)}
                      className={`flex-1 flex-row items-center justify-center gap-1 rounded-xl border py-2 ${
                        isCurrent
                          ? 'border-emerald-400/60 bg-emerald-500/20'
                          : 'border-[#1E293B] bg-[#090D16] hover:border-slate-500'
                      }`}>
                      {isDone && <CheckCircle2 size={11} color="#4ADE80" />}
                      <Text
                        className={`text-[11px] font-extrabold ${
                          isCurrent ? 'text-emerald-200' : 'text-slate-300'
                        }`}>
                        {catLabel}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Final Score & Average Answer Speed */}
            <View className="flex-row gap-3">
              <View className="flex-1 items-center rounded-2xl border border-[#1E293B] bg-[#111827] p-3.5">
                <View className="flex-row items-center gap-1.5">
                  <Trophy size={14} color="#4ADE80" />
                  <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {t.results.finalScoreLabel}
                  </Text>
                </View>
                <Text className="mt-1 text-2xl font-black text-white">
                  {formatNumber(score)}
                </Text>
                <Text className="text-[11px] text-slate-500">
                  {t.results.correctCount(correctCount, results.length || 10)}
                </Text>
              </View>

              <View className="flex-1 items-center rounded-2xl border border-[#1E293B] bg-[#111827] p-3.5">
                <View className="flex-row items-center gap-1.5">
                  <Clock size={14} color="#38BDF8" />
                  <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {t.results.avgSpeedLabel}
                  </Text>
                </View>
                <Text className="mt-1 text-2xl font-black text-sky-300">
                  {avgSpeedDisplay}
                </Text>
                <Text className="text-[11px] text-slate-500">{t.results.perCardLabel}</Text>
              </View>
            </View>

            {/* 1-Line Deck Timeline + Integrated Daily Run Actions ([Eye] & [Menu]) */}
            <View className="rounded-2xl border border-[#1E293B] bg-[#111827] px-2.5 py-3">
              <Text className="mb-2 text-center text-[11px] font-bold uppercase tracking-widest text-slate-400">
                {t.results.timelineTitle}
              </Text>

              <View className="flex-row items-center gap-1">
                {emojiList.map((emoji, index) => (
                  <Pressable
                    key={index}
                    accessibilityRole="button"
                    accessibilityLabel={t.results.inspectCardA11y(index + 1)}
                    onPress={() => onInspectCard(index)}
                    className="h-7 flex-1 items-center justify-center rounded-md border border-[#1E293B] bg-[#090D16] hover:border-slate-500 active:scale-95 sm:h-8 sm:rounded-lg">
                    <Text className="text-xs sm:text-sm">{emoji}</Text>
                  </Pressable>
                ))}
              </View>

              <View className="mt-2.5 flex-row gap-2 border-t border-[#1E293B] pt-2.5">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.results.inspectCardsButton}
                  onPress={() => onInspectCard(0)}
                  className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-500/15 px-2 py-2 hover:bg-sky-500/25 active:scale-[0.99]">
                  <Eye size={14} color="#7DD3FC" />
                  <Text
                    className="text-[11px] font-extrabold uppercase tracking-wider text-sky-200"
                    numberOfLines={1}>
                    {t.results.inspectCardsButton}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.results.roundBreakdownTitle}
                  disabled={matchups.length === 0}
                  onPress={() => setShowBreakdown(true)}
                  className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-slate-600/60 bg-[#090D16] px-2 py-2 hover:border-slate-400 hover:bg-[#1E293B] active:scale-[0.99] ${
                    matchups.length === 0 ? 'opacity-40' : ''
                  }`}>
                  <Menu size={14} color="#E2E8F0" />
                  <Text
                    className="text-[11px] font-extrabold uppercase tracking-wider text-slate-200"
                    numberOfLines={1}>
                    {t.results.roundBreakdownShortTitle}
                  </Text>
                </Pressable>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.results.shareResultsA11y}
                onPress={handleShare}
                className="mt-2.5 w-full items-center justify-center rounded-xl border-b-4 border-emerald-700 bg-[#22C55E] px-3 py-3.5 hover:bg-[#16A34A] active:translate-y-0.5">
                <Text className="text-sm font-black tracking-wide text-[#052E16]" numberOfLines={1}>
                  {t.results.shareResultsButton}
                </Text>
              </Pressable>
            </View>

            {/* Copied Toast / Manual Copy Fallback */}
            {toastStatus === 'copied' && (
              <View className="flex-row items-center justify-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 py-2">
                <Check size={15} color="#34D399" />
                <Text className="text-xs font-extrabold text-emerald-200">
                  {t.results.copiedToast}
                </Text>
              </View>
            )}
            {manualShareText ? (
              <View className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-3">
                <View className="mb-1.5 flex-row items-center justify-between gap-2">
                  <View className="flex-row items-center gap-1.5">
                    <AlertCircle size={14} color="#FBBF24" />
                    <Text className="text-xs font-extrabold text-amber-200">
                      {t.results.manualCopyTitle}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.results.manualCopyDismissA11y}
                    onPress={() => setManualShareEntry(null)}
                    className="rounded-full bg-white/10 p-1 hover:bg-white/20">
                    <X size={13} color="#FDE68A" />
                  </Pressable>
                </View>
                <Text className="mb-2 text-[11px] leading-4 text-amber-100/85">
                  {t.results.manualCopyHint}
                </Text>
                <TextInput
                  value={manualShareText}
                  editable={false}
                  multiline
                  selectTextOnFocus
                  className="rounded-xl border border-amber-400/25 bg-[#090D16] px-3 py-2.5 text-xs leading-5 text-slate-100"
                />
              </View>
            ) : null}

            {/* More Daily Games Cross-Promo Carousel (prominent right below Share) */}
            <DailyGamesCarousel
              visible={visible}
              category={category}
              refreshKey={`${category}:${playDate}`}
            />

            {/* Add to Home Screen Prompt (Web PWA / iOS Safari) */}
            {canShowInstallPrompt ? (
              <View className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-3.5">
                <View className="mb-1 flex-row items-center justify-between gap-2">
                  <View className="flex-1 flex-row items-center gap-1.5">
                    <Smartphone size={14} color="#34D399" />
                    <Text className="flex-1 text-xs font-extrabold text-emerald-200">
                      {t.results.installPromptTitle}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.results.installPromptDismissA11y}
                    onPress={dismissInstallPrompt}
                    className="rounded-full bg-white/10 p-1 hover:bg-white/20">
                    <X size={13} color="#A7F3D0" />
                  </Pressable>
                </View>
                <Text className="text-xs leading-5 text-emerald-100/85">
                  {t.results.installPromptBody}
                </Text>
                {installPromptMode === 'native' ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.results.installPromptButton}
                    disabled={isInstallPrompting}
                    onPress={() => {
                      void triggerInstall();
                    }}
                    className="mt-2.5 flex-row items-center justify-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/25 py-2.5 hover:bg-emerald-500/35 active:scale-[0.99]">
                    <Download size={14} color="#A7F3D0" />
                    <Text className="text-xs font-extrabold text-emerald-100">
                      {t.results.installPromptButton}
                    </Text>
                  </Pressable>
                ) : (
                  <Text className="mt-2 text-[11px] font-semibold text-emerald-200">
                    {t.results.installPromptIosHint}
                  </Text>
                )}
              </View>
            ) : null}

            <SocialLinksBar screen="results" variant="card" />

            {onOpenFeedback ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.results.reportFeedbackButton}
                onPress={onOpenFeedback}
                className="flex-row items-center justify-center gap-2 rounded-2xl border border-[#1E293B] bg-[#111827] py-3 hover:border-emerald-500/40 hover:bg-[#162033]">
                <MessageSquare size={14} color="#4ADE80" />
                <Text className="text-xs font-extrabold text-slate-200">
                  {t.results.reportFeedbackButton}
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>

          <ScrollDownIndicator
            visible={showMobileScrollHint}
            onPress={() => {
              mobileScrollRef.current?.scrollTo({
                y: mobileMetricsRef.current.offsetY + 260,
                animated: true,
              });
            }}
            positionMode="absolute"
            bottomOffset={12}
          />
        </View>

        {breakdownPopup}
      </View>
    </Modal>
  );
}
