import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import * as Sentry from '@sentry/react-native';

const CHUNK_RELOAD_STORAGE_KEY = 'chart-duel:chunk-reload:v1';
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

interface ChunkReloadRecord {
  href: string;
  at: number;
}

/**
 * Detects lazy route / JS chunk load failures caused when a user's open browser
 * tab references an older deployment's hashed JS bundle after a new deploy ships.
 */
export function isStaleChunkError(error: unknown): boolean {
  if (!error) return false;

  const name =
    typeof error === 'object' && 'name' in error && typeof error.name === 'string'
      ? error.name
      : '';
  const message =
    typeof error === 'string'
      ? error
      : typeof error === 'object' && 'message' in error && typeof error.message === 'string'
        ? error.message
        : '';

  if (name === 'AsyncRequireError' || name === 'ChunkLoadError') {
    return true;
  }

  return (
    /Loading module .+ failed/i.test(message) ||
    /Loading chunk .+ failed/i.test(message) ||
    /Failed to fetch dynamically imported module/i.test(message) ||
    /Importing a module script failed/i.test(message)
  );
}

export function canAutoReloadForStaleChunk(
  nowMs: number = Date.now(),
  href?: string
): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return false;
  }

  const targetHref = href ?? window.location.href;

  try {
    const raw = window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY);
    if (!raw) return true;
    const parsed = JSON.parse(raw) as Partial<ChunkReloadRecord>;
    if (
      typeof parsed.at === 'number' &&
      nowMs - parsed.at < CHUNK_RELOAD_COOLDOWN_MS &&
      parsed.href === targetHref
    ) {
      return false;
    }
    return true;
  } catch {
    // If sessionStorage is unavailable (e.g. restricted WebView), avoid any risk of reload loops
    return false;
  }
}

export function tryRecoverStaleChunk(error: unknown): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return false;
  }
  if (!isStaleChunkError(error) || !canAutoReloadForStaleChunk()) {
    return false;
  }

  const href = window.location.href;
  try {
    const record: ChunkReloadRecord = { href, at: Date.now() };
    window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, JSON.stringify(record));
  } catch {
    return false;
  }

  Sentry.logger.info('Reloading after stale deployment chunk error', {
    pathname: window.location.pathname,
    error_name:
      typeof error === 'object' && error !== null && 'name' in error && typeof error.name === 'string'
        ? error.name
        : 'unknown',
  });

  window.location.reload();
  return true;
}

interface StaleChunkErrorBoundaryProps {
  children: ReactNode;
}

interface StaleChunkErrorBoundaryState {
  recovering: boolean;
  passthroughError: Error | null;
}

/**
 * Sits inside Sentry.ErrorBoundary so stale post-deployment JS chunk failures
 * (e.g., an overnight tab navigating to a lazy route whose old hash was replaced)
 * trigger a clean single reload into the latest deployment instead of showing
 * the CrashFallback screen. Non-chunk errors and repeated offline failures are
 * re-thrown to Sentry.ErrorBoundary untouched.
 */
export class StaleChunkErrorBoundary extends Component<
  StaleChunkErrorBoundaryProps,
  StaleChunkErrorBoundaryState
> {
  state: StaleChunkErrorBoundaryState = {
    recovering: false,
    passthroughError: null,
  };

  static getDerivedStateFromError(error: Error): StaleChunkErrorBoundaryState {
    if (Platform.OS === 'web' && isStaleChunkError(error) && canAutoReloadForStaleChunk()) {
      return { recovering: true, passthroughError: null };
    }
    return { recovering: false, passthroughError: error };
  }

  componentDidCatch(error: Error, _errorInfo: ErrorInfo) {
    if (this.state.recovering) {
      const reloaded = tryRecoverStaleChunk(error);
      if (!reloaded) {
        this.setState({ recovering: false, passthroughError: error });
      }
    }
  }

  render() {
    if (this.state.passthroughError) {
      throw this.state.passthroughError;
    }

    if (this.state.recovering) {
      return <View className="flex-1 bg-[#090D16]" />;
    }

    return this.props.children;
  }
}
