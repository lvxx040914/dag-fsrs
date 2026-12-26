import { createSampleKnowledgeDAG, runMonteCarloComparison } from "../dist/index.mjs";

const dag = createSampleKnowledgeDAG();
const seeds = [20261226, 20260101, 42, 1337, 99991];
const runs = seeds.map((seed) => runMonteCarloComparison(dag, { seed, days: 180, requestRetention: 0.9 }));

const avg = (fn) => runs.reduce((a, r) => a + fn(r), 0) / runs.length;

const summary = {
  nodes: dag.size(),
  edges: dag.edgeCount(),
  days: 180,
  seeds,
  requestRetention: 0.9,
  vanillaAvgReviews: Number(avg((r) => r.vanilla.totalReviews).toFixed(1)),
  dagFsrsAvgReviews: Number(avg((r) => r.dagFsrs.totalReviews).toFixed(1)),
  avgReviewsSavedPct: Number(avg((r) => r.reviewsSavedPct).toFixed(2)),
  vanillaAvgRetrievability: Number(avg((r) => r.vanilla.avgTrueRetrievability).toFixed(4)),
  dagFsrsAvgRetrievability: Number(avg((r) => r.dagFsrs.avgTrueRetrievability).toFixed(4)),
  vanillaHighTierFirstLapse: Number((avg((r) => r.vanilla.highTierFirstLapseRate) * 100).toFixed(2)),
  dagFsrsHighTierFirstLapse: Number((avg((r) => r.dagFsrs.highTierFirstLapseRate) * 100).toFixed(2)),
  avgImplicitPropagations: Number(avg((r) => r.dagFsrs.implicitPropagations).toFixed(1)),
  avgBacktrackTriggers: Number(avg((r) => r.dagFsrs.backtrackTriggers).toFixed(1)),
  canonicalSeed20261226: {
    vanillaReviews: runs[0].vanilla.totalReviews,
    dagFsrsReviews: runs[0].dagFsrs.totalReviews,
    savedPct: runs[0].reviewsSavedPct,
    vanillaR: runs[0].vanilla.avgTrueRetrievability,
    dagFsrsR: runs[0].dagFsrs.avgTrueRetrievability,
    vanillaHighTierLapsePct: Number((runs[0].vanilla.highTierFirstLapseRate * 100).toFixed(2)),
    dagFsrsHighTierLapsePct: Number((runs[0].dagFsrs.highTierFirstLapseRate * 100).toFixed(2)),
  },
};

console.log(JSON.stringify(summary, null, 2));
