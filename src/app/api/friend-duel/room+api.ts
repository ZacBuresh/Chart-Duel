import {
  fetchSanitizedRoomSnapshot,
  getAdminSupabase,
  normalizeRoomCode,
  sanitizeClientId,
} from '../../../../services/friendDuelServer';
import { captureServerException } from '../../../../services/serverMonitoring';

export async function GET(request: Request): Promise<Response> {
  try {
    const supabase = getAdminSupabase();
    if (!supabase) {
      return Response.json(
        { error: 'Friend Duel server storage is not configured.', errorCode: 'server_unconfigured' },
        { status: 503 }
      );
    }

    const url = new URL(request.url);
    const code = normalizeRoomCode(url.searchParams.get('code'));
    const clientId = sanitizeClientId(url.searchParams.get('clientId'));
    if (!code) {
      return Response.json(
        { error: 'Invalid 6-character party code.', errorCode: 'invalid_code' },
        { status: 400 }
      );
    }

    const { data: roomRow, error: lookupError } = await supabase
      .from('friend_duel_rooms')
      .select('id, expires_at, host_client_id, host_last_seen_at')
      .eq('code', code)
      .maybeSingle();

    if (lookupError) {
      throw new Error(lookupError.message);
    }

    if (!roomRow) {
      return Response.json(
        { error: 'Party room not found.', errorCode: 'room_not_found' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (Date.parse(roomRow.expires_at) < Date.now()) {
      return Response.json(
        { error: 'This party room has expired.', errorCode: 'room_expired' },
        { status: 410, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // Piggyback host presence updates on host polls (throttled to at most once every 10s)
    if (clientId && clientId === roomRow.host_client_id) {
      const lastSeenMs = roomRow.host_last_seen_at ? Date.parse(roomRow.host_last_seen_at) : 0;
      if (!Number.isFinite(lastSeenMs) || Date.now() - lastSeenMs >= 10_000) {
        await supabase
          .from('friend_duel_rooms')
          .update({ host_last_seen_at: new Date().toISOString() })
          .eq('id', roomRow.id);
      }
    }

    const lite = url.searchParams.get('lite') === '1';
    const snapshot = await fetchSanitizedRoomSnapshot(supabase, roomRow.id, {
      includeMatchups: !lite,
    });
    if (!snapshot) {
      return Response.json(
        { error: 'Party room not found.', errorCode: 'room_not_found' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return Response.json(snapshot, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load party room.';
    await captureServerException(error, {
      request,
      route: '/api/friend-duel/room',
    });
    return Response.json({ error: message }, { status: 500 });
  }
}
