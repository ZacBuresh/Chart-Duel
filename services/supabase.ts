import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as Sentry from '@sentry/react-native';

import { hasNonEnglishTrack } from './englishFilter';
import {
  DEFAULT_CATEGORY,
  getLocalIsoDate,
  hasAdjacentEqualPopularity,
  normalizeSupabaseUrl,
  parseDuelCategory,
  type ChartRunBatchRequest,
  type ChartRunBatchResponse,
  type ChartRunBatchSource,
  type DailyClash,
  type DuelCategory,
  type Matchup,
  type Track,
} from './types';

export {
  DEFAULT_CATEGORY,
  DUEL_CATEGORIES,
  getCategoryMeta,
  getLocalIsoDate,
  normalizeSupabaseUrl,
  parseDuelCategory,
  type CategoryMeta,
  type ChartRunBatchRequest,
  type ChartRunBatchResponse,
  type ChartRunBatchSource,
  type ChartRunDifficultyTier,
  type ChartRunDifficultyTierId,
  type DailyClash,
  type Direction,
  type DuelCategory,
  type Matchup,
  type PopularitySource,
  type Track,
} from './types';

export type DailyClashSource = 'supabase' | 'spotify-hybrid' | 'deezer-hybrid' | 'error';
export type DailyClashErrorCode = 'http' | 'network' | 'empty';

export interface DailyClashFetchResult {
  clash: DailyClash | null;
  source: DailyClashSource;
  error?: string;
  errorCode?: DailyClashErrorCode;
  errorStatus?: number;
}

const supabaseUrl = normalizeSupabaseUrl(process.env.EXPO_PUBLIC_SUPABASE_URL);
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
  return Sentry.startSpan(
    {
      name: 'duel.fetch_daily_clash',
      op: 'duel.load',
      attributes: {
        'duel.category': category,
        'duel.play_date': playDate,
      },
    },
    async (span) => {
      const startedAt = Date.now();
      const supabaseAttempted = Boolean(supabase);
      let supabaseFallbackReason: string | undefined;

      // 1. Try Supabase first for persisted daily decks
      if (supabase) {
        const supabaseClient = supabase;
        try {
          const cachedClash = await Sentry.startSpan(
            {
              name: 'supabase.select daily_clashes',
              op: 'db.query',
              attributes: {
                'db.system': 'postgresql',
                'db.collection.name': 'daily_clashes',
                'duel.category': category,
              },
            },
            async (dbSpan) => {
              const { data: exactRow, error: exactError } = await supabaseClient
                .from('daily_clashes')
                .select('id, play_date, category, theme_title, matchups')
                .eq('play_date', playDate)
                .eq('category', category)
                .maybeSingle();

              if (exactError) {
                supabaseFallbackReason = exactError.code || exactError.message || 'query_error';
              }

              if (
                !exactError &&
                exactRow &&
                Array.isArray(exactRow.matchups) &&
                exactRow.matchups.length >= 10
              ) {
                if (hasAdjacentEqualPopularity(exactRow.matchups)) {
                  supabaseFallbackReason = 'adjacent_equal_popularity';
                  dbSpan.setAttribute('cache.hit', false);
                  return null;
                }
                if (hasNonEnglishTrack(exactRow.matchups)) {
                  supabaseFallbackReason = 'non_english_track';
                  dbSpan.setAttribute('cache.hit', false);
                  return null;
                }
                dbSpan.setAttribute('cache.hit', true);
                return {
                  ...(exactRow as DailyClash),
                  category: parseDuelCategory(exactRow.category),
                };
              }

              if (!supabaseFallbackReason) {
                supabaseFallbackReason = 'cache_miss';
              }
              dbSpan.setAttribute('cache.hit', false);
              return null;
            }
          );

          if (cachedClash) {
            span.setAttributes({
              'duel.source': 'supabase',
              'duel.matchup_count': cachedClash.matchups.length,
            });
            Sentry.logger.info(
              Sentry.logger.fmt`Loaded ${category} daily clash from supabase`,
              {
                category,
                play_date: playDate,
                source: 'supabase',
                matchup_count: cachedClash.matchups.length,
                supabase_attempted: supabaseAttempted,
                supabase_cache_hit: true,
                duration_ms: Date.now() - startedAt,
              }
            );
            return {
              clash: cachedClash,
              source: 'supabase',
            };
          }
        } catch (err) {
          supabaseFallbackReason = err instanceof Error ? err.name : 'exception';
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
          const source: DailyClashSource = payload.pipeline ?? 'spotify-hybrid';
          span.setAttributes({
            'duel.source': source,
            'duel.matchup_count': payload.clash.matchups.length,
            'http.response.status_code': response.status,
          });
          Sentry.logger.info(
            Sentry.logger.fmt`Loaded ${category} daily clash from ${source}`,
            {
              category,
              play_date: playDate,
              source,
              matchup_count: payload.clash.matchups.length,
              supabase_attempted: supabaseAttempted,
              supabase_cache_hit: false,
              supabase_fallback_reason: supabaseFallbackReason,
              http_status: response.status,
              duration_ms: Date.now() - startedAt,
            }
          );
          return {
            clash: {
              ...payload.clash,
              category: parseDuelCategory(payload.clash.category),
            },
            source,
          };
        }

        const errorCode: DailyClashErrorCode = response.ok ? 'empty' : 'http';
        const errorMessage =
          payload?.error ??
          `Could not load today's ${category} deck (HTTP ${response.status}).`;
        span.setAttributes({
          'duel.source': 'error',
          'duel.error_code': errorCode,
          'http.response.status_code': response.status,
        });
        Sentry.logger.error(
          Sentry.logger.fmt`Failed to load ${category} daily clash (${errorCode})`,
          {
            category,
            play_date: playDate,
            error_code: errorCode,
            http_status: response.status,
            error_message: errorMessage,
            supabase_attempted: supabaseAttempted,
            supabase_fallback_reason: supabaseFallbackReason,
            duration_ms: Date.now() - startedAt,
          }
        );
        return {
          clash: null,
          source: 'error',
          errorCode,
          errorStatus: response.ok ? undefined : response.status,
          error: errorMessage,
        };
      } catch (err) {
        const errorMessage =
          err instanceof Error
            ? err.message
            : 'Network error while fetching today’s live track deck.';
        span.setAttributes({
          'duel.source': 'error',
          'duel.error_code': 'network',
        });
        Sentry.logger.error(
          Sentry.logger.fmt`Failed to load ${category} daily clash (network)`,
          {
            category,
            play_date: playDate,
            error_code: 'network',
            error_message: errorMessage,
            supabase_attempted: supabaseAttempted,
            supabase_fallback_reason: supabaseFallbackReason,
            duration_ms: Date.now() - startedAt,
          }
        );
        return {
          clash: null,
          source: 'error',
          errorCode: 'network',
          error: errorMessage,
        };
      }
    }
  );
}

export interface ChartRunBatchFetchResult {
  matchups: Matchup[];
  nextAnchor: Track | null;
  source: ChartRunBatchSource | 'error';
  poolSize: number;
  error?: string;
  errorCode?: DailyClashErrorCode;
  errorStatus?: number;
}

/**
 * Fetches the next rolling batch of difficulty-scaled matchups for
 * Chart Run — Infinite Survival from `/api/chart-run`.
 */
export async function fetchChartRunBatch(
  request: ChartRunBatchRequest
): Promise<ChartRunBatchFetchResult> {
  return Sentry.startSpan(
    {
      name: 'chart_run.fetch_batch',
      op: 'duel.load',
      attributes: {
        'chart_run.start_round': request.startRound,
        'chart_run.batch_size': request.batchSize ?? 15,
      },
    },
    async (span) => {
      try {
        const response = await fetch('/api/chart-run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(request),
        });
        const payload = (await response.json().catch(() => null)) as
          | (Partial<ChartRunBatchResponse> & { error?: string })
          | null;

        if (
          response.ok &&
          payload &&
          Array.isArray(payload.matchups) &&
          payload.matchups.length > 0
        ) {
          const source: ChartRunBatchSource = payload.source ?? 'live-deezer';
          span.setAttributes({
            'chart_run.source': source,
            'chart_run.matchup_count': payload.matchups.length,
            'chart_run.pool_size': payload.poolSize ?? 0,
            'http.response.status_code': response.status,
          });
          return {
            matchups: payload.matchups,
            nextAnchor:
              payload.nextAnchor ??
              payload.matchups[payload.matchups.length - 1]?.track_b ??
              null,
            source,
            poolSize: payload.poolSize ?? 0,
          };
        }

        const errorCode: DailyClashErrorCode = response.ok ? 'empty' : 'http';
        const errorMessage =
          payload?.error ?? `Could not load Chart Run tracks (HTTP ${response.status}).`;
        span.setAttributes({
          'chart_run.source': 'error',
          'chart_run.error_code': errorCode,
          'http.response.status_code': response.status,
        });
        return {
          matchups: [],
          nextAnchor: null,
          source: 'error',
          poolSize: 0,
          errorCode,
          errorStatus: response.ok ? undefined : response.status,
          error: errorMessage,
        };
      } catch (err) {
        const errorMessage =
          err instanceof Error
            ? err.message
            : 'Network error while fetching Chart Run tracks.';
        span.setAttributes({
          'chart_run.source': 'error',
          'chart_run.error_code': 'network',
        });
        return {
          matchups: [],
          nextAnchor: null,
          source: 'error',
          poolSize: 0,
          errorCode: 'network',
          error: errorMessage,
        };
      }
    }
  );
}
