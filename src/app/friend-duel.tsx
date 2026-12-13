import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  Clock,
  QrCode,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react-native';

import { FriendDuelLobby } from '@/components/chart-duel/friend-duel-lobby';
import { FriendDuelResults } from '@/components/chart-duel/friend-duel-results';
import { TrackCard } from '@/components/chart-duel/track-card';
import { VolumeControl } from '@/components/chart-duel/volume-control';
import { VsBoltBadge } from '@/components/chart-duel/vs-bolt-badge';
import { useI18n } from '@/i18n';
import { useAudioSnippet } from '../../hooks/useAudioSnippet';
import {
  CARD_DURATION_MS,
  DANGER_TIME_MS,
  useFriendDuel,
} from '../../hooks/useFriendDuel';
import { scalePx, useViewport } from '../../hooks/useViewport';
import { trackFeatureUsed } from '../../services/monitoring';
import {
  FRIEND_DUEL_CODE_LENGTH,
  FRIEND_DUEL_MATCHUP_COUNT,
  MAX_FRIEND_DUEL_PLAYERS,
} from '../../services/types';

function extractRoomCode(raw: string): string {
  const urlCodeMatch = raw.match(/[?&]code=([a-zA-Z0-9]{6})/i);
  if (urlCodeMatch) {
    return urlCodeMatch[1].toUpperCase();
  }
  return raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, FRIEND_DUEL_CODE_LENGTH);
}

export default function FriendDuelScreen() {
  const { t, formatNumber, formatSeconds, formatCombo } = useI18n();
  const {
    isDesktop,
    isReady: isViewportReady,
    scale,
    stageMaxWidth,
    duelCardWidth,
    height: viewportHeight,
  } = useViewport();

  const { code: rawCode, mode: rawMode } = useLocalSearchParams<{
    code?: string | string[];
    mode?: string | string[];
  }>();

  const initialCode = Array.isArray(rawCode) ? rawCode[0] : rawCode;
  const modeParam = Array.isArray(rawMode) ? rawMode[0] : rawMode;
  const autoHost = modeParam === 'host' && !initialCode;

  const {
    phase,
    room,
    players,
    rankedPlayers,
    me,
    isHost,
    isHostDisconnected,
    canStartDuel,
    allPlayersFinished,
    finishedCount,
    countdownSeconds,
    matchups,
    currentMatchup,
    currentCardIndex,
    score,
    comboMultiplier,
    remainingMs,
    lastFeedback,
    isBusy,
    isSubmittingFinish,
    errorMessage,
    kickedNotice,
    savedNickname,
    previewRoom,
    joinParty,
    updateNickname,
    startDuel,
    startNewGame,
    returnToLobby,
    claimHost,
    submitGuess,
    kickPlayer,
    finalizeNow,
    leaveParty,
    clearError,
    addBot,
    setBotDifficulty,
    devFastForward,
  } = useFriendDuel({
    initialCode,
    autoHost,
    defaultHostName: t.friendDuel.defaultHostName,
  });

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

  const [nicknameInput, setNicknameInput] = useState<string>(savedNickname);
  const [codeInput, setCodeInput] = useState<string>(
    initialCode ? extractRoomCode(initialCode) : ''
  );
  const codeHistoryRef = useRef<string[]>([]);

  const handleCodeChange = useCallback(
    (rawVal: string) => {
      clearError();
      const next = extractRoomCode(rawVal);
      if (next !== codeInput) {
        codeHistoryRef.current.push(codeInput);
        if (codeHistoryRef.current.length > 20) {
          codeHistoryRef.current.shift();
        }
        setCodeInput(next);
      }
    },
    [clearError, codeInput]
  );

  const handleCodeUndo = useCallback(() => {
    const previous = codeHistoryRef.current.pop();
    if (typeof previous === 'string') {
      clearError();
      setCodeInput(previous);
    }
  }, [clearError]);

  // Sync URL query param to ?code=XXXXXX once inside a room so browser refreshes reconnect cleanly
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !room?.code) return;
    const targetSearch = `?code=${encodeURIComponent(room.code)}`;
    if (window.location.search !== targetSearch) {
      window.history.replaceState(null, '', `/friend-duel${targetSearch}`);
    }
  }, [room?.code]);

  // Prefetch track audio previews as soon as the 25-matchup deck loads
  useEffect(() => {
    if (matchups.length === 0) return;
    prefetchTracks(matchups.flatMap((m) => [m.track_a, m.track_b]));
  }, [matchups, prefetchTracks]);

  // Auto-play Challenger track snippet during active cards, stop audio on results/lobby
  useEffect(() => {
    if (phase === 'playing' && currentMatchup?.track_b.preview_url) {
      playTrack(
        currentMatchup.track_b.id,
        currentMatchup.track_b.preview_url,
        currentMatchup.track_b.deezer_id,
        {
          title: currentMatchup.track_b.title,
          artist: currentMatchup.track_b.artist,
        }
      );
    } else if (phase !== 'playing' && phase !== 'feedback') {
      stopAudio();
    }
  }, [
    currentMatchup?.track_b.artist,
    currentMatchup?.track_b.deezer_id,
    currentMatchup?.track_b.id,
    currentMatchup?.track_b.preview_url,
    currentMatchup?.track_b.title,
    phase,
    playTrack,
    stopAudio,
  ]);

  // Desktop keyboard shortcuts while playing (↑ / W = MORE, ↓ / S = LESS)
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    if (phase !== 'playing') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (event.key === 'ArrowUp' || event.key === 'w' || event.key === 'W') {
        event.preventDefault();
        submitGuess('UP');
      } else if (event.key === 'ArrowDown' || event.key === 's' || event.key === 'S') {
        event.preventDefault();
        submitGuess('DOWN');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [phase, submitGuess]);

  const handleToggleMute = useCallback(() => {
    trackFeatureUsed('audio_mute_toggle', { muted: !isMuted, screen: 'friend_duel' });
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
        screen: 'friend_duel',
      });
      toggleTrack(trackId, previewUrl, deezerId, meta);
    },
    [activeTrackId, isSnippetPlaying, toggleTrack]
  );

  const handleBackHome = useCallback(async () => {
    stopAudio();
    if (room) {
      await leaveParty();
    }
    router.replace('/');
  }, [leaveParty, room, stopAudio]);

  const handleJoinSubmit = useCallback(async () => {
    const targetCode = previewRoom?.room.code ?? codeInput;
    await joinParty(targetCode, nicknameInput);
  }, [codeInput, joinParty, nicknameInput, previewRoom?.room.code]);

  const isFeedback = phase === 'feedback';
  const activeMatchup = isFeedback && lastFeedback ? lastFeedback.matchup : currentMatchup;
  const activeOutcome = lastFeedback?.outcome ?? null;
  const isChallengerRevealed = isFeedback;
  const canGuess = phase === 'playing' && Boolean(activeMatchup);
  const timerPercent = Math.max(0, Math.min(100, (remainingMs / CARD_DURATION_MS) * 100));
  const isDangerTime = phase === 'playing' && remainingMs <= DANGER_TIME_MS;
  const totalCards = matchups.length || FRIEND_DUEL_MATCHUP_COUNT;

  // ============================================================================
  // Active Duel Arena (Playing & Feedback)
  // ============================================================================
  if ((phase === 'playing' || phase === 'feedback') && activeMatchup && room) {
    const anchorSnippetPlaying = isSnippetPlaying && activeTrackId === activeMatchup.track_a.id;
    const challengerSnippetPlaying = isSnippetPlaying && activeTrackId === activeMatchup.track_b.id;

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
        Math.min(scalePx(560, scale, 420, 680), viewportHeight - scalePx(195, scale, 170, 240))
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
              {/* Desktop HUD */}
              <View className="z-30" style={{ gap: scalePx(12, scale, 10, 16) }}>
                <View className="z-40 flex-row items-center justify-between gap-3">
                  <View className="flex-row items-center gap-2.5">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t.friendDuel.leavePartyA11y}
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
                      className="flex-row items-center gap-2 rounded-xl border border-cyan-500/35 bg-cyan-500/10">
                      <Users size={scalePx(16, scale, 14, 18)} color="#67E8F9" />
                      <Text
                        style={{
                          fontSize: scalePx(13, scale, 12, 15),
                          fontVariant: ['tabular-nums'],
                        }}
                        className="font-extrabold text-cyan-200">
                        {t.friendDuel.liveFriendsFinished(finishedCount, players.length)}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={{
                      height: hudHeight,
                      paddingHorizontal: scalePx(18, scale, 14, 24),
                    }}
                    className="flex-row items-center gap-2 rounded-xl border border-[#1E293B] bg-[#111827]">
                    <Text
                      style={{
                        fontSize: scalePx(15, scale, 13, 18),
                        fontVariant: ['tabular-nums'],
                      }}
                      className="font-black text-white">
                      {t.friendDuel.activeMatchupHeader(
                        Math.min(currentCardIndex + 1, totalCards),
                        totalCards
                      )}
                    </Text>
                  </View>

                  <View className="flex-row items-center gap-2.5">
                    <View
                      style={{
                        height: hudHeight,
                        paddingHorizontal: scalePx(14, scale, 12, 18),
                      }}
                      className="flex-row items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/10">
                      <Zap size={scalePx(15, scale, 13, 18)} color="#F59E0B" />
                      <Text
                        style={{
                          fontSize: scalePx(14, scale, 12, 16),
                          fontVariant: ['tabular-nums'],
                        }}
                        className="font-black text-amber-300">
                        {formatCombo(comboMultiplier)}
                      </Text>
                    </View>

                    <View
                      style={{
                        height: hudHeight,
                        paddingHorizontal: scalePx(16, scale, 14, 20),
                      }}
                      className="flex-row items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/10">
                      <Trophy size={scalePx(16, scale, 14, 18)} color="#4ADE80" />
                      <Text
                        style={{
                          fontSize: scalePx(16, scale, 14, 19),
                          fontVariant: ['tabular-nums'],
                        }}
                        className="font-black text-emerald-300">
                        {formatNumber(score)}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Timer bar */}
                <View className="flex-row items-center gap-3">
                  <View
                    style={{ height: scalePx(12, scale, 10, 15) }}
                    className="flex-1 overflow-hidden rounded-full bg-[#1E293B]">
                    <View
                      style={{ width: `${timerPercent}%` }}
                      className={`h-full rounded-full ${
                        isDangerTime ? 'bg-red-500' : 'bg-[#22C55E]'
                      }`}
                    />
                  </View>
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

              {/* Side-by-Side Head-to-Head Arena (matches Daily Duel exactly) */}
              <View
                style={{ gap: scalePx(20, scale, 14, 28) }}
                className="flex-1 justify-between">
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
                    isPlayingSnippet={anchorSnippetPlaying}
                    snippetProgress={anchorSnippetPlaying ? snippetProgress : 0}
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
                    desktopLayout={desktopTrackLayout}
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
                    pointsAwarded={lastFeedback?.pointsAwarded ?? null}
                    anchorPopularity={activeMatchup.track_a.popularity}
                    onGuess={submitGuess}
                    canGuess={canGuess}
                    isPlayingSnippet={challengerSnippetPlaying}
                    snippetProgress={challengerSnippetPlaying ? snippetProgress : 0}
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
                    desktopLayout={desktopTrackLayout}
                  />
                </View>

                <View className="flex-row items-center justify-center gap-4">
                  <Text
                    style={{ fontSize: scalePx(13, scale, 12, 15) }}
                    className="text-center font-medium text-slate-400">
                    {t.daily.playShortcuts}
                  </Text>
                  {__DEV__ && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Skip remaining matchups to results"
                      onPress={devFastForward}
                      className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 hover:bg-amber-500/25">
                      <Text className="text-[11px] font-extrabold text-amber-200">
                        Dev: Skip to Results
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>
            </View>
          </ScrollView>
        </SafeAreaView>
      );
    }

    // Mobile Active Duel Arena
    return (
      <SafeAreaView
        className={
          Platform.OS === 'web' && !isViewportReady
            ? 'flex-1 bg-[#090D16] cd-ssr-mobile'
            : 'flex-1 bg-[#090D16]'
        }>
        <View className="flex-1 justify-between px-4 pt-3 pb-4">
          {/* Top HUD */}
          <View className="z-30 gap-2.5">
            <View className="z-40 flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-1.5">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.friendDuel.leavePartyA11y}
                  onPress={handleBackHome}
                  className="h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#111827]">
                  <ArrowLeft size={17} color="#CBD5E1" />
                </Pressable>

                <VolumeControl
                  volume={volume}
                  isMuted={isMuted}
                  onChangeVolume={setVolume}
                  onToggleMute={handleToggleMute}
                />
              </View>

              <View className="items-center">
                <Text
                  style={{ fontVariant: ['tabular-nums'] }}
                  className="text-sm font-black text-white">
                  {t.friendDuel.activeMatchupHeader(
                    Math.min(currentCardIndex + 1, totalCards),
                    totalCards
                  )}
                </Text>
                <Text
                  style={{ fontVariant: ['tabular-nums'] }}
                  className="text-[11px] font-bold text-cyan-300">
                  {t.friendDuel.liveFriendsFinished(finishedCount, players.length)}
                </Text>
              </View>

              <View className="flex-row items-center gap-1.5">
                <View className="flex-row items-center gap-0.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-2 py-1">
                  <Zap size={12} color="#F59E0B" />
                  <Text
                    style={{ fontVariant: ['tabular-nums'] }}
                    className="text-xs font-black text-amber-300">
                    {formatCombo(comboMultiplier)}
                  </Text>
                </View>

                <View className="flex-row items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-1">
                  <Trophy size={12} color="#4ADE80" />
                  <Text
                    style={{ fontVariant: ['tabular-nums'] }}
                    className="text-xs font-black text-emerald-300">
                    {formatNumber(score)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Mobile Timer bar */}
            <View className="flex-row items-center gap-2">
              <View className="h-2 flex-1 overflow-hidden rounded-full bg-[#1E293B]">
                <View
                  style={{ width: `${timerPercent}%` }}
                  className={`h-full rounded-full ${isDangerTime ? 'bg-red-500' : 'bg-[#22C55E]'}`}
                />
              </View>
              <Text
                style={{ fontVariant: ['tabular-nums'] }}
                className={`font-mono text-xs font-black ${
                  isDangerTime ? 'text-red-500' : 'text-slate-300'
                }`}>
                {formatSeconds(remainingMs)}
              </Text>
            </View>
          </View>

          {/* Arena: Compact Anchor Card + Green CD VS Lightning Emblem + Compact Challenger Card (matches Daily Duel exactly) */}
          <View className="flex-1 justify-between gap-3">
            <View className="relative my-auto">
              <TrackCard
                role="anchor"
                track={activeMatchup.track_a}
                revealed
                isPlayingSnippet={anchorSnippetPlaying}
                snippetProgress={anchorSnippetPlaying ? snippetProgress : 0}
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
                pointsAwarded={lastFeedback?.pointsAwarded ?? null}
                anchorPopularity={activeMatchup.track_a.popularity}
                onGuess={submitGuess}
                canGuess={canGuess}
                isPlayingSnippet={challengerSnippetPlaying}
                snippetProgress={challengerSnippetPlaying ? snippetProgress : 0}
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

            {__DEV__ ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Skip remaining matchups to results"
                onPress={devFastForward}
                className="items-center rounded-xl border border-amber-400/40 bg-amber-500/15 py-2 hover:bg-amber-500/25">
                <Text className="text-xs font-extrabold text-amber-200">
                  Dev: Skip to Results
                </Text>
              </Pressable>
            ) : (
              <Text className="hidden text-center text-[11px] text-slate-500 sm:flex">
                {t.daily.playShortcuts}
              </Text>
            )}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // ============================================================================
  // Non-Playing Phases (Initializing / Entry / Lobby / Countdown / Results)
  // ============================================================================
  const previewHost = previewRoom?.players.find((p) => p.is_host) ?? previewRoom?.players[0] ?? null;
  const previewBlockMessage = previewRoom
    ? previewRoom.room.status === 'playing'
      ? t.friendDuel.previewAlreadyStarted
      : previewRoom.room.status === 'finished'
        ? t.friendDuel.previewRoundFinished
        : previewRoom.players.length >= previewRoom.room.max_players
          ? t.friendDuel.previewRoomFull
          : null
    : null;

  const content = (
    <View
      style={
        isDesktop
          ? {
              width: '100%',
              maxWidth: Math.min(stageMaxWidth, 980),
              alignSelf: 'center',
              flex: 1,
              gap: scalePx(20, scale, 14, 28),
            }
          : undefined
      }
      className={isDesktop ? undefined : 'flex-1 gap-5'}>
      {/* Top Bar */}
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-row items-center gap-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.daily.backToHomeA11y}
            onPress={handleBackHome}
            className="h-10 w-10 items-center justify-center rounded-xl border border-[#1E293B] bg-[#111827] hover:border-slate-600 hover:bg-[#1E293B]">
            <ArrowLeft size={19} color="#CBD5E1" />
          </Pressable>

          <View>
            <Text className="text-xl font-black tracking-tight text-white">
              {t.friendDuel.screenTitle}
            </Text>
            <Text className="text-xs font-semibold text-slate-400">
              {t.friendDuel.screenSubtitle(MAX_FRIEND_DUEL_PLAYERS, FRIEND_DUEL_MATCHUP_COUNT)}
            </Text>
          </View>
        </View>
      </View>

      {/* Initializing Spinner */}
      {phase === 'initializing' && (
        <View className="my-auto items-center gap-3 rounded-3xl border border-[#1E293B] bg-[#111827] p-8">
          <ActivityIndicator size="large" color="#22D3EE" />
          <Text className="text-base font-black text-white">
            {autoHost ? t.friendDuel.creatingPartyTitle : t.friendDuel.loadingPartyTitle}
          </Text>
          <Text className="text-center text-xs text-slate-400">
            {t.friendDuel.loadingPartySubtitle}
          </Text>
        </View>
      )}

      {/* Entry / Join Gate */}
      {phase === 'entry' && (
        <View
          style={isDesktop ? { maxWidth: 520, alignSelf: 'center', width: '100%' } : undefined}
          className="my-auto gap-4 rounded-3xl border border-cyan-500/35 bg-[#111827]/95 p-6 shadow-2xl">
          <View className="items-center gap-2">
            <View className="h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/35 bg-cyan-500/15">
              <QrCode size={28} color="#67E8F9" />
            </View>
            <Text className="text-center text-2xl font-black text-white">
              {previewRoom
                ? t.friendDuel.joinHostPartyTitle(previewHost?.display_name ?? t.friendDuel.hostBadge)
                : t.friendDuel.joinOrHostTitle}
            </Text>
            <Text className="text-center text-sm text-slate-400">
              {previewRoom
                ? t.friendDuel.previewLobbySubtitle(
                    previewRoom.players.length,
                    previewRoom.room.max_players
                  )
                : t.friendDuel.joinCodeSubtitle}
            </Text>
          </View>

          {kickedNotice && (
            <View className="rounded-2xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5">
              <Text className="text-center text-xs font-bold text-amber-200">
                {t.friendDuel.kickedNotice}
              </Text>
            </View>
          )}

          {previewBlockMessage && (
            <View className="rounded-2xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5">
              <Text className="text-center text-xs font-bold text-amber-200">
                {previewBlockMessage}
              </Text>
            </View>
          )}

          {errorMessage && (
            <View className="rounded-2xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5">
              <Text className="text-center text-xs font-bold text-rose-200">{errorMessage}</Text>
            </View>
          )}

          <View className="gap-3">
            {!previewRoom && (
              <View className="gap-1.5">
                <Text className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                  {t.friendDuel.roomCodeLabel}
                </Text>
                <View className="relative justify-center">
                  <TextInput
                    value={codeInput}
                    onChangeText={handleCodeChange}
                    onKeyPress={(e) => {
                      const nativeEvt = e.nativeEvent as unknown as {
                        key?: string;
                        ctrlKey?: boolean;
                        metaKey?: boolean;
                      };
                      if (
                        (nativeEvt.ctrlKey || nativeEvt.metaKey) &&
                        nativeEvt.key?.toLowerCase() === 'z'
                      ) {
                        e.preventDefault?.();
                        handleCodeUndo();
                      }
                    }}
                    placeholder="K7M9P2"
                    placeholderTextColor="#475569"
                    autoCapitalize="characters"
                    autoCorrect={false}
                    className="rounded-2xl border border-[#1E293B] bg-[#090D16] px-11 py-3.5 text-center text-xl font-black tracking-[0.25em] text-white"
                  />
                  {codeInput.length > 0 && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Clear party code"
                      onPress={() => handleCodeChange('')}
                      className="absolute right-3 h-8 w-8 items-center justify-center rounded-lg hover:bg-slate-800">
                      <X size={16} color="#94A3B8" />
                    </Pressable>
                  )}
                </View>
              </View>
            )}

            <View className="gap-1.5">
              <Text className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                {t.friendDuel.yourNicknameLabel}
              </Text>
              <TextInput
                value={nicknameInput}
                onChangeText={(val) => {
                  clearError();
                  setNicknameInput(val);
                }}
                placeholder={t.friendDuel.nicknamePlaceholder}
                placeholderTextColor="#475569"
                maxLength={20}
                onSubmitEditing={handleJoinSubmit}
                className="rounded-2xl border border-[#1E293B] bg-[#090D16] px-4 py-3.5 text-base font-bold text-white"
              />
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.friendDuel.joinLobbyCta}
              disabled={
                isBusy ||
                Boolean(previewBlockMessage) ||
                nicknameInput.trim().length === 0 ||
                (!previewRoom && codeInput.length !== FRIEND_DUEL_CODE_LENGTH)
              }
              onPress={handleJoinSubmit}
              className={`mt-1 flex-row items-center justify-center gap-2 rounded-2xl py-4 shadow-lg active:scale-[0.98] ${
                !isBusy &&
                !previewBlockMessage &&
                nicknameInput.trim().length > 0 &&
                (Boolean(previewRoom) || codeInput.length === FRIEND_DUEL_CODE_LENGTH)
                  ? 'border-b-4 border-cyan-700 bg-cyan-400 hover:bg-cyan-300'
                  : 'border border-slate-700 bg-slate-800/80 opacity-60'
              }`}>
              {isBusy ? (
                <ActivityIndicator size="small" color="#042F2E" />
              ) : null}
              <Text className="text-base font-black tracking-wide text-[#042F2E]">
                {t.friendDuel.joinLobbyCta}
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* QR Code & Lobby Members Screen */}
      {phase === 'lobby' && room && (
        <View className={isDesktop ? 'my-auto' : undefined}>
          <FriendDuelLobby
            room={room}
            players={players}
            me={me}
            isHost={isHost}
            isHostDisconnected={isHostDisconnected}
            canStartDuel={canStartDuel}
            isBusy={isBusy}
            errorMessage={errorMessage}
            isDesktop={isDesktop}
            scale={scale}
            onStartDuel={() => void startDuel()}
            onClaimHost={() => void claimHost()}
            onKickPlayer={(playerId) => void kickPlayer(playerId)}
            onUpdateNickname={updateNickname}
            onAddBot={() => void addBot()}
            onSetBotDifficulty={setBotDifficulty}
          />
        </View>
      )}

      {/* 3-2-1 Sync Countdown */}
      {phase === 'countdown' && room && (
        <View
          style={isDesktop ? { maxWidth: 460, alignSelf: 'center', width: '100%' } : undefined}
          className="my-auto items-center gap-4 rounded-3xl border border-cyan-400/45 bg-[#111827]/95 p-10 shadow-2xl">
          <Text className="text-xs font-extrabold uppercase tracking-widest text-cyan-300">
            {t.friendDuel.gameRoundBadge(room.round_number)}
          </Text>
          <Text className="text-center text-2xl font-black text-white">
            {t.friendDuel.getReadyTitle}
          </Text>
          <View className="my-2 h-28 w-28 items-center justify-center rounded-full border-4 border-cyan-400 bg-cyan-500/15">
            <Text
              style={{ fontVariant: ['tabular-nums'] }}
              className="text-6xl font-black text-cyan-200">
              {Math.max(1, countdownSeconds)}
            </Text>
          </View>
          <Text className="text-center text-sm text-slate-300">
            {t.friendDuel.countdownSubtitle(totalCards)}
          </Text>
        </View>
      )}

      {/* Final Ranked Results */}
      {phase === 'results' && room && (
        <View style={isDesktop ? { maxWidth: 680, alignSelf: 'center', width: '100%' } : undefined}>
          <FriendDuelResults
            room={room}
            rankedPlayers={rankedPlayers}
            me={me}
            isHost={isHost}
            isHostDisconnected={isHostDisconnected}
            allPlayersFinished={allPlayersFinished}
            finishedCount={finishedCount}
            isBusy={isBusy}
            isSubmittingFinish={isSubmittingFinish}
            errorMessage={errorMessage}
            onPlayNewGame={() => void startNewGame()}
            onReturnToLobby={() => void returnToLobby()}
            onClaimHost={() => void claimHost()}
            onFinalizeNow={() => void finalizeNow()}
            onLeaveToHome={() => void handleBackHome()}
          />
        </View>
      )}
    </View>
  );

  if (isDesktop) {
    return (
      <SafeAreaView className="flex-1 bg-transparent">
        <ScrollView
          className="flex-1"
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: scalePx(28, scale, 20, 48),
            paddingVertical: scalePx(24, scale, 18, 36),
          }}
          showsVerticalScrollIndicator={false}>
          {content}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      className={
        Platform.OS === 'web' && !isViewportReady
          ? 'flex-1 bg-[#090D16] cd-ssr-mobile'
          : 'flex-1 bg-[#090D16]'
      }>
      <ScrollView
        className="flex-1"
        contentContainerClassName="flex-grow px-5 pt-5 pb-12"
        showsVerticalScrollIndicator={false}>
        {content}
      </ScrollView>
    </SafeAreaView>
  );
}
