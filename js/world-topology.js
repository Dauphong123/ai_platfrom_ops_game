(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var NODES = [
    { id: 'users', x: 54, y: 120, w: 86, h: 48, title: 'Traffic', minEra: 1, file: null },
    { id: 'gateway', x: 170, y: 120, w: 106, h: 48, title: 'Edge & CNI', minEra: 1, file: 'platform/k8s/deployment.yaml', issueIds: ['e1-keda', 'e1-gwapi', 'e1-cilium', 'e1-argocd'] },
    { id: 'proxy', x: 308, y: 120, w: 106, h: 48, title: 'FastAPI Proxy', minEra: 1, file: 'apps/proxy/Dockerfile', issueIds: ['e1-digest', 'e1-nonroot', 'e1-pid1', 'e1-fd', 'e1-sse', 'e1-cgroup', 'e1-startup', 'e1-drain', 'e5-econnreset'] },
    { id: 'kvrouter', x: 446, y: 74, w: 108, h: 46, title: 'llm-d Router', minEra: 3, file: 'platform/gpu/fleet.yaml', issueIds: ['e2-llmd', 'e2-modelcar'] },
    { id: 'vllm', x: 446, y: 162, w: 108, h: 48, title: 'vLLM / GPUs', minEra: 3, file: 'platform/gpu/fleet.yaml', issueIds: ['e2-quant', 'e2-kvfp8', 'e2-mig', 'e2-gfd', 'e2-sm', 'e2-xid79', 'e2-vllm'] },
    { id: 'kueue', x: 590, y: 44, w: 112, h: 46, title: 'Kueue Train', minEra: 4, file: 'platform/train/kueue-mlflow.yaml', issueIds: ['e3-kueue', 'e3-qlora', 'e3-young', 'e3-template'] },
    { id: 'guardrail', x: 590, y: 120, w: 112, h: 48, title: 'Gateway+Rail', minEra: 5, file: 'platform/llmops/gateway.yaml', issueIds: ['e3-dbbuf', 'e3-evals', 'e3-rail', 'e3-mcp'] },
    { id: 'governance', x: 590, y: 196, w: 112, h: 48, title: 'FinOps+EU AI', minEra: 6, file: 'platform/ops/governance.yaml', issueIds: ['e4-finops', 'e4-burn', 'e4-supply', 'e4-euai'] }
  ];

  var EDGES = [
    ['users', 'gateway'],
    ['gateway', 'proxy'],
    ['proxy', 'kvrouter'],
    ['proxy', 'vllm'],
    ['kvrouter', 'vllm'],
    ['vllm', 'kueue'],
    ['proxy', 'guardrail'],
    ['guardrail', 'governance']
  ];

  var animState = {
    selectedNodeId: 'proxy',
    t: 0
  };

  function getVisibleNodes(eraIdx) {
    var e = Math.max(0, eraIdx || 0);
    return NODES.filter(function (n) { return n.minEra <= e; });
  }

  function nodeHealth(node, world, m) {
    var issues = (m && m.issues) || [];
    var hasFault = (world.activeFaults || []).some(function (f) {
      return f.fileHint === node.file;
    });
    if (hasFault) return 'err';
    if (!node.issueIds) return 'ok';
    var matching = issues.filter(function (i) { return node.issueIds.indexOf(i.id) !== -1; });
    if (matching.some(function (i) { return i.severity === 'crit'; })) return 'err';
    if (matching.length > 0) return 'warn';
    return 'ok';
  }

  function hitTest(logicalX, logicalY, eraIdx) {
    var nodes = getVisibleNodes(eraIdx);
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (logicalX >= n.x && logicalX <= n.x + n.w && logicalY >= n.y && logicalY <= n.y + n.h) {
        return n.id;
      }
    }
    return null;
  }

  function frame(canvasEl, world, dtSec) {
    if (!canvasEl || !world) return;
    var ctx = canvasEl.getContext && canvasEl.getContext('2d');
    if (!ctx) return;

    animState.t += Math.min(0.1, dtSec || 0.016) * (world.simSpeed || 1);

    var dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    var W = 740;
    var H = 264;
    if (canvasEl.width !== W * dpr || canvasEl.height !== H * dpr) {
      canvasEl.width = W * dpr;
      canvasEl.height = H * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background grid
    ctx.fillStyle = '#0c1018';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (var gx = 0; gx < W; gx += 32) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
    }
    for (var gy = 0; gy < H; gy += 32) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
    }

    var m = world.metrics || {};
    var eraIdx = world.eraIdx || 0;
    var visible = getVisibleNodes(eraIdx);
    var visMap = {};
    visible.forEach(function (n) { visMap[n.id] = n; });

    // Edges & live flowing packet dots
    EDGES.forEach(function (pair, eIdx) {
      var a = visMap[pair[0]];
      var b = visMap[pair[1]];
      if (!a || !b) return;
      var ax = a.x + a.w;
      var ay = a.y + a.h / 2;
      var bx = b.x;
      var by = b.y + b.h / 2;
      var stB = nodeHealth(b, world, m);
      ctx.strokeStyle = stB === 'err' ? '#e85950' : stB === 'warn' ? '#f09a2b' : '#3ec483';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.bezierCurveTo((ax + bx) / 2, ay, (ax + bx) / 2, by, bx, by);
      ctx.stroke();

      var speed = Math.max(0.25, Math.min(1.8, (m.rps || 20) / 55));
      var count = stB === 'err' ? 3 : 2;
      for (var p = 0; p < count; p++) {
        var u = ((animState.t * speed * 0.45) + eIdx * 0.17 + p / count) % 1;
        var px = ax + (bx - ax) * u;
        var py = ay + (by - ay) * u;
        ctx.fillStyle = stB === 'err' ? '#ff8b84' : '#7ee8ff';
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Nodes
    visible.forEach(function (n) {
      var st = nodeHealth(n, world, m);
      var selected = animState.selectedNodeId === n.id;
      var col = st === 'err' ? '#e85950' : st === 'warn' ? '#f09a2b' : '#3ec483';
      ctx.fillStyle = selected ? 'rgba(56, 189, 248, 0.16)' : '#141b28';
      ctx.strokeStyle = selected ? '#38bdf8' : col;
      ctx.lineWidth = selected ? 2.4 : 1.6;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(n.x, n.y, n.w, n.h, 8) : ctx.rect(n.x, n.y, n.w, n.h);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(n.x + 12, n.y + 15, 3.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f0ede6';
      ctx.font = "600 11px 'IBM Plex Sans', sans-serif";
      ctx.fillText(n.title, n.x + 21, n.y + 18);

      ctx.fillStyle = '#9aa6ba';
      ctx.font = "10px 'IBM Plex Mono', monospace";
      ctx.fillText(st === 'err' ? 'FAULT/CRIT' : st === 'warn' ? 'DEBT/WARN' : 'NOMINAL', n.x + 10, n.y + 36);
    });
  }

  function renderInspectorHtml(world, selectedId) {
    var sel = selectedId || animState.selectedNodeId || 'proxy';
    animState.selectedNodeId = sel;
    var esc = AIPE.esc || function (x) { return String(x || ''); };
    // Show the Working Tree: that is what the inspector edits.
    var sim = AIPE.WorldSim;
    var parsed = sim ? sim.parseAllFiles(world.workingFiles || world.files) : ((world.metrics && world.metrics.parsed) || {});
    var unapplied = sim && sim.getUnappliedFiles ? sim.getUnappliedFiles(world) : [];
    var df = parsed['apps/proxy/Dockerfile'] || {};
    var k8s = parsed['platform/k8s/deployment.yaml'] || {};
    var gpu = parsed['platform/gpu/fleet.yaml'] || {};
    var trn = parsed['platform/train/kueue-mlflow.yaml'] || {};
    var gw = parsed['platform/llmops/gateway.yaml'] || {};
    var gov = parsed['platform/ops/governance.yaml'] || {};
    var tm = parsed['platform/gateway/timeouts.yaml'] || {};

    var row = function (lbl, ctrlHtml) {
      return '<div class="topo-ctrl-row"><span class="mono muted">' + esc(lbl) + '</span>' + ctrlHtml + '</div>';
    };

    var selField = function (file, key, curVal, opts) {
      return (
        '<select class="input topo-select mono" data-action="world-topo-select" data-file="' + esc(file) + '" data-key="' + esc(key) + '">' +
        opts.map(function (o) {
          return '<option value="' + esc(o) + '"' + (String(curVal) === String(o) ? ' selected' : '') + '>' + esc(o) + '</option>';
        }).join('') +
        '</select>'
      );
    };

    // The usual value stands in only for a key the file does not have; an empty value shows as an empty box.
    var numField = function (file, key, fileVal, usualVal, min, max) {
      var curVal = fileVal === undefined ? usualVal : fileVal;
      return '<input type="number" class="input topo-num mono" min="' + min + '" max="' + max + '" value="' + esc(curVal) +
        '" data-action="world-topo-num" data-file="' + esc(file) + '" data-key="' + esc(key) + '" />';
    };

    var blocks = {
      users: row('Synthetic Load Burst', '<button type="button" class="btn btn-secondary btn-sm" data-action="world-topo-burst">Inject 12s Load Burst</button>'),
      gateway: row('Autoscaler', selField('platform/k8s/deployment.yaml', 'autoscaler', k8s.autoscaler, ['cpu-hpa-70', 'keda-inflight'])) +
               row('Edge Ingress', selField('platform/k8s/deployment.yaml', 'ingress', k8s.ingress, ['ingress-nginx', 'gateway-api'])) +
               row('Cilium Policy', selField('platform/k8s/deployment.yaml', 'network_policy', k8s.network_policy, ['allow-all', 'cilium-default-deny'])) +
               row('GitOps Sync', selField('platform/k8s/deployment.yaml', 'gitops_sync', k8s.gitops_sync, ['manual', 'argocd'])),
      proxy: row('PID 1 Form', selField('apps/proxy/Dockerfile', 'ENTRYPOINT_FORM', df.ENTRYPOINT_FORM, ['shell', 'exec'])) +
             row('ulimit -n (entrypoint)', numField('apps/proxy/Dockerfile', 'NOFILE_SOFT_LIMIT', df.NOFILE_SOFT_LIMIT, 1024, 256, 524288)) +
             row('CPU limit (cores)', numField('platform/k8s/deployment.yaml', 'cpu_limit_cores', k8s.cpu_limit_cores, 1, 1, 16)) +
             row('uvicorn workers', numField('platform/k8s/deployment.yaml', 'proxy_workers', k8s.proxy_workers, 8, 1, 32)) +
             row('startupProbe (s)', numField('platform/k8s/deployment.yaml', 'startupProbe_sec', k8s.startupProbe_sec, 10, 5, 600)) +
             row('preStop drain (s)', numField('platform/k8s/deployment.yaml', 'preStop_sleep_sec', k8s.preStop_sleep_sec, 0, 0, 60)) +
             ((world.eraIdx || 0) >= 7
               ? row('Gateway Idle (s)', numField('platform/gateway/timeouts.yaml', 'gateway_idle_timeout_sec', tm.gateway_idle_timeout_sec, 30, 1, 60))
               : ''),
      kvrouter: row('Routing Pool', selField('platform/gpu/fleet.yaml', 'routing_pool', gpu.routing_pool, ['round-robin', 'llmd-kv-aware'])) +
                row('Weight Loader', selField('platform/gpu/fleet.yaml', 'weight_loader', gpu.weight_loader, ['hub-cold', 'modelcar-daemonset'])),
      vllm: row('GPU-2 Node Health', '<button type="button" class="btn btn-secondary btn-sm" data-action="world-topo-cordon">' + (world.topology && world.topology.gpu2Cordoned ? 'Uncordon GPU-2' : 'Cordon/Taint GPU-2 (XID 79)') + '</button>') +
            row('8B L4 Quant', selField('platform/gpu/fleet.yaml', 'l4_quantization', gpu.l4_quantization, ['bf16', 'int4', 'fp8'])) +
            row('KV Dtype', selField('platform/gpu/fleet.yaml', 'kv_cache_dtype', gpu.kv_cache_dtype, ['fp16', 'fp8'])) +
            row('H100 Isolation', selField('platform/gpu/fleet.yaml', 'gpu_isolation', gpu.gpu_isolation, ['time-slicing', 'mig', 'whole'])) +
            row('L4 Isolation', selField('platform/gpu/fleet.yaml', 'l4_isolation', gpu.l4_isolation, ['time-slicing', 'mig', 'whole'])) +
            row('Prompt Layout', selField('platform/gpu/fleet.yaml', 'prompt_layout', gpu.prompt_layout, ['timestamp-first', 'static-first'])) +
            row('Batched Tokens', numField('platform/gpu/fleet.yaml', 'max_num_batched_tokens', gpu.max_num_batched_tokens, 256, 256, 16384)),
      kueue: row('Queue Scheduler', selField('platform/train/kueue-mlflow.yaml', 'queue_scheduler', trn.queue_scheduler, ['best-effort', 'kueue-gang'])) +
             row('Checkpoint (min)', numField('platform/train/kueue-mlflow.yaml', 'checkpoint_interval_min', trn.checkpoint_interval_min, 360, 10, 480)) +
             row('Chat Template', selField('platform/train/kueue-mlflow.yaml', 'chat_template_pin', trn.chat_template_pin, ['unpinned', 'mlflow-sha-pin'])),
      guardrail: row('Usage DB', selField('platform/llmops/gateway.yaml', 'gateway_usage_db', gw.gateway_usage_db, ['blocking-sync', 'async-buffer'])) +
                 row('Output Rail', selField('platform/llmops/gateway.yaml', 'output_guardrail', gw.output_guardrail, ['full-buffer', 'chunk-400ms'])) +
                 row('MCP Max Steps', numField('platform/llmops/gateway.yaml', 'mcp_max_steps', gw.mcp_max_steps, 0, 0, 50)) +
                 row('CI Eval Cases', numField('platform/llmops/gateway.yaml', 'ci_eval_cases', gw.ci_eval_cases, 120, 10, 2000)),
      governance: row('Night Replicas', numField('platform/ops/governance.yaml', 'min_replicas_night', gov.min_replicas_night, 8, 1, 16)) +
                  row('Weight Format', selField('platform/ops/governance.yaml', 'weight_format', gov.weight_format, ['pickle-bin', 'safetensors'])) +
                  row('Admission Gate', selField('platform/ops/governance.yaml', 'admission_policy', gov.admission_policy, ['none', 'kyverno-cosign'])) +
                  row('Audit Months', numField('platform/ops/governance.yaml', 'audit_retention_months', gov.audit_retention_months, 1, 1, 24))
    };

    var nodeMeta = NODES.find(function (n) { return n.id === sel; }) || NODES[2];
    return (
      '<div class="topo-inspector">' +
      '<div class="summary-top"><strong>Node Inspector: ' + esc(nodeMeta.title) + '</strong>' +
      (nodeMeta.file ? '<span class="pill mono">' + esc(nodeMeta.file) + '</span>' : '') + '</div>' +
      '<div class="topo-ctrl-grid mt-8">' + (blocks[sel] || '') + '</div>' +
      (unapplied.length
        ? '<p class="mono muted mt-8">Unapplied Working Tree edits (' + esc(unapplied.join(', ')) + '): roll out with kubectl apply -f &lt;file&gt; or git add, commit and git push.' +
          (unapplied.indexOf('apps/proxy/Dockerfile') !== -1 ? ' The Dockerfile ships by docker build, docker push and a new image: digest in platform/k8s/deployment.yaml.' : '') + '</p>'
        : '') +
      '</div>'
    );
  }

  AIPE.WorldTopology = {
    NODES: NODES,
    getVisibleNodes: getVisibleNodes,
    hitTest: hitTest,
    frame: frame,
    renderInspectorHtml: renderInspectorHtml,
    selectNode: function (id) { animState.selectedNodeId = id; },
    getSelectedNode: function () { return animState.selectedNodeId; }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.WorldTopology;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
