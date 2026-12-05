export type DuelOutcome = 'correct' | 'wrong' | 'timeout';

export interface PersistedDailyDuelState {
  playDate: string;
  currentCardIndex: number;
  score: number;
  comboMultiplier: number;
  results: DuelOutcome[];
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

export function getDailyDuelStorageKey(playDate: string): string {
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

export function loadDailyDuelState(playDate: string): PersistedDailyDuelState | null {
  const parsed = getStorageItem<Partial<PersistedDailyDuelState>>(
    getDailyDuelStorageKey(playDate)
  );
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

  return {
    playDate: parsed.playDate,
    currentCardIndex: parsed.currentCardIndex,
    score: Math.min(10000, parsed.score),
    comboMultiplier: Math.max(0.5, Math.min(1.5, parsed.comboMultiplier)),
    results: parsed.results,
    answerTimesMs,
    completed: parsed.completed,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
  };
}

export function saveDailyDuelState(state: PersistedDailyDuelState): void {
  setStorageItem(getDailyDuelStorageKey(state.playDate), state);
}

export function clearDailyDuelState(playDate: string): void {
  removeStorageItem(getDailyDuelStorageKey(playDate));
}
