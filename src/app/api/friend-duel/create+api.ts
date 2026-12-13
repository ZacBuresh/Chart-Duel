import {
  fetchSanitizedRoomSnapshot,
  generateHostSecret,
  generateRoomCode,
  getAdminSupabase,
  pickAvatarColor,
  sanitizeClientId,
  sanitizeDisplayName,
} from '../../../../services/friendDuelServer';
import { captureServerException, logServerEvent } from '../../../../services/serverMonitoring';
import { MAX_FRIEND_DUEL_PLAYERS } from '../../../../services/types';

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
      clientId?: unknown;
      displayName?: unknown;
    } | null;

    const clientId = sanitizeClientId(body?.clientId);
    const displayName = sanitizeDisplayName(body?.displayName);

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

    const hostSecret = generateHostSecret();
    const avatarColor = pickAvatarColor(`${clientId}:${displayName}`);

    let createdRoomId: string | null = null;
    let createdCode: string | null = null;

    // Retry code generation up to 5 times in the unlikely case of a unique code collision
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = generateRoomCode();
      const { data: roomRow, error: roomError } = await supabase
        .from('friend_duel_rooms')
        .insert({
          code,
          host_client_id: clientId,
          host_secret: hostSecret,
          status: 'waiting',
          max_players: MAX_FRIEND_DUEL_PLAYERS,
          round_number: 1,
        })
        .select('id, code')
        .single();

      if (!roomError && roomRow) {
        createdRoomId = roomRow.id;
        createdCode = roomRow.code;
        break;
      }

      if (roomError?.code !== '23505') {
        throw new Error(roomError?.message || 'Failed to create Friend Duel room.');
      }
    }

    if (!createdRoomId || !createdCode) {
      return Response.json(
        { error: 'Could not allocate a unique party code. Please try again.', errorCode: 'code_collision' },
        { status: 503 }
      );
    }

    const { error: playerError } = await supabase.from('friend_duel_players').insert({
      room_id: createdRoomId,
      client_id: clientId,
      display_name: displayName,
      avatar_color: avatarColor,
      is_host: true,
      status: 'joined',
    });

    if (playerError) {
      await supabase.from('friend_duel_rooms').delete().eq('id', createdRoomId);
      throw new Error(playerError.message);
    }

    const snapshot = await fetchSanitizedRoomSnapshot(supabase, createdRoomId);
    if (!snapshot) {
      throw new Error('Created room could not be reloaded.');
    }

    const me = snapshot.players.find((p) => p.client_id === clientId) ?? null;

    logServerEvent('info', 'friend_duel.room_created', {
      room_code: createdCode,
      duration_ms: Date.now() - startedAt,
    });

    return Response.json(
      {
        room: snapshot.room,
        players: snapshot.players,
        player: me,
        hostSecret,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create Friend Duel party.';
    await captureServerException(error, {
      request,
      route: '/api/friend-duel/create',
      extra: { duration_ms: Date.now() - startedAt },
    });
    return Response.json({ error: message }, { status: 500 });
  }
}
