(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  function esc(val) {
    if (AIPE.esc) return AIPE.esc(val);
    if (val === null || val === undefined) return '';
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatRich(text) {
    var safe = esc(text);
    safe = safe.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
    safe = safe.replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>');
    safe = safe.replace(/(^|[\s(>])\*([^\s*][^*]*?[^\s*]|[^\s*])\*(?=$|[\s.,;:!?<)])/g, '$1<em>$2</em>');
    return safe;
  }

  var PORTRAIT_META = {
    player: { name: 'Alex', initials: 'YOU', color: '#38bdf8', src: 'assets/portraits/player.png' },
    maya: { name: 'Maya Lin', initials: 'ML', color: '#f29e38', src: 'assets/portraits/maya.png' },
    devon: { name: 'Devon Park', initials: 'DP', color: '#3ec483', src: 'assets/portraits/devon.png' },
    priya: { name: 'Priya Nair', initials: 'PN', color: '#fbbf24', src: 'assets/portraits/priya.png' },
    lukas: { name: 'Lukas Weber', initials: 'LW', color: '#e85950', src: 'assets/portraits/lukas.png' },
    elena: { name: 'Elena Vance', initials: 'EV', color: '#38bdf8', src: 'assets/portraits/elena.png' }
  };

  var SCENE_META = {
    office: { label: 'Kestrel AI Engineering Workspace', c1: '#141a24', c2: '#f29e38', src: 'assets/scenes/scene-office.png' },
    whiteboard: { label: 'Architecture Whiteboard Room', c1: '#141a26', c2: '#38bdf8', src: 'assets/scenes/scene-whiteboard.png' },
    dashboard: { label: 'Data & RAG Command Center', c1: '#101824', c2: '#3ec483', src: 'assets/scenes/scene-dashboard.png' },
    warroom: { label: '03:14 UTC Incident War Room', c1: '#211116', c2: '#e85950', src: 'assets/scenes/scene-warroom.png' },
    boardroom: { label: 'Berlin Executive Architecture Board', c1: '#141923', c2: '#f29e38', src: 'assets/scenes/scene-boardroom.png' }
  };

  var MOOD_LABELS = {
    calm: 'CALM',
    pleased: 'ALIGNED',
    skeptical: 'CONCERNED',
    urgent: 'URGENT'
  };

  function buildFallbackDataUri(kind, key) {
    var svg = '';
    if (kind === 'portrait') {
      var pm = PORTRAIT_META[key] || PORTRAIT_META.player;
      svg =
        '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">' +
        '<rect width="256" height="256" fill="#131822"/>' +
        '<circle cx="128" cy="100" r="44" fill="#1f2736" stroke="' + pm.color + '" stroke-width="4"/>' +
        '<path d="M56 226 C56 176 92 154 128 154 C164 154 200 176 200 226" fill="#1f2736" stroke="' + pm.color + '" stroke-width="4"/>' +
        '<text x="128" y="112" text-anchor="middle" fill="' + pm.color + '" font-family="sans-serif" font-size="30" font-weight="700">' + pm.initials + '</text>' +
        '</svg>';
    } else {
      var sm = SCENE_META[key] || SCENE_META.office;
      svg =
        '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">' +
        '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="' + sm.c1 + '"/><stop offset="100%" stop-color="#0b0e14"/></linearGradient></defs>' +
        '<rect width="960" height="540" fill="url(#g)"/>' +
        '<path d="M0 360 Q240 280 480 340 T960 300" fill="none" stroke="' + sm.c2 + '" stroke-width="3" opacity="0.45"/>' +
        '<circle cx="720" cy="180" r="90" fill="' + sm.c2 + '" opacity="0.1"/>' +
        '</svg>';
    }
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  }

  function handleImgError(imgEl, kind, key) {
    if (!imgEl || imgEl.getAttribute('data-fallback-applied') === '1') return;
    imgEl.setAttribute('data-fallback-applied', '1');
    imgEl.src = buildFallbackDataUri(kind, key);
  }

  function renderPortrait(characterId, mood, size, showMoodBadge) {
    var key = PORTRAIT_META[characterId] ? characterId : 'player';
    var pm = PORTRAIT_META[key];
    var m = MOOD_LABELS[mood] ? mood : 'calm';
    var sz = size === 'lg' ? 'lg' : size === 'sm' ? 'sm' : 'md';
    var npc = AIPE.TEAM && AIPE.TEAM.npcs && AIPE.TEAM.npcs[key];
    var displayName = npc ? npc.name : pm.name;

    return (
      '<div class="portrait-wrap size-' + sz + ' is-' + m + '">' +
      '<div class="portrait-frame">' +
      '<img class="portrait-img" src="' + esc(pm.src) + '" alt="' + esc(displayName) + ' portrait" ' +
      'onerror="if(window.AIPE&&AIPE.Visuals)AIPE.Visuals.handleImgError(this,\'portrait\',\'' + esc(key) + '\')" />' +
      '</div>' +
      (showMoodBadge
        ? '<span class="portrait-mood mono is-' + m + '">' + MOOD_LABELS[m] + '</span>'
        : '') +
      '</div>'
    );
  }

  function renderSceneBanner(sceneKey, meta) {
    meta = meta || {};
    var key = SCENE_META[sceneKey] ? sceneKey : 'office';
    var sm = SCENE_META[key];
    var modeCls = meta.sceneMode === 'incident' ? ' is-incident' : '';
    return (
      '<div class="scene-banner' + modeCls + '">' +
      '<img class="scene-banner-img" src="' + esc(sm.src) + '" alt="' + esc(sm.label) + '" ' +
      'onerror="if(window.AIPE&&AIPE.Visuals)AIPE.Visuals.handleImgError(this,\'scene\',\'' + esc(key) + '\')" />' +
      '<div class="scene-banner-scrim"></div>' +
      '<div class="scene-banner-content">' +
      '<div class="scene-banner-top">' +
      (meta.badge ? '<span class="pill ' + (meta.sceneMode === 'incident' ? 'pill-err' : 'pill-warn') + ' mono">' + esc(meta.badge) + '</span>' : '') +
      (meta.concept ? '<span class="pill mono">' + esc(meta.concept) + '</span>' : '') +
      '</div>' +
      (meta.title ? '<h2 class="scene-banner-title">' + esc(meta.title) + '</h2>' : '') +
      (meta.subtitle ? '<p class="scene-banner-sub">' + formatRich(meta.subtitle) + '</p>' : '') +
      '</div>' +
      '</div>'
    );
  }

  function svgNode(x, y, w, h, title, sub, state) {
    var stroke = state === 'ok' ? '#3ec483' : state === 'err' ? '#e85950' : state === 'warn' ? '#f09a2b' : '#38bdf8';
    var fill = state === 'ok' ? 'rgba(62,196,131,0.12)' : state === 'err' ? 'rgba(232,89,80,0.14)' : state === 'warn' ? 'rgba(240,154,43,0.13)' : 'rgba(56,189,248,0.10)';
    return (
      '<g class="arch-node">' +
      '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="9" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.8"/>' +
      '<circle cx="' + (x + 13) + '" cy="' + (y + 15) + '" r="4" fill="' + stroke + '"/>' +
      '<text x="' + (x + 24) + '" y="' + (y + 19) + '" fill="#f0ede6" font-size="11.5" font-weight="600" font-family="\'IBM Plex Sans\', sans-serif">' + esc(title) + '</text>' +
      '<text x="' + (x + 12) + '" y="' + (y + 39) + '" fill="#b7c0d0" font-size="10" font-family="\'IBM Plex Mono\', monospace">' + esc(sub) + '</text>' +
      '</g>'
    );
  }

  function svgArrow(x1, y1, x2, y2, ok) {
    var col = ok === false ? '#e85950' : ok === true ? '#3ec483' : '#7f8ea3';
    var dash = ok === false ? ' stroke-dasharray="4 3"' : '';
    return (
      '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + col + '" stroke-width="1.8"' + dash + ' marker-end="url(#aipe-arrow)"/>'
    );
  }

  function wrapArchSvg(inner, footerText) {
    return (
      '<svg class="arch-diagram-svg" viewBox="0 0 640 220" role="img" aria-label="Live System Architecture Diagram">' +
      '<defs>' +
      '<marker id="aipe-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">' +
      '<path d="M 0 1 L 10 5 L 0 9 z" fill="#8b9ab0"/>' +
      '</marker>' +
      '</defs>' +
      '<rect x="1" y="1" width="638" height="218" rx="12" fill="#0d1118" stroke="#2c3240" stroke-width="1.2"/>' +
      inner +
      '<text x="18" y="202" fill="#9fa7b8" font-size="10.5" font-family="\'IBM Plex Mono\', monospace">' + esc(footerText) + '</text>' +
      '</svg>'
    );
  }

  function renderConceptIllustration(chapterId) {
    if (chapterId === 'ch0') {
      return wrapArchSvg(
        svgNode(20, 32, 134, 56, 'kind Cluster', 'K8s ' + ((AIPE.BeginnerGuide && AIPE.BeginnerGuide.ERA0_VERSIONS) ? AIPE.BeginnerGuide.ERA0_VERSIONS.kubernetes : '') + ' Local', 'ok') +
        svgArrow(154, 60, 180, 60, true) +
        svgNode(180, 32, 142, 56, 'Full Dev VM', 'WSL2 / RAM Check', 'info') +
        svgArrow(322, 60, 348, 60, true) +
        svgNode(348, 32, 134, 56, 'Git + Make', 'Up/Down/Verify', 'ok') +
        svgArrow(482, 60, 508, 60, true) +
        svgNode(508, 32, 112, 56, 'Cloud Guard', 'Quota + $50 Alt', 'warn') +
        svgNode(20, 114, 600, 52, '5-Folder Capstone Repository + NOTES.md', 'infra/  serving/  training/  llmops/  docs/ — rebuildable on a clean account', 'info'),
        'EPISODE 0: Reproducible local kind + Make + Git before cloud, guarded by $50 alerts'
      );
    }
    if (chapterId === 'ch1') {
      return wrapArchSvg(
        svgNode(20, 32, 134, 56, 'exec PID 1', 'SIGTERM Drains', 'ok') +
        svgArrow(154, 60, 182, 60, true) +
        svgNode(182, 32, 136, 56, 'FDs + Async', 'nofile + httpx', 'info') +
        svgArrow(318, 60, 346, 60, true) +
        svgNode(346, 32, 134, 56, 'SSE Keepalive', '15s Ping + Flushed', 'ok') +
        svgArrow(480, 60, 506, 60, true) +
        svgNode(506, 32, 114, 56, 'cgroups CPU', 'Quota >= Threads', 'warn') +
        svgNode(20, 114, 600, 52, 'Supply-Chain Container Hygiene', 'Pin image :tag@sha256 | Non-root USER 10001 | Clean env & unblocked OpenMP', 'ok'),
        'EPISODE 1: Linux PID 1 signals, ulimit/async FDs, SSE reverse-proxy keepalives & cgroups'
      );
    }
    if (chapterId === 'ch2') {
      return wrapArchSvg(
        svgNode(20, 32, 136, 56, 'Probes + PDB', 'Startup + preStop', 'ok') +
        svgArrow(156, 60, 182, 60, true) +
        svgNode(182, 32, 136, 56, 'KEDA + GW API', 'In-Flight + TTFT', 'warn') +
        svgArrow(318, 60, 344, 60, true) +
        svgNode(344, 32, 136, 56, 'Cilium + RBAC', 'Default-Deny NetPol', 'ok') +
        svgArrow(480, 60, 506, 60, true) +
        svgNode(506, 32, 114, 56, 'TF + ArgoCD', 'GitOps Reconcile', 'info') +
        svgNode(20, 114, 600, 52, 'Declarative Platform Control Plane', 'Startup 300s handles slow weight load; KEDA reads queue depth, not 70% CPU', 'info'),
        'EPISODE 2: Startup/readiness probes, graceful drain, KEDA + Gateway API & GitOps'
      );
    }
    if (chapterId === 'ch3') {
      return wrapArchSvg(
        svgNode(20, 32, 134, 56, 'Weights + Act', '1 GiB = 2^30 B', 'info') +
        svgArrow(154, 60, 182, 60, true) +
        svgNode(182, 32, 140, 56, 'KV Cache Math', 'GQA/MLA per Tok', 'warn') +
        svgArrow(322, 60, 350, 60, true) +
        svgNode(350, 32, 134, 56, 'Decode Limit', 'HBM BW + TP/Quant', 'ok') +
        svgArrow(484, 60, 510, 60, true) +
        svgNode(510, 32, 110, 56, 'config.json', 'MoE / MLA Read', 'ok') +
        svgNode(20, 114, 600, 52, 'GPU Economics: Utilization & Idle Waste', '30% util -> 2.22 EUR/1M tok | Idle 8xGPU weekend = 1,728 EUR burned', 'warn'),
        'EPISODE 3: VRAM & KV-cache math in GiB, memory-bandwidth decode bounds & utilization economics'
      );
    }
    if (chapterId === 'ch4') {
      return wrapArchSvg(
        svgNode(20, 32, 134, 56, 'MIG vs Slice', 'Hard Fault Iso', 'ok') +
        svgArrow(154, 60, 182, 60, true) +
        svgNode(182, 32, 136, 56, 'Driver + GFD', 'Pinned CUDA/K8s', 'info') +
        svgArrow(318, 60, 344, 60, true) +
        svgNode(344, 32, 136, 56, 'DCGM Metrics', 'SM Active vs Util', 'warn') +
        svgArrow(480, 60, 506, 60, true) +
        svgNode(506, 32, 114, 56, 'NVLink + XID', 'NCCL + Auto-Taint', 'ok') +
        svgNode(20, 114, 600, 52, 'GPU Operator + DRA Scheduling', 'Watch SM Active & power (not misleading GPU-Util); DCGM health + NPD taint XID 79 nodes', 'info'),
        'EPISODE 4: MIG hardware isolation, GPU Operator/GFD, DCGM SM-active alerts & XID recovery'
      );
    }
    if (chapterId === 'ch5') {
      return wrapArchSvg(
        svgNode(20, 32, 134, 56, 'vLLM Engine', 'Chunked + Prefix', 'ok') +
        svgArrow(154, 60, 182, 60, true) +
        svgNode(182, 32, 136, 56, 'llm-d Router', 'KV-Aware + EPP', 'warn') +
        svgArrow(318, 60, 346, 60, true) +
        svgNode(346, 32, 134, 56, 'OCI ModelCar', 'Pre-Pull + Warm', 'ok') +
        svgArrow(480, 60, 506, 60, true) +
        svgNode(506, 32, 114, 56, 'GuideLLM', 'Goodput Under SLA', 'info') +
        svgNode(20, 114, 600, 52, 'Little Law + 10-Team Serving Pool', 'L = lambda * W | Active Conc <= KV_pool / avg_KV | Disaggregated Prefill-Decode', 'ok'),
        'EPISODE 5: Continuous batching, PagedAttention, llm-d KV-aware routing, ModelCar & GuideLLM'
      );
    }
    if (chapterId === 'ch6') {
      return wrapArchSvg(
        svgNode(20, 32, 134, 56, 'Kueue Gang', 'Cohort Preempt', 'ok') +
        svgArrow(154, 60, 182, 60, true) +
        svgNode(182, 32, 136, 56, 'FSDP + QLoRA', '13.6M Adapters', 'info') +
        svgArrow(318, 60, 346, 60, true) +
        svgNode(346, 32, 134, 56, 'Young Checkpt', '54m + Atomic + 3x', 'warn') +
        svgArrow(480, 60, 506, 60, true) +
        svgNode(506, 32, 114, 56, 'MLflow + PR', 'Template Gate', 'ok') +
        svgNode(20, 114, 600, 52, 'Training -> Serving Promotion Boundary', 'Keep Kueue jobs atomic, pin chat_template hash, promote only via PR + canary', 'info'),
        'EPISODE 6: Kueue gang scheduling, FSDP/QLoRA, Young 54m checkpoints & MLflow lineage'
      );
    }
    if (chapterId === 'ch7') {
      return wrapArchSvg(
        svgNode(20, 32, 134, 56, 'LiteLLM + AR', 'Stream + 2-Stage', 'ok') +
        svgArrow(154, 60, 182, 60, true) +
        svgNode(182, 32, 136, 56, '690 Paired CI', '95% Power Gate', 'info') +
        svgArrow(318, 60, 346, 60, true) +
        svgNode(346, 32, 134, 56, 'Chunk Rails', '400ms Lookahead', 'warn') +
        svgArrow(480, 60, 506, 60, true) +
        svgNode(506, 32, 114, 56, 'MCP Bounds', 'Steps + Tok Cap', 'ok') +
        svgNode(20, 114, 600, 52, 'OTel GenAI Spans + Async LLM Judge', 'Sub-60ms inline budget with async deep judge protects <1s TTFT & stops runaway loops', 'ok'),
        'EPISODE 7: Unified gateway + Agent Router, 690-item paired evals, chunk rails & MCP caps'
      );
    }
    if (chapterId === 'ch8') {
      return wrapArchSvg(
        svgNode(20, 32, 134, 56, 'OpenCost 5L', '34,560 EUR -> Cut', 'ok') +
        svgArrow(154, 60, 182, 60, true) +
        svgNode(182, 32, 136, 56, 'Burn Alerts', '14.4x/6x PAGE', 'warn') +
        svgArrow(318, 60, 346, 60, true) +
        svgNode(346, 32, 134, 56, 'Kyverno/Cosign', 'Safetensors Only', 'ok') +
        svgArrow(480, 60, 506, 60, true) +
        svgNode(506, 32, 114, 56, 'EU AI Act', 'Art.26(6) + 25', 'info') +
        svgNode(20, 114, 600, 52, 'Burn: 14.4x/1h & 6x/6h PAGE | 3x/24h TICKET | Degrade Safely', 'Shed non-critical 70B -> 8B fallback on budget exhaustion; sign every artifact in CI', 'info'),
        'EPISODE 8: FinOps cost attribution, multi-window SRE burn alerts, supply chain & EU AI Act'
      );
    }
    if (chapterId === 'ch9') {
      return wrapArchSvg(
        svgNode(20, 34, 116, 54, '1. Stop Bleed', 'GitOps Revert', 'ok') +
        svgArrow(136, 61, 158, 61, true) +
        svgNode(158, 34, 120, 54, '2. Exact Error', 'Who/When/Trace', 'info') +
        svgArrow(278, 61, 300, 61, true) +
        svgNode(300, 34, 128, 54, '3. 1st Bad Hop', 'Proxy 4s < 5s', 'err') +
        svgArrow(428, 61, 450, 61, false) +
        svgNode(450, 34, 170, 54, '4. 1 Test + Blameless PM', '0.9% ECONNRESET Fixed', 'warn') +
        svgNode(20, 114, 600, 52, '6 Stack Layers: Hardware -> Kernel/Driver -> Pod -> Engine -> Gateway -> App/Eval', 'Collect ordered evidence before restarts (logs, OOM/XID, direct backend curl, tcpdump)', 'warn'),
        'EPISODE 9: 6-step debugging discipline across all 6 layers — never restart away evidence'
      );
    }
    return wrapArchSvg(
      svgNode(20, 32, 134, 56, '45m Design', '70B@500 = 16 H100', 'ok') +
      svgArrow(154, 60, 182, 60, true) +
      svgNode(182, 32, 136, 56, 'Clean Rebuild', '0 Hardcoded Keys', 'info') +
      svgArrow(318, 60, 346, 60, true) +
      svgNode(346, 32, 134, 56, '7-Part Report', 'ms + EUR + Limits', 'warn') +
      svgArrow(480, 60, 506, 60, true) +
      svgNode(506, 32, 114, 56, 'DACH Launch', '3 Stories + CKS', 'ok') +
      svgNode(20, 114, 600, 52, 'Staff Architecture Verification Loop', 'Architecture -> Math -> Reproducible Git Repo -> Live Metrics -> Known Limits', 'ok'),
      'EPISODE 10: 45-min capacity whiteboard, fresh-account rebuild, public write-up & career bar'
    );
  }

  function renderLiveArchitectureSvg(chapterId, config, evalResult) {
    var cfg = config || {};
    var validated = !!(evalResult && evalResult.metrics);
    var okMap = {};
    if (validated && Array.isArray(evalResult.controlFeedback)) {
      evalResult.controlFeedback.forEach(function (f) {
        okMap[f.id] = f.ok ? 'ok' : 'err';
      });
    }
    var st = function (id) { return validated ? (okMap[id] || 'warn') : 'info'; };
    var arrOk = function (id) { return validated ? st(id) === 'ok' : undefined; };
    var gateState = validated ? (evalResult.passed ? 'ok' : 'err') : 'info';
    var met = (evalResult && evalResult.metrics) || {};

    if (chapterId === 'ch0') {
      return wrapArchSvg(
        svgNode(20, 32, 134, 58, '1. Local Env', cfg.localCluster === 'kind-git-make' ? 'kind + Make' : 'Ad-Hoc Local', st('localCluster')) +
        svgArrow(154, 61, 180, 61, arrOk('localCluster')) +
        svgNode(180, 32, 138, 58, '2. Cloud Mode', cfg.cloudMode === 'full-vm-quota' ? 'Full VM+Quota' : 'Managed/Unset', st('cloudMode')) +
        svgArrow(318, 61, 344, 61, arrOk('cloudMode')) +
        svgNode(344, 32, 136, 58, '3. Spend Rail', cfg.billingGuard === 'alert-50-teardown' ? '$50+Teardown' : 'Soft Notice', st('billingGuard')) +
        svgArrow(480, 61, 506, 61, arrOk('billingGuard')) +
        svgNode(506, 32, 114, 58, '4. Repo Tree', cfg.repoStructure === 'five-folders-notes' ? '5-Fold+NOTES' : 'Flat Scratch', st('repoStructure')) +
        svgNode(20, 116, 600, 50, validated ? 'Bootstrap Validation Gate' : 'Draft Lab Setup (Unvalidated)', validated ? ((met.latency ? met.latency.value : '') + ' | Bill: ' + (met.cost ? met.cost.value : '') + ' | Repro: ' + (met.reliability ? met.reliability.value : '')) : 'Click Deploy & Validate Architecture to verify Day-0 lab reproducibility', gateState),
        validated ? 'VALIDATED DAY-0 LAB: kind+Make, VM quota, $50 teardown & 5-folder Git repo' : 'DRAFT SETUP: Configure local lab, VM, billing rail & repo structure, then validate'
      );
    }
    if (chapterId === 'ch1') {
      return wrapArchSvg(
        svgNode(20, 32, 134, 58, 'PID 1 + Hash', cfg.dockerfilePid1 === 'exec-nonroot-sha256' ? 'exec+NonRoot+SHA' : 'Shell / :latest', st('dockerfilePid1')) +
        svgArrow(154, 61, 180, 61, arrOk('dockerfilePid1')) +
        svgNode(180, 32, 138, 58, 'FD + Async', cfg.fdAsync === 'nofile-65536-async' ? '65536+AsyncPool' : 'Default 1024', st('fdAsync')) +
        svgArrow(318, 61, 344, 61, arrOk('fdAsync')) +
        svgNode(344, 32, 136, 58, 'SSE Proxy', cfg.sseRetry === 'keepalive-15s-prebyte' ? '15s Keepalive' : 'Buffered/60s', st('sseRetry')) +
        svgArrow(480, 61, 506, 61, arrOk('sseRetry')) +
        svgNode(506, 32, 114, 58, 'CPU cgroup', cfg.cpuCgroup === 'unthrottled-omp' ? 'Quota-Matched' : 'Contended OMP', st('cpuCgroup')) +
        svgNode(20, 116, 600, 50, validated ? 'Container Runtime Probe' : 'Draft Container Runtime (Unvalidated)', validated ? ((met.latency ? met.latency.value : '') + ' | Streams: ' + (met.reliability ? met.reliability.value : '')) : 'Click Deploy & Validate Architecture to run SIGTERM & 90s SSE stress test', gateState),
        validated ? 'VALIDATED LINUX CONTAINER: Clean SIGTERM, 65k FDs, 15s SSE keepalive & no throttle' : 'DRAFT TOPOLOGY: Configure Dockerfile, FDs, SSE proxy & cgroups, then validate'
      );
    }
    if (chapterId === 'ch2') {
      return wrapArchSvg(
        svgNode(20, 32, 134, 58, 'Probes+PDB', cfg.probesDrain === 'startup-300s-prestop-pdb' ? 'Startup+Drain' : 'Tight Liveness', st('probesDrain')) +
        svgArrow(154, 61, 180, 61, arrOk('probesDrain')) +
        svgNode(180, 32, 138, 58, 'Scale+GW', cfg.scalingGateway === 'keda-inflight-gwapi' ? 'KEDA+GW API' : 'CPU HPA 70%', st('scalingGateway')) +
        svgArrow(318, 61, 344, 61, arrOk('scalingGateway')) +
        svgNode(344, 32, 136, 58, 'Tenant Sec', cfg.tenantIsolation === 'cilium-quota-rbac' ? 'Cilium+Quota' : 'Flat Default NS', st('tenantIsolation')) +
        svgArrow(480, 61, 506, 61, arrOk('tenantIsolation')) +
        svgNode(506, 32, 114, 58, 'GitOps Cloud', cfg.gitopsCloud === 'tf-helm-argocd' ? 'TF+Helm+Argo' : 'Manual Apply', st('gitopsCloud')) +
        svgNode(20, 116, 600, 50, validated ? 'Cluster Lifecycle Gate' : 'Draft Cluster Topology (Unvalidated)', validated ? ((met.latency ? met.latency.value : '') + ' | Drift/Drop: ' + (met.reliability ? met.reliability.value : '')) : 'Click Deploy & Validate Architecture to test rollout drain & Cilium isolation', gateState),
        validated ? 'VALIDATED K8S PLATFORM: Zero crashloops, queue autoscaling, Cilium NetPol & GitOps' : 'DRAFT TOPOLOGY: Configure probes, autoscaling, isolation & GitOps, then validate'
      );
    }
    if (chapterId === 'ch3') {
      return wrapArchSvg(
        svgNode(20, 32, 134, 58, 'Units+Cap', cfg.unitCheck === 'gib-90pct-1.5g' ? 'GiB+Act Headrm' : 'Naive Decimal', st('unitCheck')) +
        svgArrow(154, 61, 180, 61, arrOk('unitCheck')) +
        svgNode(180, 32, 138, 58, 'L4+KV Size', cfg.l4Config === 'int4-fp8kv-sized' ? 'INT4+FP8 KV' : 'FP16 Oversized', st('l4Config')) +
        svgArrow(318, 61, 344, 61, arrOk('l4Config')) +
        svgNode(344, 32, 136, 58, 'Decode Fix', cfg.singleUserFix === 'tp-quant-speculative' ? 'TP+Quant+Spec' : 'Add Replicas', st('singleUserFix')) +
        svgArrow(480, 61, 506, 61, arrOk('singleUserFix')) +
        svgNode(506, 32, 114, 58, 'config.json', cfg.configInspection === 'read-config-moe-mla' ? 'MoE/MLA Read' : 'Param RuleOnly', st('configInspection')) +
        svgNode(20, 116, 600, 50, validated ? 'Memory & Compute Audit' : 'Draft Capacity Plan (Unvalidated)', validated ? ((met.latency ? met.latency.value : '') + ' | Unit Cost: ' + (met.cost ? met.cost.value : '')) : 'Click Deploy & Validate Architecture to check L4 fit, tok/s & MoE memory math', gateState),
        validated ? 'VALIDATED CAPACITY MATH: L4 INT4+FP8 KV fits with 30-user headroom & TP/Spec speed' : 'DRAFT CAPACITY PLAN: Check binary GiB, quantization, HBM bounds & config.json'
      );
    }
    if (chapterId === 'ch4') {
      return wrapArchSvg(
        svgNode(20, 32, 134, 58, 'GPU Slice', cfg.gpuSharing === 'mig-whole-dev-tainted' ? 'MIG / Whole' : 'Prod TimeSlice', st('gpuSharing')) +
        svgArrow(154, 61, 180, 61, arrOk('gpuSharing')) +
        svgNode(180, 32, 138, 58, 'Driver+GFD', cfg.driverMatch === 'gfd-cuda-pinned' ? 'Pinned CUDA/GFD' : 'Unpinned Node', st('driverMatch')) +
        svgArrow(318, 61, 344, 61, arrOk('driverMatch')) +
        svgNode(344, 32, 136, 58, 'DCGM Alert', cfg.dcgmAlerts === 'sm-active-power-idle' ? 'SM Active+W' : 'GPU-Util Only', st('dcgmAlerts')) +
        svgArrow(480, 61, 506, 61, arrOk('dcgmAlerts')) +
        svgNode(506, 32, 114, 58, 'XID / NCCL', cfg.interconnectXid === 'nvlink-nccl-autotaint' ? 'NVLink+Taint' : 'Ignore PCIe', st('interconnectXid')) +
        svgNode(20, 116, 600, 50, validated ? 'GPU Cluster Health' : 'Draft GPU Cluster (Unvalidated)', validated ? ((met.latency ? met.latency.value : '') + ' | Isolation: ' + (met.reliability ? met.reliability.value : '')) : 'Click Deploy & Validate Architecture to test MIG fault isolation & XID auto-taint', gateState),
        validated ? 'VALIDATED GPU FLEET: Hardware MIG isolation, GFD pinning, SM Active & XID cordon' : 'DRAFT TOPOLOGY: Configure GPU sharing, driver pinning, DCGM & NVLink handling'
      );
    }
    if (chapterId === 'ch5') {
      return wrapArchSvg(
        svgNode(20, 32, 134, 58, 'vLLM Flags', cfg.engineFlags === 'chunked-prefix-clean' ? 'Chunked+Prefix' : 'Baseline Naive', st('engineFlags')) +
        svgArrow(154, 61, 180, 61, arrOk('engineFlags')) +
        svgNode(180, 32, 138, 58, 'Router Pool', cfg.routingStack === 'llmd-inferencepool' ? 'llm-d KV-Aware' : 'Round-Robin', st('routingStack')) +
        svgArrow(318, 61, 344, 61, arrOk('routingStack')) +
        svgNode(344, 32, 136, 58, 'Cold Start', cfg.coldStartFix === 'prepull-modelcar-warm' ? 'ModelCar+Warm' : 'Hub Download', st('coldStartFix')) +
        svgArrow(480, 61, 506, 61, arrOk('coldStartFix')) +
        svgNode(506, 32, 114, 58, 'Goodput', cfg.benchmarkMode === 'guidellm-goodput-eval' ? 'GuideLLM+Eval' : 'Req/s Average', st('benchmarkMode')) +
        svgNode(20, 116, 600, 50, validated ? 'Serving & 10-Team SLA' : 'Draft Serving Stack (Unvalidated)', validated ? ((met.latency ? met.latency.value : '') + ' | Cold/Hit: ' + (met.cost ? met.cost.value : '')) : 'Click Deploy & Validate Architecture to test 10-team spike, KV routing & ModelCar', gateState),
        validated ? 'VALIDATED SERVING STACK: Chunked+Prefix, llm-d KV routing, ModelCar & GuideLLM' : 'DRAFT TOPOLOGY: Tune vLLM flags, router, weight pre-pull & benchmarking'
      );
    }
    if (chapterId === 'ch6') {
      return wrapArchSvg(
        svgNode(20, 32, 134, 58, 'Scheduler', cfg.queueScheduler === 'kueue-gang-cohort' ? 'Kueue Gang' : 'BestEffort Pods', st('queueScheduler')) +
        svgArrow(154, 61, 180, 61, arrOk('queueScheduler')) +
        svgNode(180, 32, 138, 58, 'Fit + LoRA', cfg.parallelLora === 'fsdp-qlora-multiadapter' ? 'FSDP+QLoRA' : 'FullWeights Copy', st('parallelLora')) +
        svgArrow(318, 61, 344, 61, arrOk('parallelLora')) +
        svgNode(344, 32, 136, 58, 'Checkpoints', cfg.checkpointSafety === 'young-atomic-last3' ? '54m+Atomic+3x' : '6h Non-Atomic', st('checkpointSafety')) +
        svgArrow(480, 61, 506, 61, arrOk('checkpointSafety')) +
        svgNode(506, 32, 114, 58, 'Promotion', cfg.lineageServing === 'mlflow-pr-template' ? 'MLflow+PRGate' : 'Raw SCP Weights', st('lineageServing')) +
        svgNode(20, 116, 600, 50, validated ? 'Training Cluster & Lineage' : 'Draft Training Pipeline (Unvalidated)', validated ? ((met.latency ? met.latency.value : '') + ' | Cost/Waste: ' + (met.cost ? met.cost.value : '')) : 'Click Deploy & Validate Architecture to test gang queue, Young interval & promotion', gateState),
        validated ? 'VALIDATED TRAINING OPS: Kueue gang cohorts, FSDP+QLoRA, 54m atomic & MLflow' : 'DRAFT TOPOLOGY: Configure Kueue, QLoRA strategy, checkpointing & lineage'
      );
    }
    if (chapterId === 'ch7') {
      return wrapArchSvg(
        svgNode(20, 32, 134, 58, 'GW + Router', cfg.gatewayStack === 'litellm-agentrouter-buffer' ? 'LiteLLM+2-Stage' : 'Unbuffered', st('gatewayStack')) +
        svgArrow(154, 61, 180, 61, arrOk('gatewayStack')) +
        svgNode(180, 32, 138, 58, 'CI Eval Gate', cfg.evalGate === 'paired-690-canary' ? '690 Paired+Can' : '120 Unpaired', st('evalGate')) +
        svgArrow(318, 61, 344, 61, arrOk('evalGate')) +
        svgNode(344, 32, 136, 58, 'Guardrails', cfg.guardrailPath === 'budget-regex-chunk' ? '<60ms + 400ms' : 'Inline LLM', st('guardrailPath')) +
        svgArrow(480, 61, 506, 61, arrOk('guardrailPath')) +
        svgNode(506, 32, 114, 58, 'Agent MCP', cfg.agentMcp === 'session-step-token-cap' ? 'Step+Tok Caps' : 'Unbounded Loop', st('agentMcp')) +
        svgNode(20, 116, 600, 50, validated ? 'LLMOps Control Plane' : 'Draft LLMOps Gate (Unvalidated)', validated ? ((met.latency ? met.latency.value : '') + ' | Block/Cap: ' + (met.reliability ? met.reliability.value : '')) : 'Click Deploy & Validate Architecture to measure rail overhead, CI power & MCP caps', gateState),
        validated ? 'VALIDATED LLMOPS: LiteLLM+Agent Router, 690-item CI, <60ms rails & MCP caps' : 'DRAFT TOPOLOGY: Configure gateway, eval gate, streaming guardrails & agent caps'
      );
    }
    if (chapterId === 'ch8') {
      return wrapArchSvg(
        svgNode(20, 32, 134, 58, 'FinOps 5L', cfg.finopsBilling === 'scheduled-opencost-5levers' ? 'OpenCost+5Lev' : 'No Chargeback', st('finopsBilling')) +
        svgArrow(154, 61, 180, 61, arrOk('finopsBilling')) +
        svgNode(180, 32, 138, 58, 'SLO Burn', cfg.sloDegradation === 'sre-burn-headroom-degrade' ? '14.4x/6x+Degr' : '1m Spike+Flat', st('sloDegradation')) +
        svgArrow(318, 61, 344, 61, arrOk('sloDegradation')) +
        svgNode(344, 32, 136, 58, 'Supply Chain', cfg.supplyChain === 'kyverno-cosign-safetensors-netpol' ? 'Cosign+Safe' : 'Legacy Pickle', st('supplyChain')) +
        svgArrow(480, 61, 506, 61, arrOk('supplyChain')) +
        svgNode(506, 32, 114, 58, 'EU AI Act', cfg.euLineage === 'art26-6mo-art25-track' ? 'Art26+6m+Art25' : '30d Partial', st('euLineage')) +
        svgNode(20, 116, 600, 50, validated ? 'Governance, FinOps & Compliance' : 'Draft Governance Plan (Unvalidated)', validated ? ((met.cost ? met.cost.value : '') + ' | Audit: ' + (met.reliability ? met.reliability.value : '')) : 'Click Deploy & Validate Architecture to test burn alerts, OpenCost & EU compliance', gateState),
        validated ? 'VALIDATED GOVERNANCE: 5 FinOps levers, 14.4x/6x burn, Cosign/Kyverno & EU Art.26/25' : 'DRAFT PLAN: Configure FinOps, SLO degradation, supply chain & EU AI Act controls'
      );
    }
    if (chapterId === 'ch9') {
      return wrapArchSvg(
        svgNode(20, 32, 134, 58, '1. Triage', cfg.initialMove === 'exact-symptom-gitops-stop' ? 'Revert+Sympt' : 'Restart Pods', st('initialMove')) +
        svgArrow(154, 61, 180, 61, arrOk('initialMove')) +
        svgNode(180, 32, 138, 58, '2. Evidence', cfg.evidenceOrder === 'ordered-zero-restarts-direct-tcpdump' ? '0-Restart+TCP' : 'Wipe+Guess', st('evidenceOrder')) +
        svgArrow(318, 61, 344, 61, arrOk('evidenceOrder')) +
        svgNode(344, 32, 136, 58, '3. Hop Fix', cfg.timeoutFix === 'gateway-4s-lt-server-5s' ? 'GW 4s < Srv 5s' : 'Retry 3x Pool', st('timeoutFix')) +
        svgArrow(480, 61, 506, 61, arrOk('timeoutFix')) +
        svgNode(506, 32, 114, 58, '4. Prevent', cfg.preventionPlan === 'blameless-10s-test-alert' ? '10s Test+PM' : 'Blame Author', st('preventionPlan')) +
        svgNode(20, 116, 600, 50, validated ? 'SEV-1 War Room Containment' : 'Draft Incident Plan (Unvalidated)', validated ? ((met.latency ? met.latency.value : '') + ' | ECONNRESET: ' + (met.reliability ? met.reliability.value : '')) : 'Click Deploy & Validate Architecture to isolate 0.9% ECONNRESET first bad hop', gateState),
        validated ? 'WAR ROOM CONTAINED: Preserved evidence, aligned GW 4s < Srv 5s & regression test' : 'DRAFT RESPONSE PLAN: Pick ordered triage steps before editing production'
      );
    }
    return wrapArchSvg(
      svgNode(20, 32, 134, 58, 'Whiteboard', cfg.whiteboard70b === '14-h100-full-design' ? '16 H100s Full' : 'Guess+Omit', st('whiteboard70b')) +
      svgArrow(154, 61, 180, 61, arrOk('whiteboard70b')) +
      svgNode(180, 32, 138, 58, 'Portability', cfg.repoPortability === 'fresh-account-tradeoffs-limits' ? '0-Key Rebuild' : 'Manual Console', st('repoPortability')) +
      svgArrow(318, 61, 344, 61, arrOk('repoPortability')) +
      svgNode(344, 32, 136, 58, 'Write-Up', cfg.publicWriteup === '7part-ms-eur-post' ? '7-Part Numbers' : 'Link-Only', st('publicWriteup')) +
      svgArrow(480, 61, 506, 61, arrOk('publicWriteup')) +
      svgNode(506, 32, 114, 58, 'Career Bar', cfg.careerExecution === '3stories-dach-cks-pr' ? '3 Stories+PR' : 'Mass Apply', st('careerExecution')) +
      svgNode(20, 116, 600, 50, validated ? 'Capstone Sign-Off Score' : 'Draft Capstone Review (Unvalidated)', validated ? ((met.latency ? met.latency.value : '') + ' | Sign-Off: ' + (met.reliability ? met.reliability.value : '')) : 'Click Deploy & Validate Architecture to run 45-min Staff design & clean-account audit', gateState),
      validated ? 'STAFF CAPSTONE PASSED: 14-H100 math, clean-account rebuild, 7-part post & stories' : 'DRAFT CAPSTONE: Finalize whiteboard capacity, repo portability, write-up & stories'
    );
  }

  function renderBadgeSvg(badgeId, unlocked, size) {
    var sz = size || 48;
    var palette = {
      'reproducible-builder': { accent: '#38bdf8', glyph: '<rect x="16" y="16" width="20" height="20" rx="4" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M21 26 L24.5 29.5 L31 22.5" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>' },
      'linux-foundation': { accent: '#2dd4bf', glyph: '<polyline points="17 21 23 26 17 31" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><line x1="25" y1="31" x2="35" y2="31" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>' },
      'gitops-architect': { accent: '#60a5fa', glyph: '<circle cx="20" cy="19" r="3" fill="none" stroke="currentColor" stroke-width="2.1"/><circle cx="32" cy="19" r="3" fill="none" stroke="currentColor" stroke-width="2.1"/><circle cx="26" cy="33" r="3" fill="none" stroke="currentColor" stroke-width="2.1"/><path d="M20 22 V26 L26 30 M32 22 V26 L26 30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' },
      'capacity-mathematician': { accent: '#f09a2b', glyph: '<path d="M17 18 H35 L25 26 L35 34 H17" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>' },
      'gpu-orchestrator': { accent: '#fb923c', glyph: '<rect x="17" y="17" width="18" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="2.2"/><rect x="22" y="22" width="8" height="8" fill="currentColor"/><path d="M22 13V17 M30 13V17 M22 35V39 M30 35V39 M13 22H17 M13 30H17 M35 22H39 M35 30H39" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>' },
      'serving-architect': { accent: '#3ec483', glyph: '<path d="M16 26 H34 M28 20 L34 26 L28 32 M14 18 H26 M14 34 H24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' },
      'training-orchestrator': { accent: '#c084fc', glyph: '<path d="M16 34 C19 20 25 20 28 28 C30 33 34 22 36 17" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/><circle cx="36" cy="17" r="2.5" fill="currentColor"/>' },
      'llmops-guardian': { accent: '#fbbf24', glyph: '<path d="M26 14 L36 18 V26 C36 33 26 38 26 38 C26 38 16 33 16 26 V18 Z" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round"/><polyline points="22 26 25 29 31 22" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>' },
      'platform-governor': { accent: '#a78bfa', glyph: '<polygon points="26 14 36 20 36 32 26 38 16 32 16 20" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="26" cy="26" r="4" fill="currentColor"/>' },
      'incident-commander': { accent: '#e85950', glyph: '<polygon points="27 14 18 27 25 27 24 38 34 24 27 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>' },
      'staff-capstone': { accent: '#f59e0b', glyph: '<polygon points="26 13 29.5 21 38 22 31.8 28 33.4 36.5 26 32.3 18.6 36.5 20.2 28 14 22 22.5 21" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/>' },
      'trusted-leader': { accent: '#38bdf8', glyph: '<circle cx="20" cy="24" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="32" cy="24" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M14 35 C15 30 25 30 26 35 M26 35 C27 30 37 30 38 35" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' },
      'zero-downtime': { accent: '#3ec483', glyph: '<circle cx="26" cy="26" r="10" fill="none" stroke="currentColor" stroke-width="2.2"/><polyline points="21 26 24.5 29.5 31.5 22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' }
    };
    var item = palette[badgeId] || palette['reproducible-builder'];
    var col = unlocked ? item.accent : '#5a6375';
    var bg = unlocked ? 'rgba(20,26,36,0.96)' : 'rgba(18,20,26,0.65)';
    return (
      '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 52 52" class="badge-svg ' + (unlocked ? 'is-unlocked' : 'is-locked') + '" style="color:' + col + '" aria-hidden="true">' +
      '<polygon points="26,3 47,14 47,38 26,49 5,38 5,14" fill="' + bg + '" stroke="' + col + '" stroke-width="' + (unlocked ? '2.2' : '1.3') + '" stroke-dasharray="' + (unlocked ? '' : '3 3') + '"/>' +
      item.glyph +
      '</svg>'
    );
  }

  function renderMetricGauges(metrics, teamTrust, isValidated) {
    var m = metrics || {};
    var validated = isValidated !== false;
    var items = [
      m.latency || { label: 'Latency', value: '--', target: '--', ok: true, pct: 50 },
      m.cost || { label: 'Cost / Recall', value: '--', target: '--', ok: true, pct: 50 },
      m.reliability || { label: 'Reliability', value: '--', target: '--', ok: true, pct: 50 },
      {
        label: 'Team Trust',
        value: (typeof teamTrust === 'number' ? teamTrust : 60) + '%',
        target: '>= 60% healthy',
        ok: (typeof teamTrust === 'number' ? teamTrust : 60) >= 50,
        pct: typeof teamTrust === 'number' ? teamTrust : 60,
        alwaysLive: true
      }
    ];

    return (
      '<div class="telemetry-gauge-grid">' +
      items
        .map(function (it) {
          var live = validated || !!it.alwaysLive;
          var cls = live ? (it.ok ? 'is-ok' : 'is-err') : 'is-draft';
          var pct = live ? Math.max(8, Math.min(100, Number(it.pct) || 50)) : 0;
          var valStr = live ? it.value : 'Pending Test';
          return (
            '<div class="telemetry-gauge ' + cls + '">' +
            '<div class="tg-head"><span class="tg-lbl">' + esc(it.label) + '</span><strong class="tg-val mono">' + esc(valStr) + '</strong></div>' +
            '<div class="tg-bar"><div class="tg-bar-fill" style="width:' + pct + '%"></div></div>' +
            '<div class="tg-target mono muted">Target: ' + esc(it.target) + '</div>' +
            '</div>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  AIPE.formatRich = formatRich;
  AIPE.Visuals = {
    PORTRAIT_META: PORTRAIT_META,
    SCENE_META: SCENE_META,
    formatRich: formatRich,
    handleImgError: handleImgError,
    buildFallbackDataUri: buildFallbackDataUri,
    renderPortrait: renderPortrait,
    renderSceneBanner: renderSceneBanner,
    renderConceptIllustration: renderConceptIllustration,
    renderLiveArchitectureSvg: renderLiveArchitectureSvg,
    renderBadgeSvg: renderBadgeSvg,
    renderMetricGauges: renderMetricGauges
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.Visuals;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
