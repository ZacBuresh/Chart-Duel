import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import {
  Check,
  Clock,
  Crown,
  Home,
  Medal,
  QrCode,
  RotateCcw,
  Share2,
  Skull,
  Trophy,
} from 'lucide-react-native';

import { useI18n } from '@/i18n';
import { copyTextToClipboard } from '../../../services/clipboard';
import {
  FRIEND_DUEL_MATCHUP_COUNT,
  MIN_FRIEND_DUEL_PLAYERS,
  type FriendDuelPlayer,
  type FriendDuelRankedPlayer,
  type FriendDuelRoom,
} from '../../../services/types';

interface FriendDuelResultsProps {
  room: FriendDuelRoom;
  rankedPlayers: FriendDuelRankedPlayer[];
  me: FriendDuelPlayer | null;
  isHost: boolean;
  isHostDisconnected: boolean;
  allPlayersFinished: boolean;
  finishedCount: number;
  isBusy: boolean;
  isSubmittingFinish: boolean;
  errorMessage: string | null;
  onPlayNewGame: () => void;
  onReturnToLobby: () => void;
  onClaimHost: () => void;
  onFinalizeNow: () => void;
  onLeaveToHome: () => void;
}

function getRankAccent(rank: number): {
  badgeBg: string;
  badgeText: string;
  medalColor: string;
} {
  if (rank === 1) {
    return {
      badgeBg: 'border-amber-400/50 bg-amber-500/20',
      badgeText: 'text-amber-200',
      medalColor: '#FBBF24',
    };
  }
  if (rank === 2) {
    return {
      badgeBg: 'border-slate-300/40 bg-slate-400/15',
      badgeText: 'text-slate-200',
      medalColor: '#CBD5E1',
    };
  }
  if (rank === 3) {
    return {
      badgeBg: 'border-orange-400/45 bg-orange-500/15',
      badgeText: 'text-orange-200',
      medalColor: '#FB923C',
    };
  }
  return {
    badgeBg: 'border-[#1E293B] bg-[#090D16]',
    badgeText: 'text-slate-400',
    medalColor: '#64748B',
  };
}

export function FriendDuelResults({
  room,
  rankedPlayers,
  me,
  isHost,
  isHostDisconnected,
  allPlayersFinished,
  finishedCount,
  isBusy,
  isSubmittingFinish,
  errorMessage,
  onPlayNewGame,
  onReturnToLobby,
  onClaimHost,
  onFinalizeNow,
  onLeaveToHome,
}: FriendDuelResultsProps) {
  const { t, formatNumber } = useI18n();
  const [copied, setCopied] = useState(false);

  const totalPlayers = rankedPlayers.length;
  const totalCards = room.matchups?.length ?? FRIEND_DUEL_MATCHUP_COUNT;
  const myRanked = rankedPlayers.find((p) => p.id === me?.id) ?? null;
  const leader = rankedPlayers[0] ?? null;
  const hostPlayer = rankedPlayers.find((p) => p.is_host) ?? leader;
  const remainingPlayers = Math.max(0, totalPlayers - finishedCount);

  const isFinal = allPlayersFinished && !isSubmittingFinish;
  const didWin = Boolean(myRanked?.isWinner);
  const isTiedFirst = Boolean(didWin && myRanked?.isTied);
  const pointsBehindLeader =
    myRanked && leader ? Math.max(0, leader.score - myRanked.score) : 0;

  const canPlayNewGame = isHost && isFinal && totalPlayers >= MIN_FRIEND_DUEL_PLAYERS && !isBusy;
  const canReturnToLobby = isHost && isFinal && !isBusy;

  const handleShare = async () => {
    const lines = rankedPlayers.map((p) => {
      const medal = p.rank === 1 ? '🥇' : p.rank === 2 ? '🥈' : p.rank === 3 ? '🥉' : `#${p.rank}`;
      return `${medal} ${p.display_name} — ${formatNumber(p.score)} pts (${p.correct_count}/${totalCards})`;
    });
    const shareText = t.friendDuel.shareStandingsText({
      roundNumber: room.round_number,
      lines: lines.join('\n'),
    });
    const ok = await copyTextToClipboard(shareText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <View className="w-full gap-4">
      {/* Personal Win / Loss Verdict Hero */}
      <View
        className={`items-center rounded-3xl border p-6 shadow-2xl ${
          !isFinal
            ? 'border-cyan-500/40 bg-[#111827]/95'
            : didWin
              ? 'border-amber-400/55 bg-[#191A12]/95'
              : 'border-rose-500/45 bg-[#1A1018]/95'
        }`}>
        {!isFinal ? (
          <>
            <View className="mb-3 h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/35 bg-cyan-500/15">
              <Clock size={28} color="#67E8F9" />
            </View>
            <Text className="text-xs font-extrabold uppercase tracking-widest text-cyan-300">
              {t.friendDuel.gameRoundBadge(room.round_number)}
            </Text>
            <Text className="mt-1 text-center text-2xl font-black text-white">
              {isSubmittingFinish
                ? t.friendDuel.verifyingScoreTitle
                : t.friendDuel.waitingForFinishersTitle(remainingPlayers)}
            </Text>
            {myRanked && (
              <Text className="mt-1.5 text-center text-sm text-slate-300">
                {t.friendDuel.currentStandingLine(
                  myRanked.rank,
                  totalPlayers,
                  formatNumber(myRanked.score)
                )}
              </Text>
            )}
          </>
        ) : didWin ? (
          <>
            <View className="mb-3 h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/45 bg-amber-500/20">
              <Trophy size={34} color="#FBBF24" />
            </View>
            <Text className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
              {t.friendDuel.gameRoundBadge(room.round_number)}
            </Text>
            <Text className="mt-1 text-center text-4xl font-black tracking-tight text-amber-200">
              {isTiedFirst ? t.friendDuel.tiedFirstBanner : t.friendDuel.youWonBanner}
            </Text>
            {myRanked && (
              <Text className="mt-1.5 text-center text-sm font-semibold text-amber-100/80">
                {t.friendDuel.winnerSubline(
                  myRanked.rank,
                  totalPlayers,
                  formatNumber(myRanked.score)
                )}
              </Text>
            )}
          </>
        ) : (
          <>
            <View className="mb-3 h-16 w-16 items-center justify-center rounded-2xl border border-rose-400/40 bg-rose-500/20">
              <Skull size={32} color="#FB7185" />
            </View>
            <Text className="text-xs font-extrabold uppercase tracking-widest text-rose-300">
              {t.friendDuel.gameRoundBadge(room.round_number)}
            </Text>
            <Text className="mt-1 text-center text-4xl font-black tracking-tight text-rose-200">
              {t.friendDuel.youLostBanner}
            </Text>
            {myRanked && leader && (
              <Text className="mt-1.5 text-center text-sm font-semibold text-slate-300">
                {t.friendDuel.loserSubline({
                  rank: myRanked.rank,
                  totalPlayers,
                  pointsBehind: formatNumber(pointsBehindLeader),
                  winnerName: leader.display_name,
                })}
              </Text>
            )}
          </>
        )}

        {/* Quick personal stat strip */}
        {myRanked && (
          <View className="mt-5 w-full flex-row gap-2.5">
            <View className="flex-1 items-center rounded-2xl border border-[#1E293B] bg-[#090D16] py-3 px-2">
              <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {t.friendDuel.yourRankLabel}
              </Text>
              <Text
                style={{ fontVariant: ['tabular-nums'] }}
                className="mt-1 text-xl font-black text-white">
                #{myRanked.rank}
                <Text className="text-xs font-bold text-slate-500"> / {totalPlayers}</Text>
              </Text>
            </View>

            <View className="flex-1 items-center rounded-2xl border border-[#1E293B] bg-[#090D16] py-3 px-2">
              <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {t.friendDuel.yourScoreLabel}
              </Text>
              <Text
                style={{ fontVariant: ['tabular-nums'] }}
                className="mt-1 text-xl font-black text-emerald-400">
                {formatNumber(myRanked.score)}
              </Text>
            </View>

            <View className="flex-1 items-center rounded-2xl border border-[#1E293B] bg-[#090D16] py-3 px-2">
              <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {t.results.accuracyLabel}
              </Text>
              <Text
                style={{ fontVariant: ['tabular-nums'] }}
                className="mt-1 text-xl font-black text-cyan-300">
                {myRanked.correct_count}/{totalCards}
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* Full Ranked Leaderboard */}
      <View className="rounded-3xl border border-[#1E293B] bg-[#111827]/95 p-5 shadow-xl">
        <View className="mb-3.5 flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <Medal size={17} color="#FBBF24" />
            <Text className="text-base font-black text-white">
              {t.friendDuel.leaderboardTitle}
            </Text>
          </View>
          <Text
            style={{ fontVariant: ['tabular-nums'] }}
            className="text-xs font-bold text-slate-400">
            {t.friendDuel.finishedCounter(finishedCount, totalPlayers)}
          </Text>
        </View>

        <View className="gap-2">
          {rankedPlayers.map((player) => {
            const isMe = player.id === me?.id;
            const accent = getRankAccent(player.rank);
            const stillPlaying = player.status !== 'finished';

            return (
              <View
                key={player.id}
                className={`flex-row items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 ${
                  isMe
                    ? 'border-cyan-400/55 bg-cyan-500/12'
                    : player.isWinner && isFinal
                      ? 'border-amber-400/35 bg-amber-500/10'
                      : 'border-[#1E293B] bg-[#090D16]'
                }`}>
                <View className="min-w-0 flex-1 flex-row items-center gap-3">
                  <View
                    className={`h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${accent.badgeBg}`}>
                    <Text
                      style={{ fontVariant: ['tabular-nums'] }}
                      className={`text-sm font-black ${accent.badgeText}`}>
                      #{player.rank}
                    </Text>
                  </View>

                  <View className="min-w-0 flex-1">
                    <View className="flex-row items-center gap-1.5">
                      <Text className="shrink text-sm font-extrabold text-white" numberOfLines={1}>
                        {player.display_name}
                      </Text>
                      {player.is_host && <Crown size={12} color="#FBBF24" />}
                      {isMe && (
                        <View className="rounded-full border border-cyan-400/40 bg-cyan-500/15 px-1.5 py-0.5">
                          <Text className="text-[9px] font-extrabold uppercase tracking-wider text-cyan-200">
                            {t.friendDuel.youBadge}
                          </Text>
                        </View>
                      )}
                    </View>

                    {stillPlaying ? (
                      (() => {
                        const activeIdx = Math.max(
                          0,
                          Math.min(player.current_card_index, totalCards - 1)
                        );
                        const activeMatchup = room.matchups?.[activeIdx] ?? null;
                        const activeSongTitle = activeMatchup?.track_b.title ?? null;

                        return (
                          <View className="mt-0.5 flex-row items-center gap-1.5">
                            <Text className="text-xs font-black text-cyan-300">
                              {t.friendDuel.playingStatus}
                            </Text>
                            <Text
                              style={{ fontVariant: ['tabular-nums'] }}
                              className="min-w-0 flex-1 text-xs text-slate-400"
                              numberOfLines={1}>
                              • {t.friendDuel.stillPlayingMatchup(activeIdx + 1, totalCards)}
                              {activeSongTitle ? ` — ${activeSongTitle}` : ''}
                            </Text>
                          </View>
                        );
                      })()
                    ) : (
                      <Text className="mt-0.5 text-xs text-slate-400" numberOfLines={1}>
                        {`${player.correct_count}/${totalCards} ${t.friendDuel.correctShort}${
                          player.isWinner && isFinal ? ` • ${t.friendDuel.winnerTag}` : ''
                        }`}
                      </Text>
                    )}
                  </View>
                </View>

                <View className="items-end">
                  <Text
                    style={{ fontVariant: ['tabular-nums'] }}
                    className={`text-lg font-black ${
                      stillPlaying
                        ? 'text-slate-400'
                        : player.isWinner && isFinal
                          ? 'text-amber-300'
                          : 'text-white'
                    }`}>
                    {formatNumber(player.score)}
                  </Text>
                  <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {t.friendDuel.ptsSuffix}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>

        {!isFinal && isHost && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.friendDuel.finalizeNowCta}
            disabled={isBusy}
            onPress={onFinalizeNow}
            className="mt-4 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 py-2.5 hover:bg-amber-500/25">
            <Text className="text-xs font-extrabold text-amber-200">
              {t.friendDuel.finalizeNowCta}
            </Text>
          </Pressable>
        )}
      </View>

      {errorMessage && (
        <View className="rounded-2xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5">
          <Text className="text-center text-xs font-bold text-rose-200">{errorMessage}</Text>
        </View>
      )}

      {/* Action Buttons */}
      <View className="gap-2.5">
        {isHost ? (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.friendDuel.playNewGameCta}
              disabled={!canPlayNewGame}
              onPress={onPlayNewGame}
              className={`w-full flex-row items-center justify-center gap-2.5 rounded-2xl py-4 shadow-lg active:scale-[0.98] ${
                canPlayNewGame
                  ? 'border-b-4 border-emerald-700 bg-[#22C55E] hover:bg-[#16A34A]'
                  : 'border border-slate-700 bg-slate-800/80 opacity-60'
              }`}>
              {isBusy ? (
                <ActivityIndicator size="small" color="#052E16" />
              ) : (
                <RotateCcw size={18} color={canPlayNewGame ? '#052E16' : '#94A3B8'} />
              )}
              <Text
                className={`text-base font-black tracking-wide ${
                  canPlayNewGame ? 'text-[#052E16]' : 'text-slate-400'
                }`}>
                {isBusy ? t.friendDuel.startingNewGameLabel : t.friendDuel.playNewGameCta}
              </Text>
            </Pressable>

            {!isFinal && (
              <Text className="text-center text-xs font-semibold text-slate-400">
                {t.friendDuel.waitUntilRoundFinishedHint}
              </Text>
            )}

            {isFinal && totalPlayers < MIN_FRIEND_DUEL_PLAYERS && (
              <Text className="text-center text-xs font-semibold text-amber-200/90">
                {t.friendDuel.requiresTwoPlayersResults(MIN_FRIEND_DUEL_PLAYERS)}
              </Text>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.friendDuel.backToLobbyCta}
              disabled={!canReturnToLobby}
              onPress={onReturnToLobby}
              className={`w-full flex-row items-center justify-center gap-2 rounded-2xl border py-3.5 active:scale-[0.98] ${
                !canReturnToLobby
                  ? 'border-slate-700 bg-slate-800/80 opacity-60'
                  : totalPlayers < MIN_FRIEND_DUEL_PLAYERS
                    ? 'border-b-4 border-cyan-700 bg-cyan-400 hover:bg-cyan-300'
                    : 'border-cyan-400/35 bg-cyan-500/15 hover:bg-cyan-500/25'
              }`}>
              <QrCode
                size={17}
                color={
                  !canReturnToLobby
                    ? '#94A3B8'
                    : totalPlayers < MIN_FRIEND_DUEL_PLAYERS
                      ? '#042F2E'
                      : '#67E8F9'
                }
              />
              <Text
                className={`text-sm font-black tracking-wide ${
                  !canReturnToLobby
                    ? 'text-slate-400'
                    : totalPlayers < MIN_FRIEND_DUEL_PLAYERS
                      ? 'text-[#042F2E]'
                      : 'text-cyan-200'
                }`}>
                {t.friendDuel.backToLobbyCta}
              </Text>
            </Pressable>
          </>
        ) : isHostDisconnected ? (
          <View className="items-center gap-3 rounded-2xl border border-amber-400/40 bg-amber-500/10 px-4 py-4">
            <Text className="text-center text-xs font-bold text-amber-200">
              {t.friendDuel.hostDisconnectedNotice(hostPlayer?.display_name ?? t.friendDuel.hostBadge)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.friendDuel.claimHostCta}
              disabled={isBusy}
              onPress={onClaimHost}
              className="flex-row items-center justify-center gap-2 rounded-xl border-b-4 border-amber-600 bg-amber-400 px-5 py-2.5 active:scale-[0.98] hover:bg-amber-300">
              <Crown size={15} color="#451A03" />
              <Text className="text-sm font-black text-[#451A03]">{t.friendDuel.claimHostCta}</Text>
            </Pressable>
          </View>
        ) : totalPlayers < MIN_FRIEND_DUEL_PLAYERS ? (
          <View className="items-center rounded-2xl border border-amber-400/35 bg-amber-500/10 px-4 py-3.5">
            <Text className="text-center text-xs font-bold text-amber-200">
              {t.friendDuel.requiresTwoPlayersResults(MIN_FRIEND_DUEL_PLAYERS)}
            </Text>
          </View>
        ) : (
          <View className="items-center rounded-2xl border border-[#1E293B] bg-[#111827] px-4 py-3.5">
            <Text className="text-center text-xs font-bold text-slate-300">
              {t.friendDuel.waitingForHostNewGame(hostPlayer?.display_name ?? t.friendDuel.hostBadge)}
            </Text>
          </View>
        )}

        <View className="flex-row gap-2.5">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.friendDuel.shareStandingsCta}
            onPress={handleShare}
            className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-[#1E293B] bg-[#111827] py-3.5 hover:border-slate-600 hover:bg-[#1E293B]">
            {copied ? <Check size={16} color="#4ADE80" /> : <Share2 size={16} color="#CBD5E1" />}
            <Text className={`text-sm font-extrabold ${copied ? 'text-emerald-300' : 'text-slate-200'}`}>
              {copied ? t.friendDuel.standingsCopied : t.friendDuel.shareStandingsCta}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.results.homeButton}
            onPress={onLeaveToHome}
            className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-[#1E293B] bg-[#111827] py-3.5 hover:border-slate-600 hover:bg-[#1E293B]">
            <Home size={16} color="#CBD5E1" />
            <Text className="text-sm font-extrabold text-slate-200">{t.results.homeButton}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
