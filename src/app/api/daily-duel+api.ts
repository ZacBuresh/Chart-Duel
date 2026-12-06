import { createClient } from '@supabase/supabase-js';

import { generateDailyClash } from '../../../services/musicPipeline';
import { captureServerException, logServerEvent } from '../../../services/serverMonitoring';
import {
  getLocalIsoDate,
  normalizeSupabaseUrl,
  parseDuelCategory,
  type DailyClash,
} from '../../../services/types';

interface CachedDeck {
  clash: DailyClash;
  pipeline: string;
  cachedAt: number;
}

const MAX_MEMORY_CACHE_ENTRIES = 24;
const MEMORY_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const CACHE_CONTROL_HEADER = 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400';

const memoryDeckCache = new Map<string, CachedDeck>();
const inFlightGenerations = new Map<string, Promise<{ clash: DailyClash; pipeline: string }>>();

function setMemoryCache(key: string, value: CachedDeck): void {
  if (memoryDeckCache.has(key)) {
    memoryDeckCache.delete(key);
  }
  memoryDeckCache.set(key, value);
  while (memoryDeckCache.size > MAX_MEMORY_CACHE_ENTRIES) {
    const oldestKey = memoryDeckCache.keys().next().value;
    if (oldestKey === undefined) break;
    memoryDeckCache.delete(oldestKey);
  }
}

function getMemoryCache(key: string): CachedDeck | null {
  const entry = memoryDeckCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > MEMORY_CACHE_TTL_MS) {
    memoryDeckCache.delete(key);
    return null;
  }
  return entry;
}

function isAllowedPlayDate(isoDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  const [year, month, day] = isoDate.split('-').map(Number);
  const requestedMs = Date.UTC(year, month - 1, day);
  if (!Number.isFinite(requestedMs)) return false;

  const now = new Date();
  const todayUtcMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const diffDays = Math.abs(requestedMs - todayUtcMs) / 86_400_000;
  // Allow +/- 2 days around UTC today to cover every timezone (UTC-12..UTC+14) + clock skew
  return diffDays <= 2;
}

function getServiceSupabase() {
  const url = normalizeSupabaseUrl(process.env.EXPO_PUBLIC_SUPABASE_URL);
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function GET(request: Request): Promise<Response> {
  const startedAt = Date.now();
  try {
    const url = new URL(request.url);
    const requestedDate = url.searchParams.get('date')?.trim();
    const playDate = requestedDate || getLocalIsoDate();

    if (!isAllowedPlayDate(playDate)) {
      return Response.json(
        { error: 'Requested date is outside the valid daily window.' },
        { status: 400 }
      );
    }

    const category = parseDuelCategory(url.searchParams.get('category'));
    const requestedRefresh = url.searchParams.get('refresh') === '1';
    let forceRefresh = false;

    if (requestedRefresh) {
      const configuredSecret = process.env.DAILY_DUEL_REFRESH_SECRET?.trim();
      const providedSecret = request.headers.get('x-refresh-secret')?.trim();
      if (!configuredSecret || !providedSecret || providedSecret !== configuredSecret) {
        return Response.json({ error: 'Unauthorized refresh request.' }, { status: 403 });
      }
      forceRefresh = true;
    }

    const cacheKey = `${playDate}:${category}`;

    if (!forceRefresh) {
      const cached = getMemoryCache(cacheKey);
      if (cached) {
        return Response.json(
          { clash: cached.clash, pipeline: cached.pipeline, cached: true },
          { headers: { 'Cache-Control': CACHE_CONTROL_HEADER } }
        );
      }

      // Check Supabase first so all players share the persisted daily deck when available
      const supabase = getServiceSupabase();
      if (supabase) {
        const { data: existingRow, error: selectError } = await supabase
          .from('daily_clashes')
          .select('id, play_date, category, theme_title, matchups')
          .eq('play_date', playDate)
          .eq('category', category)
          .maybeSingle();

        if (selectError) {
          logServerEvent('warn', 'daily_duel.supabase_select_failed', {
            playDate,
            category,
            code: selectError.code,
            message: selectError.message,
          });
        }

        if (
          existingRow &&
          Array.isArray(existingRow.matchups) &&
          existingRow.matchups.length >= 10
        ) {
          const clash: DailyClash = {
            ...(existingRow as DailyClash),
            category: parseDuelCategory(existingRow.category),
          };
          setMemoryCache(cacheKey, { clash, pipeline: 'supabase', cachedAt: Date.now() });
          return Response.json(
            { clash, pipeline: 'supabase', cached: true },
            { headers: { 'Cache-Control': CACHE_CONTROL_HEADER } }
          );
        }
      }
    }

    // Deduplicate concurrent cold generations for the same (playDate, category)
    let pending = !forceRefresh ? inFlightGenerations.get(cacheKey) : undefined;
    if (!pending) {
      pending = (async () => {
        const generated = await generateDailyClash({
          playDate,
          category,
          spotifyClientId: process.env.SPOTIFY_CLIENT_ID?.trim(),
          spotifyClientSecret: process.env.SPOTIFY_CLIENT_SECRET?.trim(),
        });

        setMemoryCache(cacheKey, {
          clash: generated.clash,
          pipeline: generated.pipeline,
          cachedAt: Date.now(),
        });

        // Persist into Supabase if a Service Role key is configured
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
        const supabaseUrl = normalizeSupabaseUrl(process.env.EXPO_PUBLIC_SUPABASE_URL);
        if (supabaseUrl && serviceRoleKey) {
          const adminSupabase = createClient(supabaseUrl, serviceRoleKey, {
            auth: { persistSession: false },
          });
          const { error: upsertError } = await adminSupabase.from('daily_clashes').upsert(
            {
              play_date: generated.clash.play_date,
              category: generated.clash.category,
              theme_title: generated.clash.theme_title,
              matchups: generated.clash.matchups,
            },
            { onConflict: 'play_date,category' }
          );
          if (upsertError) {
            logServerEvent('error', 'daily_duel.supabase_upsert_failed', {
              playDate,
              category,
              code: upsertError.code,
              message: upsertError.message,
            });
          }
        }

        logServerEvent('info', 'daily_duel.generated', {
          playDate,
          category,
          pipeline: generated.pipeline,
          duration_ms: Date.now() - startedAt,
        });

        return generated;
      })();

      inFlightGenerations.set(cacheKey, pending);
      pending.finally(() => {
        if (inFlightGenerations.get(cacheKey) === pending) {
          inFlightGenerations.delete(cacheKey);
        }
      });
    }

    const { clash, pipeline } = await pending;

    return Response.json(
      { clash, pipeline, cached: false },
      { headers: { 'Cache-Control': CACHE_CONTROL_HEADER } }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to generate daily duel.';
    await captureServerException(error, {
      request,
      route: '/api/daily-duel',
      extra: { duration_ms: Date.now() - startedAt },
    });
    return Response.json({ error: message }, { status: 500 });
  }
}
