(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var CAREER_CODEX = {
    roleOverview: {
      id: 'role-overview',
      title: 'AI Platform Engineer — Role Dossier',
      mission: 'Turn raw ML models, GPUs, and training/inference clusters into reproducible, fast, cost-efficient, auditable platforms that product teams can safely build on.',
      dayToDaySummary: 'An AI Platform Engineer owns the layers below and around models: Linux/cgroups debugging, Kubernetes & GitOps reconciliation, paper capacity sizing, GPU Operator/MIG/DCGM orchestration, vLLM/`llm-d` serving, Kueue/LoRA/MLflow training queues, 30-team AI Gateways with statistical evals & guardrails, FinOps, supply-chain security, EU AI Act lineage, and methodical 6-step on-call triage.',
      timeSplit: [
        { label: 'Model Serving & GPU Infra', pct: 35, color: 'accent' },
        { label: 'Reliability, Triage & On-Call', pct: 25, color: 'ok' },
        { label: 'LLMOps Gateway, Evals & Training', pct: 20, color: 'cyan' },
        { label: 'FinOps, Security & Architecture RFCs', pct: 20, color: 'warn' }
      ],
      responsibilities: [
        {
          title: 'Linux, Containers & GitOps Foundations',
          detail: 'Enforce nothing-exists-outside-Git rebuilds (`make down && make up`), debug exit `137` OOM/PID 1 hangs and `cpu.max` throttling, and run Calico/Cilium + Gateway API + Argo CD.'
        },
        {
          title: 'Paper Capacity & High-Speed Serving',
          detail: 'Compute VRAM/KV bounds (`GiB` vs `GB`, `128`/`320 KiB/tok`, decode ceilings, `0.67` vs `2.22 EUR/1M`) before renting; operate `vLLM` + `InferencePool` (Gateway API Inference Extension) + `llm-d` + DaemonSet pre-pulled ModelCar caches.'
        },
        {
          title: 'GPU Orchestration & Training Queues',
          detail: 'Isolate fleets via Whole GPU, `MIG` (`A100`/`H100`+), and DRA; catch `SM_ACTIVE` idle waste (`1,728 EUR/wknd`) and `XID 79`; eliminate NCCL deadlocks via **Kueue** cohorts & `54m` atomic spot checkpoints.'
        },
        {
          title: '30-Team AI Gateway, Evals & Guardrails',
          detail: 'Run `LiteLLM` / `Agent Router` (`Sep 2026`), buffer usage DB faults, enforce `~686–690 (700+)` paired eval gates, stay inside `400ms` streaming guardrail budgets, and cap MCP loops (`40 calls/req`).'
        },
        {
          title: 'FinOps, Supply Chain & EU AI Act',
          detail: 'Execute SRE burn alerts (`14.4x` & `6x` **PAGE**; `3x`/`1x` **TICKET**), **OpenCost** chargeback (`34,560 EUR`), `Syft`/`Cosign`/`Kyverno`/`safetensors`-only weights, and **EU AI Act Art. 26(6) / Art. 25** lineage.'
        },
        {
          title: '6-Step Triage & Staff Capstone Defense',
          detail: 'Score `>= 8/10` on blind 20-min partner drills (including unseen `0.9% ECONNRESET`), size `70B @ 500 users = 16 H100s` in 45 min, and rebuild portfolios on fresh cloud accounts.'
        }
      ],
      coreSkills: [
        { skill: 'Linux, Containers & Async HTTP', benchmark: 'Prove exit `137` OOM (`oom_kill`), PID 1 `SIGTERM`, `nr_throttled`, `curl -w` stages, `EMFILE` `1024`, and SSE drains.' },
        { skill: 'Kubernetes, CNI & GitOps Rebuild', benchmark: 'Configure `startupProbe`, `preStop` + `PDB`, KEDA `inflight_requests`, Cilium policies, and <30m Argo rebuilds.' },
        { skill: 'Capacity Math, GPUs & Kueue', benchmark: 'Derive KV concurrency, decode ceilings, MIG slicing, `SM_ACTIVE`, Young `54m` interval, and `13.6M` LoRA sizing on paper.' },
        { skill: 'vLLM, llm-d & MLflow Lineage', benchmark: 'Fix token-0 prefix drops (`320ms->20ms`), 6m cold starts, `GuideLLM` Goodput, and MLflow chat-template skew.' },
        { skill: 'AI Gateway, Evals & Compliance', benchmark: 'Spot `±4.2%` eval noise, size `~690` unpaired vs McNemar paired evals, build streaming chunk rails, and query 6m `Art. 26(6)` logs.' },
        { skill: 'MCP, Agents & Managed APIs', benchmark: 'Cap MCP tool-call loops, run an OpenAI-compatible gateway with provider routing and fallbacks across self-hosted vLLM and `Bedrock` / `Azure AI Foundry` / `Vertex AI`, and defend self-hosted vs managed with EU residency and per-token vs GPU-hour break-even.' },
        { skill: 'Terraform & Coding', benchmark: 'Provision GPU clusters and quotas as reviewed `Terraform` / `OpenTofu` code, and write the small Python tooling (async `httpx` clients, retries before first byte, SSE proxies) that postings test in a coding round.' },
        { skill: '6-Step Method & DACH Launch', benchmark: 'Diagnose `0.9% ECONNRESET` via `tcpdump`, prepare 3 weekly stories, bridge via SRE/working-student, ship `1 PR`.' }
      ],
      market: {
        salary: [
          { role: 'Senior AI Platform Engineer', location: 'Hamburg, Germany', minEur: 65000, maxEur: 95000, source: 'Public job posting, Hamburg', date: '2026-11' }
        ],
        salaryCaveat: 'This is a single posting, indicative only: gross yearly range, not a market average. Check current postings for your level and city.',
        roleTitles: ['AI Platform Engineer', 'LLM Platform Engineer', 'AI Inference Engineer'],
        channels: ['LinkedIn Jobs', 'StepStone', 'Xing', 'company career pages', 'open-source community channels (vLLM, llm-d and Kubernetes Slack/Discord)'],
        hiringTips: [
          'Search all three role titles: the same job is called AI Platform, LLM Platform or AI Inference Engineer depending on the company.',
          'Match your portfolio to the posting: gateway, MCP/agents, evals, managed APIs, Terraform and a coding round.',
          'Apply through company career pages as well as job boards, and keep one merged upstream PR as proof you can work in a real codebase.'
        ]
      },
      toolStack: [
        { layer: 'Foundations & K8s', oss: 'WSL2, Docker, kind/k3d, Cilium, Gateway API, Argo CD, OpenTofu, Ansible', cloud: 'AWS EKS (IRSA, VPC/NAT, S3), GKE / AKS, HCP Terraform' },
        { layer: 'Serving & Routing', oss: 'vLLM, SGLang, KServe LLMInferenceService, llm-d, NVIDIA Dynamo, TensorRT-LLM, Run:ai Model Streamer', cloud: 'Amazon Bedrock / SageMaker AI, Google Vertex AI, Azure AI Foundry' },
        { layer: 'GPUs & Training', oss: 'GPU Operator, DRA, Kueue, Kubeflow TrainJob, KubeRay, MLflow, Slurm (sbatch/squeue/srun/scancel)', cloud: 'EC2 / GCP Spot GPUs, SageMaker HyperPod, managed MLflow (SageMaker / Databricks)' },
        { layer: 'Gateway & Observability', oss: 'LiteLLM, Agent Router, OpenTelemetry GenAI, Prometheus, Sloth, Langfuse (self-hosted), OpenCost', cloud: 'Langfuse Cloud, Grafana Cloud, Datadog LLM Observability' },
        { layer: 'Evals & Supply Chain', oss: 'Promptfoo, Presidio, Syft, Sigstore Cosign, Kyverno, safetensors, SLSA provenance', cloud: 'AWS KMS / Google Cloud KMS, HCP Vault' },
        { layer: 'Benchmarks & Chaos', oss: 'vllm bench serve, GuideLLM, inference-perf, nccl-tests, tcpdump, k6 / httpx load generators', cloud: 'Grafana Cloud k6, AWS Fault Injection Service' }
      ],
      teamTopology: [
        { partner: 'ML Researchers (Devon)', interface: 'Size VRAM/KV before training, run Kueue cohorts + MLflow chat-template pins, and gate quantization/prompt evals.' },
        { partner: 'Product Managers (Elena)', interface: 'Commit realistic p95/p99 TTFT + Goodput SLOs, streaming UX (`: keep-alive`), and 10-team/30-team model aliases.' },
        { partner: 'SRE & Core Infra (Maya)', interface: 'Co-own Linux cgroups, Calico/Cilium GitOps rebuilds, KEDA, DCGM/XID 79 alerts, SRE burn rules, and 6-step War Room triage.' },
        { partner: 'Security & Audit (Lukas)', interface: 'Enforce Kyverno/`cosign`/`safetensors`, egress `NetworkPolicy`, sub-400ms rails, MCP loop caps, and EU AI Act Art. 26(6)/25 logs.' },
        { partner: 'Eng Leadership / FinOps (Priya)', interface: 'Run OpenCost utilization billing (`34,560 EUR/mo`, `0.67` vs `2.22 EUR`), fresh-account rebuild reviews, and Staff 70B board defenses.' }
      ],
      careerLadder: [
        {
          rank: 'Junior AI Platform Engineer',
          chaptersRequired: 0,
          erasRequired: 0,
          scope: 'Era 0–1 · Ground Zero Foundations & Day 1 Loft',
          focus: 'Automates `make down && make up` rebuilds, fixes PID 1/FD/throttling bugs, and runs KEDA + Gateway API GitOps.',
          signal: 'Also DACH entry route: DevOps/SRE/Junior/working-student roles (`2–10 yr` bridging; business German for Airbus/TKMS or EN AI labs).'
        },
        {
          rank: 'Mid-Level AI Platform Engineer',
          chaptersRequired: 3,
          erasRequired: 1,
          scope: 'Era 2 · The GPU Aisle (Capacity Math, GPU Pools & vLLM)',
          focus: 'Calculates GiB/KV/ceilings on paper within 20%, isolates MIG/Whole GPUs via `SM_ACTIVE`, and operates `InferencePool` + ModelCar caches.',
          signal: 'Ships `bench/capacity.py` and verified `GuideLLM` Goodput benchmarks across Era 1–2.'
        },
        {
          rank: 'Senior AI Platform Engineer',
          chaptersRequired: 6,
          erasRequired: 3,
          scope: 'Era 3–4 · Multi-Team Scale & Enterprise Governance',
          focus: 'Eliminates NCCL deadlocks via Kueue + atomic checkpoints, runs `~690` paired CI evals, streaming rails, OpenCost FinOps & EU AI Act lineage.',
          signal: 'Passes executive audit gates across training, LLMOps security, and compliance.'
        },
        {
          rank: 'Staff AI Platform Engineer',
          chaptersRequired: 10,
          erasRequired: 4,
          scope: 'Era 5 · 03:14 War Room & Staff Board Defense',
          focus: 'Scores `>= 8/10` on blind drills (`ECONNRESET`), defends `70B @ 500 = 16 H100s` in 45 min, rebuilds fresh accounts, ships public write-up & `1` OSS PR.',
          signal: 'Completes all Eras with optional CKA / AWS Associate + 3 numbered postmortem stories.'
        }
      ]
    },
    badges: [
      { id: 'reproducible-builder', name: 'Reproducible Builder', eraLabel: 'Era 0', chapter: 'Episode 0', desc: 'Built timed 1-command Git rebuilds, full VM + billing guards, and 5-folder notes habit.' },
      { id: 'linux-foundation', name: 'Kernel-Savvy Builder', eraLabel: 'Era 0', chapter: 'Episode 1', desc: 'Fixed PID 1 SIGTERM traps, EMFILE FDs, cpu.max throttling, curl stages, and <200 MB SSE proxies.' },
      { id: 'gitops-architect', name: 'GitOps Cluster Architect', eraLabel: 'Era 1', chapter: 'Episode 2', desc: 'Deployed Gateway API (replacing Ingress NGINX), startupProbe + preStop, Cilium isolation, and Argo CD.' },
      { id: 'capacity-mathematician', name: 'Capacity Mathematician', eraLabel: 'Era 2', chapter: 'Episode 3', desc: 'Derived GiB KV concurrency, INT4/FP8 tradeoffs, decode ceilings, and 30% utilization cost penalties on paper.' },
      { id: 'gpu-orchestrator', name: 'GPU Fleet Orchestrator', eraLabel: 'Era 2', chapter: 'Episode 4', desc: 'Configured Whole/MIG isolation, DRA awareness, SM_ACTIVE idle/throttle alerts, NCCL, and XID 79 taints.' },
      { id: 'serving-architect', name: 'Serving Scale Architect', eraLabel: 'Era 2', chapter: 'Episode 5', desc: 'Operated vLLM + InferencePool / llm-d KV routing, DaemonSet pre-pulled ModelCar, and Little law 10-team sizing.' },
      { id: 'training-orchestrator', name: 'Training Queue Engineer', eraLabel: 'Era 3', chapter: 'Episode 6', desc: 'Eliminated deadlocks with Kueue cohorts, size-aware FSDP/QLoRA, Young 54m checkpoints, and MLflow templates.' },
      { id: 'llmops-guardian', name: 'LLMOps Gateway Guardian', eraLabel: 'Era 3', chapter: 'Episode 7', desc: 'Ran LiteLLM/Agent Router (Sep 2026), ~690 paired CI gates, <400ms streaming chunk rails, and MCP loop caps.' },
      { id: 'platform-governor', name: 'Platform Economics & Compliance Governor', eraLabel: 'Era 4', chapter: 'Episode 8', desc: 'Enforced 14.4x/6x PAGE alerts, OpenCost 5 levers, Syft/Cosign/Kyverno/safetensors, and EU Art. 26(6)/25 logs.' },
      { id: 'incident-commander', name: 'SEV-1 Incident Commander', eraLabel: 'Era 5', chapter: 'Episode 9', desc: 'Resolved unseen 0.9% ECONNRESET tcpdump FIN/RST race via 6-step method at >= 8/10 rubric score.' },
      { id: 'staff-capstone', name: 'Staff Platform Capstone', eraLabel: 'Era 5', chapter: 'Episode 10', desc: 'Defended 70B @ 500 users (16 H100s) in 45m, fresh-account rebuild, X ms/Y EUR post, and career launch.' },
      { id: 'trusted-leader', name: 'Trusted Cross-Team Lead', eraLabel: 'Mastery', chapter: 'Mastery', desc: 'Maintained >= 80% average Team Trust across all 5 workplace stakeholders.' },
      { id: 'zero-downtime', name: 'First-Pass Incident Ace', eraLabel: 'Mastery', chapter: 'Mastery', desc: 'Resolved the Era 5 War Room crisis cleanly with zero tech debt.' }
    ],
    entries: [
      {
        id: 'entry-ch0-bootstrap',
        chapterNum: 0,
        eraNum: 0,
        title: 'Day-0 Reproducibility & Lab Discipline',
        category: 'Setup & GitOps',
        summary: 'Nothing exists unless it is in Git and rebuilds deterministically.',
        bullets: [
          'Use WSL2 Ubuntu on Windows (or native Linux/macOS terminal), assign `>= 8 GB` RAM to Docker (16 GB laptop runs 3-node `kind`/`k3d`), and tear down/rebuild via `make down && make up` (`< 15m`, typ. `< 3m`).',
          'Request GPU quota early (with a backup cloud), rent **full VMs** (never container-only GPU offers blocking host drivers), set a `50 EUR` alert, and destroy VMs cleanly (`300-450 EUR` budget).',
          'Maintain `apps/`, `platform/`, `bench/`, `runbooks/`, `notes/`, `Makefile` and write `200-400` weekly reflection words.'
        ],
        artifactTemplate: 'git ls-tree: Makefile apps/ platform/local/kind.yaml bench/ runbooks/ notes/ | Billing Guard: 50 EUR Alert + VM Teardown'
      },
      {
        id: 'entry-ch1-linux',
        chapterNum: 1,
        eraNum: 0,
        title: 'Linux Kernel Limits & Async Proxy Checklist',
        category: 'Linux & Proxy',
        summary: 'Diagnose process/network traps with `/proc`, `cgroups v2`, and `curl -w` before guessing.',
        bullets: [
          'Decode signals `>128`: `137` (`SIGKILL`), `143` (`SIGTERM`), `130` (`SIGINT`). Eliminate PID 1 trap using exec-form `CMD`, `exec`, or `--init` (`tini`) + `--timeout-graceful-shutdown 40`.',
          'Verify OOM kills in cgroup `memory.max` (not host RAM) via `docker inspect`, `memory.events oom_kill`, and `dmesg` (never confuse reclaimable page cache); fix `EMFILE` (`1024` soft limit) via `--ulimit nofile=65536` locally or an entrypoint `ulimit -n 65536` + `exec` in Kubernetes (the Pod spec has no nofile field), and `cpu.max 50000 100000` stalls (`nr_throttled 540/600`) by keeping uvicorn workers <= `resources.limits.cpu`.',
          'Reuse one shared `httpx.AsyncClient`, send `: keep-alive` every `15s` to beat `60s` edge cuts, retry connect/`502`/`503`/`504` before first byte only, and ship non-root `@sha256` `<200 MB` Trivy-scanned images.'
        ],
        artifactTemplate: 'Exec CMD (PID 1 uvicorn, exit 0) | --ulimit nofile=65536 | Shared httpx.AsyncClient (: keep-alive 15s, pre-byte retry <=3) | <200 MB Trivy @sha256'
      },
      {
        id: 'entry-ch2-k8s',
        chapterNum: 2,
        eraNum: 1,
        title: 'Kubernetes Probes, CNI Isolation & GitOps Rebuild',
        category: 'Kubernetes',
        summary: 'Zero-error rollouts, real-signal KEDA scaling, and declarative rebuilds.',
        bullets: [
          'Expose via **Gateway API** (`Gateway` + `HTTPRoute`, replacing retired Ingress NGINX as of Mar 2026). Note scheduler places on **requests** (`7,000m / 500m = 14` pods), not real `20%` CPU.',
          'Protect slow loads with `startupProbe` (`10s * 30 = 300s`), cut traffic cleanly with `preStop: sleep 15` + `terminationGracePeriodSeconds` + `PDB`, and alert p99 via `histogram_quantile(0.99, ...)`.',
          'Enforce isolation with `Calico`/`Cilium` CNI (`NetworkPolicy`), `ResourceQuota`, `RBAC` (`can-i -> no`), scale proxies with **KEDA** (`sum(inflight_requests)` -> `4*75/50=6`), and reconcile **Terraform (EKS/IRSA/NAT/S3 or on-prem Ansible) + Helm + Argo CD**.'
        ],
        artifactTemplate: 'Gateway API HTTPRoute -> KEDA sum(inflight_requests) -> preStop sleep 15 + startupProbe 300s -> Cilium NetPol + Argo CD app-of-apps'
      },
      {
        id: 'entry-ch3-math',
        chapterNum: 3,
        eraNum: 2,
        title: 'ML Memory, KV Cache & Cost Economics Playbook',
        category: 'Capacity Math',
        summary: 'Prove concurrency, decode speed, and utilization unit costs on paper within <=20% of vLLM.',
        bullets: [
          'Convert decimal `GB` to binary `GiB` (`~7%` smaller: `24 GB = 22.35 GiB`, `* 0.9 = 20.1 GiB` usable, `- 1.5` work); separate **Prefill** (compute/TTFT) from **Decode** (memory bandwidth/ITL).',
          'Compute `8B BF16` (`15 GiB`, `128 KiB/tok` GQA `32/8` -> `~7` @ `4k`, `~3` @ `8k`, `19 tok/s` L4 / `200` H100), `8B INT4` (`3.74 GiB` -> `14.9 GiB KV` -> `~30` users @ `4k`; `FP8` KV: `~60` @ `4k`, `~30` @ `8k`), and `70B FP8 2xH100` (`134.1 GiB` usable - `65.8 GiB` -> `64.4 GiB KV`, `320 KiB/tok` -> `~52` users @ `4k`, `~95 tok/s`).',
          'Explain why adding a 2nd GPU replica never speeds up 1 user (`speculative decoding` / TP / faster GPU needed), watch **MoE** total VRAM (`140B` FP8 = `130.4 GiB` resident, decode follows the `20B` active) + **MLA**/sliding-window `config.json`, price long context (`70B` GQA = `40 GiB` of KV per `128k` request, `20 GiB` with FP8 KV), know `NVFP4` (`~0.5625 B/param`, `70B` = `~37 GiB`, Blackwell-native only), avoid `30%` idle penalties (`0.67` -> `2.22 EUR/1M`), and size full Adam training at `16 B/param` (`128 GB`).'
        ],
        artifactTemplate: 'M_weights = N*bytes | KV/tok = 2*L*kv_heads*d_head*bytes | Decode <= BW/M_weights | Cost/1M = (EUR/h / (tok/s * 3600)) * 1e6'
      },
      {
        id: 'entry-ch4-gpus',
        chapterNum: 4,
        eraNum: 2,
        title: 'GPU Operator, MIG vs Time-Slicing & DCGM Telemetry',
        category: 'GPU Infra',
        summary: 'Match CUDA drivers, isolate memory faults, and catch throttled or idle GPU fleets.',
        bullets: [
          'Align image `CUDA_VERSION` against GFD host driver labels (`550`/`12.4` driver vs `13.0` image crash; a `12.8` image runs via minor-version compat except PTX JIT / newer features). Know both `nvidia.com/gpu` device plugin and Kubernetes **DRA** (GA 2025: `ResourceClaim`, `DeviceClass`).',
          'Isolate production via **Whole GPU** or **MIG** (80 GB `A100`/`H100`: `1g.10gb` x7, `1g.20gb` x4, `2g.20gb` x3, `3g.40gb` x2, `4g.40gb` x1, `7g.80gb` x1; AMD pools (`MI300X`, ROCm, `amd.com/gpu`, `/dev/kfd`) need their own labels and taints; `H200` and Blackwell (`B200`) are MIG-capable but their profile sizes differ—unavailable on `L4`/`A10`); fence time-slicing strictly on tainted dev nodes.',
          'Catch weekend idle reservations (`8*3*72 = 1,728 EUR`) with `DCGM_FI_PROF_SM_ACTIVE < 0.05` & `FB_USED > 0`, watch `SW Power Cap` clock throttles (`nvidia-smi -q`), trace TP inside **NVLink** (`InfiniBand`/`RoCE` across hosts, `NCCL_DEBUG=INFO` `all_reduce_perf`), and auto-taint **`XID 79`**.'
        ],
        artifactTemplate: 'GPU Operator + GFD CUDA Pin -> Whole/MIG Prod + DRA -> avg(SM_ACTIVE[1h]) < 0.05 & XID 79 Auto-Taint (DCGM health / node-problem-detector) + NVLink NCCL'
      },
      {
        id: 'entry-ch5-serving',
        chapterNum: 5,
        eraNum: 2,
        title: 'Production Serving: vLLM, llm-d & Cold-Start Control',
        category: 'LLM Serving',
        summary: 'Maximize Goodput and cache locality while eliminating 6-minute cold scale-ups.',
        bullets: [
          'Tune `vLLM` flags (`--max-model-len`, `--gpu-memory-utilization`, `--max-num-seqs`, `--tensor-parallel-size`, `--quantization`, `--max-num-batched-tokens`), tune the always-on `chunked prefill` budget and keep the default-on prefix cache warm, add `LMCache` KV offload (`--kv-offloading-backend lmcache`) only for repeated long prefixes, judge speculative decoding (`EAGLE-3`/`MTP`) by acceptance rate and fall back when large batches make it compute-bound, serve MoE with expert parallelism (`--enable-expert-parallel`, all-to-all over the interconnect), and compare `SGLang`, `Ray Serve`, `NVIDIA Dynamo`, and `TensorRT-LLM`.',
          'Fix `<10%` cache hits (`320ms -> 20ms`) by removing token-0 timestamps and routing via **KServe `LLMInferenceService` + `InferencePool` from the Gateway API Inference Extension, with `llm-d` building on it** on KV locality + queue depth (+ P/D disaggregation: it controls tail ITL but does not improve throughput and adds a KV transfer; Dynamo `--router-mode kv` picks workers, NIXL moves the KV).',
          'Size via **Little\'s law** (`10 req/s * 20s = 200` -> `ceil(200 / users * 1.25) + 1` = `37` vs `10` vs `6` GPUs once evals pass; 10 teams = `35,040 EUR` 70B (`16` H100s) + `4,380 EUR` 8B (`6` L4s)), measure Goodput with `vllm bench serve` / **GuideLLM** / **inference-perf**, and beat `6m` cold pulls via warm min + DaemonSet pre-pulled **ModelCar** (noting cold uncached OCI unpack cost) / **Run:ai Streamer**.'
        ],
        artifactTemplate: 'KServe -> InferencePool (llm-d KV + Load Picker) -> vLLM (Chunked Prefill, Prefix Cache, DaemonSet Pre-Pulled ModelCar) | GuideLLM Goodput'
      },
      {
        id: 'entry-ch6-training',
        chapterNum: 6,
        eraNum: 3,
        title: 'Kueue Gang Queues, QLoRA, Young Checkpoints & MLflow',
        category: 'Training & Fine-Tuning',
        summary: 'Prevent NCCL allocation deadlocks, recover spot jobs cleanly, and guarantee template parity.',
        bullets: [
          'Eliminate partial-allocation deadlocks (`3 Running + 1 Pending`) via **Kueue** (`ClusterQueue`, `LocalQueue`, cohort borrowing `0+12 -> 8+8` & preemption, watching K8s `Workload API` alpha), **Kubeflow TrainJob**, `KubeRay`, `Kubeflow Pipelines`, and HPC **Slurm** (`sbatch`/`squeue`/`srun`/`scancel`).',
          'Pick parallelism by memory (`DDP`, `FSDP` `128 GB`/`1.1 TB`, `Tensor`/`Pipeline parallel`) or shrink to **`LoRA r=16` (`13.6M` = `0.17%` = `218 MB`)** / **`QLoRA` 4-bit** (`24 GB` 1-GPU fit, multi-LoRA vLLM).',
          'Set checkpoint period via **Young\'s formula (`~54m`, ~4% write)**, write atomically (`temp -> verify -> rename`, **keep last 3**, save on `SIGTERM`), and pin dataset, code, score & exact **`chat_template`** in **MLflow**.'
        ],
        artifactTemplate: 'Kueue Gang/Cohort -> QLoRA TrainJob (Young 54m Atomic Last-3 + SIGTERM) -> MLflow Version (chat_template) -> vLLM Multi-LoRA PR'
      },
      {
        id: 'entry-ch7-llmops',
        chapterNum: 7,
        eraNum: 3,
        title: '30-Team AI Gateway, Paired Eval Power & Streaming Rails',
        category: 'LLMOps & Safety',
        summary: 'Centralize keys, budgets, OTel traces, statistical gates, streaming guardrails, and MCP caps.',
        bullets: [
          'Operate `LiteLLM` or **Agent Router** (renamed Sep 2026) with virtual keys, model aliases, input/output/cached token caps (`180 EUR/mo` baseline -> `1.5-2x`, `80%` alert, `100%` block/downgrade), `429`/`5xx` fallbacks, PII-safe OTel/**Langfuse** spans, and **buffer usage DB faults async**.',
          'Pair exact rules + reference checks + human-calibrated LLM judges; never trust `120`-case (`±6 pts`, hides `88%->85%`) or `200`-case (`±4.2 pts` CI) noise alone—**`~686–690`** unpaired cases catch a 5-pt drop; run them **paired** pre-release (catches 3 pts if <= ~8% of cases flip, the discordant rate) + 5% canary.',
          'Fit inline regex/classifiers inside the remaining `400ms` (`1s - 600ms` model), run heavy judges async, scan outputs via **streaming lookahead chunks** (fixing `TTFT == total time`), and enforce per-session step/token caps + `tokens/req` alerts on `40-call` **MCP agent** loops.'
        ],
        artifactTemplate: 'LiteLLM / Agent Router -> Regex/Clf (35ms Inline) -> Paired 690+ CI Gate + 5% Canary -> Chunk Stream Scan + MCP Session Caps'
      },
      {
        id: 'entry-ch8-governance',
        chapterNum: 8,
        eraNum: 4,
        title: 'SRE Burn Rules, OpenCost FinOps, Supply Chain & EU AI Act',
        category: 'Governance & Audit',
        summary: 'Run reliable, fairly billed, cryptographically signed, EU-auditable clusters.',
        bullets: [
          'Enforce `99.9%` (`43.2m`) / `99.5% 10M` (`50k fails` / `216m`) budgets with Google SRE / Sloth alerts: **`14.4x / 1h` & `6x / 6h` PAGE**; **`3x / 24h` & `1x / 3d` TICKET**; degrade strictly via **Queue -> Smaller Model -> Shed Low-Priority**; size `ceil(peak/goodput) + 25% + 1 spare`.',
          'Bill `34,560 EUR/mo` (`16` GPUs, Team A `40%` = `4,608 GPU-h`) fairly via **OpenCost** (reservation for training, tokens for shared serving), fix `0.70 -> 1.40 EUR` night floors (`2` vs `8`), and execute all 5 savings levers in ranked order.',
          'Enforce digest pins, CI scans, **Syft SBOM**, **Sigstore cosign**, **Kyverno**, **SLSA**, **`safetensors` ONLY** (zero pickle `.bin` RCE), KMS/Vault secrets, egress NetPol, GDPR, and **EU AI Act Art. 26(6) (`>= 6-month` Request-ID lineage, because the People team\'s vendor CV-screening tenant is high-risk under Annex III and Kestrel is its deployer)** + **Art. 25** (rebranding, substantially modifying or repurposing the high-risk system makes Kestrel its provider); fine-tuned GPAI models fall under the GPAI rules (**Art. 53ff**): a fine-tuner becomes provider of the modified model only if it uses more than one third of the original model\'s training compute. EU AI Act Dates: in force 1 Aug 2024; GPAI provider duties apply from 2 Aug 2025 (GPAI models already on the market by 2 Aug 2027); Art. 50 transparency from 2 Aug 2026; the Digital Omnibus on AI, adopted in 2026, moved Annex III high-risk duties (including Art. 26) from 2 Aug 2026 to 2 Dec 2027 and Annex I product duties to 2 Aug 2028.'
        ],
        artifactTemplate: 'Page 14.4x/6x | Ticket 3x/1x | OpenCost (Resv/Tokens) | Syft+Cosign+Kyverno+safetensors | >=6m Request-ID Lineage (Art. 26(6) & 25)'
      },
      {
        id: 'entry-ch9-debugging',
        chapterNum: 9,
        eraNum: 5,
        title: '6-Step Debugging Method & Unseen Incident Rubric',
        category: 'Incident Command',
        summary: 'Diagnose any unseen failure systematically under 20 minutes.',
        bullets: [
          'Run the **6-Step Loop**: `(1)` Stop bleeding -> `(2)` State symptom precisely (`rate, time, scope`) -> `(3)` Check `Git` changes -> `(4)` Find first bad hop -> `(5)` One hypothesis, one cheap test (`restarts=0` -> direct call -> `tcpdump`) -> `(6)` Runbook + **blameless postmortem**.',
          'Wield all 6 layer tools (K8s `describe`/`events`/`--previous`, Linux `dmesg`/`cgroup`/`ps`/`ss`, Net `curl -w`/`tcpdump`, vLLM metrics, `nvidia-smi`/DCGM XIDs, OTel/Git) across all **12 failure drills** plus unseen bugs (`0.9% ECONNRESET`: `30s` pool > `uvicorn 5s` keep-alive -> `FIN` then `RST`).',
          'Practice `20-min` partner blind drills (`>= 8 out of 10` on the 5-dimension rubric) and lock `10s` idle-reuse CI tests + reset alerts.'
        ],
        artifactTemplate: '1.Stop Bleed -> 2.Exact Rate/Time/Scope -> 3.Git Diff -> 4.First Bad Hop -> 5.Cheap Test One-by-One -> 6.Runbook + 10s Test (8+/10)'
      },
      {
        id: 'entry-ch10-capstone',
        chapterNum: 10,
        eraNum: 5,
        title: 'Staff 70B Whiteboard Design & Portfolio Job Launch',
        category: 'Capstone & Career',
        summary: 'Fresh-account rebuild portability, public results write-up, 45-min whiteboard math, and EU market execution.',
        bullets: [
          'Execute the **45-min System Design framework** (`Clarify 5m -> Estimate 10m -> Draw 15m -> Failures 10m -> Trade-offs 5m`) on **70B FP8 @ 500 users** (`2,000` ctx -> `64.4 GiB` KV / `320 KiB` = `~211k` tok -> plan `100 users/replica` -> `ceil(500 / 100 * 1.25) + 1` = `8` replicas / **`16 H100s`**, warm min `5`).',
          'Prove 1-command rebuild on a **fresh cloud account**; compare `vLLM vs SGLang`, `Kueue vs plain Jobs`, `LiteLLM vs Agent Router`; fix 2 weak parts + write honest **"known limits"**; publish the 7-part post `"Serving open LLM on K8s at X ms p99 for Y EUR/1M"` alongside **3 numbered stories**.',
          'Navigate DACH/EU hiring (`2–10 yr` postings -> bridge via DevOps/SRE/working-student; business German -> `Airbus`/`TKMS`, English -> AI startups; optional `CKA` + `AWS Associate`; `1h/wk` drills + **1 merged PR** into `vLLM`/`llm-d`/K8s).'
        ],
        artifactTemplate: '70B@500 = 8 rep / 16 H100s (warm 5) | Fresh-Account Git Build + Known Limits | 7-Part Blog + 3 Notes Stories + 1 Merged OSS PR'
      }
    ]
  };

  AIPE.CAREER_CODEX = CAREER_CODEX;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CAREER_CODEX;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
