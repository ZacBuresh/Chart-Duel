import Constants from 'expo-constants';
import { Platform } from 'react-native';
import * as Sentry from '@sentry/react-native';

export type FeedbackTopic = 'bug' | 'idea' | 'song' | 'other';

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

let monitoringInitialized = false;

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
  if (monitoringInitialized) return;
  if (Platform.OS === 'web' && typeof window === 'undefined') return;
  monitoringInitialized = true;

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
  ];

  const environment = getAppEnvironment();
  const isProduction = environment === 'production';

  Sentry.init({
    dsn: SENTRY_DSN,
    enabled: true,
    environment,
    release: getAppRelease(),
    sendDefaultPii: false,
    enableLogs: true,
    tracesSampleRate: isProduction ? 0.1 : 1.0,
    replaysSessionSampleRate: isProduction ? 0.1 : 0,
    replaysOnErrorSampleRate: 1.0,
    integrations,
    enableNative: Platform.OS !== 'web',
  });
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
  const associatedEventId =
    input.associatedEventId?.trim() || Sentry.lastEventId() || undefined;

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
  message?: string;
  associatedEventId?: string | null;
}): string | null {
  const recipient = getFeedbackEmail();
  if (!recipient) return null;

  const topicLabel = input?.topic ? getFeedbackTopicLabel(input.topic) : 'Feedback';
  const subject = `[Chart Duel] ${topicLabel}`;

  const bodyLines = [
    input?.message?.trim() ? input.message.trim() : 'Hi Chart Duel team,',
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
