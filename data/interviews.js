(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  // 48 Official Interview Practice Questions across Lectures 1-10
  var INTERVIEWS = [
    // Lecture 1 (5)
    {
      id: 'int-l1-1',
      moduleId: 'm1',
      roundType: 'Concept',
      question: 'A container is OOM-killed, but the node still has plenty of free memory. Why?',
      modelAnswer: 'The kill is decided by the container\'s own cgroup limit (memory.max), not the node\'s free RAM. When the cgroup passes memory.max and the kernel cannot reclaim page cache, the OOM killer sends uncatchable SIGKILL (exit 137) with no app log. Confirm with OOMKilled + exit code 137 in kubectl describe pod / docker inspect, oom_kill in /sys/fs/cgroup/memory.events, and dmesg | grep -i oom. Then distinguish traffic-driven size vs a steady leak.',
      rubric: [
        'Named cgroup limit memory.max (not node free RAM)',
        'Named SIGKILL / exit code 137 and un-reclaimable page cache',
        'Cited concrete proof: describe pod/inspect, memory.events oom_kill, or dmesg',
        'Distinguished limit too low vs flat-traffic memory leak'
      ]
    },
    {
      id: 'int-l1-2',
      moduleId: 'm1',
      roundType: 'Concept',
      question: 'What happens between `docker stop` and the container process dying?',
      modelAnswer: 'Docker sends catchable SIGTERM (15) to PID 1, waits 10 seconds by default (Kubernetes waits 30s), then sends uncatchable SIGKILL (9). If the app handles SIGTERM it drains in-flight work and exits 0. If PID 1 is a shell that doesn\'t forward signals or a program with no handler (kernel skips default signal actions for PID 1), nothing happens until SIGKILL -> exit 137. Fixes: exec-form CMD, exec in entrypoint scripts, or --init.',
      rubric: [
        'Stated SIGTERM to PID 1 -> 10s grace wait (30s K8s) -> SIGKILL',
        'Explained PID 1 trap (kernel ignores default action; shell does not forward)',
        'Named exit code 137 when grace expires vs 0 when drained',
        'Named fixes: exec-form CMD, exec in shell script, or --init'
      ]
    },
    {
      id: 'int-l1-3',
      moduleId: 'm1',
      roundType: 'Debugging',
      question: 'A streaming API works in local tests but cuts off after exactly 60 seconds in production. Where do you look?',
      modelAnswer: 'A fixed cut time (60.0s across different word counts) points to an idle timeout on a hop only present in production (cloud load balancer, ingress/gateway, or service mesh sidecar). Bypass hops one at a time (e.g., kubectl port-forward) until the cut disappears, raise that hop\'s read timeout, send SSE : keep-alive comments every 15s, and alert on streams ending without data: [DONE].',
      rubric: [
        'Identified fixed time = network hop idle timeout (not model length)',
        'Named production hops (LB, ingress/gateway, mesh sidecar)',
        'Proposed bypassing hops one at a time to isolate',
        'Gave fix: raise hop read timeout + send SSE keep-alive + alert missing [DONE]'
      ]
    },
    {
      id: 'int-l1-4',
      moduleId: 'm1',
      roundType: 'Debugging',
      question: 'Why can a service be slow while its CPU usage graph looks low?',
      modelAnswer: 'Three usual causes: (1) CPU throttling — dashboards average over seconds while multi-threaded code burns the 100ms cgroup cpu.max quota early and pauses, driving up nr_throttled in cpu.stat; (2) waiting on network/disk I/O (uses no CPU); (3) a blocked asyncio event loop (sync HTTP, time.sleep, heavy JSON) stalling every concurrent request. Check cpu.stat first, then trace request stages.',
      rubric: [
        'Explained 100ms cgroup CPU throttling vs second-level dashboard averaging (nr_throttled)',
        'Mentioned waiting on I/O / downstream service',
        'Mentioned blocked asyncio event loop',
        'Named diagnostic: /sys/fs/cgroup/cpu.stat + stage-by-stage request trace'
      ]
    },
    {
      id: 'int-l1-5',
      moduleId: 'm1',
      roundType: 'Debugging',
      question: 'Your async proxy\'s p99 latency jumps whenever one upstream is slow. What do you check?',
      modelAnswer: 'Check three things: (1) Anything blocking the event loop (sync requests.get, time.sleep, huge synchronous JSON parsing); (2) Timeouts — missing read/pool timeouts let slow calls pile up until the connection pool is exhausted, stalling every caller; (3) Unbounded retries multiplying load on the struggling upstream. Fix with a shared async client, strict timeouts, bounded per-upstream pools, and capped pre-TTFT retries with backoff+jitter.',
      rubric: [
        'Checked for blocking calls inside async def',
        'Checked connection pool exhaustion from missing timeouts',
        'Checked unbudgeted retries amplifying upstream load',
        'Named fixes: bounded pool, timeouts, capped backoff+jitter pre-first-byte retries'
      ]
    },

    // Lecture 2 (5)
    {
      id: 'int-l2-1',
      moduleId: 'm2',
      roundType: 'Debugging',
      question: 'A pod is Pending. Walk me through how you find out why.',
      modelAnswer: 'Run `kubectl describe pod` and read Events at the bottom: the scheduler states which filter failed on how many nodes (Insufficient CPU/GPU, untolerated taint, node affinity mismatch). If there are NO scheduling events, inspect the namespace `ResourceQuota` via `kubectl describe replicaset`, because quota rejection prevents pod creation altogether. Compare pod requests against `kubectl describe node` Allocatable, not real CPU/RAM usage.',
      rubric: [
        'Start with kubectl describe pod Events (Insufficient, taint, affinity)',
        'Check ReplicaSet + ResourceQuota if pod has zero scheduling events',
        'Distinguished requests vs node Allocatable (not actual kubectl top usage)'
      ]
    },
    {
      id: 'int-l2-2',
      moduleId: 'm2',
      roundType: 'Concept',
      question: 'What is the difference between readiness and liveness probes, and how have you seen them misused?',
      modelAnswer: 'Readiness controls traffic routing (failing removes the pod from Service endpoints without restarting it). Liveness controls restarts (failing kills and restarts the container). Common AI-serving misuse: putting a short liveness probe on a model server that takes minutes to load weights, or failing liveness when busy — causing endless CrashLoopBackOff. Slow starts belong to a startupProbe; busyness belongs to readiness.',
      rubric: [
        'Readiness = Service endpoints/traffic; Liveness = container restart',
        'Named AI serving misuse (killing slow-loading model servers in loop)',
        'Assigned slow startup to startupProbe and overload/busy to readinessProbe'
      ]
    },
    {
      id: 'int-l2-3',
      moduleId: 'm2',
      roundType: 'Concept',
      question: 'Why should you not autoscale an LLM proxy on CPU?',
      modelAnswer: 'An LLM proxy is I/O-bound: it waits on clients and the model server, so CPU stays ~15% while requests queue up. The HPA formula `ceil(replicas * 15 / 70)` would actually scale DOWN during a traffic spike! Instead, autoscale on what users feel — in-flight requests per pod (`inflight_requests`) or queue depth via KEDA with a stabilization window.',
      rubric: [
        'Explained I/O-bound waiting keeps CPU low during spikes',
        'Noted HPA formula scales DOWN when metric < target',
        'Proposed KEDA on inflight_requests or queue depth + stabilization window'
      ]
    },
    {
      id: 'int-l2-4',
      moduleId: 'm2',
      roundType: 'Concept',
      question: 'How do you stop one team from taking every GPU in a cluster?',
      modelAnswer: 'Give each team a dedicated namespace with a `ResourceQuota` on `requests.nvidia.com/gpu`, strict RBAC so teams only create workloads in their own namespace, and taints on GPU nodes (`nvidia.com/gpu`) so non-GPU pods cannot land there. For fairness beyond static hard caps, layer Kueue on top so teams can borrow idle quota and preempt cleanly.',
      rubric: [
        'Namespace per team + ResourceQuota on requests.nvidia.com/gpu',
        'Least-privilege RBAC + GPU node taints',
        'Mentioned Kueue for cohort borrowing & preemption'
      ]
    },
    {
      id: 'int-l2-5',
      moduleId: 'm2',
      roundType: 'Concept',
      question: 'What does GitOps (Argo CD) give you that running `kubectl apply` in CI does not?',
      modelAnswer: 'With `kubectl apply` in CI, manual cluster edits cause silent drift until the next pipeline run. In GitOps, Git holds the desired state and an in-cluster controller (Argo CD) continuously reconciles reality toward Git — detecting and reverting drift automatically, enforcing PR reviews/reverts for every change, and making disaster recovery testable ("rebuild from Git").',
      rubric: [
        'Continuous reconciliation detects & reverts manual cluster drift',
        'Every change goes through PR + review + clean Git revert',
        'Turns disaster recovery into testable one-command rebuild from Git'
      ]
    },

    // Lecture 3 (4)
    {
      id: 'int-l3-1',
      moduleId: 'm3',
      roundType: 'Math',
      question: 'Can we serve Llama-3.1-8B on one L4 (24 GB) for 200 concurrent users?',
      modelAnswer: 'No. In BF16, 8B weights are ~15 GiB (~16 GB), leaving only ~3.7 GiB for KV cache on a 24 GB card (22.35 GiB * 0.9 = 20.1 GiB usable - 15 - 1.5). At 128 KiB/token that holds ~30,000 tokens — only ~7 users at 4,000 context tokens each (not 200). Even quantized to INT4 weights + FP8 KV cache, one L4 reaches roughly ~60 users at 4k (~30 at 8k). Serving 200 requires multiple replicas or larger GPUs, confirmed with a benchmark.',
      rubric: [
        'Computed ~15 GiB BF16 weights -> ~3.7 GiB KV room on 24 GB L4',
        'Used 128 KiB/tok -> ~30,000 tokens -> ~7 users @ 4k ctx',
        'Showed INT4 + FP8 KV gets roughly ~60 at 4k (still <200)',
        'Stated multiple replicas/bigger GPU needed + benchmark verification'
      ]
    },
    {
      id: 'int-l3-2',
      moduleId: 'm3',
      roundType: 'Concept',
      question: 'Why is decode memory-bandwidth-bound and prefill compute-bound?',
      modelAnswer: 'Prefill processes all prompt tokens at once per weight read, creating huge arithmetic intensity (math per byte) that saturates tensor-core FLOPs. Decode produces 1 token per request per step, so every step must stream all model weights from HBM for minimal math. Batching serves many requests per weight read, raising total throughput.',
      rubric: [
        'Prefill: many tokens per weight read -> compute/FLOP-bound (drives TTFT)',
        'Decode: 1 token per step -> reads full weights -> memory-bandwidth-bound (drives ITL)',
        'Explained why batching boosts total decode tokens/s'
      ]
    },
    {
      id: 'int-l3-3',
      moduleId: 'm3',
      roundType: 'Debugging',
      question: 'Users complain the first token is slow, but tokens stream fast afterward. Where do you look?',
      modelAnswer: 'Time to first token (TTFT) = queue time + prefill time, while fast streaming confirms decode isn\'t throttled. Inspect waiting request queue depth and KV cache utilization first, then prompt lengths (giant RAG contexts or system prompts), the chunked prefill budget (`--max-num-batched-tokens`, `--max-num-partial-prefills`) so long prefills don\'t block short ones, and prefix cache hit rate for shared system prompts.',
      rubric: [
        'Identified TTFT = queueing + prefill (vs fast decode)',
        'First check: queue depth & KV cache usage',
        'Checked prompt length mix & chunked prefill budget',
        'Checked prefix caching hit rate on shared prompts'
      ]
    },
    {
      id: 'int-l3-4',
      moduleId: 'm3',
      roundType: 'Math',
      question: 'What does a full fine-tune of an 8B model need in memory, and why is LoRA cheaper?',
      modelAnswer: 'A full fine-tune with Adam in mixed precision takes ~16 bytes per parameter (weights, gradients, optimizer states), which is ~128 GB for 8B BEFORE activations (requiring multi-GPU FSDP). LoRA freezes the base weights (QLoRA uses 4-bit base) and trains tiny low-rank adapter matrices, so optimizer/gradient state exists only for a tiny fraction of parameters and fits on one GPU.',
      rubric: [
        'Stated ~16 bytes/param (weights + gradients + Adam state)',
        'Calculated 8B * 16B = ~128 GB before activations',
        'Explained LoRA freezes base & only stores optimizer/gradients for small adapters'
      ]
    },

    // Lecture 4 (4)
    {
      id: 'int-l4-1',
      moduleId: 'm4',
      roundType: 'Concept',
      question: 'Walk me through how a Kubernetes pod gets a GPU and runs CUDA.',
      modelAnswer: 'The GPU Operator installs the host driver, container toolkit, and device plugin. The device plugin advertises `nvidia.com/gpu` (or DRA DeviceClass) on the node. The pod requests 1 GPU; the scheduler places it on a matching node (satisfying taints); kubelet calls the device plugin to allocate a device; the container toolkit mounts that GPU device and host driver libraries into the container; CUDA in the container talks to the host driver (which must be >= container CUDA version requirements).',
      rubric: [
        'GPU Operator installs host driver, toolkit, device plugin',
        'Plugin advertises GPU -> scheduler places pod -> kubelet allocates via plugin',
        'Container toolkit mounts device & driver libs into container',
        'Container CUDA talks to compatible host driver'
      ]
    },
    {
      id: 'int-l4-2',
      moduleId: 'm4',
      roundType: 'Design',
      question: 'Three teams want to share GPUs: prod serving, isolated small models, and dev. What do you offer?',
      modelAnswer: 'Production serving gets whole GPUs. Small models from separate teams get MIG hardware partitions on data-center GPUs (A100/H100+) because memory and faults stay isolated (noting L4/A10/consumer cards lack MIG). Development gets time-sliced GPUs with the explicit warning that one pod\'s OOM breaks another. Layer per-namespace GPU ResourceQuotas on all three.',
      rubric: [
        'Prod serving = whole GPUs',
        'Isolated small models = MIG on A100/H100+ (hardware memory/fault isolation)',
        'Dev = time-slicing with explicit no-isolation warning',
        'Per-namespace GPU ResourceQuotas across all three'
      ]
    },
    {
      id: 'int-l4-3',
      moduleId: 'm4',
      roundType: 'Debugging',
      question: 'DCGM GPU utilization shows 100%. Is the GPU actually fully used?',
      modelAnswer: 'Not necessarily! DCGM GPU utilization merely reports the fraction of time ANY kernel was running on the GPU, even if only 1 SM is lightly busy. Inspect SM activity and tensor core activity for real compute saturation, clocks and thermal/power throttle reasons, and actual tokens/s compared against the Module 3 memory-bandwidth ceiling.',
      rubric: [
        'Explained GPU utilization = % time ANY kernel runs (can still be mostly idle)',
        'Named SM activity and tensor core activity',
        'Checked clocks / throttle reasons and tokens/s vs Module 3 ceiling'
      ]
    },
    {
      id: 'int-l4-4',
      moduleId: 'm4',
      roundType: 'Debugging',
      question: 'A multi-GPU training job hangs with no error. What do you do?',
      modelAnswer: 'Suspect an NCCL collective waiting on a dead or unreachable peer rank. Verify every worker pod/rank is alive, rerun or configure `NCCL_DEBUG=INFO` to inspect which transport (NVLink P2P/NVLS vs PCIe/Socket) and which rank it waits on, check NetworkPolicy between ranks, and check `dmesg` / DCGM for GPU XID errors on participating nodes.',
      rubric: [
        'Suspected NCCL collective waiting on lost/blocked peer',
        'Checked rank liveness and ran with NCCL_DEBUG=INFO',
        'Checked transport & waiting rank + NetworkPolicy',
        'Checked node DCGM / dmesg for XID hardware errors'
      ]
    },

    // Lecture 5 (4)
    {
      id: 'int-l5-1',
      moduleId: 'm5',
      roundType: 'Design',
      question: 'Design an LLM serving platform for 10 teams (Module 5 35-min walkthrough).',
      modelAnswer: 'Cover: (1) Requirements (10 teams, models, TTFT <1s, ITL <60ms, cost/isolation); (2) Sizing with Little\'s law & Module 3 KV/VRAM math (+25% headroom +1 spare); (3) Request path (AI gateway -> InferencePool KV-aware/llm-d routing -> vLLM w/ PagedAttention, prefix caching, chunked prefill, cached weights ModelCar); (4) Scaling on queue depth / KV cache with warm minimum; (5) Failures & graceful drain (preStop + PDB + fallback); (6) Multi-tenancy & per-1M token cost.',
      rubric: [
        'Requirements & stated p95/p99 TTFT and ITL SLOs',
        'Concrete sizing math (weights, KV capacity, replicas, headroom + spare)',
        'KV-aware routing (InferencePool/llm-d) + vLLM optimizations (PagedAttention, prefix caching, chunked prefill)',
        'Queue-depth autoscaling + pre-cached weights + zero-error drain',
        'Tenancy, failure fallbacks, and cost per 1M tokens'
      ]
    },
    {
      id: 'int-l5-2',
      moduleId: 'm5',
      roundType: 'Debugging',
      question: 'TTFT is bad, but once generation starts tokens stream fast. What is wrong?',
      modelAnswer: 'TTFT = queueing + prefill; fast ITL shows decode memory bandwidth is healthy. Inspect `vllm:num_requests_waiting` and KV cache usage first, then check prompt length shifts (long RAG contexts), whether the chunked prefill budget lets one huge prompt block everyone (`--max-num-partial-prefills`), and prefix cache hit rate (e.g., changing timestamp invalidating shared prompt cache).',
      rubric: [
        'Separated TTFT (queue + prefill) from fast decode (ITL)',
        'Checked waiting queue depth & KV usage first',
        'Checked prompt lengths, chunked prefill budget, and prefix cache hit rate'
      ]
    },
    {
      id: 'int-l5-3',
      moduleId: 'm5',
      roundType: 'Concept',
      question: 'Why should you NOT route LLM traffic round-robin across replicas?',
      modelAnswer: 'LLM requests vary enormously in prompt length and compute cost, and different replicas hold different warm KV prefix caches in memory. Round-robin can overload a replica stuck on huge prompts while leaving another idle, and scatters shared prefixes across all replicas, destroying cache hit rates. Route using queue depth and prefix-cache affinity (`InferencePool` / `llm-d`).',
      rubric: [
        'Requests differ wildly in compute/KV cost',
        'Replicas hold distinct warm prefix KV caches',
        'Proposed queue-aware and prefix-cache-aware routing (InferencePool/llm-d)'
      ]
    },
    {
      id: 'int-l5-4',
      moduleId: 'm5',
      roundType: 'Concept',
      question: 'How do you benchmark an LLM serving stack honestly?',
      modelAnswer: 'Use fixed, realistic input and output length distributions (not one trivial prompt); always pair throughput (tok/s, RPS) with p50/p95/p99 TTFT and ITL at a stated concurrency; exclude warm-up runs; test identical workloads across every compared engine/setting; and commit rerunnable scripts (`vllm bench serve` / `GuideLLM` / `inference-perf`).',
      rubric: [
        'Fixed realistic input/output length distributions',
        'Throughput reported alongside latency percentiles at stated concurrency',
        'Warm-up excluded & identical workload for comparisons',
        'Rerunnable scripts checked into Git'
      ]
    },

    // Lecture 6 (4)
    {
      id: 'int-l6-1',
      moduleId: 'm6',
      roundType: 'Design',
      question: 'How do you share GPUs fairly between multiple ML training teams?',
      modelAnswer: 'Use Kueue: define per-team `ClusterQueue` nominal quotas inside a shared `Cohort` so teams borrow idle GPUs, enforce preemption when an owning team submits jobs, require all-or-nothing gang admission for distributed jobs so partial pods don\'t deadlock, and apply priorities. Because preemption is built in, every job must checkpoint reliably.',
      rubric: [
        'Per-team Kueue ClusterQueues inside a shared Cohort',
        'Idle borrowing + preemption when owning team needs quota',
        'All-or-nothing gang admission + job priorities',
        'Mandatory checkpointing so preempted jobs resume cleanly'
      ]
    },
    {
      id: 'int-l6-2',
      moduleId: 'm6',
      roundType: 'Concept',
      question: 'When do you use FSDP instead of plain Data Parallelism (DP)?',
      modelAnswer: 'Use FSDP when the model weights plus gradients and optimizer state (~16 bytes/param in mixed-precision Adam) cannot fit inside a single GPU\'s VRAM. Plain DP duplicates the full state on every GPU; FSDP shards parameters, gradients, and optimizer states across GPUs and all-gathers each layer only when needed, trading extra collective communication for much lower memory per GPU.',
      rubric: [
        'Condition: weights + gradients + optimizer state exceed single-GPU VRAM',
        'FSDP shards model, gradients, and optimizer state across GPUs',
        'All-gathers layer weights on demand, trading bandwidth for VRAM savings'
      ]
    },
    {
      id: 'int-l6-3',
      moduleId: 'm6',
      roundType: 'Concept',
      question: 'Why is LoRA / QLoRA so popular on enterprise AI platforms?',
      modelAnswer: 'First, freezing the base weights (4-bit for QLoRA) slashes training memory by orders of magnitude so 8B fine-tunes run on a single GPU instead of needing multi-GPU FSDP. Second, the resulting adapter weights are tiny, so one base-model vLLM deployment can serve dozens of teams\' adapters dynamically by name without duplicating the whole model per team.',
      rubric: [
        'Slashes training memory (gradients/Adam only on small adapter matrices -> fits 1 GPU)',
        'Adapters are tiny',
        'Multi-LoRA serving lets one base vLLM instance serve many teams\' adapters'
      ]
    },
    {
      id: 'int-l6-4',
      moduleId: 'm6',
      roundType: 'Debugging',
      question: 'A training job keeps losing hours of progress to preemptible node failures. What do you change?',
      modelAnswer: 'Measure checkpoint write duration and node failure rate, set optimal checkpoint interval via Young\'s formula, implement the atomic-write pattern (temp file then rename so kills never corrupt checkpoints), catch SIGTERM to flush a final checkpoint before grace expires, and move checkpoints to faster object storage if serialization/upload is the bottleneck.',
      rubric: [
        'Measure checkpoint time & failure rate + Young\'s formula interval',
        'Use atomic-write pattern (no corrupt partial checkpoints)',
        'Save checkpoint cleanly on SIGTERM',
        'Speed up checkpoint storage / object store path if write-bound'
      ]
    },

    // Lecture 7 (11)
    {
      id: 'int-l7-1',
      moduleId: 'm7',
      roundType: 'Concept',
      question: 'Why put an AI gateway in front of all self-hosted and cloud models?',
      modelAnswer: 'It creates one OpenAI-compatible front door for per-team virtual keys, token-based budgets, logical model routing, automatic fallbacks on 429/5xx, centralized guardrails, OTel/Langfuse tracing, and cost metering — so every app team gets safety and visibility by default and you can swap backends without changing app code.',
      rubric: [
        'Single endpoint for keys, token budgets, routing, fallbacks',
        'Centralized guardrails, OTel/Langfuse tracing, and cost audit',
        'Decouples application code from provider/model swaps'
      ]
    },
    {
      id: 'int-l7-2',
      moduleId: 'm7',
      roundType: 'Concept',
      question: 'How do you know objectively whether a prompt change made answers worse?',
      modelAnswer: 'Run an automated eval suite (rules, reference, calibrated LLM judge) comparing old vs new versions paired case-by-case in CI, sized for the drop you care about (~690 unpaired cases per version for a 5-pt drop; pairing cuts that when few cases flip between versions, ~200 for a fast PR gate, since 200 cases at 90% have ±4.2% 95% CI noise!), and follow up with a 5% traffic canary monitoring production quality metrics.',
      rubric: [
        'Automated eval suite run in CI on every prompt/model change',
        'Paired case-by-case comparison sized to catch target drop (~690 unpaired for 5 pts; paired n depends on the discordant rate)',
        'Report confidence intervals, not bare point percentages',
        '5% canary rollout with production quality tracking'
      ]
    },
    {
      id: 'int-l7-3',
      moduleId: 'm7',
      roundType: 'Design',
      question: 'Where do guardrails go, and how do you control their latency cost?',
      modelAnswer: 'Place guardrails at the gateway so no team can bypass them. Budget every check against remaining TTFT headroom (e.g., 1s SLO - 600ms model = 400ms budget): run cheap regexes (~ms) and small classifiers (~tens of ms) inline, sample expensive LLM-as-judge checks asynchronously off the hot path, and inspect streamed outputs in chunks (or async) so TTFT isn\'t ruined by full-response buffering.',
      rubric: [
        'Placed centrally at the gateway (unbypassable)',
        'Cheap regex/small classifier inline vs expensive LLM-judge async sampled',
        'Output checks streaming-safe (chunked lookahead or async — never full buffer)',
        'Measured p95 latency cost per guardrail against latency budget'
      ]
    },
    {
      id: 'int-l7-4',
      moduleId: 'm7',
      roundType: 'Debugging',
      question: 'An agent team\'s LLM costs explode overnight while request count stays flat. What do you check and fix?',
      modelAnswer: 'Inspect traces for tokens per request and model calls per user request: a flat request count with rising cost signals runaway agent/MCP loops retrying broken tools with a growing full conversation history (e.g., 40 calls/question). Add step limits, per-run/session token budgets at the gateway, and alerts on tokens per request.',
      rubric: [
        'Look at tokens/request & calls per user session in traces',
        'Identify runaway retry loops with growing context',
        'Fix: step limits, per-run/session budgets, and tokens/request alerts'
      ]
    },
    {
      id: 'int-l7-5',
      moduleId: 'm7',
      roundType: 'Design',
      question: 'Design an OpenAI-compatible gateway in front of self-hosted vLLM, AWS Bedrock and Microsoft Foundry for 30 teams. How do routing, fallback and limits work?',
      modelAnswer: 'Apps call one alias (chat-small) on /v1/chat/completions. The gateway maps it to an ordered list: self-hosted vLLM first, then a managed deployment in an EU region. It retries 429/5xx/timeout with backoff + jitter, cools a failing deployment down, and falls back only before the first byte has streamed. Every tenant gets its own virtual key with a TPM/RPM limit (sum <= 0.8 x provider quota) and a monthly budget, and usage is metered asynchronously.',
      rubric: [
        'One alias on the OpenAI-compatible API mapped to an ordered deployment list',
        'Retry with backoff + jitter, cooldown, fallback only before the first byte',
        'Per-tenant virtual keys with TPM limits below the provider quota and budgets',
        'EU residency considered when choosing managed regions'
      ]
    },
    {
      id: 'int-l7-6',
      moduleId: 'm7',
      roundType: 'Debugging',
      question: 'After enabling a semantic cache, one tenant sees another tenant\'s data. What happened and what do you do?',
      modelAnswer: 'The cache key held only the prompt embedding, so similar prompts from different tenants matched each other\'s cached answers. Turn the cache off, flush the shared namespace, key it by tenant + model + prompt (one virtual key per tenant; LiteLLM semantic_cache_scope: end_user when a key serves many customers), and prove zero cross-tenant hits with a CI test. Treat it as a data incident: involve the DPO for the GDPR Art. 33 72-hour assessment.',
      rubric: [
        'Named the missing tenant/model in the semantic cache key',
        'Contained first (cache off, flush) before fixing',
        'Fix: tenant + model scoped key, verified by a cross-tenant test',
        'Treated as a data incident (DPO, GDPR 72h assessment)'
      ]
    },
    {
      id: 'int-l7-7',
      moduleId: 'm7',
      roundType: 'Concept',
      question: 'When do you self-host a model and when do you use a managed API such as AWS Bedrock or Gemini Enterprise Agent Platform?',
      modelAnswer: 'Compare data residency (EU regions, what leaves your account), cost (per-token price vs GPU-hours: self-hosting wins only at steady high utilisation), capacity (on-demand quotas throttle, provisioned throughput reserves capacity for a fixed price; watch TPM limits), model choice (open weights you can fine-tune vs closed frontier models) and operational burden (who carries the pager). Most platforms run both behind one gateway with fallback between them.',
      rubric: [
        'Data residency and what data leaves the account',
        'Cost break-even: per-token price vs GPU-hours at real utilisation',
        'Quotas: on-demand TPM vs provisioned throughput',
        'Model choice and on-call burden; both behind one gateway with fallback'
      ]
    },
    {
      id: 'int-l7-8',
      moduleId: 'm7',
      roundType: 'Design',
      question: 'Your support agent reads web pages and customer emails and can send email. How do you defend it against prompt injection?',
      modelAnswer: 'Assume it will be tried and layer the controls. Direct injection comes from the user; indirect prompt injection hides in tool output, fetched pages, emails and RAG chunks, so I treat all of that text as untrusted. Detect: run Prompt Guard 2 on every tool output and RAG chunk before the model sees it and Llama Guard 4 (or NeMo Guardrails rails) on replies. Limit: a per-agent tool allow-list with least privilege, so the support agent has read-only CRM tools and one send_email tool scoped to the current customer. Confirm: human approval before send, pay, delete or any outbound URL. Then measure: a red-team suite of poisoned pages in CI and an alert on email to new external domains.',
      rubric: [
        'Separates direct from indirect prompt injection (tool output, RAG, web, email)',
        'Classifiers on untrusted text, not only on the user prompt',
        'Tool allow-list and least privilege',
        'Human approval for risky actions',
        'Red-team test suite and alerting'
      ]
    },
    {
      id: 'int-l7-9',
      moduleId: 'm7',
      roundType: 'Concept',
      question: 'How should agents authenticate to remote MCP servers, and what goes wrong with one shared admin token?',
      modelAnswer: 'Remote MCP servers are OAuth 2.1 resource servers. The client asks for a token for that specific server using the RFC 8707 resource parameter, and the server checks the token audience is itself. It must never pass that token through to downstream APIs; it gets its own token for the user (token exchange), so the downstream API enforces that user\'s rights. Tokens are short-lived and per user, and a tool allow-list per agent limits what can be called at all. With one shared admin token every agent acts as admin, the downstream audit log shows one identity, and one leak or one injected agent exposes everything.',
      rubric: [
        'MCP server as OAuth 2.1 resource server with audience-bound tokens',
        'No token passthrough; separate token for downstream APIs',
        'Short-lived per-user credentials and a tool allow-list',
        'Explains the shared-token blast radius and lost audit trail'
      ]
    },
    {
      id: 'int-l7-10',
      moduleId: 'm7',
      roundType: 'Design',
      question: 'Design the CI eval gate for prompt and model changes on a shared LLM platform. How do you know the gate itself can be trusted?',
      modelAnswer: 'The eval set is pinned by content hash, versioned with the code, with a frozen holdout that is never used for prompt tuning and a contamination check against few-shot examples and fine-tuning data. Candidate and baseline run on the same cases, so the gate decides on the paired difference and its 95% CI (McNemar or paired bootstrap), not on two point scores; ~690 paired cases catch a 3-pt drop when few cases flip. Scoring mixes exact rules, reference checks and an LLM judge, and the judge is only trusted after ~100-200 human labels give Cohen kappa >= 0.6, re-calibrated whenever the judge model, prompt or rubric changes. Agents add task success, tool-call correctness and pass^k. After the gate, a 5% canary and online signals (thumbs-down, drift, cost per successful task) catch what offline evals miss.',
      rubric: [
        'Dataset pinned by hash with frozen holdout and contamination check',
        'Paired comparison gated on the CI of the difference',
        'Judge calibrated against human labels (kappa >= 0.6) and re-calibrated on change',
        'Canary plus online signals after the gate'
      ]
    },
    {
      id: 'int-l7-11',
      moduleId: 'm7',
      roundType: 'Debugging',
      question: 'An agent request takes 40 s. Walk through tracing it end to end and finding the slow step.',
      modelAnswer: 'First check the trace is whole: the W3C traceparent must pass app -> gateway -> vLLM and to every MCP tool, so all spans share one trace-id; a gateway that starts a new trace splits it and blames the wrong hop. Then read the tree: an invoke_agent span, one chat {model} span per model call with gen_ai.request.model / gen_ai.response.model, gen_ai.usage.input_tokens / output_tokens and TTFT, and one execute_tool {tool} span per tool call with duration and status. Look for the long pole: one slow tool (needs a per-tool timeout), many repeated steps (loop, step cap), or long chat spans (queue time on vLLM). Prompt text is opt-in, so redacted spans still show where time and tokens went. Tie it to money with cost per successful task.',
      rubric: [
        'Confirms one trace-id end to end via traceparent before reading it',
        'Names GenAI span types and attributes (invoke_agent, chat, execute_tool, gen_ai.*)',
        'Finds the long pole: slow tool, loop, or model queue',
        'Keeps prompt content opt-in and links latency to cost'
      ]
    },

    {
      id: 'int-l7-12',
      moduleId: 'm7',
      roundType: 'System Design',
      question: 'Design the retrieval tier of a RAG assistant for 30 tenants that must stay fresh, accurate and isolated.',
      modelAnswer: 'Chunk documents (about 512 tokens with 10-15% overlap, respecting headings) and embed them with a pinned model version. Store vectors in pgvector (HNSW) or Qdrant, with tenant and ACL fields next to each chunk. Retrieve with hybrid search: BM25 for exact terms plus vector search, fused with RRF, then a cross-encoder reranks the top 50-100 candidates to a few chunks. Keep it fresh with CDC (for example Debezium) from the source systems, and alert on freshness lag. Apply the tenant/ACL pre-filter inside the search, never after top-k, and test it with a cross-tenant canary query. Measure recall@k on a labelled query set in CI and in production next to citation accuracy and no-answer rate.',
      rubric: [
        'Hybrid retrieval (BM25 + vector with RRF) followed by cross-encoder reranking',
        'Freshness through CDC with a lag alert, not an unmonitored nightly batch',
        'Tenant/ACL pre-filter inside the index plus a leak test',
        'Measures recall@k on a labelled query set'
      ]
    },
    {
      id: 'int-l7-13',
      moduleId: 'm7',
      roundType: 'Debugging',
      question: 'After an embedding model upgrade, recall drops and users get "I could not find that", but nothing logs an error. How do you debug and fix it?',
      modelAnswer: 'Suspect mixed vector spaces first: compare the model recorded on the index with the model embedding queries now; equal dimensions hide the mismatch and nothing errors. Confirm with recall@k on the labelled query set, mitigate by pointing queries back at the version the index was built with. Fix by pinning the model version, then re-embed every document into a new index beside the old one, check recall@k meets the gate, and switch the alias; keep the old index for rollback. Add a CI gate on recall@k for any embedding change and an alert when recall or the no-answer rate moves.',
      rubric: [
        'Identifies query/index embedding model mismatch with equal dimensions as the silent cause',
        'Mitigates by returning to the matching model version',
        'Builds a new index alongside (re-embed all), gates on recall@k, switches an alias',
        'Adds a pinned version, a CI recall gate and an alert'
      ]
    },

    // Lecture 8 (4)
    {
      id: 'int-l8-1',
      moduleId: 'm8',
      roundType: 'Concept',
      question: 'How do you pick an SLO and alerting strategy for an LLM service?',
      modelAnswer: 'Measure SLIs users actually feel: availability (non-5xx), TTFT p95, and ITL p95. Set 30-day SLO targets grounded in measured baselines and product needs (creating a concrete error budget, e.g., 99.9% = 43.2 min), then alert using Google SRE / Sloth multi-window burn rates: page at 14.4x over 1h (2% burned) and 6x over 6h (5% burned), and ticket at 3x over 24h or 1x over 3d (10% burned) so you sleep through short blips.',
      rubric: [
        'User-felt SLIs: availability, TTFT p95, ITL p95',
        '30-day SLO window defining spendable error budget',
        'Multi-window burn-rate alerts (14.4x/1h & 6x/6h page; 3x/24h or 1x/3d ticket)'
      ]
    },
    {
      id: 'int-l8-2',
      moduleId: 'm8',
      roundType: 'Debugging',
      question: 'Cost per million tokens doubled while traffic grew only 10%. How do you find out why?',
      modelAnswer: 'Decompose cost/1M into GPU-hours, tokens served, and utilization (`GPU_hours * price / tokens`). Check which changed and when across replica counts, model size, prompt length, or traffic mix. Most often GPU utilization collapsed (e.g., raising minReplicas from 2 to 8 left idle GPUs burning overnight). Fix with scheduled scaling and cold-start caching.',
      rubric: [
        'Split cost/1M into GPU-hours, tokens served, and utilization',
        'Investigated replica counts, model choice, context length, traffic mix',
        'Identified utilization drop (idle minReplicas) -> scheduled scaling + fast cold starts'
      ]
    },
    {
      id: 'int-l8-3',
      moduleId: 'm8',
      roundType: 'Design',
      question: 'How do you isolate tenants on a shared LLM platform?',
      modelAnswer: 'Isolate layer by layer: Kubernetes namespaces, least-privilege RBAC, default-deny NetworkPolicies, and ResourceQuotas/Kueue queues; dedicated node pools or MIG slices where hard GPU memory/fault isolation is needed; per-team gateway virtual keys, allow-lists, and token budgets; per-tenant prefix caches if timing side-channels matter; and scoped audit logs.',
      rubric: [
        'K8s tenancy: namespaces, RBAC, NetworkPolicy, quotas/Kueue',
        'GPU isolation: MIG or dedicated pools',
        'Gateway layer: virtual keys, allow-lists, budgets, audit logs',
        'Per-tenant prefix caches if timing leaks matter'
      ]
    },
    {
      id: 'int-l8-4',
      moduleId: 'm8',
      roundType: 'Concept',
      question: 'How do you prove to an auditor which model answered a specific request six months ago?',
      modelAnswer: 'Assign a unique Request ID at the gateway and log it into the trace/usage audit record alongside team, model name, exact model version digest, prompt template version, and guardrail check results — backed by signed, digest-pinned container images (cosign/Kyverno), verified safetensors weights with checksums, and policy-compliant retention.',
      rubric: [
        'Gateway Request ID stored in audit/usage log',
        'Includes model version digest, prompt template version, guardrail result',
        'Backed by signed digest-pinned images/weights and compliant retention'
      ]
    },

    // Lecture 9 & 10 (5)
    {
      id: 'int-l9-1',
      moduleId: 'm9',
      roundType: 'Behavioral',
      question: 'Tell me about the hardest bug you have fixed (2-minute structured story with numbers).',
      modelAnswer: 'Follow the exact 6-part Lecture 9/10 structure with at least ONE number in each part: (1) Symptom with numbers (rate, metric, start time); (2) Why it was hard (misleading red herring); (3) Hypotheses you ruled out and the cheap check for each; (4) Exact proof that isolated the first bad hop; (5) Single fix and measured post-fix confirmation; (6) Prevention shipped (runbook + CI test + alert).',
      rubric: [
        'Stated symptom with numbers (metric, delta, time, scope)',
        'Explained why it was misleading / hard',
        'Showed hypotheses ruled out via cheap targeted checks',
        'Named proof, single fix + confirmed measurement, and systemic prevention'
      ]
    },
    {
      id: 'int-l9-2',
      moduleId: 'm9',
      roundType: 'Debugging',
      question: 'Live Round: "Our LLM endpoint is slow. Go."',
      modelAnswer: 'NEVER guess immediately! Clarify: slow HOW (TTFT, ITL, or total latency), since WHEN, for WHICH teams/models, and WHAT changed in GitOps recently. Follow the request path (Client -> Gateway -> Router -> Model Server -> GPU) to isolate the first bad hop. For TTFT, check waiting queue depth, KV cache %, prompt mix, and chunked prefill; for ITL, check GPU SM/throttle metrics and concurrency.',
      rubric: [
        'Refused to guess before clarifying TTFT vs ITL vs total, start time, scope',
        'Asked what changed (GitOps history first)',
        'Walked request path hop-by-hop to isolate first bad hop',
        'Named exact first metric for TTFT (queue depth/KV) vs ITL (GPU throttling/bandwidth)'
      ]
    },
    {
      id: 'int-l9-3',
      moduleId: 'm9',
      roundType: 'Concept',
      question: 'How do you write a good postmortem?',
      modelAnswer: 'Make it strictly blameless: ask what in the SYSTEM allowed the failure, never who to blame. Include a precise timeline, user/SLO impact in numbers, root cause and contributing factors, what went well during response, and concrete prevention action items with explicit owners and due dates.',
      rubric: [
        'Blameless (system gaps, never blaming individuals)',
        'Timeline + quantified impact in numbers',
        'Root cause + contributing factors + what went well',
        'Concrete prevention action items with owners and dates'
      ]
    },
    {
      id: 'int-l10-1',
      moduleId: 'm10',
      roundType: 'Design',
      question: 'Whiteboard Design: Serve a 70B model to 500 concurrent users with p99 TTFT under 1 second (45 min).',
      modelAnswer: 'Clarify (2k avg ctx, chat, cloud H100s) -> Estimate (70B FP8 = 65.8 GiB -> 2x 80 GB H100 TP=2 -> 134.1 GiB usable - 65.8 - 4 = 64.4 GiB KV; BF16 KV 320 KiB/tok -> 210k tok -> plan 100 users/replica -> ceil(500 / 100 * 1.25) + 1 = 8 replicas / 16 H100s) -> Draw (AI Gateway -> Inference Gateway KV-aware llm-d -> vLLM prefix cache + chunked prefill + cached weights + queue-depth autoscaling warm min 5) -> Risks (long prompts -> chunked/P-D disagg; FP8 drop -> CI evals; dead node -> spare).',
      rubric: [
        'Walked all 5 design steps (Clarify, Estimate, Draw, Failure/Scale, Trade-offs)',
        'Calculated 70B FP8 = 65.8 GiB on 2x H100 (TP=2, 134.1 GiB usable) leaving ~64.4 GiB KV',
        'Used 320 KiB/tok -> ~210k tok -> 100 users/replica -> 8 replicas (16 H100s)',
        'Drew AI gateway -> KV-aware llm-d router -> vLLM + warm min 5 + queue autoscaling',
        'Named 3 risks & mitigations (long prompt TTFT, FP8 eval drop, dead node)'
      ]
    },
    {
      id: 'int-l10-2',
      moduleId: 'm10',
      roundType: 'Behavioral',
      question: 'Pick a component from your capstone (e.g. vLLM vs SGLang, Kueue vs plain Jobs, LiteLLM vs Agent Router) and defend why you chose it.',
      modelAnswer: 'State the workload constraint first, compare alternatives concretely on operational trade-offs (e.g., LiteLLM is Python & fast to prototype keys/fallbacks vs Agent Router being Kubernetes-native Envoy Gateway with MCP support; Kueue gives cohort borrowing/preemption + gang admission vs plain Jobs deadlocking partial GPUs), and cite an honest known limit from your README.',
      rubric: [
        'Grounded choice in concrete workload & team requirements',
        'Compared operational strengths & weaknesses against the alternative',
        'Included an honest "known limit" of the chosen design'
      ]
    }
  ];

  // 52 Rapid-Fire Lightning Triage Cards across Modules 0-10
  var LIGHTNING_CARDS = [
    { id: 'lt-01', moduleId: 'm0', q: 'Minimum RAM to allocate to Docker Desktop locally?', options: ['8 GB', '2 GB', '64 GB', '512 MB'], answer: 0 },
    { id: 'lt-02', moduleId: 'm0', q: 'Why rent full cloud VMs instead of container-only GPU offers?', options: ['Docker only runs on VMs', 'GPU Operator installs host drivers', 'Containers lack SSH', 'VMs cost 0 EUR'], answer: 1 },
    { id: 'lt-03', moduleId: 'm0', q: 'Where does local kind config live in the capstone repo?', options: ['bench/nodes.yaml', 'runbooks/local.sh', 'platform/local/kind.yaml', 'apps/kind.json'], answer: 2 },
    { id: 'lt-04', moduleId: 'm0', q: 'Recommended cloud billing alert threshold before renting GPUs?', options: ['500 EUR', '5 EUR', '5,000 EUR', '50 EUR'], answer: 3 },
    { id: 'lt-05', moduleId: 'm1', q: 'Container exits with code 137. Which signal killed it?', options: ['SIGKILL (9)', 'SIGTERM (15)', 'SIGINT (2)', 'SIGHUP (1)'], answer: 0 },
    { id: 'lt-06', moduleId: 'm1', q: 'Default `docker stop` wait before sending SIGKILL?', options: ['1 second', '10 seconds', '30 seconds', '60 seconds'], answer: 1 },
    { id: 'lt-07', moduleId: 'm1', q: 'Two things that actually define a Linux container?', options: ['Python + FastAPI', 'YAML + Helm', 'Namespaces + cgroups v2', 'Hypervisor + BIOS'], answer: 2 },
    { id: 'lt-08', moduleId: 'm1', q: 'File to check container cgroup OOM kills?', options: ['/etc/hosts', '/proc/cpuinfo', '/var/log/nginx', '/sys/fs/cgroup/memory.events'], answer: 3 },
    { id: 'lt-09', moduleId: 'm1', q: 'File showing container CPU throttling count (`nr_throttled`)?', options: ['/sys/fs/cgroup/cpu.stat', '/sys/fs/cgroup/memory.max', '/proc/meminfo', '/etc/resolv.conf'], answer: 0 },
    { id: 'lt-10', moduleId: 'm1', q: '500 streaming requests * 2 sockets hits what default soft limit?', options: ['100 PIDs', '1,024 open file descriptors (EMFILE)', '64 CPU cores', '8 GB RAM'], answer: 1 },
    { id: 'lt-11', moduleId: 'm1', q: 'How often should your proxy emit SSE `: keep-alive` comments?', options: ['Once per day', 'Every 1 millisecond', 'Every 15 seconds', 'Every 5 minutes'], answer: 2 },
    { id: 'lt-12', moduleId: 'm1', q: 'Fix for `/bin/sh` PID 1 swallowing SIGTERM in `entrypoint.sh`?', options: ['Add `sleep 100`', 'Run as UID 0', 'Remove signal handler', 'Use `exec` on last line'], answer: 3 },
    { id: 'lt-13', moduleId: 'm2', q: 'K8s object replacing retired Ingress NGINX for HTTP routing?', options: ['Gateway API (Gateway + HTTPRoute)', 'NodePort v1', 'DaemonSet', 'ConfigMap'], answer: 0 },
    { id: 'lt-14', moduleId: 'm2', q: 'Pod Pending "Insufficient cpu" while `kubectl top node` says 20% busy. Why?', options: ['Image too large', 'Scheduler counts requests, not actual use', 'Metrics server crashed', 'Liveness probe failed'], answer: 1 },
    { id: 'lt-15', moduleId: 'm2', q: 'Pod status when an `envFrom` Secret does not exist?', options: ['OOMKilled', 'Completed', 'CreateContainerConfigError', 'ImagePullBackOff'], answer: 2 },
    { id: 'lt-16', moduleId: 'm2', q: 'Why does `team-a` curl reach `team-b` on a Flannel-only cluster despite NetworkPolicy?', options: ['RBAC overrides network', 'CoreDNS disables policies', 'LimitRange allows all', 'Flannel does not enforce NetworkPolicy (need Calico/Cilium)'], answer: 3 },
    { id: 'lt-17', moduleId: 'm2', q: 'Which probe handles a 3-minute model weight load without restarting the pod?', options: ['startupProbe', 'livenessProbe', 'readinessProbe', 'preStop hook'], answer: 0 },
    { id: 'lt-18', moduleId: 'm2', q: 'Why add `preStop: sleep 15` before uvicorn drains?', options: ['Bypasses PDB', 'Closes race while Service endpoints update', 'Saves weights to S3', 'Downloads CUDA drivers'], answer: 1 },
    { id: 'lt-19', moduleId: 'm2', q: 'Correct autoscaling signal for an LLM proxy?', options: ['Disk space', 'Node uptime', 'KEDA on inflight_requests', 'CPU utilization'], answer: 2 },
    { id: 'lt-20', moduleId: 'm3', q: '70B model weights size in FP8 (1 byte/param)?', options: ['140 GB', '35 GB', '280 GB', '70 GB'], answer: 3 },
    { id: 'lt-21', moduleId: 'm3', q: '8B BF16 KV cache size per token (32L, 8 KV heads, dim 128)?', options: ['128 KiB', '320 KiB', '32 KiB', '1 MiB'], answer: 0 },
    { id: 'lt-22', moduleId: 'm3', q: '70B BF16 KV cache size per token (80L, 8 KV heads, dim 128)?', options: ['64 KiB', '320 KiB', '128 KiB', '640 KiB'], answer: 1 },
    { id: 'lt-23', moduleId: 'm3', q: 'Which inference phase drives TTFT and is compute-bound?', options: ['Checkpointing', 'Garbage collection', 'Prefill', 'Decode'], answer: 2 },
    { id: 'lt-24', moduleId: 'm3', q: 'Which inference phase drives ITL and is memory-bandwidth-bound?', options: ['Prefill', 'Tokenization', 'DNS lookup', 'Decode'], answer: 3 },
    { id: 'lt-25', moduleId: 'm3', q: 'Bytes per parameter for a full mixed-precision Adam fine-tune?', options: ['~16 bytes/param', '2 bytes/param', '0.5 bytes/param', '64 bytes/param'], answer: 0 },
    { id: 'lt-26', moduleId: 'm4', q: 'Kubernetes API (GA 2025) using ResourceClaim & DeviceClass for GPUs?', options: ['Ingress', 'Dynamic Resource Allocation (DRA)', 'ResourceQuota v1', 'HPA v2'], answer: 1 },
    { id: 'lt-27', moduleId: 'm4', q: 'Does GPU time-slicing provide memory isolation between two pods?', options: ['Yes on L4 cards only', 'Only for Python', 'No — one pod OOM breaks the neighbor', 'Yes — full hardware memory partition'], answer: 2 },
    { id: 'lt-28', moduleId: 'm4', q: 'Which GPU cards support hardware MIG partitions?', options: ['L4 and consumer RTX only', 'Every laptop GPU', 'CPU nodes', 'Data-center A100, H100 and newer (NOT L4/A10)'], answer: 3 },
    { id: 'lt-29', moduleId: 'm4', q: 'Env var to debug hanging multi-GPU NCCL training jobs?', options: ['NCCL_DEBUG=INFO', 'KUBECONFIG=DEBUG', 'CUDA_VISIBLE_NONE=1', 'PYTHON_GIL=0'], answer: 0 },
    { id: 'lt-30', moduleId: 'm4', q: 'Better DCGM metric when `GPU utilization` reads 100% but tok/s is low?', options: ['Disk inode usage', 'SM activity & tensor core activity', 'Pod restart count', 'Node hostname'], answer: 1 },
    { id: 'lt-31', moduleId: 'm5', q: 'What breaks prefix caching on a shared 3,000-token system prompt?', options: ['Using FP8 KV cache', 'Pre-pulling OCI images', 'Putting a dynamic timestamp at the START', 'Enabling PagedAttention'], answer: 2 },
    { id: 'lt-32', moduleId: 'm5', q: 'vLLM feature preventing giant prompts from stalling short-prompt TTFT?', options: ['Round-robin DNS', 'Liveness probe', 'Time-slicing', 'Chunked prefill'], answer: 3 },
    { id: 'lt-33', moduleId: 'm5', q: 'K8s Inference Extension objects for prefix-aware routing?', options: ['InferencePool + llm-d scheduler', 'ClusterIP + sticky IP', 'NodePort + CronJob', 'Secret + LimitRange'], answer: 0 },
    { id: 'lt-34', moduleId: 'm5', q: 'Fast model-weight loading approaches that avoid baking 16 GB into images?', options: ['Pickle over HTTP', 'Node weight cache / KServe ModelCar / Run:ai Model Streamer', 'FROM ubuntu:latest + git clone in entrypoint', 'Kubernetes ConfigMap'], answer: 1 },
    { id: 'lt-35', moduleId: 'm6', q: 'Why does the default K8s scheduler fail 8-GPU distributed training when 5 GPUs are free?', options: ['It automatically runs on CPU', 'Kubelet stops after 5 pods', 'Partial allocation deadlocks holding 5 GPUs', 'Jobs cannot use GPUs'], answer: 2 },
    { id: 'lt-36', moduleId: 'm6', q: 'Distributed strategy sharding weights, gradients & Adam states across GPUs?', options: ['Plain Data Parallel', 'Round-robin', 'Time-slicing', 'FSDP'], answer: 3 },
    { id: 'lt-37', moduleId: 'm6', q: 'Checkpoint write pattern preventing corruption if pod is killed mid-save?', options: ['Atomic-write pattern (temp + rename)', 'Direct overwrite in place', 'Store in container /tmp', 'Skip checkpoints'], answer: 0 },
    { id: 'lt-38', moduleId: 'm6', q: 'Four MLflow tags required for LoRA adapter lineage?', options: ['Owner email, password, slack, git branch', 'Base model, dataset version, chat template, eval score', 'Pod IP, UID, port, curl ms', 'CPU%, RAM, Disk, DNS'], answer: 1 },
    { id: 'lt-39', moduleId: 'm7', q: 'Kubernetes-native AI gateway formerly named Envoy AI Gateway (Sep 2026)?', options: ['Kueue', 'OpenCost', 'Agent Router', 'Ingress NGINX'], answer: 2 },
    { id: 'lt-40', moduleId: 'm7', q: 'Standard error & 95% CI noise on 200 eval cases at 90% pass?', options: ['SE 0.1 pts -> +-0.2 pts', 'SE 15 pts -> +-30 pts', 'Zero noise', 'SE ~2.1 pts -> 95% CI +-4.2 pts'], answer: 3 },
    { id: 'lt-41', moduleId: 'm7', q: 'Cases needed per version to reliably spot a 5-point drop around 90%?', options: ['~690 unpaired cases per version (fewer if paired and few cases flip)', '50 cases', '200 cases', '20 cases'], answer: 0 },
    { id: 'lt-42', moduleId: 'm7', q: 'TTFT equals total response time right after adding an output guardrail. Cause?', options: ['Missing startup probe', 'Guardrail buffers entire response instead of checking chunks', 'Model switched to FP32', 'GPU throttled'], answer: 1 },
    { id: 'lt-43', moduleId: 'm7', q: 'Where must an expensive hundreds-of-ms LLM-as-judge guardrail run?', options: ['Inside the client browser', 'In Kubernetes etcd', 'Asynchronously on a sample', 'Inline blocking every TTFT'], answer: 2 },
    { id: 'lt-44', moduleId: 'm8', q: 'Allowed failure minutes in 30 days (43,200 min) for a 99.9% SLO?', options: ['4.32 minutes', '432 minutes', '216 minutes', '43.2 minutes'], answer: 3 },
    { id: 'lt-45', moduleId: 'm8', q: 'Fast-burn alert condition (14.4x over 1h) burns what share of monthly budget?', options: ['2% (page someone now)', '0.1% (ignore)', '50% (weekly email)', '5% (ticket)'], answer: 0 },
    { id: 'lt-46', moduleId: 'm8', q: 'Highest-impact lever to reduce GPU cost/1M tokens?', options: ['Adding more idle replicas', 'Smaller or quantized model (passing evals)', 'Slightly faster DNS', 'Changing terminal theme'], answer: 1 },
    { id: 'lt-47', moduleId: 'm8', q: 'Why forbid `.bin` pickle weights in favor of `safetensors`?', options: ['Safetensors skips GPU VRAM', 'Pickle cannot exceed 1 MB', 'Loading pickle can execute arbitrary code', 'Pickle only works on AMD'], answer: 2 },
    { id: 'lt-48', moduleId: 'm8', q: 'CI signing + Kubernetes rejection pair for container supply chain?', options: ['Git + curl', 'KEDA + Prometheus', 'Slurm + MinIO', 'Sigstore cosign + Kyverno (+ Syft SBOM)'], answer: 3 },
    { id: 'lt-49', moduleId: 'm8', q: 'EU AI Act role for a company running open models internally for own staff?', options: ['Deployer', 'Hardware OEM', 'Notary', 'Kernel Maintainer'], answer: 0 },
    { id: 'lt-50', moduleId: 'm9', q: 'Absolute first step of the 6-Step Debugging Method?', options: ['Blame Git author', 'Stop the bleeding (rollback/failover/scale)', 'Read 10,000 log lines', 'Write postmortem'], answer: 1 },
    { id: 'lt-51', moduleId: 'm9', q: '0.9% ECONNRESET between gateway (30s idle) and uvicorn (5s keep-alive). Fix?', options: ['Disable TCP', 'Double GPU replicas', 'Set client idle timeout < server keep-alive (e.g. 4s)', 'Set client idle timeout to 300s'], answer: 2 },
    { id: 'lt-52', moduleId: 'm10', q: '70B FP8 for 500 concurrent users (100/rep): +25% headroom (round up) + 1 spare = ?', options: ['5 replicas (5 H100s)', '2 replicas (4 H100s)', '20 replicas (40 H100s)', '8 replicas (16 H100s)'], answer: 3 }
  ];

  AIPE.INTERVIEWS = INTERVIEWS;
  AIPE.LIGHTNING_CARDS = LIGHTNING_CARDS;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      INTERVIEWS: INTERVIEWS,
      LIGHTNING_CARDS: LIGHTNING_CARDS
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
