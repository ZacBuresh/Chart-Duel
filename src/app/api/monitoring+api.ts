import { parseSentryDsn } from '../../../services/serverMonitoring';

const MAX_ENVELOPE_BYTES = 2 * 1024 * 1024; // 2 MB cap to prevent abuse

/**
 * First-party Sentry envelope tunnel (`/api/monitoring`).
 * Prevents ad-blockers and privacy extensions from silently dropping
 * crash reports, user feedback, metrics, logs, and replays.
 * Strictly validates the envelope DSN against `EXPO_PUBLIC_SENTRY_DSN`
 * to prevent open-proxy / SSRF abuse.
 */
export async function POST(request: Request): Promise<Response> {
  const configured = parseSentryDsn(process.env.EXPO_PUBLIC_SENTRY_DSN);
  if (!configured) {
    return Response.json({ error: 'Monitoring tunnel not configured.' }, { status: 503 });
  }

  try {
    const contentLength = Number(request.headers.get('content-length') ?? '0');
    if (Number.isFinite(contentLength) && contentLength > MAX_ENVELOPE_BYTES) {
      return Response.json({ error: 'Envelope too large.' }, { status: 413 });
    }

    const rawBytes = await request.arrayBuffer();
    if (rawBytes.byteLength === 0 || rawBytes.byteLength > MAX_ENVELOPE_BYTES) {
      return Response.json({ error: 'Invalid envelope size.' }, { status: 400 });
    }

    // Parse only the first JSON line (envelope header) to verify DSN matches our project
    const bytesView = new Uint8Array(rawBytes);
    let newlineIndex = bytesView.indexOf(10); // '\n'
    if (newlineIndex === -1) newlineIndex = bytesView.byteLength;
    const headerText = new TextDecoder().decode(bytesView.subarray(0, newlineIndex));
    const envelopeHeader = JSON.parse(headerText) as { dsn?: string };

    const incomingDsn = parseSentryDsn(envelopeHeader?.dsn);
    if (
      !incomingDsn ||
      incomingDsn.host !== configured.host ||
      incomingDsn.projectId !== configured.projectId
    ) {
      return Response.json({ error: 'Invalid Sentry DSN.' }, { status: 403 });
    }

    const upstream = await fetch(configured.envelopeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
      },
      body: rawBytes,
    });

    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') ?? 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return Response.json({ error: 'Failed to forward monitoring envelope.' }, { status: 502 });
  }
}
