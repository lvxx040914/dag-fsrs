import test from "node:test";
import assert from "node:assert/strict";
import {
  CardState,
  CycleError,
  DagFsrsScheduler,
  KnowledgeDAG,
  Rating,
  cardRetrievability,
  createNewCard,
  createSampleKnowledgeDAG,
  forgettingCurve,
  fsrsReview,
  runMonteCarloComparison,
} from "../dist/index.mjs";

test("KnowledgeDAG: cycle detection throws CycleError with exact cycle path", () => {
  const dag = new KnowledgeDAG(
    [
      { id: "A", label: "Limit" },
      { id: "B", label: "Derivative" },
      { id: "C", label: "Taylor" },
    ],
    [
      { from: "A", to: "B", weight: 0.9 },
      { from: "B", to: "C", weight: 0.8 },
    ],
  );

  assert.throws(
    () => dag.addEdge("C", "A", 0.7),
    (err) => {
      assert.ok(err instanceof CycleError);
      assert.deepEqual(err.cyclePath, ["A", "B", "C", "A"]);
      return true;
    },
  );
  // Ensure failed addEdge rolled back cleanly
  assert.equal(dag.edgeCount(), 2);

  // Self-loop also rejected
  assert.throws(() => dag.addEdge("A", "A", 0.5), CycleError);
});

test("KnowledgeDAG: topological sort, ancestors, descendants, and longest-path depth", () => {
  const dag = new KnowledgeDAG(
    [
      { id: "root", label: "Root" },
      { id: "mid1", label: "Mid 1" },
      { id: "mid2", label: "Mid 2" },
      { id: "leaf", label: "Leaf" },
    ],
    [
      { from: "root", to: "mid1", weight: 0.9 },
      { from: "root", to: "mid2", weight: 0.8 },
      { from: "mid1", to: "mid2", weight: 0.7 },
      { from: "mid2", to: "leaf", weight: 0.95 },
    ],
  );

  const topo = dag.topologicalSort();
  assert.deepEqual(topo, ["root", "mid1", "mid2", "leaf"]);
  assert.equal(dag.getDepth("root"), 0);
  assert.equal(dag.getDepth("mid1"), 1);
  assert.equal(dag.getDepth("mid2"), 2);
  assert.equal(dag.getDepth("leaf"), 3);

  const anc = dag.getAncestors("leaf");
  assert.equal(anc.get("mid2"), 1);
  assert.equal(anc.get("root"), 2);
  assert.equal(anc.get("mid1"), 2);

  const desc = dag.getDescendants("root");
  assert.equal(desc.size, 3);
  assert.equal(desc.get("leaf"), 2);
});

test("FSRS v5 core: forgetting curve R(S, S) = 0.9 and monotonic interval ordering", () => {
  const s = 12.5;
  assert.ok(Math.abs(forgettingCurve(s, s) - 0.9) < 1e-6);
  assert.equal(forgettingCurve(0, s), 1);

  const card = createNewCard("n1", 0);
  const cAgain = fsrsReview(card, Rating.Again, 1);
  const cHard = fsrsReview(card, Rating.Hard, 1);
  const cGood = fsrsReview(card, Rating.Good, 1);
  const cEasy = fsrsReview(card, Rating.Easy, 1);

  assert.ok(cAgain.stability < cHard.stability);
  assert.ok(cHard.stability < cGood.stability);
  assert.ok(cGood.stability < cEasy.stability);
  assert.equal(cAgain.state, CardState.Relearning);
  assert.equal(cGood.state, CardState.Review);
  assert.ok(cGood.scheduledDays <= cEasy.scheduledDays);
});

test("Implicit review propagation: attenuates across hops and respects maxBoostRatio hard cap", () => {
  const dag = new KnowledgeDAG(
    [
      { id: "n0", label: "Axiom" },
      { id: "n1", label: "Lemma" },
      { id: "n2", label: "Theorem" },
      { id: "n3", label: "Corollary" },
    ],
    [
      { from: "n0", to: "n1", weight: 1.0 },
      { from: "n1", to: "n2", weight: 1.0 },
      { from: "n2", to: "n3", weight: 1.0 },
    ],
  );

  const maxBoostRatio = 0.25;
  const sched = new DagFsrsScheduler(dag, {
    gamma: 0.6,
    maxDepth: 2,
    maxBoostRatio,
    baseImplicitFactor: 0.9, // intentionally high to test hard cap clamping
  });

  // Establish initial reviews at day 1
  sched.review("n0", Rating.Good, 1);
  sched.review("n1", Rating.Good, 1);
  sched.review("n2", Rating.Good, 1);
  sched.review("n3", Rating.Good, 1);

  const before0 = sched.getCard("n0");
  const before1 = sched.getCard("n1");
  const before2 = sched.getCard("n2");

  // Review n3 (Easy) at day 5 -> should propagate to n2 (depth 1) & n1 (depth 2), NOT n0 (depth 3 > maxDepth=2)
  const out = sched.review("n3", Rating.Easy, 5);
  const propMap = new Map(out.propagations.map((p) => [p.nodeId, p]));

  assert.ok(propMap.has("n2"), "Depth 1 prerequisite should receive boost");
  assert.ok(propMap.has("n1"), "Depth 2 prerequisite should receive boost");
  assert.ok(!propMap.has("n0"), "Depth 3 exceeds maxDepth=2 and must not be boosted");

  for (const ev of out.propagations) {
    assert.ok(ev.boostRatio <= maxBoostRatio + 1e-6, `boostRatio ${ev.boostRatio} must not exceed ${maxBoostRatio}`);
    assert.ok(ev.newStability > ev.oldStability);
    assert.ok(ev.newDue >= ev.oldDue);
  }
  assert.ok(propMap.get("n2").pathStrength > propMap.get("n1").pathStrength);
  assert.equal(sched.getCard("n0").stability, before0.stability);
  assert.ok(sched.getCard("n1").stability > before1.stability);
  assert.ok(sched.getCard("n2").stability > before2.stability);
});

test("Prerequisite backtracking: surfaces weak ancestors in strict topological order and prioritizes queue", () => {
  const dag = new KnowledgeDAG(
    [
      { id: "base", label: "Limits" },
      { id: "mid", label: "Derivatives" },
      { id: "top", label: "Taylor Series" },
    ],
    [
      { from: "base", to: "mid", weight: 0.9 },
      { from: "mid", to: "top", weight: 0.9 },
    ],
  );

  const sched = new DagFsrsScheduler(dag, { weakRetrievabilityThreshold: 0.8 });
  // Learn base & mid early at day 1, then wait until day 25 so both decay well below 0.8
  sched.review("base", Rating.Good, 1);
  sched.review("mid", Rating.Good, 1);
  sched.review("top", Rating.Good, 20);

  assert.ok(cardRetrievability(sched.getCard("base"), 25) < 0.8);

  // Forget top at day 25 -> must backtrack weak prereqs in topological order: base BEFORE mid
  const out = sched.review("top", Rating.Again, 25);
  assert.equal(out.backtrack.length, 2);
  assert.deepEqual(
    out.backtrack.map((b) => b.nodeId),
    ["base", "mid"],
  );
  assert.equal(out.backtrack[0].reason, "LOW_RETRIEVABILITY");

  // DAG-aware queue must put base -> mid -> top
  const q = sched.getQueue(25);
  const idxBase = q.findIndex((x) => x.nodeId === "base");
  const idxMid = q.findIndex((x) => x.nodeId === "mid");
  const idxTop = q.findIndex((x) => x.nodeId === "top");
  assert.ok(idxBase >= 0 && idxMid > idxBase);
  if (idxTop >= 0) assert.ok(idxTop > idxMid);
});

test("Monte Carlo simulator: 45-node sample DAG is deterministic and demonstrates DAG-FSRS efficiency gains", () => {
  const dag = createSampleKnowledgeDAG();
  assert.ok(dag.size() >= 40 && dag.size() <= 55, `Expected 40-55 nodes, got ${dag.size()}`);
  assert.ok(dag.edgeCount() >= 60);

  const runA = runMonteCarloComparison(dag, { seed: 20261226, days: 180, requestRetention: 0.9 });
  const runB = runMonteCarloComparison(dag, { seed: 20261226, days: 180, requestRetention: 0.9 });

  // Strict determinism check
  assert.deepEqual(runA, runB);

  // Efficiency & quality checks
  assert.ok(runA.dagFsrs.totalReviews < runA.vanilla.totalReviews, "DAG-FSRS should save reviews via implicit propagation");
  assert.ok(runA.reviewsSavedPct > 5, `Expected >5% reviews saved, got ${runA.reviewsSavedPct}%`);
  assert.ok(runA.dagFsrs.avgTrueRetrievability >= 0.85, `Expected high true retention, got ${runA.dagFsrs.avgTrueRetrievability}`);
  assert.ok(
    runA.dagFsrs.highTierFirstLapseRate <= runA.vanilla.highTierFirstLapseRate,
    "DAG-FSRS topological readiness should not worsen high-tier first lapse rate",
  );
  assert.ok(runA.dagFsrs.implicitPropagations > 50);
  assert.equal(runA.dagFsrs.series.length, 180);
});
