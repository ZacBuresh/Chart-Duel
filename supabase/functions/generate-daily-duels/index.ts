// Supabase Edge Function: generate-daily-duels
// Generates and upserts all 4 randomized daily category decks (General, Pop, Rap, Rock)
// into `public.daily_clashes` for BOTH today (UTC) and tomorrow (UTC + 1 day) so
// players across all timezones (UTC-12 to UTC+14) always hit the Supabase cache.
//
// Pipeline (v2 — Spotify 2026 Dev Mode compliant):
//   1. Deezer public genre charts + curated playlists (track pool + global rank)
//   2. Spotify Web API (`limit=1`) for official 640px cover art, album/year/explicit & links
//   3. Apple iTunes Search API prioritized for non-expiring 30s audio previews
//      (falling back to Deezer preview + deezer_id for on-demand refresh)
//
// Required Supabase Secrets:
//   supabase secrets set SPOTIFY_CLIENT_ID=... SPOTIFY_CLIENT_SECRET=...
// (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically by Supabase.)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

type DuelCategory = 'general' | 'pop' | 'rap' | 'rock';
type PopularitySource = 'spotify' | 'deezer' | 'hybrid';

interface Track {
  id: string;
  spotify_id: string;
  title: string;
  artist: string;
  album_art_url: string;
  popularity: number;
  album_name?: string;
  release_year?: string;
  duration_ms?: number;
  explicit?: boolean;
  preview_url?: string | null;
  preview_source?: 'itunes' | 'spotify' | 'deezer' | null;
  deezer_id?: number | null;
  spotify_url?: string | null;
  isrc?: string | null;
  popularity_source?: PopularitySource;
}

interface DeezerTrackRaw {
  id: number;
  title?: string;
  title_short?: string;
  duration?: number;
  rank?: number;
  explicit_lyrics?: boolean;
  preview?: string;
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

interface DeezerPlaylistRaw {
  id: number;
  title?: string;
  nb_tracks?: number;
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
    images?: { url: string }[];
  };
}

interface ItunesTrackRaw {
  trackName?: string;
  artistName?: string;
  releaseDate?: string;
  previewUrl?: string;
  artworkUrl100?: string;
}

const CATEGORIES: { id: DuelCategory; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'pop', label: 'Pop' },
  { id: 'rap', label: 'Rap' },
  { id: 'rock', label: 'Rock' },
];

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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed: string): () => number {
  let s = hashSeed(seed) || 1;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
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

function calibrateDeezerRank(rank: number): number {
  if (!Number.isFinite(rank) || rank <= 0) return 0;
  return Math.round(Math.min(100, Math.max(1, rank / 10000)));
}

async function fetchJsonWithRetry<T>(
  url: string,
  init?: RequestInit,
  timeoutMs = 8000,
  maxRetries = 1
): Promise<T | null> {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { ...init, signal: controller.signal });
      if (response.status === 429 && attempt < maxRetries) {
        const retryAfterSec = Number(response.headers.get('retry-after') ?? '2');
        const waitMs = Math.min(4000, Math.max(500, (Number.isFinite(retryAfterSec) ? retryAfterSec : 2) * 1000));
        clearTimeout(timeoutId);
        await sleep(waitMs);
        continue;
      }
      if (!response.ok) return null;
      return (await response.json()) as T;
    } catch {
      if (attempt < maxRetries) {
        await sleep(300);
        continue;
      }
      return null;
    } finally {
      clearTimeout(timeoutId);
    }
  }
  return null;
}

async function getSpotifyToken(clientId: string, clientSecret: string): Promise<string | null> {
  const data = await fetchJsonWithRetry<{ access_token?: string }>(
    'https://accounts.spotify.com/api/token',
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    },
    8000
  );
  return data?.access_token ?? null;
}

async function lookupSpotifyTrack(
  title: string,
  artist: string,
  token: string,
  isrc?: string | null
): Promise<SpotifyTrackRaw | null> {
  const headers = { Authorization: `Bearer ${token}` };

  if (isrc) {
    const byIsrc = await fetchJsonWithRetry<{ tracks?: { items?: SpotifyTrackRaw[] } }>(
      `https://api.spotify.com/v1/search?q=${encodeURIComponent(`isrc:${isrc}`)}&type=track&limit=1`,
      { headers },
      6000
    );
    const hit = byIsrc?.tracks?.items?.[0];
    if (hit?.id) return hit;
  }

  const cleanTitle = title.replace(/"/g, '').trim();
  const cleanArtist = artist.replace(/"/g, '').trim();
  const exact = await fetchJsonWithRetry<{ tracks?: { items?: SpotifyTrackRaw[] } }>(
    `https://api.spotify.com/v1/search?q=${encodeURIComponent(
      `track:"${cleanTitle}" artist:"${cleanArtist}"`
    )}&type=track&limit=1`,
    { headers },
    6000
  );
  const hit = exact?.tracks?.items?.[0];
  if (hit?.id) return hit;

  const fallback = await fetchJsonWithRetry<{ tracks?: { items?: SpotifyTrackRaw[] } }>(
    `https://api.spotify.com/v1/search?q=${encodeURIComponent(
      `${cleanTitle} ${cleanArtist}`
    )}&type=track&limit=1`,
    { headers },
    6000
  );
  return fallback?.tracks?.items?.[0] ?? null;
}

let lastItunesCallAt = 0;

async function lookupItunesTrack(title: string, artist: string): Promise<ItunesTrackRaw | null> {
  // Space iTunes calls slightly to stay well below Apple's ~20 req/min IP limit
  const elapsed = Date.now() - lastItunesCallAt;
  if (elapsed < 350) {
    await sleep(350 - elapsed);
  }
  lastItunesCallAt = Date.now();

  const data = await fetchJsonWithRetry<{ results?: ItunesTrackRaw[] }>(
    `https://itunes.apple.com/search?term=${encodeURIComponent(`${artist} ${title}`)}&entity=song&limit=3`,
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

async function fetchLiveCatalogPool(
  category: DuelCategory,
  rng: () => number
): Promise<DeezerTrackRaw[]> {
  const genreIds = DEEZER_GENRE_IDS[category];
  const playlistQueries = shuffle(DEEZER_PLAYLIST_QUERIES[category], rng).slice(0, 2);

  const [chartResponses, playlistSearchResponses] = await Promise.all([
    Promise.all(
      genreIds.map((genreId) =>
        fetchJsonWithRetry<{ data?: DeezerTrackRaw[] }>(
          `https://api.deezer.com/chart/${genreId}/tracks?limit=50`,
          undefined,
          7000
        )
      )
    ),
    Promise.all(
      playlistQueries.map((query) =>
        fetchJsonWithRetry<{ data?: DeezerPlaylistRaw[] }>(
          `https://api.deezer.com/search/playlist?q=${encodeURIComponent(query)}&limit=6`,
          undefined,
          7000
        )
      )
    ),
  ]);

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

  const chosenPlaylists = shuffle(candidatePlaylists, rng).slice(0, 3);
  const playlistTrackResponses = await Promise.all(
    chosenPlaylists.map((pl) =>
      fetchJsonWithRetry<{ data?: DeezerTrackRaw[] }>(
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

function countFeasibleDeckTracks(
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

function hasAdjacentEqualPopularity(
  matchups: readonly { track_a?: { popularity?: number }; track_b?: { popularity?: number } }[]
): boolean {
  return matchups.some((m) => m?.track_a?.popularity === m?.track_b?.popularity);
}

function dedupeCandidates(items: DeezerTrackRaw[], rng: () => number): DeezerTrackRaw[] {
  const sortedPool = shuffle(items, rng);
  const seenTitles = new Set<string>();
  const seenArtists = new Set<string>();
  const highQuality: DeezerTrackRaw[] = [];
  const others: DeezerTrackRaw[] = [];

  for (const item of sortedPool) {
    const title = (item.title_short || item.title || '').trim();
    const artist = (item.artist?.name || '').trim();
    if (!title || !artist || !isCleanStudioTrack(title)) continue;

    const titleKey = `${normalizeKey(artist)}::${normalizeKey(title)}`;
    const artistKey = normalizeKey(artist);
    if (seenTitles.has(titleKey) || seenArtists.has(artistKey)) continue;

    seenTitles.add(titleKey);
    seenArtists.add(artistKey);

    const pop = calibrateDeezerRank(item.rank ?? 0);
    if (item.preview && pop >= 35) {
      highQuality.push(item);
    } else if (pop > 0) {
      others.push(item);
    }
  }

  return [
    ...interleaveByPopularity(highQuality, (item) => calibrateDeezerRank(item.rank ?? 0)),
    ...interleaveByPopularity(others, (item) => calibrateDeezerRank(item.rank ?? 0)),
  ];
}

async function enrichCandidateTrack(
  raw: DeezerTrackRaw,
  spotifyToken: string | null
): Promise<Track | null> {
  const baseTitle = (raw.title_short || raw.title || '').trim();
  const baseArtist = (raw.artist?.name || '').trim();
  if (!baseTitle || !baseArtist || !isCleanStudioTrack(baseTitle)) return null;

  const deezerPop = typeof raw.rank === 'number' ? calibrateDeezerRank(raw.rank) : 0;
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

  // Prioritize non-expiring Apple iTunes previews (Deezer hdnea tokens expire into 403s)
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
    spotify_url: sp?.id
      ? (sp.external_urls?.spotify ?? `https://open.spotify.com/track/${sp.id}`)
      : null,
    isrc: sp?.external_ids?.isrc ?? raw.isrc ?? null,
    popularity_source: popularitySource,
  };
}

function orderTracksForVariedMatchups(
  tracks: readonly Track[],
  rng: () => number,
  deckTrackCount = DECK_TRACK_COUNT
): Track[] {
  const withPreview = interleaveByPopularity(
    shuffle(tracks.filter((t) => Boolean(t.preview_url)), rng),
    (t) => t.popularity
  );
  const withoutPreview = interleaveByPopularity(
    shuffle(tracks.filter((t) => !t.preview_url), rng),
    (t) => t.popularity
  );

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

  const ordered: Track[] = [];
  const remaining = shuffle(selected, rng);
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

  for (let i = 0; i < ordered.length - 1; i++) {
    if (ordered[i].popularity === ordered[i + 1].popularity) {
      throw new Error('Ordered deck violated non-adjacent popularity invariant.');
    }
  }

  return ordered;
}

function formatUtcIsoDate(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  return date.toISOString().slice(0, 10);
}

Deno.serve(async (req) => {
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const cronSecret = Deno.env.get('CRON_SECRET')?.trim();

    // Authenticate service-to-service / pg_cron callers (works with modern `sb_secret_` keys
    // when deployed with `verify_jwt = false`).
    const providedCronSecret = req.headers.get('x-cron-secret')?.trim();
    const providedApiKey = req.headers.get('apikey')?.trim();
    const bearerToken = req.headers
      .get('authorization')
      ?.replace(/^Bearer\s+/i, '')
      .trim();

    const authorizedByCronSecret = Boolean(cronSecret && providedCronSecret === cronSecret);
    const authorizedByServiceKey = Boolean(
      serviceKey && (providedApiKey === serviceKey || bearerToken === serviceKey)
    );

    if (!authorizedByCronSecret && !authorizedByServiceKey) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    const requestedDates: string[] =
      typeof body?.play_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.play_date)
        ? [body.play_date]
        : [formatUtcIsoDate(0), formatUtcIsoDate(1)];
    const forceOverwrite = Boolean(body?.force);

    const spotifyId = Deno.env.get('SPOTIFY_CLIENT_ID');
    const spotifySecret = Deno.env.get('SPOTIFY_CLIENT_SECRET');

    const supabase = createClient(supabaseUrl, serviceKey);
    const spotifyToken =
      spotifyId && spotifySecret ? await getSpotifyToken(spotifyId, spotifySecret) : null;

    const generated: string[] = [];
    const skipped: string[] = [];
    const errors: string[] = [];

    for (const playDate of requestedDates) {
      for (const cat of CATEGORIES) {
        const key = `${playDate}:${cat.id}`;

        if (!forceOverwrite) {
          const { data: existing } = await supabase
            .from('daily_clashes')
            .select('id, matchups')
            .eq('play_date', playDate)
            .eq('category', cat.id)
            .maybeSingle();
          if (
            existing?.id &&
            Array.isArray(existing.matchups) &&
            existing.matchups.length >= 10 &&
            !hasAdjacentEqualPopularity(existing.matchups)
          ) {
            skipped.push(key);
            continue;
          }
        }

        const rng = createRng(`${playDate}:${cat.id}:v2`);
        const catalogPool = await fetchLiveCatalogPool(cat.id, rng);
        const candidates = dedupeCandidates(catalogPool, rng).slice(0, MAX_CANDIDATES_TO_ENRICH);

        const validTracks: Track[] = [];
        for (const candidate of candidates) {
          if (countFeasibleDeckTracks(validTracks, DECK_TRACK_COUNT) >= DECK_TRACK_COUNT) break;
          const enriched = await enrichCandidateTrack(candidate, spotifyToken);
          if (enriched) validTracks.push(enriched);
        }

        if (countFeasibleDeckTracks(validTracks, DECK_TRACK_COUNT) < DECK_TRACK_COUNT) {
          errors.push(
            `${key}: only assembled ${countFeasibleDeckTracks(validTracks, DECK_TRACK_COUNT)} distinct-adjacent tracks`
          );
          continue;
        }

        const ordered = orderTracksForVariedMatchups(validTracks, rng);
        const matchups = [];
        for (let i = 0; i < ordered.length - 1; i++) {
          const a = ordered[i];
          const b = ordered[i + 1];
          if (a.popularity === b.popularity) {
            throw new Error(`${key}: adjacent tracks share popularity ${a.popularity}`);
          }
          matchups.push({
            card_index: i,
            track_a: a,
            track_b: b,
            correct_direction: b.popularity > a.popularity ? 'UP' : 'DOWN',
          });
        }

        const { error } = await supabase.from('daily_clashes').upsert(
          {
            play_date: playDate,
            category: cat.id,
            theme_title: cat.label,
            matchups,
          },
          { onConflict: 'play_date,category' }
        );

        if (error) {
          errors.push(`${key}: upsert failed (${error.message})`);
        } else {
          generated.push(key);
        }
      }
    }

    return new Response(
      JSON.stringify({ dates: requestedDates, generated, skipped, errors }),
      {
        status: errors.length > 0 && generated.length === 0 ? 500 : 200,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  } catch (err) {
    console.error('[generate-daily-duels] Unhandled error:', err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
