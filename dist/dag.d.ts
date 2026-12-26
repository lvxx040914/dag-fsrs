import type { KnowledgeNode, PrerequisiteEdge } from "./types.js";
export declare class CycleError extends Error {
    readonly cyclePath: string[];
    constructor(cyclePath: string[]);
}
export declare class KnowledgeDAG {
    private readonly nodes;
    private readonly outEdges;
    private readonly inEdges;
    private cachedTopo;
    private cachedTopoIndex;
    private cachedDepths;
    constructor(nodes?: readonly KnowledgeNode[], edges?: readonly PrerequisiteEdge[]);
    addNode(node: KnowledgeNode): void;
    addEdge(from: string, to: string, weight?: number): void;
    private invalidateCache;
    getNode(id: string): KnowledgeNode | undefined;
    getAllNodes(): KnowledgeNode[];
    getAllEdges(): PrerequisiteEdge[];
    size(): number;
    edgeCount(): number;
    /** Direct prerequisites of `id` (incoming edges: prereq -> id) */
    getPrerequisites(id: string): Array<{
        id: string;
        weight: number;
    }>;
    /** Direct dependents of `id` (outgoing edges: id -> dependent) */
    getDependents(id: string): Array<{
        id: string;
        weight: number;
    }>;
    /**
     * Validates acyclicity using deterministic 3-color DFS and throws a CycleError
     * containing the exact cycle node path when a cycle exists.
     */
    validateAcyclic(): void;
    /** Deterministic Kahn topological sort (prerequisites always precede dependents). */
    topologicalSort(): string[];
    getTopoIndex(id: string): number;
    /** Longest-path topological depth from root nodes (roots have depth 0). */
    getDepth(id: string): number;
    /** All upstream prerequisite ancestors up to optional maxDepth, returning min hop distance. */
    getAncestors(id: string, maxDepth?: number): Map<string, number>;
    /** All downstream dependent descendants up to optional maxDepth, returning min hop distance. */
    getDescendants(id: string, maxDepth?: number): Map<string, number>;
}
