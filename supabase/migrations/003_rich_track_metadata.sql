-- Add rich Spotify + hybrid track metadata columns and optional daily cron template

ALTER TABLE public.tracks
  ADD COLUMN IF NOT EXISTS album_name text,
  ADD COLUMN IF NOT EXISTS release_year text,
  ADD COLUMN IF NOT EXISTS duration_ms int,
  ADD COLUMN IF NOT EXISTS explicit boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS preview_url text,
  ADD COLUMN IF NOT EXISTS spotify_url text,
  ADD COLUMN IF NOT EXISTS isrc text,
  ADD COLUMN IF NOT EXISTS popularity_source text DEFAULT 'spotify';

-- Optional: Schedule daily deck generation at 00:05 UTC via pg_cron + pg_net.
-- Note: `generate-daily-duels` automatically generates BOTH today (UTC) and
-- tomorrow (UTC + 1 day) so players in UTC+1..UTC+14 always hit cached decks.
-- Store `project_url` and `cron_secret` (matching the Edge Function's CRON_SECRET)
-- in Supabase Vault first, then uncomment and run:
--
-- SELECT cron.schedule(
--   'generate-chart-duel-daily-decks',
--   '5 0 * * *',
--   $$
--   SELECT net.http_post(
--     url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
--            || '/functions/v1/generate-daily-duels',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')
--     ),
--     body := '{}'::jsonb
--   );
--   $$
-- );
