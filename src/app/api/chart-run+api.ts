import { createClient } from '@supabase/supabase-js';

import { isEnglishTrack } from '../../../services/englishFilter';
import {
  CHART_RUN_BATCH_SIZE,
  fetchFreshDeezerPreview,
  fetchLiveInfiniteCatalogPool,
  lookupItunesPreviewUrl,
  selectDifficultyChainedTracks,
} from '../../../services/musicPipeline';
import { captureServerException, logServerEvent } from '../../../services/serverMonitoring';
import {
  isExpiredDeezerPreviewUrl,
  normalizeSupabaseUrl,
  type ChartRunBatchRequest,
  type ChartRunBatchResponse,
  type ChartRunBatchSource,
  type Matchup,
  type PopularitySource,
  type Track,
} from '../../../services/types';

interface CatalogCacheEntry {
  tracks: Track[];
  source: ChartRunBatchSource;
  loadedAt: number;
}

const CATALOG_CACHE_TTL_MS = 12 * 60 * 1000; // 12 minutes
const MAX_TRACK_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days freshness window
const MIN_HEALTHY_POOL_SIZE = 180;
const MAX_BATCH_SIZE = 20;
const MAX_EXCLUDE_IDS = 500;
const MAX_RECENT_IDS = 300;
const MAX_RECENT_ARTISTS = 20;

let cachedCatalog: CatalogCacheEntry | null = null;
let inFlightCatalogLoad: Promise<CatalogCacheEntry> | null = null;

function getServiceSupabase() {
  const url = normalizeSupabaseUrl(process.env.EXPO_PUBLIC_SUPABASE_URL);
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

interface SupabaseTrackRow {
  id: string;
  spotify_id: string;
  title: string;
  artist: string;
  album_art_url: string;
  popularity: number;
  album_name?: string | null;
  release_year?: string | null;
  duration_ms?: number | null;
  explicit?: boolean | null;
  preview_url?: string | null;
  preview_source?: 'itunes' | 'spotify' | 'deezer' | null;
  deezer_id?: number | null;
  spotify_url?: string | null;
  isrc?: string | null;
  popularity_source?: PopularitySource | null;
  last_refreshed_at?: string | null;
}

function rowToTrack(row: SupabaseTrackRow): Track | null {
  if (!row.title || !row.artist || !row.album_art_url) return null;
  // Skip legacy SVG placeholder seed rows when building the live visual catalog
  if (row.album_art_url.startsWith('data:image/svg+xml')) return null;
  if (!Number.isFinite(row.popularity) || row.popularity < 1 || row.popularity > 100) return null;
  if (
    !isEnglishTrack({
      title: row.title,
      artist: row.artist,
      albumName: row.album_name,
      isrc: row.isrc,
    })
  ) {
    return null;
  }

  const spotifyId = row.spotify_id || row.id;
  const parsedDeezerId =
    typeof row.deezer_id === 'number' && Number.isInteger(row.deezer_id) && row.deezer_id > 0
      ? row.deezer_id
      : spotifyId.startsWith('dz_') && /^\d+$/.test(spotifyId.slice(3))
        ? Number(spotifyId.slice(3))
        : null;

  return {
    id: spotifyId.startsWith('dz_') ? spotifyId : `sp_${spotifyId}`,
    spotify_id: spotifyId,
    title: row.title,
    artist: row.artist,
    album_art_url: row.album_art_url,
    popularity: Math.round(row.popularity),
    album_name: row.album_name ?? undefined,
    release_year: row.release_year ?? undefined,
    duration_ms: typeof row.duration_ms === 'number' ? row.duration_ms : undefined,
    explicit: Boolean(row.explicit),
    preview_url: row.preview_url ?? null,
    preview_source: row.preview_source ?? null,
    deezer_id: parsedDeezerId,
    spotify_url: row.spotify_url ?? null,
    isrc: row.isrc ?? null,
    popularity_source: row.popularity_source ?? 'hybrid',
  };
}

interface SupabaseTrackPoolResult {
  freshTracks: Track[];
  staleTracks: Track[];
}

async function fetchSupabaseTrackPool(): Promise<SupabaseTrackPoolResult> {
  const supabase = getServiceSupabase();
  if (!supabase) return { freshTracks: [], staleTracks: [] };

  try {
    // Prefer extended catalog columns ordered newest-refreshed first (004_infinite_catalog migration)
    let rows: SupabaseTrackRow[] | null = null;
    const extended = await supabase
      .from('tracks')
      .select(
        'id, spotify_id, deezer_id, title, artist, album_art_url, popularity, album_name, release_year, duration_ms, explicit, preview_url, preview_source, spotify_url, isrc, popularity_source, last_refreshed_at'
      )
      .order('last_refreshed_at', { ascending: false })
      .limit(1000);

    if (!extended.error && Array.isArray(extended.data)) {
      rows = extended.data as SupabaseTrackRow[];
    } else {
      // Fallback for databases that have not applied 004_infinite_catalog yet
      const core = await supabase
        .from('tracks')
        .select(
          'id, spotify_id, title, artist, album_art_url, popularity, album_name, release_year, duration_ms, explicit, preview_url, spotify_url, isrc, popularity_source'
        )
        .limit(1000);

      if (core.error || !Array.isArray(core.data)) {
        if (core.error) {
          logServerEvent('warn', 'chart_run.supabase_tracks_select_failed', {
            code: core.error.code,
            message: core.error.message,
          });
        }
        return { freshTracks: [], staleTracks: [] };
      }
      rows = core.data as SupabaseTrackRow[];
    }

    const freshnessCutoffMs = Date.now() - MAX_TRACK_AGE_MS;
    const freshTracks: Track[] = [];
    const staleTracks: Track[] = [];

    for (const row of rows) {
      const converted = rowToTrack(row);
      if (!converted) continue;
      if (typeof row.last_refreshed_at === 'string') {
        const refreshedMs = Date.parse(row.last_refreshed_at);
        if (Number.isFinite(refreshedMs) && refreshedMs < freshnessCutoffMs) {
          staleTracks.push(converted);
          continue;
        }
      }
      freshTracks.push(converted);
    }

    return { freshTracks, staleTracks };
  } catch {
    return { freshTracks: [], staleTracks: [] };
  }
}

async function loadInfiniteCatalog(seedHint: string): Promise<CatalogCacheEntry> {
  if (cachedCatalog && Date.now() - cachedCatalog.loadedAt < CATALOG_CACHE_TTL_MS) {
    return cachedCatalog;
  }

  if (inFlightCatalogLoad) {
    return inFlightCatalogLoad;
  }

  inFlightCatalogLoad = (async () => {
    const { freshTracks, staleTracks } = await fetchSupabaseTrackPool();

    if (freshTracks.length >= MIN_HEALTHY_POOL_SIZE) {
      const entry: CatalogCacheEntry = {
        tracks: freshTracks,
        source: 'supabase-pool',
        loadedAt: Date.now(),
      };
      cachedCatalog = entry;
      return entry;
    }

    // Supplement or replace with live all-genre multi-era Deezer catalog
    const liveTracks = await fetchLiveInfiniteCatalogPool(
      `${new Date().toISOString().slice(0, 13)}:${seedHint}`
    );

    const merged: Track[] = [];
    const seenIds = new Set<string>();
    for (const track of [...freshTracks, ...liveTracks]) {
      if (seenIds.has(track.id)) continue;
      seenIds.add(track.id);
      merged.push(track);
    }

    // Only dip into >30d stale DB rows if live Deezer also failed to yield a healthy pool
    if (merged.length < MIN_HEALTHY_POOL_SIZE && staleTracks.length > 0) {
      for (const track of staleTracks) {
        if (seenIds.has(track.id)) continue;
        seenIds.add(track.id);
        merged.push(track);
      }
    }

    const usedSupabase = freshTracks.length > 0 || (liveTracks.length === 0 && staleTracks.length > 0);
    const source: ChartRunBatchSource =
      usedSupabase && liveTracks.length > 0
        ? 'hybrid-pool'
        : usedSupabase
          ? 'supabase-pool'
          : 'live-deezer';

    const entry: CatalogCacheEntry = {
      tracks: merged,
      source,
      loadedAt: Date.now(),
    };
    if (merged.length > 0) {
      cachedCatalog = entry;
    }
    return entry;
  })().finally(() => {
    inFlightCatalogLoad = null;
  });

  return inFlightCatalogLoad;
}

async function refreshExpiredBatchPreviews(matchups: Matchup[]): Promise<Matchup[]> {
  const expiredTracks = new Map<string, Track>();
  for (const matchup of matchups) {
    for (const track of [matchup.track_a, matchup.track_b]) {
      if (
        !expiredTracks.has(track.id) &&
        isExpiredDeezerPreviewUrl(track.preview_url, 120_000)
      ) {
        expiredTracks.set(track.id, track);
      }
    }
  }

  if (expiredTracks.size === 0) return matchups;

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
        // Keep original URL so client-side retry can handle recovery
      }
    })
  );

  await Promise.race([
    refreshAll,
    new Promise<void>((resolve) => {
      setTimeout(resolve, 2500);
    }),
  ]);

  if (freshUrls.size === 0) return matchups;

  const applyFresh = (track: Track): Track => {
    const freshUrl = freshUrls.get(track.id);
    if (!freshUrl) return track;
    return {
      ...track,
      preview_url: freshUrl,
      preview_source: /itunes\.apple\.com|mzstatic\.com/i.test(freshUrl) ? 'itunes' : 'deezer',
    };
  };

  return matchups.map((m) => ({
    ...m,
    track_a: applyFresh(m.track_a),
    track_b: applyFresh(m.track_b),
  }));
}

function sanitizeStringArray(value: unknown, maxLen: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.trim().length > 0) {
      out.push(item.trim().slice(0, 128));
      if (out.length >= maxLen) break;
    }
  }
  return out;
}

function sanitizeAnchorTrack(value: unknown): Track | null {
  if (!value || typeof value !== 'object') return null;
  const t = value as Partial<Track>;
  if (
    typeof t.id !== 'string' ||
    typeof t.title !== 'string' ||
    typeof t.artist !== 'string' ||
    typeof t.album_art_url !== 'string' ||
    typeof t.popularity !== 'number' ||
    !Number.isFinite(t.popularity)
  ) {
    return null;
  }
  return {
    id: t.id.slice(0, 128),
    spotify_id: typeof t.spotify_id === 'string' ? t.spotify_id.slice(0, 128) : t.id.slice(0, 128),
    title: t.title.slice(0, 200),
    artist: t.artist.slice(0, 200),
    album_art_url: t.album_art_url.slice(0, 500),
    popularity: Math.max(1, Math.min(100, Math.round(t.popularity))),
    album_name: typeof t.album_name === 'string' ? t.album_name.slice(0, 200) : undefined,
    release_year: typeof t.release_year === 'string' ? t.release_year.slice(0, 10) : undefined,
    duration_ms: typeof t.duration_ms === 'number' ? t.duration_ms : undefined,
    explicit: Boolean(t.explicit),
    preview_url: typeof t.preview_url === 'string' ? t.preview_url.slice(0, 600) : null,
    preview_source: t.preview_source ?? null,
    deezer_id: typeof t.deezer_id === 'number' ? t.deezer_id : null,
    spotify_url: typeof t.spotify_url === 'string' ? t.spotify_url.slice(0, 300) : null,
    isrc: typeof t.isrc === 'string' ? t.isrc.slice(0, 40) : null,
    popularity_source: t.popularity_source ?? 'hybrid',
  };
}

export async function POST(request: Request): Promise<Response> {
  const startedAt = Date.now();
  try {
    const rawBody = (await request.json().catch(() => null)) as Partial<ChartRunBatchRequest> | null;
    const runId =
      typeof rawBody?.runId === 'string' && rawBody.runId.trim().length > 0
        ? rawBody.runId.trim().slice(0, 96)
        : `run-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    const startRound =
      typeof rawBody?.startRound === 'number' &&
      Number.isInteger(rawBody.startRound) &&
      rawBody.startRound >= 0
        ? rawBody.startRound
        : 0;

    const batchSize =
      typeof rawBody?.batchSize === 'number' && Number.isInteger(rawBody.batchSize)
        ? Math.max(1, Math.min(MAX_BATCH_SIZE, rawBody.batchSize))
        : CHART_RUN_BATCH_SIZE;

    const anchorTrack = sanitizeAnchorTrack(rawBody?.anchorTrack);
    const excludeRunTrackIds = sanitizeStringArray(rawBody?.excludeRunTrackIds, MAX_EXCLUDE_IDS);
    const recentTrackIds = sanitizeStringArray(rawBody?.recentTrackIds, MAX_RECENT_IDS);
    const recentArtists = sanitizeStringArray(rawBody?.recentArtists, MAX_RECENT_ARTISTS);

    let catalog = await loadInfiniteCatalog(runId);

    // If a player has survived deep enough to nearly exhaust the cached catalog, pull an extra fresh live batch
    const remainingUnplayed = catalog.tracks.filter(
      (t) => !excludeRunTrackIds.includes(t.id) && !excludeRunTrackIds.includes(t.spotify_id)
    ).length;

    if (remainingUnplayed < batchSize + 5) {
      const extraTracks = await fetchLiveInfiniteCatalogPool(`${runId}:refill:${startRound}`);
      if (extraTracks.length > 0) {
        const mergedMap = new Map<string, Track>();
        for (const t of [...catalog.tracks, ...extraTracks]) {
          if (!mergedMap.has(t.id)) mergedMap.set(t.id, t);
        }
        catalog = {
          tracks: Array.from(mergedMap.values()),
          source: catalog.source === 'supabase-pool' ? 'hybrid-pool' : catalog.source,
          loadedAt: Date.now(),
        };
        cachedCatalog = catalog;
      }
    }

    if (catalog.tracks.length < 2) {
      return Response.json(
        { error: 'Unable to load enough tracks for Chart Run right now.' },
        { status: 503 }
      );
    }

    const { matchups: rawMatchups, nextAnchor } = selectDifficultyChainedTracks({
      pool: catalog.tracks,
      startRound,
      batchSize,
      anchorTrack,
      excludeRunTrackIds,
      recentTrackIds,
      recentArtists,
      seed: runId,
    });

    if (rawMatchups.length === 0) {
      return Response.json(
        { error: 'No more unique tracks available for this Chart Run.' },
        { status: 503 }
      );
    }

    const matchups = await refreshExpiredBatchPreviews(rawMatchups);

    logServerEvent('info', 'chart_run.batch_generated', {
      start_round: startRound,
      batch_count: matchups.length,
      pool_size: catalog.tracks.length,
      source: catalog.source,
      duration_ms: Date.now() - startedAt,
    });

    const payload: ChartRunBatchResponse = {
      matchups,
      nextAnchor,
      source: catalog.source,
      poolSize: catalog.tracks.length,
    };

    return Response.json(payload, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load Chart Run tracks.';
    await captureServerException(error, {
      request,
      route: '/api/chart-run',
      extra: { duration_ms: Date.now() - startedAt },
    });
    return Response.json({ error: message }, { status: 500 });
  }
}
