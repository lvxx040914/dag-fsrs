import { CardState, Rating, type FsrsCard, type FsrsParameters } from "./types.js";

/** Standard FSRS v5 19-parameter default weights (open-source FSRS-5 specification). */
export const FSRS_V5_DEFAULT_WEIGHTS: readonly number[] = Object.freeze([
  0.40255, 1.18385, 3.173, 15.69105,
  7.1949, 0.5345, 1.4604, 0.0046,
  1.54575, 0.1192, 1.01925, 1.9395,
  0.11, 0.29605, 2.2698, 0.2315,
  2.9898, 0.51655, 0.6621,
]);

export const DEFAULT_FSRS_PARAMS: FsrsParameters = {
  requestRetention: 0.9,
  maximumInterval: 3650,
  w: FSRS_V5_DEFAULT_WEIGHTS,
};

/** FSRS v5 power-law forgetting curve constants: R(S, S) = 0.9 */
const DECAY = -0.5;
const FACTOR = 19 / 81;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function createNewCard(id: string, nowDay = 0): FsrsCard {
  return {
    id,
    due: nowDay,
    stability: 0,
    difficulty: 0,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    state: CardState.New,
    lastReview: null,
    consecutiveLow: 0,
    implicitReviews: 0,
  };
}

export function cloneCard(card: FsrsCard): FsrsCard {
  return { ...card };
}

/**
 * Computes retrievability R(t, S) in [0, 1] using FSRS v5 forgetting curve:
 * R(t, S) = (1 + (19/81) * t / S)^(-0.5)
 */
export function forgettingCurve(elapsedDays: number, stability: number): number {
  if (stability <= 0) return 0;
  const t = Math.max(0, elapsedDays);
  return Math.pow(1 + (FACTOR * t) / stability, DECAY);
}

export function cardRetrievability(card: FsrsCard, nowDay: number): number {
  if (card.state === CardState.New || card.stability <= 0 || card.lastReview === null) {
    return 0;
  }
  return forgettingCurve(Math.max(0, nowDay - card.lastReview), card.stability);
}

export function nextInterval(stability: number, requestRetention: number, maximumInterval: number): number {
  const r = clamp(requestRetention, 0.7, 0.99);
  const raw = (stability / FACTOR) * (Math.pow(r, 1 / DECAY) - 1);
  return clamp(Math.round(raw), 1, maximumInterval);
}

export function initStability(rating: Rating, w: readonly number[]): number {
  return Math.max(0.1, w[rating - 1]);
}

export function initDifficulty(rating: Rating, w: readonly number[]): number {
  return clamp(w[4] - Math.exp(w[5] * (rating - 1)) + 1, 1, 10);
}

export function nextDifficulty(d: number, rating: Rating, w: readonly number[]): number {
  const deltaD = -w[6] * (rating - 3);
  const linearDamping = deltaD * ((10 - d) / 9);
  const nextD = d + linearDamping;
  const meanReverted = w[7] * initDifficulty(Rating.Easy, w) + (1 - w[7]) * nextD;
  return clamp(meanReverted, 1, 10);
}

export function nextRecallStability(
  d: number,
  s: number,
  r: number,
  rating: Rating,
  w: readonly number[],
): number {
  const hardPenalty = rating === Rating.Hard ? w[15] : 1;
  const easyBonus = rating === Rating.Easy ? w[16] : 1;
  const factor =
    Math.exp(w[8]) *
    (11 - d) *
    Math.pow(Math.max(0.1, s), -w[9]) *
    (Math.exp(w[10] * (1 - r)) - 1) *
    hardPenalty *
    easyBonus;
  return Math.max(0.1, s * (factor + 1));
}

export function nextForgetStability(
  d: number,
  s: number,
  r: number,
  w: readonly number[],
): number {
  const raw =
    w[11] *
    Math.pow(d, -w[12]) *
    (Math.pow(Math.max(0.1, s) + 1, w[13]) - 1) *
    Math.exp(w[14] * (1 - r));
  return clamp(raw, 0.1, Math.max(0.1, s));
}

export function shortTermStability(s: number, rating: Rating, w: readonly number[]): number {
  return Math.max(0.1, s * Math.exp(w[17] * (rating - 3 + w[18])));
}

/**
 * Pure FSRS v5 single-card review transition.
 */
export function fsrsReview(
  card: FsrsCard,
  rating: Rating,
  nowDay: number,
  params: FsrsParameters = DEFAULT_FSRS_PARAMS,
): FsrsCard {
  const w = params.w;
  const next = cloneCard(card);
  const elapsed = card.lastReview === null ? 0 : Math.max(0, nowDay - card.lastReview);
  next.elapsedDays = elapsed;
  next.lastReview = nowDay;
  next.reps = card.reps + 1;

  if (rating === Rating.Again || rating === Rating.Hard) {
    next.consecutiveLow = card.consecutiveLow + 1;
  } else {
    next.consecutiveLow = 0;
  }

  if (card.state === CardState.New || card.stability <= 0) {
    next.difficulty = initDifficulty(rating, w);
    next.stability = initStability(rating, w);
    if (rating === Rating.Again) {
      next.lapses = card.lapses + 1;
      next.state = CardState.Relearning;
      next.scheduledDays = 1;
    } else {
      next.state = CardState.Review;
      next.scheduledDays = nextInterval(next.stability, params.requestRetention, params.maximumInterval);
    }
    next.due = nowDay + next.scheduledDays;
    return next;
  }

  const r = forgettingCurve(elapsed, card.stability);
  next.difficulty = nextDifficulty(card.difficulty, rating, w);

  if (elapsed < 1) {
    next.stability = shortTermStability(card.stability, rating, w);
  } else if (rating === Rating.Again) {
    next.stability = nextForgetStability(card.difficulty, card.stability, r, w);
  } else {
    next.stability = nextRecallStability(card.difficulty, card.stability, r, rating, w);
  }

  if (rating === Rating.Again) {
    next.lapses = card.lapses + 1;
    next.state = CardState.Relearning;
    next.scheduledDays = 1;
  } else {
    next.state = CardState.Review;
    next.scheduledDays = nextInterval(next.stability, params.requestRetention, params.maximumInterval);
  }

  next.due = nowDay + next.scheduledDays;
  return next;
}
