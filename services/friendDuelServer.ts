import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { loadHybridTrackCatalog } from './catalogServer';
import { fetchFreshDeezerPreview, getPrimaryArtistKey, lookupItunesPreviewUrl } from './musicPipeline';
import { calculateCardScore, CARD_DURATION_MS, INITIAL_COMBO } from './scoring';
import {
  FRIEND_DUEL_AVATAR_COLORS,
  FRIEND_DUEL_CODE_LENGTH,
  FRIEND_DUEL_MATCHUP_COUNT,
  FRIEND_DUEL_SONG_COUNT,
  isExpiredDeezerPreviewUrl,
  normalizeSupabaseUrl,
  type ChartRunBatchSource,
  type Direction,
  type FriendDuelCardSubmission,
  type FriendDuelPlayer,
  type FriendDuelRoom,
  type FriendDuelRoomSnapshot,
  type Matchup,
  type Track,
} from './types';

// Unambiguous Crockford-like alphabet (excludes 0/O, 1/I/L)
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function getAdminSupabase(): SupabaseClient | null {
  const url = normalizeSupabaseUrl(process.env.EXPO_PUBLIC_SUPABASE_URL);
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function generateRoomCode(): string {
  const bytes = crypto.randomBytes(FRIEND_DUEL_CODE_LENGTH);
  let code = '';
  for (let i = 0; i < FRIEND_DUEL_CODE_LENGTH; i += 1) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

export function generateHostSecret(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function normalizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (cleaned.length !== FRIEND_DUEL_CODE_LENGTH) return null;
  return cleaned;
}

export function sanitizeClientId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(trimmed)) return null;
  return trimmed;
}

export function sanitizeDisplayName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < 1 || cleaned.length > 20) return null;
  return cleaned;
}

export function pickAvatarColor(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const idx = (hash >>> 0) % FRIEND_DUEL_AVATAR_COLORS.length;
  return FRIEND_DUEL_AVATAR_COLORS[idx];
}

function cryptoRandomFloat(): number {
  return crypto.randomBytes(4).readUInt32BE(0) / 0x100000000;
}

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(cryptoRandomFloat() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function refreshExpiredDeckPreviews(matchups: Matchup[]): Promise<Matchup[]> {
  const expiredTracks = new Map<string, Track>();
  for (const matchup of matchups) {
    for (const track of [matchup.track_a, matchup.track_b]) {
      if (!expiredTracks.has(track.id) && isExpiredDeezerPreviewUrl(track.preview_url, 180_000)) {
        expiredTracks.set(track.id, track);
      }
    }
  }

  if (expiredTracks.size === 0) return matchups;

  const freshUrls = new Map<string, string>();
  const refreshAll = Promise.all(
    Array.from(expiredTracks.values()).map(async (track) => {
      try {
        let freshUrl: string | null = null;
        if (typeof track.deezer_id === 'number' && track.deezer_id > 0) {
          freshUrl = await fetchFreshDeezerPreview(track.deezer_id);
        }
        if (!freshUrl && track.title && track.artist) {
          freshUrl = await lookupItunesPreviewUrl(track.title, track.artist);
        }
        if (freshUrl) {
          freshUrls.set(track.id, freshUrl);
        }
      } catch {
        // Keep original URL so client fallback handles playback gracefully
      }
    })
  );

  await Promise.race([
    refreshAll,
    new Promise<void>((resolve) => {
      setTimeout(resolve, 2500);
    }),
  ]);

  if (freshUrls.size === 0) return matchups;

  const applyFresh = (track: Track): Track => {
    const freshUrl = freshUrls.get(track.id);
    if (!freshUrl) return track;
    return {
      ...track,
      preview_url: freshUrl,
      preview_source: /itunes\.apple\.com|mzstatic\.com/i.test(freshUrl) ? 'itunes' : 'deezer',
    };
  };

  return matchups.map((m) => ({
    ...m,
    track_a: applyFresh(m.track_a),
    track_b: applyFresh(m.track_b),
  }));
}

export interface FriendDuelDeckResult {
  matchups: Matchup[];
  selectedTrackIds: string[];
  resetUsedTrackIds: boolean;
  poolSize: number;
  source: ChartRunBatchSource;
}

const FRIEND_DUEL_ARTIST_COOLDOWN = 10;

/**
 * Pulls 26 unique tracks from the same unified hybrid catalog as Infinite Run
 * (full paginated Supabase `public.tracks` + rolling live multi-era Deezer harvest)
 * and chains them into 25 matchups with no adjacent equal popularities, artist cooldown,
 * and balanced UP/DOWN runs.
 */
export async function buildFriendDuelDeckFromSupabase(
  supabase: SupabaseClient,
  excludeTrackIds: readonly string[] = [],
  seedHint?: string
): Promise<FriendDuelDeckResult> {
  const resolvedSeed =
    seedHint?.trim() || `friend-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;

  let catalog = await loadHybridTrackCatalog({
    supabase,
    seedHint: resolvedSeed,
  });

  const excludeSet = new Set(excludeTrackIds);
  let unseenPool = catalog.tracks.filter(
    (t) => !excludeSet.has(t.id) && !excludeSet.has(t.spotify_id)
  );

  // If this party has nearly exhausted unseen tracks in the current hybrid pool,
  // pull a brand-new live streaming slice before recycling.
  if (unseenPool.length < FRIEND_DUEL_SONG_COUNT + 10) {
    catalog = await loadHybridTrackCatalog({
      supabase,
      seedHint: `${resolvedSeed}:refill`,
      forceLiveRefresh: true,
      queryCount: 8,
      playlistCount: 10,
    });
    unseenPool = catalog.tracks.filter(
      (t) => !excludeSet.has(t.id) && !excludeSet.has(t.spotify_id)
    );
  }

  const dedupedPool = catalog.tracks;

  if (dedupedPool.length < FRIEND_DUEL_SONG_COUNT) {
    throw new Error(
      `Not enough tracks in catalog (${dedupedPool.length}/${FRIEND_DUEL_SONG_COUNT}) to start a Friend Duel.`
    );
  }

  let workingPool: Track[];
  let resetUsedTrackIds = false;

  if (unseenPool.length >= FRIEND_DUEL_SONG_COUNT + 4) {
    workingPool = unseenPool;
  } else {
    // Room has played through nearly the entire catalog; recycle while avoiding the most recent 26 songs if possible
    resetUsedTrackIds = true;
    const recentOnly = new Set(excludeTrackIds.slice(-FRIEND_DUEL_SONG_COUNT));
    const avoidLastGame = dedupedPool.filter(
      (t) => !recentOnly.has(t.id) && !recentOnly.has(t.spotify_id)
    );
    workingPool =
      avoidLastGame.length >= FRIEND_DUEL_SONG_COUNT + 4 ? avoidLastGame : [...dedupedPool];
  }

  // Pick a healthy opening anchor across the full recognizable spectrum (25..95)
  const shuffled = shuffleInPlace([...workingPool]);
  const anchorCandidates = shuffled.filter((t) => t.popularity >= 25 && t.popularity <= 95);
  const preferredAnchors = anchorCandidates.filter(
    (t) => Boolean(t.preview_url) && !isExpiredDeezerPreviewUrl(t.preview_url, 180_000)
  );
  let currentAnchor = preferredAnchors[0] ?? anchorCandidates[0] ?? shuffled[0];

  const usedInDeck = new Set<string>([currentAnchor.id]);
  const selectedTrackIds: string[] = [currentAnchor.id];
  const recentArtists: string[] = [getPrimaryArtistKey(currentAnchor.artist)];
  const recentDirections: Direction[] = [];
  const matchups: Matchup[] = [];

  for (let cardIndex = 0; cardIndex < FRIEND_DUEL_MATCHUP_COUNT; cardIndex += 1) {
    const anchorPop = currentAnchor.popularity;
    const available = workingPool.filter(
      (candidate) => !usedInDeck.has(candidate.id) && candidate.popularity !== anchorPop
    );

    if (available.length === 0) break;

    const lastThreeSameDir: Direction | null =
      recentDirections.length >= 3 &&
      recentDirections[recentDirections.length - 1] ===
        recentDirections[recentDirections.length - 2] &&
      recentDirections[recentDirections.length - 2] ===
        recentDirections[recentDirections.length - 3]
        ? recentDirections[recentDirections.length - 1]
        : null;

    const cooledArtists = new Set(recentArtists);

    // Gently tighten deltas slightly in the back half of the 25-card duel for exciting finishes
    const targetMinDelta = cardIndex < 8 ? 10 : cardIndex < 17 ? 5 : 2;
    const targetMaxDelta = cardIndex < 8 ? 38 : cardIndex < 17 ? 24 : 16;

    const scored = available.map((candidate) => {
      const delta = Math.abs(candidate.popularity - anchorPop);
      const dir: Direction = candidate.popularity > anchorPop ? 'UP' : 'DOWN';

      let penalty = 0;

      // Soft preference for fun delta band
      if (delta < targetMinDelta) {
        penalty += (targetMinDelta - delta) * 4;
      } else if (delta > targetMaxDelta) {
        penalty += (delta - targetMaxDelta) * 2.5;
      }

      // Artist cooldown
      if (cooledArtists.has(getPrimaryArtistKey(candidate.artist))) {
        penalty += 140;
      }

      // Avoid 4+ identical UP/DOWN answers in a row
      if (lastThreeSameDir && dir === lastThreeSameDir) {
        penalty += 35;
      }

      // Prefer tracks with ready-to-play non-expired audio previews to keep external API calls at ~0
      if (!candidate.preview_url) {
        penalty += 18;
      } else if (isExpiredDeezerPreviewUrl(candidate.preview_url, 180_000)) {
        penalty += 12;
      }

      // Randomize among comparable candidates so every game feels fresh
      penalty += cryptoRandomFloat() * 24;

      return { candidate, penalty };
    });

    scored.sort((a, b) => a.penalty - b.penalty);
    const chosen = scored[0]?.candidate;
    if (!chosen) break;

    const correctDirection: Direction = chosen.popularity > anchorPop ? 'UP' : 'DOWN';
    matchups.push({
      card_index: cardIndex,
      track_a: currentAnchor,
      track_b: chosen,
      correct_direction: correctDirection,
    });

    usedInDeck.add(chosen.id);
    selectedTrackIds.push(chosen.id);
    recentArtists.push(getPrimaryArtistKey(chosen.artist));
    if (recentArtists.length > FRIEND_DUEL_ARTIST_COOLDOWN) recentArtists.shift();

    recentDirections.push(correctDirection);
    if (recentDirections.length > 4) recentDirections.shift();

    currentAnchor = chosen;
  }

  if (matchups.length < FRIEND_DUEL_MATCHUP_COUNT) {
    throw new Error(
      `Could only assemble ${matchups.length}/${FRIEND_DUEL_MATCHUP_COUNT} valid matchups from catalog.`
    );
  }

  const hydratedMatchups = await refreshExpiredDeckPreviews(matchups);

  return {
    matchups: hydratedMatchups,
    selectedTrackIds,
    resetUsedTrackIds,
    poolSize: dedupedPool.length,
    source: catalog.source,
  };
}

/**
 * Recomputes a player's score authoritatively on the server from their submitted card guesses
 * and remaining times using the exact same Daily Duel `calculateCardScore` formula.
 */
export function verifyFriendDuelSubmission(
  matchups: readonly Matchup[],
  rawSubmissions: readonly FriendDuelCardSubmission[]
): { score: number; correctCount: number; avgAnswerMs: number } {
  const totalCards = matchups.length;
  const byIndex = new Map<number, FriendDuelCardSubmission>();

  for (const sub of rawSubmissions) {
    if (
      typeof sub?.cardIndex === 'number' &&
      Number.isInteger(sub.cardIndex) &&
      sub.cardIndex >= 0 &&
      sub.cardIndex < totalCards &&
      (sub.guess === 'UP' || sub.guess === 'DOWN' || sub.guess === 'TIMEOUT')
    ) {
      byIndex.set(sub.cardIndex, sub);
    }
  }

  let score = 0;
  let combo = INITIAL_COMBO;
  let correctCount = 0;
  let totalAnswerMs = 0;

  for (let i = 0; i < totalCards; i += 1) {
    const matchup = matchups[i];
    const sub = byIndex.get(i);
    const guess = sub?.guess ?? 'TIMEOUT';
    const rawRemaining =
      typeof sub?.remainingMs === 'number' && Number.isFinite(sub.remainingMs)
        ? sub.remainingMs
        : 0;
    const clampedRemaining = Math.max(0, Math.min(CARD_DURATION_MS, Math.round(rawRemaining)));
    const elapsedMs = guess === 'TIMEOUT' ? CARD_DURATION_MS : CARD_DURATION_MS - clampedRemaining;
    const isCorrect = guess !== 'TIMEOUT' && guess === matchup.correct_direction;

    const result = calculateCardScore({
      isCorrect,
      remainingMs: clampedRemaining,
      comboMultiplier: combo,
      currentScore: score,
      totalCards,
    });

    score = result.nextScore;
    combo = result.nextCombo;
    if (isCorrect) correctCount += 1;
    totalAnswerMs += elapsedMs;
  }

  const avgAnswerMs = totalCards > 0 ? Math.round(totalAnswerMs / totalCards) : CARD_DURATION_MS;
  return { score, correctCount, avgAnswerMs };
}

export async function fetchSanitizedRoomSnapshot(
  supabase: SupabaseClient,
  roomId: string,
  options?: { includeMatchups?: boolean }
): Promise<FriendDuelRoomSnapshot | null> {
  const includeMatchups = options?.includeMatchups ?? true;
  const selectColumns = includeMatchups
    ? 'id, code, status, max_players, round_number, started_at, finished_at, expires_at, host_last_seen_at, matchups'
    : 'id, code, status, max_players, round_number, started_at, finished_at, expires_at, host_last_seen_at';

  const { data: roomRow, error: roomError } = await supabase
    .from('friend_duel_rooms')
    .select(selectColumns)
    .eq('id', roomId)
    .maybeSingle();

  if (roomError || !roomRow) return null;

  const typedRoom = roomRow as unknown as {
    id: string;
    code: string;
    status: FriendDuelRoom['status'];
    max_players: number;
    round_number: number;
    started_at?: string | null;
    finished_at?: string | null;
    expires_at: string;
    host_last_seen_at?: string | null;
    matchups?: unknown;
  };

  const { data: playerRows, error: playersError } = await supabase
    .from('friend_duel_players')
    .select(
      'id, client_id, display_name, avatar_color, is_host, bot_difficulty, status, current_card_index, score, correct_count, avg_answer_ms, joined_at, finished_at'
    )
    .eq('room_id', roomId)
    .neq('status', 'left')
    .order('joined_at', { ascending: true });

  if (playersError) return null;

  const room: FriendDuelRoom = {
    id: typedRoom.id,
    code: typedRoom.code,
    status: typedRoom.status,
    max_players: typedRoom.max_players,
    round_number: typedRoom.round_number,
    started_at: typedRoom.started_at ?? null,
    finished_at: typedRoom.finished_at ?? null,
    expires_at: typedRoom.expires_at,
    host_last_seen_at: typedRoom.host_last_seen_at ?? null,
    matchups:
      includeMatchups && Array.isArray(typedRoom.matchups)
        ? (typedRoom.matchups as Matchup[])
        : null,
  };

  return {
    room,
    players: (playerRows ?? []) as FriendDuelPlayer[],
  };
}
