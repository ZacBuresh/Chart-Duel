import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import {
  DEFAULT_CATEGORY,
  getLocalIsoDate,
  parseDuelCategory,
  type DailyClash,
  type DuelCategory,
} from './types';

export {
  DEFAULT_CATEGORY,
  DUEL_CATEGORIES,
  getCategoryMeta,
  getLocalIsoDate,
  parseDuelCategory,
  type CategoryMeta,
  type DailyClash,
  type Direction,
  type DuelCategory,
  type Matchup,
  type PopularitySource,
  type Track,
} from './types';

export type DailyClashSource = 'supabase' | 'spotify-hybrid' | 'deezer-hybrid' | 'error';

export interface DailyClashFetchResult {
  clash: DailyClash | null;
  source: DailyClashSource;
  error?: string;
}

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null =
  supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

interface DailyDuelApiResponse {
  clash?: DailyClash;
  pipeline?: 'spotify-hybrid' | 'deezer-hybrid' | 'supabase';
  error?: string;
}

/**
 * Fetches today's randomized Daily Clash for a category:
 * 1. Checks Supabase `daily_clashes` for `(playDate, category)` if configured.
 * 2. Calls the server-side `/api/daily-duel` hybrid generator (Spotify Web API +
 *    Deezer ISRC + Apple iTunes) so songs are randomized daily with real artwork,
 *    30-second audio snippets, and live popularity scores — no hardcoded decks.
 */
export async function fetchDailyClash(
  playDate: string = getLocalIsoDate(),
  category: DuelCategory = DEFAULT_CATEGORY
): Promise<DailyClashFetchResult> {
  // 1. Try Supabase first for persisted daily decks
  if (supabase) {
    try {
      const { data: exactRow, error: exactError } = await supabase
        .from('daily_clashes')
        .select('id, play_date, category, theme_title, matchups')
        .eq('play_date', playDate)
        .eq('category', category)
        .maybeSingle();

      if (
        !exactError &&
        exactRow &&
        Array.isArray(exactRow.matchups) &&
        exactRow.matchups.length >= 10
      ) {
        return {
          clash: {
            ...(exactRow as DailyClash),
            category: parseDuelCategory(exactRow.category),
          },
          source: 'supabase',
        };
      }
    } catch {
      // Fall through to live hybrid API route
    }
  }

  // 2. Fetch live randomized daily deck from the server-side hybrid API route
  try {
    const endpoint = `/api/daily-duel?date=${encodeURIComponent(
      playDate
    )}&category=${encodeURIComponent(category)}`;
    const response = await fetch(endpoint);
    const payload = (await response.json().catch(() => null)) as DailyDuelApiResponse | null;

    if (
      response.ok &&
      payload?.clash &&
      Array.isArray(payload.clash.matchups) &&
      payload.clash.matchups.length > 0
    ) {
      return {
        clash: {
          ...payload.clash,
          category: parseDuelCategory(payload.clash.category),
        },
        source: payload.pipeline ?? 'spotify-hybrid',
      };
    }

    return {
      clash: null,
      source: 'error',
      error:
        payload?.error ??
        `Could not load today's ${category} deck (HTTP ${response.status}).`,
    };
  } catch (err) {
    return {
      clash: null,
      source: 'error',
      error:
        err instanceof Error
          ? err.message
          : 'Network error while fetching today’s live track deck.',
    };
  }
}
