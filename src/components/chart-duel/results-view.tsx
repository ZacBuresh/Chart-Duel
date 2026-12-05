import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  RotateCcw,
  Trophy,
  XCircle,
  Zap,
} from 'lucide-react-native';

import type { DuelOutcome } from '../../../services/storage';
import type { Matchup } from '../../../services/supabase';

interface ResultsViewProps {
  themeTitle: string;
  playDate: string;
  score: number;
  comboMultiplier: number;
  results: DuelOutcome[];
  matchups: Matchup[];
  onReplay: () => void;
}

function getRankTitle(score: number): string {
  if (score >= 9000) return 'Chart Oracle';
  if (score >= 7000) return 'Platinum A&R';
  if (score >= 5000) return 'Hitmaker';
  if (score >= 3000) return 'Playlist Curator';
  return 'Crate Digger';
}

export function ResultsView({
  themeTitle,
  playDate,
  score,
  comboMultiplier,
  results,
  matchups,
  onReplay,
}: ResultsViewProps) {
  const [copied, setCopied] = useState(false);

  const total = matchups.length;
  const correctCount = results.filter((outcome) => outcome === 'correct').length;
  const accuracy = total > 0 ? Math.round((correctCount / total) * 100) : 0;
  const rank = getRankTitle(score);

  const handleShare = async () => {
    const squares = results
      .map((outcome) => (outcome === 'correct' ? '🟩' : outcome === 'timeout' ? '⏱️' : '🟥'))
      .join('');
    const summary = `Chart Duel • ${playDate}\n${themeTitle}\nScore: ${score.toLocaleString()} / 10,000 (${correctCount}/${total})\n${squares}`;

    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(summary);
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
      } catch {
        // Ignore clipboard denial
      }
    }
  };

  return (
    <View className="w-full rounded-3xl border border-[#1E293B] bg-[#111827] p-5">
      <View className="items-center text-center">
        <View className="mb-3 h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-500/15">
          <Trophy size={28} color="#FBBF24" />
        </View>
        <Text className="text-xs font-bold uppercase tracking-widest text-amber-300">
          Daily Clash Complete • {playDate}
        </Text>
        <Text className="mt-1 text-3xl font-black text-white">{rank}</Text>
        <Text className="mt-1 text-sm text-slate-400">{themeTitle}</Text>
      </View>

      {/* Key Stats */}
      <View className="mt-5 flex-row gap-2.5">
        <View className="flex-1 items-center rounded-2xl border border-[#1E293B] bg-[#090D16] p-3">
          <Text className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Score
          </Text>
          <Text className="mt-1 text-xl font-black text-white">
            {score.toLocaleString()}
          </Text>
          <Text className="text-[11px] text-slate-500">/ 10,000</Text>
        </View>

        <View className="flex-1 items-center rounded-2xl border border-[#1E293B] bg-[#090D16] p-3">
          <Text className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Accuracy
          </Text>
          <Text className="mt-1 text-xl font-black text-emerald-400">
            {accuracy}%
          </Text>
          <Text className="text-[11px] text-slate-500">
            {correctCount}/{total} duels
          </Text>
        </View>

        <View className="flex-1 items-center rounded-2xl border border-[#1E293B] bg-[#090D16] p-3">
          <View className="flex-row items-center gap-1">
            <Zap size={13} color="#F59E0B" />
            <Text className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Combo
            </Text>
          </View>
          <Text className="mt-1 text-xl font-black text-amber-400">
            {comboMultiplier.toFixed(2)}x
          </Text>
          <Text className="text-[11px] text-slate-500">0.5x–1.5x</Text>
        </View>
      </View>

      {/* Round-by-round breakdown */}
      <View className="mt-6 gap-2">
        <Text className="mb-1 text-xs font-bold uppercase tracking-widest text-slate-400">
          Round Breakdown
        </Text>
        {matchups.map((matchup, idx) => {
          const outcome = results[idx] ?? 'wrong';
          return (
            <View
              key={matchup.card_index}
              className="flex-row items-center justify-between rounded-xl border border-white/5 bg-[#0C0E18] px-4 py-2.5">
              <View className="flex-1 flex-row items-center gap-3 pr-2">
                {outcome === 'correct' ? (
                  <CheckCircle2 size={18} color="#10B981" />
                ) : outcome === 'timeout' ? (
                  <Clock size={18} color="#FB923C" />
                ) : (
                  <XCircle size={18} color="#F43F5E" />
                )}
                <View className="flex-1">
                  <Text className="text-sm font-bold text-white" numberOfLines={1}>
                    {matchup.track_a.title} ({matchup.track_a.popularity}) vs {matchup.track_b.title}{' '}
                    ({matchup.track_b.popularity})
                  </Text>
                  <Text className="text-xs text-slate-400" numberOfLines={1}>
                    {outcome === 'correct'
                      ? 'Correct'
                      : outcome === 'timeout'
                        ? 'Timed Out (0 pts)'
                        : 'Wrong Guess (0 pts)'}{' '}
                    • Answer: {matchup.correct_direction === 'UP' ? 'HIGHER' : 'LOWER'}
                  </Text>
                </View>
              </View>
            </View>
          );
        })}
      </View>

      {/* Actions */}
      <View className="mt-6 flex-row gap-3">
        <Pressable
          accessibilityRole="button"
          onPress={handleShare}
          className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-violet-400/40 bg-violet-500/20 py-3.5 hover:bg-violet-500/30">
          {copied ? <Check size={18} color="#C4B5FD" /> : <Copy size={18} color="#C4B5FD" />}
          <Text className="text-sm font-extrabold uppercase tracking-wider text-violet-200">
            {copied ? 'Copied Scorecard!' : 'Share Result'}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={onReplay}
          className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl bg-white py-3.5 hover:bg-slate-200">
          <RotateCcw size={18} color="#09090F" />
          <Text className="text-sm font-extrabold uppercase tracking-wider text-[#09090F]">
            Play Again
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
