import { Rating, type FsrsCard, type FsrsParameters } from "./types.js";
/** Standard FSRS v5 19-parameter default weights (open-source FSRS-5 specification). */
export declare const FSRS_V5_DEFAULT_WEIGHTS: readonly number[];
export declare const DEFAULT_FSRS_PARAMS: FsrsParameters;
export declare function clamp(value: number, min: number, max: number): number;
export declare function createNewCard(id: string, nowDay?: number): FsrsCard;
export declare function cloneCard(card: FsrsCard): FsrsCard;
/**
 * Computes retrievability R(t, S) in [0, 1] using FSRS v5 forgetting curve:
 * R(t, S) = (1 + (19/81) * t / S)^(-0.5)
 */
export declare function forgettingCurve(elapsedDays: number, stability: number): number;
export declare function cardRetrievability(card: FsrsCard, nowDay: number): number;
export declare function nextInterval(stability: number, requestRetention: number, maximumInterval: number): number;
export declare function initStability(rating: Rating, w: readonly number[]): number;
export declare function initDifficulty(rating: Rating, w: readonly number[]): number;
export declare function nextDifficulty(d: number, rating: Rating, w: readonly number[]): number;
export declare function nextRecallStability(d: number, s: number, r: number, rating: Rating, w: readonly number[]): number;
export declare function nextForgetStability(d: number, s: number, r: number, w: readonly number[]): number;
export declare function shortTermStability(s: number, rating: Rating, w: readonly number[]): number;
/**
 * Pure FSRS v5 single-card review transition.
 */
export declare function fsrsReview(card: FsrsCard, rating: Rating, nowDay: number, params?: FsrsParameters): FsrsCard;
