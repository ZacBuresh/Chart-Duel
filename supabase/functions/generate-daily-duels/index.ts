// Supabase Edge Function: generate-daily-duels
// Generates and upserts all 4 randomized daily category decks (General, Pop, Rap, Rock)
// into `public.daily_clashes` using Spotify Web API + Deezer ISRC + Apple iTunes hybrid enrichment.
//
// Required Supabase Secrets:
//   supabase secrets set SPOTIFY_CLIENT_ID=... SPOTIFY_CLIENT_SECRET=...
// (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically by Supabase.)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

type DuelCategory = 'general' | 'pop' | 'rap' | 'rock';

const CATEGORIES: { id: DuelCategory; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'pop', label: 'Pop' },
  { id: 'rap', label: 'Rap' },
  { id: 'rock', label: 'Rock' },
];

const SPOTIFY_QUERIES: Record<DuelCategory, string[]> = {
  general: [
    'year:2024-2026',
    'year:2021-2023',
    'year:2017-2020',
    'year:2012-2016',
    'year:2005-2011',
    'year:1995-2004',
  ],
  pop: [
    'genre:pop year:2024-2026',
    'genre:pop year:2020-2023',
    'genre:pop year:2015-2019',
    'genre:pop year:2005-2014',
    'genre:"dance pop" year:2010-2026',
  ],
  rap: [
    'genre:rap year:2024-2026',
    'genre:rap year:2020-2023',
    'genre:hip-hop year:2014-2019',
    'genre:hip-hop year:2000-2013',
    'genre:trap year:2016-2026',
  ],
  rock: [
    'genre:rock year:2018-2026',
    'genre:rock year:2005-2017',
    'genre:rock year:1990-2004',
    'genre:"classic rock"',
    'genre:"alternative rock" year:1990-2015',
  ],
};

const DEEZER_GENRES: Record<DuelCategory, number> = {
  general: 0,
  pop: 132,
  rap: 116,
  rock: 152,
};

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

function calibrateDeezerRank(rank: number): number {
  if (!Number.isFinite(rank) || rank <= 0) return 0;
  return Math.round(Math.min(100, Math.max(1, rank / 10000)));
}

async function getSpotifyToken(clientId: string, clientSecret: string): Promise<string | null> {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  if (!res.ok) return null;
  const json = await res.json();
  return json.access_token ?? null;
}

async function lookupDeezer(title: string, artist: string, isrc?: string) {
  if (isrc) {
    const r = await fetch(`https://api.deezer.com/track/isrc:${encodeURIComponent(isrc)}`);
    if (r.ok) {
      const d = await r.json();
      if (d && !d.error && d.id) return d;
    }
  }
  const q = `artist:"${artist}" track:"${title}"`;
  const s = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=2`);
  if (!s.ok) return null;
  const j = await s.json();
  return j?.data?.[0] ?? null;
}

async function lookupItunes(title: string, artist: string) {
  const r = await fetch(
    `https://itunes.apple.com/search?term=${encodeURIComponent(`${artist} ${title}`)}&entity=song&limit=2`
  );
  if (!r.ok) return null;
  const j = await r.json();
  return j?.results?.find((x: { previewUrl?: string }) => x.previewUrl) ?? j?.results?.[0] ?? null;
}

Deno.serve(async (req) => {
  try {
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    const playDate: string =
      typeof body?.play_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.play_date)
        ? body.play_date
        : new Date().toISOString().slice(0, 10);

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const spotifyId = Deno.env.get('SPOTIFY_CLIENT_ID');
    const spotifySecret = Deno.env.get('SPOTIFY_CLIENT_SECRET');

    const supabase = createClient(supabaseUrl, serviceKey);
    const spotifyToken =
      spotifyId && spotifySecret ? await getSpotifyToken(spotifyId, spotifySecret) : null;

    const generated: string[] = [];

    for (const cat of CATEGORIES) {
      const rng = createRng(`${playDate}:${cat.id}:v1`);
      const tracks: Record<string, unknown>[] = [];
      const seenArtists = new Set<string>();

      if (spotifyToken) {
        const queries = shuffle(SPOTIFY_QUERIES[cat.id], rng).slice(0, 3);
        const rawTracks: any[] = [];
        for (const q of queries) {
          const offset = Math.floor(rng() * 30);
          const res = await fetch(
            `https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=track&market=US&limit=25&offset=${offset}`,
            { headers: { Authorization: `Bearer ${spotifyToken}` } }
          );
          if (res.ok) {
            const json = await res.json();
            rawTracks.push(...(json?.tracks?.items ?? []));
          }
        }

        for (const raw of shuffle(rawTracks, rng)) {
          if (tracks.length >= 11) break;
          const artist = raw.artists?.[0]?.name;
          if (!raw.id || !raw.name || !artist) continue;
          const artistKey = artist.toLowerCase();
          if (seenArtists.has(artistKey)) continue;

          const deezer = await lookupDeezer(raw.name, artist, raw.external_ids?.isrc);
          const spotifyPop = typeof raw.popularity === 'number' && raw.popularity > 0 ? raw.popularity : null;
          const deezerPop = deezer?.rank ? calibrateDeezerRank(deezer.rank) : null;
          const popularity = spotifyPop ?? deezerPop;
          if (!popularity) continue;

          let previewUrl = raw.preview_url || deezer?.preview || null;
          let albumArt = raw.album?.images?.[0]?.url || deezer?.album?.cover_big || '';
          if (!previewUrl || !albumArt) {
            const itunes = await lookupItunes(raw.name, artist);
            previewUrl = previewUrl || itunes?.previewUrl || null;
            albumArt = albumArt || itunes?.artworkUrl100?.replace('100x100bb', '600x600bb') || '';
          }
          if (!albumArt) continue;

          seenArtists.add(artistKey);
          tracks.push({
            id: `sp_${raw.id}`,
            spotify_id: raw.id,
            title: raw.name,
            artist: raw.artists.map((a: { name: string }) => a.name).join(', '),
            album_art_url: albumArt,
            popularity,
            album_name: raw.album?.name ?? deezer?.album?.title,
            release_year: raw.album?.release_date?.slice(0, 4),
            duration_ms: raw.duration_ms,
            explicit: Boolean(raw.explicit),
            preview_url: previewUrl,
            spotify_url: raw.external_urls?.spotify ?? `https://open.spotify.com/track/${raw.id}`,
            isrc: raw.external_ids?.isrc ?? null,
            popularity_source: spotifyPop ? 'spotify' : 'deezer',
          });
        }
      }

      // Live Deezer chart fallback if Spotify returned fewer than 11 tracks
      if (tracks.length < 11) {
        const r = await fetch(`https://api.deezer.com/chart/${DEEZER_GENRES[cat.id]}/tracks?limit=50`);
        if (r.ok) {
          const j = await r.json();
          for (const item of shuffle(j?.data ?? [], rng)) {
            if (tracks.length >= 11) break;
            const artist = item?.artist?.name;
            const title = item?.title_short || item?.title;
            const pop = calibrateDeezerRank(item?.rank ?? 0);
            if (!artist || !title || !pop || seenArtists.has(artist.toLowerCase())) continue;
            seenArtists.add(artist.toLowerCase());
            tracks.push({
              id: `dz_${item.id}`,
              spotify_id: `dz_${item.id}`,
              title,
              artist,
              album_art_url: item.album?.cover_big || item.album?.cover_medium || '',
              popularity: pop,
              album_name: item.album?.title,
              duration_ms: item.duration ? item.duration * 1000 : undefined,
              explicit: Boolean(item.explicit_lyrics),
              preview_url: item.preview || null,
              spotify_url: null,
              popularity_source: 'deezer',
            });
          }
        }
      }

      if (tracks.length >= 11) {
        const matchups = [];
        for (let i = 0; i < 10; i++) {
          const a = tracks[i] as { popularity: number };
          const b = tracks[i + 1] as { popularity: number };
          matchups.push({
            card_index: i,
            track_a: a,
            track_b: b,
            correct_direction: b.popularity >= a.popularity ? 'UP' : 'DOWN',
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
        if (!error) generated.push(cat.id);
      }
    }

    return new Response(JSON.stringify({ play_date: playDate, generated }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
