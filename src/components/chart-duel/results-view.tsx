import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Trophy,
  X,
  XCircle,
  Zap,
} from 'lucide-react-native';

import { useI18n } from '@/i18n';
import { copyTextToClipboard } from '../../../services/clipboard';
import { getRankGrade, MAX_COMBO, MAX_SCORE, MIN_COMBO } from '../../../services/scoring';
import type { DuelOutcome } from '../../../services/storage';
import type { Matchup } from '../../../services/supabase';

interface ResultsViewProps {
  themeTitle: string;
  playDate: string;
  score: number;
  comboMultiplier: number;
  results: DuelOutcome[];
  matchups: Matchup[];
}

export function ResultsView({
  themeTitle,
  playDate,
  score,
  comboMultiplier,
  results,
  matchups,
}: ResultsViewProps) {
  const { t, formatNumber, formatCombo } = useI18n();
  const [copied, setCopied] = useState(false);
  const [manualShareText, setManualShareText] = useState<string | null>(null);

  const total = matchups.length;
  const correctCount = results.filter((outcome) => outcome === 'correct').length;
  const accuracy = total > 0 ? Math.round((correctCount / total) * 100) : 0;
  const rank = t.results.ranks[getRankGrade(score, correctCount, total)].shortTitle;

  const handleShare = async () => {
    const squares = results
      .map((outcome) => (outcome === 'correct' ? '🟩' : outcome === 'timeout' ? '⏱️' : '🟥'))
      .join('');
    const summary = t.results.shareViewMessage({
      playDate,
      themeTitle,
      formattedScore: formatNumber(score),
      correctCount,
      total,
      squares,
    });

    const copiedOk = await copyTextToClipboard(summary);
    if (copiedOk) {
      setManualShareText(null);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } else {
      setCopied(false);
      setManualShareText(summary);
    }
  };

  return (
    <View className="w-full rounded-3xl border border-[#1E293B] bg-[#111827] p-5">
      <View className="items-center text-center">
        <View className="mb-3 h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-500/15">
          <Trophy size={28} color="#FBBF24" />
        </View>
        <Text className="text-xs font-bold uppercase tracking-widest text-amber-300">
          {t.results.headerCompleteShort(playDate)}
        </Text>
        <Text className="mt-1 text-3xl font-black text-white">{rank}</Text>
        <Text className="mt-1 text-sm text-slate-400">{themeTitle}</Text>
      </View>

      {/* Key Stats */}
      <View className="mt-5 flex-row gap-2.5">
        <View className="flex-1 items-center rounded-2xl border border-[#1E293B] bg-[#090D16] p-3">
          <Text className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {t.results.scoreLabel}
          </Text>
          <Text className="mt-1 text-xl font-black text-white">{formatNumber(score)}</Text>
          <Text className="text-[11px] text-slate-500">/ {formatNumber(MAX_SCORE)}</Text>
        </View>

        <View className="flex-1 items-center rounded-2xl border border-[#1E293B] bg-[#090D16] p-3">
          <Text className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {t.results.accuracyLabel}
          </Text>
          <Text className="mt-1 text-xl font-black text-emerald-400">{accuracy}%</Text>
          <Text className="text-[11px] text-slate-500">
            {t.results.duelsCount(correctCount, total)}
          </Text>
        </View>

        <View className="flex-1 items-center rounded-2xl border border-[#1E293B] bg-[#090D16] p-3">
          <View className="flex-row items-center gap-1">
            <Zap size={13} color="#F59E0B" />
            <Text className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {t.results.comboLabel}
            </Text>
          </View>
          <Text className="mt-1 text-xl font-black text-amber-400">
            {formatCombo(comboMultiplier)}
          </Text>
          <Text className="text-[11px] text-slate-500">
            {formatCombo(MIN_COMBO)}–{formatCombo(MAX_COMBO)}
          </Text>
        </View>
      </View>

      {/* Round-by-round breakdown */}
      <View className="mt-6 gap-2">
        <Text className="mb-1 text-xs font-bold uppercase tracking-widest text-slate-400">
          {t.results.roundBreakdownShortTitle}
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
                    {matchup.track_a.title} ({matchup.track_a.popularity}) {t.results.vsSeparator}{' '}
                    {matchup.track_b.title} ({matchup.track_b.popularity})
                  </Text>
                  <Text className="text-xs text-slate-400" numberOfLines={1}>
                    {outcome === 'correct'
                      ? t.results.correct
                      : outcome === 'timeout'
                        ? t.results.timedOutZeroPts
                        : t.results.wrongGuessZeroPts}{' '}
                    • {t.results.answerPrefixFull}{' '}
                    {matchup.correct_direction === 'UP'
                      ? t.results.answerHigherShort
                      : t.results.answerLowerShort}
                  </Text>
                </View>
              </View>
            </View>
          );
        })}
      </View>

      {/* Manual copy fallback when clipboard access is restricted */}
      {manualShareText ? (
        <View className="mt-5 rounded-2xl border border-amber-400/35 bg-amber-500/10 p-3.5">
          <View className="mb-1.5 flex-row items-center justify-between gap-2">
            <Text className="text-xs font-extrabold text-amber-200">
              {t.results.manualCopyTitle}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.results.manualCopyDismissA11y}
              onPress={() => setManualShareText(null)}
              className="rounded-full bg-white/10 p-1 hover:bg-white/20">
              <X size={14} color="#FDE68A" />
            </Pressable>
          </View>
          <Text className="mb-2 text-[11px] leading-4 text-amber-100/80">
            {t.results.manualCopyHint}
          </Text>
          <TextInput
            value={manualShareText}
            editable={false}
            multiline
            selectTextOnFocus
            className="rounded-xl border border-amber-400/25 bg-[#090D16] px-3 py-2.5 text-xs leading-5 text-slate-100"
          />
        </View>
      ) : null}

      {/* Actions */}
      <View className="mt-6 flex-row gap-3">
        <Pressable
          accessibilityRole="button"
          onPress={handleShare}
          className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-violet-400/40 bg-violet-500/20 py-3.5 hover:bg-violet-500/30">
          {copied ? <Check size={18} color="#C4B5FD" /> : <Copy size={18} color="#C4B5FD" />}
          <Text className="text-sm font-extrabold uppercase tracking-wider text-violet-200">
            {copied ? t.results.copiedScorecard : t.results.shareResultShort}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
