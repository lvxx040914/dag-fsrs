import type { KnowledgeNode, PrerequisiteEdge } from "./types.js";

export class CycleError extends Error {
  public readonly cyclePath: string[];

  constructor(cyclePath: string[]) {
    super(`Cycle detected in knowledge graph: ${cyclePath.join(" -> ")}`);
    this.name = "CycleError";
    this.cyclePath = cyclePath;
  }
}

export class KnowledgeDAG {
  private readonly nodes = new Map<string, KnowledgeNode>();
  private readonly outEdges = new Map<string, Map<string, number>>();
  private readonly inEdges = new Map<string, Map<string, number>>();
  private cachedTopo: string[] | null = null;
  private cachedTopoIndex: Map<string, number> | null = null;
  private cachedDepths: Map<string, number> | null = null;

  constructor(nodes: readonly KnowledgeNode[] = [], edges: readonly PrerequisiteEdge[] = []) {
    for (const n of nodes) {
      this.addNode(n);
    }
    for (const e of edges) {
      this.addEdge(e.from, e.to, e.weight);
    }
    this.validateAcyclic();
  }

  public addNode(node: KnowledgeNode): void {
    if (!node.id || !node.id.trim()) {
      throw new Error("Node id must be a non-empty string");
    }
    if (this.nodes.has(node.id)) {
      throw new Error(`Duplicate node id: ${node.id}`);
    }
    this.nodes.set(node.id, { ...node });
    this.outEdges.set(node.id, new Map());
    this.inEdges.set(node.id, new Map());
    this.invalidateCache();
  }

  public addEdge(from: string, to: string, weight = 0.8): void {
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
    this.outEdges.get(from)!.set(to, weight);
    this.inEdges.get(to)!.set(from, weight);
    this.invalidateCache();

    // Immediately verify no cycle was introduced; roll back on violation
    try {
      this.validateAcyclic();
    } catch (err) {
      this.outEdges.get(from)!.delete(to);
      this.inEdges.get(to)!.delete(from);
      this.invalidateCache();
      throw err;
    }
  }

  private invalidateCache(): void {
    this.cachedTopo = null;
    this.cachedTopoIndex = null;
    this.cachedDepths = null;
  }

  public getNode(id: string): KnowledgeNode | undefined {
    return this.nodes.get(id);
  }

  public getAllNodes(): KnowledgeNode[] {
    return Array.from(this.nodes.values());
  }

  public getAllEdges(): PrerequisiteEdge[] {
    const list: PrerequisiteEdge[] = [];
    for (const [from, targets] of this.outEdges.entries()) {
      for (const [to, weight] of targets.entries()) {
        list.push({ from, to, weight });
      }
    }
    return list;
  }

  public size(): number {
    return this.nodes.size;
  }

  public edgeCount(): number {
    let total = 0;
    for (const targets of this.outEdges.values()) {
      total += targets.size;
    }
    return total;
  }

  /** Direct prerequisites of `id` (incoming edges: prereq -> id) */
  public getPrerequisites(id: string): Array<{ id: string; weight: number }> {
    const m = this.inEdges.get(id);
    if (!m) return [];
    return Array.from(m.entries()).map(([pid, weight]) => ({ id: pid, weight }));
  }

  /** Direct dependents of `id` (outgoing edges: id -> dependent) */
  public getDependents(id: string): Array<{ id: string; weight: number }> {
    const m = this.outEdges.get(id);
    if (!m) return [];
    return Array.from(m.entries()).map(([cid, weight]) => ({ id: cid, weight }));
  }

  /**
   * Validates acyclicity using deterministic 3-color DFS and throws a CycleError
   * containing the exact cycle node path when a cycle exists.
   */
  public validateAcyclic(): void {
    const state = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=done
    const stack: string[] = [];

    const dfs = (u: string): void => {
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
  public topologicalSort(): string[] {
    if (this.cachedTopo) return [...this.cachedTopo];

    const inDeg = new Map<string, number>();
    for (const id of this.nodes.keys()) {
      inDeg.set(id, this.inEdges.get(id)!.size);
    }

    const ready = Array.from(this.nodes.keys())
      .filter((id) => inDeg.get(id) === 0)
      .sort();

    const order: string[] = [];
    while (ready.length > 0) {
      const u = ready.shift()!;
      order.push(u);
      const nexts = Array.from(this.outEdges.get(u)!.keys()).sort();
      for (const v of nexts) {
        const d = (inDeg.get(v) ?? 0) - 1;
        inDeg.set(v, d);
        if (d === 0) {
          // Maintain deterministic lexicographic priority queue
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

  public getTopoIndex(id: string): number {
    if (!this.cachedTopoIndex) this.topologicalSort();
    return this.cachedTopoIndex!.get(id) ?? Number.MAX_SAFE_INTEGER;
  }

  /** Longest-path topological depth from root nodes (roots have depth 0). */
  public getDepth(id: string): number {
    if (!this.cachedDepths) {
      const order = this.topologicalSort();
      const depths = new Map<string, number>();
      for (const u of order) {
        const prereqs = this.inEdges.get(u)!;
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
  public getAncestors(id: string, maxDepth = Number.POSITIVE_INFINITY): Map<string, number> {
    const visited = new Map<string, number>();
    const queue: Array<{ cur: string; dist: number }> = [{ cur: id, dist: 0 }];
    while (queue.length > 0) {
      const { cur, dist } = queue.shift()!;
      if (dist >= maxDepth) continue;
      for (const prereq of this.inEdges.get(cur)?.keys() ?? []) {
        const nextDist = dist + 1;
        const prev = visited.get(prereq);
        if (prev === undefined || nextDist < prev) {
          visited.set(prereq, nextDist);
          queue.push({ cur: prereq, dist: nextDist });
        }
      }
    }
    return visited;
  }

  /** All downstream dependent descendants up to optional maxDepth, returning min hop distance. */
  public getDescendants(id: string, maxDepth = Number.POSITIVE_INFINITY): Map<string, number> {
    const visited = new Map<string, number>();
    const queue: Array<{ cur: string; dist: number }> = [{ cur: id, dist: 0 }];
    while (queue.length > 0) {
      const { cur, dist } = queue.shift()!;
      if (dist >= maxDepth) continue;
      for (const dep of this.outEdges.get(cur)?.keys() ?? []) {
        const nextDist = dist + 1;
        const prev = visited.get(dep);
        if (prev === undefined || nextDist < prev) {
          visited.set(dep, nextDist);
          queue.push({ cur: dep, dist: nextDist });
        }
      }
    }
    return visited;
  }
}
