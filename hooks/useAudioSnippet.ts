import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Sentry from '@sentry/react-native';

import {
  DEFAULT_AUDIO_VOLUME,
  loadAudioPreferences,
  saveAudioPreferences,
} from '../services/storage';

export interface UseAudioSnippetReturn {
  activeTrackId: string | null;
  isPlaying: boolean;
  progress: number;
  volume: number;
  isMuted: boolean;
  setVolume: (nextVolume: number) => void;
  toggleMute: () => void;
  playTrack: (trackId: string, previewUrl?: string | null, deezerId?: number | null) => void;
  toggleTrack: (trackId: string, previewUrl?: string | null, deezerId?: number | null) => void;
  stop: () => void;
}

const VOLUME_DYNAMIC_RANGE_DB = 36;
const MAX_VOLUME_DB_RATIO = Math.pow(10, VOLUME_DYNAMIC_RANGE_DB / 20);

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_AUDIO_VOLUME;
  return Math.round(Math.max(0, Math.min(1, value)) * 100) / 100;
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
 * snippet plays at a time and cleans up automatically on unmount.
 */
export function useAudioSnippet(): UseAudioSnippetReturn {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeTrackIdRef = useRef<string | null>(null);
  const activeDeezerIdRef = useRef<number | null>(null);
  const refreshedTrackIdsRef = useRef<Set<string>>(new Set());
  const volumeRef = useRef(DEFAULT_AUDIO_VOLUME);
  const lastNonZeroVolumeRef = useRef(DEFAULT_AUDIO_VOLUME);
  const isMutedRef = useRef(false);
  const pausedByMuteRef = useRef(false);
  const pendingTrackRef = useRef<{
    trackId: string;
    previewUrl: string;
    deezerId?: number | null;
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

  const stop = useCallback(() => {
    finishPlaybackSpan('cancelled');
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    activeTrackIdRef.current = null;
    activeDeezerIdRef.current = null;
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
        if (el.duration && Number.isFinite(el.duration) && el.duration > 0) {
          setProgress(Math.max(0, Math.min(1, el.currentTime / el.duration)));
        }
      });
      el.addEventListener('ended', () => {
        setIsPlaying(false);
        setProgress(0);
      });
      el.addEventListener('pause', () => {
        setIsPlaying(false);
      });
      el.addEventListener('play', () => {
        setIsPlaying(true);
      });
      el.addEventListener('playing', () => {
        finishPlaybackSpan('playing');
      });
      el.addEventListener('error', () => {
        const failedTrackId = activeTrackIdRef.current;
        const failedDeezerId = activeDeezerIdRef.current;
        const failedSrc = el.src;
        const isDeezerUrl = /dzcdn\.net|hdnea=/i.test(failedSrc);

        // Transparently refresh expired Deezer signed preview URLs once via /api/preview-refresh
        if (
          failedTrackId &&
          failedDeezerId &&
          isDeezerUrl &&
          !refreshedTrackIdsRef.current.has(failedTrackId)
        ) {
          refreshedTrackIdsRef.current.add(failedTrackId);
          void fetch(`/api/preview-refresh?deezerId=${encodeURIComponent(String(failedDeezerId))}`)
            .then((res) => (res.ok ? res.json() : null))
            .then((data: { previewUrl?: string } | null) => {
              const freshUrl = data?.previewUrl?.trim();
              if (
                freshUrl &&
                audioRef.current === el &&
                activeTrackIdRef.current === failedTrackId &&
                !isMutedRef.current
              ) {
                el.src = freshUrl;
                el.currentTime = 0;
                el.volume = sliderToAudioGain(volumeRef.current);
                el.muted = false;
                void el.play().catch(() => {
                  finishPlaybackSpan('autoplay_blocked');
                  setIsPlaying(false);
                });
                return;
              }
              finishPlaybackSpan('error');
              setIsPlaying(false);
            })
            .catch(() => {
              finishPlaybackSpan('error');
              setIsPlaying(false);
            });
          return;
        }

        finishPlaybackSpan('error');
        Sentry.logger.warn('Audio snippet failed to load or play', {
          track_id: failedTrackId ?? 'unknown',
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
  }, [finishPlaybackSpan]);

  const startPlayback = useCallback(
    (
      trackId: string,
      previewUrl: string,
      trigger: 'auto' | 'unmute' = 'auto',
      deezerId?: number | null
    ) => {
      const audio = ensureAudio();
      if (!audio) return;

      if (activeTrackIdRef.current !== trackId || audio.src !== previewUrl) {
        audio.pause();
        audio.src = previewUrl;
        audio.currentTime = 0;
        activeTrackIdRef.current = trackId;
        activeDeezerIdRef.current = deezerId ?? null;
        setActiveTrackId(trackId);
        setProgress(0);
      }

      audio.volume = isMutedRef.current ? 0 : sliderToAudioGain(volumeRef.current);
      audio.muted = isMutedRef.current;
      beginPlaybackSpan(trigger);
      void audio.play().catch(() => {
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
    [beginPlaybackSpan, ensureAudio, finishPlaybackSpan]
  );

  const playTrack = useCallback(
    (trackId: string, previewUrl?: string | null, deezerId?: number | null) => {
      if (!previewUrl) {
        stop();
        return;
      }

      if (isMutedRef.current || volumeRef.current <= 0) {
        pendingTrackRef.current = { trackId, previewUrl, deezerId };
        pausedByMuteRef.current = false;
        const audio = audioRef.current;
        if (audio) {
          audio.pause();
          audio.currentTime = 0;
        }
        activeTrackIdRef.current = null;
        activeDeezerIdRef.current = null;
        setActiveTrackId(null);
        setIsPlaying(false);
        setProgress(0);
        return;
      }

      pendingTrackRef.current = null;
      pausedByMuteRef.current = false;
      startPlayback(trackId, previewUrl, 'auto', deezerId);
    },
    [startPlayback, stop]
  );

  const toggleTrack = useCallback(
    (trackId: string, previewUrl?: string | null, deezerId?: number | null) => {
      if (!previewUrl) return;
      const audio = ensureAudio();
      if (!audio) return;

      // Unmute if the user explicitly taps Play on a snippet
      if (isMutedRef.current || volumeRef.current <= 0) {
        const restoredVolume =
          volumeRef.current > 0 ? volumeRef.current : lastNonZeroVolumeRef.current || DEFAULT_AUDIO_VOLUME;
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

      if (activeTrackIdRef.current === trackId && !audio.paused) {
        audio.pause();
        return;
      }

      if (activeTrackIdRef.current !== trackId || audio.src !== previewUrl) {
        audio.pause();
        audio.src = previewUrl;
        audio.currentTime = 0;
        activeTrackIdRef.current = trackId;
        activeDeezerIdRef.current = deezerId ?? null;
        setActiveTrackId(trackId);
        setProgress(0);
      }

      audio.volume = sliderToAudioGain(volumeRef.current);
      audio.muted = false;
      beginPlaybackSpan('manual');
      void audio.play().catch(() => {
        finishPlaybackSpan('autoplay_blocked');
        setIsPlaying(false);
      });
    },
    [beginPlaybackSpan, ensureAudio, finishPlaybackSpan]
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

      if (wasMuted) {
        if (pausedByMuteRef.current && audio && audio.src) {
          pausedByMuteRef.current = false;
          void audio.play().catch(() => {
            setIsPlaying(false);
          });
        } else if (pendingTrackRef.current) {
          const pending = pendingTrackRef.current;
          pendingTrackRef.current = null;
          startPlayback(pending.trackId, pending.previewUrl, 'unmute', pending.deezerId);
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
      volumeRef.current > 0 ? volumeRef.current : lastNonZeroVolumeRef.current || DEFAULT_AUDIO_VOLUME;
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

    if (pausedByMuteRef.current && audio && audio.src) {
      pausedByMuteRef.current = false;
      void audio.play().catch(() => {
        setIsPlaying(false);
      });
    } else if (pendingTrackRef.current) {
      const pending = pendingTrackRef.current;
      pendingTrackRef.current = null;
      startPlayback(pending.trackId, pending.previewUrl, 'unmute');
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

  useEffect(() => {
    return () => {
      finishPlaybackSpan('cancelled');
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.src = '';
        audioRef.current = null;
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
    stop,
  };
}
