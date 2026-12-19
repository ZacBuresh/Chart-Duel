import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Sentry from '@sentry/react-native';

import {
  captureAppError,
  trackDailyDuelCompleted,
  trackDailyDuelStarted,
} from '../services/monitoring';
import {
  calculateCardScore,
  CARD_DURATION_MS,
  COMBO_STEP,
  getRankGrade,
  INITIAL_COMBO,
  MAX_COMBO,
  MAX_SCORE,
  MIN_COMBO,
} from '../services/scoring';
import {
  loadAllDailyDuelStates,
  loadDailyDuelState,
  recordDailyRankResult,
  saveDailyDuelState,
  type DuelGuess,
  type DuelOutcome,
} from '../services/storage';
import {
  DEFAULT_CATEGORY,
  DUEL_CATEGORIES,
  fetchDailyClash,
  getLocalIsoDate,
  type DailyClash,
  type DailyClashErrorCode,
  type DailyClashSource,
  type DuelCategory,
  type Matchup,
} from '../services/supabase';

export type { DuelGuess };
export type DuelStatus = 'idle' | 'playing' | 'feedback' | 'completed';

export {
  CARD_DURATION_MS,
  COMBO_STEP,
  INITIAL_COMBO,
  MAX_COMBO,
  MAX_SCORE,
  MIN_COMBO,
};
export const DANGER_TIME_MS = 3000;
export const TIMER_TICK_MS = 50;
export const FEEDBACK_DURATION_MS = 900;

export interface FeedbackSnapshot {
  cardIndex: number;
  guess: DuelGuess;
  outcome: DuelOutcome;
  pointsAwarded: number;
  matchup: Matchup;
}

export interface UseDailyDuelReturn {
  category: DuelCategory;
  clash: DailyClash | null;
  matchups: Matchup[];
  currentMatchup: Matchup | null;
  currentCardIndex: number;
  score: number;
  comboMultiplier: number;
  results: DuelOutcome[];
  guesses: DuelGuess[];
  pointsByCard: (number | null)[];
  answerTimesMs: number[];
  remainingMs: number;
  status: DuelStatus;
  dataSource: DailyClashSource;
  isHydrated: boolean;
  loadError: string | null;
  loadErrorCode: DailyClashErrorCode | null;
  loadErrorStatus: number | null;
  lastFeedback: FeedbackSnapshot | null;
  startDuel: () => void;
  submitGuess: (guess: DuelGuess) => void;
  retryLoad: () => void;
}

function inferGuessFromOutcome(matchup: Matchup, outcome: DuelOutcome): DuelGuess {
  if (outcome === 'timeout') return 'TIMEOUT';
  if (outcome === 'correct') return matchup.correct_direction;
  return matchup.correct_direction === 'UP' ? 'DOWN' : 'UP';
}

export interface UseDailyDuelOptions {
  isTimerPaused?: boolean;
}

export function useDailyDuel(
  category: DuelCategory = DEFAULT_CATEGORY,
  options?: UseDailyDuelOptions
): UseDailyDuelReturn {
  const isTimerPaused = Boolean(options?.isTimerPaused);
  const [todayDate, setTodayDate] = useState<string>(() => getLocalIsoDate());

  const [clash, setClash] = useState<DailyClash | null>(null);
  const [dataSource, setDataSource] = useState<DailyClashSource>('spotify-hybrid');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadErrorCode, setLoadErrorCode] = useState<DailyClashErrorCode | null>(null);
  const [loadErrorStatus, setLoadErrorStatus] = useState<number | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);
  const targetHydrationKey = `${todayDate}:${category}:${reloadNonce}`;
  const isHydrated = hydratedKey === targetHydrationKey;

  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [comboMultiplier, setComboMultiplier] = useState(INITIAL_COMBO);
  const [results, setResults] = useState<DuelOutcome[]>([]);
  const [guesses, setGuesses] = useState<DuelGuess[]>([]);
  const [pointsByCard, setPointsByCard] = useState<(number | null)[]>([]);
  const [answerTimesMs, setAnswerTimesMs] = useState<number[]>([]);
  const [remainingMs, setRemainingMs] = useState(CARD_DURATION_MS);
  const [status, setStatus] = useState<DuelStatus>('idle');
  const [lastFeedback, setLastFeedback] = useState<FeedbackSnapshot | null>(null);

  const statusRef = useRef<DuelStatus>(status);
  const currentCardIndexRef = useRef(currentCardIndex);
  const scoreRef = useRef(score);
  const comboRef = useRef(comboMultiplier);
  const resultsRef = useRef(results);
  const guessesRef = useRef(guesses);
  const pointsByCardRef = useRef(pointsByCard);
  const answerTimesRef = useRef(answerTimesMs);
  const remainingMsRef = useRef(remainingMs);
  const matchupsRef = useRef<Matchup[]>(clash?.matchups ?? []);
  const playDateRef = useRef<string>(todayDate);
  const categoryRef = useRef<DuelCategory>(category);
  const dataSourceRef = useRef<DailyClashSource>(dataSource);
  const feedbackTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    statusRef.current = status;
    currentCardIndexRef.current = currentCardIndex;
    scoreRef.current = score;
    comboRef.current = comboMultiplier;
    resultsRef.current = results;
    guessesRef.current = guesses;
    pointsByCardRef.current = pointsByCard;
    answerTimesRef.current = answerTimesMs;
    remainingMsRef.current = remainingMs;
    matchupsRef.current = clash?.matchups ?? [];
    playDateRef.current = todayDate;
    categoryRef.current = category;
    dataSourceRef.current = dataSource;
  }, [
    answerTimesMs,
    category,
    clash?.matchups,
    comboMultiplier,
    currentCardIndex,
    dataSource,
    guesses,
    pointsByCard,
    remainingMs,
    results,
    score,
    status,
    todayDate,
  ]);

  const clearFeedbackTimeout = useCallback(() => {
    if (feedbackTimeoutRef.current !== null) {
      clearTimeout(feedbackTimeoutRef.current);
      feedbackTimeoutRef.current = null;
    }
  }, []);

  // Roll over cleanly to the new day's deck if the user resumes an open tab after midnight
  useEffect(() => {
    const checkDateRollover = () => {
      const currentDate = getLocalIsoDate();
      if (currentDate !== playDateRef.current) {
        clearFeedbackTimeout();
        submittingRef.current = false;
        setTodayDate(currentDate);
      }
    };

    if (Platform.OS === 'web') {
      if (typeof document === 'undefined' || typeof window === 'undefined') {
        return;
      }

      const handleVisibilityChange = () => {
        if (document.visibilityState === 'visible') {
          checkDateRollover();
        }
      };

      document.addEventListener('visibilitychange', handleVisibilityChange);
      window.addEventListener('focus', checkDateRollover);
      return () => {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        window.removeEventListener('focus', checkDateRollover);
      };
    }

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        checkDateRollover();
      }
    });
    return () => {
      subscription.remove();
    };
  }, [clearFeedbackTimeout]);

  // Load today's randomized clash for the selected category and restore saved daily progress
  useEffect(() => {
    let active = true;

    clearFeedbackTimeout();
    submittingRef.current = false;

    async function init() {
      await Sentry.startSpan(
        {
          name: 'duel.hydrate',
          op: 'ui.load',
          attributes: {
            'duel.category': category,
            'duel.is_reload': reloadNonce > 0,
          },
        },
        async (span) => {
          const {
            clash: fetchedClash,
            source,
            error,
            errorCode,
            errorStatus,
          } = await fetchDailyClash(todayDate, category);
          if (!active) {
            span.setAttribute('duel.cancelled', true);
            return;
          }

          setDataSource(source);
          setLastFeedback(null);

          if (!fetchedClash || fetchedClash.matchups.length === 0) {
            const message = error ?? 'Could not load today’s live track deck.';
            span.setAttributes({
              'duel.source': source,
              'duel.restored_state': 'error',
              'duel.matchup_count': 0,
            });
            captureAppError(new Error(message), {
              category,
              playDate: todayDate,
              source,
            });
            setClash(null);
            setLoadError(message);
            setLoadErrorCode(errorCode ?? 'empty');
            setLoadErrorStatus(errorStatus ?? null);
            setStatus('idle');
            setHydratedKey(targetHydrationKey);
            return;
          }

          const matchups = fetchedClash.matchups;
          const saved = loadDailyDuelState(todayDate, category);

          setClash(fetchedClash);
          setLoadError(null);
          setLoadErrorCode(null);
          setLoadErrorStatus(null);

          let restoredState: 'completed' | 'in_progress' | 'fresh' = 'fresh';

          if (saved && matchups.length > 0) {
            const clampedIndex = Math.min(saved.currentCardIndex, matchups.length - 1);
            const restoredResults = saved.results.slice(0, matchups.length);
            const restoredGuesses = restoredResults.map(
              (outcome, idx) => saved.guesses[idx] ?? inferGuessFromOutcome(matchups[idx], outcome)
            );
            const restoredPoints = restoredResults.map((outcome, idx) => {
              const savedPts = saved.pointsByCard[idx];
              if (typeof savedPts === 'number') return savedPts;
              return outcome === 'correct' ? null : 0;
            });

            setCurrentCardIndex(clampedIndex);
            setScore(saved.score);
            setComboMultiplier(saved.comboMultiplier);
            setResults(restoredResults);
            setGuesses(restoredGuesses);
            setPointsByCard(restoredPoints);
            setAnswerTimesMs(saved.answerTimesMs.slice(0, matchups.length));
            setRemainingMs(saved.completed ? 0 : CARD_DURATION_MS);
            setStatus(saved.completed ? 'completed' : 'idle');
            restoredState = saved.completed
              ? 'completed'
              : restoredResults.length > 0
                ? 'in_progress'
                : 'fresh';
          } else {
            setCurrentCardIndex(0);
            setScore(0);
            setComboMultiplier(INITIAL_COMBO);
            setResults([]);
            setGuesses([]);
            setPointsByCard([]);
            setAnswerTimesMs([]);
            setRemainingMs(CARD_DURATION_MS);
            setStatus('idle');
          }

          span.setAttributes({
            'duel.source': source,
            'duel.restored_state': restoredState,
            'duel.matchup_count': matchups.length,
          });
          setHydratedKey(targetHydrationKey);
        }
      );
    }

    init();

    return () => {
      active = false;
      clearFeedbackTimeout();
    };
  }, [category, clearFeedbackTimeout, reloadNonce, targetHydrationKey, todayDate]);

  const submitGuess = useCallback(
    (guess: DuelGuess) => {
      if (statusRef.current !== 'playing' || submittingRef.current) return;

      const matchups = matchupsRef.current;
      const cardIdx = currentCardIndexRef.current;
      const currentMatchup = matchups[cardIdx];
      if (!currentMatchup) return;

      submittingRef.current = true;

      const clampedRemaining = Math.max(0, Math.min(CARD_DURATION_MS, remainingMsRef.current));
      const elapsedMs =
        guess === 'TIMEOUT' ? CARD_DURATION_MS : Math.max(0, CARD_DURATION_MS - clampedRemaining);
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
      const nextGuesses = [...guessesRef.current, guess];
      const nextPointsByCard = [...pointsByCardRef.current, pointsAwarded];
      const nextAnswerTimesMs = [...answerTimesRef.current, elapsedMs];

      setScore(nextScore);
      setComboMultiplier(nextCombo);
      setResults(nextResults);
      setGuesses(nextGuesses);
      setPointsByCard(nextPointsByCard);
      setAnswerTimesMs(nextAnswerTimesMs);
      setLastFeedback({
        cardIndex: cardIdx,
        guess,
        outcome,
        pointsAwarded,
        matchup: currentMatchup,
      });
      setStatus('feedback');

      const nextIndex = cardIdx + 1;
      const isCompleted = nextIndex >= matchups.length;
      const persistedCardIndex = isCompleted ? matchups.length - 1 : nextIndex;

      // Persist immediately on guess so closing/refreshing during the feedback flash
      // can neither lose progress nor undo an incorrect answer.
      saveDailyDuelState({
        playDate: playDateRef.current,
        category: categoryRef.current,
        currentCardIndex: persistedCardIndex,
        score: nextScore,
        comboMultiplier: nextCombo,
        results: nextResults,
        guesses: nextGuesses,
        pointsByCard: nextPointsByCard,
        answerTimesMs: nextAnswerTimesMs,
        completed: isCompleted,
        updatedAt: new Date().toISOString(),
      });

      if (isCompleted) {
        const finalCorrectCount = nextResults.filter((item) => item === 'correct').length;
        recordDailyRankResult({
          playDate: playDateRef.current,
          category: categoryRef.current,
          grade: getRankGrade(nextScore, finalCorrectCount, matchups.length),
        });
      }

      clearFeedbackTimeout();
      feedbackTimeoutRef.current = setTimeout(() => {
        feedbackTimeoutRef.current = null;
        submittingRef.current = false;
        setLastFeedback(null);

        if (isCompleted) {
          const allStates = loadAllDailyDuelStates(playDateRef.current);
          const categoriesCompletedToday = DUEL_CATEGORIES.filter((cat) =>
            cat.id === categoryRef.current ? true : Boolean(allStates[cat.id]?.completed)
          ).length;
          const correctCount = nextResults.filter((item) => item === 'correct').length;
          const timeoutCount = nextResults.filter((item) => item === 'timeout').length;
          const avgAnswerTimeMs =
            nextAnswerTimesMs.length > 0
              ? nextAnswerTimesMs.reduce((sum, ms) => sum + ms, 0) / nextAnswerTimesMs.length
              : null;

          trackDailyDuelCompleted({
            category: categoryRef.current,
            playDate: playDateRef.current,
            score: nextScore,
            correctCount,
            timeoutCount,
            totalCards: matchups.length,
            avgAnswerTimeMs,
            dataSource: dataSourceRef.current,
            categoriesCompletedToday,
          });

          setRemainingMs(0);
          setStatus('completed');
        } else {
          setCurrentCardIndex(nextIndex);
          setRemainingMs(CARD_DURATION_MS);
          setStatus('playing');
        }
      }, FEEDBACK_DURATION_MS);
    },
    [clearFeedbackTimeout]
  );

  // 50ms countdown timer while playing (paused during interactive onboarding tutorial)
  useEffect(() => {
    if (!isHydrated || status !== 'playing' || isTimerPaused) return;

    const intervalId = setInterval(() => {
      const next = Math.max(0, remainingMsRef.current - TIMER_TICK_MS);
      remainingMsRef.current = next;
      setRemainingMs(next);
      if (next <= 0) {
        clearInterval(intervalId);
        submitGuess('TIMEOUT');
      }
    }, TIMER_TICK_MS);

    return () => clearInterval(intervalId);
  }, [isHydrated, isTimerPaused, status, currentCardIndex, submitGuess]);

  const startDuel = useCallback(() => {
    const matchups = matchupsRef.current;
    if (statusRef.current !== 'idle' || matchups.length === 0) return;
    submittingRef.current = false;
    setLastFeedback(null);
    setRemainingMs(CARD_DURATION_MS);
    setStatus('playing');
    trackDailyDuelStarted({
      category: categoryRef.current,
      playDate: playDateRef.current,
      resumed: resultsRef.current.length > 0,
    });
  }, []);

  const retryLoad = useCallback(() => {
    setLoadError(null);
    setLoadErrorCode(null);
    setLoadErrorStatus(null);
    setReloadNonce((n) => n + 1);
  }, []);

  const matchups = clash?.matchups ?? [];
  const currentMatchup =
    matchups.length > 0 ? (matchups[Math.min(currentCardIndex, matchups.length - 1)] ?? null) : null;

  return {
    category,
    clash,
    matchups,
    currentMatchup,
    currentCardIndex,
    score,
    comboMultiplier,
    results,
    guesses,
    pointsByCard,
    answerTimesMs,
    remainingMs,
    status,
    dataSource,
    isHydrated,
    loadError,
    loadErrorCode,
    loadErrorStatus,
    lastFeedback,
    startDuel,
    submitGuess,
    retryLoad,
  };
}
