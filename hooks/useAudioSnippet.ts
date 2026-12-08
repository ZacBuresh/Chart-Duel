import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Sentry from '@sentry/react-native';

import {
  DEFAULT_AUDIO_VOLUME,
  loadAudioPreferences,
  saveAudioPreferences,
} from '../services/storage';
import { isExpiredDeezerPreviewUrl } from '../services/types';

export interface AudioTrackMeta {
  title?: string;
  artist?: string;
}

export interface PrefetchableTrack {
  id: string;
  preview_url?: string | null;
  deezer_id?: number | null;
  title?: string;
  artist?: string;
}

export interface UseAudioSnippetReturn {
  activeTrackId: string | null;
  isPlaying: boolean;
  progress: number;
  volume: number;
  isMuted: boolean;
  setVolume: (nextVolume: number) => void;
  toggleMute: () => void;
  playTrack: (
    trackId: string,
    previewUrl?: string | null,
    deezerId?: number | null,
    meta?: AudioTrackMeta
  ) => void;
  toggleTrack: (
    trackId: string,
    previewUrl?: string | null,
    deezerId?: number | null,
    meta?: AudioTrackMeta
  ) => void;
  prefetchTracks: (tracks: PrefetchableTrack[]) => void;
  stop: () => void;
}

const VOLUME_DYNAMIC_RANGE_DB = 36;
const MAX_VOLUME_DB_RATIO = Math.pow(10, VOLUME_DYNAMIC_RANGE_DB / 20);
// 44-byte silent WAV used strictly inside a user tap gesture to unlock HTMLAudioElement
// on iOS Safari when an expired preview URL must be refreshed asynchronously before play.
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_AUDIO_VOLUME;
  return Math.round(Math.max(0, Math.min(1, value)) * 100) / 100;
}

function isDocumentHidden(): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return false;
  return document.visibilityState === 'hidden' || Boolean(document.hidden);
}

/**
 * Maps a linear UI slider position (0..1) onto a perceptual logarithmic
 * decibel gain curve (36 dB dynamic range) for HTML5 Audio.volume:
 *   0%   -> 0.000 (-∞ dB)
 *   25%  -> ~0.029 (-31 dB)
 *   50%  -> ~0.112 (-19 dB)
 *   75%  -> ~0.344 (-9 dB)
 *   100% -> 1.000 (0 dB)
 */
export function sliderToAudioGain(sliderVolume: number): number {
  const clamped = Math.max(0, Math.min(1, sliderVolume));
  if (clamped <= 0) return 0;
  if (clamped >= 1) return 1;
  return (Math.pow(10, (VOLUME_DYNAMIC_RANGE_DB / 20) * clamped) - 1) / (MAX_VOLUME_DB_RATIO - 1);
}

/**
 * Lightweight 30-second audio snippet player for Web (HTML5 Audio) with safe
 * no-op fallback on platforms without browser Audio. Ensures only one track
 * snippet plays at a time, proactively refreshes expiring Deezer signed URLs,
 * and stops automatically when backgrounded or unmounted.
 */
export function useAudioSnippet(): UseAudioSnippetReturn {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUnlockedRef = useRef(false);
  const isUnlockingRef = useRef(false);
  const playbackRequestIdRef = useRef(0);

  const activeTrackIdRef = useRef<string | null>(null);
  const activeDeezerIdRef = useRef<number | null>(null);
  const activeMetaRef = useRef<AudioTrackMeta | undefined>(undefined);
  const activeSourceUrlRef = useRef<string | null>(null);

  const resolvedUrlCacheRef = useRef<Map<string, string>>(new Map());
  const inFlightRefreshesRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const failedUrlsRef = useRef<Set<string>>(new Set());

  const volumeRef = useRef(DEFAULT_AUDIO_VOLUME);
  const lastNonZeroVolumeRef = useRef(DEFAULT_AUDIO_VOLUME);
  const isMutedRef = useRef(false);
  const pausedByMuteRef = useRef(false);
  const pendingTrackRef = useRef<{
    trackId: string;
    previewUrl: string;
    deezerId?: number | null;
    meta?: AudioTrackMeta;
  } | null>(null);
  const playbackSpanRef = useRef<Sentry.Span | null>(null);
  const playbackTriggerRef = useRef<'auto' | 'manual' | 'unmute'>('auto');

  const [activeTrackId, setActiveTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [volume, setVolumeState] = useState(DEFAULT_AUDIO_VOLUME);
  const [isMuted, setIsMuted] = useState(false);

  const finishPlaybackSpan = useCallback(
    (status: 'playing' | 'autoplay_blocked' | 'error' | 'cancelled') => {
      const span = playbackSpanRef.current;
      if (!span) return;
      playbackSpanRef.current = null;
      span.setAttribute('audio.status', status);
      span.end();
    },
    []
  );

  const beginPlaybackSpan = useCallback(
    (trigger: 'auto' | 'manual' | 'unmute') => {
      finishPlaybackSpan('cancelled');
      playbackTriggerRef.current = trigger;
      playbackSpanRef.current = Sentry.startInactiveSpan({
        name: 'audio.snippet_start',
        op: 'resource.media',
        attributes: {
          'audio.trigger': trigger,
        },
      });
    },
    [finishPlaybackSpan]
  );

  const resolvePlayableUrl = useCallback((trackId: string, fallbackUrl: string): string => {
    const cached = resolvedUrlCacheRef.current.get(trackId);
    if (
      cached &&
      !failedUrlsRef.current.has(cached) &&
      !isExpiredDeezerPreviewUrl(cached, 30_000)
    ) {
      return cached;
    }
    return fallbackUrl;
  }, []);

  const refreshTrackPreview = useCallback(
    (
      trackId: string,
      deezerId?: number | null,
      meta?: AudioTrackMeta,
      options?: { force?: boolean }
    ): Promise<string | null> => {
      if (Platform.OS !== 'web' || typeof fetch === 'undefined') {
        return Promise.resolve(null);
      }

      if (!options?.force) {
        const cached = resolvedUrlCacheRef.current.get(trackId);
        if (
          cached &&
          !failedUrlsRef.current.has(cached) &&
          !isExpiredDeezerPreviewUrl(cached, 30_000)
        ) {
          return Promise.resolve(cached);
        }
      }

      const existing = inFlightRefreshesRef.current.get(trackId);
      if (existing) return existing;

      const params = new URLSearchParams();
      if (typeof deezerId === 'number' && Number.isInteger(deezerId) && deezerId > 0) {
        params.set('deezerId', String(deezerId));
      }
      if (meta?.title?.trim() && meta?.artist?.trim()) {
        params.set('title', meta.title.trim());
        params.set('artist', meta.artist.trim());
      }

      if (!params.has('deezerId') && !params.has('title')) {
        return Promise.resolve(null);
      }

      const promise = fetch(`/api/preview-refresh?${params.toString()}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { previewUrl?: string } | null) => {
          const freshUrl = data?.previewUrl?.trim() || null;
          if (freshUrl) {
            resolvedUrlCacheRef.current.set(trackId, freshUrl);
            failedUrlsRef.current.delete(freshUrl);
          }
          return freshUrl;
        })
        .catch(() => null)
        .finally(() => {
          if (inFlightRefreshesRef.current.get(trackId) === promise) {
            inFlightRefreshesRef.current.delete(trackId);
          }
        });

      inFlightRefreshesRef.current.set(trackId, promise);
      return promise;
    },
    []
  );

  const stop = useCallback(() => {
    playbackRequestIdRef.current += 1;
    isUnlockingRef.current = false;
    finishPlaybackSpan('cancelled');
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore seek errors when no media is loaded
      }
    }
    activeTrackIdRef.current = null;
    activeDeezerIdRef.current = null;
    activeMetaRef.current = undefined;
    activeSourceUrlRef.current = null;
    pausedByMuteRef.current = false;
    pendingTrackRef.current = null;
    setActiveTrackId(null);
    setIsPlaying(false);
    setProgress(0);
  }, [finishPlaybackSpan]);

  const ensureAudio = useCallback((): HTMLAudioElement | null => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof Audio === 'undefined') {
      return null;
    }
    if (!audioRef.current) {
      const el = new Audio();
      el.preload = 'auto';
      el.volume = isMutedRef.current ? 0 : sliderToAudioGain(volumeRef.current);
      el.muted = isMutedRef.current;
      el.addEventListener('timeupdate', () => {
        if (audioRef.current !== el || isUnlockingRef.current) return;
        if (el.duration && Number.isFinite(el.duration) && el.duration > 0) {
          setProgress(Math.max(0, Math.min(1, el.currentTime / el.duration)));
        }
      });
      el.addEventListener('ended', () => {
        if (audioRef.current !== el || isUnlockingRef.current) return;
        setIsPlaying(false);
        setProgress(0);
      });
      el.addEventListener('pause', () => {
        if (audioRef.current !== el || isUnlockingRef.current) return;
        setIsPlaying(false);
      });
      el.addEventListener('play', () => {
        if (audioRef.current !== el || isUnlockingRef.current) return;
        if (el.readyState >= 2) {
          setIsPlaying(true);
        }
      });
      el.addEventListener('playing', () => {
        if (audioRef.current !== el || isUnlockingRef.current) return;
        audioUnlockedRef.current = true;
        setIsPlaying(true);
        finishPlaybackSpan('playing');
      });
      el.addEventListener('error', () => {
        if (audioRef.current !== el || isUnlockingRef.current) return;

        const failedTrackId = activeTrackIdRef.current;
        const failedDeezerId = activeDeezerIdRef.current;
        const failedMeta = activeMetaRef.current;
        const failedSrc = activeSourceUrlRef.current || el.src;
        const requestId = playbackRequestIdRef.current;

        if (!failedTrackId || !failedSrc) {
          return;
        }

        failedUrlsRef.current.add(failedSrc);
        const retryMarker = `retried:${failedSrc}`;
        const canRefresh = Boolean(
          (typeof failedDeezerId === 'number' && failedDeezerId > 0) ||
            (failedMeta?.title && failedMeta?.artist)
        );

        // Transparently refresh expired or broken preview URLs once per failing URL
        if (canRefresh && !failedUrlsRef.current.has(retryMarker)) {
          failedUrlsRef.current.add(retryMarker);
          void refreshTrackPreview(failedTrackId, failedDeezerId, failedMeta, { force: true }).then(
            (freshUrl) => {
              if (
                freshUrl &&
                freshUrl !== failedSrc &&
                audioRef.current === el &&
                playbackRequestIdRef.current === requestId &&
                activeTrackIdRef.current === failedTrackId &&
                !isMutedRef.current &&
                !isDocumentHidden()
              ) {
                activeSourceUrlRef.current = freshUrl;
                el.src = freshUrl;
                el.currentTime = 0;
                el.volume = sliderToAudioGain(volumeRef.current);
                el.muted = false;
                void el
                  .play()
                  .then(() => {
                    audioUnlockedRef.current = true;
                  })
                  .catch((err: unknown) => {
                    if (
                      playbackRequestIdRef.current !== requestId ||
                      (err instanceof DOMException && err.name === 'AbortError')
                    ) {
                      return;
                    }
                    finishPlaybackSpan('autoplay_blocked');
                    setIsPlaying(false);
                  });
                return;
              }
              if (playbackRequestIdRef.current === requestId) {
                finishPlaybackSpan('error');
                Sentry.logger.warn('Audio snippet failed to load or play', {
                  track_id: failedTrackId,
                  audio_trigger: playbackTriggerRef.current,
                  media_error_code: el.error?.code ?? 0,
                  is_muted: isMutedRef.current,
                  volume: volumeRef.current,
                });
                setIsPlaying(false);
              }
            }
          );
          return;
        }

        finishPlaybackSpan('error');
        Sentry.logger.warn('Audio snippet failed to load or play', {
          track_id: failedTrackId,
          audio_trigger: playbackTriggerRef.current,
          media_error_code: el.error?.code ?? 0,
          is_muted: isMutedRef.current,
          volume: volumeRef.current,
        });
        setIsPlaying(false);
      });
      audioRef.current = el;
    }
    return audioRef.current;
  }, [finishPlaybackSpan, refreshTrackPreview]);

  const loadAndPlayUrl = useCallback(
    (
      audio: HTMLAudioElement,
      trackId: string,
      url: string,
      requestId: number,
      trigger: 'auto' | 'manual' | 'unmute',
      deezerId?: number | null,
      meta?: AudioTrackMeta
    ) => {
      if (
        audioRef.current !== audio ||
        playbackRequestIdRef.current !== requestId ||
        isDocumentHidden()
      ) {
        return;
      }

      isUnlockingRef.current = false;

      if (activeTrackIdRef.current !== trackId || activeSourceUrlRef.current !== url) {
        audio.pause();
        audio.src = url;
        audio.currentTime = 0;
        activeTrackIdRef.current = trackId;
        activeDeezerIdRef.current = deezerId ?? null;
        activeMetaRef.current = meta;
        activeSourceUrlRef.current = url;
        setActiveTrackId(trackId);
        setProgress(0);
      }

      audio.volume = isMutedRef.current ? 0 : sliderToAudioGain(volumeRef.current);
      audio.muted = isMutedRef.current;
      beginPlaybackSpan(trigger);
      void audio
        .play()
        .then(() => {
          audioUnlockedRef.current = true;
        })
        .catch((err: unknown) => {
          if (
            playbackRequestIdRef.current !== requestId ||
            (err instanceof DOMException && err.name === 'AbortError')
          ) {
            return;
          }
          // If the element already entered an error state, let the `error` handler recover
          if (audio.error) {
            return;
          }
          // Browser autoplay policies may block playback before first user gesture
          finishPlaybackSpan('autoplay_blocked');
          Sentry.logger.debug('Audio snippet autoplay blocked by browser policy', {
            track_id: trackId,
            audio_trigger: trigger,
            is_muted: isMutedRef.current,
            volume: volumeRef.current,
          });
          setIsPlaying(false);
        });
    },
    [beginPlaybackSpan, finishPlaybackSpan]
  );

  const startPlayback = useCallback(
    (
      trackId: string,
      previewUrl: string,
      trigger: 'auto' | 'unmute' = 'auto',
      deezerId?: number | null,
      meta?: AudioTrackMeta
    ) => {
      if (isDocumentHidden()) return;
      const audio = ensureAudio();
      if (!audio) return;

      const requestId = ++playbackRequestIdRef.current;
      const resolvedUrl = resolvePlayableUrl(trackId, previewUrl);

      // If the URL is an already-expired Deezer signed token, refresh it BEFORE loading
      // so we avoid a guaranteed HTTP 403 error and extra round-trip.
      if (
        isExpiredDeezerPreviewUrl(resolvedUrl, 15_000) ||
        failedUrlsRef.current.has(resolvedUrl)
      ) {
        audio.pause();
        activeTrackIdRef.current = trackId;
        activeDeezerIdRef.current = deezerId ?? null;
        activeMetaRef.current = meta;
        activeSourceUrlRef.current = null;
        setActiveTrackId(trackId);
        setIsPlaying(false);
        setProgress(0);

        void refreshTrackPreview(trackId, deezerId, meta, { force: true }).then((freshUrl) => {
          if (
            audioRef.current !== audio ||
            playbackRequestIdRef.current !== requestId ||
            isMutedRef.current ||
            isDocumentHidden()
          ) {
            return;
          }
          const targetUrl = freshUrl || resolvedUrl;
          loadAndPlayUrl(audio, trackId, targetUrl, requestId, trigger, deezerId, meta);
        });
        return;
      }

      loadAndPlayUrl(audio, trackId, resolvedUrl, requestId, trigger, deezerId, meta);
    },
    [ensureAudio, loadAndPlayUrl, refreshTrackPreview, resolvePlayableUrl]
  );

  const playTrack = useCallback(
    (
      trackId: string,
      previewUrl?: string | null,
      deezerId?: number | null,
      meta?: AudioTrackMeta
    ) => {
      if (!previewUrl) {
        stop();
        return;
      }

      if (isMutedRef.current || volumeRef.current <= 0) {
        pendingTrackRef.current = { trackId, previewUrl, deezerId, meta };
        pausedByMuteRef.current = false;
        playbackRequestIdRef.current += 1;
        const audio = audioRef.current;
        if (audio) {
          audio.pause();
          try {
            audio.currentTime = 0;
          } catch {
            // Ignore seek errors when no media is loaded
          }
        }
        activeTrackIdRef.current = null;
        activeDeezerIdRef.current = null;
        activeMetaRef.current = undefined;
        activeSourceUrlRef.current = null;
        setActiveTrackId(null);
        setIsPlaying(false);
        setProgress(0);
        return;
      }

      pendingTrackRef.current = null;
      pausedByMuteRef.current = false;
      startPlayback(trackId, previewUrl, 'auto', deezerId, meta);
    },
    [startPlayback, stop]
  );

  const toggleTrack = useCallback(
    (
      trackId: string,
      previewUrl?: string | null,
      deezerId?: number | null,
      meta?: AudioTrackMeta
    ) => {
      if (!previewUrl || isDocumentHidden()) return;
      const audio = ensureAudio();
      if (!audio) return;

      // Unmute if the user explicitly taps Play on a snippet
      if (isMutedRef.current || volumeRef.current <= 0) {
        const restoredVolume =
          volumeRef.current > 0
            ? volumeRef.current
            : lastNonZeroVolumeRef.current || DEFAULT_AUDIO_VOLUME;
        volumeRef.current = restoredVolume;
        lastNonZeroVolumeRef.current = restoredVolume;
        isMutedRef.current = false;
        setVolumeState(restoredVolume);
        setIsMuted(false);
        saveAudioPreferences({ volume: restoredVolume, isMuted: false });
        audio.volume = sliderToAudioGain(restoredVolume);
        audio.muted = false;
      }

      pendingTrackRef.current = null;
      pausedByMuteRef.current = false;

      if (activeTrackIdRef.current === trackId && !audio.paused && !isUnlockingRef.current) {
        playbackRequestIdRef.current += 1;
        audio.pause();
        return;
      }

      const requestId = ++playbackRequestIdRef.current;
      const resolvedUrl = resolvePlayableUrl(trackId, previewUrl);
      const needsRefreshFirst =
        isExpiredDeezerPreviewUrl(resolvedUrl, 15_000) || failedUrlsRef.current.has(resolvedUrl);

      if (needsRefreshFirst) {
        audio.pause();
        activeTrackIdRef.current = trackId;
        activeDeezerIdRef.current = deezerId ?? null;
        activeMetaRef.current = meta;
        activeSourceUrlRef.current = null;
        setActiveTrackId(trackId);
        setIsPlaying(false);
        setProgress(0);

        // Unlock this HTMLAudioElement synchronously inside the user tap gesture so
        // iOS Safari permits `audio.play()` once `/api/preview-refresh` resolves.
        if (!audioUnlockedRef.current) {
          isUnlockingRef.current = true;
          audio.muted = true;
          audio.src = SILENT_WAV_DATA_URI;
          void audio
            .play()
            .then(() => {
              audioUnlockedRef.current = true;
              if (isUnlockingRef.current && audioRef.current === audio) {
                audio.pause();
              }
            })
            .catch(() => {
              // Ignore unlock errors; user can tap again if policy blocks it
            });
        }

        void refreshTrackPreview(trackId, deezerId, meta, { force: true }).then((freshUrl) => {
          if (
            audioRef.current !== audio ||
            playbackRequestIdRef.current !== requestId ||
            isMutedRef.current ||
            isDocumentHidden()
          ) {
            isUnlockingRef.current = false;
            return;
          }
          const targetUrl = freshUrl || resolvedUrl;
          loadAndPlayUrl(audio, trackId, targetUrl, requestId, 'manual', deezerId, meta);
        });
        return;
      }

      loadAndPlayUrl(audio, trackId, resolvedUrl, requestId, 'manual', deezerId, meta);
    },
    [ensureAudio, loadAndPlayUrl, refreshTrackPreview, resolvePlayableUrl]
  );

  const prefetchTracks = useCallback(
    (tracks: PrefetchableTrack[]) => {
      if (Platform.OS !== 'web' || typeof fetch === 'undefined') return;
      const seen = new Set<string>();
      for (const track of tracks) {
        if (!track.id || !track.preview_url || seen.has(track.id)) continue;
        seen.add(track.id);

        const currentUrl = resolvePlayableUrl(track.id, track.preview_url);
        if (isExpiredDeezerPreviewUrl(currentUrl, 90_000)) {
          void refreshTrackPreview(track.id, track.deezer_id, {
            title: track.title,
            artist: track.artist,
          });
        }
      }
    },
    [refreshTrackPreview, resolvePlayableUrl]
  );

  const setVolume = useCallback(
    (nextRawVolume: number) => {
      const nextVolume = clampVolume(nextRawVolume);
      const nextMuted = nextVolume === 0;
      const wasMuted = isMutedRef.current;

      volumeRef.current = nextVolume;
      if (nextVolume > 0) {
        lastNonZeroVolumeRef.current = nextVolume;
      }
      isMutedRef.current = nextMuted;

      setVolumeState(nextVolume);
      setIsMuted(nextMuted);
      saveAudioPreferences({ volume: nextVolume, isMuted: nextMuted });

      const audio = audioRef.current;
      if (nextMuted) {
        if (audio) {
          audio.volume = 0;
          audio.muted = true;
          if (!audio.paused) {
            pausedByMuteRef.current = true;
            audio.pause();
          }
        }
        return;
      }

      if (audio) {
        audio.volume = sliderToAudioGain(nextVolume);
        audio.muted = false;
      }

      if (wasMuted && !isDocumentHidden()) {
        if (pausedByMuteRef.current && audio && activeSourceUrlRef.current) {
          pausedByMuteRef.current = false;
          void audio.play().catch(() => {
            setIsPlaying(false);
          });
        } else if (pendingTrackRef.current) {
          const pending = pendingTrackRef.current;
          pendingTrackRef.current = null;
          startPlayback(
            pending.trackId,
            pending.previewUrl,
            'unmute',
            pending.deezerId,
            pending.meta
          );
        }
      }
    },
    [startPlayback]
  );

  const toggleMute = useCallback(() => {
    const nextMuted = !isMutedRef.current;

    if (nextMuted) {
      isMutedRef.current = true;
      setIsMuted(true);
      saveAudioPreferences({ volume: volumeRef.current, isMuted: true });

      const audio = audioRef.current;
      if (audio) {
        audio.muted = true;
        if (!audio.paused) {
          pausedByMuteRef.current = true;
          audio.pause();
        }
      }
      return;
    }

    const restoredVolume =
      volumeRef.current > 0
        ? volumeRef.current
        : lastNonZeroVolumeRef.current || DEFAULT_AUDIO_VOLUME;
    volumeRef.current = restoredVolume;
    lastNonZeroVolumeRef.current = restoredVolume;
    isMutedRef.current = false;
    setVolumeState(restoredVolume);
    setIsMuted(false);
    saveAudioPreferences({ volume: restoredVolume, isMuted: false });

    const audio = audioRef.current;
    if (audio) {
      audio.volume = sliderToAudioGain(restoredVolume);
      audio.muted = false;
    }

    if (isDocumentHidden()) return;

    if (pausedByMuteRef.current && audio && activeSourceUrlRef.current) {
      pausedByMuteRef.current = false;
      void audio.play().catch(() => {
        setIsPlaying(false);
      });
    } else if (pendingTrackRef.current) {
      const pending = pendingTrackRef.current;
      pendingTrackRef.current = null;
      startPlayback(
        pending.trackId,
        pending.previewUrl,
        'unmute',
        pending.deezerId,
        pending.meta
      );
    }
  }, [startPlayback]);

  // Hydrate saved volume & mute preferences on client mount (SSR-safe)
  useEffect(() => {
    let cancelled = false;
    const prefs = loadAudioPreferences();
    const hydratedVolume = clampVolume(prefs.volume);
    const hydratedMuted = prefs.isMuted || hydratedVolume === 0;

    volumeRef.current = hydratedVolume;
    if (hydratedVolume > 0) {
      lastNonZeroVolumeRef.current = hydratedVolume;
    }
    isMutedRef.current = hydratedMuted;

    const audio = audioRef.current;
    if (audio) {
      audio.volume = hydratedMuted ? 0 : sliderToAudioGain(hydratedVolume);
      audio.muted = hydratedMuted;
      if (hydratedMuted) {
        audio.pause();
      }
    }

    queueMicrotask(() => {
      if (cancelled) return;
      setVolumeState(hydratedVolume);
      setIsMuted(hydratedMuted);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Stop audio immediately when the app/browser tab is backgrounded, hidden, or locked
  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof document === 'undefined' || typeof window === 'undefined') {
        return;
      }

      const handleVisibilityChange = () => {
        if (document.visibilityState === 'hidden' || document.hidden) {
          stop();
        }
      };

      const handlePageHide = () => {
        stop();
      };

      document.addEventListener('visibilitychange', handleVisibilityChange);
      window.addEventListener('pagehide', handlePageHide);
      window.addEventListener('freeze', handlePageHide);
      return () => {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        window.removeEventListener('pagehide', handlePageHide);
        window.removeEventListener('freeze', handlePageHide);
      };
    }

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        stop();
      }
    });
    return () => {
      subscription.remove();
    };
  }, [stop]);

  useEffect(() => {
    return () => {
      playbackRequestIdRef.current += 1;
      isUnlockingRef.current = false;
      finishPlaybackSpan('cancelled');
      const audio = audioRef.current;
      // Clear audioRef BEFORE detaching src so teardown never fires a bogus `error` event
      audioRef.current = null;
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
    };
  }, [finishPlaybackSpan]);

  return {
    activeTrackId,
    isPlaying,
    progress,
    volume,
    isMuted,
    setVolume,
    toggleMute,
    playTrack,
    toggleTrack,
    prefetchTracks,
    stop,
  };
}
