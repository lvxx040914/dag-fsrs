# dag-fsrs

**Knowledge-Graph Coupled FSRS v5 Spaced Repetition Scheduler** — zero runtime dependencies, strict TypeScript, browser-ready (`24 KB` minified IIFE), with deterministic Monte Carlo benchmarking.

Classic spaced repetition (SM-2, FSRS) treats every flashcard as an independent island. Real STEM knowledge forms a **Directed Acyclic Graph (DAG)** of prerequisites: mastering *Taylor Series* implicitly exercises *Derivatives* and *Mean Value Theorem*, while forgetting *Taylor Series* often traces back to a decayed prerequisite.

`dag-fsrs` couples a weighted prerequisite DAG directly to the standard **FSRS v5** forgetting-curve kernel.

## Core Mechanisms

1. **Knowledge DAG (`src/dag.ts`)**
   - Weighted prerequisite edges `prereq -> target` with `weight ∈ (0, 1]`.
   - Deterministic 3-color DFS cycle detection throwing structured `CycleError` with the exact cycle path (and atomic rollback on invalid edge insertion).
   - Kahn topological sort, longest-path depth, and multi-hop ancestor/descendant queries.
2. **FSRS v5 Kernel (`src/fsrs_core.ts`)**
   - Full 19-parameter FSRS-5 state transition (`Stability`, `Difficulty`, `Retrievability`, `CardState`, `reps`, `lapses`) with power-law forgetting curve $R(t, S) = \left(1 + \frac{19}{81}\frac{t}{S}\right)^{-0.5}$.
3. **Implicit Review Propagation (`src/dag_scheduler.ts`)**
   - On `Good` / `Easy` recall of a higher-order node $v$, attenuated reinforcement propagates upstream along prerequisite edges up to `maxDepth`:
     $$p(u) = \alpha \prod_{e \in \text{path}(u \to v)} (\gamma \cdot w_e), \qquad \Delta_{\text{ratio}} = \min\!\Big(\text{maxBoostRatio},\ \beta \cdot p(u) \cdot \big(1 - R(t_u, S_u) + 0.15\big)\Big)$$
   - Strictly restricted to already-learned `Review` cards and hard-capped by `maxBoostRatio` (default `0.35`) to prevent stability explosion.
4. **Prerequisite Backtracking & DAG-Aware Queue**
   - On `Again` (or consecutive `Hard` ratings), scans upstream prerequisites up to `backtrackDepth`, flags weak/unseen/lapsed ancestors in **strict topological order** (root gaps first), and prioritizes them in `getQueue(nowDay)` ahead of higher-order dependents.

## 180-Day Monte Carlo Benchmark (45-Node / 70-Edge STEM DAG)

Measured via `npm run bench` across 5 deterministic seeds (`20261226`, `20260101`, `42`, `1337`, `99991`), target retention $R^* = 0.90$:

| Metric (5-Seed Mean, 180 Days) | Vanilla FSRS v5 | **DAG-FSRS** | Delta |
| :--- | :---: | :---: | :---: |
| Total Reviews | `394.6` | **`252.8`** | **`-35.83%`** |
| Steady-State True Retrievability $R(t)$ | `96.59%` | **`93.77%`** | Exceeds `90%` target |
| High-Tier ($\text{depth} \ge 2$) First-Lapse Rate | `61.94%` | **`37.42%`** | **`-24.52 pp`** |
| Avg Implicit Propagations / Backtracks | `0 / 0` | **`911.0 / 8.4`** | Graph-coupled |

*(Canonical seed `20261226`: `422 → 270` reviews, `-36.02%`, $R = 93.59\%$.)*

## Quickstart

```ts
import {
  KnowledgeDAG,
  DagFsrsScheduler,
  Rating,
  createSampleKnowledgeDAG,
  runMonteCarloComparison,
} from "dag-fsrs";

const dag = new KnowledgeDAG(
  [
    { id: "limits", label: "Limits" },
    { id: "deriv", label: "Derivatives" },
    { id: "taylor", label: "Taylor Series" },
  ],
  [
    { from: "limits", to: "deriv", weight: 0.95 },
    { from: "deriv", to: "taylor", weight: 0.9 },
  ],
);

const scheduler = new DagFsrsScheduler(dag, {
  requestRetention: 0.9,
  gamma: 0.55,
  maxDepth: 3,
  maxBoostRatio: 0.35,
});

scheduler.review("limits", Rating.Good, 1);
scheduler.review("deriv", Rating.Good, 2);
const outcome = scheduler.review("taylor", Rating.Easy, 6);
console.log(outcome.propagations); // upstream implicit boosts
console.log(scheduler.getQueue(10)); // DAG-aware topological review queue

// Run reproducible 180-day benchmark
const report = runMonteCarloComparison(createSampleKnowledgeDAG(), { seed: 20261226, days: 180 });
console.log(`Saved ${report.reviewsSavedPct}% reviews`);
```

## Build, Test & Interactive Demo

```bash
npm install
npm run typecheck
npm test
npm run bench
```

Open `demo/index.html` via any local static server to explore the zero-CDN interactive knowledge graph and live 180-day simulation workbench.

## License

MIT
