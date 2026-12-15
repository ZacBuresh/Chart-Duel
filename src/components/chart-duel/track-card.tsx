import { type ComponentRef, type RefObject, useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Disc3,
  ExternalLink,
  Flame,
  HelpCircle,
  Pause,
  Play,
  XCircle,
} from 'lucide-react-native';

import { useI18n } from '@/i18n';
import { scalePx } from '../../../hooks/useViewport';
import { trackFeatureUsed } from '../../../services/monitoring';
import type { DuelOutcome } from '../../../services/storage';
import type { Track } from '../../../services/supabase';

export interface TrackCardDesktopLayout {
  scale: number;
  cardWidth: number;
  seamClearance: number;
}

interface TrackCardProps {
  role: 'anchor' | 'challenger';
  track: Track;
  revealed: boolean;
  outcome?: DuelOutcome | null;
  pointsAwarded?: number | null;
  isPlayingSnippet?: boolean;
  snippetProgress?: number;
  onToggleSnippet?: () => void;
  desktopLayout?: TrackCardDesktopLayout;
  anchorPopularity?: number;
  onGuess?: (direction: 'UP' | 'DOWN') => void;
  canGuess?: boolean;
  showExternalLink?: boolean;
  cardRef?: RefObject<ComponentRef<typeof View> | null>;
  snippetButtonRef?: RefObject<ComponentRef<typeof View> | null>;
  highlightGuessButtons?: boolean;
}

function formatDuration(durationMs?: number): string | null {
  if (!durationMs || !Number.isFinite(durationMs) || durationMs <= 0) return null;
  const totalSeconds = Math.round(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function TrackCard({
  role,
  track,
  revealed,
  outcome = null,
  pointsAwarded = 0,
  isPlayingSnippet = false,
  snippetProgress = 0,
  onToggleSnippet,
  desktopLayout,
  anchorPopularity,
  onGuess,
  canGuess = false,
  showExternalLink = false,
  cardRef,
  snippetButtonRef,
  highlightGuessButtons = false,
}: TrackCardProps) {
  const { language, t, formatNumber } = useI18n();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imageFailed = failedUrl === track.album_art_url;

  const isAnchor = role === 'anchor';
  const showScore = isAnchor || revealed;
  const isFeedbackChallenger = !isAnchor && revealed;
  const showEmbeddedGuess =
    !isAnchor && !revealed && typeof anchorPopularity === 'number' && Boolean(onGuess);
  const isCorrect = outcome === 'correct';
  const isTimeout = outcome === 'timeout';
  const hasSnippet = Boolean(track.preview_url && onToggleSnippet);
  const durationLabel = formatDuration(track.duration_ms);
  const popularityPercent = Math.max(0, Math.min(100, Math.round(track.popularity)));

  const metaParts = [track.album_name, track.release_year, durationLabel].filter(Boolean);
  const metaLine = metaParts.join(' • ');

  const cardSurfaceClass = isFeedbackChallenger
    ? isCorrect
      ? 'border-emerald-400 bg-[#082118]'
      : 'border-rose-500 bg-[#250D17]'
    : isAnchor
      ? 'border-violet-400/35 bg-[#111827]'
      : 'border-amber-400/30 bg-[#111827]';

  const scrimOverlayClass = isFeedbackChallenger
    ? isCorrect
      ? 'bg-emerald-950/75'
      : 'bg-rose-950/80'
    : 'bg-[#0B1120]/80';

  const scoreBoxClass = isAnchor
    ? 'border-violet-400/40 bg-[#090D16]/85'
    : !revealed
      ? 'border-amber-400/45 bg-amber-950/40'
      : isCorrect
        ? 'border-emerald-400/50 bg-emerald-950/70'
        : 'border-rose-400/50 bg-rose-950/70';

  const scoreNumberClass = isAnchor
    ? 'text-white'
    : !revealed
      ? 'text-[#FEF08A]'
      : 'text-white';

  const scoreOutOfClass = isAnchor
    ? 'text-violet-100/85'
    : isCorrect
      ? 'text-emerald-100/85'
      : 'text-rose-100/85';

  const scoreHighlightClass = isAnchor
    ? 'border-violet-200/80 bg-[#7C3AED]'
    : !revealed
      ? 'border-amber-300/85 bg-amber-400/25'
      : isCorrect
        ? 'border-emerald-200/85 bg-[#16A34A]'
        : 'border-rose-200/85 bg-[#E11D48]';

  const scoreGlowColor = isAnchor
    ? '#A78BFA'
    : !revealed
      ? '#FACC15'
      : isCorrect
        ? '#34D399'
        : '#FB7185';

  const scoreLabelClass = isAnchor
    ? 'text-violet-300'
    : !revealed
      ? 'text-amber-300'
      : isCorrect
        ? 'text-emerald-300'
        : 'text-rose-300';

  const meterFillClass = isAnchor
    ? 'bg-violet-400'
    : !revealed
      ? 'bg-amber-400/40'
      : isCorrect
        ? 'bg-emerald-400'
        : 'bg-rose-400';

  const scoreIconColor = isAnchor
    ? '#C4B5FD'
    : !revealed
      ? '#FCD34D'
      : isCorrect
        ? '#34D399'
        : '#FB7185';

  const handleOpenTrack = () => {
    if (!track.spotify_url) return;
    trackFeatureUsed('spotify_track_open', { role });
    void Linking.openURL(track.spotify_url).catch(() => {
      // Ignore link failures
    });
  };

  if (desktopLayout) {
    const { scale, cardWidth, seamClearance } = desktopLayout;
    const isWideCard = cardWidth >= 460;
    const padY = scalePx(24, scale, 18, 32);
    const outerPadX = scalePx(28, scale, 20, 38);
    const innerPadX = Math.max(outerPadX, seamClearance);
    const artSize = isWideCard
      ? Math.min(scalePx(180, scale, 132, 232), Math.round(cardWidth * 0.34))
      : scalePx(136, scale, 112, 162);
    const titleFontSize = isWideCard
      ? scalePx(30, scale, 22, 38)
      : scalePx(23, scale, 19, 28);
    const titleLineHeight = Math.round(titleFontSize * 1.16);
    const artistFontSize = isWideCard
      ? scalePx(19, scale, 15, 24)
      : scalePx(16, scale, 14, 20);
    const metaFontSize = scalePx(14, scale, 12, 16);
    const scoreFontSize = scalePx(60, scale, 46, 80);
    const scoreLineHeight = Math.round(scoreFontSize * 1.04);

    return (
      <View
        ref={cardRef}
        collapsable={false}
        className={`relative flex-1 overflow-hidden rounded-3xl border-2 ${cardSurfaceClass}`}>
        {/* Blurred album art atmosphere */}
        {!imageFailed && track.album_art_url && (
          <Image
            source={{ uri: track.album_art_url }}
            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: 0.3 }}
            contentFit="cover"
            blurRadius={Platform.OS === 'web' ? 22 : 26}
            onError={() => setFailedUrl(track.album_art_url)}
          />
        )}

        {/* Dark scrim for crisp readability */}
        <View className={`absolute inset-0 ${scrimOverlayClass}`} pointerEvents="none" />

        {/* Symmetrical top accent bar */}
        <View
          pointerEvents="none"
          className={`absolute left-0 right-0 top-0 h-1.5 ${
            isAnchor
              ? 'bg-violet-400/80'
              : !revealed
                ? 'bg-amber-400/75'
                : isCorrect
                  ? 'bg-emerald-400'
                  : 'bg-rose-500'
          }`}
        />

        <View
          style={{
            flex: 1,
            justifyContent: 'space-between',
            paddingTop: padY,
            paddingBottom: padY,
            paddingLeft: isAnchor ? outerPadX : innerPadX,
            paddingRight: isAnchor ? innerPadX : outerPadX,
            gap: scalePx(18, scale, 12, 24),
          }}>
          {/* Top Row: Role Pill + Explicit + Outcome / Spotify Link */}
          <View
            style={{ height: scalePx(30, scale, 26, 36) }}
            className="flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-2">
              <View
                className={`flex-row items-center gap-2 rounded-full border px-3.5 py-1 ${
                  isAnchor
                    ? 'border-violet-400/40 bg-violet-500/15'
                    : 'border-amber-400/40 bg-amber-500/15'
                }`}>
                <View
                  className={`h-2 w-2 rounded-full ${
                    isAnchor ? 'bg-violet-300' : 'bg-amber-300'
                  }`}
                />
                <Text
                  style={{ fontSize: scalePx(12, scale, 11, 14) }}
                  className={`font-extrabold uppercase tracking-widest ${
                    isAnchor ? 'text-violet-200' : 'text-amber-200'
                  }`}>
                  {isAnchor ? t.trackCard.anchorLabel : t.trackCard.challengerLabel}
                </Text>
              </View>

              {track.explicit && (
                <View
                  accessible
                  accessibilityLabel={t.trackCard.explicitA11y}
                  className="rounded-md bg-slate-700/90 px-2 py-0.5">
                  <Text
                    style={{ fontSize: scalePx(11, scale, 10, 13) }}
                    className="font-black text-slate-200">
                    E
                  </Text>
                </View>
              )}
            </View>

            {isFeedbackChallenger ? (
              <View
                className={`flex-row items-center gap-1.5 rounded-full border px-3.5 py-1 ${
                  isCorrect
                    ? 'border-emerald-400/50 bg-emerald-500/20'
                    : 'border-rose-400/50 bg-rose-500/20'
                }`}>
                {isCorrect ? (
                  <CheckCircle2 size={scalePx(15, scale, 13, 18)} color="#34D399" />
                ) : isTimeout ? (
                  <Clock size={scalePx(15, scale, 13, 18)} color="#FB7185" />
                ) : (
                  <XCircle size={scalePx(15, scale, 13, 18)} color="#FB7185" />
                )}
                <Text
                  style={{ fontSize: scalePx(13, scale, 11, 15) }}
                  className={`font-extrabold uppercase tracking-wider ${
                    isCorrect ? 'text-emerald-200' : 'text-rose-200'
                  }`}>
                  {isCorrect
                    ? pointsAwarded !== null
                      ? t.trackCard.pointsBadge(formatNumber(pointsAwarded))
                      : t.trackCard.correct
                    : isTimeout
                      ? t.trackCard.timedOut
                      : t.trackCard.wrong}
                </Text>
              </View>
            ) : showExternalLink && showScore && track.spotify_url ? (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={t.trackCard.openTrackA11y(track.title)}
                onPress={handleOpenTrack}
                className="flex-row items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-1 hover:bg-emerald-500/25">
                <Text
                  style={{ fontSize: scalePx(12, scale, 11, 14) }}
                  className="font-bold text-emerald-200">
                  {t.trackCard.openTrackLabel}
                </Text>
                <ExternalLink size={scalePx(12, scale, 11, 14)} color="#6EE7B7" />
              </Pressable>
            ) : null}
          </View>

          {/* Centerpiece: Large Album Art + Crisp Track Info + Audio Preview Pill */}
          <View
            style={{ gap: isWideCard ? scalePx(22, scale, 16, 28) : scalePx(14, scale, 10, 18) }}
            className={
              isWideCard
                ? 'flex-1 flex-row items-center'
                : 'flex-1 items-center justify-center'
            }>
            <View
              style={{
                width: artSize,
                height: artSize,
              }}
              className="shrink-0 overflow-hidden rounded-2xl border border-white/20 bg-[#1E293B] shadow-2xl">
              {!imageFailed && track.album_art_url ? (
                <Image
                  source={{ uri: track.album_art_url }}
                  style={{ width: '100%', height: '100%' }}
                  contentFit="cover"
                  onError={() => setFailedUrl(track.album_art_url)}
                />
              ) : (
                <View className="h-full w-full items-center justify-center bg-[#1E293B]">
                  <Disc3 size={Math.round(artSize * 0.42)} color="#8B5CF6" />
                </View>
              )}
            </View>

            <View
              className={
                isWideCard ? 'min-w-0 flex-1 items-start' : 'w-full items-center'
              }>
              <Text
                style={{
                  fontSize: titleFontSize,
                  lineHeight: titleLineHeight,
                  textAlign: isWideCard ? 'left' : 'center',
                }}
                className="font-black text-white"
                numberOfLines={2}>
                {track.title}
              </Text>
              <Text
                style={{
                  fontSize: artistFontSize,
                  marginTop: scalePx(6, scale, 4, 8),
                  textAlign: isWideCard ? 'left' : 'center',
                }}
                className="font-bold text-slate-200"
                numberOfLines={1}>
                {track.artist}
              </Text>
              {metaLine.length > 0 && (
                <Text
                  style={{
                    fontSize: metaFontSize,
                    marginTop: scalePx(6, scale, 4, 8),
                    textAlign: isWideCard ? 'left' : 'center',
                  }}
                  className="font-medium text-slate-400"
                  numberOfLines={1}>
                  {metaLine}
                </Text>
              )}

              {hasSnippet && (
                <View
                  ref={snippetButtonRef}
                  collapsable={false}
                  style={{ marginTop: scalePx(14, scale, 10, 18) }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      isPlayingSnippet
                        ? t.trackCard.pausePreviewA11y(track.title)
                        : t.trackCard.playPreviewA11y(track.title)
                    }
                    onPress={onToggleSnippet}
                    style={{
                      paddingHorizontal: scalePx(16, scale, 12, 20),
                      paddingVertical: scalePx(9, scale, 7, 12),
                    }}
                    className={`flex-row items-center justify-center gap-2 rounded-2xl border ${
                      isPlayingSnippet
                        ? 'border-emerald-400/75 bg-emerald-500/25'
                        : 'border-white/20 bg-[#090D16]/85 hover:border-slate-400 hover:bg-[#111827]'
                    }`}>
                    {isPlayingSnippet ? (
                      <Pause size={scalePx(16, scale, 14, 19)} color="#4ADE80" fill="#4ADE80" />
                    ) : (
                      <Play size={scalePx(16, scale, 14, 19)} color="#E2E8F0" fill="#E2E8F0" />
                    )}
                    <Text
                      style={{ fontSize: scalePx(13, scale, 11, 15) }}
                      className={`font-extrabold uppercase tracking-wider ${
                        isPlayingSnippet ? 'text-emerald-200' : 'text-slate-200'
                      }`}>
                      {isPlayingSnippet ? t.trackCard.snippetPlaying : t.trackCard.snippetIdle}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          </View>

          {/* Bottom Hero Stage: Embedded Challenger Decision Buttons OR Spotlight Popularity Box */}
          {showEmbeddedGuess && typeof anchorPopularity === 'number' && onGuess ? (
            <View
              style={{
                paddingHorizontal: scalePx(18, scale, 12, 24),
                paddingVertical: scalePx(12, scale, 9, 16),
                gap: scalePx(10, scale, 7, 12),
                height: scalePx(132, scale, 112, 158),
                ...(highlightGuessButtons
                  ? {
                      shadowColor: '#4ADE80',
                      shadowOffset: { width: 0, height: 0 },
                      shadowOpacity: 0.55,
                      shadowRadius: 16,
                      elevation: 10,
                    }
                  : null),
              }}
              className={`rounded-2xl border ${
                highlightGuessButtons
                  ? 'border-2 border-emerald-400 bg-emerald-950/35'
                  : scoreBoxClass
              }`}>
              <View className="flex-row items-center justify-between gap-2">
                <View className="flex-row items-center gap-2">
                  <HelpCircle size={scalePx(17, scale, 14, 21)} color={scoreIconColor} />
                  <Text
                    style={{ fontSize: scalePx(13, scale, 11, 15) }}
                    className={`font-black uppercase tracking-wider ${scoreLabelClass}`}
                    numberOfLines={1}>
                    {t.trackCard.popularityLabel}
                  </Text>
                </View>

                <View className="rounded-full border border-violet-400/45 bg-violet-500/20 px-2.5 py-0.5">
                  <Text
                    style={{
                      fontSize: scalePx(12, scale, 11, 14),
                      fontVariant: ['tabular-nums'],
                    }}
                    className="font-extrabold text-violet-200">
                    {t.trackCard.vsAnchorScore(anchorPopularity)}
                  </Text>
                </View>
              </View>

              <View
                style={{ gap: scalePx(12, scale, 8, 16) }}
                className="flex-1 flex-row">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.trackCard.moreA11y(track.title, anchorPopularity)}
                  disabled={!canGuess}
                  onPress={() => onGuess('UP')}
                  style={{
                    paddingHorizontal: scalePx(12, scale, 8, 16),
                  }}
                  className={`flex-1 items-center justify-center rounded-2xl border-b-4 border-emerald-700 bg-[#22C55E] active:translate-y-0.5 ${
                    !canGuess ? 'opacity-60' : 'hover:bg-[#16A34A]'
                  }`}>
                  <View className="flex-row items-center gap-1.5">
                    <ArrowUp size={scalePx(19, scale, 16, 23)} color="#052E16" strokeWidth={3} />
                    <Text
                      style={{ fontSize: scalePx(19, scale, 15, 24) }}
                      className="font-black leading-tight tracking-wide text-[#052E16]">
                      {t.trackCard.moreButtonTitle}
                    </Text>
                    {isWideCard && (
                      <View className="ml-0.5 rounded-md bg-[#052E16]/15 px-1.5 py-0.5">
                        <Text
                          style={{ fontSize: scalePx(11, scale, 10, 13) }}
                          className="font-mono font-black text-[#052E16]">
                          {language === 'fr' ? '↑ / Z' : '↑ / W'}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text
                    style={{
                      fontSize: scalePx(13, scale, 11, 15),
                      fontVariant: ['tabular-nums'],
                    }}
                    className="mt-0.5 font-extrabold leading-tight text-[#052E16]/85">
                    {t.trackCard.thanScoreSublabel(anchorPopularity)}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.trackCard.lessA11y(track.title, anchorPopularity)}
                  disabled={!canGuess}
                  onPress={() => onGuess('DOWN')}
                  style={{
                    paddingHorizontal: scalePx(12, scale, 8, 16),
                  }}
                  className={`flex-1 items-center justify-center rounded-2xl border-b-4 border-rose-800 bg-rose-500 active:translate-y-0.5 ${
                    !canGuess ? 'opacity-60' : 'hover:bg-rose-600'
                  }`}>
                  <View className="flex-row items-center gap-1.5">
                    <ArrowDown size={scalePx(19, scale, 16, 23)} color="#FFFFFF" strokeWidth={3} />
                    <Text
                      style={{ fontSize: scalePx(19, scale, 15, 24) }}
                      className="font-black leading-tight tracking-wide text-white">
                      {t.trackCard.lessButtonTitle}
                    </Text>
                    {isWideCard && (
                      <View className="ml-0.5 rounded-md bg-black/20 px-1.5 py-0.5">
                        <Text
                          style={{ fontSize: scalePx(11, scale, 10, 13) }}
                          className="font-mono font-black text-rose-100">
                          ↓ / S
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text
                    style={{
                      fontSize: scalePx(13, scale, 11, 15),
                      fontVariant: ['tabular-nums'],
                    }}
                    className="mt-0.5 font-extrabold leading-tight text-rose-100">
                    {t.trackCard.thanScoreSublabel(anchorPopularity)}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View
              accessible
              accessibilityLabel={
                showScore
                  ? t.trackCard.popularityRevealed(track.popularity)
                  : t.trackCard.popularityHidden
              }
              style={{
                paddingHorizontal: scalePx(20, scale, 14, 26),
                gap: scalePx(16, scale, 12, 22),
                height: scalePx(132, scale, 112, 158),
              }}
              className={`flex-row items-center justify-between rounded-2xl border ${scoreBoxClass}`}>
              <View className="min-w-0 flex-1 gap-2.5">
                <View className="flex-row items-center gap-2">
                  {showScore ? (
                    <Flame size={scalePx(18, scale, 15, 22)} color={scoreIconColor} />
                  ) : (
                    <HelpCircle size={scalePx(18, scale, 15, 22)} color={scoreIconColor} />
                  )}
                  <Text
                    style={{ fontSize: scalePx(13, scale, 11, 16) }}
                    className={`font-black uppercase tracking-wider ${scoreLabelClass}`}
                    numberOfLines={1}>
                    {t.trackCard.popularityLabel}
                  </Text>
                </View>

                {/* Popularity 0–100 Visual Scale Bar */}
                <View
                  style={{ height: scalePx(12, scale, 10, 15) }}
                  className="w-full overflow-hidden rounded-full bg-white/10">
                  {showScore ? (
                    <View
                      className={`h-full rounded-full ${meterFillClass}`}
                      style={{ width: `${popularityPercent}%` }}
                    />
                  ) : (
                    <View className="h-full w-full flex-row items-center justify-evenly px-1.5">
                      <View className="h-1.5 flex-1 rounded-full bg-amber-300/35" />
                      <View className="mx-1.5 h-1.5 flex-1 rounded-full bg-amber-300/20" />
                      <View className="h-1.5 flex-1 rounded-full bg-amber-300/35" />
                      <View className="mx-1.5 h-1.5 flex-1 rounded-full bg-amber-300/20" />
                      <View className="h-1.5 flex-1 rounded-full bg-amber-300/35" />
                    </View>
                  )}
                </View>
              </View>

              {/* Highlighted Spotlight Score Pill */}
              <View
                className={`shrink-0 flex-row items-baseline rounded-2xl border ${scoreHighlightClass}`}
                style={{
                  paddingHorizontal: scalePx(16, scale, 12, 22),
                  paddingVertical: scalePx(8, scale, 6, 12),
                  shadowColor: scoreGlowColor,
                  shadowOffset: { width: 0, height: 0 },
                  shadowOpacity: 0.55,
                  shadowRadius: 14,
                  elevation: 8,
                }}>
                <Text
                  className={`font-black tracking-tight ${scoreNumberClass}`}
                  style={{
                    fontSize: scoreFontSize,
                    lineHeight: scoreLineHeight,
                    fontVariant: ['tabular-nums'],
                    textShadowColor: 'rgba(9, 13, 22, 0.45)',
                    textShadowOffset: { width: 0, height: 2 },
                    textShadowRadius: 6,
                  }}>
                  {showScore ? track.popularity : '???'}
                </Text>
                {showScore && (
                  <Text
                    style={{ fontSize: scalePx(17, scale, 14, 21) }}
                    className={`ml-1 font-extrabold ${scoreOutOfClass}`}>
                    /100
                  </Text>
                )}
              </View>
            </View>
          )}
        </View>

        {/* Sleek Snippet Progress Strip pinned to bottom edge when playing */}
        {isPlayingSnippet && (
          <View
            pointerEvents="none"
            className="absolute bottom-0 left-0 right-0 h-1.5 bg-[#1E293B]">
            <View
              className="h-full bg-emerald-400"
              style={{ width: `${Math.round(snippetProgress * 100)}%` }}
            />
          </View>
        )}
      </View>
    );
  }

  return (
    <View
      ref={cardRef}
      collapsable={false}
      className={`relative overflow-hidden rounded-3xl border-[1.5px] ${cardSurfaceClass}`}>
      {/* Subtle blurred album art atmosphere */}
      {!imageFailed && track.album_art_url && (
        <Image
          source={{ uri: track.album_art_url }}
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: 0.28 }}
          contentFit="cover"
          blurRadius={Platform.OS === 'web' ? 18 : 24}
          onError={() => setFailedUrl(track.album_art_url)}
        />
      )}

      {/* Dark scrim for crisp readability across every album cover */}
      <View
        className={`absolute inset-0 ${scrimOverlayClass}`}
        pointerEvents="none"
      />

      {/* Subtle role accent bar on outer horizontal edge */}
      <View
        pointerEvents="none"
        className={`absolute left-0 right-0 h-1 ${
          isAnchor ? 'top-0 bg-violet-400/70' : 'bottom-0'
        } ${
          !isAnchor
            ? !revealed
              ? 'bg-amber-400/60'
              : isCorrect
                ? 'bg-emerald-400'
                : 'bg-rose-500'
            : ''
        }`}
      />

      {/* Main Card Content — compact height with clean seam clearance (pb-9 top card, pt-9 bottom card) for the VS disc */}
      <View className={`gap-3 px-4 ${isAnchor ? 'pt-3 pb-9' : 'pt-9 pb-3'}`}>
        {/* Top Row: Role Pill (far left) + Status / Listen Link (far right) */}
        <View className="h-6 flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-1.5">
            <View
              className={`flex-row items-center gap-1.5 rounded-full border px-2.5 py-0.5 ${
                isAnchor
                  ? 'border-violet-400/35 bg-violet-500/15'
                  : 'border-amber-400/35 bg-amber-500/15'
              }`}>
              <View
                className={`h-1.5 w-1.5 rounded-full ${
                  isAnchor ? 'bg-violet-300' : 'bg-amber-300'
                }`}
              />
              <Text
                className={`text-[10px] font-extrabold uppercase tracking-widest ${
                  isAnchor ? 'text-violet-200' : 'text-amber-200'
                }`}>
                {isAnchor ? t.trackCard.anchorLabel : t.trackCard.challengerLabel}
              </Text>
            </View>

            {track.explicit && (
              <View
                accessible
                accessibilityLabel={t.trackCard.explicitA11y}
                className="rounded bg-slate-700/90 px-1.5 py-0.5">
                <Text className="text-[9px] font-black text-slate-200">E</Text>
              </View>
            )}
          </View>

          {isFeedbackChallenger ? (
            <View
              className={`flex-row items-center gap-1 rounded-full border px-2.5 py-0.5 ${
                isCorrect
                  ? 'border-emerald-400/45 bg-emerald-500/20'
                  : 'border-rose-400/45 bg-rose-500/20'
              }`}>
              {isCorrect ? (
                <CheckCircle2 size={13} color="#34D399" />
              ) : isTimeout ? (
                <Clock size={13} color="#FB7185" />
              ) : (
                <XCircle size={13} color="#FB7185" />
              )}
              <Text
                className={`text-[11px] font-extrabold uppercase tracking-wider ${
                  isCorrect ? 'text-emerald-200' : 'text-rose-200'
                }`}>
                {isCorrect
                  ? pointsAwarded !== null
                    ? t.trackCard.pointsBadge(formatNumber(pointsAwarded))
                    : t.trackCard.correct
                  : isTimeout
                    ? t.trackCard.timedOut
                    : t.trackCard.wrong}
              </Text>
            </View>
          ) : showExternalLink && showScore && track.spotify_url ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={t.trackCard.openTrackA11y(track.title)}
              onPress={handleOpenTrack}
              className="flex-row items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 hover:bg-emerald-500/25">
              <Text className="text-[10px] font-bold text-emerald-200">
                {t.trackCard.openTrackLabel}
              </Text>
              <ExternalLink size={10} color="#6EE7B7" />
            </Pressable>
          ) : null}
        </View>

        {/* Middle Row: Album Art + Track Title/Artist + Snippet Button */}
        <View className="flex-row items-center gap-3.5 py-0.5">
          <View className="h-[76px] w-[76px] shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-[#1E293B] shadow-lg sm:h-[84px] sm:w-[84px]">
            {!imageFailed && track.album_art_url ? (
              <Image
                source={{ uri: track.album_art_url }}
                style={{ width: '100%', height: '100%' }}
                contentFit="cover"
                onError={() => setFailedUrl(track.album_art_url)}
              />
            ) : (
              <View className="h-full w-full items-center justify-center bg-[#1E293B]">
                <Disc3 size={36} color="#8B5CF6" />
              </View>
            )}
          </View>

          <View className="min-w-0 flex-1">
            <Text
              className="text-lg font-black leading-tight text-white"
              numberOfLines={2}>
              {track.title}
            </Text>
            <Text className="mt-0.5 text-sm font-semibold text-slate-200" numberOfLines={1}>
              {track.artist}
            </Text>
            {metaLine.length > 0 && (
              <Text className="mt-1 text-[11px] font-medium text-slate-400" numberOfLines={1}>
                {metaLine}
              </Text>
            )}
          </View>

          {hasSnippet && (
            <View ref={snippetButtonRef} collapsable={false} className="shrink-0">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  isPlayingSnippet
                    ? t.trackCard.pausePreviewA11y(track.title)
                    : t.trackCard.playPreviewA11y(track.title)
                }
                onPress={onToggleSnippet}
                className={`items-center justify-center gap-0.5 rounded-2xl border px-2.5 py-1.5 ${
                  isPlayingSnippet
                    ? 'border-emerald-400/70 bg-emerald-500/25'
                    : 'border-white/15 bg-[#090D16]/80 hover:border-slate-400'
                }`}>
                {isPlayingSnippet ? (
                  <Pause size={14} color="#4ADE80" fill="#4ADE80" />
                ) : (
                  <Play size={14} color="#E2E8F0" fill="#E2E8F0" />
                )}
                <Text
                  className={`text-[10px] font-extrabold uppercase tracking-wider ${
                    isPlayingSnippet ? 'text-emerald-200' : 'text-slate-300'
                  }`}>
                  {isPlayingSnippet ? t.trackCard.snippetPlaying : t.trackCard.snippetIdle}
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* Bottom Hero Stage: Embedded Challenger Decision Buttons OR Spotlight Popularity Box */}
        {showEmbeddedGuess && typeof anchorPopularity === 'number' && onGuess ? (
          <View
            style={
              highlightGuessButtons
                ? {
                    shadowColor: '#4ADE80',
                    shadowOffset: { width: 0, height: 0 },
                    shadowOpacity: 0.55,
                    shadowRadius: 14,
                    elevation: 10,
                  }
                : undefined
            }
            className={`h-[104px] gap-1.5 overflow-hidden rounded-2xl border px-3 py-2 sm:h-[110px] sm:gap-2 sm:px-3.5 sm:py-2.5 ${
              highlightGuessButtons
                ? 'border-2 border-emerald-400 bg-emerald-950/35'
                : scoreBoxClass
            }`}>
            <View className="h-[18px] flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-1.5">
                <HelpCircle size={14} color={scoreIconColor} />
                <Text
                  className={`text-[11px] font-black uppercase tracking-wider sm:text-xs ${scoreLabelClass}`}
                  numberOfLines={1}>
                  {t.trackCard.popularityLabel}
                </Text>
              </View>

              <View className="h-[18px] justify-center rounded-full border border-violet-400/45 bg-violet-500/20 px-2">
                <Text
                  style={{ fontVariant: ['tabular-nums'] }}
                  className="text-[11px] font-extrabold leading-none text-violet-200">
                  {t.trackCard.vsAnchorScore(anchorPopularity)}
                </Text>
              </View>
            </View>

            <View className="flex-1 flex-row gap-2.5">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.trackCard.moreA11y(track.title, anchorPopularity)}
                disabled={!canGuess}
                onPress={() => onGuess('UP')}
                className={`flex-1 items-center justify-center rounded-xl border-b-4 border-emerald-700 bg-[#22C55E] px-2.5 active:translate-y-0.5 ${
                  !canGuess ? 'opacity-60' : 'hover:bg-[#16A34A]'
                }`}>
                <View className="flex-row items-center gap-1">
                  <ArrowUp size={15} color="#052E16" strokeWidth={3} />
                  <Text className="text-[15px] font-black leading-tight tracking-wide text-[#052E16]">
                    {t.trackCard.moreButtonTitle}
                  </Text>
                </View>
                <Text
                  style={{ fontVariant: ['tabular-nums'] }}
                  className="text-[11px] font-extrabold leading-tight text-[#052E16]/85">
                  {t.trackCard.thanScoreSublabel(anchorPopularity)}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.trackCard.lessA11y(track.title, anchorPopularity)}
                disabled={!canGuess}
                onPress={() => onGuess('DOWN')}
                className={`flex-1 items-center justify-center rounded-xl border-b-4 border-rose-800 bg-rose-500 px-2.5 active:translate-y-0.5 ${
                  !canGuess ? 'opacity-60' : 'hover:bg-rose-600'
                }`}>
                <View className="flex-row items-center gap-1">
                  <ArrowDown size={15} color="#FFFFFF" strokeWidth={3} />
                  <Text className="text-[15px] font-black leading-tight tracking-wide text-white">
                    {t.trackCard.lessButtonTitle}
                  </Text>
                </View>
                <Text
                  style={{ fontVariant: ['tabular-nums'] }}
                  className="text-[11px] font-extrabold leading-tight text-rose-100">
                  {t.trackCard.thanScoreSublabel(anchorPopularity)}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View
            accessible
            accessibilityLabel={
              showScore
                ? t.trackCard.popularityRevealed(track.popularity)
                : t.trackCard.popularityHidden
            }
            className={`h-[104px] flex-row items-center justify-between gap-3 rounded-2xl border px-3.5 sm:h-[110px] sm:px-4 ${scoreBoxClass}`}>
            <View className="min-w-0 flex-1 gap-2">
              <View className="flex-row items-center gap-1.5">
                {showScore ? (
                  <Flame size={15} color={scoreIconColor} />
                ) : (
                  <HelpCircle size={15} color={scoreIconColor} />
                )}
                <Text
                  className={`text-[11px] font-black uppercase tracking-wider sm:text-xs ${scoreLabelClass}`}
                  numberOfLines={1}>
                  {t.trackCard.popularityLabel}
                </Text>
              </View>

              {/* Popularity 0–100 Visual Scale Bar */}
              <View className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                {showScore ? (
                  <View
                    className={`h-full rounded-full ${meterFillClass}`}
                    style={{ width: `${popularityPercent}%` }}
                  />
                ) : (
                  <View className="h-full w-full flex-row items-center justify-evenly px-1">
                    <View className="h-1 flex-1 rounded-full bg-amber-300/35" />
                    <View className="mx-1 h-1 flex-1 rounded-full bg-amber-300/20" />
                    <View className="h-1 flex-1 rounded-full bg-amber-300/35" />
                    <View className="mx-1 h-1 flex-1 rounded-full bg-amber-300/20" />
                    <View className="h-1 flex-1 rounded-full bg-amber-300/35" />
                  </View>
                )}
              </View>
            </View>

            {/* Highlighted Spotlight Score Pill */}
            <View
              className={`shrink-0 flex-row items-baseline rounded-xl border px-3 py-1 ${scoreHighlightClass}`}
              style={{
                shadowColor: scoreGlowColor,
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: 0.55,
                shadowRadius: 12,
                elevation: 8,
              }}>
              <Text
                className={`text-5xl font-black tracking-tight sm:text-[54px] ${scoreNumberClass}`}
                style={{
                  fontVariant: ['tabular-nums'],
                  lineHeight: 54,
                  textShadowColor: 'rgba(9, 13, 22, 0.45)',
                  textShadowOffset: { width: 0, height: 2 },
                  textShadowRadius: 6,
                }}>
                {showScore ? track.popularity : '???'}
              </Text>
              {showScore && (
                <Text className={`ml-0.5 text-sm font-extrabold ${scoreOutOfClass}`}>/100</Text>
              )}
            </View>
          </View>
        )}
      </View>

      {/* Sleek Snippet Progress Strip pinned to bottom edge when playing */}
      {isPlayingSnippet && (
        <View
          pointerEvents="none"
          className="absolute bottom-0 left-0 right-0 h-1 bg-[#1E293B]">
          <View
            className="h-full bg-emerald-400"
            style={{ width: `${Math.round(snippetProgress * 100)}%` }}
          />
        </View>
      )}
    </View>
  );
}
