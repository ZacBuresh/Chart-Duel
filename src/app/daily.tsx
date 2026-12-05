import { useEffect } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ArrowLeft, Check, Clock, Trophy, X, Zap } from 'lucide-react-native';

import { TrackCard } from '@/components/chart-duel/track-card';
import { ResultsModal } from '../../components/ResultsModal';
import { CARD_DURATION_MS, useDailyDuel } from '../../hooks/useDailyDuel';

function formatCombo(combo: number): string {
  return Number.isInteger(combo * 10) ? `${combo.toFixed(1)}x` : `${combo.toFixed(2)}x`;
}

export default function DailyDuelScreen() {
  const {
    clash,
    matchups,
    currentMatchup,
    currentCardIndex,
    score,
    comboMultiplier,
    results,
    answerTimesMs,
    remainingMs,
    status,
    isHydrated,
    lastFeedback,
    startDuel,
    submitGuess,
    resetDuel,
  } = useDailyDuel();

  // Start or resume the daily duel automatically once hydration completes
  useEffect(() => {
    if (isHydrated && status === 'idle') {
      startDuel();
    }
  }, [isHydrated, startDuel, status]);

  // Desktop keyboard shortcuts (ArrowUp/W for HIGHER, ArrowDown/S for LOWER)
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (status !== 'playing') return;

      if (event.key === 'ArrowUp' || event.key === 'w' || event.key === 'W') {
        event.preventDefault();
        submitGuess('UP');
      } else if (event.key === 'ArrowDown' || event.key === 's' || event.key === 'S') {
        event.preventDefault();
        submitGuess('DOWN');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, submitGuess]);

  const totalCards = matchups.length || 10;
  const displayCardNumber = Math.min(currentCardIndex + 1, totalCards);
  const timerPercent = Math.max(0, Math.min(100, (remainingMs / CARD_DURATION_MS) * 100));
  const isDangerTime = remainingMs < 1500;
  const isFeedback = status === 'feedback';

  return (
    <SafeAreaView className="flex-1 bg-[#090D16]">
      <ScrollView
        contentContainerClassName="flex-grow px-4 py-4"
        showsVerticalScrollIndicator={false}>
        <View className="flex-1 justify-between gap-4">
          {/* Top Navigation & HUD */}
          <View className="gap-3">
            <View className="flex-row items-center justify-between gap-2">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to Home"
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
                className="h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#111827] hover:bg-[#1E293B]">
                <ArrowLeft size={17} color="#CBD5E1" />
              </Pressable>

              <View className="rounded-xl border border-[#1E293B] bg-[#111827] px-3 py-1.5">
                <Text className="text-xs font-extrabold tracking-wide text-slate-200">
                  Card {displayCardNumber}/{totalCards}
                </Text>
              </View>

              <View className="flex-row items-center gap-2">
                <View className="flex-row items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#111827] px-3 py-1.5">
                  <Trophy size={14} color="#4ADE80" />
                  <Text className="text-xs font-extrabold text-white">
                    {score.toLocaleString()}
                  </Text>
                </View>

                <View className="flex-row items-center gap-1 rounded-xl border border-amber-400/30 bg-amber-500/15 px-2.5 py-1.5">
                  <Zap size={13} color="#FBBF24" />
                  <Text className="text-xs font-black text-amber-300">
                    {formatCombo(comboMultiplier)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Countdown Progress Bar (5000ms -> 0ms, turns red under 1500ms) */}
            {status !== 'completed' && (
              <View className="gap-1.5">
                <View className="flex-row items-center justify-between">
                  <Text className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                    {clash.theme_title}
                  </Text>
                  <View className="flex-row items-center gap-1">
                    <Clock size={12} color={isDangerTime ? '#EF4444' : '#94A3B8'} />
                    <Text
                      className={`font-mono text-xs font-extrabold ${
                        isDangerTime ? 'text-red-500' : 'text-slate-200'
                      }`}>
                      {(remainingMs / 1000).toFixed(2)}s
                    </Text>
                  </View>
                </View>

                <View className="h-2.5 w-full overflow-hidden rounded-full bg-[#1E293B]">
                  <View
                    className={`h-full rounded-full ${
                      isDangerTime ? 'bg-red-500' : 'bg-[#22C55E]'
                    }`}
                    style={{ width: `${timerPercent}%` }}
                  />
                </View>
              </View>
            )}
          </View>

          {/* Main Content */}
          {!isHydrated ? (
            <View className="flex-1 items-center justify-center py-16">
              <Text className="text-sm font-bold uppercase tracking-widest text-slate-400">
                Loading Daily Deck...
              </Text>
            </View>
          ) : currentMatchup ? (
            <View className="flex-1 justify-between gap-4">
              {/* Arena: Top Anchor Card + VS Divider + Bottom Challenger Card */}
              <View className="gap-2">
                <TrackCard role="anchor" track={currentMatchup.track_a} revealed />

                {/* VS Divider Badge */}
                <View className="z-10 -my-3 items-center justify-center">
                  <View
                    className={`h-11 w-11 items-center justify-center rounded-full border-2 shadow-md ${
                      !isFeedback
                        ? 'border-[#1E293B] bg-[#090D16]'
                        : lastFeedback?.outcome === 'correct'
                          ? 'border-emerald-400 bg-emerald-950'
                          : 'border-rose-500 bg-rose-950'
                    }`}>
                    {!isFeedback ? (
                      <Text className="text-xs font-black tracking-widest text-white">VS</Text>
                    ) : lastFeedback?.outcome === 'correct' ? (
                      <Check size={20} color="#34D399" />
                    ) : (
                      <X size={20} color="#FB7185" />
                    )}
                  </View>
                </View>

                <TrackCard
                  role="challenger"
                  track={currentMatchup.track_b}
                  revealed={isFeedback}
                  outcome={lastFeedback?.outcome ?? null}
                  pointsAwarded={lastFeedback?.pointsAwarded ?? 0}
                />
              </View>

              {/* Bottom Tactile Controls */}
              <View className="gap-2 pt-1">
                <View className="flex-row gap-3">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="HIGHER"
                    disabled={status !== 'playing'}
                    onPress={() => submitGuess('UP')}
                    className={`flex-1 items-center justify-center rounded-2xl border-b-4 border-emerald-700 bg-[#22C55E] py-4 active:translate-y-0.5 ${
                      status !== 'playing' ? 'opacity-60' : 'hover:bg-[#16A34A]'
                    }`}>
                    <Text className="text-lg font-black tracking-wide text-[#052E16]">
                      HIGHER 📈
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="LOWER"
                    disabled={status !== 'playing'}
                    onPress={() => submitGuess('DOWN')}
                    className={`flex-1 items-center justify-center rounded-2xl border-b-4 border-rose-800 bg-rose-500 py-4 active:translate-y-0.5 ${
                      status !== 'playing' ? 'opacity-60' : 'hover:bg-rose-600'
                    }`}>
                    <Text className="text-lg font-black tracking-wide text-white">
                      LOWER 📉
                    </Text>
                  </Pressable>
                </View>

                <Text className="text-center text-[11px] text-slate-500">
                  Shortcuts: ↑ / W for HIGHER • ↓ / S for LOWER
                </Text>
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {status === 'completed' && (
        <ResultsModal
          visible
          themeTitle={clash.theme_title}
          playDate={clash.play_date}
          score={score}
          results={results}
          answerTimesMs={answerTimesMs}
          onReplay={resetDuel}
          onHome={() => router.replace('/')}
        />
      )}
    </SafeAreaView>
  );
}
