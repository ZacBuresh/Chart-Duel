import { fetchFreshDeezerPreview, lookupItunesPreviewUrl } from '../../../services/musicPipeline';
import { captureServerException } from '../../../services/serverMonitoring';
import { isExpiredDeezerPreviewUrl } from '../../../services/types';

interface CachedPreview {
  previewUrl: string;
  cachedAt: number;
}

const PREVIEW_TTL_MS = 8 * 60 * 1000; // 8 minutes (well inside Deezer hdnea lifetime)
const MAX_PREVIEW_CACHE = 200;
const CACHE_CONTROL_HEADER = 'public, max-age=60, s-maxage=120';
const previewCache = new Map<string, CachedPreview>();

function getCachedPreview(cacheKey: string): string | null {
  const entry = previewCache.get(cacheKey);
  if (!entry) return null;
  if (
    Date.now() - entry.cachedAt > PREVIEW_TTL_MS ||
    isExpiredDeezerPreviewUrl(entry.previewUrl, 120_000)
  ) {
    previewCache.delete(cacheKey);
    return null;
  }
  return entry.previewUrl;
}

function setCachedPreview(cacheKey: string, previewUrl: string): void {
  if (previewCache.has(cacheKey)) {
    previewCache.delete(cacheKey);
  }
  previewCache.set(cacheKey, { previewUrl, cachedAt: Date.now() });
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
    const title = url.searchParams.get('title')?.trim().slice(0, 160) ?? '';
    const artist = url.searchParams.get('artist')?.trim().slice(0, 160) ?? '';

    const hasValidDeezerId = /^\d{1,15}$/.test(rawId);
    const deezerId = hasValidDeezerId ? Number(rawId) : null;

    if (!deezerId && (!title || !artist)) {
      return Response.json(
        { error: 'Provide a valid deezerId or both title and artist.' },
        { status: 400 }
      );
    }

    const cacheKey = deezerId
      ? `dz:${deezerId}`
      : `meta:${title.toLowerCase()}::${artist.toLowerCase()}`;

    const cached = getCachedPreview(cacheKey);
    if (cached) {
      return Response.json(
        { previewUrl: cached, cached: true },
        { headers: { 'Cache-Control': CACHE_CONTROL_HEADER } }
      );
    }

    let previewUrl: string | null = null;
    if (deezerId) {
      previewUrl = await fetchFreshDeezerPreview(deezerId);
    }
    if (!previewUrl && title && artist) {
      previewUrl = await lookupItunesPreviewUrl(title, artist);
    }

    if (!previewUrl) {
      return Response.json({ error: 'Audio preview unavailable.' }, { status: 404 });
    }

    setCachedPreview(cacheKey, previewUrl);
    return Response.json(
      { previewUrl, cached: false },
      { headers: { 'Cache-Control': CACHE_CONTROL_HEADER } }
    );
  } catch (error) {
    await captureServerException(error, {
      request,
      route: '/api/preview-refresh',
    });
    return Response.json({ error: 'Failed to refresh audio preview.' }, { status: 502 });
  }
}
