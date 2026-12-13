import {
  fetchSanitizedRoomSnapshot,
  getAdminSupabase,
  normalizeRoomCode,
  pickAvatarColor,
  sanitizeClientId,
  sanitizeDisplayName,
} from '../../../../services/friendDuelServer';
import { captureServerException, logServerEvent } from '../../../../services/serverMonitoring';

const JOIN_ERROR_MESSAGES: Record<string, { status: number; message: string }> = {
  invalid_name: { status: 400, message: 'Please enter a nickname between 1 and 20 characters.' },
  room_not_found: { status: 404, message: 'Party code not found. Double-check the code or QR.' },
  room_expired: { status: 410, message: 'This party room has expired. Ask the host to start a new one.' },
  already_started: { status: 409, message: 'This duel has already started.' },
  round_finished: {
    status: 409,
    message: 'This round just finished — wait for the host to return to the lobby.',
  },
  room_full: { status: 409, message: 'This party lobby is full.' },
};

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
      displayName?: unknown;
    } | null;

    const code = normalizeRoomCode(body?.code);
    const clientId = sanitizeClientId(body?.clientId);
    const displayName = sanitizeDisplayName(body?.displayName);

    if (!code) {
      return Response.json(
        { error: 'Enter a valid 6-character party code.', errorCode: 'invalid_code' },
        { status: 400 }
      );
    }

    if (!clientId) {
      return Response.json(
        { error: 'Invalid player session ID.', errorCode: 'invalid_client_id' },
        { status: 400 }
      );
    }

    if (!displayName) {
      return Response.json(
        { error: 'Please enter a nickname between 1 and 20 characters.', errorCode: 'invalid_name' },
        { status: 400 }
      );
    }

    const avatarColor = pickAvatarColor(`${clientId}:${displayName}`);

    const { data: rpcRows, error: rpcError } = await supabase.rpc('join_friend_duel_room', {
      p_code: code,
      p_client_id: clientId,
      p_display_name: displayName,
      p_avatar_color: avatarColor,
    });

    if (rpcError) {
      throw new Error(rpcError.message);
    }

    const result = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
    if (!result?.ok || !result.room_id) {
      const errCode = typeof result?.error_code === 'string' ? result.error_code : 'join_failed';
      const mapped = JOIN_ERROR_MESSAGES[errCode] ?? {
        status: 400,
        message: 'Could not join this party lobby.',
      };
      return Response.json(
        { error: mapped.message, errorCode: errCode },
        { status: mapped.status, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const snapshot = await fetchSanitizedRoomSnapshot(supabase, result.room_id);
    if (!snapshot) {
      throw new Error('Joined room could not be reloaded.');
    }

    const me = snapshot.players.find((p) => p.client_id === clientId) ?? null;

    logServerEvent('info', 'friend_duel.player_joined', {
      room_code: code,
      player_count: snapshot.players.length,
      duration_ms: Date.now() - startedAt,
    });

    return Response.json(
      {
        room: snapshot.room,
        players: snapshot.players,
        player: me,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to join Friend Duel party.';
    await captureServerException(error, {
      request,
      route: '/api/friend-duel/join',
      extra: { duration_ms: Date.now() - startedAt },
    });
    return Response.json({ error: message }, { status: 500 });
  }
}
