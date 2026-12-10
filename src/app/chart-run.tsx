import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  ArrowLeft,
  Flame,
  Infinity as InfinityIcon,
  RefreshCw,
  Trophy,
} from 'lucide-react-native';

import { ChartRunResultsModal } from '@/components/chart-duel/chart-run-results-modal';
import { FeedbackModal } from '@/components/chart-duel/feedback-modal';
import { HeartsHud } from '@/components/chart-duel/hearts-hud';
import { TrackCard } from '@/components/chart-duel/track-card';
import { VolumeControl } from '@/components/chart-duel/volume-control';
import { VsBoltBadge } from '@/components/chart-duel/vs-bolt-badge';
import { useI18n } from '@/i18n';
import { useAudioSnippet } from '../../hooks/useAudioSnippet';
import {
  CHART_RUN_CORRECT_TO_HEAL,
  CHART_RUN_MAX_HEARTS,
  CHART_RUN_STARTING_HEARTS,
  useChartRun,
  type ChartRunHeartEvent,
} from '../../hooks/useChartRun';
import { scalePx, useViewport } from '../../hooks/useViewport';
import { trackFeatureUsed } from '../../services/monitoring';
import { playHeartInflateSound, playHeartPopSound } from '../../services/soundEffects';

export default function ChartRunScreen() {
  const { t, formatNumber } = useI18n();
  const {
    isDesktop,
    isReady: isViewportReady,
    scale,
    stageMaxWidth,
    duelCardWidth,
    height: viewportHeight,
  } = useViewport();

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

  const handleHeartEvent = useCallback(
    (event: ChartRunHeartEvent) => {
      if (event === 'lost') {
        playHeartPopSound({ volume, isMuted });
      } else if (event === 'restored_gold') {
        playHeartInflateSound({ volume, isMuted, isGolden: true });
      } else {
        playHeartInflateSound({ volume, isMuted, isGolden: false });
      }
    },
    [isMuted, volume]
  );

  const {
    upcomingMatchups,
    currentMatchup,
    currentCardIndex,
    roundsPlayed,
    score,
    highScore,
    isNewHighScore,
    hearts,
    heartRecoveryProgress,
    heartsRestored,
    bestStreak,
    difficultyTier,
    status,
    loadError,
    loadErrorCode,
    loadErrorStatus,
    lastFeedback,
    submitGuess,
    startNewRun,
    retryLoad,
  } = useChartRun({ onHeartEvent: handleHeartEvent });

  const [showFeedback, setShowFeedback] = useState(false);

  const isGameOver = status === 'game_over';
  const isFeedback = status === 'feedback';
  const activeMatchup = isFeedback && lastFeedback ? lastFeedback.matchup : currentMatchup;
  const activeOutcome = lastFeedback?.outcome ?? null;
  const isChallengerRevealed = isFeedback;

  // Proactively refresh expiring Deezer preview URLs for only the upcoming 4 matchups
  useEffect(() => {
    if (upcomingMatchups.length === 0) return;
    prefetchTracks(upcomingMatchups.flatMap((m) => [m.track_a, m.track_b]));
  }, [prefetchTracks, upcomingMatchups]);

  // Auto-play the Challenger track's 30s snippet on each active card (when unmuted)
  useEffect(() => {
    if (status === 'playing' && currentMatchup?.track_b.preview_url) {
      playTrack(
        currentMatchup.track_b.id,
        currentMatchup.track_b.preview_url,
        currentMatchup.track_b.deezer_id,
        {
          title: currentMatchup.track_b.title,
          artist: currentMatchup.track_b.artist,
        }
      );
    } else if (status === 'game_over') {
      stopAudio();
    }
  }, [
    currentMatchup?.track_b.artist,
    currentMatchup?.track_b.deezer_id,
    currentMatchup?.track_b.id,
    currentMatchup?.track_b.preview_url,
    currentMatchup?.track_b.title,
    playTrack,
    status,
    stopAudio,
  ]);

  const handleToggleMute = useCallback(() => {
    trackFeatureUsed('audio_mute_toggle', {
      muted: !isMuted,
      mode: 'chart_run',
    });
    toggleMute();
  }, [isMuted, toggleMute]);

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
        mode: 'chart_run',
      });
      toggleTrack(trackId, previewUrl, deezerId, meta);
    },
    [activeTrackId, isSnippetPlaying, toggleTrack]
  );

  // Desktop keyboard shortcuts (QWERTY + French AZERTY): ArrowUp/W/Z for MORE, ArrowDown/S for LESS
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (showFeedback || status !== 'playing') return;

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
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showFeedback, status, submitGuess]);

  const localizedLoadError =
    loadErrorCode === 'network'
      ? t.chartRun.loadErrorNetwork
      : loadErrorCode === 'http' && typeof loadErrorStatus === 'number'
        ? t.chartRun.loadErrorHttp(loadErrorStatus)
        : t.chartRun.loadErrorFallback;

  const displayRoundNumber = currentCardIndex + 1;

  const handleBackHome = () => {
    stopAudio();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const handlePlayAgain = () => {
    stopAudio();
    startNewRun();
  };

  const modals = (
    <>
      <ChartRunResultsModal
        visible={isGameOver && !showFeedback}
        score={score}
        highScore={highScore}
        isNewHighScore={isNewHighScore}
        roundsPlayed={roundsPlayed}
        bestStreak={bestStreak}
        heartsRestored={heartsRestored}
        onPlayAgain={handlePlayAgain}
        onHome={() => {
          stopAudio();
          router.replace('/');
        }}
        onOpenFeedback={() => {
          trackFeatureUsed('feedback_open', { screen: 'chart_run_results' });
          setShowFeedback(true);
        }}
      />

      <FeedbackModal
        visible={showFeedback}
        onClose={() => setShowFeedback(false)}
        initialTopic="song"
        screen="chart_run"
      />
    </>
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
        viewportHeight - scalePx(215, scale, 185, 260)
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
            {/* Desktop Top Navigation & Survival HUD */}
            <View className="z-30" style={{ gap: scalePx(12, scale, 10, 16) }}>
              <View className="z-40 flex-row items-center justify-between gap-3">
                <View className="flex-row items-center gap-2.5">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.daily.backToHomeA11y}
                    onPress={handleBackHome}
                    style={{ height: hudHeight, width: hudHeight }}
                    className="items-center justify-center rounded-xl border border-[#1E293B] bg-[#111827] hover:border-slate-600 hover:bg-[#1E293B]">
                    <ArrowLeft size={scalePx(20, scale, 18, 24)} color="#CBD5E1" />
                  </Pressable>

                  <VolumeControl
                    volume={volume}
                    isMuted={isMuted}
                    onChangeVolume={setVolume}
                    onToggleMute={handleToggleMute}
                  />

                  <View
                    style={{
                      height: hudHeight,
                      paddingHorizontal: scalePx(14, scale, 12, 18),
                    }}
                    className="flex-row items-center gap-2 rounded-xl border border-violet-400/35 bg-violet-500/15">
                    <InfinityIcon size={scalePx(16, scale, 14, 19)} color="#C4B5FD" />
                    <Text
                      style={{ fontSize: scalePx(13, scale, 12, 15) }}
                      className="font-extrabold uppercase tracking-wider text-violet-200"
                      numberOfLines={1}>
                      {t.chartRun.modeBadge}
                    </Text>
                  </View>
                </View>

                <View
                  style={{
                    height: hudHeight,
                    paddingHorizontal: scalePx(18, scale, 14, 24),
                  }}
                  className="items-center justify-center rounded-xl border border-[#1E293B] bg-[#111827]">
                  <Text
                    style={{ fontSize: scalePx(15, scale, 13, 18) }}
                    className="font-black tracking-wide text-slate-100">
                    {t.chartRun.roundHeader(displayRoundNumber)}
                  </Text>
                </View>

                <View className="flex-row items-center gap-2.5">
                  <View
                    style={{
                      height: hudHeight,
                      paddingHorizontal: scalePx(16, scale, 13, 22),
                    }}
                    className="flex-row items-center gap-2 rounded-xl border border-[#1E293B] bg-[#111827]">
                    <Flame size={scalePx(17, scale, 15, 20)} color="#4ADE80" />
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
                    className={`flex-row items-center gap-1.5 rounded-xl border ${
                      isNewHighScore
                        ? 'border-amber-400/60 bg-amber-500/20'
                        : 'border-amber-400/30 bg-amber-500/12'
                    }`}>
                    <Trophy size={scalePx(16, scale, 14, 19)} color="#FBBF24" />
                    <Text
                      style={{
                        fontSize: scalePx(14, scale, 13, 17),
                        fontVariant: ['tabular-nums'],
                      }}
                      className="font-extrabold text-amber-300">
                      {t.chartRun.bestLabel(formatNumber(highScore))}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Desktop 3-Hearts + Recovery Bar (replaces Daily Duel countdown timer) */}
              <HeartsHud
                hearts={hearts}
                startingHearts={CHART_RUN_STARTING_HEARTS}
                maxHearts={CHART_RUN_MAX_HEARTS}
                heartRecoveryProgress={heartRecoveryProgress}
                recoveryTarget={CHART_RUN_CORRECT_TO_HEAL}
                difficultyTierId={difficultyTier.id}
                heartLost={Boolean(lastFeedback?.heartLost)}
                heartRestored={Boolean(lastFeedback?.heartRestored)}
                goldenHeartEarned={Boolean(lastFeedback?.goldenHeartEarned)}
                goldenHeartLost={Boolean(lastFeedback?.goldenHeartLost)}
                feedbackEventKey={lastFeedback?.cardIndex ?? null}
                desktopScale={scale}
              />
            </View>

            {/* Desktop Main Content */}
            {status === 'loading' || (status === 'waiting_batch' && !loadError) ? (
              <View className="flex-1 items-center justify-center gap-3 py-16">
                <Text
                  style={{ fontSize: scalePx(18, scale, 15, 22) }}
                  className="font-bold uppercase tracking-widest text-slate-300">
                  {status === 'waiting_batch'
                    ? t.chartRun.loadingNextBatchTitle
                    : t.chartRun.loadingTitle}
                </Text>
                <Text
                  style={{ fontSize: scalePx(14, scale, 13, 17) }}
                  className="text-slate-500">
                  {t.chartRun.loadingSubtitle}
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
                    {t.chartRun.loadErrorTitle}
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
            ) : (
              <View
                style={{ gap: scalePx(20, scale, 14, 28) }}
                className="flex-1 justify-between">
                {/* Side-by-Side Head-to-Head Arena (identical to Daily Duel) */}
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
                    desktopLayout={desktopTrackLayout}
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
                    pointsAwarded={null}
                    anchorPopularity={activeMatchup.track_a.popularity}
                    onGuess={!isGameOver ? submitGuess : undefined}
                    canGuess={status === 'playing'}
                    desktopLayout={desktopTrackLayout}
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

                <Text
                  style={{ fontSize: scalePx(13, scale, 12, 15) }}
                  className="text-center font-medium text-slate-400">
                  {t.daily.playShortcuts}
                </Text>
              </View>
            )}
          </View>
        </ScrollView>

        {modals}
      </SafeAreaView>
    );
  }

  const mobileBody = (
    <View className="flex-1 gap-3">
      {/* Mobile Top Navigation & Survival HUD */}
      <View className="z-30 gap-2.5">
        <View className="z-40 flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.daily.backToHomeA11y}
              onPress={handleBackHome}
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
              {t.chartRun.roundHeader(displayRoundNumber)}
            </Text>
          </View>

          <View className="flex-row items-center gap-1.5">
            <View className="flex-row items-center gap-1 rounded-xl border border-[#1E293B] bg-[#111827] px-2.5 py-1.5">
              <Flame size={13} color="#4ADE80" />
              <Text
                style={{ fontVariant: ['tabular-nums'] }}
                className="text-xs font-extrabold text-white">
                {formatNumber(score)}
              </Text>
            </View>

            <View
              className={`flex-row items-center gap-1 rounded-xl border px-2 py-1.5 ${
                isNewHighScore
                  ? 'border-amber-400/60 bg-amber-500/20'
                  : 'border-amber-400/30 bg-amber-500/12'
              }`}>
              <Trophy size={12} color="#FBBF24" />
              <Text
                style={{ fontVariant: ['tabular-nums'] }}
                className="text-xs font-black text-amber-300">
                {formatNumber(highScore)}
              </Text>
            </View>
          </View>
        </View>

        {/* Mobile 3-Hearts + Recovery Bar (replaces Daily Duel countdown bar) */}
        <HeartsHud
          hearts={hearts}
          startingHearts={CHART_RUN_STARTING_HEARTS}
          maxHearts={CHART_RUN_MAX_HEARTS}
          heartRecoveryProgress={heartRecoveryProgress}
          recoveryTarget={CHART_RUN_CORRECT_TO_HEAL}
          difficultyTierId={difficultyTier.id}
          heartLost={Boolean(lastFeedback?.heartLost)}
          heartRestored={Boolean(lastFeedback?.heartRestored)}
          goldenHeartEarned={Boolean(lastFeedback?.goldenHeartEarned)}
          goldenHeartLost={Boolean(lastFeedback?.goldenHeartLost)}
          feedbackEventKey={lastFeedback?.cardIndex ?? null}
        />
      </View>

      {/* Mobile Main Content */}
      {status === 'loading' || (status === 'waiting_batch' && !loadError) ? (
        <View className="flex-1 items-center justify-center gap-2 py-16">
          <Text className="text-sm font-bold uppercase tracking-widest text-slate-300">
            {status === 'waiting_batch'
              ? t.chartRun.loadingNextBatchTitle
              : t.chartRun.loadingTitle}
          </Text>
          <Text className="text-xs text-slate-500">{t.chartRun.loadingSubtitle}</Text>
        </View>
      ) : loadError || !activeMatchup ? (
        <View className="flex-1 items-center justify-center py-12">
          <View className="w-full rounded-3xl border border-rose-500/30 bg-[#111827] p-6">
            <Text className="text-center text-base font-black text-white">
              {t.chartRun.loadErrorTitle}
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
        <View className="flex-1 justify-between gap-3">
          {/* Stacked Arena (identical to Daily Duel) */}
          <View className="relative my-auto">
            <TrackCard
              role="anchor"
              track={activeMatchup.track_a}
              revealed
              isPlayingSnippet={isSnippetPlaying && activeTrackId === activeMatchup.track_a.id}
              snippetProgress={activeTrackId === activeMatchup.track_a.id ? snippetProgress : 0}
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
              pointsAwarded={null}
              anchorPopularity={activeMatchup.track_a.popularity}
              onGuess={!isGameOver ? submitGuess : undefined}
              canGuess={status === 'playing'}
              isPlayingSnippet={isSnippetPlaying && activeTrackId === activeMatchup.track_b.id}
              snippetProgress={activeTrackId === activeMatchup.track_b.id ? snippetProgress : 0}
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

          <Text className="hidden text-center text-[11px] text-slate-500 sm:flex">
            {t.daily.playShortcuts}
          </Text>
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

      {modals}
    </SafeAreaView>
  );
}
