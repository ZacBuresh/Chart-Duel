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

const DAILY_DUEL_KEY_PREFIX = 'chart_duel_daily_';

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
    score: Math.min(10000, parsed.score),
    comboMultiplier: Math.max(0.5, Math.min(1.5, parsed.comboMultiplier)),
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
