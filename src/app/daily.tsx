import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  RefreshCw,
  Trophy,
  X,
  Zap,
} from 'lucide-react-native';

import { FeedbackModal } from '@/components/chart-duel/feedback-modal';
import { TrackCard } from '@/components/chart-duel/track-card';
import { VolumeControl } from '@/components/chart-duel/volume-control';
import { useI18n } from '@/i18n';
import { ResultsModal } from '../../components/ResultsModal';
import { useAudioSnippet } from '../../hooks/useAudioSnippet';
import {
  CARD_DURATION_MS,
  DANGER_TIME_MS,
  useDailyDuel,
  type DuelGuess,
} from '../../hooks/useDailyDuel';
import { trackFeatureUsed } from '../../services/monitoring';
import { loadAllDailyDuelStates } from '../../services/storage';
import {
  DUEL_CATEGORIES,
  getLocalIsoDate,
  parseDuelCategory,
  type DuelCategory,
} from '../../services/supabase';

const CATEGORY_DOT_CLASS: Record<DuelCategory, string> = {
  general: 'bg-emerald-400',
  pop: 'bg-pink-400',
  rap: 'bg-amber-400',
  rock: 'bg-sky-400',
};

export default function DailyDuelScreen() {
  const { t, formatNumber, formatSeconds, formatCombo } = useI18n();
  const { category: rawCategory } = useLocalSearchParams<{ category?: string | string[] }>();
  const category = parseDuelCategory(rawCategory);
  const categoryLabel = t.categories[category].label;

  const {
    clash,
    matchups,
    currentMatchup,
    currentCardIndex,
    score,
    comboMultiplier,
    results,
    guesses,
    pointsByCard,
    answerTimesMs,
    remainingMs,
    status,
    isHydrated,
    loadError,
    loadErrorCode,
    loadErrorStatus,
    lastFeedback,
    startDuel,
    submitGuess,
    retryLoad,
  } = useDailyDuel(category);

  const {
    activeTrackId,
    isPlaying: isSnippetPlaying,
    progress: snippetProgress,
    volume,
    isMuted,
    setVolume,
    toggleMute,
    playTrack,
    toggleTrack,
    stop: stopAudio,
  } = useAudioSnippet();

  const [inspectState, setInspectState] = useState<{
    category: DuelCategory;
    active: boolean;
    index: number;
  }>({ category, active: false, index: 0 });
  const [showFeedback, setShowFeedback] = useState(false);

  const isCompleted = isHydrated && status === 'completed';
  const isInspectingCards = inspectState.category === category && inspectState.active;
  const inspectIndex = inspectState.category === category ? inspectState.index : 0;
  const showResultsModal = isCompleted && !isInspectingCards;

  // Start or resume an unfinished daily duel automatically once hydration completes
  useEffect(() => {
    if (isHydrated && status === 'idle' && matchups.length > 0 && !loadError) {
      startDuel();
    }
  }, [isHydrated, loadError, matchups.length, startDuel, status]);

  // Auto-play the Challenger track's 30s snippet on each active card (when unmuted)
  useEffect(() => {
    if (!isHydrated) return;

    if (status === 'playing' && currentMatchup?.track_b.preview_url) {
      playTrack(
        currentMatchup.track_b.id,
        currentMatchup.track_b.preview_url,
        currentMatchup.track_b.deezer_id
      );
    } else if (status === 'completed' && showResultsModal) {
      stopAudio();
    }
  }, [
    currentMatchup?.track_b.deezer_id,
    currentMatchup?.track_b.id,
    currentMatchup?.track_b.preview_url,
    isHydrated,
    playTrack,
    showResultsModal,
    status,
    stopAudio,
  ]);

  const handleInspectCard = useCallback(
    (cardIndex: number) => {
      const clamped = Math.max(0, Math.min(cardIndex, Math.max(0, matchups.length - 1)));
      trackFeatureUsed('results_inspect_card', {
        category,
        card_index: clamped,
      });
      setInspectState({ category, active: true, index: clamped });
    },
    [category, matchups.length]
  );

  const handleSelectCategory = useCallback(
    (nextCategory: DuelCategory) => {
      trackFeatureUsed('category_switch', {
        category: nextCategory,
        location: 'results',
      });
      stopAudio();
      router.replace({ pathname: '/daily', params: { category: nextCategory } });
    },
    [stopAudio]
  );

  const handleToggleMute = useCallback(() => {
    trackFeatureUsed('audio_mute_toggle', {
      muted: !isMuted,
      category,
    });
    toggleMute();
  }, [category, isMuted, toggleMute]);

  const handleToggleTrackSnippet = useCallback(
    (
      role: 'anchor' | 'challenger',
      trackId: string,
      previewUrl: string,
      deezerId?: number | null
    ) => {
      const willPause = isSnippetPlaying && activeTrackId === trackId;
      trackFeatureUsed('audio_snippet_toggle', {
        action: willPause ? 'pause' : 'play',
        role,
        category,
      });
      toggleTrack(trackId, previewUrl, deezerId);
    },
    [activeTrackId, category, isSnippetPlaying, toggleTrack]
  );

  // Desktop keyboard shortcuts (QWERTY + French AZERTY):
  // - Playing: ArrowUp/W/Z for HIGHER, ArrowDown/S for LOWER
  // - Inspecting completed duel: ArrowLeft/A/Q for Prev, ArrowRight/D for Next, R/Escape for Summary
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (showFeedback) return;

      if (isHydrated && status === 'playing') {
        if (
          event.key === 'ArrowUp' ||
          event.key === 'w' ||
          event.key === 'W' ||
          event.key === 'z' ||
          event.key === 'Z'
        ) {
          event.preventDefault();
          submitGuess('UP');
        } else if (event.key === 'ArrowDown' || event.key === 's' || event.key === 'S') {
          event.preventDefault();
          submitGuess('DOWN');
        }
        return;
      }

      if (isCompleted && isInspectingCards) {
        if (
          event.key === 'ArrowLeft' ||
          event.key === 'a' ||
          event.key === 'A' ||
          event.key === 'q' ||
          event.key === 'Q'
        ) {
          event.preventDefault();
          setInspectState((prev) => ({
            category,
            active: true,
            index: Math.max(0, (prev.category === category ? prev.index : 0) - 1),
          }));
        } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
          event.preventDefault();
          setInspectState((prev) => ({
            category,
            active: true,
            index: Math.min(
              Math.max(0, matchups.length - 1),
              (prev.category === category ? prev.index : 0) + 1
            ),
          }));
        } else if (event.key === 'Escape' || event.key === 'r' || event.key === 'R') {
          event.preventDefault();
          setInspectState((prev) => ({ ...prev, category, active: false }));
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    category,
    isCompleted,
    isHydrated,
    isInspectingCards,
    matchups.length,
    showFeedback,
    status,
    submitGuess,
  ]);

  const totalCards = matchups.length || 10;
  const clampedInspectIndex = Math.max(0, Math.min(inspectIndex, Math.max(0, totalCards - 1)));
  const displayCardNumber = isCompleted
    ? clampedInspectIndex + 1
    : Math.min(currentCardIndex + 1, totalCards);
  const timerPercent = Math.max(0, Math.min(100, (remainingMs / CARD_DURATION_MS) * 100));
  const isDangerTime = remainingMs < DANGER_TIME_MS;
  const isFeedback = status === 'feedback';

  const activeMatchup = isCompleted
    ? (matchups[clampedInspectIndex] ?? currentMatchup)
    : currentMatchup;

  const activeOutcome = isCompleted
    ? (results[clampedInspectIndex] ?? null)
    : (lastFeedback?.outcome ?? null);
  const activePointsAwarded = isCompleted
    ? (pointsByCard[clampedInspectIndex] ?? null)
    : (lastFeedback?.pointsAwarded ?? 0);
  const inspectedGuess = isCompleted ? guesses[clampedInspectIndex] : undefined;
  const inspectedTimeMs = isCompleted ? answerTimesMs[clampedInspectIndex] : undefined;
  const isChallengerRevealed = isFeedback || isCompleted;

  const formatPickLabel = (guess: DuelGuess | undefined): string => {
    if (guess === 'UP') return t.daily.pickHigher;
    if (guess === 'DOWN') return t.daily.pickLower;
    if (guess === 'TIMEOUT') return t.daily.pickTimedOut;
    return '—';
  };

  const isInspectedTie =
    activeMatchup !== null &&
    activeMatchup.track_a.popularity === activeMatchup.track_b.popularity;
  const inspectedAnswerLabel =
    activeMatchup === null
      ? '—'
      : isInspectedTie
        ? t.daily.answerTie
        : activeMatchup.correct_direction === 'UP'
          ? t.daily.pickHigher
          : t.daily.pickLower;

  const localizedLoadError =
    loadErrorCode === 'network'
      ? t.daily.loadErrorNetwork
      : loadErrorCode === 'http' && typeof loadErrorStatus === 'number'
        ? t.daily.loadErrorHttp(categoryLabel, loadErrorStatus)
        : t.daily.loadErrorFallback;

  const activePlayDate = clash?.play_date ?? getLocalIsoDate();

  const completedCategories = (() => {
    const allStates = loadAllDailyDuelStates(activePlayDate);
    const map = {} as Record<DuelCategory, boolean>;
    for (const cat of DUEL_CATEGORIES) {
      map[cat.id] = cat.id === category ? isCompleted : Boolean(allStates[cat.id]?.completed);
    }
    return map;
  })();

  return (
    <SafeAreaView className="flex-1 bg-[#090D16]">
      <ScrollView
        className="flex-1"
        contentContainerClassName="flex-grow px-4 pt-3 pb-10"
        showsVerticalScrollIndicator={false}>
        <View className="flex-1 justify-between gap-3">
          {/* Top Navigation & HUD */}
          <View className="z-30 gap-3">
            <View className="z-40 flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-2">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.daily.backToHomeA11y}
                  onPress={() => {
                    stopAudio();
                    if (router.canGoBack()) {
                      router.back();
                    } else {
                      router.replace('/');
                    }
                  }}
                  className="h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#111827] hover:bg-[#1E293B]">
                  <ArrowLeft size={17} color="#CBD5E1" />
                </Pressable>

                <VolumeControl
                  volume={volume}
                  isMuted={isMuted}
                  onChangeVolume={setVolume}
                  onToggleMute={handleToggleMute}
                />
              </View>

              <View className="rounded-xl border border-[#1E293B] bg-[#111827] px-3 py-1.5">
                <Text className="text-xs font-extrabold tracking-wide text-slate-200">
                  {isCompleted
                    ? t.daily.inspectCardHeader(displayCardNumber, totalCards)
                    : t.daily.activeCardHeader(displayCardNumber, totalCards)}
                </Text>
              </View>

              {isCompleted ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.daily.viewSummaryA11y}
                  onPress={() =>
                    setInspectState((prev) => ({ ...prev, category, active: false }))
                  }
                  className="flex-row items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 hover:bg-emerald-500/25">
                  <Trophy size={14} color="#4ADE80" />
                  <Text className="text-xs font-extrabold text-emerald-200">
                    {t.daily.summaryScore(formatNumber(score))}
                  </Text>
                </Pressable>
              ) : (
                <View className="flex-row items-center gap-2">
                  <View className="flex-row items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#111827] px-3 py-1.5">
                    <Trophy size={14} color="#4ADE80" />
                    <Text className="text-xs font-extrabold text-white">
                      {formatNumber(score)}
                    </Text>
                  </View>

                  <View className="flex-row items-center gap-1 rounded-xl border border-amber-400/30 bg-amber-500/15 px-2.5 py-1.5">
                    <Zap size={13} color="#FBBF24" />
                    <Text className="text-xs font-black text-amber-300">
                      {formatCombo(comboMultiplier)}
                    </Text>
                  </View>
                </View>
              )}
            </View>

            {/* Countdown Progress Bar (10000ms -> 0ms, turns red under 3000ms) OR Completed Inspection Strip */}
            {!isCompleted ? (
              <View className="gap-1.5">
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-1.5">
                    <View className={`h-2 w-2 rounded-full ${CATEGORY_DOT_CLASS[category]}`} />
                    <Text className="text-[11px] font-bold uppercase tracking-widest text-slate-300">
                      {t.daily.categoryLabel(categoryLabel)}
                    </Text>
                  </View>
                  <View className="flex-row items-center gap-1">
                    <Clock size={12} color={isDangerTime ? '#EF4444' : '#94A3B8'} />
                    <Text
                      className={`font-mono text-xs font-extrabold ${
                        isDangerTime ? 'text-red-500' : 'text-slate-200'
                      }`}>
                      {formatSeconds(remainingMs)}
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
            ) : (
              <View className="gap-2">
                <View className="flex-row items-center justify-between gap-2">
                  <View className="flex-1 flex-row items-center gap-1.5">
                    <View className={`h-2 w-2 rounded-full ${CATEGORY_DOT_CLASS[category]}`} />
                    <Text
                      className="text-[11px] font-bold uppercase tracking-widest text-slate-300"
                      numberOfLines={1}>
                      {t.daily.categoryLabel(categoryLabel)}
                    </Text>
                  </View>
                  <View className="flex-row items-center gap-1 rounded-full border border-slate-700 bg-[#111827] px-2.5 py-0.5">
                    <Lock size={10} color="#94A3B8" />
                    <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                      {t.daily.completedReviewBadge}
                    </Text>
                  </View>
                </View>

                {/* Interactive 1–10 Card Selector */}
                <View className="flex-row gap-1">
                  {matchups.map((item, idx) => {
                    const cardOutcome = results[idx] ?? 'wrong';
                    const isSelected = idx === clampedInspectIndex;
                    const colorClass =
                      cardOutcome === 'correct'
                        ? isSelected
                          ? 'border-white bg-emerald-500'
                          : 'border-emerald-500/40 bg-emerald-500/20'
                        : cardOutcome === 'timeout'
                          ? isSelected
                            ? 'border-white bg-amber-500'
                            : 'border-amber-500/40 bg-amber-500/20'
                          : isSelected
                            ? 'border-white bg-rose-500'
                            : 'border-rose-500/40 bg-rose-500/20';

                    return (
                      <Pressable
                        key={item.card_index}
                        accessibilityRole="button"
                        accessibilityLabel={t.daily.inspectCardA11y(idx + 1)}
                        onPress={() =>
                          setInspectState({ category, active: true, index: idx })
                        }
                        className={`h-7 flex-1 items-center justify-center rounded-lg border ${colorClass}`}>
                        <Text
                          className={`text-[11px] font-black ${
                            isSelected ? 'text-[#090D16]' : 'text-slate-200'
                          }`}>
                          {idx + 1}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
          </View>

          {/* Main Content */}
          {!isHydrated ? (
            <View className="flex-1 items-center justify-center gap-2 py-16">
              <Text className="text-sm font-bold uppercase tracking-widest text-slate-300">
                {t.daily.loadingTitle(categoryLabel)}
              </Text>
              <Text className="text-xs text-slate-500">{t.daily.loadingSubtitle}</Text>
            </View>
          ) : loadError || !activeMatchup ? (
            <View className="flex-1 items-center justify-center py-12">
              <View className="w-full rounded-3xl border border-rose-500/30 bg-[#111827] p-6">
                <Text className="text-center text-base font-black text-white">
                  {t.daily.loadErrorTitle(categoryLabel)}
                </Text>
                <Text className="mt-2 text-center text-xs leading-5 text-slate-400">
                  {localizedLoadError}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.daily.retryLoadA11y}
                  onPress={retryLoad}
                  className="mt-5 flex-row items-center justify-center gap-2 rounded-2xl bg-[#22C55E] py-3.5 hover:bg-[#16A34A]">
                  <RefreshCw size={16} color="#052E16" />
                  <Text className="text-sm font-black tracking-wide text-[#052E16]">
                    {t.daily.retryLoadCta}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View className="flex-1 justify-between gap-4">
              {/* Arena: Top Anchor Card + VS Divider + Bottom Challenger Card */}
              <View className="gap-2">
                <TrackCard
                  role="anchor"
                  track={activeMatchup.track_a}
                  revealed
                  isPlayingSnippet={
                    isSnippetPlaying && activeTrackId === activeMatchup.track_a.id
                  }
                  snippetProgress={
                    activeTrackId === activeMatchup.track_a.id ? snippetProgress : 0
                  }
                  onToggleSnippet={
                    activeMatchup.track_a.preview_url
                      ? () =>
                          handleToggleTrackSnippet(
                            'anchor',
                            activeMatchup.track_a.id,
                            activeMatchup.track_a.preview_url!,
                            activeMatchup.track_a.deezer_id
                          )
                      : undefined
                  }
                />

                {/* VS Divider Badge */}
                <View className="z-10 -my-3 items-center justify-center">
                  <View
                    className={`h-11 min-w-[44px] items-center justify-center rounded-full border-2 px-2.5 shadow-md ${
                      !isChallengerRevealed
                        ? 'border-[#1E293B] bg-[#090D16]'
                        : activeOutcome === 'correct'
                          ? 'border-emerald-400 bg-emerald-950'
                          : 'border-rose-500 bg-rose-950'
                    }`}>
                    {!isChallengerRevealed ? (
                      <Text className="text-[11px] font-black tracking-widest text-white">
                        {t.daily.vsBadge}
                      </Text>
                    ) : activeOutcome === 'correct' ? (
                      <Check size={20} color="#34D399" />
                    ) : (
                      <X size={20} color="#FB7185" />
                    )}
                  </View>
                </View>

                <TrackCard
                  role="challenger"
                  track={activeMatchup.track_b}
                  revealed={isChallengerRevealed}
                  outcome={activeOutcome}
                  pointsAwarded={activePointsAwarded}
                  isPlayingSnippet={
                    isSnippetPlaying && activeTrackId === activeMatchup.track_b.id
                  }
                  snippetProgress={
                    activeTrackId === activeMatchup.track_b.id ? snippetProgress : 0
                  }
                  onToggleSnippet={
                    activeMatchup.track_b.preview_url
                      ? () =>
                          handleToggleTrackSnippet(
                            'challenger',
                            activeMatchup.track_b.id,
                            activeMatchup.track_b.preview_url!,
                            activeMatchup.track_b.deezer_id
                          )
                      : undefined
                  }
                />
              </View>

              {/* Bottom Controls: Active Play Buttons OR Completed Inspection Details & Stepper */}
              {!isCompleted ? (
                <View className="gap-2 pt-1">
                  <View className="flex-row gap-3">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t.daily.higherA11y}
                      disabled={status !== 'playing'}
                      onPress={() => submitGuess('UP')}
                      className={`flex-1 items-center justify-center rounded-2xl border-b-4 border-emerald-700 bg-[#22C55E] py-4 active:translate-y-0.5 ${
                        status !== 'playing' ? 'opacity-60' : 'hover:bg-[#16A34A]'
                      }`}>
                      <Text className="text-lg font-black tracking-wide text-[#052E16]">
                        {t.daily.higherButton}
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t.daily.lowerA11y}
                      disabled={status !== 'playing'}
                      onPress={() => submitGuess('DOWN')}
                      className={`flex-1 items-center justify-center rounded-2xl border-b-4 border-rose-800 bg-rose-500 py-4 active:translate-y-0.5 ${
                        status !== 'playing' ? 'opacity-60' : 'hover:bg-rose-600'
                      }`}>
                      <Text className="text-lg font-black tracking-wide text-white">
                        {t.daily.lowerButton}
                      </Text>
                    </Pressable>
                  </View>

                  <Text className="hidden text-center text-[11px] text-slate-500 sm:flex">
                    {t.daily.playShortcuts}
                  </Text>
                </View>
              ) : (
                <View className="gap-3 pt-1">
                  {/* Inspection Details Panel */}
                  <View className="rounded-2xl border border-[#1E293B] bg-[#111827] p-3.5">
                    <View className="flex-row gap-2">
                      <View className="flex-1 rounded-xl border border-[#1E293B] bg-[#090D16] px-3 py-2">
                        <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {t.daily.yourPickLabel}
                        </Text>
                        <Text className="mt-0.5 text-xs font-extrabold text-white">
                          {formatPickLabel(inspectedGuess)}
                        </Text>
                      </View>

                      <View className="flex-1 rounded-xl border border-[#1E293B] bg-[#090D16] px-3 py-2">
                        <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {t.daily.answerLabel}
                        </Text>
                        <Text className="mt-0.5 text-xs font-extrabold text-emerald-300">
                          {inspectedAnswerLabel}
                        </Text>
                      </View>

                      <View className="rounded-xl border border-[#1E293B] bg-[#090D16] px-3 py-2">
                        <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {t.daily.speedLabel}
                        </Text>
                        <Text className="mt-0.5 font-mono text-xs font-extrabold text-sky-300">
                          {typeof inspectedTimeMs === 'number'
                            ? formatSeconds(inspectedTimeMs)
                            : '—'}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Prev / Summary / Next Controls */}
                  <View className="flex-row gap-2.5">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t.daily.prevCardA11y}
                      disabled={clampedInspectIndex <= 0}
                      onPress={() =>
                        setInspectState({
                          category,
                          active: true,
                          index: Math.max(0, clampedInspectIndex - 1),
                        })
                      }
                      className={`flex-1 flex-row items-center justify-center gap-1 rounded-2xl border border-[#1E293B] bg-[#111827] py-3.5 ${
                        clampedInspectIndex <= 0 ? 'opacity-40' : 'hover:bg-[#1E293B]'
                      }`}>
                      <ChevronLeft size={16} color="#E2E8F0" />
                      <Text className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                        {t.daily.prevButton}
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t.daily.openResultsA11y}
                      onPress={() =>
                        setInspectState((prev) => ({ ...prev, category, active: false }))
                      }
                      className="flex-1 flex-row items-center justify-center gap-1.5 rounded-2xl border border-emerald-400/35 bg-emerald-500/15 py-3.5 hover:bg-emerald-500/25">
                      <Trophy size={15} color="#4ADE80" />
                      <Text className="text-xs font-extrabold uppercase tracking-wider text-emerald-200">
                        {t.daily.resultsButton}
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t.daily.nextCardA11y}
                      disabled={clampedInspectIndex >= totalCards - 1}
                      onPress={() =>
                        setInspectState({
                          category,
                          active: true,
                          index: Math.min(totalCards - 1, clampedInspectIndex + 1),
                        })
                      }
                      className={`flex-1 flex-row items-center justify-center gap-1 rounded-2xl border border-[#1E293B] bg-[#111827] py-3.5 ${
                        clampedInspectIndex >= totalCards - 1 ? 'opacity-40' : 'hover:bg-[#1E293B]'
                      }`}>
                      <Text className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                        {t.daily.nextButton}
                      </Text>
                      <ChevronRight size={16} color="#E2E8F0" />
                    </Pressable>
                  </View>

                  <Text className="hidden text-center text-[11px] text-slate-500 sm:flex">
                    {t.daily.inspectShortcuts}
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>
      </ScrollView>

      {isCompleted && (
        <ResultsModal
          visible={showResultsModal && !showFeedback}
          category={category}
          completedCategories={completedCategories}
          playDate={activePlayDate}
          score={score}
          matchups={matchups}
          results={results}
          guesses={guesses}
          pointsByCard={pointsByCard}
          answerTimesMs={answerTimesMs}
          onInspectCard={handleInspectCard}
          onSelectCategory={handleSelectCategory}
          onHome={() => {
            stopAudio();
            router.replace('/');
          }}
          onOpenFeedback={() => {
            trackFeatureUsed('feedback_open', { screen: 'results', category });
            setShowFeedback(true);
          }}
        />
      )}

      <FeedbackModal
        visible={showFeedback}
        onClose={() => setShowFeedback(false)}
        initialTopic="song"
        screen="results"
      />
    </SafeAreaView>
  );
}
