-- Friend Duel multiplayer party rooms & players
-- All table mutations and reads are mediated by server API routes using service_role
-- so host_secret is never exposed and scores/room caps are enforced server-side.

CREATE TABLE IF NOT EXISTS public.friend_duel_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL CHECK (char_length(code) = 6 AND code = UPPER(code)),
  host_client_id text NOT NULL,
  host_secret text NOT NULL,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'playing', 'finished')),
  max_players int NOT NULL DEFAULT 8 CHECK (max_players BETWEEN 2 AND 16),
  round_number int NOT NULL DEFAULT 1 CHECK (round_number >= 1),
  matchups jsonb,
  used_track_ids text[] NOT NULL DEFAULT ARRAY[]::text[],
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '6 hours')
);

CREATE TABLE IF NOT EXISTS public.friend_duel_players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.friend_duel_rooms(id) ON DELETE CASCADE,
  client_id text NOT NULL,
  display_name text NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 20),
  avatar_color text NOT NULL,
  is_host boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'joined' CHECK (status IN ('joined', 'playing', 'finished', 'left')),
  current_card_index int NOT NULL DEFAULT 0 CHECK (current_card_index >= 0),
  score int NOT NULL DEFAULT 0 CHECK (score >= 0 AND score <= 10000),
  correct_count int NOT NULL DEFAULT 0 CHECK (correct_count >= 0),
  avg_answer_ms int CHECK (avg_answer_ms IS NULL OR avg_answer_ms >= 0),
  joined_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  UNIQUE (room_id, client_id)
);

CREATE INDEX IF NOT EXISTS friend_duel_rooms_expires_at_idx
  ON public.friend_duel_rooms (expires_at);

CREATE INDEX IF NOT EXISTS friend_duel_players_room_id_joined_at_idx
  ON public.friend_duel_players (room_id, joined_at);

-- Lock down direct public API access: only server API routes (service_role) touch these tables
ALTER TABLE public.friend_duel_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friend_duel_players ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.friend_duel_rooms FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.friend_duel_players FROM PUBLIC, anon, authenticated;

-- Atomic room join with row-level lock so concurrent QR scans never exceed max_players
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

      UPDATE public.friend_duel_players
      SET status = 'joined',
          display_name = v_clean_name,
          avatar_color = p_avatar_color,
          joined_at = now()
      WHERE id = v_existing.id
      RETURNING id INTO v_player_id;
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
    false,
    'joined'
  )
  RETURNING id INTO v_player_id;

  RETURN QUERY SELECT true, NULL::text, v_room.id, v_player_id;
END;
$$;

REVOKE ALL ON FUNCTION public.join_friend_duel_room(text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.join_friend_duel_room(text, text, text, text) TO service_role;

-- Schedule hourly cleanup of expired rooms if pg_cron is enabled
DO $do$
DECLARE
  has_cron boolean;
BEGIN
  SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') INTO has_cron;
  IF NOT has_cron THEN
    RETURN;
  END IF;

  PERFORM cron.unschedule(jobid)
  FROM cron.job
  WHERE jobname = 'cleanup-expired-friend-duel-rooms';

  PERFORM cron.schedule(
    'cleanup-expired-friend-duel-rooms',
    '17 * * * *',
    $job$
    DELETE FROM public.friend_duel_rooms
    WHERE expires_at < now() - interval '1 hour';
    $job$
  );
END
$do$;
