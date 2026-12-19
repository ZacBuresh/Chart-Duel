import type { FriendDuelCardSubmission } from './types';
import {
  CHART_RUN_MAX_HEARTS,
  clampCombo,
  getRankGrade,
  MAX_SCORE,
  type RankGrade,
} from './scoring';
import {
  DEFAULT_CATEGORY,
  DUEL_CATEGORIES,
  parseDuelCategory,
  type ChartRunBatchSource,
  type Direction,
  type DuelCategory,
  type Matchup,
  type Track,
} from './supabase';

export type DuelOutcome = 'correct' | 'wrong' | 'timeout';
export type DuelGuess = Direction | 'TIMEOUT';

export interface PersistedDailyDuelState {
  playDate: string;
  category: DuelCategory;
  currentCardIndex: number;
  score: number;
  comboMultiplier: number;
  results: DuelOutcome[];
  guesses: DuelGuess[];
  pointsByCard: (number | null)[];
  answerTimesMs: number[];
  completed: boolean;
  updatedAt: string;
}

export interface AudioPreferences {
  volume: number;
  isMuted: boolean;
}

export type AppLanguage = 'en' | 'es' | 'fr';

export interface RetentionProfile {
  firstSeenDate: string;
  lastVisitDate: string;
  activeDaysCount: number;
  visitStreakDays: number;
  lastPlayDate: string | null;
  playStreakDays: number;
}

export interface RetentionVisitResult {
  profile: RetentionProfile;
  isFirstVisitToday: boolean;
  isNewUser: boolean;
  daysSinceFirstSeen: number;
}

export interface RetentionPlayResult {
  profile: RetentionProfile;
  isFirstCompletionToday: boolean;
}

export interface ActivePlayStreak {
  streakDays: number;
  playedToday: boolean;
}

export const DAILY_RANK_GRADES: readonly RankGrade[] = ['S', 'A', 'B', 'C', 'D', 'F'];

export interface DailyRankHistory {
  counts: Record<RankGrade, number>;
  totalCompleted: number;
}

interface PersistedDailyRankHistory {
  runs: Record<string, RankGrade>;
}

const DAILY_DUEL_KEY_PREFIX = 'chart_duel_daily_';
const AUDIO_PREFS_KEY = 'chart_duel_audio_prefs';
const LANGUAGE_PREF_KEY = 'chart_duel_language';
const RETENTION_PROFILE_KEY = 'chart_duel_retention';
const ANON_USER_ID_KEY = 'chart_duel_anon_id';
const FIRST_DUEL_HELP_SEEN_KEY = 'chart_duel_first_duel_help_seen';
const PWA_INSTALL_PROMPT_DISMISSED_KEY = 'chart_duel_pwa_prompt_dismissed';
const DAILY_RANK_HISTORY_KEY = 'chart_duel_daily_rank_history';
const CHART_RUN_STATS_KEY = 'chart_duel_chart_run_stats';
const CHART_RUN_RECENT_TRACKS_KEY = 'chart_duel_chart_run_recent_tracks';
const CHART_RUN_ACTIVE_RUN_KEY = 'chart_duel_chart_run_active';
const FRIEND_DUEL_NICKNAME_KEY = 'chart_duel_friend_nickname';
const FRIEND_DUEL_SESSION_KEY = 'chart_duel_friend_session';
const FRIEND_DUEL_PROGRESS_KEY = 'chart_duel_friend_progress';
export const CHART_RUN_RECENT_TRACKS_LIMIT = 450;
export const DEFAULT_AUDIO_VOLUME = 0.5;

let firstDuelHelpSeenMemory = false;
let pwaInstallPromptDismissedMemory = false;
let dailyRankHistoryRunsMemory: Record<string, RankGrade> | null = null;
let chartRunStatsMemory: ChartRunStats | null = null;
let chartRunRecentTracksMemory: string[] | null = null;
let chartRunActiveStateMemory: PersistedChartRunState | null = null;

export interface ChartRunStats {
  highScore: number;
  bestStreak: number;
  totalRuns: number;
  lastPlayedAt: string | null;
}

export interface ChartRunRecordResult {
  stats: ChartRunStats;
  isNewHighScore: boolean;
  previousHighScore: number;
}

export interface PersistedChartRunState {
  runId: string;
  currentCardIndex: number;
  upcomingMatchups: Matchup[];
  nextAnchor: Track | null;
  seenRunTrackIds: string[];
  seenRunArtists: string[];
  score: number;
  previousHighScore: number;
  hearts: number;
  heartRecoveryProgress: number;
  heartsRestored: number;
  currentStreak: number;
  bestStreak: number;
  roundsPlayed: number;
  dataSource: ChartRunBatchSource | 'error';
  updatedAt: string;
}

function getBrowserLocalStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

export function getDailyDuelStorageKey(
  playDate: string,
  category: DuelCategory = DEFAULT_CATEGORY
): string {
  return `${DAILY_DUEL_KEY_PREFIX}${playDate}_${category}`;
}

function getLegacyDailyDuelStorageKey(playDate: string): string {
  return `${DAILY_DUEL_KEY_PREFIX}${playDate}`;
}

export function getStorageItem<T>(key: string): T | null {
  const storage = getBrowserLocalStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function setStorageItem<T>(key: string, value: T): void {
  const storage = getBrowserLocalStorage();
  if (!storage) return;

  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function removeStorageItem(key: string): void {
  const storage = getBrowserLocalStorage();
  if (!storage) return;

  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage access errors
  }
}

function isValidOutcome(value: unknown): value is DuelOutcome {
  return value === 'correct' || value === 'wrong' || value === 'timeout';
}

function isValidGuess(value: unknown): value is DuelGuess {
  return value === 'UP' || value === 'DOWN' || value === 'TIMEOUT';
}

export function loadDailyDuelState(
  playDate: string,
  category: DuelCategory = DEFAULT_CATEGORY
): PersistedDailyDuelState | null {
  const parsed =
    getStorageItem<Partial<PersistedDailyDuelState>>(
      getDailyDuelStorageKey(playDate, category)
    ) ??
    (category === DEFAULT_CATEGORY
      ? getStorageItem<Partial<PersistedDailyDuelState>>(getLegacyDailyDuelStorageKey(playDate))
      : null);
  if (!parsed || typeof parsed !== 'object') return null;

  if (
    typeof parsed.playDate !== 'string' ||
    typeof parsed.currentCardIndex !== 'number' ||
    !Number.isInteger(parsed.currentCardIndex) ||
    parsed.currentCardIndex < 0 ||
    typeof parsed.score !== 'number' ||
    !Number.isFinite(parsed.score) ||
    parsed.score < 0 ||
    typeof parsed.comboMultiplier !== 'number' ||
    !Number.isFinite(parsed.comboMultiplier) ||
    !Array.isArray(parsed.results) ||
    !parsed.results.every(isValidOutcome) ||
    typeof parsed.completed !== 'boolean'
  ) {
    return null;
  }

  const answerTimesMs = Array.isArray(parsed.answerTimesMs)
    ? parsed.answerTimesMs.filter(
        (ms): ms is number => typeof ms === 'number' && Number.isFinite(ms) && ms >= 0
      )
    : [];

  const guesses = Array.isArray(parsed.guesses) ? parsed.guesses.filter(isValidGuess) : [];

  const pointsByCard = Array.isArray(parsed.pointsByCard)
    ? parsed.pointsByCard.map((pts) =>
        typeof pts === 'number' && Number.isFinite(pts) && pts >= 0 ? pts : null
      )
    : [];

  return {
    playDate: parsed.playDate,
    category: parseDuelCategory(parsed.category ?? category),
    currentCardIndex: parsed.currentCardIndex,
    score: Math.min(MAX_SCORE, parsed.score),
    comboMultiplier: clampCombo(parsed.comboMultiplier),
    results: parsed.results,
    guesses,
    pointsByCard,
    answerTimesMs,
    completed: parsed.completed,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
  };
}

export function loadAllDailyDuelStates(
  playDate: string
): Record<DuelCategory, PersistedDailyDuelState | null> {
  const states = {} as Record<DuelCategory, PersistedDailyDuelState | null>;
  for (const meta of DUEL_CATEGORIES) {
    states[meta.id] = loadDailyDuelState(playDate, meta.id);
  }
  return states;
}

export function saveDailyDuelState(state: PersistedDailyDuelState): void {
  setStorageItem(getDailyDuelStorageKey(state.playDate, state.category), state);
  if (state.completed || state.results.length > 0) {
    markFirstDuelHelpSeen();
  }
}

export function clearDailyDuelState(
  playDate: string,
  category: DuelCategory = DEFAULT_CATEGORY
): void {
  removeStorageItem(getDailyDuelStorageKey(playDate, category));
}

export function clearAllDailyDuelStates(playDate: string): void {
  for (const meta of DUEL_CATEGORIES) {
    removeStorageItem(getDailyDuelStorageKey(playDate, meta.id));
  }
  removeStorageItem(getLegacyDailyDuelStorageKey(playDate));
}

export function resetDailyPlaysAndOnboarding(): void {
  firstDuelHelpSeenMemory = false;
  chartRunActiveStateMemory = null;
  dailyRankHistoryRunsMemory = null;
  removeStorageItem(FIRST_DUEL_HELP_SEEN_KEY);
  removeStorageItem(RETENTION_PROFILE_KEY);
  removeStorageItem(CHART_RUN_ACTIVE_RUN_KEY);
  removeStorageItem(DAILY_RANK_HISTORY_KEY);

  const storage = getBrowserLocalStorage();
  if (!storage) return;

  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && key.startsWith(DAILY_DUEL_KEY_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      storage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors
  }
}

export function loadAudioPreferences(): AudioPreferences {
  const parsed = getStorageItem<Partial<AudioPreferences>>(AUDIO_PREFS_KEY);
  if (!parsed || typeof parsed !== 'object') {
    return { volume: DEFAULT_AUDIO_VOLUME, isMuted: false };
  }

  const volume =
    typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
      ? Math.max(0, Math.min(1, parsed.volume))
      : DEFAULT_AUDIO_VOLUME;

  const isMuted = typeof parsed.isMuted === 'boolean' ? parsed.isMuted : volume === 0;

  return { volume, isMuted };
}

export function saveAudioPreferences(prefs: AudioPreferences): void {
  setStorageItem(AUDIO_PREFS_KEY, {
    volume: Math.max(0, Math.min(1, prefs.volume)),
    isMuted: Boolean(prefs.isMuted),
  });
}

export function isAppLanguage(value: unknown): value is AppLanguage {
  return value === 'en' || value === 'es' || value === 'fr';
}

export function loadLanguagePreference(): AppLanguage | null {
  const parsed = getStorageItem<unknown>(LANGUAGE_PREF_KEY);
  return isAppLanguage(parsed) ? parsed : null;
}

export function saveLanguagePreference(language: AppLanguage): void {
  setStorageItem(LANGUAGE_PREF_KEY, language);
}

export function hasSeenFirstDuelHelp(): boolean {
  if (firstDuelHelpSeenMemory) return true;
  return getStorageItem<boolean>(FIRST_DUEL_HELP_SEEN_KEY) === true;
}

export function markFirstDuelHelpSeen(): void {
  firstDuelHelpSeenMemory = true;
  setStorageItem(FIRST_DUEL_HELP_SEEN_KEY, true);
}

export function hasPlayedAnyDailyDuel(): boolean {
  const retention = loadRetentionProfile();
  if (retention && (retention.lastPlayDate !== null || retention.playStreakDays > 0)) {
    return true;
  }

  const storage = getBrowserLocalStorage();
  if (!storage) return false;

  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (!key || !key.startsWith(DAILY_DUEL_KEY_PREFIX)) continue;
      const raw = storage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as Partial<PersistedDailyDuelState> | null;
        if (
          parsed &&
          typeof parsed === 'object' &&
          (parsed.completed === true ||
            (Array.isArray(parsed.results) && parsed.results.length > 0))
        ) {
          return true;
        }
      } catch {
        // Ignore malformed entry and continue scanning
      }
    }
  } catch {
    // Ignore storage access errors
  }

  return false;
}

export function shouldShowFirstDuelHelp(): boolean {
  return !hasSeenFirstDuelHelp() && !hasPlayedAnyDailyDuel();
}

/**
 * Returns a privacy-safe, opaque random ID stored locally in the browser so
 * crash reporting can measure Users Impacted without collecting any PII.
 */
export function getOrCreateAnonymousUserId(): string | null {
  const storage = getBrowserLocalStorage();
  if (!storage) return null;

  try {
    const existing = storage.getItem(ANON_USER_ID_KEY);
    if (existing && /^[a-z0-9-]{8,64}$/i.test(existing)) {
      return existing;
    }

    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `anon-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

    storage.setItem(ANON_USER_ID_KEY, generated);
    return generated;
  } catch {
    return null;
  }
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseIsoDateUtcMs(isoDate: string): number | null {
  if (!ISO_DATE_PATTERN.test(isoDate)) return null;
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return null;
  return Date.UTC(year, month - 1, day);
}

export function diffCalendarDays(fromIsoDate: string, toIsoDate: string): number {
  const fromMs = parseIsoDateUtcMs(fromIsoDate);
  const toMs = parseIsoDateUtcMs(toIsoDate);
  if (fromMs === null || toMs === null) return 0;
  return Math.max(0, Math.round((toMs - fromMs) / 86_400_000));
}

export function isPwaInstallPromptDismissed(): boolean {
  if (pwaInstallPromptDismissedMemory) return true;
  const saved = getStorageItem<boolean>(PWA_INSTALL_PROMPT_DISMISSED_KEY);
  if (saved === true) {
    pwaInstallPromptDismissedMemory = true;
    return true;
  }
  return false;
}

export function dismissPwaInstallPrompt(): void {
  pwaInstallPromptDismissedMemory = true;
  setStorageItem(PWA_INSTALL_PROMPT_DISMISSED_KEY, true);
}

export function loadRetentionProfile(): RetentionProfile | null {
  const parsed = getStorageItem<Partial<RetentionProfile>>(RETENTION_PROFILE_KEY);
  if (!parsed || typeof parsed !== 'object') return null;

  if (
    typeof parsed.firstSeenDate !== 'string' ||
    !ISO_DATE_PATTERN.test(parsed.firstSeenDate) ||
    typeof parsed.lastVisitDate !== 'string' ||
    !ISO_DATE_PATTERN.test(parsed.lastVisitDate) ||
    typeof parsed.activeDaysCount !== 'number' ||
    !Number.isInteger(parsed.activeDaysCount) ||
    parsed.activeDaysCount < 1 ||
    typeof parsed.visitStreakDays !== 'number' ||
    !Number.isInteger(parsed.visitStreakDays) ||
    parsed.visitStreakDays < 1
  ) {
    return null;
  }

  const lastPlayDate =
    typeof parsed.lastPlayDate === 'string' && ISO_DATE_PATTERN.test(parsed.lastPlayDate)
      ? parsed.lastPlayDate
      : null;
  const playStreakDays =
    typeof parsed.playStreakDays === 'number' &&
    Number.isInteger(parsed.playStreakDays) &&
    parsed.playStreakDays >= 0
      ? parsed.playStreakDays
      : 0;

  return {
    firstSeenDate: parsed.firstSeenDate,
    lastVisitDate: parsed.lastVisitDate,
    activeDaysCount: parsed.activeDaysCount,
    visitStreakDays: parsed.visitStreakDays,
    lastPlayDate,
    playStreakDays,
  };
}

export function recordRetentionVisit(todayDate: string): RetentionVisitResult {
  const existing = loadRetentionProfile();

  if (!existing) {
    const created: RetentionProfile = {
      firstSeenDate: todayDate,
      lastVisitDate: todayDate,
      activeDaysCount: 1,
      visitStreakDays: 1,
      lastPlayDate: null,
      playStreakDays: 0,
    };
    setStorageItem(RETENTION_PROFILE_KEY, created);
    return {
      profile: created,
      isFirstVisitToday: true,
      isNewUser: true,
      daysSinceFirstSeen: 0,
    };
  }

  const daysSinceFirstSeen = diffCalendarDays(existing.firstSeenDate, todayDate);
  const isNewUser = daysSinceFirstSeen === 0;

  if (existing.lastVisitDate === todayDate) {
    return {
      profile: existing,
      isFirstVisitToday: false,
      isNewUser,
      daysSinceFirstSeen,
    };
  }

  const daysSinceLastVisit = diffCalendarDays(existing.lastVisitDate, todayDate);
  const nextStreak = daysSinceLastVisit === 1 ? existing.visitStreakDays + 1 : 1;
  const updated: RetentionProfile = {
    ...existing,
    lastVisitDate: todayDate,
    activeDaysCount: existing.activeDaysCount + 1,
    visitStreakDays: nextStreak,
  };
  setStorageItem(RETENTION_PROFILE_KEY, updated);

  return {
    profile: updated,
    isFirstVisitToday: true,
    isNewUser,
    daysSinceFirstSeen,
  };
}

function isValidRankGrade(value: unknown): value is RankGrade {
  return (
    value === 'S' ||
    value === 'A' ||
    value === 'B' ||
    value === 'C' ||
    value === 'D' ||
    value === 'F'
  );
}

function summarizeRankRuns(runs: Record<string, RankGrade>): DailyRankHistory {
  const counts: Record<RankGrade, number> = {
    S: 0,
    A: 0,
    B: 0,
    C: 0,
    D: 0,
    F: 0,
  };
  let totalCompleted = 0;

  for (const grade of Object.values(runs)) {
    if (isValidRankGrade(grade)) {
      counts[grade] += 1;
      totalCompleted += 1;
    }
  }

  return { counts, totalCompleted };
}

function loadAndBackfillDailyRankRuns(): Record<string, RankGrade> {
  const parsed = getStorageItem<Partial<PersistedDailyRankHistory>>(DAILY_RANK_HISTORY_KEY);
  const runs: Record<string, RankGrade> = {};

  if (parsed && parsed.runs && typeof parsed.runs === 'object') {
    for (const [key, grade] of Object.entries(parsed.runs)) {
      if (isValidRankGrade(grade)) {
        runs[key] = grade;
      }
    }
  } else if (dailyRankHistoryRunsMemory) {
    Object.assign(runs, dailyRankHistoryRunsMemory);
  }

  // Backfill any previously completed Daily Duel entries already saved in localStorage
  // so returning players immediately see their existing career rank distribution.
  let didBackfill = false;
  const storage = getBrowserLocalStorage();
  if (storage) {
    try {
      for (let i = 0; i < storage.length; i += 1) {
        const storageKey = storage.key(i);
        if (!storageKey || !storageKey.startsWith(DAILY_DUEL_KEY_PREFIX)) continue;

        const raw = storage.getItem(storageKey);
        if (!raw) continue;
        const entry = JSON.parse(raw) as Partial<PersistedDailyDuelState> | null;
        if (!entry || entry.completed !== true || typeof entry.score !== 'number') continue;

        const suffix = storageKey.slice(DAILY_DUEL_KEY_PREFIX.length);
        const [datePart, categoryPart] = suffix.split('_');
        const playDate =
          typeof entry.playDate === 'string' && ISO_DATE_PATTERN.test(entry.playDate)
            ? entry.playDate
            : ISO_DATE_PATTERN.test(datePart ?? '')
              ? datePart
              : null;
        if (!playDate) continue;

        const category = parseDuelCategory(entry.category ?? categoryPart ?? DEFAULT_CATEGORY);
        const runKey = `${playDate}:${category}`;
        if (runs[runKey]) continue;

        const results = Array.isArray(entry.results)
          ? entry.results.filter(isValidOutcome)
          : [];
        const correctCount = results.filter((outcome) => outcome === 'correct').length;
        const totalCards = results.length > 0 ? results.length : 10;
        runs[runKey] = getRankGrade(entry.score, correctCount, totalCards);
        didBackfill = true;
      }
    } catch {
      // Ignore storage read errors
    }
  }

  dailyRankHistoryRunsMemory = runs;
  if (didBackfill || !parsed) {
    setStorageItem<PersistedDailyRankHistory>(DAILY_RANK_HISTORY_KEY, { runs });
  }

  return runs;
}

export function loadDailyRankHistory(): DailyRankHistory {
  return summarizeRankRuns(loadAndBackfillDailyRankRuns());
}

export function recordDailyRankResult(input: {
  playDate: string;
  category: DuelCategory;
  grade: RankGrade;
}): DailyRankHistory {
  const runs = loadAndBackfillDailyRankRuns();
  if (ISO_DATE_PATTERN.test(input.playDate) && isValidRankGrade(input.grade)) {
    const runKey = `${input.playDate}:${input.category}`;
    if (runs[runKey] !== input.grade) {
      runs[runKey] = input.grade;
      dailyRankHistoryRunsMemory = runs;
      setStorageItem<PersistedDailyRankHistory>(DAILY_RANK_HISTORY_KEY, { runs });
    }
  }
  return summarizeRankRuns(runs);
}

export function getActivePlayStreak(todayDate: string): ActivePlayStreak {
  const profile = loadRetentionProfile();
  if (!profile || !profile.lastPlayDate || profile.playStreakDays <= 0) {
    return { streakDays: 0, playedToday: false };
  }

  const daysSinceLastPlay = diffCalendarDays(profile.lastPlayDate, todayDate);
  if (daysSinceLastPlay === 0) {
    return { streakDays: profile.playStreakDays, playedToday: true };
  }
  if (daysSinceLastPlay === 1) {
    return { streakDays: profile.playStreakDays, playedToday: false };
  }
  return { streakDays: 0, playedToday: false };
}

export function recordRetentionDuelCompleted(playDate: string): RetentionPlayResult {
  const base = loadRetentionProfile() ?? recordRetentionVisit(playDate).profile;

  if (base.lastPlayDate === playDate) {
    return {
      profile: base,
      isFirstCompletionToday: false,
    };
  }

  const daysSinceLastPlay = base.lastPlayDate ? diffCalendarDays(base.lastPlayDate, playDate) : 0;
  const nextPlayStreak =
    base.lastPlayDate && daysSinceLastPlay === 1 ? Math.max(1, base.playStreakDays) + 1 : 1;
  const updated: RetentionProfile = {
    ...base,
    lastPlayDate: playDate,
    playStreakDays: nextPlayStreak,
  };
  setStorageItem(RETENTION_PROFILE_KEY, updated);

  return {
    profile: updated,
    isFirstCompletionToday: true,
  };
}

// ============================================================================
// Chart Run — Infinite Survival Persistence (High Score + Recent Tracks LRU)
// ============================================================================

const DEFAULT_CHART_RUN_STATS: ChartRunStats = {
  highScore: 0,
  bestStreak: 0,
  totalRuns: 0,
  lastPlayedAt: null,
};

export function loadChartRunStats(): ChartRunStats {
  const parsed = getStorageItem<Partial<ChartRunStats>>(CHART_RUN_STATS_KEY);
  if (parsed && typeof parsed === 'object') {
    const stats: ChartRunStats = {
      highScore:
        typeof parsed.highScore === 'number' && Number.isInteger(parsed.highScore) && parsed.highScore >= 0
          ? parsed.highScore
          : 0,
      bestStreak:
        typeof parsed.bestStreak === 'number' && Number.isInteger(parsed.bestStreak) && parsed.bestStreak >= 0
          ? parsed.bestStreak
          : 0,
      totalRuns:
        typeof parsed.totalRuns === 'number' && Number.isInteger(parsed.totalRuns) && parsed.totalRuns >= 0
          ? parsed.totalRuns
          : 0,
      lastPlayedAt: typeof parsed.lastPlayedAt === 'string' ? parsed.lastPlayedAt : null,
    };
    chartRunStatsMemory = stats;
    return stats;
  }

  return chartRunStatsMemory ? { ...chartRunStatsMemory } : { ...DEFAULT_CHART_RUN_STATS };
}

export function recordChartRunResult(
  score: number,
  bestStreak: number
): ChartRunRecordResult {
  const safeScore = Math.max(0, Math.floor(score));
  const safeStreak = Math.max(0, Math.floor(bestStreak));
  const current = loadChartRunStats();
  const previousHighScore = current.highScore;
  const isNewHighScore = safeScore > previousHighScore;

  const updated: ChartRunStats = {
    highScore: Math.max(previousHighScore, safeScore),
    bestStreak: Math.max(current.bestStreak, safeStreak),
    totalRuns: current.totalRuns + 1,
    lastPlayedAt: new Date().toISOString(),
  };

  chartRunStatsMemory = updated;
  setStorageItem(CHART_RUN_STATS_KEY, updated);

  return {
    stats: updated,
    isNewHighScore,
    previousHighScore,
  };
}

export function updateChartRunLiveHighScore(score: number): ChartRunStats {
  const safeScore = Math.max(0, Math.floor(score));
  const current = loadChartRunStats();
  if (safeScore <= current.highScore) {
    return current;
  }
  const updated: ChartRunStats = {
    ...current,
    highScore: safeScore,
    lastPlayedAt: new Date().toISOString(),
  };
  chartRunStatsMemory = updated;
  setStorageItem(CHART_RUN_STATS_KEY, updated);
  return updated;
}

export function loadChartRunRecentTrackIds(): string[] {
  const parsed = getStorageItem<unknown>(CHART_RUN_RECENT_TRACKS_KEY);
  if (Array.isArray(parsed)) {
    const cleaned = parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(-CHART_RUN_RECENT_TRACKS_LIMIT);
    chartRunRecentTracksMemory = cleaned;
    return cleaned;
  }

  return chartRunRecentTracksMemory ? [...chartRunRecentTracksMemory] : [];
}

export function recordChartRunSeenTracks(trackIds: readonly string[]): string[] {
  if (trackIds.length === 0) return loadChartRunRecentTrackIds();

  const existing = loadChartRunRecentTrackIds();
  const next = existing.filter((id) => !trackIds.includes(id));
  for (const id of trackIds) {
    const trimmed = id?.trim();
    if (trimmed && !next.includes(trimmed)) {
      next.push(trimmed);
    }
  }

  const trimmedRing = next.slice(-CHART_RUN_RECENT_TRACKS_LIMIT);
  chartRunRecentTracksMemory = trimmedRing;
  setStorageItem(CHART_RUN_RECENT_TRACKS_KEY, trimmedRing);
  return trimmedRing;
}

function isValidTrackLike(value: unknown): value is Track {
  if (!value || typeof value !== 'object') return false;
  const t = value as Partial<Track>;
  return (
    typeof t.id === 'string' &&
    typeof t.title === 'string' &&
    typeof t.artist === 'string' &&
    typeof t.album_art_url === 'string' &&
    typeof t.popularity === 'number' &&
    Number.isFinite(t.popularity)
  );
}

function isValidMatchupLike(value: unknown): value is Matchup {
  if (!value || typeof value !== 'object') return false;
  const m = value as Partial<Matchup>;
  return (
    typeof m.card_index === 'number' &&
    Number.isInteger(m.card_index) &&
    isValidTrackLike(m.track_a) &&
    isValidTrackLike(m.track_b) &&
    (m.correct_direction === 'UP' || m.correct_direction === 'DOWN')
  );
}

export function loadActiveChartRunState(): PersistedChartRunState | null {
  const parsed = getStorageItem<Partial<PersistedChartRunState>>(CHART_RUN_ACTIVE_RUN_KEY);
  const candidate = parsed && typeof parsed === 'object' ? parsed : chartRunActiveStateMemory;
  if (!candidate || typeof candidate !== 'object') return null;

  if (
    typeof candidate.runId !== 'string' ||
    !candidate.runId.trim() ||
    typeof candidate.currentCardIndex !== 'number' ||
    !Number.isInteger(candidate.currentCardIndex) ||
    candidate.currentCardIndex < 0 ||
    typeof candidate.hearts !== 'number' ||
    !Number.isInteger(candidate.hearts) ||
    candidate.hearts <= 0 ||
    candidate.hearts > CHART_RUN_MAX_HEARTS ||
    typeof candidate.score !== 'number' ||
    !Number.isInteger(candidate.score) ||
    candidate.score < 0 ||
    typeof candidate.roundsPlayed !== 'number' ||
    !Number.isInteger(candidate.roundsPlayed) ||
    candidate.roundsPlayed <= 0
  ) {
    return null;
  }

  const upcomingMatchups = Array.isArray(candidate.upcomingMatchups)
    ? candidate.upcomingMatchups.filter(isValidMatchupLike)
    : [];
  const nextAnchor = isValidTrackLike(candidate.nextAnchor) ? candidate.nextAnchor : null;

  if (upcomingMatchups.length === 0 && !nextAnchor) {
    return null;
  }

  const state: PersistedChartRunState = {
    runId: candidate.runId,
    currentCardIndex: candidate.currentCardIndex,
    upcomingMatchups,
    nextAnchor,
    seenRunTrackIds: Array.isArray(candidate.seenRunTrackIds)
      ? candidate.seenRunTrackIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [],
    seenRunArtists: Array.isArray(candidate.seenRunArtists)
      ? candidate.seenRunArtists.filter((a): a is string => typeof a === 'string' && a.length > 0)
      : [],
    score: candidate.score,
    previousHighScore:
      typeof candidate.previousHighScore === 'number' &&
      Number.isInteger(candidate.previousHighScore) &&
      candidate.previousHighScore >= 0
        ? candidate.previousHighScore
        : 0,
    hearts: candidate.hearts,
    heartRecoveryProgress:
      typeof candidate.heartRecoveryProgress === 'number' &&
      Number.isInteger(candidate.heartRecoveryProgress) &&
      candidate.heartRecoveryProgress >= 0 &&
      candidate.heartRecoveryProgress < 5
        ? candidate.heartRecoveryProgress
        : 0,
    heartsRestored:
      typeof candidate.heartsRestored === 'number' &&
      Number.isInteger(candidate.heartsRestored) &&
      candidate.heartsRestored >= 0
        ? candidate.heartsRestored
        : 0,
    currentStreak:
      typeof candidate.currentStreak === 'number' &&
      Number.isInteger(candidate.currentStreak) &&
      candidate.currentStreak >= 0
        ? candidate.currentStreak
        : 0,
    bestStreak:
      typeof candidate.bestStreak === 'number' &&
      Number.isInteger(candidate.bestStreak) &&
      candidate.bestStreak >= 0
        ? candidate.bestStreak
        : 0,
    roundsPlayed: candidate.roundsPlayed,
    dataSource:
      candidate.dataSource === 'supabase-pool' ||
      candidate.dataSource === 'live-deezer' ||
      candidate.dataSource === 'hybrid-pool'
        ? candidate.dataSource
        : 'live-deezer',
    updatedAt:
      typeof candidate.updatedAt === 'string' ? candidate.updatedAt : new Date().toISOString(),
  };

  chartRunActiveStateMemory = state;
  return state;
}

export function saveActiveChartRunState(state: PersistedChartRunState): void {
  chartRunActiveStateMemory = state;
  setStorageItem(CHART_RUN_ACTIVE_RUN_KEY, state);
}

export function clearActiveChartRunState(): void {
  chartRunActiveStateMemory = null;
  removeStorageItem(CHART_RUN_ACTIVE_RUN_KEY);
}

// ============================================================================
// Friend Duel — Nickname & Active Party Session Persistence
// ============================================================================

export interface PersistedFriendDuelSession {
  code: string;
  hostSecret: string | null;
  updatedAt: string;
}

let friendDuelNicknameMemory = '';
let friendDuelSessionMemory: PersistedFriendDuelSession | null = null;

export function loadFriendDuelNickname(): string {
  const stored = getStorageItem<unknown>(FRIEND_DUEL_NICKNAME_KEY);
  if (typeof stored === 'string' && stored.trim().length > 0) {
    const clean = stored.trim().slice(0, 20);
    friendDuelNicknameMemory = clean;
    return clean;
  }
  return friendDuelNicknameMemory;
}

export function saveFriendDuelNickname(name: string): void {
  const clean = name.trim().slice(0, 20);
  friendDuelNicknameMemory = clean;
  if (clean.length > 0) {
    setStorageItem(FRIEND_DUEL_NICKNAME_KEY, clean);
  }
}

export function loadFriendDuelSession(code?: string): PersistedFriendDuelSession | null {
  const parsed = getStorageItem<Partial<PersistedFriendDuelSession>>(FRIEND_DUEL_SESSION_KEY);
  const candidate = parsed && typeof parsed === 'object' ? parsed : friendDuelSessionMemory;
  if (!candidate || typeof candidate.code !== 'string' || !/^[A-Z0-9]{6}$/.test(candidate.code)) {
    return null;
  }
  if (code && candidate.code !== code.trim().toUpperCase()) {
    return null;
  }
  const session: PersistedFriendDuelSession = {
    code: candidate.code,
    hostSecret:
      typeof candidate.hostSecret === 'string' && candidate.hostSecret.length >= 16
        ? candidate.hostSecret
        : null,
    updatedAt:
      typeof candidate.updatedAt === 'string' ? candidate.updatedAt : new Date().toISOString(),
  };
  friendDuelSessionMemory = session;
  return session;
}

export function saveFriendDuelSession(session: PersistedFriendDuelSession): void {
  const normalized: PersistedFriendDuelSession = {
    code: session.code.trim().toUpperCase(),
    hostSecret: session.hostSecret,
    updatedAt: session.updatedAt || new Date().toISOString(),
  };
  friendDuelSessionMemory = normalized;
  setStorageItem(FRIEND_DUEL_SESSION_KEY, normalized);
}

export function clearFriendDuelSession(): void {
  friendDuelSessionMemory = null;
  removeStorageItem(FRIEND_DUEL_SESSION_KEY);
}

export interface PersistedFriendDuelProgress {
  code: string;
  roundNumber: number;
  currentCardIndex: number;
  score: number;
  comboMultiplier: number;
  results: DuelOutcome[];
  submissions: FriendDuelCardSubmission[];
  cardDeadlineMs: number | null;
  updatedAt: string;
}

let friendDuelProgressMemory: PersistedFriendDuelProgress | null = null;

export function loadFriendDuelProgress(
  code: string,
  roundNumber: number
): PersistedFriendDuelProgress | null {
  const normalizedCode = code.trim().toUpperCase();
  const parsed = getStorageItem<Partial<PersistedFriendDuelProgress>>(FRIEND_DUEL_PROGRESS_KEY);
  const candidate = parsed && typeof parsed === 'object' ? parsed : friendDuelProgressMemory;
  if (
    !candidate ||
    candidate.code !== normalizedCode ||
    candidate.roundNumber !== roundNumber ||
    !Array.isArray(candidate.submissions)
  ) {
    return null;
  }

  const cleanSubmissions: FriendDuelCardSubmission[] = [];
  for (const item of candidate.submissions) {
    if (
      item &&
      typeof item === 'object' &&
      typeof item.cardIndex === 'number' &&
      Number.isInteger(item.cardIndex) &&
      item.cardIndex >= 0 &&
      (item.guess === 'UP' || item.guess === 'DOWN' || item.guess === 'TIMEOUT') &&
      typeof item.remainingMs === 'number' &&
      Number.isFinite(item.remainingMs)
    ) {
      cleanSubmissions.push({
        cardIndex: item.cardIndex,
        guess: item.guess,
        remainingMs: Math.max(0, Math.round(item.remainingMs)),
      });
    }
  }

  const cleanResults: DuelOutcome[] = Array.isArray(candidate.results)
    ? candidate.results.filter(
        (r): r is DuelOutcome => r === 'correct' || r === 'wrong' || r === 'timeout'
      )
    : [];

  const progress: PersistedFriendDuelProgress = {
    code: normalizedCode,
    roundNumber,
    currentCardIndex:
      typeof candidate.currentCardIndex === 'number' &&
      Number.isInteger(candidate.currentCardIndex) &&
      candidate.currentCardIndex >= 0
        ? candidate.currentCardIndex
        : cleanSubmissions.length,
    score:
      typeof candidate.score === 'number' && Number.isFinite(candidate.score)
        ? Math.max(0, Math.min(MAX_SCORE, Math.round(candidate.score)))
        : 0,
    comboMultiplier:
      typeof candidate.comboMultiplier === 'number' && Number.isFinite(candidate.comboMultiplier)
        ? clampCombo(candidate.comboMultiplier)
        : 1,
    results: cleanResults,
    submissions: cleanSubmissions,
    cardDeadlineMs:
      typeof candidate.cardDeadlineMs === 'number' && Number.isFinite(candidate.cardDeadlineMs)
        ? candidate.cardDeadlineMs
        : null,
    updatedAt:
      typeof candidate.updatedAt === 'string' ? candidate.updatedAt : new Date().toISOString(),
  };

  friendDuelProgressMemory = progress;
  return progress;
}

export function saveFriendDuelProgress(progress: PersistedFriendDuelProgress): void {
  const normalized: PersistedFriendDuelProgress = {
    ...progress,
    code: progress.code.trim().toUpperCase(),
    updatedAt: progress.updatedAt || new Date().toISOString(),
  };
  friendDuelProgressMemory = normalized;
  setStorageItem(FRIEND_DUEL_PROGRESS_KEY, normalized);
}

export function clearFriendDuelProgress(): void {
  friendDuelProgressMemory = null;
  removeStorageItem(FRIEND_DUEL_PROGRESS_KEY);
}

