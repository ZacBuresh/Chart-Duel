import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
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
  XCircle,
} from 'lucide-react-native';

import { useI18n } from '@/i18n';
import { trackFeatureUsed } from '../services/monitoring';
import type { DuelGuess, DuelOutcome } from '../services/storage';
import {
  DUEL_CATEGORIES,
  type DuelCategory,
  type Matchup,
} from '../services/supabase';

export type RankGrade = 'S' | 'A' | 'B' | 'C' | 'D';

interface RankStyle {
  grade: RankGrade;
  badgeClass: string;
  ringClass: string;
  letterClass: string;
  pillClass: string;
  pillTextClass: string;
}

export function getRankGrade(score: number): RankGrade {
  if (score >= 9000) return 'S';
  if (score >= 8000) return 'A';
  if (score >= 6500) return 'B';
  if (score >= 5000) return 'C';
  return 'D';
}

function getRankStyle(score: number): RankStyle {
  const grade = getRankGrade(score);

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
        badgeClass: 'border-rose-400/60 bg-rose-500/20',
        ringClass: 'border-rose-300/50 bg-rose-400/15',
        letterClass: 'text-rose-300',
        pillClass: 'border-rose-400/40 bg-rose-500/20',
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
  const [toastStatus, setToastStatus] = useState<'copied' | 'failed' | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
  const rankStyle = getRankStyle(score);
  const rankCopy = t.results.ranks[rankStyle.grade];
  const emojiList = results.map(outcomeToEmoji);
  const emojiRow = emojiList.join('');
  const correctCount = results.filter((outcome) => outcome === 'correct').length;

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

    let copiedOk = false;
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(shareText);
        copiedOk = true;
      } catch {
        copiedOk = false;
      }
    }

    setToastStatus(copiedOk ? 'copied' : 'failed');
    if (toastTimeoutRef.current !== null) {
      clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = setTimeout(() => {
      setToastStatus(null);
    }, 2500);
  };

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
            <View className="rounded-2xl border border-[#1E293B] bg-[#111827] p-3.5">
              <Text className="mb-2 text-center text-[11px] font-bold uppercase tracking-widest text-slate-400">
                {t.results.timelineTitle}
              </Text>
              <View className="flex-row flex-wrap items-center justify-center gap-1.5">
                {emojiList.map((emoji, index) => (
                  <Pressable
                    key={index}
                    accessibilityRole="button"
                    accessibilityLabel={t.results.inspectCardA11y(index + 1)}
                    onPress={() => onInspectCard(index)}
                    className="h-8 w-8 items-center justify-center rounded-lg border border-[#1E293B] bg-[#090D16] hover:border-slate-500 active:scale-95">
                    <Text className="text-base">{emoji}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Copied / Failed Toast */}
            {toastStatus === 'copied' && (
              <View className="flex-row items-center justify-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 py-2">
                <Check size={15} color="#34D399" />
                <Text className="text-xs font-extrabold text-emerald-200">
                  {t.results.copiedToast}
                </Text>
              </View>
            )}
            {toastStatus === 'failed' && (
              <View className="flex-row items-center justify-center gap-2 rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 py-2">
                <AlertCircle size={15} color="#FB7185" />
                <Text className="text-xs font-extrabold text-rose-200">
                  {t.results.clipboardFailedToast}
                </Text>
              </View>
            )}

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
                  const isTie = matchup.track_a.popularity === matchup.track_b.popularity;
                  const answerLabel = isTie
                    ? t.results.answerTieShort
                    : matchup.correct_direction === 'UP'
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
