import { useCallback, useEffect, useRef, useState } from 'react';

import {
  captureAppError,
  trackChartRunCompleted,
  trackChartRunStarted,
} from '../services/monitoring';
import {
  CHART_RUN_BATCH_SIZE,
  CHART_RUN_PREFETCH_THRESHOLD,
  getDifficultyTierForRound,
} from '../services/musicPipeline';
import {
  applyChartRunGuess,
  CHART_RUN_CORRECT_TO_HEAL,
  CHART_RUN_MAX_HEARTS,
  CHART_RUN_STARTING_HEARTS,
} from '../services/scoring';
import {
  clearActiveChartRunState,
  loadActiveChartRunState,
  loadChartRunRecentTrackIds,
  loadChartRunStats,
  recordChartRunResult,
  recordChartRunSeenTracks,
  saveActiveChartRunState,
  updateChartRunLiveHighScore,
  type DuelOutcome,
} from '../services/storage';
import {
  fetchChartRunBatch,
  type ChartRunBatchSource,
  type ChartRunDifficultyTier,
  type DailyClashErrorCode,
  type Direction,
  type Matchup,
  type Track,
} from '../services/supabase';

export { CHART_RUN_CORRECT_TO_HEAL, CHART_RUN_MAX_HEARTS, CHART_RUN_STARTING_HEARTS };

export const CHART_RUN_FEEDBACK_DURATION_MS = 900;

export type ChartRunStatus = 'loading' | 'playing' | 'feedback' | 'waiting_batch' | 'game_over';
export type ChartRunHeartEvent = 'lost' | 'restored' | 'restored_gold';

export interface ChartRunFeedbackSnapshot {
  cardIndex: number;
  guess: Direction;
  outcome: 'correct' | 'wrong';
  heartLost: boolean;
  heartRestored: boolean;
  goldenHeartEarned: boolean;
  goldenHeartLost: boolean;
  matchup: Matchup;
}

export interface UseChartRunReturn {
  matchups: Matchup[];
  upcomingMatchups: Matchup[];
  currentMatchup: Matchup | null;
  currentCardIndex: number;
  roundsPlayed: number;
  score: number;
  highScore: number;
  previousHighScore: number;
  isNewHighScore: boolean;
  hearts: number;
  heartRecoveryProgress: number;
  heartsRestored: number;
  currentStreak: number;
  bestStreak: number;
  results: ('correct' | 'wrong')[];
  guesses: Direction[];
  difficultyTier: ChartRunDifficultyTier;
  status: ChartRunStatus;
  dataSource: ChartRunBatchSource | 'error';
  loadError: string | null;
  loadErrorCode: DailyClashErrorCode | null;
  loadErrorStatus: number | null;
  isPrefetching: boolean;
  lastFeedback: ChartRunFeedbackSnapshot | null;
  submitGuess: (guess: Direction) => void;
  startNewRun: () => void;
  retryLoad: () => void;
}

function createRunId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export interface UseChartRunOptions {
  onHeartEvent?: (event: ChartRunHeartEvent) => void;
}

export function useChartRun(options?: UseChartRunOptions): UseChartRunReturn {
  const [runNonce, setRunNonce] = useState(0);
  const [matchups, setMatchups] = useState<Matchup[]>([]);
  const [bufferOffset, setBufferOffset] = useState(0);
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [roundsPlayed, setRoundsPlayed] = useState(0);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [previousHighScore, setPreviousHighScore] = useState(0);
  const [isNewHighScore, setIsNewHighScore] = useState(false);
  const [hearts, setHearts] = useState(CHART_RUN_STARTING_HEARTS);
  const [heartRecoveryProgress, setHeartRecoveryProgress] = useState(0);
  const [heartsRestored, setHeartsRestored] = useState(0);
  const [currentStreak, setCurrentStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [results, setResults] = useState<('correct' | 'wrong')[]>([]);
  const [guesses, setGuesses] = useState<Direction[]>([]);
  const [status, setStatus] = useState<ChartRunStatus>('loading');
  const [dataSource, setDataSource] = useState<ChartRunBatchSource | 'error'>('live-deezer');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadErrorCode, setLoadErrorCode] = useState<DailyClashErrorCode | null>(null);
  const [loadErrorStatus, setLoadErrorStatus] = useState<number | null>(null);
  const [isPrefetching, setIsPrefetching] = useState(false);
  const [lastFeedback, setLastFeedback] = useState<ChartRunFeedbackSnapshot | null>(null);

  const runIdRef = useRef<string>(createRunId());
  const runGenerationRef = useRef<number>(0);
  const statusRef = useRef<ChartRunStatus>(status);
  const matchupsRef = useRef<Matchup[]>(matchups);
  const bufferOffsetRef = useRef<number>(bufferOffset);
  const currentCardIndexRef = useRef(currentCardIndex);
  const roundsPlayedRef = useRef(roundsPlayed);
  const scoreRef = useRef(score);
  const highScoreRef = useRef(highScore);
  const previousHighScoreRef = useRef(previousHighScore);
  const heartsRef = useRef(hearts);
  const recoveryRef = useRef(heartRecoveryProgress);
  const heartsRestoredRef = useRef(heartsRestored);
  const streakRef = useRef(currentStreak);
  const bestStreakRef = useRef(bestStreak);
  const resultsRef = useRef(results);
  const guessesRef = useRef(guesses);
  const dataSourceRef = useRef<ChartRunBatchSource | 'error'>(dataSource);
  const onHeartEventRef = useRef(options?.onHeartEvent);

  const nextAnchorRef = useRef<Track | null>(null);
  const seenRunTrackIdsRef = useRef<Set<string>>(new Set());
  const seenRunArtistsRef = useRef<string[]>([]);
  const isPrefetchingRef = useRef(false);
  const submittingRef = useRef(false);
  const feedbackTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    statusRef.current = status;
    matchupsRef.current = matchups;
    bufferOffsetRef.current = bufferOffset;
    currentCardIndexRef.current = currentCardIndex;
    roundsPlayedRef.current = roundsPlayed;
    scoreRef.current = score;
    highScoreRef.current = highScore;
    previousHighScoreRef.current = previousHighScore;
    heartsRef.current = hearts;
    recoveryRef.current = heartRecoveryProgress;
    heartsRestoredRef.current = heartsRestored;
    streakRef.current = currentStreak;
    bestStreakRef.current = bestStreak;
    resultsRef.current = results;
    guessesRef.current = guesses;
    dataSourceRef.current = dataSource;
    onHeartEventRef.current = options?.onHeartEvent;
  }, [
    bestStreak,
    bufferOffset,
    currentCardIndex,
    currentStreak,
    dataSource,
    guesses,
    heartRecoveryProgress,
    hearts,
    heartsRestored,
    highScore,
    matchups,
    options?.onHeartEvent,
    previousHighScore,
    results,
    roundsPlayed,
    score,
    status,
  ]);

  const clearFeedbackTimeout = useCallback(() => {
    if (feedbackTimeoutRef.current !== null) {
      clearTimeout(feedbackTimeoutRef.current);
      feedbackTimeoutRef.current = null;
    }
  }, []);

  const persistCurrentRunSnapshot = useCallback(
    (overrides?: {
      currentCardIndex?: number;
      upcomingMatchups?: Matchup[];
      score?: number;
      hearts?: number;
      heartRecoveryProgress?: number;
      heartsRestored?: number;
      currentStreak?: number;
      bestStreak?: number;
      roundsPlayed?: number;
      dataSource?: ChartRunBatchSource | 'error';
    }) => {
      const nextHearts = overrides?.hearts ?? heartsRef.current;
      const nextRoundsPlayed = overrides?.roundsPlayed ?? roundsPlayedRef.current;
      if (nextHearts <= 0 || nextRoundsPlayed <= 0) return;

      const cardIdx = overrides?.currentCardIndex ?? currentCardIndexRef.current;
      const bufIdx = Math.max(0, cardIdx - bufferOffsetRef.current);
      const upcoming = overrides?.upcomingMatchups ?? matchupsRef.current.slice(bufIdx);

      saveActiveChartRunState({
        runId: runIdRef.current,
        currentCardIndex: cardIdx,
        upcomingMatchups: upcoming,
        nextAnchor: nextAnchorRef.current,
        seenRunTrackIds: Array.from(seenRunTrackIdsRef.current),
        seenRunArtists: seenRunArtistsRef.current.slice(-20),
        score: overrides?.score ?? scoreRef.current,
        previousHighScore: previousHighScoreRef.current,
        hearts: nextHearts,
        heartRecoveryProgress: overrides?.heartRecoveryProgress ?? recoveryRef.current,
        heartsRestored: overrides?.heartsRestored ?? heartsRestoredRef.current,
        currentStreak: overrides?.currentStreak ?? streakRef.current,
        bestStreak: overrides?.bestStreak ?? bestStreakRef.current,
        roundsPlayed: nextRoundsPlayed,
        dataSource: overrides?.dataSource ?? dataSourceRef.current,
        updatedAt: new Date().toISOString(),
      });
    },
    []
  );

  const registerBatchTracks = useCallback((batch: Matchup[], nextAnchor: Track | null) => {
    for (const m of batch) {
      seenRunTrackIdsRef.current.add(m.track_a.id);
      if (m.track_a.spotify_id) seenRunTrackIdsRef.current.add(m.track_a.spotify_id);
      seenRunTrackIdsRef.current.add(m.track_b.id);
      if (m.track_b.spotify_id) seenRunTrackIdsRef.current.add(m.track_b.spotify_id);
      seenRunArtistsRef.current.push(m.track_b.artist);
    }
    if (seenRunArtistsRef.current.length > 20) {
      seenRunArtistsRef.current = seenRunArtistsRef.current.slice(-20);
    }
    nextAnchorRef.current =
      nextAnchor ?? batch[batch.length - 1]?.track_b ?? nextAnchorRef.current;
  }, []);

  const fetchNextBatch = useCallback(
    async (options: { isInitial: boolean; generation: number }) => {
      const { isInitial, generation } = options;
      if (!isInitial && isPrefetchingRef.current) return;

      isPrefetchingRef.current = true;
      setIsPrefetching(true);

      const startRound = isInitial ? 0 : bufferOffsetRef.current + matchupsRef.current.length;
      const recentTrackIds = loadChartRunRecentTrackIds();

      const res = await fetchChartRunBatch({
        runId: runIdRef.current,
        startRound,
        batchSize: CHART_RUN_BATCH_SIZE,
        anchorTrack: isInitial ? null : nextAnchorRef.current,
        excludeRunTrackIds: Array.from(seenRunTrackIdsRef.current),
        recentTrackIds,
        recentArtists: seenRunArtistsRef.current.slice(-12),
      });

      if (runGenerationRef.current !== generation) {
        return;
      }

      isPrefetchingRef.current = false;
      setIsPrefetching(false);

      if (res.matchups.length === 0) {
        const message = res.error ?? 'Could not load tracks for Chart Run.';
        captureAppError(new Error(message), {
          mode: 'chart_run',
          startRound,
          source: res.source,
        });

        if (isInitial || statusRef.current === 'waiting_batch') {
          setDataSource('error');
          setLoadError(message);
          setLoadErrorCode(res.errorCode ?? 'empty');
          setLoadErrorStatus(res.errorStatus ?? null);
        }
        return;
      }

      dataSourceRef.current = res.source;
      setDataSource(res.source);
      setLoadError(null);
      setLoadErrorCode(null);
      setLoadErrorStatus(null);
      registerBatchTracks(res.matchups, res.nextAnchor);

      if (isInitial) {
        // Immediately record the opening anchor so even quick exits get a fresh opening next run
        const openingTrack = res.matchups[0]?.track_a;
        if (openingTrack) {
          recordChartRunSeenTracks([openingTrack.id]);
        }
        bufferOffsetRef.current = 0;
        matchupsRef.current = res.matchups;
        setBufferOffset(0);
        setMatchups(res.matchups);
        setCurrentCardIndex(0);
        setStatus('playing');
      } else {
        const appended = [...matchupsRef.current, ...res.matchups];
        matchupsRef.current = appended;
        setMatchups(appended);

        // Keep persisted in-progress run updated with newly prefetched upcoming matchups
        if (roundsPlayedRef.current > 0 && heartsRef.current > 0) {
          persistCurrentRunSnapshot({ dataSource: res.source });
        }

        if (statusRef.current === 'waiting_batch') {
          const bufIdx = currentCardIndexRef.current - bufferOffsetRef.current;
          if (bufIdx >= 0 && bufIdx < appended.length) {
            setStatus('playing');
          }
        }
      }
    },
    [persistCurrentRunSnapshot, registerBatchTracks]
  );

  // Resume an in-progress run on mount (runNonce === 0) or initialize a brand-new run on Play Again
  useEffect(() => {
    clearFeedbackTimeout();
    submittingRef.current = false;
    isPrefetchingRef.current = false;

    const generation = runGenerationRef.current + 1;
    runGenerationRef.current = generation;

    const savedStats = loadChartRunStats();
    const isReplay = runNonce > 0;
    const savedActiveRun = !isReplay ? loadActiveChartRunState() : null;

    if (savedActiveRun) {
      runIdRef.current = savedActiveRun.runId;
      bufferOffsetRef.current = savedActiveRun.currentCardIndex;
      matchupsRef.current = savedActiveRun.upcomingMatchups;
      currentCardIndexRef.current = savedActiveRun.currentCardIndex;
      roundsPlayedRef.current = savedActiveRun.roundsPlayed;
      scoreRef.current = savedActiveRun.score;
      previousHighScoreRef.current = savedActiveRun.previousHighScore;
      heartsRef.current = savedActiveRun.hearts;
      recoveryRef.current = savedActiveRun.heartRecoveryProgress;
      heartsRestoredRef.current = savedActiveRun.heartsRestored;
      streakRef.current = savedActiveRun.currentStreak;
      bestStreakRef.current = savedActiveRun.bestStreak;
      dataSourceRef.current = savedActiveRun.dataSource;
      nextAnchorRef.current =
        savedActiveRun.nextAnchor ??
        savedActiveRun.upcomingMatchups[savedActiveRun.upcomingMatchups.length - 1]?.track_b ??
        null;
      seenRunTrackIdsRef.current = new Set(savedActiveRun.seenRunTrackIds);
      seenRunArtistsRef.current = [...savedActiveRun.seenRunArtists];

      const effectiveHighScore = Math.max(savedStats.highScore, savedActiveRun.score);
      highScoreRef.current = effectiveHighScore;

      setBufferOffset(savedActiveRun.currentCardIndex);
      setMatchups(savedActiveRun.upcomingMatchups);
      setCurrentCardIndex(savedActiveRun.currentCardIndex);
      setRoundsPlayed(savedActiveRun.roundsPlayed);
      setScore(savedActiveRun.score);
      setHighScore(effectiveHighScore);
      setPreviousHighScore(savedActiveRun.previousHighScore);
      setIsNewHighScore(
        savedActiveRun.score > savedActiveRun.previousHighScore && savedActiveRun.score > 0
      );
      setHearts(savedActiveRun.hearts);
      setHeartRecoveryProgress(savedActiveRun.heartRecoveryProgress);
      setHeartsRestored(savedActiveRun.heartsRestored);
      setCurrentStreak(savedActiveRun.currentStreak);
      setBestStreak(savedActiveRun.bestStreak);
      setResults([]);
      setGuesses([]);
      setDataSource(savedActiveRun.dataSource);
      setLastFeedback(null);
      setLoadError(null);
      setLoadErrorCode(null);
      setLoadErrorStatus(null);

      trackChartRunStarted({ isReplay: false, resumed: true });

      if (savedActiveRun.upcomingMatchups.length > 0) {
        setStatus('playing');
      } else {
        setStatus('waiting_batch');
        void fetchNextBatch({ isInitial: false, generation });
      }

      return () => {
        clearFeedbackTimeout();
      };
    }

    runIdRef.current = createRunId();
    bufferOffsetRef.current = 0;
    nextAnchorRef.current = null;
    seenRunTrackIdsRef.current = new Set();
    seenRunArtistsRef.current = [];
    matchupsRef.current = [];
    currentCardIndexRef.current = 0;
    roundsPlayedRef.current = 0;
    scoreRef.current = 0;
    highScoreRef.current = savedStats.highScore;
    previousHighScoreRef.current = savedStats.highScore;
    heartsRef.current = CHART_RUN_STARTING_HEARTS;
    recoveryRef.current = 0;
    heartsRestoredRef.current = 0;
    streakRef.current = 0;
    bestStreakRef.current = 0;

    setBufferOffset(0);
    setMatchups([]);
    setCurrentCardIndex(0);
    setRoundsPlayed(0);
    setScore(0);
    setHighScore(savedStats.highScore);
    setPreviousHighScore(savedStats.highScore);
    setIsNewHighScore(false);
    setHearts(CHART_RUN_STARTING_HEARTS);
    setHeartRecoveryProgress(0);
    setHeartsRestored(0);
    setCurrentStreak(0);
    setBestStreak(0);
    setResults([]);
    setGuesses([]);
    setLastFeedback(null);
    setLoadError(null);
    setLoadErrorCode(null);
    setLoadErrorStatus(null);
    setStatus('loading');

    trackChartRunStarted({ isReplay, resumed: false });
    void fetchNextBatch({ isInitial: true, generation });

    return () => {
      clearFeedbackTimeout();
    };
  }, [clearFeedbackTimeout, fetchNextBatch, runNonce]);

  // Rolling background prefetch when 5 or fewer matchups remain in the loaded buffer
  useEffect(() => {
    if (status !== 'playing' && status !== 'feedback') return;
    const bufferIndex = currentCardIndex - bufferOffset;
    const remainingAhead = matchups.length - 1 - bufferIndex;
    if (remainingAhead <= CHART_RUN_PREFETCH_THRESHOLD && !isPrefetchingRef.current) {
      void fetchNextBatch({ isInitial: false, generation: runGenerationRef.current });
    }
  }, [bufferOffset, currentCardIndex, fetchNextBatch, matchups.length, status]);

  const submitGuess = useCallback(
    (guess: Direction) => {
      if (statusRef.current !== 'playing' || submittingRef.current) return;

      const list = matchupsRef.current;
      const cardIdx = currentCardIndexRef.current;
      const bufferIdx = cardIdx - bufferOffsetRef.current;
      const currentMatchup = bufferIdx >= 0 ? list[bufferIdx] : undefined;
      if (!currentMatchup) return;

      submittingRef.current = true;
      const isCorrect = guess === currentMatchup.correct_direction;
      const outcome: Extract<DuelOutcome, 'correct' | 'wrong'> = isCorrect ? 'correct' : 'wrong';

      const transition = applyChartRunGuess({
        isCorrect,
        hearts: heartsRef.current,
        heartRecoveryProgress: recoveryRef.current,
        score: scoreRef.current,
        currentStreak: streakRef.current,
        bestStreak: bestStreakRef.current,
        heartsRestored: heartsRestoredRef.current,
      });

      // Trigger sound effects synchronously inside the guess user gesture
      if (transition.heartLost) {
        onHeartEventRef.current?.('lost');
      } else if (transition.goldenHeartEarned) {
        onHeartEventRef.current?.('restored_gold');
      } else if (transition.heartRestored) {
        onHeartEventRef.current?.('restored');
      }

      // Record both anchor & challenger in cross-run recent LRU as soon as the card is played
      recordChartRunSeenTracks([currentMatchup.track_a.id, currentMatchup.track_b.id]);

      const nextRoundsPlayed = roundsPlayedRef.current + 1;
      const nextCardIndex = cardIdx + 1;
      const nextResults = [...resultsRef.current, outcome];
      const nextGuesses = [...guessesRef.current, guess];

      heartsRef.current = transition.nextHearts;
      recoveryRef.current = transition.nextHeartRecoveryProgress;
      scoreRef.current = transition.nextScore;
      streakRef.current = transition.nextStreak;
      bestStreakRef.current = transition.nextBestStreak;
      heartsRestoredRef.current = transition.nextHeartsRestored;
      roundsPlayedRef.current = nextRoundsPlayed;

      setHearts(transition.nextHearts);
      setHeartRecoveryProgress(transition.nextHeartRecoveryProgress);
      setScore(transition.nextScore);
      setCurrentStreak(transition.nextStreak);
      setBestStreak(transition.nextBestStreak);
      setHeartsRestored(transition.nextHeartsRestored);
      setRoundsPlayed(nextRoundsPlayed);
      setResults(nextResults);
      setGuesses(nextGuesses);

      // Persist new high score immediately so returning home mid-run never loses a record
      if (transition.nextScore > highScoreRef.current) {
        const updatedStats = updateChartRunLiveHighScore(transition.nextScore);
        highScoreRef.current = updatedStats.highScore;
        setHighScore(updatedStats.highScore);
        setIsNewHighScore(transition.nextScore > previousHighScoreRef.current);
      }

      // Persist active run state immediately on every guess (or clear immediately on game over
      // so leaving/refreshing during the feedback flash can neither lose progress nor undo a death).
      if (transition.isGameOver) {
        clearActiveChartRunState();
      } else {
        persistCurrentRunSnapshot({
          currentCardIndex: nextCardIndex,
          upcomingMatchups: list.slice(bufferIdx + 1),
          score: transition.nextScore,
          hearts: transition.nextHearts,
          heartRecoveryProgress: transition.nextHeartRecoveryProgress,
          heartsRestored: transition.nextHeartsRestored,
          currentStreak: transition.nextStreak,
          bestStreak: transition.nextBestStreak,
          roundsPlayed: nextRoundsPlayed,
        });
      }

      setLastFeedback({
        cardIndex: cardIdx,
        guess,
        outcome,
        heartLost: transition.heartLost,
        heartRestored: transition.heartRestored,
        goldenHeartEarned: transition.goldenHeartEarned,
        goldenHeartLost: transition.goldenHeartLost,
        matchup: currentMatchup,
      });
      setStatus('feedback');

      const generation = runGenerationRef.current;

      clearFeedbackTimeout();
      feedbackTimeoutRef.current = setTimeout(() => {
        if (runGenerationRef.current !== generation) return;
        feedbackTimeoutRef.current = null;
        submittingRef.current = false;
        setLastFeedback(null);

        if (transition.isGameOver) {
          const recorded = recordChartRunResult(transition.nextScore, transition.nextBestStreak);
          const beatRecord =
            transition.nextScore > previousHighScoreRef.current && transition.nextScore > 0;
          setHighScore(recorded.stats.highScore);
          setIsNewHighScore(beatRecord);
          setStatus('game_over');

          trackChartRunCompleted({
            score: transition.nextScore,
            roundsPlayed: nextRoundsPlayed,
            bestStreak: transition.nextBestStreak,
            heartsRestored: transition.nextHeartsRestored,
            isNewHighScore: beatRecord,
            dataSource: dataSourceRef.current,
          });
          return;
        }

        currentCardIndexRef.current = nextCardIndex;
        setCurrentCardIndex(nextCardIndex);

        const nextBufferIdx = nextCardIndex - bufferOffsetRef.current;
        if (nextBufferIdx >= 0 && nextBufferIdx < matchupsRef.current.length) {
          setStatus('playing');
        } else {
          // Player outpaced a slow network refill; wait seamlessly for the in-flight batch
          setStatus('waiting_batch');
          if (!isPrefetchingRef.current) {
            void fetchNextBatch({ isInitial: false, generation });
          }
        }
      }, CHART_RUN_FEEDBACK_DURATION_MS);
    },
    [clearFeedbackTimeout, fetchNextBatch, persistCurrentRunSnapshot]
  );

  const startNewRun = useCallback(() => {
    clearActiveChartRunState();
    setRunNonce((n) => n + 1);
  }, []);

  const retryLoad = useCallback(() => {
    setLoadError(null);
    setLoadErrorCode(null);
    setLoadErrorStatus(null);
    if (matchupsRef.current.length === 0 && !nextAnchorRef.current) {
      void fetchNextBatch({ isInitial: true, generation: runGenerationRef.current });
    } else {
      setStatus('waiting_batch');
      void fetchNextBatch({ isInitial: false, generation: runGenerationRef.current });
    }
  }, [fetchNextBatch]);

  const bufferIndex = currentCardIndex - bufferOffset;
  const currentMatchup =
    bufferIndex >= 0 && bufferIndex < matchups.length ? (matchups[bufferIndex] ?? null) : null;
  const upcomingMatchups =
    bufferIndex >= 0 ? matchups.slice(bufferIndex, bufferIndex + 4) : matchups.slice(0, 4);

  const difficultyTier = getDifficultyTierForRound(currentCardIndex);

  return {
    matchups,
    upcomingMatchups,
    currentMatchup,
    currentCardIndex,
    roundsPlayed,
    score,
    highScore,
    previousHighScore,
    isNewHighScore,
    hearts,
    heartRecoveryProgress,
    heartsRestored,
    currentStreak,
    bestStreak,
    results,
    guesses,
    difficultyTier,
    status,
    dataSource,
    loadError,
    loadErrorCode,
    loadErrorStatus,
    isPrefetching,
    lastFeedback,
    submitGuess,
    startNewRun,
    retryLoad,
  };
}
