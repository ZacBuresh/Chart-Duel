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
import { Check, Clock, Home, RotateCcw, Sparkles, Trophy } from 'lucide-react-native';

import type { DuelOutcome } from '../services/storage';

export type RankGrade = 'S' | 'A' | 'B' | 'C' | 'D';

interface RankStyle {
  grade: RankGrade;
  label: string;
  tagline: string;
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
        label: 'S-Rank',
        tagline: 'Chart Oracle • Untouchable Run',
        badgeClass: 'border-amber-400/60 bg-amber-500/20',
        ringClass: 'border-amber-300/50 bg-amber-400/15',
        letterClass: 'text-amber-300',
        pillClass: 'border-amber-400/40 bg-amber-500/20',
        pillTextClass: 'text-amber-200',
      };
    case 'A':
      return {
        grade,
        label: 'A-Rank',
        tagline: 'Platinum A&R • Elite Instincts',
        badgeClass: 'border-emerald-400/60 bg-emerald-500/20',
        ringClass: 'border-emerald-300/50 bg-emerald-400/15',
        letterClass: 'text-emerald-300',
        pillClass: 'border-emerald-400/40 bg-emerald-500/20',
        pillTextClass: 'text-emerald-200',
      };
    case 'B':
      return {
        grade,
        label: 'B-Rank',
        tagline: 'Hitmaker • Sharp Chart Sense',
        badgeClass: 'border-sky-400/60 bg-sky-500/20',
        ringClass: 'border-sky-300/50 bg-sky-400/15',
        letterClass: 'text-sky-300',
        pillClass: 'border-sky-400/40 bg-sky-500/20',
        pillTextClass: 'text-sky-200',
      };
    case 'C':
      return {
        grade,
        label: 'C-Rank',
        tagline: 'Playlist Curator • Solid Pace',
        badgeClass: 'border-violet-400/60 bg-violet-500/20',
        ringClass: 'border-violet-300/50 bg-violet-400/15',
        letterClass: 'text-violet-300',
        pillClass: 'border-violet-400/40 bg-violet-500/20',
        pillTextClass: 'text-violet-200',
      };
    case 'D':
      return {
        grade,
        label: 'D-Rank',
        tagline: 'Crate Digger • Run It Back',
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
  themeTitle: string;
  playDate: string;
  score: number;
  results: DuelOutcome[];
  answerTimesMs: number[];
  onReplay: () => void;
  onHome: () => void;
}

export function ResultsModal({
  visible,
  themeTitle,
  playDate,
  score,
  results,
  answerTimesMs,
  onReplay,
  onHome,
}: ResultsModalProps) {
  const [showToast, setShowToast] = useState(false);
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

  const rankStyle = getRankStyle(score);
  const emojiList = results.map(outcomeToEmoji);
  const emojiRow = emojiList.join('');
  const correctCount = results.filter((outcome) => outcome === 'correct').length;

  const avgSpeedDisplay =
    answerTimesMs.length > 0
      ? `${(answerTimesMs.reduce((sum, ms) => sum + ms, 0) / answerTimesMs.length / 1000).toFixed(2)}s`
      : '—';

  const handleShare = async () => {
    const shareText = `Chart Duel Daily ⚡ [${themeTitle}]\nScore: ${score} (${rankStyle.label})\n${emojiRow}\nPlay at: https://chartduel.com`;

    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(shareText);
      } catch {
        // Clipboard access may be restricted in non-interactive browser contexts
      }
    }

    setShowToast(true);
    if (toastTimeoutRef.current !== null) {
      clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = setTimeout(() => {
      setShowToast(false);
    }, 2500);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onHome}>
      <View className="flex-1 items-center justify-center bg-black/80 px-4 py-6">
        <View className="max-h-full w-full max-w-[448px] overflow-hidden rounded-3xl border border-[#1E293B] bg-[#090D16] shadow-2xl">
          <ScrollView
            contentContainerClassName="p-5 gap-4"
            showsVerticalScrollIndicator={false}>
            {/* Header */}
            <View className="items-center">
              <Text className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-400">
                Daily Duel Complete • {playDate}
              </Text>
              <Text className="mt-0.5 text-center text-sm font-semibold text-slate-400">
                {themeTitle}
              </Text>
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
                  {rankStyle.label}
                </Text>
              </View>
              <Text className="mt-1.5 text-xs font-medium text-slate-400">
                {rankStyle.tagline}
              </Text>
            </View>

            {/* Final Score & Average Answer Speed */}
            <View className="flex-row gap-3">
              <View className="flex-1 items-center rounded-2xl border border-[#1E293B] bg-[#111827] p-3.5">
                <View className="flex-row items-center gap-1.5">
                  <Trophy size={14} color="#4ADE80" />
                  <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Final Score
                  </Text>
                </View>
                <Text className="mt-1 text-2xl font-black text-white">
                  {score.toLocaleString()}
                </Text>
                <Text className="text-[11px] text-slate-500">
                  {correctCount}/{results.length || 10} correct
                </Text>
              </View>

              <View className="flex-1 items-center rounded-2xl border border-[#1E293B] bg-[#111827] p-3.5">
                <View className="flex-row items-center gap-1.5">
                  <Clock size={14} color="#38BDF8" />
                  <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Avg Speed
                  </Text>
                </View>
                <Text className="mt-1 text-2xl font-black text-sky-300">
                  {avgSpeedDisplay}
                </Text>
                <Text className="text-[11px] text-slate-500">per card</Text>
              </View>
            </View>

            {/* 10-Emoji Timeline Row */}
            <View className="rounded-2xl border border-[#1E293B] bg-[#111827] p-3.5">
              <Text className="mb-2 text-center text-[11px] font-bold uppercase tracking-widest text-slate-400">
                Deck Timeline
              </Text>
              <View className="flex-row flex-wrap items-center justify-center gap-1.5">
                {emojiList.map((emoji, index) => (
                  <View
                    key={index}
                    className="h-8 w-8 items-center justify-center rounded-lg border border-[#1E293B] bg-[#090D16]">
                    <Text className="text-base">{emoji}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Copied Toast */}
            {showToast && (
              <View className="flex-row items-center justify-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 py-2">
                <Check size={15} color="#34D399" />
                <Text className="text-xs font-extrabold text-emerald-200">
                  Copied to clipboard!
                </Text>
              </View>
            )}

            {/* Primary Share Button + Secondary Actions */}
            <View className="gap-2.5">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Share Results"
                onPress={handleShare}
                className="items-center justify-center rounded-2xl border-b-4 border-emerald-700 bg-[#22C55E] py-4 hover:bg-[#16A34A] active:translate-y-0.5">
                <Text className="text-base font-black tracking-wide text-[#052E16]">
                  Share Results 📋
                </Text>
              </Pressable>

              <View className="flex-row gap-2.5">
                <Pressable
                  accessibilityRole="button"
                  onPress={onReplay}
                  className="flex-1 flex-row items-center justify-center gap-1.5 rounded-2xl border border-[#1E293B] bg-[#111827] py-3 hover:bg-[#1E293B]">
                  <RotateCcw size={15} color="#E2E8F0" />
                  <Text className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                    Play Again
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={onHome}
                  className="flex-1 flex-row items-center justify-center gap-1.5 rounded-2xl border border-[#1E293B] bg-[#111827] py-3 hover:bg-[#1E293B]">
                  <Home size={15} color="#E2E8F0" />
                  <Text className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                    Home
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Mobile App Teaser Card */}
            <View className="rounded-2xl border border-violet-500/30 bg-violet-950/25 p-3.5">
              <View className="mb-1 flex-row items-center gap-1.5">
                <Sparkles size={14} color="#A78BFA" />
                <Text className="text-[11px] font-extrabold uppercase tracking-widest text-violet-300">
                  Mobile Sneak Peek
                </Text>
              </View>
              <Text className="text-xs leading-5 text-slate-300">
                Coming Soon to iOS &amp; Android: Unlock Daily Re-Run Tokens, Multiplier Shields
                🛡️, and 1-Tap Save to Spotify Playlist!
              </Text>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
