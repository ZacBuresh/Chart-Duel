import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type Direction = 'UP' | 'DOWN';

export interface Track {
  id: string;
  spotify_id: string;
  title: string;
  artist: string;
  album_art_url: string;
  popularity: number;
}

export interface Matchup {
  card_index: number;
  track_a: Track;
  track_b: Track;
  correct_direction: Direction;
}

export interface DailyClash {
  id: string;
  play_date: string;
  theme_title: string;
  matchups: Matchup[];
}

export interface DailyClashFetchResult {
  clash: DailyClash;
  source: 'supabase' | 'fallback';
}

function makeVinylArtUri(colorA: string, colorB: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${colorA}"/><stop offset="100%" stop-color="${colorB}"/></linearGradient></defs><rect width="200" height="200" fill="url(#g)"/><circle cx="100" cy="100" r="56" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="4"/><circle cx="100" cy="100" r="18" fill="rgba(255,255,255,0.85)"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const FALLBACK_TRACKS: Track[] = [
  {
    id: '11111111-1111-4111-8111-000000000001',
    spotify_id: '0VjIjW4GlUZAMYd2vXMi3b',
    title: 'Blinding Lights',
    artist: 'The Weeknd',
    album_art_url: makeVinylArtUri('#E11D48', '#4C0519'),
    popularity: 91,
  },
  {
    id: '11111111-1111-4111-8111-000000000002',
    spotify_id: '2qSkIjg1o9h3YT9RAgYN75',
    title: 'Espresso',
    artist: 'Sabrina Carpenter',
    album_art_url: makeVinylArtUri('#38BDF8', '#1E3A8A'),
    popularity: 95,
  },
  {
    id: '11111111-1111-4111-8111-000000000003',
    spotify_id: '463CkQjx2Zk1yXoBuierM9',
    title: 'Levitating',
    artist: 'Dua Lipa',
    album_art_url: makeVinylArtUri('#EC4899', '#581C87'),
    popularity: 84,
  },
  {
    id: '11111111-1111-4111-8111-000000000004',
    spotify_id: '4Dvkj6JhhA12EX05fT7y2e',
    title: 'As It Was',
    artist: 'Harry Styles',
    album_art_url: makeVinylArtUri('#F59E0B', '#B45309'),
    popularity: 89,
  },
  {
    id: '11111111-1111-4111-8111-000000000005',
    spotify_id: '003vvx7Niy0yvhvHt4a68B',
    title: 'Mr. Brightside',
    artist: 'The Killers',
    album_art_url: makeVinylArtUri('#14B8A6', '#0F172A'),
    popularity: 87,
  },
  {
    id: '11111111-1111-4111-8111-000000000006',
    spotify_id: '1BxfuPKGuaTgP7aM0Bbdwr',
    title: 'Cruel Summer',
    artist: 'Taylor Swift',
    album_art_url: makeVinylArtUri('#F472B6', '#60A5FA'),
    popularity: 92,
  },
  {
    id: '11111111-1111-4111-8111-000000000007',
    spotify_id: '4u7EnebtmKWzUH433cf5Qv',
    title: 'Bohemian Rhapsody',
    artist: 'Queen',
    album_art_url: makeVinylArtUri('#6366F1', '#111827'),
    popularity: 86,
  },
  {
    id: '11111111-1111-4111-8111-000000000008',
    spotify_id: '2Fxmhks0bxGSBdJ92vM42m',
    title: 'bad guy',
    artist: 'Billie Eilish',
    album_art_url: makeVinylArtUri('#84CC16', '#1A2E05'),
    popularity: 83,
  },
  {
    id: '11111111-1111-4111-8111-000000000009',
    spotify_id: '6dOtVTDdiauQNBQEDOtlAB',
    title: 'BIRDS OF A FEATHER',
    artist: 'Billie Eilish',
    album_art_url: makeVinylArtUri('#0EA5E9', '#082F49'),
    popularity: 96,
  },
  {
    id: '11111111-1111-4111-8111-000000000010',
    spotify_id: '5ghIJDpPoe3CfHMGu71E6T',
    title: 'Smells Like Teen Spirit',
    artist: 'Nirvana',
    album_art_url: makeVinylArtUri('#EAB308', '#18181B'),
    popularity: 82,
  },
  {
    id: '11111111-1111-4111-8111-000000000011',
    spotify_id: '2plbrEY59IikOBgBGLjaoe',
    title: 'Die With A Smile',
    artist: 'Lady Gaga, Bruno Mars',
    album_art_url: makeVinylArtUri('#EF4444', '#1E1B4B'),
    popularity: 98,
  },
];

function buildMatchups(tracks: Track[]): Matchup[] {
  const matchups: Matchup[] = [];
  for (let i = 0; i < tracks.length - 1; i += 1) {
    const trackA = tracks[i];
    const trackB = tracks[i + 1];
    matchups.push({
      card_index: i,
      track_a: trackA,
      track_b: trackB,
      correct_direction: trackB.popularity >= trackA.popularity ? 'UP' : 'DOWN',
    });
  }
  return matchups;
}

export function getLocalIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const FALLBACK_DAILY_CLASH: DailyClash = {
  id: '00000000-0000-4000-8000-000000000001',
  play_date: getLocalIsoDate(),
  theme_title: 'Global Chart Legends',
  matchups: buildMatchups(FALLBACK_TRACKS),
};

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null =
  supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

/**
 * Fetches today's Daily Clash from Supabase, falling back to the latest
 * published clash or the local offline seed when Supabase keys are absent
 * or a network error occurs.
 */
export async function fetchDailyClash(
  playDate: string = getLocalIsoDate()
): Promise<DailyClashFetchResult> {
  if (!supabase) {
    return { clash: FALLBACK_DAILY_CLASH, source: 'fallback' };
  }

  try {
    const { data: exactRow, error: exactError } = await supabase
      .from('daily_clashes')
      .select('id, play_date, theme_title, matchups')
      .eq('play_date', playDate)
      .maybeSingle();

    if (!exactError && exactRow && Array.isArray(exactRow.matchups) && exactRow.matchups.length > 0) {
      return {
        clash: exactRow as DailyClash,
        source: 'supabase',
      };
    }

    const { data: latestRow, error: latestError } = await supabase
      .from('daily_clashes')
      .select('id, play_date, theme_title, matchups')
      .order('play_date', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!latestError && latestRow && Array.isArray(latestRow.matchups) && latestRow.matchups.length > 0) {
      return {
        clash: latestRow as DailyClash,
        source: 'supabase',
      };
    }
  } catch {
    // Fall through to local offline seed
  }

  return { clash: FALLBACK_DAILY_CLASH, source: 'fallback' };
}
