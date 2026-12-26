export declare enum Rating {
    Again = 1,
    Hard = 2,
    Good = 3,
    Easy = 4
}
export declare enum CardState {
    New = 0,
    Learning = 1,
    Review = 2,
    Relearning = 3
}
export interface KnowledgeNode {
    id: string;
    label: string;
    domain?: string;
    difficultyBias?: number;
    metadata?: Record<string, unknown>;
}
export interface PrerequisiteEdge {
    /** Prerequisite (foundational) node ID */
    from: string;
    /** Dependent (higher-order) node ID */
    to: string;
    /** Coupling strength in (0, 1] */
    weight: number;
}
export interface FsrsParameters {
    requestRetention: number;
    maximumInterval: number;
    w: readonly number[];
}
export interface FsrsCard {
    id: string;
    /** Day index (floating-point days since epoch 0, or unix days) */
    due: number;
    stability: number;
    difficulty: number;
    elapsedDays: number;
    scheduledDays: number;
    reps: number;
    lapses: number;
    state: CardState;
    lastReview: number | null;
    /** Consecutive Again/Hard counter for prerequisite backtracking */
    consecutiveLow: number;
    /** Count of implicit stability boosts received from descendants */
    implicitReviews: number;
}
export interface DagSchedulerConfig {
    /** Target retention in (0.7, 0.99), default 0.90 */
    requestRetention: number;
    /** Maximum interval in days, default 3650 */
    maximumInterval: number;
    /** Multi-hop attenuation factor gamma in (0, 1], default 0.55 */
    gamma: number;
    /** Maximum upstream propagation hops, default 3 */
    maxDepth: number;
    /** Hard upper bound on fractional stability boost per implicit review, default 0.35 */
    maxBoostRatio: number;
    /** Base multiplier converting path strength into stability boost, default 0.45 */
    baseImplicitFactor: number;
    /** Upstream scan depth for prerequisite backtracking, default 4 */
    backtrackDepth: number;
    /** Retrievability threshold below which an ancestor is flagged weak, default 0.78 */
    weakRetrievabilityThreshold: number;
    /** Consecutive Hard/Again count that also triggers backtracking on Hard, default 2 */
    consecutiveLowTrigger: number;
    /** FSRS v5 19-parameter weight vector */
    w: readonly number[];
}
export interface PropagationEvent {
    nodeId: string;
    depth: number;
    pathStrength: number;
    oldStability: number;
    newStability: number;
    boostRatio: number;
    oldDue: number;
    newDue: number;
}
export type BacktrackReason = "UNSEEN_PREREQ" | "LOW_RETRIEVABILITY" | "RECENT_LAPSE";
export interface BacktrackItem {
    nodeId: string;
    label: string;
    topoIndex: number;
    depth: number;
    retrievability: number;
    reason: BacktrackReason;
    diagnostic: string;
}
export interface ReviewOutcome {
    nodeId: string;
    rating: Rating;
    nowDay: number;
    previousCard: FsrsCard;
    updatedCard: FsrsCard;
    propagations: PropagationEvent[];
    backtrack: BacktrackItem[];
}
export interface QueueEntry {
    nodeId: string;
    label: string;
    topoIndex: number;
    depth: number;
    retrievability: number;
    due: number;
    isBacktrackPriority: boolean;
    backtrackReason?: BacktrackReason;
}
export interface SimulationConfig {
    seed: number;
    days: number;
    requestRetention: number;
    dailyNewLimit: number;
    dailyReviewCap: number;
    /** Cognitive strength of prerequisite reinforcement when reviewing dependents */
    trueImplicitCoupling: number;
    /** Penalty factor when attempting a node with weak prerequisites */
    prereqPenaltyLambda: number;
    schedulerOverrides?: Partial<DagSchedulerConfig>;
}
export interface DailyMetricPoint {
    day: number;
    reviews: number;
    cumulativeReviews: number;
    avgRetrievability: number;
    lapses: number;
}
export interface PolicySimulationResult {
    policy: "vanilla-fsrs" | "dag-fsrs";
    totalReviews: number;
    totalLapses: number;
    avgTrueRetrievability: number;
    highTierFirstLapseRate: number;
    implicitPropagations: number;
    backtrackTriggers: number;
    series: DailyMetricPoint[];
}
export interface SimulationComparison {
    seed: number;
    days: number;
    nodeCount: number;
    edgeCount: number;
    requestRetention: number;
    vanilla: PolicySimulationResult;
    dagFsrs: PolicySimulationResult;
    reviewsSavedCount: number;
    reviewsSavedPct: number;
    highTierLapseReductionPct: number;
    retrievabilityDelta: number;
}
