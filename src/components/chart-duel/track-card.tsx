import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import {
  CheckCircle2,
  Clock,
  Disc3,
  ExternalLink,
  HelpCircle,
  Pause,
  Play,
  XCircle,
} from 'lucide-react-native';

import { useI18n } from '@/i18n';
import { trackFeatureUsed } from '../../../services/monitoring';
import type { DuelOutcome } from '../../../services/storage';
import type { Track } from '../../../services/supabase';

interface TrackCardProps {
  role: 'anchor' | 'challenger';
  track: Track;
  revealed: boolean;
  outcome?: DuelOutcome | null;
  pointsAwarded?: number | null;
  isPlayingSnippet?: boolean;
  snippetProgress?: number;
  onToggleSnippet?: () => void;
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
}: TrackCardProps) {
  const { t, formatNumber } = useI18n();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imageFailed = failedUrl === track.album_art_url;

  const isAnchor = role === 'anchor';
  const showScore = isAnchor || revealed;
  const isFeedbackChallenger = !isAnchor && revealed;
  const isCorrect = outcome === 'correct';
  const isTimeout = outcome === 'timeout';
  const hasSnippet = Boolean(track.preview_url && onToggleSnippet);
  const durationLabel = formatDuration(track.duration_ms);

  const metaParts = [track.album_name, track.release_year, durationLabel].filter(Boolean);
  const metaLine = metaParts.join(' • ');

  const cardSurfaceClass = isFeedbackChallenger
    ? isCorrect
      ? 'border-emerald-400 bg-emerald-950/40'
      : 'border-rose-500 bg-rose-950/40'
    : 'border-[#1E293B] bg-[#111827]';

  const badgeContainerClass = isAnchor
    ? 'border-violet-400/35 bg-violet-500/15'
    : !revealed
      ? 'border-amber-400/35 bg-amber-500/15'
      : isCorrect
        ? 'border-emerald-400/40 bg-emerald-500/20'
        : 'border-rose-400/40 bg-rose-500/20';

  const badgeTextClass = isAnchor
    ? 'text-violet-200'
    : !revealed
      ? 'text-amber-200'
      : isCorrect
        ? 'text-emerald-200'
        : 'text-rose-200';

  const handleOpenTrack = () => {
    if (!track.spotify_url) return;
    trackFeatureUsed('spotify_track_open', { role });
    void Linking.openURL(track.spotify_url).catch(() => {
      // Ignore link failures
    });
  };

  return (
    <View className={`rounded-3xl border p-3 sm:p-4 ${cardSurfaceClass}`}>
      {/* Card Label + Feedback Status */}
      <View className="mb-2 flex-row items-center justify-between gap-2 sm:mb-3">
        <View className="flex-row items-center gap-2">
          <Text
            className={`text-[11px] font-extrabold uppercase tracking-widest ${
              isAnchor ? 'text-violet-300' : 'text-amber-300'
            }`}>
            {isAnchor ? t.trackCard.anchorLabel : t.trackCard.challengerLabel}
          </Text>
          {track.explicit && (
            <View
              accessible
              accessibilityLabel={t.trackCard.explicitA11y}
              className="rounded bg-slate-700/80 px-1.5 py-0.5">
              <Text className="text-[9px] font-black text-slate-200">E</Text>
            </View>
          )}
        </View>

        {isFeedbackChallenger ? (
          <View className="flex-row items-center gap-1">
            {isCorrect ? (
              <CheckCircle2 size={15} color="#34D399" />
            ) : isTimeout ? (
              <Clock size={15} color="#FB7185" />
            ) : (
              <XCircle size={15} color="#FB7185" />
            )}
            <Text
              className={`text-xs font-extrabold uppercase tracking-wider ${
                isCorrect ? 'text-emerald-300' : 'text-rose-300'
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
        ) : showScore && track.spotify_url ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={t.trackCard.openTrackA11y(track.title)}
            onPress={handleOpenTrack}
            className="flex-row items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 hover:bg-emerald-500/20">
            <Text className="text-[10px] font-bold text-emerald-300">
              {t.trackCard.openTrackLabel}
            </Text>
            <ExternalLink size={10} color="#6EE7B7" />
          </Pressable>
        ) : null}
      </View>

      {/* Album Art + Track Details */}
      <View className="flex-row items-center gap-3 sm:gap-4">
        <View className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] sm:h-20 sm:w-20">
          {!imageFailed && track.album_art_url ? (
            <Image
              source={{ uri: track.album_art_url }}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
              onError={() => setFailedUrl(track.album_art_url)}
            />
          ) : (
            <View className="h-full w-full items-center justify-center bg-[#1E293B]">
              <Disc3 size={34} color="#8B5CF6" />
            </View>
          )}
        </View>

        <View className="min-w-0 flex-1">
          <Text className="text-lg font-black leading-tight text-white" numberOfLines={2}>
            {track.title}
          </Text>
          <Text className="mt-0.5 text-sm font-medium text-slate-300" numberOfLines={1}>
            {track.artist}
          </Text>
          {metaLine.length > 0 && (
            <Text className="mt-0.5 text-[11px] font-medium text-slate-500" numberOfLines={1}>
              {metaLine}
            </Text>
          )}

          {/* Popularity Badge + Snippet Player Pill */}
          <View className="mt-2 flex-row flex-wrap items-center gap-2 sm:mt-2.5">
            <View
              className={`flex-row items-center gap-1.5 rounded-full border px-3 py-1 ${badgeContainerClass}`}>
              {!showScore && <HelpCircle size={13} color="#FCD34D" />}
              <Text className={`text-xs font-extrabold tracking-wide ${badgeTextClass}`}>
                {showScore
                  ? t.trackCard.popularityRevealed(track.popularity)
                  : t.trackCard.popularityHidden}
              </Text>
            </View>

            {hasSnippet && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  isPlayingSnippet
                    ? t.trackCard.pausePreviewA11y(track.title)
                    : t.trackCard.playPreviewA11y(track.title)
                }
                onPress={onToggleSnippet}
                className={`flex-row items-center gap-1.5 rounded-full border px-2.5 py-1 ${
                  isPlayingSnippet
                    ? 'border-emerald-400/60 bg-emerald-500/20'
                    : 'border-slate-700 bg-[#090D16] hover:border-slate-500'
                }`}>
                {isPlayingSnippet ? (
                  <Pause size={11} color="#4ADE80" fill="#4ADE80" />
                ) : (
                  <Play size={11} color="#CBD5E1" fill="#CBD5E1" />
                )}
                <Text
                  className={`text-[11px] font-extrabold ${
                    isPlayingSnippet ? 'text-emerald-200' : 'text-slate-300'
                  }`}>
                  {isPlayingSnippet ? t.trackCard.snippetPlaying : t.trackCard.snippetIdle}
                </Text>
              </Pressable>
            )}
          </View>

          {/* Subtle Snippet Progress Bar when playing */}
          {isPlayingSnippet && (
            <View className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#1E293B]">
              <View
                className="h-full rounded-full bg-emerald-400"
                style={{ width: `${Math.round(snippetProgress * 100)}%` }}
              />
            </View>
          )}
        </View>
      </View>
    </View>
  );
}
