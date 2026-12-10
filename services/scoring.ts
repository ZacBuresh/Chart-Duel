export const CARD_DURATION_MS = 10000;
export const DEFAULT_DECK_SIZE = 10;
export const MAX_SCORE = 10000;

export const INITIAL_COMBO = 1.0;
export const MIN_COMBO = 1.0;
export const MAX_COMBO = 1.2;
export const COMBO_STEP = 0.1;

/**
 * Minimum fraction of base card points awarded for a correct answer right at
 * the 10-second buzzer. The remaining (1 - SPEED_FLOOR) scales linearly with
 * remaining time so accuracy stays primary while fast calls still earn a clear edge.
 */
export const SPEED_FLOOR = 0.7;

export type RankGrade = 'S' | 'A' | 'B' | 'C' | 'D' | 'F';

export const RANK_THRESHOLDS = {
  /** S-Rank also requires a flawless run (all cards answered correctly). */
  S: 8000,
  A: 7000,
  B: 5400,
  C: 3600,
  D: 2000,
} as const;

export function roundCombo(combo: number): number {
  return Math.round(combo * 100) / 100;
}

export function clampCombo(combo: number): number {
  return roundCombo(Math.max(MIN_COMBO, Math.min(MAX_COMBO, combo)));
}

/**
 * Sum of combo multipliers across a flawless run of `totalCards` cards
 * (e.g. 1.0 + 1.1 + 1.2 * 8 = 11.7 for a standard 10-card daily deck).
 */
export function getMaxComboSum(totalCards: number = DEFAULT_DECK_SIZE): number {
  const count = Math.max(1, Math.floor(totalCards));
  let combo = INITIAL_COMBO;
  let sum = 0;

  for (let i = 0; i < count; i += 1) {
    sum += combo;
    combo = Math.min(MAX_COMBO, roundCombo(combo + COMBO_STEP));
  }

  return roundCombo(sum);
}

/**
 * Unmultiplied maximum points for a single card so that a flawless instant run
 * across `totalCards` reaches exactly MAX_SCORE (10,000) without an early cap.
 */
export function getBaseCardPoints(totalCards: number = DEFAULT_DECK_SIZE): number {
  return MAX_SCORE / getMaxComboSum(totalCards);
}

export interface CardScoreInput {
  isCorrect: boolean;
  remainingMs: number;
  comboMultiplier: number;
  currentScore: number;
  totalCards?: number;
}

export interface CardScoreResult {
  pointsAwarded: number;
  nextScore: number;
  nextCombo: number;
}

export function calculateCardScore({
  isCorrect,
  remainingMs,
  comboMultiplier,
  currentScore,
  totalCards = DEFAULT_DECK_SIZE,
}: CardScoreInput): CardScoreResult {
  if (!isCorrect) {
    return {
      pointsAwarded: 0,
      nextScore: currentScore,
      nextCombo: MIN_COMBO,
    };
  }

  const clampedRemaining = Math.max(0, Math.min(CARD_DURATION_MS, remainingMs));
  const speedFactor = SPEED_FLOOR + (1 - SPEED_FLOOR) * (clampedRemaining / CARD_DURATION_MS);
  const effectiveCombo = clampCombo(comboMultiplier);
  const rawPoints = Math.round(getBaseCardPoints(totalCards) * speedFactor * effectiveCombo);
  const remainingHeadroom = Math.max(0, MAX_SCORE - currentScore);
  const pointsAwarded = Math.min(rawPoints, remainingHeadroom);
  const nextScore = currentScore + pointsAwarded;
  const nextCombo = clampCombo(effectiveCombo + COMBO_STEP);

  return {
    pointsAwarded,
    nextScore,
    nextCombo,
  };
}

export function getRankGrade(
  score: number,
  correctCount?: number,
  totalCards?: number
): RankGrade {
  const hasAccuracyInfo =
    typeof correctCount === 'number' &&
    typeof totalCards === 'number' &&
    totalCards > 0;
  const isFlawless = hasAccuracyInfo ? correctCount >= totalCards : true;

  if (score >= RANK_THRESHOLDS.S && isFlawless) return 'S';
  if (score >= RANK_THRESHOLDS.A) return 'A';
  if (score >= RANK_THRESHOLDS.B) return 'B';
  if (score >= RANK_THRESHOLDS.C) return 'C';
  if (score >= RANK_THRESHOLDS.D) return 'D';
  return 'F';
}

// ============================================================================
// Chart Run — Infinite Survival (Start 3 Hearts, Max 5 w/ Surprise Gold Hearts)
// ============================================================================

export const CHART_RUN_STARTING_HEARTS = 3;
export const CHART_RUN_MAX_HEARTS = 5;
export const CHART_RUN_CORRECT_TO_HEAL = 5;

export interface ChartRunGuessInput {
  isCorrect: boolean;
  hearts: number;
  heartRecoveryProgress: number;
  score: number;
  currentStreak: number;
  bestStreak: number;
  heartsRestored: number;
}

export interface ChartRunGuessResult {
  nextHearts: number;
  nextHeartRecoveryProgress: number;
  nextScore: number;
  nextStreak: number;
  nextBestStreak: number;
  nextHeartsRestored: number;
  heartLost: boolean;
  heartRestored: boolean;
  goldenHeartEarned: boolean;
  goldenHeartLost: boolean;
  isGameOver: boolean;
}

export function applyChartRunGuess(input: ChartRunGuessInput): ChartRunGuessResult {
  const clampedHearts = Math.max(0, Math.min(CHART_RUN_MAX_HEARTS, Math.floor(input.hearts)));
  const clampedProgress = Math.max(
    0,
    Math.min(CHART_RUN_CORRECT_TO_HEAL - 1, Math.floor(input.heartRecoveryProgress))
  );

  if (!input.isCorrect) {
    const nextHearts = Math.max(0, clampedHearts - 1);
    const goldenHeartLost = clampedHearts > CHART_RUN_STARTING_HEARTS;
    // Preserve heartRecoveryProgress when dropping into or within base hearts (<3),
    // and reset when popping a bonus golden heart (>3) so regaining a gold heart takes 5 clean calls.
    const nextProgress =
      nextHearts <= 0 ? 0 : clampedHearts > CHART_RUN_STARTING_HEARTS ? 0 : clampedProgress;

    return {
      nextHearts,
      nextHeartRecoveryProgress: nextProgress,
      nextScore: input.score,
      nextStreak: 0,
      nextBestStreak: input.bestStreak,
      nextHeartsRestored: input.heartsRestored,
      heartLost: true,
      heartRestored: false,
      goldenHeartEarned: false,
      goldenHeartLost,
      isGameOver: nextHearts <= 0,
    };
  }

  const nextScore = input.score + 1;
  const nextStreak = input.currentStreak + 1;
  const nextBestStreak = Math.max(input.bestStreak, nextStreak);

  if (clampedHearts < CHART_RUN_MAX_HEARTS) {
    const incremented = clampedProgress + 1;
    if (incremented >= CHART_RUN_CORRECT_TO_HEAL) {
      const nextHearts = Math.min(CHART_RUN_MAX_HEARTS, clampedHearts + 1);
      return {
        nextHearts,
        nextHeartRecoveryProgress: 0,
        nextScore,
        nextStreak,
        nextBestStreak,
        nextHeartsRestored: input.heartsRestored + 1,
        heartLost: false,
        heartRestored: true,
        goldenHeartEarned: nextHearts > CHART_RUN_STARTING_HEARTS,
        goldenHeartLost: false,
        isGameOver: false,
      };
    }

    return {
      nextHearts: clampedHearts,
      nextHeartRecoveryProgress: incremented,
      nextScore,
      nextStreak,
      nextBestStreak,
      nextHeartsRestored: input.heartsRestored,
      heartLost: false,
      heartRestored: false,
      goldenHeartEarned: false,
      goldenHeartLost: false,
      isGameOver: false,
    };
  }

  return {
    nextHearts: clampedHearts,
    nextHeartRecoveryProgress: 0,
    nextScore,
    nextStreak,
    nextBestStreak,
    nextHeartsRestored: input.heartsRestored,
    heartLost: false,
    heartRestored: false,
    goldenHeartEarned: false,
    goldenHeartLost: false,
    isGameOver: false,
  };
}
