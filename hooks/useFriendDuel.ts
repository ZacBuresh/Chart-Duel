import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';

import {
  addFriendDuelBot,
  claimFriendDuelHost,
  createFriendDuelRoom,
  fetchFriendDuelRoom,
  finalizeFriendDuelRoom,
  isFriendDuelApiError,
  joinFriendDuelRoom,
  kickFriendDuelPlayer,
  leaveFriendDuelRoom,
  rankFriendDuelPlayers,
  returnFriendDuelToLobby,
  sendFriendDuelHeartbeat,
  sendFriendDuelProgress,
  setFriendDuelBotDifficulty,
  startFriendDuelRoom,
  startNewFriendDuelGame,
  submitFriendDuelFinish,
  subscribeToFriendDuelChannel,
  type FriendDuelBroadcastPayload,
  type FriendDuelChannelHandle,
} from '../services/friendDuel';
import { trackFeatureUsed } from '../services/monitoring';
import { calculateCardScore, CARD_DURATION_MS, INITIAL_COMBO } from '../services/scoring';
import {
  clearFriendDuelProgress,
  clearFriendDuelSession,
  getOrCreateAnonymousUserId,
  loadFriendDuelNickname,
  loadFriendDuelProgress,
  loadFriendDuelSession,
  saveFriendDuelNickname,
  saveFriendDuelProgress,
  saveFriendDuelSession,
  type DuelGuess,
  type DuelOutcome,
} from '../services/storage';
import {
  DEFAULT_BOT_DIFFICULTY,
  FRIEND_DUEL_COUNTDOWN_MS,
  FRIEND_DUEL_HOST_DISCONNECT_MS,
  isFriendDuelBot,
  MIN_FRIEND_DUEL_PLAYERS,
  type FriendDuelBotDifficulty,
  type FriendDuelCardSubmission,
  type FriendDuelPlayer,
  type FriendDuelRankedPlayer,
  type FriendDuelRoom,
  type FriendDuelRoomSnapshot,
  type Matchup,
} from '../services/types';
import { DANGER_TIME_MS, FEEDBACK_DURATION_MS, TIMER_TICK_MS } from './useDailyDuel';

export { CARD_DURATION_MS, DANGER_TIME_MS, FEEDBACK_DURATION_MS };

export type FriendDuelPhase =
  | 'initializing'
  | 'entry'
  | 'lobby'
  | 'countdown'
  | 'playing'
  | 'feedback'
  | 'results';

export interface FriendDuelFeedbackSnapshot {
  cardIndex: number;
  guess: DuelGuess;
  outcome: DuelOutcome;
  pointsAwarded: number;
  matchup: Matchup;
}

export interface UseFriendDuelOptions {
  initialCode?: string;
  autoHost?: boolean;
  defaultHostName?: string;
}

export interface UseFriendDuelReturn {
  phase: FriendDuelPhase;
  clientId: string;
  room: FriendDuelRoom | null;
  players: FriendDuelPlayer[];
  rankedPlayers: FriendDuelRankedPlayer[];
  me: FriendDuelPlayer | null;
  isHost: boolean;
  isHostDisconnected: boolean;
  canStartDuel: boolean;
  allPlayersFinished: boolean;
  finishedCount: number;
  countdownSeconds: number;
  matchups: Matchup[];
  currentMatchup: Matchup | null;
  currentCardIndex: number;
  score: number;
  comboMultiplier: number;
  results: DuelOutcome[];
  remainingMs: number;
  lastFeedback: FriendDuelFeedbackSnapshot | null;
  isBusy: boolean;
  isSubmittingFinish: boolean;
  errorMessage: string | null;
  errorCode: string | null;
  kickedNotice: boolean;
  savedNickname: string;
  previewRoom: FriendDuelRoomSnapshot | null;
  createParty: (displayName: string) => Promise<string | null>;
  joinParty: (code: string, displayName: string) => Promise<boolean>;
  updateNickname: (displayName: string) => Promise<boolean>;
  startDuel: () => Promise<boolean>;
  startNewGame: () => Promise<boolean>;
  returnToLobby: () => Promise<boolean>;
  claimHost: () => Promise<boolean>;
  submitGuess: (guess: DuelGuess) => void;
  kickPlayer: (playerId: string) => Promise<void>;
  finalizeNow: () => Promise<void>;
  leaveParty: () => Promise<void>;
  clearError: () => void;
  addBot: (difficulty?: FriendDuelBotDifficulty) => Promise<boolean>;
  setBotDifficulty: (playerId: string, difficulty: FriendDuelBotDifficulty) => Promise<boolean>;
  devFastForward: () => void;
}

const BOT_DIFFICULTY_PROFILES: Record<
  FriendDuelBotDifficulty,
  {
    targetCorrect: number;
    variance: number;
    minRemainingMs: number;
    maxRemainingMs: number;
    baseStepMs: number;
  }
> = {
  easy: {
    targetCorrect: 13,
    variance: 2,
    minRemainingMs: 2200,
    maxRemainingMs: 5600,
    baseStepMs: 1200,
  },
  medium: {
    targetCorrect: 17,
    variance: 2,
    minRemainingMs: 4200,
    maxRemainingMs: 7600,
    baseStepMs: 950,
  },
  hard: {
    targetCorrect: 21,
    variance: 1,
    minRemainingMs: 5500,
    maxRemainingMs: 8500,
    baseStepMs: 750,
  },
};

function pickBotCorrectIndices(
  totalMatchups: number,
  targetCorrect: number,
  variance: number
): Set<number> {
  let offset = 0;
  if (variance === 1) {
    // 25% -> -1, 50% -> 0, 25% -> +1 (exact average = targetCorrect, e.g. 21 for Hard)
    const roll = Math.random();
    offset = roll < 0.25 ? -1 : roll >= 0.75 ? 1 : 0;
  } else if (variance > 1) {
    offset = Math.floor(Math.random() * (variance * 2 + 1)) - variance;
  }

  const count = Math.max(0, Math.min(totalMatchups, targetCorrect + offset));
  const indices = Array.from({ length: totalMatchups }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return new Set(indices.slice(0, count));
}

function getOrGenerateClientId(): string {
  const persisted = getOrCreateAnonymousUserId();
  if (persisted) return persisted;
  return `fd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function useFriendDuel({
  initialCode,
  autoHost = false,
  defaultHostName = 'Host',
}: UseFriendDuelOptions): UseFriendDuelReturn {
  const [clientId] = useState<string>(() => getOrGenerateClientId());
  const [savedNickname, setSavedNickname] = useState<string>(() => loadFriendDuelNickname());

  const [phase, setPhase] = useState<FriendDuelPhase>('initializing');
  const [room, setRoom] = useState<FriendDuelRoom | null>(null);
  const [players, setPlayers] = useState<FriendDuelPlayer[]>([]);
  const [previewRoom, setPreviewRoom] = useState<FriendDuelRoomSnapshot | null>(null);
  const [hostSecret, setHostSecret] = useState<string | null>(null);

  const [countdownSeconds, setCountdownSeconds] = useState<number>(3);
  const [currentCardIndex, setCurrentCardIndex] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [comboMultiplier, setComboMultiplier] = useState<number>(INITIAL_COMBO);
  const [results, setResults] = useState<DuelOutcome[]>([]);
  const [remainingMs, setRemainingMs] = useState<number>(CARD_DURATION_MS);
  const [lastFeedback, setLastFeedback] = useState<FriendDuelFeedbackSnapshot | null>(null);

  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [isSubmittingFinish, setIsSubmittingFinish] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [kickedNotice, setKickedNotice] = useState<boolean>(false);
  const [clockTickMs, setClockTickMs] = useState<number>(() => Date.now());

  const phaseRef = useRef<FriendDuelPhase>(phase);
  const roomRef = useRef<FriendDuelRoom | null>(room);
  const hostSecretRef = useRef<string | null>(hostSecret);
  const currentCardIndexRef = useRef<number>(currentCardIndex);
  const scoreRef = useRef<number>(score);
  const comboRef = useRef<number>(comboMultiplier);
  const resultsRef = useRef<DuelOutcome[]>(results);
  const remainingMsRef = useRef<number>(remainingMs);
  const cardDeadlineMsRef = useRef<number | null>(null);
  const submissionsRef = useRef<FriendDuelCardSubmission[]>([]);
  const activeRoundNumberRef = useRef<number>(0);
  const submittingRef = useRef<boolean>(false);
  const submittingFinishRef = useRef<boolean>(false);
  const submitFinishRef = useRef<
    ((code: string, roundNumber: number, submissions: FriendDuelCardSubmission[]) => Promise<void>) | null
  >(null);
  const feedbackTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const channelRef = useRef<FriendDuelChannelHandle | null>(null);
  const pendingBroadcastsRef = useRef<Omit<FriendDuelBroadcastPayload, 'sentAt'>[]>([]);
  const didBootstrapRef = useRef<boolean>(false);
  const simulatedBotRoundRef = useRef<string | null>(null);
  const botTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearBotTimers = useCallback(() => {
    for (const timer of botTimersRef.current) {
      clearTimeout(timer);
    }
    botTimersRef.current = [];
  }, []);

  useEffect(() => {
    phaseRef.current = phase;
    roomRef.current = room;
    hostSecretRef.current = hostSecret;
    currentCardIndexRef.current = currentCardIndex;
    scoreRef.current = score;
    comboRef.current = comboMultiplier;
    resultsRef.current = results;
    remainingMsRef.current = remainingMs;
  }, [comboMultiplier, currentCardIndex, hostSecret, phase, remainingMs, results, room, score]);

  const clearTimers = useCallback(() => {
    if (feedbackTimeoutRef.current !== null) {
      clearTimeout(feedbackTimeoutRef.current);
      feedbackTimeoutRef.current = null;
    }
    if (countdownIntervalRef.current !== null) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
      clearBotTimers();
    };
  }, [clearBotTimers, clearTimers]);

  const beginCountdownAndPlay = useCallback(
    (nextRoom: FriendDuelRoom) => {
      clearTimers();
      submittingRef.current = false;
      activeRoundNumberRef.current = nextRoom.round_number;

      const totalMatchups = nextRoom.matchups?.length ?? 0;
      const saved = loadFriendDuelProgress(nextRoom.code, nextRoom.round_number);
      const hasSavedProgress =
        saved !== null &&
        totalMatchups > 0 &&
        (saved.submissions.length > 0 ||
          saved.currentCardIndex > 0 ||
          saved.cardDeadlineMs !== null);

      if (hasSavedProgress && saved) {
        submissionsRef.current = saved.submissions;
        setScore(saved.score);
        scoreRef.current = saved.score;
        setComboMultiplier(saved.comboMultiplier);
        comboRef.current = saved.comboMultiplier;
        setResults(saved.results);
        resultsRef.current = saved.results;
        setLastFeedback(null);

        if (saved.submissions.length >= totalMatchups) {
          cardDeadlineMsRef.current = null;
          remainingMsRef.current = 0;
          setRemainingMs(0);
          setPhase('results');
          void submitFinishRef.current?.(nextRoom.code, nextRoom.round_number, saved.submissions);
          return;
        }

        const restoredIndex = Math.min(saved.submissions.length, totalMatchups - 1);
        const restoredDeadline = saved.cardDeadlineMs ?? Date.now() + CARD_DURATION_MS;
        const restoredRemaining = Math.max(
          0,
          Math.min(CARD_DURATION_MS, restoredDeadline - Date.now())
        );

        setCurrentCardIndex(restoredIndex);
        currentCardIndexRef.current = restoredIndex;
        cardDeadlineMsRef.current = restoredDeadline;
        remainingMsRef.current = restoredRemaining;
        setRemainingMs(restoredRemaining);
        setIsSubmittingFinish(false);
        setPhase('playing');
        return;
      }

      clearFriendDuelProgress();
      submissionsRef.current = [];
      cardDeadlineMsRef.current = null;

      setCurrentCardIndex(0);
      setScore(0);
      setComboMultiplier(INITIAL_COMBO);
      setResults([]);
      setRemainingMs(CARD_DURATION_MS);
      setLastFeedback(null);
      setIsSubmittingFinish(false);
      setPhase('countdown');

      const startedAtMs = nextRoom.started_at ? Date.parse(nextRoom.started_at) : Date.now();
      const targetPlayAtMs = Number.isFinite(startedAtMs)
        ? Math.max(
            Date.now() + 900,
            Math.min(Date.now() + FRIEND_DUEL_COUNTDOWN_MS, startedAtMs + FRIEND_DUEL_COUNTDOWN_MS)
          )
        : Date.now() + FRIEND_DUEL_COUNTDOWN_MS;

      const tickCountdown = () => {
        const msLeft = targetPlayAtMs - Date.now();
        if (msLeft <= 0) {
          if (countdownIntervalRef.current !== null) {
            clearInterval(countdownIntervalRef.current);
            countdownIntervalRef.current = null;
          }
          const firstDeadline = Date.now() + CARD_DURATION_MS;
          cardDeadlineMsRef.current = firstDeadline;
          remainingMsRef.current = CARD_DURATION_MS;
          saveFriendDuelProgress({
            code: nextRoom.code,
            roundNumber: nextRoom.round_number,
            currentCardIndex: 0,
            score: 0,
            comboMultiplier: INITIAL_COMBO,
            results: [],
            submissions: [],
            cardDeadlineMs: firstDeadline,
            updatedAt: new Date().toISOString(),
          });
          setCountdownSeconds(0);
          setRemainingMs(CARD_DURATION_MS);
          setPhase('playing');
          return;
        }
        setCountdownSeconds(Math.max(1, Math.ceil(msLeft / 1000)));
      };

      tickCountdown();
      countdownIntervalRef.current = setInterval(tickCountdown, 100);
    },
    [clearTimers]
  );

  const applyRoomSnapshot = useCallback(
    (snapshot: FriendDuelRoomSnapshot, opts?: { forcePlayReset?: boolean }) => {
      const nextRoom = snapshot.room;
      const nextPlayers = snapshot.players;
      const mySeat = nextPlayers.find((p) => p.client_id === clientId) ?? null;

      // Detect if the host removed this player from the lobby
      if (!mySeat && roomRef.current && roomRef.current.code === nextRoom.code) {
        clearTimers();
        clearBotTimers();
        clearFriendDuelSession();
        clearFriendDuelProgress();
        cardDeadlineMsRef.current = null;
        setRoom(null);
        setPlayers([]);
        setHostSecret(null);
        setKickedNotice(true);
        setPhase('entry');
        return;
      }

      // Preserve already-loaded matchups when applying a lightweight (?lite=1) poll response
      const prevRoom = roomRef.current;
      const sameRoomAndRound =
        prevRoom?.code === nextRoom.code && prevRoom?.round_number === nextRoom.round_number;
      const mergedRoom: FriendDuelRoom =
        nextRoom.matchups === null && sameRoomAndRound && prevRoom?.matchups
          ? { ...nextRoom, matchups: prevRoom.matchups }
          : nextRoom;

      setRoom(mergedRoom);
      setPlayers((prevPlayers) => {
        if (!sameRoomAndRound) return nextPlayers;
        const prevById = new Map(prevPlayers.map((p) => [p.id, p]));
        return nextPlayers.map((nextPlayer) => {
          const prevPlayer = prevById.get(nextPlayer.id);
          if (
            prevPlayer &&
            prevPlayer.status === 'playing' &&
            nextPlayer.status === 'playing' &&
            prevPlayer.current_card_index > nextPlayer.current_card_index
          ) {
            return {
              ...nextPlayer,
              current_card_index: prevPlayer.current_card_index,
              score: Math.max(prevPlayer.score, nextPlayer.score),
              correct_count: Math.max(prevPlayer.correct_count, nextPlayer.correct_count),
            };
          }
          return nextPlayer;
        });
      });

      if (!mySeat) {
        return;
      }

      if (mergedRoom.status === 'waiting') {
        clearTimers();
        clearBotTimers();
        clearFriendDuelProgress();
        cardDeadlineMsRef.current = null;
        simulatedBotRoundRef.current = null;
        setPhase('lobby');
        return;
      }

      if (mergedRoom.status === 'finished' || mySeat.status === 'finished') {
        clearFriendDuelProgress();
        cardDeadlineMsRef.current = null;
        if (phaseRef.current !== 'results') {
          clearTimers();
          setPhase('results');
        }
        return;
      }

      if (
        mergedRoom.status === 'playing' &&
        Array.isArray(mergedRoom.matchups) &&
        mergedRoom.matchups.length > 0
      ) {
        const isNewRound =
          opts?.forcePlayReset ||
          activeRoundNumberRef.current !== mergedRoom.round_number ||
          phaseRef.current === 'lobby' ||
          phaseRef.current === 'entry' ||
          phaseRef.current === 'initializing' ||
          (phaseRef.current === 'results' && !submittingFinishRef.current);

        if (isNewRound) {
          beginCountdownAndPlay(mergedRoom);
        }
      }
    },
    [beginCountdownAndPlay, clearBotTimers, clearTimers, clientId]
  );

  const refreshRoomSnapshot = useCallback(
    async (code: string, options?: { lite?: boolean }) => {
      try {
        const useLite = Boolean(options?.lite);
        const snapshot = await fetchFriendDuelRoom(code, { lite: useLite, clientId });

        // If a lite poll discovered a newly started game whose deck we haven't downloaded yet,
        // do one full fetch to pull the locked 25-matchup deck.
        const needsFullDeck =
          useLite &&
          snapshot.room.status === 'playing' &&
          (!roomRef.current?.matchups ||
            roomRef.current.round_number !== snapshot.room.round_number);

        if (needsFullDeck) {
          const fullSnapshot = await fetchFriendDuelRoom(code, { lite: false, clientId });
          applyRoomSnapshot(fullSnapshot);
          return;
        }

        applyRoomSnapshot(snapshot);
      } catch (err) {
        if (isFriendDuelApiError(err) && (err.status === 404 || err.status === 410)) {
          clearTimers();
          clearBotTimers();
          clearFriendDuelSession();
          clearFriendDuelProgress();
          cardDeadlineMsRef.current = null;
          setRoom(null);
          setPlayers([]);
          setHostSecret(null);
          setErrorMessage(err.error);
          setErrorCode(err.errorCode ?? null);
          setPhase('entry');
        }
      }
    },
    [applyRoomSnapshot, clearBotTimers, clearTimers, clientId]
  );

  const emitBroadcast = useCallback((payload: Omit<FriendDuelBroadcastPayload, 'sentAt'>) => {
    if (channelRef.current) {
      channelRef.current.broadcast(payload);
    } else {
      pendingBroadcastsRef.current.push(payload);
    }
  }, []);

  // Subscribe to Supabase Realtime Broadcast while connected to a room
  const activeRoomCode = room?.code ?? null;
  useEffect(() => {
    if (!activeRoomCode) {
      if (channelRef.current) {
        channelRef.current.unsubscribe();
        channelRef.current = null;
      }
      pendingBroadcastsRef.current = [];
      return;
    }

    const handle = subscribeToFriendDuelChannel(
      activeRoomCode,
      (event: FriendDuelBroadcastPayload) => {
        if (event.type === 'player_progress' && event.clientId) {
          setPlayers((prev) =>
            prev.map((p) =>
              p.client_id === event.clientId && p.status === 'playing'
                ? {
                    ...p,
                    current_card_index:
                      typeof event.currentCardIndex === 'number'
                        ? event.currentCardIndex
                        : p.current_card_index,
                    score: typeof event.score === 'number' ? event.score : p.score,
                    correct_count:
                      typeof event.correctCount === 'number' ? event.correctCount : p.correct_count,
                  }
                : p
            )
          );
          return;
        }

        if (
          event.type === 'lobby_updated' ||
          event.type === 'player_finished' ||
          event.type === 'duel_finalized' ||
          event.type === 'player_kicked'
        ) {
          void refreshRoomSnapshot(activeRoomCode, { lite: true });
        } else if (event.type === 'duel_started') {
          void refreshRoomSnapshot(activeRoomCode, { lite: false });
        }
      },
      () => {
        while (pendingBroadcastsRef.current.length > 0) {
          const queued = pendingBroadcastsRef.current.shift();
          if (queued) {
            handle?.broadcast(queued);
          }
        }
      }
    );

    channelRef.current = handle;
    return () => {
      handle?.unsubscribe();
      if (channelRef.current === handle) {
        channelRef.current = null;
      }
    };
  }, [activeRoomCode, refreshRoomSnapshot]);

  // Lightweight fallback polling (?lite=1) during lobby & results so mobile tab switches stay synced
  useEffect(() => {
    if (!activeRoomCode) return;
    if (phase !== 'lobby' && phase !== 'results') return;

    const intervalMs =
      phase === 'results' ? (room?.status === 'finished' ? 5000 : 2500) : 4000;
    const intervalId = setInterval(() => {
      if (Platform.OS === 'web' && typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      void refreshRoomSnapshot(activeRoomCode, { lite: true });
    }, intervalMs);

    return () => clearInterval(intervalId);
  }, [activeRoomCode, phase, refreshRoomSnapshot, room?.status]);

  const createParty = useCallback(
    async (rawName: string): Promise<string | null> => {
      const cleanName = rawName.trim().slice(0, 20) || defaultHostName;
      setIsBusy(true);
      setErrorMessage(null);
      setErrorCode(null);
      setKickedNotice(false);

      try {
        const res = await createFriendDuelRoom({
          clientId,
          displayName: cleanName,
        });

        saveFriendDuelNickname(cleanName);
        setSavedNickname(cleanName);
        setHostSecret(res.hostSecret);
        saveFriendDuelSession({
          code: res.room.code,
          hostSecret: res.hostSecret,
          updatedAt: new Date().toISOString(),
        });

        trackFeatureUsed('friend_duel_host', { room_code: res.room.code });
        applyRoomSnapshot({ room: res.room, players: res.players });
        return res.room.code;
      } catch (err) {
        const message = isFriendDuelApiError(err)
          ? err.error
          : 'Could not create party lobby. Please try again.';
        setErrorMessage(message);
        setErrorCode(isFriendDuelApiError(err) ? (err.errorCode ?? null) : null);
        setPhase('entry');
        return null;
      } finally {
        setIsBusy(false);
      }
    },
    [applyRoomSnapshot, clientId, defaultHostName]
  );

  const joinParty = useCallback(
    async (rawCode: string, rawName: string): Promise<boolean> => {
      const cleanCode = rawCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
      const cleanName = rawName.trim().slice(0, 20);
      if (!cleanName) {
        setErrorMessage('Please enter a nickname to join.');
        setErrorCode('invalid_name');
        return false;
      }

      setIsBusy(true);
      setErrorMessage(null);
      setErrorCode(null);
      setKickedNotice(false);

      try {
        const res = await joinFriendDuelRoom({
          code: cleanCode,
          clientId,
          displayName: cleanName,
        });

        saveFriendDuelNickname(cleanName);
        setSavedNickname(cleanName);

        const existingSession = loadFriendDuelSession(res.room.code);
        const retainedSecret = res.player?.is_host ? (existingSession?.hostSecret ?? hostSecretRef.current) : null;
        setHostSecret(retainedSecret);
        saveFriendDuelSession({
          code: res.room.code,
          hostSecret: retainedSecret,
          updatedAt: new Date().toISOString(),
        });

        setPreviewRoom(null);
        applyRoomSnapshot({ room: res.room, players: res.players });
        emitBroadcast({ type: 'lobby_updated', clientId });
        trackFeatureUsed('friend_duel_join', {
          room_code: res.room.code,
          player_count: res.players.length,
        });
        return true;
      } catch (err) {
        const message = isFriendDuelApiError(err)
          ? err.error
          : 'Could not join that party room.';
        setErrorMessage(message);
        setErrorCode(isFriendDuelApiError(err) ? (err.errorCode ?? null) : null);
        return false;
      } finally {
        setIsBusy(false);
      }
    },
    [applyRoomSnapshot, clientId, emitBroadcast]
  );

  const updateNickname = useCallback(
    async (rawName: string): Promise<boolean> => {
      const currentCode = roomRef.current?.code;
      const cleanName = rawName.trim().slice(0, 20);
      if (!currentCode || !cleanName) return false;
      try {
        const res = await joinFriendDuelRoom({
          code: currentCode,
          clientId,
          displayName: cleanName,
        });
        saveFriendDuelNickname(cleanName);
        setSavedNickname(cleanName);
        applyRoomSnapshot({ room: res.room, players: res.players });
        channelRef.current?.broadcast({ type: 'lobby_updated', clientId });
        return true;
      } catch {
        return false;
      }
    },
    [applyRoomSnapshot, clientId]
  );

  // Bootstrap initial route state (?code=XXXXXX or ?mode=host)
  useEffect(() => {
    if (didBootstrapRef.current) return;
    didBootstrapRef.current = true;

    async function bootstrap() {
      const normalizedCode = initialCode
        ? initialCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
        : '';

      if (normalizedCode.length === 6) {
        try {
          const snapshot = await fetchFriendDuelRoom(normalizedCode, { clientId });
          const existingSeat = snapshot.players.find((p) => p.client_id === clientId);
          if (existingSeat) {
            const storedSession = loadFriendDuelSession(normalizedCode);
            if (existingSeat.is_host && storedSession?.hostSecret) {
              setHostSecret(storedSession.hostSecret);
            }
            applyRoomSnapshot(snapshot);
          } else {
            setPreviewRoom(snapshot);
            setPhase('entry');
          }
        } catch (err) {
          setErrorMessage(
            isFriendDuelApiError(err) ? err.error : 'Could not load that party room.'
          );
          setErrorCode(isFriendDuelApiError(err) ? (err.errorCode ?? null) : null);
          setPhase('entry');
        }
        return;
      }

      if (autoHost) {
        const existingName = loadFriendDuelNickname() || defaultHostName;
        await createParty(existingName);
        return;
      }

      setPhase('entry');
    }

    void bootstrap();
  }, [applyRoomSnapshot, autoHost, clientId, createParty, defaultHostName, initialCode]);

  const startDuel = useCallback(async (): Promise<boolean> => {
    const currentCode = roomRef.current?.code;
    if (!currentCode) return false;

    setIsBusy(true);
    setErrorMessage(null);
    setErrorCode(null);

    try {
      const snapshot = await startFriendDuelRoom({
        code: currentCode,
        hostSecret: hostSecretRef.current,
        clientId,
      });
      channelRef.current?.broadcast({
        type: 'duel_started',
        roundNumber: snapshot.room.round_number,
      });
      trackFeatureUsed('friend_duel_start', {
        room_code: currentCode,
        player_count: snapshot.players.length,
        round_number: snapshot.room.round_number,
      });
      applyRoomSnapshot(snapshot, { forcePlayReset: true });
      return true;
    } catch (err) {
      const message = isFriendDuelApiError(err)
        ? err.error
        : 'Could not start Friend Duel right now.';
      setErrorMessage(message);
      setErrorCode(isFriendDuelApiError(err) ? (err.errorCode ?? null) : null);
      return false;
    } finally {
      setIsBusy(false);
    }
  }, [applyRoomSnapshot, clientId]);

  const startNewGame = useCallback(async (): Promise<boolean> => {
    const currentCode = roomRef.current?.code;
    if (!currentCode) return false;

    setIsBusy(true);
    setErrorMessage(null);
    setErrorCode(null);

    try {
      const snapshot = await startNewFriendDuelGame({
        code: currentCode,
        hostSecret: hostSecretRef.current,
        clientId,
      });
      channelRef.current?.broadcast({
        type: 'duel_started',
        roundNumber: snapshot.room.round_number,
      });
      trackFeatureUsed('friend_duel_new_game', {
        room_code: currentCode,
        player_count: snapshot.players.length,
        round_number: snapshot.room.round_number,
      });
      applyRoomSnapshot(snapshot, { forcePlayReset: true });
      return true;
    } catch (err) {
      const message = isFriendDuelApiError(err)
        ? err.error
        : 'Could not start a new game right now.';
      setErrorMessage(message);
      setErrorCode(isFriendDuelApiError(err) ? (err.errorCode ?? null) : null);
      return false;
    } finally {
      setIsBusy(false);
    }
  }, [applyRoomSnapshot, clientId]);

  const returnToLobby = useCallback(async (): Promise<boolean> => {
    const currentCode = roomRef.current?.code;
    if (!currentCode) return false;

    setIsBusy(true);
    setErrorMessage(null);
    setErrorCode(null);

    try {
      clearTimers();
      clearBotTimers();
      clearFriendDuelProgress();
      cardDeadlineMsRef.current = null;
      simulatedBotRoundRef.current = null;

      const snapshot = await returnFriendDuelToLobby({
        code: currentCode,
        hostSecret: hostSecretRef.current,
        clientId,
      });
      applyRoomSnapshot(snapshot);
      channelRef.current?.broadcast({ type: 'lobby_updated', clientId });
      return true;
    } catch (err) {
      const message = isFriendDuelApiError(err)
        ? err.error
        : 'Could not return to the party lobby right now.';
      setErrorMessage(message);
      setErrorCode(isFriendDuelApiError(err) ? (err.errorCode ?? null) : null);
      return false;
    } finally {
      setIsBusy(false);
    }
  }, [applyRoomSnapshot, clearBotTimers, clearTimers, clientId]);

  const claimHost = useCallback(async (): Promise<boolean> => {
    const currentCode = roomRef.current?.code;
    if (!currentCode) return false;

    setIsBusy(true);
    setErrorMessage(null);
    setErrorCode(null);

    try {
      const snapshot = await claimFriendDuelHost({
        code: currentCode,
        clientId,
      });
      applyRoomSnapshot(snapshot);
      channelRef.current?.broadcast({ type: 'lobby_updated', clientId });
      return true;
    } catch (err) {
      const message = isFriendDuelApiError(err)
        ? err.error
        : 'Could not claim host right now.';
      setErrorMessage(message);
      setErrorCode(isFriendDuelApiError(err) ? (err.errorCode ?? null) : null);
      return false;
    } finally {
      setIsBusy(false);
    }
  }, [applyRoomSnapshot, clientId]);

  const submitFinishToServer = useCallback(
    async (
      code: string,
      roundNumber: number,
      submissions: FriendDuelCardSubmission[]
    ) => {
      if (submittingFinishRef.current) return;
      submittingFinishRef.current = true;
      setIsSubmittingFinish(true);
      try {
        const res = await submitFriendDuelFinish({
          code,
          clientId,
          roundNumber,
          submissions,
        });
        clearFriendDuelProgress();
        cardDeadlineMsRef.current = null;
        applyRoomSnapshot({ room: res.room, players: res.players });
        channelRef.current?.broadcast({
          type: res.allFinished ? 'duel_finalized' : 'player_finished',
          roundNumber,
          clientId,
        });
        trackFeatureUsed('friend_duel_complete', {
          room_code: code,
          round_number: roundNumber,
          score: res.player?.score ?? scoreRef.current,
          player_count: res.players.length,
        });
      } catch {
        // Keep local results view and retry sync on next poll
      } finally {
        submittingFinishRef.current = false;
        setIsSubmittingFinish(false);
      }
    },
    [applyRoomSnapshot, clientId]
  );

  useEffect(() => {
    submitFinishRef.current = submitFinishToServer;
  }, [submitFinishToServer]);

  const submitGuess = useCallback(
    (guess: DuelGuess) => {
      if (phaseRef.current !== 'playing' || submittingRef.current) return;

      const activeRoom = roomRef.current;
      const matchups = activeRoom?.matchups ?? [];
      const cardIdx = currentCardIndexRef.current;
      const currentMatchup = matchups[cardIdx];
      if (!activeRoom || !currentMatchup) return;

      submittingRef.current = true;

      const wallRemaining =
        guess === 'TIMEOUT'
          ? 0
          : cardDeadlineMsRef.current !== null
            ? cardDeadlineMsRef.current - Date.now()
            : remainingMsRef.current;
      const clampedRemaining = Math.max(0, Math.min(CARD_DURATION_MS, wallRemaining));
      cardDeadlineMsRef.current = null;
      const isCorrect = guess !== 'TIMEOUT' && guess === currentMatchup.correct_direction;

      const { pointsAwarded, nextScore, nextCombo } = calculateCardScore({
        isCorrect,
        remainingMs: clampedRemaining,
        comboMultiplier: comboRef.current,
        currentScore: scoreRef.current,
        totalCards: matchups.length,
      });

      const outcome: DuelOutcome = isCorrect
        ? 'correct'
        : guess === 'TIMEOUT'
          ? 'timeout'
          : 'wrong';

      const nextResults = [...resultsRef.current, outcome];
      const nextCorrectCount = nextResults.filter((r) => r === 'correct').length;

      submissionsRef.current = [
        ...submissionsRef.current,
        {
          cardIndex: cardIdx,
          guess,
          remainingMs: Math.round(clampedRemaining),
        },
      ];

      setScore(nextScore);
      setComboMultiplier(nextCombo);
      setResults(nextResults);
      setLastFeedback({
        cardIndex: cardIdx,
        guess,
        outcome,
        pointsAwarded,
        matchup: currentMatchup,
      });
      setPhase('feedback');

      const nextIndex = cardIdx + 1;
      const isCompleted = nextIndex >= matchups.length;

      // Persist immediately so an accidental page reload or mobile tab eviction restores progress
      saveFriendDuelProgress({
        code: activeRoom.code,
        roundNumber: activeRoom.round_number,
        currentCardIndex: nextIndex,
        score: nextScore,
        comboMultiplier: nextCombo,
        results: nextResults,
        submissions: submissionsRef.current,
        cardDeadlineMs: null,
        updatedAt: new Date().toISOString(),
      });

      // Instant live UI sync via Realtime Broadcast (0 DB writes / 0 Vercel calls),
      // plus throttled DB persistence every 4th matchup for fallback poll durability.
      channelRef.current?.broadcast({
        type: 'player_progress',
        clientId,
        currentCardIndex: nextIndex,
        score: nextScore,
        correctCount: nextCorrectCount,
      });

      if (!isCompleted && nextIndex % 4 === 0) {
        void sendFriendDuelProgress({
          code: activeRoom.code,
          clientId,
          currentCardIndex: nextIndex,
          score: nextScore,
          correctCount: nextCorrectCount,
        });
      }

      if (feedbackTimeoutRef.current !== null) {
        clearTimeout(feedbackTimeoutRef.current);
      }

      feedbackTimeoutRef.current = setTimeout(() => {
        feedbackTimeoutRef.current = null;
        submittingRef.current = false;
        setLastFeedback(null);

        if (isCompleted) {
          cardDeadlineMsRef.current = null;
          setRemainingMs(0);
          setPhase('results');
          void submitFinishToServer(
            activeRoom.code,
            activeRoom.round_number,
            submissionsRef.current
          );
        } else {
          const nextDeadline = Date.now() + CARD_DURATION_MS;
          cardDeadlineMsRef.current = nextDeadline;
          remainingMsRef.current = CARD_DURATION_MS;
          saveFriendDuelProgress({
            code: activeRoom.code,
            roundNumber: activeRoom.round_number,
            currentCardIndex: nextIndex,
            score: nextScore,
            comboMultiplier: nextCombo,
            results: nextResults,
            submissions: submissionsRef.current,
            cardDeadlineMs: nextDeadline,
            updatedAt: new Date().toISOString(),
          });
          setCurrentCardIndex(nextIndex);
          setRemainingMs(CARD_DURATION_MS);
          setPhase('playing');
        }
      }, FEEDBACK_DURATION_MS);
    },
    [clientId, submitFinishToServer]
  );

  // Wall-clock 50ms countdown timer while playing a card (resistant to background tab throttling)
  useEffect(() => {
    if (phase !== 'playing') return;

    if (cardDeadlineMsRef.current === null) {
      cardDeadlineMsRef.current = Date.now() + remainingMsRef.current;
    }

    let firedTimeout = false;
    const syncRemaining = () => {
      if (firedTimeout) return;
      const deadline = cardDeadlineMsRef.current ?? Date.now();
      const next = Math.max(0, Math.min(CARD_DURATION_MS, deadline - Date.now()));
      remainingMsRef.current = next;
      setRemainingMs(next);
      if (next <= 0) {
        firedTimeout = true;
        clearInterval(intervalId);
        submitGuess('TIMEOUT');
      }
    };

    const intervalId = setInterval(syncRemaining, TIMER_TICK_MS);
    syncRemaining();

    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        syncRemaining();
      }
    };

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      clearInterval(intervalId);
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [phase, currentCardIndex, submitGuess]);

  const kickPlayer = useCallback(
    async (targetPlayerId: string) => {
      const currentCode = roomRef.current?.code;
      if (!currentCode) return;
      try {
        const snapshot = await kickFriendDuelPlayer({
          code: currentCode,
          hostSecret: hostSecretRef.current,
          clientId,
          targetPlayerId,
        });
        applyRoomSnapshot(snapshot);
        channelRef.current?.broadcast({
          type: 'player_kicked',
          targetPlayerId,
        });
      } catch (err) {
        if (isFriendDuelApiError(err)) {
          setErrorMessage(err.error);
        }
      }
    },
    [applyRoomSnapshot, clientId]
  );

  const finalizeNow = useCallback(async () => {
    const currentCode = roomRef.current?.code;
    if (!currentCode) return;
    setIsBusy(true);
    try {
      const snapshot = await finalizeFriendDuelRoom({
        code: currentCode,
        hostSecret: hostSecretRef.current,
        clientId,
      });
      applyRoomSnapshot(snapshot);
      channelRef.current?.broadcast({ type: 'duel_finalized' });
    } catch (err) {
      if (isFriendDuelApiError(err)) {
        setErrorMessage(err.error);
      }
    } finally {
      setIsBusy(false);
    }
  }, [applyRoomSnapshot, clientId]);

  const leaveParty = useCallback(async () => {
    const currentCode = roomRef.current?.code;
    clearTimers();
    clearBotTimers();
    cardDeadlineMsRef.current = null;
    simulatedBotRoundRef.current = null;
    clearFriendDuelSession();
    clearFriendDuelProgress();

    if (currentCode) {
      await leaveFriendDuelRoom({ code: currentCode, clientId });
      channelRef.current?.broadcast({ type: 'lobby_updated', clientId });
    }

    setRoom(null);
    setPlayers([]);
    setHostSecret(null);
    setPreviewRoom(null);
    setErrorMessage(null);
    setErrorCode(null);
    setPhase('entry');
  }, [clearBotTimers, clearTimers, clientId]);

  const clearError = useCallback(() => {
    setErrorMessage(null);
    setErrorCode(null);
  }, []);

  // Host action: add an AI bot player (up to 7 bots per party, capped by max_players)
  const addBot = useCallback(
    async (difficulty: FriendDuelBotDifficulty = DEFAULT_BOT_DIFFICULTY): Promise<boolean> => {
      const currentRoom = roomRef.current;
      if (!currentRoom || currentRoom.status !== 'waiting') return false;

      setIsBusy(true);
      setErrorMessage(null);
      setErrorCode(null);
      try {
        const snapshot = await addFriendDuelBot({
          code: currentRoom.code,
          hostSecret: hostSecretRef.current,
          clientId,
          difficulty,
        });
        applyRoomSnapshot(snapshot);
        channelRef.current?.broadcast({ type: 'lobby_updated', clientId });
        return true;
      } catch (err) {
        if (isFriendDuelApiError(err)) {
          setErrorMessage(err.error);
          setErrorCode(err.errorCode ?? null);
        }
        return false;
      } finally {
        setIsBusy(false);
      }
    },
    [applyRoomSnapshot, clientId]
  );

  // Host action: adjust a bot's difficulty (easy / medium / hard)
  const setBotDifficulty = useCallback(
    async (targetPlayerId: string, difficulty: FriendDuelBotDifficulty): Promise<boolean> => {
      const currentRoom = roomRef.current;
      if (!currentRoom || currentRoom.status !== 'waiting') return false;

      setErrorMessage(null);
      setErrorCode(null);
      try {
        const snapshot = await setFriendDuelBotDifficulty({
          code: currentRoom.code,
          hostSecret: hostSecretRef.current,
          clientId,
          targetPlayerId,
          difficulty,
        });
        applyRoomSnapshot(snapshot);
        channelRef.current?.broadcast({ type: 'lobby_updated', clientId });
        return true;
      } catch (err) {
        if (isFriendDuelApiError(err)) {
          setErrorMessage(err.error);
          setErrorCode(err.errorCode ?? null);
        }
        return false;
      }
    },
    [applyRoomSnapshot, clientId]
  );

  // __DEV__ helper: fast-forward remaining matchups and jump straight to Results
  const devFastForward = useCallback(() => {
    if (!__DEV__) return;
    const activeRoom = roomRef.current;
    const activeMatchups = activeRoom?.matchups ?? [];
    if (!activeRoom || activeMatchups.length === 0) return;
    if (phaseRef.current !== 'playing' && phaseRef.current !== 'feedback') return;

    clearTimers();
    submittingRef.current = false;

    const completedSubs: FriendDuelCardSubmission[] = [...submissionsRef.current];
    const answeredIndices = new Set(completedSubs.map((s) => s.cardIndex));

    for (let i = 0; i < activeMatchups.length; i += 1) {
      if (answeredIndices.has(i)) continue;
      const m = activeMatchups[i];
      const pickCorrect = Math.random() < 0.72;
      const guess: DuelGuess = pickCorrect
        ? m.correct_direction
        : m.correct_direction === 'UP'
          ? 'DOWN'
          : 'UP';
      completedSubs.push({
        cardIndex: i,
        guess,
        remainingMs: Math.round(4500 + Math.random() * 4500),
      });
    }

    submissionsRef.current = completedSubs;
    setLastFeedback(null);
    setRemainingMs(0);
    setPhase('results');
    void submitFinishToServer(activeRoom.code, activeRoom.round_number, completedSubs);
  }, [clearTimers, submitFinishToServer]);

  const me = useMemo(
    () => players.find((p) => p.client_id === clientId) ?? null,
    [clientId, players]
  );

  const isHost = Boolean(me?.is_host);
  const canStartDuel = isHost && players.length >= MIN_FRIEND_DUEL_PLAYERS;

  // Keep host_last_seen_at fresh during active gameplay (lobby & results refresh via polls)
  useEffect(() => {
    if (!activeRoomCode || !isHost) return;
    if (phase !== 'countdown' && phase !== 'playing' && phase !== 'feedback') return;

    const intervalId = setInterval(() => {
      void sendFriendDuelHeartbeat({
        code: activeRoomCode,
        clientId,
        hostSecret: hostSecretRef.current,
      });
    }, 12_000);

    return () => clearInterval(intervalId);
  }, [activeRoomCode, clientId, isHost, phase]);

  // Lightweight local clock tick for non-hosts to detect a silently disconnected host
  useEffect(() => {
    if (!activeRoomCode || isHost) return;
    if (phase !== 'lobby' && phase !== 'results') return;

    const intervalId = setInterval(() => {
      setClockTickMs(Date.now());
    }, 2000);

    return () => clearInterval(intervalId);
  }, [activeRoomCode, isHost, phase]);

  const isHostDisconnected = useMemo(() => {
    if (!room || isHost) return false;
    const hasActiveHost = players.some((p) => p.is_host && p.status !== 'left');
    if (!hasActiveHost) return true;
    const lastSeenMs = room.host_last_seen_at ? Date.parse(room.host_last_seen_at) : NaN;
    if (!Number.isFinite(lastSeenMs)) return false;
    return clockTickMs - lastSeenMs >= FRIEND_DUEL_HOST_DISCONNECT_MS;
  }, [clockTickMs, isHost, players, room]);

  // Host-driven AI bot runner: simulates every bot stepping through all 25 matchups live
  // according to its configured difficulty (easy / medium / hard) and submitting its
  // server-verified final score via /api/friend-duel/finish.
  useEffect(() => {
    if (!room || room.status !== 'playing' || !room.matchups || room.matchups.length === 0) return;
    if (!isHost) return;

    const roundKey = `${room.code}:${room.round_number}`;
    if (simulatedBotRoundRef.current === roundKey) return;

    const botPlayers = players.filter((p) => isFriendDuelBot(p) && p.status === 'playing');
    if (botPlayers.length === 0) return;

    clearBotTimers();
    simulatedBotRoundRef.current = roundKey;

    const activeMatchups = room.matchups;
    const totalMatchups = activeMatchups.length;
    const roomCode = room.code;
    const roundNum = room.round_number;
    const hasRemoteHumans = players.some((p) => !isFriendDuelBot(p) && p.client_id !== clientId);

    botPlayers.forEach((bot, botIdx) => {
      const difficulty = bot.bot_difficulty ?? DEFAULT_BOT_DIFFICULTY;
      const profile = BOT_DIFFICULTY_PROFILES[difficulty];
      const correctIndices = pickBotCorrectIndices(
        totalMatchups,
        profile.targetCorrect,
        profile.variance
      );
      const stepMs = profile.baseStepMs + (botIdx % 4) * 140;
      const resumeFromIdx = Math.max(0, Math.min(bot.current_card_index, totalMatchups - 1));
      const initialDelayMs =
        resumeFromIdx > 0 ? 500 + botIdx * 180 : FRIEND_DUEL_COUNTDOWN_MS + 350 + botIdx * 240;

      const botSubs: FriendDuelCardSubmission[] = [];
      let runningScore = 0;
      let runningCombo = INITIAL_COMBO;
      let runningCorrect = 0;

      for (let cardIdx = 0; cardIdx < totalMatchups; cardIdx += 1) {
        const m = activeMatchups[cardIdx];
        const isCorrect = correctIndices.has(cardIdx);
        const guess: DuelGuess = isCorrect
          ? m.correct_direction
          : m.correct_direction === 'UP'
            ? 'DOWN'
            : 'UP';
        const remaining = Math.round(
          profile.minRemainingMs + Math.random() * (profile.maxRemainingMs - profile.minRemainingMs)
        );
        const scored = calculateCardScore({
          isCorrect,
          remainingMs: remaining,
          comboMultiplier: runningCombo,
          currentScore: runningScore,
          totalCards: totalMatchups,
        });
        runningScore = scored.nextScore;
        runningCombo = scored.nextCombo;
        if (isCorrect) runningCorrect += 1;

        botSubs.push({
          cardIndex: cardIdx,
          guess,
          remainingMs: remaining,
        });

        if (cardIdx < resumeFromIdx) continue;

        const snapshotCardIndex = cardIdx + 1;
        const snapshotScore = runningScore;
        const snapshotCorrect = runningCorrect;
        const isLastCard = cardIdx === totalMatchups - 1;
        const fireAtMs = initialDelayMs + (cardIdx - resumeFromIdx) * stepMs;

        if (!isLastCard) {
          const stepTimer = setTimeout(() => {
            if (roomRef.current?.code !== roomCode || roomRef.current?.round_number !== roundNum) {
              return;
            }
            setPlayers((prev) =>
              prev.map((p) =>
                p.client_id === bot.client_id && p.status === 'playing'
                  ? {
                      ...p,
                      current_card_index: snapshotCardIndex,
                      score: snapshotScore,
                      correct_count: snapshotCorrect,
                    }
                  : p
              )
            );
            if (hasRemoteHumans) {
              channelRef.current?.broadcast({
                type: 'player_progress',
                clientId: bot.client_id,
                currentCardIndex: snapshotCardIndex,
                score: snapshotScore,
                correctCount: snapshotCorrect,
              });
              if (snapshotCardIndex % 4 === 0) {
                void sendFriendDuelProgress({
                  code: roomCode,
                  clientId: bot.client_id,
                  currentCardIndex: snapshotCardIndex,
                  score: snapshotScore,
                  correctCount: snapshotCorrect,
                });
              }
            }
          }, fireAtMs);
          botTimersRef.current.push(stepTimer);
        } else {
          const finalSubs = [...botSubs];
          const finishTimer = setTimeout(() => {
            if (roomRef.current?.code !== roomCode || roomRef.current?.round_number !== roundNum) {
              return;
            }
            void submitFriendDuelFinish({
              code: roomCode,
              clientId: bot.client_id,
              roundNumber: roundNum,
              submissions: finalSubs,
            })
              .then((res) => {
                applyRoomSnapshot({ room: res.room, players: res.players });
                channelRef.current?.broadcast({
                  type: res.allFinished ? 'duel_finalized' : 'player_finished',
                  roundNumber: roundNum,
                  clientId: bot.client_id,
                });
              })
              .catch(() => {
                void submitFriendDuelFinish({
                  code: roomCode,
                  clientId: bot.client_id,
                  roundNumber: roundNum,
                  submissions: finalSubs,
                }).then((res) => {
                  applyRoomSnapshot({ room: res.room, players: res.players });
                });
              });
          }, fireAtMs);
          botTimersRef.current.push(finishTimer);
        }
      }
    });
  }, [applyRoomSnapshot, clearBotTimers, clientId, isHost, players, room]);

  const rankedPlayers = useMemo(() => rankFriendDuelPlayers(players), [players]);
  const finishedCount = useMemo(
    () => players.filter((p) => p.status === 'finished').length,
    [players]
  );
  const allPlayersFinished =
    room?.status === 'finished' || (players.length > 0 && finishedCount >= players.length);

  const matchups = room?.matchups ?? [];
  const currentMatchup =
    matchups.length > 0
      ? (matchups[Math.min(currentCardIndex, matchups.length - 1)] ?? null)
      : null;

  return {
    phase,
    clientId,
    room,
    players,
    rankedPlayers,
    me,
    isHost,
    isHostDisconnected,
    canStartDuel,
    allPlayersFinished,
    finishedCount,
    countdownSeconds,
    matchups,
    currentMatchup,
    currentCardIndex,
    score,
    comboMultiplier,
    results,
    remainingMs,
    lastFeedback,
    isBusy,
    isSubmittingFinish,
    errorMessage,
    errorCode,
    kickedNotice,
    savedNickname,
    previewRoom,
    createParty,
    joinParty,
    updateNickname,
    startDuel,
    startNewGame,
    returnToLobby,
    claimHost,
    submitGuess,
    kickPlayer,
    finalizeNow,
    leaveParty,
    clearError,
    addBot,
    setBotDifficulty,
    devFastForward,
  };
}
