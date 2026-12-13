import {
  fetchSanitizedRoomSnapshot,
  getAdminSupabase,
  normalizeRoomCode,
  sanitizeClientId,
  verifyFriendDuelSubmission,
} from '../../../../services/friendDuelServer';
import { captureServerException, logServerEvent } from '../../../../services/serverMonitoring';
import type { FriendDuelCardSubmission, Matchup } from '../../../../services/types';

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
      clientId?: unknown;
      roundNumber?: unknown;
      submissions?: unknown;
    } | null;

    const code = normalizeRoomCode(body?.code);
    const clientId = sanitizeClientId(body?.clientId);
    const submissions = Array.isArray(body?.submissions)
      ? (body.submissions as FriendDuelCardSubmission[])
      : [];

    if (!code || !clientId) {
      return Response.json(
        { error: 'Missing room code or player ID.', errorCode: 'invalid_request' },
        { status: 400 }
      );
    }

    const { data: roomRow, error: roomError } = await supabase
      .from('friend_duel_rooms')
      .select('id, code, status, host_client_id, round_number, matchups')
      .eq('code', code)
      .maybeSingle();

    if (roomError) throw new Error(roomError.message);
    if (!roomRow || !Array.isArray(roomRow.matchups) || roomRow.matchups.length === 0) {
      return Response.json(
        { error: 'Active duel not found.', errorCode: 'room_not_found' },
        { status: 404 }
      );
    }

    if (
      typeof body?.roundNumber === 'number' &&
      Number.isInteger(body.roundNumber) &&
      body.roundNumber !== roomRow.round_number
    ) {
      const snapshot = await fetchSanitizedRoomSnapshot(supabase, roomRow.id);
      return Response.json(
        {
          error: 'A newer game has already started.',
          errorCode: 'stale_round',
          ...(snapshot ?? {}),
        },
        { status: 409, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const { data: playerRow, error: playerLookupError } = await supabase
      .from('friend_duel_players')
      .select('id, status')
      .eq('room_id', roomRow.id)
      .eq('client_id', clientId)
      .maybeSingle();

    if (playerLookupError) throw new Error(playerLookupError.message);
    if (!playerRow || playerRow.status === 'left') {
      return Response.json(
        { error: 'You are not an active player in this room.', errorCode: 'not_in_room' },
        { status: 403 }
      );
    }

    const matchups = roomRow.matchups as Matchup[];

    // Only write score once per round so re-submissions are idempotent
    if (playerRow.status !== 'finished') {
      const verified = verifyFriendDuelSubmission(matchups, submissions);

      const { error: updatePlayerError } = await supabase
        .from('friend_duel_players')
        .update({
          status: 'finished',
          current_card_index: matchups.length,
          score: verified.score,
          correct_count: verified.correctCount,
          avg_answer_ms: verified.avgAnswerMs,
          finished_at: new Date().toISOString(),
        })
        .eq('id', playerRow.id);

      if (updatePlayerError) throw new Error(updatePlayerError.message);
    }

    // Check if every active player in the room has finished
    const { data: activePlayers, error: activeError } = await supabase
      .from('friend_duel_players')
      .select('id, status')
      .eq('room_id', roomRow.id)
      .neq('status', 'left');

    if (activeError) throw new Error(activeError.message);

    const allFinished =
      Array.isArray(activePlayers) &&
      activePlayers.length > 0 &&
      activePlayers.every((p) => p.status === 'finished');

    if (allFinished && roomRow.status !== 'finished') {
      await supabase
        .from('friend_duel_rooms')
        .update({
          status: 'finished',
          finished_at: new Date().toISOString(),
          ...(clientId === roomRow.host_client_id
            ? { host_last_seen_at: new Date().toISOString() }
            : {}),
        })
        .eq('id', roomRow.id);
    } else if (clientId === roomRow.host_client_id) {
      await supabase
        .from('friend_duel_rooms')
        .update({ host_last_seen_at: new Date().toISOString() })
        .eq('id', roomRow.id);
    }

    const snapshot = await fetchSanitizedRoomSnapshot(supabase, roomRow.id);
    if (!snapshot) throw new Error('Finished room could not be reloaded.');

    const me = snapshot.players.find((p) => p.client_id === clientId) ?? null;

    logServerEvent('info', 'friend_duel.player_finished', {
      room_code: code,
      round_number: roomRow.round_number,
      all_finished: allFinished,
      score: me?.score ?? 0,
      duration_ms: Date.now() - startedAt,
    });

    return Response.json(
      {
        room: snapshot.room,
        players: snapshot.players,
        player: me,
        allFinished,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to submit Friend Duel score.';
    await captureServerException(error, {
      request,
      route: '/api/friend-duel/finish',
      extra: { duration_ms: Date.now() - startedAt },
    });
    return Response.json({ error: message }, { status: 500 });
  }
}
