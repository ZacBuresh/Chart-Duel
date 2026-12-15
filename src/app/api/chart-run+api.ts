import { loadHybridTrackCatalog } from '../../../services/catalogServer';
import {
  CHART_RUN_BATCH_SIZE,
  fetchFreshDeezerPreview,
  lookupItunesPreviewUrl,
  selectDifficultyChainedTracks,
} from '../../../services/musicPipeline';
import { captureServerException, logServerEvent } from '../../../services/serverMonitoring';
import {
  isExpiredDeezerPreviewUrl,
  type ChartRunBatchRequest,
  type ChartRunBatchResponse,
  type Matchup,
  type Track,
} from '../../../services/types';

const MAX_BATCH_SIZE = 20;
const MAX_EXCLUDE_IDS = 1000;
const MAX_RECENT_IDS = 500;
const MAX_RECENT_ARTISTS = 20;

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

    let catalog = await loadHybridTrackCatalog({
      seedHint: `${runId}:${startRound}`,
    });

    // If a player has survived deep enough (or played enough recent runs) to nearly exhaust
    // unseen tracks in the current hybrid pool, force a fresh live streaming harvest.
    const excludeRunSet = new Set(excludeRunTrackIds);
    const recentSet = new Set(recentTrackIds);
    const remainingUnplayed = catalog.tracks.filter(
      (t) => !excludeRunSet.has(t.id) && !excludeRunSet.has(t.spotify_id)
    ).length;
    const remainingUnseen = catalog.tracks.filter(
      (t) =>
        !excludeRunSet.has(t.id) &&
        !excludeRunSet.has(t.spotify_id) &&
        !recentSet.has(t.id) &&
        !recentSet.has(t.spotify_id)
    ).length;

    if (remainingUnplayed < batchSize + 10 || (startRound === 0 && remainingUnseen < 80)) {
      catalog = await loadHybridTrackCatalog({
        seedHint: `${runId}:refill:${startRound}`,
        forceLiveRefresh: true,
        queryCount: 8,
        playlistCount: 10,
      });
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
