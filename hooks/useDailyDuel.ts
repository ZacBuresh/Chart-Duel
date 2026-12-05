import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  clearDailyDuelState,
  loadDailyDuelState,
  saveDailyDuelState,
  type DuelOutcome,
} from '../services/storage';
import {
  FALLBACK_DAILY_CLASH,
  fetchDailyClash,
  getLocalIsoDate,
  type DailyClash,
  type Direction,
  type Matchup,
} from '../services/supabase';

export type DuelStatus = 'idle' | 'playing' | 'feedback' | 'completed';
export type DuelGuess = Direction | 'TIMEOUT';

export const CARD_DURATION_MS = 5000;
export const TIMER_TICK_MS = 50;
export const FEEDBACK_DURATION_MS = 400;
export const MAX_SCORE = 10000;
export const INITIAL_COMBO = 1.0;
export const MIN_COMBO = 0.5;
export const MAX_COMBO = 1.5;
export const COMBO_STEP = 0.25;

export interface FeedbackSnapshot {
  cardIndex: number;
  guess: DuelGuess;
  outcome: DuelOutcome;
  pointsAwarded: number;
  matchup: Matchup;
}

export interface UseDailyDuelReturn {
  clash: DailyClash;
  matchups: Matchup[];
  currentMatchup: Matchup | null;
  currentCardIndex: number;
  score: number;
  comboMultiplier: number;
  results: DuelOutcome[];
  answerTimesMs: number[];
  remainingMs: number;
  status: DuelStatus;
  dataSource: 'supabase' | 'fallback';
  isHydrated: boolean;
  lastFeedback: FeedbackSnapshot | null;
  startDuel: () => void;
  submitGuess: (guess: DuelGuess) => void;
  resetDuel: () => void;
}

export function useDailyDuel(): UseDailyDuelReturn {
  const todayDate = useMemo(() => getLocalIsoDate(), []);

  const [clash, setClash] = useState<DailyClash>(FALLBACK_DAILY_CLASH);
  const [dataSource, setDataSource] = useState<'supabase' | 'fallback'>('fallback');
  const [isHydrated, setIsHydrated] = useState(false);

  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [comboMultiplier, setComboMultiplier] = useState(INITIAL_COMBO);
  const [results, setResults] = useState<DuelOutcome[]>([]);
  const [answerTimesMs, setAnswerTimesMs] = useState<number[]>([]);
  const [remainingMs, setRemainingMs] = useState(CARD_DURATION_MS);
  const [status, setStatus] = useState<DuelStatus>('idle');
  const [lastFeedback, setLastFeedback] = useState<FeedbackSnapshot | null>(null);

  const statusRef = useRef<DuelStatus>(status);
  const currentCardIndexRef = useRef(currentCardIndex);
  const scoreRef = useRef(score);
  const comboRef = useRef(comboMultiplier);
  const resultsRef = useRef(results);
  const answerTimesRef = useRef(answerTimesMs);
  const remainingMsRef = useRef(remainingMs);
  const matchupsRef = useRef<Matchup[]>(clash.matchups);
  const playDateRef = useRef<string>(todayDate);
  const feedbackTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const submittingRef = useRef(false);

  statusRef.current = status;
  currentCardIndexRef.current = currentCardIndex;
  scoreRef.current = score;
  comboRef.current = comboMultiplier;
  resultsRef.current = results;
  answerTimesRef.current = answerTimesMs;
  remainingMsRef.current = remainingMs;
  matchupsRef.current = clash.matchups;
  playDateRef.current = todayDate;

  const clearFeedbackTimeout = useCallback(() => {
    if (feedbackTimeoutRef.current !== null) {
      clearTimeout(feedbackTimeoutRef.current);
      feedbackTimeoutRef.current = null;
    }
  }, []);

  // Load today's clash from Supabase (or offline fallback) and restore saved daily progress
  useEffect(() => {
    let active = true;

    async function init() {
      const { clash: fetchedClash, source } = await fetchDailyClash(todayDate);
      if (!active) return;

      const matchups = fetchedClash.matchups;
      const saved = loadDailyDuelState(todayDate);

      setClash(fetchedClash);
      setDataSource(source);

      if (saved && matchups.length > 0) {
        const clampedIndex = Math.min(saved.currentCardIndex, matchups.length - 1);
        setCurrentCardIndex(clampedIndex);
        setScore(saved.score);
        setComboMultiplier(saved.comboMultiplier);
        setResults(saved.results.slice(0, matchups.length));
        setAnswerTimesMs(saved.answerTimesMs.slice(0, matchups.length));
        setRemainingMs(saved.completed ? 0 : CARD_DURATION_MS);
        setStatus(saved.completed ? 'completed' : 'idle');
      } else {
        setCurrentCardIndex(0);
        setScore(0);
        setComboMultiplier(INITIAL_COMBO);
        setResults([]);
        setAnswerTimesMs([]);
        setRemainingMs(CARD_DURATION_MS);
        setStatus('idle');
      }

      setIsHydrated(true);
    }

    init();

    return () => {
      active = false;
      clearFeedbackTimeout();
    };
  }, [clearFeedbackTimeout, todayDate]);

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
      const speedFactor = 0.5 + 0.5 * (clampedRemaining / CARD_DURATION_MS);
      const isEqualPopularity =
        currentMatchup.track_b.popularity === currentMatchup.track_a.popularity;
      const isCorrect =
        guess !== 'TIMEOUT' &&
        (guess === currentMatchup.correct_direction || isEqualPopularity);

      let pointsAwarded = 0;
      let nextScore = scoreRef.current;
      let nextCombo = comboRef.current;
      let outcome: DuelOutcome;

      if (isCorrect) {
        pointsAwarded = Math.round(1000 * speedFactor * comboRef.current);
        nextScore = Math.min(MAX_SCORE, scoreRef.current + pointsAwarded);
        nextCombo = Math.min(MAX_COMBO, comboRef.current + COMBO_STEP);
        outcome = 'correct';
      } else {
        pointsAwarded = 0;
        nextCombo = MIN_COMBO;
        outcome = guess === 'TIMEOUT' ? 'timeout' : 'wrong';
      }

      const nextResults = [...resultsRef.current, outcome];
      const nextAnswerTimesMs = [...answerTimesRef.current, elapsedMs];

      setScore(nextScore);
      setComboMultiplier(nextCombo);
      setResults(nextResults);
      setAnswerTimesMs(nextAnswerTimesMs);
      setLastFeedback({
        cardIndex: cardIdx,
        guess,
        outcome,
        pointsAwarded,
        matchup: currentMatchup,
      });
      setStatus('feedback');

      clearFeedbackTimeout();
      feedbackTimeoutRef.current = setTimeout(() => {
        feedbackTimeoutRef.current = null;
        const nextIndex = cardIdx + 1;
        const isCompleted = nextIndex >= matchups.length;
        const persistedCardIndex = isCompleted ? matchups.length - 1 : nextIndex;

        saveDailyDuelState({
          playDate: playDateRef.current,
          currentCardIndex: persistedCardIndex,
          score: nextScore,
          comboMultiplier: nextCombo,
          results: nextResults,
          answerTimesMs: nextAnswerTimesMs,
          completed: isCompleted,
          updatedAt: new Date().toISOString(),
        });

        submittingRef.current = false;
        setLastFeedback(null);

        if (isCompleted) {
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

  // 50ms countdown timer while playing
  useEffect(() => {
    if (status !== 'playing') return;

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
  }, [status, currentCardIndex, submitGuess]);

  const startDuel = useCallback(() => {
    if (statusRef.current !== 'idle' || clash.matchups.length === 0) return;
    submittingRef.current = false;
    setLastFeedback(null);
    setRemainingMs(CARD_DURATION_MS);
    setStatus('playing');
  }, [clash.matchups.length]);

  const resetDuel = useCallback(() => {
    clearFeedbackTimeout();
    submittingRef.current = false;
    clearDailyDuelState(playDateRef.current);
    setCurrentCardIndex(0);
    setScore(0);
    setComboMultiplier(INITIAL_COMBO);
    setResults([]);
    setAnswerTimesMs([]);
    setRemainingMs(CARD_DURATION_MS);
    setLastFeedback(null);
    setStatus('playing');
  }, [clearFeedbackTimeout]);

  const currentMatchup =
    clash.matchups.length > 0
      ? clash.matchups[Math.min(currentCardIndex, clash.matchups.length - 1)] ?? null
      : null;

  return {
    clash,
    matchups: clash.matchups,
    currentMatchup,
    currentCardIndex,
    score,
    comboMultiplier,
    results,
    answerTimesMs,
    remainingMs,
    status,
    dataSource,
    isHydrated,
    lastFeedback,
    startDuel,
    submitGuess,
    resetDuel,
  };
}
