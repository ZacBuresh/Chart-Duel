import {
  getCategoryMeta,
  type DailyClash,
  type DuelCategory,
  type Matchup,
  type PopularitySource,
  type Track,
} from './types';

export interface GenerateDailyClashOptions {
  playDate: string;
  category: DuelCategory;
  spotifyClientId?: string;
  spotifyClientSecret?: string;
}

export interface GenerateDailyClashResult {
  clash: DailyClash;
  pipeline: 'spotify-hybrid' | 'deezer-hybrid';
}

interface SpotifyTokenCache {
  token: string;
  expiresAt: number;
  clientId: string;
}

let cachedSpotifyToken: SpotifyTokenCache | null = null;
let lastItunesCallAt = 0;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Deterministic FNV-1a hash + Mulberry32 PRNG so every player gets the same
// randomized deck on a given date + category, while rolling fresh decks daily.
function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createSeededRng(seed: string): () => number {
  let state = hashSeed(seed) || 1;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(items: T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function normalizeKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function isCleanStudioTrack(title: string): boolean {
  const lower = title.toLowerCase();
  return !(
    lower.includes('karaoke') ||
    lower.includes('instrumental') ||
    lower.includes('sped up') ||
    lower.includes('slowed') ||
    lower.includes('tribute to') ||
    lower.includes('originally performed by') ||
    lower.includes('8-bit') ||
    lower.includes('lullaby') ||
    lower.includes('white noise')
  );
}

/**
 * Calibrates Deezer's continuous global streaming rank (0..1,000,000) onto
 * a 1..100 popularity score when Spotify omits or deprecates `track.popularity`.
 */
export function calibrateDeezerRank(rank: number): number {
  if (!Number.isFinite(rank) || rank <= 0) return 0;
  return Math.round(Math.min(100, Math.max(1, rank / 10000)));
}

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function encodeBase64(input: string): string {
  if (typeof btoa === 'function') {
    return btoa(input);
  }
  let output = '';
  for (let i = 0; i < input.length; i += 3) {
    const a = input.charCodeAt(i);
    const b = i + 1 < input.length ? input.charCodeAt(i + 1) : 0;
    const c = i + 2 < input.length ? input.charCodeAt(i + 2) : 0;
    const triplet = (a << 16) | (b << 8) | c;
    output += BASE64_CHARS[(triplet >> 18) & 63];
    output += BASE64_CHARS[(triplet >> 12) & 63];
    output += i + 1 < input.length ? BASE64_CHARS[(triplet >> 6) & 63] : '=';
    output += i + 2 < input.length ? BASE64_CHARS[triplet & 63] : '=';
  }
  return output;
}

async function fetchJsonWithRetry<T>(
  url: string,
  init?: RequestInit,
  timeoutMs = 8000,
  maxRetries = 1
): Promise<T | null> {
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { ...init, signal: controller.signal });
      if (response.status === 429 && attempt < maxRetries) {
        const retryAfterSec = Number(response.headers.get('retry-after') ?? '2');
        const waitMs = Math.min(
          4000,
          Math.max(500, (Number.isFinite(retryAfterSec) ? retryAfterSec : 2) * 1000)
        );
        clearTimeout(timeoutId);
        await sleep(waitMs);
        continue;
      }
      if (!response.ok) return null;
      return (await response.json()) as T;
    } catch {
      if (attempt < maxRetries) {
        await sleep(250);
        continue;
      }
      return null;
    } finally {
      clearTimeout(timeoutId);
    }
  }
  return null;
}

// ============================================================================
// 1. Spotify Web API (Client Credentials + Track Metadata Enrichment)
//    Note: Spotify Dev Mode enforces `limit <= 10` on /v1/search and omits
//    `popularity` and `preview_url` on newer apps, so we use Spotify `limit=1`
//    lookups to attach official Spotify IDs, 640px cover art, album/year/explicit
//    metadata, and Spotify links (plus native `popularity` when present).
// ============================================================================

interface SpotifyImage {
  url: string;
  width?: number;
  height?: number;
}

interface SpotifyTrackRaw {
  id: string;
  name: string;
  popularity?: number | null;
  duration_ms?: number;
  explicit?: boolean;
  preview_url?: string | null;
  external_urls?: { spotify?: string };
  external_ids?: { isrc?: string };
  artists?: { id?: string; name: string }[];
  album?: {
    name?: string;
    release_date?: string;
    images?: SpotifyImage[];
  };
}

interface SpotifySearchResponse {
  tracks?: {
    items?: SpotifyTrackRaw[];
  };
}

async function getSpotifyAccessToken(
  clientId: string,
  clientSecret: string
): Promise<string | null> {
  const now = Date.now();
  if (
    cachedSpotifyToken &&
    cachedSpotifyToken.clientId === clientId &&
    cachedSpotifyToken.expiresAt > now + 60_000
  ) {
    return cachedSpotifyToken.token;
  }

  const credentials = encodeBase64(`${clientId}:${clientSecret}`);
  const data = await fetchJsonWithRetry<{ access_token?: string; expires_in?: number }>(
    'https://accounts.spotify.com/api/token',
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    },
    8000
  );

  if (!data?.access_token) return null;

  cachedSpotifyToken = {
    token: data.access_token,
    expiresAt: now + (data.expires_in ?? 3600) * 1000,
    clientId,
  };
  return data.access_token;
}

async function lookupSpotifyTrack(
  title: string,
  artist: string,
  token: string,
  isrc?: string | null
): Promise<SpotifyTrackRaw | null> {
  if (isrc) {
    const byIsrc = await fetchJsonWithRetry<SpotifySearchResponse>(
      `https://api.spotify.com/v1/search?q=${encodeURIComponent(
        `isrc:${isrc}`
      )}&type=track&limit=1`,
      { headers: { Authorization: `Bearer ${token}` } },
      6000
    );
    const hit = byIsrc?.tracks?.items?.[0];
    if (hit?.id) return hit;
  }

  const cleanTitle = title.replace(/"/g, '').trim();
  const cleanArtist = artist.replace(/"/g, '').trim();
  const q = `track:"${cleanTitle}" artist:"${cleanArtist}"`;
  const exact = await fetchJsonWithRetry<SpotifySearchResponse>(
    `https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=track&limit=1`,
    { headers: { Authorization: `Bearer ${token}` } },
    6000
  );
  const hit = exact?.tracks?.items?.[0];
  if (hit?.id) return hit;

  // Broader fallback search without quotes
  const fallback = await fetchJsonWithRetry<SpotifySearchResponse>(
    `https://api.spotify.com/v1/search?q=${encodeURIComponent(
      `${cleanTitle} ${cleanArtist}`
    )}&type=track&limit=1`,
    { headers: { Authorization: `Bearer ${token}` } },
    6000
  );
  return fallback?.tracks?.items?.[0] ?? null;
}

// ============================================================================
// 2. Deezer Public Charts & Curated Playlists (Live Pool + Global Rank)
// ============================================================================

interface DeezerTrackRaw {
  id: number;
  title?: string;
  title_short?: string;
  duration?: number;
  rank?: number;
  explicit_lyrics?: boolean;
  preview?: string;
  link?: string;
  isrc?: string;
  release_date?: string;
  artist?: { id?: number; name?: string };
  album?: {
    title?: string;
    cover_big?: string;
    cover_xl?: string;
    cover_medium?: string;
  };
}

interface DeezerListResponse {
  data?: DeezerTrackRaw[];
}

interface DeezerPlaylistRaw {
  id: number;
  title?: string;
  nb_tracks?: number;
}

interface DeezerPlaylistSearchResponse {
  data?: DeezerPlaylistRaw[];
}

const DEEZER_GENRE_IDS: Record<DuelCategory, number[]> = {
  general: [0],
  pop: [132],
  rap: [116],
  rock: [152, 85],
};

const DEEZER_PLAYLIST_QUERIES: Record<DuelCategory, string[]> = {
  general: ['top global hits', 'biggest songs of all time', 'billboard hot 100', 'top 50 worldwide'],
  pop: ['top pop hits', 'pop classics', 'best pop songs', 'pop hits 2020s'],
  rap: ['rap hits', 'hip hop classics', 'best rap songs', 'top hip hop'],
  rock: ['classic rock hits', 'greatest rock songs', 'rock anthems', 'alternative rock hits'],
};

export async function fetchFreshDeezerPreview(deezerId: number): Promise<string | null> {
  if (!Number.isInteger(deezerId) || deezerId <= 0) return null;
  const track = await fetchJsonWithRetry<DeezerTrackRaw>(
    `https://api.deezer.com/track/${deezerId}`,
    undefined,
    6000,
    1
  );
  return track?.preview?.trim() || null;
}

async function fetchLiveCatalogPool(
  category: DuelCategory,
  rng: () => number
): Promise<DeezerTrackRaw[]> {
  const genreIds = DEEZER_GENRE_IDS[category];
  const playlistQueries = seededShuffle(DEEZER_PLAYLIST_QUERIES[category], rng).slice(0, 2);

  // Fetch official live genre charts + search for top public playlists in this genre
  const [chartResponses, playlistSearchResponses] = await Promise.all([
    Promise.all(
      genreIds.map((genreId) =>
        fetchJsonWithRetry<DeezerListResponse>(
          `https://api.deezer.com/chart/${genreId}/tracks?limit=50`,
          undefined,
          7000
        )
      )
    ),
    Promise.all(
      playlistQueries.map((query) =>
        fetchJsonWithRetry<DeezerPlaylistSearchResponse>(
          `https://api.deezer.com/search/playlist?q=${encodeURIComponent(query)}&limit=6`,
          undefined,
          7000
        )
      )
    ),
  ]);

  // Pick up to 3 rich playlists from the search results using today's seeded RNG
  const candidatePlaylists: DeezerPlaylistRaw[] = [];
  const seenPlaylistIds = new Set<number>();
  for (const res of playlistSearchResponses) {
    for (const pl of res?.data ?? []) {
      if (pl?.id && (pl.nb_tracks ?? 0) >= 20 && !seenPlaylistIds.has(pl.id)) {
        seenPlaylistIds.add(pl.id);
        candidatePlaylists.push(pl);
      }
    }
  }

  const chosenPlaylists = seededShuffle(candidatePlaylists, rng).slice(0, 3);
  const playlistTrackResponses = await Promise.all(
    chosenPlaylists.map((pl) =>
      fetchJsonWithRetry<DeezerListResponse>(
        `https://api.deezer.com/playlist/${pl.id}/tracks?limit=40`,
        undefined,
        7000
      )
    )
  );

  const collected: DeezerTrackRaw[] = [];
  for (const res of [...chartResponses, ...playlistTrackResponses]) {
    for (const item of res?.data ?? []) {
      if (item?.id && (item.title_short || item.title) && item.artist?.name) {
        collected.push(item);
      }
    }
  }
  return collected;
}

// ============================================================================
// 3. Apple iTunes Search API (Non-Expiring 30s Audio Previews & Metadata)
// ============================================================================

interface ItunesTrackRaw {
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  releaseDate?: string;
  previewUrl?: string;
  artworkUrl100?: string;
}

interface ItunesSearchResponse {
  results?: ItunesTrackRaw[];
}

async function lookupItunesTrack(
  title: string,
  primaryArtist: string
): Promise<ItunesTrackRaw | null> {
  // Light spacing keeps bursts below Apple's ~20 calls/min per-IP rate limit
  const now = Date.now();
  const waitMs = Math.max(0, 220 - (now - lastItunesCallAt));
  lastItunesCallAt = now + waitMs;
  if (waitMs > 0) {
    await sleep(waitMs);
  }

  const term = `${primaryArtist} ${title}`;
  const data = await fetchJsonWithRetry<ItunesSearchResponse>(
    `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=3`,
    undefined,
    5000,
    0
  );
  if (!data?.results?.length) return null;

  const targetTitle = normalizeKey(title);
  const exact = data.results.find(
    (item) => item.previewUrl && normalizeKey(item.trackName ?? '') === targetTitle
  );
  return exact ?? data.results.find((item) => Boolean(item.previewUrl)) ?? data.results[0] ?? null;
}

export async function lookupItunesPreviewUrl(
  title: string,
  artist: string
): Promise<string | null> {
  const cleanTitle = title.trim();
  const cleanArtist = artist.trim();
  if (!cleanTitle || !cleanArtist) return null;
  const primaryArtist = cleanArtist.split(/,|&|\bfeat\.?\b|\bft\.?\b/i)[0]?.trim() || cleanArtist;
  const hit = await lookupItunesTrack(cleanTitle, primaryArtist);
  return hit?.previewUrl?.trim() || null;
}

// ============================================================================
// 4. Hybrid Enrichment + Bounded-Concurrency 11-Track Deck Assembly
// ============================================================================

async function enrichCandidateTrack(
  raw: DeezerTrackRaw,
  spotifyToken: string | null
): Promise<Track | null> {
  const baseTitle = (raw.title_short || raw.title || '').trim();
  const baseArtist = (raw.artist?.name || '').trim();
  if (!baseTitle || !baseArtist || !isCleanStudioTrack(baseTitle)) return null;

  const deezerPop = typeof raw.rank === 'number' ? calibrateDeezerRank(raw.rank) : 0;

  // Enrich with Spotify Web API (official 640px artwork, album/year/explicit, Spotify URL, and popularity if present)
  const sp = spotifyToken
    ? await lookupSpotifyTrack(baseTitle, baseArtist, spotifyToken, raw.isrc)
    : null;

  const spotifyPop =
    typeof sp?.popularity === 'number' && Number.isFinite(sp.popularity) && sp.popularity > 0
      ? Math.round(Math.min(100, Math.max(1, sp.popularity)))
      : null;

  let popularity: number;
  let popularitySource: PopularitySource;

  if (spotifyPop !== null) {
    popularity = spotifyPop;
    popularitySource = 'spotify';
  } else if (deezerPop > 0) {
    popularity = deezerPop;
    popularitySource = sp ? 'hybrid' : 'deezer';
  } else {
    return null;
  }

  // Prioritize non-expiring Apple iTunes previews (Deezer signed `hdnea` URLs expire into HTTP 403)
  let previewUrl: string | null = sp?.preview_url || null;
  let previewSource: 'itunes' | 'spotify' | 'deezer' | null = previewUrl ? 'spotify' : null;
  let albumArtUrl =
    sp?.album?.images?.[0]?.url ||
    raw.album?.cover_big ||
    raw.album?.cover_xl ||
    raw.album?.cover_medium ||
    '';
  let releaseYear = sp?.album?.release_date?.slice(0, 4) || raw.release_date?.slice(0, 4);

  if (!previewUrl || !albumArtUrl || !releaseYear) {
    const itunes = await lookupItunesTrack(baseTitle, baseArtist);
    if (!previewUrl && itunes?.previewUrl) {
      previewUrl = itunes.previewUrl;
      previewSource = 'itunes';
    }
    if (!albumArtUrl && itunes?.artworkUrl100) {
      albumArtUrl = itunes.artworkUrl100.replace('100x100bb', '600x600bb');
    }
    if (!releaseYear && itunes?.releaseDate) {
      releaseYear = itunes.releaseDate.slice(0, 4);
    }
  }

  // Fallback to Deezer preview + store `deezer_id` so the client can refresh if its token expires
  if (!previewUrl && raw.preview) {
    previewUrl = raw.preview;
    previewSource = 'deezer';
  }

  if (!albumArtUrl) return null;

  const finalArtists = sp?.artists?.length
    ? sp.artists.map((a) => a.name).filter(Boolean).join(', ')
    : baseArtist;

  return {
    id: sp?.id ? `sp_${sp.id}` : `dz_${raw.id}`,
    spotify_id: sp?.id ?? `dz_${raw.id}`,
    title: sp?.name?.trim() || baseTitle,
    artist: finalArtists,
    album_art_url: albumArtUrl,
    popularity,
    album_name: sp?.album?.name ?? raw.album?.title,
    release_year: releaseYear && /^\d{4}$/.test(releaseYear) ? releaseYear : undefined,
    duration_ms: sp?.duration_ms ?? (raw.duration ? raw.duration * 1000 : undefined),
    explicit: Boolean(sp?.explicit ?? raw.explicit_lyrics),
    preview_url: previewUrl,
    preview_source: previewSource,
    deezer_id: raw.id,
    spotify_url: sp?.id ? (sp.external_urls?.spotify ?? `https://open.spotify.com/track/${sp.id}`) : null,
    isrc: sp?.external_ids?.isrc ?? raw.isrc ?? null,
    popularity_source: popularitySource,
  };
}

const DECK_TRACK_COUNT = 11;
const MAX_CANDIDATES_TO_ENRICH = 40;

function interleaveByPopularity<T>(items: readonly T[], getPopularity: (item: T) => number): T[] {
  const buckets = new Map<number, T[]>();
  for (const item of items) {
    const pop = getPopularity(item);
    const list = buckets.get(pop);
    if (list) {
      list.push(item);
    } else {
      buckets.set(pop, [item]);
    }
  }

  const queues = Array.from(buckets.values());
  const interleaved: T[] = [];
  let layer = 0;
  let added = true;
  while (added) {
    added = false;
    for (const queue of queues) {
      if (layer < queue.length) {
        interleaved.push(queue[layer]);
        added = true;
      }
    }
    layer += 1;
  }
  return interleaved;
}

/**
 * Maximum number of tracks usable in a deck of `deckTrackCount` tracks where no
 * single popularity appears more than ceil(deckTrackCount / 2) times (the exact
 * necessary and sufficient condition for ordering without adjacent equal values).
 */
export function countFeasibleDeckTracks(
  tracks: readonly Track[],
  deckTrackCount = DECK_TRACK_COUNT
): number {
  const maxPerPopularity = Math.ceil(deckTrackCount / 2);
  const counts = new Map<number, number>();
  let usable = 0;
  for (const track of tracks) {
    const current = counts.get(track.popularity) ?? 0;
    if (current < maxPerPopularity) {
      counts.set(track.popularity, current + 1);
      usable += 1;
    }
  }
  return usable;
}

async function enrichCandidatesBounded(
  candidates: DeezerTrackRaw[],
  spotifyToken: string | null,
  targetCount = 12,
  concurrency = 3
): Promise<Track[]> {
  const results: Track[] = [];
  let cursor = 0;

  async function worker(): Promise<void> {
    while (
      cursor < candidates.length &&
      countFeasibleDeckTracks(results, DECK_TRACK_COUNT) < targetCount
    ) {
      const idx = cursor;
      cursor += 1;
      const track = await enrichCandidateTrack(candidates[idx], spotifyToken);
      if (track) {
        results.push(track);
      }
    }
  }

  const workerCount = Math.min(concurrency, candidates.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

function dedupeCandidates(items: DeezerTrackRaw[], rng: () => number): DeezerTrackRaw[] {
  // Prefer well-known tracks with real previews and healthy rank (avoid obscure low-rank noise)
  const sortedPool = seededShuffle(items, rng);
  const seenTitles = new Set<string>();
  const seenArtists = new Set<string>();
  const highQualityUniqueArtist: DeezerTrackRaw[] = [];
  const otherUniqueArtist: DeezerTrackRaw[] = [];

  for (const item of sortedPool) {
    const title = (item.title_short || item.title || '').trim();
    const artist = (item.artist?.name || '').trim();
    if (!title || !artist || !isCleanStudioTrack(title)) continue;

    const titleKey = `${normalizeKey(artist)}::${normalizeKey(title)}`;
    const artistKey = normalizeKey(artist);
    if (seenTitles.has(titleKey) || seenArtists.has(artistKey)) continue;

    seenTitles.add(titleKey);
    seenArtists.add(artistKey);

    const hasPreview = Boolean(item.preview);
    const pop = calibrateDeezerRank(item.rank ?? 0);
    if (hasPreview && pop >= 35) {
      highQualityUniqueArtist.push(item);
    } else if (pop > 0) {
      otherUniqueArtist.push(item);
    }
  }

  return [
    ...interleaveByPopularity(highQualityUniqueArtist, (item) => calibrateDeezerRank(item.rank ?? 0)),
    ...interleaveByPopularity(otherUniqueArtist, (item) => calibrateDeezerRank(item.rank ?? 0)),
  ];
}

export function orderTracksForVariedMatchups(
  tracks: readonly Track[],
  rng: () => number,
  deckTrackCount = DECK_TRACK_COUNT
): Track[] {
  const withPreview = interleaveByPopularity(
    seededShuffle(
      tracks.filter((t) => Boolean(t.preview_url)),
      rng
    ),
    (t) => t.popularity
  );
  const withoutPreview = interleaveByPopularity(
    seededShuffle(
      tracks.filter((t) => !t.preview_url),
      rng
    ),
    (t) => t.popularity
  );

  // Select `deckTrackCount` tracks while capping any single popularity at ceil(N / 2)
  // so a tie-free ordering is mathematically guaranteed to exist.
  const maxPerPopularity = Math.ceil(deckTrackCount / 2);
  const selected: Track[] = [];
  const selectedCounts = new Map<number, number>();
  for (const track of [...withPreview, ...withoutPreview]) {
    const count = selectedCounts.get(track.popularity) ?? 0;
    if (count >= maxPerPopularity) continue;
    selected.push(track);
    selectedCounts.set(track.popularity, count + 1);
    if (selected.length >= deckTrackCount) break;
  }

  if (selected.length < deckTrackCount) {
    throw new Error(
      `Unable to select ${deckTrackCount} tracks with distinct adjacent popularity ratings.`
    );
  }

  // Order tracks using a frequency-invariant placement so 2 songs with the same
  // popularity rating can NEVER appear next to each other.
  const ordered: Track[] = [];
  const remaining = seededShuffle(selected, rng);
  const counts = new Map<number, number>();
  for (const track of remaining) {
    counts.set(track.popularity, (counts.get(track.popularity) ?? 0) + 1);
  }

  while (remaining.length > 0) {
    const prevPop = ordered.length > 0 ? ordered[ordered.length - 1].popularity : null;
    const halfFloor = Math.floor(remaining.length / 2);

    let forcedPop: number | null = null;
    for (const [pop, count] of counts.entries()) {
      if (count > halfFloor) {
        forcedPop = pop;
        break;
      }
    }

    let nextIdx = -1;
    if (forcedPop !== null) {
      if (forcedPop === prevPop) {
        throw new Error('Cannot order tracks without adjacent equal popularity ratings.');
      }
      nextIdx = remaining.findIndex((t) => t.popularity === forcedPop);
    } else if (prevPop === null) {
      nextIdx = 0;
    } else {
      const distinctIdx = remaining.findIndex((t) => Math.abs(t.popularity - prevPop) >= 2);
      const nonEqualIdx = remaining.findIndex((t) => t.popularity !== prevPop);
      nextIdx = distinctIdx >= 0 ? distinctIdx : nonEqualIdx;
    }

    if (nextIdx < 0) {
      throw new Error('Cannot order tracks without adjacent equal popularity ratings.');
    }

    const [chosen] = remaining.splice(nextIdx, 1);
    const nextCount = (counts.get(chosen.popularity) ?? 1) - 1;
    if (nextCount <= 0) {
      counts.delete(chosen.popularity);
    } else {
      counts.set(chosen.popularity, nextCount);
    }
    ordered.push(chosen);
  }

  for (let i = 0; i < ordered.length - 1; i += 1) {
    if (ordered[i].popularity === ordered[i + 1].popularity) {
      throw new Error('Ordered deck violated non-adjacent popularity invariant.');
    }
  }

  return ordered;
}

function buildMatchups(tracks: Track[]): Matchup[] {
  const matchups: Matchup[] = [];
  for (let i = 0; i < tracks.length - 1; i += 1) {
    const trackA = tracks[i];
    const trackB = tracks[i + 1];
    if (trackA.popularity === trackB.popularity) {
      throw new Error('Adjacent matchup tracks cannot share the same popularity rating.');
    }
    matchups.push({
      card_index: i,
      track_a: trackA,
      track_b: trackB,
      correct_direction: trackB.popularity > trackA.popularity ? 'UP' : 'DOWN',
    });
  }
  return matchups;
}

/**
 * Generates today's randomized 10-matchup Daily Clash for a category:
 * 1. Pulls a live genre-specific track pool from Deezer Charts + Curated Playlists
 *    (guaranteed recognizable tracks and continuous global rank).
 * 2. Enriches selected tracks via Spotify Web API (`limit=1`) with bounded concurrency
 *    for official 640px album artwork, album/year/explicit metadata, and Spotify links.
 * 3. Prioritizes Apple iTunes Search API for non-expiring 30s audio previews, falling
 *    back to Deezer preview + `deezer_id` (refreshable on demand via `/api/preview-refresh`).
 */
export async function generateDailyClash(
  options: GenerateDailyClashOptions
): Promise<GenerateDailyClashResult> {
  const { playDate, category, spotifyClientId, spotifyClientSecret } = options;
  const rng = createSeededRng(`${playDate}:${category}:v2`);
  const categoryMeta = getCategoryMeta(category);

  const [spotifyToken, catalogPool] = await Promise.all([
    spotifyClientId && spotifyClientSecret
      ? getSpotifyAccessToken(spotifyClientId, spotifyClientSecret)
      : Promise.resolve(null),
    fetchLiveCatalogPool(category, rng),
  ]);

  const candidates = dedupeCandidates(catalogPool, rng).slice(0, MAX_CANDIDATES_TO_ENRICH);
  const validTracks = await enrichCandidatesBounded(candidates, spotifyToken, 12, 3);

  if (countFeasibleDeckTracks(validTracks, DECK_TRACK_COUNT) < DECK_TRACK_COUNT) {
    throw new Error(
      `Unable to assemble a full 10-matchup deck for ${categoryMeta.label} on ${playDate}.`
    );
  }

  const ordered = orderTracksForVariedMatchups(validTracks, rng);
  const spotifyMatchedCount = ordered.filter((t) => Boolean(t.spotify_url)).length;
  const pipeline: 'spotify-hybrid' | 'deezer-hybrid' =
    spotifyToken && spotifyMatchedCount > 0 ? 'spotify-hybrid' : 'deezer-hybrid';

  return {
    clash: {
      id: `${playDate}_${category}`,
      play_date: playDate,
      category,
      theme_title: categoryMeta.label,
      matchups: buildMatchups(ordered),
    },
    pipeline,
  };
}
