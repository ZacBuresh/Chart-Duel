import {
  useCallback,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { Platform } from 'react-native';

import {
  syncMetricsLanguage,
  trackAppSessionAndRetention,
  trackLanguageChanged,
} from '../../services/monitoring';
import {
  loadLanguagePreference,
  saveLanguagePreference,
  type AppLanguage,
} from '../../services/storage';
import { getLocalIsoDate } from '../../services/types';
import {
  DEFAULT_LANGUAGE,
  getLanguageOption,
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
  type LanguageOption,
  type TranslationDictionary,
} from './translations';

export {
  DEFAULT_LANGUAGE,
  getLanguageOption,
  SUPPORTED_LANGUAGES,
  type AppLanguage,
  type LanguageOption,
  type TranslationDictionary,
};

function matchSupportedLanguage(locale?: string | null): AppLanguage | null {
  if (!locale) return null;
  const normalized = locale.trim().toLowerCase();
  if (normalized.startsWith('es')) return 'es';
  if (normalized.startsWith('fr')) return 'fr';
  if (normalized.startsWith('en')) return 'en';
  return null;
}

export function detectDeviceLanguage(): AppLanguage {
  if (typeof navigator !== 'undefined') {
    const candidates = [
      ...(Array.isArray(navigator.languages) ? navigator.languages : []),
      navigator.language,
    ];
    for (const candidate of candidates) {
      const matched = matchSupportedLanguage(candidate);
      if (matched) return matched;
    }
  }

  try {
    const resolvedLocale = Intl.DateTimeFormat().resolvedOptions().locale;
    const matched = matchSupportedLanguage(resolvedLocale);
    if (matched) return matched;
  } catch {
    // Ignore Intl resolution errors on constrained environments
  }

  return DEFAULT_LANGUAGE;
}

interface LanguageStore {
  listeners: Set<() => void>;
  cache: AppLanguage | null;
}

const STORE_GLOBAL_KEY = '__CHART_DUEL_LANGUAGE_STORE__';

function getLanguageStore(): LanguageStore {
  const scope = globalThis as Record<string, unknown>;
  const existing = scope[STORE_GLOBAL_KEY] as LanguageStore | undefined;
  if (existing && existing.listeners instanceof Set) {
    return existing;
  }
  const created: LanguageStore = {
    listeners: new Set<() => void>(),
    cache: null,
  };
  scope[STORE_GLOBAL_KEY] = created;
  return created;
}

function getClientLanguageSnapshot(): AppLanguage {
  const store = getLanguageStore();
  if (store.cache === null) {
    store.cache = loadLanguagePreference() ?? detectDeviceLanguage();
  }
  return store.cache;
}

function getServerLanguageSnapshot(): AppLanguage {
  return DEFAULT_LANGUAGE;
}

function updateStoredLanguage(nextLanguage: AppLanguage): void {
  const store = getLanguageStore();
  const previousLanguage = store.cache ?? loadLanguagePreference() ?? detectDeviceLanguage();
  store.cache = nextLanguage;
  saveLanguagePreference(nextLanguage);
  if (previousLanguage !== nextLanguage) {
    trackLanguageChanged(previousLanguage, nextLanguage);
  }
  for (const listener of store.listeners) {
    listener();
  }
}

function subscribeToLanguage(listener: () => void): () => void {
  const store = getLanguageStore();
  store.listeners.add(listener);

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const handleStorage = () => {
      const saved = loadLanguagePreference();
      if (saved && saved !== store.cache) {
        store.cache = saved;
        listener();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      store.listeners.delete(listener);
      window.removeEventListener('storage', handleStorage);
    };
  }

  return () => {
    store.listeners.delete(listener);
  };
}

export interface I18nContextValue {
  language: AppLanguage;
  languageOption: LanguageOption;
  locale: string;
  setLanguage: (nextLanguage: AppLanguage) => void;
  t: TranslationDictionary;
  formatNumber: (value: number) => string;
  formatDecimal: (value: number, fractionDigits: number) => string;
  formatSeconds: (ms: number) => string;
  formatCombo: (combo: number) => string;
  formatIsoDate: (isoDate: string) => string;
}

export function useI18n(): I18nContextValue {
  const language = useSyncExternalStore(
    subscribeToLanguage,
    getClientLanguageSnapshot,
    getServerLanguageSnapshot
  );

  const setLanguage = useCallback((nextLanguage: AppLanguage) => {
    updateStoredLanguage(nextLanguage);
  }, []);

  const languageOption = useMemo(() => getLanguageOption(language), [language]);
  const t = TRANSLATIONS[language];

  const formatNumber = useCallback(
    (value: number) => {
      try {
        return value.toLocaleString(languageOption.localeTag);
      } catch {
        return value.toLocaleString();
      }
    },
    [languageOption.localeTag]
  );

  const formatDecimal = useCallback(
    (value: number, fractionDigits: number) => {
      try {
        return value.toLocaleString(languageOption.localeTag, {
          minimumFractionDigits: fractionDigits,
          maximumFractionDigits: fractionDigits,
        });
      } catch {
        return value.toFixed(fractionDigits);
      }
    },
    [languageOption.localeTag]
  );

  const formatSeconds = useCallback(
    (ms: number) => `${formatDecimal(ms / 1000, 2)}s`,
    [formatDecimal]
  );

  const formatCombo = useCallback(
    (combo: number) => {
      const digits = Number.isInteger(combo * 10) ? 1 : 2;
      return `${formatDecimal(combo, digits)}x`;
    },
    [formatDecimal]
  );

  const formatIsoDate = useCallback(
    (isoDate: string) => {
      const [yearStr, monthStr, dayStr] = isoDate.split('-');
      const year = Number(yearStr);
      const month = Number(monthStr);
      const day = Number(dayStr);
      if (!year || !month || !day) return isoDate;
      try {
        return new Date(year, month - 1, day).toLocaleDateString(languageOption.localeTag, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });
      } catch {
        return isoDate;
      }
    },
    [languageOption.localeTag]
  );

  return useMemo<I18nContextValue>(
    () => ({
      language,
      languageOption,
      locale: languageOption.localeTag,
      setLanguage,
      t,
      formatNumber,
      formatDecimal,
      formatSeconds,
      formatCombo,
      formatIsoDate,
    }),
    [
      formatCombo,
      formatDecimal,
      formatIsoDate,
      formatNumber,
      formatSeconds,
      language,
      languageOption,
      setLanguage,
      t,
    ]
  );
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const { language, t } = useI18n();

  useEffect(() => {
    const languageSource = loadLanguagePreference() !== null ? 'saved' : 'detected';
    trackAppSessionAndRetention({
      playDate: getLocalIsoDate(),
      language,
      languageSource,
    });
  }, [language]);

  useEffect(() => {
    syncMetricsLanguage(language);
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.title = t.meta.documentTitle;
      document.documentElement.lang = language;
    }
  }, [language, t.meta.documentTitle]);

  return children;
}
