export type Direction = 'UP' | 'DOWN';
export type DuelCategory = 'general' | 'pop' | 'rap' | 'rock';
export type PopularitySource = 'spotify' | 'deezer' | 'hybrid';

export interface CategoryMeta {
  id: DuelCategory;
  label: string;
  subtitle: string;
  accentColor: string;
}

export const DEFAULT_CATEGORY: DuelCategory = 'general';

export const DUEL_CATEGORIES: readonly CategoryMeta[] = [
  {
    id: 'general',
    label: 'General',
    subtitle: 'All-genre chart hits',
    accentColor: '#22C55E',
  },
  {
    id: 'pop',
    label: 'Pop',
    subtitle: 'Chart-topping pop anthems',
    accentColor: '#F472B6',
  },
  {
    id: 'rap',
    label: 'Rap',
    subtitle: 'Hip-hop & rap heavyweights',
    accentColor: '#F59E0B',
  },
  {
    id: 'rock',
    label: 'Rock',
    subtitle: 'Iconic rock classics & anthems',
    accentColor: '#38BDF8',
  },
] as const;

export function parseDuelCategory(value?: string | string[] | null): DuelCategory {
  const raw = Array.isArray(value) ? value[0] : value;
  const normalized = raw?.trim().toLowerCase();
  if (
    normalized === 'general' ||
    normalized === 'pop' ||
    normalized === 'rap' ||
    normalized === 'rock'
  ) {
    return normalized;
  }
  return DEFAULT_CATEGORY;
}

export function getCategoryMeta(category: DuelCategory): CategoryMeta {
  return DUEL_CATEGORIES.find((item) => item.id === category) ?? DUEL_CATEGORIES[0];
}

export function normalizeSupabaseUrl(rawUrl?: string | null): string | undefined {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return undefined;
  return trimmed.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
}

export function getLocalIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isDeezerPreviewUrl(url?: string | null): boolean {
  if (!url) return false;
  return /dzcdn\.net|deezer\.com|hdnea=/i.test(url);
}

/**
 * Extracts the Unix expiration timestamp (in milliseconds) from a signed Deezer
 * preview URL's `hdnea=exp=<seconds>` token, or null if none is present.
 */
export function parseDeezerPreviewExpiryMs(url?: string | null): number | null {
  if (!url || !isDeezerPreviewUrl(url)) return null;
  const match = url.match(/(?:hdnea=[^&]*?|[?&~])exp=(\d{9,12})/i);
  if (!match) return null;
  const expSeconds = Number(match[1]);
  if (!Number.isFinite(expSeconds) || expSeconds <= 0) return null;
  return expSeconds * 1000;
}

export function isExpiredDeezerPreviewUrl(
  url?: string | null,
  bufferMs = 60_000,
  nowMs: number = Date.now()
): boolean {
  const expMs = parseDeezerPreviewExpiryMs(url);
  if (expMs === null) return false;
  return nowMs + bufferMs >= expMs;
}

export interface Track {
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

export interface Matchup {
  card_index: number;
  track_a: Track;
  track_b: Track;
  correct_direction: Direction;
}

export interface DailyClash {
  id: string;
  play_date: string;
  category: DuelCategory;
  theme_title: string;
  matchups: Matchup[];
}

export function hasAdjacentEqualPopularity(matchups: readonly Matchup[]): boolean {
  return matchups.some((matchup) => matchup.track_a.popularity === matchup.track_b.popularity);
}

export type ChartRunDifficultyTierId =
  | 'warmup'
  | 'rising'
  | 'veteran'
  | 'tight'
  | 'razor'
  | 'sudden';

export interface ChartRunDifficultyTier {
  id: ChartRunDifficultyTierId;
  minRound: number;
  minDelta: number;
  maxDelta: number;
}

export type ChartRunBatchSource = 'supabase-pool' | 'live-deezer' | 'hybrid-pool';

export interface ChartRunBatchRequest {
  runId: string;
  startRound: number;
  batchSize?: number;
  anchorTrack: Track | null;
  excludeRunTrackIds: string[];
  recentTrackIds: string[];
  recentArtists?: string[];
}

export interface ChartRunBatchResponse {
  matchups: Matchup[];
  nextAnchor: Track | null;
  source: ChartRunBatchSource;
  poolSize: number;
}

// ============================================================================
// Friend Duel — Multiplayer QR Party Mode
// ============================================================================

export const MIN_FRIEND_DUEL_PLAYERS = 2;
export const MAX_FRIEND_DUEL_PLAYERS = 8;
export const MAX_FRIEND_DUEL_BOTS = 7;
export const FRIEND_DUEL_SONG_COUNT = 26;
export const FRIEND_DUEL_MATCHUP_COUNT = 25;
export const FRIEND_DUEL_CODE_LENGTH = 6;
export const FRIEND_DUEL_COUNTDOWN_MS = 3000;
export const FRIEND_DUEL_HOST_DISCONNECT_MS = 30_000;

export type FriendDuelBotDifficulty = 'easy' | 'medium' | 'hard';
export const DEFAULT_BOT_DIFFICULTY: FriendDuelBotDifficulty = 'medium';
export const FRIEND_DUEL_BOT_DIFFICULTIES: readonly FriendDuelBotDifficulty[] = [
  'easy',
  'medium',
  'hard',
] as const;

export const FRIEND_DUEL_AVATAR_COLORS = [
  '#22C55E', // Emerald
  '#38BDF8', // Sky
  '#F472B6', // Pink
  '#F59E0B', // Amber
  '#A78BFA', // Violet
  '#FB7185', // Rose
  '#2DD4BF', // Teal
  '#FACC15', // Yellow
] as const;

export type FriendDuelRoomStatus = 'waiting' | 'playing' | 'finished';
export type FriendDuelPlayerStatus = 'joined' | 'playing' | 'finished' | 'left';

export interface FriendDuelPlayer {
  id: string;
  client_id: string;
  display_name: string;
  avatar_color: string;
  is_host: boolean;
  bot_difficulty: FriendDuelBotDifficulty | null;
  status: FriendDuelPlayerStatus;
  current_card_index: number;
  score: number;
  correct_count: number;
  avg_answer_ms: number | null;
  joined_at: string;
  finished_at: string | null;
}

export function isFriendDuelBot(player: Pick<FriendDuelPlayer, 'bot_difficulty' | 'client_id'>): boolean {
  return (
    player.bot_difficulty !== null ||
    player.client_id.startsWith('bot_') ||
    player.client_id.startsWith('dev_bot_')
  );
}

export interface FriendDuelRankedPlayer extends FriendDuelPlayer {
  rank: number;
  isWinner: boolean;
  isTied: boolean;
}

export interface FriendDuelRoom {
  id: string;
  code: string;
  status: FriendDuelRoomStatus;
  max_players: number;
  round_number: number;
  started_at: string | null;
  finished_at: string | null;
  expires_at: string;
  host_last_seen_at?: string | null;
  matchups: Matchup[] | null;
}

export interface FriendDuelRoomSnapshot {
  room: FriendDuelRoom;
  players: FriendDuelPlayer[];
}

export interface FriendDuelCardSubmission {
  cardIndex: number;
  guess: Direction | 'TIMEOUT';
  remainingMs: number;
}

