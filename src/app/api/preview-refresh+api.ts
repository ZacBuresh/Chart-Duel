import { fetchFreshDeezerPreview } from '../../../services/musicPipeline';
import { captureServerException } from '../../../services/serverMonitoring';

interface CachedPreview {
  previewUrl: string;
  cachedAt: number;
}

const PREVIEW_TTL_MS = 10 * 60 * 1000; // 10 minutes (well inside Deezer hdnea lifetime)
const MAX_PREVIEW_CACHE = 200;
const previewCache = new Map<number, CachedPreview>();

function getCachedPreview(deezerId: number): string | null {
  const entry = previewCache.get(deezerId);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > PREVIEW_TTL_MS) {
    previewCache.delete(deezerId);
    return null;
  }
  return entry.previewUrl;
}

function setCachedPreview(deezerId: number, previewUrl: string): void {
  if (previewCache.has(deezerId)) {
    previewCache.delete(deezerId);
  }
  previewCache.set(deezerId, { previewUrl, cachedAt: Date.now() });
  while (previewCache.size > MAX_PREVIEW_CACHE) {
    const oldest = previewCache.keys().next().value;
    if (oldest === undefined) break;
    previewCache.delete(oldest);
  }
}

export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const rawId = url.searchParams.get('deezerId')?.trim() ?? '';
    if (!/^\d{1,15}$/.test(rawId)) {
      return Response.json({ error: 'Invalid deezerId parameter.' }, { status: 400 });
    }
    const deezerId = Number(rawId);

    const cached = getCachedPreview(deezerId);
    if (cached) {
      return Response.json(
        { previewUrl: cached, cached: true },
        { headers: { 'Cache-Control': 'public, max-age=120, s-maxage=300' } }
      );
    }

    const previewUrl = await fetchFreshDeezerPreview(deezerId);
    if (!previewUrl) {
      return Response.json({ error: 'Audio preview unavailable.' }, { status: 404 });
    }

    setCachedPreview(deezerId, previewUrl);
    return Response.json(
      { previewUrl, cached: false },
      { headers: { 'Cache-Control': 'public, max-age=120, s-maxage=300' } }
    );
  } catch (error) {
    await captureServerException(error, {
      request,
      route: '/api/preview-refresh',
    });
    return Response.json({ error: 'Failed to refresh audio preview.' }, { status: 502 });
  }
}
