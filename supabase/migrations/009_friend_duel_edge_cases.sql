-- Friend Duel edge-case hardening:
-- 1. Track host_last_seen_at so remaining players can claim host if the host silently disconnects.
-- 2. Return a distinct 'round_finished' error when scanning a QR while the room is on Results.
-- 3. Auto-promote a joining human to host if a waiting lobby currently has no active host (e.g., host left while bots remained).

ALTER TABLE public.friend_duel_rooms
  ADD COLUMN IF NOT EXISTS host_last_seen_at timestamptz NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION public.join_friend_duel_room(
  p_code text,
  p_client_id text,
  p_display_name text,
  p_avatar_color text
)
RETURNS TABLE (
  ok boolean,
  error_code text,
  room_id uuid,
  player_id uuid
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_room public.friend_duel_rooms%ROWTYPE;
  v_existing public.friend_duel_players%ROWTYPE;
  v_active_count int;
  v_has_active_host boolean;
  v_should_become_host boolean := false;
  v_player_id uuid;
  v_clean_name text := btrim(p_display_name);
BEGIN
  IF char_length(v_clean_name) < 1 OR char_length(v_clean_name) > 20 THEN
    RETURN QUERY SELECT false, 'invalid_name'::text, NULL::uuid, NULL::uuid;
    RETURN;
  END IF;

  SELECT *
  INTO v_room
  FROM public.friend_duel_rooms
  WHERE code = UPPER(btrim(p_code))
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'room_not_found'::text, NULL::uuid, NULL::uuid;
    RETURN;
  END IF;

  IF v_room.expires_at < now() THEN
    RETURN QUERY SELECT false, 'room_expired'::text, v_room.id, NULL::uuid;
    RETURN;
  END IF;

  -- Check if this device already holds a seat in the room (idempotent reconnect)
  SELECT *
  INTO v_existing
  FROM public.friend_duel_players
  WHERE public.friend_duel_players.room_id = v_room.id
    AND public.friend_duel_players.client_id = p_client_id;

  IF FOUND THEN
    IF v_existing.status = 'left' THEN
      IF v_room.status = 'finished' THEN
        RETURN QUERY SELECT false, 'round_finished'::text, v_room.id, NULL::uuid;
        RETURN;
      END IF;

      IF v_room.status <> 'waiting' THEN
        RETURN QUERY SELECT false, 'already_started'::text, v_room.id, NULL::uuid;
        RETURN;
      END IF;

      SELECT COUNT(*)
      INTO v_active_count
      FROM public.friend_duel_players
      WHERE public.friend_duel_players.room_id = v_room.id
        AND public.friend_duel_players.status <> 'left';

      IF v_active_count >= v_room.max_players THEN
        RETURN QUERY SELECT false, 'room_full'::text, v_room.id, NULL::uuid;
        RETURN;
      END IF;

      -- Self-heal hostless waiting lobbies (e.g. previous host left while bots remained)
      SELECT EXISTS (
        SELECT 1
        FROM public.friend_duel_players
        WHERE public.friend_duel_players.room_id = v_room.id
          AND public.friend_duel_players.status <> 'left'
          AND public.friend_duel_players.is_host = true
      )
      INTO v_has_active_host;

      v_should_become_host := NOT v_has_active_host;

      UPDATE public.friend_duel_players
      SET status = 'joined',
          display_name = v_clean_name,
          avatar_color = p_avatar_color,
          is_host = v_should_become_host,
          joined_at = now()
      WHERE id = v_existing.id
      RETURNING id INTO v_player_id;

      IF v_should_become_host THEN
        UPDATE public.friend_duel_rooms
        SET host_client_id = p_client_id,
            host_secret = md5(gen_random_uuid()::text || clock_timestamp()::text),
            host_last_seen_at = now()
        WHERE id = v_room.id;
      END IF;
    ELSE
      -- Reconnecting active member: update display_name only while waiting
      IF v_room.status = 'waiting' THEN
        UPDATE public.friend_duel_players
        SET display_name = v_clean_name
        WHERE id = v_existing.id;
      END IF;
      v_player_id := v_existing.id;
    END IF;

    RETURN QUERY SELECT true, NULL::text, v_room.id, v_player_id;
    RETURN;
  END IF;

  -- New player joining: only allowed while lobby is waiting
  IF v_room.status = 'finished' THEN
    RETURN QUERY SELECT false, 'round_finished'::text, v_room.id, NULL::uuid;
    RETURN;
  END IF;

  IF v_room.status <> 'waiting' THEN
    RETURN QUERY SELECT false, 'already_started'::text, v_room.id, NULL::uuid;
    RETURN;
  END IF;

  SELECT COUNT(*)
  INTO v_active_count
  FROM public.friend_duel_players
  WHERE public.friend_duel_players.room_id = v_room.id
    AND public.friend_duel_players.status <> 'left';

  IF v_active_count >= v_room.max_players THEN
    RETURN QUERY SELECT false, 'room_full'::text, v_room.id, NULL::uuid;
    RETURN;
  END IF;

  -- Self-heal hostless waiting lobbies (e.g. previous host left while bots remained)
  SELECT EXISTS (
    SELECT 1
    FROM public.friend_duel_players
    WHERE public.friend_duel_players.room_id = v_room.id
      AND public.friend_duel_players.status <> 'left'
      AND public.friend_duel_players.is_host = true
  )
  INTO v_has_active_host;

  v_should_become_host := NOT v_has_active_host;

  INSERT INTO public.friend_duel_players (
    room_id,
    client_id,
    display_name,
    avatar_color,
    is_host,
    status
  )
  VALUES (
    v_room.id,
    p_client_id,
    v_clean_name,
    p_avatar_color,
    v_should_become_host,
    'joined'
  )
  RETURNING id INTO v_player_id;

  IF v_should_become_host THEN
    UPDATE public.friend_duel_rooms
    SET host_client_id = p_client_id,
        host_secret = md5(gen_random_uuid()::text || clock_timestamp()::text),
        host_last_seen_at = now()
    WHERE id = v_room.id;
  END IF;

  RETURN QUERY SELECT true, NULL::text, v_room.id, v_player_id;
END;
$$;

REVOKE ALL ON FUNCTION public.join_friend_duel_room(text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.join_friend_duel_room(text, text, text, text) TO service_role;
