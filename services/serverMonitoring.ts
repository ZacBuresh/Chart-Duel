// Lightweight, zero-dependency server-side Sentry error & trace reporter
// for Expo Router API routes (+api.ts) running in Node / Vercel Serverless Functions.
// Avoids importing `@sentry/react-native` (which pulls React Native runtime code)
// while preserving distributed trace linkage via incoming `sentry-trace` headers.

import appConfig from '../app.json';

interface ParsedDsn {
  envelopeUrl: string;
  publicKey: string;
  host: string;
  projectId: string;
}

export function parseSentryDsn(rawDsn?: string | null): ParsedDsn | null {
  const trimmed = rawDsn?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const projectId = parsed.pathname.replace(/^\/+/, '').split('/')[0];
    const publicKey = parsed.username;
    if (!projectId || !publicKey) return null;
    return {
      envelopeUrl: `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/`,
      publicKey,
      host: parsed.host,
      projectId,
    };
  } catch {
    return null;
  }
}

function parseTraceHeader(headerValue?: string | null): { traceId: string; parentSpanId?: string } | null {
  if (!headerValue) return null;
  const parts = headerValue.trim().split('-');
  if (parts.length < 2) return null;
  const [traceId, parentSpanId] = parts;
  if (!/^[0-9a-f]{32}$/i.test(traceId)) return null;
  return {
    traceId: traceId.toLowerCase(),
    parentSpanId: /^[0-9a-f]{16}$/i.test(parentSpanId) ? parentSpanId.toLowerCase() : undefined,
  };
}

function generateHexId(bytes: number): string {
  let out = '';
  for (let i = 0; i < bytes; i += 1) {
    out += Math.floor(Math.random() * 256)
      .toString(16)
      .padStart(2, '0');
  }
  return out;
}

export function logServerEvent(
  level: 'info' | 'warn' | 'error',
  event: string,
  meta?: Record<string, unknown>
): void {
  const payload = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    event,
    ...(meta ?? {}),
  });
  if (level === 'error') {
    console.error(payload);
  } else if (level === 'warn') {
    console.warn(payload);
  } else {
    console.info(payload);
  }
}

export async function captureServerException(
  error: unknown,
  options?: {
    request?: Request;
    route?: string;
    extra?: Record<string, unknown>;
  }
): Promise<void> {
  const errObj = error instanceof Error ? error : new Error(String(error));

  logServerEvent('error', 'server.exception', {
    route: options?.route,
    error_name: errObj.name,
    error_message: errObj.message,
    ...(options?.extra ?? {}),
  });

  const dsn = parseSentryDsn(process.env.EXPO_PUBLIC_SENTRY_DSN);
  if (!dsn) return;

  const eventId = generateHexId(16);
  const trace = parseTraceHeader(options?.request?.headers.get('sentry-trace'));
  const environment =
    process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT?.trim() ||
    process.env.VERCEL_ENV?.trim() ||
    process.env.NODE_ENV ||
    'production';
  const appVersion = appConfig.expo?.version ?? '1.0.0';
  const release = process.env.EXPO_PUBLIC_SENTRY_RELEASE?.trim() || `chart-duel@${appVersion}`;

  const eventPayload = {
    event_id: eventId,
    timestamp: Date.now() / 1000,
    platform: 'node',
    level: 'error',
    environment,
    release,
    transaction: options?.route ?? 'api',
    exception: {
      values: [
        {
          type: errObj.name || 'Error',
          value: errObj.message || 'Unknown server error',
          mechanism: { type: 'generic', handled: true },
        },
      ],
    },
    tags: {
      runtime: 'vercel-server',
      route: options?.route ?? 'unknown',
    },
    contexts: {
      ...(trace
        ? {
            trace: {
              trace_id: trace.traceId,
              span_id: generateHexId(8),
              parent_span_id: trace.parentSpanId,
              op: 'http.server',
            },
          }
        : {}),
      server_extra: options?.extra ?? {},
    },
    request: options?.request
      ? {
          url: options.request.url,
          method: options.request.method,
        }
      : undefined,
  };

  const envelopeHeader = JSON.stringify({
    event_id: eventId,
    sent_at: new Date().toISOString(),
    dsn: process.env.EXPO_PUBLIC_SENTRY_DSN?.trim(),
  });
  const itemHeader = JSON.stringify({ type: 'event' });
  const body = `${envelopeHeader}\n${itemHeader}\n${JSON.stringify(eventPayload)}`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);
    try {
      await fetch(dsn.envelopeUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-sentry-envelope',
          'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${dsn.publicKey}, sentry_client=chart-duel-server/1.0`,
        },
        body,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  } catch {
    // Best-effort reporting; never block API response
  }
}
