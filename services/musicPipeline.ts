import {
  isEnglishPlaylistTitle,
  isEnglishTrack,
  isNonEnglishGenre,
} from './englishFilter';
import {
  getCategoryMeta,
  type ChartRunDifficultyTier,
  type DailyClash,
  type Direction,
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
// 2. US-Only Track Discovery: Apple iTunes US Charts + US Deezer Playlists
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
  // Optional metadata attached when seeded from Apple Music US Top Songs RSS
  _itunesGenre?: string;
  _itunesPreviewUrl?: string;
  _itunesArtworkUrl?: string;
  _itunesReleaseDate?: string;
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

interface AppleRssEntryRaw {
  'im:name'?: { label?: string };
  'im:artist'?: { label?: string };
  'im:collection'?: { 'im:name'?: { label?: string } };
  'im:image'?: { label?: string }[];
  'im:releaseDate'?: { label?: string };
  category?: { attributes?: { label?: string } };
  link?:
    | { attributes?: { rel?: string; href?: string } }
    | { attributes?: { rel?: string; href?: string } }[];
}

interface AppleRssResponse {
  feed?: {
    entry?: AppleRssEntryRaw[];
  };
}

// Apple iTunes US Top Songs RSS genre IDs (US storefront only)
const APPLE_US_RSS_GENRES: Record<DuelCategory, string[]> = {
  general: [''],
  pop: ['14'],
  rap: ['18'],
  rock: ['21', '20'], // Rock + Alternative
};

// US-focused multi-era Deezer playlist queries (never global/worldwide/latin)
const DEEZER_PLAYLIST_QUERIES: Record<DuelCategory, string[]> = {
  general: [
    'billboard hot 100',
    'top 50 usa',
    'us top hits',
    'american greatest hits',
    '90s us hits',
    '2000s billboard hits',
  ],
  pop: [
    'us pop hits',
    'billboard pop hits',
    'american pop classics',
    '2010s us pop hits',
    'pop hits usa',
  ],
  rap: [
    'us rap hits',
    'billboard hip hop',
    'american hip hop classics',
    '90s us hip hop',
    'us trap hits',
  ],
  rock: [
    'classic rock usa',
    'american rock anthems',
    'billboard rock hits',
    '90s grunge rock',
    '80s classic rock hits',
  ],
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

async function lookupDeezerTrack(title: string, artist: string): Promise<DeezerTrackRaw | null> {
  const cleanTitle = title.replace(/"/g, '').trim();
  const primaryArtist =
    artist
      .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)[0]
      ?.replace(/"/g, '')
      .trim() || artist.replace(/"/g, '').trim();

  const exactQuery = `artist:"${primaryArtist}" track:"${cleanTitle}"`;
  const exact = await fetchJsonWithRetry<DeezerListResponse>(
    `https://api.deezer.com/search?q=${encodeURIComponent(exactQuery)}&limit=3`,
    undefined,
    5000,
    0
  );
  const exactHit = exact?.data?.find((item) => item?.id && (item.rank ?? 0) > 0);
  if (exactHit) return exactHit;

  const fallback = await fetchJsonWithRetry<DeezerListResponse>(
    `https://api.deezer.com/search?q=${encodeURIComponent(`${primaryArtist} ${cleanTitle}`)}&limit=3`,
    undefined,
    5000,
    0
  );
  const targetTitle = normalizeKey(cleanTitle);
  const targetArtist = normalizeKey(primaryArtist);
  const matchesArtist = (item: DeezerTrackRaw) => {
    const candidateArtist = normalizeKey(item.artist?.name ?? '');
    return (
      Boolean(candidateArtist) &&
      (candidateArtist.includes(targetArtist) || targetArtist.includes(candidateArtist))
    );
  };
  return (
    fallback?.data?.find(
      (item) =>
        item?.id &&
        (item.rank ?? 0) > 0 &&
        matchesArtist(item) &&
        normalizeKey(item.title_short || item.title || '') === targetTitle
    ) ??
    fallback?.data?.find((item) => item?.id && (item.rank ?? 0) > 0 && matchesArtist(item)) ??
    null
  );
}

async function fetchAppleUsChartCandidates(category: DuelCategory): Promise<DeezerTrackRaw[]> {
  const genres = APPLE_US_RSS_GENRES[category];
  const limit = genres.length > 1 ? 50 : 100;

  const responses = await Promise.all(
    genres.map((genreId) => {
      const genreSegment = genreId ? `/genre=${genreId}` : '';
      return fetchJsonWithRetry<AppleRssResponse>(
        `https://itunes.apple.com/us/rss/topsongs/limit=${limit}${genreSegment}/json`,
        undefined,
        6000,
        0
      );
    })
  );

  const collected: DeezerTrackRaw[] = [];
  for (const res of responses) {
    const entries = res?.feed?.entry ?? [];
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      const title = entry?.['im:name']?.label?.trim();
      const artist = entry?.['im:artist']?.label?.trim();
      if (!title || !artist || !isCleanStudioTrack(title)) continue;

      const albumName = entry?.['im:collection']?.['im:name']?.label?.trim();
      const genre = entry?.category?.attributes?.label?.trim();
      if (
        !isEnglishTrack({
          title,
          artist,
          albumName,
          genre,
        })
      ) {
        continue;
      }

      const links = Array.isArray(entry?.link)
        ? entry.link
        : entry?.link
          ? [entry.link]
          : [];
      const previewUrl = links.find((l) => l?.attributes?.rel === 'enclosure')?.attributes?.href;
      const images = entry?.['im:image'] ?? [];
      const rawArt = images[images.length - 1]?.label;
      const artworkUrl = rawArt ? rawArt.replace(/\d+x\d+bb/i, '600x600bb') : undefined;
      const releaseDate = entry?.['im:releaseDate']?.label;

      // Placeholder rank from US chart position (replaced by live Deezer rank during enrichment)
      const estimatedRank = Math.max(450000, 960000 - i * 4500);
      collected.push({
        id: 0,
        title,
        title_short: title,
        rank: estimatedRank,
        preview: previewUrl,
        release_date: releaseDate,
        artist: { name: artist },
        album: {
          title: albumName,
          cover_big: artworkUrl,
        },
        _itunesGenre: genre,
        _itunesPreviewUrl: previewUrl,
        _itunesArtworkUrl: artworkUrl,
        _itunesReleaseDate: releaseDate,
      });
    }
  }
  return collected;
}

async function fetchLiveCatalogPool(
  category: DuelCategory,
  rng: () => number
): Promise<DeezerTrackRaw[]> {
  const playlistQueries = seededShuffle(DEEZER_PLAYLIST_QUERIES[category], rng).slice(0, 3);

  // Pull official Apple Music US charts + US-focused English Deezer playlists
  // (never Deezer's France/global /chart/ endpoints)
  const [appleUsTracks, playlistSearchResponses] = await Promise.all([
    fetchAppleUsChartCandidates(category),
    Promise.all(
      playlistQueries.map((query) =>
        fetchJsonWithRetry<DeezerPlaylistSearchResponse>(
          `https://api.deezer.com/search/playlist?q=${encodeURIComponent(query)}&limit=8`,
          undefined,
          7000
        )
      )
    ),
  ]);

  // Pick up to 4 English-titled playlists from the search results using today's seeded RNG
  const candidatePlaylists: DeezerPlaylistRaw[] = [];
  const seenPlaylistIds = new Set<number>();
  for (const res of playlistSearchResponses) {
    for (const pl of res?.data ?? []) {
      if (
        pl?.id &&
        (pl.nb_tracks ?? 0) >= 20 &&
        !seenPlaylistIds.has(pl.id) &&
        isEnglishPlaylistTitle(pl.title ?? '')
      ) {
        seenPlaylistIds.add(pl.id);
        candidatePlaylists.push(pl);
      }
    }
  }

  const chosenPlaylists = seededShuffle(candidatePlaylists, rng).slice(0, 4);
  const playlistTrackResponses = await Promise.all(
    chosenPlaylists.map((pl) =>
      fetchJsonWithRetry<DeezerListResponse>(
        `https://api.deezer.com/playlist/${pl.id}/tracks?limit=45`,
        undefined,
        7000
      )
    )
  );

  const collected: DeezerTrackRaw[] = [...appleUsTracks];
  for (const res of playlistTrackResponses) {
    for (const item of res?.data ?? []) {
      const title = (item?.title_short || item?.title || '').trim();
      const artist = (item?.artist?.name || '').trim();
      if (!item?.id || !title || !artist) continue;
      if (
        !isEnglishTrack({
          title,
          artist,
          albumName: item.album?.title,
          isrc: item.isrc,
        })
      ) {
        continue;
      }
      collected.push(item);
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
  primaryGenreName?: string;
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
    `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=US&entity=song&limit=3`,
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
  rawInput: DeezerTrackRaw,
  spotifyToken: string | null
): Promise<Track | null> {
  const initialTitle = (rawInput.title_short || rawInput.title || '').trim();
  const initialArtist = (rawInput.artist?.name || '').trim();
  if (!initialTitle || !initialArtist || !isCleanStudioTrack(initialTitle)) return null;

  if (
    !isEnglishTrack({
      title: initialTitle,
      artist: initialArtist,
      albumName: rawInput.album?.title,
      isrc: rawInput.isrc,
      genre: rawInput._itunesGenre,
    })
  ) {
    return null;
  }

  // If this candidate came from Apple Music US RSS (id === 0), resolve its live Deezer rank + ISRC
  let raw = rawInput;
  if (rawInput.id === 0) {
    const dz = await lookupDeezerTrack(initialTitle, initialArtist);
    if (dz?.id) {
      raw = {
        ...dz,
        _itunesGenre: rawInput._itunesGenre,
        _itunesPreviewUrl: rawInput._itunesPreviewUrl,
        _itunesArtworkUrl: rawInput._itunesArtworkUrl,
        _itunesReleaseDate: rawInput._itunesReleaseDate,
      };
    }
  }

  const baseTitle = (raw.title_short || raw.title || initialTitle).trim();
  const baseArtist = (raw.artist?.name || initialArtist).trim();
  if (!baseTitle || !baseArtist || !isCleanStudioTrack(baseTitle)) return null;

  const deezerPop = raw.id > 0 && typeof raw.rank === 'number' ? calibrateDeezerRank(raw.rank) : 0;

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

  // Prioritize non-expiring Apple iTunes US previews (and verify US primaryGenreName)
  let previewUrl: string | null = raw._itunesPreviewUrl || sp?.preview_url || null;
  let previewSource: 'itunes' | 'spotify' | 'deezer' | null = raw._itunesPreviewUrl
    ? 'itunes'
    : sp?.preview_url
      ? 'spotify'
      : null;
  let albumArtUrl =
    sp?.album?.images?.[0]?.url ||
    raw.album?.cover_big ||
    raw.album?.cover_xl ||
    raw.album?.cover_medium ||
    raw._itunesArtworkUrl ||
    '';
  let releaseYear =
    sp?.album?.release_date?.slice(0, 4) ||
    raw.release_date?.slice(0, 4) ||
    raw._itunesReleaseDate?.slice(0, 4);
  let itunesGenre = raw._itunesGenre ?? null;

  if (!previewUrl || !albumArtUrl || !releaseYear || !itunesGenre) {
    const itunes = await lookupItunesTrack(baseTitle, baseArtist);
    if (itunes?.primaryGenreName) {
      itunesGenre = itunes.primaryGenreName;
      if (isNonEnglishGenre(itunesGenre)) {
        return null;
      }
    }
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

  const finalTitle = sp?.name?.trim() || baseTitle;
  const finalArtists = sp?.artists?.length
    ? sp.artists.map((a) => a.name).filter(Boolean).join(', ')
    : baseArtist;
  const finalAlbumName = sp?.album?.name ?? raw.album?.title;
  const finalIsrc = sp?.external_ids?.isrc ?? raw.isrc ?? null;

  // Final English-only verification across canonicalized Spotify/Deezer/iTunes metadata
  if (
    !isEnglishTrack({
      title: finalTitle,
      artist: finalArtists,
      albumName: finalAlbumName,
      isrc: finalIsrc,
      genre: itunesGenre,
    })
  ) {
    return null;
  }

  const fallbackId = raw.id > 0 ? `dz_${raw.id}` : `us_${hashSeed(`${finalArtists}::${finalTitle}`)}`;

  return {
    id: sp?.id ? `sp_${sp.id}` : fallbackId,
    spotify_id: sp?.id ?? fallbackId,
    title: finalTitle,
    artist: finalArtists,
    album_art_url: albumArtUrl,
    popularity,
    album_name: finalAlbumName,
    release_year: releaseYear && /^\d{4}$/.test(releaseYear) ? releaseYear : undefined,
    duration_ms: sp?.duration_ms ?? (raw.duration ? raw.duration * 1000 : undefined),
    explicit: Boolean(sp?.explicit ?? raw.explicit_lyrics),
    preview_url: previewUrl,
    preview_source: previewSource,
    deezer_id: raw.id > 0 ? raw.id : null,
    spotify_url: sp?.id ? (sp.external_urls?.spotify ?? `https://open.spotify.com/track/${sp.id}`) : null,
    isrc: finalIsrc,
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
    if (
      !isEnglishTrack({
        title,
        artist,
        albumName: item.album?.title,
        isrc: item.isrc,
        genre: item._itunesGenre,
      })
    ) {
      continue;
    }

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
  const rng = createSeededRng(`${playDate}:${category}:v3-en`);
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

// ============================================================================
// 5. Chart Run — Infinite Survival: Shrinking-Delta Selector & Broad Pool
// ============================================================================

export const CHART_RUN_BATCH_SIZE = 15;
export const CHART_RUN_PREFETCH_THRESHOLD = 5;
const CHART_RUN_ARTIST_COOLDOWN = 10;

export const CHART_RUN_DIFFICULTY_TIERS: readonly ChartRunDifficultyTier[] = [
  { id: 'warmup', minRound: 0, minDelta: 30, maxDelta: 39 },
  { id: 'rising', minRound: 8, minDelta: 22, maxDelta: 32 },
  { id: 'veteran', minRound: 18, minDelta: 14, maxDelta: 25 },
  { id: 'tight', minRound: 30, minDelta: 8, maxDelta: 15 },
  { id: 'razor', minRound: 45, minDelta: 4, maxDelta: 8 },
  { id: 'sudden', minRound: 64, minDelta: 1, maxDelta: 4 },
] as const;

export function getDifficultyTierForRound(roundIndex: number): ChartRunDifficultyTier {
  const safeRound = Math.max(0, Math.floor(roundIndex));
  for (let i = CHART_RUN_DIFFICULTY_TIERS.length - 1; i >= 0; i -= 1) {
    if (safeRound >= CHART_RUN_DIFFICULTY_TIERS[i].minRound) {
      return CHART_RUN_DIFFICULTY_TIERS[i];
    }
  }
  return CHART_RUN_DIFFICULTY_TIERS[0];
}

export function getPrimaryArtistKey(artist: string): string {
  const primary = artist.split(/,|&|\bfeat\.?\b|\bft\.?\b|\bx\b/i)[0] ?? artist;
  return normalizeKey(primary);
}

function getTrackSongKey(track: Pick<Track, 'title' | 'artist'>): string {
  return `${getPrimaryArtistKey(track.artist)}::${normalizeKey(track.title)}`;
}

export interface SelectDifficultyChainedOptions {
  pool: readonly Track[];
  startRound: number;
  batchSize?: number;
  anchorTrack: Track | null;
  excludeRunTrackIds?: Iterable<string>;
  recentTrackIds?: Iterable<string>;
  recentArtists?: readonly string[];
  seed: string;
}

export interface SelectDifficultyChainedResult {
  matchups: Matchup[];
  nextAnchor: Track | null;
}

function deltaDistanceFromBand(delta: number, minDelta: number, maxDelta: number): number {
  if (delta < minDelta) return minDelta - delta;
  if (delta > maxDelta) return delta - maxDelta;
  return 0;
}

/**
 * Builds a chained batch of matchups from a large track pool where the target
 * popularity delta |popB - popA| shrinks progressively with `startRound`, while:
 * - Strictly forbidding equal adjacent popularities (delta >= 1)
 * - Strictly forbidding repeats within the same run (`excludeRunTrackIds`)
 * - Strongly preferring unseen tracks (`recentTrackIds` soft exclusion with LRU wrap-around)
 * - Spacing out repeated primary artists (`CHART_RUN_ARTIST_COOLDOWN`)
 * - Steering late-game anchors away from extreme dead ends and balancing UP/DOWN streaks
 */
export function selectDifficultyChainedTracks(
  options: SelectDifficultyChainedOptions
): SelectDifficultyChainedResult {
  const {
    pool,
    startRound,
    batchSize = CHART_RUN_BATCH_SIZE,
    anchorTrack,
    excludeRunTrackIds = [],
    recentTrackIds = [],
    recentArtists = [],
    seed,
  } = options;

  const rng = createSeededRng(`${seed}:${startRound}:chart-run`);

  // Dedupe incoming pool by track ID and normalized artist::title
  const dedupedPool: Track[] = [];
  const seenPoolIds = new Set<string>();
  const seenPoolSongs = new Set<string>();
  for (const track of seededShuffle([...pool], rng)) {
    if (!track?.id || !track.title || !track.artist || !track.album_art_url) continue;
    if (!Number.isFinite(track.popularity) || track.popularity < 1 || track.popularity > 100) {
      continue;
    }
    if (
      !isEnglishTrack({
        title: track.title,
        artist: track.artist,
        albumName: track.album_name,
        isrc: track.isrc,
      })
    ) {
      continue;
    }
    const songKey = getTrackSongKey(track);
    if (seenPoolIds.has(track.id) || seenPoolSongs.has(songKey)) continue;
    seenPoolIds.add(track.id);
    seenPoolSongs.add(songKey);
    dedupedPool.push(track);
  }

  if (dedupedPool.length === 0) {
    return { matchups: [], nextAnchor: anchorTrack };
  }

  const excludedRunIds = new Set<string>();
  for (const id of excludeRunTrackIds) {
    if (id) excludedRunIds.add(id);
  }
  const excludedRunSongKeys = new Set<string>();

  // Map recent track ID -> recency index (0 = oldest, higher = more recently played)
  const recentIndexMap = new Map<string, number>();
  let recentCursor = 0;
  for (const id of recentTrackIds) {
    if (id) {
      recentIndexMap.set(id, recentCursor);
      recentCursor += 1;
    }
  }

  const artistQueue: string[] = recentArtists
    .map((artist) => getPrimaryArtistKey(artist))
    .filter(Boolean)
    .slice(-CHART_RUN_ARTIST_COOLDOWN);

  const markUsed = (track: Track) => {
    excludedRunIds.add(track.id);
    if (track.spotify_id) excludedRunIds.add(track.spotify_id);
    excludedRunSongKeys.add(getTrackSongKey(track));
    const artistKey = getPrimaryArtistKey(track.artist);
    if (artistKey) {
      artistQueue.push(artistKey);
      if (artistQueue.length > CHART_RUN_ARTIST_COOLDOWN) {
        artistQueue.shift();
      }
    }
  };

  const isExcludedFromRun = (track: Track): boolean =>
    excludedRunIds.has(track.id) ||
    (Boolean(track.spotify_id) && excludedRunIds.has(track.spotify_id)) ||
    excludedRunSongKeys.has(getTrackSongKey(track));

  const getRecentOrder = (track: Track): number | null => {
    const byId = recentIndexMap.get(track.id);
    if (typeof byId === 'number') return byId;
    if (track.spotify_id) {
      const bySpotify = recentIndexMap.get(track.spotify_id);
      if (typeof bySpotify === 'number') return bySpotify;
    }
    return null;
  };

  // Pick or continue the opening anchor
  let currentAnchor: Track | null = anchorTrack;
  if (currentAnchor) {
    markUsed(currentAnchor);
  } else {
    const eligibleAnchors = dedupedPool.filter((t) => !isExcludedFromRun(t));
    const unseenAnchors = eligibleAnchors.filter((t) => getRecentOrder(t) === null);
    const anchorPool = unseenAnchors.length > 0 ? unseenAnchors : eligibleAnchors;

    // Pick an opening anchor near either end of the recognizable range so Warm-Up (~45-50 pt gap) fits cleanly
    const idealAnchors = anchorPool.filter(
      (t) =>
        ((t.popularity >= 74 && t.popularity <= 95) ||
          (t.popularity >= 28 && t.popularity <= 50)) &&
        Boolean(t.preview_url)
    );
    const corridorAnchors = anchorPool.filter((t) => t.popularity >= 25 && t.popularity <= 95);
    const pickFrom =
      idealAnchors.length > 0
        ? idealAnchors
        : corridorAnchors.length > 0
          ? corridorAnchors
          : anchorPool;

    if (pickFrom.length === 0) {
      return { matchups: [], nextAnchor: null };
    }

    currentAnchor = pickFrom[Math.floor(rng() * pickFrom.length)] ?? pickFrom[0];
    markUsed(currentAnchor);
  }

  const matchups: Matchup[] = [];
  const recentDirections: Direction[] = [];

  for (let i = 0; i < batchSize; i += 1) {
    if (!currentAnchor) break;

    const roundIndex = startRound + i;
    const tier = getDifficultyTierForRound(roundIndex);
    const anchorPop = currentAnchor.popularity;
    const cooledArtists = new Set(artistQueue);

    const lastThreeSameDir: Direction | null =
      recentDirections.length >= 3 &&
      recentDirections[recentDirections.length - 1] ===
        recentDirections[recentDirections.length - 2] &&
      recentDirections[recentDirections.length - 2] ===
        recentDirections[recentDirections.length - 3]
        ? recentDirections[recentDirections.length - 1]
        : null;

    const available = dedupedPool.filter(
      (candidate) => candidate.popularity !== anchorPop && !isExcludedFromRun(candidate)
    );
    if (available.length === 0) break;

    const rankCandidates = (candidates: Track[]): Track[] => {
      const scored = candidates.map((candidate) => {
        const delta = Math.abs(candidate.popularity - anchorPop);
        const dir: Direction = candidate.popularity > anchorPop ? 'UP' : 'DOWN';
        const recentOrder = getRecentOrder(candidate);
        const bandDist = deltaDistanceFromBand(delta, tier.minDelta, tier.maxDelta);

        let penalty = bandDist * 18;

        // Gentle early-tier nudge toward the upper half of the band (keeps Warm-Up ~48-50 and Rising ~35)
        if (roundIndex < 18 && bandDist === 0) {
          penalty -= Math.min(5, (delta - tier.minDelta) * 0.25);
        }

        // Avoid repeating recent cross-run tracks (prefer oldest if wrap-around is needed)
        if (recentOrder !== null) {
          penalty += 500 + recentOrder * 0.5;
        }

        // Artist cooldown penalty
        if (cooledArtists.has(getPrimaryArtistKey(candidate.artist))) {
          penalty += 120;
        }

        // Corridor steering in tighter late-game tiers so future rounds have neighbors above & below
        if (roundIndex >= 25 && (candidate.popularity < 42 || candidate.popularity > 92)) {
          penalty += 18;
        }

        // Balance direction runs so players don't get 4+ identical answers in a row
        if (lastThreeSameDir && dir === lastThreeSameDir) {
          penalty += 25;
        }

        // Prefer tracks with audio snippets
        if (!candidate.preview_url) {
          penalty += 8;
        }

        // Light random jitter within equivalent tier candidates for unpredictable variety
        penalty += rng() * 3.5;

        return { candidate, penalty };
      });

      scored.sort((a, b) => a.penalty - b.penalty);
      return scored.map((item) => item.candidate);
    };

    const ranked = rankCandidates(available);
    const chosen = ranked[0];
    if (!chosen) break;

    const direction: Direction = chosen.popularity > anchorPop ? 'UP' : 'DOWN';
    matchups.push({
      card_index: roundIndex,
      track_a: currentAnchor,
      track_b: chosen,
      correct_direction: direction,
    });

    recentDirections.push(direction);
    if (recentDirections.length > 4) {
      recentDirections.shift();
    }

    currentAnchor = chosen;
    markUsed(chosen);
  }

  return {
    matchups,
    nextAnchor: currentAnchor,
  };
}

// Strictly US / English multi-era playlist queries for Chart Run
// (no Deezer global charts, no Latin/worldwide queries)
const INFINITE_PLAYLIST_QUERIES = [
  'billboard hot 100',
  'top 50 usa',
  'us top hits',
  'american greatest hits',
  '80s us greatest hits',
  '90s us classics',
  '2000s billboard hits',
  '2010s us pop anthems',
  '2020s us viral hits',
  'classic rock usa',
  'american hip hop essentials',
  'us r&b classics',
  '90s grunge alternative',
  'us country hits',
  'motown classics',
  'american road trip classics',
  '80s rock anthems',
  '90s hip hop classics',
  '2000s pop punk',
  'us indie rock hits',
  '70s classic rock',
  'us pop legends',
  '2000s us r&b hits',
  'us one hit wonders',
];

function convertRawDeezerToTrack(raw: DeezerTrackRaw): Track | null {
  const title = (raw.title_short || raw.title || '').trim();
  const artist = (raw.artist?.name || '').trim();
  if (!raw.id || !title || !artist || !isCleanStudioTrack(title)) return null;
  if (
    !isEnglishTrack({
      title,
      artist,
      albumName: raw.album?.title,
      isrc: raw.isrc,
      genre: raw._itunesGenre,
    })
  ) {
    return null;
  }

  const popularity = typeof raw.rank === 'number' ? calibrateDeezerRank(raw.rank) : 0;
  if (popularity < 10) return null;

  const albumArtUrl =
    raw.album?.cover_big || raw.album?.cover_xl || raw.album?.cover_medium || '';
  if (!albumArtUrl) return null;

  const releaseYear = raw.release_date?.slice(0, 4);

  return {
    id: `dz_${raw.id}`,
    spotify_id: `dz_${raw.id}`,
    title,
    artist,
    album_art_url: albumArtUrl,
    popularity,
    album_name: raw.album?.title,
    release_year: releaseYear && /^\d{4}$/.test(releaseYear) ? releaseYear : undefined,
    duration_ms: raw.duration ? raw.duration * 1000 : undefined,
    explicit: Boolean(raw.explicit_lyrics),
    preview_url: raw.preview || null,
    preview_source: raw.preview ? 'deezer' : null,
    deezer_id: raw.id,
    spotify_url: null,
    isrc: raw.isrc ?? null,
    popularity_source: 'deezer',
  };
}

/**
 * Fast, rate-limit-safe US / English-only multi-era live track pool harvester for Chart Run.
 * Pulls randomized English-filtered US decade/genre playlists (200-400+ distinct
 * English tracks in ~1-2s) without touching Apple iTunes' strict 20 req/min search limit.
 */
export async function fetchLiveInfiniteCatalogPool(seed: string): Promise<Track[]> {
  const rng = createSeededRng(`infinite-pool:${seed}:en`);
  const chosenQueries = seededShuffle(INFINITE_PLAYLIST_QUERIES, rng).slice(0, 6);

  const playlistSearchResponses = await Promise.all(
    chosenQueries.map((query) =>
      fetchJsonWithRetry<DeezerPlaylistSearchResponse>(
        `https://api.deezer.com/search/playlist?q=${encodeURIComponent(query)}&limit=8`,
        undefined,
        6000
      )
    )
  );

  const candidatePlaylists: DeezerPlaylistRaw[] = [];
  const seenPlaylistIds = new Set<number>();
  for (const res of playlistSearchResponses) {
    for (const pl of res?.data ?? []) {
      if (
        pl?.id &&
        (pl.nb_tracks ?? 0) >= 25 &&
        !seenPlaylistIds.has(pl.id) &&
        isEnglishPlaylistTitle(pl.title ?? '')
      ) {
        seenPlaylistIds.add(pl.id);
        candidatePlaylists.push(pl);
      }
    }
  }

  const chosenPlaylists = seededShuffle(candidatePlaylists, rng).slice(0, 8);
  const playlistTrackResponses = await Promise.all(
    chosenPlaylists.map((pl) =>
      fetchJsonWithRetry<DeezerListResponse>(
        `https://api.deezer.com/playlist/${pl.id}/tracks?limit=50`,
        undefined,
        6000
      )
    )
  );

  const tracks: Track[] = [];
  const seenSongKeys = new Set<string>();
  const seenIds = new Set<string>();

  for (const res of playlistTrackResponses) {
    for (const raw of res?.data ?? []) {
      const track = convertRawDeezerToTrack(raw);
      if (!track) continue;
      const songKey = getTrackSongKey(track);
      if (seenIds.has(track.id) || seenSongKeys.has(songKey)) continue;
      seenIds.add(track.id);
      seenSongKeys.add(songKey);
      tracks.push(track);
    }
  }

  return tracks;
}
