-- Schedule daily Chart Run track catalog refresh (23:55 UTC) right before
-- Daily Duel deck generation (00:05 UTC) via Supabase pg_cron + pg_net.
--
-- Prerequisites in Supabase (one-time setup if not already configured):
--   1. Enable the `pg_cron` and `pg_net` extensions in Dashboard -> Database -> Extensions.
--   2. Store your project URL and CRON_SECRET in Supabase Vault:
--        SELECT vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
--        SELECT vault.create_secret('<your-cron-secret>', 'cron_secret');
--   3. Deploy both Edge Functions:
--        supabase functions deploy sync-track-catalog
--        supabase functions deploy generate-daily-duels

DO $do$
DECLARE
  has_cron boolean;
  has_net boolean;
  has_vault boolean;
  has_secrets boolean := false;
BEGIN
  SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') INTO has_cron;
  SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'net') INTO has_net;
  SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'vault') INTO has_vault;

  IF NOT (has_cron AND has_net AND has_vault) THEN
    RAISE NOTICE 'Skipping cron scheduling: enable pg_cron, pg_net, and vault extensions first.';
    RETURN;
  END IF;

  EXECUTE $check$
    SELECT (
      EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'project_url')
      AND EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'cron_secret')
    )
  $check$ INTO has_secrets;

  IF NOT has_secrets THEN
    RAISE NOTICE 'Skipping cron scheduling: add project_url and cron_secret to Supabase Vault, then re-run this block.';
    RETURN;
  END IF;

  -- Remove any previous schedules for these jobs so this migration is idempotent
  PERFORM cron.unschedule(jobid)
  FROM cron.job
  WHERE jobname IN (
    'sync-chart-duel-track-catalog',
    'generate-chart-duel-daily-decks'
  );

  -- 1. 23:55 UTC (10 minutes before Daily Duel): rolling staleness refresh + new playlist harvest
  PERFORM cron.schedule(
    'sync-chart-duel-track-catalog',
    '55 23 * * *',
    $job$
    SELECT net.http_post(
      url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
             || '/functions/v1/sync-track-catalog',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')
      ),
      body := '{"maxNewTracks": 250, "maxStaleRefreshes": 100, "staleAfterHours": 48}'::jsonb,
      timeout_milliseconds := 60000
    );
    $job$
  );

  -- 2. 00:05 UTC: generate today + tomorrow Daily Duel decks across all 4 categories
  PERFORM cron.schedule(
    'generate-chart-duel-daily-decks',
    '5 0 * * *',
    $job$
    SELECT net.http_post(
      url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
             || '/functions/v1/generate-daily-duels',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000
    );
    $job$
  );
END
$do$;
