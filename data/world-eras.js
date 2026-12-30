(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  // Index === Era number: WORLD_ERAS[0] is Era 0 (Ground Zero), WORLD_ERAS[7] is Era 7.
  var WORLD_ERAS = [
    {
      id: 'era-0',
      num: 0,
      name: 'Ground Zero',
      subtitle: 'Bare Loft: Git, Docker, Kubernetes, vLLM & Gateway From Scratch',
      missionPurpose: 'Build the 5 bare-ground Foundations of the Kestrel AI Persistent Stack, from an empty Git repo to a streaming gateway.',
      focus: 'Git & Makefile, Docker & registry, kubeadm control plane & CNI, GPU worker & vLLM, Gateway API & curl -N',
      leadNpc: 'maya',
      activeNpcs: ['maya'],
      unlockedStations: ['s0-git', 's0-docker', 's0-k8s-cp', 's0-k8s-worker', 's0-gateway'],
      unlockedFiles: ['Makefile'],
      phoneBrief: [
        'Welcome to Kestrel AI Berlin. The loft is empty: nothing exists until you build it.',
        'Walk to each chalked Foundation and build it step by step in the shell.',
        'When all 5 Foundations are on, graduate into Era 1 with your Persistent Stack.'
      ],
      targetSummary: '5 / 5 Foundations Built · Persistent Stack Ready',
      // Canonical Stack delta (ADR-0009): key patches applied on top of the previous Era's Canonical Stack.
      canonicalStack: {
        // ADR-0005 minimal working base: the single definition the Era 0 skip path uses.
        files: {
          'Makefile': { REPO_FOLDERS: '5-folders-notes', REBUILD_CMD: 'make-down-up', CLOUD_VM: 'full-vm' },
          'platform/k8s/deployment.yaml': { ingress: 'gateway-api' }
        },
        topology: {},
        deploy: {}
      }
    },
    {
      id: 'era-1',
      num: 1,
      name: 'Day 1 Loft',
      subtitle: 'Local Lab & Linux Proxy',
      missionPurpose: "Make Kestrel AI's local lab and streaming FastAPI proxy reproducible and crash-proof before scaling Kubernetes.",
      focus: 'Reproducible Makefile & billing guard, Linux PID 1 exec form, non-root UID, ulimit -n 65536, and SSE keepalive',
      leadNpc: 'maya',
      activeNpcs: ['maya', 'priya', 'lukas'],
      unlockedStations: ['desk', 'rack', 'whiteboard', 'boardroom'],
      unlockedFiles: ['Makefile', 'apps/proxy/Dockerfile', 'platform/k8s/deployment.yaml'],
      phoneBrief: [
        'Welcome to Kestrel AI Berlin. Everything here lives in Git—no click-ops.',
        'Check the Desk shell & config files: the local lab Makefile and FastAPI proxy Dockerfile have day-1 bugs.',
        'Build & push any Dockerfile fix and bump the digest in platform/k8s/deployment.yaml, then visit Maya or Boardroom to ship Era 1.'
      ],
      targetSummary: 'Zero EMFILE/SIGTERM Crashes · Reproducible Lab · Billing Guarded',
      chapterIntro: {
        headline: 'Harden the proxy before real beta traffic hits',
        whatChanged: "Our Era 0 base is live and the first beta users are connecting. A few day-1 Linux and container defaults—shell PID 1, a 1024 FD cap, and running as root—will drop active streams under load.",
        newPieces: [
          { name: 'PID 1 & Graceful Shutdown', everyday: 'Clean shutdowns', plain: 'Run uvicorn directly as PID 1 (exec form) so SIGTERM drains active SSE streams instead of cutting them mid-response.' },
          { name: 'File Descriptors (ulimit -n)', everyday: 'Higher socket limit', plain: 'Linux defaults to 1024 open files per process; raising the soft limit prevents EMFILE crashes when hundreds of streams stay open.' },
          { name: 'Non-Root & Billing Guard', everyday: 'Least privilege & cost cap', plain: 'Drop root inside the container, pin the base image by SHA256 digest, and set a cloud billing alert before renting GPUs.' }
        ],
        flowChain: ['Era 0 Base Live', 'Harden Linux & Container', 'Rebuild & Ship Era 1'],
        firstLook: 'Open the Desk shell and run status or cat Makefile / apps/proxy/Dockerfile to see what needs fixing.',
        arrivalLines: [
          { npc: 'maya', mood: 'pleased', text: 'Welcome to the live floor, {player}. Our Era 0 stack is up and our first beta users are connecting.' },
          { npc: 'maya', mood: 'calm', text: 'Before we scale, let us fix a few day-1 Linux and container traps—PID 1 signals, file descriptor limits, and billing guards. Meet me at the Desk.' }
        ]
      },
      // Canonical Stack delta (ADR-0009): key patches applied on top of the previous Era's Canonical Stack.
      canonicalStack: {
        files: {
          'apps/proxy/Dockerfile': { ENTRYPOINT_FORM: 'exec', NOFILE_SOFT_LIMIT: '65536' }
        },
        topology: {},
        deploy: {}
      }
    },
    {
      id: 'era-2',
      num: 2,
      name: 'Cluster & GitOps',
      subtitle: 'Kubernetes Lifecycle, CNI, Argo CD & Terraform',
      missionPurpose: 'Harden Kubernetes probes, drains, cgroups, KEDA autoscaling, Cilium isolation, Argo CD GitOps, and cloud Terraform.',
      focus: 'CPU cgroups vs workers, startupProbe & preStop/PDB drains, KEDA in-flight scaling, Gateway API, Cilium & Argo CD',
      leadNpc: 'maya',
      activeNpcs: ['maya', 'priya', 'lukas'],
      unlockedStations: ['desk', 'rack', 'whiteboard', 'boardroom'],
      unlockedFiles: ['Makefile', 'apps/proxy/Dockerfile', 'platform/k8s/deployment.yaml', 'platform/terraform/main.tf'],
      phoneBrief: [
        'Your proxy container is solid—now 500 beta users are hitting Kubernetes and cloud infra.',
        'Fix platform/k8s/deployment.yaml (cgroups, probes, PDB, KEDA, Cilium, Argo CD) and reconcile platform/terraform/main.tf.',
        'Watch your Error Budget and Rack Topology, then visit Maya or Boardroom to ship Era 2.'
      ],
      targetSummary: 'TTFT <= 450ms · Zero 502s · 100% GitOps Parity · Terraform Clean',
      chapterIntro: {
        headline: '500 beta users are hitting Kubernetes and Terraform',
        whatChanged: "The proxy container is solid, and now 500 beta users are hitting the cluster. Without real startup probes, preStop drains, and GitOps sync, every rollout drops requests with 502s.",
        newPieces: [
          { name: 'Probes, Drains & PDB', everyday: 'Zero-drop rollouts', plain: 'Give pods enough startupProbe time to load, sleep in preStop before SIGTERM, and enforce a PodDisruptionBudget during upgrades.' },
          { name: 'CPU Cgroups & KEDA Scaling', everyday: 'Queue-based autoscaling', plain: 'Match container CPU limits to your worker count so CFS throttling does not spike latency, and autoscale with KEDA on in-flight requests.' },
          { name: 'Cilium, Argo CD & Terraform', everyday: 'Isolation, GitOps & IaC', plain: 'Default-deny pod traffic with Cilium, reconcile manifests from Git via Argo CD, and keep cloud infra declared in Terraform.' }
        ],
        flowChain: ['500 Beta Users', 'Probes + Scaling + GitOps', 'Zero-Drop Production'],
        firstLook: 'Inspect platform/k8s/deployment.yaml and platform/terraform/main.tf from the Desk shell, and keep an eye on the Rack topology.',
        arrivalLines: [
          { npc: 'maya', mood: 'calm', text: '500 beta users are hitting the cluster now, {player}—and every deploy is dropping requests with 502s.' },
          { npc: 'lukas', mood: 'calm', text: 'Let us wire real startup probes, preStop drains, KEDA autoscaling, Cilium isolation, Argo CD GitOps, and Terraform so rollouts stop breaking live chats.' }
        ]
      },
      // Canonical Stack delta (ADR-0009): key patches applied on top of the previous Era's Canonical Stack.
      canonicalStack: {
        // CPU limit 4 + workers 2 clears e1-cgroup; leaves optional hardening open for later faults.
        files: {
          'platform/k8s/deployment.yaml': { cpu_limit_cores: '4', proxy_workers: '2', startupProbe_sec: '300', preStop_sleep_sec: '15', pdb_min_available: '1' }
        },
        topology: {},
        deploy: {}
      }
    },
    {
      id: 'era-3',
      num: 3,
      name: 'The GPU Aisle',
      subtitle: 'Capacity Math, GPU Isolation & vLLM / llm-d',
      missionPurpose: 'Size GPU memory on paper, isolate multi-tenant GPUs safely, and eliminate slow TTFT and cold starts on vLLM.',
      focus: 'VRAM/KV sizing (GiB vs GB), MIG/XID 79/SM_ACTIVE, PagedAttention, llm-d KV routing & ModelCar',
      leadNpc: 'devon',
      activeNpcs: ['maya', 'devon', 'priya', 'lukas'],
      unlockedStations: ['desk', 'rack', 'whiteboard', 'boardroom'],
      unlockedFiles: [
        'Makefile',
        'apps/proxy/Dockerfile',
        'platform/k8s/deployment.yaml',
        'platform/terraform/main.tf',
        'platform/gpu/fleet.yaml'
      ],
      phoneBrief: [
        'Kestrel just bolted 24 GB L4 + 80 GB H100 racks onto your live Era 2 cluster.',
        'Your old Era 1–2 configs are still running underneath! Now platform/gpu/fleet.yaml needs INT4+FP8 KV math, MIG, GFD pins, SM_ACTIVE alerts, XID 79 handling, and llm-d + ModelCar.',
        'Watch for recurring Era 1–2/GPU faults—check nvidia-smi, dcgmi dmon, and the Whiteboard sticky notes.'
      ],
      targetSummary: 'TTFT <= 750ms · ITL <= 48ms · Cold Start <= 40s · Hardware MIG Isolated',
      chapterIntro: {
        headline: 'H100 and L4 GPU racks are now on the cluster',
        whatChanged: "We just bolted 24 GB L4 and 80 GB H100 racks onto the live Era 2 cluster. Now we need to size VRAM and KV cache on paper, isolate multi-tenant GPUs cleanly, and bring down TTFT and cold starts.",
        newPieces: [
          { name: 'VRAM & KV Cache Math', everyday: 'Memory capacity sizing', plain: 'Model weights sit permanently in VRAM while each active session consumes KV cache; INT4 weights and FP8 KV cache fit far more concurrent users.' },
          { name: 'MIG Isolation & XID 79', everyday: 'Hardware fault isolation', plain: 'Partition H100s with hardware MIG slices instead of time-slicing tenants, and auto-taint any GPU that throws an XID 79 bus error.' },
          { name: 'llm-d KV Routing & ModelCar', everyday: 'Prefix cache & fast boot', plain: 'Route repeat prefixes to the worker that already holds their KV cache, and stream weights via ModelCar to keep cold starts under 40s.' }
        ],
        flowChain: ['GPU Racks Online', 'Size VRAM + Isolate MIG', 'Fast Low-Latency vLLM'],
        firstLook: 'Run nvidia-smi and dcgmi dmon in the Desk shell, then check platform/gpu/fleet.yaml and the Whiteboard sticky notes.',
        arrivalLines: [
          { npc: 'devon', mood: 'pleased', text: 'Big milestone, {player}—we just bolted 24 GB L4 and 80 GB H100 racks onto the cluster.' },
          { npc: 'devon', mood: 'calm', text: 'GPUs are expensive and unforgiving: let us size VRAM and KV cache, isolate tenants with MIG, handle XID 79 faults, and cut vLLM cold starts.' }
        ]
      },
      // Canonical Stack delta (ADR-0009): key patches applied on top of the previous Era's Canonical Stack.
      canonicalStack: {
        // GPU-2 is never cordoned, so the XID 79 fault can still return.
        files: {
          'platform/gpu/fleet.yaml': {
            l4_quantization: 'int4',
            gpu_isolation: 'mig',
            l4_isolation: 'whole',
            xid79_action: 'auto-taint',
            prompt_layout: 'static-first',
            max_num_batched_tokens: '2048',
            routing_pool: 'llmd-kv-aware'
          }
        },
        topology: {},
        deploy: {}
      }
    },
    {
      id: 'era-4',
      num: 4,
      name: 'Distributed Training',
      subtitle: 'Kueue Gang Scheduling, QLoRA, Young Checkpoints & MLflow',
      missionPurpose: 'Run shared LoRA fine-tuning jobs on the GPU Aisle without NCCL deadlocks, lost spot progress, or chat_template skew.',
      focus: 'Kueue gang scheduling, FSDP + QLoRA r=16, Young 54m atomic checkpoints, and MLflow chat_template SHA pins',
      leadNpc: 'devon',
      activeNpcs: ['maya', 'devon', 'priya', 'lukas'],
      unlockedStations: ['desk', 'rack', 'whiteboard', 'boardroom'],
      unlockedFiles: [
        'Makefile',
        'apps/proxy/Dockerfile',
        'platform/k8s/deployment.yaml',
        'platform/terraform/main.tf',
        'platform/gpu/fleet.yaml',
        'platform/train/kueue-mlflow.yaml'
      ],
      phoneBrief: [
        'Devon is launching distributed LoRA fine-tuning jobs alongside live inference on your GPU Aisle.',
        'Fix platform/train/kueue-mlflow.yaml: Kueue gang scheduling, QLoRA, Young 54m atomic-last3 checkpoints, and MLflow chat_template pins.',
        'All earlier Era 1–3 layers stay live and can fail if stressed!'
      ],
      targetSummary: '0 Training Deadlocks · Atomic 54m Checkpoints · Template Parity Locked',
      chapterIntro: {
        headline: 'Sharing the GPU aisle with distributed LoRA training',
        whatChanged: "I'm launching distributed LoRA fine-tuning jobs on the same GPU aisle serving live beta traffic. Best-effort scheduling deadlocks NCCL, spot pre-emptions wipe progress, and template skew breaks serving.",
        newPieces: [
          { name: 'Kueue Gang Scheduling', everyday: 'All-or-nothing GPU alloc', plain: 'Distributed training requires all GPUs at once—holding partial GPUs while waiting for the rest deadlocks the entire queue.' },
          { name: 'QLoRA & Young Checkpoints', everyday: 'Spot-safe checkpointing', plain: "Train compact LoRA adapters with FSDP + QLoRA, and write atomic checkpoints on Young's ~54-minute cadence so spot reclaims never corrupt state." },
          { name: 'MLflow Chat Template Pin', everyday: 'Tokenizer parity', plain: 'Pin the exact chat_template SHA from training in MLflow so vLLM never emits garbled tokens or misses stop markers.' }
        ],
        flowChain: ['Shared GPU Aisle', 'Gang Schedule + Atomic Saves', 'Clean Tuned Model'],
        firstLook: 'Run kubectl get workloads and mlflow inspect in the Desk shell, then open platform/train/kueue-mlflow.yaml.',
        arrivalLines: [
          { npc: 'devon', mood: 'calm', text: 'We are launching shared LoRA fine-tuning jobs on the same GPU aisle that serves live beta chat, {player}.' },
          { npc: 'devon', mood: 'calm', text: 'Let us configure Kueue gang scheduling to avoid deadlocks, Young ~54m atomic checkpoints for spot reclaims, and MLflow template pins.' }
        ]
      },
      // Canonical Stack delta (ADR-0009): key patches applied on top of the previous Era's Canonical Stack.
      canonicalStack: {
        // Young checkpointing left at defaults, so the spot-preemption fault can still return.
        files: {
          'platform/train/kueue-mlflow.yaml': { queue_scheduler: 'kueue-gang', chat_template_pin: 'mlflow-sha-pin' }
        },
        topology: {},
        deploy: {}
      }
    },
    {
      id: 'era-5',
      num: 5,
      name: '30-Team AI Gateway',
      subtitle: 'Multi-Provider Gateway, Evals, Streaming Rails, MCP & RAG',
      missionPurpose: 'Scale to 30 product teams with paired CI evals, <400ms streaming rails, bounded MCP agents, and multi-tenant hybrid RAG.',
      focus: 'LiteLLM/Agent Router, 690+ paired CI evals, 400ms chunk rails, MCP allow-lists, OTel tracing, and hybrid RAG + ACLs',
      leadNpc: 'elena',
      activeNpcs: ['maya', 'devon', 'elena', 'priya', 'lukas'],
      unlockedStations: ['desk', 'rack', 'whiteboard', 'boardroom'],
      unlockedFiles: [
        'Makefile',
        'apps/proxy/Dockerfile',
        'platform/k8s/deployment.yaml',
        'platform/terraform/main.tf',
        'platform/gpu/fleet.yaml',
        'platform/train/kueue-mlflow.yaml',
        'platform/llmops/gateway.yaml',
        'platform/rag/retrieval.yaml'
      ],
      phoneBrief: [
        '30 product teams and Elena just launched on top of your live GPU Aisle and training cluster.',
        'Fix platform/llmops/gateway.yaml and platform/rag/retrieval.yaml: async usage DB, ~690 paired CI gates, <400ms chunk rails, MCP caps/auth, OTel traces, and hybrid RAG.',
        'All earlier Era 1–4 layers stay live and can fail if stressed!'
      ],
      targetSummary: 'TTFT <= 900ms (inc. rails) · >= 686 Paired Eval · MCP Capped · Hybrid RAG',
      chapterIntro: {
        headline: '30 product teams, MCP agents, and hybrid RAG',
        whatChanged: "I just onboarded 30 product teams onto our shared AI Gateway with tool-calling MCP agents and company-wide RAG. Unbounded agent loops, full-buffer rails, and uncalibrated evals break fast at this scale.",
        newPieces: [
          { name: 'AI Gateway & Paired Evals', everyday: 'Async metering & CI gates', plain: 'Buffer usage writes asynchronously so threads never block, and gate prompt changes with ~690 paired eval cases calibrated against human labels.' },
          { name: 'Streaming Rails & OTel Traces', everyday: 'Low-latency safety & tracing', plain: 'Evaluate output guardrails in fast 400ms chunks to protect TTFT, and propagate W3C traceparent headers across every hop.' },
          { name: 'MCP Guardrails & Hybrid RAG', everyday: 'Scoped tools & tenant ACLs', plain: 'Bound agent step counts with per-user OAuth scopes and human approval on risky tools, and pair BM25 + vector search with pre-filtered tenant ACLs.' }
        ],
        flowChain: ['30 Teams + Agents', 'Gateway + Evals + Hybrid RAG', 'Safe Multi-Team AI'],
        firstLook: 'Check platform/llmops/gateway.yaml and platform/rag/retrieval.yaml in the Desk shell, and ask Elena or Lukas if any rule is unfamiliar.',
        arrivalLines: [
          { npc: 'elena', mood: 'pleased', text: '30 product teams just joined our shared AI Gateway, {player}—with tool-calling MCP agents and company-wide RAG search.' },
          { npc: 'lukas', mood: 'calm', text: 'At this scale we need paired CI eval gates, fast 400ms streaming guardrails, scoped MCP permissions, OTel traces, and tenant-safe hybrid RAG.' }
        ]
      },
      // Canonical Stack delta (ADR-0009): key patches applied on top of the previous Era's Canonical Stack.
      canonicalStack: {
        files: {
          'platform/llmops/gateway.yaml': {
            gateway_usage_db: 'async-buffer',
            output_guardrail: 'chunk-400ms',
            mcp_max_steps: '8',
            team_budget_cap_eur: '300',
            cache_key_scope: 'tenant-model-prompt',
            provider_fallback: 'ordered-before-first-byte',
            rate_limit_unit: 'tokens-per-key',
            key_revoke_max_hours: '4',
            key_rotation_days: '60',
            mcp_tool_policy: 'allow-list',
            mcp_token_scope: 'per-user-audience',
            risky_tool_approval: 'human',
            tool_output_guard: 'classifier',
            agent_tool_timeout_s: '30',
            trace_context: 'w3c-traceparent',
            eval_dataset_ref: 'pinned-hash',
            judge_min_kappa: '0.7'
          },
          'platform/rag/retrieval.yaml': {
            retrieval_mode: 'hybrid-bm25-vector',
            reranker: 'cross-encoder',
            index_sync: 'cdc',
            embedding_model_pin: 'pinned-version',
            acl_filter: 'pre-filter-tenant',
            recall_at_k_min: '0.9'
          }
        },
        topology: {},
        deploy: {}
      }
    },
    {
      id: 'era-6',
      num: 6,
      name: 'Enterprise Reckoning',
      subtitle: 'FinOps, Burn Alerts, Supply Chain & EU AI Act',
      missionPurpose: 'Cut our 34,560 EUR/mo GPU bill, set real SRE burn alerts, block malicious pickle weights, and pass the EU AI Act audit.',
      focus: 'OpenCost 5 cost levers, 14.4x/6x PAGE & 3x/1x TICKET burn rules, Cosign/Kyverno/safetensors & EU AI Act Art. 26(6) / Art. 25',
      leadNpc: 'priya',
      activeNpcs: ['maya', 'devon', 'elena', 'priya', 'lukas'],
      unlockedStations: ['desk', 'rack', 'whiteboard', 'boardroom'],
      unlockedFiles: [
        'Makefile',
        'apps/proxy/Dockerfile',
        'platform/k8s/deployment.yaml',
        'platform/terraform/main.tf',
        'platform/gpu/fleet.yaml',
        'platform/train/kueue-mlflow.yaml',
        'platform/llmops/gateway.yaml',
        'platform/rag/retrieval.yaml',
        'platform/ops/governance.yaml'
      ],
      phoneBrief: [
        'Priya flagged a 34,560 EUR/mo bill and Lukas brought EU AI Act external auditors into Kestrel.',
        'Patch platform/ops/governance.yaml: OpenCost night scaling, multi-window SRE burn alerts (14.4x/6x PAGE, 3x/24h TICKET), Kyverno + Cosign + safetensors, and 6-month audit logs: the People team now screens job applicants with a vendor CV-screening system through our gateway, a high-risk use (Annex III), so Art. 26(6) applies to us as deployer.',
        'Watch your Phone closely—any unfixed earlier tech debt compounds Spend and Audit Risk fast.'
      ],
      targetSummary: 'Monthly <= 18,000 EUR · Security 100 · EU AI Act >= 6m Logs · Correct Burn Rules',
      chapterIntro: {
        headline: 'A 34,560 EUR/mo GPU bill and EU AI Act auditors',
        whatChanged: "Priya flagged a 34,560 EUR/mo run rate from idle overnight GPUs, and external EU AI Act auditors are reviewing our high-risk gateway traffic. We need FinOps controls, multi-window burn alerts, signed weights, and 6-month audit logs.",
        newPieces: [
          { name: 'OpenCost & Night Scaling', everyday: 'Idle GPU scale-down', plain: 'Attribute spend by namespace and scale down idle overnight replicas instead of burning 34k EUR/mo on empty shifts.' },
          { name: 'Multi-Window SRE Burn Alerts', everyday: 'Signal-to-noise paging', plain: 'Page on-call only when error budget burns fast across both short and long windows (14.4x/6x); route slow leaks (3x/1x) to tickets.' },
          { name: 'Supply Chain & EU AI Act', everyday: 'Signed weights & 6m logs', plain: 'Reject executable pickle weights in favor of safetensors, enforce Cosign signatures via Kyverno, and retain >= 6 months of Annex III audit logs.' }
        ],
        flowChain: ['High Bill + Audit', 'FinOps + Burn Rules + Compliance', 'Enterprise-Ready Platform'],
        firstLook: 'Run kubectl cost namespace and audit-log query in the Desk shell, then inspect platform/ops/governance.yaml.',
        arrivalLines: [
          { npc: 'priya', mood: 'urgent', text: 'Heads up, {player}—our overnight GPU bill just hit 34,560 EUR/mo, and external EU AI Act auditors are reviewing our logs.' },
          { npc: 'lukas', mood: 'calm', text: 'Let us wire OpenCost night scaling, multi-window SRE burn alerts, safetensors with Cosign signing, and 6-month high-risk audit retention.' }
        ]
      },
      // Canonical Stack delta (ADR-0009): key patches applied on top of the previous Era's Canonical Stack.
      canonicalStack: {
        // Cilium default-deny left undone, so the pickle-weight fault can still return.
        files: {
          'platform/ops/governance.yaml': {
            min_replicas_night: '2',
            weight_format: 'safetensors',
            admission_policy: 'kyverno-cosign',
            audit_retention_months: '6',
            art25_provider_check: 'true',
            quality_kpi: 'cost-per-successful-task'
          }
        },
        topology: {},
        deploy: {}
      }
    },
    {
      id: 'era-7',
      num: 7,
      name: '03:14 War Room & Staff Board',
      subtitle: 'Blind 0.9% ECONNRESET Outage & 70B @ 500 Defense',
      missionPurpose: 'Survive the 03:14 UTC 0.9% ECONNRESET outage using evidence-first 6-step triage and defend our 70B @ 500 Staff architecture.',
      focus: '6-step triage without wiping evidence, Gateway < Uvicorn keepalive fix, 70B@500 = 16 H100s, clean rebuild & DACH Staff launch',
      leadNpc: 'maya',
      activeNpcs: ['maya', 'devon', 'elena', 'priya', 'lukas'],
      unlockedStations: ['desk', 'rack', 'whiteboard', 'warroom', 'boardroom'],
      unlockedFiles: [
        'Makefile',
        'apps/proxy/Dockerfile',
        'platform/k8s/deployment.yaml',
        'platform/terraform/main.tf',
        'platform/gpu/fleet.yaml',
        'platform/train/kueue-mlflow.yaml',
        'platform/llmops/gateway.yaml',
        'platform/rag/retrieval.yaml',
        'platform/ops/governance.yaml',
        'platform/gateway/timeouts.yaml'
      ],
      phoneBrief: [
        'SEV-1 PAGER AT 03:14 UTC: 0.9% of all gateway requests fail randomly with ECONNRESET!',
        'DO NOT delete pods before capturing tcpdump & OTel evidence in the shell! Diagnose the Gateway-vs-Uvicorn keepalive race in platform/gateway/timeouts.yaml.',
        'Then verify 70B @ 500 concurrent users (16 H100s) and run make rebuild-fresh before meeting the Board.'
      ],
      targetSummary: '0% ECONNRESET · Evidence Intact · 16 H100 Sizing · Fresh Rebuild Verified',
      chapterIntro: {
        headline: '03:14 UTC SEV-1: 0.9% ECONNRESET & Staff Board',
        whatChanged: "A SEV-1 alert just fired at 03:14 UTC: 0.9% of gateway requests are failing with ECONNRESET. Capture tcpdump and OTel evidence BEFORE restarting any pod, fix the keepalive race, and defend our 70B @ 500 sizing.",
        newPieces: [
          { name: 'Evidence-First 6-Step Triage', everyday: 'Preserve forensic state', plain: 'Restarting pods wipes socket state—always capture tcpdump and inspect logs before mutating the cluster.' },
          { name: 'Keepalive Timeout Race', everyday: 'Pool timeout ordering', plain: 'When the Gateway holds idle connections longer than Uvicorn (30s vs 5s), new requests hit half-closed sockets; keep Gateway idle strictly below Uvicorn (4s < 5s).' },
          { name: '70B @ 500 Staff Defense', everyday: 'Capacity & clean rebuild', plain: 'Verify the 16-H100 sizing math for 500 concurrent users and prove the repo bootstraps cleanly with make rebuild-fresh.' }
        ],
        flowChain: ['03:14 SEV-1 Alert', 'Capture Evidence + Fix Race', 'Staff Board Sign-Off'],
        firstLook: 'Run tcpdump FIRST in the Desk shell to capture packet evidence, then inspect platform/gateway/timeouts.yaml.',
        arrivalLines: [
          { npc: 'maya', mood: 'urgent', text: '03:14 UTC page, {player}: 0.9% of live gateway traffic is failing randomly with ECONNRESET.' },
          { npc: 'maya', mood: 'calm', text: 'Rule number one: capture tcpdump evidence before restarting anything, fix the keepalive timeout race, verify 70B at 500 sizing, and meet the Staff Board.' }
        ]
      },
      // Canonical Stack delta (ADR-0009): key patches applied on top of the previous Era's Canonical Stack.
      canonicalStack: {
        files: {
          'platform/gateway/timeouts.yaml': { gateway_idle_timeout_sec: '4' }
        },
        topology: {},
        deploy: {}
      }
    }
  ];

  var WORLD_REPO_DEFAULTS = {
    'Makefile': [
      '# Kestrel AI Day-0 Cluster & Cost Controls',
      '# Edit values cleanly and apply changes live.',
      '# Targets: REBUILD_CMD=make-down-up, CLOUD_VM=full-vm, BILLING_ALERT_EUR=50, REPO_FOLDERS=5-folders-notes',
      'REBUILD_CMD=manual',
      'CLOUD_VM=container-only',
      'BILLING_ALERT_EUR=0',
      'REPO_FOLDERS=scripts-only',
      'NOTES_WEEKLY_WORDS=0'
    ].join('\n'),

    'apps/proxy/Dockerfile': [
      '# Kestrel Streaming FastAPI Gateway Container & cgroups',
      '# Pin a full immutable digest (BASE_IMAGE=python:3.12-slim@sha256:4c7f1a2e9b3d58f06e1a7c9d2b4f8e30a5c6d7e8f9012a3b4c5d6e7f8091a2b3), run non-root (10001), exec PID 1,',
      '# entrypoint.sh raises the soft open-files limit (NOFILE_SOFT_LIMIT >= 65536: ulimit -n, then exec uvicorn),',
      '# and the app sends a 15s SSE keepalive. CPU limit and worker count live in platform/k8s/deployment.yaml.',
      'BASE_IMAGE=python:3.12-slim',
      'RUN_USER=root',
      'ENTRYPOINT_FORM=shell',
      'NOFILE_SOFT_LIMIT=1024',
      'SSE_KEEPALIVE_SEC=0'
    ].join('\n'),

    'platform/k8s/deployment.yaml': [
      '# Kubernetes Serving & Platform Control Plane',
      '# Startup weight load needs >= 180s (300s recommended), preStop >= 10s (15s) + PDB >= 1.',
      '# Autoscale with keda-inflight (not CPU), route via gateway-api, isolate with cilium-default-deny, reconcile with argocd.',
      '# image = the proxy container, pinned by digest: bump it after docker push to ship Dockerfile changes.',
      '# cpu_limit_cores = resources.limits.cpu (>= 4); proxy_workers = WEB_CONCURRENCY uvicorn workers (<= cpu_limit_cores).',
      'image: ghcr.io/kestrel/proxy:v1@sha256:7d1e5a0c3b9f42e8a6d0c1b7e3f95a28d4c6b0e1f7a3925c8e0d4b6a1f3c7e92',
      'cpu_limit_cores: 1',
      'proxy_workers: 8',
      'startupProbe_sec: 10',
      'preStop_sleep_sec: 0',
      'pdb_min_available: 0',
      'autoscaler: cpu-hpa-70',
      'ingress: ingress-nginx',
      'network_policy: allow-all',
      'gitops_sync: manual'
    ].join('\n'),

    'platform/gpu/fleet.yaml': [
      '# Era 2: GPU Pool (24 GB L4 + 80 GB H100), DCGM, vLLM & llm-d Routing',
      '# 8B on 24GB L4 (20.1 GiB usable - 1.5 GiB act): needs int4 weights + fp8 KV cache for ~60 users at 4k (~30 at 8k).',
      '# Prod isolation: gpu_isolation (H100 pool) mig or whole; l4_isolation: whole (L4 has no MIG); driver_pin: gfd-cuda-pinned; dcgm_alert_metric: sm-active; xid79_action: auto-taint',
      '# Engine & routing (vLLM V1: prefix cache + chunked prefill always on): prompt_layout: static-first, max_num_batched_tokens >= 2048, routing_pool: llmd-kv-aware, weight_loader: modelcar-daemonset',
      'l4_quantization: bf16',
      'kv_cache_dtype: fp16',
      'gpu_isolation: time-slicing',
      'l4_isolation: time-slicing',
      'driver_pin: latest',
      'dcgm_alert_metric: gpu-util',
      'xid79_action: ignore',
      'prompt_layout: timestamp-first',
      'max_num_batched_tokens: 256',
      'routing_pool: round-robin',
      'weight_loader: hub-cold',
      'gpu_replicas_day: 6'
    ].join('\n'),

    'platform/train/kueue-mlflow.yaml': [
      '# Era 3: Distributed Training Queue, Checkpointing & Model Registry',
      '# Use kueue-gang to stop NCCL deadlocks, fsdp-qlora (13.6M LoRA params), Young interval ~54m (45-65m),',
      '# atomic-last3 checkpoint writes, and mlflow-sha-pin for chat_template parity.',
      'queue_scheduler: best-effort',
      'finetune_method: full-weights',
      'checkpoint_interval_min: 360',
      'checkpoint_write: overwrite',
      'chat_template_pin: unpinned'
    ].join('\n'),

    'platform/llmops/gateway.yaml': [
      '# Era 3: 30-Team AI Gateway, CI Evals, Streaming Rails & MCP Bounds',
      '# Async ring-buffered usage DB, >= 686 paired CI cases (690 recommended),',
      '# chunk-400ms streaming guardrail (<60ms inline), bounded mcp_max_steps (4-12), team_budget_cap_eur (250-400).',
      '# Multi-provider: cache_key_scope: tenant-model-prompt, provider_fallback: ordered-before-first-byte, rate_limit_unit: tokens-per-key,',
      '# key_revoke_max_hours <= 8 (one working day), key_rotation_days 30-90 with overlapping keys.',
      '# Agents: mcp_tool_policy: allow-list, mcp_token_scope: per-user-audience, tool_output_guard: classifier,',
      '# risky_tool_approval: human, agent_tool_timeout_s 10-120.',
      '# Observability & evals: trace_context: w3c-traceparent, eval_dataset_ref: pinned-hash, judge_min_kappa 0.6-1.0 (Cohen kappa vs human labels).',
      'gateway_usage_db: blocking-sync',
      'ci_eval_cases: 120',
      'ci_eval_mode: unpaired',
      'output_guardrail: full-buffer',
      'mcp_max_steps: 0',
      'team_budget_cap_eur: 0',
      'cache_key_scope: prompt-only',
      'provider_fallback: none',
      'rate_limit_unit: requests',
      'key_revoke_max_hours: 72',
      'key_rotation_days: 0',
      'mcp_tool_policy: allow-all',
      'mcp_token_scope: shared-admin',
      'risky_tool_approval: none',
      'tool_output_guard: none',
      'agent_tool_timeout_s: 0',
      'trace_context: none',
      'eval_dataset_ref: latest',
      'judge_min_kappa: 0'
    ].join('\n'),

    'platform/rag/retrieval.yaml': [
      '# Era 3: RAG retrieval tier (hybrid search, reranking, index freshness, re-embedding, tenant ACL, recall@k)',
      '# Hybrid: retrieval_mode: hybrid-bm25-vector (BM25 + vector fused with RRF) | reranker: cross-encoder on the top 50-100 candidates',
      '# Freshness: index_sync: cdc (change data capture) instead of a nightly batch that can fail silently',
      '# Re-embedding: embedding_model_pin: pinned-version; on a model change build a new index alongside, check recall@k, then switch the alias',
      '# Security: acl_filter: pre-filter-tenant (filter by tenant/ACL inside the search, never after top-k)',
      '# Quality: recall_at_k_min 0.8-1.0 (target 0.9) measured on a labelled query set',
      'retrieval_mode: vector-only',
      'reranker: none',
      'index_sync: nightly-batch',
      'embedding_model_pin: unpinned',
      'acl_filter: none',
      'recall_at_k_min: 0'
    ].join('\n'),

    'platform/terraform/main.tf': [
      '# Era 1: cloud infrastructure as code (simulated terraform: init -> plan -> apply; state lives in the cloud, not in this file)',
      '# Settings: gpu_pool_instance_type (g6.12xlarge, g5.12xlarge, p4d.24xlarge, p5.48xlarge) | cluster_name is read-only',
      '#   gpu_pool_min_size / gpu_pool_max_size (whole numbers 0-64, min <= max) | gpu_pool_capacity_type: on-demand | spot',
      '# Edit with: set platform/terraform/main.tf <KEY> <VALUE>, then terraform plan and terraform apply',
      'cluster_name: kestrel-ai',
      'gpu_pool_instance_type: g6.12xlarge',
      'gpu_pool_min_size: 0',
      'gpu_pool_max_size: 2',
      'gpu_pool_capacity_type: on-demand'
    ].join('\n'),

    'platform/ops/governance.yaml': [
      '# Era 4: FinOps OpenCost, SRE Multi-Window Burn Alerts, Supply Chain & EU AI Act',
      '# Night scaling floor: min_replicas_night (1-3, e.g. 2) + cost_attribution: opencost',
      '# Burn rules: page_burn_rule: 14.4x-1h-5m-or-6x-6h-30m | ticket_burn_rule: 3x-24h-2h-or-1x-3d-6h',
      '# Supply chain: weight_format: safetensors | admission_policy: kyverno-cosign',
      '# EU AI Act: the People team\'s vendor CV-screening system is high-risk (Annex III pt 4), so as deployer we keep its logs >= 6 months (Art. 26(6));',
      '#   audit_retention_months >= 6 applies to all gateway logs as internal policy | art25_provider_check: true',
      '# Online quality: quality_kpi: cost-per-successful-task (spend / tasks that succeeded, next to thumbs-down rate and input drift).',
      'min_replicas_night: 8',
      'cost_attribution: none',
      'page_burn_rule: 1m-spike',
      'ticket_burn_rule: 6x-6h',
      'weight_format: pickle-bin',
      'admission_policy: none',
      'audit_retention_months: 1',
      'art25_provider_check: false',
      'quality_kpi: none'
    ].join('\n'),

    'platform/gateway/timeouts.yaml': [
      '# Era 5: SEV-1 Keep-Alive Timeout Race, Regression Test & Staff 70B Sizing',
      '# Keep gateway_idle_timeout_sec strictly LESS than uvicorn_keepalive_sec (5s -> set gateway to 4s).',
      '# Add regression_test_10s: true, size staff_70b_h100_count to 16 (500 users / 100 per replica -> 8 replicas x 2 H100s),',
      '# and run make rebuild-fresh in the Desk terminal once your whole repo is green.',
      'gateway_idle_timeout_sec: 30',
      'uvicorn_keepalive_sec: 5',
      'regression_test_10s: false',
      'staff_70b_h100_count: 8',
      'fresh_account_rebuilt: false'
    ].join('\n')
  };

  var WORLD_RUNBOOKS = {
    'runbooks/day0-lab.md': [
      '# Day 0: Reproducible Local & Cloud Lab Rules',
      '- Use WSL2 Ubuntu (16 GB RAM, >= 8 GB assigned to Docker) + Docker + kind or k3d + kubectl + Helm + Git + Make.',
      '- Keep platform/local/kind.yaml in Git so `make down && make up` rebuilds a 3-node cluster in < 15 minutes (~2.5m typical).',
      '- Always rent FULL GPU VMs in cloud (never container-only GPU marketplaces—kernel drivers & GPU Operator need host kernel access) with a backup provider.',
      '- Set a 50 EUR billing alert and tear down idle machines; full-track spend stays ~300-450 EUR.',
      '- Maintain 5 clean repo folders (apps/, platform/, bench/, runbooks/, notes/) and write 200-400 words weekly in notes/.'
    ].join('\n'),

    'runbooks/linux-proxy.md': [
      '# Linux, Containers & Async Streaming Proxy Primitives',
      '- PID 1 & SIGTERM: Shell form `/bin/sh -c` ignores SIGTERM unless `exec` is used; always pair exec form + non-root USER 10001 + digest pinning (:tag@sha256:...).',
      '- OOM vs Exit 137: Exit code 137 = SIGKILL; check `dmesg` and cgroup `memory.events` (`oom_kill`) to confirm container memory ceiling.',
      '- File Descriptors & Async: containers inherit the runtime\'s open-files limit (containerd 2.x on systemd: soft `1024`, hard `524288`) -> `EMFILE: too many open files` under concurrency. Kubernetes has no nofile field in the Pod spec, so `entrypoint.sh` runs `ulimit -n 65536` (`NOFILE_SOFT_LIMIT`) and then `exec uvicorn`; reuse async `httpx` connection pools.',
      '- SSE Streaming: Proxy read timeouts kill quiet streams unless you send `: keep-alive` comments every ~15s and flush early headers.',
      '- CPU cgroup throttling: running `proxy_workers: 8` uvicorn workers (`WEB_CONCURRENCY`) under `cpu_limit_cores: 1` (`resources.limits.cpu` -> `cpu.max`) causes massive `nr_throttled` stalls; keep workers <= the CPU limit.'
    ].join('\n'),

    'runbooks/k8s-gitops.md': [
      '# Kubernetes Lifecycle, CNI Isolation & GitOps',
      '- Large model loads take minutes: give `startupProbe` generous headroom (e.g. `300s`) so K8s does not CrashLoopBackOff a warming container.',
      '- Pair `preStop: sleep 15s` with `PodDisruptionBudget` (`minAvailable >= 1`) so rolling upgrades drain active tokens with 0 HTTP 502s.',
      '- Scale on `KEDA inflight_requests` + KV saturation, never naive `70% CPU` HPA (GPU inference proxies use little CPU).',
      '- Replace retiring Ingress NGINX with Kubernetes Gateway API; enforce Cilium `default-deny` NetworkPolicy + ResourceQuota + RBAC per team.',
      '- Reconcile all infra via Terraform + Helm + Argo CD (< 30 min rebuild from Git).',
      '- Cloud infra lives in `platform/terraform/main.tf`: `terraform init`, then `terraform plan` (read-only diff against state), then `terraform apply` of the plan you reviewed. A plan that shows changes you did not make is drift (someone edited the cloud console): edit main.tf to keep the change or apply to revert it, then stop console edits.'
    ].join('\n'),

    'runbooks/capacity-math.md': [
      '# Memory, KV-Cache & Decode Economics Math',
      '- Binary GiB (`2^30`) vs Decimal GB (`10^9`): an 80 GB H100 holds ~74.5 GiB (~67.1 GiB usable at 0.9). A 24 GB L4 holds ~22.35 GiB (~20.1 GiB usable minus 1.5 GiB work -> ~18.6 GiB weights+KV).',
      '- KV cost per token = `2 * layers * kv_heads * head_dim * bytes` -> ~128 KiB/tok (Llama-3.1-8B GQA FP16) or ~320 KiB/tok (70B GQA FP16).',
      '- L4 8B INT4 (3.74 GiB weights -> 14.9 GiB KV): ~122k tokens -> ~30 concurrent 4k-tok users (~60 at 4k, ~30 at 8k with FP8 KV).',
      '- 70B FP8 (65.8 GiB) on 2x 80 GB H100 (134.1 GiB usable) -> 64.4 GiB KV -> ~52 users @ 4k (~211k tok) and single-request decode ceiling `2 * 3350 / 70.6 = ~95 tok/s` (batch-1 bounded by HBM bandwidth, typically 50-100 tok/s).',
      '- Inspect `config.json` before deployment (look for MoE expert params vs active params and DeepSeek MLA tiny KV vectors).',
      '- Cost math: 2x H100 at 6 EUR/h -> 0.67 EUR/1M tok at 100% (2,500 tok/s) vs 2.22 EUR/1M tok at 30% utilization. Idle 8-GPU weekend = 8 * 3 EUR * 72h = 1,728 EUR wasted.'
    ].join('\n'),

    'runbooks/gpu-operator.md': [
      '# GPUs in Kubernetes: MIG, Driver Pinning, DCGM & XID 79',
      '- Never use time-slicing in production when a single CUDA OOM/hang crashes sibling tenants: use Whole GPUs or hardware `MIG` slices (A100/H100+); reserve DRA `ResourceClaim` for explicit hardware requests.',
      '- Pin GPU Operator + GFD CUDA/driver versions alongside Kubernetes node AMI releases.',
      '- AMD pools use ROCm, not CUDA: the device plugin advertises `amd.com/gpu`, containers need `/dev/kfd` and `/dev/dri`, and vLLM ships `vllm/vllm-openai-rocm`. Taint and label AMD nodes separately so NVIDIA images never land on them.',
      '- Blackwell (`B200`) adds native FP4 (NVFP4) kernels: a 70B model drops to ~37 GiB. Hopper cannot run those kernels, so keep the quantization choice in the node-pool label, not the image.',
      '- `DCGM_FI_DEV_GPU_UTIL` only measures whether ANY kernel ran (even 1 SM or polling loop); alert on `DCGM_FI_DEV_SM_ACTIVE` + GPU power draw to catch idle 1,728 EUR weekend nodes.',
      '- Watch `XID 79` (GPU fell off bus) and NCCL collectives over `NVLink`: auto-cordon and apply `NoSchedule` taint immediately (DCGM health checks + node-problem-detector automation do this; the GPU Operator itself does not).',
      '- GPU node autoscaling: a pod Pending with `Insufficient nvidia.com/gpu` needs a new node. Karpenter (`NodePool`) or cluster-autoscaler adds it; read the autoscaler log for `InsufficientInstanceCapacity` or a quota error before retrying. In `platform/terraform/main.tf` pick another `gpu_pool_instance_type`, set `gpu_pool_capacity_type: on-demand` when spot stock is gone, and raise `gpu_pool_max_size` only if quota allows.',
      '- A new GPU node has a cold start (launch, driver, image pull, model load: often 5-10 min): keep `gpu_pool_min_size >= 1` for serving. Spot nodes get a 2-minute notice, so drain under a PodDisruptionBudget and keep on-demand capacity for the baseline.'
    ].join('\n'),

    'runbooks/serving-vllm.md': [
      '# Production LLM Serving, llm-d & OCI ModelCar',
      '- vLLM V1 runs PagedAttention, chunked prefill and prefix caching by default. Tune `--max-num-batched-tokens` and `--max-num-partial-prefills` so long prefills never starve short prompts.',
      '- Prefix-cache gotcha: dynamic request timestamps at token 0 bust prefix caches every call (`320ms` prefill vs `20ms` cached!). Put static system prompt at token 0.',
      '- Use an `InferencePool` (Gateway API Inference Extension) + Endpoint Picker, with `llm-d` building on it for `KV-aware` routing + disaggregated prefill/decode, instead of blind round-robin.',
      '- Speculative decoding (`--speculative-config` with `eagle3`, `mtp`, `ngram` or `draft_model`): a drafter proposes `num_speculative_tokens` and the target verifies them in one pass. Judge it by mean acceptance length and draft acceptance rate; it helps low-concurrency latency and fades at large batch where decode is compute-bound.',
      '- MoE models: memory follows total parameters, decode follows active parameters. Expert parallelism (`--enable-expert-parallel`) shards experts (EP = TP x DP) and adds an all-to-all per layer, so size the interconnect, not just HBM.',
      '- KV offload: `--kv-offloading-backend lmcache --kv-offloading-size <GiB>` keeps evicted KV in CPU RAM for repeated long prefixes; skip it when the hit rate is low or recompute is cheaper than the PCIe copy.',
      '- P/D disaggregation (vLLM docs: it does not improve throughput) tunes TTFT and ITL separately and controls tail ITL, at the price of a KV transfer between pools. Exhaust chunked prefill tuning first.',
      '- Little Law: `L = lambda * W` and concurrency `<= KV_pool / avg_KV`.',
      '- Replace 210-360s Hub cold starts with `OCI ModelCar` `DaemonSet` pre-pulled local node weights + warm headroom.',
      '- Measure goodput under SLO with `GuideLLM`, and design 10-team multi-LoRA sharing (`300` 70B + `200` 8B) without per-team model copies.'
    ].join('\n'),

    'runbooks/training-kueue.md': [
      '# Kueue Gang Scheduling, QLoRA, Young Formula & MLflow',
      '- BestEffort pods start partially and deadlock NCCL (`30+ min` hung GPUs). Enqueue all workers via `Kueue` gang scheduling + cohort preemption so serving takes priority cleanly.',
      '- FSDP + QLoRA `r=16` on Llama-3.1-8B trains only `13.6M` params (`~218 MB` Adam state vs `128 GB` full fine-tune).',
      '- Young formula: `sqrt(2 * save_min * MTBF_min)` -> `sqrt(2 * 2 * 720) = 54 min` checkpoint cadence! Always write atomically and keep the last 3 clean snapshots.',
      '- Never promote weights over SCP: log every run to `MLflow` with dataset digest, weights hash, and `chat_template` hash, gated by PR.'
    ].join('\n'),

    'runbooks/llmops-gateway.md': [
      '# 30-Team AI Gateway, Statistical Evals, Streaming Rails & MCP',
      '- Run `LiteLLM` + `Agent Router` (`Sep 2026` two-stage router) with async ring-buffered usage writes (DB contention must never block streaming inference).',
      '- Eval power: `200` unpaired cases give `+-4.2%` confidence noise and miss `88% -> 85%` regressions! `~686-690` unpaired cases catch a 5-pt drop; paired on the same prompts, 690 catch a 3-pt drop only if <= ~8% of cases flip (discordant rate). Gate releases on paired evals (200 for fast PR smoke checks).',
      '- Guardrails budget: `1,000ms SLO - 600ms model = 400ms` total budget! Keep regex PII + small classifier `< 60ms` inline, run output scan on `chunk` lookahead windows (never full-response buffering!), and run slow LLM-as-Judge async.',
      '- Trace with OpenTelemetry GenAI semantic conventions (redacted prompts) and cap MCP agent loops (`<= 12` steps, `1.5-2x` = `~300 EUR` monthly cap vs `180 EUR` spend).',
      '- Multi-provider routing: one OpenAI-compatible alias -> self-hosted vLLM, AWS Bedrock, Microsoft Foundry (ex Azure AI Foundry) or Gemini Enterprise Agent Platform (ex Vertex AI). `provider_fallback: ordered-before-first-byte` retries 429/5xx/timeout with jitter + `Retry-After`, then falls back down the list; never after a byte has streamed.',
      '- Limits in tokens: `rate_limit_unit: tokens-per-key` gives every virtual key its own TPM/RPM (sum <= 0.8 x provider quota) so one batch job cannot 429 every team.',
      '- Tenant separation: `cache_key_scope: tenant-model-prompt` (LiteLLM: one virtual key per tenant, `semantic_cache_scope: end_user` when one key serves many customers). A prompt-only semantic cache serves team A\'s answer to team B.',
      '- Key lifecycle: issue a team key within one working day, `key_revoke_max_hours <= 8` for leavers and leaks, `key_rotation_days` 30-90 for provider master keys with two overlapping keys.',
      '- Agents & MCP: every tool call goes through the MCP gateway with `mcp_tool_policy: allow-list` and `mcp_token_scope: per-user-audience` (OAuth 2.1, RFC 8707 audience-bound tokens; token passthrough to downstream APIs is forbidden).',
      '- Prompt injection: `tool_output_guard: classifier` (Prompt Guard 2 / Llama Guard 4) scans tool output and RAG chunks before they reach the model; `risky_tool_approval: human` for send/pay/delete/outbound calls.',
      '- Agent runtime: `agent_tool_timeout_s` 10-120 per tool call, durable execution checkpoints, one OTel span per tool call.',
      '- Tracing: `trace_context: w3c-traceparent` passes one trace-id app -> gateway -> vLLM; spans carry `gen_ai.operation.name`, `gen_ai.provider.name`, `gen_ai.request.model` / `gen_ai.response.model`, `gen_ai.usage.input_tokens` / `output_tokens` (message content opt-in only).',
      '- Eval gate: `eval_dataset_ref: pinned-hash` + frozen holdout, paired CI of the difference, and an LLM judge only when `judge_min_kappa` >= 0.6 against human labels. Agent evals: task success, tool-call correctness, pass^k.',
      '- Online: thumbs-down rate, input drift and cost per successful task (`quality_kpi: cost-per-successful-task` in governance.yaml) catch what offline evals miss.',
      '- RAG retrieval tier (`platform/rag/retrieval.yaml`): `retrieval_mode: hybrid-bm25-vector` (BM25 + vector fused with RRF) + `reranker: cross-encoder`; `index_sync: cdc` (Debezium / webhook upserts, alert on index lag) instead of a nightly batch; `embedding_model_pin: pinned-version` and re-embed into a new index, then switch the alias; `acl_filter: pre-filter-tenant` inside the vector query; `recall_at_k_min` 0.8-1.0 (recall@10 on a labelled query set) gates every index change.'
    ].join('\n'),

    'runbooks/governance-eu.md': [
      '# FinOps, Multi-Window SRE Burn Alerts, Supply Chain & EU AI Act',
      '- 5 FinOps levers (`OpenCost` team chargeback, night `minReplicas=2` schedule, tiered 8B/70B routing, INT4/prefix cache, KV-aware bin-packing) slash `34,560 EUR/mo` bills.',
      '- Multi-window SLO burn alerts: `14.4x` (1h) & `6x` (6h) -> **PAGE**; `3x` (24h) & `1x` (72h) -> **TICKET** (never misclassify 6x as ticket-only!).',
      '- Graceful degradation: shed `70B -> 8B` quantized fallback when traffic overwhelms budget.',
      '- Supply chain: `Syft` SBOM + `Cosign` immutable digest + `Kyverno` admission + `safetensors` ONLY (`.bin` pickle deserialization executes arbitrary RCE code) + egress `NetworkPolicy`.',
      '- EU AI Act: the People team screens job applicants with a vendor CV-screening system through the gateway. Employment screening is **high-risk (Annex III point 4)** and Kestrel is its **deployer**, so **Article 26(6)** requires keeping its automatically generated logs `>= 6 months` (unless other EU/national law, e.g. GDPR, says otherwise). Lukas applies the same `>= 6-month` request/model-digest/guardrail lineage floor to all gateway logs as **internal policy**; **Article 25** makes Kestrel the provider of that high-risk system if we put our name on it, substantially modify it, or change its intended purpose. Fine-tuned GPAI models are a separate question: GPAI provider duties sit in **Art. 53ff**, and under the Commission GPAI guidelines a fine-tuner becomes provider of the modified model only if the modification uses more than one third of the original model\'s training compute, with duties limited to the modification.',
      '- EU AI Act Dates: in force 1 Aug 2024; GPAI provider duties apply from 2 Aug 2025 (GPAI models already on the market by 2 Aug 2027); Art. 50 transparency from 2 Aug 2026; the Digital Omnibus on AI, adopted in 2026, moved Annex III high-risk duties (including Art. 26) from 2 Aug 2026 to 2 Dec 2027 and Annex I product duties to 2 Aug 2028.'
    ].join('\n'),

    'runbooks/triage-capstone.md': [
      '# 6-Step Triage Method, ECONNRESET Incident & Staff Capstone',
      '- 6 Steps: 1. Stop bleed (GitOps revert) -> 2. Exact symptom (who/when/rate/error) -> 3. Recent Git diff -> 4. Trace First Bad Hop (`0` restarts before `tcpdump` / direct curl!) -> 5. Minimal fix + `1` regression test -> 6. Blameless Postmortem.',
      '- Unseen ECONNRESET (`0.9%`): gateway `idle_timeout=30s` held pooled connections longer than Uvicorn `keep_alive=5s`, hitting FIN/RST races! Fix: keep gateway pool timeout `< server keepalive` (`4s < 5s`) + `10s` automated test.',
      '- Partner blind drills score `0-10` (passing Staff bar `>= 8/10`).',
      '- 45-min Whiteboard Staff Defense: `Llama-3.1-70B FP8` for `500` concurrent users (`p99 TTFT < 1s`, `2,000`-token context): 2x H100 TP=2, plan at 100 users/replica -> `ceil(500 / 100 * 1.25) + 1` = `8 replicas * 2 = 16 H100 GPUs` (warm min `5`).',
      '- Prove fresh-account rebuild (`make rebuild-fresh`), publish `7-part` metrics write-up, prep `3` postmortem stories + CKS/CKA + `1` merged OSS PR for DACH Staff roles.'
    ].join('\n')
  };

  var WHITEBOARD_NOTES = [
    [
      { title: 'PID 1 & FDs', body: 'Use `exec` form + `USER 10001` + `:tag@sha256:`. Entrypoint `ulimit -n 65536` (`NOFILE_SOFT_LIMIT`; `1024` causes `EMFILE`).' },
      { title: 'SSE & Lab Billing', body: 'Send `SSE_KEEPALIVE_SEC=15` against 60s proxy timeouts. Keep `CLOUD_VM=full-vm`, `BILLING_ALERT_EUR=50`, and `make-down-up`.' }
    ],
    [
      { title: 'CPU Cgroups & Probes', body: 'Keep `proxy_workers <= cpu_limit_cores` (`>= 4`) in deployment.yaml or hit `nr_throttled`. `startupProbe >= 180s` (300s safe).' },
      { title: 'Drains, CNI & GitOps', body: '`preStop >= 10s` + `PDB >= 1`, `KEDA` in-flight scaling, `Gateway API`, `Cilium default-deny`, `Argo CD`, and `platform/terraform/main.tf`.' }
    ],
    [
      { title: 'GiB vs GB & L4 Fit', body: '`1 GiB = 2^30 B`. 8B INT4 (`3.74 GiB`) leaves `14.9 GiB` KV on L4 (`128 KiB/tok` -> `~30` users @ `4k`; `fp8` KV: `~60` @ `4k`, `~30` @ `8k`).' },
      { title: '70B Decode & Waste', body: '2x H100 FP8 (`64.4 GiB` KV) holds `~52` users @ `4k`; decode ceiling `2 * 3350 / 70.6 = ~95 tok/s`. `30%` util = `2.22` vs `0.67 EUR/1M`; idle 8xGPU wknd = `1,728 EUR`.' },
      { title: 'MIG, SM_ACTIVE, llm-d', body: 'Prod needs `mig`/`whole` + `gfd-cuda-pinned` + `sm-active` + `auto-taint` on `XID 79`. Keep static prompt at token 0 (`320ms->20ms`) + `llmd-kv-aware` + `modelcar-daemonset`.' }
    ],
    [
      { title: 'Kueue + QLoRA + Young', body: '`kueue-gang` stops NCCL deadlocks. `fsdp-qlora` r=16 uses `13.6M` params. Young `sqrt(2*2*720) = 54m` + `atomic-last3` + `mlflow-sha-pin` `chat_template`.' }
    ],
    [
      { title: '690 Paired Eval Power', body: '`200` unpaired evals have `+-4.2%` noise and miss `-3%` drops! `686` is the unpaired size for a 5-pt drop; `>= 686` paired evals catch `-3%` while <= ~8% of cases flip (discordant rate).' },
      { title: '400ms Rail & MCP Caps', body: '`1000ms SLO - 600ms model = 400ms` budget (`chunk-400ms` streaming, `<60ms` inline, async judge). Async DB ring buffer + `mcp_max_steps` (`4-12`) + `300 EUR` team cap.' },
      { title: 'Hybrid RAG & ACLs', body: '`hybrid-bm25-vector` + `cross-encoder` reranker, `cdc` index sync, `pinned-version` embeddings, `pre-filter-tenant` ACLs, `recall_at_k_min >= 0.8`.' }
    ],
    [
      { title: 'FinOps 5 Levers', body: 'Schedule `min_replicas_night=2` (not `8`), `OpenCost` attribution, model tiering, INT4/prefix cache, KV-aware packing to slash `34,560 EUR/mo` spend.' },
      { title: 'SRE Burn Alert Math', body: '`14.4x` (1h, empties `720h` budget in `50h`) & `6x` (6h) -> **PAGE**. `3x` (24h) & `1x` (72h) -> **TICKET**.' },
      { title: 'Cosign & EU AI Act', body: 'Enforce `safetensors` only (no `.bin` pickle RCE) + `kyverno-cosign`. High-risk CV-screening tenant: retain `>= 6` months immutable logs (`Art. 26(6)`, deployer) + check `Art. 25` (rebrand, substantial modification or new purpose of that system makes us its provider). GPAI fine-tunes: `Art. 53`, provider only above one third of the original training compute.' }
    ],
    [
      { title: '0.9% ECONNRESET Race', body: 'Never `kubectl delete pod` before capturing `tcpdump`! Keep `gateway_idle_timeout_sec < uvicorn_keepalive_sec` (`4 < 5s`) + `regression_test_10s: true`.' },
      { title: '70B @ 500 Whiteboard', body: '2x H100 FP8, plan `100` users/replica at `2,000` ctx -> `ceil(500 / 100 * 1.25) + 1` = `8 replicas * 2 = 16 H100 GPUs` in `45 min`.' },
      { title: 'Fresh Account Proof', body: 'Run `make rebuild-fresh` in Desk shell once all 10 repo files are green to prove clean-account reproducibility for the Board.' }
    ]
  ];

  // One canonical range per config key: issue rules, recurring-fault resolvers and hint text all read it.
  var WORLD_THRESHOLDS = {
    checkpoint_interval_min: { min: 45, max: 65, target: 54 },
    mcp_max_steps: { min: 4, max: 12, target: 8 },
    team_budget_cap_eur: { min: 250, max: 400, target: 300 },
    cpu_limit_cores: { min: 4, target: 4 },
    preStop_sleep_sec: { min: 10, target: 15 },
    key_revoke_max_hours: { min: 1, max: 8, target: 4 },
    key_rotation_days: { min: 30, max: 90, target: 60 },
    agent_tool_timeout_s: { min: 10, max: 120, target: 30 },
    judge_min_kappa: { min: 0.6, max: 1, target: 0.7 },
    recall_at_k_min: { min: 0.8, max: 1, target: 0.9 }
  };

  function withinThreshold(key, value) {
    var t = WORLD_THRESHOLDS[key];
    var n = Number(value);
    if (!t || !isFinite(n)) return false;
    return n >= t.min && (t.max == null || n <= t.max);
  }

  var RECURRING_FAULTS = [
    {
      id: 'fault-oom137',
      minEra: 2,
      title: 'Proxy Pod Exit 137 (OOMKilled / Unbounded FD Leak)',
      ownerNpc: 'maya',
      fileHint: 'apps/proxy/Dockerfile',
      phoneAlert: 'ALERT [Maya · Proxy]: worker pod hit exit 137 & FD spike (`ulimit -n` / worker-vs-CPU-limit contention). Inspect `kubectl describe pod proxy` & `dmesg`!',
      symptom: 'The proxy pod ran out of memory and restarted, cutting off every reply it was streaming.',
      shellSymptom: 'pod/llm-proxy-7d9c restarted: Reason=OOMKilled ExitCode=137 (oom_kill=1), open_fds=1024 EMFILE, nr_throttled=412',
      fixHint: 'Patch apps/proxy/Dockerfile (`NOFILE_SOFT_LIMIT=65536`, `ENTRYPOINT_FORM=exec`, `RUN_USER=10001`) and platform/k8s/deployment.yaml (`cpu_limit_cores >= 4`, `proxy_workers <= cpu_limit_cores`).',
      isResolved: function (p) {
        var df = p['apps/proxy/Dockerfile'] || {};
        var k8s = p['platform/k8s/deployment.yaml'] || {};
        return Number(df.NOFILE_SOFT_LIMIT) >= 65536 && withinThreshold('cpu_limit_cores', k8s.cpu_limit_cores) && Number(k8s.proxy_workers) <= Number(k8s.cpu_limit_cores) && df.ENTRYPOINT_FORM === 'exec';
      }
    },
    {
      id: 'fault-xid79',
      minEra: 3,
      title: 'GPU-2 XID 79 Bus Fault Stalling Inference',
      ownerNpc: 'maya',
      fileHint: 'platform/gpu/fleet.yaml',
      phoneAlert: 'SEV-2 [Maya · GPU Aisle]: `XID 79` detected on `gpu-2`! Requests still route to wedged GPU until cordoned/tainted and `xid79_action: auto-taint` set.',
      symptom: 'Requests sent to gpu-2 time out because the GPU has dropped off the bus.',
      shellSymptom: 'NVRM: Xid (PCI:0000:86:00): 79, GPU has fallen off the bus on node gpu-2! Inference timeouts spiking.',
      fixHint: 'Run `kubectl taint nodes gpu-2 hardware=xid79:NoSchedule` (or Cordon GPU-2 in Rack Topology) AND set `xid79_action: auto-taint` in `platform/gpu/fleet.yaml`.',
      isResolved: function (p, w) {
        var gf = p['platform/gpu/fleet.yaml'] || {};
        return gf.xid79_action === 'auto-taint' && !!(w && w.topology && w.topology.gpu2Cordoned);
      }
    },
    {
      id: 'fault-prefix-drop',
      minEra: 4,
      title: 'Prefix Cache Eviction Storm (320ms Prefill Spike)',
      ownerNpc: 'elena',
      fileHint: 'platform/gpu/fleet.yaml',
      phoneAlert: 'SLACK [Elena · Product]: Chat TTFT regressed from 20ms to 320ms prefill! Dynamic timestamp busted token-0 prefix cache + round-robin missed hot KV.',
      symptom: 'Chat replies start later: the prefix cache hit rate fell to 4%, so almost every prompt is processed from scratch.',
      shellSymptom: 'vllm:prefix_cache_hit_rate=0.04 (expected >= 0.78), prefill_ms=320, round_robin skipping warm KV node',
      fixHint: 'Move the static system prompt to token 0 (`prompt_layout: static-first`) and route with `routing_pool: llmd-kv-aware` in `platform/gpu/fleet.yaml` (or Rack Topology).',
      isResolved: function (p) {
        var gf = p['platform/gpu/fleet.yaml'] || {};
        return gf.prompt_layout === 'static-first' && gf.routing_pool === 'llmd-kv-aware';
      }
    },
    {
      id: 'fault-spot-preempt',
      minEra: 4,
      title: 'Spot GPU Preemption Lost 5 Hours of Fine-Tuning',
      ownerNpc: 'devon',
      fileHint: 'platform/train/kueue-mlflow.yaml',
      phoneAlert: 'SLACK [Devon · ML]: Spot node reclaimed mid-run and corrupt `checkpoint_write: overwrite` lost 5h of LoRA progress!',
      symptom: 'The spot node was taken back mid-run and the last checkpoint is unreadable, so 5 hours of training must be redone.',
      shellSymptom: 'TrainJob qlora-8b evicted before 360m checkpoint finished — partial safetensors file unreadable.',
      fixHint: 'In `platform/train/kueue-mlflow.yaml`, tune `checkpoint_interval_min` to the Young optimum (`54`, range `45-65`) and `checkpoint_write: atomic-last3`.',
      isResolved: function (p) {
        var tr = p['platform/train/kueue-mlflow.yaml'] || {};
        return withinThreshold('checkpoint_interval_min', tr.checkpoint_interval_min) && tr.checkpoint_write === 'atomic-last3';
      }
    },
    {
      id: 'fault-mcp-loop',
      minEra: 5,
      title: 'Runaway MCP Tool-Calling Loop Tripling Team Spend',
      ownerNpc: 'priya',
      fileHint: 'platform/llmops/gateway.yaml',
      phoneAlert: 'BILLING [Priya · FinOps]: Team `support-agent` hit 3x daily spend in an unbounded MCP loop (`mcp_max_steps=0`, `team_budget_cap_eur=0`)!',
      symptom: 'One support agent run made 84 tool calls in a row without stopping, and the team is spending 3 times its usual daily amount.',
      shellSymptom: 'litellm trace: trace_id=tr-991a looped 84 sequential MCP tool calls without budget termination ($190/day burn).',
      fixHint: 'Set `mcp_max_steps: 8` (`4-12`) and `team_budget_cap_eur: 300` (`250-400`) in `platform/llmops/gateway.yaml`.',
      isResolved: function (p) {
        var gw = p['platform/llmops/gateway.yaml'] || {};
        return withinThreshold('mcp_max_steps', gw.mcp_max_steps) && withinThreshold('team_budget_cap_eur', gw.team_budget_cap_eur);
      }
    },
    {
      id: 'fault-pickle-deploy',
      minEra: 6,
      title: 'Unverified Pickle (.bin) Weight Attempted Egress Exfiltration',
      ownerNpc: 'lukas',
      fileHint: 'platform/ops/governance.yaml',
      phoneAlert: 'SECURITY [Lukas · Audit]: Unsigned community `.bin` checkpoint attempted outbound DNS/HTTP during load! Kyverno/safetensors gate missing!',
      symptom: 'A community model file tried to open a network connection while it was loading.',
      shellSymptom: 'syscall alert: python pickle.__reduce__ attempted socket connect -> blocked only because Kyverno/NetPol needed enforcement.',
      fixHint: 'Enforce `weight_format: safetensors`, `admission_policy: kyverno-cosign` in `platform/ops/governance.yaml`, and `network_policy: cilium-default-deny` in K8s.',
      isResolved: function (p) {
        var gov = p['platform/ops/governance.yaml'] || {};
        var k8s = p['platform/k8s/deployment.yaml'] || {};
        return gov.weight_format === 'safetensors' && gov.admission_policy === 'kyverno-cosign' && k8s.network_policy === 'cilium-default-deny';
      }
    }
  ];

  var CAREER_ENDINGS = {
    'staff-architect': {
      id: 'staff-architect',
      rank: 'Staff AI Platform Architect',
      badge: 'CLEAN PRODUCTION STACK',
      summary: 'Every layer from Day-1 Linux containers and Cilium GitOps through 14-H100 70B capacity sizing, EU AI Act lineage, and the 03:14 ECONNRESET race was engineered cleanly with zero lasting debt.',
      epilogue: 'Kestrel AI promotes you to Staff AI Platform Engineer. Product teams deploy faster inside strict unit economics, auditors sign off in one sitting, and your public 7-part architecture repo passes DACH Staff hiring panels effortlessly.'
    },
    'firefighter-survivor': {
      id: 'firefighter-survivor',
      rank: 'Resilient Senior Firefighter',
      badge: 'SHIPPED WITH TECH DEBT',
      summary: 'You kept Kestrel AI online through scaling spikes and the 03:14 outage, but shipped one or more Eras under technical debt compromises.',
      epilogue: 'Production stands, though Priya watches GPU margins closely and Maya booked sprint time to pay down deferred debt. Open the Timeline Tree on your Phone anytime to rewind earlier Eras and earn the clean Staff Architect ending.'
    },
    'audit-restructuring': {
      id: 'audit-restructuring',
      rank: 'Probationary Platform Rebuild Lead',
      badge: 'GOVERNANCE & RELIABILITY FREEZE',
      summary: 'Accumulated security/audit gaps, uncontained debt, destroyed incident evidence, or low team trust forced leadership to freeze new model launches.',
      epilogue: 'Lukas and Priya mandated a platform freeze until controls, evidence trails, and FinOps guardrails are brought back under SLA. Rewind via the Phone Timeline Tree to rewrite earlier Era architecture choices.'
    }
  };

  var WORLD_STATIONS = [
    { id: 'desk', label: 'DESK', sub: 'Shell & Git Repo', phoneName: 'Desk (Shell & Repo)', icon: 'terminal', overlayTitle: 'alex@kestrel:~/repo', x: 36, y: 124, w: 206, h: 146, standX: 266, standY: 252, floorBox: { x: 36, y: 126, w: 206, h: 146 } },
    { id: 'rack', label: 'GPU SERVER AISLE', sub: 'Live Topology & Nodes', phoneName: 'GPU Server Aisle (Topology)', icon: 'cpu', overlayTitle: 'GPU Server Aisle — Live Animated Topology', x: 330, y: 74, w: 300, h: 128, standX: 480, standY: 224, floorBox: { x: 326, y: 126, w: 308, h: 78 } },
    { id: 'whiteboard', label: 'GLASS WHITEBOARD', sub: 'Formulas & 45m Design', phoneName: 'Glass Whiteboard (Math)', icon: 'calculator', overlayTitle: 'Glass Whiteboard — Formulas, Blueprints & Simulators', x: 526, y: 248, w: 100, h: 82, standX: 576, standY: 362, floorBox: { x: 524, y: 298, w: 104, h: 36 } },
    { id: 'warroom', label: 'SEV-1 WAR ROOM', sub: 'Incident Labs & Chaos Drills', phoneName: 'SEV-1 War Room (Drills)', icon: 'pager', overlayTitle: 'SEV-1 War Room — Incident Labs & Fault Containment', x: 14, y: 350, w: 252, h: 206, standX: 296, standY: 424, floorBox: { x: 16, y: 422, w: 240, h: 134 } },
    { id: 'boardroom', label: 'BOARDROOM', sub: 'Era Sign-Off & Staff', phoneName: 'Boardroom (Ship Era)', icon: 'layers', overlayTitle: 'Boardroom — Era Sign-Off & Career Review', x: 688, y: 320, w: 214, h: 152, standX: 658, standY: 396, floorBox: { x: 688, y: 320, w: 214, h: 152 } }
  ];

  AIPE.WORLD_STATIONS = WORLD_STATIONS;
  AIPE.WORLD_ERAS = WORLD_ERAS;
  AIPE.WORLD_REPO_DEFAULTS = WORLD_REPO_DEFAULTS;
  AIPE.WORLD_RUNBOOKS = WORLD_RUNBOOKS;
  AIPE.WHITEBOARD_NOTES = WHITEBOARD_NOTES;
  AIPE.WORLD_THRESHOLDS = WORLD_THRESHOLDS;
  AIPE.withinThreshold = withinThreshold;
  AIPE.RECURRING_FAULTS = RECURRING_FAULTS;
  AIPE.CAREER_ENDINGS = CAREER_ENDINGS;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      WORLD_STATIONS: WORLD_STATIONS,
      WORLD_ERAS: WORLD_ERAS,
      WORLD_REPO_DEFAULTS: WORLD_REPO_DEFAULTS,
      WORLD_RUNBOOKS: WORLD_RUNBOOKS,
      WHITEBOARD_NOTES: WHITEBOARD_NOTES,
      WORLD_THRESHOLDS: WORLD_THRESHOLDS,
      withinThreshold: withinThreshold,
      RECURRING_FAULTS: RECURRING_FAULTS,
      CAREER_ENDINGS: CAREER_ENDINGS
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
