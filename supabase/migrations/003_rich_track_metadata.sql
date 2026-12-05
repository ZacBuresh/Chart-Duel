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

-- Optional: Schedule daily deck generation at 00:05 UTC via pg_cron + pg_net
-- (Uncomment after deploying the `generate-daily-duels` Supabase Edge Function
-- and setting your project URL & service role key in Vault.)
--
-- SELECT cron.schedule(
--   'generate-chart-duel-daily-decks',
--   '5 0 * * *',
--   $$
--   SELECT net.http_post(
--     url := 'https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/generate-daily-duels',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'Authorization', 'Bearer <YOUR_SERVICE_ROLE_KEY>'
--     ),
--     body := '{}'::jsonb
--   );
--   $$
-- );
