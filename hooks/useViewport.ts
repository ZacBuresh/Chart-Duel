import { useSyncExternalStore } from 'react';
import { Dimensions, Platform } from 'react-native';

export const DESKTOP_MIN_WIDTH = 768;
export const DESKTOP_MIN_HEIGHT = 520;

export interface ViewportMetrics {
  width: number;
  height: number;
  aspectRatio: number;
  isDesktop: boolean;
  isWideDesktop: boolean;
  isCompactDesktopHeight: boolean;
  isReady: boolean;
  scale: number;
  stageMaxWidth: number;
  duelCardWidth: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function scalePx(base: number, scale: number, min?: number, max?: number): number {
  const scaled = Math.round(base * scale);
  const lower = typeof min === 'number' ? min : -Infinity;
  const upper = typeof max === 'number' ? max : Infinity;
  return Math.max(lower, Math.min(upper, scaled));
}

function computeViewportMetrics(
  width: number,
  height: number,
  isReady = true
): ViewportMetrics {
  const safeWidth = Number.isFinite(width) && width > 0 ? Math.round(width) : 390;
  const safeHeight = Number.isFinite(height) && height > 0 ? Math.round(height) : 844;
  const aspectRatio = safeWidth / safeHeight;

  const isDesktop =
    Platform.OS === 'web' &&
    safeWidth >= DESKTOP_MIN_WIDTH &&
    safeHeight >= DESKTOP_MIN_HEIGHT;

  const isWideDesktop = isDesktop && safeWidth >= 1100;
  const isCompactDesktopHeight = isDesktop && safeHeight < 700;

  // Dynamically scale desktop UI relative to a 1380x820 reference viewport
  // so every desktop aspect ratio (720p laptop, 1080p, 1440p, ultrawide, split-screen)
  // stays legible and fits comfortably inside the visible browser window.
  const scale = isDesktop
    ? Number(clamp(Math.min(safeWidth / 1380, safeHeight / 820), 0.78, 1.35).toFixed(3))
    : 1;

  const horizontalMargin = isDesktop ? scalePx(48, scale, 32, 80) : 0;
  const targetStageWidth = Math.round(1320 * clamp(scale * 1.06, 0.95, 1.32));
  const stageMaxWidth = isDesktop
    ? Math.max(700, Math.min(safeWidth - horizontalMargin, targetStageWidth))
    : 480;

  const duelGap = isDesktop ? scalePx(20, scale, 14, 28) : 0;
  const duelCardWidth = isDesktop ? Math.floor((stageMaxWidth - duelGap) / 2) : safeWidth;

  return {
    width: safeWidth,
    height: safeHeight,
    aspectRatio,
    isDesktop,
    isWideDesktop,
    isCompactDesktopHeight,
    isReady,
    scale,
    stageMaxWidth,
    duelCardWidth,
  };
}

const SERVER_SNAPSHOT: ViewportMetrics = computeViewportMetrics(390, 844, false);

interface ViewportStore {
  snapshot: ViewportMetrics;
  listeners: Set<() => void>;
}

const STORE_GLOBAL_KEY = '__CHART_DUEL_VIEWPORT_STORE__';

function readLiveDimensions(): { width: number; height: number } {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const vvHeight = window.visualViewport?.height;
    const height =
      typeof vvHeight === 'number' && Number.isFinite(vvHeight) && vvHeight > 0
        ? Math.min(window.innerHeight, vvHeight)
        : window.innerHeight;
    return {
      width: Math.round(window.innerWidth),
      height: Math.round(height),
    };
  }

  const dims = Dimensions.get('window');
  return {
    width: Math.round(dims.width),
    height: Math.round(dims.height),
  };
}

function getViewportStore(): ViewportStore {
  const scope = globalThis as Record<string, unknown>;
  const existing = scope[STORE_GLOBAL_KEY] as ViewportStore | undefined;
  if (existing && existing.listeners instanceof Set) {
    return existing;
  }

  const initial =
    Platform.OS === 'web' && typeof window === 'undefined'
      ? SERVER_SNAPSHOT
      : computeViewportMetrics(readLiveDimensions().width, readLiveDimensions().height, true);

  const created: ViewportStore = {
    snapshot: initial,
    listeners: new Set<() => void>(),
  };
  scope[STORE_GLOBAL_KEY] = created;
  return created;
}

function getClientSnapshot(): ViewportMetrics {
  const store = getViewportStore();
  const live = readLiveDimensions();
  if (
    !store.snapshot.isReady ||
    live.width !== store.snapshot.width ||
    live.height !== store.snapshot.height
  ) {
    store.snapshot = computeViewportMetrics(live.width, live.height, true);
  }
  return store.snapshot;
}

function getServerSnapshot(): ViewportMetrics {
  return SERVER_SNAPSHOT;
}

function subscribeToViewport(listener: () => void): () => void {
  const store = getViewportStore();
  store.listeners.add(listener);

  const handleChange = () => {
    const live = readLiveDimensions();
    if (
      !store.snapshot.isReady ||
      live.width !== store.snapshot.width ||
      live.height !== store.snapshot.height
    ) {
      store.snapshot = computeViewportMetrics(live.width, live.height, true);
      for (const cb of store.listeners) {
        cb();
      }
    }
  };

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.addEventListener('resize', handleChange);
    window.addEventListener('orientationchange', handleChange);
    window.visualViewport?.addEventListener('resize', handleChange);
    return () => {
      store.listeners.delete(listener);
      window.removeEventListener('resize', handleChange);
      window.removeEventListener('orientationchange', handleChange);
      window.visualViewport?.removeEventListener('resize', handleChange);
    };
  }

  const subscription = Dimensions.addEventListener('change', handleChange);
  return () => {
    store.listeners.delete(listener);
    subscription.remove();
  };
}

export function useViewport(): ViewportMetrics {
  return useSyncExternalStore(subscribeToViewport, getClientSnapshot, getServerSnapshot);
}
