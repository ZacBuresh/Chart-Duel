import crypto from 'node:crypto';

import {
  buildFriendDuelDeckFromSupabase,
  fetchSanitizedRoomSnapshot,
  getAdminSupabase,
  normalizeRoomCode,
  pickAvatarColor,
  sanitizeClientId,
} from '../../../../services/friendDuelServer';
import { captureServerException, logServerEvent } from '../../../../services/serverMonitoring';
import { MAX_SCORE } from '../../../../services/scoring';
import {
  DEFAULT_BOT_DIFFICULTY,
  FRIEND_DUEL_HOST_DISCONNECT_MS,
  MAX_FRIEND_DUEL_BOTS,
  MIN_FRIEND_DUEL_PLAYERS,
  type FriendDuelBotDifficulty,
} from '../../../../services/types';

type ActionType =
  | 'progress'
  | 'heartbeat'
  | 'claim_host'
  | 'leave'
  | 'kick'
  | 'finalize'
  | 'new_game'
  | 'return_to_lobby'
  | 'add_bot'
  | 'set_bot_difficulty';

const BOT_DISPLAY_NAMES = [
  'Bot Riley',
  'Bot Jordan',
  'Bot Casey',
  'Bot Taylor',
  'Bot Morgan',
  'Bot Quinn',
  'Bot Avery',
] as const;

function parseBotDifficulty(value: unknown): FriendDuelBotDifficulty | null {
  if (value === 'easy' || value === 'medium' || value === 'hard') {
    return value;
  }
  return null;
}

export async function POST(request: Request): Promise<Response> {
  const startedAt = Date.now();
  try {
    const supabase = getAdminSupabase();
    if (!supabase) {
      return Response.json(
        { error: 'Friend Duel server storage is not configured.', errorCode: 'server_unconfigured' },
        { status: 503 }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      action?: unknown;
      code?: unknown;
      clientId?: unknown;
      hostSecret?: unknown;
      targetPlayerId?: unknown;
      difficulty?: unknown;
      currentCardIndex?: unknown;
      score?: unknown;
      correctCount?: unknown;
    } | null;

    const action = typeof body?.action === 'string' ? (body.action as ActionType) : null;
    const code = normalizeRoomCode(body?.code);

    if (!action || !code) {
      return Response.json(
        { error: 'Invalid room action.', errorCode: 'invalid_request' },
        { status: 400 }
      );
    }

    const { data: roomRow, error: roomError } = await supabase
      .from('friend_duel_rooms')
      .select(
        'id, code, status, max_players, host_client_id, host_secret, host_last_seen_at, round_number, used_track_ids, expires_at'
      )
      .eq('code', code)
      .maybeSingle();

    if (roomError) throw new Error(roomError.message);
    if (!roomRow) {
      return Response.json(
        { error: 'Party room not found.', errorCode: 'room_not_found' },
        { status: 404 }
      );
    }

    const hostSecret = typeof body?.hostSecret === 'string' ? body.hostSecret.trim() : '';
    const requestClientId = sanitizeClientId(body?.clientId);
    const isAuthorizedHost = Boolean(
      (hostSecret && hostSecret === roomRow.host_secret) ||
        (requestClientId && requestClientId === roomRow.host_client_id)
    );

    if (action === 'heartbeat') {
      if (isAuthorizedHost) {
        await supabase
          .from('friend_duel_rooms')
          .update({ host_last_seen_at: new Date().toISOString() })
          .eq('id', roomRow.id);
      }
      return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (action === 'claim_host') {
      if (!requestClientId) {
        return Response.json({ error: 'Invalid player ID.', errorCode: 'invalid_request' }, { status: 400 });
      }

      if (Date.parse(roomRow.expires_at) < Date.now()) {
        return Response.json(
          { error: 'This party room has expired.', errorCode: 'room_expired' },
          { status: 410 }
        );
      }

      const { data: claimant, error: claimantErr } = await supabase
        .from('friend_duel_players')
        .select('id, client_id, is_host, status, bot_difficulty')
        .eq('room_id', roomRow.id)
        .eq('client_id', requestClientId)
        .maybeSingle();

      if (claimantErr) throw new Error(claimantErr.message);
      if (!claimant || claimant.status === 'left' || claimant.bot_difficulty !== null) {
        return Response.json(
          { error: 'Only an active human player in the party can claim host.', errorCode: 'forbidden' },
          { status: 403 }
        );
      }

      if (claimant.is_host) {
        await supabase
          .from('friend_duel_rooms')
          .update({ host_last_seen_at: new Date().toISOString() })
          .eq('id', roomRow.id);
        const snapshot = await fetchSanitizedRoomSnapshot(supabase, roomRow.id);
        return Response.json(snapshot, { headers: { 'Cache-Control': 'no-store' } });
      }

      const { count: activeHostCount } = await supabase
        .from('friend_duel_players')
        .select('id', { count: 'exact', head: true })
        .eq('room_id', roomRow.id)
        .neq('status', 'left')
        .eq('is_host', true);

      const lastSeenMs = roomRow.host_last_seen_at ? Date.parse(roomRow.host_last_seen_at) : 0;
      const hostIsStale =
        !Number.isFinite(lastSeenMs) || Date.now() - lastSeenMs >= FRIEND_DUEL_HOST_DISCONNECT_MS;

      if ((activeHostCount ?? 0) > 0 && !hostIsStale) {
        return Response.json(
          { error: 'The current host is still connected.', errorCode: 'host_still_active' },
          { status: 409 }
        );
      }

      const nowIso = new Date().toISOString();
      await supabase
        .from('friend_duel_players')
        .update({ is_host: false })
        .eq('room_id', roomRow.id)
        .eq('is_host', true);

      await supabase
        .from('friend_duel_players')
        .update({ is_host: true })
        .eq('id', claimant.id);

      await supabase
        .from('friend_duel_rooms')
        .update({
          host_client_id: claimant.client_id,
          host_secret: crypto.randomBytes(16).toString('hex'),
          host_last_seen_at: nowIso,
        })
        .eq('id', roomRow.id);

      const snapshot = await fetchSanitizedRoomSnapshot(supabase, roomRow.id);
      logServerEvent('info', 'friend_duel.host_claimed', {
        room_code: code,
        duration_ms: Date.now() - startedAt,
      });
      return Response.json(snapshot, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (action === 'progress') {
      const clientId = sanitizeClientId(body?.clientId);
      if (!clientId) {
        return Response.json({ error: 'Invalid player ID.' }, { status: 400 });
      }
      const cardIndex =
        typeof body?.currentCardIndex === 'number' && Number.isInteger(body.currentCardIndex)
          ? Math.max(0, Math.min(25, body.currentCardIndex))
          : 0;
      const liveScore =
        typeof body?.score === 'number' && Number.isFinite(body.score)
          ? Math.max(0, Math.min(MAX_SCORE, Math.round(body.score)))
          : 0;
      const correctCount =
        typeof body?.correctCount === 'number' && Number.isInteger(body.correctCount)
          ? Math.max(0, Math.min(25, body.correctCount))
          : 0;

      if (roomRow.status === 'playing') {
        await supabase
          .from('friend_duel_players')
          .update({
            current_card_index: cardIndex,
            score: liveScore,
            correct_count: correctCount,
          })
          .eq('room_id', roomRow.id)
          .eq('client_id', clientId)
          .eq('status', 'playing');
      }

      if (clientId === roomRow.host_client_id) {
        await supabase
          .from('friend_duel_rooms')
          .update({ host_last_seen_at: new Date().toISOString() })
          .eq('id', roomRow.id);
      }

      return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (action === 'leave') {
      const clientId = sanitizeClientId(body?.clientId);
      if (!clientId) {
        return Response.json({ error: 'Invalid player ID.' }, { status: 400 });
      }

      const wasHost = roomRow.host_client_id === clientId;

      await supabase
        .from('friend_duel_players')
        .update({ status: 'left', is_host: false })
        .eq('room_id', roomRow.id)
        .eq('client_id', clientId);

      // Migrate host role to the earliest remaining active human player when the host leaves
      if (wasHost) {
        const { data: nextHosts } = await supabase
          .from('friend_duel_players')
          .select('id, client_id')
          .eq('room_id', roomRow.id)
          .neq('status', 'left')
          .is('bot_difficulty', null)
          .order('joined_at', { ascending: true })
          .limit(1);

        const nextHost = nextHosts?.[0] ?? null;
        if (nextHost) {
          await supabase
            .from('friend_duel_players')
            .update({ is_host: true })
            .eq('id', nextHost.id);

          await supabase
            .from('friend_duel_rooms')
            .update({
              host_client_id: nextHost.client_id,
              host_secret: crypto.randomBytes(16).toString('hex'),
              host_last_seen_at: new Date().toISOString(),
            })
            .eq('id', roomRow.id);
        }
      }

      // If everyone remaining during 'playing' is already finished, auto-finalize the room
      if (roomRow.status === 'playing') {
        const { data: remaining } = await supabase
          .from('friend_duel_players')
          .select('id, status')
          .eq('room_id', roomRow.id)
          .neq('status', 'left');

        if (remaining && remaining.length > 0 && remaining.every((p) => p.status === 'finished')) {
          await supabase
            .from('friend_duel_rooms')
            .update({ status: 'finished', finished_at: new Date().toISOString() })
            .eq('id', roomRow.id);
        }
      }

      const snapshot = await fetchSanitizedRoomSnapshot(supabase, roomRow.id);
      return Response.json(snapshot ?? { ok: true }, {
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    if (action === 'kick') {
      if (!isAuthorizedHost) {
        return Response.json(
          { error: 'Only the host can remove players.', errorCode: 'forbidden' },
          { status: 403 }
        );
      }

      const targetPlayerId =
        typeof body?.targetPlayerId === 'string' ? body.targetPlayerId.trim() : '';
      if (!targetPlayerId) {
        return Response.json({ error: 'Missing target player ID.' }, { status: 400 });
      }

      await supabase
        .from('friend_duel_players')
        .update({ status: 'left' })
        .eq('room_id', roomRow.id)
        .eq('id', targetPlayerId)
        .eq('is_host', false);

      const snapshot = await fetchSanitizedRoomSnapshot(supabase, roomRow.id);
      return Response.json(snapshot, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (action === 'add_bot') {
      if (!isAuthorizedHost) {
        return Response.json(
          { error: 'Only the host can add bots.', errorCode: 'forbidden' },
          { status: 403 }
        );
      }

      if (roomRow.status !== 'waiting') {
        return Response.json(
          { error: 'Bots can only be added while the lobby is waiting.', errorCode: 'already_started' },
          { status: 409 }
        );
      }

      const { data: activePlayers, error: playersErr } = await supabase
        .from('friend_duel_players')
        .select('id, client_id, display_name, bot_difficulty')
        .eq('room_id', roomRow.id)
        .neq('status', 'left');

      if (playersErr) throw new Error(playersErr.message);

      const activeList = activePlayers ?? [];
      if (activeList.length >= roomRow.max_players) {
        return Response.json(
          { error: 'This party lobby is full.', errorCode: 'room_full' },
          { status: 409 }
        );
      }

      const currentBotCount = activeList.filter(
        (p) => p.bot_difficulty !== null || p.client_id.startsWith('bot_') || p.client_id.startsWith('dev_bot_')
      ).length;

      if (currentBotCount >= MAX_FRIEND_DUEL_BOTS) {
        return Response.json(
          { error: `You can add at most ${MAX_FRIEND_DUEL_BOTS} bots per party.`, errorCode: 'bot_limit_reached' },
          { status: 409 }
        );
      }

      const existingNames = new Set(activeList.map((p) => p.display_name));
      const botName =
        BOT_DISPLAY_NAMES.find((name) => !existingNames.has(name)) ?? `Bot ${currentBotCount + 1}`;
      const botClientId = `bot_${crypto.randomBytes(6).toString('hex')}`;
      const difficulty = parseBotDifficulty(body?.difficulty) ?? DEFAULT_BOT_DIFFICULTY;
      const avatarColor = pickAvatarColor(`${botClientId}:${botName}`);

      const { error: insertBotErr } = await supabase.from('friend_duel_players').insert({
        room_id: roomRow.id,
        client_id: botClientId,
        display_name: botName,
        avatar_color: avatarColor,
        is_host: false,
        bot_difficulty: difficulty,
        status: 'joined',
      });

      if (insertBotErr) throw new Error(insertBotErr.message);

      const snapshot = await fetchSanitizedRoomSnapshot(supabase, roomRow.id);
      logServerEvent('info', 'friend_duel.bot_added', {
        room_code: code,
        bot_count: currentBotCount + 1,
        difficulty,
        duration_ms: Date.now() - startedAt,
      });

      return Response.json(snapshot, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (action === 'set_bot_difficulty') {
      if (!isAuthorizedHost) {
        return Response.json(
          { error: 'Only the host can adjust bot difficulty.', errorCode: 'forbidden' },
          { status: 403 }
        );
      }

      const targetPlayerId =
        typeof body?.targetPlayerId === 'string' ? body.targetPlayerId.trim() : '';
      const difficulty = parseBotDifficulty(body?.difficulty);

      if (!targetPlayerId || !difficulty) {
        return Response.json(
          { error: 'Invalid bot player or difficulty.', errorCode: 'invalid_request' },
          { status: 400 }
        );
      }

      const { error: updateErr } = await supabase
        .from('friend_duel_players')
        .update({ bot_difficulty: difficulty })
        .eq('room_id', roomRow.id)
        .eq('id', targetPlayerId)
        .eq('is_host', false);

      if (updateErr) throw new Error(updateErr.message);

      const snapshot = await fetchSanitizedRoomSnapshot(supabase, roomRow.id);
      return Response.json(snapshot, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (action === 'finalize') {
      if (!isAuthorizedHost) {
        return Response.json(
          { error: 'Only the host can finalize standings.', errorCode: 'forbidden' },
          { status: 403 }
        );
      }

      const nowIso = new Date().toISOString();
      await supabase
        .from('friend_duel_players')
        .update({ status: 'finished', finished_at: nowIso })
        .eq('room_id', roomRow.id)
        .eq('status', 'playing');

      await supabase
        .from('friend_duel_rooms')
        .update({ status: 'finished', finished_at: nowIso, host_last_seen_at: nowIso })
        .eq('id', roomRow.id);

      const snapshot = await fetchSanitizedRoomSnapshot(supabase, roomRow.id);
      logServerEvent('info', 'friend_duel.finalized_by_host', {
        room_code: code,
        round_number: roomRow.round_number,
        duration_ms: Date.now() - startedAt,
      });

      return Response.json(snapshot, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (action === 'return_to_lobby') {
      if (!isAuthorizedHost) {
        return Response.json(
          { error: 'Only the host can return the party to the lobby.', errorCode: 'forbidden' },
          { status: 403 }
        );
      }

      if (Date.parse(roomRow.expires_at) < Date.now()) {
        return Response.json(
          { error: 'This party room has expired.', errorCode: 'room_expired' },
          { status: 410 }
        );
      }

      if (roomRow.status === 'playing') {
        return Response.json(
          {
            error: 'Wait for everyone to finish or end the round first.',
            errorCode: 'players_still_playing',
          },
          { status: 409 }
        );
      }

      const nextRound = (roomRow.round_number ?? 1) + 1;

      const { error: updateRoomError } = await supabase
        .from('friend_duel_rooms')
        .update({
          status: 'waiting',
          round_number: nextRound,
          matchups: null,
          started_at: null,
          finished_at: null,
          host_last_seen_at: new Date().toISOString(),
        })
        .eq('id', roomRow.id);

      if (updateRoomError) throw new Error(updateRoomError.message);

      const { error: resetPlayersError } = await supabase
        .from('friend_duel_players')
        .update({
          status: 'joined',
          current_card_index: 0,
          score: 0,
          correct_count: 0,
          avg_answer_ms: null,
          finished_at: null,
        })
        .eq('room_id', roomRow.id)
        .neq('status', 'left');

      if (resetPlayersError) throw new Error(resetPlayersError.message);

      const snapshot = await fetchSanitizedRoomSnapshot(supabase, roomRow.id);
      return Response.json(snapshot, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (action === 'new_game') {
      if (!isAuthorizedHost) {
        return Response.json(
          { error: 'Only the host can start a new game.', errorCode: 'forbidden' },
          { status: 403 }
        );
      }

      if (Date.parse(roomRow.expires_at) < Date.now()) {
        return Response.json(
          { error: 'This party room has expired.', errorCode: 'room_expired' },
          { status: 410 }
        );
      }

      if (roomRow.status === 'playing') {
        return Response.json(
          {
            error: 'Wait for everyone to finish or end the round first.',
            errorCode: 'players_still_playing',
          },
          { status: 409 }
        );
      }

      const { count: activeCount, error: countError } = await supabase
        .from('friend_duel_players')
        .select('id', { count: 'exact', head: true })
        .eq('room_id', roomRow.id)
        .neq('status', 'left');

      if (countError) throw new Error(countError.message);

      if ((activeCount ?? 0) < MIN_FRIEND_DUEL_PLAYERS) {
        return Response.json(
          {
            error: `At least ${MIN_FRIEND_DUEL_PLAYERS} players are needed to play a new game.`,
            errorCode: 'not_enough_players',
          },
          { status: 409 }
        );
      }

      // Pull 26 brand-new songs (25 matchups) excluding previously played tracks in this party
      const prevUsedIds = Array.isArray(roomRow.used_track_ids)
        ? (roomRow.used_track_ids as string[])
        : [];
      const nextRound = (roomRow.round_number ?? 1) + 1;
      const deck = await buildFriendDuelDeckFromSupabase(
        supabase,
        prevUsedIds,
        `${roomRow.code}:r${nextRound}`
      );
      const nextUsedTrackIds = deck.resetUsedTrackIds
        ? deck.selectedTrackIds
        : Array.from(new Set([...prevUsedIds, ...deck.selectedTrackIds]));
      const nowIso = new Date().toISOString();

      const { error: updateRoomError } = await supabase
        .from('friend_duel_rooms')
        .update({
          status: 'playing',
          round_number: nextRound,
          matchups: deck.matchups,
          used_track_ids: nextUsedTrackIds,
          started_at: nowIso,
          finished_at: null,
          host_last_seen_at: nowIso,
        })
        .eq('id', roomRow.id);

      if (updateRoomError) throw new Error(updateRoomError.message);

      const { error: resetPlayersError } = await supabase
        .from('friend_duel_players')
        .update({
          status: 'playing',
          current_card_index: 0,
          score: 0,
          correct_count: 0,
          avg_answer_ms: null,
          finished_at: null,
        })
        .eq('room_id', roomRow.id)
        .neq('status', 'left');

      if (resetPlayersError) throw new Error(resetPlayersError.message);

      const snapshot = await fetchSanitizedRoomSnapshot(supabase, roomRow.id);
      if (!snapshot) throw new Error('New game room could not be reloaded.');

      logServerEvent('info', 'friend_duel.new_game_started', {
        room_code: code,
        round_number: nextRound,
        player_count: snapshot.players.length,
        matchup_count: deck.matchups.length,
        pool_size: deck.poolSize,
        source: deck.source,
        reset_used_ids: deck.resetUsedTrackIds,
        duration_ms: Date.now() - startedAt,
      });

      return Response.json(snapshot, { headers: { 'Cache-Control': 'no-store' } });
    }

    return Response.json(
      { error: 'Unknown action.', errorCode: 'invalid_action' },
      { status: 400 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Friend Duel action failed.';
    await captureServerException(error, {
      request,
      route: '/api/friend-duel/action',
      extra: { duration_ms: Date.now() - startedAt },
    });
    return Response.json({ error: message }, { status: 500 });
  }
}
