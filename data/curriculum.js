(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var MODULES = [
    {
      id: 'm0',
      num: 0,
      code: 'MOD 0',
      level: 'Level 1 · Local Lab',
      title: 'Setup: Your Lab & Capstone Repo',
      goal: 'A working lab you can destroy and rebuild from Git in under 15 minutes, plus the empty capstone repo layout.',
      capstonePiece: 'Public repo skeleton (apps/, platform/, bench/, runbooks/, notes/) + Makefile (make up / make down)',
      repoFolder: 'Makefile · platform/local/kind.yaml · notes/',
      keyTakeaways: [
        'Rule of the platform: nothing exists unless it is in Git and can be rebuilt by a script.',
        'Local stack: WSL2 Ubuntu (Windows) or macOS terminal, Docker (>=8 GB RAM), kind or k3d (16 GB RAM runs a 3-node cluster with monitoring), kubectl, Helm, Git, make.',
        'Cloud account: request GPU quota at Level 1 (approval takes days); rent full VMs, NEVER container-only GPU offers (GPU Operator installs host drivers).',
        'Set a 50 EUR billing alert immediately and pick a backup provider; keep total sandbox spend under 300-450 EUR by destroying GPU VMs after every session.',
        'Milestone habit: write 200-400 words in notes/ (what learned, what broke, how fixed, why it matters).'
      ],
      formulasOrCommands: [
        'make down && make up   # under 15 min passes; under 3 min typical',
        'platform/local/kind.yaml   # versioned local cluster topology & port mappings'
      ],
      labs: [
        { name: 'Local One-Command Cluster', proves: 'Reproducible kind/k3d cluster via Makefile', time: '2 h' },
        { name: 'Cloud Quota & Billing Alert', proves: '50 EUR alert active & GPU quota requested', time: '1 h' }
      ],
      checkpoint: [
        'make down && make up gives a working cluster with no manual steps in under 15 min.',
        'GPU quota requested/approved on a full-VM cloud account with a backup provider in mind.',
        '50 EUR billing alert exists.',
        'Public repo has all 5 folders + Makefile + first milestone note.'
      ]
    },
    {
      id: 'm1',
      num: 1,
      code: 'MOD 1',
      level: 'Level 2 · Dev Proxy',
      title: 'Foundations: The Machine Under the Platform',
      goal: 'Explain what a container really is, prove why a request is slow, and prove why a process died using Linux tools.',
      capstonePiece: 'apps/proxy: async FastAPI OpenAI-compatible streaming proxy (<200 MB non-root image, CI)',
      repoFolder: 'apps/proxy/',
      keyTakeaways: [
        'A container is an ordinary Linux process with namespaces (what it sees: pid, net, mnt, uts, user) and cgroups v2 (what it uses: memory.max, cpu.max, pids.max).',
        'Process inspection: PID/PPID, RSS vs reclaimable page cache, file descriptors (ls /proc/<pid>/fd | wc -l vs ulimit -n), state (R, S, D, Z).',
        'Signals & exit codes (>128 = 128 + signal): SIGINT=2 (130), SIGTERM=15 (143, catchable), SIGKILL=9 (137, uncatchable).',
        'PID 1 Trap: Kernel skips default signal actions for PID 1 and /bin/sh does not forward SIGTERM -> 10s wait then exit 137. Fix with exec-form CMD, exec in scripts, or --init.',
        'OOM Kill depends on container memory.max, NOT node free RAM. Three proofs: docker inspect (true 137), /sys/fs/cgroup/memory.events (oom_kill), dmesg | grep -i oom.',
        'CPU throttling occurs inside 100 ms periods (cpu.max 50000 100000). Multi-thread workloads burn quota fast, pause, and look idle on CPU averages while nr_throttled climbs.',
        '5 request stages via curl -w (cumulative): DNS -> TCP connect -> TLS -> server TTFB -> transfer. Streams cutting at fixed 60s = idle timeout; fix with read timeout + SSE : keep-alive every 15s.',
        'Async Python proxy: never block event loop; one shared httpx.AsyncClient; retry connect/502/503/504 ONLY before first byte (backoff + jitter, max 3); separate /healthz vs /readyz; drain on SIGTERM.'
      ],
      formulasOrCommands: [
        'exit_code = 128 + signal_num   # 137 = 128 + 9 (SIGKILL); 143 = 128 + 15 (SIGTERM)',
        'curl -w "%{time_namelookup} %{time_connect} %{time_appconnect} %{time_starttransfer} %{time_total}"',
        'cat /sys/fs/cgroup/memory.events   &&   cat /sys/fs/cgroup/cpu.stat'
      ],
      labs: [
        { name: '1. Catch an OOM kill', proves: 'All 3 pieces of cgroup/dmesg/inspect OOM evidence', time: '45 min' },
        { name: '2. Fix the PID 1 trap', proves: 'Why stops take 10s & exit 137; exec/--init/handler fixes', time: '1 h' },
        { name: '3. Measure CPU throttling', proves: 'Why nr_throttled spikes at low average CPU', time: '45 min' },
        { name: '4. Time a request', proves: 'Subtracting curl -w cumulative stages', time: '30 min' },
        { name: '5. Drain a stream on shutdown', proves: 'Zero dropped answers on deploy with graceful drain', time: '3 h' }
      ],
      checkpoint: [
        'Explain docker run to running process (layers, namespaces, cgroups, PID 1) without notes.',
        'Distinguish OOM kill vs crash vs failed health check in under 5 minutes.',
        'Predict wall time of a CPU-limited job within 20%.',
        'Proxy passes all 6 CI acceptance tests (Stream, Drain, Slow upstream 504, Flaky 99%, 200 concurrent FDs, Image <200 MB non-root).'
      ]
    },
    {
      id: 'm2',
      num: 2,
      code: 'MOD 2',
      level: 'Level 3 · Staging Cluster',
      title: 'Kubernetes & Platform Engineering',
      goal: 'Run a multi-team cluster declaratively from Git, observe what users feel, and autoscale on the right signal.',
      capstonePiece: 'platform/: Terraform + Helm + Argo CD app-of-apps, Gateway API, KEDA, Prometheus/Grafana, RBAC/NetworkPolicy',
      repoFolder: 'platform/',
      keyTakeaways: [
        'Desired state thermostat: compare What we asked for vs What exists vs Which controller closes the gap.',
        'Core objects: Pod, Deployment, StatefulSet, Job, Service, Gateway API (Gateway + HTTPRoute replaces retired Ingress NGINX).',
        'Requests decide placement (against Node Allocatable, not kubectl top actual use); Limits decide throttling and OOM kills.',
        'Probes: Startup (slow model load, budget = period * failureThreshold), Readiness (removes from Service endpoints when busy), Liveness (restarts stuck container — never use short liveness on slow model loads).',
        'Zero-error rollouts: terminationGracePeriodSeconds > longest stream + preStop: sleep 15 (closes endpoint race) + PodDisruptionBudget (minAvailable).',
        'Multi-tenancy: Namespace + ResourceQuota (blocks pod creation at ReplicaSet) + LimitRange + RBAC (kubectl auth can-i) + default-deny NetworkPolicy (needs an enforcing CNI: Calico, Cilium, or kindnet in kind >= v0.24; Flannel alone ignores it).',
        'GitOps: Terraform for cloud (EKS, IRSA, VPC, S3), Helm for charts, Argo CD reconciles & reverts manual kubectl scale drift.',
        'Terraform loop: terraform init (providers + backend), terraform plan (a read-only diff of main.tf against state), terraform apply (executes a plan you reviewed). The state file maps your code to real cloud resources, so keep it in a remote state backend with locking, never in Git or on a laptop. Drift is a change made outside Terraform (a console click during an incident): the next plan shows it, and you either edit the code to keep it or apply to revert it. Argo CD reverts Kubernetes drift continuously; Terraform only notices when you run plan.',
        'Observability & Scaling: Counter, Gauge (inflight_requests), Histogram (p99 TTFT). CPU HPA scales DOWN I/O-bound proxies mid-spike; KEDA scales on sum(inflight_requests).'
      ],
      formulasOrCommands: [
        'desired_replicas = ceil(current_replicas * current_metric / target)',
        'startup_probe_budget = periodSeconds * failureThreshold',
        'histogram_quantile(0.99, sum by (le) (rate(ttfb_seconds_bucket[5m])))',
        'terraform init && terraform plan -out=tfplan && terraform apply tfplan   # apply exactly the plan you reviewed'
      ],
      labs: [
        { name: '1. Break a Deployment 5 ways', proves: 'Diagnose ErrImagePull, 404 probe, 32Mi OOM, missing Secret, 64 CPU Pending', time: '1.5 h' },
        { name: '2. Two teams, one cluster', proves: 'Quotas, RBAC, and Calico/Cilium NetworkPolicy isolation', time: '1.5 h' },
        { name: '3. Zero-error rollout', proves: 'Probes + preStop sleep + PDB survive rollout & drain', time: '1.5 h' },
        { name: '4. Scale on the right signal', proves: 'CPU HPA fails proxy while KEDA inflight_requests holds p99 flat', time: '1.5 h' },
        { name: '5. Rebuild from Git', proves: 'Timed full cluster recovery via Terraform/kind + Argo CD only', time: '2 h' }
      ],
      checkpoint: [
        'Delete & rebuild cluster from Git alone in a timed run.',
        'Diagnose all 5 Deployment failures in under 5 minutes without notes.',
        'Compute pods fitting on a node from requests & predict HPA/KEDA next replica count.',
        'Pass all 6 Milestone 2 acceptance tests (Rebuild, Rollout, Drain, Scale, Isolation, Drift).'
      ]
    },
    {
      id: 'm3',
      num: 3,
      code: 'MOD 3',
      level: 'Level 4 · Capacity Gate',
      title: 'ML for Infra Engineers: Memory & Compute Math',
      goal: 'Calculate on paper whether a model fits on a GPU, how many concurrent users it serves, its decode ceiling, and cost per 1M tokens.',
      capstonePiece: 'bench/capacity.py with unit tests + docs/capacity-report.md',
      repoFolder: 'bench/capacity.py · docs/capacity-report.md',
      keyTakeaways: [
        'Inference has two phases: Prefill (processes whole prompt at once -> compute-bound -> drives TTFT) and Decode (1 token at a time -> memory-bandwidth-bound -> drives ITL).',
        'Batching reads model weights once per step across the batch -> total tok/s climbs steeply, per-request speed drops gently until KV memory or compute saturates.',
        '4 Core Formulas: Weights = N_params * bytes; KV/token = 2 * n_layers * n_kv_heads * d_head * bytes; Decode ceiling <= BW / M_weights; Cost/1M = (price/hr / (tok/s * 3600)) * 1e6.',
        '8B BF16 on 24 GB L4: 22.35 GiB * 0.9 = 20.1 GiB usable - 15 GiB weights - 1.5 GiB activations = ~3.7 GiB KV; 128 KiB/tok -> ~30,000 tokens -> ~7 users @ 4k ctx (~3 users @ 8k!).',
        '8B INT4 frees ~11 GiB into KV (3.74 GiB wts -> ~14.9 GiB KV -> ~122,000 tok -> ~30 users @ 4k; FP8 KV: ~60 @ 4k, ~30 @ 8k); INT4 decode ceilings (4.0 GB weights) L4 ~75 tok/s vs H100 ~830 tok/s (BF16: ~19 vs ~210).',
        '70B FP8 on 2x 80 GB H100 TP=2: 134.1 GiB usable - 65.8 GiB weights - 4 GiB working -> ~64.4 GiB KV (320 KiB/tok) -> ~211k tok (~52 users @ 4k) @ ~95 tok/s ceiling; 30% util triples unit cost (0.67 vs 2.22 EUR/1M).',
        'Adding a 2nd GPU replica scales concurrent users, NOT single-user tok/s speed (requires faster GPU, smaller/quantized weights, TP, or speculative decoding).',
        'Full fine-tune w/ Adam mixed precision uses ~16 bytes/param (weights + gradients + optimizer state) = 128 GB for 8B before activations.',
        '2026 caveats: MLA and sliding-window attention shrink KV cache.',
        'Long context: KV grows linearly with context. A 70B GQA model costs 320 KiB/token in BF16, so ONE 128k request holds 40 GiB of KV (20 GiB with FP8 KV). On 2x 80 GB H100 with 70B FP8 weights (~64.4 GiB KV room) that is 1 user in BF16 KV or 3 in FP8 KV: long context is a concurrency problem first.',
        'FP4 on Blackwell: NVFP4 stores 4-bit values with one FP8 scale per 16 values (plus a global scale), about 0.5625 bytes/param, so 70B is ~37 GiB versus 65.8 GiB in FP8 and fits one 80 GB-class GPU with KV room. Native NVFP4 kernels need Blackwell (B200/GB200); on Hopper or Ada use FP8 or INT4 (AWQ/GPTQ). Always re-run your evals: 4-bit costs some quality that FP8 does not.',
        'MoE sizing: weight memory follows TOTAL parameters (every expert stays resident in VRAM), while compute and the per-token decode weight read follow ACTIVE parameters (only the routed experts). Check config.json for expert count and top-k before sizing: a MoE fits like its total size but decodes closer to its active size.'
      ],
      formulasOrCommands: [
        'M_weights = N_params * bytes_per_param',
        'M_KV/token = 2 * n_layers * n_kv_heads * d_head * bytes',
        'decode_ceiling (tok/s) <= GPU_memory_bandwidth / M_weights',
        'cost_per_1M_tokens = (GPU_price_per_hour / (tokens_per_s * 3600)) * 1e6'
      ],
      labs: [
        { name: '1. Build capacity.py', proves: 'Reproduces 8B/24GB (~30k tok, ~7 reqs) & 70B formulas in unit tests', time: '1.5 h' },
        { name: '2. Predict vs vLLM startup log', proves: 'KV prediction within 20% of real vLLM engine allocation', time: '1.5 h' },
        { name: '3. The batching curve', proves: 'Batch-1 decode lands at 50-90% ceiling; doubling prompt hits KV/prefill knee', time: '1.5 h' },
        { name: '4. Quantization measured', proves: 'BF16 vs 4-bit AWQ/GPTQ memory, speed, and 20-prompt quality deltas', time: '1.5 h' }
      ],
      checkpoint: [
        'Work out 8B, 70B, decode ceiling, cost/1M, and 128 GB Adam fine-tune math on paper without notes.',
        'capacity.py predicts within 20% of vLLM startup log; batch-1 decode lands at 50-90% of ceiling.',
        'Pass all 5 Milestone 3 acceptance tests (Calculator, Prediction, Ceiling, Curve, Cost at 100% vs 30% utilization).'
      ]
    },
    {
      id: 'm4',
      num: 4,
      code: 'MOD 4',
      level: 'Level 5 · GPU Fleet',
      title: 'GPUs in Kubernetes',
      goal: 'Provision GPU nodes declaratively, choose whole/MIG/time-slicing isolation safely, and diagnose busy, idle, throttled, or broken GPUs from DCGM.',
      capstonePiece: 'platform/gpu/: GPU Operator via Argo CD, tainted GPU pools, sharing policy, DCGM dashboards & alerts',
      repoFolder: 'platform/gpu/ · docs/runbook.md',
      keyTakeaways: [
        'AMD GPUs (MI300X/MI300-series, MI350): the stack is ROCm instead of CUDA. vLLM supports MI300 (gfx942) and MI350 (gfx950) with the official vllm/vllm-openai-rocm image; containers get the GPU through /dev/kfd and /dev/dri, and Kubernetes pods request the amd.com/gpu resource from the AMD device plugin. Expect different driver, kernel and quantization support than NVIDIA, so test your exact model and flags. MI300X has 192 GB HBM, which can fit a 70B FP8 model on one GPU.',
        'NVIDIA stack via GPU Operator: host driver, CUDA runtime (pin CI against GFD labels so a CUDA 13 image on a 550/CUDA 12.x driver fails pre-deploy! Minor-version compat lets a 12.8 image run on a 12.4 driver; it fails mainly on PTX JIT or newer features), container toolkit, device plugin (nvidia.com/gpu), GFD, DCGM exporter.',
        'Dynamic Resource Allocation (DRA, GA since 2025): ResourceClaim & DeviceClass replace simple integer nvidia.com/gpu counts.',
        'Interconnects & HBM: H100 (80 GB), H200 (141 GB); PCIe vs NVLink/NVSwitch inside a node; InfiniBand/RoCE between nodes. Keep TP inside NVLink.',
        '3 GPU sharing modes: Whole GPU (prod), MIG (80 GB A100/H100: 1g.10gb x7, 1g.20gb x4, 2g.20gb x3, 3g.40gb x2, 4g.40gb x1, 7g.80gb x1; H200 and Blackwell are MIG-capable but their profile sizes differ — unavailable on L4/A10/consumer cards), Time-slicing (dev only — NO memory isolation!).',
        'DCGM metrics: GPU_UTIL can read 100% while SM_ACTIVE sits at 0.35 under SW Power Cap thermal throttling! Alert avg(SM_ACTIVE[1h]) < 0.05 & FB_USED > 0 to prevent 1,728 EUR idle weekends.',
        'NCCL debugging: run all_reduce_perf -b 8M -e 1G -f 2 -g 2 with NCCL_DEBUG=INFO; cordon, drain, and auto-taint XID 79 nodes.',
        'GPU node autoscaling: a pod requesting nvidia.com/gpu that no node can fit stays Pending ("Insufficient nvidia.com/gpu"), and that is the scale-up signal. cluster-autoscaler resizes fixed node groups (ASGs with a min and max per group; it considers scale-up about 10 s after a pod is unschedulable and scales down after a node is unneeded for 10 min below 0.5 utilization). Karpenter (NodePool + EC2NodeClass) launches the cheapest instance that fits the pending pods and consolidates later (consolidationPolicy WhenEmptyOrUnderutilized, disruption budgets default to 10% of nodes). Cap spend with a NodePool limit on nvidia.com/gpu and keep a GPU taint so non-GPU pods never land on GPU nodes.',
        'When a GPU pool cannot scale: the cloud answers InsufficientInstanceCapacity (no stock of that instance type in that zone) or a quota error (vCPU or GPU instance-family limit, MaxSpotInstanceCountExceeded). Retrying does not help. Karpenter caches the failed offering and tries other instance types, zones and capacity types its NodePool allows (karpenter.sh/capacity-type: spot / on-demand). Widen the pool (a second instance type such as g5.12xlarge, more zones, on-demand beside spot) or request a quota increase, and read the autoscaler log and the quota page instead of only kubectl get pods.',
        'Node cold start: a node that is Running is not yet serving. Launch and join (2-5 min), driver and GPU Operator ready, a multi-GB image pull, then the model load: often 5-10 min end to end, so the scale-up trigger must lead demand (KEDA queue depth, not CPU). Keep warm capacity (gpu_pool_min_size >= 1 or a low-priority placeholder pod), pre-pull images and cache weights.',
        'Spot GPUs: spare capacity at a steep discount, reclaimed with a 2-minute notice (EC2 sends it through EventBridge; Karpenter reads it from an SQS queue). Cordon and drain through the eviction API, which respects a PodDisruptionBudget and terminationGracePeriod; checkpoint training (Module 6) and let streams finish. Serve the baseline on on-demand capacity and spot for the burst; spot-to-spot consolidation is alpha and off by default.'
      ],
      formulasOrCommands: [
        'kubectl describe node   # Allocatable: nvidia.com/gpu: 1',
        'NCCL_DEBUG=INFO ./all_reduce_perf -b 8M -e 1G -f 2 -g 2',
        'nvidia-smi   &&   dmesg | grep -i xid',
        'kubectl get pods -A --field-selector=status.phase=Pending   # GPU pods Pending with "Insufficient nvidia.com/gpu": read the autoscaler log next',
        'node_ready = launch (2-5 min) + driver/operator ready + image pull + model load   # often 5-10 min of cold start: scale up before the queue fills',
        'NodePool requirement: karpenter.sh/capacity-type In [spot, on-demand]   # on-demand fallback; consolidationPolicy: WhenEmptyOrUnderutilized'
      ],
      labs: [
        { name: '1. From pod to CUDA', proves: 'GPU Operator + nvidia-smi + ResourceClaim/DeviceClass + Insufficient GPU Pending', time: '1.5 h' },
        { name: '2. Time-slicing & why unsafe', proves: '2 time-sliced pods at 40% each: 1 OOM kills/breaks the other', time: '1.5 h' },
        { name: '3. Catch an idle GPU', proves: 'DCGM exporter alert catches sleeping GPU pod after window', time: '1.5 h' },
        { name: '4. Measure NCCL', proves: 'NVLink vs PCIe bus bandwidth and NCCL_DEBUG=INFO transport logs', time: '1.5 h' },
        { name: '5. GPU node autoscaling', proves: 'A GPU pod stays Pending until a new node joins and you time the cold start; an unavailable instance type or quota error is fixed by widening the pool, not by retrying; a spot interruption notice drains the node under a PodDisruptionBudget with no dropped requests', time: '2 h' }
      ],
      checkpoint: [
        'Trace the full path from a pod GPU request to a CUDA call inside the container.',
        'Defend Whole GPU vs MIG vs Time-slicing across 3 team scenarios.',
        'Read DCGM metrics (utilization vs SM activity, XID, thermal/power throttle) and fire idle-GPU alert in test.',
        'Explain GPU node cold start and spot interruption: why a new node needs minutes, what the 2-minute notice allows, and how on-demand capacity keeps serving.'
      ]
    },
    {
      id: 'm5',
      num: 5,
      code: 'MOD 5',
      level: 'Level 6 · Prod Serving',
      title: 'LLM Serving: The Core of the Job',
      goal: 'Serve open LLMs on Kubernetes behind KV-aware routing at a stated latency SLO and cost, proven by rerunnable benchmarks.',
      capstonePiece: 'apps/serving/ + bench/: vLLM behind KServe + InferencePool (Gateway API Inference Extension) with llm-d routing, KEDA queue scaling, weight cache, serving report',
      repoFolder: 'apps/serving/ · bench/ · docs/serving-report.md',
      keyTakeaways: [
        'Engines & 6 vLLM flags: vLLM & SGLang use continuous batching, PagedAttention, prefix caching, chunked prefill, LMCache offload. Key flags: --max-model-len, --gpu-memory-utilization, --max-num-seqs, --tensor-parallel-size, --quantization, --max-num-batched-tokens. In vLLM V1 prefix caching and chunked prefill are on by default (opt out with --no-enable-prefix-caching); tune the prefill budget instead.',
        'Prefix caching: 3,000-tok shared system prompt cuts prefill 320 ms -> 20 ms, unless broken by leading token-0 timestamps or afternoon 16,000-token callers without chunking/dedicated pools.',
        'Ecosystem & K8s routing: Gateway API Inference Extension (InferencePool + llm-d CNCF Sandbox Mar 2026) routes on queue + KV locality (+ P/D disaggregation). Know SGLang, Ray Serve, NVIDIA Dynamo, TensorRT-LLM.',
        'Speculative decoding: a cheap drafter (EAGLE-3 head, MTP head built into the model, n-gram or a small draft model) proposes k tokens and the target verifies them in one pass. Speedup tracks mean acceptance length (1 to k+1 tokens per step; EAGLE-3 on an 8B target is around 2.8 at k=3 on chat prompts). It cuts latency while decode is memory-bound at low concurrency; at large batch the GPU is already compute-bound, so rejected drafts waste compute and can lower throughput. Watch the acceptance rate, not just tok/s.',
        'MoE serving with expert parallelism: pass --enable-expert-parallel to shard experts across GPUs (EP size = TP x DP) instead of tensor-sharding every expert. Each MoE layer then does an all-to-all token exchange, so interconnect bandwidth (NVLink, InfiniBand) sets the ceiling. Attention stays data-parallel; every DP rank must step together even when idle.',
        'KV offload and sharing: LMCache (vLLM: --kv-offloading-backend lmcache --kv-offloading-size <GiB>) spills KV blocks from GPU HBM to CPU RAM and can share them across vLLM instances. It pays off for repeated long prefixes (RAG corpora, long system prompts, multi-turn chats) that would otherwise be evicted and recomputed. It does not pay off with a low hit rate, or when moving blocks over PCIe is slower than recomputing a short prefix.',
        'P/D disaggregation: separate prefill and decode pools let you tune TTFT and ITL independently and control tail ITL, but vLLM documents that it does not improve throughput, and it adds a KV transfer (NIXL or a vLLM KV connector) between pools plus more to operate. Try chunked prefill and --max-num-partial-prefills first; disaggregate when long prompts still wreck tail ITL.',
        'NVIDIA Dynamo and llm-d: Dynamo runs prefill and decode worker pools with a frontend started with --router-mode kv. The router chooses the prefill and decode workers from KV-cache state and load; a transfer layer (NIXL) moves the KV. Selection and transfer are separate jobs, as in llm-d on an InferencePool.',
        'Sizing & Cold starts: Little\'s law (10 req/s * 20s = 200 in-flight at 7 / 30 / 60 users per L4 -> ceil(200 / users * 1.25) + 1 = 37 BF16 vs 10 INT4 vs 6 INT4+FP8 KV GPUs). Cut 6-min cold starts (2m pull + 3m weights + 1m load) via DaemonSet pre-pulled ModelCar / OCI volumes (watch cold unpack) or Run:ai Streamer + warm floor.',
        '10-team design: 70B FP8 (8 reps / 16 H100s = 35,040 EUR) + 8B INT4 + FP8 KV (6x L4 = 4,380 EUR) + Goodput benchmarks (vllm bench serve, GuideLLM, inference-perf).',
        'Optional track: ONNX + TensorRT + Jetson for defense/industrial/robotics edge inference.'
      ],
      formulasOrCommands: [
        'vllm bench serve --max-concurrency 1,2,4,8,16,32',
        'Gateway API Inference Extension: InferencePool + llm-d KV-aware scheduler',
        'SLO targets: p95 TTFT < 1 s, p95 ITL < 60 ms at stated concurrency'
      ],
      labs: [
        { name: '1. Find the knee', proves: 'p95 TTFT stays flat then spikes once KV cache fills', time: '2 h' },
        { name: '2. Prefix caching', proves: '3k shared prompt cuts TTFT; leading timestamp breaks cache', time: '2 h' },
        { name: '3. Routing (Service vs llm-d)', proves: 'Prefix-aware InferencePool beats round-robin on hit rate & p95 TTFT', time: '2 h' },
        { name: '4. Scale-up time', proves: 'Pre-pulled image + cached weights cut scale-up-to-first-token by >=50%', time: '2 h' },
        { name: '5. Quantized vs FP under load', proves: 'INT4 + FP8 KV shifts knee to much higher concurrency', time: '2 h' }
      ],
      checkpoint: [
        'Size a deployment from RPS using Little\'s law and Module 3 formulas.',
        'Give the 10-team serving design out loud in 35 minutes with numbers.',
        'Diagnose high TTFT from vLLM queue depth, KV cache, prompt lengths, and the chunked prefill budget (--max-num-batched-tokens, partial prefills).',
        'Pass all 4 Milestone 5 tests (SLO, Prefix, Scale, Cost).'
      ]
    },
    {
      id: 'm6',
      num: 6,
      code: 'MOD 6',
      level: 'Level 7 · Multi-Tenant Fleet',
      title: 'Training, Fine-Tuning & Job Queues',
      goal: 'Give researchers fair queued GPU sharing with borrowing/preemption, run crash-resilient QLoRA fine-tuning, and ship adapters via MLflow.',
      capstonePiece: 'platform/training/: Kueue queues/cohorts, Kubeflow TrainJob w/ atomic checkpoints, MLflow registry -> vLLM PR promotion',
      repoFolder: 'platform/training/',
      keyTakeaways: [
        'Default K8s scheduler deadlocks gang jobs (3 running holding GPUs, 1 pending at NCCL). Kueue provides all-or-nothing gang admission, ResourceFlavor, ClusterQueue, LocalQueue, Cohort borrowing & preemption; watch K8s Workload API (alpha).',
        'Distributed training: DDP vs FSDP (128 GB 8B / 1.1 TB 70B shards weights/grads/optimizer) vs Tensor Parallel (NVLink) vs Pipeline Parallel.',
        'LoRA r=16 (13.6M params = 0.17%, ~218 MB vs 128 GB) & QLoRA (4-bit base): fits 8B on one 24 GB GPU and lets vLLM serve many adapters cleanly.',
        'Fault-tolerant checkpointing: Young formula sqrt(2*2*720) = ~54m (~4% cost); temp -> verify -> atomic rename, keep last 3, flush on SIGTERM to unlock spot GPUs.',
        'Ecosystem & MLflow: Kubeflow TrainJob, KubeRay, Kubeflow Pipelines, Slurm (sbatch/squeue/srun/scancel). Store chat_template in MLflow alongside base model/data/score to prevent train-vs-serve skew.'
      ],
      formulasOrCommands: [
        'kubectl get workloads -A   # admitted, pending, evicted states in Kueue',
        'Full Adam fine-tune = ~16 bytes/param; QLoRA = 4-bit base + small LoRA adapter',
        'Slurm basics: sbatch (submit), squeue (list), srun (interactive/step)'
      ],
      labs: [
        { name: '1. Fair queues with Kueue', proves: 'Team B borrows idle quota and is preempted when Team A submits', time: '2 h' },
        { name: '2. Fine-tune survives kill', proves: 'Atomic checkpoints resume from step N; direct-write corrupts on kill', time: '2 h' },
        { name: '3. Track & register in MLflow', proves: 'Registry tags link adapter back to base model, dataset, chat template, score', time: '2 h' },
        { name: '4. Serve LoRA adapter', proves: 'vLLM serves base + named adapter on 1 GPU; record 1 vs 3 adapter VRAM', time: '2 h' }
      ],
      checkpoint: [
        'Compute a LoRA adapter size and checkpoint interval (Young\'s formula) on paper.',
        'Explain with numbers why 70B full fine-tune needs multi-node FSDP while 8B LoRA fits 1 GPU.',
        'Pass all 4 Milestone 6 tests (Resume, Fairness, Lineage, Serve).'
      ]
    },
    {
      id: 'm7',
      num: 7,
      code: 'MOD 7',
      level: 'Level 8 · Enterprise Gateway',
      title: 'LLMOps: Gateway, RAG, Tracing, Evals & Guardrails',
      goal: 'Provide one OpenAI-compatible, budgeted, traced, guardrail-protected gateway for all models and block quality regressions in CI.',
      capstonePiece: 'platform/llmops/ + platform/rag/: LiteLLM/Agent Router gateway, hybrid-search retrieval tier, OTel/Langfuse tracing, CI eval gate, streaming-safe guardrails',
      repoFolder: 'platform/llmops/',
      keyTakeaways: [
        'AI Gateway: per-team virtual keys, aliases (chat-small), separate input/output/cached budgets, fallbacks (429/5xx), and buffering usage events if the usage database goes down.',
        'Tools: LiteLLM (Python, quick start) and Agent Router (renamed from Envoy AI Gateway in Sep 2026; Kubernetes-native on Envoy Gateway, handles MCP).',
        'Tracing: OpenTelemetry GenAI semantic conventions + Langfuse/Jaeger (written async off hot path). NEVER log PII prompts unless allowed & documented.',
        '3 Eval Modes & CI Math: Exact/rule, Reference comparison, Calibrated judge. n=120 (±6 pts) & n=200 (SE 2.1%, ±4.2 pts) hide 3-5 pt drops! ~690 unpaired cases per version catch a 5-pt drop; pairing the same prompts (McNemar) shrinks n when few cases flip between versions (low discordant rate). Gate releases on paired evals + 5% canary.',
        'Guardrail Latency Budget: 1s SLO - 600ms model = 400ms remaining -> PII regex (few ms, inline), small classifier (tens of ms, inline), LLM-as-judge (hundreds of ms, async sample ONLY).',
        'Streaming Safety & Agent Loops: Check streaming outputs in lookahead chunks (fixing TTFT == total time). Cap MCP agent retry storms (40 calls/req, 60->190 EUR/d) via per-session step/token limits & alerts on tokens/req.',
        'OpenAI-compatible API surface: apps only speak /v1/chat/completions (SSE when stream: true), /v1/embeddings and /v1/models. The gateway maps one public alias (chat-small) to many provider deployments, so swapping providers never touches app code.',
        'Routing & fallbacks: route an alias by weight, latency or cost. On 429/5xx/timeout retry with backoff + jitter (honour Retry-After), then fall back down an ordered list (self-hosted vLLM -> managed API) ONLY before the first byte has streamed. Cool down a failing deployment (LiteLLM allowed_fails + cooldown_time) instead of hammering it.',
        'Rate limits in tokens: give every virtual key and team a TPM/RPM limit (LiteLLM tpm_limit / rpm_limit) that sums below the shared provider quota, so one batch job cannot drain the TPM every team shares. Budgets (max_budget + budget_duration) cap spend the same way.',
        'Caching: an exact cache (hash of model + params + messages) is safe. A semantic cache answers similar prompts from embeddings and MUST stay inside one tenant: LiteLLM scopes it to the virtual key/team by default and needs semantic_cache_scope: end_user when one key serves many end customers. Never share one key across tenants; skip caching for tool calls and personalised answers.',
        'Managed APIs sit behind the same gateway: AWS Bedrock, Microsoft Foundry (Azure AI Foundry until Jan 2026) and Gemini Enterprise Agent Platform (Vertex AI until Apr 2026). Self-hosted vs managed: data residency (EU regions / EU data zones), cost per token vs GPU-hour break-even, on-demand quotas that throttle vs paid provisioned throughput, open-weight vs closed frontier models, and who carries the on-call pager.',
        'Tenants & key lifecycle: a new team (tenant) gets its own virtual key within one working day; a leaver\'s or leaked key is revoked within <= 8h (key_revoke_max_hours: 8); provider master keys are rotated every 30-90 days (key_rotation_days) with two overlapping keys so no request fails mid-rotation.',
        'MCP gateway & tool auth: agents reach tools only through an MCP gateway (Agent Router / LiteLLM MCP) that enforces a per-agent tool allow-list (mcp_tool_policy: allow-list) and least privilege (read-only tools by default). Remote MCP servers are OAuth 2.1 resource servers (MCP spec 2026-07-28): clients send the RFC 8707 resource parameter, servers MUST check the token audience is themselves, and token passthrough (forwarding the client token to a downstream API) is forbidden. Use short-lived per-user, audience-bound credentials (mcp_token_scope: per-user-audience), never one shared admin token.',
        'Prompt injection: direct (the user types "ignore previous instructions") vs indirect prompt injection (instructions hidden in tool output, a fetched web page or a RAG document). Defenses in layers: input/output classifiers (Llama Guard 4 for unsafe content, Prompt Guard 2 for jailbreaks and injections, NeMo Guardrails rails) also run on tool output (tool_output_guard: classifier); least privilege so a hijacked agent cannot reach secrets; human approval for risky actions such as sending email, paying, deleting or calling outbound URLs (risky_tool_approval: human).',
        'Agent runtime: long multi-step runs need durable execution (Temporal-style checkpoints so a crashed pod resumes at the last finished step instead of re-running paid tool calls), a timeout per tool call (agent_tool_timeout_s: 10-120) so one hung tool cannot hold a run forever, and one OTel tool call span per step (tool name, arguments hash, duration, result size) under the request trace.',
        'GenAI tracing with real names: the OTel GenAI semantic conventions (now kept in their own semantic-conventions-genai repo, still in development status) name a model span "{gen_ai.operation.name} {gen_ai.request.model}" (e.g. "chat chat-small") with gen_ai.operation.name (chat, embeddings, execute_tool, invoke_agent), gen_ai.provider.name (e.g. openai, aws.bedrock), gen_ai.request.model vs gen_ai.response.model (the alias asked for vs the deployment that answered), gen_ai.usage.input_tokens and gen_ai.usage.output_tokens. Agents add an invoke_agent span with one execute_tool {gen_ai.tool.name} span per tool call. Prompt and completion text (gen_ai.input.messages / gen_ai.output.messages) is opt-in only, because it holds PII.',
        'One trace end to end: the W3C traceparent header (00-<32 hex trace-id>-<16 hex parent span-id>-<2 hex flags>, e.g. 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01) must pass app -> gateway -> vLLM (trace_context: w3c-traceparent). A gateway that drops or regenerates it splits one request into two unconnected traces, and latency gets blamed on the wrong hop.',
        'Eval CI gate: version the eval dataset by content hash (eval_dataset_ref: pinned-hash, never "latest") so a score change means the model or prompt changed, not the questions; keep a frozen holdout that never feeds prompt tuning; run a contamination check (n-gram or embedding overlap with training and few-shot data). Compare the candidate and baseline paired on the same cases and gate on the 95% CI of the difference (McNemar or paired bootstrap), not on two separate point scores.',
        'Judge calibration: an LLM-as-judge is a measuring instrument. Score ~100-200 cases with human labels too and gate only when agreement is Cohen kappa >= 0.6 (judge_min_kappa: 0.6; 0.41-0.60 is only "moderate" agreement). Re-calibrate whenever the judge model, its prompt or the rubric changes; a kappa ~0.3 judge passes regressions humans would fail.',
        'Agent evals: score task success (did the end state match the goal), tool-call correctness (right tool, valid arguments against the JSON schema, right order), and the trajectory (no needless or forbidden steps, step count within mcp_max_steps). Report pass^k (all k repeated runs succeed, tau-bench) next to pass@1, because an agent that succeeds 80% of the time on one run succeeds far less often on every one of k runs.',
        'RAG retrieval tier: split documents into chunks (start ~512 tokens with 10-20% overlap, split on headings so a chunk keeps its section title and source URL for the citation), embed each chunk with one embedding model (e.g. BGE-M3, Qwen3-Embedding) served at /v1/embeddings, and store the vectors plus metadata (tenant_id, doc_id, version, embedding_model) in a vector store: pgvector (Postgres extension, hnsw index with vector_cosine_ops, tune hnsw.ef_search), Qdrant (collections with payload filters) or Milvus (partition key per tenant). Pick pgvector when the documents already live in Postgres and a dedicated store when the corpus or QPS outgrows one database.',
        'Hybrid search & reranking: dense vectors miss exact terms (error codes, SKUs, names) that keyword search finds, so run BM25 (or a sparse vector) and vector search side by side and merge the two ranked lists with Reciprocal Rank Fusion (RRF, score = sum of 1 / (60 + rank)); this is hybrid search (retrieval_mode: hybrid-bm25-vector; Qdrant prefetch + fusion rrf, Milvus RRFRanker). Then a cross-encoder reranker (e.g. bge-reranker-v2-m3, served by vLLM /rerank) rescores the top ~50 and keeps the best 5-8 for the prompt (reranker: cross-encoder). It costs tens of ms but is where most citation quality comes from.',
        'Index freshness: an index is a copy of the source documents and goes stale the moment they change. Stream changes with CDC (Debezium on the Postgres WAL, or the CMS webhook) into an upsert/delete pipeline (index_sync: cdc) instead of a nightly batch that can fail silently, and alert on index lag (newest source updated_at minus newest indexed updated_at) and on deleted docs still retrievable.',
        'Re-embedding: vectors from two embedding models live in different spaces even when the dimensions match, so a query embedded with the new model against an index built with the old one returns no error, just bad neighbours. Pin the embedding model and store it on the index (embedding_model_pin: pinned-version); to change it, re-embed into a new collection/table alongside the old one, check recall on the new index, then switch an alias atomically (Qdrant POST /collections/aliases) and keep the old index until rollback is no longer needed.',
        'Per-tenant ACL filtering: a shared index holds every tenant\'s chunks, so the retriever must filter by tenant_id and document ACL inside the query (acl_filter: pre-filter-tenant): a Qdrant payload filter, a Milvus partition key, or a pgvector WHERE clause with hnsw.iterative_scan = relaxed_order (pgvector 0.8+) so a selective filter still returns k results. Filtering after the LLM has seen the chunks, or only in the UI, leaks one tenant\'s documents into another tenant\'s answer.',
        'Recall measurement: keep a labelled query set (~200 real questions, each with the doc_ids a human marked relevant) pinned like the eval dataset, and measure recall@k (relevant docs found in the top k / all relevant docs) and MRR on every index, chunking or embedding change. Gate the change on recall@10 >= 0.9 (recall_at_k_min: 0.9) before it reaches the LLM eval, because the generator cannot cite a chunk the retriever never returned; then check citation accuracy (does the cited chunk support the sentence) in the answer eval.',
        'Online signals: offline evals do not see production traffic. Track explicit feedback (thumbs up/down rate per release), input drift (topic or embedding distribution of new prompts vs the eval set), and cost per successful task (quality_kpi: cost-per-successful-task) instead of cost per token: a cheaper prompt that fails more tasks raises cost per successful task while cost per token looks fine.'
      ],
      formulasOrCommands: [
        'SE = sqrt(p * (1 - p) / n)   # n=200, p=0.9 -> SE ≈ 2.1% -> 95% CI ±4.2%',
        '5-pt drop detection (95% conf, 80% power) ≈ 690 unpaired cases per version (90% -> 85%); a 3-pt drop needs ~2,000 unpaired',
        'Paired (McNemar): n ≈ (1.96*sqrt(p_d) + 0.84*sqrt(p_d - d^2))^2 / d^2   # p_d = discordant rate; 690 paired catches a 3-pt drop only if <= ~8% of cases flip',
        'Team budget = 1.5-2x monthly baseline (alert @ 80%, block/downgrade @ 100%)',
        'Sum of per-key TPM limits <= 0.8 x provider TPM quota   # 20% headroom so one key at its limit cannot starve the rest',
        'Self-host break-even: tokens/month x managed EUR per token > GPU-hours x EUR per GPU-hour + on-call cost   # only at steady high utilisation',
        'Agent blast radius = tools allowed x token scope x actions without approval   # shrink every factor: allow-list, audience-bound per-user token, human approval',
        'traceparent = 00-<trace-id 32 hex>-<parent-id 16 hex>-<flags 2 hex>   # same trace-id at app, gateway and vLLM, a new parent-id per hop',
        'Cohen kappa = (p_o - p_e) / (1 - p_e)   # p_o = observed judge-human agreement, p_e = chance agreement; 90% agreement on a 80/20 label split -> p_e = 0.68, kappa ≈ 0.69',
        'pass^k ≈ p^k   # p = 0.8 per run -> pass^4 ≈ 0.41: four repeated runs all succeed only 41% of the time',
        'RRF score(doc) = sum over lists of 1 / (60 + rank)   # rank 1 in BM25 + rank 3 in vector = 1/61 + 1/63 ≈ 0.0323 beats rank 2 in only one list (1/62 ≈ 0.0161)',
        'recall@k = relevant docs in top k / all relevant docs   # 180 of 200 labelled queries find their doc in the top 10 -> recall@10 = 0.90',
        'Index lag = max(source.updated_at) - max(index.updated_at)   # alert when > 15 min with index_sync: cdc',
        'SET hnsw.iterative_scan = relaxed_order; SELECT doc_id FROM chunks WHERE tenant_id = $1 ORDER BY embedding <=> $2 LIMIT 10;   # pgvector 0.8+: filter inside the query, still k results',
        'Cost per successful task = total spend / tasks that succeeded   # 1,000 EUR / 4,000 successes = 0.25 EUR; same spend at 3,200 successes = 0.31 EUR (+25%)'
      ],
      labs: [
        { name: '1. Gateway keys & budgets', proves: 'Model allow-lists, budget block, and fallback logs on self-hosted down', time: '2 h' },
        { name: '2. One trace end to end', proves: 'Single OTel trace across proxy/gateway/vLLM; dropping header splits trace', time: '2 h' },
        { name: '3. Eval gate in CI', proves: 'Deliberately worse prompt fails CI; report CI intervals not point numbers', time: '2 h' },
        { name: '4. Guardrails measured', proves: 'Caught attacks, false positives, p95 added latency table, streaming preserved', time: '2 h' },
        { name: '5. Multi-provider routing & fallback', proves: 'Kill the self-hosted pool and requests fall back to a managed API before the first byte; one key over its TPM gets 429 while other teams stay green', time: '2 h' },
        { name: '6. Agent & MCP security', proves: 'A poisoned RAG document (indirect prompt injection) cannot make the agent send data out: the tool output classifier flags it, the outbound tool is off the allow-list, and send_email waits for human approval; the MCP server rejects a token issued for another audience', time: '2 h' },
        { name: '7. Eval gate & trace audit', proves: 'One traceparent trace-id appears on the app, gateway and vLLM spans with gen_ai.* attributes; the eval gate runs on a pinned dataset hash, reports the paired CI of the difference, refuses a judge below kappa 0.6 against human labels, and a dashboard shows cost per successful task', time: '2 h' },
        { name: '8. Retrieval tier ops', proves: 'Hybrid search (BM25 + vector, RRF) plus a cross-encoder reranker beats vector-only on recall@10 for a labelled query set with error codes; a document edit shows up in answers within minutes through CDC; a re-embed builds a new index and switches the alias with no downtime; tenant B never retrieves a tenant A chunk', time: '3 h' }
      ],
      checkpoint: [
        'Explain why 200 eval cases miss a 5-point drop, why ~690 is the unpaired size, and how the discordant rate sets the paired (McNemar) size.',
        'Give the 30-team gateway system design out loud in 35 minutes.',
        'Pass all 4 Milestone 7 tests (Budget, Fallback, Trace, Gate).',
        'Argue self-hosted vLLM vs AWS Bedrock / Microsoft Foundry / Gemini Enterprise Agent Platform for one workload: residency, break-even, quotas, on-call.',
        'Explain direct vs indirect prompt injection and the layered defense (classifiers on tool output, allow-list, audience-bound tokens, human approval) for one agent that reads email.',
        'Explain how you would trust an LLM judge in a CI gate: human labels, Cohen kappa >= 0.6, a pinned dataset hash, and the paired CI of the difference.',
        'Explain how you re-embed a 30-tenant index onto a new embedding model without downtime (new index, recall@10 check on the labelled query set, alias switch, rollback) and why hybrid search plus a reranker raises citation quality.'
      ]
    },
    {
      id: 'm8',
      num: 8,
      code: 'MOD 8',
      level: 'Level 9 · Regulated Audit',
      title: 'Run It Well: SLOs, Cost, Security & Compliance',
      goal: 'Define reliability promises with burn-rate alerts, attribute GPU token costs, secure the supply chain, and meet EU AI Act auditability.',
      capstonePiece: 'platform/ops/: Prometheus/Sloth burn-rate SLOs, OpenCost per-team dashboard, Cosign + Kyverno + SBOM, safetensors policy',
      repoFolder: 'platform/ops/',
      keyTakeaways: [
        'SLI (user-felt ratio: TTFT <1s, non-5xx) -> SLO (target over 30d window) -> Error Budget (99.9% = 0.1% * 43,200 min = 43.2 min; 99.5% on 10M reqs = 50,000 failures / 216 min outage).',
        'Multi-window burn-rate alerts (Google SRE / Sloth): Burn rate 1 uses budget in 30d (720h). Page: 14.4x over 1h (5m confirm, 2% gone) and 6x over 6h (30m confirm, 5% gone). Ticket: 3x over 24h (2h confirm) or 1x over 3d (6h confirm, 10% gone).',
        'Cost & Billing: OpenCost + gateway tokens. Reservation billing for training/dedicated; token billing for shared serving. 5 savings levers in order: (1) Right-size/quantize, (2) Fuller batches, (3) Scale idle down, (4) Spot training, (5) Prefix caching.',
        'Capacity planning: replicas = ceil(peak / goodput * 1.25) + 1 (25% headroom, rounded up, then +1 spare for failure). Monthly cost = replicas * GPUs/rep * 730h * price.',
        'Supply chain & Data: Pin images by digest, scan CI, SBOM (Syft), sign (Sigstore cosign), reject unsigned (Kyverno), SLSA. Weights: trusted sources, checksums, SAFETENSORS ONLY (pickle .bin executes arbitrary code on load!). Secrets in KMS/Vault; egress NetworkPolicy; GDPR retention rules.',
        'EU AI Act basics: Provider (develops an AI system and places it on the market or puts it into service under its own name, including for internal use) vs Deployer (uses a system under its own authority). Art. 25: rebranding, substantially modifying or repurposing a high-risk system makes you its provider. GPAI models fall under their own rules (Art. 53ff): a fine-tuner becomes provider of the modified GPAI model only if the modification uses more than one third of the original training compute. Dates: in force 1 Aug 2024; GPAI provider duties apply from 2 Aug 2025 (GPAI models already on the market by 2 Aug 2027); Art. 50 transparency from 2 Aug 2026; the Digital Omnibus on AI, adopted in 2026, moved Annex III high-risk duties (including Art. 26) from 2 Aug 2026 to 2 Dec 2027 and Annex I product duties to 2 Aug 2028. Keep Request ID -> model digest, prompt version, guardrail result, eval records.'
      ],
      formulasOrCommands: [
        'budget_spent = burn_rate * window_hours / 720   # 14.4*1/720 = 2%; 6*6/720 = 5%',
        'replicas = ceil(peak / goodput * 1.25) + 1',
        'Graceful degradation order: Queue -> Route to smaller model -> Shed low-priority traffic'
      ],
      labs: [
        { name: '1. SLOs & burn-rate alerts', proves: '14.4x fast-burn alert fires & clears within minutes under 5% fault injection', time: '2 h' },
        { name: '2. Game day (3 surprise faults)', proves: 'Measure detection, diagnosis, recovery time using dashboards/runbooks only', time: '2 h' },
        { name: '3. The cost report', proves: 'OpenCost + gateway tokens -> cost/1M per model & per team + idle share', time: '2 h' },
        { name: '4. Supply chain & audit', proves: 'Kyverno rejects unsigned image; 1 query maps Request ID -> model version', time: '2 h' }
      ],
      checkpoint: [
        'Compute error budgets and derive 14.4x (2%) and 6x (5%) burn-rate alerts.',
        'Deliver the 10-team auditable multi-tenant design out loud in 40 minutes.',
        'Complete Milestone 8 deliverables: SLOs, game-day report, cost report, threat model, signed/safetensors admission & audit query.'
      ]
    },
    {
      id: 'm9',
      num: 9,
      code: 'MOD 9',
      level: 'Level 10 · 3 A.M. Blackout',
      title: 'Debugging Drills: A Method for Any Failure',
      goal: 'Diagnose any unseen platform failure methodically in under 20 minutes and score >=8/10 using the 6-step method.',
      capstonePiece: 'docs/runbook.md (all 12 drills + worked drill + L1-L8 cases) + 3 blameless postmortems + drills/ break/undo scripts',
      repoFolder: 'runbooks/ · docs/runbook.md · drills/',
      keyTakeaways: [
        'Six-Step Method: (1) Stop the bleeding (rollback/failover/scale), (2) State symptom precisely (who, since when, metric, delta), (3) Ask what changed (GitOps first), (4) Follow request path (first bad hop = cause; later = consequence), (5) One hypothesis, one test (cheapest first!), (6) Write it down (runbook + blameless postmortem).',
        '12 Official Drills: (1) Exit 137 OOM, (2) Liveness kills slow model load, (3) CUDA OOM under load / time-slicing, (4) p99 TTFT spikes queueing/long prefill, (5) 1 replica overloaded round-robin, (6) Autoscaler too late CPU/cold start, (7) GPU pod Pending, (8) Training hangs NCCL_DEBUG=INFO, (9) Fixed-time stream cut idle timeout, (10) Worse answers no errors, (11) Cost doubled overnight, (12) GPU node unhealthy DCGM XID.',
        'Worked Drill (not in the 12): 0.9% ECONNRESET gateway->vLLM -> gateway idle timeout 30s > uvicorn 5s keep-alive -> tcpdump server FIN then client sends -> RST.',
        'Scoring out of 10 (aim >=8 on unseen drills in 20 min): Symptom (0/1/2), Hypotheses ordered by cost (0/1/2), One check per hypothesis (0/1/2), Confirmed fix (0/1/2), Prevention runbook+test+alert (0/1/2).',
        'Blameless postmortem asks what in the SYSTEM allowed the failure, never who to blame, and ends with owned, dated action items.'
      ],
      formulasOrCommands: [
        '6 Steps: Stop bleeding -> Exact symptom -> What changed -> First bad hop -> 1 hypothesis/1 test -> Runbook & postmortem',
        'Score >= 8 / 10 in <= 20 min across 3 unseen blind drills'
      ],
      labs: [
        { name: 'Break & Fix all 12 drills', proves: 'Timed fix of every known failure with break/undo scripts', time: '6 h' },
        { name: 'Blind Partner/AI Drills', proves: '>= 8/10 on at least 3 unseen blind drills in <= 20 min each', time: '6 h' }
      ],
      checkpoint: [
        'Diagnose 3 unseen blind drills in under 20 min each scoring >= 8/10.',
        'Tell your hardest bug in 2 minutes using the 6-part structure with a number in every part.',
        'Complete docs/runbook.md, drills/ (>=8 break+undo scripts), 3 blameless postmortems, and score sheet.'
      ]
    },
    {
      id: 'm10',
      num: 10,
      code: 'MOD 10',
      level: 'Level 11 · SEV-0 Armageddon',
      title: 'Capstone & Job Readiness',
      goal: 'Ship a one-command rebuildable platform repo, publish a benchmarked technical write-up, and ace 45-minute system design & debugging rounds.',
      capstonePiece: 'Fresh-account rebuildable README + "Serving an open LLM on Kubernetes at X ms p99 for Y EUR per 1M tokens" write-up',
      repoFolder: 'README.md · Full Capstone Repo',
      keyTakeaways: [
        'Level 11 Finish Repo: One command rebuilds everything on a FRESH cloud account; README includes architecture diagram, request & training paths, "why X over Y" trade-offs, 2 weakest parts fixed, and honest "known limits" section.',
        'Level 11 Public Write-up: "Serving an open LLM on Kubernetes at X ms p99 for Y EUR per 1M tokens" (goal, setup, benchmark method, goodput/cost graphs, 3 settings & their cost, 1 debugging incident, next steps).',
        '45-min System Design Framework: Clarify (5m) -> Estimate w/ L3 math (10m) -> Draw (15m) -> Failure & Scale at 2x/dead node/bad release (10m) -> Trade-offs (5m).',
        'Worked 70B @ 500 concurrent users (<1s p99 TTFT, 2,000-token avg context): FP8 = 65.8 GiB on 2x H100 (TP=2) -> 134.1 GiB usable - 65.8 - 4 = 64.4 GiB KV; 320 KiB/tok (BF16 safe) -> ~211k tok -> ~105 users by memory; plan at 100 users/replica (benchmark confirms) -> ceil(500 / 100 * 1.25) + 1 = 8 replicas / 16 H100s (warm min 5).',
        'Job Market Reality: Postings ask 2-10 yrs; enter via DevOps/SRE/junior platform/working-student; business German opens Airbus/TKMS, English-only at AI labs/startups (DeepL, Mistral); optional CKA (after M2) or AWS Assoc; 1 merged PR into vLLM/llm-d/K8s.'
      ],
      formulasOrCommands: [
        'Design loop (45 min): Clarify (5m) -> Estimate (10m) -> Draw (15m) -> Failure & Scale (10m) -> Trade-offs (5m)',
        '70B FP8 @ 500 users (2,000 ctx): 64.4 GiB KV / 320 KiB = ~211k tok -> plan 100 users/replica -> ceil(500 / 100 * 1.25) + 1 = 8 replicas (16 H100s)'
      ],
      labs: [
        { name: 'Fresh-Account Rebuild Test', proves: 'Stranger rebuilds entire platform from README alone in 1 command', time: '6 h' },
        { name: '3 Timed 45-min Whiteboards', proves: '70B/500 users, 10-team/64-GPU, and 2,000-user/3-provider gateway out loud', time: '6 h' }
      ],
      checkpoint: [
        'Someone else rebuilds your platform from the README alone on a fresh account.',
        'Public benchmark write-up is published with real measured graphs and incident story.',
        'Complete all 3 course system design questions out loud with numbers in 45 min each.'
      ]
    }
  ];

  AIPE.MODULES = MODULES;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = MODULES;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
