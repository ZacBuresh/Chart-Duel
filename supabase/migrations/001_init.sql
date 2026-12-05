-- Chart Duel initial schema, RLS policies, and seed data

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Tracks table
CREATE TABLE IF NOT EXISTS public.tracks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  spotify_id text UNIQUE NOT NULL,
  title text NOT NULL,
  artist text NOT NULL,
  album_art_url text NOT NULL,
  popularity int NOT NULL CHECK (popularity >= 0 AND popularity <= 100)
);

-- 2. Daily Clashes table
CREATE TABLE IF NOT EXISTS public.daily_clashes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  play_date date UNIQUE NOT NULL,
  theme_title text NOT NULL,
  matchups jsonb NOT NULL
);

-- 3. Enable public read-only RLS on both tables
ALTER TABLE public.tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_clashes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read access for tracks" ON public.tracks;
CREATE POLICY "Public read access for tracks"
  ON public.tracks
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Public read access for daily_clashes" ON public.daily_clashes;
CREATE POLICY "Public read access for daily_clashes"
  ON public.daily_clashes
  FOR SELECT
  USING (true);

-- 4. Seed 11 popular tracks
INSERT INTO public.tracks (id, spotify_id, title, artist, album_art_url, popularity)
VALUES
  (
    '11111111-1111-4111-8111-000000000001',
    '0VjIjW4GlUZAMYd2vXMi3b',
    'Blinding Lights',
    'The Weeknd',
    'data:image/svg+xml;utf8,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 200 200%27%3E%3Cdefs%3E%3ClinearGradient id=%27g%27 x1=%270%27 y1=%270%27 x2=%271%27 y2=%271%27%3E%3Cstop offset=%270%25%27 stop-color=%27%23E11D48%27/%3E%3Cstop offset=%27100%25%27 stop-color=%27%234C0519%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width=%27200%27 height=%27200%27 fill=%27url(%23g)%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2756%27 fill=%27none%27 stroke=%27rgba(255,255,255,0.28)%27 stroke-width=%274%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2718%27 fill=%27rgba(255,255,255,0.85)%27/%3E%3C/svg%3E',
    91
  ),
  (
    '11111111-1111-4111-8111-000000000002',
    '2qSkIjg1o9h3YT9RAgYN75',
    'Espresso',
    'Sabrina Carpenter',
    'data:image/svg+xml;utf8,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 200 200%27%3E%3Cdefs%3E%3ClinearGradient id=%27g%27 x1=%270%27 y1=%270%27 x2=%271%27 y2=%271%27%3E%3Cstop offset=%270%25%27 stop-color=%27%2338BDF8%27/%3E%3Cstop offset=%27100%25%27 stop-color=%27%231E3A8A%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width=%27200%27 height=%27200%27 fill=%27url(%23g)%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2756%27 fill=%27none%27 stroke=%27rgba(255,255,255,0.28)%27 stroke-width=%274%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2718%27 fill=%27rgba(255,255,255,0.85)%27/%3E%3C/svg%3E',
    95
  ),
  (
    '11111111-1111-4111-8111-000000000003',
    '463CkQjx2Zk1yXoBuierM9',
    'Levitating',
    'Dua Lipa',
    'data:image/svg+xml;utf8,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 200 200%27%3E%3Cdefs%3E%3ClinearGradient id=%27g%27 x1=%270%27 y1=%270%27 x2=%271%27 y2=%271%27%3E%3Cstop offset=%270%25%27 stop-color=%27%23EC4899%27/%3E%3Cstop offset=%27100%25%27 stop-color=%27%23581C87%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width=%27200%27 height=%27200%27 fill=%27url(%23g)%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2756%27 fill=%27none%27 stroke=%27rgba(255,255,255,0.28)%27 stroke-width=%274%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2718%27 fill=%27rgba(255,255,255,0.85)%27/%3E%3C/svg%3E',
    84
  ),
  (
    '11111111-1111-4111-8111-000000000004',
    '4Dvkj6JhhA12EX05fT7y2e',
    'As It Was',
    'Harry Styles',
    'data:image/svg+xml;utf8,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 200 200%27%3E%3Cdefs%3E%3ClinearGradient id=%27g%27 x1=%270%27 y1=%270%27 x2=%271%27 y2=%271%27%3E%3Cstop offset=%270%25%27 stop-color=%27%23F59E0B%27/%3E%3Cstop offset=%27100%25%27 stop-color=%27%23B45309%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width=%27200%27 height=%27200%27 fill=%27url(%23g)%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2756%27 fill=%27none%27 stroke=%27rgba(255,255,255,0.28)%27 stroke-width=%274%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2718%27 fill=%27rgba(255,255,255,0.85)%27/%3E%3C/svg%3E',
    89
  ),
  (
    '11111111-1111-4111-8111-000000000005',
    '003vvx7Niy0yvhvHt4a68B',
    'Mr. Brightside',
    'The Killers',
    'data:image/svg+xml;utf8,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 200 200%27%3E%3Cdefs%3E%3ClinearGradient id=%27g%27 x1=%270%27 y1=%270%27 x2=%271%27 y2=%271%27%3E%3Cstop offset=%270%25%27 stop-color=%27%2314B8A6%27/%3E%3Cstop offset=%27100%27 stop-color=%27%230F172A%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width=%27200%27 height=%27200%27 fill=%27url(%23g)%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2756%27 fill=%27none%27 stroke=%27rgba(255,255,255,0.28)%27 stroke-width=%274%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2718%27 fill=%27rgba(255,255,255,0.85)%27/%3E%3C/svg%3E',
    87
  ),
  (
    '11111111-1111-4111-8111-000000000006',
    '1BxfuPKGuaTgP7aM0Bbdwr',
    'Cruel Summer',
    'Taylor Swift',
    'data:image/svg+xml;utf8,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 200 200%27%3E%3Cdefs%3E%3ClinearGradient id=%27g%27 x1=%270%27 y1=%270%27 x2=%271%27 y2=%271%27%3E%3Cstop offset=%270%25%27 stop-color=%27%23F472B6%27/%3E%3Cstop offset=%27100%25%27 stop-color=%27%2360A5FA%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width=%27200%27 height=%27200%27 fill=%27url(%23g)%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2756%27 fill=%27none%27 stroke=%27rgba(255,255,255,0.28)%27 stroke-width=%274%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2718%27 fill=%27rgba(255,255,255,0.85)%27/%3E%3C/svg%3E',
    92
  ),
  (
    '11111111-1111-4111-8111-000000000007',
    '4u7EnebtmKWzUH433cf5Qv',
    'Bohemian Rhapsody',
    'Queen',
    'data:image/svg+xml;utf8,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 200 200%27%3E%3Cdefs%3E%3ClinearGradient id=%27g%27 x1=%270%27 y1=%270%27 x2=%271%27 y2=%271%27%3E%3Cstop offset=%270%25%27 stop-color=%27%236366F1%27/%3E%3Cstop offset=%27100%25%27 stop-color=%27%23111827%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width=%27200%27 height=%27200%27 fill=%27url(%23g)%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2756%27 fill=%27none%27 stroke=%27rgba(255,255,255,0.28)%27 stroke-width=%274%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2718%27 fill=%27rgba(255,255,255,0.85)%27/%3E%3C/svg%3E',
    86
  ),
  (
    '11111111-1111-4111-8111-000000000008',
    '2Fxmhks0bxGSBdJ92vM42m',
    'bad guy',
    'Billie Eilish',
    'data:image/svg+xml;utf8,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 200 200%27%3E%3Cdefs%3E%3ClinearGradient id=%27g%27 x1=%270%27 y1=%270%27 x2=%271%27 y2=%271%27%3E%3Cstop offset=%270%25%27 stop-color=%27%2384CC16%27/%3E%3Cstop offset=%27100%25%27 stop-color=%27%231A2E05%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width=%27200%27 height=%27200%27 fill=%27url(%23g)%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2756%27 fill=%27none%27 stroke=%27rgba(255,255,255,0.28)%27 stroke-width=%274%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2718%27 fill=%27rgba(255,255,255,0.85)%27/%3E%3C/svg%3E',
    83
  ),
  (
    '11111111-1111-4111-8111-000000000009',
    '6dOtVTDdiauQNBQEDOtlAB',
    'BIRDS OF A FEATHER',
    'Billie Eilish',
    'data:image/svg+xml;utf8,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 200 200%27%3E%3Cdefs%3E%3ClinearGradient id=%27g%27 x1=%270%27 y1=%270%27 x2=%271%27 y2=%271%27%3E%3Cstop offset=%270%25%27 stop-color=%27%230EA5E9%27/%3E%3Cstop offset=%27100%25%27 stop-color=%27%23082F49%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width=%27200%27 height=%27200%27 fill=%27url(%23g)%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2756%27 fill=%27none%27 stroke=%27rgba(255,255,255,0.28)%27 stroke-width=%274%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2718%27 fill=%27rgba(255,255,255,0.85)%27/%3E%3C/svg%3E',
    96
  ),
  (
    '11111111-1111-4111-8111-000000000010',
    '5ghIJDpPoe3CfHMGu71E6T',
    'Smells Like Teen Spirit',
    'Nirvana',
    'data:image/svg+xml;utf8,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 200 200%27%3E%3Cdefs%3E%3ClinearGradient id=%27g%27 x1=%270%27 y1=%270%27 x2=%271%27 y2=%271%27%3E%3Cstop offset=%270%25%27 stop-color=%27%23EAB308%27/%3E%3Cstop offset=%27100%25%27 stop-color=%27%2318181B%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width=%27200%27 height=%27200%27 fill=%27url(%23g)%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2756%27 fill=%27none%27 stroke=%27rgba(255,255,255,0.28)%27 stroke-width=%274%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2718%27 fill=%27rgba(255,255,255,0.85)%27/%3E%3C/svg%3E',
    82
  ),
  (
    '11111111-1111-4111-8111-000000000011',
    '2plbrEY59IikOBgBGLjaoe',
    'Die With A Smile',
    'Lady Gaga, Bruno Mars',
    'data:image/svg+xml;utf8,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 200 200%27%3E%3Cdefs%3E%3ClinearGradient id=%27g%27 x1=%270%27 y1=%270%27 x2=%271%27 y2=%271%27%3E%3Cstop offset=%270%25%27 stop-color=%27%23EF4444%27/%3E%3Cstop offset=%27100%25%27 stop-color=%27%231E1B4B%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width=%27200%27 height=%27200%27 fill=%27url(%23g)%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2756%27 fill=%27none%27 stroke=%27rgba(255,255,255,0.28)%27 stroke-width=%274%27/%3E%3Ccircle cx=%27100%27 cy=%27100%27 r=%2718%27 fill=%27rgba(255,255,255,0.85)%27/%3E%3C/svg%3E',
    98
  )
ON CONFLICT (spotify_id) DO UPDATE SET
  title = EXCLUDED.title,
  artist = EXCLUDED.artist,
  album_art_url = EXCLUDED.album_art_url,
  popularity = EXCLUDED.popularity;

-- 5. Seed 1 daily_clashes row for CURRENT_DATE with 10 chained matchups
WITH ordered_tracks AS (
  SELECT
    id,
    spotify_id,
    title,
    artist,
    album_art_url,
    popularity,
    ROW_NUMBER() OVER (ORDER BY id) - 1 AS idx
  FROM public.tracks
  WHERE id IN (
    '11111111-1111-4111-8111-000000000001',
    '11111111-1111-4111-8111-000000000002',
    '11111111-1111-4111-8111-000000000003',
    '11111111-1111-4111-8111-000000000004',
    '11111111-1111-4111-8111-000000000005',
    '11111111-1111-4111-8111-000000000006',
    '11111111-1111-4111-8111-000000000007',
    '11111111-1111-4111-8111-000000000008',
    '11111111-1111-4111-8111-000000000009',
    '11111111-1111-4111-8111-000000000010',
    '11111111-1111-4111-8111-000000000011'
  )
),
matchup_rows AS (
  SELECT
    a.idx AS card_index,
    jsonb_build_object(
      'card_index', a.idx,
      'track_a', jsonb_build_object(
        'id', a.id,
        'spotify_id', a.spotify_id,
        'title', a.title,
        'artist', a.artist,
        'album_art_url', a.album_art_url,
        'popularity', a.popularity
      ),
      'track_b', jsonb_build_object(
        'id', b.id,
        'spotify_id', b.spotify_id,
        'title', b.title,
        'artist', b.artist,
        'album_art_url', b.album_art_url,
        'popularity', b.popularity
      ),
      'correct_direction', CASE WHEN b.popularity >= a.popularity THEN 'UP' ELSE 'DOWN' END
    ) AS matchup
  FROM ordered_tracks a
  JOIN ordered_tracks b ON b.idx = a.idx + 1
)
INSERT INTO public.daily_clashes (play_date, theme_title, matchups)
SELECT
  CURRENT_DATE,
  'Global Chart Legends',
  jsonb_agg(matchup ORDER BY card_index)
FROM matchup_rows
ON CONFLICT (play_date) DO UPDATE SET
  theme_title = EXCLUDED.theme_title,
  matchups = EXCLUDED.matchups;
