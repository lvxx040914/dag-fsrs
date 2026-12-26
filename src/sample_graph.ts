import { KnowledgeDAG } from "./dag.js";
import type { KnowledgeNode, PrerequisiteEdge } from "./types.js";

/**
 * A realistic 45-node Calculus, Linear Algebra & CS Theory knowledge dependency DAG
 * spanning 6 topological depths with 69 weighted prerequisite edges.
 */
export const SAMPLE_NODES: readonly KnowledgeNode[] = [
  // Depth 0: Foundational Axioms (8 nodes)
  { id: "real_num", label: "实数完备性与确界", domain: "Calculus", difficultyBias: -0.3 },
  { id: "func_map", label: "函数映射与反函数", domain: "Calculus", difficultyBias: -0.5 },
  { id: "trig_exp", label: "三角与指对函数", domain: "Calculus", difficultyBias: -0.4 },
  { id: "vec_space", label: "向量与线性组合", domain: "LinearAlgebra", difficultyBias: -0.2 },
  { id: "matrix_ops", label: "矩阵运算与分块", domain: "LinearAlgebra", difficultyBias: -0.3 },
  { id: "prob_space", label: "概率空间与条件概率", domain: "Probability", difficultyBias: -0.2 },
  { id: "logic_set", label: "集合与离散逻辑", domain: "CS408", difficultyBias: -0.5 },
  { id: "bin_arch", label: "补码与存储层级", domain: "CS408", difficultyBias: -0.3 },

  // Depth 1: Core Mechanisms (9 nodes)
  { id: "seq_limit", label: "数列极限与夹逼", domain: "Calculus", difficultyBias: 0.0 },
  { id: "func_limit", label: "函数极限与等价无穷小", domain: "Calculus", difficultyBias: 0.1 },
  { id: "continuity", label: "连续性与介值定理", domain: "Calculus", difficultyBias: 0.0 },
  { id: "det_rank", label: "行列式与矩阵秩", domain: "LinearAlgebra", difficultyBias: 0.1 },
  { id: "lin_eq", label: "线性方程组解结构", domain: "LinearAlgebra", difficultyBias: 0.1 },
  { id: "rand_var", label: "随机变量与分布函数", domain: "Probability", difficultyBias: 0.1 },
  { id: "tree_graph", label: "树、图与遍历", domain: "CS408", difficultyBias: 0.0 },
  { id: "proc_thread", label: "进程与线程调度", domain: "CS408", difficultyBias: 0.1 },
  { id: "cache_mem", label: "Cache 映射与替换", domain: "CS408", difficultyBias: 0.2 },

  // Depth 2: Operators & Structural Theorems (10 nodes)
  { id: "derivative", label: "导数、微分与链式法则", domain: "Calculus", difficultyBias: 0.1 },
  { id: "mvt", label: "微分中值定理 (Rolle/Lagrange)", domain: "Calculus", difficultyBias: 0.3 },
  { id: "indef_int", label: "不定积分与换元分部", domain: "Calculus", difficultyBias: 0.2 },
  { id: "eigen", label: "特征值与特征向量", domain: "LinearAlgebra", difficultyBias: 0.2 },
  { id: "inner_prod", label: "内积空间与正交化", domain: "LinearAlgebra", difficultyBias: 0.2 },
  { id: "expect_var", label: "期望、方差与协方差", domain: "Probability", difficultyBias: 0.2 },
  { id: "shortest_path", label: "最短路与最小生成树", domain: "CS408", difficultyBias: 0.2 },
  { id: "sync_deadlock", label: "信号量与死锁规避", domain: "CS408", difficultyBias: 0.3 },
  { id: "virt_mem", label: "页表、TLB 与虚拟内存", domain: "CS408", difficultyBias: 0.3 },
  { id: "tcp_flow", label: "TCP 可靠传输与拥塞控制", domain: "CS408", difficultyBias: 0.3 },

  // Depth 3: Synthesis & Expansions (9 nodes)
  { id: "lhopital", label: "洛必达法则与未定式", domain: "Calculus", difficultyBias: 0.2 },
  { id: "taylor", label: "泰勒展开与佩亚诺余项", domain: "Calculus", difficultyBias: 0.4 },
  { id: "def_int", label: "定积分与牛顿-莱布尼茨", domain: "Calculus", difficultyBias: 0.2 },
  { id: "diag_sim", label: "相似对角化与实对称阵", domain: "LinearAlgebra", difficultyBias: 0.3 },
  { id: "quad_form", label: "二次型与正定判别", domain: "LinearAlgebra", difficultyBias: 0.4 },
  { id: "clt_lln", label: "大数定律与中心极限定理", domain: "Probability", difficultyBias: 0.3 },
  { id: "dp_opt", label: "动态规划与最优子结构", domain: "CS408", difficultyBias: 0.4 },
  { id: "page_repl", label: "页面置换与抖动控制", domain: "CS408", difficultyBias: 0.3 },
  { id: "pipeline_haz", label: "指令流水线与冒险转发", domain: "CS408", difficultyBias: 0.4 },

  // Depth 4: High-Order Multi-Concept Mastery (6 nodes)
  { id: "power_series", label: "幂级数收敛域与展开", domain: "Calculus", difficultyBias: 0.5 },
  { id: "multi_calc", label: "多元偏导与梯度方向导数", domain: "Calculus", difficultyBias: 0.4 },
  { id: "ode_linear", label: "二阶常系数线性微分方程", domain: "Calculus", difficultyBias: 0.4 },
  { id: "svd_pca", label: "奇异值分解与主成分投影", domain: "LinearAlgebra", difficultyBias: 0.5 },
  { id: "mle_bayes", label: "极大似然与贝叶斯估计", domain: "Probability", difficultyBias: 0.4 },
  { id: "os_arch_perf", label: "多核一致性与访存优化", domain: "CS408", difficultyBias: 0.5 },

  // Depth 5: Capstone Synthesis (3 nodes)
  { id: "green_stokes", label: "格林/高斯/斯托克斯公式", domain: "Calculus", difficultyBias: 0.6 },
  { id: "opt_kkt", label: "拉格朗日乘数与凸优化 KKT", domain: "Calculus", difficultyBias: 0.6 },
  { id: "grad_descent", label: "二阶海森矩阵与梯度收敛", domain: "LinearAlgebra", difficultyBias: 0.6 },
];

export const SAMPLE_EDGES: readonly PrerequisiteEdge[] = [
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
  { from: "quad_form", to: "grad_descent", weight: 0.9 },
];

export function createSampleKnowledgeDAG(): KnowledgeDAG {
  return new KnowledgeDAG(SAMPLE_NODES, SAMPLE_EDGES);
}
