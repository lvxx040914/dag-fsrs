import { KnowledgeDAG } from "./dag.js";
import { type SimulationComparison, type SimulationConfig } from "./types.js";
/** Mulberry32 deterministic 32-bit PRNG for 100% reproducible Monte Carlo runs. */
export declare function createSeededRng(seed: number): () => number;
export declare const DEFAULT_SIMULATION_CONFIG: SimulationConfig;
/**
 * Runs a deterministic head-to-head Monte Carlo benchmark comparing Vanilla FSRS
 * against DAG-FSRS on the same knowledge graph and identical PRNG seed.
 */
export declare function runMonteCarloComparison(dag: KnowledgeDAG, overrides?: Partial<SimulationConfig>): SimulationComparison;
