import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  RefreshCw,
  Trophy,
  Zap,
} from 'lucide-react-native';

import { FeedbackModal } from '@/components/chart-duel/feedback-modal';
import {
  InteractiveTutorial,
  type TutorialStepDefinition,
  type TutorialStepId,
} from '@/components/chart-duel/interactive-tutorial';
import { TrackCard } from '@/components/chart-duel/track-card';
import { VolumeControl } from '@/components/chart-duel/volume-control';
import { VsBoltBadge } from '@/components/chart-duel/vs-bolt-badge';
import { useI18n } from '@/i18n';
import { ResultsModal } from '../../components/ResultsModal';
import { useAudioSnippet } from '../../hooks/useAudioSnippet';
import { scalePx, useViewport } from '../../hooks/useViewport';
import {
  CARD_DURATION_MS,
  DANGER_TIME_MS,
  useDailyDuel,
  type DuelGuess,
} from '../../hooks/useDailyDuel';
import { trackFeatureUsed } from '../../services/monitoring';
import {
  loadAllDailyDuelStates,
  markFirstDuelHelpSeen,
  shouldShowFirstDuelHelp,
} from '../../services/storage';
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
  const {
    isDesktop,
    isReady: isViewportReady,
    scale,
    stageMaxWidth,
    duelCardWidth,
    height: viewportHeight,
  } = useViewport();
  const { category: rawCategory } = useLocalSearchParams<{ category?: string | string[] }>();
  const category = parseDuelCategory(rawCategory);
  const categoryLabel = t.categories[category].label;

  const [firstDuelTutorialState, setFirstDuelTutorialState] = useState<
    'unchecked' | 'active' | 'dismissed'
  >('unchecked');
  const [tutorialStepIndex, setTutorialStepIndex] = useState(0);
  const trackedTutorialStartRef = useRef(false);

  const shouldPauseTimer = firstDuelTutorialState !== 'dismissed';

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
  } = useDailyDuel(category, { isTimerPaused: shouldPauseTimer });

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
    prefetchTracks,
    stop: stopAudio,
  } = useAudioSnippet();

  const [inspectState, setInspectState] = useState<{
    category: DuelCategory;
    active: boolean;
    index: number;
  }>({ category, active: false, index: 0 });
  const [showFeedback, setShowFeedback] = useState(false);

  const anchorCardRef = useRef<ComponentRef<typeof View> | null>(null);
  const challengerCardRef = useRef<ComponentRef<typeof View> | null>(null);
  const snippetButtonRef = useRef<ComponentRef<typeof View> | null>(null);
  const volumeControlRef = useRef<ComponentRef<typeof View> | null>(null);
  const backButtonRef = useRef<ComponentRef<typeof View> | null>(null);
  const progressCounterRef = useRef<ComponentRef<typeof View> | null>(null);
  const scoreComboRef = useRef<ComponentRef<typeof View> | null>(null);
  const timerBarRef = useRef<ComponentRef<typeof View> | null>(null);

  const isCompleted = isHydrated && status === 'completed';
  const isInspectingCards = inspectState.category === category && inspectState.active;
  const inspectIndex = inspectState.category === category ? inspectState.index : 0;
  const showResultsModal = isCompleted && !isInspectingCards;

  const isTutorialActive =
    firstDuelTutorialState === 'active' &&
    isHydrated &&
    !loadError &&
    !isCompleted &&
    status === 'playing' &&
    currentCardIndex === 0 &&
    results.length === 0 &&
    Boolean(currentMatchup);

  // Check once after hydration whether to show the one-time interactive tutorial
  // on the user's very first Daily Duel.
  useEffect(() => {
    if (firstDuelTutorialState !== 'unchecked' || !isHydrated) return;
    let cancelled = false;
    const shouldShow =
      !isCompleted &&
      results.length === 0 &&
      currentCardIndex === 0 &&
      shouldShowFirstDuelHelp();
    queueMicrotask(() => {
      if (cancelled) return;
      setFirstDuelTutorialState(shouldShow ? 'active' : 'dismissed');
    });
    return () => {
      cancelled = true;
    };
  }, [currentCardIndex, firstDuelTutorialState, isCompleted, isHydrated, results.length]);

  useEffect(() => {
    if (!isTutorialActive || trackedTutorialStartRef.current) return;
    trackedTutorialStartRef.current = true;
    trackFeatureUsed('tutorial_start', { category });
  }, [category, isTutorialActive]);

  // Start or resume an unfinished daily duel automatically once hydration completes
  // and first-duel onboarding state has been checked.
  useEffect(() => {
    if (
      firstDuelTutorialState !== 'unchecked' &&
      isHydrated &&
      status === 'idle' &&
      matchups.length > 0 &&
      !loadError
    ) {
      startDuel();
    }
  }, [firstDuelTutorialState, isHydrated, loadError, matchups.length, startDuel, status]);

  const handleSkipTutorial = useCallback(() => {
    markFirstDuelHelpSeen();
    setFirstDuelTutorialState('dismissed');
    trackFeatureUsed('tutorial_skip', {
      category,
      step_index: tutorialStepIndex,
    });
  }, [category, tutorialStepIndex]);

  const handleGuess = useCallback(
    (guess: 'UP' | 'DOWN') => {
      if (isTutorialActive) {
        markFirstDuelHelpSeen();
        setFirstDuelTutorialState('dismissed');
        trackFeatureUsed('tutorial_complete', {
          category,
          guess,
        });
      }
      submitGuess(guess);
    },
    [category, isTutorialActive, submitGuess]
  );

  // Proactively refresh any expired Deezer signed preview URLs as soon as the deck loads
  // so tapping Play on iOS Safari executes synchronously inside the tap gesture.
  useEffect(() => {
    if (!isHydrated || matchups.length === 0) return;
    prefetchTracks(matchups.flatMap((m) => [m.track_a, m.track_b]));
  }, [isHydrated, matchups, prefetchTracks]);

  // Auto-play the Challenger track's 30s snippet on each active card (when unmuted and not in tutorial)
  useEffect(() => {
    if (!isHydrated) return;

    if (status === 'playing' && !isTutorialActive && currentMatchup?.track_b.preview_url) {
      playTrack(
        currentMatchup.track_b.id,
        currentMatchup.track_b.preview_url,
        currentMatchup.track_b.deezer_id,
        {
          title: currentMatchup.track_b.title,
          artist: currentMatchup.track_b.artist,
        }
      );
    } else if (status === 'completed' && showResultsModal) {
      stopAudio();
    }
  }, [
    currentMatchup?.track_b.artist,
    currentMatchup?.track_b.deezer_id,
    currentMatchup?.track_b.id,
    currentMatchup?.track_b.preview_url,
    currentMatchup?.track_b.title,
    isHydrated,
    isTutorialActive,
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
      deezerId?: number | null,
      meta?: { title?: string; artist?: string }
    ) => {
      const willPause = isSnippetPlaying && activeTrackId === trackId;
      trackFeatureUsed('audio_snippet_toggle', {
        action: willPause ? 'pause' : 'play',
        role,
        category,
      });
      toggleTrack(trackId, previewUrl, deezerId, meta);
    },
    [activeTrackId, category, isSnippetPlaying, toggleTrack]
  );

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

  const anchorHasSnippet = Boolean(activeMatchup?.track_a.preview_url);
  const challengerHasSnippet = Boolean(activeMatchup?.track_b.preview_url);
  const hasAnySnippet = anchorHasSnippet || challengerHasSnippet;

  const getTutorialTargetNode = useCallback(
    (stepId: TutorialStepId): ComponentRef<typeof View> | null => {
      switch (stepId) {
        case 'anchor':
          return anchorCardRef.current;
        case 'snippet':
          return snippetButtonRef.current;
        case 'volume':
          return volumeControlRef.current;
        case 'back':
          return backButtonRef.current;
        case 'progress':
          return progressCounterRef.current;
        case 'scoreCombo':
          return scoreComboRef.current;
        case 'timer':
          return timerBarRef.current;
        case 'guess':
          return challengerCardRef.current;
        default:
          return null;
      }
    },
    []
  );

  const tutorialSteps = useMemo<TutorialStepDefinition[]>(() => {
    const anchorPopularity = activeMatchup?.track_a.popularity ?? 75;
    const list: TutorialStepDefinition[] = [
      {
        id: 'back',
        title: t.tutorial.steps.back.title,
        body: t.tutorial.steps.back.body,
        accentColor: '#94A3B8',
        spotlightPadding: 6,
        spotlightRadius: 16,
        preferredDesktopPlacement: 'bottom',
        preferredMobilePlacement: 'bottom',
      },
      {
        id: 'volume',
        title: t.tutorial.steps.volume.title,
        body: t.tutorial.steps.volume.body,
        accentColor: '#4ADE80',
        spotlightPadding: 6,
        spotlightRadius: 16,
        preferredDesktopPlacement: 'bottom',
        preferredMobilePlacement: 'bottom',
      },
      {
        id: 'progress',
        title: t.tutorial.steps.progress.title,
        body: t.tutorial.steps.progress.body(categoryLabel, totalCards),
        accentColor: '#38BDF8',
        spotlightPadding: 6,
        spotlightRadius: 16,
        preferredDesktopPlacement: 'bottom',
        preferredMobilePlacement: 'bottom',
      },
      {
        id: 'scoreCombo',
        title: t.tutorial.steps.scoreCombo.title,
        body: t.tutorial.steps.scoreCombo.body,
        accentColor: '#FBBF24',
        spotlightPadding: 6,
        spotlightRadius: 16,
        preferredDesktopPlacement: 'bottom',
        preferredMobilePlacement: 'bottom',
      },
      {
        id: 'timer',
        title: t.tutorial.steps.timer.title,
        body: t.tutorial.steps.timer.body,
        accentColor: '#4ADE80',
        spotlightPadding: 8,
        spotlightRadius: 16,
        preferredDesktopPlacement: 'bottom',
        preferredMobilePlacement: 'bottom',
      },
    ];

    if (hasAnySnippet) {
      list.push({
        id: 'snippet',
        title: t.tutorial.steps.snippet.title,
        body: t.tutorial.steps.snippet.body,
        accentColor: '#38BDF8',
        spotlightPadding: 6,
        spotlightRadius: 18,
        allowTargetInteraction: true,
        hint: t.tutorial.tryItHint,
        preferredDesktopPlacement: anchorHasSnippet ? 'right' : 'left',
        preferredMobilePlacement: anchorHasSnippet ? 'bottom' : 'top',
      });
    }

    // Always finish with the two core gameplay cards: Anchor Track -> Challenger Track (MORE / LESS)
    list.push(
      {
        id: 'anchor',
        title: t.tutorial.steps.anchor.title,
        body: t.tutorial.steps.anchor.body(anchorPopularity),
        accentColor: '#A78BFA',
        spotlightPadding: 6,
        spotlightRadius: 26,
        preferredDesktopPlacement: 'right',
        preferredMobilePlacement: 'bottom',
      },
      {
        id: 'guess',
        title: t.tutorial.steps.guess.title,
        body: isDesktop
          ? t.tutorial.steps.guess.desktopBody(anchorPopularity)
          : t.tutorial.steps.guess.body(anchorPopularity),
        accentColor: '#4ADE80',
        spotlightPadding: 6,
        spotlightRadius: 26,
        allowTargetInteraction: true,
        isFinalAction: true,
        hint: isDesktop ? t.tutorial.desktopGuessActionPrompt : t.tutorial.guessActionPrompt,
        preferredDesktopPlacement: 'left',
        preferredMobilePlacement: 'top',
      }
    );

    return list;
  }, [
    activeMatchup?.track_a.popularity,
    anchorHasSnippet,
    categoryLabel,
    hasAnySnippet,
    isDesktop,
    t.tutorial,
    totalCards,
  ]);

  const clampedTutorialStepIndex = Math.max(
    0,
    Math.min(tutorialStepIndex, Math.max(0, tutorialSteps.length - 1))
  );
  const currentTutorialStep = isTutorialActive
    ? (tutorialSteps[clampedTutorialStepIndex] ?? null)
    : null;
  const isTutorialGuessStep = currentTutorialStep?.id === 'guess';

  // Desktop keyboard shortcuts (QWERTY + French AZERTY):
  // - Tutorial: Left/Right/Enter navigate steps, Escape skips, Up/Down/W/Z/S submit on final step
  // - Playing: ArrowUp/W/Z for MORE, ArrowDown/S for LESS
  // - Inspecting completed duel: ArrowLeft/A/Q for Prev, ArrowRight/D for Next, R/Escape for Summary
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (showFeedback) return;

      if (isTutorialActive) {
        if (event.key === 'Escape') {
          event.preventDefault();
          handleSkipTutorial();
          return;
        }
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          setTutorialStepIndex((prev) => Math.max(0, prev - 1));
          return;
        }
        if (!isTutorialGuessStep) {
          if (event.key === 'ArrowRight' || event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            setTutorialStepIndex((prev) => Math.min(tutorialSteps.length - 1, prev + 1));
          }
          return;
        }
        if (
          event.key === 'ArrowUp' ||
          event.key === 'w' ||
          event.key === 'W' ||
          event.key === 'z' ||
          event.key === 'Z'
        ) {
          event.preventDefault();
          handleGuess('UP');
        } else if (event.key === 'ArrowDown' || event.key === 's' || event.key === 'S') {
          event.preventDefault();
          handleGuess('DOWN');
        }
        return;
      }

      if (isHydrated && status === 'playing') {
        if (
          event.key === 'ArrowUp' ||
          event.key === 'w' ||
          event.key === 'W' ||
          event.key === 'z' ||
          event.key === 'Z'
        ) {
          event.preventDefault();
          handleGuess('UP');
        } else if (event.key === 'ArrowDown' || event.key === 's' || event.key === 'S') {
          event.preventDefault();
          handleGuess('DOWN');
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
    handleGuess,
    handleSkipTutorial,
    isCompleted,
    isHydrated,
    isInspectingCards,
    isTutorialActive,
    isTutorialGuessStep,
    matchups.length,
    showFeedback,
    status,
    tutorialSteps.length,
  ]);

  // Stop audio when switching to an inspected card that doesn't contain the active track
  useEffect(() => {
    if (!isCompleted || !isInspectingCards || !activeTrackId || !activeMatchup) return;
    if (
      activeTrackId !== activeMatchup.track_a.id &&
      activeTrackId !== activeMatchup.track_b.id
    ) {
      stopAudio();
    }
  }, [activeMatchup, activeTrackId, isCompleted, isInspectingCards, stopAudio]);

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
    if (guess === 'UP') return t.daily.pickMore;
    if (guess === 'DOWN') return t.daily.pickLess;
    if (guess === 'TIMEOUT') return t.daily.pickTimedOut;
    return '—';
  };

  const inspectedAnswerLabel =
    activeMatchup === null
      ? '—'
      : activeMatchup.correct_direction === 'UP'
        ? t.daily.pickMore
        : t.daily.pickLess;

  const localizedLoadError =
    loadErrorCode === 'network'
      ? t.daily.loadErrorNetwork
      : loadErrorCode === 'http' && typeof loadErrorStatus === 'number'
        ? t.daily.loadErrorHttp(categoryLabel, loadErrorStatus)
        : t.daily.loadErrorFallback;

  const activePlayDate = clash?.play_date ?? (isHydrated ? getLocalIsoDate() : '');

  const completedCategories = useMemo(() => {
    const map = {} as Record<DuelCategory, boolean>;
    if (!isCompleted) {
      for (const cat of DUEL_CATEGORIES) {
        map[cat.id] = false;
      }
      return map;
    }
    const allStates = loadAllDailyDuelStates(activePlayDate);
    for (const cat of DUEL_CATEGORIES) {
      map[cat.id] = cat.id === category ? true : Boolean(allStates[cat.id]?.completed);
    }
    return map;
  }, [activePlayDate, category, isCompleted]);

  const modals = (
    <>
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
    </>
  );

  const tutorialOverlay = (
    <InteractiveTutorial
      visible={isTutorialActive}
      steps={tutorialSteps}
      stepIndex={clampedTutorialStepIndex}
      getTargetNode={getTutorialTargetNode}
      onStepChange={setTutorialStepIndex}
      onSkip={handleSkipTutorial}
    />
  );

  if (isDesktop) {
    const hudHeight = scalePx(44, scale, 40, 52);
    const vsSize = scalePx(106, scale, 86, 132);
    const seamWidth = scalePx(20, scale, 14, 28);
    const seamClearance = Math.round((vsSize - seamWidth) / 2) + scalePx(18, scale, 14, 24);
    const desktopTrackLayout = {
      scale,
      cardWidth: duelCardWidth,
      seamClearance,
    };
    const arenaMaxHeight = Math.max(
      340,
      Math.min(
        scalePx(560, scale, 420, 680),
        viewportHeight -
          (isCompleted ? scalePx(255, scale, 225, 310) : scalePx(195, scale, 170, 240))
      )
    );

    return (
      <SafeAreaView className="flex-1 bg-transparent">
        <ScrollView
          className="flex-1"
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: scalePx(24, scale, 18, 44),
            paddingVertical: scalePx(18, scale, 14, 28),
          }}
          showsVerticalScrollIndicator={false}>
          <View
            style={{
              width: '100%',
              maxWidth: stageMaxWidth,
              alignSelf: 'center',
              flex: 1,
              gap: scalePx(18, scale, 12, 24),
            }}>
            {/* Desktop Top Navigation & HUD */}
            <View className="z-30" style={{ gap: scalePx(12, scale, 10, 16) }}>
              <View className="z-40 flex-row items-center justify-between gap-3">
                <View className="flex-row items-center gap-2.5">
                  <View ref={backButtonRef} collapsable={false}>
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
                      style={{ height: hudHeight, width: hudHeight }}
                      className="items-center justify-center rounded-xl border border-[#1E293B] bg-[#111827] hover:border-slate-600 hover:bg-[#1E293B]">
                      <ArrowLeft size={scalePx(20, scale, 18, 24)} color="#CBD5E1" />
                    </Pressable>
                  </View>

                  <View ref={volumeControlRef} collapsable={false} className="z-50">
                    <VolumeControl
                      volume={volume}
                      isMuted={isMuted}
                      onChangeVolume={setVolume}
                      onToggleMute={handleToggleMute}
                    />
                  </View>

                  <View
                    style={{
                      height: hudHeight,
                      paddingHorizontal: scalePx(14, scale, 12, 18),
                    }}
                    className="flex-row items-center gap-2 rounded-xl border border-[#1E293B] bg-[#111827]">
                    <View className={`h-2.5 w-2.5 rounded-full ${CATEGORY_DOT_CLASS[category]}`} />
                    <Text
                      style={{ fontSize: scalePx(13, scale, 12, 15) }}
                      className="font-extrabold uppercase tracking-wider text-slate-200"
                      numberOfLines={1}>
                      {t.daily.categoryLabel(categoryLabel)}
                    </Text>
                  </View>
                </View>

                <View
                  ref={progressCounterRef}
                  collapsable={false}
                  style={{
                    height: hudHeight,
                    paddingHorizontal: scalePx(18, scale, 14, 24),
                  }}
                  className="items-center justify-center rounded-xl border border-[#1E293B] bg-[#111827]">
                  <Text
                    style={{ fontSize: scalePx(15, scale, 13, 18) }}
                    className="font-black tracking-wide text-slate-100">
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
                    style={{
                      height: hudHeight,
                      paddingHorizontal: scalePx(16, scale, 14, 22),
                    }}
                    className="flex-row items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25">
                    <Trophy size={scalePx(17, scale, 15, 20)} color="#4ADE80" />
                    <Text
                      style={{ fontSize: scalePx(15, scale, 13, 18) }}
                      className="font-extrabold text-emerald-200">
                      {t.daily.summaryScore(formatNumber(score))}
                    </Text>
                  </Pressable>
                ) : (
                  <View
                    ref={scoreComboRef}
                    collapsable={false}
                    className="flex-row items-center gap-2.5">
                    <View
                      style={{
                        height: hudHeight,
                        paddingHorizontal: scalePx(16, scale, 13, 22),
                      }}
                      className="flex-row items-center gap-2 rounded-xl border border-[#1E293B] bg-[#111827]">
                      <Trophy size={scalePx(17, scale, 15, 20)} color="#4ADE80" />
                      <Text
                        style={{
                          fontSize: scalePx(16, scale, 14, 20),
                          fontVariant: ['tabular-nums'],
                        }}
                        className="font-black text-white">
                        {formatNumber(score)}
                      </Text>
                    </View>

                    <View
                      style={{
                        height: hudHeight,
                        paddingHorizontal: scalePx(14, scale, 12, 18),
                      }}
                      className="flex-row items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15">
                      <Zap size={scalePx(16, scale, 14, 19)} color="#FBBF24" />
                      <Text
                        style={{
                          fontSize: scalePx(16, scale, 14, 20),
                          fontVariant: ['tabular-nums'],
                        }}
                        className="font-black text-amber-300">
                        {formatCombo(comboMultiplier)}
                      </Text>
                    </View>
                  </View>
                )}
              </View>

              {/* Desktop Countdown Bar OR Completed 1-10 Card Selector */}
              {!isCompleted ? (
                <View
                  ref={timerBarRef}
                  collapsable={false}
                  className="flex-row items-center gap-3">
                  <View
                    style={{ height: scalePx(12, scale, 10, 15) }}
                    className="flex-1 overflow-hidden rounded-full bg-[#1E293B]">
                    <View
                      className={`h-full rounded-full ${
                        isDangerTime ? 'bg-red-500' : 'bg-[#22C55E]'
                      }`}
                      style={{ width: `${timerPercent}%` }}
                    />
                  </View>

                  <View className="flex-row items-center justify-end gap-2">
                    {isTutorialActive && (
                      <View className="rounded-full border border-emerald-400/45 bg-emerald-500/15 px-2.5 py-0.5">
                        <Text
                          style={{ fontSize: scalePx(11, scale, 10, 12) }}
                          className="font-black uppercase tracking-wider text-emerald-300">
                          {t.tutorial.timerPausedBadge}
                        </Text>
                      </View>
                    )}
                    <View
                      style={{ minWidth: scalePx(78, scale, 68, 92) }}
                      className="flex-row items-center justify-end gap-1.5">
                      <Clock
                        size={scalePx(16, scale, 14, 19)}
                        color={isDangerTime ? '#EF4444' : '#94A3B8'}
                      />
                      <Text
                        style={{
                          fontSize: scalePx(16, scale, 14, 19),
                          fontVariant: ['tabular-nums'],
                        }}
                        className={`font-mono font-black ${
                          isDangerTime ? 'text-red-500' : 'text-slate-200'
                        }`}>
                        {formatSeconds(remainingMs)}
                      </Text>
                    </View>
                  </View>
                </View>
              ) : (
                <View className="flex-row items-center gap-3">
                  <View className="flex-row items-center gap-1.5 rounded-full border border-slate-700 bg-[#111827] px-3 py-1.5">
                    <Lock size={scalePx(12, scale, 11, 14)} color="#94A3B8" />
                    <Text
                      style={{ fontSize: scalePx(11, scale, 10, 13) }}
                      className="font-bold uppercase tracking-wider text-slate-300">
                      {t.daily.completedReviewBadge}
                    </Text>
                  </View>

                  <View className="flex-1 flex-row gap-1.5">
                    {matchups.map((item, idx) => {
                      const cardOutcome = results[idx] ?? 'wrong';
                      const isSelected = idx === clampedInspectIndex;
                      const colorClass =
                        cardOutcome === 'correct'
                          ? isSelected
                            ? 'border-white bg-emerald-500'
                            : 'border-emerald-500/40 bg-emerald-500/20 hover:bg-emerald-500/30'
                          : cardOutcome === 'timeout'
                            ? isSelected
                              ? 'border-white bg-amber-500'
                              : 'border-amber-500/40 bg-amber-500/20 hover:bg-amber-500/30'
                            : isSelected
                              ? 'border-white bg-rose-500'
                              : 'border-rose-500/40 bg-rose-500/20 hover:bg-rose-500/30';

                      return (
                        <Pressable
                          key={item.card_index}
                          accessibilityRole="button"
                          accessibilityLabel={t.daily.inspectCardA11y(idx + 1)}
                          onPress={() =>
                            setInspectState({ category, active: true, index: idx })
                          }
                          style={{ height: scalePx(36, scale, 32, 42) }}
                          className={`flex-1 items-center justify-center rounded-xl border ${colorClass}`}>
                          <Text
                            style={{ fontSize: scalePx(13, scale, 12, 15) }}
                            className={`font-black ${
                              isSelected ? 'text-[#090D16]' : 'text-slate-100'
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

            {/* Desktop Main Content */}
            {!isHydrated ? (
              <View className="flex-1 items-center justify-center gap-3 py-16">
                <Text
                  style={{ fontSize: scalePx(18, scale, 15, 22) }}
                  className="font-bold uppercase tracking-widest text-slate-300">
                  {t.daily.loadingTitle(categoryLabel)}
                </Text>
                <Text
                  style={{ fontSize: scalePx(14, scale, 13, 17) }}
                  className="text-slate-500">
                  {t.daily.loadingSubtitle}
                </Text>
              </View>
            ) : loadError || !activeMatchup ? (
              <View className="flex-1 items-center justify-center py-12">
                <View
                  style={{
                    width: '100%',
                    maxWidth: scalePx(520, scale, 440, 620),
                    padding: scalePx(32, scale, 24, 40),
                  }}
                  className="rounded-3xl border border-rose-500/30 bg-[#111827]">
                  <Text
                    style={{ fontSize: scalePx(22, scale, 18, 26) }}
                    className="text-center font-black text-white">
                    {t.daily.loadErrorTitle(categoryLabel)}
                  </Text>
                  <Text
                    style={{
                      fontSize: scalePx(15, scale, 13, 17),
                      lineHeight: scalePx(22, scale, 19, 25),
                    }}
                    className="mt-3 text-center text-slate-400">
                    {localizedLoadError}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.daily.retryLoadA11y}
                    onPress={retryLoad}
                    style={{ paddingVertical: scalePx(16, scale, 14, 20) }}
                    className="mt-6 flex-row items-center justify-center gap-2.5 rounded-2xl bg-[#22C55E] hover:bg-[#16A34A]">
                    <RefreshCw size={scalePx(18, scale, 16, 21)} color="#052E16" />
                    <Text
                      style={{ fontSize: scalePx(16, scale, 14, 19) }}
                      className="font-black tracking-wide text-[#052E16]">
                      {t.daily.retryLoadCta}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : !isCompleted && status === 'idle' ? (
              <View className="flex-1 items-center justify-center gap-3 py-16">
                <Text
                  style={{ fontSize: scalePx(18, scale, 15, 22) }}
                  className="font-bold uppercase tracking-widest text-slate-300">
                  {t.daily.loadingTitle(categoryLabel)}
                </Text>
                <Text
                  style={{ fontSize: scalePx(14, scale, 13, 17) }}
                  className="text-slate-500">
                  {t.daily.loadingSubtitle}
                </Text>
              </View>
            ) : (
              <View
                style={{ gap: scalePx(20, scale, 14, 28) }}
                className="flex-1 justify-between">
                {/* Side-by-Side Head-to-Head Arena */}
                <View
                  style={{
                    flex: 1,
                    maxHeight: arenaMaxHeight,
                    minHeight: scalePx(340, scale, 300, 420),
                  }}
                  className="relative my-auto flex-row items-stretch">
                  <TrackCard
                    role="anchor"
                    track={activeMatchup.track_a}
                    revealed
                    showExternalLink={isCompleted}
                    desktopLayout={desktopTrackLayout}
                    cardRef={anchorCardRef}
                    snippetButtonRef={anchorHasSnippet ? snippetButtonRef : undefined}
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
                              activeMatchup.track_a.deezer_id,
                              {
                                title: activeMatchup.track_a.title,
                                artist: activeMatchup.track_a.artist,
                              }
                            )
                        : undefined
                    }
                  />

                  {/* Center Vertical Seam with Scaled VS Bolt Medallion */}
                  <View
                    pointerEvents="none"
                    style={{
                      width: seamWidth,
                      zIndex: 20,
                      elevation: 20,
                      overflow: 'visible',
                    }}
                    className="items-center justify-center">
                    <VsBoltBadge
                      size={vsSize}
                      revealed={isChallengerRevealed}
                      outcome={activeOutcome}
                      accessibilityLabel={t.daily.vsBadge}
                    />
                  </View>

                  <TrackCard
                    role="challenger"
                    track={activeMatchup.track_b}
                    revealed={isChallengerRevealed}
                    outcome={activeOutcome}
                    pointsAwarded={activePointsAwarded}
                    showExternalLink={isCompleted}
                    anchorPopularity={activeMatchup.track_a.popularity}
                    onGuess={!isCompleted ? handleGuess : undefined}
                    canGuess={
                      status === 'playing' && (!isTutorialActive || isTutorialGuessStep)
                    }
                    highlightGuessButtons={isTutorialGuessStep}
                    desktopLayout={desktopTrackLayout}
                    cardRef={challengerCardRef}
                    snippetButtonRef={
                      !anchorHasSnippet && challengerHasSnippet ? snippetButtonRef : undefined
                    }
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
                              activeMatchup.track_b.deezer_id,
                              {
                                title: activeMatchup.track_b.title,
                                artist: activeMatchup.track_b.artist,
                              }
                            )
                        : undefined
                    }
                  />
                </View>

                {/* Desktop Bottom Shortcut Hint OR Completed Inspection Controls */}
                {!isCompleted ? (
                  <Text
                    style={{ fontSize: scalePx(13, scale, 12, 15) }}
                    className="text-center font-medium text-slate-400">
                    {t.daily.playShortcuts}
                  </Text>
                ) : (
                  <View style={{ gap: scalePx(10, scale, 8, 14) }}>
                    <View
                      style={{ gap: scalePx(16, scale, 12, 22) }}
                      className="flex-row items-stretch">
                      {/* Inspection Details Panel */}
                      <View
                        style={{
                          flex: 1.15,
                          padding: scalePx(12, scale, 10, 16),
                          gap: scalePx(10, scale, 8, 12),
                        }}
                        className="flex-row rounded-2xl border border-[#1E293B] bg-[#111827]">
                        <View className="flex-1 justify-center rounded-xl border border-[#1E293B] bg-[#090D16] px-3.5 py-2">
                          <Text
                            style={{ fontSize: scalePx(11, scale, 10, 13) }}
                            className="font-bold uppercase tracking-wider text-slate-400">
                            {t.daily.yourPickLabel}
                          </Text>
                          <Text
                            style={{ fontSize: scalePx(15, scale, 13, 18) }}
                            className="mt-0.5 font-extrabold text-white">
                            {formatPickLabel(inspectedGuess)}
                          </Text>
                        </View>

                        <View className="flex-1 justify-center rounded-xl border border-[#1E293B] bg-[#090D16] px-3.5 py-2">
                          <Text
                            style={{ fontSize: scalePx(11, scale, 10, 13) }}
                            className="font-bold uppercase tracking-wider text-slate-400">
                            {t.daily.answerLabel}
                          </Text>
                          <Text
                            style={{ fontSize: scalePx(15, scale, 13, 18) }}
                            className={`mt-0.5 font-extrabold ${
                              activeOutcome === 'correct'
                                ? 'text-emerald-300'
                                : activeOutcome === 'wrong' || activeOutcome === 'timeout'
                                  ? 'text-rose-400'
                                  : 'text-slate-300'
                            }`}>
                            {inspectedAnswerLabel}
                          </Text>
                        </View>

                        <View className="justify-center rounded-xl border border-[#1E293B] bg-[#090D16] px-4 py-2">
                          <Text
                            style={{ fontSize: scalePx(11, scale, 10, 13) }}
                            className="font-bold uppercase tracking-wider text-slate-400">
                            {t.daily.speedLabel}
                          </Text>
                          <Text
                            style={{
                              fontSize: scalePx(15, scale, 13, 18),
                              fontVariant: ['tabular-nums'],
                            }}
                            className="mt-0.5 font-mono font-extrabold text-sky-300">
                            {typeof inspectedTimeMs === 'number'
                              ? formatSeconds(inspectedTimeMs)
                              : '—'}
                          </Text>
                        </View>
                      </View>

                      {/* Prev / Summary / Next Controls */}
                      <View
                        style={{ flex: 1, gap: scalePx(10, scale, 8, 14) }}
                        className="flex-row items-stretch">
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
                          className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-2xl border border-[#1E293B] bg-[#111827] px-3 ${
                            clampedInspectIndex <= 0 ? 'opacity-40' : 'hover:bg-[#1E293B]'
                          }`}>
                          <ChevronLeft size={scalePx(19, scale, 17, 22)} color="#E2E8F0" />
                          <Text
                            style={{ fontSize: scalePx(14, scale, 12, 16) }}
                            className="font-extrabold uppercase tracking-wider text-slate-200">
                            {t.daily.prevButton}
                          </Text>
                        </Pressable>

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t.daily.openResultsA11y}
                          onPress={() =>
                            setInspectState((prev) => ({ ...prev, category, active: false }))
                          }
                          className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-3 hover:bg-emerald-500/25">
                          <Trophy size={scalePx(18, scale, 16, 21)} color="#4ADE80" />
                          <Text
                            style={{ fontSize: scalePx(14, scale, 12, 16) }}
                            className="font-extrabold uppercase tracking-wider text-emerald-200">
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
                          className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-2xl border border-[#1E293B] bg-[#111827] px-3 ${
                            clampedInspectIndex >= totalCards - 1
                              ? 'opacity-40'
                              : 'hover:bg-[#1E293B]'
                          }`}>
                          <Text
                            style={{ fontSize: scalePx(14, scale, 12, 16) }}
                            className="font-extrabold uppercase tracking-wider text-slate-200">
                            {t.daily.nextButton}
                          </Text>
                          <ChevronRight size={scalePx(19, scale, 17, 22)} color="#E2E8F0" />
                        </Pressable>
                      </View>
                    </View>

                    <Text
                      style={{ fontSize: scalePx(13, scale, 12, 15) }}
                      className="text-center font-medium text-slate-400">
                      {t.daily.inspectShortcuts}
                    </Text>
                  </View>
                )}
              </View>
            )}
          </View>
        </ScrollView>

        {tutorialOverlay}
        {modals}
      </SafeAreaView>
    );
  }

  const mobileBody = (
    <View className="flex-1 gap-3">
          {/* Top Navigation & HUD */}
          <View className="z-30 gap-2.5">
            <View className="z-40 flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-2">
                <View ref={backButtonRef} collapsable={false}>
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
                </View>

                <View ref={volumeControlRef} collapsable={false} className="z-50">
                  <VolumeControl
                    volume={volume}
                    isMuted={isMuted}
                    onChangeVolume={setVolume}
                    onToggleMute={handleToggleMute}
                  />
                </View>
              </View>

              <View
                ref={progressCounterRef}
                collapsable={false}
                className="rounded-xl border border-[#1E293B] bg-[#111827] px-3 py-1.5">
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
                <View
                  ref={scoreComboRef}
                  collapsable={false}
                  className="flex-row items-center gap-2">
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
              <View ref={timerBarRef} collapsable={false} className="gap-1.5">
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-1.5">
                    <View className={`h-2 w-2 rounded-full ${CATEGORY_DOT_CLASS[category]}`} />
                    <Text className="text-[11px] font-bold uppercase tracking-widest text-slate-300">
                      {t.daily.categoryLabel(categoryLabel)}
                    </Text>
                  </View>
                  <View className="flex-row items-center gap-1.5">
                    {isTutorialActive && (
                      <View className="rounded-full border border-emerald-400/45 bg-emerald-500/15 px-2 py-0.5">
                        <Text className="text-[9px] font-black uppercase tracking-wider text-emerald-300">
                          {t.tutorial.timerPausedBadge}
                        </Text>
                      </View>
                    )}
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
          ) : !isCompleted && status === 'idle' ? (
            <View className="flex-1 items-center justify-center gap-2 py-16">
              <Text className="text-sm font-bold uppercase tracking-widest text-slate-300">
                {t.daily.loadingTitle(categoryLabel)}
              </Text>
              <Text className="text-xs text-slate-500">{t.daily.loadingSubtitle}</Text>
            </View>
          ) : (
            <View className="flex-1 justify-between gap-3">
              {/* Arena: Compact Anchor Card + Green CD VS Lightning Emblem + Compact Challenger Card */}
              <View className="relative my-auto">
                <TrackCard
                  role="anchor"
                  track={activeMatchup.track_a}
                  revealed
                  showExternalLink={isCompleted}
                  cardRef={anchorCardRef}
                  snippetButtonRef={anchorHasSnippet ? snippetButtonRef : undefined}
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
                            activeMatchup.track_a.deezer_id,
                            {
                              title: activeMatchup.track_a.title,
                              artist: activeMatchup.track_a.artist,
                            }
                          )
                      : undefined
                  }
                />

                {/* Center Seam with Green CD VS + Lightning Bolt Medallion */}
                <View
                  pointerEvents="none"
                  className="z-20 h-3.5 items-center justify-center overflow-visible"
                  style={{ zIndex: 20, elevation: 20 }}>
                  <VsBoltBadge
                    revealed={isChallengerRevealed}
                    outcome={activeOutcome}
                    accessibilityLabel={t.daily.vsBadge}
                  />
                </View>

                <TrackCard
                  role="challenger"
                  track={activeMatchup.track_b}
                  revealed={isChallengerRevealed}
                  outcome={activeOutcome}
                  pointsAwarded={activePointsAwarded}
                  showExternalLink={isCompleted}
                  anchorPopularity={activeMatchup.track_a.popularity}
                  onGuess={!isCompleted ? handleGuess : undefined}
                  canGuess={
                    status === 'playing' && (!isTutorialActive || isTutorialGuessStep)
                  }
                  highlightGuessButtons={isTutorialGuessStep}
                  cardRef={challengerCardRef}
                  snippetButtonRef={
                    !anchorHasSnippet && challengerHasSnippet ? snippetButtonRef : undefined
                  }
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
                            activeMatchup.track_b.deezer_id,
                            {
                              title: activeMatchup.track_b.title,
                              artist: activeMatchup.track_b.artist,
                            }
                          )
                      : undefined
                  }
                />
              </View>

              {/* Bottom Controls: Subtle Keyboard Hint While Playing OR Completed Inspection Details & Stepper */}
              {!isCompleted ? (
                <Text className="hidden text-center text-[11px] text-slate-500 sm:flex">
                  {t.daily.playShortcuts}
                </Text>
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
                        <Text
                          className={`mt-0.5 text-xs font-extrabold ${
                            activeOutcome === 'correct'
                              ? 'text-emerald-300'
                              : activeOutcome === 'wrong' || activeOutcome === 'timeout'
                                ? 'text-rose-400'
                                : 'text-slate-300'
                          }`}>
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
  );

  return (
    <SafeAreaView
      className={
        Platform.OS === 'web' && !isViewportReady
          ? 'flex-1 bg-[#090D16] cd-ssr-mobile'
          : 'flex-1 bg-[#090D16]'
      }>
      {Platform.OS === 'web' ? (
        <View className="flex-1 px-4 pt-3 pb-4">{mobileBody}</View>
      ) : (
        <ScrollView
          className="flex-1"
          contentContainerClassName="flex-grow px-4 pt-3 pb-4"
          showsVerticalScrollIndicator={false}>
          {mobileBody}
        </ScrollView>
      )}

      {tutorialOverlay}
      {modals}
    </SafeAreaView>
  );
}
