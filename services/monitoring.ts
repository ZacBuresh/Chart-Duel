import Constants from 'expo-constants';
import { Platform } from 'react-native';
import * as Sentry from '@sentry/react-native';

import { getRankGrade, type RankGrade } from './scoring';
import {
  getOrCreateAnonymousUserId,
  recordRetentionDuelCompleted,
  recordRetentionVisit,
  type AppLanguage,
} from './storage';
import type { DuelCategory } from './types';

export type FeedbackTopic = 'bug' | 'idea' | 'song' | 'other';
export type DuelRankGrade = RankGrade;
export type AppFeatureName =
  | 'daily_duel_start'
  | 'chart_run_start'
  | 'chart_run_play_again'
  | 'chart_run_share'
  | 'friend_duel_host'
  | 'friend_duel_join'
  | 'friend_duel_start'
  | 'friend_duel_new_game'
  | 'friend_duel_complete'
  | 'category_switch'
  | 'audio_snippet_toggle'
  | 'audio_mute_toggle'
  | 'results_share'
  | 'results_inspect_card'
  | 'daily_carousel_click'
  | 'social_link_click'
  | 'spotify_track_open'
  | 'how_to_play_open'
  | 'tutorial_start'
  | 'tutorial_skip'
  | 'tutorial_complete'
  | 'feedback_open'
  | 'feedback_submit'
  | 'language_change'
  | 'pwa_install_prompt_shown'
  | 'pwa_install_prompt_click'
  | 'pwa_install_accepted'
  | 'pwa_install_dismissed';

export interface SubmitFeedbackInput {
  topic: FeedbackTopic;
  message: string;
  name?: string;
  email?: string;
  associatedEventId?: string | null;
  screen?: string;
}

export interface SubmitFeedbackResult {
  ok: boolean;
  delivery: 'sentry' | 'dev_preview' | 'unconfigured';
  eventId?: string;
}

const SENTRY_DSN = (process.env.EXPO_PUBLIC_SENTRY_DSN ?? '').trim();
const FEEDBACK_EMAIL = (process.env.EXPO_PUBLIC_FEEDBACK_EMAIL ?? '').trim();
const SENTRY_RELEASE_OVERRIDE = (process.env.EXPO_PUBLIC_SENTRY_RELEASE ?? '').trim();
const SENTRY_ENV_OVERRIDE = (process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT ?? '').trim();

const TOPIC_LABELS: Record<FeedbackTopic, string> = {
  bug: 'Bug Report',
  idea: 'Feature Idea',
  song: 'Song / Chart Issue',
  other: 'General Feedback',
};

const SENTRY_INIT_GLOBAL_KEY = '__CHART_DUEL_SENTRY_INITIALIZED__';
const PAGE_HIDE_GLOBAL_KEY = '__CHART_DUEL_SENTRY_PAGEHIDE_BOUND__';

let sessionMetricsRecorded = false;

const TRACE_PROPAGATION_TARGETS: (string | RegExp)[] = [
  /^\/api\/(?!monitoring(?:\/|$|\?))/,
  /^https?:\/\/localhost(?::\d+)?\/api\/(?!monitoring(?:\/|$|\?))/,
];

export function getAppVersion(): string {
  return Constants.expoConfig?.version ?? '1.0.0';
}

export function getAppRelease(): string {
  return SENTRY_RELEASE_OVERRIDE || `chart-duel@${getAppVersion()}`;
}

export function getAppEnvironment(): string {
  return SENTRY_ENV_OVERRIDE || (__DEV__ ? 'development' : 'production');
}

export function isSentryConfigured(): boolean {
  return SENTRY_DSN.length > 0;
}

export function getFeedbackEmail(): string | null {
  if (!FEEDBACK_EMAIL || !FEEDBACK_EMAIL.includes('@')) {
    return null;
  }
  return FEEDBACK_EMAIL;
}

export function getFeedbackTopicLabel(topic: FeedbackTopic): string {
  return TOPIC_LABELS[topic];
}

export function initMonitoring(): void {
  if (Platform.OS === 'web' && typeof window === 'undefined') return;

  const scope = globalThis as Record<string, unknown>;
  if (scope[SENTRY_INIT_GLOBAL_KEY] || Sentry.getClient()) {
    return;
  }
  scope[SENTRY_INIT_GLOBAL_KEY] = true;

  if (!isSentryConfigured()) {
    return;
  }

  const integrations = [
    Sentry.expoRouterIntegration({
      enableTimeToInitialDisplay: Platform.OS !== 'web',
    }),
    Platform.OS === 'web'
      ? Sentry.browserReplayIntegration()
      : Sentry.mobileReplayIntegration(),
    ...(Platform.OS === 'web'
      ? [Sentry.consoleLoggingIntegration({ levels: ['warn', 'error'] })]
      : []),
  ];

  const environment = getAppEnvironment();
  const isProduction = environment === 'production';

  Sentry.init({
    dsn: SENTRY_DSN,
    tunnel: Platform.OS === 'web' ? '/api/monitoring' : undefined,
    enabled: true,
    environment,
    release: getAppRelease(),
    sendDefaultPii: false,
    enableLogs: true,
    beforeSendLog: (log) => {
      if (isProduction && (log.level === 'debug' || log.level === 'trace')) {
        return null;
      }
      return log;
    },
    tracesSampleRate: isProduction ? 0.1 : 1.0,
    tracePropagationTargets: TRACE_PROPAGATION_TARGETS,
    enableUserInteractionTracing: true,
    replaysSessionSampleRate: isProduction ? 0.1 : 0,
    replaysOnErrorSampleRate: 1.0,
    integrations,
    enableNative: Platform.OS !== 'web',
  });

  Sentry.setAttribute('app.platform', Platform.OS);

  const anonId = getOrCreateAnonymousUserId();
  if (anonId) {
    Sentry.setUser({ id: anonId });
  }

  if (Platform.OS === 'web' && typeof window !== 'undefined' && !scope[PAGE_HIDE_GLOBAL_KEY]) {
    scope[PAGE_HIDE_GLOBAL_KEY] = true;
    const flushPending = () => {
      void Sentry.flush();
    };
    window.addEventListener('pagehide', flushPending);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          flushPending();
        }
      });
    }
  }
}

function getDaysSinceFirstSeenBucket(days: number): string {
  if (days <= 0) return 'd0';
  if (days === 1) return 'd1';
  if (days <= 3) return 'd2_3';
  if (days <= 7) return 'd4_7';
  if (days <= 14) return 'd8_14';
  if (days <= 30) return 'd15_30';
  return 'd30_plus';
}

function getStreakBucket(days: number): string {
  if (days <= 1) return '1';
  if (days <= 3) return '2_3';
  if (days <= 7) return '4_7';
  if (days <= 14) return '8_14';
  return '15_plus';
}

export function getDuelRankGrade(
  score: number,
  correctCount?: number,
  totalCards?: number
): DuelRankGrade {
  return getRankGrade(score, correctCount, totalCards);
}

export function syncMetricsLanguage(language: AppLanguage): void {
  if (!isSentryConfigured()) return;
  Sentry.setAttribute('app.language', language);
}

export function trackAppSessionAndRetention(input: {
  playDate: string;
  language: AppLanguage;
  languageSource: 'saved' | 'detected';
}): void {
  if (sessionMetricsRecorded) return;
  if (Platform.OS === 'web' && typeof window === 'undefined') return;
  sessionMetricsRecorded = true;

  const visit = recordRetentionVisit(input.playDate);
  if (!isSentryConfigured()) return;

  const userType = visit.isNewUser ? 'new' : 'returning';
  const daysBucket = getDaysSinceFirstSeenBucket(visit.daysSinceFirstSeen);
  const streakBucket = getStreakBucket(visit.profile.visitStreakDays);

  Sentry.setAttributes({
    'app.language': input.language,
    'app.platform': Platform.OS,
    'user.type': userType,
  });

  Sentry.metrics.count('app.session.started', 1, {
    attributes: {
      user_type: userType,
      language: input.language,
      platform: Platform.OS,
      days_since_first_seen_bucket: daysBucket,
      visit_streak_bucket: streakBucket,
    },
  });

  Sentry.metrics.count('app.language.active', 1, {
    attributes: {
      language: input.language,
      source: input.languageSource,
      user_type: userType,
    },
  });

  if (visit.isFirstVisitToday) {
    Sentry.metrics.count('app.daily_active_user', 1, {
      attributes: {
        user_type: userType,
        language: input.language,
        days_since_first_seen_bucket: daysBucket,
        is_d1_retained: visit.daysSinceFirstSeen === 1,
        is_d7_retained: visit.daysSinceFirstSeen === 7,
      },
    });

    Sentry.metrics.distribution('retention.visit_streak', visit.profile.visitStreakDays, {
      unit: 'day',
      attributes: {
        user_type: userType,
      },
    });
  }

  // Wide structured session log (single event with full startup & retention context)
  Sentry.logger.info(
    Sentry.logger.fmt`Session started for ${userType} player in ${input.language}`,
    {
      user_type: userType,
      language: input.language,
      language_source: input.languageSource,
      platform: Platform.OS,
      play_date: input.playDate,
      is_first_visit_today: visit.isFirstVisitToday,
      days_since_first_seen: visit.daysSinceFirstSeen,
      days_since_first_seen_bucket: daysBucket,
      visit_streak_days: visit.profile.visitStreakDays,
      active_days_count: visit.profile.activeDaysCount,
    }
  );
}

export function trackFeatureUsed(
  feature: AppFeatureName,
  attributes?: Record<string, string | number | boolean>
): void {
  if (!isSentryConfigured()) return;

  Sentry.metrics.count('feature.used', 1, {
    attributes: {
      feature,
      platform: Platform.OS,
      ...attributes,
    },
  });
}

export function trackLanguageChanged(
  fromLanguage: AppLanguage,
  toLanguage: AppLanguage
): void {
  if (fromLanguage === toLanguage) return;
  syncMetricsLanguage(toLanguage);
  if (!isSentryConfigured()) return;

  Sentry.metrics.count('feature.language_changed', 1, {
    attributes: {
      from_language: fromLanguage,
      to_language: toLanguage,
    },
  });

  trackFeatureUsed('language_change', {
    from_language: fromLanguage,
    to_language: toLanguage,
  });
}

export function trackDailyDuelStarted(input: {
  category: DuelCategory;
  playDate: string;
  resumed: boolean;
}): void {
  if (!isSentryConfigured()) return;

  Sentry.metrics.count('duel.started', 1, {
    attributes: {
      category: input.category,
      resumed: input.resumed,
    },
  });

  trackFeatureUsed('daily_duel_start', {
    category: input.category,
    resumed: input.resumed,
  });
}

export function trackDailyDuelCompleted(input: {
  category: DuelCategory;
  playDate: string;
  score: number;
  correctCount: number;
  timeoutCount: number;
  totalCards: number;
  avgAnswerTimeMs: number | null;
  dataSource: string;
  categoriesCompletedToday: number;
}): void {
  const playRetention = recordRetentionDuelCompleted(input.playDate);
  if (!isSentryConfigured()) return;

  const rankGrade = getDuelRankGrade(input.score, input.correctCount, input.totalCards);
  const userType =
    playRetention.profile.firstSeenDate === input.playDate ? 'new' : 'returning';

  Sentry.metrics.count('duel.completed', 1, {
    attributes: {
      category: input.category,
      rank_grade: rankGrade,
      data_source: input.dataSource,
      categories_completed_today: input.categoriesCompletedToday,
      user_type: userType,
    },
  });

  Sentry.metrics.distribution('duel.score', input.score, {
    attributes: {
      category: input.category,
      rank_grade: rankGrade,
    },
  });

  Sentry.metrics.distribution('duel.correct_count', input.correctCount, {
    attributes: {
      category: input.category,
    },
  });

  Sentry.metrics.distribution('duel.timeout_count', input.timeoutCount, {
    attributes: {
      category: input.category,
    },
  });

  if (input.avgAnswerTimeMs !== null && Number.isFinite(input.avgAnswerTimeMs)) {
    Sentry.metrics.distribution('duel.avg_answer_time', Math.round(input.avgAnswerTimeMs), {
      unit: 'millisecond',
      attributes: {
        category: input.category,
      },
    });
  }

  if (playRetention.isFirstCompletionToday) {
    Sentry.metrics.distribution('retention.play_streak', playRetention.profile.playStreakDays, {
      unit: 'day',
      attributes: {
        category: input.category,
        user_type: userType,
      },
    });
  }

  const wrongCount = Math.max(0, input.totalCards - input.correctCount - input.timeoutCount);
  Sentry.logger.info(
    Sentry.logger.fmt`Completed ${input.category} daily duel with score ${input.score} (${rankGrade})`,
    {
      category: input.category,
      play_date: input.playDate,
      score: input.score,
      rank_grade: rankGrade,
      correct_count: input.correctCount,
      wrong_count: wrongCount,
      timeout_count: input.timeoutCount,
      total_cards: input.totalCards,
      avg_answer_time_ms:
        input.avgAnswerTimeMs !== null && Number.isFinite(input.avgAnswerTimeMs)
          ? Math.round(input.avgAnswerTimeMs)
          : undefined,
      data_source: input.dataSource,
      categories_completed_today: input.categoriesCompletedToday,
      play_streak_days: playRetention.profile.playStreakDays,
      user_type: userType,
    }
  );

  void Sentry.flush();
}

export function trackChartRunStarted(input: { isReplay: boolean; resumed?: boolean }): void {
  if (!isSentryConfigured()) return;

  Sentry.metrics.count('chart_run.started', 1, {
    attributes: {
      is_replay: input.isReplay,
      resumed: Boolean(input.resumed),
    },
  });

  trackFeatureUsed(input.isReplay ? 'chart_run_play_again' : 'chart_run_start', {
    is_replay: input.isReplay,
    resumed: Boolean(input.resumed),
  });
}

export function trackChartRunCompleted(input: {
  score: number;
  roundsPlayed: number;
  bestStreak: number;
  heartsRestored: number;
  isNewHighScore: boolean;
  dataSource: string;
}): void {
  if (!isSentryConfigured()) return;

  Sentry.metrics.count('chart_run.completed', 1, {
    attributes: {
      is_new_high_score: input.isNewHighScore,
      data_source: input.dataSource,
    },
  });

  Sentry.metrics.distribution('chart_run.score', input.score, {
    attributes: {
      is_new_high_score: input.isNewHighScore,
    },
  });

  Sentry.metrics.distribution('chart_run.rounds_played', input.roundsPlayed);

  Sentry.logger.info(
    Sentry.logger.fmt`Completed Chart Run with score ${input.score} (${input.roundsPlayed} rounds)`,
    {
      score: input.score,
      rounds_played: input.roundsPlayed,
      best_streak: input.bestStreak,
      hearts_restored: input.heartsRestored,
      is_new_high_score: input.isNewHighScore,
      data_source: input.dataSource,
    }
  );

  void Sentry.flush();
}

export function captureAppError(
  error: unknown,
  context?: Record<string, unknown>
): string | null {
  if (!isSentryConfigured()) {
    if (__DEV__) {
      console.error('[Monitoring] Captured error (Sentry DSN not set):', error, context);
    }
    return null;
  }

  const errorName = error instanceof Error ? error.name : 'UnknownError';
  const errorMessage = error instanceof Error ? error.message : String(error);

  Sentry.logger.error(Sentry.logger.fmt`Captured app error (${errorName}): ${errorMessage}`, {
    error_name: errorName,
    error_message: errorMessage,
    platform: Platform.OS,
    ...(context ?? {}),
  });

  return (
    Sentry.withScope((scope) => {
      if (context) {
        scope.setContext('chart_duel', context);
      }
      return Sentry.captureException(error);
    }) ?? null
  );
}

export async function submitPlayerFeedback(
  input: SubmitFeedbackInput
): Promise<SubmitFeedbackResult> {
  const trimmedMessage = input.message.trim();
  const trimmedEmail = input.email?.trim() || undefined;
  const trimmedName = input.name?.trim() || undefined;
  const topicLabel = getFeedbackTopicLabel(input.topic);
  const formattedMessage = `[${topicLabel}] ${trimmedMessage}`;
  const webUrl =
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? window.location.href
      : undefined;
  // Only link an error event when explicitly provided (e.g. from CrashFallback)
  const associatedEventId = input.associatedEventId?.trim() || undefined;

  if (!isSentryConfigured()) {
    if (__DEV__) {
      console.info('[Monitoring] Feedback preview (set EXPO_PUBLIC_SENTRY_DSN to send live):', {
        topic: input.topic,
        name: trimmedName,
        email: trimmedEmail,
        message: formattedMessage,
        screen: input.screen ?? 'home',
        associatedEventId,
      });
      return { ok: true, delivery: 'dev_preview' };
    }
    return { ok: false, delivery: 'unconfigured' };
  }

  const eventId = Sentry.captureFeedback({
    message: formattedMessage,
    name: trimmedName,
    email: trimmedEmail,
    url: webUrl,
    source: 'chart-duel-in-app-modal',
    associatedEventId,
    tags: {
      feedback_topic: input.topic,
      platform: Platform.OS,
      screen: input.screen ?? 'home',
      app_version: getAppVersion(),
    },
  });

  const screenName = input.screen ?? 'home';
  Sentry.logger.info(
    Sentry.logger.fmt`Player submitted ${input.topic} feedback from ${screenName}`,
    {
      feedback_topic: input.topic,
      screen: screenName,
      platform: Platform.OS,
      has_associated_event: Boolean(associatedEventId),
      has_contact_email: Boolean(trimmedEmail),
      message_length: trimmedMessage.length,
    }
  );

  try {
    await Sentry.flush();
  } catch {
    // Best-effort flush; Sentry queues/sends in the background if offline.
  }

  return {
    ok: true,
    delivery: 'sentry',
    eventId,
  };
}

export function buildFeedbackMailtoUrl(input?: {
  topic?: FeedbackTopic;
  topicLabel?: string;
  message?: string;
  defaultGreeting?: string;
  associatedEventId?: string | null;
}): string | null {
  const recipient = getFeedbackEmail();
  if (!recipient) return null;

  const topicLabel =
    input?.topicLabel?.trim() || (input?.topic ? getFeedbackTopicLabel(input.topic) : 'Feedback');
  const subject = `[Chart Duel] ${topicLabel}`;

  const bodyLines = [
    input?.message?.trim()
      ? input.message.trim()
      : (input?.defaultGreeting ?? 'Hi Chart Duel team,'),
    '',
    '---',
    `App: Chart Duel v${getAppVersion()}`,
    `Platform: ${Platform.OS}`,
  ];

  if (input?.associatedEventId) {
    bodyLines.push(`Crash Reference: ${input.associatedEventId}`);
  }

  const query = `subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(
    bodyLines.join('\n')
  )}`;

  return `mailto:${recipient}?${query}`;
}
