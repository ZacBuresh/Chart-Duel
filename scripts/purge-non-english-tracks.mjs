#!/usr/bin/env node
/**
 * Scrubs existing non-English rows from Supabase `public.tracks` using the exact
 * `services/englishFilter.ts` filter and clears recent/upcoming `public.daily_clashes`
 * so Daily Duel immediately regenerates English-only decks.
 *
 * Usage:
 *   node scripts/purge-non-english-tracks.mjs --dry-run
 *   node scripts/purge-non-english-tracks.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { getNonEnglishReason } from '../services/englishFilter.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadDotEnv(path.join(rootDir, '.env'));

const dryRun = process.argv.includes('--dry-run');
const supabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '')
  .trim()
  .replace(/\/rest\/v1\/?$/i, '')
  .replace(/\/+$/, '');
const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    'Missing EXPO_PUBLIC_SUPABASE_URL (or SUPABASE_URL) and/or SUPABASE_SERVICE_ROLE_KEY in .env.'
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false },
});

async function main() {
  const allRows = [];
  const pageSize = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('tracks')
      .select('id, title, artist, album_name, isrc')
      .range(from, from + pageSize - 1);

    if (error) {
      console.error('Failed to read public.tracks:', error.message);
      process.exit(1);
    }
    if (!data || data.length === 0) break;
    allRows.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  const toDelete = [];
  for (const row of allRows) {
    const reason = getNonEnglishReason({
      title: String(row.title ?? ''),
      artist: String(row.artist ?? ''),
      albumName: typeof row.album_name === 'string' ? row.album_name : null,
      isrc: typeof row.isrc === 'string' ? row.isrc : null,
    });
    if (reason) {
      toDelete.push({ id: row.id, title: row.title, artist: row.artist, reason });
    }
  }

  console.log(
    `Scanned ${allRows.length} tracks in public.tracks. Found ${toDelete.length} non-English track(s).`
  );

  for (const item of toDelete.slice(0, 30)) {
    console.log(`  - [${item.reason}] ${item.artist} — ${item.title}`);
  }
  if (toDelete.length > 30) {
    console.log(`  ... and ${toDelete.length - 30} more.`);
  }

  const yesterdayIso = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const { data: recentClashes, error: clashSelectErr } = await supabase
    .from('daily_clashes')
    .select('play_date, category, matchups')
    .gte('play_date', yesterdayIso)
    .order('play_date', { ascending: true });

  if (clashSelectErr) {
    console.error('Warning: failed to inspect daily_clashes:', clashSelectErr.message);
  } else if (Array.isArray(recentClashes)) {
    let flaggedClashes = 0;
    console.log(
      `\nInspected ${recentClashes.length} cached daily_clashes deck(s) from ${yesterdayIso} onward:`
    );
    for (const row of recentClashes) {
      const seen = new Set();
      const nonEnglishInDeck = [];
      for (const m of Array.isArray(row.matchups) ? row.matchups : []) {
        for (const t of [m?.track_a, m?.track_b]) {
          if (!t?.title || !t?.artist) continue;
          const key = `${t.artist}::${t.title}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const reason = getNonEnglishReason({
            title: String(t.title),
            artist: String(t.artist),
            albumName: typeof t.album_name === 'string' ? t.album_name : null,
            isrc: typeof t.isrc === 'string' ? t.isrc : null,
          });
          if (reason) {
            nonEnglishInDeck.push(`[${reason}] ${t.artist} — ${t.title}`);
          }
        }
      }
      if (nonEnglishInDeck.length > 0) {
        flaggedClashes += 1;
        console.log(
          `  - ${row.play_date} (${row.category}): ${nonEnglishInDeck.length} non-English track(s):`
        );
        for (const line of nonEnglishInDeck) {
          console.log(`      • ${line}`);
        }
      }
    }
    if (flaggedClashes === 0) {
      console.log('  All recent/upcoming daily_clashes decks are already English-only.');
    }
  }

  if (dryRun) {
    console.log('\nDry run complete — no rows were deleted.');
    return;
  }

  let deletedTracks = 0;
  for (let i = 0; i < toDelete.length; i += 100) {
    const chunk = toDelete.slice(i, i + 100).map((item) => item.id);
    const { error } = await supabase.from('tracks').delete().in('id', chunk);
    if (error) {
      console.error('Error deleting chunk from public.tracks:', error.message);
      process.exit(1);
    }
    deletedTracks += chunk.length;
  }

  const { error: clashErr } = await supabase
    .from('daily_clashes')
    .delete()
    .gte('play_date', yesterdayIso);

  if (clashErr) {
    console.error('Warning: failed to clear daily_clashes:', clashErr.message);
  } else {
    console.log(`Cleared daily_clashes from ${yesterdayIso} onward.`);
  }

  console.log(`Deleted ${deletedTracks} non-English track(s) from public.tracks.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
