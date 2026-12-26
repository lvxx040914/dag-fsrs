import { KnowledgeDAG } from "./dag.js";
import { DagFsrsScheduler } from "./dag_scheduler.js";
import {
  FSRS_V5_DEFAULT_WEIGHTS,
  clamp,
  createNewCard,
  forgettingCurve,
  fsrsReview,
  initDifficulty,
  initStability,
  nextDifficulty,
  nextForgetStability,
  nextRecallStability,
} from "./fsrs_core.js";
import {
  CardState,
  Rating,
  type DailyMetricPoint,
  type FsrsCard,
  type PolicySimulationResult,
  type SimulationComparison,
  type SimulationConfig,
} from "./types.js";

/** Mulberry32 deterministic 32-bit PRNG for 100% reproducible Monte Carlo runs. */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEFAULT_SIMULATION_CONFIG: SimulationConfig = {
  seed: 20261226,
  days: 180,
  requestRetention: 0.9,
  dailyNewLimit: 2,
  dailyReviewCap: 45,
  trueImplicitCoupling: 0.42,
  prereqPenaltyLambda: 0.55,
};

interface LatentNodeMemory {
  stability: number;
  difficulty: number;
  lastReview: number | null;
  reps: number;
}

function createLatentModel(dag: KnowledgeDAG, rng: () => number): Map<string, LatentNodeMemory> {
  const m = new Map<string, LatentNodeMemory>();
  for (const node of dag.getAllNodes()) {
    const jitter = (rng() - 0.5) * 0.9;
    const baseD = clamp(5.2 + (node.difficultyBias ?? 0) * 2.2 + jitter, 2.0, 8.8);
    m.set(node.id, { stability: 0, difficulty: baseD, lastReview: null, reps: 0 });
  }
  return m;
}

function latentRetrievability(mem: LatentNodeMemory, day: number): number {
  if (mem.reps === 0 || mem.stability <= 0 || mem.lastReview === null) return 0;
  return forgettingCurve(Math.max(0, day - mem.lastReview), mem.stability);
}

/**
 * Computes effective recall probability of `nodeId` accounting for prerequisite coupling:
 * Weak prerequisites depress comprehension/recall on dependent high-order concepts.
 */
function effectiveRecallProbability(
  dag: KnowledgeDAG,
  latent: Map<string, LatentNodeMemory>,
  nodeId: string,
  day: number,
  prereqPenaltyLambda: number,
): number {
  const mem = latent.get(nodeId)!;
  const selfR = mem.reps === 0 ? 0.62 : latentRetrievability(mem, day);
  const prereqs = dag.getPrerequisites(nodeId);
  if (prereqs.length === 0) return clamp(selfR, 0.05, 0.995);

  let couplingFactor = 1.0;
  for (const { id: pid, weight } of prereqs) {
    const pMem = latent.get(pid)!;
    const pr = latentRetrievability(pMem, day);
    couplingFactor *= 1 - prereqPenaltyLambda * weight * (1 - pr);
  }
  return clamp(selfR * Math.max(0.25, couplingFactor), 0.05, 0.995);
}

function updateLatentAfterReview(
  dag: KnowledgeDAG,
  latent: Map<string, LatentNodeMemory>,
  nodeId: string,
  rating: Rating,
  day: number,
  trueImplicitCoupling: number,
): void {
  const mem = latent.get(nodeId)!;
  const w = FSRS_V5_DEFAULT_WEIGHTS;

  if (mem.reps === 0) {
    mem.difficulty = clamp((mem.difficulty + initDifficulty(rating, w)) / 2, 1.5, 9.5);
    mem.stability = initStability(rating, w);
  } else {
    const r = latentRetrievability(mem, day);
    mem.difficulty = nextDifficulty(mem.difficulty, rating, w);
    if (rating === Rating.Again) {
      mem.stability = nextForgetStability(mem.difficulty, mem.stability, r, w);
    } else {
      mem.stability = nextRecallStability(mem.difficulty, mem.stability, r, rating, w);
    }
  }
  mem.lastReview = day;
  mem.reps += 1;

  // Cognitive reality: successfully exercising a higher-order concept reinforces
  // its learned prerequisites in long-term memory along prerequisite edges.
  if (rating === Rating.Good || rating === Rating.Easy) {
    const alpha = rating === Rating.Easy ? 1.2 : 1.0;
    const queue: Array<{ id: string; depth: number; str: number }> = [{ id: nodeId, depth: 0, str: alpha }];
    const visited = new Set<string>([nodeId]);
    while (queue.length > 0) {
      const { id, depth, str } = queue.shift()!;
      if (depth >= 3) continue;
      for (const { id: pid, weight } of dag.getPrerequisites(id)) {
        if (visited.has(pid)) continue;
        visited.add(pid);
        const nextStr = str * 0.55 * weight;
        const pMem = latent.get(pid)!;
        if (pMem.reps > 0 && pMem.stability > 0 && pMem.lastReview !== null) {
          const pr = latentRetrievability(pMem, day);
          const gain = Math.min(0.32, trueImplicitCoupling * nextStr * (1 - pr + 0.16));
          pMem.stability = pMem.stability * (1 + gain);
          // Partial memory reactivation shifts effective recency closer to today
          pMem.lastReview = pMem.lastReview + (day - pMem.lastReview) * Math.min(0.65, 0.45 * nextStr);
        }
        queue.push({ id: pid, depth: depth + 1, str: nextStr });
      }
    }
  }
}

function sampleRating(recallProb: number, rng: () => number): Rating {
  const u = rng();
  if (u > recallProb) return Rating.Again;
  const margin = (recallProb - u) / Math.max(0.01, recallProb);
  if (margin < 0.14) return Rating.Hard;
  if (margin > 0.78) return Rating.Easy;
  return Rating.Good;
}

function simulateSinglePolicy(
  dag: KnowledgeDAG,
  policy: "vanilla-fsrs" | "dag-fsrs",
  cfg: SimulationConfig,
): PolicySimulationResult {
  const rng = createSeededRng(cfg.seed);
  const latent = createLatentModel(dag, rng);
  const topoOrder = dag.topologicalSort();

  // Vanilla FSRS uses independent cards & plain due-date ordering;
  // DAG-FSRS uses DagFsrsScheduler with implicit propagation & prerequisite backtracking.
  const vanillaCards = new Map<string, FsrsCard>();
  for (const id of topoOrder) vanillaCards.set(id, createNewCard(id, 0));

  const dagSched = new DagFsrsScheduler(dag, {
    requestRetention: cfg.requestRetention,
    ...(cfg.schedulerOverrides ?? {}),
  });

  // Independent learner exposure order:
  // Vanilla learners frequently introduce concepts by domain/chapter order (non-topological interleaving),
  // whereas DAG-FSRS enforces topological readiness.
  const vanillaIntroOrder = [...topoOrder].sort((a, b) => {
    const na = dag.getNode(a)!;
    const nb = dag.getNode(b)!;
    const da = (na.domain ?? "") + ":" + a;
    const db = (nb.domain ?? "") + ":" + b;
    return da.localeCompare(db);
  });

  const introList = policy === "dag-fsrs" ? topoOrder : vanillaIntroOrder;
  let introCursor = 0;

  let totalReviews = 0;
  let totalLapses = 0;
  let implicitPropagations = 0;
  let backtrackTriggers = 0;
  let highTierFirstAttempts = 0;
  let highTierFirstLapses = 0;
  const seenHighTier = new Set<string>();
  const series: DailyMetricPoint[] = [];

  for (let day = 1; day <= cfg.days; day++) {
    let dayReviews = 0;
    let dayLapses = 0;

    // 1. Due / prioritized reviews
    const queueIds: string[] = [];
    if (policy === "dag-fsrs") {
      const q = dagSched.getQueue(day, false);
      for (const item of q) queueIds.push(item.nodeId);
    } else {
      const due = Array.from(vanillaCards.values())
        .filter((c) => c.reps > 0 && c.due <= day)
        .sort((a, b) => a.due - b.due || a.id.localeCompare(b.id));
      for (const c of due) queueIds.push(c.id);
    }

    for (const nodeId of queueIds) {
      if (dayReviews >= cfg.dailyReviewCap) break;
      const pRecall = effectiveRecallProbability(dag, latent, nodeId, day, cfg.prereqPenaltyLambda);
      const rating = sampleRating(pRecall, rng);

      if (dag.getDepth(nodeId) >= 2 && !seenHighTier.has(nodeId)) {
        seenHighTier.add(nodeId);
        highTierFirstAttempts += 1;
        if (rating === Rating.Again) highTierFirstLapses += 1;
      }

      if (policy === "dag-fsrs") {
        const res = dagSched.review(nodeId, rating, day);
        implicitPropagations += res.propagations.length;
        if (res.backtrack.length > 0) backtrackTriggers += 1;
      } else {
        const cur = vanillaCards.get(nodeId)!;
        vanillaCards.set(
          nodeId,
          fsrsReview(cur, rating, day, {
            requestRetention: cfg.requestRetention,
            maximumInterval: 3650,
            w: FSRS_V5_DEFAULT_WEIGHTS,
          }),
        );
      }

      updateLatentAfterReview(dag, latent, nodeId, rating, day, cfg.trueImplicitCoupling);
      dayReviews += 1;
      totalReviews += 1;
      if (rating === Rating.Again) {
        dayLapses += 1;
        totalLapses += 1;
      }
    }

    // 2. Introduce new cards up to dailyNewLimit
    let introduced = 0;
    while (introduced < cfg.dailyNewLimit && introCursor < introList.length && dayReviews < cfg.dailyReviewCap) {
      const nodeId = introList[introCursor++];
      const alreadySeen =
        policy === "dag-fsrs"
          ? dagSched.getCard(nodeId).state !== CardState.New
          : vanillaCards.get(nodeId)!.state !== CardState.New;
      if (alreadySeen) continue;

      const pRecall = effectiveRecallProbability(dag, latent, nodeId, day, cfg.prereqPenaltyLambda);
      const rating = sampleRating(pRecall, rng);

      if (dag.getDepth(nodeId) >= 2 && !seenHighTier.has(nodeId)) {
        seenHighTier.add(nodeId);
        highTierFirstAttempts += 1;
        if (rating === Rating.Again) highTierFirstLapses += 1;
      }

      if (policy === "dag-fsrs") {
        const res = dagSched.review(nodeId, rating, day);
        implicitPropagations += res.propagations.length;
        if (res.backtrack.length > 0) backtrackTriggers += 1;
      } else {
        const cur = vanillaCards.get(nodeId)!;
        vanillaCards.set(
          nodeId,
          fsrsReview(cur, rating, day, {
            requestRetention: cfg.requestRetention,
            maximumInterval: 3650,
            w: FSRS_V5_DEFAULT_WEIGHTS,
          }),
        );
      }

      updateLatentAfterReview(dag, latent, nodeId, rating, day, cfg.trueImplicitCoupling);
      introduced += 1;
      dayReviews += 1;
      totalReviews += 1;
      if (rating === Rating.Again) {
        dayLapses += 1;
        totalLapses += 1;
      }
    }

    // Measure true average retrievability across all learned nodes
    let sumR = 0;
    let learnedCnt = 0;
    for (const mem of latent.values()) {
      if (mem.reps > 0) {
        sumR += latentRetrievability(mem, day);
        learnedCnt += 1;
      }
    }
    const avgR = learnedCnt > 0 ? sumR / learnedCnt : 0;

    series.push({
      day,
      reviews: dayReviews,
      cumulativeReviews: totalReviews,
      avgRetrievability: Number(avgR.toFixed(4)),
      lapses: dayLapses,
    });
  }

  // Average true retrievability over mature steady-state window (days 31..days)
  const steadySlice = series.slice(Math.min(30, Math.floor(series.length / 4)));
  const avgTrueR =
    steadySlice.reduce((acc, pt) => acc + pt.avgRetrievability, 0) / Math.max(1, steadySlice.length);

  const firstLapseRate =
    highTierFirstAttempts > 0 ? highTierFirstLapses / highTierFirstAttempts : 0;

  return {
    policy,
    totalReviews,
    totalLapses,
    avgTrueRetrievability: Number(avgTrueR.toFixed(4)),
    highTierFirstLapseRate: Number(firstLapseRate.toFixed(4)),
    implicitPropagations,
    backtrackTriggers,
    series,
  };
}

/**
 * Runs a deterministic head-to-head Monte Carlo benchmark comparing Vanilla FSRS
 * against DAG-FSRS on the same knowledge graph and identical PRNG seed.
 */
export function runMonteCarloComparison(
  dag: KnowledgeDAG,
  overrides: Partial<SimulationConfig> = {},
): SimulationComparison {
  const cfg: SimulationConfig = { ...DEFAULT_SIMULATION_CONFIG, ...overrides };
  const vanilla = simulateSinglePolicy(dag, "vanilla-fsrs", cfg);
  const dagFsrs = simulateSinglePolicy(dag, "dag-fsrs", cfg);

  const savedCount = vanilla.totalReviews - dagFsrs.totalReviews;
  const savedPct = vanilla.totalReviews > 0 ? (savedCount / vanilla.totalReviews) * 100 : 0;
  const lapseDeltaPct =
    vanilla.highTierFirstLapseRate > 0
      ? ((vanilla.highTierFirstLapseRate - dagFsrs.highTierFirstLapseRate) /
          vanilla.highTierFirstLapseRate) *
        100
      : 0;

  return {
    seed: cfg.seed,
    days: cfg.days,
    nodeCount: dag.size(),
    edgeCount: dag.edgeCount(),
    requestRetention: cfg.requestRetention,
    vanilla,
    dagFsrs,
    reviewsSavedCount: savedCount,
    reviewsSavedPct: Number(savedPct.toFixed(2)),
    highTierLapseReductionPct: Number(lapseDeltaPct.toFixed(2)),
    retrievabilityDelta: Number(
      (dagFsrs.avgTrueRetrievability - vanilla.avgTrueRetrievability).toFixed(4),
    ),
  };
}
