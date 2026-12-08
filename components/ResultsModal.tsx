import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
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
  Eye,
  Home,
  Lock,
  MessageSquare,
  Sparkles,
  Trophy,
  X,
  XCircle,
} from 'lucide-react-native';

import { useI18n } from '@/i18n';
import { scalePx, useViewport } from '../hooks/useViewport';
import { copyTextToClipboard } from '../services/clipboard';
import { trackFeatureUsed } from '../services/monitoring';
import { getRankGrade, type RankGrade } from '../services/scoring';
import type { DuelGuess, DuelOutcome } from '../services/storage';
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
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const shareContextKey = `${category}:${playDate}`;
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

  if (isDesktop) {
    const modalMaxWidth = Math.min(width - 48, scalePx(1120, scale, 820, 1280));
    const badgeOuterSize = scalePx(116, scale, 96, 140);
    const badgeInnerSize = scalePx(92, scale, 76, 112);
    const emojiTileSize = scalePx(30, scale, 26, 36);

    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onHome}>
        <View className="flex-1 items-center justify-center bg-black/80 px-6 py-6">
          <View
            style={{
              width: '100%',
              maxWidth: modalMaxWidth,
              maxHeight: '92%',
            }}
            className="flex-row overflow-hidden rounded-3xl border border-[#1E293B] bg-[#090D16] shadow-2xl">
            {/* Left Column: Rank, Score, Timeline, Actions, Category Switcher */}
            <View style={{ flex: 0.92, minHeight: 0 }}>
              <ScrollView
                className="flex-1"
                contentContainerStyle={{
                  padding: scalePx(28, scale, 20, 36),
                  gap: scalePx(16, scale, 12, 20),
                }}
                showsVerticalScrollIndicator={false}>
              {/* Header */}
              <View className="items-center gap-1.5">
                <Text
                  style={{ fontSize: scalePx(12, scale, 11, 14) }}
                  className="font-extrabold uppercase tracking-widest text-emerald-400">
                  {t.results.headerComplete(formatIsoDate(playDate))}
                </Text>
                <Text
                  style={{ fontSize: scalePx(17, scale, 15, 20) }}
                  className="text-center font-extrabold text-white">
                  {t.results.categoryLabel(categoryLabel)}
                </Text>
                <View className="flex-row items-center gap-1.5 rounded-full border border-slate-700 bg-[#111827] px-3.5 py-1">
                  <Lock size={scalePx(12, scale, 11, 14)} color="#94A3B8" />
                  <Text
                    style={{ fontSize: scalePx(11, scale, 10, 13) }}
                    className="font-bold uppercase tracking-wider text-slate-300">
                    {t.results.lockNotice}
                  </Text>
                </View>
              </View>

              {/* Animated Rank Badge */}
              <View className="items-center py-1">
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
                        fontSize: scalePx(52, scale, 42, 64),
                        lineHeight: scalePx(56, scale, 46, 68),
                      }}
                      className={`font-black ${rankStyle.letterClass}`}>
                      {rankStyle.grade}
                    </Text>
                  </View>
                </Animated.View>

                <View
                  className={`mt-3 rounded-full border px-4 py-1 ${rankStyle.pillClass}`}>
                  <Text
                    style={{ fontSize: scalePx(13, scale, 12, 15) }}
                    className={`font-black uppercase tracking-widest ${rankStyle.pillTextClass}`}>
                    {rankCopy.label}
                  </Text>
                </View>
                <Text
                  style={{ fontSize: scalePx(14, scale, 12, 16) }}
                  className="mt-1.5 text-center font-medium text-slate-400">
                  {rankCopy.tagline}
                </Text>
              </View>

              {/* Final Score & Average Speed */}
              <View className="flex-row gap-3">
                <View
                  style={{ padding: scalePx(16, scale, 12, 20) }}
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
                  style={{ padding: scalePx(16, scale, 12, 20) }}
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

              {/* 10-Emoji Timeline Row */}
              <View
                style={{ padding: scalePx(14, scale, 12, 18) }}
                className="rounded-2xl border border-[#1E293B] bg-[#111827]">
                <Text
                  style={{ fontSize: scalePx(11, scale, 10, 13) }}
                  className="mb-2.5 text-center font-bold uppercase tracking-widest text-slate-400">
                  {t.results.timelineTitle}
                </Text>
                <View className="flex-row flex-wrap items-center justify-center gap-1">
                  {emojiList.map((emoji, index) => (
                    <Pressable
                      key={index}
                      accessibilityRole="button"
                      accessibilityLabel={t.results.inspectCardA11y(index + 1)}
                      onPress={() => onInspectCard(index)}
                      style={{ height: emojiTileSize, width: emojiTileSize }}
                      className="items-center justify-center rounded-lg border border-[#1E293B] bg-[#090D16] hover:border-slate-500 active:scale-95">
                      <Text style={{ fontSize: scalePx(15, scale, 13, 18) }}>{emoji}</Text>
                    </Pressable>
                  ))}
                </View>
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

              {/* Primary Share + Inspect / Home Actions */}
              <View className="gap-2.5">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.results.shareResultsA11y}
                  onPress={handleShare}
                  style={{ paddingVertical: scalePx(16, scale, 13, 20) }}
                  className="items-center justify-center rounded-2xl border-b-4 border-emerald-700 bg-[#22C55E] hover:bg-[#16A34A] active:translate-y-0.5">
                  <Text
                    style={{ fontSize: scalePx(17, scale, 15, 20) }}
                    className="font-black tracking-wide text-[#052E16]">
                    {t.results.shareResultsButton}
                  </Text>
                </Pressable>

                <View className="flex-row gap-2.5">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.results.inspectCardsButton}
                    onPress={() => onInspectCard(0)}
                    style={{ paddingVertical: scalePx(13, scale, 11, 16) }}
                    className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-sky-400/35 bg-sky-500/15 hover:bg-sky-500/25">
                    <Eye size={scalePx(16, scale, 15, 19)} color="#7DD3FC" />
                    <Text
                      style={{ fontSize: scalePx(13, scale, 12, 15) }}
                      className="font-extrabold uppercase tracking-wider text-sky-200">
                      {t.results.inspectCardsButton}
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.results.homeButton}
                    onPress={onHome}
                    style={{ paddingVertical: scalePx(13, scale, 11, 16) }}
                    className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-[#1E293B] bg-[#111827] hover:bg-[#1E293B]">
                    <Home size={scalePx(16, scale, 15, 19)} color="#E2E8F0" />
                    <Text
                      style={{ fontSize: scalePx(13, scale, 12, 15) }}
                      className="font-extrabold uppercase tracking-wider text-slate-200">
                      {t.results.homeButton}
                    </Text>
                  </Pressable>
                </View>
              </View>

              {/* Switch Daily Category */}
              <View
                style={{ padding: scalePx(14, scale, 12, 18) }}
                className="rounded-2xl border border-[#1E293B] bg-[#111827]">
                <Text
                  style={{ fontSize: scalePx(11, scale, 10, 13) }}
                  className="mb-2.5 text-center font-bold uppercase tracking-widest text-slate-400">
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
                        onPress={() => onSelectCategory(cat.id)}
                        style={{ paddingVertical: scalePx(10, scale, 8, 12) }}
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
              </ScrollView>
            </View>

            {/* Right Column: Round-by-Round Breakdown + Teaser & Feedback */}
            <View
              style={{ flex: 1, minHeight: 0 }}
              className="border-l border-[#1E293B] bg-[#0B101D]">
              <ScrollView
                className="flex-1"
                contentContainerStyle={{
                  padding: scalePx(28, scale, 20, 36),
                  gap: scalePx(14, scale, 10, 18),
                }}
                showsVerticalScrollIndicator={false}>
                {matchups.length > 0 && (
                  <View style={{ gap: scalePx(10, scale, 8, 12) }}>
                    <View className="flex-row items-center justify-between">
                      <Text
                        style={{ fontSize: scalePx(12, scale, 11, 14) }}
                        className="font-extrabold uppercase tracking-widest text-slate-300">
                        {t.results.roundBreakdownTitle}
                      </Text>
                      <Text
                        style={{ fontSize: scalePx(12, scale, 11, 14) }}
                        className="font-medium text-slate-400">
                        {t.results.tapRowToInspect}
                      </Text>
                    </View>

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
                          onPress={() => onInspectCard(idx)}
                          style={{
                            paddingHorizontal: scalePx(16, scale, 14, 20),
                            paddingVertical: scalePx(12, scale, 10, 15),
                          }}
                          className="flex-row items-center justify-between gap-3 rounded-2xl border border-[#1E293B] bg-[#111827] hover:border-slate-500 active:scale-[0.99]">
                          <View className="min-w-0 flex-1 flex-row items-center gap-3">
                            <View className="items-center justify-center">
                              {outcome === 'correct' ? (
                                <CheckCircle2 size={scalePx(20, scale, 18, 24)} color="#34D399" />
                              ) : outcome === 'timeout' ? (
                                <Clock size={scalePx(20, scale, 18, 24)} color="#FB923C" />
                              ) : (
                                <XCircle size={scalePx(20, scale, 18, 24)} color="#FB7185" />
                              )}
                            </View>

                            <View className="min-w-0 flex-1">
                              <Text
                                style={{ fontSize: scalePx(14, scale, 13, 16) }}
                                className="font-bold text-white"
                                numberOfLines={1}>
                                #{idx + 1} {matchup.track_a.title} ({matchup.track_a.popularity}){' '}
                                {t.results.vsSeparator} {matchup.track_b.title} (
                                {matchup.track_b.popularity})
                              </Text>
                              <Text
                                style={{ fontSize: scalePx(12, scale, 11, 14) }}
                                className="mt-0.5 text-slate-400"
                                numberOfLines={1}>
                                {formatGuessLabel(guess, outcome)} • {t.results.answerPrefixShort}{' '}
                                {answerLabel}
                                {typeof timeMs === 'number' ? ` • ${formatSeconds(timeMs)}` : ''}
                              </Text>
                            </View>
                          </View>

                          <View className="flex-row items-center gap-2">
                            <Text
                              style={{
                                fontSize: scalePx(14, scale, 13, 16),
                                fontVariant: ['tabular-nums'],
                              }}
                              className={`font-extrabold ${
                                outcome === 'correct' ? 'text-emerald-300' : 'text-rose-300'
                              }`}>
                              {outcome === 'correct'
                                ? typeof pts === 'number'
                                  ? `+${formatNumber(pts)}`
                                  : t.results.hitLabel
                                : '0'}
                            </Text>
                            <ChevronRight size={16} color="#64748B" />
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                )}

                {/* Mobile App Teaser + Feedback */}
                <View
                  style={{ padding: scalePx(16, scale, 14, 20) }}
                  className="rounded-2xl border border-violet-500/30 bg-violet-950/25">
                  <View className="mb-1.5 flex-row items-center gap-2">
                    <Sparkles size={scalePx(16, scale, 14, 18)} color="#A78BFA" />
                    <Text
                      style={{ fontSize: scalePx(12, scale, 11, 14) }}
                      className="font-extrabold uppercase tracking-widest text-violet-300">
                      {t.results.mobileTeaserTitle}
                    </Text>
                  </View>
                  <Text
                    style={{
                      fontSize: scalePx(13, scale, 12, 15),
                      lineHeight: scalePx(20, scale, 18, 23),
                    }}
                    className="text-slate-300">
                    {t.results.mobileTeaserBody}
                  </Text>
                </View>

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
            </View>
          </View>
        </View>
      </Modal>
    );
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onHome}>
      <View
        className="flex-1 items-center justify-center bg-black/80 px-4 pt-4 pb-8"
        style={
          Platform.OS === 'web'
            ? ({
                paddingBottom: 'calc(24px + env(safe-area-inset-bottom, 0px))',
              } as unknown as object)
            : undefined
        }>
        <View className="max-h-full w-full max-w-[448px] overflow-hidden rounded-3xl border border-[#1E293B] bg-[#090D16] shadow-2xl">
          <ScrollView
            contentContainerClassName="p-5 gap-4"
            showsVerticalScrollIndicator={false}>
            {/* Header */}
            <View className="items-center gap-1.5">
              <Text className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-400">
                {t.results.headerComplete(formatIsoDate(playDate))}
              </Text>
              <Text className="text-center text-sm font-extrabold text-white">
                {t.results.categoryLabel(categoryLabel)}
              </Text>
              <View className="flex-row items-center gap-1.5 rounded-full border border-slate-700 bg-[#111827] px-3 py-1">
                <Lock size={11} color="#94A3B8" />
                <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                  {t.results.lockNotice}
                </Text>
              </View>
            </View>

            {/* Large Animated Rank Badge */}
            <View className="items-center py-1">
              <Animated.View
                style={animatedBadgeStyle}
                className={`h-28 w-28 items-center justify-center rounded-full border-2 shadow-lg ${rankStyle.badgeClass}`}>
                <View
                  className={`h-22 w-22 items-center justify-center rounded-full border px-5 py-3 ${rankStyle.ringClass}`}>
                  <Text className={`text-5xl font-black leading-none ${rankStyle.letterClass}`}>
                    {rankStyle.grade}
                  </Text>
                </View>
              </Animated.View>

              <View
                className={`mt-3 rounded-full border px-3.5 py-1 ${rankStyle.pillClass}`}>
                <Text className={`text-xs font-black uppercase tracking-widest ${rankStyle.pillTextClass}`}>
                  {rankCopy.label}
                </Text>
              </View>
              <Text className="mt-1.5 text-xs font-medium text-slate-400">
                {rankCopy.tagline}
              </Text>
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

            {/* 10-Emoji Timeline Row (Tappable to inspect card) */}
            <View className="rounded-2xl border border-[#1E293B] bg-[#111827] px-2.5 py-3">
              <Text className="mb-2 text-center text-[11px] font-bold uppercase tracking-widest text-slate-400">
                {t.results.timelineTitle}
              </Text>
              <View className="flex-row flex-wrap items-center justify-center gap-1 sm:gap-1.5">
                {emojiList.map((emoji, index) => (
                  <Pressable
                    key={index}
                    accessibilityRole="button"
                    accessibilityLabel={t.results.inspectCardA11y(index + 1)}
                    onPress={() => onInspectCard(index)}
                    className="h-7 w-6 items-center justify-center rounded-md border border-[#1E293B] bg-[#090D16] hover:border-slate-500 active:scale-95 sm:h-7 sm:w-7 sm:rounded-lg">
                    <Text className="text-xs sm:text-sm">{emoji}</Text>
                  </Pressable>
                ))}
              </View>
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

            {/* Primary Share Button + Inspect / Home Actions */}
            <View className="gap-2.5">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.results.shareResultsA11y}
                onPress={handleShare}
                className="items-center justify-center rounded-2xl border-b-4 border-emerald-700 bg-[#22C55E] py-4 hover:bg-[#16A34A] active:translate-y-0.5">
                <Text className="text-base font-black tracking-wide text-[#052E16]">
                  {t.results.shareResultsButton}
                </Text>
              </Pressable>

              <View className="flex-row gap-2.5">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.results.inspectCardsButton}
                  onPress={() => onInspectCard(0)}
                  className="flex-1 flex-row items-center justify-center gap-1.5 rounded-2xl border border-sky-400/35 bg-sky-500/15 py-3 hover:bg-sky-500/25">
                  <Eye size={15} color="#7DD3FC" />
                  <Text className="text-xs font-extrabold uppercase tracking-wider text-sky-200">
                    {t.results.inspectCardsButton}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.results.homeButton}
                  onPress={onHome}
                  className="flex-1 flex-row items-center justify-center gap-1.5 rounded-2xl border border-[#1E293B] bg-[#111827] py-3 hover:bg-[#1E293B]">
                  <Home size={15} color="#E2E8F0" />
                  <Text className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                    {t.results.homeButton}
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Switch Daily Category */}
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
                      onPress={() => onSelectCategory(cat.id)}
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

            {/* Round-by-Round Breakdown */}
            {matchups.length > 0 && (
              <View className="gap-2">
                <View className="flex-row items-center justify-between">
                  <Text className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                    {t.results.roundBreakdownTitle}
                  </Text>
                  <Text className="text-[11px] font-medium text-slate-500">
                    {t.results.tapRowToInspect}
                  </Text>
                </View>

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
                      onPress={() => onInspectCard(idx)}
                      className="flex-row items-center justify-between gap-2 rounded-2xl border border-[#1E293B] bg-[#111827] px-3.5 py-2.5 hover:border-slate-600 active:scale-[0.99]">
                      <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
                        <View className="items-center justify-center">
                          {outcome === 'correct' ? (
                            <CheckCircle2 size={18} color="#34D399" />
                          ) : outcome === 'timeout' ? (
                            <Clock size={18} color="#FB923C" />
                          ) : (
                            <XCircle size={18} color="#FB7185" />
                          )}
                        </View>

                        <View className="min-w-0 flex-1">
                          <Text className="text-xs font-bold text-white" numberOfLines={1}>
                            #{idx + 1} {matchup.track_a.title} ({matchup.track_a.popularity}){' '}
                            {t.results.vsSeparator} {matchup.track_b.title} (
                            {matchup.track_b.popularity})
                          </Text>
                          <Text className="mt-0.5 text-[11px] text-slate-400" numberOfLines={1}>
                            {formatGuessLabel(guess, outcome)} • {t.results.answerPrefixShort}{' '}
                            {answerLabel}
                            {typeof timeMs === 'number' ? ` • ${formatSeconds(timeMs)}` : ''}
                          </Text>
                        </View>
                      </View>

                      <View className="flex-row items-center gap-1.5">
                        <Text
                          className={`text-xs font-extrabold ${
                            outcome === 'correct' ? 'text-emerald-300' : 'text-rose-300'
                          }`}>
                          {outcome === 'correct'
                            ? typeof pts === 'number'
                              ? `+${formatNumber(pts)}`
                              : t.results.hitLabel
                            : '0'}
                        </Text>
                        <ChevronRight size={14} color="#64748B" />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/* Mobile App Teaser Card */}
            <View className="rounded-2xl border border-violet-500/30 bg-violet-950/25 p-3.5">
              <View className="mb-1 flex-row items-center gap-1.5">
                <Sparkles size={14} color="#A78BFA" />
                <Text className="text-[11px] font-extrabold uppercase tracking-widest text-violet-300">
                  {t.results.mobileTeaserTitle}
                </Text>
              </View>
              <Text className="text-xs leading-5 text-slate-300">
                {t.results.mobileTeaserBody}
              </Text>
            </View>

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
        </View>
      </View>
    </Modal>
  );
}
