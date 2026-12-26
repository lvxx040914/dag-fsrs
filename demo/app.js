(function () {
  "use strict";

  var THEME_KEY = "yinxue_daily_theme_v1";
  var DF = window.DagFsrs;
  if (!DF) return;

  // Theme toggle
  var themeBtn = document.getElementById("themeToggleBtn");
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      var cur = document.documentElement.getAttribute("data-theme");
      var isDark = cur === "dark" || (!cur && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
      var next = isDark ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
      renderGraph();
      runSim();
    });
  }

  // Curated 12-node Calculus + Linear Algebra subgraph for clean visual interaction
  var DEMO_NODES = [
    { id: "real", label: "实数与确界", domain: "Calculus", x: 95, y: 58 },
    { id: "trig", label: "三角与指对", domain: "Calculus", x: 95, y: 154 },
    { id: "vec",  label: "向量空间",   domain: "LinearAlg", x: 95, y: 264 },
    { id: "mat",  label: "矩阵与分块", domain: "LinearAlg", x: 95, y: 350 },

    { id: "lim",  label: "函数极限",   domain: "Calculus", x: 285, y: 82 },
    { id: "cont", label: "连续与介值", domain: "Calculus", x: 285, y: 174 },
    { id: "rank", label: "行列式与秩", domain: "LinearAlg", x: 285, y: 306 },

    { id: "deriv", label: "导数与微分", domain: "Calculus", x: 475, y: 92 },
    { id: "mvt",   label: "中值定理",   domain: "Calculus", x: 475, y: 186 },
    { id: "eigen", label: "特征值分解", domain: "LinearAlg", x: 475, y: 306 },

    { id: "taylor", label: "泰勒展开",     domain: "Calculus", x: 660, y: 132 },
    { id: "kkt",    label: "拉格朗日乘数", domain: "Synthesis", x: 660, y: 266 }
  ];

  var DEMO_EDGES = [
    { from: "real", to: "lim", weight: 0.9 },
    { from: "trig", to: "lim", weight: 0.8 },
    { from: "lim",  to: "cont", weight: 0.9 },
    { from: "lim",  to: "deriv", weight: 0.95 },
    { from: "cont", to: "deriv", weight: 0.85 },
    { from: "cont", to: "mvt", weight: 0.9 },
    { from: "deriv", to: "mvt", weight: 0.95 },
    { from: "deriv", to: "taylor", weight: 0.85 },
    { from: "mvt",   to: "taylor", weight: 0.95 },
    { from: "vec",  to: "rank", weight: 0.85 },
    { from: "mat",  to: "rank", weight: 0.9 },
    { from: "rank", to: "eigen", weight: 0.9 },
    { from: "deriv", to: "kkt", weight: 0.9 },
    { from: "eigen", to: "kkt", weight: 0.85 }
  ];

  var nodePos = {};
  DEMO_NODES.forEach(function (n) { nodePos[n.id] = n; });

  var demoDag = new DF.KnowledgeDAG(DEMO_NODES, DEMO_EDGES);
  var sched = null;
  var simDay = 14;
  var selectedId = "taylor";
  var lastPropIds = new Set();
  var lastBackIds = new Set();
  var lastEdgeState = {}; // "from->to": "prop" | "back"

  function resetGraph() {
    sched = new DF.DagFsrsScheduler(demoDag, { gamma: 0.55, maxDepth: 3, maxBoostRatio: 0.35, weakRetrievabilityThreshold: 0.78 });
    simDay = 14;
    // Seed realistic staggered review history across days 1..12
    sched.review("real", DF.Rating.Good, 1);
    sched.review("trig", DF.Rating.Good, 2);
    sched.review("vec",  DF.Rating.Good, 2);
    sched.review("mat",  DF.Rating.Good, 3);
    sched.review("lim",  DF.Rating.Good, 4);
    sched.review("cont", DF.Rating.Hard, 5);
    sched.review("rank", DF.Rating.Good, 5);
    sched.review("deriv", DF.Rating.Good, 7);
    sched.review("mvt",   DF.Rating.Good, 8);
    sched.review("eigen", DF.Rating.Good, 9);
    sched.review("taylor", DF.Rating.Good, 11);
    sched.review("kkt",    DF.Rating.Good, 12);

    lastPropIds = new Set();
    lastBackIds = new Set();
    lastEdgeState = {};
    selectedId = "taylor";
    document.getElementById("eventLog").innerHTML =
      '<p class="log-muted">基线已就绪（Day 14）。点击右侧评分体验隐式增益传播或前置薄弱回溯。</p>';
    renderGraph();
    renderInspector();
  }

  function rFillColor(r) {
    var dark = document.documentElement.getAttribute("data-theme") === "dark" ||
      (!document.documentElement.getAttribute("data-theme") && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    if (r >= 0.85) return dark ? "#163022" : "#E8F6EC";
    if (r >= 0.70) return dark ? "#332814" : "#FFF5E0";
    return dark ? "#381B1D" : "#FDECEC";
  }
  function rStrokeColor(r) {
    var dark = document.documentElement.getAttribute("data-theme") === "dark" ||
      (!document.documentElement.getAttribute("data-theme") && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    if (r >= 0.85) return dark ? "#30D158" : "#248A3D";
    if (r >= 0.70) return dark ? "#FFB340" : "#B86E00";
    return dark ? "#FF6961" : "#D93025";
  }

  function renderGraph() {
    document.getElementById("simDayBadge").textContent = "Day " + simDay;
    var svg = document.getElementById("dagSvg");
    var html = '<defs><marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M2 2L8 5L2 8" fill="none" stroke="currentColor" stroke-width="1.6"/></marker></defs>';

    DEMO_EDGES.forEach(function (e) {
      var a = nodePos[e.from], b = nodePos[e.to];
      var key = e.from + "->" + e.to;
      var cls = "dag-edge" + (lastEdgeState[key] === "prop" ? " is-prop" : (lastEdgeState[key] === "back" ? " is-back" : ""));
      var x1 = a.x + 62, y1 = a.y, x2 = b.x - 62, y2 = b.y;
      var cx = (x1 + x2) / 2;
      html += '<path class="' + cls + '" d="M' + x1 + "," + y1 + " C" + cx + "," + y1 + " " + cx + "," + y2 + " " + x2 + "," + y2 + '"/>';
    });

    DEMO_NODES.forEach(function (n) {
      var r = sched.getRetrievability(n.id, simDay);
      var cls = "dag-node" +
        (n.id === selectedId ? " is-selected" : "") +
        (lastPropIds.has(n.id) ? " is-prop" : "") +
        (lastBackIds.has(n.id) ? " is-back" : "");
      html += '<g class="' + cls + '" data-nid="' + n.id + '" transform="translate(' + (n.x - 62) + "," + (n.y - 23) + ')">';
      html += '<rect width="124" height="46" fill="' + rFillColor(r) + '" stroke="' + rStrokeColor(r) + '"/>';
      html += '<text x="62" y="20" text-anchor="middle" font-weight="600">' + n.label + "</text>";
      html += '<text class="node-r" x="62" y="36" text-anchor="middle">R=' + Math.round(r * 100) + "% · S=" + sched.getCard(n.id).stability.toFixed(1) + "d</text>";
      html += "</g>";
    });

    svg.innerHTML = html;
    svg.querySelectorAll(".dag-node").forEach(function (g) {
      g.addEventListener("click", function () {
        selectedId = g.getAttribute("data-nid");
        renderGraph();
        renderInspector();
      });
    });
  }

  function renderInspector() {
    var node = demoDag.getNode(selectedId);
    var card = sched.getCard(selectedId);
    var r = sched.getRetrievability(selectedId, simDay);
    document.getElementById("inspDepth").textContent = "Depth " + demoDag.getDepth(selectedId);
    document.getElementById("inspDomain").textContent = node.domain || "Core";
    document.getElementById("inspTitle").textContent = node.label;
    document.getElementById("inspR").textContent = (r * 100).toFixed(1) + "%";
    document.getElementById("inspS").textContent = card.stability.toFixed(2);
    document.getElementById("inspD").textContent = card.difficulty.toFixed(2);
    document.getElementById("inspImp").textContent = String(card.implicitReviews);
  }

  function handleRate(ratingVal) {
    var out = sched.review(selectedId, ratingVal, simDay);
    lastPropIds = new Set(out.propagations.map(function (p) { return p.nodeId; }));
    lastBackIds = new Set(out.backtrack.map(function (b) { return b.nodeId; }));
    lastEdgeState = {};

    if (lastPropIds.size > 0) {
      var propScope = new Set(lastPropIds);
      propScope.add(selectedId);
      DEMO_EDGES.forEach(function (e) {
        if (propScope.has(e.from) && propScope.has(e.to)) lastEdgeState[e.from + "->" + e.to] = "prop";
      });
    } else if (lastBackIds.size > 0) {
      var backScope = new Set(lastBackIds);
      backScope.add(selectedId);
      DEMO_EDGES.forEach(function (e) {
        if (backScope.has(e.from) && backScope.has(e.to)) lastEdgeState[e.from + "->" + e.to] = "back";
      });
    }

    var lines = [];
    lines.push('<div class="log-item"><strong>' + demoDag.getNode(selectedId).label + "</strong> → S: " +
      out.previousCard.stability.toFixed(1) + "d → " + out.updatedCard.stability.toFixed(1) + "d（下次复习 +" + out.updatedCard.scheduledDays + "天）</div>");

    if (out.propagations.length > 0) {
      out.propagations.forEach(function (p) {
        var lbl = demoDag.getNode(p.nodeId).label;
        lines.push('<div class="log-item log-prop">↑ 隐式增益 [' + lbl + "] (hop=" + p.depth + "): +" +
          (p.boostRatio * 100).toFixed(1) + "% (S " + p.oldStability.toFixed(1) + "→" + p.newStability.toFixed(1) + "d)</div>");
      });
    } else if (out.backtrack.length > 0) {
      out.backtrack.forEach(function (b, idx) {
        lines.push('<div class="log-item log-back">⚠ 回溯 #" + (idx + 1) + " [' + b.label + "]: " + b.diagnostic + "</div>");
      });
    } else {
      lines.push('<div class="log-item log-muted">上游前置节点当前状态健康，无需额外回溯或传播。</div>');
    }

    document.getElementById("eventLog").innerHTML = lines.join("");
    renderGraph();
    renderInspector();
  }

  document.querySelectorAll("[data-rate]").forEach(function (btn) {
    btn.addEventListener("click", function () { handleRate(Number(btn.getAttribute("data-rate"))); });
  });
  document.getElementById("btnAdvance7").addEventListener("click", function () {
    simDay += 7;
    lastPropIds = new Set();
    lastBackIds = new Set();
    lastEdgeState = {};
    renderGraph();
    renderInspector();
  });
  document.getElementById("btnResetGraph").addEventListener("click", resetGraph);

  // ---------- Section 2: 180-Day Monte Carlo Benchmark ----------
  var fullDag = DF.createSampleKnowledgeDAG();

  function drawDualLineChart(svgId, seriesA, seriesB, accessor, yFormat, yMaxFixed) {
    var svg = document.getElementById(svgId);
    var W = 480, H = 210, padL = 44, padR = 14, padT = 18, padB = 30;
    var plotW = W - padL - padR, plotH = H - padT - padB;
    var maxVal = yMaxFixed || Math.max(1, ...seriesA.map(accessor), ...seriesB.map(accessor));
    var minVal = yMaxFixed ? 0.5 : 0;

    function ptX(i, len) { return padL + (i / Math.max(1, len - 1)) * plotW; }
    function ptY(v) { return padT + plotH - ((Math.max(minVal, Math.min(maxVal, v)) - minVal) / (maxVal - minVal)) * plotH; }
    function poly(arr) {
      return arr.map(function (p, i) { return ptX(i, arr.length).toFixed(1) + "," + ptY(accessor(p)).toFixed(1); }).join(" ");
    }

    var dark = document.documentElement.getAttribute("data-theme") === "dark" ||
      (!document.documentElement.getAttribute("data-theme") && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    var gridCol = dark ? "rgba(255,255,255,0.09)" : "rgba(0,0,0,0.08)";
    var txtCol = dark ? "#A1A1A6" : "#59595E";
    var vanCol = dark ? "#8E8E93" : "#86868B";
    var dagCol = dark ? "#64A8FF" : "#2F5D8C";

    var out = "";
    for (var g = 0; g <= 3; g++) {
      var frac = g / 3;
      var yv = minVal + (maxVal - minVal) * frac;
      var yy = ptY(yv).toFixed(1);
      out += '<line x1="' + padL + '" y1="' + yy + '" x2="' + (W - padR) + '" y2="' + yy + '" stroke="' + gridCol + '" stroke-width="1"/>';
      out += '<text x="' + (padL - 6) + '" y="' + (Number(yy) + 3) + '" text-anchor="end" font-size="10" fill="' + txtCol + '" font-family="monospace">' + yFormat(yv) + "</text>";
    }
    [1, 60, 120, 180].forEach(function (d) {
      var xx = ptX(d - 1, seriesA.length).toFixed(1);
      out += '<text x="' + xx + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10" fill="' + txtCol + '" font-family="monospace">D' + d + "</text>";
    });

    out += '<polyline fill="none" stroke="' + vanCol + '" stroke-width="2" stroke-dasharray="4 3" points="' + poly(seriesA) + '"/>';
    out += '<polyline fill="none" stroke="' + dagCol + '" stroke-width="2.4" points="' + poly(seriesB) + '"/>';
    // Legend top-left
    out += '<line x1="' + (padL + 8) + '" y1="10" x2="' + (padL + 24) + '" y2="10" stroke="' + vanCol + '" stroke-width="2" stroke-dasharray="4 3"/>';
    out += '<text x="' + (padL + 28) + '" y="13" font-size="10.5" fill="' + txtCol + '">Vanilla FSRS</text>';
    out += '<line x1="' + (padL + 115) + '" y1="10" x2="' + (padL + 131) + '" y2="10" stroke="' + dagCol + '" stroke-width="2.4"/>';
    out += '<text x="' + (padL + 135) + '" y="13" font-size="10.5" fill="' + dagCol + '" font-weight="600">DAG-FSRS</text>';
    svg.innerHTML = out;
  }

  function runSim() {
    var gamma = Number(document.getElementById("inpGamma").value);
    var cap = Number(document.getElementById("inpCap").value);
    var ret = Number(document.getElementById("inpRet").value);
    var seed = Number(document.getElementById("inpSeed").value);

    document.getElementById("valGamma").textContent = gamma.toFixed(2);
    document.getElementById("valCap").textContent = Math.round(cap * 100) + "%";
    document.getElementById("valRet").textContent = Math.round(ret * 100) + "%";
    document.getElementById("valSeed").textContent = String(seed);

    var res = DF.runMonteCarloComparison(fullDag, {
      seed: seed,
      days: 180,
      requestRetention: ret,
      schedulerOverrides: { gamma: gamma, maxBoostRatio: cap }
    });

    document.getElementById("kpiSaved").textContent = "-" + res.reviewsSavedPct.toFixed(1) + "%";
    document.getElementById("kpiSavedSub").textContent = "Vanilla " + res.vanilla.totalReviews + " → DAG " + res.dagFsrs.totalReviews + " 次";
    document.getElementById("kpiRet").textContent = (res.dagFsrs.avgTrueRetrievability * 100).toFixed(1) + "%";
    document.getElementById("kpiRetSub").textContent = "Vanilla " + (res.vanilla.avgTrueRetrievability * 100).toFixed(1) + "%";
    document.getElementById("kpiLapse").textContent = (res.dagFsrs.highTierFirstLapseRate * 100).toFixed(1) + "%";
    document.getElementById("kpiLapseSub").textContent = "Vanilla " + (res.vanilla.highTierFirstLapseRate * 100).toFixed(1) + "%";
    document.getElementById("kpiEvents").textContent = res.dagFsrs.implicitPropagations + " / " + res.dagFsrs.backtrackTriggers;

    drawDualLineChart("chartReviews", res.vanilla.series, res.dagFsrs.series, function (p) { return p.cumulativeReviews; }, function (v) { return String(Math.round(v)); }, 0);
    drawDualLineChart("chartRetention", res.vanilla.series, res.dagFsrs.series, function (p) { return p.avgRetrievability; }, function (v) { return Math.round(v * 100) + "%"; }, 1.0);
  }

  ["inpGamma", "inpCap", "inpRet", "inpSeed"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", runSim);
    document.getElementById(id).addEventListener("change", runSim);
  });
  document.getElementById("btnRunSim").addEventListener("click", runSim);

  resetGraph();
  runSim();
})();
