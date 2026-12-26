import { KnowledgeDAG } from "./dag.js";
import {
  FSRS_V5_DEFAULT_WEIGHTS,
  cardRetrievability,
  cloneCard,
  createNewCard,
  fsrsReview,
  nextInterval,
} from "./fsrs_core.js";
import {
  CardState,
  Rating,
  type BacktrackItem,
  type BacktrackReason,
  type DagSchedulerConfig,
  type FsrsCard,
  type PropagationEvent,
  type QueueEntry,
  type ReviewOutcome,
} from "./types.js";

export const DEFAULT_DAG_SCHEDULER_CONFIG: DagSchedulerConfig = {
  requestRetention: 0.9,
  maximumInterval: 3650,
  gamma: 0.55,
  maxDepth: 3,
  maxBoostRatio: 0.35,
  baseImplicitFactor: 0.45,
  backtrackDepth: 4,
  weakRetrievabilityThreshold: 0.78,
  consecutiveLowTrigger: 2,
  w: FSRS_V5_DEFAULT_WEIGHTS,
};

export class DagFsrsScheduler {
  public readonly dag: KnowledgeDAG;
  public readonly config: DagSchedulerConfig;
  private readonly cards = new Map<string, FsrsCard>();
  private readonly backtrackPriority = new Map<string, BacktrackReason>();

  constructor(dag: KnowledgeDAG, config: Partial<DagSchedulerConfig> = {}, initialCards: readonly FsrsCard[] = []) {
    this.dag = dag;
    this.config = { ...DEFAULT_DAG_SCHEDULER_CONFIG, ...config };
    for (const node of dag.getAllNodes()) {
      this.cards.set(node.id, createNewCard(node.id, 0));
    }
    for (const c of initialCards) {
      if (this.cards.has(c.id)) {
        this.cards.set(c.id, cloneCard(c));
      }
    }
  }

  public getCard(nodeId: string): FsrsCard {
    const c = this.cards.get(nodeId);
    if (!c) throw new Error(`Unknown node in scheduler: ${nodeId}`);
    return cloneCard(c);
  }

  public setCard(card: FsrsCard): void {
    if (!this.cards.has(card.id)) {
      throw new Error(`Unknown node in scheduler: ${card.id}`);
    }
    this.cards.set(card.id, cloneCard(card));
  }

  public getAllCards(): FsrsCard[] {
    return this.dag.topologicalSort().map((id) => cloneCard(this.cards.get(id)!));
  }

  public getRetrievability(nodeId: string, nowDay: number): number {
    return cardRetrievability(this.getCard(nodeId), nowDay);
  }

  /**
   * Reviews a node at `nowDay` and executes graph-coupled propagation or backtracking.
   */
  public review(nodeId: string, rating: Rating, nowDay: number): ReviewOutcome {
    const prev = this.getCard(nodeId);
    const updated = fsrsReview(prev, rating, nowDay, {
      requestRetention: this.config.requestRetention,
      maximumInterval: this.config.maximumInterval,
      w: this.config.w,
    });
    this.cards.set(nodeId, updated);

    // Clear backtrack priority if user successfully recalled this prerequisite
    if (rating === Rating.Good || rating === Rating.Easy) {
      this.backtrackPriority.delete(nodeId);
    }

    let propagations: PropagationEvent[] = [];
    let backtrack: BacktrackItem[] = [];

    if (rating === Rating.Good || rating === Rating.Easy) {
      propagations = this.propagateImplicitReview(nodeId, rating, nowDay);
    } else if (
      rating === Rating.Again ||
      (rating === Rating.Hard && updated.consecutiveLow >= this.config.consecutiveLowTrigger)
    ) {
      backtrack = this.backtrackWeakPrerequisites(nodeId, nowDay);
    }

    return {
      nodeId,
      rating,
      nowDay,
      previousCard: prev,
      updatedCard: cloneCard(updated),
      propagations,
      backtrack,
    };
  }

  /**
   * Implicit Review Propagation:
   * Propagates attenuated stability gain upstream along prerequisite edges up to `maxDepth`,
   * strictly capped at `maxBoostRatio` per event and restricted to already-learned Review cards.
   */
  private propagateImplicitReview(sourceId: string, rating: Rating, nowDay: number): PropagationEvent[] {
    const alpha = rating === Rating.Easy ? 1.25 : 1.0;
    const { gamma, maxDepth, maxBoostRatio, baseImplicitFactor } = this.config;

    // Best attenuated path strength per upstream ancestor
    const bestStrength = new Map<string, { strength: number; depth: number }>();
    const queue: Array<{ id: string; depth: number; strength: number }> = [
      { id: sourceId, depth: 0, strength: alpha },
    ];

    while (queue.length > 0) {
      const { id, depth, strength } = queue.shift()!;
      if (depth >= maxDepth) continue;
      for (const { id: prereqId, weight } of this.dag.getPrerequisites(id)) {
        const nextStrength = strength * gamma * weight;
        if (nextStrength < 1e-4) continue;
        const prev = bestStrength.get(prereqId);
        if (!prev || nextStrength > prev.strength) {
          bestStrength.set(prereqId, { strength: nextStrength, depth: depth + 1 });
          queue.push({ id: prereqId, depth: depth + 1, strength: nextStrength });
        }
      }
    }

    const events: PropagationEvent[] = [];
    const sortedTargets = Array.from(bestStrength.entries()).sort(
      (a, b) => this.dag.getTopoIndex(a[0]) - this.dag.getTopoIndex(b[0]),
    );

    for (const [prereqId, info] of sortedTargets) {
      const card = this.cards.get(prereqId);
      if (!card || card.state !== CardState.Review || card.stability <= 0 || card.reps === 0) {
        continue;
      }

      const r = cardRetrievability(card, nowDay);
      // Desirable difficulty weighting: cards closer to forgetting gain more,
      // while hard cap `maxBoostRatio` guarantees stability never explodes.
      const rawRatio = baseImplicitFactor * info.strength * (1 - r + 0.15);
      const boostRatio = Math.max(0, Math.min(maxBoostRatio, rawRatio));
      if (boostRatio <= 0.005) continue;

      const oldStability = card.stability;
      const oldDue = card.due;
      const newStability = oldStability * (1 + boostRatio);
      const newInterval = nextInterval(
        newStability,
        this.config.requestRetention,
        this.config.maximumInterval,
      );
      // Defer redundant review relative to current timestamp, never pulling due earlier
      const proposedDue = nowDay + Math.max(1, Math.round(newInterval * (0.65 + 0.35 * r)));
      const newDue = Math.max(oldDue, proposedDue);

      card.stability = newStability;
      card.due = newDue;
      card.scheduledDays = Math.max(card.scheduledDays, Math.round(newDue - (card.lastReview ?? nowDay)));
      card.implicitReviews += 1;

      events.push({
        nodeId: prereqId,
        depth: info.depth,
        pathStrength: Number(info.strength.toFixed(4)),
        oldStability: Number(oldStability.toFixed(4)),
        newStability: Number(newStability.toFixed(4)),
        boostRatio: Number(boostRatio.toFixed(4)),
        oldDue,
        newDue,
      });
    }

    return events;
  }

  /**
   * Prerequisite Backtracking:
   * Inspects upstream prerequisite subgraph and surfaces weak prerequisites in strict
   * topological order (foundational root gaps first) with diagnostic reasons.
   */
  private backtrackWeakPrerequisites(sourceId: string, nowDay: number): BacktrackItem[] {
    const ancestors = this.dag.getAncestors(sourceId, this.config.backtrackDepth);
    const weak: BacktrackItem[] = [];
    const { weakRetrievabilityThreshold } = this.config;

    for (const [ancId, dist] of ancestors.entries()) {
      const card = this.cards.get(ancId)!;
      const node = this.dag.getNode(ancId)!;
      const r = cardRetrievability(card, nowDay);

      let reason: BacktrackReason | null = null;
      let diagnostic = "";

      if (card.reps === 0 || card.state === CardState.New) {
        reason = "UNSEEN_PREREQ";
        diagnostic = `前置概念「${node.label}」尚未建立记忆基线（距当前节点 ${dist} 跳）`;
      } else if (r < weakRetrievabilityThreshold) {
        reason = "LOW_RETRIEVABILITY";
        diagnostic = `前置概念「${node.label}」实时回忆率跌至 ${(r * 100).toFixed(0)}%（低于阈值 ${(weakRetrievabilityThreshold * 100).toFixed(0)}%）`;
      } else if (card.lapses > 0 && r < 0.85) {
        reason = "RECENT_LAPSE";
        diagnostic = `前置概念「${node.label}」存在遗忘记录（${card.lapses} 次）且回忆率仅 ${(r * 100).toFixed(0)}%`;
      }

      if (reason) {
        this.backtrackPriority.set(ancId, reason);
        // Pull due date to nowDay so prerequisite enters immediate queue
        if (card.due > nowDay) {
          card.due = nowDay;
        }
        weak.push({
          nodeId: ancId,
          label: node.label,
          topoIndex: this.dag.getTopoIndex(ancId),
          depth: dist,
          retrievability: Number(r.toFixed(4)),
          reason,
          diagnostic,
        });
      }
    }

    // Strict topological ordering ensures root prerequisites are repaired before intermediate ones
    weak.sort((a, b) => a.topoIndex - b.topoIndex);
    return weak;
  }

  /**
   * DAG-Aware Review Queue:
   * Returns all due cards and backtracked prerequisites ordered so foundational
   * prerequisites always precede dependent higher-order concepts.
   */
  public getQueue(nowDay: number, includeNew = false): QueueEntry[] {
    const entries: QueueEntry[] = [];
    for (const nodeId of this.dag.topologicalSort()) {
      const card = this.cards.get(nodeId)!;
      const node = this.dag.getNode(nodeId)!;
      const isBacktrack = this.backtrackPriority.has(nodeId);
      const isNew = card.state === CardState.New && card.reps === 0;

      if (isNew && !includeNew && !isBacktrack) continue;
      if (!isBacktrack && !isNew && card.due > nowDay) continue;

      entries.push({
        nodeId,
        label: node.label,
        topoIndex: this.dag.getTopoIndex(nodeId),
        depth: this.dag.getDepth(nodeId),
        retrievability: Number(cardRetrievability(card, nowDay).toFixed(4)),
        due: card.due,
        isBacktrackPriority: isBacktrack,
        backtrackReason: this.backtrackPriority.get(nodeId),
      });
    }

    // Primary key: strict topological order (prereqs strictly before dependents);
    // tie-breaker within independent branches: backtrack priority, then lowest retrievability.
    const dueSet = new Set(entries.map((e) => e.nodeId));
    const entryMap = new Map(entries.map((e) => [e.nodeId, e]));
    const inDeg = new Map<string, number>();
    const subAdj = new Map<string, string[]>();

    for (const e of entries) {
      inDeg.set(e.nodeId, 0);
      subAdj.set(e.nodeId, []);
    }
    for (const e of entries) {
      for (const anc of this.dag.getAncestors(e.nodeId).keys()) {
        if (dueSet.has(anc)) {
          subAdj.get(anc)!.push(e.nodeId);
          inDeg.set(e.nodeId, (inDeg.get(e.nodeId) ?? 0) + 1);
        }
      }
    }

    const ready = entries.filter((e) => (inDeg.get(e.nodeId) ?? 0) === 0);
    const cmpReady = (a: QueueEntry, b: QueueEntry): number => {
      if (a.isBacktrackPriority !== b.isBacktrackPriority) {
        return a.isBacktrackPriority ? -1 : 1;
      }
      if (a.retrievability !== b.retrievability) {
        return a.retrievability - b.retrievability;
      }
      return a.topoIndex - b.topoIndex;
    };
    ready.sort(cmpReady);

    const ordered: QueueEntry[] = [];
    while (ready.length > 0) {
      const cur = ready.shift()!;
      ordered.push(cur);
      for (const nxtId of subAdj.get(cur.nodeId) ?? []) {
        const d = (inDeg.get(nxtId) ?? 0) - 1;
        inDeg.set(nxtId, d);
        if (d === 0) {
          ready.push(entryMap.get(nxtId)!);
          ready.sort(cmpReady);
        }
      }
    }

    return ordered;
  }

  public getActiveBacktrackIds(): string[] {
    return Array.from(this.backtrackPriority.keys()).sort(
      (a, b) => this.dag.getTopoIndex(a) - this.dag.getTopoIndex(b),
    );
  }
}
