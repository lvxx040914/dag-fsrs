import { KnowledgeDAG } from "./dag.js";
import type { KnowledgeNode, PrerequisiteEdge } from "./types.js";
/**
 * A realistic 45-node Calculus, Linear Algebra & CS Theory knowledge dependency DAG
 * spanning 6 topological depths with 69 weighted prerequisite edges.
 */
export declare const SAMPLE_NODES: readonly KnowledgeNode[];
export declare const SAMPLE_EDGES: readonly PrerequisiteEdge[];
export declare function createSampleKnowledgeDAG(): KnowledgeDAG;
