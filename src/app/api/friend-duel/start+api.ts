import {
  buildFriendDuelDeckFromSupabase,
  fetchSanitizedRoomSnapshot,
  getAdminSupabase,
  normalizeRoomCode,
  sanitizeClientId,
} from '../../../../services/friendDuelServer';
import { captureServerException, logServerEvent } from '../../../../services/serverMonitoring';
import { MIN_FRIEND_DUEL_PLAYERS } from '../../../../services/types';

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
      code?: unknown;
      hostSecret?: unknown;
      clientId?: unknown;
    } | null;

    const code = normalizeRoomCode(body?.code);
    const hostSecret = typeof body?.hostSecret === 'string' ? body.hostSecret.trim() : '';
    const clientId = sanitizeClientId(body?.clientId);

    if (!code || (!hostSecret && !clientId)) {
      return Response.json(
        { error: 'Missing room code or host authorization.', errorCode: 'unauthorized' },
        { status: 400 }
      );
    }

    const { data: roomRow, error: roomError } = await supabase
      .from('friend_duel_rooms')
      .select('id, code, status, host_client_id, host_secret, round_number, used_track_ids, expires_at')
      .eq('code', code)
      .maybeSingle();

    if (roomError) throw new Error(roomError.message);
    if (!roomRow) {
      return Response.json(
        { error: 'Party room not found.', errorCode: 'room_not_found' },
        { status: 404 }
      );
    }

    const isAuthorizedHost = Boolean(
      (hostSecret && hostSecret === roomRow.host_secret) ||
        (clientId && clientId === roomRow.host_client_id)
    );
    if (!isAuthorizedHost) {
      return Response.json(
        { error: 'Only the party host can start the duel.', errorCode: 'forbidden' },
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
      const existingSnapshot = await fetchSanitizedRoomSnapshot(supabase, roomRow.id);
      return Response.json(existingSnapshot, { headers: { 'Cache-Control': 'no-store' } });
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
          error: `At least ${MIN_FRIEND_DUEL_PLAYERS} players are needed to start a Friend Duel.`,
          errorCode: 'not_enough_players',
        },
        { status: 409 }
      );
    }

    const prevUsedIds = Array.isArray(roomRow.used_track_ids) ? (roomRow.used_track_ids as string[]) : [];
    const deck = await buildFriendDuelDeckFromSupabase(
      supabase,
      prevUsedIds,
      `${roomRow.code}:r${roomRow.round_number}`
    );
    const nextUsedTrackIds = deck.resetUsedTrackIds
      ? deck.selectedTrackIds
      : Array.from(new Set([...prevUsedIds, ...deck.selectedTrackIds]));

    const nowIso = new Date().toISOString();

    const { error: updateRoomError } = await supabase
      .from('friend_duel_rooms')
      .update({
        status: 'playing',
        matchups: deck.matchups,
        used_track_ids: nextUsedTrackIds,
        started_at: nowIso,
        finished_at: null,
        host_last_seen_at: nowIso,
      })
      .eq('id', roomRow.id);

    if (updateRoomError) throw new Error(updateRoomError.message);

    const { error: updatePlayersError } = await supabase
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

    if (updatePlayersError) throw new Error(updatePlayersError.message);

    const snapshot = await fetchSanitizedRoomSnapshot(supabase, roomRow.id);
    if (!snapshot) throw new Error('Started room could not be reloaded.');

    logServerEvent('info', 'friend_duel.started', {
      room_code: code,
      round_number: roomRow.round_number,
      player_count: snapshot.players.length,
      matchup_count: deck.matchups.length,
      pool_size: deck.poolSize,
      source: deck.source,
      duration_ms: Date.now() - startedAt,
    });

    return Response.json(snapshot, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to start Friend Duel.';
    await captureServerException(error, {
      request,
      route: '/api/friend-duel/start',
      extra: { duration_ms: Date.now() - startedAt },
    });
    return Response.json({ error: message }, { status: 500 });
  }
}
