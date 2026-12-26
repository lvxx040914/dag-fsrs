"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var index_exports = {};
__export(index_exports, {
  CardState: () => CardState,
  CycleError: () => CycleError,
  DEFAULT_DAG_SCHEDULER_CONFIG: () => DEFAULT_DAG_SCHEDULER_CONFIG,
  DEFAULT_FSRS_PARAMS: () => DEFAULT_FSRS_PARAMS,
  DEFAULT_SIMULATION_CONFIG: () => DEFAULT_SIMULATION_CONFIG,
  DagFsrsScheduler: () => DagFsrsScheduler,
  FSRS_V5_DEFAULT_WEIGHTS: () => FSRS_V5_DEFAULT_WEIGHTS,
  KnowledgeDAG: () => KnowledgeDAG,
  Rating: () => Rating,
  SAMPLE_EDGES: () => SAMPLE_EDGES,
  SAMPLE_NODES: () => SAMPLE_NODES,
  cardRetrievability: () => cardRetrievability,
  cloneCard: () => cloneCard,
  createNewCard: () => createNewCard,
  createSampleKnowledgeDAG: () => createSampleKnowledgeDAG,
  createSeededRng: () => createSeededRng,
  forgettingCurve: () => forgettingCurve,
  fsrsReview: () => fsrsReview,
  initDifficulty: () => initDifficulty,
  initStability: () => initStability,
  nextDifficulty: () => nextDifficulty,
  nextForgetStability: () => nextForgetStability,
  nextInterval: () => nextInterval,
  nextRecallStability: () => nextRecallStability,
  runMonteCarloComparison: () => runMonteCarloComparison,
  shortTermStability: () => shortTermStability
});
module.exports = __toCommonJS(index_exports);

// src/types.ts
var Rating = /* @__PURE__ */ ((Rating2) => {
  Rating2[Rating2["Again"] = 1] = "Again";
  Rating2[Rating2["Hard"] = 2] = "Hard";
  Rating2[Rating2["Good"] = 3] = "Good";
  Rating2[Rating2["Easy"] = 4] = "Easy";
  return Rating2;
})(Rating || {});
var CardState = /* @__PURE__ */ ((CardState2) => {
  CardState2[CardState2["New"] = 0] = "New";
  CardState2[CardState2["Learning"] = 1] = "Learning";
  CardState2[CardState2["Review"] = 2] = "Review";
  CardState2[CardState2["Relearning"] = 3] = "Relearning";
  return CardState2;
})(CardState || {});

// src/dag.ts
var CycleError = class extends Error {
  cyclePath;
  constructor(cyclePath) {
    super(`Cycle detected in knowledge graph: ${cyclePath.join(" -> ")}`);
    this.name = "CycleError";
    this.cyclePath = cyclePath;
  }
};
var KnowledgeDAG = class {
  nodes = /* @__PURE__ */ new Map();
  outEdges = /* @__PURE__ */ new Map();
  inEdges = /* @__PURE__ */ new Map();
  cachedTopo = null;
  cachedTopoIndex = null;
  cachedDepths = null;
  constructor(nodes = [], edges = []) {
    for (const n of nodes) {
      this.addNode(n);
    }
    for (const e of edges) {
      this.addEdge(e.from, e.to, e.weight);
    }
    this.validateAcyclic();
  }
  addNode(node) {
    if (!node.id || !node.id.trim()) {
      throw new Error("Node id must be a non-empty string");
    }
    if (this.nodes.has(node.id)) {
      throw new Error(`Duplicate node id: ${node.id}`);
    }
    this.nodes.set(node.id, { ...node });
    this.outEdges.set(node.id, /* @__PURE__ */ new Map());
    this.inEdges.set(node.id, /* @__PURE__ */ new Map());
    this.invalidateCache();
  }
  addEdge(from, to, weight = 0.8) {
    if (!this.nodes.has(from)) {
      throw new Error(`Unknown prerequisite node: ${from}`);
    }
    if (!this.nodes.has(to)) {
      throw new Error(`Unknown dependent node: ${to}`);
    }
    if (from === to) {
      throw new CycleError([from, to]);
    }
    if (!Number.isFinite(weight) || weight <= 0 || weight > 1) {
      throw new Error(`Edge weight must be in (0, 1], got ${weight} for ${from} -> ${to}`);
    }
    this.outEdges.get(from).set(to, weight);
    this.inEdges.get(to).set(from, weight);
    this.invalidateCache();
    try {
      this.validateAcyclic();
    } catch (err) {
      this.outEdges.get(from).delete(to);
      this.inEdges.get(to).delete(from);
      this.invalidateCache();
      throw err;
    }
  }
  invalidateCache() {
    this.cachedTopo = null;
    this.cachedTopoIndex = null;
    this.cachedDepths = null;
  }
  getNode(id) {
    return this.nodes.get(id);
  }
  getAllNodes() {
    return Array.from(this.nodes.values());
  }
  getAllEdges() {
    const list = [];
    for (const [from, targets] of this.outEdges.entries()) {
      for (const [to, weight] of targets.entries()) {
        list.push({ from, to, weight });
      }
    }
    return list;
  }
  size() {
    return this.nodes.size;
  }
  edgeCount() {
    let total = 0;
    for (const targets of this.outEdges.values()) {
      total += targets.size;
    }
    return total;
  }
  /** Direct prerequisites of `id` (incoming edges: prereq -> id) */
  getPrerequisites(id) {
    const m = this.inEdges.get(id);
    if (!m) return [];
    return Array.from(m.entries()).map(([pid, weight]) => ({ id: pid, weight }));
  }
  /** Direct dependents of `id` (outgoing edges: id -> dependent) */
  getDependents(id) {
    const m = this.outEdges.get(id);
    if (!m) return [];
    return Array.from(m.entries()).map(([cid, weight]) => ({ id: cid, weight }));
  }
  /**
   * Validates acyclicity using deterministic 3-color DFS and throws a CycleError
   * containing the exact cycle node path when a cycle exists.
   */
  validateAcyclic() {
    const state = /* @__PURE__ */ new Map();
    const stack = [];
    const dfs = (u) => {
      state.set(u, 1);
      stack.push(u);
      const neighbors = Array.from(this.outEdges.get(u)?.keys() ?? []).sort();
      for (const v of neighbors) {
        const st = state.get(v) ?? 0;
        if (st === 1) {
          const idx = stack.indexOf(v);
          const cyclePath = [...stack.slice(idx), v];
          throw new CycleError(cyclePath);
        }
        if (st === 0) {
          dfs(v);
        }
      }
      stack.pop();
      state.set(u, 2);
    };
    const sortedIds = Array.from(this.nodes.keys()).sort();
    for (const id of sortedIds) {
      if ((state.get(id) ?? 0) === 0) {
        dfs(id);
      }
    }
  }
  /** Deterministic Kahn topological sort (prerequisites always precede dependents). */
  topologicalSort() {
    if (this.cachedTopo) return [...this.cachedTopo];
    const inDeg = /* @__PURE__ */ new Map();
    for (const id of this.nodes.keys()) {
      inDeg.set(id, this.inEdges.get(id).size);
    }
    const ready = Array.from(this.nodes.keys()).filter((id) => inDeg.get(id) === 0).sort();
    const order = [];
    while (ready.length > 0) {
      const u = ready.shift();
      order.push(u);
      const nexts = Array.from(this.outEdges.get(u).keys()).sort();
      for (const v of nexts) {
        const d = (inDeg.get(v) ?? 0) - 1;
        inDeg.set(v, d);
        if (d === 0) {
          let pos = 0;
          while (pos < ready.length && ready[pos] < v) pos++;
          ready.splice(pos, 0, v);
        }
      }
    }
    if (order.length !== this.nodes.size) {
      this.validateAcyclic();
      throw new CycleError(["unknown-cycle"]);
    }
    this.cachedTopo = order;
    this.cachedTopoIndex = new Map(order.map((id, idx) => [id, idx]));
    return [...order];
  }
  getTopoIndex(id) {
    if (!this.cachedTopoIndex) this.topologicalSort();
    return this.cachedTopoIndex.get(id) ?? Number.MAX_SAFE_INTEGER;
  }
  /** Longest-path topological depth from root nodes (roots have depth 0). */
  getDepth(id) {
    if (!this.cachedDepths) {
      const order = this.topologicalSort();
      const depths = /* @__PURE__ */ new Map();
      for (const u of order) {
        const prereqs = this.inEdges.get(u);
        if (prereqs.size === 0) {
          depths.set(u, 0);
        } else {
          let maxD = 0;
          for (const p of prereqs.keys()) {
            maxD = Math.max(maxD, (depths.get(p) ?? 0) + 1);
          }
          depths.set(u, maxD);
        }
      }
      this.cachedDepths = depths;
    }
    return this.cachedDepths.get(id) ?? 0;
  }
  /** All upstream prerequisite ancestors up to optional maxDepth, returning min hop distance. */
  getAncestors(id, maxDepth = Number.POSITIVE_INFINITY) {
    const visited = /* @__PURE__ */ new Map();
    const queue = [{ cur: id, dist: 0 }];
    while (queue.length > 0) {
      const { cur, dist } = queue.shift();
      if (dist >= maxDepth) continue;
      for (const prereq of this.inEdges.get(cur)?.keys() ?? []) {
        const nextDist = dist + 1;
        const prev = visited.get(prereq);
        if (prev === void 0 || nextDist < prev) {
          visited.set(prereq, nextDist);
          queue.push({ cur: prereq, dist: nextDist });
        }
      }
    }
    return visited;
  }
  /** All downstream dependent descendants up to optional maxDepth, returning min hop distance. */
  getDescendants(id, maxDepth = Number.POSITIVE_INFINITY) {
    const visited = /* @__PURE__ */ new Map();
    const queue = [{ cur: id, dist: 0 }];
    while (queue.length > 0) {
      const { cur, dist } = queue.shift();
      if (dist >= maxDepth) continue;
      for (const dep of this.outEdges.get(cur)?.keys() ?? []) {
        const nextDist = dist + 1;
        const prev = visited.get(dep);
        if (prev === void 0 || nextDist < prev) {
          visited.set(dep, nextDist);
          queue.push({ cur: dep, dist: nextDist });
        }
      }
    }
    return visited;
  }
};

// src/fsrs_core.ts
var FSRS_V5_DEFAULT_WEIGHTS = Object.freeze([
  0.40255,
  1.18385,
  3.173,
  15.69105,
  7.1949,
  0.5345,
  1.4604,
  46e-4,
  1.54575,
  0.1192,
  1.01925,
  1.9395,
  0.11,
  0.29605,
  2.2698,
  0.2315,
  2.9898,
  0.51655,
  0.6621
]);
var DEFAULT_FSRS_PARAMS = {
  requestRetention: 0.9,
  maximumInterval: 3650,
  w: FSRS_V5_DEFAULT_WEIGHTS
};
var DECAY = -0.5;
var FACTOR = 19 / 81;
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
function createNewCard(id, nowDay = 0) {
  return {
    id,
    due: nowDay,
    stability: 0,
    difficulty: 0,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    state: 0 /* New */,
    lastReview: null,
    consecutiveLow: 0,
    implicitReviews: 0
  };
}
function cloneCard(card) {
  return { ...card };
}
function forgettingCurve(elapsedDays, stability) {
  if (stability <= 0) return 0;
  const t = Math.max(0, elapsedDays);
  return Math.pow(1 + FACTOR * t / stability, DECAY);
}
function cardRetrievability(card, nowDay) {
  if (card.state === 0 /* New */ || card.stability <= 0 || card.lastReview === null) {
    return 0;
  }
  return forgettingCurve(Math.max(0, nowDay - card.lastReview), card.stability);
}
function nextInterval(stability, requestRetention, maximumInterval) {
  const r = clamp(requestRetention, 0.7, 0.99);
  const raw = stability / FACTOR * (Math.pow(r, 1 / DECAY) - 1);
  return clamp(Math.round(raw), 1, maximumInterval);
}
function initStability(rating, w) {
  return Math.max(0.1, w[rating - 1]);
}
function initDifficulty(rating, w) {
  return clamp(w[4] - Math.exp(w[5] * (rating - 1)) + 1, 1, 10);
}
function nextDifficulty(d, rating, w) {
  const deltaD = -w[6] * (rating - 3);
  const linearDamping = deltaD * ((10 - d) / 9);
  const nextD = d + linearDamping;
  const meanReverted = w[7] * initDifficulty(4 /* Easy */, w) + (1 - w[7]) * nextD;
  return clamp(meanReverted, 1, 10);
}
function nextRecallStability(d, s, r, rating, w) {
  const hardPenalty = rating === 2 /* Hard */ ? w[15] : 1;
  const easyBonus = rating === 4 /* Easy */ ? w[16] : 1;
  const factor = Math.exp(w[8]) * (11 - d) * Math.pow(Math.max(0.1, s), -w[9]) * (Math.exp(w[10] * (1 - r)) - 1) * hardPenalty * easyBonus;
  return Math.max(0.1, s * (factor + 1));
}
function nextForgetStability(d, s, r, w) {
  const raw = w[11] * Math.pow(d, -w[12]) * (Math.pow(Math.max(0.1, s) + 1, w[13]) - 1) * Math.exp(w[14] * (1 - r));
  return clamp(raw, 0.1, Math.max(0.1, s));
}
function shortTermStability(s, rating, w) {
  return Math.max(0.1, s * Math.exp(w[17] * (rating - 3 + w[18])));
}
function fsrsReview(card, rating, nowDay, params = DEFAULT_FSRS_PARAMS) {
  const w = params.w;
  const next = cloneCard(card);
  const elapsed = card.lastReview === null ? 0 : Math.max(0, nowDay - card.lastReview);
  next.elapsedDays = elapsed;
  next.lastReview = nowDay;
  next.reps = card.reps + 1;
  if (rating === 1 /* Again */ || rating === 2 /* Hard */) {
    next.consecutiveLow = card.consecutiveLow + 1;
  } else {
    next.consecutiveLow = 0;
  }
  if (card.state === 0 /* New */ || card.stability <= 0) {
    next.difficulty = initDifficulty(rating, w);
    next.stability = initStability(rating, w);
    if (rating === 1 /* Again */) {
      next.lapses = card.lapses + 1;
      next.state = 3 /* Relearning */;
      next.scheduledDays = 1;
    } else {
      next.state = 2 /* Review */;
      next.scheduledDays = nextInterval(next.stability, params.requestRetention, params.maximumInterval);
    }
    next.due = nowDay + next.scheduledDays;
    return next;
  }
  const r = forgettingCurve(elapsed, card.stability);
  next.difficulty = nextDifficulty(card.difficulty, rating, w);
  if (elapsed < 1) {
    next.stability = shortTermStability(card.stability, rating, w);
  } else if (rating === 1 /* Again */) {
    next.stability = nextForgetStability(card.difficulty, card.stability, r, w);
  } else {
    next.stability = nextRecallStability(card.difficulty, card.stability, r, rating, w);
  }
  if (rating === 1 /* Again */) {
    next.lapses = card.lapses + 1;
    next.state = 3 /* Relearning */;
    next.scheduledDays = 1;
  } else {
    next.state = 2 /* Review */;
    next.scheduledDays = nextInterval(next.stability, params.requestRetention, params.maximumInterval);
  }
  next.due = nowDay + next.scheduledDays;
  return next;
}

// src/dag_scheduler.ts
var DEFAULT_DAG_SCHEDULER_CONFIG = {
  requestRetention: 0.9,
  maximumInterval: 3650,
  gamma: 0.55,
  maxDepth: 3,
  maxBoostRatio: 0.35,
  baseImplicitFactor: 0.45,
  backtrackDepth: 4,
  weakRetrievabilityThreshold: 0.78,
  consecutiveLowTrigger: 2,
  w: FSRS_V5_DEFAULT_WEIGHTS
};
var DagFsrsScheduler = class {
  dag;
  config;
  cards = /* @__PURE__ */ new Map();
  backtrackPriority = /* @__PURE__ */ new Map();
  constructor(dag, config = {}, initialCards = []) {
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
  getCard(nodeId) {
    const c = this.cards.get(nodeId);
    if (!c) throw new Error(`Unknown node in scheduler: ${nodeId}`);
    return cloneCard(c);
  }
  setCard(card) {
    if (!this.cards.has(card.id)) {
      throw new Error(`Unknown node in scheduler: ${card.id}`);
    }
    this.cards.set(card.id, cloneCard(card));
  }
  getAllCards() {
    return this.dag.topologicalSort().map((id) => cloneCard(this.cards.get(id)));
  }
  getRetrievability(nodeId, nowDay) {
    return cardRetrievability(this.getCard(nodeId), nowDay);
  }
  /**
   * Reviews a node at `nowDay` and executes graph-coupled propagation or backtracking.
   */
  review(nodeId, rating, nowDay) {
    const prev = this.getCard(nodeId);
    const updated = fsrsReview(prev, rating, nowDay, {
      requestRetention: this.config.requestRetention,
      maximumInterval: this.config.maximumInterval,
      w: this.config.w
    });
    this.cards.set(nodeId, updated);
    if (rating === 3 /* Good */ || rating === 4 /* Easy */) {
      this.backtrackPriority.delete(nodeId);
    }
    let propagations = [];
    let backtrack = [];
    if (rating === 3 /* Good */ || rating === 4 /* Easy */) {
      propagations = this.propagateImplicitReview(nodeId, rating, nowDay);
    } else if (rating === 1 /* Again */ || rating === 2 /* Hard */ && updated.consecutiveLow >= this.config.consecutiveLowTrigger) {
      backtrack = this.backtrackWeakPrerequisites(nodeId, nowDay);
    }
    return {
      nodeId,
      rating,
      nowDay,
      previousCard: prev,
      updatedCard: cloneCard(updated),
      propagations,
      backtrack
    };
  }
  /**
   * Implicit Review Propagation:
   * Propagates attenuated stability gain upstream along prerequisite edges up to `maxDepth`,
   * strictly capped at `maxBoostRatio` per event and restricted to already-learned Review cards.
   */
  propagateImplicitReview(sourceId, rating, nowDay) {
    const alpha = rating === 4 /* Easy */ ? 1.25 : 1;
    const { gamma, maxDepth, maxBoostRatio, baseImplicitFactor } = this.config;
    const bestStrength = /* @__PURE__ */ new Map();
    const queue = [
      { id: sourceId, depth: 0, strength: alpha }
    ];
    while (queue.length > 0) {
      const { id, depth, strength } = queue.shift();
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
    const events = [];
    const sortedTargets = Array.from(bestStrength.entries()).sort(
      (a, b) => this.dag.getTopoIndex(a[0]) - this.dag.getTopoIndex(b[0])
    );
    for (const [prereqId, info] of sortedTargets) {
      const card = this.cards.get(prereqId);
      if (!card || card.state !== 2 /* Review */ || card.stability <= 0 || card.reps === 0) {
        continue;
      }
      const r = cardRetrievability(card, nowDay);
      const rawRatio = baseImplicitFactor * info.strength * (1 - r + 0.15);
      const boostRatio = Math.max(0, Math.min(maxBoostRatio, rawRatio));
      if (boostRatio <= 5e-3) continue;
      const oldStability = card.stability;
      const oldDue = card.due;
      const newStability = oldStability * (1 + boostRatio);
      const newInterval = nextInterval(
        newStability,
        this.config.requestRetention,
        this.config.maximumInterval
      );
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
        newDue
      });
    }
    return events;
  }
  /**
   * Prerequisite Backtracking:
   * Inspects upstream prerequisite subgraph and surfaces weak prerequisites in strict
   * topological order (foundational root gaps first) with diagnostic reasons.
   */
  backtrackWeakPrerequisites(sourceId, nowDay) {
    const ancestors = this.dag.getAncestors(sourceId, this.config.backtrackDepth);
    const weak = [];
    const { weakRetrievabilityThreshold } = this.config;
    for (const [ancId, dist] of ancestors.entries()) {
      const card = this.cards.get(ancId);
      const node = this.dag.getNode(ancId);
      const r = cardRetrievability(card, nowDay);
      let reason = null;
      let diagnostic = "";
      if (card.reps === 0 || card.state === 0 /* New */) {
        reason = "UNSEEN_PREREQ";
        diagnostic = `\u524D\u7F6E\u6982\u5FF5\u300C${node.label}\u300D\u5C1A\u672A\u5EFA\u7ACB\u8BB0\u5FC6\u57FA\u7EBF\uFF08\u8DDD\u5F53\u524D\u8282\u70B9 ${dist} \u8DF3\uFF09`;
      } else if (r < weakRetrievabilityThreshold) {
        reason = "LOW_RETRIEVABILITY";
        diagnostic = `\u524D\u7F6E\u6982\u5FF5\u300C${node.label}\u300D\u5B9E\u65F6\u56DE\u5FC6\u7387\u8DCC\u81F3 ${(r * 100).toFixed(0)}%\uFF08\u4F4E\u4E8E\u9608\u503C ${(weakRetrievabilityThreshold * 100).toFixed(0)}%\uFF09`;
      } else if (card.lapses > 0 && r < 0.85) {
        reason = "RECENT_LAPSE";
        diagnostic = `\u524D\u7F6E\u6982\u5FF5\u300C${node.label}\u300D\u5B58\u5728\u9057\u5FD8\u8BB0\u5F55\uFF08${card.lapses} \u6B21\uFF09\u4E14\u56DE\u5FC6\u7387\u4EC5 ${(r * 100).toFixed(0)}%`;
      }
      if (reason) {
        this.backtrackPriority.set(ancId, reason);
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
          diagnostic
        });
      }
    }
    weak.sort((a, b) => a.topoIndex - b.topoIndex);
    return weak;
  }
  /**
   * DAG-Aware Review Queue:
   * Returns all due cards and backtracked prerequisites ordered so foundational
   * prerequisites always precede dependent higher-order concepts.
   */
  getQueue(nowDay, includeNew = false) {
    const entries = [];
    for (const nodeId of this.dag.topologicalSort()) {
      const card = this.cards.get(nodeId);
      const node = this.dag.getNode(nodeId);
      const isBacktrack = this.backtrackPriority.has(nodeId);
      const isNew = card.state === 0 /* New */ && card.reps === 0;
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
        backtrackReason: this.backtrackPriority.get(nodeId)
      });
    }
    const dueSet = new Set(entries.map((e) => e.nodeId));
    const entryMap = new Map(entries.map((e) => [e.nodeId, e]));
    const inDeg = /* @__PURE__ */ new Map();
    const subAdj = /* @__PURE__ */ new Map();
    for (const e of entries) {
      inDeg.set(e.nodeId, 0);
      subAdj.set(e.nodeId, []);
    }
    for (const e of entries) {
      for (const anc of this.dag.getAncestors(e.nodeId).keys()) {
        if (dueSet.has(anc)) {
          subAdj.get(anc).push(e.nodeId);
          inDeg.set(e.nodeId, (inDeg.get(e.nodeId) ?? 0) + 1);
        }
      }
    }
    const ready = entries.filter((e) => (inDeg.get(e.nodeId) ?? 0) === 0);
    const cmpReady = (a, b) => {
      if (a.isBacktrackPriority !== b.isBacktrackPriority) {
        return a.isBacktrackPriority ? -1 : 1;
      }
      if (a.retrievability !== b.retrievability) {
        return a.retrievability - b.retrievability;
      }
      return a.topoIndex - b.topoIndex;
    };
    ready.sort(cmpReady);
    const ordered = [];
    while (ready.length > 0) {
      const cur = ready.shift();
      ordered.push(cur);
      for (const nxtId of subAdj.get(cur.nodeId) ?? []) {
        const d = (inDeg.get(nxtId) ?? 0) - 1;
        inDeg.set(nxtId, d);
        if (d === 0) {
          ready.push(entryMap.get(nxtId));
          ready.sort(cmpReady);
        }
      }
    }
    return ordered;
  }
  getActiveBacktrackIds() {
    return Array.from(this.backtrackPriority.keys()).sort(
      (a, b) => this.dag.getTopoIndex(a) - this.dag.getTopoIndex(b)
    );
  }
};

// src/sample_graph.ts
var SAMPLE_NODES = [
  // Depth 0: Foundational Axioms (8 nodes)
  { id: "real_num", label: "\u5B9E\u6570\u5B8C\u5907\u6027\u4E0E\u786E\u754C", domain: "Calculus", difficultyBias: -0.3 },
  { id: "func_map", label: "\u51FD\u6570\u6620\u5C04\u4E0E\u53CD\u51FD\u6570", domain: "Calculus", difficultyBias: -0.5 },
  { id: "trig_exp", label: "\u4E09\u89D2\u4E0E\u6307\u5BF9\u51FD\u6570", domain: "Calculus", difficultyBias: -0.4 },
  { id: "vec_space", label: "\u5411\u91CF\u4E0E\u7EBF\u6027\u7EC4\u5408", domain: "LinearAlgebra", difficultyBias: -0.2 },
  { id: "matrix_ops", label: "\u77E9\u9635\u8FD0\u7B97\u4E0E\u5206\u5757", domain: "LinearAlgebra", difficultyBias: -0.3 },
  { id: "prob_space", label: "\u6982\u7387\u7A7A\u95F4\u4E0E\u6761\u4EF6\u6982\u7387", domain: "Probability", difficultyBias: -0.2 },
  { id: "logic_set", label: "\u96C6\u5408\u4E0E\u79BB\u6563\u903B\u8F91", domain: "CS408", difficultyBias: -0.5 },
  { id: "bin_arch", label: "\u8865\u7801\u4E0E\u5B58\u50A8\u5C42\u7EA7", domain: "CS408", difficultyBias: -0.3 },
  // Depth 1: Core Mechanisms (9 nodes)
  { id: "seq_limit", label: "\u6570\u5217\u6781\u9650\u4E0E\u5939\u903C", domain: "Calculus", difficultyBias: 0 },
  { id: "func_limit", label: "\u51FD\u6570\u6781\u9650\u4E0E\u7B49\u4EF7\u65E0\u7A77\u5C0F", domain: "Calculus", difficultyBias: 0.1 },
  { id: "continuity", label: "\u8FDE\u7EED\u6027\u4E0E\u4ECB\u503C\u5B9A\u7406", domain: "Calculus", difficultyBias: 0 },
  { id: "det_rank", label: "\u884C\u5217\u5F0F\u4E0E\u77E9\u9635\u79E9", domain: "LinearAlgebra", difficultyBias: 0.1 },
  { id: "lin_eq", label: "\u7EBF\u6027\u65B9\u7A0B\u7EC4\u89E3\u7ED3\u6784", domain: "LinearAlgebra", difficultyBias: 0.1 },
  { id: "rand_var", label: "\u968F\u673A\u53D8\u91CF\u4E0E\u5206\u5E03\u51FD\u6570", domain: "Probability", difficultyBias: 0.1 },
  { id: "tree_graph", label: "\u6811\u3001\u56FE\u4E0E\u904D\u5386", domain: "CS408", difficultyBias: 0 },
  { id: "proc_thread", label: "\u8FDB\u7A0B\u4E0E\u7EBF\u7A0B\u8C03\u5EA6", domain: "CS408", difficultyBias: 0.1 },
  { id: "cache_mem", label: "Cache \u6620\u5C04\u4E0E\u66FF\u6362", domain: "CS408", difficultyBias: 0.2 },
  // Depth 2: Operators & Structural Theorems (10 nodes)
  { id: "derivative", label: "\u5BFC\u6570\u3001\u5FAE\u5206\u4E0E\u94FE\u5F0F\u6CD5\u5219", domain: "Calculus", difficultyBias: 0.1 },
  { id: "mvt", label: "\u5FAE\u5206\u4E2D\u503C\u5B9A\u7406 (Rolle/Lagrange)", domain: "Calculus", difficultyBias: 0.3 },
  { id: "indef_int", label: "\u4E0D\u5B9A\u79EF\u5206\u4E0E\u6362\u5143\u5206\u90E8", domain: "Calculus", difficultyBias: 0.2 },
  { id: "eigen", label: "\u7279\u5F81\u503C\u4E0E\u7279\u5F81\u5411\u91CF", domain: "LinearAlgebra", difficultyBias: 0.2 },
  { id: "inner_prod", label: "\u5185\u79EF\u7A7A\u95F4\u4E0E\u6B63\u4EA4\u5316", domain: "LinearAlgebra", difficultyBias: 0.2 },
  { id: "expect_var", label: "\u671F\u671B\u3001\u65B9\u5DEE\u4E0E\u534F\u65B9\u5DEE", domain: "Probability", difficultyBias: 0.2 },
  { id: "shortest_path", label: "\u6700\u77ED\u8DEF\u4E0E\u6700\u5C0F\u751F\u6210\u6811", domain: "CS408", difficultyBias: 0.2 },
  { id: "sync_deadlock", label: "\u4FE1\u53F7\u91CF\u4E0E\u6B7B\u9501\u89C4\u907F", domain: "CS408", difficultyBias: 0.3 },
  { id: "virt_mem", label: "\u9875\u8868\u3001TLB \u4E0E\u865A\u62DF\u5185\u5B58", domain: "CS408", difficultyBias: 0.3 },
  { id: "tcp_flow", label: "TCP \u53EF\u9760\u4F20\u8F93\u4E0E\u62E5\u585E\u63A7\u5236", domain: "CS408", difficultyBias: 0.3 },
  // Depth 3: Synthesis & Expansions (9 nodes)
  { id: "lhopital", label: "\u6D1B\u5FC5\u8FBE\u6CD5\u5219\u4E0E\u672A\u5B9A\u5F0F", domain: "Calculus", difficultyBias: 0.2 },
  { id: "taylor", label: "\u6CF0\u52D2\u5C55\u5F00\u4E0E\u4F69\u4E9A\u8BFA\u4F59\u9879", domain: "Calculus", difficultyBias: 0.4 },
  { id: "def_int", label: "\u5B9A\u79EF\u5206\u4E0E\u725B\u987F-\u83B1\u5E03\u5C3C\u8328", domain: "Calculus", difficultyBias: 0.2 },
  { id: "diag_sim", label: "\u76F8\u4F3C\u5BF9\u89D2\u5316\u4E0E\u5B9E\u5BF9\u79F0\u9635", domain: "LinearAlgebra", difficultyBias: 0.3 },
  { id: "quad_form", label: "\u4E8C\u6B21\u578B\u4E0E\u6B63\u5B9A\u5224\u522B", domain: "LinearAlgebra", difficultyBias: 0.4 },
  { id: "clt_lln", label: "\u5927\u6570\u5B9A\u5F8B\u4E0E\u4E2D\u5FC3\u6781\u9650\u5B9A\u7406", domain: "Probability", difficultyBias: 0.3 },
  { id: "dp_opt", label: "\u52A8\u6001\u89C4\u5212\u4E0E\u6700\u4F18\u5B50\u7ED3\u6784", domain: "CS408", difficultyBias: 0.4 },
  { id: "page_repl", label: "\u9875\u9762\u7F6E\u6362\u4E0E\u6296\u52A8\u63A7\u5236", domain: "CS408", difficultyBias: 0.3 },
  { id: "pipeline_haz", label: "\u6307\u4EE4\u6D41\u6C34\u7EBF\u4E0E\u5192\u9669\u8F6C\u53D1", domain: "CS408", difficultyBias: 0.4 },
  // Depth 4: High-Order Multi-Concept Mastery (6 nodes)
  { id: "power_series", label: "\u5E42\u7EA7\u6570\u6536\u655B\u57DF\u4E0E\u5C55\u5F00", domain: "Calculus", difficultyBias: 0.5 },
  { id: "multi_calc", label: "\u591A\u5143\u504F\u5BFC\u4E0E\u68AF\u5EA6\u65B9\u5411\u5BFC\u6570", domain: "Calculus", difficultyBias: 0.4 },
  { id: "ode_linear", label: "\u4E8C\u9636\u5E38\u7CFB\u6570\u7EBF\u6027\u5FAE\u5206\u65B9\u7A0B", domain: "Calculus", difficultyBias: 0.4 },
  { id: "svd_pca", label: "\u5947\u5F02\u503C\u5206\u89E3\u4E0E\u4E3B\u6210\u5206\u6295\u5F71", domain: "LinearAlgebra", difficultyBias: 0.5 },
  { id: "mle_bayes", label: "\u6781\u5927\u4F3C\u7136\u4E0E\u8D1D\u53F6\u65AF\u4F30\u8BA1", domain: "Probability", difficultyBias: 0.4 },
  { id: "os_arch_perf", label: "\u591A\u6838\u4E00\u81F4\u6027\u4E0E\u8BBF\u5B58\u4F18\u5316", domain: "CS408", difficultyBias: 0.5 },
  // Depth 5: Capstone Synthesis (3 nodes)
  { id: "green_stokes", label: "\u683C\u6797/\u9AD8\u65AF/\u65AF\u6258\u514B\u65AF\u516C\u5F0F", domain: "Calculus", difficultyBias: 0.6 },
  { id: "opt_kkt", label: "\u62C9\u683C\u6717\u65E5\u4E58\u6570\u4E0E\u51F8\u4F18\u5316 KKT", domain: "Calculus", difficultyBias: 0.6 },
  { id: "grad_descent", label: "\u4E8C\u9636\u6D77\u68EE\u77E9\u9635\u4E0E\u68AF\u5EA6\u6536\u655B", domain: "LinearAlgebra", difficultyBias: 0.6 }
];
var SAMPLE_EDGES = [
  // Depth 0 -> 1
  { from: "real_num", to: "seq_limit", weight: 0.9 },
  { from: "func_map", to: "func_limit", weight: 0.85 },
  { from: "trig_exp", to: "func_limit", weight: 0.8 },
  { from: "seq_limit", to: "func_limit", weight: 0.75 },
  { from: "func_limit", to: "continuity", weight: 0.9 },
  { from: "real_num", to: "continuity", weight: 0.65 },
  { from: "matrix_ops", to: "det_rank", weight: 0.9 },
  { from: "vec_space", to: "lin_eq", weight: 0.85 },
  { from: "det_rank", to: "lin_eq", weight: 0.9 },
  { from: "prob_space", to: "rand_var", weight: 0.9 },
  { from: "logic_set", to: "tree_graph", weight: 0.8 },
  { from: "bin_arch", to: "proc_thread", weight: 0.7 },
  { from: "bin_arch", to: "cache_mem", weight: 0.9 },
  // Depth 1 -> 2
  { from: "func_limit", to: "derivative", weight: 0.95 },
  { from: "continuity", to: "derivative", weight: 0.85 },
  { from: "trig_exp", to: "derivative", weight: 0.75 },
  { from: "continuity", to: "mvt", weight: 0.9 },
  { from: "derivative", to: "mvt", weight: 0.95 },
  { from: "derivative", to: "indef_int", weight: 0.9 },
  { from: "trig_exp", to: "indef_int", weight: 0.7 },
  { from: "det_rank", to: "eigen", weight: 0.9 },
  { from: "lin_eq", to: "eigen", weight: 0.85 },
  { from: "vec_space", to: "inner_prod", weight: 0.9 },
  { from: "lin_eq", to: "inner_prod", weight: 0.7 },
  { from: "rand_var", to: "expect_var", weight: 0.9 },
  { from: "tree_graph", to: "shortest_path", weight: 0.95 },
  { from: "proc_thread", to: "sync_deadlock", weight: 0.9 },
  { from: "cache_mem", to: "virt_mem", weight: 0.85 },
  { from: "proc_thread", to: "virt_mem", weight: 0.75 },
  { from: "logic_set", to: "tcp_flow", weight: 0.6 },
  { from: "proc_thread", to: "tcp_flow", weight: 0.65 },
  // Depth 2 -> 3
  { from: "func_limit", to: "lhopital", weight: 0.8 },
  { from: "mvt", to: "lhopital", weight: 0.95 },
  { from: "derivative", to: "taylor", weight: 0.85 },
  { from: "mvt", to: "taylor", weight: 0.9 },
  { from: "indef_int", to: "def_int", weight: 0.9 },
  { from: "continuity", to: "def_int", weight: 0.8 },
  { from: "eigen", to: "diag_sim", weight: 0.95 },
  { from: "inner_prod", to: "diag_sim", weight: 0.85 },
  { from: "diag_sim", to: "quad_form", weight: 0.95 },
  { from: "matrix_ops", to: "quad_form", weight: 0.7 },
  { from: "expect_var", to: "clt_lln", weight: 0.9 },
  { from: "seq_limit", to: "clt_lln", weight: 0.7 },
  { from: "tree_graph", to: "dp_opt", weight: 0.75 },
  { from: "shortest_path", to: "dp_opt", weight: 0.85 },
  { from: "virt_mem", to: "page_repl", weight: 0.95 },
  { from: "cache_mem", to: "page_repl", weight: 0.75 },
  { from: "bin_arch", to: "pipeline_haz", weight: 0.8 },
  { from: "cache_mem", to: "pipeline_haz", weight: 0.75 },
  // Depth 3 -> 4
  { from: "taylor", to: "power_series", weight: 0.95 },
  { from: "seq_limit", to: "power_series", weight: 0.8 },
  { from: "derivative", to: "multi_calc", weight: 0.9 },
  { from: "vec_space", to: "multi_calc", weight: 0.75 },
  { from: "indef_int", to: "ode_linear", weight: 0.85 },
  { from: "eigen", to: "ode_linear", weight: 0.8 },
  { from: "diag_sim", to: "svd_pca", weight: 0.95 },
  { from: "quad_form", to: "svd_pca", weight: 0.8 },
  { from: "expect_var", to: "mle_bayes", weight: 0.85 },
  { from: "derivative", to: "mle_bayes", weight: 0.8 },
  { from: "clt_lln", to: "mle_bayes", weight: 0.75 },
  { from: "page_repl", to: "os_arch_perf", weight: 0.85 },
  { from: "pipeline_haz", to: "os_arch_perf", weight: 0.85 },
  { from: "sync_deadlock", to: "os_arch_perf", weight: 0.75 },
  // Depth 4 -> 5
  { from: "def_int", to: "green_stokes", weight: 0.9 },
  { from: "multi_calc", to: "green_stokes", weight: 0.95 },
  { from: "multi_calc", to: "opt_kkt", weight: 0.95 },
  { from: "quad_form", to: "opt_kkt", weight: 0.85 },
  { from: "multi_calc", to: "grad_descent", weight: 0.9 },
  { from: "svd_pca", to: "grad_descent", weight: 0.8 },
  { from: "quad_form", to: "grad_descent", weight: 0.9 }
];
function createSampleKnowledgeDAG() {
  return new KnowledgeDAG(SAMPLE_NODES, SAMPLE_EDGES);
}

// src/simulator.ts
function createSeededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = state + 1831565813 >>> 0;
    let t = Math.imul(state ^ state >>> 15, 1 | state);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
var DEFAULT_SIMULATION_CONFIG = {
  seed: 20261226,
  days: 180,
  requestRetention: 0.9,
  dailyNewLimit: 2,
  dailyReviewCap: 45,
  trueImplicitCoupling: 0.42,
  prereqPenaltyLambda: 0.55
};
function createLatentModel(dag, rng) {
  const m = /* @__PURE__ */ new Map();
  for (const node of dag.getAllNodes()) {
    const jitter = (rng() - 0.5) * 0.9;
    const baseD = clamp(5.2 + (node.difficultyBias ?? 0) * 2.2 + jitter, 2, 8.8);
    m.set(node.id, { stability: 0, difficulty: baseD, lastReview: null, reps: 0 });
  }
  return m;
}
function latentRetrievability(mem, day) {
  if (mem.reps === 0 || mem.stability <= 0 || mem.lastReview === null) return 0;
  return forgettingCurve(Math.max(0, day - mem.lastReview), mem.stability);
}
function effectiveRecallProbability(dag, latent, nodeId, day, prereqPenaltyLambda) {
  const mem = latent.get(nodeId);
  const selfR = mem.reps === 0 ? 0.62 : latentRetrievability(mem, day);
  const prereqs = dag.getPrerequisites(nodeId);
  if (prereqs.length === 0) return clamp(selfR, 0.05, 0.995);
  let couplingFactor = 1;
  for (const { id: pid, weight } of prereqs) {
    const pMem = latent.get(pid);
    const pr = latentRetrievability(pMem, day);
    couplingFactor *= 1 - prereqPenaltyLambda * weight * (1 - pr);
  }
  return clamp(selfR * Math.max(0.25, couplingFactor), 0.05, 0.995);
}
function updateLatentAfterReview(dag, latent, nodeId, rating, day, trueImplicitCoupling) {
  const mem = latent.get(nodeId);
  const w = FSRS_V5_DEFAULT_WEIGHTS;
  if (mem.reps === 0) {
    mem.difficulty = clamp((mem.difficulty + initDifficulty(rating, w)) / 2, 1.5, 9.5);
    mem.stability = initStability(rating, w);
  } else {
    const r = latentRetrievability(mem, day);
    mem.difficulty = nextDifficulty(mem.difficulty, rating, w);
    if (rating === 1 /* Again */) {
      mem.stability = nextForgetStability(mem.difficulty, mem.stability, r, w);
    } else {
      mem.stability = nextRecallStability(mem.difficulty, mem.stability, r, rating, w);
    }
  }
  mem.lastReview = day;
  mem.reps += 1;
  if (rating === 3 /* Good */ || rating === 4 /* Easy */) {
    const alpha = rating === 4 /* Easy */ ? 1.2 : 1;
    const queue = [{ id: nodeId, depth: 0, str: alpha }];
    const visited = /* @__PURE__ */ new Set([nodeId]);
    while (queue.length > 0) {
      const { id, depth, str } = queue.shift();
      if (depth >= 3) continue;
      for (const { id: pid, weight } of dag.getPrerequisites(id)) {
        if (visited.has(pid)) continue;
        visited.add(pid);
        const nextStr = str * 0.55 * weight;
        const pMem = latent.get(pid);
        if (pMem.reps > 0 && pMem.stability > 0 && pMem.lastReview !== null) {
          const pr = latentRetrievability(pMem, day);
          const gain = Math.min(0.32, trueImplicitCoupling * nextStr * (1 - pr + 0.16));
          pMem.stability = pMem.stability * (1 + gain);
          pMem.lastReview = pMem.lastReview + (day - pMem.lastReview) * Math.min(0.65, 0.45 * nextStr);
        }
        queue.push({ id: pid, depth: depth + 1, str: nextStr });
      }
    }
  }
}
function sampleRating(recallProb, rng) {
  const u = rng();
  if (u > recallProb) return 1 /* Again */;
  const margin = (recallProb - u) / Math.max(0.01, recallProb);
  if (margin < 0.14) return 2 /* Hard */;
  if (margin > 0.78) return 4 /* Easy */;
  return 3 /* Good */;
}
function simulateSinglePolicy(dag, policy, cfg) {
  const rng = createSeededRng(cfg.seed);
  const latent = createLatentModel(dag, rng);
  const topoOrder = dag.topologicalSort();
  const vanillaCards = /* @__PURE__ */ new Map();
  for (const id of topoOrder) vanillaCards.set(id, createNewCard(id, 0));
  const dagSched = new DagFsrsScheduler(dag, {
    requestRetention: cfg.requestRetention,
    ...cfg.schedulerOverrides ?? {}
  });
  const vanillaIntroOrder = [...topoOrder].sort((a, b) => {
    const na = dag.getNode(a);
    const nb = dag.getNode(b);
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
  const seenHighTier = /* @__PURE__ */ new Set();
  const series = [];
  for (let day = 1; day <= cfg.days; day++) {
    let dayReviews = 0;
    let dayLapses = 0;
    const queueIds = [];
    if (policy === "dag-fsrs") {
      const q = dagSched.getQueue(day, false);
      for (const item of q) queueIds.push(item.nodeId);
    } else {
      const due = Array.from(vanillaCards.values()).filter((c) => c.reps > 0 && c.due <= day).sort((a, b) => a.due - b.due || a.id.localeCompare(b.id));
      for (const c of due) queueIds.push(c.id);
    }
    for (const nodeId of queueIds) {
      if (dayReviews >= cfg.dailyReviewCap) break;
      const pRecall = effectiveRecallProbability(dag, latent, nodeId, day, cfg.prereqPenaltyLambda);
      const rating = sampleRating(pRecall, rng);
      if (dag.getDepth(nodeId) >= 2 && !seenHighTier.has(nodeId)) {
        seenHighTier.add(nodeId);
        highTierFirstAttempts += 1;
        if (rating === 1 /* Again */) highTierFirstLapses += 1;
      }
      if (policy === "dag-fsrs") {
        const res = dagSched.review(nodeId, rating, day);
        implicitPropagations += res.propagations.length;
        if (res.backtrack.length > 0) backtrackTriggers += 1;
      } else {
        const cur = vanillaCards.get(nodeId);
        vanillaCards.set(
          nodeId,
          fsrsReview(cur, rating, day, {
            requestRetention: cfg.requestRetention,
            maximumInterval: 3650,
            w: FSRS_V5_DEFAULT_WEIGHTS
          })
        );
      }
      updateLatentAfterReview(dag, latent, nodeId, rating, day, cfg.trueImplicitCoupling);
      dayReviews += 1;
      totalReviews += 1;
      if (rating === 1 /* Again */) {
        dayLapses += 1;
        totalLapses += 1;
      }
    }
    let introduced = 0;
    while (introduced < cfg.dailyNewLimit && introCursor < introList.length && dayReviews < cfg.dailyReviewCap) {
      const nodeId = introList[introCursor++];
      const alreadySeen = policy === "dag-fsrs" ? dagSched.getCard(nodeId).state !== 0 /* New */ : vanillaCards.get(nodeId).state !== 0 /* New */;
      if (alreadySeen) continue;
      const pRecall = effectiveRecallProbability(dag, latent, nodeId, day, cfg.prereqPenaltyLambda);
      const rating = sampleRating(pRecall, rng);
      if (dag.getDepth(nodeId) >= 2 && !seenHighTier.has(nodeId)) {
        seenHighTier.add(nodeId);
        highTierFirstAttempts += 1;
        if (rating === 1 /* Again */) highTierFirstLapses += 1;
      }
      if (policy === "dag-fsrs") {
        const res = dagSched.review(nodeId, rating, day);
        implicitPropagations += res.propagations.length;
        if (res.backtrack.length > 0) backtrackTriggers += 1;
      } else {
        const cur = vanillaCards.get(nodeId);
        vanillaCards.set(
          nodeId,
          fsrsReview(cur, rating, day, {
            requestRetention: cfg.requestRetention,
            maximumInterval: 3650,
            w: FSRS_V5_DEFAULT_WEIGHTS
          })
        );
      }
      updateLatentAfterReview(dag, latent, nodeId, rating, day, cfg.trueImplicitCoupling);
      introduced += 1;
      dayReviews += 1;
      totalReviews += 1;
      if (rating === 1 /* Again */) {
        dayLapses += 1;
        totalLapses += 1;
      }
    }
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
      lapses: dayLapses
    });
  }
  const steadySlice = series.slice(Math.min(30, Math.floor(series.length / 4)));
  const avgTrueR = steadySlice.reduce((acc, pt) => acc + pt.avgRetrievability, 0) / Math.max(1, steadySlice.length);
  const firstLapseRate = highTierFirstAttempts > 0 ? highTierFirstLapses / highTierFirstAttempts : 0;
  return {
    policy,
    totalReviews,
    totalLapses,
    avgTrueRetrievability: Number(avgTrueR.toFixed(4)),
    highTierFirstLapseRate: Number(firstLapseRate.toFixed(4)),
    implicitPropagations,
    backtrackTriggers,
    series
  };
}
function runMonteCarloComparison(dag, overrides = {}) {
  const cfg = { ...DEFAULT_SIMULATION_CONFIG, ...overrides };
  const vanilla = simulateSinglePolicy(dag, "vanilla-fsrs", cfg);
  const dagFsrs = simulateSinglePolicy(dag, "dag-fsrs", cfg);
  const savedCount = vanilla.totalReviews - dagFsrs.totalReviews;
  const savedPct = vanilla.totalReviews > 0 ? savedCount / vanilla.totalReviews * 100 : 0;
  const lapseDeltaPct = vanilla.highTierFirstLapseRate > 0 ? (vanilla.highTierFirstLapseRate - dagFsrs.highTierFirstLapseRate) / vanilla.highTierFirstLapseRate * 100 : 0;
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
      (dagFsrs.avgTrueRetrievability - vanilla.avgTrueRetrievability).toFixed(4)
    )
  };
}
