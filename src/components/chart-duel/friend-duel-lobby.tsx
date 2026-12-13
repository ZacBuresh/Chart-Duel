import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import {
  Bot,
  Check,
  Copy,
  Crown,
  Edit3,
  Link2,
  Play,
  QrCode,
  SlidersHorizontal,
  UserMinus,
  Users,
  X,
} from 'lucide-react-native';

import { useI18n } from '@/i18n';
import { scalePx } from '../../../hooks/useViewport';
import { copyTextToClipboard } from '../../../services/clipboard';
import { buildPartyInviteUrl } from '../../../services/friendDuel';
import {
  DEFAULT_BOT_DIFFICULTY,
  FRIEND_DUEL_BOT_DIFFICULTIES,
  FRIEND_DUEL_MATCHUP_COUNT,
  isFriendDuelBot,
  MAX_FRIEND_DUEL_BOTS,
  MIN_FRIEND_DUEL_PLAYERS,
  type FriendDuelBotDifficulty,
  type FriendDuelPlayer,
  type FriendDuelRoom,
} from '../../../services/types';
import { PartyQrCode } from './party-qr-code';

const BOT_DIFFICULTY_STYLES: Record<
  FriendDuelBotDifficulty,
  { badge: string; badgeText: string; activeButton: string; activeText: string }
> = {
  easy: {
    badge: 'border-emerald-400/40 bg-emerald-500/15',
    badgeText: 'text-emerald-200',
    activeButton: 'border-emerald-400/60 bg-emerald-500/20',
    activeText: 'text-emerald-200',
  },
  medium: {
    badge: 'border-amber-400/40 bg-amber-500/15',
    badgeText: 'text-amber-200',
    activeButton: 'border-amber-400/60 bg-amber-500/20',
    activeText: 'text-amber-200',
  },
  hard: {
    badge: 'border-rose-400/45 bg-rose-500/15',
    badgeText: 'text-rose-200',
    activeButton: 'border-rose-400/60 bg-rose-500/20',
    activeText: 'text-rose-200',
  },
};

interface FriendDuelLobbyProps {
  room: FriendDuelRoom;
  players: FriendDuelPlayer[];
  me: FriendDuelPlayer | null;
  isHost: boolean;
  isHostDisconnected: boolean;
  canStartDuel: boolean;
  isBusy: boolean;
  errorMessage: string | null;
  isDesktop: boolean;
  scale: number;
  onStartDuel: () => void;
  onClaimHost: () => void;
  onKickPlayer: (playerId: string) => void;
  onUpdateNickname: (displayName: string) => Promise<boolean>;
  onAddBot: () => void;
  onSetBotDifficulty: (playerId: string, difficulty: FriendDuelBotDifficulty) => Promise<boolean>;
}

export function FriendDuelLobby({
  room,
  players,
  me,
  isHost,
  isHostDisconnected,
  canStartDuel,
  isBusy,
  errorMessage,
  isDesktop,
  scale,
  onStartDuel,
  onClaimHost,
  onKickPlayer,
  onUpdateNickname,
  onAddBot,
  onSetBotDifficulty,
}: FriendDuelLobbyProps) {
  const { t } = useI18n();
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [manualCopyUrl, setManualCopyUrl] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(me?.display_name ?? '');
  const [savingName, setSavingName] = useState(false);
  const [editingBotId, setEditingBotId] = useState<string | null>(null);
  const [savingBotId, setSavingBotId] = useState<string | null>(null);

  const inviteUrl = buildPartyInviteUrl(room.code);
  const hostPlayer = players.find((p) => p.is_host) ?? players[0] ?? null;
  const playersNeeded = Math.max(0, MIN_FRIEND_DUEL_PLAYERS - players.length);
  const botCount = players.filter((p) => isFriendDuelBot(p)).length;
  const canAddBot =
    isHost && !isBusy && players.length < room.max_players && botCount < MAX_FRIEND_DUEL_BOTS;

  const handleSelectBotDifficulty = async (
    playerId: string,
    difficulty: FriendDuelBotDifficulty
  ) => {
    setSavingBotId(playerId);
    await onSetBotDifficulty(playerId, difficulty);
    setSavingBotId(null);
    setEditingBotId(null);
  };

  const handleCopyInvite = async () => {
    const ok = await copyTextToClipboard(inviteUrl);
    if (ok) {
      setManualCopyUrl(null);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } else {
      setCopiedLink(false);
      setManualCopyUrl(inviteUrl);
    }
  };

  const handleCopyCode = async () => {
    const ok = await copyTextToClipboard(room.code);
    if (ok) {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    }
  };

  const handleStartEditName = () => {
    setDraftName(me?.display_name ?? '');
    setEditingName(true);
  };

  const handleSaveName = async () => {
    const trimmed = draftName.trim();
    if (!trimmed) {
      setEditingName(false);
      return;
    }
    setSavingName(true);
    await onUpdateNickname(trimmed);
    setSavingName(false);
    setEditingName(false);
  };

  const qrSize = isDesktop ? scalePx(220, scale, 185, 250) : 200;

  const qrPanel = (
    <View
      style={isDesktop ? { flex: 1, padding: scalePx(24, scale, 18, 30) } : undefined}
      className="items-center justify-between gap-4 rounded-3xl border border-cyan-500/35 bg-[#111827]/95 p-5 shadow-2xl">
      <View className="w-full flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2 rounded-full border border-cyan-400/35 bg-cyan-500/15 px-3 py-1">
          <QrCode size={13} color="#67E8F9" />
          <Text className="text-[11px] font-extrabold uppercase tracking-widest text-cyan-200">
            {t.friendDuel.scanToJoinBadge}
          </Text>
        </View>

        <View className="rounded-full border border-[#1E293B] bg-[#090D16] px-3 py-1">
          <Text
            style={{ fontVariant: ['tabular-nums'] }}
            className="text-xs font-extrabold text-slate-300">
            {t.friendDuel.matchupsRuleBadge(FRIEND_DUEL_MATCHUP_COUNT)}
          </Text>
        </View>
      </View>

      <View className="items-center gap-3 py-1">
        <PartyQrCode value={inviteUrl} size={qrSize} />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.friendDuel.copyInviteA11y}
          onPress={handleCopyInvite}
          className={`flex-row items-center justify-center gap-2 rounded-xl border px-5 py-2.5 active:scale-[0.98] ${
            copiedLink
              ? 'border-emerald-400/50 bg-emerald-500/20'
              : 'border-cyan-400/35 bg-cyan-500/15 hover:bg-cyan-500/25'
          }`}>
          {copiedLink ? (
            <Check size={15} color="#4ADE80" />
          ) : (
            <Link2 size={15} color="#67E8F9" />
          )}
          <Text
            className={`text-xs font-extrabold ${
              copiedLink ? 'text-emerald-200' : 'text-cyan-200'
            }`}>
            {copiedLink ? t.friendDuel.linkCopied : t.friendDuel.copyInviteLink}
          </Text>
        </Pressable>

        <Text className="text-center text-xs leading-5 text-slate-400">
          {t.friendDuel.scanInstructions}
        </Text>
      </View>

      <View className="w-full gap-2.5">
        <View className="flex-row items-center justify-between gap-2 rounded-2xl border border-[#1E293B] bg-[#090D16] px-4 py-3">
          <View>
            <Text className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">
              {t.friendDuel.roomCodeLabel}
            </Text>
            <Text
              selectable
              style={{ fontVariant: ['tabular-nums'] }}
              className="mt-0.5 text-2xl font-black tracking-[0.22em] text-white">
              {room.code}
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.friendDuel.copyCodeA11y}
            onPress={handleCopyCode}
            className={`flex-row items-center gap-1.5 rounded-xl border px-3.5 py-2.5 active:scale-[0.98] ${
              copiedCode
                ? 'border-emerald-400/50 bg-emerald-500/20'
                : 'border-[#1E293B] bg-[#111827] hover:border-slate-500'
            }`}>
            {copiedCode ? (
              <Check size={15} color="#4ADE80" />
            ) : (
              <Copy size={15} color="#CBD5E1" />
            )}
            <Text
              className={`text-xs font-extrabold ${
                copiedCode ? 'text-emerald-200' : 'text-slate-200'
              }`}>
              {copiedCode ? t.friendDuel.linkCopied : t.friendDuel.copyCodeLabel}
            </Text>
          </Pressable>
        </View>

        {manualCopyUrl && (
          <View className="gap-1.5 rounded-2xl border border-cyan-400/35 bg-[#090D16] px-3.5 py-2.5">
            <View className="flex-row items-center justify-between">
              <Text className="text-[11px] font-bold text-cyan-200">
                {t.results.manualCopyHint}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.results.manualCopyDismissA11y}
                onPress={() => setManualCopyUrl(null)}
                className="p-0.5">
                <X size={14} color="#94A3B8" />
              </Pressable>
            </View>
            <TextInput
              value={manualCopyUrl}
              editable={false}
              selectTextOnFocus
              className="rounded-xl border border-[#1E293B] bg-[#111827] px-3 py-2 text-xs font-semibold text-slate-200"
            />
          </View>
        )}
      </View>
    </View>
  );

  const rosterPanel = (
    <View
      style={isDesktop ? { flex: 1.15, padding: scalePx(24, scale, 18, 30) } : undefined}
      className="justify-between gap-4 rounded-3xl border border-[#1E293B] bg-[#111827]/95 p-5 shadow-2xl">
      <View className="gap-3.5">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-2">
            <Users size={18} color="#67E8F9" />
            <Text className="text-lg font-black text-white">{t.friendDuel.lobbyMembersTitle}</Text>
          </View>

          <View className="rounded-full border border-cyan-400/35 bg-cyan-500/15 px-3 py-1">
            <Text
              style={{ fontVariant: ['tabular-nums'] }}
              className="text-xs font-extrabold text-cyan-200">
              {t.friendDuel.playerCountLabel(players.length, room.max_players)}
            </Text>
          </View>
        </View>

        {/* Inline rename bar when player clicks edit on their own row */}
        {editingName && (
          <View className="flex-row items-center gap-2 rounded-2xl border border-cyan-500/45 bg-[#090D16] px-3 py-2">
            <TextInput
              value={draftName}
              onChangeText={setDraftName}
              maxLength={20}
              autoFocus
              placeholder={t.friendDuel.nicknamePlaceholder}
              placeholderTextColor="#64748B"
              onSubmitEditing={handleSaveName}
              className="flex-1 text-sm font-bold text-white"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.friendDuel.saveNameA11y}
              disabled={savingName}
              onPress={handleSaveName}
              className="rounded-lg bg-cyan-500 px-3 py-1.5 hover:bg-cyan-400">
              <Text className="text-xs font-black text-[#042F2E]">{t.friendDuel.saveButton}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.friendDuel.cancelEditA11y}
              onPress={() => setEditingName(false)}
              className="rounded-lg p-1.5 hover:bg-slate-800">
              <X size={16} color="#94A3B8" />
            </Pressable>
          </View>
        )}

        {/* Members List */}
        <View className="gap-2">
          {players.map((player) => {
            const isMe = me?.id === player.id;
            const isBot = isFriendDuelBot(player);
            const botDifficulty = player.bot_difficulty ?? DEFAULT_BOT_DIFFICULTY;
            const diffStyle = BOT_DIFFICULTY_STYLES[botDifficulty];
            const isEditingThisBot = isHost && isBot && editingBotId === player.id;

            return (
              <View key={player.id} className="gap-1.5">
                <View
                  className={`flex-row items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 ${
                    isMe
                      ? 'border-cyan-400/45 bg-cyan-500/10'
                      : 'border-[#1E293B] bg-[#090D16]'
                  }`}>
                  <View className="min-w-0 flex-1 flex-row items-center gap-2">
                    <Text className="shrink text-sm font-extrabold text-white" numberOfLines={1}>
                      {player.display_name}
                    </Text>
                    {player.is_host && (
                      <View className="flex-row items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5">
                        <Crown size={11} color="#FBBF24" />
                        <Text className="text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                          {t.friendDuel.hostBadge}
                        </Text>
                      </View>
                    )}
                    {isMe && (
                      <View className="rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2 py-0.5">
                        <Text className="text-[10px] font-extrabold uppercase tracking-wider text-cyan-200">
                          {t.friendDuel.youBadge}
                        </Text>
                      </View>
                    )}
                    {isBot && (
                      <View
                        className={`flex-row items-center gap-1 rounded-full border px-2 py-0.5 ${diffStyle.badge}`}>
                        <Bot size={11} color="#E2E8F0" />
                        <Text
                          className={`text-[10px] font-extrabold uppercase tracking-wider ${diffStyle.badgeText}`}>
                          {t.friendDuel.botDifficulties[botDifficulty]}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View className="flex-row items-center gap-1.5">
                    {isMe && !editingName && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t.friendDuel.editNameA11y}
                        onPress={handleStartEditName}
                        className="h-8 w-8 items-center justify-center rounded-lg border border-[#1E293B] bg-[#111827] hover:border-cyan-400/40">
                        <Edit3 size={14} color="#94A3B8" />
                      </Pressable>
                    )}

                    {isHost && isBot && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t.friendDuel.editBotDifficultyA11y(player.display_name)}
                        onPress={() =>
                          setEditingBotId((prev) => (prev === player.id ? null : player.id))
                        }
                        className={`h-8 w-8 items-center justify-center rounded-lg border ${
                          isEditingThisBot
                            ? 'border-cyan-400/55 bg-cyan-500/20'
                            : 'border-[#1E293B] bg-[#111827] hover:border-cyan-400/40'
                        }`}>
                        <SlidersHorizontal
                          size={14}
                          color={isEditingThisBot ? '#67E8F9' : '#94A3B8'}
                        />
                      </Pressable>
                    )}

                    {isHost && !player.is_host && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t.friendDuel.kickPlayerA11y(player.display_name)}
                        onPress={() => {
                          if (editingBotId === player.id) setEditingBotId(null);
                          onKickPlayer(player.id);
                        }}
                        className="h-8 w-8 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20">
                        <UserMinus size={14} color="#FB7185" />
                      </Pressable>
                    )}
                  </View>
                </View>

                {isEditingThisBot && (
                  <View className="flex-row items-center gap-2 rounded-2xl border border-cyan-500/40 bg-[#090D16] px-3 py-2">
                    <Text className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                      {t.friendDuel.botDifficultyLabel}
                    </Text>
                    <View className="flex-1 flex-row gap-1.5">
                      {FRIEND_DUEL_BOT_DIFFICULTIES.map((level) => {
                        const selected = level === botDifficulty;
                        const levelStyle = BOT_DIFFICULTY_STYLES[level];
                        return (
                          <Pressable
                            key={level}
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                            disabled={savingBotId === player.id}
                            onPress={() => void handleSelectBotDifficulty(player.id, level)}
                            className={`flex-1 items-center rounded-xl border py-1.5 ${
                              selected
                                ? levelStyle.activeButton
                                : 'border-[#1E293B] bg-[#111827] hover:border-slate-600'
                            }`}>
                            <Text
                              className={`text-xs font-extrabold ${
                                selected ? levelStyle.activeText : 'text-slate-400'
                              }`}>
                              {t.friendDuel.botDifficulties[level]}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                )}
              </View>
            );
          })}

          {/* Open slot hint + Host Add Bot button */}
          {players.length < room.max_players && (
            <View className="flex-row items-center justify-between gap-2 rounded-2xl border border-dashed border-slate-700/80 bg-[#090D16]/60 px-3.5 py-2.5">
              <Text className="min-w-0 flex-1 text-xs font-semibold text-slate-400">
                {playersNeeded > 0
                  ? t.friendDuel.waitingForFirstFriend
                  : t.friendDuel.openSlotsHint(room.max_players - players.length)}
              </Text>

              {isHost && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.friendDuel.addBotCta}
                  disabled={!canAddBot}
                  onPress={onAddBot}
                  className={`shrink-0 flex-row items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 active:scale-[0.98] hover:bg-cyan-500/25 ${
                    !canAddBot ? 'opacity-40' : ''
                  }`}>
                  <Bot size={14} color="#67E8F9" />
                  <Text className="text-xs font-extrabold text-cyan-200">
                    {t.friendDuel.addBotCta}
                  </Text>
                </Pressable>
              )}
            </View>
          )}
        </View>
      </View>

      {/* Error banner */}
      {errorMessage && (
        <View className="rounded-2xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5">
          <Text className="text-center text-xs font-bold text-rose-200">{errorMessage}</Text>
        </View>
      )}

      {/* Action Footer */}
      <View className="gap-2">
        {isHost ? (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.friendDuel.startDuelCta}
              disabled={!canStartDuel || isBusy}
              onPress={onStartDuel}
              className={`w-full flex-row items-center justify-center gap-2.5 rounded-2xl py-4 shadow-lg active:scale-[0.98] ${
                canStartDuel && !isBusy
                  ? 'border-b-4 border-emerald-700 bg-[#22C55E] hover:bg-[#16A34A]'
                  : 'border border-slate-700 bg-slate-800/80 opacity-60'
              }`}>
              {isBusy ? (
                <ActivityIndicator size="small" color="#052E16" />
              ) : (
                <Play
                  size={19}
                  color={canStartDuel ? '#052E16' : '#94A3B8'}
                  fill={canStartDuel ? '#052E16' : '#94A3B8'}
                />
              )}
              <Text
                className={`text-base font-black tracking-wide ${
                  canStartDuel ? 'text-[#052E16]' : 'text-slate-400'
                }`}>
                {isBusy ? t.friendDuel.startingDuelLabel : t.friendDuel.startDuelCta}
              </Text>
            </Pressable>

            <Text className="text-center text-xs text-slate-400">
              {canStartDuel
                ? t.friendDuel.readyToStartHint(players.length, FRIEND_DUEL_MATCHUP_COUNT)
                : t.friendDuel.needTwoPlayersHint(MIN_FRIEND_DUEL_PLAYERS)}
            </Text>
          </>
        ) : isHostDisconnected ? (
          <View className="items-center gap-3 rounded-2xl border border-amber-400/40 bg-amber-500/10 px-4 py-4">
            <Text className="text-center text-sm font-extrabold text-amber-200">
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
        ) : (
          <View className="items-center gap-2 rounded-2xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-4">
            <ActivityIndicator size="small" color="#67E8F9" />
            <Text className="text-center text-sm font-extrabold text-cyan-100">
              {t.friendDuel.waitingForHostStart(hostPlayer?.display_name ?? t.friendDuel.hostBadge)}
            </Text>
            <Text className="text-center text-xs text-slate-400">
              {t.friendDuel.guestReadySubtext(FRIEND_DUEL_MATCHUP_COUNT)}
            </Text>
          </View>
        )}
      </View>
    </View>
  );

  if (isDesktop) {
    return (
      <View style={{ gap: scalePx(20, scale, 14, 28) }} className="flex-row items-stretch">
        {qrPanel}
        {rosterPanel}
      </View>
    );
  }

  return (
    <View className="gap-4">
      {qrPanel}
      {rosterPanel}
    </View>
  );
}
