import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { isEnglishTrack } from './englishFilter';
import { fetchLiveInfiniteCatalogPool, getTrackSongKey } from './musicPipeline';
import { logServerEvent } from './serverMonitoring';
import {
  normalizeSupabaseUrl,
  type ChartRunBatchSource,
  type PopularitySource,
  type Track,
} from './types';

const DB_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const LIVE_SLICE_TTL_MS = 3 * 60 * 1000; // 3 minutes — keeps live pulls fresh without stalling bursts
const LIVE_PULL_BUDGET_WITH_DB_MS = 2800; // Soft cap when Supabase pool is already healthy
const MAX_TRACK_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days freshness window
const MIN_HEALTHY_POOL_SIZE = 180;
const DB_PAGE_SIZE = 1000;
const MAX_DB_TRACKS = 5000;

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

interface DbCatalogCacheEntry {
  freshTracks: Track[];
  staleTracks: Track[];
  loadedAt: number;
}

interface LiveSliceCacheEntry {
  tracks: Track[];
  loadedAt: number;
}

export interface HybridCatalogResult {
  tracks: Track[];
  source: ChartRunBatchSource;
  dbCount: number;
  liveCount: number;
}

export interface LoadHybridCatalogOptions {
  supabase?: SupabaseClient | null;
  seedHint: string;
  forceLiveRefresh?: boolean;
  queryCount?: number;
  playlistCount?: number;
}

let cachedDbCatalog: DbCatalogCacheEntry | null = null;
let inFlightDbLoad: Promise<DbCatalogCacheEntry> | null = null;

let cachedLiveSlice: LiveSliceCacheEntry | null = null;
let inFlightLiveLoad: Promise<Track[]> | null = null;

export function getCatalogSupabase(): SupabaseClient | null {
  const url = normalizeSupabaseUrl(process.env.EXPO_PUBLIC_SUPABASE_URL);
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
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

async function fetchPaginatedSupabaseRows(
  supabase: SupabaseClient
): Promise<SupabaseTrackRow[]> {
  const allRows: SupabaseTrackRow[] = [];
  let useExtendedColumns = true;

  for (let offset = 0; offset < MAX_DB_TRACKS; offset += DB_PAGE_SIZE) {
    const to = offset + DB_PAGE_SIZE - 1;

    if (useExtendedColumns) {
      const extended = await supabase
        .from('tracks')
        .select(
          'id, spotify_id, deezer_id, title, artist, album_art_url, popularity, album_name, release_year, duration_ms, explicit, preview_url, preview_source, spotify_url, isrc, popularity_source, last_refreshed_at'
        )
        .order('last_refreshed_at', { ascending: false })
        .range(offset, to);

      if (!extended.error && Array.isArray(extended.data)) {
        const page = extended.data as SupabaseTrackRow[];
        allRows.push(...page);
        if (page.length < DB_PAGE_SIZE) break;
        continue;
      }

      // Only fall back to core columns on the first page if 004_infinite_catalog hasn't been applied
      if (offset === 0) {
        useExtendedColumns = false;
      } else {
        break;
      }
    }

    const core = await supabase
      .from('tracks')
      .select(
        'id, spotify_id, title, artist, album_art_url, popularity, album_name, release_year, duration_ms, explicit, preview_url, spotify_url, isrc, popularity_source'
      )
      .range(offset, to);

    if (core.error || !Array.isArray(core.data)) {
      if (core.error && offset === 0) {
        logServerEvent('warn', 'catalog.supabase_tracks_select_failed', {
          code: core.error.code,
          message: core.error.message,
        });
      }
      break;
    }

    const page = core.data as SupabaseTrackRow[];
    allRows.push(...page);
    if (page.length < DB_PAGE_SIZE) break;
  }

  return allRows;
}

async function loadDbCatalog(supabase: SupabaseClient | null): Promise<DbCatalogCacheEntry> {
  if (cachedDbCatalog && Date.now() - cachedDbCatalog.loadedAt < DB_CACHE_TTL_MS) {
    return cachedDbCatalog;
  }

  if (inFlightDbLoad) {
    return inFlightDbLoad;
  }

  const client = supabase ?? getCatalogSupabase();
  if (!client) {
    return { freshTracks: [], staleTracks: [], loadedAt: Date.now() };
  }

  inFlightDbLoad = (async () => {
    try {
      const rows = await fetchPaginatedSupabaseRows(client);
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

      const entry: DbCatalogCacheEntry = {
        freshTracks,
        staleTracks,
        loadedAt: Date.now(),
      };
      if (freshTracks.length > 0 || staleTracks.length > 0) {
        cachedDbCatalog = entry;
      }
      return entry;
    } catch {
      return { freshTracks: [], staleTracks: [], loadedAt: Date.now() };
    }
  })().finally(() => {
    inFlightDbLoad = null;
  });

  return inFlightDbLoad;
}

async function loadLiveSlice(options: {
  seedHint: string;
  forceRefresh: boolean;
  budgetMs: number | null;
  queryCount: number;
  playlistCount: number;
}): Promise<Track[]> {
  const { seedHint, forceRefresh, budgetMs, queryCount, playlistCount } = options;

  if (
    !forceRefresh &&
    cachedLiveSlice &&
    cachedLiveSlice.tracks.length > 0 &&
    Date.now() - cachedLiveSlice.loadedAt < LIVE_SLICE_TTL_MS
  ) {
    return cachedLiveSlice.tracks;
  }

  if (!forceRefresh && inFlightLiveLoad) {
    return inFlightLiveLoad;
  }

  const liveSeed = `${new Date().toISOString().slice(0, 16)}:${seedHint}`;
  const fetchPromise = fetchLiveInfiniteCatalogPool(liveSeed, {
    queryCount,
    playlistCount,
  })
    .then((tracks) => {
      if (tracks.length > 0) {
        cachedLiveSlice = {
          tracks,
          loadedAt: Date.now(),
        };
      }
      return tracks;
    })
    .catch(() => [] as Track[]);

  if (!forceRefresh) {
    inFlightLiveLoad = fetchPromise.finally(() => {
      inFlightLiveLoad = null;
    });
  }

  const activePromise = forceRefresh ? fetchPromise : inFlightLiveLoad!;

  if (budgetMs !== null && budgetMs > 0) {
    const raced = await Promise.race<Track[] | null>([
      activePromise,
      new Promise<null>((resolve) => {
        setTimeout(() => resolve(null), budgetMs);
      }),
    ]);
    if (raced !== null) return raced;
    return cachedLiveSlice?.tracks ?? [];
  }

  return activePromise;
}

/**
 * Unified hybrid track catalog loader shared by Infinite Run (Chart Run) and
 * Friend Duel so both modes draw from:
 *   1. The full paginated Supabase `public.tracks` catalog (no 1,000-row cap)
 *   2. A rolling live multi-era Deezer streaming harvest (mixed in on every fresh window)
 *
 * Deduplicates by both `track.id` and canonical `artist::title`, preferring enriched
 * Supabase rows (Spotify artwork + non-expiring iTunes previews) whenever both contain
 * the same song while adding every newly harvested live track to maximize variety.
 */
export async function loadHybridTrackCatalog(
  options: LoadHybridCatalogOptions
): Promise<HybridCatalogResult> {
  const {
    supabase = null,
    seedHint,
    forceLiveRefresh = false,
    queryCount = 6,
    playlistCount = 8,
  } = options;

  const dbPromise = loadDbCatalog(supabase);
  const dbSnapshot = await dbPromise;

  const hasHealthyDb = dbSnapshot.freshTracks.length >= MIN_HEALTHY_POOL_SIZE;
  const liveTracks = await loadLiveSlice({
    seedHint,
    forceRefresh: forceLiveRefresh,
    budgetMs: hasHealthyDb ? LIVE_PULL_BUDGET_WITH_DB_MS : null,
    queryCount,
    playlistCount,
  });

  const merged: Track[] = [];
  const seenIds = new Set<string>();
  const seenSongKeys = new Set<string>();

  const pushUnique = (track: Track): boolean => {
    const songKey = getTrackSongKey(track);
    if (seenIds.has(track.id) || (track.spotify_id && seenIds.has(track.spotify_id))) {
      return false;
    }
    if (songKey && seenSongKeys.has(songKey)) {
      return false;
    }
    seenIds.add(track.id);
    if (track.spotify_id) seenIds.add(track.spotify_id);
    if (songKey) seenSongKeys.add(songKey);
    merged.push(track);
    return true;
  };

  let dbAdded = 0;
  for (const track of dbSnapshot.freshTracks) {
    if (pushUnique(track)) dbAdded += 1;
  }

  let liveAdded = 0;
  for (const track of liveTracks) {
    if (pushUnique(track)) liveAdded += 1;
  }

  // Only dip into >30d stale DB rows if the combined fresh + live pool is still small
  if (merged.length < MIN_HEALTHY_POOL_SIZE && dbSnapshot.staleTracks.length > 0) {
    for (const track of dbSnapshot.staleTracks) {
      if (pushUnique(track)) dbAdded += 1;
    }
  }

  const source: ChartRunBatchSource =
    dbAdded > 0 && liveAdded > 0
      ? 'hybrid-pool'
      : dbAdded > 0
        ? 'supabase-pool'
        : 'live-deezer';

  return {
    tracks: merged,
    source,
    dbCount: dbAdded,
    liveCount: liveAdded,
  };
}
