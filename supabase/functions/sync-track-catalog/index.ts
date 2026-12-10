// Supabase Edge Function: sync-track-catalog
// Harvests and refreshes a broad, multi-era, all-genre track catalog into `public.tracks`
// so Chart Run (Infinite Survival) can serve hundreds of distinct tracks with shrinking
// popularity deltas and zero repeats per run.
//
// Required Supabase Secrets (optional Spotify enrichment):
//   SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, CRON_SECRET
// (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically by Supabase.)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { isEnglishPlaylistTitle, isEnglishTrack } from '../_shared/englishFilter.ts';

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

// Strictly US / English multi-era playlist queries (no Deezer global or Latin charts)
const PLAYLIST_QUERIES: { query: string; tag: string }[] = [
  { query: 'billboard hot 100', tag: 'general' },
  { query: 'top 50 usa', tag: 'general' },
  { query: 'us top hits', tag: 'general' },
  { query: 'american greatest hits', tag: 'general' },
  { query: '80s us greatest hits', tag: 'general' },
  { query: '90s us classics', tag: 'general' },
  { query: '2000s billboard hits', tag: 'general' },
  { query: '2010s us pop anthems', tag: 'pop' },
  { query: '2020s us viral hits', tag: 'pop' },
  { query: 'us pop hits', tag: 'pop' },
  { query: 'american pop classics', tag: 'pop' },
  { query: 'classic rock usa', tag: 'rock' },
  { query: 'american rock anthems', tag: 'rock' },
  { query: '90s grunge rock', tag: 'rock' },
  { query: 'us indie rock hits', tag: 'rock' },
  { query: 'us rap hits', tag: 'rap' },
  { query: 'american hip hop essentials', tag: 'rap' },
  { query: '90s us hip hop', tag: 'rap' },
  { query: 'us r&b classics', tag: 'general' },
  { query: 'us country hits', tag: 'general' },
  { query: 'motown classics', tag: 'general' },
  { query: 'us one hit wonders', tag: 'general' },
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function calibrateDeezerRank(rank: number): number {
  if (!Number.isFinite(rank) || rank <= 0) return 0;
  return Math.round(Math.min(100, Math.max(1, rank / 10000)));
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

async function fetchJson<T>(url: string, init?: RequestInit, timeoutMs = 7000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function getSpotifyToken(clientId: string, clientSecret: string): Promise<string | null> {
  const creds = btoa(`${clientId}:${clientSecret}`);
  const data = await fetchJson<{ access_token?: string }>(
    'https://accounts.spotify.com/api/token',
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${creds}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    }
  );
  return data?.access_token ?? null;
}

async function lookupSpotify(
  title: string,
  artist: string,
  token: string,
  isrc?: string
): Promise<SpotifyTrackRaw | null> {
  if (isrc) {
    const byIsrc = await fetchJson<{ tracks?: { items?: SpotifyTrackRaw[] } }>(
      `https://api.spotify.com/v1/search?q=${encodeURIComponent(`isrc:${isrc}`)}&type=track&limit=1`,
      { headers: { Authorization: `Bearer ${token}` } },
      5000
    );
    const hit = byIsrc?.tracks?.items?.[0];
    if (hit?.id) return hit;
  }

  const q = `track:"${title.replace(/"/g, '').trim()}" artist:"${artist.replace(/"/g, '').trim()}"`;
  const exact = await fetchJson<{ tracks?: { items?: SpotifyTrackRaw[] } }>(
    `https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=track&limit=1`,
    { headers: { Authorization: `Bearer ${token}` } },
    5000
  );
  return exact?.tracks?.items?.[0] ?? null;
}

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

Deno.serve(async (req) => {
  const expectedSecret = Deno.env.get('CRON_SECRET')?.trim();
  if (expectedSecret) {
    const provided = req.headers.get('x-cron-secret')?.trim();
    if (!provided || provided !== expectedSecret) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
    }
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) {
    return new Response(JSON.stringify({ error: 'Missing Supabase env vars' }), { status: 500 });
  }

  let maxNewTracks = 120;
  let purgeNonEnglish = true;
  try {
    const body = (await req.json()) as { maxNewTracks?: number; purgeNonEnglish?: boolean };
    if (typeof body?.maxNewTracks === 'number' && body.maxNewTracks > 0) {
      maxNewTracks = Math.min(300, Math.floor(body.maxNewTracks));
    }
    if (typeof body?.purgeNonEnglish === 'boolean') {
      purgeNonEnglish = body.purgeNonEnglish;
    }
  } catch {
    // Default options
  }

  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  // 0. Optionally purge any existing non-English rows from public.tracks
  let purgedCount = 0;
  if (purgeNonEnglish) {
    const { data: existingTracks } = await supabase
      .from('tracks')
      .select('id, title, artist, album_name, isrc')
      .limit(2500);
    if (Array.isArray(existingTracks) && existingTracks.length > 0) {
      const idsToDelete: string[] = [];
      for (const row of existingTracks) {
        if (
          !isEnglishTrack({
            title: String(row.title ?? ''),
            artist: String(row.artist ?? ''),
            albumName: typeof row.album_name === 'string' ? row.album_name : null,
            isrc: typeof row.isrc === 'string' ? row.isrc : null,
          })
        ) {
          idsToDelete.push(String(row.id));
        }
      }
      for (let i = 0; i < idsToDelete.length; i += 100) {
        const chunk = idsToDelete.slice(i, i + 100);
        const { error: deleteErr } = await supabase.from('tracks').delete().in('id', chunk);
        if (!deleteErr) {
          purgedCount += chunk.length;
        }
      }
    }
  }

  const spotifyClientId = Deno.env.get('SPOTIFY_CLIENT_ID')?.trim();
  const spotifyClientSecret = Deno.env.get('SPOTIFY_CLIENT_SECRET')?.trim();
  const spotifyToken =
    spotifyClientId && spotifyClientSecret
      ? await getSpotifyToken(spotifyClientId, spotifyClientSecret)
      : null;

  // 1. Harvest raw tracks across rotating US/English-only playlists
  const selectedQueries = shuffleInPlace([...PLAYLIST_QUERIES]).slice(0, 8);
  const playlistSearches = await Promise.all(
    selectedQueries.map(async ({ query, tag }) => {
      const res = await fetchJson<{ data?: DeezerPlaylistRaw[] }>(
        `https://api.deezer.com/search/playlist?q=${encodeURIComponent(query)}&limit=8`
      );
      return { playlists: res?.data ?? [], tag };
    })
  );

  const playlistMap = new Map<number, string>();
  for (const { playlists, tag } of playlistSearches) {
    for (const pl of playlists) {
      if (
        pl?.id &&
        (pl.nb_tracks ?? 0) >= 25 &&
        !playlistMap.has(pl.id) &&
        isEnglishPlaylistTitle(pl.title ?? '')
      ) {
        playlistMap.set(pl.id, tag);
      }
    }
  }

  const chosenPlaylists = shuffleInPlace(Array.from(playlistMap.entries())).slice(0, 12);
  const playlistTracks = await Promise.all(
    chosenPlaylists.map(async ([plId, tag]) => {
      const res = await fetchJson<{ data?: DeezerTrackRaw[] }>(
        `https://api.deezer.com/playlist/${plId}/tracks?limit=50`
      );
      return (res?.data ?? []).map((track) => ({ track, tag }));
    })
  );

  // Dedupe by normalized title + artist, enforcing English-only metadata
  const deduped = new Map<string, { track: DeezerTrackRaw; categories: Set<string> }>();
  for (const entry of playlistTracks.flat()) {
    const raw = entry.track;
    const title = (raw.title_short || raw.title || '').trim();
    const artist = (raw.artist?.name || '').trim();
    const pop = calibrateDeezerRank(raw.rank ?? 0);
    if (!raw.id || !title || !artist || !isCleanStudioTrack(title) || pop < 20) continue;
    if (
      !isEnglishTrack({
        title,
        artist,
        albumName: raw.album?.title,
        isrc: raw.isrc,
      })
    ) {
      continue;
    }

    const key = `${normalizeKey(artist)}::${normalizeKey(title)}`;
    const existing = deduped.get(key);
    if (existing) {
      existing.categories.add(entry.tag);
    } else {
      deduped.set(key, { track: raw, categories: new Set(['general', entry.tag]) });
    }
  }

  const candidates = shuffleInPlace(Array.from(deduped.values())).slice(0, maxNewTracks);
  const rowsToUpsert: Record<string, unknown>[] = [];

  for (const item of candidates) {
    const raw = item.track;
    const title = (raw.title_short || raw.title || '').trim();
    const artist = (raw.artist?.name || '').trim();
    const deezerPop = calibrateDeezerRank(raw.rank ?? 0);

    // Optional Spotify enrichment (kept light to respect Dev Mode rate limits)
    let sp: SpotifyTrackRaw | null = null;
    if (spotifyToken && rowsToUpsert.length < 40) {
      sp = await lookupSpotify(title, artist, spotifyToken, raw.isrc);
      await sleep(80);
    }

    const spotifyPop =
      typeof sp?.popularity === 'number' && Number.isFinite(sp.popularity) && sp.popularity > 0
        ? Math.round(Math.min(100, Math.max(1, sp.popularity)))
        : null;

    const albumArtUrl =
      sp?.album?.images?.[0]?.url ||
      raw.album?.cover_big ||
      raw.album?.cover_xl ||
      raw.album?.cover_medium ||
      '';
    if (!albumArtUrl) continue;

    const finalTitle = sp?.name?.trim() || title;
    const finalArtist = sp?.artists?.length
      ? sp.artists.map((a) => a.name).filter(Boolean).join(', ')
      : artist;
    const finalAlbumName = sp?.album?.name ?? raw.album?.title ?? null;
    const finalIsrc = sp?.external_ids?.isrc ?? raw.isrc ?? null;

    if (
      !isEnglishTrack({
        title: finalTitle,
        artist: finalArtist,
        albumName: finalAlbumName,
        isrc: finalIsrc,
      })
    ) {
      continue;
    }

    const releaseYear = sp?.album?.release_date?.slice(0, 4) || raw.release_date?.slice(0, 4);
    const previewUrl = sp?.preview_url || raw.preview || null;
    const previewSource = sp?.preview_url ? 'spotify' : raw.preview ? 'deezer' : null;

    rowsToUpsert.push({
      spotify_id: sp?.id ?? `dz_${raw.id}`,
      deezer_id: raw.id,
      title: finalTitle,
      artist: finalArtist,
      album_art_url: albumArtUrl,
      popularity: spotifyPop ?? deezerPop,
      album_name: finalAlbumName,
      release_year: releaseYear && /^\d{4}$/.test(releaseYear) ? releaseYear : null,
      duration_ms: sp?.duration_ms ?? (raw.duration ? raw.duration * 1000 : null),
      explicit: Boolean(sp?.explicit ?? raw.explicit_lyrics),
      preview_url: previewUrl,
      preview_source: previewSource,
      spotify_url: sp?.id
        ? (sp.external_urls?.spotify ?? `https://open.spotify.com/track/${sp.id}`)
        : null,
      isrc: finalIsrc,
      popularity_source: spotifyPop !== null ? 'spotify' : sp ? 'hybrid' : 'deezer',
      categories: Array.from(item.categories),
      last_refreshed_at: new Date().toISOString(),
    });
  }

  if (rowsToUpsert.length > 0) {
    const { error } = await supabase
      .from('tracks')
      .upsert(rowsToUpsert, { onConflict: 'spotify_id' });
    if (error) {
      return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }
  }

  return new Response(
    JSON.stringify({
      ok: true,
      purged: purgedCount,
      harvested: deduped.size,
      upserted: rowsToUpsert.length,
    }),
    { headers: { 'Content-Type': 'application/json' } }
  );
});
