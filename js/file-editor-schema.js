(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var PINNED_BASE_IMAGE = 'python:3.12-slim@sha256:4c7f1a2e9b3d58f06e1a7c9d2b4f8e30a5c6d7e8f9012a3b4c5d6e7f8091a2b3';

  var STAGE0_FILE_SCHEMAS = {
    's0-git': {
      fileName: 'Makefile',
      fields: [
        {
          key: 'REPO_FOLDERS',
          label: 'Repo Folders',
          type: 'select',
          options: ['scripts-only', '5-folders-notes'],
          hint: '5 clean folders (apps, platform, bench, runbooks, notes)'
        },
        {
          key: 'REBUILD_CMD',
          label: 'Rebuild Recipe',
          type: 'select',
          options: ['manual', 'make-down-up'],
          hint: 'One-command local cluster rebuild'
        }
      ]
    },
    's0-docker': {
      fileName: 'apps/proxy/Dockerfile',
      fields: [
        {
          key: 'FROM',
          label: 'Base Image (FROM)',
          type: 'select',
          options: ['none', 'python:3.12-slim', 'python:3.11-slim'],
          hint: 'Pin Python 3.12-slim runtime'
        },
        {
          key: 'CMD',
          label: 'Start Command (CMD)',
          type: 'select',
          options: ['none', '["uvicorn","main:app","--port","8000"]', 'uvicorn main:app --port 8000'],
          hint: 'Exec-form launches main:app on port 8000 directly as PID 1'
        }
      ]
    },
    's0-k8s-worker': {
      fileName: 'platform/k8s/worker-vm.yaml',
      fields: [
        {
          key: 'cloud_vm',
          label: 'Cloud VM Type',
          type: 'select',
          options: ['container-only', 'full-vm'],
          hint: 'Dedicated full-vm lets NVIDIA kernel drivers load'
        }
      ]
    },
    's0-gateway': {
      fileName: 'platform/k8s/gateway.yaml',
      fields: [
        {
          key: 'ingress',
          label: 'Ingress Mode',
          type: 'select',
          options: ['none', 'ingress-nginx', 'gateway-api'],
          hint: 'Kubernetes Gateway API front door'
        },
        {
          key: 'route_target',
          label: 'Route Target',
          type: 'select',
          options: ['none', 'llm-proxy'],
          hint: 'Forward /v1/* traffic to svc/llm-proxy'
        }
      ]
    }
  };

  var ERA_FILE_SCHEMAS = {
    'Makefile': [
      { key: 'REBUILD_CMD', label: 'Rebuild Recipe', type: 'select', options: ['manual', 'make-down-up'], hint: 'Repeatable local cluster reset' },
      { key: 'CLOUD_VM', label: 'Cloud GPU Host', type: 'select', options: ['container-only', 'full-vm'], hint: 'Full VM required for NVIDIA kernel drivers' },
      { key: 'BILLING_ALERT_EUR', label: 'Billing Alert (EUR)', type: 'number', min: 0, max: 500, step: 10, suggested: '50', hint: 'Circuit breaker <= 100 EUR (50 recommended)' },
      { key: 'REPO_FOLDERS', label: 'Repo Layout', type: 'select', options: ['scripts-only', '5-folders-notes'], hint: 'Separate apps/, platform/, bench/, runbooks/, notes/' },
      { key: 'NOTES_WEEKLY_WORDS', label: 'Weekly Notes Words', type: 'number', min: 0, max: 1000, step: 50, suggested: '300', hint: 'Optional learning log word count' }
    ],
    'apps/proxy/Dockerfile': [
      { key: 'BASE_IMAGE', label: 'Base Image', type: 'select', options: ['python:3.12-slim', PINNED_BASE_IMAGE], hint: 'Pin immutable @sha256:... digest' },
      { key: 'RUN_USER', label: 'Container User', type: 'select', options: ['root', '10001'], hint: 'Non-root UID 10001' },
      { key: 'ENTRYPOINT_FORM', label: 'PID 1 Form', type: 'select', options: ['shell', 'exec'], hint: 'exec form forwards SIGTERM to uvicorn' },
      { key: 'NOFILE_SOFT_LIMIT', label: 'ulimit -n (FDs)', type: 'number', min: 256, max: 524288, step: 1024, suggested: '65536', hint: '>= 65536 prevents EMFILE crashes' },
      { key: 'SSE_KEEPALIVE_SEC', label: 'SSE Keepalive (s)', type: 'number', min: 0, max: 60, step: 5, suggested: '15', hint: '1-25s (15s) keeps idle streams open' }
    ],
    'platform/k8s/deployment.yaml': [
      { key: 'image', label: 'Proxy Image Ref', type: 'image', hint: 'Bump to pushed @sha256 digest after docker push' },
      { key: 'cpu_limit_cores', label: 'CPU Limit (cores)', type: 'number', min: 1, max: 16, step: 1, suggested: '4', hint: '>= 4 cores and >= proxy_workers' },
      { key: 'proxy_workers', label: 'Uvicorn Workers', type: 'number', min: 1, max: 32, step: 1, suggested: '2', hint: 'Keep <= cpu_limit_cores to avoid CFS throttling' },
      { key: 'startupProbe_sec', label: 'startupProbe (s)', type: 'number', min: 5, max: 600, step: 15, suggested: '300', hint: '>= 180s (300s safe for model load)' },
      { key: 'preStop_sleep_sec', label: 'preStop Drain (s)', type: 'number', min: 0, max: 60, step: 5, suggested: '15', hint: '>= 10s (15s) lets endpoints drain' },
      { key: 'pdb_min_available', label: 'PDB minAvailable', type: 'number', min: 0, max: 4, step: 1, suggested: '1', hint: '>= 1 prevents zero-pod outages' },
      { key: 'autoscaler', label: 'Autoscaler', type: 'select', options: ['cpu-hpa-70', 'keda-inflight'], hint: 'Scale on inflight requests, not CPU' },
      { key: 'ingress', label: 'Edge Ingress', type: 'select', options: ['ingress-nginx', 'gateway-api'], hint: 'Gateway API supports streaming timeouts' },
      { key: 'network_policy', label: 'Cilium NetPol', type: 'select', options: ['allow-all', 'cilium-default-deny'], hint: 'Default-deny pod isolation' },
      { key: 'gitops_sync', label: 'GitOps Sync', type: 'select', options: ['manual', 'argocd'], hint: 'Auto-reconcile from origin/main' }
    ],
    'platform/terraform/main.tf': [
      { key: 'cluster_name', label: 'Cluster Name', type: 'readonly', hint: 'Managed cluster identifier', whenRefused: 'It identifies the managed cluster.' },
      { key: 'gpu_pool_instance_type', label: 'GPU Instance Type', type: 'select', options: ['g6.12xlarge', 'g5.12xlarge', 'p4d.24xlarge', 'p5.48xlarge'], hint: 'Cloud GPU node pool instance family' },
      { key: 'gpu_pool_min_size', label: 'Pool Min Nodes', type: 'number', min: 0, max: 64, step: 1, suggested: '1', hint: '>= 1 keeps warm serving capacity' },
      { key: 'gpu_pool_max_size', label: 'Pool Max Nodes', type: 'number', min: 0, max: 64, step: 1, suggested: '4', hint: 'Must be >= gpu_pool_min_size' },
      { key: 'gpu_pool_capacity_type', label: 'Capacity Type', type: 'select', options: ['on-demand', 'spot'], hint: 'on-demand for baseline, spot for burst/training' }
    ],
    'platform/gpu/fleet.yaml': [
      { key: 'l4_quantization', label: '8B L4 Quantization', type: 'select', options: ['bf16', 'int4', 'fp8'], hint: 'int4 + fp8 KV fits ~60 users at 4k (~30 at 8k) on 24GB L4' },
      { key: 'kv_cache_dtype', label: 'KV Cache Dtype', type: 'select', options: ['fp16', 'fp8'], hint: 'fp8 halves KV VRAM per token' },
      { key: 'gpu_isolation', label: 'H100 Isolation', type: 'select', options: ['time-slicing', 'mig', 'whole'], hint: 'Hardware MIG or whole GPU isolation' },
      { key: 'l4_isolation', label: 'L4 Isolation', type: 'select', options: ['time-slicing', 'mig', 'whole'], hint: 'L4 has no MIG — use whole' },
      { key: 'driver_pin', label: 'Driver Pin', type: 'select', options: ['latest', 'gfd-cuda-pinned'], hint: 'Pin GPU Operator + CUDA versions' },
      { key: 'dcgm_alert_metric', label: 'DCGM Alert Metric', type: 'select', options: ['gpu-util', 'sm-active'], hint: 'sm-active exposes idle reservations' },
      { key: 'xid79_action', label: 'XID 79 Action', type: 'select', options: ['ignore', 'auto-taint'], hint: 'Auto-taint wedged GPU nodes' },
      { key: 'prompt_layout', label: 'Prompt Layout', type: 'select', options: ['timestamp-first', 'static-first'], hint: 'Static system prompt at token 0 for prefix cache' },
      { key: 'max_num_batched_tokens', label: 'Max Batched Tokens', type: 'number', min: 256, max: 16384, step: 256, suggested: '2048', hint: '>= 2048 avoids starving long prefills' },
      { key: 'routing_pool', label: 'Routing Pool', type: 'select', options: ['round-robin', 'llmd-kv-aware'], hint: 'Route repeat prefixes to warm KV pods' },
      { key: 'weight_loader', label: 'Weight Loader', type: 'select', options: ['hub-cold', 'modelcar-daemonset'], hint: 'Pre-stage OCI weights on NVMe (<40s boot)' },
      { key: 'gpu_replicas_day', label: 'Day Replicas', type: 'number', min: 1, max: 32, step: 1, suggested: '6', hint: 'Active daytime GPU replicas' }
    ],
    'platform/train/kueue-mlflow.yaml': [
      { key: 'queue_scheduler', label: 'Queue Scheduler', type: 'select', options: ['best-effort', 'kueue-gang'], hint: 'All-or-nothing gang scheduling prevents NCCL deadlocks' },
      { key: 'finetune_method', label: 'Fine-Tune Method', type: 'select', options: ['full-weights', 'fsdp-qlora'], hint: 'fsdp-qlora trains 13.6M adapter params' },
      { key: 'checkpoint_interval_min', label: 'Checkpoint (min)', type: 'number', min: 10, max: 480, step: 1, suggested: '54', hint: 'Young optimum 45-65 min (54m)' },
      { key: 'checkpoint_write', label: 'Checkpoint Write', type: 'select', options: ['overwrite', 'atomic-last3'], hint: 'Atomic writes survive spot preemption' },
      { key: 'chat_template_pin', label: 'Chat Template Pin', type: 'select', options: ['unpinned', 'mlflow-sha-pin'], hint: 'Pin exact MLflow template SHA' }
    ],
    'platform/llmops/gateway.yaml': [
      { key: 'gateway_usage_db', label: 'Usage DB Writes', type: 'select', options: ['blocking-sync', 'async-buffer'], hint: 'Async ring buffer keeps streaming fast' },
      { key: 'ci_eval_cases', label: 'CI Eval Cases', type: 'number', min: 10, max: 2000, step: 10, suggested: '690', hint: 'Paired >= 686 cases catch a 3-pt drop when <= ~8% flip' },
      { key: 'ci_eval_mode', label: 'CI Eval Mode', type: 'select', options: ['unpaired', 'paired'], hint: 'Paired McNemar evals on identical prompts' },
      { key: 'output_guardrail', label: 'Output Guardrail', type: 'select', options: ['full-buffer', 'chunk-400ms'], hint: 'Stream in 400ms chunks (<60ms inline)' },
      { key: 'mcp_max_steps', label: 'MCP Max Steps', type: 'number', min: 0, max: 50, step: 1, suggested: '8', hint: '4-12 steps bounds runaway agent loops' },
      { key: 'team_budget_cap_eur', label: 'Team Budget (EUR)', type: 'number', min: 0, max: 2000, step: 50, suggested: '300', hint: '250-400 EUR/mo per team' },
      { key: 'cache_key_scope', label: 'Cache Key Scope', type: 'select', options: ['prompt-only', 'tenant-model-prompt'], hint: 'Isolate semantic cache per tenant & model' },
      { key: 'provider_fallback', label: 'Provider Fallback', type: 'select', options: ['none', 'ordered-before-first-byte'], hint: 'Retry/fallback only before first byte streams' },
      { key: 'rate_limit_unit', label: 'Rate Limit Unit', type: 'select', options: ['requests', 'tokens-per-key'], hint: 'Per-key TPM quotas isolate noisy neighbors' },
      { key: 'key_revoke_max_hours', label: 'Key Revoke SLA (h)', type: 'number', min: 1, max: 168, step: 1, suggested: '4', hint: '1-8 hours for leaked/leaver keys' },
      { key: 'key_rotation_days', label: 'Key Rotation (days)', type: 'number', min: 0, max: 365, step: 15, suggested: '60', hint: '30-90 days with overlapping master keys' },
      { key: 'mcp_tool_policy', label: 'MCP Tool Policy', type: 'select', options: ['allow-all', 'allow-list'], hint: 'Restrict agents to approved tools' },
      { key: 'mcp_token_scope', label: 'MCP Token Scope', type: 'select', options: ['shared-admin', 'per-user-audience'], hint: 'Audience-bound per-user OAuth tokens' },
      { key: 'risky_tool_approval', label: 'Risky Tool Gate', type: 'select', options: ['none', 'human'], hint: 'Require human approval for send/pay/delete' },
      { key: 'tool_output_guard', label: 'Tool Output Guard', type: 'select', options: ['none', 'classifier'], hint: 'Scan tool/RAG outputs for prompt injection' },
      { key: 'agent_tool_timeout_s', label: 'Tool Timeout (s)', type: 'number', min: 0, max: 300, step: 5, suggested: '30', hint: '10-120s per tool call' },
      { key: 'trace_context', label: 'Trace Propagation', type: 'select', options: ['none', 'w3c-traceparent'], hint: 'Propagate W3C traceparent end-to-end' },
      { key: 'eval_dataset_ref', label: 'Eval Dataset Ref', type: 'select', options: ['latest', 'pinned-hash'], hint: 'Pin frozen holdout by content hash' },
      { key: 'judge_min_kappa', label: 'Judge Min Kappa', type: 'number', min: 0, max: 1, step: 0.05, suggested: '0.7', hint: '0.6-1.0 agreement vs human labels' }
    ],
    'platform/rag/retrieval.yaml': [
      { key: 'retrieval_mode', label: 'Retrieval Mode', type: 'select', options: ['vector-only', 'hybrid-bm25-vector'], hint: 'Combine BM25 + vector search' },
      { key: 'reranker', label: 'Reranker', type: 'select', options: ['none', 'cross-encoder'], hint: 'Cross-encoder rerank on top 50-100 hits' },
      { key: 'index_sync', label: 'Index Sync', type: 'select', options: ['nightly-batch', 'cdc'], hint: 'Continuous CDC streaming' },
      { key: 'embedding_model_pin', label: 'Embedding Pin', type: 'select', options: ['unpinned', 'pinned-version'], hint: 'Pin exact embedding model version' },
      { key: 'acl_filter', label: 'Tenant ACL Filter', type: 'select', options: ['none', 'pre-filter-tenant'], hint: 'Pre-filter tenant ACLs inside search' },
      { key: 'recall_at_k_min', label: 'Min Recall@k', type: 'number', min: 0, max: 1, step: 0.05, suggested: '0.9', hint: '0.8-1.0 on labelled query set' }
    ],
    'platform/ops/governance.yaml': [
      { key: 'min_replicas_night', label: 'Night Min Replicas', type: 'number', min: 1, max: 16, step: 1, suggested: '2', hint: '1-3 (2) saves overnight GPU spend' },
      { key: 'cost_attribution', label: 'Cost Attribution', type: 'select', options: ['none', 'opencost'], hint: 'Namespace chargeback via OpenCost' },
      { key: 'page_burn_rule', label: 'PAGE Burn Rule', type: 'select', options: ['1m-spike', '14.4x-1h-5m-or-6x-6h-30m'], hint: 'Multi-window 14.4x/6x fast burn alert' },
      { key: 'ticket_burn_rule', label: 'TICKET Burn Rule', type: 'select', options: ['6x-6h', '3x-24h-2h-or-1x-3d-6h'], hint: 'Multi-window 3x/1x slow burn ticket' },
      { key: 'weight_format', label: 'Weight Format', type: 'select', options: ['pickle-bin', 'safetensors'], hint: 'Block executable pickle .bin weights' },
      { key: 'admission_policy', label: 'Admission Gate', type: 'select', options: ['none', 'kyverno-cosign'], hint: 'Verify Cosign image signatures' },
      { key: 'audit_retention_months', label: 'Audit Retention (mo)', type: 'number', min: 1, max: 24, step: 1, suggested: '6', hint: '>= 6 months for high-risk CV-screening EU AI Act Art. 26(6) logs' },
      { key: 'art25_provider_check', label: 'Art. 25 Check', type: 'select', options: ['false', 'true'], hint: 'Confirm provider-duty review' },
      { key: 'quality_kpi', label: 'Online Quality KPI', type: 'select', options: ['none', 'cost-per-successful-task'], hint: 'Track spend per successful task' }
    ],
    'platform/gateway/timeouts.yaml': [
      { key: 'gateway_idle_timeout_sec', label: 'Gateway Idle (s)', type: 'number', min: 1, max: 60, step: 1, suggested: '4', hint: 'Must be strictly < uvicorn_keepalive_sec (4s < 5s)' },
      { key: 'uvicorn_keepalive_sec', label: 'Uvicorn Keepalive (s)', type: 'number', min: 1, max: 60, step: 1, suggested: '5', hint: 'Server keepalive ceiling' },
      { key: 'regression_test_10s', label: '10s Soak Test', type: 'select', options: ['false', 'true'], hint: 'Automated CI keepalive regression test' },
      { key: 'staff_70b_h100_count', label: '70B @ 500 H100s', type: 'number', min: 1, max: 64, step: 1, suggested: '16', hint: 'ceil(500/100*1.25)+1 = 8 replicas x 2 = 16' },
      { key: 'fresh_account_rebuilt', label: 'Fresh Rebuild Proof', type: 'readonly', hint: 'Run make rebuild-fresh in Desk shell once green', whenRefused: 'Run make rebuild-fresh in the Desk shell once every other check is green.' }
    ]
  };

  function getStage0Schema(padId) {
    return STAGE0_FILE_SCHEMAS[padId] || null;
  }

  function getStage0Fields(padId) {
    var sc = getStage0Schema(padId);
    return sc ? sc.fields.slice() : [];
  }

  function resolveEraFields(filePath, world, curKv) {
    var base = ERA_FILE_SCHEMAS[filePath];
    if (!base) return [];
    var kv = curKv || {};
    var pushedRef = world && world.deployState && world.deployState.lastPushedRef;
    return base.map(function (f) {
      if (f.type !== 'image') return f;
      var opts = [];
      if (kv[f.key]) opts.push(String(kv[f.key]));
      if (pushedRef && opts.indexOf(pushedRef) === -1) opts.push(pushedRef);
      return {
        key: f.key,
        label: f.label,
        type: 'select',
        options: opts,
        hint: pushedRef ? ('Ready to bump to ' + pushedRef) : f.hint
      };
    });
  }

  function getValueSuggestions(filePath, key, world, padId) {
    var kLow = String(key || '').toLowerCase();
    if (padId) {
      var s0Fields = getStage0Fields(padId);
      for (var i = 0; i < s0Fields.length; i++) {
        if (s0Fields[i].key.toLowerCase() === kLow) {
          return (s0Fields[i].options || []).slice();
        }
      }
    }
    var fields = resolveEraFields(filePath, world);
    for (var j = 0; j < fields.length; j++) {
      if (fields[j].key.toLowerCase() === kLow) {
        if (Array.isArray(fields[j].options)) return fields[j].options.slice();
        if (fields[j].suggested !== undefined) return [String(fields[j].suggested)];
      }
    }
    return [];
  }

  // F43: what is wrong with a setting name, or '' when the file has it. Names are case-sensitive, as in real files.
  function describeUnknownName(fileName, names, name) {
    if (names.indexOf(name) !== -1) return '';
    var low = String(name).toLowerCase();
    var rightName = names.find(function (n) { return n.toLowerCase() === low; });
    return fileName + ' has no setting ' + name + '. ' + (rightName
      ? 'Names are case-sensitive: use ' + rightName + '.'
      : 'Run cat ' + fileName + ' to see its settings.');
  }

  function getNameProblem(filePath, name) {
    var fields = ERA_FILE_SCHEMAS[filePath];
    return fields ? describeUnknownName(filePath, fields.map(function (f) { return f.key; }), name) : '';
  }

  // F45: why a setting cannot be edited, or '' when it can. The case of the name does not matter here, so a
  // name in the wrong case is not first corrected and then refused.
  function getReadOnlyProblem(filePath, name) {
    var low = String(name).toLowerCase();
    var field = (ERA_FILE_SCHEMAS[filePath] || []).find(function (f) { return f.type === 'readonly' && f.key.toLowerCase() === low; });
    return field ? field.key + ' in ' + filePath + ' is read-only. ' + field.whenRefused : '';
  }

  function getNumberField(filePath, key) {
    return (ERA_FILE_SCHEMAS[filePath] || []).find(function (f) { return f.key === key && f.type === 'number'; }) || null;
  }

  // F40: what is wrong with a value for a number setting, or '' when it is fine. A step is only how far the
  // arrows of the box go: right answers like 300 s are not on it. Only a step below 1 means decimals are fine.
  function getNumberProblem(filePath, key, value) {
    var field = getNumberField(filePath, key);
    if (!field) return '';
    // The files allow quotes and a comment, and the simulation reads the value without them.
    var text = String(value).replace(/#.*$/, '').trim().replace(/^["']|["']$/g, '');
    var decimals = field.step < 1;
    var isPlain = (decimals ? /^\d*\.?\d+$/ : /^\d+$/).test(text);
    if (isPlain && Number(text) >= field.min && Number(text) <= field.max) return '';
    return field.label + ' must be a ' + (decimals ? 'number' : 'whole number') + ' from ' + field.min + ' to ' + field.max + '.';
  }

  AIPE.FileEditorSchema = {
    PINNED_BASE_IMAGE: PINNED_BASE_IMAGE,
    STAGE0_FILE_SCHEMAS: STAGE0_FILE_SCHEMAS,
    ERA_FILE_SCHEMAS: ERA_FILE_SCHEMAS,
    getStage0Schema: getStage0Schema,
    getStage0Fields: getStage0Fields,
    getEraFileFields: resolveEraFields,
    getValueSuggestions: getValueSuggestions,
    describeUnknownName: describeUnknownName,
    getNameProblem: getNameProblem,
    getReadOnlyProblem: getReadOnlyProblem,
    getNumberField: getNumberField,
    getNumberProblem: getNumberProblem
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.FileEditorSchema;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
