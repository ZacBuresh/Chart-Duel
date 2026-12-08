import { clampCombo, MAX_SCORE } from './scoring';
import {
  DEFAULT_CATEGORY,
  DUEL_CATEGORIES,
  parseDuelCategory,
  type Direction,
  type DuelCategory,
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

const DAILY_DUEL_KEY_PREFIX = 'chart_duel_daily_';
const AUDIO_PREFS_KEY = 'chart_duel_audio_prefs';
const LANGUAGE_PREF_KEY = 'chart_duel_language';
const RETENTION_PROFILE_KEY = 'chart_duel_retention';
const ANON_USER_ID_KEY = 'chart_duel_anon_id';
const FIRST_DUEL_HELP_SEEN_KEY = 'chart_duel_first_duel_help_seen';
export const DEFAULT_AUDIO_VOLUME = 0.5;

let firstDuelHelpSeenMemory = false;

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
  removeStorageItem(FIRST_DUEL_HELP_SEEN_KEY);
  removeStorageItem(RETENTION_PROFILE_KEY);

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
