import type { RealtimeChannel } from '@supabase/supabase-js';

import { supabase } from './supabase';
import type {
  FriendDuelBotDifficulty,
  FriendDuelCardSubmission,
  FriendDuelPlayer,
  FriendDuelRankedPlayer,
  FriendDuelRoom,
  FriendDuelRoomSnapshot,
} from './types';

export type FriendDuelBroadcastEventType =
  | 'lobby_updated'
  | 'duel_started'
  | 'player_progress'
  | 'player_finished'
  | 'duel_finalized'
  | 'player_kicked';

export interface FriendDuelBroadcastPayload {
  type: FriendDuelBroadcastEventType;
  roundNumber?: number;
  clientId?: string;
  targetPlayerId?: string;
  currentCardIndex?: number;
  score?: number;
  correctCount?: number;
  sentAt: number;
}

export interface FriendDuelApiError {
  error: string;
  errorCode?: string;
  status: number;
}

export interface CreateRoomResponse extends FriendDuelRoomSnapshot {
  player: FriendDuelPlayer | null;
  hostSecret: string;
}

export interface JoinRoomResponse extends FriendDuelRoomSnapshot {
  player: FriendDuelPlayer | null;
}

export interface FinishRoomResponse extends FriendDuelRoomSnapshot {
  player: FriendDuelPlayer | null;
  allFinished: boolean;
}

async function parseApiResponse<T>(response: Response): Promise<T> {
  const payload = (await response.json().catch(() => null)) as
    | (T & { error?: string; errorCode?: string })
    | null;

  if (!response.ok || !payload) {
    const err: FriendDuelApiError = {
      error: payload?.error || `Request failed (HTTP ${response.status}).`,
      errorCode: payload?.errorCode,
      status: response.status,
    };
    throw err;
  }

  return payload;
}

export function isFriendDuelApiError(value: unknown): value is FriendDuelApiError {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    typeof (value as FriendDuelApiError).error === 'string' &&
    typeof (value as FriendDuelApiError).status === 'number'
  );
}

export function buildPartyInviteUrl(code: string): string {
  const cleanCode = code.trim().toUpperCase();
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/friend-duel?code=${encodeURIComponent(cleanCode)}`;
  }
  return `https://chartduelgame.com/friend-duel?code=${encodeURIComponent(cleanCode)}`;
}

/**
 * Ranks all active party members by:
 * 1. Finished before still-playing (while match is wrapping up)
 * 2. Highest score
 * 3. Highest correct_count
 * 4. Fastest avg_answer_ms
 * Uses standard competition ranking (1, 1, 3) when players have identical score & tie-breakers.
 */
export function rankFriendDuelPlayers(
  players: readonly FriendDuelPlayer[]
): FriendDuelRankedPlayer[] {
  const active = players.filter((p) => p.status !== 'left');

  const sorted = [...active].sort((a, b) => {
    const aDone = a.status === 'finished' ? 1 : 0;
    const bDone = b.status === 'finished' ? 1 : 0;
    if (aDone !== bDone) return bDone - aDone;

    if (b.score !== a.score) return b.score - a.score;
    if (b.correct_count !== a.correct_count) return b.correct_count - a.correct_count;

    const aSpeed = typeof a.avg_answer_ms === 'number' ? a.avg_answer_ms : Number.MAX_SAFE_INTEGER;
    const bSpeed = typeof b.avg_answer_ms === 'number' ? b.avg_answer_ms : Number.MAX_SAFE_INTEGER;
    if (aSpeed !== bSpeed) return aSpeed - bSpeed;

    return a.joined_at.localeCompare(b.joined_at);
  });

  const ranked: FriendDuelRankedPlayer[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const current = sorted[i];
    const prev = i > 0 ? ranked[i - 1] : null;
    const sameAsPrev =
      prev !== null &&
      prev.status === current.status &&
      prev.score === current.score &&
      prev.correct_count === current.correct_count &&
      prev.avg_answer_ms === current.avg_answer_ms;

    const rank = sameAsPrev && prev ? prev.rank : i + 1;
    ranked.push({
      ...current,
      rank,
      isWinner: false,
      isTied: false,
    });
  }

  // Mark ties and winners (rank 1 among finished players, or top score when finished)
  const rankCounts = new Map<number, number>();
  for (const item of ranked) {
    rankCounts.set(item.rank, (rankCounts.get(item.rank) ?? 0) + 1);
  }

  const hasFinishedPlayers = ranked.some((p) => p.status === 'finished');

  return ranked.map((item) => ({
    ...item,
    isTied: (rankCounts.get(item.rank) ?? 0) > 1,
    isWinner: hasFinishedPlayers && item.status === 'finished' && item.rank === 1,
  }));
}

export async function createFriendDuelRoom(params: {
  clientId: string;
  displayName: string;
}): Promise<CreateRoomResponse> {
  const response = await fetch('/api/friend-duel/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseApiResponse<CreateRoomResponse>(response);
}

export async function joinFriendDuelRoom(params: {
  code: string;
  clientId: string;
  displayName: string;
}): Promise<JoinRoomResponse> {
  const response = await fetch('/api/friend-duel/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseApiResponse<JoinRoomResponse>(response);
}

export async function fetchFriendDuelRoom(
  code: string,
  options?: { lite?: boolean; clientId?: string }
): Promise<FriendDuelRoomSnapshot> {
  const liteParam = options?.lite ? '&lite=1' : '';
  const clientParam = options?.clientId ? `&clientId=${encodeURIComponent(options.clientId)}` : '';
  const response = await fetch(
    `/api/friend-duel/room?code=${encodeURIComponent(code)}${liteParam}${clientParam}`
  );
  return parseApiResponse<FriendDuelRoomSnapshot>(response);
}

export async function startFriendDuelRoom(params: {
  code: string;
  hostSecret?: string | null;
  clientId?: string;
}): Promise<FriendDuelRoomSnapshot> {
  const response = await fetch('/api/friend-duel/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseApiResponse<FriendDuelRoomSnapshot>(response);
}

export async function submitFriendDuelFinish(params: {
  code: string;
  clientId: string;
  roundNumber: number;
  submissions: FriendDuelCardSubmission[];
}): Promise<FinishRoomResponse> {
  const response = await fetch('/api/friend-duel/finish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseApiResponse<FinishRoomResponse>(response);
}

export async function sendFriendDuelProgress(params: {
  code: string;
  clientId: string;
  currentCardIndex: number;
  score: number;
  correctCount: number;
}): Promise<void> {
  try {
    await fetch('/api/friend-duel/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'progress', ...params }),
    });
  } catch {
    // Non-blocking progress sync
  }
}

export async function sendFriendDuelHeartbeat(params: {
  code: string;
  clientId: string;
  hostSecret?: string | null;
}): Promise<void> {
  try {
    await fetch('/api/friend-duel/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'heartbeat', ...params }),
    });
  } catch {
    // Non-blocking heartbeat
  }
}

export async function claimFriendDuelHost(params: {
  code: string;
  clientId: string;
}): Promise<FriendDuelRoomSnapshot> {
  const response = await fetch('/api/friend-duel/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'claim_host', ...params }),
  });
  return parseApiResponse<FriendDuelRoomSnapshot>(response);
}

export async function leaveFriendDuelRoom(params: {
  code: string;
  clientId: string;
}): Promise<FriendDuelRoomSnapshot | null> {
  try {
    const response = await fetch('/api/friend-duel/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'leave', ...params }),
    });
    if (!response.ok) return null;
    const data = (await response.json().catch(() => null)) as Partial<FriendDuelRoomSnapshot> | null;
    return data?.room && Array.isArray(data.players) ? (data as FriendDuelRoomSnapshot) : null;
  } catch {
    return null;
  }
}

export async function kickFriendDuelPlayer(params: {
  code: string;
  hostSecret?: string | null;
  clientId?: string;
  targetPlayerId: string;
}): Promise<FriendDuelRoomSnapshot> {
  const response = await fetch('/api/friend-duel/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'kick', ...params }),
  });
  return parseApiResponse<FriendDuelRoomSnapshot>(response);
}

export async function addFriendDuelBot(params: {
  code: string;
  hostSecret?: string | null;
  clientId?: string;
  difficulty?: FriendDuelBotDifficulty;
}): Promise<FriendDuelRoomSnapshot> {
  const response = await fetch('/api/friend-duel/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'add_bot', ...params }),
  });
  return parseApiResponse<FriendDuelRoomSnapshot>(response);
}

export async function setFriendDuelBotDifficulty(params: {
  code: string;
  hostSecret?: string | null;
  clientId?: string;
  targetPlayerId: string;
  difficulty: FriendDuelBotDifficulty;
}): Promise<FriendDuelRoomSnapshot> {
  const response = await fetch('/api/friend-duel/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'set_bot_difficulty', ...params }),
  });
  return parseApiResponse<FriendDuelRoomSnapshot>(response);
}

export async function finalizeFriendDuelRoom(params: {
  code: string;
  hostSecret?: string | null;
  clientId?: string;
}): Promise<FriendDuelRoomSnapshot> {
  const response = await fetch('/api/friend-duel/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'finalize', ...params }),
  });
  return parseApiResponse<FriendDuelRoomSnapshot>(response);
}

export async function returnFriendDuelToLobby(params: {
  code: string;
  hostSecret?: string | null;
  clientId?: string;
}): Promise<FriendDuelRoomSnapshot> {
  const response = await fetch('/api/friend-duel/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'return_to_lobby', ...params }),
  });
  return parseApiResponse<FriendDuelRoomSnapshot>(response);
}

export async function startNewFriendDuelGame(params: {
  code: string;
  hostSecret?: string | null;
  clientId?: string;
}): Promise<FriendDuelRoomSnapshot> {
  const response = await fetch('/api/friend-duel/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'new_game', ...params }),
  });
  return parseApiResponse<FriendDuelRoomSnapshot>(response);
}

export interface FriendDuelChannelHandle {
  broadcast: (payload: Omit<FriendDuelBroadcastPayload, 'sentAt'>) => void;
  unsubscribe: () => void;
}

export function subscribeToFriendDuelChannel(
  code: string,
  onEvent: (payload: FriendDuelBroadcastPayload) => void,
  onSubscribed?: () => void
): FriendDuelChannelHandle | null {
  if (!supabase) return null;

  const topic = `friend_duel:${code.trim().toUpperCase()}`;
  const channel: RealtimeChannel = supabase.channel(topic, {
    config: {
      broadcast: {
        self: false,
      },
    },
  });

  let isSubscribed = false;
  const queuedPayloads: FriendDuelBroadcastPayload[] = [];

  const sendNow = (fullPayload: FriendDuelBroadcastPayload) => {
    void channel.send({
      type: 'broadcast',
      event: 'party_event',
      payload: fullPayload,
    });
  };

  channel
    .on('broadcast', { event: 'party_event' }, ({ payload }) => {
      if (payload && typeof payload === 'object' && typeof (payload as { type?: unknown }).type === 'string') {
        onEvent(payload as FriendDuelBroadcastPayload);
      }
    })
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        isSubscribed = true;
        while (queuedPayloads.length > 0) {
          const next = queuedPayloads.shift();
          if (next) sendNow(next);
        }
        onSubscribed?.();
      }
    });

  return {
    broadcast: (partial) => {
      const fullPayload: FriendDuelBroadcastPayload = {
        ...partial,
        sentAt: Date.now(),
      };
      if (isSubscribed) {
        sendNow(fullPayload);
      } else {
        queuedPayloads.push(fullPayload);
      }
    },
    unsubscribe: () => {
      queuedPayloads.length = 0;
      if (supabase) {
        void supabase.removeChannel(channel);
      }
    },
  };
}

export type { FriendDuelRoom };
