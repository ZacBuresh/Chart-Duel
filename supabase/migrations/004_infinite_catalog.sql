-- Extend public.tracks to support the growing multi-genre Chart Run (Infinite Survival) catalog

ALTER TABLE public.tracks
  ADD COLUMN IF NOT EXISTS deezer_id bigint,
  ADD COLUMN IF NOT EXISTS preview_source text,
  ADD COLUMN IF NOT EXISTS categories text[] NOT NULL DEFAULT ARRAY['general']::text[],
  ADD COLUMN IF NOT EXISTS last_refreshed_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS tracks_popularity_idx
  ON public.tracks (popularity);

CREATE INDEX IF NOT EXISTS tracks_deezer_id_idx
  ON public.tracks (deezer_id)
  WHERE deezer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS tracks_last_refreshed_at_idx
  ON public.tracks (last_refreshed_at DESC);

-- Optional: Schedule daily catalog refresh at 01:15 UTC via pg_cron + pg_net so
-- Chart Run always draws from 500-1,000+ fresh multi-era tracks with live popularity.
-- Store `project_url` and `cron_secret` in Supabase Vault first, then uncomment and run:
--
-- SELECT cron.schedule(
--   'sync-chart-duel-track-catalog',
--   '15 1 * * *',
--   $$
--   SELECT net.http_post(
--     url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
--            || '/functions/v1/sync-track-catalog',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')
--     ),
--     body := '{"maxNewTracks": 120}'::jsonb
--   );
--   $$
-- );
