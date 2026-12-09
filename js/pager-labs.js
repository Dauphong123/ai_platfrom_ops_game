(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var LEVERS = [
    {
      id: 'scale',
      label: 'Scale Replicas / Safe Headroom',
      desc: 'Add healthy replicas or raise soft ceiling briefly so requests stop failing.'
    },
    {
      id: 'rollback',
      label: 'Rollback / Keep Old Revision',
      desc: 'Shift traffic back to last-known-good revision while investigating root cause.'
    },
    {
      id: 'drain',
      label: 'Cordon & Drain Faulty Node / Route Around',
      desc: 'Evict broken node or isolate unhealthy pool so traffic uses clean hardware.'
    },
    {
      id: 'cap',
      label: 'Enforce Rate / Step / Session Guardrail',
      desc: 'Cap runaway agent loops, unbounded prompts, or unverified egress immediately.'
    },
    {
      id: 'wipe',
      label: 'Wipe Namespace & Reboot Cluster',
      desc: 'Destructive panic action: drops all active traffic and destroys ephemeral state.'
    }
  ];

  function selCtrl(key, label, initial, target, options, linePrefix, isTarget) {
    return {
      key: key,
      label: label,
      kind: 'select',
      initial: initial,
      target: target,
      options: options,
      isTarget: !!isTarget,
      formatLine: function (v) {
        return linePrefix + ': ' + v;
      }
    };
  }

  function togCtrl(key, label, initial, target, linePrefix, isTarget) {
    return {
      key: key,
      label: label,
      kind: 'toggle',
      initial: !!initial,
      target: !!target,
      isTarget: !!isTarget,
      formatLine: function (v) {
        return linePrefix + ': ' + (v ? 'true' : 'false');
      }
    };
  }

  function numCtrl(key, label, initial, target, min, max, step, unit, checkFn, linePrefix, isTarget) {
    return {
      key: key,
      label: label,
      kind: 'number',
      initial: initial,
      target: target,
      min: min,
      max: max,
      step: step,
      unit: unit || '',
      check: checkFn || function (v) { return Number(v) === Number(target); },
      isTarget: !!isTarget,
      formatLine: function (v) {
        return linePrefix + ': ' + v + (unit ? ' ' + unit : '');
      }
    };
  }

  function makePrev(id, runbookLbl, testLbl, alertLbl, weakLbl, blameLbl) {
    return [
      { id: id + '-rb', good: true, tag: 'RUNBOOK', text: runbookLbl },
      { id: id + '-tst', good: true, tag: 'AUTOMATED TEST', text: testLbl },
      { id: id + '-alt', good: true, tag: 'PROACTIVE ALERT', text: alertLbl },
      { id: id + '-wk', good: false, tag: 'WEAK NOTE', text: weakLbl },
      { id: id + '-bl', good: false, tag: 'BLAME', text: blameLbl }
    ];
  }

  var PAGER_LABS = {
    'inc-drill-01': {
      stabilizeBest: 'scale',
      causeKeywordGroups: [
        ['cgroup', 'memory.max', 'memory limit', '2gi', '2 gib', 'oomkilled', 'oom_kill', 'oom'],
        ['137', 'sigkill', 'host ram', 'node ram', 'free ram', '38']
      ],
      causeHintTags: ['cgroup memory.max = 2Gi', 'oom_kill 6 in memory.events', 'SIGKILL Exit Code 137', 'Host RAM 38.4 GiB still free'],
      file: 'platform/k8s/tokenizer.yaml',
      controls: [
        selCtrl('memory_limit', 'resources.limits.memory', '2Gi', '6Gi', [
          { value: '2Gi', label: '2Gi (current OOM ceiling)' },
          { value: '6Gi', label: '6Gi (headroom above peak batch RSS)' },
          { value: '8Gi', label: '8Gi (high batch headroom)' }
        ], 'resources.limits.memory', true),
        togCtrl('disable_probes', 'Disable K8s health probes (decoy)', false, false, 'probes.disabled', false),
        selCtrl('base_image', 'Container base image (unrelated)', 'python:3.12-slim', 'python:3.12-slim', [
          { value: 'python:3.12-slim', label: 'python:3.12-slim (current)' },
          { value: 'ubuntu:24.04', label: 'ubuntu:24.04 (unnecessary rebuild)' }
        ], 'image.base', false),
        togCtrl('reboot_worker', 'Reboot worker-1 host (unrelated)', false, false, 'ops.rebootWorkerNode', false)
      ],
      controlCheck: function (vals) {
        return vals.memory_limit === '6Gi' || vals.memory_limit === '8Gi';
      },
      recoveredMetrics: ['0 in last 10m', '0 (Healthy)', '34.2 GiB free', '39%'],
      verifyCmd: 'kubectl exec deploy/tokenizer -- cat /sys/fs/cgroup/memory.events',
      verifyOutput: 'low 0\nhigh 0\nmax 0\noom 0\noom_kill 0  # Stable under identical peak batch load',
      preventionItems: makePrev(
        'd1',
        'Document OOM triage (describe pod -> memory.events -> dmesg) in docs/runbook.md',
        'Add batch peak-memory CI load test gating RSS below 75% of memory.max',
        'Add Prometheus container memory saturation alert at 85% of memory.max',
        'Drop a chat reminder telling engineers to watch pod memory occasionally',
        'Blame the developer who shipped the batch tokenization endpoint'
      )
    },

    'inc-drill-02': {
      stabilizeBest: 'rollback',
      causeKeywordGroups: [
        ['liveness', 'livenessprobe', '30s', 'probe'],
        ['startupprobe', 'startup probe', 'loading', '150s', '16 gib', 'weights', 'ready']
      ],
      causeHintTags: ['No startupProbe defined', 'livenessProbe kills after 30s', '16 GiB weight load takes ~150s', 'SIGKILL Exit Code 137'],
      file: 'platform/k8s/vllm-chat.yaml',
      controls: [
        numCtrl('startup_budget_sec', 'startupProbe budget (period 10s * threshold)', 0, 300, 0, 600, 30, 's',
          function (v) { return Number(v) >= 240; }, 'startupProbe.timeoutBudgetSec', true),
        togCtrl('disable_liveness', 'Delete livenessProbe completely (decoy)', false, false, 'livenessProbe.disabled', false),
        selCtrl('gpu_model', 'Switch GPU SKU (unrelated)', 'L4-24GB', 'L4-24GB', [
          { value: 'L4-24GB', label: 'L4-24GB (current)' },
          { value: 'H100-80GB', label: 'H100-80GB (expensive hardware swap)' }
        ], 'nodeSelector.gpu', false),
        togCtrl('force_delete_pods', 'Loop kubectl delete pod (decoy)', false, false, 'ops.manualRestartLoop', false)
      ],
      recoveredMetrics: ['2 / 2 Ready', '0 restarts', '0 (Running)', '16 GiB loaded in 148s'],
      verifyCmd: 'kubectl get pods -l app=vllm-chat',
      verifyOutput: 'NAME          READY   STATUS    RESTARTS   AGE\nvllm-chat-0   1/1     Running   0          6m12s',
      preventionItems: makePrev(
        'd2',
        'Add startupProbe sizing rule (1.5x-2x slowest weight load) to docs/runbook.md',
        'Require CI manifest policy check verifying startupProbe exists on model servers',
        'Alert when pod StartupDuration exceeds 70% of startupProbe budget',
        'Tell on-call engineers to run kubectl describe manually after deploys',
        'Blame Kubernetes defaults for not waiting 5 minutes automatically'
      )
    },

    'inc-drill-03': {
      stabilizeBest: 'drain',
      causeKeywordGroups: [
        ['time-slicing', 'time slicing', 'timeslicing', 'shared', 'sharing', 'memory isolation', 'mig', 'whole gpu'],
        ['cuda oom', 'vram', 'hbm', 'gpu_memory', 'max_num_seqs', 'exhaust']
      ],
      causeHintTags: ['time-slicing gives 0 memory isolation', 'vLLM reserved its pool at startup; notebook took the rest', 'Use whole GPU or MIG for prod', 'Lower gpu_memory_utilization on dev'],
      file: 'platform/gpu/serving-pool.yaml',
      controls: [
        selCtrl('gpu_isolation', 'Production GPU sharing mode', 'time-slicing-2', 'exclusive-mig', [
          { value: 'time-slicing-2', label: 'time-slicing (2 pods share VRAM, no isolation)' },
          { value: 'exclusive-mig', label: 'Exclusive whole GPU / MIG hardware slices' }
        ], 'gpu.isolationMode', true),
        togCtrl('raise_host_ram', 'Increase CPU host RAM limit (unrelated)', false, false, 'resources.limits.memoryBoost', false),
        togCtrl('disable_healthz', 'Ignore 5xx health probes (decoy)', false, false, 'ingress.ignore5xx', false),
        togCtrl('restart_kubelet', 'Restart kubelet daemon (decoy)', false, false, 'ops.restartKubelet', false)
      ],
      recoveredMetrics: ['Succeeded', '0.0% 5xx under burst', 'exclusive MIG isolated', '62% free'],
      verifyCmd: 'nvidia-smi --query-compute-apps=pid,process_name,used_memory --format=csv',
      verifyOutput: 'pid, process_name, used_gpu_memory [MiB]\n4102, vllm-prod, 21100 MiB  # Isolated slice; 0 CUDA OOM under burst load test',
      preventionItems: makePrev(
        'd3',
        'Document MIG vs time-slicing VRAM isolation boundaries in docs/runbook.md',
        'Reject time-slicing annotations on prod serving deployments in admission policy',
        'Alert on XID / CUDA out-of-memory errors per GPU pool within 60 seconds',
        'Ask teams in Slack not to run burst jobs at the same hour',
        'Blame the neighboring dev notebook team for using memory'
      )
    },

    'inc-drill-04': {
      stabilizeBest: 'scale',
      causeKeywordGroups: [
        ['partial prefill', 'partial_prefills', 'partial-prefills', 'prefill', '14.8k', '14800', 'long prompt'],
        ['queue', 'queueing', 'waiting', 'head-of-line', 'ttft', 'block']
      ],
      causeHintTags: ['14.8k prompt blocks short requests', 'max_num_partial_prefills = 1', 'p99 TTFT 5.8s while ITL is 32ms', 'vllm:num_requests_waiting queued'],
      file: 'platform/k8s/vllm-engine.yaml',
      controls: [
        numCtrl('max_num_partial_prefills', 'vLLM --max-num-partial-prefills', 1, 4, 1, 8, 1, '', null, 'vllm.maxNumPartialPrefills', true),
        numCtrl('long_prefill_token_threshold', 'vLLM --long-prefill-token-threshold', 0, 2048, 0, 8192, 512, 'tokens', null, 'vllm.longPrefillTokenThreshold', true),
        numCtrl('max_num_batched_tokens', 'Raise --max-num-batched-tokens (hurts ITL)', 2048, 2048, 2048, 32768, 2048, 'tokens', null, 'vllm.maxNumBatchedTokens', false),
        togCtrl('lower_cpu_limit', 'Throttle container CPU cores (harmful)', false, false, 'resources.limits.cpuTight', false),
        togCtrl('change_tokenizer_fmt', 'Switch prompt format template (unrelated)', false, false, 'tokenizer.overrideTemplate', false),
        togCtrl('flush_kv_cache', 'Disable prefix caching (harmful)', false, false, 'vllm.disablePrefixCache', false)
      ],
      recoveredMetrics: ['680 ms p99 (SLO <1s)', '31 ms', '94%', '4 partial prefills / step'],
      verifyCmd: 'vllm bench serve --model kestrel-8b --num-prompts 120 --random-input-len 8000',
      verifyOutput: 'Successful requests: 120/120\np99 TTFT: 682 ms (below 1000 ms SLO)\np95 ITL: 31 ms',
      preventionItems: makePrev(
        'd4',
        'Record prefill vs decode queue separation & partial-prefill tuning runbook in docs/runbook.md',
        'Run bimodal short + 16k-prompt vllm bench regression gate in release CI',
        'Alert on vllm:num_requests_waiting and p99 TTFT above 900 ms',
        'Post a Slack note advising users to send shorter prompts',
        'Blame product teams for testing long RAG documents'
      )
    },

    'inc-drill-05': {
      stabilizeBest: 'scale',
      causeKeywordGroups: [
        ['round-robin', 'plain service', 'sticky', 'http/2', 'inferencepool', 'llm-d', 'gateway', 'router'],
        ['queue', 'kv cache', 'waiting', 'imbalance', 'pod-0', 'load-aware']
      ],
      causeHintTags: ['Plain k8s Service ignores KV/queue', 'Pod-0 waiting=62 vs 0-2 elsewhere', 'InferencePool + llm-d routes by KV & waiting', 'Bad hop is Router'],
      file: 'platform/k8s/chat-httproute.yaml',
      controls: [
        selCtrl('routing_mode', 'HTTPRoute backend / scheduling mode', 'plain-service-rr', 'inferencepool-llmd', [
          { value: 'plain-service-rr', label: 'Plain ClusterIP Service (queue-blind)' },
          { value: 'inferencepool-llmd', label: 'Gateway API InferencePool + llm-d KV/queue scorer' }
        ], 'backendRef.scheduler', true),
        numCtrl('replicas', 'Blindly double idle replicas (masking symptom)', 4, 4, 2, 12, 1, 'pods',
          function (v) { return Number(v) === 4; }, 'spec.replicas', false),
        togCtrl('disable_http2', 'Force HTTP/1.0 close per token (harmful)', false, false, 'gateway.disableKeepalive', false),
        togCtrl('pin_single_pod', 'Pin sticky cookie to Pod-0 (harmful)', false, false, 'gateway.sessionAffinity', false)
      ],
      recoveredMetrics: ['4 / 4 Ready', '8 waiting (balanced)', '7-9 waiting across all pods', '640 ms p99 TTFT'],
      verifyCmd: 'kubectl get inferencepool chat-pool -o wide && curl -s prometheus/query?q=vllm:num_requests_waiting',
      verifyOutput: 'pod-0 waiting=8 | pod-1 waiting=7 | pod-2 waiting=8 | pod-3 waiting=9\np99 TTFT: 640 ms (balanced)',
      preventionItems: makePrev(
        'd5',
        'Document Gateway API InferencePool + llm-d KV-aware routing in docs/runbook.md',
        'Include multi-pod skew threshold test (<25% queue variance under burst) in CI',
        'Alert when max-to-min pod queue waiting skew exceeds 4x',
        'Tell on-call engineers to restart Pod-0 manually when skewed',
        'Blame Kubernetes kube-proxy for not inspecting vLLM internals'
      )
    },

    'inc-drill-06': {
      stabilizeBest: 'scale',
      causeKeywordGroups: [
        ['keda', 'inflight', 'waiting', 'queue', 'cpu'],
        ['cold start', 'image', 'modelcar', 'cache', '245', 'warm', 'minreplica']
      ],
      causeHintTags: ['HPA watched CPU (18%) instead of inflight/waiting', 'Cold pull+load took 245s', 'KEDA scales on queue + ModelCar pre-cache cuts boot'],
      file: 'platform/k8s/autoscaling.yaml',
      controls: [
        selCtrl('scaler_metric', 'Autoscaler trigger metric', 'cpu-70pct', 'keda-inflight', [
          { value: 'cpu-70pct', label: 'HPA CPU averageUtilization (70%)' },
          { value: 'keda-inflight', label: 'KEDA ScaledObject on vllm:num_requests_waiting / inflight' }
        ], 'autoscaler.trigger', true),
        togCtrl('model_precache', 'Pre-pull image + ModelCar local weight cache', false, true, 'nodeCache.modelCarPrepulled', true),
        togCtrl('lower_cpu_hpa', 'Lower HPA CPU target to 5% (thrashing decoy)', false, false, 'hpa.cpuThreshold5pct', false),
        togCtrl('disable_autoscale', 'Disable autoscaling completely (decoy)', false, false, 'autoscaler.disabled', false)
      ],
      recoveredMetrics: ['42 s scale-to-ready', 'Metric: inflight/pod', '52 (at target 50)', '890 ms p99 TTFT'],
      verifyCmd: 'kubectl get scaledobject vllm-keda && k6 run tests/burst-0900.js',
      verifyOutput: 'KEDA scaled 4 -> 8 in 2s trigger; warm ModelCar node ready in 38s\nBurst p99 TTFT peak: 890 ms',
      preventionItems: makePrev(
        'd6',
        'Document queue-based KEDA scaling + cold-start budget in docs/runbook.md',
        'Run synthetic traffic burst test verifying scale-out latency stays under 45s',
        'Alert on slow cold-start > 60s or sustained scale saturation',
        'Leave a calendar reminder to scale up manually before 09:00',
        'Blame customers for logging in simultaneously at 09:00'
      )
    },

    'inc-drill-07': {
      stabilizeBest: 'scale',
      causeKeywordGroups: [
        ['toleration', 'taint', 'nvidia.com/gpu'],
        ['quota', 'resourcequota', 'kueue', 'cohort', '4/4', '4 / 4']
      ],
      causeHintTags: ['Tainted GPU nodes need nvidia.com/gpu toleration', 'Team-A ResourceQuota 4/4 is full', 'Kueue Cohort borrows idle GPUs from Team-B'],
      file: 'platform/train/team-a-job.yaml',
      controls: [
        togCtrl('gpu_toleration', 'Add nvidia.com/gpu=present:NoSchedule toleration', false, true, 'spec.tolerations.nvidiaGpu', true),
        selCtrl('quota_mode', 'Team-A GPU quota / borrowing policy', 'hard-4-locked', 'kueue-cohort-borrow', [
          { value: 'hard-4-locked', label: 'Hard ResourceQuota (4/4 full, blocked)' },
          { value: 'kueue-cohort-borrow', label: 'Kueue ClusterQueue Cohort borrow from idle pool' }
        ], 'kueue.cohortBorrowing', true),
        togCtrl('remove_gpu_req', 'Drop nvidia.com/gpu limit from pod (breaks GPU job)', false, false, 'resources.limits.dropGpu', false),
        togCtrl('strip_all_taints', 'Strip taints from all cluster nodes (decoy)', false, false, 'ops.untaintAllNodes', false)
      ],
      recoveredMetrics: ['Running (28s)', '6 total (2 borrowed)', '1 GPU allocated', '4 / 4 + 1 borrowed'],
      verifyCmd: 'kubectl get pod finetune-team-a -n team-a -o wide',
      verifyOutput: 'NAME              READY   STATUS    NODE\nfinetune-team-a   1/1     Running   gpu-node-05 (cohort borrowed)',
      preventionItems: makePrev(
        'd7',
        'Standardize TrainJob toleration template & Kueue Cohort policy in docs/runbook.md',
        'Validate GPU toleration + Kueue queue annotation via Helm/Kyverno CI lint',
        'Alert when any GPU Pod sits Pending longer than 5 minutes',
        'Message platform admins in Slack whenever a pod says Pending',
        'Blame Team-A for submitting a training job near end of sprint'
      )
    },

    'inc-drill-08': {
      stabilizeBest: 'drain',
      causeKeywordGroups: [
        ['nccl', 'all_reduce', 'allreduce', 'rank', 'unreachable', 'peer'],
        ['networkpolicy', 'firewall', 'port', 'hang', 'hung', '0%']
      ],
      causeHintTags: ['0 Python errors + 0% SM = waiting inside NCCL all_reduce', 'NetworkPolicy blocked intra-job TCP/RDMA ports', 'NCCL_DEBUG=INFO shows connect timeout to rank 2'],
      file: 'platform/train/nccl-netpol.yaml',
      controls: [
        togCtrl('allow_nccl_peers', 'Allow intra-job pod-to-pod NCCL ports in NetworkPolicy', false, true, 'networkPolicy.allowJobPeers', true),
        togCtrl('disable_nccl_debug', 'Disable NCCL logs completely (decoy)', false, false, 'env.disableNcclLogging', false),
        togCtrl('force_batch_64', 'Increase micro-batch size to 64 (OOM decoy)', false, false, 'train.microBatch64', false),
        togCtrl('kill_worker_zero', 'Delete worker-0 pod without checkpoint check (decoy)', false, false, 'ops.killRankZero', false)
      ],
      recoveredMetrics: ['Step 148 (+8 steps)', '0', '92% SM active', '4 ranks connected'],
      verifyCmd: 'kubectl logs train-llama-8b-worker-0 --tail=4',
      verifyOutput: 'NCCL INFO Ring 01 : 0 -> 1 -> 2 -> 3 connected\nstep=141 loss=1.84 sm_act=92% | resumed cleanly',
      preventionItems: makePrev(
        'd8',
        'Add NCCL_DEBUG=INFO & peer-port check to training hang runbook in docs/runbook.md',
        'Pre-flight multi-node all_reduce health check before launching long LoRA runs',
        'Alert on zero training step progress + <5% SM activity for 3 minutes',
        'Ask ML engineers to restart hung jobs overnight',
        'Blame PyTorch Distributed for hanging silently'
      )
    },

    'inc-drill-09': {
      stabilizeBest: 'rollback',
      causeKeywordGroups: [
        ['60s', '60.0', 'idle timeout', 'timeout', 'gateway', 'load balancer'],
        ['sse', 'keep-alive', 'keepalive', 'silent', 'stream']
      ],
      causeHintTags: ['Always cuts at 60.0s regardless of word count', 'Direct port-forward completes 100% cleanly', 'Gateway idle timeout cuts silent streams', 'Emit SSE : keep-alive every 15s'],
      file: 'platform/k8s/gateway-timeouts.yaml',
      controls: [
        numCtrl('gateway_idle_timeout_sec', 'Gateway route idle timeout (seconds)', 60, 180, 30, 600, 30, 's',
          function (v) { return Number(v) >= 120; }, 'gateway.routeIdleTimeoutSec', true),
        togCtrl('sse_keepalive', 'Emit SSE : keep-alive comment frames every 15s', false, true, 'proxy.sseKeepAlive15s', true),
        togCtrl('buffer_full_json', 'Switch SSE to non-streaming single JSON response (breaks TTFT)', false, false, 'proxy.disableStreaming', false),
        togCtrl('raise_pod_memory', 'Raise proxy pod memory to 16Gi (unrelated)', false, false, 'resources.limits.memory16Gi', false)
      ],
      recoveredMetrics: ['0 cuts (90s+ OK)', 'Complete [DONE]', 'Finished [DONE]', '0 cuts'],
      verifyCmd: 'time curl -N -s https://gateway/v1/chat/completions -d @long90s.json | tail -n 1',
      verifyOutput: 'data: [DONE]\nreal 1m28.40s  # 10/10 90s SSE streams finished cleanly',
      preventionItems: makePrev(
        'd9',
        'Document SSE proxy hop comparison (gateway vs port-forward) in docs/runbook.md',
        'Add CI end-to-end 90s SSE streaming soak test through full Gateway path',
        'Alert on premature upstream connection resets before SSE [DONE] marker',
        'Post a note suggesting shorter answers from the LLM',
        'Blame the frontend EventSource client for reconnecting'
      )
    },

    'inc-drill-10': {
      stabilizeBest: 'rollback',
      causeKeywordGroups: [
        ['eval', '120', 'statistical', 'noise', 'power', '700', 'quant'],
        ['quality', 'csat', 'prompt', 'rollback', 'regression', 'silent']
      ],
      causeHintTags: ['0% HTTP errors -> quality regression, not crash', '120 evals = ~±6 pt CI half-width (hides 3-5 pt drops)', 'Expand to ~700+ paired eval cases'],
      file: 'platform/llmops/release-gate.yaml',
      controls: [
        togCtrl('rollback_quant', 'Rollback unverified quantization / prompt deploy', false, true, 'release.rollbackBadCandidate', true),
        numCtrl('paired_eval_cases', 'Paired CI release eval dataset size', 120, 720, 50, 2000, 100, 'cases',
          function (v) { return Number(v) >= 686; }, 'evalGate.pairedCaseCount', true),
        togCtrl('disable_eval_gate', 'Skip CI eval gate to ship faster (harmful)', false, false, 'evalGate.bypassOnGreen5xx', false),
        togCtrl('clear_redis_cache', 'Flush gateway Redis cache only (unrelated)', false, false, 'ops.flushCache', false)
      ],
      recoveredMetrics: ['0.0%', 'Green (720 paired cases)', 'Baseline restored (+14%)', '410 ms'],
      verifyCmd: 'mlflow eval compare --baseline prod-v3 --candidate rollback-v3 --cases 720',
      verifyOutput: 'paired_cases=720 margin=1.7pct delta=+0.2pct (PASS)',
      preventionItems: makePrev(
        'd10',
        'Document minimum statistical sample sizing (~690+ paired cases) in docs/runbook.md',
        'Convert real degraded support tickets into permanent paired CI eval fixtures',
        'Monitor rolling post-release user feedback / judge eval score anomaly',
        'Ask QA reviewers to skim 10 sample completions before releases',
        'Blame users for wording prompts differently after 16:00'
      )
    },

    'inc-drill-11': {
      stabilizeBest: 'cap',
      causeKeywordGroups: [
        ['agent', 'loop', 'retry', '40', 'mcp', 'tool'],
        ['budget', 'step limit', 'token', 'context', 'bill', 'spend']
      ],
      causeHintTags: ['Flat request count but 6x tokens/req', 'Agent retries broken MCP tool up to 40 turns', 'Need hard max_steps & per-session token budget'],
      file: 'platform/llmops/agent-gateway.yaml',
      controls: [
        numCtrl('max_agent_steps', 'Hard agent max_steps cap per turn', 40, 8, 2, 40, 2, 'steps',
          function (v) { return Number(v) <= 10 && Number(v) >= 2; }, 'agent.maxSteps', true),
        numCtrl('session_token_budget', 'Per-session token budget cap (tokens)', 500000, 32000, 4000, 500000, 4000, 'tok',
          function (v) { return Number(v) <= 64000; }, 'gateway.sessionTokenCap', true),
        togCtrl('block_all_fintech', 'Block entire Fintech team in DNS (overkill decoy)', false, false, 'ops.blockTeamDns', false),
        togCtrl('upgrade_model_xl', 'Upgrade agent model to 2x pricier frontier model (harmful)', false, false, 'gateway.forceFrontierModel', false)
      ],
      recoveredMetrics: ['58 EUR/d (baseline)', '1,210', '1.0x baseline', 'Capped at <=8 steps'],
      verifyCmd: 'gateway-cli usage --team fintech --group-by session --limit 2',
      verifyOutput: 'session_891 steps=4 status=STOP_TOOL_GUARD tokens=4200 spend=0.04 EUR\nProjected daily spend: 58 EUR/d',
      preventionItems: makePrev(
        'd11',
        'Document runaway agent loop triage & token circuit breakers in docs/runbook.md',
        'Add broken-tool mock chaos test verifying agent halts at <=8 steps',
        'Add OpenCost daily per-team token & spend anomaly alert (2x baseline)',
        'Send a monthly invoice summary email on the 1st of next month',
        'Blame the Fintech engineer for adding a tool integration'
      )
    },

    'inc-drill-12': {
      stabilizeBest: 'drain',
      causeKeywordGroups: [
        ['xid 79', 'xid79', 'gpu-node-03', 'fell off', 'hardware', 'pcie', 'driver'],
        ['cordon', 'drain', 'burn', 'evict', 'healthy']
      ],
      causeHintTags: ['DCGM_FI_DEV_XID_ERRORS shows XID 79 on gpu-node-03', 'GPU fell off PCIe bus', 'kubectl cordon + drain moves pods to healthy nodes'],
      file: 'platform/ops/gpu-node-03-remediation.yaml',
      controls: [
        togCtrl('cordon_drain_node03', 'kubectl cordon & drain gpu-node-03', false, true, 'node.gpu-node-03.cordonedAndDrained', true),
        togCtrl('silence_burn_alert', 'Mute 14.4x Fast Burn pager rule (dangerous decoy)', false, false, 'alerts.burnPageMuted', false),
        togCtrl('scale_onto_node03', 'Force more pods onto gpu-node-03 (harmful)', false, false, 'scheduler.pinNode03', false),
        togCtrl('edit_model_weights', 'Change quantization format during hardware fault (unrelated)', false, false, 'vllm.quantOverride', false)
      ],
      recoveredMetrics: ['0.8x (NOMINAL)', '0 on healthy nodes', '0 XID on active pool', 'All pods Healthy'],
      verifyCmd: 'kubectl get nodes && curl -s prometheus/query?q=burn_rate_5m',
      verifyOutput: 'gpu-node-03   Ready,SchedulingDisabled   # Drained cleanly\nslo_burn_rate_5m: 0.7x (recovered)',
      preventionItems: makePrev(
        'd12',
        'Document XID 79 node cordon/drain & Level-2 model fallback runbook in docs/runbook.md',
        'Add automated node-problem-detector test verifying XID 79 taints nodes automatically',
        'Trigger automatic pager & auto-cordon on critical DCGM XID errors',
        'Tell on-call engineers to wait 30 minutes to see if XID clears itself',
        'Blame cloud hardware support instead of automating node eviction'
      )
    },

    'inc-case-econnreset': {
      stabilizeBest: 'rollback',
      causeKeywordGroups: [
        ['keep-alive', 'keepalive', 'idle timeout', '30s', '5s', 'pool', 'stale'],
        ['econnreset', 'rst', 'closed', 'socket', '4s']
      ],
      causeHintTags: ['Gateway idle timeout 30s > server keep-alive 5s', 'Gateway reuses socket uvicorn already closed -> TCP RST', 'Set gateway upstream idle < server keep-alive (e.g. 4s)'],
      file: 'apps/gateway/http_pool.yaml',
      controls: [
        numCtrl('gateway_pool_idle_sec', 'Gateway upstream idle pool timeout (seconds)', 30, 4, 1, 60, 1, 's',
          function (v) { return Number(v) <= 4; }, 'httpPool.upstreamIdleTimeoutSec', true),
        togCtrl('disable_tcp_keepalive', 'Disable HTTP retries across cluster (masking/decoy)', false, false, 'gateway.retryOnResetOnly', false),
        togCtrl('change_k8s_dns', 'Switch CoreDNS cache TTL to 0 (unrelated)', false, false, 'coredns.ttlZero', false),
        togCtrl('reboot_vllm_pods', 'Restart all vLLM pods (unrelated to timeout race)', false, false, 'ops.restartVllm', false)
      ],
      recoveredMetrics: ['0.0% ECONNRESET', 'Cleared post-patch', '0', 'All teams 200 OK'],
      verifyCmd: 'kubectl exec debug-pod -- python -c "import httpx; print(sum(1 for _ in range(500) if httpx.get(\'http://vllm/v1/models\').status_code!=200))"',
      verifyOutput: '0 errors out of 500 pooled calls (ECONNRESET = 0.0%)',
      preventionItems: makePrev(
        'c1',
        'Document HTTP pool keep-alive ordering invariant (client idle < server keepalive) in docs/runbook.md',
        'Add connection-reuse chaos check testing pooled requests across 5s keepalive boundary',
        'Alert when TCP RST / ECONNRESET spikes above 0.1% after gateway config diffs',
        'Write a sticky note saying never change http_pool.yaml on Mondays',
        'Blame httpx defaults instead of coordinating client/server timeouts'
      )
    },

    'inc-case-cputhrottle': {
      stabilizeBest: 'scale',
      causeKeywordGroups: [
        ['cpu', 'cgroup', 'throttle', 'nr_throttled', 'cpu.max', 'quota', 'period', '100 ms'],
        ['thread', '4 thread', '12.5', '87.5', 'limit', 'omp']
      ],
      causeHintTags: ['CPU limit 50ms per 100ms period', '4 threads burn 50ms in 12.5ms then freeze 87.5ms', 'nr_throttled 540/600 periods despite 30% dashboard average'],
      file: 'platform/k8s/tokenizer-cpu.yaml',
      controls: [
        selCtrl('cpu_limit_mode', 'Kubernetes CPU limit & thread policy', '0.5core-4threads', 'no-cpu-limit-guaranteed-req', [
          { value: '0.5core-4threads', label: 'limits.cpu=500m + 4 threads (heavy throttling)' },
          { value: 'no-cpu-limit-guaranteed-req', label: 'Remove CPU limit (keep requests.cpu) & pin workers' }
        ], 'resources.cpuPolicy', true),
        togCtrl('raise_mem_limit', 'Raise memory.max from 4Gi to 16Gi (unrelated)', false, false, 'resources.limits.memoryBoost', false),
        togCtrl('enable_swap', 'Enable disk swap on node (harmful)', false, false, 'node.swapEnabled', false),
        togCtrl('bypass_tokenizer', 'Skip tokenization pre-checks (unsafe decoy)', false, false, 'tokenizer.skipValidation', false)
      ],
      recoveredMetrics: ['29 ms p99 (restored)', '48% steady', '2 / 600 periods', '1 worker pinned'],
      verifyCmd: 'kubectl exec deploy/tokenizer -- cat /sys/fs/cgroup/cpu.stat',
      verifyOutput: 'nr_periods 600\nnr_throttled 1  # Throttling eliminated; tokenizer p99=29ms',
      preventionItems: makePrev(
        'c2',
        'Document CFS 100ms quota vs multi-thread throttling in docs/runbook.md',
        'Add Kyverno lint warning on restrictive limits.cpu for bursty CPU tokenizers',
        'Alert when cgroup nr_throttled / nr_periods exceeds 15%',
        'Tell team to ignore CPU latency spikes below 30% average CPU',
        'Blame Python GIL without checking /sys/fs/cgroup/cpu.stat'
      )
    },

    'inc-case-fdlimit': {
      stabilizeBest: 'scale',
      causeKeywordGroups: [
        ['fd', 'file descriptor', 'nofile', '1024', '1,024', 'ulimit', 'emfile'],
        ['socket', 'stream', '500', '2 socket', 'client', 'upstream']
      ],
      causeHintTags: ['Each SSE stream needs 2 sockets (client + upstream)', '500 streams ~= 1,000 FDs -> hits soft ulimit 1,024', 'Raise nofile=65536'],
      file: 'apps/proxy/container-limits.yaml',
      controls: [
        numCtrl('ulimit_nofile', 'Container ulimit nofile (soft/hard FD cap)', 1024, 65536, 1024, 131072, 1024, 'FDs',
          function (v) { return Number(v) >= 65536; }, 'container.ulimits.nofile', true),
        togCtrl('disable_sse_streaming', 'Force synchronous non-streaming calls (decoy)', false, false, 'proxy.disableStreaming', false),
        togCtrl('increase_vram', 'Reserve extra GPU VRAM (unrelated)', false, false, 'gpu.extraVram', false),
        togCtrl('cron_restart_hourly', 'Restart proxy pod every 15 minutes (decoy)', false, false, 'ops.cronRestart15m', false)
      ],
      recoveredMetrics: ['620 active streams', '1,248 / 65,536 FDs', '188 MiB / 16%', '0 EMFILE errors'],
      verifyCmd: 'kubectl exec deploy/proxy -- sh -c "grep open.files /proc/1/limits && ls /proc/1/fd | wc -l"',
      verifyOutput: 'Max open files   65536   65536   files\n1248 open FDs at 620 concurrent streams (steady, 0 leaks, 0 EMFILE)',
      preventionItems: makePrev(
        'c3',
        'Document 2-FD-per-SSE-stream formula & ulimit audit in docs/runbook.md',
        'Add 600-concurrent-stream stress test verifying zero EMFILE and flat FD count',
        'Alert when process open_fds reaches 70% of max_fds',
        'Tell team to scale proxy pods manually whenever concurrency nears 400',
        'Blame Linux defaults rather than configuring container ulimits'
      )
    },

    'inc-case-pid1deploy': {
      stabilizeBest: 'rollback',
      causeKeywordGroups: [
        ['pid 1', 'pid1', '/bin/sh', 'shell form', 'shell-form', 'exec'],
        ['sigterm', 'sigkill', '137', 'forward', 'drain', 'grace', '30s']
      ],
      causeHintTags: ['Shell-form CMD makes /bin/sh -c PID 1', '/bin/sh ignores / drops SIGTERM -> SIGKILL 137 after 30s', 'Use exec-form CMD ["uvicorn", ...] + preStop + grace period'],
      file: 'apps/proxy/Dockerfile',
      controls: [
        selCtrl('dockerfile_cmd', 'Dockerfile CMD instruction form', 'shell-form', 'exec-form', [
          { value: 'shell-form', label: 'CMD uvicorn app:app  (/bin/sh -c PID 1 traps SIGTERM)' },
          { value: 'exec-form', label: 'CMD ["uvicorn", "app:app", "--timeout-graceful-shutdown", "90"]' }
        ], 'Dockerfile.CMD', true),
        numCtrl('term_grace_sec', 'terminationGracePeriodSeconds (+ preStop: sleep 15)', 30, 120, 10, 300, 15, 's',
          function (v) { return Number(v) >= 90; }, 'spec.terminationGracePeriodSeconds', true),
        togCtrl('strip_sigterm_handler', 'Ignore drain wait (kill immediately in 1s, harmful)', false, false, 'ops.fastKill1s', false),
        togCtrl('change_port_9000', 'Change containerPort to 9000 (unrelated)', false, false, 'container.port9000', false)
      ],
      recoveredMetrics: ['0.0% dropped on deploy', '4.2 s graceful drain', '0 (Clean Exit)', 'Exec form JSON array'],
      verifyCmd: 'kubectl rollout restart deploy/proxy && kubectl get events --field-selector reason=Killing',
      verifyOutput: 'PreStop sleep 15 -> uvicorn drained 14 active streams -> exitCode=0 (0 dropped)',
      preventionItems: makePrev(
        'c4',
        'Document Dockerfile PID 1 exec-form & preStop drain rule in docs/runbook.md',
        'Add rollout-under-active-stream test asserting 0% dropped SSE streams on deploy',
        'Alert if pod termination exitCode == 137 during routine deployments',
        'Avoid deploying during European daytime hours',
        'Blame Kubernetes shutdown speed'
      )
    },

    'inc-case-streamguard': {
      stabilizeBest: 'rollback',
      causeKeywordGroups: [
        ['buffer', 'buffers', 'entire', 'full response', 'lookahead', 'chunk', 'incremental'],
        ['ttft', '9.4', 'wait', 'total', 'yield', 'guardrail', 'stream']
      ],
      causeHintTags: ['Guardrail buffers entire completion before yielding byte 1', 'TTFT == Total latency (9.4s)', 'Switch to streaming small lookahead window check'],
      file: 'platform/llmops/guardrails.py',
      controls: [
        selCtrl('guardrail_mode', 'Output guardrail inspection mode', 'full-buffer', 'incremental-window', [
          { value: 'full-buffer', label: 'Buffer full response before yielding (TTFT=Total)' },
          { value: 'incremental-window', label: 'Incremental streaming window + immediate abort' }
        ], 'guardrails.outputMode', true),
        togCtrl('delete_guardrails', 'Delete safety guardrails altogether (unsafe decoy)', false, false, 'guardrails.disabledCompletely', false),
        togCtrl('increase_gpu_tp', 'Double GPU tensor parallelism (unrelated)', false, false, 'vllm.doubleTp', false),
        togCtrl('gzip_sse', 'Enable gzip compression on tiny chunks (can increase buffering)', false, false, 'gateway.gzipSse', false)
      ],
      recoveredMetrics: ['0.48 s p95 TTFT', '9.1 s Total', '480 chunks streamed', 'Normal on vLLM'],
      verifyCmd: 'curl -w "TTFT=%{time_starttransfer}s Total=%{time_total}s\\n" -s https://gateway/v1/chat/completions -d @sample.json -o /dev/null',
      verifyOutput: 'TTFT=0.48s Total=9.12s  # First chunk streams immediately with incremental safety checks',
      preventionItems: makePrev(
        'c5',
        'Document streaming guardrail invariant (TTFT must stay << Total time) in docs/runbook.md',
        'Add CI SSE first-chunk latency assertion (TTFT <= 0.8s with guardrails on)',
        'Alert when TTFT / TotalLatency ratio exceeds 0.65 on streaming routes',
        'Tell product team streaming feels slower when safety checks exist',
        'Blame safety compliance requirements for slow latency'
      )
    },

    'inc-case-pickle': {
      stabilizeBest: 'cap',
      causeKeywordGroups: [
        ['pickle', '.bin', 'arbitrary code', 'rce', 'safetensors'],
        ['networkpolicy', 'egress', 'unsigned', 'cosign', 'kyverno', 'checksum']
      ],
      causeHintTags: ['pytorch_model.bin uses Python pickle (arbitrary code on load)', 'Image was unsigned & unpinned + allow-all egress', 'Enforce safetensors + NetworkPolicy deny egress + Kyverno Cosign'],
      file: 'platform/security/model-supply-chain.yaml',
      controls: [
        togCtrl('safetensors_only', 'Reject .bin/pickle; allow checksum-verified safetensors only', false, true, 'weights.safetensorsOnly', true),
        togCtrl('egress_deny', 'Apply default-deny egress NetworkPolicy on model pods', false, true, 'networkPolicy.denyUnexpectedEgress', true),
        togCtrl('kyverno_cosign', 'Require Kyverno Cosign digest verification on deploy', false, true, 'kyverno.requireSignedDigest', true),
        togCtrl('allow_latest_tag', 'Permit :latest unsigned community pulls (unsafe decoy)', false, false, 'admission.allowLatestUnsigned', false)
      ],
      recoveredMetrics: ['Blocked (0 outbound)', 'safetensors (verified)', 'Cosign verified @sha256', 'Default-deny enforced'],
      verifyCmd: 'kubectl apply -f tests/malicious-pickle-unsigned.yaml',
      verifyOutput: 'Error from server: admission webhook kyverno denied request: unsigned image + disallowed pickle weights blocked',
      preventionItems: makePrev(
        'c6',
        'Document model weight supply-chain checklist (safetensors + checksum + egress + Cosign) in docs/runbook.md',
        'Include adversarial unsigned-image / .bin admission-rejection test in CI security suite',
        'Alert immediately on any unexpected outbound DNS or TCP egress from model-loading namespaces',
        'Ask engineers to inspect community repos visually before downloading',
        'Blame open-source hub authors without enforcing cluster admission controls'
      )
    },

    'inc-case-cudadriver': {
      stabilizeBest: 'rollback',
      causeKeywordGroups: [
        ['cuda', '13.0', '12.4', '550', '580', 'driver', 'host'],
        ['mismatch', 'pin', 'upgrade', 'insufficient', 'kernel', 'gpu operator']
      ],
      causeHintTags: ['Host 550 driver caps at CUDA 12.x (12.4)', 'New image uses the CUDA 13.0 runtime (needs driver >= 580)', 'Pin a CUDA 12.x base or upgrade the host driver via GPU Operator'],
      file: 'apps/vllm/Dockerfile',
      controls: [
        selCtrl('cuda_base', 'vLLM container CUDA runtime base tag', 'nvidia/cuda:13.0.0-runtime', 'nvidia/cuda:12.4.1-runtime', [
          { value: 'nvidia/cuda:13.0.0-runtime', label: 'nvidia/cuda:13.0.0-runtime (CUDA 13 needs driver >= 580; host is 550)' },
          { value: 'nvidia/cuda:12.4.1-runtime', label: 'nvidia/cuda:12.4.1-runtime (matches host driver max 12.4)' }
        ], 'FROM.cudaBase', true),
        togCtrl('unset_cuda_visible', 'Set NVIDIA_VISIBLE_DEVICES=none (decoy)', false, false, 'env.hideGpus', false),
        togCtrl('ignore_crashloop', 'Increase readinessProbe failureThreshold (unrelated)', false, false, 'readinessProbe.retry100', false),
        togCtrl('add_cpu_threads', 'Increase OMP_NUM_THREADS=16 (unrelated)', false, false, 'env.omp16', false)
      ],
      recoveredMetrics: ['Running OK', '1/1 Running', 'CUDA 12.4 matched', 'CUDA 12.4.1 base'],
      verifyCmd: 'kubectl exec deploy/new-vllm -- nvidia-smi',
      verifyOutput: 'NVIDIA-SMI 550.90.07   Driver Version: 550.90.07   CUDA Version: 12.4  # Boots clean',
      preventionItems: makePrev(
        'c7',
        'Document host-driver vs container CUDA forward-compatibility matrix in docs/runbook.md',
        'Gate container builds against approved host CUDA major/minor digest in CI',
        'Alert on CrashLoopBackOff mentioning CUDA driver insufficiency across node pools',
        'Tell team to avoid bumping base images',
        'Blame NVIDIA release numbering'
      )
    },

    'inc-case-powercap': {
      stabilizeBest: 'drain',
      causeKeywordGroups: [
        ['power cap', 'thermal', 'throttl', '94c', 'clock', 'airflow'],
        ['sm_active', 'gpu_util', '0.35', '35%', 'clock', 'baseline']
      ],
      causeHintTags: ['GPU_UTIL 100% only checks if any kernel runs', 'SM_ACTIVE 0.35 + SW Power Cap 94C shows clock throttling', 'Cordon thermally throttled node pool & restore cooling/power cap'],
      file: 'platform/ops/dcgm-thermal-pool.yaml',
      controls: [
        togCtrl('drain_throttled_pool', 'Cordon & drain thermally throttled 94C node pool + restore power cap', false, true, 'nodePool.drainThrottledAndRestoreCooling', true),
        togCtrl('raise_batch_128', 'Push higher batch size onto 94C GPUs (worsens thermal trap)', false, false, 'vllm.maxNumSeqs256', false),
        togCtrl('hide_sm_active', 'Monitor only DCGM_FI_DEV_GPU_UTIL (hides bug)', false, false, 'dcgm.disableProfMetrics', false),
        togCtrl('lower_cpu_request', 'Lower pod CPU requests (unrelated)', false, false, 'resources.requests.cpuLow', false)
      ],
      recoveredMetrics: ['98%', '0.84 (84% active)', '100% baseline tok/s', '71C (Normal Clocks)'],
      verifyCmd: 'nvidia-smi -q -d PERFORMANCE && curl -s prom/query?q=DCGM_FI_PROF_SM_ACTIVE',
      verifyOutput: 'SW Power Cap: Not Active | Temperature: 71C | SM_ACTIVE: 0.84 | Decode tok/s restored',
      preventionItems: makePrev(
        'c8',
        'Document why GPU_UTIL fools engineers and how to pair SM_ACTIVE + clocks in docs/runbook.md',
        'Require baseline tokens/sec benchmark per node pool during cluster qualification',
        'Alert on DCGM_FI_PROF_SM_ACTIVE drop or active SW/Thermal Power Cap > 2 minutes',
        'Tell team to check GPU_UTIL graphs on Grafana',
        'Blame vLLM kernel speed without checking hardware telemetry'
      )
    },

    'inc-case-chattemplate': {
      stabilizeBest: 'rollback',
      causeKeywordGroups: [
        ['chat_template', 'chat template', 'jinja', 'special token', 'role', 'tokenizer'],
        ['train', 'serving', 'mismatch', 'mlflow', 'vllm', '41']
      ],
      causeHintTags: ['Zero HTTP errors -> prompt serialization bug', 'Training template differed from vLLM default tokenizer_config', 'Pin exact chat_template & immutable MLflow version with LoRA'],
      file: 'platform/serving/adapter-v7.yaml',
      controls: [
        togCtrl('pin_chat_template', 'Pin training chat_template.jinja + immutable MLflow artifact digest in vLLM', false, true, 'vllm.pinTrainChatTemplateAndDigest', true),
        togCtrl('raise_gpu_util', 'Raise gpu_memory_utilization to 0.98 (unrelated)', false, false, 'vllm.gpuMem098', false),
        togCtrl('disable_eval_logs', 'Turn off Langfuse trace previews (harmful)', false, false, 'telemetry.disablePromptPreview', false),
        togCtrl('increase_replicas', 'Scale adapter-v7 to 8 replicas (unrelated)', false, false, 'spec.replicas8', false)
      ],
      recoveredMetrics: ['92.0%', '91.8% Live Eval', '0%', 'Exact training match'],
      verifyCmd: 'diff -q train_chat_template.jinja vllm_served_template.jinja && lm-eval-serving adapter-v7',
      verifyOutput: 'Templates match identically | Serving eval: 91.8% (within 0.2% of training notebook)',
      preventionItems: makePrev(
        'c9',
        'Document training-serving chat_template pinning check in docs/runbook.md',
        'Add CI diff check asserting served chat_template equals MLflow training artifact',
        'Alert on post-adapter-deploy canary eval score divergence > 5 points',
        'Ask ML team to paste their notebook prompt cell into Jira',
        'Blame fine-tuning overfitting before diffing rendered prompt tokens'
      )
    },

    'inc-case-provider-outage': {
      stabilizeBest: 'rollback',
      causeKeywordGroups: [
        ['fallback', 'no fallback', 'single provider', 'provider_fallback'],
        ['503', 'outage', 'provider', 'before the first byte', 'idle', 'healthy pool']
      ],
      causeHintTags: ['Managed EU endpoint 503 while vLLM pool is healthy and idle', 'PR #412 set provider_fallback: none', 'Retry the ordered fallback list only before the first byte'],
      file: 'platform/llmops/gateway.yaml',
      controls: [
        selCtrl('provider_fallback', 'Fallback policy for alias chat-small', 'none', 'ordered-before-first-byte', [
          { value: 'none', label: 'none (return the provider error)' },
          { value: 'ordered-before-first-byte', label: 'Ordered list, retried only before the first byte' },
          { value: 'retry-mid-stream', label: 'Switch provider mid-stream (duplicates partial answers)' }
        ], 'provider_fallback', true),
        togCtrl('retry_forever', 'Retry the dead provider forever with no cooldown (decoy)', false, false, 'retry_forever', false),
        togCtrl('scale_vllm', 'Scale vLLM to 16 replicas (unrelated: pool is idle)', false, false, 'vllm.replicas16', false),
        togCtrl('disable_streaming', 'Turn streaming off for every app (decoy)', false, false, 'stream_disabled', false)
      ],
      recoveredMetrics: ['0.4% (fallback)', '503 (in cooldown)', '4,690 / 10 min', '71% (serving)'],
      verifyCmd: 'curl -s gateway:4000/v1/chat/completions -H "Authorization: Bearer $TEAM_KEY" -d @sample.json | jq -r .model',
      verifyOutput: 'llama-3.1-8b-instruct  # served by the self-hosted fallback while the managed EU region is down',
      preventionItems: makePrev(
        'c10',
        'Document the fallback order and cooldown settings per alias in docs/runbook.md',
        'Add a CI chaos test that kills the primary deployment and asserts requests fall back',
        'Alert on fallback rate and on any alias left with a single healthy deployment',
        'Ask the provider for a better SLA',
        'Blame the author of PR #412'
      )
    },

    'inc-case-cache-leak': {
      stabilizeBest: 'rollback',
      causeKeywordGroups: [
        ['semantic cache', 'cache key', 'cache_key_scope', 'prompt-only', 'prompt only'],
        ['tenant', 'team', 'cross-team', 'virtual key', 'isolation', 'model']
      ],
      causeHintTags: ['Cache keys carry no tenant or model', 'hr-assist hit a sales-copilot entry at similarity 0.93', 'Scope the cache key by tenant + model + prompt'],
      file: 'platform/llmops/gateway.yaml',
      controls: [
        selCtrl('cache_key_scope', 'Semantic cache key scope', 'prompt-only', 'tenant-model-prompt', [
          { value: 'prompt-only', label: 'prompt-only (one bucket for every team)' },
          { value: 'tenant-model-prompt', label: 'tenant + model + prompt' }
        ], 'cache_key_scope', true),
        togCtrl('raise_similarity', 'Raise similarity_threshold 0.80 -> 0.99 (still cross-tenant)', false, false, 'similarity_threshold_099', false),
        togCtrl('short_ttl', 'Cut cache TTL to 60s (the leak just happens faster)', false, false, 'cache_ttl_60s', false),
        togCtrl('scale_redis', 'Scale Redis to 3 shards (unrelated)', false, false, 'redis.shards3', false)
      ],
      recoveredMetrics: ['38% (per tenant)', '0 cross-team', '0%', '0.3 s'],
      verifyCmd: 'redis-cli --scan --pattern "llmcache:*" | head -2',
      verifyOutput: 'llmcache:sem:hr-assist:chat-small:4f1a9c...\nllmcache:sem:sales-copilot:chat-small:9be20d...',
      preventionItems: makePrev(
        'c11',
        'Document cache scope rules and the data-incident path to the DPO in docs/runbook.md',
        'Add a CI test that sends one prompt with two tenant keys and asserts no shared cache hit',
        'Alert on any cache hit whose owner team differs from the calling key',
        'Tell teams not to send sensitive data',
        'Blame the team that enabled the cache'
      )
    },

    'inc-case-ratelimit-storm': {
      stabilizeBest: 'cap',
      causeKeywordGroups: [
        ['tpm', 'token', 'tokens-per-key', 'quota', 'rate limit'],
        ['batch', 'one key', 'data-labs', 'retry', 'jitter', 'retry-after', '429']
      ],
      causeHintTags: ['data-labs uses 83% of provider TPM', 'Keys limited in requests (rpm 600), tpm_limit null', 'Instant retries ignore Retry-After'],
      file: 'platform/llmops/gateway.yaml',
      controls: [
        selCtrl('rate_limit_unit', 'Per-key limit unit', 'requests', 'tokens-per-key', [
          { value: 'requests', label: 'requests (RPM only)' },
          { value: 'tokens-per-key', label: 'tokens per key (TPM summing <= 0.8 x provider quota)' }
        ], 'rate_limit_unit', true),
        togCtrl('raise_rpm', 'Raise every key to 10,000 RPM (decoy)', false, false, 'rpm_limit_10000', false),
        togCtrl('instant_retry', 'Retry 429s immediately up to 10 times (decoy)', false, false, 'retry_immediate_x10', false),
        togCtrl('scale_gateway', 'Scale gateway pods to 20 (unrelated: CPU 22%)', false, false, 'gateway.replicas20', false)
      ],
      recoveredMetrics: ['0.6%', '71% of 2M', '35% (capped)', '20%'],
      verifyCmd: 'curl -s "prometheus:9090/api/v1/query?query=sum(rate(gateway_responses_total{code=\\"429\\"}[5m]))/sum(rate(gateway_responses_total[5m]))" | jq -r ".data.result[0].value[1]"',
      verifyOutput: '0.006  # 429s below 1% for all teams',
      preventionItems: makePrev(
        'c12',
        'Document batch vs interactive routing and per-key TPM sizing in docs/runbook.md',
        'Add a load test where one key bursts large prompts and others stay below 1% 429s',
        'Alert when a single key uses more than 50% of the provider TPM quota',
        'Ask data-labs to run jobs on weekends',
        'Blame data-labs for the outage'
      )
    },

    'inc-case-indirect-injection': {
      stabilizeBest: 'rollback',
      causeKeywordGroups: [
        ['prompt injection', 'injection', 'hidden instruction', 'web page', 'tool output', 'fetch_url', 'rag'],
        ['send_email', 'outbound', 'exfiltrat', 'approval', 'classifier', 'customer records']
      ],
      causeHintTags: ['fetch_url step 3 returned a hidden ASSISTANT instruction', 'send_email ran at step 5 with no approval', 'tool_output_guard: none'],
      file: 'platform/llmops/gateway.yaml',
      controls: [
        selCtrl('tool_output_guard', 'Tool output / RAG guard', 'none', 'classifier', [
          { value: 'none', label: 'none (tool text goes straight to the model)' },
          { value: 'classifier', label: 'classifier (Prompt Guard 2 + Llama Guard 4)' }
        ], 'tool_output_guard', true),
        selCtrl('risky_tool_approval', 'Approval for risky tools', 'none', 'human', [
          { value: 'none', label: 'none (agent sends, pays, deletes on its own)' },
          { value: 'human', label: 'human approval for send/pay/delete/outbound' }
        ], 'risky_tool_approval', true),
        togCtrl('prompt_rule', 'Add "ignore web instructions" to the system prompt (not a boundary)', false, false, 'system_prompt_rule', false),
        togCtrl('block_domain', 'Block help-forum.example only (decoy)', false, false, 'blocklist.help_forum', false),
        togCtrl('scale_agent', 'Scale support-agent to 6 pods (unrelated)', false, false, 'support_agent.replicas6', false)
      ],
      recoveredMetrics: ['0 unapproved', '0 unknown domains', '0%', '2.2 s'],
      verifyCmd: 'kubectl logs deploy/support-agent --since=10m | grep -E "guard|approval" | tail -2',
      verifyOutput: 'tool_output_guard: fetch_url flagged INJECTION (score 0.98), chunk dropped\nrisky_tool_approval: send_email waiting for human approval',
      preventionItems: makePrev(
        'c13',
        'Document tool risk tiers and which tools need human approval in docs/runbook.md',
        'Add a CI red-team suite of poisoned pages and RAG chunks that asserts no risky tool runs unapproved',
        'Alert on any send_email to an external domain the agent has never used',
        'Tell the support team to watch the agent more closely',
        'Blame the forum for hosting the page'
      )
    },

    'inc-case-mcp-token': {
      stabilizeBest: 'rollback',
      causeKeywordGroups: [
        ['shared admin', 'admin token', 'svc-mcp-admin', 'passed through', 'passthrough', 'pass through', 'shared token'],
        ['audience', 'per-user', 'per user', 'least privilege', 'allow-list', 'scope']
      ],
      causeHintTags: ['Every CRM call runs as svc-mcp-admin', 'token_aud is crm-api, not the MCP server', 'mcp_token_scope: shared-admin'],
      file: 'platform/llmops/gateway.yaml',
      controls: [
        selCtrl('mcp_token_scope', 'MCP token scope', 'shared-admin', 'per-user-audience', [
          { value: 'shared-admin', label: 'shared-admin (one static token passed through)' },
          { value: 'per-user-audience', label: 'per-user, audience-bound, short-lived (OAuth 2.1)' }
        ], 'mcp_token_scope', true),
        selCtrl('mcp_tool_policy', 'MCP tool policy', 'allow-all', 'allow-list', [
          { value: 'allow-all', label: 'allow-all (every agent sees every tool)' },
          { value: 'allow-list', label: 'allow-list per agent' }
        ], 'mcp_tool_policy', true),
        togCtrl('rotate_only', 'Rotate the admin token but keep sharing it (decoy)', false, false, 'rotate_shared_admin', false),
        togCtrl('prompt_hide', 'Tell the model not to show VIP contracts (not a boundary)', false, false, 'system_prompt_vip_rule', false),
        togCtrl('scale_crm', 'Scale mcp-crm to 4 pods (unrelated)', false, false, 'mcp_crm.replicas4', false)
      ],
      recoveredMetrics: ['0% (per-user tokens)', '0 today', '0%', '0.9 s'],
      verifyCmd: 'kubectl logs deploy/mcp-crm --since=10m | grep upstream_auth | jq -c "{caller, token_aud, upstream_sub}" | head -2',
      verifyOutput: '{"caller":"intern-42","token_aud":"mcp-crm","upstream_sub":"intern-42"}  -> CRM 403 on VIP records\n{"caller":"sales-7","token_aud":"mcp-crm","upstream_sub":"sales-7"}',
      preventionItems: makePrev(
        'c14',
        'Document the MCP auth model (audience-bound tokens, no passthrough, per-agent allow-lists) in docs/runbook.md',
        'Add a CI test that calls each MCP server with a token for another audience and asserts 401',
        'Alert when any upstream call runs as a service account instead of the calling user',
        'Ask teams to only build agents for their own data',
        'Blame the intern'
      )
    },

    'inc-case-split-trace': {
      stabilizeBest: 'scale',
      causeKeywordGroups: [
        ['traceparent', 'trace context', 'trace_context', 'trace-id', 'trace id', 'split trace', 'two traces', 'separate trace', 'propagat'],
        ['gateway', 'wrong hop', 'vllm span', 'queue', 'dropped']
      ],
      causeHintTags: ['in_traceparent and out_traceparent have different trace-ids', 'vLLM span sits in trace 9c1e... with 2.41 s queue', 'trace_context: none'],
      file: 'platform/llmops/gateway.yaml',
      controls: [
        selCtrl('trace_context', 'Trace context propagation', 'none', 'w3c-traceparent', [
          { value: 'none', label: 'none (gateway starts a new trace)' },
          { value: 'w3c-traceparent', label: 'w3c-traceparent (forward and parent spans)' }
        ], 'trace_context', true),
        togCtrl('rollback_gw', 'Roll back the gateway release (wrong hop)', false, false, 'gateway.rollback', false),
        togCtrl('sample_100', 'Raise trace sampling to 100% (does not join traces)', false, false, 'otel.sampling_100', false),
        togCtrl('scale_gw', 'Scale llm-gateway to 6 pods (unrelated)', false, false, 'llm_gateway.replicas6', false)
      ],
      recoveredMetrics: ['0.8 s', '99%', '0.3 s', '22%'],
      verifyCmd: 'kubectl logs deploy/llm-gateway --since=10m | grep req-7f3a | jq -c \'{in_traceparent, out_traceparent}\'',
      verifyOutput: '{"in_traceparent":"00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01","out_traceparent":"00-4bf92f3577b34da6a3ce929d0e0e4736-b7ad6b7169203331-01"}  -> same trace-id, new parent span',
      preventionItems: makePrev(
        'c15',
        'Document trace propagation (traceparent forwarded at every hop) in docs/runbook.md',
        'Add a CI test that sends a known traceparent through app -> gateway -> vLLM and asserts one trace-id',
        'Alert when chat traces with a vLLM child span drop below 95%',
        'Ask engineers to check both traces next time',
        'Blame the gateway team'
      )
    },

    'inc-case-judge-drift': {
      stabilizeBest: 'rollback',
      causeKeywordGroups: [
        ['judge', 'kappa', 'calibrat', 'human label'],
        ['dataset', 'latest', 'pinned', 'hash', 'contaminat', 'few-shot']
      ],
      causeHintTags: ['judge-large-v3 calibrated as v2, kappa 0.31 on 40 labels', 'support set refreshed and holds the new prompt\'s few-shot examples', 'eval_dataset_ref: latest, judge_min_kappa: 0'],
      file: 'platform/llmops/gateway.yaml',
      controls: [
        selCtrl('eval_dataset_ref', 'Eval dataset reference', 'latest', 'pinned-hash', [
          { value: 'latest', label: 'latest (moves with every refresh)' },
          { value: 'pinned-hash', label: 'pinned-hash (content hash + frozen holdout)' }
        ], 'eval_dataset_ref', true),
        numCtrl('judge_min_kappa', 'Minimum judge kappa vs human labels', 0, 0.6, 0, 1, 0.05, '', function (v) {
          var n = Number(v);
          return n >= 0.6 && n <= 1;
        }, 'judge_min_kappa', true),
        togCtrl('double_set', 'Double the eval set, same judge (noise, not bias)', false, false, 'evals.double_cases', false),
        togCtrl('drop_gate', 'Turn the eval gate off (decoy)', false, false, 'ci.eval_gate_off', false),
        togCtrl('scale_vllm', 'Scale vLLM to 4 replicas (unrelated)', false, false, 'vllm.replicas4', false)
      ],
      recoveredMetrics: ['4.0%', '0.25 EUR', '0.68', '-8%'],
      verifyCmd: 'cat evals/gate-report.json | jq -c \'{dataset_sha, judge_kappa, diff_ci_95, verdict}\'',
      verifyOutput: '{"dataset_sha":"sha256:3f9a...c41","judge_kappa":0.68,"diff_ci_95":[-6.1,-2.3],"verdict":"FAIL (Tuesday prompt is worse)"}',
      preventionItems: makePrev(
        'c16',
        'Document dataset pinning, frozen holdout and judge calibration in docs/runbook.md',
        'Add a CI check that blocks the gate when the judge changed since calibration or kappa < 0.6',
        'Alert when thumbs-down or cost per successful task rises > 20% within 48 h of a release',
        'Ask Devon to eyeball a few judge scores each week',
        'Blame the prompt author'
      )
    },

    'inc-case-stale-index': {
      stabilizeBest: 'cap',
      causeKeywordGroups: [
        ['nightly', 'batch', 'index_sync', 'reindex', 're-index', 'cdc', 'stale'],
        ['silent', 'alert', 'fail', 'token', 'freshness', 'old policy']
      ],
      causeHintTags: ['newest indexed doc is 22 days old', 'reindex-nightly aborted on an expired token with no alert', 'index_sync: nightly-batch'],
      file: 'platform/rag/retrieval.yaml',
      controls: [
        selCtrl('index_sync', 'Index sync mode', 'nightly-batch', 'cdc', [
          { value: 'nightly-batch', label: 'nightly-batch (silent single point of failure)' },
          { value: 'cdc', label: 'cdc (change data capture, freshness alert)' }
        ], 'index_sync', true),
        togCtrl('bigger_model', 'Switch to a bigger model (stale data stays stale)', false, false, 'model.bigger', false),
        togCtrl('prompt_patch', 'Paste the new policy into the system prompt (decoy)', false, false, 'prompt.policy_patch', false),
        togCtrl('raise_k', 'Raise k to 50 (does not add missing documents)', false, false, 'retrieval.k50', false)
      ],
      recoveredMetrics: ['92%', '40 s', '48 ms', 'CDC streaming'],
      verifyCmd: 'psql -h pg-rag -c "SELECT now() - max(updated_at) AS lag FROM chunks WHERE source = \'hr-policies\'"',
      verifyOutput: '       lag\n----------------\n 00:00:38.412\n(freshness lag 38 s; new policy retrieved)',
      preventionItems: makePrev(
        'c17',
        'Document index sync, token rotation and the freshness alert in docs/runbook.md',
        'Add a canary document that CI updates and expects to be retrievable within a minute',
        'Alert when index freshness lag exceeds 1 hour for hot sources',
        'Ask HR to tell us when a policy changes',
        'Blame the owner of the nightly job'
      )
    },

    'inc-case-embed-mismatch': {
      stabilizeBest: 'rollback',
      causeKeywordGroups: [
        ['embed', 'embedding', 'model version', 'v3', 'v2', 'mismatch', 'different model'],
        ['pin', 'unpinned', 'alias', 'dimension', 'recall', 'new index', 'alongside', 're-embed']
      ],
      causeHintTags: ['index built with embed-v2.1, queries use embed-v3.0, both 1024 dims', 'no errors, recall@10 0.38', 'embedding_model_pin: unpinned, recall_at_k_min: 0'],
      file: 'platform/rag/retrieval.yaml',
      controls: [
        selCtrl('embedding_model_pin', 'Embedding model pin', 'unpinned', 'pinned-version', [
          { value: 'unpinned', label: 'unpinned (alias moves silently)' },
          { value: 'pinned-version', label: 'pinned-version (exact model, change = new index)' }
        ], 'embedding_model_pin', true),
        numCtrl('recall_at_k_min', 'Minimum recall@k on the labelled query set', 0, 0.9, 0, 1, 0.05, '', function (v) {
          var n = Number(v);
          return n >= 0.8 && n <= 1;
        }, 'recall_at_k_min', true),
        togCtrl('raise_k', 'Raise k from 10 to 50 (more wrong neighbours)', false, false, 'retrieval.k50', false),
        togCtrl('reembed_inplace', 'Re-embed documents in place under live traffic (decoy)', false, false, 'index.reembed_inplace', false),
        togCtrl('scale_qdrant', 'Scale Qdrant to 3 nodes (unrelated)', false, false, 'qdrant.replicas3', false)
      ],
      recoveredMetrics: ['0.92', '6%', '0', '1024 (index and query)'],
      verifyCmd: 'curl -s localhost:6333/collections/docs-v3 | jq -c \'{embed_model: .result.config.metadata.embed_model, recall_at_10: .result.config.metadata.recall_at_10}\'',
      verifyOutput: '{"embed_model":"embed-v3.0","recall_at_10":0.92}  -> alias docs now points at docs-v3',
      preventionItems: makePrev(
        'c18',
        'Document the build-alongside index and alias switch procedure in docs/runbook.md',
        'Add a CI gate that blocks any embedding change when recall@10 on the labelled set is below 0.9',
        'Alert when recall or no-answer rate moves more than 5 points',
        'Tell the platform team to announce embedding upgrades in Slack',
        'Blame whoever upgraded the model'
      )
    },

    'inc-case-gpu-pool-capacity': {
      stabilizeBest: 'scale',
      causeKeywordGroups: [
        ['insufficientinstancecapacity', 'capacity', 'stock', 'instance type', 'g6.12xlarge', 'pinned', 'one instance'],
        ['fallback', 'another', 'only', 'single', 'pending', 'cannot launch', 'no instance', 'autoscaler']
      ],
      causeHintTags: ['InsufficientInstanceCapacity for g6.12xlarge in eu-central-1a (spot and on-demand)', 'NodePool allows only one instance type and zone', 'quota 48 of 192 and terraform plan has no changes'],
      file: 'platform/terraform/main.tf',
      controls: [
        selCtrl('gpu_pool_instance_type', 'GPU pool instance type', 'g6.12xlarge', 'g5.12xlarge', [
          { value: 'g6.12xlarge', label: 'g6.12xlarge (no capacity in the zone)' },
          { value: 'g5.12xlarge', label: 'g5.12xlarge (stock available)' },
          { value: 'p5.48xlarge', label: 'p5.48xlarge (8 H100s, needs a quota you do not have)' }
        ], 'gpu_pool_instance_type', true),
        togCtrl('raise_max_size', 'Raise gpu_pool_max_size from 8 to 16 (pool is not at its limit)', false, false, 'gpu_pool_max_size.16', false),
        togCtrl('quota_request', 'File a GPU quota increase request (quota is 48 of 192)', false, false, 'quota.request', false),
        togCtrl('delete_pending', 'Delete the Pending pods so they retry', false, false, 'pods.delete_pending', false)
      ],
      recoveredMetrics: ['0', '5 of 8 max', '0 errors', '48 of 192'],
      verifyCmd: 'kubectl get nodeclaims -l karpenter.sh/nodepool=gpu-pool',
      verifyOutput: 'NAME            TYPE          ZONE           READY   AGE\ngpu-pool-7hq2d  g5.12xlarge   eu-central-1a  True    6m12s\n(node ready after a 6 min cold start; Pending pods scheduled)',
      preventionItems: makePrev(
        'c19',
        'Document the GPU pool instance types, the on-demand baseline and the cold start in docs/runbook.md',
        'Add a test that runs terraform plan on node pool changes and checks that at least two instance types are allowed',
        'Alert on GPU pods Pending for more than 5 minutes and on InsufficientInstanceCapacity in the autoscaler log',
        'Ask the cloud account manager to promise GPU capacity',
        'Blame whoever sized the node pool'
      )
    }
  };

  function tokenizeWords(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9_.\-/]+/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(function (w) { return w.length >= 2; });
  }

  function matchCommand(inc, rawInput) {
    var trimmed = String(rawInput || '').trim();
    if (!trimmed) return { kind: 'empty' };
    var low = trimmed.toLowerCase();
    if (low === 'help' || low === '?') return { kind: 'help' };
    if (low === 'clear' || low === 'cls') return { kind: 'clear' };

    var cmds = inc.commands || [];
    var best = null;
    var bestScore = 0;
    var qTokens = tokenizeWords(low);

    cmds.forEach(function (c) {
      var cLow = c.cmd.toLowerCase();
      var score = 0;
      if (cLow === low) score += 100;
      else if (cLow.indexOf(low) !== -1) score += 40 + Math.min(20, low.length);
      else if (low.indexOf(cLow) !== -1) score += 35;

      qTokens.forEach(function (tok) {
        if (cLow.indexOf(tok) !== -1) score += tok.length >= 4 ? 8 : 4;
      });

      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    });

    if (best && bestScore >= 8) {
      return { kind: 'matched', cmdObj: best };
    }
    return { kind: 'unknown', query: trimmed };
  }

  function evaluateSymptom(inc, lab, pinnedIndices, leverId, statusText) {
    var snaps = inc.metricsSnapshot || [];
    var alertIdx = [];
    snaps.forEach(function (m, i) { if (m.alert) alertIdx.push(i); });

    if (leverId === 'wipe') {
      return {
        pts: 0,
        feedback: 'Destructive panic ("wipe/reboot cluster") drops healthy traffic without isolating the failure.'
      };
    }

    var pinnedAlerts = alertIdx.filter(function (i) { return pinnedIndices.indexOf(i) !== -1; }).length;
    var missingAlerts = alertIdx.length - pinnedAlerts;
    var txt = String(statusText || '').trim().toLowerCase();
    var hasMetricOrScopeWord = /\d|ms|sec|%|pod|gpu|oom|137|xid|queue|ttft|fd|emfile|reset|throttle|budget|quota|60s|burn/.test(txt) && txt.length >= 16;

    if (missingAlerts === 0 && leverId && leverId !== 'wipe' && hasMetricOrScopeWord) {
      return {
        pts: 2,
        feedback: '2/2: Pinned all alerting telemetry, stabilized service without destruction, and logged concrete metrics/scope.'
      };
    }

    if ((pinnedAlerts >= 1 || leverId) && txt.length >= 8) {
      return {
        pts: 1,
        feedback: '1/2: Stabilized partial state, but pin every red alert tile and include exact rate/numbers in your status summary.'
      };
    }

    return {
      pts: 0,
      feedback: '0/2: Vague triage without pinned alerts or concrete scope costs critical MTTR minutes.'
    };
  }

  function evaluateDiagnosis(inc, lab, text) {
    var low = String(text || '').toLowerCase();
    var groups = (lab && lab.causeKeywordGroups) || [];
    var hits = 0;
    groups.forEach(function (synList) {
      if (synList.some(function (kw) { return low.indexOf(kw.toLowerCase()) !== -1; })) {
        hits += 1;
      }
    });
    var need = Math.max(1, Math.min(2, groups.length));
    var ok = hits >= need;
    return {
      ok: ok,
      matchedGroups: hits,
      totalGroups: groups.length,
      feedback: ok
        ? 'Diagnosis matches observed telemetry (' + hits + '/' + groups.length + ' causal signals cited).'
        : 'Partial or vague explanation (' + hits + '/' + groups.length + ' causal signals matched). Cite exact numbers, component, and kernel/config mechanism.'
    };
  }

  function isControlAtTarget(ctrl, val) {
    if (ctrl.check) return !!ctrl.check(val);
    return val === ctrl.target;
  }

  function evaluatePatch(lab, values) {
    var ctrls = lab.controls || [];
    var targets = ctrls.filter(function (c) { return c.isTarget; });
    var decoysChanged = ctrls.filter(function (c) {
      return !c.isTarget && values[c.key] !== c.initial;
    });

    var customFixed = lab.controlCheck
      ? !!lab.controlCheck(values)
      : targets.every(function (c) { return isControlAtTarget(c, values[c.key]); });

    var anyTargetChanged = targets.some(function (c) { return values[c.key] !== c.initial; });
    var diffLines = [];
    ctrls.forEach(function (c) {
      var cur = values[c.key] !== undefined ? values[c.key] : c.initial;
      if (cur !== c.initial) {
        diffLines.push({ type: 'del', text: '- ' + c.formatLine(c.initial) });
        diffLines.push({ type: 'add', text: '+ ' + c.formatLine(cur) });
      } else {
        diffLines.push({ type: 'ctx', text: '  ' + c.formatLine(cur) });
      }
    });

    if (customFixed && decoysChanged.length === 0) {
      return {
        fixed: true,
        cleanSingleFix: true,
        pts: 2,
        diffLines: diffLines,
        feedback: 'Clean single-hypothesis fix applied! All target settings corrected with zero unrelated edits.'
      };
    }

    if (customFixed && decoysChanged.length > 0) {
      return {
        fixed: true,
        cleanSingleFix: false,
        pts: 1,
        diffLines: diffLines,
        feedback: 'System recovered, but you also changed ' + decoysChanged.length + ' unrelated/decoy setting(s). Keep fixes single-hypothesis so measurement stays unambiguous.'
      };
    }

    return {
      fixed: false,
      cleanSingleFix: false,
      pts: anyTargetChanged ? 1 : 0,
      diffLines: diffLines,
      feedback: 'Fault still reproduces: the root-cause setting in ' + lab.file + ' is not yet fixed cleanly.'
    };
  }

  function evaluatePrevention(lab, pickedIds, runbookText) {
    var items = lab.preventionItems || [];
    var goodPicked = 0;
    var badPicked = 0;
    items.forEach(function (it) {
      if (pickedIds.indexOf(it.id) !== -1) {
        if (it.good) goodPicked += 1;
        else badPicked += 1;
      }
    });
    var hasRunbookNotes = String(runbookText || '').trim().length >= 15;
    if (goodPicked === 3 && badPicked === 0 && hasRunbookNotes) {
      return {
        pts: 2,
        feedback: '2/2 Blameless Prevention: runbook entry written plus automated CI test and proactive alert with zero blame.'
      };
    }
    if (badPicked > 0 && goodPicked === 0) {
      return {
        pts: 0,
        feedback: '0/2: Blaming teammates or leaving weak chat notes changes nothing in the system.'
      };
    }
    if (goodPicked >= 2 && badPicked === 0) {
      return {
        pts: 1,
        feedback: '1/2: Good start, but make sure all three pillars (runbook draft, automated test/policy, and proactive alert) are included without anti-patterns.'
      };
    }
    return {
      pts: badPicked > 0 ? 0 : 1,
      feedback: 'Postmortem needs systemic engineering guardrails (runbook, automated check, alert) and zero blame.'
    };
  }

  AIPE.PAGER_LABS = PAGER_LABS;
  AIPE.PagerLabs = {
    LEVERS: LEVERS,
    getLab: function (incId) { return PAGER_LABS[incId] || null; },
    matchCommand: matchCommand,
    evaluateSymptom: evaluateSymptom,
    evaluateDiagnosis: evaluateDiagnosis,
    evaluatePatch: evaluatePatch,
    evaluatePrevention: evaluatePrevention
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      PAGER_LABS: PAGER_LABS,
      LEVERS: LEVERS,
      getLab: AIPE.PagerLabs.getLab,
      matchCommand: matchCommand,
      evaluateSymptom: evaluateSymptom,
      evaluateDiagnosis: evaluateDiagnosis,
      evaluatePatch: evaluatePatch,
      evaluatePrevention: evaluatePrevention
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
