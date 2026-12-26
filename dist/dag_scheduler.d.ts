import { KnowledgeDAG } from "./dag.js";
import { Rating, type DagSchedulerConfig, type FsrsCard, type QueueEntry, type ReviewOutcome } from "./types.js";
export declare const DEFAULT_DAG_SCHEDULER_CONFIG: DagSchedulerConfig;
export declare class DagFsrsScheduler {
    readonly dag: KnowledgeDAG;
    readonly config: DagSchedulerConfig;
    private readonly cards;
    private readonly backtrackPriority;
    constructor(dag: KnowledgeDAG, config?: Partial<DagSchedulerConfig>, initialCards?: readonly FsrsCard[]);
    getCard(nodeId: string): FsrsCard;
    setCard(card: FsrsCard): void;
    getAllCards(): FsrsCard[];
    getRetrievability(nodeId: string, nowDay: number): number;
    /**
     * Reviews a node at `nowDay` and executes graph-coupled propagation or backtracking.
     */
    review(nodeId: string, rating: Rating, nowDay: number): ReviewOutcome;
    /**
     * Implicit Review Propagation:
     * Propagates attenuated stability gain upstream along prerequisite edges up to `maxDepth`,
     * strictly capped at `maxBoostRatio` per event and restricted to already-learned Review cards.
     */
    private propagateImplicitReview;
    /**
     * Prerequisite Backtracking:
     * Inspects upstream prerequisite subgraph and surfaces weak prerequisites in strict
     * topological order (foundational root gaps first) with diagnostic reasons.
     */
    private backtrackWeakPrerequisites;
    /**
     * DAG-Aware Review Queue:
     * Returns all due cards and backtracked prerequisites ordered so foundational
     * prerequisites always precede dependent higher-order concepts.
     */
    getQueue(nowDay: number, includeNew?: boolean): QueueEntry[];
    getActiveBacktrackIds(): string[];
}
