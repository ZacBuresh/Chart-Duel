import { createClient } from '@supabase/supabase-js';

import { generateDailyClash } from '../../../services/musicPipeline';
import {
  getLocalIsoDate,
  parseDuelCategory,
  type DailyClash,
} from '../../../services/types';

interface CachedDeck {
  clash: DailyClash;
  pipeline: string;
}

const memoryDeckCache = new Map<string, CachedDeck>();

function getServiceSupabase() {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const requestedDate = url.searchParams.get('date')?.trim();
    const playDate =
      requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
        ? requestedDate
        : getLocalIsoDate();
    const category = parseDuelCategory(url.searchParams.get('category'));
    const forceRefresh = url.searchParams.get('refresh') === '1';
    const cacheKey = `${playDate}:${category}`;

    if (!forceRefresh) {
      const cached = memoryDeckCache.get(cacheKey);
      if (cached) {
        return Response.json(
          { clash: cached.clash, pipeline: cached.pipeline, cached: true },
          { headers: { 'Cache-Control': 'public, max-age=300' } }
        );
      }

      // Check Supabase first so all players share the persisted daily deck when available
      const supabase = getServiceSupabase();
      if (supabase) {
        const { data: existingRow } = await supabase
          .from('daily_clashes')
          .select('id, play_date, category, theme_title, matchups')
          .eq('play_date', playDate)
          .eq('category', category)
          .maybeSingle();

        if (
          existingRow &&
          Array.isArray(existingRow.matchups) &&
          existingRow.matchups.length >= 10
        ) {
          const clash: DailyClash = {
            ...(existingRow as DailyClash),
            category: parseDuelCategory(existingRow.category),
          };
          memoryDeckCache.set(cacheKey, { clash, pipeline: 'supabase' });
          return Response.json(
            { clash, pipeline: 'supabase', cached: true },
            { headers: { 'Cache-Control': 'public, max-age=300' } }
          );
        }
      }
    }

    const { clash, pipeline } = await generateDailyClash({
      playDate,
      category,
      spotifyClientId: process.env.SPOTIFY_CLIENT_ID?.trim(),
      spotifyClientSecret: process.env.SPOTIFY_CLIENT_SECRET?.trim(),
    });

    memoryDeckCache.set(cacheKey, { clash, pipeline });

    // Best-effort persist into Supabase if a Service Role key is configured
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
    if (supabaseUrl && serviceRoleKey) {
      const adminSupabase = createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false },
      });
      await adminSupabase.from('daily_clashes').upsert(
        {
          play_date: clash.play_date,
          category: clash.category,
          theme_title: clash.theme_title,
          matchups: clash.matchups,
        },
        { onConflict: 'play_date,category' }
      );
    }

    return Response.json(
      { clash, pipeline, cached: false },
      { headers: { 'Cache-Control': 'public, max-age=300' } }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to generate daily duel.';
    return Response.json({ error: message }, { status: 500 });
  }
}
