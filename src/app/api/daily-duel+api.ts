import { createClient } from '@supabase/supabase-js';

import { hasNonEnglishTrack } from '../../../services/englishFilter';
import {
  fetchFreshDeezerPreview,
  generateDailyClash,
  getPrimaryArtistKey,
  getTrackSongKey,
  lookupItunesPreviewUrl,
} from '../../../services/musicPipeline';
import { captureServerException, logServerEvent } from '../../../services/serverMonitoring';
import {
  getLocalIsoDate,
  hasAdjacentEqualPopularity,
  isExpiredDeezerPreviewUrl,
  normalizeSupabaseUrl,
  parseDuelCategory,
  type DailyClash,
  type Track,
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

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return shifted.toISOString().slice(0, 10);
}

interface DailyExclusionContext {
  excludeSongKeys: Set<string>;
  excludeTrackIds: Set<string>;
  avoidArtistKeys: Set<string>;
  deprioritizeArtistKeys: Set<string>;
}

async function fetchRecentDailyExclusions(
  playDate: string,
  targetCategory: string
): Promise<DailyExclusionContext> {
  const excludeSongKeys = new Set<string>();
  const excludeTrackIds = new Set<string>();
  const avoidArtistKeys = new Set<string>();
  const deprioritizeArtistKeys = new Set<string>();

  const supabase = getServiceSupabase();
  if (!supabase) {
    return { excludeSongKeys, excludeTrackIds, avoidArtistKeys, deprioritizeArtistKeys };
  }

  try {
    const windowStart = shiftIsoDate(playDate, -14);
    const artistWindowStart = shiftIsoDate(playDate, -7);
    const { data: recentRows } = await supabase
      .from('daily_clashes')
      .select('play_date, category, matchups')
      .gte('play_date', windowStart)
      .lte('play_date', playDate);

    if (!Array.isArray(recentRows)) {
      return { excludeSongKeys, excludeTrackIds, avoidArtistKeys, deprioritizeArtistKeys };
    }

    for (const row of recentRows) {
      if (row.play_date === playDate && row.category === targetCategory) continue;
      if (!Array.isArray(row.matchups)) continue;

      const isSameDaySibling = row.play_date === playDate;
      const isWithinArtistWindow =
        typeof row.play_date === 'string' && row.play_date >= artistWindowStart;

      for (const matchup of row.matchups as { track_a?: Track; track_b?: Track }[]) {
        for (const track of [matchup?.track_a, matchup?.track_b]) {
          if (!track?.title || !track?.artist) continue;
          const songKey = getTrackSongKey(track);
          if (songKey) excludeSongKeys.add(songKey);
          if (track.id) excludeTrackIds.add(track.id);
          if (track.spotify_id) excludeTrackIds.add(track.spotify_id);
          if (typeof track.deezer_id === 'number' && track.deezer_id > 0) {
            excludeTrackIds.add(`dz_${track.deezer_id}`);
          }

          const artistKey = getPrimaryArtistKey(track.artist);
          if (!artistKey) continue;
          if (isSameDaySibling) {
            avoidArtistKeys.add(artistKey);
          } else if (isWithinArtistWindow) {
            deprioritizeArtistKeys.add(artistKey);
          }
        }
      }
    }
  } catch {
    // Best-effort exclusion lookback
  }

  return { excludeSongKeys, excludeTrackIds, avoidArtistKeys, deprioritizeArtistKeys };
}

async function refreshExpiredClashPreviews(clash: DailyClash): Promise<DailyClash> {
  const expiredTracks = new Map<string, Track>();
  for (const matchup of clash.matchups) {
    for (const track of [matchup.track_a, matchup.track_b]) {
      if (
        !expiredTracks.has(track.id) &&
        isExpiredDeezerPreviewUrl(track.preview_url, 120_000)
      ) {
        expiredTracks.set(track.id, track);
      }
    }
  }

  if (expiredTracks.size === 0) {
    return clash;
  }

  const freshUrls = new Map<string, string>();
  const refreshAll = Promise.all(
    Array.from(expiredTracks.values()).map(async (track) => {
      try {
        let freshUrl: string | null = null;
        if (typeof track.deezer_id === 'number' && track.deezer_id > 0) {
          freshUrl = await fetchFreshDeezerPreview(track.deezer_id);
        }
        if (!freshUrl && track.title && track.artist) {
          freshUrl = await lookupItunesPreviewUrl(track.title, track.artist);
        }
        if (freshUrl) {
          freshUrls.set(track.id, freshUrl);
        }
      } catch {
        // Keep original URL so client-side retry can attempt recovery later
      }
    })
  );

  await Promise.race([
    refreshAll,
    new Promise<void>((resolve) => {
      setTimeout(resolve, 3500);
    }),
  ]);

  if (freshUrls.size === 0) {
    return clash;
  }

  const applyFreshUrl = (track: Track): Track => {
    const freshUrl = freshUrls.get(track.id);
    if (!freshUrl) return track;
    return {
      ...track,
      preview_url: freshUrl,
      preview_source: /itunes\.apple\.com|mzstatic\.com/i.test(freshUrl) ? 'itunes' : 'deezer',
    };
  };

  return {
    ...clash,
    matchups: clash.matchups.map((matchup) => ({
      ...matchup,
      track_a: applyFreshUrl(matchup.track_a),
      track_b: applyFreshUrl(matchup.track_b),
    })),
  };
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
      if (cached && !hasNonEnglishTrack(cached.clash.matchups)) {
        const refreshedClash = await refreshExpiredClashPreviews(cached.clash);
        if (refreshedClash !== cached.clash) {
          setMemoryCache(cacheKey, {
            clash: refreshedClash,
            pipeline: cached.pipeline,
            cachedAt: Date.now(),
          });
        }
        return Response.json(
          { clash: refreshedClash, pipeline: cached.pipeline, cached: true },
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
          existingRow.matchups.length >= 10 &&
          !hasAdjacentEqualPopularity(existingRow.matchups) &&
          !hasNonEnglishTrack(existingRow.matchups)
        ) {
          const baseClash: DailyClash = {
            ...(existingRow as DailyClash),
            category: parseDuelCategory(existingRow.category),
          };
          const clash = await refreshExpiredClashPreviews(baseClash);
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
        const exclusions = await fetchRecentDailyExclusions(playDate, category);
        const generated = await generateDailyClash({
          playDate,
          category,
          spotifyClientId: process.env.SPOTIFY_CLIENT_ID?.trim(),
          spotifyClientSecret: process.env.SPOTIFY_CLIENT_SECRET?.trim(),
          excludeSongKeys: exclusions.excludeSongKeys,
          excludeTrackIds: exclusions.excludeTrackIds,
          avoidArtistKeys: exclusions.avoidArtistKeys,
          deprioritizeArtistKeys: exclusions.deprioritizeArtistKeys,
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

          // Best-effort upsert of enriched tracks into public.tracks to grow & freshen the Chart Run pool
          try {
            const uniqueTracks = new Map<string, Track>();
            for (const m of generated.clash.matchups) {
              uniqueTracks.set(m.track_a.spotify_id, m.track_a);
              uniqueTracks.set(m.track_b.spotify_id, m.track_b);
            }
            const refreshedAt = new Date().toISOString();
            const categories = category === 'general' ? ['general'] : ['general', category];
            const extendedTrackRows = Array.from(uniqueTracks.values()).map((track) => ({
              spotify_id: track.spotify_id,
              deezer_id: track.deezer_id ?? null,
              title: track.title,
              artist: track.artist,
              album_art_url: track.album_art_url,
              popularity: track.popularity,
              album_name: track.album_name ?? null,
              release_year: track.release_year ?? null,
              duration_ms: track.duration_ms ?? null,
              explicit: Boolean(track.explicit),
              preview_url: track.preview_url ?? null,
              preview_source: track.preview_source ?? null,
              spotify_url: track.spotify_url ?? null,
              isrc: track.isrc ?? null,
              popularity_source: track.popularity_source ?? 'hybrid',
              categories,
              last_refreshed_at: refreshedAt,
            }));
            if (extendedTrackRows.length > 0) {
              const { error: extendedErr } = await adminSupabase
                .from('tracks')
                .upsert(extendedTrackRows, { onConflict: 'spotify_id' });
              if (extendedErr) {
                const coreTrackRows = extendedTrackRows.map(
                  ({ deezer_id: _d, preview_source: _p, categories: _c, last_refreshed_at: _l, ...core }) =>
                    core
                );
                await adminSupabase
                  .from('tracks')
                  .upsert(coreTrackRows, { onConflict: 'spotify_id' });
              }
            }
          } catch {
            // Non-blocking catalog enrichment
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
