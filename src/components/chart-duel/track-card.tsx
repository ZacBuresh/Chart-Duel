import { useState } from 'react';
import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { CheckCircle2, Clock, Disc3, HelpCircle, XCircle } from 'lucide-react-native';

import type { DuelOutcome } from '../../../services/storage';
import type { Track } from '../../../services/supabase';

interface TrackCardProps {
  role: 'anchor' | 'challenger';
  track: Track;
  revealed: boolean;
  outcome?: DuelOutcome | null;
  pointsAwarded?: number;
}

export function TrackCard({
  role,
  track,
  revealed,
  outcome = null,
  pointsAwarded = 0,
}: TrackCardProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imageFailed = failedUrl === track.album_art_url;

  const isAnchor = role === 'anchor';
  const showScore = isAnchor || revealed;
  const isFeedbackChallenger = !isAnchor && revealed;
  const isCorrect = outcome === 'correct';
  const isTimeout = outcome === 'timeout';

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

  return (
    <View className={`rounded-3xl border p-4 ${cardSurfaceClass}`}>
      {/* Card Label + Feedback Status */}
      <View className="mb-3 flex-row items-center justify-between gap-2">
        <Text
          className={`text-[11px] font-extrabold uppercase tracking-widest ${
            isAnchor ? 'text-violet-300' : 'text-amber-300'
          }`}>
          {isAnchor ? 'Anchor Track' : 'Challenger Track'}
        </Text>

        {isFeedbackChallenger && (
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
              {isCorrect ? `+${pointsAwarded} PTS` : isTimeout ? 'Timed Out' : 'Wrong'}
            </Text>
          </View>
        )}
      </View>

      {/* Album Art + Track Details */}
      <View className="flex-row items-center gap-4">
        <View className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B]">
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
          <Text className="mt-0.5 text-sm font-medium text-slate-400" numberOfLines={1}>
            {track.artist}
          </Text>

          {/* Popularity Badge */}
          <View
            className={`mt-2.5 flex-row items-center self-start gap-1.5 rounded-full border px-3 py-1 ${badgeContainerClass}`}>
            {!showScore && <HelpCircle size={13} color="#FCD34D" />}
            <Text className={`text-xs font-extrabold tracking-wide ${badgeTextClass}`}>
              {showScore ? `Popularity: ${track.popularity}/100` : 'Popularity: ???'}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}
