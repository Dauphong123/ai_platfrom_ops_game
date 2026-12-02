(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var mState = {
    tab: 'sim', // 'sim' | 'drills'
    simId: 'capacity', // 'capacity' | 'slo' | 'eval' | 'guardrail' | 'scaling'
    cap: {
      paramsB: 8,
      weightBytes: 2,
      kvBytes: 2,
      layers: 32,
      kvHeads: 8,
      headDim: 128,
      gpuMemGb: 24,
      gpuCount: 1,
      memFrac: 0.9,
      bwGbps: 300,
      pricePerGpuHr: 0.9,
      ctxLen: 4000,
      activationsGb: 1.5
    },
    slo: { targetPct: 99.9, monthlyReqsM: 10, burnRate: 14.4 },
    ev: { cases: 200, basePct: 90, candPct: 85, paired: false, discordantPct: 8 },
    guard: { modelMs: 600, regex: true, clf: true, judge: false, bufferStream: false },
    scale: { threads: 4, replicas: 4, cpuPct: 15, inflight: 75, targetInflight: 50 },
    drillFilter: 'all',
    activeDrillIdx: 0,
    drillInput: '',
    drillAnswered: false,
    drillOk: false,
    showFormulaHint: false
  };

  function renderCapacitySim() {
    var r = AIPE.calcCapacity(mState.cap);
    var usable = r.usableVram;
    var wPct = Math.min(100, Math.round((r.weightsGb / r.totalVram) * 100));
    var aPct = Math.min(100 - wPct, Math.round((mState.cap.activationsGb / r.totalVram) * 100));
    var kvPct = Math.min(100 - wPct - aPct, Math.round((r.kvRoomGb / r.totalVram) * 100));
    var fits = r.weightsGb + mState.cap.activationsGb <= usable;
    var costPer1M =
      r.decodeCeiling > 0
        ? ((mState.cap.pricePerGpuHr * mState.cap.gpuCount) / (r.decodeCeiling * Math.max(1, Math.min(8, r.maxUsers * 0.5)) * 3600)) * 1e6
        : 0;

    var presetBtns = AIPE.SIMULATOR_PRESETS.capacity
      .map(function (p) {
        return (
          '<button type="button" class="chip" data-action="load-cap-preset" data-pid="' +
          AIPE.esc(p.id) +
          '">' +
          AIPE.esc(p.name) +
          '</button>'
        );
      })
      .join('');

    return (
      '<div class="panel">' +
      '<div class="sim-head"><h3>GPU Memory, KV Capacity &amp; Decode Ceiling (Module 3 / 10)</h3>' +
      '<div class="filter-group">' +
      presetBtns +
      '</div></div>' +
      '<div class="sim-grid mt-16">' +
      '<div class="sim-controls">' +
      sliderRow('paramsB', 'Model Params (B)', mState.cap.paramsB, 1, 120, 1, 'B') +
      selectRow('weightBytes', 'Weight Precision', mState.cap.weightBytes, [
        { val: 2, label: 'BF16 / FP16 (2 B/param)' },
        { val: 1, label: 'FP8 (1 B/param)' },
        { val: 0.5, label: 'INT4 / AWQ (0.5 B/param)' }
      ]) +
      selectRow('kvBytes', 'KV Cache Precision', mState.cap.kvBytes, [
        { val: 2, label: 'BF16 KV (2 B)' },
        { val: 1, label: 'FP8 KV (1 B)' }
      ]) +
      sliderRow('gpuCount', 'GPUs per Replica (TP)', mState.cap.gpuCount, 1, 8, 1, 'GPUs') +
      sliderRow('gpuMemGb', 'VRAM per GPU (GB)', mState.cap.gpuMemGb, 16, 141, 8, 'GB') +
      sliderRow('ctxLen', 'Avg Context Length', mState.cap.ctxLen, 500, 16000, 500, 'tok') +
      '</div>' +
      '<div class="sim-readout">' +
      '<div class="block-label">VRAM ALLOCATION (' +
      mState.cap.gpuMemGb * mState.cap.gpuCount +
      ' GB = ' +
      r.totalVram.toFixed(1) +
      ' GiB TOTAL · ' +
      usable.toFixed(1) +
      ' GiB @ ' +
      Math.round(mState.cap.memFrac * 100) +
      '%)</div>' +
      '<div class="vram-bar">' +
      '<div class="vram-seg is-weights" style="width:' +
      wPct +
      '%" title="Weights"></div>' +
      '<div class="vram-seg is-act" style="width:' +
      aPct +
      '%" title="Activations"></div>' +
      '<div class="vram-seg is-kv" style="width:' +
      kvPct +
      '%" title="KV Cache"></div>' +
      '</div>' +
      '<div class="legend-row mono">' +
      '<span><i class="dot is-weights"></i> Weights: ' +
      r.weightsGb.toFixed(1) +
      ' GiB</span>' +
      '<span><i class="dot is-act"></i> Working: ' +
      mState.cap.activationsGb.toFixed(1) +
      ' GiB</span>' +
      '<span><i class="dot is-kv"></i> KV Room: ' +
      r.kvRoomGb.toFixed(1) +
      ' GiB</span>' +
      '</div>' +
      (!fits ? '<div class="feedback-banner is-err mt-12"><strong>OOM! Weights exceed usable GPU VRAM. Raise GPUs or quantize.</strong></div>' : '') +
      '<div class="metric-tiles mt-16">' +
      metricTile('KV / TOKEN', r.kvKiBPerTok.toFixed(0) + ' KiB') +
      metricTile('KV CAPACITY', r.kvTokens.toLocaleString() + ' tok') +
      metricTile('MAX USERS (MEM)', r.maxUsers + ' concurrent') +
      metricTile('DECODE CEILING (B=1)', Math.round(r.decodeCeiling) + ' tok/s') +
      metricTile('EST. BATCHED COST', costPer1M.toFixed(2) + ' EUR/1M') +
      '</div></div></div></div>'
    );
  }

  function renderSloSim() {
    var budgetPct = (100 - mState.slo.targetPct) / 100;
    var allowedMin = 43200 * budgetPct;
    var allowedReqs = Math.round(mState.slo.monthlyReqsM * 1e6 * budgetPct);
    var hoursToEmpty = mState.slo.burnRate > 0 ? 720 / mState.slo.burnRate : Infinity;
    var burned1h = (mState.slo.burnRate * 1) / 720 * 100;
    var alertState =
      mState.slo.burnRate >= 14.4
        ? { label: 'FAST BURN PAGE NOW (>=14.4x / 1h -> ' + burned1h.toFixed(1) + '% gone/h)', cls: 'pill-err' }
        : mState.slo.burnRate >= 6
        ? { label: 'HIGH BURN PAGE (>=6x / 6h -> 5% in 6h)', cls: 'pill-err' }
        : mState.slo.burnRate >= 3
        ? { label: 'SLOW BURN TICKET (>=3x / 24h -> 10% in 1d)', cls: 'pill-warn' }
        : mState.slo.burnRate > 1
        ? { label: 'DRIFTING (>1x / 3d -> Ticket)', cls: 'pill-warn' }
        : { label: 'NOMINAL (<=1x sustainable)', cls: 'pill-ok' };

    return (
      '<div class="panel">' +
      '<h3>SLO Error Budget &amp; Multi-Window Burn-Rate Alert Simulator (Module 8)</h3>' +
      '<div class="sim-grid mt-16">' +
      '<div class="sim-controls">' +
      sliderRow('sloTarget', 'Availability SLO Target (%)', mState.slo.targetPct, 99.0, 99.99, 0.05, '%') +
      sliderRow('sloReqs', 'Monthly Traffic (M reqs)', mState.slo.monthlyReqsM, 1, 50, 1, 'M') +
      sliderRow('sloBurn', 'Simulated Burn Rate (x)', mState.slo.burnRate, 0.5, 30, 0.2, 'x') +
      '</div>' +
      '<div class="sim-readout">' +
      '<span class="pill ' +
      alertState.cls +
      '">' +
      AIPE.esc(alertState.label) +
      '</span>' +
      '<div class="metric-tiles mt-16">' +
      metricTile('30-DAY BUDGET', allowedMin.toFixed(1) + ' min') +
      metricTile('ALLOWED FAILURES', allowedReqs.toLocaleString()) +
      metricTile('TIME TO EMPTY', isFinite(hoursToEmpty) ? hoursToEmpty.toFixed(1) + ' h' : 'Never') +
      metricTile('1H BUDGET SPENT', burned1h.toFixed(2) + '%') +
      '</div></div></div></div>'
    );
  }

  // Eval noise math (Module 7). Unpaired: two independent proportions.
  // Paired (same prompts, both versions): McNemar, where only the cases that flip between versions
  // (the discordant rate p_d) add noise: SE(delta) = sqrt((p_d - delta^2) / n).
  var Z_ALPHA = 1.96; // 95% two-sided
  var Z_BETA = 0.8416; // 80% power
  function evalNoise(o) {
    var n = o.cases;
    var p1 = o.basePct / 100;
    var p2 = o.candPct / 100;
    var d = Math.abs(p1 - p2);
    var se1 = Math.sqrt((p1 * (1 - p1)) / n) * 100;
    var se2 = Math.sqrt((p2 * (1 - p2)) / n) * 100;
    var seDiff;
    var requiredN;
    if (o.paired) {
      var pd = Math.max(o.discordantPct / 100, d); // at least |delta| of cases must flip to move the score by delta
      seDiff = Math.sqrt(Math.max(0, pd - d * d) / n) * 100;
      requiredN = d > 0 ? Math.pow(Z_ALPHA * Math.sqrt(pd) + Z_BETA * Math.sqrt(Math.max(0, pd - d * d)), 2) / (d * d) : Infinity;
    } else {
      seDiff = Math.sqrt((p1 * (1 - p1)) / n + (p2 * (1 - p2)) / n) * 100;
      var pBar = (p1 + p2) / 2;
      requiredN = d > 0
        ? Math.pow(Z_ALPHA * Math.sqrt(2 * pBar * (1 - pBar)) + Z_BETA * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2)), 2) / (d * d)
        : Infinity;
    }
    var diff = o.basePct - o.candPct;
    return {
      se1: se1,
      ci1: Z_ALPHA * se1,
      se2: se2,
      ci2: Z_ALPHA * se2,
      diff: diff,
      seDiff: seDiff,
      hiddenInNoise: Math.abs(diff) < Z_ALPHA * seDiff,
      requiredN: requiredN
    };
  }

  function renderEvalSim() {
    var ev = mState.ev;
    var r = evalNoise(ev);
    var nNeeded = isFinite(r.requiredN) ? Math.ceil(r.requiredN) : '-';

    return (
      '<div class="panel">' +
      '<h3>Eval CI Noise Visualizer: Paired vs Unpaired Sample Size (Module 7)</h3>' +
      '<div class="sim-grid mt-16">' +
      '<div class="sim-controls">' +
      sliderRow('evCases', 'Eval Suite Size (cases per version)', ev.cases, 50, 2500, 10, 'cases') +
      sliderRow('evBase', 'Baseline Pass Rate (%)', ev.basePct, 50, 99, 1, '%') +
      sliderRow('evCand', 'Candidate Pass Rate (%)', ev.candPct, 40, 99, 1, '%') +
      checkRow('evPaired', 'Paired: both versions run on the same prompts (McNemar)', ev.paired) +
      sliderRow('evDisc', 'Discordant rate, paired mode (cases that flip between versions)', ev.discordantPct, 1, 30, 1, '%') +
      '</div>' +
      '<div class="sim-readout">' +
      '<div class="feedback-banner ' +
      (r.hiddenInNoise ? 'is-err' : 'is-ok') +
      '"><strong>' +
      (r.hiddenInNoise
        ? 'HIDDEN: the ' + Math.abs(r.diff) + '-pt difference is within noise (< 1.96 x SE of the difference). Need ~' + nNeeded + (ev.paired ? ' paired' : ' unpaired') + ' cases for 80% power.'
        : 'SIGNAL CLEAR: the difference exceeds 1.96 x SE of the difference (' + (Z_ALPHA * r.seDiff).toFixed(1) + ' pts).') +
      '</strong></div>' +
      '<div class="metric-tiles mt-16">' +
      metricTile('BASELINE (95% CI)', ev.basePct + '% +- ' + r.ci1.toFixed(1) + ' pts') +
      metricTile('CANDIDATE (95% CI)', ev.candPct + '% +- ' + r.ci2.toFixed(1) + ' pts') +
      metricTile((ev.paired ? 'PAIRED' : 'UNPAIRED') + ' SE (DELTA)', r.seDiff.toFixed(2) + ' pts') +
      metricTile('DELTA', (r.diff > 0 ? '-' : '+') + Math.abs(r.diff) + ' pts') +
      metricTile('N FOR 80% POWER', nNeeded + ' / version') +
      '</div></div></div></div>'
    );
  }

  function renderGuardSim() {
    var g = mState.guard;
    var added = (g.regex ? 3 : 0) + (g.clf ? 35 : 0) + (g.judge ? 350 : 0);
    var totalTtft = g.bufferStream ? 5400 : g.modelMs + added;
    var sloOk = totalTtft <= 1000 && !g.bufferStream;

    return (
      '<div class="panel">' +
      '<h3>Guardrail Inline Latency Budget &amp; Streaming Checker (Module 7)</h3>' +
      '<div class="sim-grid mt-16">' +
      '<div class="sim-controls">' +
      sliderRow('guardModel', 'Model p95 TTFT Baseline (ms)', g.modelMs, 200, 900, 20, 'ms') +
      checkRow('guardRegex', 'PII Regex & Keyword Lists (~3 ms inline)', g.regex) +
      checkRow('guardClf', 'Small Injection/Toxicity Classifier (~35 ms inline)', g.clf) +
      checkRow('guardJudge', 'LLM-as-Judge Inline (~350 ms — DANGEROUS!)', g.judge) +
      checkRow('guardBuf', 'Buffer Full Output Before Inspecting (Case File 3)', g.bufferStream) +
      '</div>' +
      '<div class="sim-readout">' +
      '<div class="feedback-banner ' +
      (sloOk ? 'is-ok' : 'is-err') +
      '"><strong>' +
      (g.bufferStream
        ? 'STREAMING BROKEN: Output buffering makes TTFT equal total answer time (~5,400 ms)! Check chunks incrementally or sample async.'
        : sloOk
        ? 'WITHIN 1,000 ms TTFT SLO (' + (1000 - totalTtft) + ' ms headroom left).'
        : 'SLO BREACH (' + totalTtft + ' ms > 1,000 ms)! Move LLM-as-judge to async sampling.') +
      '</strong></div>' +
      '<div class="metric-tiles mt-16">' +
      metricTile('TTFT SLO', '1,000 ms') +
      metricTile('MODEL ALONE', g.modelMs + ' ms') +
      metricTile('INLINE GUARDRAILS', '+' + added + ' ms') +
      metricTile('RESULTING TTFT', totalTtft + ' ms') +
      '</div></div></div></div>'
    );
  }

  function renderScalingSim() {
    var sc = mState.scale;
    var cpuDesired = Math.max(1, Math.ceil((sc.replicas * sc.cpuPct) / 70));
    var kedaDesired = Math.max(1, Math.ceil((sc.replicas * sc.inflight) / sc.targetInflight));
    var wallMs = sc.threads === 1 ? 220 : 205;

    return (
      '<div class="panel">' +
      '<h3>100ms CPU Throttling &amp; KEDA vs CPU HPA Simulator (Modules 1 &amp; 2)</h3>' +
      '<div class="sim-grid mt-16">' +
      '<div class="sim-controls">' +
      selectRow('scaleThreads', '0.5 CPU Quota (50ms/100ms): Threads for 120ms Work', sc.threads, [
        { val: 1, label: '1 Thread -> 220 ms wall (vs 120ms unlimited)' },
        { val: 4, label: '4 Threads -> 205 ms wall (vs 30ms unlimited -> 7x slower!)' }
      ]) +
      sliderRow('scaleReps', 'Current Replicas', sc.replicas, 1, 12, 1, 'pods') +
      sliderRow('scaleCpu', 'Observed Proxy CPU%', sc.cpuPct, 5, 100, 5, '%') +
      sliderRow('scaleInflight', 'In-Flight Requests / Pod', sc.inflight, 10, 200, 5, 'req') +
      '</div>' +
      '<div class="sim-readout">' +
      '<div class="metric-tiles">' +
      metricTile('CPU HPA (70% TARGET)', cpuDesired + ' pods (' + (cpuDesired < sc.replicas ? 'SCALES DOWN!' : 'ok') + ')') +
      metricTile('KEDA (TARGET ' + sc.targetInflight + '/POD)', kedaDesired + ' pods') +
      metricTile('0.5 CPU WALL TIME', wallMs + ' ms (' + sc.threads + ' thread)') +
      '</div>' +
      '<p class="muted mt-12">CPU HPA shrinks I/O-bound proxies mid-spike because CPU stays low while sockets wait. KEDA tracks `inflight_requests`.</p>' +
      '</div></div></div>'
    );
  }

  function sliderRow(id, label, val, min, max, step, unit) {
    return (
      '<div class="ctrl-row">' +
      '<div class="ctrl-top"><label for="sim-' +
      id +
      '">' +
      AIPE.esc(label) +
      '</label><span class="mono">' +
      val +
      ' ' +
      AIPE.esc(unit) +
      '</span></div>' +
      '<input id="sim-' +
      id +
      '" type="range" min="' +
      min +
      '" max="' +
      max +
      '" step="' +
      step +
      '" value="' +
      val +
      '" data-sim-input="' +
      id +
      '" />' +
      '</div>'
    );
  }

  function selectRow(id, label, val, options) {
    return (
      '<div class="ctrl-row">' +
      '<div class="ctrl-top"><label for="sim-' +
      id +
      '">' +
      AIPE.esc(label) +
      '</label></div>' +
      '<select id="sim-' +
      id +
      '" class="input" data-sim-input="' +
      id +
      '">' +
      options
        .map(function (o) {
          return '<option value="' + o.val + '"' + (Number(o.val) === Number(val) ? ' selected' : '') + '>' + AIPE.esc(o.label) + '</option>';
        })
        .join('') +
      '</select></div>'
    );
  }

  function checkRow(id, label, checked) {
    return (
      '<label class="toggle-row">' +
      '<input type="checkbox" data-sim-input="' +
      id +
      '"' +
      (checked ? ' checked' : '') +
      ' />' +
      '<span>' +
      AIPE.esc(label) +
      '</span></label>'
    );
  }

  function metricTile(lbl, val) {
    return '<div class="metric-box"><span class="metric-label">' + AIPE.esc(lbl) + '</span><span class="metric-val mono">' + AIPE.esc(val) + '</span></div>';
  }

  function getFilteredDrills() {
    var all = AIPE.MATH_DRILLS || [];
    if (mState.drillFilter === 'all') return all;
    return all.filter(function (d) {
      if (mState.drillFilter === 'sys') return d.moduleId === 'm1' || d.moduleId === 'm2';
      if (mState.drillFilter === 'gpu') return d.moduleId === 'm3';
      return d.moduleId === 'm7' || d.moduleId === 'm8' || d.moduleId === 'm10';
    });
  }

  function renderDrills(container) {
    var st = AIPE.State.get();
    var drills = getFilteredDrills();
    if (mState.activeDrillIdx >= drills.length) mState.activeDrillIdx = 0;
    var d = drills[mState.activeDrillIdx];
    var solvedAll = (AIPE.MATH_DRILLS || []).filter(function (x) {
      return st.mathSolved[x.id] && st.mathSolved[x.id].solved;
    }).length;

    var pills = drills
      .map(function (item, idx) {
        var done = st.mathSolved[item.id] && st.mathSolved[item.id].solved;
        return (
          '<button type="button" class="chip mono ' +
          (idx === mState.activeDrillIdx ? 'is-active' : '') +
          (done ? ' is-done' : '') +
          '" data-action="pick-math" data-idx="' +
          idx +
          '">#' +
          (idx + 1) +
          (done ? ' ' + AIPE.Icons.svg('check', 12) : '') +
          '</button>'
        );
      })
      .join('');

    container.innerHTML =
      '<div class="view-header">' +
      '<div>' +
      '<h1>Whiteboard Math Lab</h1>' +
      '<p class="lead">Every number in Module 1, 2, 3, 7, 8, and 10 derived from first principles — zero notes needed in the interview.</p>' +
      '</div>' +
      '<div class="header-actions">' +
      '<div class="stat-chip mono">' +
      AIPE.Icons.svg('calculator', 15) +
      ' <span>' +
      solvedAll +
      ' / ' +
      (AIPE.MATH_DRILLS || []).length +
      ' Solved</span></div>' +
      '</div>' +
      '</div>' +
      '<div class="tab-bar">' +
      '<button type="button" class="tab-btn" data-action="set-tab" data-tab="sim">Interactive Simulators (5)</button>' +
      '<button type="button" class="tab-btn is-active" data-action="set-tab" data-tab="drills">Whiteboard Math Drills (' +
      (AIPE.MATH_DRILLS || []).length +
      ')</button>' +
      '</div>' +
      '<div class="toolbar">' +
      '<div class="filter-group">' +
      '<button type="button" class="chip ' +
      (mState.drillFilter === 'all' ? 'is-active' : '') +
      '" data-action="math-filter" data-f="all">All (24)</button>' +
      '<button type="button" class="chip ' +
      (mState.drillFilter === 'sys' ? 'is-active' : '') +
      '" data-action="math-filter" data-f="sys">M1-M2 Linux &amp; K8s (8)</button>' +
      '<button type="button" class="chip ' +
      (mState.drillFilter === 'gpu' ? 'is-active' : '') +
      '" data-action="math-filter" data-f="gpu">M3 GPU &amp; KV (7)</button>' +
      '<button type="button" class="chip ' +
      (mState.drillFilter === 'ops' ? 'is-active' : '') +
      '" data-action="math-filter" data-f="ops">M7-M10 SLOs, Cost &amp; 70B (9)</button>' +
      '</div></div>' +
      '<div class="chip-wrap mb-12">' +
      pills +
      '</div>' +
      '<div class="panel quiz-stage">' +
      '<div class="q-type-tag mono">' +
      AIPE.esc(d.moduleId.toUpperCase() + ' · ' + d.title) +
      '</div>' +
      '<h2 class="q-prompt">' +
      AIPE.esc(d.prompt) +
      '</h2>' +
      '<div class="mb-12">' +
      '<button type="button" class="btn btn-ghost btn-sm" data-action="toggle-hint">' +
      (mState.showFormulaHint ? 'Hide Formula Hint' : 'Show Formula Hint') +
      '</button>' +
      (mState.showFormulaHint ? '<div class="code-strip mono mt-8">' + AIPE.esc(d.formula) + '</div>' : '') +
      '</div>' +
      '<div class="numeric-entry">' +
      '<input id="math-drill-input" class="input mono" type="number" step="any" placeholder="Compute value..." value="' +
      AIPE.esc(mState.drillInput) +
      '"' +
      (mState.drillAnswered ? ' disabled' : '') +
      ' />' +
      '<span class="unit-badge mono">' +
      AIPE.esc(d.unit) +
      '</span>' +
      (!mState.drillAnswered
        ? '<button type="button" class="btn btn-primary" data-action="submit-math">Check</button>'
        : '') +
      '</div>' +
      (mState.drillAnswered
        ? '<div class="feedback-banner ' +
          (mState.drillOk ? 'is-ok' : 'is-err') +
          '">' +
          '<div class="fb-head">' +
          AIPE.Icons.svg(mState.drillOk ? 'check' : 'x', 16) +
          '<strong>' +
          (mState.drillOk ? 'Exact (+35 XP)' : 'Expected: ' + d.expected + ' ' + d.unit) +
          '</strong></div>' +
          '<p>' +
          AIPE.esc(d.steps) +
          '</p>' +
          '<div class="mt-12"><button type="button" class="btn btn-primary" data-action="next-math">Next Problem &rarr;</button></div></div>'
        : '') +
      '</div>';

    if (!mState.drillAnswered) {
      var mi = document.getElementById('math-drill-input');
      if (mi) mi.focus();
    }
  }

  function renderSims(container) {
    var st = AIPE.State.get();
    var solvedAll = (AIPE.MATH_DRILLS || []).filter(function (x) {
      return st.mathSolved[x.id] && st.mathSolved[x.id].solved;
    }).length;

    var simContent = '';
    if (mState.simId === 'capacity') simContent = renderCapacitySim();
    else if (mState.simId === 'slo') simContent = renderSloSim();
    else if (mState.simId === 'eval') simContent = renderEvalSim();
    else if (mState.simId === 'guardrail') simContent = renderGuardSim();
    else simContent = renderScalingSim();

    container.innerHTML =
      '<div class="view-header">' +
      '<div>' +
      '<h1>Whiteboard Math Lab</h1>' +
      '<p class="lead">Tune VRAM, KV cache, burn-rate alerts, eval CI intervals, guardrail latency budgets, and 100ms CPU throttling interactively.</p>' +
      '</div>' +
      '<div class="header-actions">' +
      '<div class="stat-chip mono">' +
      AIPE.Icons.svg('calculator', 15) +
      ' <span>' +
      solvedAll +
      ' / ' +
      (AIPE.MATH_DRILLS || []).length +
      ' Drills Solved</span></div>' +
      '</div>' +
      '</div>' +
      '<div class="tab-bar">' +
      '<button type="button" class="tab-btn is-active" data-action="set-tab" data-tab="sim">Interactive Simulators (5)</button>' +
      '<button type="button" class="tab-btn" data-action="set-tab" data-tab="drills">Whiteboard Math Drills (' +
      (AIPE.MATH_DRILLS || []).length +
      ')</button>' +
      '</div>' +
      '<div class="toolbar">' +
      '<div class="filter-group">' +
      '<button type="button" class="chip ' +
      (mState.simId === 'capacity' ? 'is-active' : '') +
      '" data-action="set-sim" data-sim="capacity">GPU &amp; KV Capacity</button>' +
      '<button type="button" class="chip ' +
      (mState.simId === 'slo' ? 'is-active' : '') +
      '" data-action="set-sim" data-sim="slo">SLO &amp; Burn Rate</button>' +
      '<button type="button" class="chip ' +
      (mState.simId === 'eval' ? 'is-active' : '') +
      '" data-action="set-sim" data-sim="eval">Eval CI Noise</button>' +
      '<button type="button" class="chip ' +
      (mState.simId === 'guardrail' ? 'is-active' : '') +
      '" data-action="set-sim" data-sim="guardrail">Guardrail Latency</button>' +
      '<button type="button" class="chip ' +
      (mState.simId === 'scaling' ? 'is-active' : '') +
      '" data-action="set-sim" data-sim="scaling">CPU Throttle &amp; KEDA</button>' +
      '</div></div>' +
      simContent;
  }

  function submitMathDrill() {
    var drills = getFilteredDrills();
    var d = drills[mState.activeDrillIdx];
    var inp = document.getElementById('math-drill-input');
    var raw = inp ? inp.value.trim() : mState.drillInput;
    if (!raw) return;
    var val = parseFloat(raw);
    if (isNaN(val)) return;
    mState.drillInput = raw;
    var ok = Math.abs(val - d.expected) <= (d.tolerance || 0);
    mState.drillAnswered = true;
    mState.drillOk = ok;
    AIPE.State.recordMathResult(d.id, ok);
    if (ok) {
      AIPE.Sound && AIPE.Sound.pass();
      var wk = 'm:' + d.id;
      if (AIPE.State.get().weakSpots[wk]) AIPE.State.recordWeakHit(wk);
    } else {
      AIPE.Sound && AIPE.Sound.fail();
      AIPE.State.recordWeakMiss('m', d.id, 'Math: ' + d.title);
    }
    render();
  }

  function handleInput(el) {
    var k = el.getAttribute('data-sim-input');
    if (!k) return;
    if (k === 'paramsB') mState.cap.paramsB = parseFloat(el.value);
    else if (k === 'weightBytes') mState.cap.weightBytes = parseFloat(el.value);
    else if (k === 'kvBytes') mState.cap.kvBytes = parseFloat(el.value);
    else if (k === 'gpuCount') mState.cap.gpuCount = parseInt(el.value, 10);
    else if (k === 'gpuMemGb') mState.cap.gpuMemGb = parseFloat(el.value);
    else if (k === 'ctxLen') mState.cap.ctxLen = parseInt(el.value, 10);
    else if (k === 'sloTarget') mState.slo.targetPct = parseFloat(el.value);
    else if (k === 'sloReqs') mState.slo.monthlyReqsM = parseFloat(el.value);
    else if (k === 'sloBurn') mState.slo.burnRate = parseFloat(el.value);
    else if (k === 'evCases') mState.ev.cases = parseInt(el.value, 10);
    else if (k === 'evBase') mState.ev.basePct = parseInt(el.value, 10);
    else if (k === 'evCand') mState.ev.candPct = parseInt(el.value, 10);
    else if (k === 'evPaired') mState.ev.paired = el.checked;
    else if (k === 'evDisc') mState.ev.discordantPct = parseInt(el.value, 10);
    else if (k === 'guardModel') mState.guard.modelMs = parseInt(el.value, 10);
    else if (k === 'guardRegex') mState.guard.regex = el.checked;
    else if (k === 'guardClf') mState.guard.clf = el.checked;
    else if (k === 'guardJudge') mState.guard.judge = el.checked;
    else if (k === 'guardBuf') mState.guard.bufferStream = el.checked;
    else if (k === 'scaleThreads') mState.scale.threads = parseInt(el.value, 10);
    else if (k === 'scaleReps') mState.scale.replicas = parseInt(el.value, 10);
    else if (k === 'scaleCpu') mState.scale.cpuPct = parseInt(el.value, 10);
    else if (k === 'scaleInflight') mState.scale.inflight = parseInt(el.value, 10);
    render();
  }

  function handleAction(action, el) {
    if (action === 'set-tab') {
      mState.tab = el.getAttribute('data-tab');
      render();
    } else if (action === 'set-sim') {
      mState.simId = el.getAttribute('data-sim');
      render();
    } else if (action === 'load-cap-preset') {
      var pid = el.getAttribute('data-pid');
      var preset = AIPE.SIMULATOR_PRESETS.capacity.find(function (p) {
        return p.id === pid;
      });
      if (preset) {
        mState.cap = JSON.parse(JSON.stringify(preset));
        render();
      }
    } else if (action === 'math-filter') {
      mState.drillFilter = el.getAttribute('data-f');
      mState.activeDrillIdx = 0;
      mState.drillInput = '';
      mState.drillAnswered = false;
      render();
    } else if (action === 'pick-math') {
      mState.activeDrillIdx = parseInt(el.getAttribute('data-idx'), 10);
      mState.drillInput = '';
      mState.drillAnswered = false;
      mState.showFormulaHint = false;
      render();
    } else if (action === 'toggle-hint') {
      mState.showFormulaHint = !mState.showFormulaHint;
      render();
    } else if (action === 'submit-math') {
      submitMathDrill();
    } else if (action === 'next-math') {
      var drills = getFilteredDrills();
      mState.activeDrillIdx = (mState.activeDrillIdx + 1) % drills.length;
      mState.drillInput = '';
      mState.drillAnswered = false;
      mState.showFormulaHint = false;
      render();
    }
  }

  function render() {
    var container = document.getElementById('view-mathlab');
    if (!container) return;
    if (mState.tab === 'drills') renderDrills(container);
    else renderSims(container);
  }

  function handleKey(e) {
    if (mState.tab === 'drills' && !mState.drillAnswered && e.key === 'Enter') {
      e.preventDefault();
      submitMathDrill();
      return true;
    }
    return false;
  }

  AIPE.MathLabView = {
    evalNoise: evalNoise,
    render: render,
    handleAction: handleAction,
    handleInput: handleInput,
    handleKey: handleKey,
    openSim: function (opts) {
      opts = opts || {};
      if (opts.tab) mState.tab = opts.tab;
      else mState.tab = 'sim';
      if (opts.simId) mState.simId = opts.simId;
      if (opts.filter) {
        mState.drillFilter = opts.filter;
        mState.activeDrillIdx = 0;
        mState.drillAnswered = false;
      }
      render();
    },
    openDrillById: function (id) {
      var idx = (AIPE.MATH_DRILLS || []).findIndex(function (x) {
        return x.id === id;
      });
      mState.tab = 'drills';
      mState.drillFilter = 'all';
      mState.activeDrillIdx = idx >= 0 ? idx : 0;
      mState.drillInput = '';
      mState.drillAnswered = false;
      render();
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
