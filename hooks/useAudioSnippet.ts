import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

export interface UseAudioSnippetReturn {
  activeTrackId: string | null;
  isPlaying: boolean;
  progress: number;
  isMuted: boolean;
  toggleMute: () => void;
  playTrack: (trackId: string, previewUrl?: string | null) => void;
  toggleTrack: (trackId: string, previewUrl?: string | null) => void;
  stop: () => void;
}

/**
 * Lightweight 30-second audio snippet player for Web (HTML5 Audio) with safe
 * no-op fallback on platforms without browser Audio. Ensures only one track
 * snippet plays at a time and cleans up automatically on unmount.
 */
export function useAudioSnippet(): UseAudioSnippetReturn {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeTrackIdRef = useRef<string | null>(null);
  const isMutedRef = useRef(false);

  const [activeTrackId, setActiveTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  const stop = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    activeTrackIdRef.current = null;
    setActiveTrackId(null);
    setIsPlaying(false);
    setProgress(0);
  }, []);

  const ensureAudio = useCallback((): HTMLAudioElement | null => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof Audio === 'undefined') {
      return null;
    }
    if (!audioRef.current) {
      const el = new Audio();
      el.preload = 'auto';
      el.volume = 0.75;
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
      el.addEventListener('error', () => {
        setIsPlaying(false);
      });
      audioRef.current = el;
    }
    return audioRef.current;
  }, []);

  const playTrack = useCallback(
    (trackId: string, previewUrl?: string | null) => {
      if (!previewUrl || isMutedRef.current) {
        stop();
        return;
      }
      const audio = ensureAudio();
      if (!audio) return;

      if (activeTrackIdRef.current !== trackId || audio.src !== previewUrl) {
        audio.pause();
        audio.src = previewUrl;
        audio.currentTime = 0;
        activeTrackIdRef.current = trackId;
        setActiveTrackId(trackId);
        setProgress(0);
      }

      audio.muted = isMutedRef.current;
      void audio.play().catch(() => {
        // Browser autoplay policies may block playback before first user gesture
        setIsPlaying(false);
      });
    },
    [ensureAudio, stop]
  );

  const toggleTrack = useCallback(
    (trackId: string, previewUrl?: string | null) => {
      if (!previewUrl) return;
      const audio = ensureAudio();
      if (!audio) return;

      // Unmute if the user explicitly taps Play on a snippet
      if (isMutedRef.current) {
        isMutedRef.current = false;
        setIsMuted(false);
        audio.muted = false;
      }

      if (activeTrackIdRef.current === trackId && !audio.paused) {
        audio.pause();
        return;
      }

      if (activeTrackIdRef.current !== trackId || audio.src !== previewUrl) {
        audio.pause();
        audio.src = previewUrl;
        audio.currentTime = 0;
        activeTrackIdRef.current = trackId;
        setActiveTrackId(trackId);
        setProgress(0);
      }

      void audio.play().catch(() => {
        setIsPlaying(false);
      });
    },
    [ensureAudio]
  );

  const toggleMute = useCallback(() => {
    const nextMuted = !isMutedRef.current;
    isMutedRef.current = nextMuted;
    setIsMuted(nextMuted);

    const audio = audioRef.current;
    if (audio) {
      audio.muted = nextMuted;
      if (nextMuted) {
        audio.pause();
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.src = '';
        audioRef.current = null;
      }
    };
  }, []);

  return {
    activeTrackId,
    isPlaying,
    progress,
    isMuted,
    toggleMute,
    playTrack,
    toggleTrack,
    stop,
  };
}
