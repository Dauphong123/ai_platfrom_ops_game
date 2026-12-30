(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  function getNav() {
    if (AIPE.WorldNav) return AIPE.WorldNav;
    if (typeof require === 'function') {
      try { return require('./world-nav.js'); } catch (e) {}
    }
    return null;
  }

  var FILE_ALIASES = [
    { file: 'Makefile', keys: ['makefile', 'make', 'rebuild', 'cloud_vm', 'billing_alert', 'repo_folders', 'day0', 'day-0'] },
    { file: 'apps/proxy/Dockerfile', keys: ['dockerfile', 'proxy', 'entrypoint', 'ulimit', 'emfile', 'keepalive', 'omp_num_threads', 'run_user', 'non-root', 'nonroot'] },
    { file: 'platform/k8s/deployment.yaml', keys: ['deployment', 'deployment.yaml', 'k8s', 'kubernetes', 'startupprobe', 'prestop', 'pdb', 'keda', 'cilium', 'gateway api', 'argo'] },
    { file: 'platform/gpu/fleet.yaml', keys: ['fleet', 'fleet.yaml', 'gpu', 'vllm', 'llm-d', 'llmd', 'sm_active', 'mig', 'xid', 'xid79', 'modelcar', 'quantization', 'fp8', 'int4'] },
    { file: 'platform/train/kueue-mlflow.yaml', keys: ['kueue', 'mlflow', 'train', 'qlora', 'fsdp', 'checkpoint', 'chat_template', 'nccl', 'young'] },
    { file: 'platform/llmops/gateway.yaml', keys: ['llmops', 'gateway.yaml', 'eval', 'guardrail', 'mcp', 'async-buffer', 'litellm'] },
    { file: 'platform/ops/governance.yaml', keys: ['governance', 'opencost', 'finops', 'safetensors', 'cosign', 'kyverno', 'eu ai act', 'audit_retention', 'art25', 'burn'] },
    { file: 'platform/gateway/timeouts.yaml', keys: ['timeouts', 'timeouts.yaml', 'econnreset', 'uvicorn', 'tcpdump', '70b', 'h100'] }
  ];

  var STOP_WORDS = {
    a: 1, an: 1, and: 1, are: 1, as: 1, at: 1, be: 1, but: 1, by: 1, can: 1,
    could: 1, do: 1, does: 1, for: 1, from: 1, get: 1, got: 1, had: 1, has: 1,
    have: 1, how: 1, i: 1, if: 1, in: 1, into: 1, is: 1, it: 1, its: 1,
    just: 1, make: 1, may: 1, me: 1, my: 1, no: 1, not: 1, of: 1, on: 1,
    or: 1, our: 1, out: 1, please: 1, right: 1, see: 1, should: 1, so: 1,
    tell: 1, that: 1, the: 1, their: 1, them: 1, then: 1, there: 1, these: 1,
    they: 1, this: 1, to: 1, us: 1, was: 1, we: 1, what: 1, whats: 1, when: 1,
    where: 1, which: 1, who: 1, why: 1, will: 1, with: 1, would: 1, you: 1, your: 1
  };

  var KNOWLEDGE_TOPICS = [
    {
      id: 'k-lab-git',
      keywords: ['wsl2', 'wsl', 'kind', 'k3d', 'makefile', 'rebuild', 'reproducible', 'cloud_vm', 'full-vm', 'billing', '50', 'folders'],
      ownerNpc: 'maya',
      file: 'Makefile',
      shellCmd: 'make up',
      station: 'desk',
      answer: 'Nothing exists unless it is in Git and rebuildable via `make down && make up` in under 15 minutes. Always rent `full-vm` hosts (container-only GPUs block host NVIDIA driver installation), cap sandbox billing with `BILLING_ALERT_EUR=50`, and keep the 5-folder layout plus `notes/`.'
    },
    {
      id: 'k-exit-137',
      keywords: ['137', 'oom', 'oom_kill', 'memory', 'cgroup', 'cpu.max', 'nr_throttled', 'omp', 'proxy_workers', 'cpu_limit_cores', 'throttled'],
      ownerNpc: 'maya',
      file: 'apps/proxy/Dockerfile',
      shellCmd: 'docker inspect proxy',
      station: 'desk',
      answer: 'Exit code `137` (`128 + 9` SIGKILL) usually comes from the kernel OOM killer hitting a cgroup `memory.max` ceiling (`oom_kill > 0`), while CPU throttling spikes when `proxy_workers` (`8` uvicorn workers) exceed the cgroup `cpu.max` quota set by `resources.limits.cpu` (`cpu_limit_cores`, `1-4`). Inspect with `docker inspect proxy` and keep `proxy_workers <= cpu_limit_cores` in `platform/k8s/deployment.yaml`.'
    },
    {
      id: 'k-pid1-exec',
      keywords: ['pid', 'pid1', 'sigterm', 'entrypoint', 'exec', 'drain', 'graceful', 'uvicorn', 'shell'],
      ownerNpc: 'maya',
      file: 'apps/proxy/Dockerfile',
      shellCmd: 'docker inspect proxy',
      station: 'desk',
      answer: 'Shell-form `ENTRYPOINT`/`CMD` spawns `/bin/sh -c` as PID 1, which drops `SIGTERM` during pod drains so kubelet waits 30s and kills connections with `SIGKILL`. Use exec-form (`ENTRYPOINT_FORM=exec`) so `uvicorn` receives `SIGTERM` directly and pair with non-root `RUN_USER=10001` plus pinned `@sha256:` digests.'
    },
    {
      id: 'k-ulimit-emfile',
      keywords: ['ulimit', 'nofile', 'emfile', '1024', '65536', 'descriptor', 'descriptors', 'fd', 'socket', 'sockets'],
      ownerNpc: 'maya',
      file: 'apps/proxy/Dockerfile',
      shellCmd: 'ulimit -n',
      station: 'desk',
      answer: 'Each streaming client consumes both an inbound FD and an upstream FD. The soft `ulimit -n` of `1024` that containers inherit from containerd hits `EMFILE: Too many open files` around 500 concurrent SSE streams. Kubernetes has no nofile field in the Pod spec, so set `NOFILE_SOFT_LIMIT=65536` in `apps/proxy/Dockerfile`: `entrypoint.sh` runs `ulimit -n 65536`, then `exec uvicorn`.'
    },
    {
      id: 'k-sse-keepalive',
      keywords: ['sse', 'stream', 'streaming', 'buffering', 'keepalive', 'heartbeat', 'nginx', 'curl'],
      ownerNpc: 'elena',
      file: 'apps/proxy/Dockerfile',
      shellCmd: 'docker inspect proxy',
      station: 'desk',
      answer: 'Reverse proxies kill quiet SSE streams after 60s of reasoning silence or buffer chunks into giant blobs. Set `SSE_KEEPALIVE_SEC=15` to emit comment heartbeats every 15s and disable proxy response buffering.'
    },
    {
      id: 'k-k8s-probes',
      keywords: ['startupprobe', 'probe', 'crashloop', 'crashloopbackoff', 'prestop', 'pdb', 'poddisruptionbudget', '502', 'drain'],
      ownerNpc: 'maya',
      file: 'platform/k8s/deployment.yaml',
      shellCmd: 'kubectl describe pod proxy',
      station: 'desk',
      answer: 'LLM weights take 60-200s to load; short liveness probes kill healthy cold-starting pods into `CrashLoopBackOff`. Give `startupProbe_sec >= 180` (`300`), add `preStop_sleep_sec >= 10` (`15`) for Endpoints removal propagation, and enforce `pdb_min_available >= 1`.'
    },
    {
      id: 'k-keda-network',
      keywords: ['keda', 'autoscale', 'autoscaler', 'inflight', 'inflight_requests', 'cilium', 'gateway api', 'gitops', 'argo', 'argocd'],
      ownerNpc: 'maya',
      file: 'platform/k8s/deployment.yaml',
      shellCmd: 'kubectl get pods',
      station: 'desk',
      answer: 'Token streams stall CPU metrics around 14% while requests pile up—scale on `inflight_requests` (`KEDA`) instead of CPU! Replace stale manual `kubectl apply` drift with `gitops_sync: argocd` and enforce Gateway API + `network_policy: cilium-default-deny`.'
    },
    {
      id: 'k-kv-math',
      keywords: ['kv', 'kv_cache', 'cache', 'vram', 'l4', 'int4', 'fp8', '128', '320', 'gib', 'gb', 'concurrency', 'capacity'],
      ownerNpc: 'devon',
      file: 'platform/gpu/fleet.yaml',
      shellCmd: 'cat runbooks/capacity-math.md',
      station: 'rack',
      answer: 'Paper capacity rule: `2 * layers * kv_heads * head_dim * dtype_bytes`. Llama-3-8B KV = `128 KiB/tok` (`1 GiB` per 8k-token user) and 70B GQA = `320 KiB/tok` (`2.5 GiB` per 8k-token user). On a single `24 GB` L4 (`22.35 GiB`, `20.1 GiB` usable at 0.9), `INT4` weights (`3.74 GiB`) leave ~`14.9 GiB` KV; with `FP8` KV (`64 KiB/tok`) that is ~`60` concurrent users at 4k or ~`30` at 8k (vs ~7 at 4k in BF16). Remember `2.22 EUR` -> `0.67 EUR/1M` tokens with right-sized batching!'
    },
    {
      id: 'k-70b-h100',
      keywords: ['70b', '500', 'h100', '16', 'replicas', 'sizing', 'concurrent'],
      ownerNpc: 'priya',
      file: 'platform/gateway/timeouts.yaml',
      shellCmd: 'cat runbooks/capacity-math.md',
      station: 'whiteboard',
      answer: 'Llama-3-70B @ 500 concurrent users at 2,000-token context: FP8 weights are 65.8 GiB, so one replica is a `TP=2` pair of 80 GB H100s (134.1 GiB usable) with 64.4 GiB left for KV (`320 KiB/tok` -> ~211k tokens -> ~105 users by memory). Plan at **100 users/replica**: `ceil(500 / 100 * 1.25) + 1` = 8 replicas (25% headroom + 1 spare) = **`16` H100s**, warm min 5.'
    },
    {
      id: 'k-sm-active',
      keywords: ['sm_active', 'sm-active', 'gpu-util', 'dcgm', 'idle', '1728', '1,728', 'weekend'],
      ownerNpc: 'priya',
      file: 'platform/gpu/fleet.yaml',
      shellCmd: 'dcgmi dmon',
      station: 'desk',
      answer: 'Standard `gpu-util` stays at 98% even when one thread spins at 0.2% compute! Switch DCGM alerting to `dcgm_alert_metric: sm-active` — our weekend idle leak showed `SM_ACTIVE=0%` while wasting `1,728 EUR/weekend`.'
    },
    {
      id: 'k-gpu-isolation',
      keywords: ['mig', 'mps', 'time-slicing', 'timeslicing', 'isolation', 'multi-tenant', 'tenant', 'whole'],
      ownerNpc: 'lukas',
      file: 'platform/gpu/fleet.yaml',
      shellCmd: 'cat runbooks/gpu-operator.md',
      station: 'rack',
      answer: 'Time-slicing and basic MPS share fault domains and suffer noisy-neighbor OOMs. On the H100 pool, set `gpu_isolation: mig` (`Multi-Instance GPU`) to hard-partition compute + memory slices across tenants (or Whole GPU / DRA for full jobs). L4 has no MIG (only A100/H100/H200/Blackwell do), so set `l4_isolation: whole` for the L4 pool.'
    },
    {
      id: 'k-xid79',
      keywords: ['xid', 'xid79', '79', 'bus', 'fallen', 'gpu-2', 'cordon', 'taint', 'auto-taint'],
      ownerNpc: 'maya',
      file: 'platform/gpu/fleet.yaml',
      shellCmd: 'dmesg | grep -i xid',
      station: 'rack',
      answer: '`NVRM XID 79` means a GPU has fallen off the PCIe/NVLink bus and requires host-level intervention. Enable `xid79_action: auto-taint` in `platform/gpu/fleet.yaml` AND cordon `GPU-2` in the Rack Topology panel so Kubernetes stops scheduling pods onto the broken card.'
    },
    {
      id: 'k-vllm-llmd',
      keywords: ['prefix', 'prefix_cache', 'prompt_layout', 'chunked', 'max_num_batched_tokens', 'batched tokens', 'llm-d', 'llmd', 'vllm', 'round-robin', 'ttft', 'head-of-line'],
      ownerNpc: 'elena',
      file: 'platform/gpu/fleet.yaml',
      shellCmd: 'cat runbooks/serving-vllm.md',
      station: 'rack',
      answer: 'Naive `round-robin` routes repeated system prompts blindly across pods (causing 320ms cold prefills vs 20ms warm hits), and a timestamp at token 0 makes every prefix unique. vLLM V1 already runs prefix caching and chunked prefill; you just feed them well. Set `prompt_layout: static-first`, `max_num_batched_tokens: 2048` (256 crawls through long prefills), and `routing_pool: llmd-kv-aware`.'
    },
    {
      id: 'k-modelcar',
      keywords: ['modelcar', 'cold', 'download', 'hub', 'daemonset', 'weights', '210', '360'],
      ownerNpc: 'maya',
      file: 'platform/gpu/fleet.yaml',
      shellCmd: 'kubectl describe pod proxy',
      station: 'desk',
      answer: 'Pulling uncached 14-70B weights from external hubs takes `210-360s` per autoscaled pod. Pre-pull OCI weight artifacts onto host NVMe via `weight_loader: modelcar-daemonset` to cut cold-start latency below 40s.'
    },
    {
      id: 'k-kueue-nccl',
      keywords: ['kueue', 'gang', 'cohort', 'besteffort', 'nccl', 'deadlock', 'hang', 'preemption'],
      ownerNpc: 'devon',
      file: 'platform/train/kueue-mlflow.yaml',
      shellCmd: 'kubectl get workloads',
      station: 'desk',
      answer: 'Unscheduled BestEffort training pods hang forever in `ncclAllReduce` when only partial workers start, burning idle GPU hours. Set `queue_scheduler: kueue-gang` so all gang members admit atomically together (and preempt safely by cohort).'
    },
    {
      id: 'k-qlora-young',
      keywords: ['qlora', 'lora', 'fsdp', '13.6', '13.6m', '128', 'adam', 'young', '54', '54m', 'checkpoint', 'atomic', 'spot'],
      ownerNpc: 'devon',
      file: 'platform/train/kueue-mlflow.yaml',
      shellCmd: 'cat runbooks/training-kueue.md',
      station: 'desk',
      answer: 'Full-weight tuning requires ~128 GB Adam state, whereas `finetune_method: fsdp-qlora` tunes ~`13.6M` LoRA parameters on far smaller GPUs. Set `checkpoint_interval_min: 54` (Young\'s `sqrt(2*t*M)` formula) and `checkpoint_write: atomic-last3` so spot reclaims never corrupt checkpoints.'
    },
    {
      id: 'k-mlflow-template',
      keywords: ['mlflow', 'chat_template', 'template', 'sha', 'skew', 'garbage', 'eos'],
      ownerNpc: 'devon',
      file: 'platform/train/kueue-mlflow.yaml',
      shellCmd: 'cat runbooks/training-kueue.md',
      station: 'desk',
      answer: 'Serving a fine-tuned model with a mismatched tokenizer `chat_template` emits garbage tokens or misses EOS markers. Enforce `chat_template_pin: mlflow-sha-pin` so the exact training artifact template SHA ships with every serving deployment.'
    },
    {
      id: 'k-gateway-db-evals',
      keywords: ['eval', 'evals', '686', '690', 'paired', '4.2', 'async-buffer', 'usage', 'db', 'lock'],
      ownerNpc: 'devon',
      file: 'platform/llmops/gateway.yaml',
      shellCmd: 'cat runbooks/llmops-gateway.md',
      station: 'desk',
      answer: 'Synchronous SQL writes on token completion freeze gateway threads (`gateway_usage_db: async-buffer` fixes it). Meanwhile, 200 unpaired eval samples suffer `+/-4.2%` noise that hides real `-3%` regressions. `686` is the unpaired size for a 5-pt drop; set `ci_eval_cases >= 686` with `ci_eval_mode: paired` so 690 paired cases also catch `-3%` while <= ~8% of cases flip between versions (discordant rate).'
    },
    {
      id: 'k-guardrail-mcp',
      keywords: ['guardrail', '400ms', 'chunk', 'safety', 'mcp', 'agent', 'loop', 'steps', '300', 'cap'],
      ownerNpc: 'elena',
      file: 'platform/llmops/gateway.yaml',
      shellCmd: 'cat runbooks/llmops-gateway.md',
      station: 'desk',
      answer: 'Waiting to run safety filters after generating an entire reply destroys `<1s` TTFT; switch `output_guardrail: chunk-400ms` (streaming window <= 60ms inline + async judge). Also set `mcp_max_steps` (`4-12`) and `team_budget_cap_eur: 300` so runaway MCP loops cannot retry 40x per request.'
    },
    {
      id: 'k-opencost-burn',
      keywords: ['opencost', '34560', '34,560', 'chargeback', 'min_replicas', 'night', '14.4x', '6x', '3x', 'burn', 'alert'],
      ownerNpc: 'priya',
      file: 'platform/ops/governance.yaml',
      shellCmd: 'kubectl cost namespace',
      station: 'desk',
      answer: 'Configure `cost_attribution: opencost` and scale `min_replicas_night: 2` instead of keeping 8 peak GPUs hot 24/7 (`34,560 EUR` monthly leak). Use Google SRE multi-window burn rules: `14.4x-1h-5m-or-6x-6h-30m` pages on-call (14.4x over 1h AND 5m, OR 6x over 6h AND 30m), while `3x-24h-2h-or-1x-3d-6h` opens a workday ticket.'
    },
    {
      id: 'k-supply-chain',
      keywords: ['safetensors', 'pickle', 'rce', 'cosign', 'kyverno', 'syft', 'sbom', 'supply', 'malware', 'outbound'],
      ownerNpc: 'lukas',
      file: 'platform/ops/governance.yaml',
      shellCmd: 'cosign verify ghcr.io/kestrel/proxy:prod',
      station: 'desk',
      answer: 'Legacy `.bin` / `pickle` checkpoints execute arbitrary Python on load (RCE risk!). Enforce `weight_format: safetensors`, `admission_policy: kyverno-cosign` (signature verification before pod admission), and Cilium egress blocks (`network_policy: cilium-default-deny`).'
    },
    {
      id: 'k-eu-ai-act',
      keywords: ['eu', 'act', '26', '26(6)', '25', 'compliance', 'audit', 'retention', '6', 'lineage', 'deployer', 'provider'],
      ownerNpc: 'lukas',
      file: 'platform/ops/governance.yaml',
      shellCmd: 'cat runbooks/governance-eu.md',
      station: 'desk',
      answer: 'Our People team screens job applicants with a vendor CV-screening system through the gateway. Employment screening is high-risk (Annex III point 4) and we are its deployer, so EU AI Act `Art. 26(6)` requires us to keep its automatically generated logs >= `6 months`. I apply the same floor to all gateway logs as internal policy (`audit_retention_months: 6`). Under `Art. 25` (`art25_provider_check: true`), putting our name on that high-risk system, substantially modifying it, or changing its intended purpose would make Kestrel its provider. Fine-tuned GPAI models are a separate question: GPAI provider duties sit in Art. 53ff, and under the Commission GPAI guidelines a fine-tuner becomes provider of the modified model only if the modification uses more than one third of the original model\'s training compute, with duties limited to the modification.'
    },
    {
      id: 'k-mcp-auth',
      keywords: ['oauth', 'authenticate', 'passthrough', 'audience', '8707', 'allow-list', 'allowlist', 'credential', 'mcp server', 'admin token', 'least privilege'],
      ownerNpc: 'lukas',
      file: 'platform/llmops/gateway.yaml',
      shellCmd: 'kubectl logs deploy/support-agent',
      station: 'desk',
      answer: 'Remote MCP servers are OAuth 2.1 resource servers: the client asks for a token for that one server (RFC 8707 `resource` parameter), the server checks the token audience is itself, and token passthrough to downstream APIs is forbidden. Set `mcp_token_scope: per-user-audience` (short-lived, per-user tokens; exchange for a separate CRM token) and `mcp_tool_policy: allow-list` so each agent only sees its own tools. One shared admin token makes every agent an admin and hides who really asked.'
    },
    {
      id: 'k-prompt-injection',
      keywords: ['injection', 'prompt injection', 'indirect', 'jailbreak', 'prompt guard', 'llama guard', 'nemo', 'approval', 'poisoned', 'tool output', 'exfiltrat'],
      ownerNpc: 'lukas',
      file: 'platform/llmops/gateway.yaml',
      shellCmd: 'kubectl logs deploy/support-agent',
      station: 'desk',
      answer: 'Indirect prompt injection hides instructions in what the agent reads: web pages, emails, RAG chunks, any tool output. A prompt rule will not stop it. Set `tool_output_guard: classifier` (Prompt Guard 2 on tool output and RAG chunks, Llama Guard 4 or NeMo Guardrails on replies), keep tools least-privilege, and set `risky_tool_approval: human` so send, pay, delete and outbound calls wait for a person.'
    },
    {
      id: 'k-eval-gate',
      keywords: ['eval gate', 'prompt change', 'gate a', 'judge', 'kappa', 'calibrat', 'human label', 'pinned', 'holdout', 'contaminat', 'dataset'],
      ownerNpc: 'devon',
      file: 'platform/llmops/gateway.yaml',
      shellCmd: 'promptfoo eval',
      station: 'desk',
      answer: 'Pin the eval set by content hash (`eval_dataset_ref: pinned-hash`) with a frozen holdout and a contamination check, so a score change means the prompt changed and not the questions. Run candidate and baseline paired on the same cases and gate on the 95% CI of the difference. Trust an LLM judge only after ~100-200 human labels give Cohen kappa >= 0.6 (`judge_min_kappa: 0.6`), and re-calibrate it whenever the judge model or rubric changes.'
    },
    {
      id: 'k-agent-evals',
      keywords: ['agent eval', 'evaluate tool', 'tool-calling', 'tool calling', 'task success', 'tool-call', 'trajectory', 'pass^k', 'pass@'],
      ownerNpc: 'devon',
      file: 'platform/llmops/gateway.yaml',
      shellCmd: 'promptfoo eval',
      station: 'desk',
      answer: 'Score what the agent did: task success (is the end state right), tool-call correctness (right tool, arguments valid against the schema, right order) and the trajectory (no forbidden or needless steps within `mcp_max_steps`). Repeat each task and report pass^k next to pass@1: at 90% per run, pass^3 is only 73%.'
    },
    {
      id: 'k-genai-tracing',
      keywords: ['trace', 'traceparent', 'split', 'span', 'gen_ai', 'opentelemetry', 'otel', 'jaeger', 'langfuse'],
      ownerNpc: 'maya',
      file: 'platform/llmops/gateway.yaml',
      shellCmd: 'kubectl logs deploy/llm-gateway',
      station: 'desk',
      answer: 'A trace splits when one hop drops the W3C `traceparent` (00-<trace-id>-<parent-id>-<flags>) and starts a new trace-id. Set `trace_context: w3c-traceparent` so app, gateway and vLLM share one trace-id. Then every model call is a `chat {model}` span with `gen_ai.operation.name`, `gen_ai.provider.name`, `gen_ai.request.model` / `gen_ai.response.model` and `gen_ai.usage.input_tokens` / `output_tokens`, and every tool call an `execute_tool` span. Prompt text stays opt-in.'
    },
    {
      id: 'k-econnreset-6step',
      keywords: ['econnreset', '0.9', '0.9%', 'tcpdump', 'fin', 'rst', 'keepalive', 'timeouts', '30s', '5s', '4s', 'six-step', '6-step', 'triage'],
      ownerNpc: 'maya',
      file: 'platform/gateway/timeouts.yaml',
      shellCmd: 'tcpdump',
      station: 'desk',
      answer: '0.9% `ECONNRESET` comes from a keepalive race: the gateway holds pooled connections idle for `30s`, while `uvicorn` closes them at `5s` (`FIN` collides mid-flight with `POST`, triggering `RST`). Run `tcpdump` FIRST (never delete pods before evidence!), lower `gateway_idle_timeout_sec: 4` (< 5s uvicorn keepalive), set `regression_test_10s: true`, and verify `make rebuild-fresh`.'
    },
    {
      id: 'k-shell-evidence',
      keywords: ['terminal', 'shell', 'command', 'commands', 'evidence', 'capture', 'debug', 'runbook', 'runbooks'],
      ownerNpc: 'maya',
      file: 'Makefile',
      shellCmd: 'help',
      station: 'desk',
      answer: 'Walk to the Desk (`[E]`) to run real commands like `docker inspect proxy`, `kubectl describe pod proxy`, `tcpdump`, or `cat runbooks/...` (Tab completes commands, up/down scrolls history). Real diagnostic traces automatically enter your **Evidence Bag** so teammates reward proof when you present it.'
    },
    {
      id: 'k-git-workflow',
      keywords: ['git', 'git add', 'stage', 'staged', 'staging', 'commit', 'push', 'origin', 'remote', 'gh repo', 'nothing added'],
      ownerNpc: 'maya',
      file: 'Makefile',
      shellCmd: 'git status',
      station: 's0-git',
      simple: 'Git saves snapshots in 3 steps: edit a file, mark it ready with git add ., then save the snapshot with git commit -m "..." and upload with git push.',
      answer: 'Git tracks changes in three stages: Working Tree edits stay unstaged until `git add .` moves them to the staging index, `git commit -m "msg"` records a local snapshot on `main`, and `git push -u origin main` syncs it to your remote `origin` repository.'
    },
    {
      id: 'k-docker-engine-registry',
      keywords: ['dockerd', 'daemon', 'dockerfile', 'docker build', 'docker run', 'docker push', 'docker tag', 'registry', 'ghcr', 'ghcr.io', 'imagepullbackoff', 'localhost:8000', 'health'],
      ownerNpc: 'lukas',
      file: 'apps/proxy/Dockerfile',
      shellCmd: 'docker build -t ghcr.io/kestrel/proxy:v2 .',
      station: 's0-docker',
      simple: 'Docker Engine packs your app using Dockerfile instructions into an image, runs it locally on port 8000 to test, and pushes it to ghcr.io so cloud servers can download it.',
      answer: 'Start Docker Engine first (`dockerd` or Docker App), define `FROM` and `CMD` in `apps/proxy/Dockerfile`, build an image (`docker build`), test it locally (`docker run` + `curl localhost:8000/health`), and push to `ghcr.io` (`docker push`)—otherwise Kubernetes hits `ImagePullBackOff`.'
    },
    {
      id: 'k-k8s-bootstrap-cni',
      keywords: ['kubeadm', 'kubeconfig', 'admin.conf', '.kube/config', '6443', '8080', 'notready', 'cni', 'cilium', 'networkpluginnotready', 'etcd', 'apiserver', 'scheduler'],
      ownerNpc: 'maya',
      file: 'platform/k8s/deployment.yaml',
      shellCmd: 'kubectl get nodes',
      station: 's0-k8s-cp',
      simple: 'kubeadm init boots Kubernetes, ~/.kube/config gives kubectl the password to talk to port 6443, and Cilium CNI connects pod networking so nodes turn Ready.',
      answer: '`kubeadm init` boots `etcd`, `kube-apiserver (:6443)`, and `scheduler`. Copy `/etc/kubernetes/admin.conf` to `~/.kube/config` so `kubectl` authenticates instead of hitting `localhost:8080`, then install Cilium CNI (`cilium install`) so nodes flip from `NotReady` (`NetworkPluginNotReady`) to `Ready`.'
    },
    {
      id: 'k-gpu-worker-vllm',
      keywords: ['nvidia-smi', 'nvidia', 'device plugin', 'nvidia-device-plugin', 'nvidia.com/gpu', 'insufficient', 'kubeadm join', 'worker-gpu-1', 'vllm', 'pvc', 'model-weights', 'service', 'clusterip', 'kubectl logs', 'pending'],
      ownerNpc: 'devon',
      file: 'platform/k8s/worker-vm.yaml',
      shellCmd: 'nvidia-smi',
      station: 's0-k8s-worker',
      simple: 'Rent a Full VM so NVIDIA GPU drivers load (nvidia-smi checks this), join the worker to Kubernetes, install the NVIDIA Device Plugin so K8s sees the GPU, then run vLLM + Proxy Service.',
      answer: 'GPU drivers need a `full-vm` kernel (`nvidia-smi` fails on `container-only`). After `kubeadm join`, deploy `nvidia-device-plugin.yaml` so Kubernetes advertises `nvidia.com/gpu: 1` (preventing `Insufficient nvidia.com/gpu`), then deploy `vllm-server.yaml` + PVC and `deployment.yaml` + `service/llm-proxy`.'
    },
    {
      id: 'k-gateway-curl-metrics',
      keywords: ['httproute', 'kestrel-gw', 'curl -n', '/metrics', 'metrics', 'prometheus', 'make verify', '503'],
      ownerNpc: 'elena',
      file: 'platform/k8s/gateway.yaml',
      shellCmd: 'curl -N http://kestrel-gw/v1/chat/completions -d \'{"prompt":"Hello"}\'',
      station: 's0-gateway',
      simple: 'Gateway + HTTPRoute is the public front door to your AI pod, curl -N streams live words token-by-token, and /metrics reports speed and traffic.',
      answer: 'Applying `platform/k8s/gateway.yaml` creates the `HTTPRoute` from `kestrel-gw` to `svc/llm-proxy` (fixing `503`). Test live token streaming with `curl -N` (unbuffered SSE), scrape `/metrics` for `kestrel_ttft_ms` and inflight counts, and run `make verify`.'
    },
    {
      id: 'k-working-tree-deploy',
      keywords: ['working tree', 'live cluster', 'unapplied', 'kubectl apply', 'rollout', 'restart', 'git diff', 'git checkout', 'deploy', 'sync'],
      ownerNpc: 'maya',
      file: 'Makefile',
      shellCmd: 'git status',
      station: 'desk',
      simple: 'Editing a file with set only changes your local Working Tree. To put it live, run docker build + docker push (for Dockerfile) and kubectl apply -f . (or git add/commit/push with Argo CD).',
      answer: '`set` and `echo >>` edit your local **Working Tree** without touching the **Live Cluster**. A Dockerfile is never applied: run `docker build` + `docker push`, set `image:` in `platform/k8s/deployment.yaml` to the digest `docker push` printed, then apply the deployment (a digest that is not in the registry gives `ImagePullBackOff`). For YAML/Makefile changes, run `kubectl apply -f <file>` or `git add . && git commit -m "fix" && git push`.'
    },
    {
      id: 'k-llm-fundamentals',
      keywords: ['llm', 'llms', 'large language model', 'language model', 'transformer', 'token', 'tokens', 'prefill', 'decode', 'context window', 'inference', 'weights', 'parameters', 'temperature', 'hallucination'],
      ownerNpc: 'devon',
      file: 'platform/gpu/fleet.yaml',
      shellCmd: 'vllm metrics',
      station: 'desk',
      simple: 'An LLM predicts the next word (token) one step at a time. First it reads your prompt all at once (prefill), then it generates words one-by-one (decode) using KV-cache memory on the GPU.',
      answer: 'An LLM splits text into tokens and runs two distinct GPU phases: **Prefill** processes the whole prompt in parallel (compute-bound, sets TTFT), while **Decode** generates one token per step reading weights + **KV cache** from VRAM (memory-bandwidth-bound, sets ITL). Use `vllm metrics` and `cat runbooks/capacity-math.md` to size GPU VRAM and batching.'
    },
    {
      id: 'k-rag-embeddings',
      keywords: ['rag', 'retrieval', 'embedding', 'embeddings', 'vector', 'rerank', 'chunking', 'citation', 'grounding'],
      ownerNpc: 'elena',
      file: 'platform/llmops/gateway.yaml',
      shellCmd: 'promptfoo eval',
      station: 'desk',
      simple: 'RAG looks up relevant company documents using vector search before asking the LLM, so answers stay accurate and cite real sources instead of guessing.',
      answer: '**RAG** (Retrieval-Augmented Generation) chunks docs into vector embeddings, retrieves top matches, optionally reranks them, and injects them into the LLM prompt so replies stay grounded with citations. Retrieval quality has its own ops: hybrid search, reranking, index freshness, pinned embeddings and tenant ACLs (see `platform/rag/retrieval.yaml`). Always measure retrieval + generation together with paired `ci_eval_cases >= 686`.'
    },
    {
      id: 'k-rag-hybrid',
      keywords: ['hybrid', 'bm25', 'reranker', 'rerank', 'rrf', 'cross-encoder', 'retrieval_mode'],
      ownerNpc: 'devon',
      file: 'platform/rag/retrieval.yaml',
      shellCmd: 'cat platform/rag/retrieval.yaml',
      station: 'desk',
      answer: 'Vector search blurs exact tokens such as IDs and error codes, so set `retrieval_mode: hybrid-bm25-vector`: run BM25 and vector search together and fuse the two rankings with RRF (score = sum of 1/(60 + rank)). Then set `reranker: cross-encoder` to rescore the top 50-100 candidates, which reads query and chunk together, before a few chunks reach the prompt.'
    },
    {
      id: 'k-rag-ops',
      keywords: ['stale', 'last month', 'cite last', 'index freshness', 'freshness', 'cdc', 'index_sync', 'reindex', 'old policy', 'out of date'],
      ownerNpc: 'devon',
      file: 'platform/rag/retrieval.yaml',
      shellCmd: 'kubectl logs job/reindex-nightly',
      station: 'desk',
      answer: 'The bot cites last month\'s policy because the index is stale: a nightly batch can fail silently while retrieval keeps answering. Set `index_sync: cdc` so changes and deletes stream into the index, and alert on freshness lag (now minus the newest indexed source update).'
    },
    {
      id: 'k-rag-reembed',
      keywords: ['upgrade the embedding', 'embedding model', 're-embed', 'reembed', 'embedding_model_pin', 'recall@', 'recall', 'new index'],
      ownerNpc: 'devon',
      file: 'platform/rag/retrieval.yaml',
      shellCmd: 'curl localhost:6333/collections/docs',
      station: 'desk',
      answer: 'Vectors from different embedding models are not comparable, even at the same dimensions, and nothing errors. Set `embedding_model_pin: pinned-version`; on a change build a new index beside the old one (re-embed everything), run the labelled query set and require recall@k >= `recall_at_k_min` (0.8-1.0, target 0.9), then switch the alias and keep the old index for rollback.'
    },
    {
      id: 'k-rag-acl',
      keywords: ['another tenant', 'other tenant', 'cross-tenant', 'acl', 'pre-filter', 'access control', 'acl_filter'],
      ownerNpc: 'lukas',
      file: 'platform/rag/retrieval.yaml',
      shellCmd: 'cat platform/rag/retrieval.yaml',
      station: 'desk',
      answer: 'Set `acl_filter: pre-filter-tenant` so the tenant and ACL filter runs inside the vector search and another tenant\'s chunk is never a candidate. A post-filter on the top-k leaks into scoring and returns too few results, and the model is not an access control. Test it with a cross-tenant canary query.'
    },
    {
      id: 'k-gpu-node-scaleup',
      keywords: ['not scale up', 'gpu nodes', 'scale up', 'karpenter', 'nodepool', 'insufficientinstancecapacity', 'quota', 'capacity error'],
      ownerNpc: 'priya',
      file: 'platform/terraform/main.tf',
      shellCmd: 'terraform plan',
      station: 'desk',
      simple: 'When GPU pods cannot start, the cloud may have no spare GPU machines of that type. Retrying does not create them; you must ask for a different type or more quota.',
      answer: 'A GPU pod stuck `Pending` with `Insufficient nvidia.com/gpu` is the signal for a new node, and `Karpenter` (a `NodePool`) or `cluster-autoscaler` should add one. If the pool cannot grow, read the autoscaler log: `InsufficientInstanceCapacity` means the cloud has no stock of that instance type in that zone, and a quota error means your account limit is reached. Retrying never helps. Widen the pool by choosing another `gpu_pool_instance_type` in `platform/terraform/main.tf`, set `gpu_pool_capacity_type: on-demand` when spot stock is gone, or request a quota increase, then `terraform plan` and `terraform apply`.'
    },
    {
      id: 'k-gpu-spot',
      keywords: ['spot gpu', 'spot node', 'reclaimed', 'interruption', 'interrupted', 'preempted', 'spot instance'],
      ownerNpc: 'priya',
      file: 'platform/terraform/main.tf',
      shellCmd: 'cat platform/terraform/main.tf',
      station: 'desk',
      answer: 'A spot node is reclaimed with a **2-minute** notice. Cordon and drain it through the eviction API so a `PodDisruptionBudget` and `terminationGracePeriod` are respected: finish streams, flush a training checkpoint, and let replicas start elsewhere. Karpenter reads the notice from an SQS queue and drains for you. Keep baseline serving capacity on `on-demand` (`gpu_pool_capacity_type: on-demand`) and use spot only for burst or restartable jobs.'
    },
    {
      id: 'k-gpu-cold-start',
      keywords: ['new gpu node', 'gpu node take', 'how long does a new', 'serve traffic', 'node cold start', 'warm capacity', 'warm pool', 'scale-up time'],
      ownerNpc: 'priya',
      file: 'platform/terraform/main.tf',
      shellCmd: 'cat platform/terraform/main.tf',
      station: 'desk',
      answer: 'A node that is `Running` is not serving yet. The **cold start** adds instance launch and join (2-5 min), driver and GPU Operator readiness, a multi-GB container image pull, then the model load: often 5-10 minutes end to end. Scale on a leading signal such as queue depth, pre-pull the image, cache the weights, and keep warm capacity with `gpu_pool_min_size >= 1` for serving pools so the first request does not wait for a node.'
    },
    {
      id: 'k-terraform-drift',
      keywords: ['terraform plan', 'terraform', 'drift', 'changes i did not make', 'did not make', 'state file', 'outside of terraform', 'console'],
      ownerNpc: 'maya',
      file: 'platform/terraform/main.tf',
      shellCmd: 'terraform plan',
      station: 'desk',
      answer: 'A plan that shows changes you did not write is **drift**: someone edited the resource in the cloud console, so real infrastructure no longer matches the `state` and `main.tf`. Decide which side is right. To keep the console change, edit `platform/terraform/main.tf` to match it; to undo it, review the plan and run `terraform apply`. Always `terraform init`, `terraform plan`, then `terraform apply` the reviewed plan, keep the state in a remote backend with locking, and stop console edits so the next plan stays quiet.'
    }
  ];

  function getStoryNpcMeta(npcId) {
    var src = AIPE.TEAM && AIPE.TEAM.npcs && AIPE.TEAM.npcs[npcId];
    if (!src && typeof require === 'function') {
      try {
        var mod = require('../data/team-npcs.js');
        src = mod.npcs && mod.npcs[npcId];
      } catch (e) {}
    }
    return src || { id: npcId, name: npcId.toUpperCase(), role: 'Platform Stakeholder', bio: 'Kestrel AI teammate.' };
  }

  // F30: what the Floor shows. The full text, with the why and the fix, goes to the chat and Dialog Inbox.
  // A teammate who comes for someone else says so instead of the usual opening, to stay short enough.
  function buildShortAlert(playerName, kind, intercept, absentOwner) {
    var opening = absentOwner ? ", I'm here for " + absentOwner + ': '
      : kind === 'regression' ? ', your change broke something: '
      : kind === 'fault' ? ', we have a live fault: '
      : ', this is hurting production: ';
    return playerName + opening + intercept.reason + '.' + (intercept.symptom ? ' ' + intercept.symptom : '');
  }

  function buildProactiveMessage(world, intercept) {
    if (!world || !intercept) return null;
    var npcId = intercept.npcId || 'maya';
    var meta = getStoryNpcMeta(npcId);
    var firstName = meta.name.split(' ')[0];
    var stApi = AIPE.State && AIPE.State.get ? AIPE.State.get() : null;
    var playerName = (stApi && stApi.profile && stApi.profile.playerName) || 'Alex';
    var kind = intercept.kind || 'error';
    var mood = kind === 'celebrate' ? 'pleased' : (kind === 'fault' || kind === 'regression' ? 'urgent' : 'skeptical');
    var badge = kind === 'celebrate' ? 'READY TO SHIP' : kind === 'fault' ? 'ACTIVE FAULT' : kind === 'regression' ? 'CONFIG REGRESSION' : 'LIVE ERROR';

    var text = '';
    if (kind === 'celebrate') {
      text = 'Hey ' + playerName + '! Every check is green right now with zero critical debt. ' + (intercept.detail || 'Come over to the Boardroom when you are ready to sign off.');
    } else if (kind === 'regression') {
      text = playerName + ', hold on! That change in ' + (intercept.file || 'the repo') + ' triggered a live issue: ' + intercept.reason + '. ' + (intercept.detail || '');
    } else if (kind === 'fault') {
      text = playerName + ', we just hit a live cluster fault: ' + intercept.reason + '. ' + (intercept.detail || 'Check the desk or rack right away.');
    } else {
      text = playerName + ', quick heads-up: ' + intercept.reason + ' is hurting production right now. ' + (intercept.detail || '');
    }

    // Set when the teammate comes about the problem of someone who is not on the Floor in this Era.
    var absentOwner = intercept.ownerNpc && intercept.ownerNpc !== npcId
      ? getStoryNpcMeta(intercept.ownerNpc).name.split(' ')[0]
      : '';
    if (absentOwner) text = "I'm here for " + absentOwner + '. ' + text;

    var station = intercept.station || (intercept.file ? 'desk' : 'boardroom');
    var actionLabel = kind === 'celebrate' ? 'Walk to Boardroom ->' : ('Fix in ' + (station === 'rack' ? 'Rack' : station === 'warroom' ? 'War Room' : 'Desk') + ' ->');
    logExchange(world, npcId, meta.name, text, { label: actionLabel, file: intercept.file || '', station: station }, {
      kind: 'proactive',
      title: badge
    });
    if (AIPE.WorldSim && AIPE.WorldSim.grantMission) {
      AIPE.WorldSim.grantMission(world, {
        id: 'm-' + (intercept.issueId || (kind + '-' + npcId + '-' + (world.eraIdx || 0))),
        scope: 'live',
        kind: kind,
        issueId: intercept.issueId || '',
        eraIdx: world.eraIdx || 0,
        targetStation: station,
        file: intercept.file || '',
        givenBy: npcId,
        title: intercept.reason || badge,
        summary: intercept.detail || text
      });
    }

    return {
      npcId: npcId,
      speakerName: meta.name,
      speakerRole: meta.role,
      kind: kind,
      mood: mood,
      badge: badge,
      title: firstName + ' walked over to talk',
      text: text,
      shortText: kind === 'celebrate' ? text : buildShortAlert(playerName, kind, intercept, absentOwner),
      file: intercept.file || '',
      station: station,
      issueId: intercept.issueId || '',
      eraIdx: intercept.eraIdx
    };
  }

  function sanitizeMarkdownTicks(s) {
    var txt = String(s || '');
    var matches = txt.match(/`/g);
    if (matches && matches.length % 2 === 1) {
      txt = txt.replace(/`/g, '');
    }
    return txt;
  }

  function trimHistory(world, npcId) {
    if (world.npcHistory[npcId].length > 24) {
      world.npcHistory[npcId] = world.npcHistory[npcId].slice(-24);
    }
  }

  function recordInboxEntry(world, npcId, from, cleanText, action, opts) {
    if (from === 'YOU' || !AIPE.WorldSim || !AIPE.WorldSim.recordDialogInbox) return;
    var meta = getStoryNpcMeta(npcId);
    var msgId = opts && opts.msgId;
    AIPE.WorldSim.recordDialogInbox(world, {
      id: msgId || ('chat-' + npcId + '-' + Math.round((world.simTimeSec || 0) * 10) + '-' + world.npcHistory[npcId].length),
      npcId: npcId,
      from: from,
      role: meta.role,
      kind: (opts && opts.kind) || 'chat',
      title: (opts && opts.title) || 'Conversation',
      text: cleanText,
      station: (action && action.station) || '',
      file: (action && action.file) || ''
    });
  }

  function createPendingExchange(world, npcId, from, text) {
    if (!world.npcHistory) world.npcHistory = {};
    if (!world.npcHistory[npcId]) world.npcHistory[npcId] = [];
    var entry = {
      from: from,
      text: text,
      pending: true,
      timeSec: Math.round(world.simTimeSec || 0)
    };
    world.npcHistory[npcId].push(entry);
    trimHistory(world, npcId);
    return entry;
  }

  function settleExchange(world, npcId, entry, text, action, opts) {
    var cleanText = sanitizeMarkdownTicks(text);
    entry.pending = false;
    entry.text = cleanText;
    if (action && action.label) {
      entry.action = action;
    }
    recordInboxEntry(world, npcId, entry.from, cleanText, action, opts);
    return cleanText;
  }

  function logExchange(world, npcId, from, text, action, opts) {
    if (!world.npcHistory) world.npcHistory = {};
    if (!world.npcHistory[npcId]) world.npcHistory[npcId] = [];
    var cleanText = sanitizeMarkdownTicks(text);
    var msgId = opts && opts.msgId;
    if (msgId && world.npcHistory[npcId].some(function (h) { return h.msgId === msgId; })) {
      return false;
    }
    var entry = {
      msgId: msgId || undefined,
      from: from,
      text: cleanText,
      timeSec: Math.round(world.simTimeSec || 0)
    };
    if (action && action.label) {
      entry.action = action;
    }
    world.npcHistory[npcId].push(entry);
    trimHistory(world, npcId);
    recordInboxEntry(world, npcId, from, cleanText, action, opts);
    return true;
  }

  function recordStoryBeatLine(world, beat, lineIdx, playerName) {
    if (!world || !beat || !beat.lines || !beat.lines[lineIdx]) return false;
    var line = beat.lines[lineIdx];
    var meta = getStoryNpcMeta(line.npc);
    var txt = (AIPE.BeginnerGuide && AIPE.BeginnerGuide.formatStage0Line)
      ? AIPE.BeginnerGuide.formatStage0Line(line.text, playerName)
      : line.text;
    var act = beat.nextPadId ? { label: 'Walk to Pad ->', station: beat.nextPadId } : null;
    return logExchange(world, line.npc, meta.name, txt, act, {
      msgId: 'beat-' + beat.id + '-' + lineIdx,
      kind: 'story',
      title: beat.title
    });
  }

  function presentEvidence(world, npcId, evidenceId, stateApi) {
    var ev = (world.evidence || []).find(function (x) { return x.id === evidenceId; });
    if (!ev) return { ok: false, reply: 'Evidence item not found.' };

    var map = {
      'ev-oom-137': { npc: 'maya', msg: 'Good catch capturing that Exit 137 / PID 1 trace! Patch `ENTRYPOINT_FORM=exec` and `NOFILE_SOFT_LIMIT=65536` in `apps/proxy/Dockerfile`, then keep `proxy_workers <= cpu_limit_cores` in `platform/k8s/deployment.yaml`.', file: 'apps/proxy/Dockerfile' },
      'ev-fd-emfile': { npc: 'maya', msg: 'Yes—1024 descriptors triggers EMFILE under live SSE load. Set `NOFILE_SOFT_LIMIT=65536` so the entrypoint raises it right now.', file: 'apps/proxy/Dockerfile' },
      'ev-probe-crashloop': { npc: 'maya', msg: 'That confirms why pods keep restarting! Give `startupProbe_sec >= 180` (`300`) and pair `preStop_sleep_sec >= 10` with `pdb_min_available >= 1`.', file: 'platform/k8s/deployment.yaml' },
      'ev-sse-drop': { npc: 'elena', msg: 'Proof positive our UX drop was proxy buffering! Set `SSE_KEEPALIVE_SEC=15` in `apps/proxy/Dockerfile` so streams never stall.', file: 'apps/proxy/Dockerfile' },
      'ev-kv-math': { npc: 'devon', msg: 'Exact capacity math! Apply `l4_quantization: int4` + `kv_cache_dtype: fp8` in `platform/gpu/fleet.yaml` (~60 users at 4k on L4) and remember 16 H100s for 70B @ 500.', file: 'platform/gpu/fleet.yaml' },
      'ev-sm-active-idle': { npc: 'priya', msg: 'Showing SM_ACTIVE exposes the 1,728 EUR weekend leak `gpu-util` hid! Set `dcgm_alert_metric: sm-active` and lower `min_replicas_night` later in governance.', file: 'platform/gpu/fleet.yaml' },
      'ev-xid79': { npc: 'maya', msg: 'Confirmed XID 79 bus fault on GPU-2. Make sure BOTH `gpu2Cordoned` (tainted) AND `xid79_action: auto-taint` are active!', file: 'platform/gpu/fleet.yaml', station: 'rack' },
      'ev-prefix-miss': { npc: 'elena', msg: 'Dynamic token-0 prompts + round-robin crushed our speed. Put the static prompt first (`prompt_layout: static-first`) and set `routing_pool: llmd-kv-aware`.', file: 'platform/gpu/fleet.yaml' },
      'ev-kueue-deadlock': { npc: 'devon', msg: 'This explains the NCCL hang and answer skew. Switch to `queue_scheduler: kueue-gang`, Young `54m` `atomic-last3`, and `mlflow-sha-pin`.', file: 'platform/train/kueue-mlflow.yaml' },
      'ev-eval-power': { npc: 'devon', msg: '200 unpaired evals hide -3% regressions in +/-4.2% noise! Raise CI to `>= 686` `paired` cases: 690 paired catch -3% if <= ~8% of cases flip (discordant rate).', file: 'platform/llmops/gateway.yaml' },
      'ev-mcp-loop': { npc: 'priya', msg: 'Solid proof of the runaway agent! Cap `mcp_max_steps` (`4-12`) and `team_budget_cap_eur` (`300`) in `platform/llmops/gateway.yaml` immediately.', file: 'platform/llmops/gateway.yaml' },
      'ev-opencost-waste': { npc: 'priya', msg: 'That breaks down our 34,560 EUR spike clearly. Set `min_replicas_night: 2` and `cost_attribution: opencost` in `platform/ops/governance.yaml`.', file: 'platform/ops/governance.yaml' },
      'ev-pickle-rce': { npc: 'lukas', msg: 'Blocking proof! Enforce `weight_format: safetensors`, `admission_policy: kyverno-cosign`, and `network_policy: cilium-default-deny`.', file: 'platform/ops/governance.yaml' },
      'ev-agent-injection': { npc: 'lukas', msg: 'That hidden ASSISTANT line in a fetched page is indirect prompt injection! Set `tool_output_guard: classifier` and `risky_tool_approval: human` in `platform/llmops/gateway.yaml`.', file: 'platform/llmops/gateway.yaml', station: 'desk' },
      'ev-mcp-admin-token': { npc: 'lukas', msg: 'Every CRM call runs as `svc-mcp-admin`: that is token passthrough with a shared admin token. Set `mcp_token_scope: per-user-audience` and `mcp_tool_policy: allow-list`.', file: 'platform/llmops/gateway.yaml', station: 'desk' },
      'ev-split-trace': { npc: 'maya', msg: 'In and out trace-ids differ, so the gateway starts a new trace and the vLLM queue time hides in another one. Set `trace_context: w3c-traceparent` before blaming any hop.', file: 'platform/llmops/gateway.yaml', station: 'desk' },
      'ev-judge-uncalibrated': { npc: 'devon', msg: 'Our judge was never re-checked against human labels and the eval set moves with every refresh. Set `eval_dataset_ref: pinned-hash` and `judge_min_kappa: 0.6`, then re-calibrate the judge.', file: 'platform/llmops/gateway.yaml', station: 'desk' },
      'ev-stale-index': { npc: 'devon', msg: 'The nightly re-index aborted and the newest indexed document is 22 days old, so the bot cites a replaced policy. Set `index_sync: cdc` in `platform/rag/retrieval.yaml` and alert on freshness lag.', file: 'platform/rag/retrieval.yaml', station: 'desk' },
      'ev-embed-mismatch': { npc: 'maya', msg: 'The index holds embed-v2.1 vectors while queries use embed-v3.0 at the same 1024 dimensions: no error, but recall collapses. Set `embedding_model_pin: pinned-version`, build a new index beside it and switch the alias after a recall@k check.', file: 'platform/rag/retrieval.yaml', station: 'desk' },
      'ev-tf-drift': { npc: 'maya', msg: 'Someone resized the node pool in the cloud console during an incident, so reality no longer matches `platform/terraform/main.tf`. Decide which side is right: edit main.tf to keep the new size, or run `terraform apply` to put the configured size back. Then ban console edits.', file: 'platform/terraform/main.tf', station: 'desk' },
      'ev-eu-audit-gap': { npc: 'lukas', msg: 'Auditors require `audit_retention_months >= 6`: the CV-screening tenant is high-risk, so Art. 26(6) applies to us as deployer, plus `art25_provider_check: true`.', file: 'platform/ops/governance.yaml' },
      'ev-tcpdump-rst': { npc: 'maya', msg: 'Gold-standard packet evidence before touching pods! `gateway_idle_timeout_sec` (30s) > `uvicorn_keepalive_sec` (5s) causes FIN/RST. Lower gateway timeout to `4s` and set `regression_test_10s: true`!', file: 'platform/gateway/timeouts.yaml' }
    };

    var entry = map[ev.id];
    var relevant = !!(entry && entry.npc === npcId);
    var delta = relevant ? 7 : 3;
    if (stateApi && typeof stateApi.adjustTrust === 'function') {
      stateApi.adjustTrust(npcId, delta, relevant ? 'pleased' : 'calm');
    }
    var meta = getStoryNpcMeta(npcId);
    var reply = relevant
      ? entry.msg + ' (+' + delta + '% Trust)'
      : 'Reviewed `' + ev.title + '`: helpful context, though that sits closer to the owning teammate for that layer. (+' + delta + '% Trust)';
    var action = relevant && entry.file
      ? { label: 'Open ' + entry.file.split('/').pop() + ' ->', file: entry.file, station: entry.station || 'desk' }
      : null;

    logExchange(world, npcId, 'YOU (Evidence: ' + ev.title + ')', ev.summary);
    logExchange(world, npcId, meta.name, reply, action);
    return { ok: true, relevant: relevant, reply: reply };
  }

  function tokenize(text) {
    var raw = String(text || '').toLowerCase().replace(/[^a-z0-9_.-]+/g, ' ').trim();
    if (!raw) return [];
    var parts = raw.split(/\s+/);
    var out = [];
    var seen = {};
    for (var i = 0; i < parts.length; i++) {
      var tok = parts[i].replace(/^[._-]+|[._-]+$/g, '');
      if (!tok || (tok.length < 2 && !/^[0-9]$/.test(tok)) || STOP_WORDS[tok] || seen[tok]) continue;
      seen[tok] = true;
      out.push(tok);
    }
    return out;
  }

  function hasAnyPhrase(qLower, phrases) {
    for (var i = 0; i < phrases.length; i++) {
      if (qLower.indexOf(phrases[i]) !== -1) return true;
    }
    return false;
  }

  function hasWholeWord(qLower, words) {
    for (var i = 0; i < words.length; i++) {
      var re = new RegExp('(?:^|[^a-z0-9])' + words[i] + '(?:$|[^a-z0-9])');
      if (re.test(qLower)) return true;
    }
    return false;
  }

  function formatWhyFirstIssue(it) {
    if (!it) return '';
    var prefix = it.severity === 'crit' ? '[CRIT] ' : '[WARN] ';
    var sym = it.symptom || it.title;
    var whyTxt = it.why || it.detail;
    return prefix + it.title + ': ' + sym + ' Why this matters: ' + whyTxt + ' Fix (' + it.file + '): ' + it.detail;
  }

  function stemToken(t) {
    if (t.length <= 4) return t;
    if (t.slice(-3) === 'ing' && t.length > 5) return t.slice(0, -3);
    if (t.slice(-2) === 'ed' && t.length > 4) return t.slice(0, -2);
    if (t.slice(-1) === 's' && t.slice(-2) !== 'ss') return t.slice(0, -1);
    return t;
  }

  function wantsExactCommand(qLower) {
    return hasAnyPhrase(qLower, ['what command', 'which command', 'exact command', 'give me the command', 'show command', 'how do i fix', 'how to fix', 'how do i run', 'how do i do', 'example', 'syntax', 'type what', 'what should i type']);
  }

  function wantsSimpler(qLower) {
    return hasAnyPhrase(qLower, ['simpler', 'simple', 'eli5', 'plain english', 'beginner', 'easier', 'dumb it down', 'dont understand', "don't understand", 'confused']);
  }

  function wantsFollowUp(qLower, tokens) {
    if (wantsSimpler(qLower) || wantsExactCommand(qLower)) return true;
    return tokens.length <= 2 && hasAnyPhrase(qLower, ['why', 'how', 'more', 'explain', 'elaborate', 'what next', 'and then', 'mean']);
  }

  function asksAboutError(qLower) {
    return hasAnyPhrase(qLower, ['why did that fail', 'why did it fail', 'why failed', 'why fail', 'what does that error', 'that error', 'fix this error', 'command failed', 'failing', 'broken', 'went wrong', 'not working']);
  }

  function asksAboutCurrentStep(qLower) {
    return hasAnyPhrase(qLower, ['what do i do', 'what should i do', 'current step', 'this step', 'right now', 'stuck', 'what next', 'next step', 'help me', 'what now']);
  }

  function asksAboutWorkingTree(qLower) {
    return hasAnyPhrase(qLower, ['unapplied', 'working tree', 'did not apply', "didn't apply", 'not applying', 'what did i change', 'how do i deploy', 'deploy my', 'push my']);
  }

  function describeFailure(lastTerminal) {
    return 'Your last command (`' + lastTerminal.cmd + '`) reported: ' + lastTerminal.output.split('\n')[0];
  }

  function diagnoseLastTerminalError(world, wantCmd) {
    var lt = world && world.lastTerminal;
    if (!lt || !lt.output) return null;
    var outLow = lt.output.toLowerCase();
    var msg = '';
    var cmd = '';
    var file = '';
    // These messages repeat what the player typed or list open issues, so words in them say nothing about the cause.
    var quoteAsIs = /^(unknown command|usage:|set:|echo:|cat:|ls:|curl: \((6\)|7\) .*connection refused)|fatal: pathspec|nothing specified|denied: an image|error from server \((notfound|badrequest)\)|error: (the path|the desk|a quote|git commit needs|nothing to commit|docker (build|push)|no such object|must specify|-out needs|no plan file|invalid|unsupported)|makefile error|make rebuild-fresh aborted)/.test(outLow);
    if (quoteAsIs && !lt.ok) {
      msg = describeFailure(lt);
    } else if (outLow.indexOf('nothing added to commit') !== -1) {
      msg = 'Your last command `' + lt.cmd + '` failed because Git only commits files that were staged into the index first.';
      cmd = 'git add . && git commit -m "init base"';
      file = 'Makefile';
    } else if (outLow.indexOf('cannot connect to the docker daemon') !== -1) {
      msg = 'Docker failed because the Docker Engine daemon is stopped. Start the Engine before running `docker build`, `docker run`, or `docker push`.';
      cmd = 'dockerd';
    } else if (outLow.indexOf('localhost:8080') !== -1 || outLow.indexOf('kube/config') !== -1) {
      msg = '`kubectl` tried `localhost:8080` because `~/.kube/config` is missing. Copy `admin.conf` so `kubectl` authenticates to `kube-apiserver:6443`.';
      cmd = 'mkdir -p ~/.kube && cp /etc/kubernetes/admin.conf ~/.kube/config';
    } else if (outLow.indexOf('notready') !== -1 || outLow.indexOf('networkpluginnotready') !== -1) {
      msg = 'A fresh Kubernetes node stays `NotReady` until a CNI network plugin (Cilium) is installed for pod networking.';
      cmd = 'cilium install';
    } else if (outLow.indexOf('nvidia-smi') !== -1 || outLow.indexOf('container-only') !== -1) {
      msg = '`nvidia-smi` failed because `container-only` locks the host Linux kernel and blocks NVIDIA drivers. Switch `worker-vm.yaml` to `full-vm`.';
      cmd = 'set worker-vm.yaml cloud_vm full-vm && nvidia-smi';
      file = 'platform/k8s/worker-vm.yaml';
    } else if (outLow.indexOf('insufficient nvidia.com/gpu') !== -1) {
      msg = 'Kubernetes cannot schedule GPU pods yet because the NVIDIA Device Plugin has not advertised `nvidia.com/gpu` capacity.';
      cmd = 'kubectl apply -f platform/k8s/nvidia-device-plugin.yaml';
    } else if (outLow.indexOf('imagepullbackoff') !== -1) {
      msg = '`ImagePullBackOff` happened because `image:` in `platform/k8s/deployment.yaml` points at an image that is not in `ghcr.io`. Build and push it first, then use the exact digest `docker push` printed.';
      cmd = 'docker build -t ghcr.io/kestrel/proxy:v2 . && docker push ghcr.io/kestrel/proxy:v2 && kubectl apply -f .';
      file = 'apps/proxy/Dockerfile';
    } else if (outLow.indexOf('pending') !== -1) {
      msg = 'Your pod is `Pending` because no GPU worker node (`worker-gpu-1`) has joined the cluster yet.';
      cmd = 'kubeadm join 10.0.0.1:6443 --token kestrel --discovery-token-ca-cert-hash sha256:$CA_HASH';
    } else if (outLow.indexOf('503') !== -1) {
      msg = '`503 Service Unavailable` means `kestrel-gw` has no `HTTPRoute` pointing at `svc/llm-proxy` yet.';
      cmd = 'kubectl apply -f platform/k8s/gateway.yaml';
    } else if (!lt.ok) {
      msg = describeFailure(lt);
    } else {
      return null;
    }
    return {
      text: msg + (wantCmd && cmd ? ' Exact command: `' + cmd + '`' : (cmd ? ' Ask "what command?" if you want the exact command.' : '')),
      cmd: cmd,
      file: file
    };
  }

  function rememberNpcTopic(world, npcId, res) {
    if (!world || !npcId || !res) return;
    if (!world.npcContext) world.npcContext = {};
    world.npcContext[npcId] = {
      topicKey: res.topicKey || null,
      simple: res.simple || '',
      cmd: res.cmd || (res.action && res.action.cmd) || '',
      file: (res.action && res.action.file) || '',
      summary: String(res.text || '').slice(0, 260)
    };
  }

  function findBestKnowledgeOrIssue(world, npcId, qLower, tokens, m) {
    var bestScore = 0;
    var bestResult = null;
    var issues = m.issues || [];
    var faults = world.activeFaults || [];
    var stemmedTokens = tokens.map(stemToken);

    // 1. Active faults
    faults.forEach(function (f) {
      var hay = (f.id + ' ' + f.title + ' ' + f.fixHint + ' ' + (f.fileHint || '')).toLowerCase();
      var sc = f.ownerNpc === npcId ? 1.5 : 0;
      tokens.forEach(function (t, ti) {
        var st = stemmedTokens[ti];
        if (hay.indexOf(t) !== -1 || (st.length >= 4 && hay.indexOf(st) !== -1)) sc += 6;
      });
      if (sc > bestScore) {
        bestScore = sc;
        bestResult = {
          kind: 'fault',
          key: 'fault:' + f.id,
          score: sc,
          ownerNpc: f.ownerNpc,
          cmd: f.id === 'fault-xid79' ? 'kubectl taint nodes gpu-2 hardware=xid79:NoSchedule' : '',
          text: 'Active Fault on the cluster: `' + f.title + '` — ' + f.fixHint,
          action: { label: f.id === 'fault-xid79' ? 'Open Rack Topology ->' : 'Inspect in Desk ->', file: f.fileHint || '', station: f.id === 'fault-xid79' ? 'rack' : 'desk' }
        };
      }
    });

    // 2. Curated KNOWLEDGE_TOPICS (all Era 0 + Era 1-5 lectures)
    KNOWLEDGE_TOPICS.forEach(function (kt) {
      var sc = 0;
      var hay = kt.answer.toLowerCase();
      kt.keywords.forEach(function (kw) {
        if (qLower.indexOf(kw) !== -1) {
          sc += kw.length >= 5 ? 8 : 5;
        } else {
          tokens.forEach(function (t, ti) {
            var st = stemmedTokens[ti];
            if (kw === t || kw === st) sc += 6;
            else if ((kw.indexOf(t) !== -1 && t.length >= 3) || (st.length >= 4 && kw.indexOf(st) !== -1)) sc += 3;
          });
        }
      });
      tokens.forEach(function (t, ti) {
        var st = stemmedTokens[ti];
        if ((t.length >= 4 && hay.indexOf(t) !== -1) || (st.length >= 4 && hay.indexOf(st) !== -1)) sc += 1.5;
      });
      if (sc > 0 && kt.ownerNpc === npcId) sc += 1.5;
      if (sc > bestScore) {
        bestScore = sc;
        var matchedIssue = world.eraIdx !== 0 && (issues.find(function (it) { return it.file === kt.file && it.ownerNpc === kt.ownerNpc; }) ||
          issues.find(function (it) { return it.file === kt.file; }));
        var suffix = matchedIssue
          ? ' On your live cluster (`' + matchedIssue.file + '`), `' + matchedIssue.title + '` is open: ' + (matchedIssue.why || matchedIssue.detail)
          : (world.eraIdx !== 0 && kt.file && world.files && world.files[kt.file] ? ' That check in `' + kt.file + '` currently looks clean on your cluster.' : '');
        var act = world.eraIdx === 0 && kt.station && kt.station.indexOf('s0-') === 0
          ? { label: 'Walk to Foundation ->', station: kt.station }
          : (kt.file
              ? { label: 'Open ' + kt.file.split('/').pop() + ' ->', file: kt.file, station: 'desk' }
              : { label: 'Run Shell Help ->', cmd: 'help', station: 'desk' });
        bestResult = {
          kind: 'topic',
          key: kt.id,
          score: sc,
          ownerNpc: kt.ownerNpc,
          simple: kt.simple || '',
          cmd: kt.shellCmd || '',
          text: kt.answer + suffix,
          action: act
        };
      }
    });

    // 3. Direct open-issue text match (Era 1-5)
    if (world.eraIdx !== 0) {
      issues.forEach(function (it) {
        var titleLow = it.title.toLowerCase();
        var hay = (titleLow + ' ' + (it.symptom || '') + ' ' + (it.why || '') + ' ' + it.file).toLowerCase();
        var sc = qLower.indexOf(titleLow) !== -1 ? 22 : 0;
        tokens.forEach(function (t, ti) {
          var st = stemmedTokens[ti];
          if (hay.indexOf(t) !== -1 || (st.length >= 4 && hay.indexOf(st) !== -1)) {
            sc += titleLow.indexOf(t) !== -1 ? 5.5 : (t.length >= 4 ? 3.5 : 1.8);
          }
        });
        if (sc > 0 && it.ownerNpc === npcId) sc += 1.2;
        if (sc > bestScore) {
          bestScore = sc;
          bestResult = {
            kind: 'issue',
            key: 'issue:' + it.id,
            score: sc,
            ownerNpc: it.ownerNpc,
            cmd: 'cat ' + it.file,
            text: formatWhyFirstIssue(it),
            action: { label: 'Open ' + it.file.split('/').pop() + ' ->', file: it.file, station: 'desk' }
          };
        }
      });
    }

    if (bestResult && bestScore >= 4.5) return bestResult;

    // 4. Fallback lookup across WORLD_RUNBOOKS, AIPE.MODULES, and AIPE.CAREER_CODEX
    if (tokens.length > 0) {
      var runbooks = AIPE.WORLD_RUNBOOKS || {};
      Object.keys(runbooks).forEach(function (rk) {
        var lines = String(runbooks[rk] || '').split('\n');
        lines.forEach(function (ln, idx) {
          var cleanLn = ln.replace(/^#+\s*/, '').replace(/^[-*]\s*/, '').trim();
          if (!cleanLn) return;
          var low = cleanLn.toLowerCase();
          var sc = 0;
          tokens.forEach(function (t) {
            if (low.indexOf(t) !== -1) sc += t.length >= 4 ? 3.5 : 1.5;
          });
          if (sc > bestScore) {
            bestScore = sc;
            bestResult = {
              kind: 'runbook',
              key: rk + ':' + idx,
              score: sc,
              ownerNpc: npcId,
              text: 'From `' + rk + '`: ' + cleanLn,
              action: { label: 'Run cat ' + rk + ' ->', cmd: 'cat ' + rk, station: 'desk' }
            };
          }
        });
      });

      var mods = AIPE.MODULES || [];
      mods.forEach(function (mod) {
        var items = (mod.keyTakeaways || []).concat(mod.formulasOrCommands || []);
        items.forEach(function (item, idx) {
          var low = String(item || '').toLowerCase();
          var sc = 0;
          tokens.forEach(function (t) {
            if (low.indexOf(t) !== -1) sc += t.length >= 4 ? 3.2 : 1.2;
          });
          if (sc > bestScore) {
            bestScore = sc;
            bestResult = {
              kind: 'module',
              key: mod.id + ':' + idx,
              score: sc,
              ownerNpc: npcId,
              text: mod.code + ' (' + mod.title + '): ' + item,
              action: { label: 'Open Desk Workspace ->', station: 'desk' }
            };
          }
        });
      });
    }

    return bestResult && bestScore >= 3.2 ? bestResult : null;
  }

  function inspectLiveFile(world, fp) {
    var liveRaw = world.files && world.files[fp];
    var workRaw = (world.workingFiles && world.workingFiles[fp]) || liveRaw;
    if (!workRaw && !liveRaw) return null;
    var kv = AIPE.WorldSim ? AIPE.WorldSim.parseKeyValues(workRaw) : {};
    var issues = (world.metrics && world.metrics.issues) || [];
    var fileIssues = issues.filter(function (i) { return i.file === fp; });
    var keysCount = Object.keys(kv).length;
    var shortName = fp.split('/').pop();
    var isDirty = !!(liveRaw && workRaw && liveRaw !== workRaw);
    var dirtyNote = isDirty
      ? (fp === 'apps/proxy/Dockerfile'
          ? ' Working Tree has unapplied edits — run `docker build -t ghcr.io/kestrel/proxy:v2 .` + `docker push ghcr.io/kestrel/proxy:v2` + `kubectl apply -f .` to put them live.'
          : ' Working Tree has unapplied edits — run `kubectl apply -f ' + fp + '` (or `git add . && git commit -m "fix" && git push`) to put them live.')
      : '';

    if (fileIssues.length === 0) {
      return {
        text: 'Live scan of `' + fp + '` (' + keysCount + ' keys parsed): all checks are passing right now!' + dirtyNote,
        action: { label: 'View ' + shortName + ' ->', file: fp, station: 'desk' },
        topicKey: 'file:' + fp
      };
    }

    var preview = fileIssues.slice(0, 2).map(function (it) {
      return (it.severity === 'crit' ? '[CRIT] ' : '[WARN] ') + it.title + ': ' + (it.symptom || it.title) + ' Why: ' + (it.why || it.detail) + ' Fix: ' + it.detail;
    }).join(' | ');
    return {
      text: 'Live scan of `' + fp + '` found ' + fileIssues.length + ' open item' + (fileIssues.length > 1 ? 's' : '') + ' — ' + preview + dirtyNote,
      action: { label: 'Edit ' + shortName + ' ->', file: fp, station: 'desk' },
      topicKey: 'file:' + fp
    };
  }

  function resolveFollowUp(world, npcId, qLower, firstName, wantCmd, wantSimple) {
    var ctx = world && world.npcContext && world.npcContext[npcId];
    if (!ctx) return null;
    if (wantCmd && ctx.cmd) {
      return {
        text: firstName + ': Here is the exact command to run: `' + ctx.cmd + '`',
        cmd: ctx.cmd,
        action: ctx.file ? { label: 'Open ' + ctx.file.split('/').pop() + ' ->', file: ctx.file, station: 'desk' } : { label: 'Run in Desk ->', cmd: ctx.cmd, station: 'desk' },
        topicKey: ctx.topicKey || ('followup:' + npcId)
      };
    }
    if (wantSimple && ctx.simple) {
      return {
        text: firstName + ': In plain English — ' + ctx.simple + (ctx.cmd ? ' Command: `' + ctx.cmd + '`' : ''),
        simple: ctx.simple,
        cmd: ctx.cmd,
        action: ctx.file ? { label: 'Open ' + ctx.file.split('/').pop() + ' ->', file: ctx.file, station: 'desk' } : null,
        topicKey: ctx.topicKey || ('followup:' + npcId)
      };
    }
    if (ctx.summary) {
      return {
        text: firstName + ': To recap — ' + ctx.summary + (ctx.cmd ? ' Next command: `' + ctx.cmd + '`' : ''),
        cmd: ctx.cmd,
        simple: ctx.simple,
        action: ctx.file ? { label: 'Open ' + ctx.file.split('/').pop() + ' ->', file: ctx.file, station: 'desk' } : null,
        topicKey: ctx.topicKey || ('followup:' + npcId)
      };
    }
    return null;
  }

  function buildInteractiveReply(world, npcId, questionText) {
    var m = world.metrics || (AIPE.WorldSim ? AIPE.WorldSim.evaluateWorld(world) : {});
    var issues = m.issues || [];
    var ownIssues = issues.filter(function (i) { return i.ownerNpc === npcId; });
    var activeFault = (world.activeFaults || []).find(function (f) { return f.ownerNpc === npcId; });
    var meta = getStoryNpcMeta(npcId);
    var deskLayout = (getNav() && getNav().DESK_LAYOUT) || {};
    var domain = (deskLayout[npcId] && deskLayout[npcId].domain) || meta.role;
    var eraObj = (AIPE.WORLD_ERAS || [])[world.eraIdx || 0] || {};
    var rawQ = String(questionText || '').trim();
    var qLower = rawQ.toLowerCase();
    var tokens = tokenize(rawQ);
    var hints = AIPE.WorldShell ? AIPE.WorldShell.getEraCommandHints(world.eraIdx || 0) : ['docker inspect proxy'];
    var firstName = meta.name.split(' ')[0];
    var wantCmd = wantsExactCommand(qLower);
    var wantSimple = wantsSimpler(qLower);

    if (world.eraIdx === 0 && AIPE.BeginnerGuide && AIPE.BeginnerGuide.STAGE0_COMPONENTS) {
      var s0r = stage0Reply(world, qLower, firstName, npcId, tokens, rawQ, wantCmd, wantSimple);
      rememberNpcTopic(world, npcId, s0r);
      return s0r;
    }

    // Urgent Maya anger reminder in Era 5
    var preNote = (world.evidenceDestroyed && npcId === 'maya')
      ? 'Also, next time run `tcpdump` BEFORE deleting pods! '
      : '';

    // 0a. Last terminal error diagnostics
    if (asksAboutError(qLower) && world.lastTerminal && !world.lastTerminal.ok) {
      var errDiag = diagnoseLastTerminalError(world, wantCmd);
      if (errDiag) {
        var errRes = {
          text: preNote + errDiag.text,
          cmd: errDiag.cmd,
          action: errDiag.file ? { label: 'Open ' + errDiag.file.split('/').pop() + ' ->', file: errDiag.file, station: 'desk' } : { label: 'Open Desk Shell ->', station: 'desk' },
          topicKey: 'last-error'
        };
        rememberNpcTopic(world, npcId, errRes);
        return errRes;
      }
    }

    // 0b. Working Tree vs Live Cluster deploy status query
    if (asksAboutWorkingTree(qLower) && AIPE.WorldSim && AIPE.WorldSim.getUnappliedFiles) {
      var unapp = AIPE.WorldSim.getUnappliedFiles(world);
      var imgDirty = AIPE.WorldSim.isImageDirty && AIPE.WorldSim.isImageDirty(world);
      var wtText = !unapp.length
        ? 'Your Working Tree is clean — every local edit is already live on the cluster.'
        : 'You have ' + unapp.length + ' unapplied file(s) in your Working Tree (`' + unapp.join(', ') + '`). Editing with `set` does not touch the Live Cluster until deployed: ' +
          (imgDirty
            ? 'since `apps/proxy/Dockerfile` changed, run `docker build -t ghcr.io/kestrel/proxy:v2 .` then `docker push ghcr.io/kestrel/proxy:v2`, then `kubectl apply -f .`.'
            : 'run `kubectl apply -f ' + unapp[0] + '` (or `git add . && git commit -m "fix" && git push`).');
      var wtRes = {
        text: preNote + wtText,
        cmd: imgDirty ? 'docker build -t ghcr.io/kestrel/proxy:v2 . && docker push ghcr.io/kestrel/proxy:v2 && kubectl apply -f .' : ('kubectl apply -f ' + (unapp[0] || '.')),
        action: { label: 'Open Desk Terminal ->', file: unapp[0] || '', station: 'desk' },
        topicKey: 'working-tree-status'
      };
      rememberNpcTopic(world, npcId, wtRes);
      return wtRes;
    }

    // Check specific technical/topic match FIRST so e.g. "what is exit 137?" or "what is wrong in Makefile?" never gets swallowed
    var matchedFile = null;
    for (var fi = 0; fi < FILE_ALIASES.length; fi++) {
      if (hasAnyPhrase(qLower, FILE_ALIASES[fi].keys)) {
        if (qLower.indexOf(FILE_ALIASES[fi].file.toLowerCase()) !== -1 || qLower.indexOf(FILE_ALIASES[fi].keys[0]) !== -1) {
          matchedFile = FILE_ALIASES[fi].file;
          break;
        }
      }
    }

    var kbMatch = findBestKnowledgeOrIssue(world, npcId, qLower, tokens, m);

    // 0c. Conversational follow-up ("why?", "explain simpler", "exact command") when no new topic matched strongly
    if (wantsFollowUp(qLower, tokens) && (!kbMatch || kbMatch.score < 6)) {
      var fUp = resolveFollowUp(world, npcId, qLower, firstName, wantCmd, wantSimple);
      if (fUp) {
        rememberNpcTopic(world, npcId, fUp);
        return fUp;
      }
    }

    // 1. Greeting check (pure greeting without technical tokens)
    if (hasWholeWord(qLower, ['hi', 'hello', 'hey', 'yo', 'greetings', 'morning']) && tokens.length <= 1 && !matchedFile && !kbMatch) {
      var topOpen = ownIssues[0] || issues[0];
      return {
        text: preNote + 'Hey! I am ' + meta.name + ' (' + meta.role + '). In Era ' + (world.eraIdx || 0) + ', our mission is: ' + (eraObj.missionPurpose || eraObj.subtitle || '') + ' ' +
          (topOpen ? 'Right now my biggest worry is `' + topOpen.title + '`: ' + topOpen.symptom + ' Ask why any check matters or click Quick Questions!' : 'My queue looks green (`TTFT ' + m.ttftMs + 'ms`, `' + m.monthlyBurnEur + ' EUR/mo`).'),
        action: topOpen ? { label: 'Open ' + topOpen.file.split('/').pop() + ' ->', file: topOpen.file, station: 'desk' } : { label: 'Walk to Desk ->', station: 'desk' },
        topicKey: 'greet:' + npcId
      };
    }

    // 2. Era Mission / "What is this task for?" Intent
    if (hasAnyPhrase(qLower, ['what is this task', 'what is the task', 'what is our task', 'what is this era', 'task for', 'mission', 'goal', 'purpose', 'why am i', 'what are we doing', 'what are we building', 'what are we trying'])) {
      var topRisk = ownIssues[0] || issues[0];
      var missionTxt = 'Our mission in Era ' + (world.eraIdx || 0) + ' (' + (eraObj.name || 'Platform') + '): ' + (eraObj.missionPurpose || eraObj.subtitle || '');
      if (topRisk) {
        missionTxt += ' Biggest risk open now — `' + topRisk.title + '`: ' + topRisk.symptom + ' (' + topRisk.why + ')';
      } else {
        missionTxt += ' All checks are currently green and ready for the Boardroom!';
      }
      return {
        text: preNote + missionTxt,
        action: topRisk ? { label: 'Inspect ' + topRisk.file.split('/').pop() + ' ->', file: topRisk.file, station: 'desk' } : { label: 'Walk to Boardroom ->', station: 'boardroom' },
        topicKey: 'mission:' + (world.eraIdx || 0)
      };
    }

    // 3. Identity / Role question
    if (hasAnyPhrase(qLower, ['who are you', 'what do you do', 'your role', 'your job', 'about you'])) {
      return {
        text: meta.name + ' — ' + meta.role + '. ' + (meta.bio || '') + ' My domain on this floor covers ' + domain + '.',
        action: ownIssues[0] ? { label: 'Check ' + ownIssues[0].file.split('/').pop() + ' ->', file: ownIssues[0].file, station: 'desk' } : null,
        topicKey: 'role:' + npcId
      };
    }

    // 4. Explicit File Inspection (reports Why-First problem + reason + fix)
    if (matchedFile && (!kbMatch || kbMatch.score < 10 || hasAnyPhrase(qLower, ['wrong', 'open', 'status', 'check', 'inside', 'broken', 'fix in']))) {
      var fRes = inspectLiveFile(world, matchedFile);
      if (fRes) {
        return {
          text: preNote + fRes.text,
          action: fRes.action,
          topicKey: fRes.topicKey
        };
      }
    }

    // 5. Ship / Boardroom readiness
    if (hasAnyPhrase(qLower, ['ship', 'ready', 'sign off', 'sign-off', 'boardroom', 'ending', 'promote']) && (!kbMatch || kbMatch.score < 7)) {
      var shipTxt = m.eraReadyClean
        ? 'All checks are green! Walk into the Boardroom for a Clean Era Ship (+180 XP).'
        : m.eraReadyDebt
          ? 'Critical reliability blockers are cleared (' + m.warningCount + ' warning' + (m.warningCount === 1 ? '' : 's') + ' left). You can ship with Tech Debt in the Boardroom or fix the warnings for a Clean Ship.'
          : 'Not ready to ship yet — ' + m.criticalCount + ' critical blocker' + (m.criticalCount === 1 ? '' : 's') + ' remain. Fix criticals first before asking the Board.';
      var topCrit = issues.find(function (x) { return x.severity === 'crit'; }) || issues[0];
      return {
        text: preNote + shipTxt,
        action: (m.eraReadyClean || m.eraReadyDebt)
          ? { label: 'Walk to Boardroom ->', station: 'boardroom' }
          : (topCrit ? { label: 'Fix ' + topCrit.file.split('/').pop() + ' ->', file: topCrit.file, station: 'desk' } : null),
        topicKey: 'ship-check'
      };
    }

    // 6. List / Next Step / Status summary (with Era purpose + Why-First top risk)
    if (hasAnyPhrase(qLower, ['list', 'all issues', 'what is broken', "what's broken", 'what is wrong', "what's wrong", 'next step', 'what should i do', 'status', 'stuck', 'checklist']) && !matchedFile) {
      var targetList = ownIssues.length > 0 ? ownIssues : issues;
      if (activeFault) {
        return {
          text: preNote + 'Immediate priority — `' + activeFault.title + '`: ' + activeFault.fixHint,
          action: { label: activeFault.id === 'fault-xid79' ? 'Open Rack Topology ->' : 'Investigate in Desk ->', file: activeFault.fileHint || '', station: activeFault.id === 'fault-xid79' ? 'rack' : 'desk' },
          topicKey: 'list-fault'
        };
      }
      if (targetList.length === 0) {
        return {
          text: 'Zero open issues across the entire cluster right now! TTFT `' + m.ttftMs + 'ms`, Monthly `' + m.monthlyBurnEur + ' EUR`. Ready for the Boardroom.',
          action: { label: 'Walk to Boardroom ->', station: 'boardroom' },
          topicKey: 'list-clear'
        };
      }
      var ordered = targetList.slice().sort(function (a, b) { return (a.severity === 'crit' ? 0 : 1) - (b.severity === 'crit' ? 0 : 1); });
      var prefix = ownIssues.length > 0
        ? 'Goal: ' + (eraObj.missionPurpose || '') + ' On my desk (' + ownIssues.length + ' open) — '
        : 'My own layer is clean, though the cluster still has ' + issues.length + ' open items — ';
      return {
        text: preNote + prefix + formatWhyFirstIssue(ordered[0]),
        action: { label: 'Open ' + ordered[0].file.split('/').pop() + ' ->', file: ordered[0].file, station: 'desk' },
        topicKey: 'list-issues'
      };
    }

    // 7. Live Telemetry & Metrics query
    if (hasAnyPhrase(qLower, ['ttft', 'itl', 'latency', 'rps', 'throughput', 'error rate', 'error budget', 'trust', 'lockdown', 'cost', 'spend', 'money', 'eur', 'bill', 'slow']) && (!kbMatch || kbMatch.score < 7)) {
      var errBud = (AIPE.State && AIPE.State.get && typeof AIPE.State.get().errorBudget === 'number') ? AIPE.State.get().errorBudget.toFixed(1) : '100.0';
      var topTip = ownIssues[0] || issues[0];
      var metricNote = 'Live Telemetry: TTFT `' + m.ttftMs + 'ms`, ITL `' + m.itlMs + 'ms`, Throughput `' + m.rps + ' req/s`, Error Rate `' + m.errorRatePct + '%`, Monthly Spend `' + m.monthlyBurnEur + ' EUR/mo`, Security `' + m.securityScore + '/100`, Error Budget `' + errBud + '%`.';
      if (kbMatch) {
        metricNote += ' ' + kbMatch.text;
      } else if (topTip) {
        metricNote += ' Biggest lever: ' + formatWhyFirstIssue(topTip);
      }
      return {
        text: preNote + metricNote,
        action: topTip ? { label: 'Open ' + topTip.file.split('/').pop() + ' ->', file: topTip.file, station: 'desk' } : null,
        topicKey: 'metrics'
      };
    }

    // 8. How to play / run shell probes / gather evidence
    if (hasAnyPhrase(qLower, ['how do i play', 'how to play', 'how does this work', 'where do i start', 'how do i fix', 'how to fix', 'run probe', 'what command']) && (!kbMatch || kbMatch.score < 5.5)) {
      var probe = hints[0] || 'help';
      var guideOwn = ownIssues[0] || issues[0];
      return {
        text: preNote + 'Mission: ' + (eraObj.missionPurpose || '') + ' Step 1 — Run `' + probe + '` in the Desk shell to see the live symptom and capture Evidence. Step 2 — Check why each rule matters in Desk (`' + (guideOwn ? guideOwn.file : 'Makefile') + '`), edit the config, and click Apply Config.',
        action: { label: 'Run ' + probe + ' in Shell ->', cmd: probe, station: 'desk' },
        topicKey: 'how-to-play'
      };
    }

    // 9. Weighted Technical Knowledge / Why-First Issue / Runbook / Curriculum Match
    if (kbMatch) {
      var handoff = (kbMatch.ownerNpc && kbMatch.ownerNpc !== npcId)
        ? ' (' + getStoryNpcMeta(kbMatch.ownerNpc).name.split(' ')[0] + ' owns that layer directly, so check with them on the Floor too.)'
        : '';
      var kbText = (wantSimple && kbMatch.simple) ? kbMatch.simple : kbMatch.text;
      if (wantCmd && kbMatch.cmd) kbText += ' Exact command: `' + kbMatch.cmd + '`';
      var kbRes = {
        text: preNote + kbText + handoff,
        simple: kbMatch.simple || '',
        cmd: kbMatch.cmd || '',
        action: kbMatch.action,
        topicKey: kbMatch.key
      };
      rememberNpcTopic(world, npcId, kbRes);
      return kbRes;
    }

    // 10. Natural Conversational Fallback
    var snippet = rawQ.length > 42 ? rawQ.slice(0, 39) + '...' : rawQ;
    var hintA = hints[0] || 'docker inspect proxy';
    var suggFile = (ownIssues[0] || issues[0]) ? (ownIssues[0] || issues[0]).file : 'Makefile';
    return {
      text: 'I heard `' + snippet + '`, though I did not match a specific platform topic there. Try asking: "What is this task for?", "Why did that fail?", "What is unapplied?", what is wrong in `' + suggFile + '`, or tap a Quick Question chip above!',
      action: { label: 'Run ' + hintA + ' ->', cmd: hintA, station: 'desk' },
      topicKey: null
    };
  }

  function buildOfflineReply(world, npcId, questionText) {
    return buildInteractiveReply(world, npcId, questionText).text;
  }

  function stage0Explain(pad, playerName) {
    var intro = (AIPE.BeginnerGuide && AIPE.BeginnerGuide.formatStage0Line)
      ? AIPE.BeginnerGuide.formatStage0Line(pad.storyIntro || pad.whatIsIt, playerName)
      : (pad.storyIntro || pad.whatIsIt);
    return intro + ' ' + pad.analogyBody + ' Why we build it: ' + pad.whyItMatters;
  }

  function stage0Reply(world, qLower, firstName, npcId, tokens, rawQ, wantCmd, wantSimple) {
    var bg = AIPE.BeginnerGuide;
    var prog = bg.getStage0Progress(world);
    var comps = bg.STAGE0_COMPONENTS;
    var stApi = AIPE.State && AIPE.State.get ? AIPE.State.get() : null;
    var playerName = (stApi && stApi.profile && stApi.profile.playerName) || 'Alex';
    var activePad = (world.activeStation && world.activeStation.indexOf('s0-') === 0)
      ? bg.getStage0Component(world.activeStation)
      : (prog.nextPad || comps[0]);
    var activeEntry = activePad && world.academyBuild && world.academyBuild[activePad.id]
      ? world.academyBuild[activePad.id]
      : { steps: [], built: false };
    var nowIdx = 0;
    if (activePad && activePad.steps) {
      var foundIdx = activePad.steps.findIndex(function (_, i) { return !(activeEntry.steps && activeEntry.steps[i]); });
      nowIdx = foundIdx !== -1 ? foundIdx : activePad.steps.length - 1;
    }
    var nowStep = activePad && activePad.steps && activePad.steps[nowIdx];
    var nowSpec = nowStep && nowStep.interactive;

    // 1. Last terminal error diagnostics in Era 0
    if (asksAboutError(qLower) && world.lastTerminal && !world.lastTerminal.ok) {
      var errDiag = diagnoseLastTerminalError(world, wantCmd);
      if (errDiag) {
        return {
          text: firstName + ': ' + errDiag.text,
          cmd: errDiag.cmd || (nowStep && nowStep.cmd) || '',
          action: activePad ? { label: 'Open ' + activePad.shortName + ' ->', station: activePad.id } : null,
          topicKey: 'stage0-error'
        };
      }
    }

    // 2. Follow-ups ("why?", "explain simpler", "give me the exact command") using recent NPC memory
    if (wantsFollowUp(qLower, tokens || []) && !asksAboutCurrentStep(qLower)) {
      var fUp = resolveFollowUp(world, npcId, qLower, firstName, wantCmd, wantSimple);
      if (fUp) return fUp;
    }

    // 3. Active step / "what do I do now?" / "what command do I run right now?"
    if (asksAboutCurrentStep(qLower) || (wantCmd && tokens.length <= 4)) {
      if (prog.allBuilt) {
        return {
          text: firstName + ': All 5 Foundations are built and verified, ' + playerName + '! Click Enter Era 1 Live Floor to open Kestrel AI.',
          action: { label: 'Open Gateway & Finish ->', station: 's0-gateway' },
          topicKey: 'stage0-done'
        };
      }
      if (activePad && nowStep && nowSpec) {
        var stepReply = firstName + ': On Foundation ' + activePad.num + ' (' + activePad.shortName + '), Step ' + (nowIdx + 1) + '/' + activePad.steps.length + ' is "' + nowStep.title + '". ' + nowStep.detail;
        if (wantCmd) {
          stepReply += ' Exact command: `' + nowStep.cmd + '`';
        } else {
          stepReply += ' Pattern: `' + (nowSpec.pattern || nowStep.cmd) + '` (ask "what command?" if you want the exact command).';
        }
        return {
          text: stepReply,
          simple: activePad.analogyBody,
          cmd: nowStep.cmd,
          action: { label: 'Walk to ' + activePad.shortName + ' ->', station: activePad.id },
          topicKey: 'stage0-step:' + activePad.id + ':' + nowIdx
        };
      }
    }

    // 4. Greetings in Era 0 stay in Era 0
    if (hasWholeWord(qLower, ['hi', 'hello', 'hey', 'yo', 'greetings', 'morning']) && (tokens || []).length <= 1) {
      return {
        text: firstName + ': Hey ' + playerName + '! Right now we are building Foundation ' + (activePad ? activePad.num + ' (' + activePad.shortName + ')' : '1') +
          (nowStep ? ' — next up is Step ' + (nowIdx + 1) + ': ' + nowStep.title + '.' : '.'),
        cmd: nowStep ? nowStep.cmd : '',
        action: activePad ? { label: 'Walk to ' + activePad.shortName + ' ->', station: activePad.id } : null,
        topicKey: 'stage0-greet:' + npcId
      };
    }

    // 5. Whole-Foundation overview questions
    var has = function (words) { return hasAnyPhrase(qLower, words); };
    if (has(['empty', 'why does this room', 'scratch', 'bare concrete'])) {
      return {
        text: firstName + ': This loft starts empty on purpose, ' + playerName + '. Real platforms are built one layer at a time, and if you watch each piece appear you will understand what every cable does. ' + (prog.nextPad ? 'Next up is ' + prog.nextPad.shortName + '.' : 'You have built everything already.'),
        action: prog.nextPad ? { label: 'Walk to ' + prog.nextPad.shortName + ' ->', station: prog.nextPad.id } : null,
        topicKey: 'stage0-empty'
      };
    }
    var pad = null;
    if (has(['what is docker', 'why do we need docker', 'what is a container'])) pad = comps[1];
    else if (has(['what is kubernetes', 'how is kubernetes', 'how is it initialized'])) pad = comps[2];
    else if (has(['what is git', 'what is a makefile'])) pad = comps[0];
    if (pad) {
      return {
        text: stage0Explain(pad, playerName),
        simple: pad.analogyBody,
        cmd: pad.steps[0] ? pad.steps[0].cmd : '',
        action: { label: 'Walk to ' + pad.shortName + ' ->', station: pad.id },
        topicKey: 'stage0-' + pad.id
      };
    }

    // 6. Specific technical concepts in Era 0 (kubeconfig, Cilium CNI, nvidia-smi, vLLM, ghcr.io, curl -N, git add, etc.)
    var kbS0 = findBestKnowledgeOrIssue(world, npcId, qLower, tokens || [], {});
    if (kbS0 && kbS0.score >= 3.2) {
      var ans = (wantSimple && kbS0.simple) ? kbS0.simple : kbS0.text;
      if (wantCmd && kbS0.cmd) ans += ' Exact command: `' + kbS0.cmd + '`';
      return {
        text: firstName + ': ' + ans,
        simple: kbS0.simple || '',
        cmd: kbS0.cmd || '',
        action: kbS0.action,
        topicKey: kbS0.key
      };
    }

    // 7. Broad pad match if someone asks generically about a Foundation
    var broadPad = null;
    if (has(['git', 'makefile', 'repo', 'recipe'])) broadPad = comps[0];
    else if (has(['docker', 'container', 'image'])) broadPad = comps[1];
    else if (has(['control plane', 'etcd', 'apiserver', 'scheduler', 'kubernetes', 'k8s'])) broadPad = comps[2];
    else if (has(['worker', 'gpu', 'kubelet', 'node', 'vm'])) broadPad = comps[3];
    else if (has(['gateway', 'sse', 'stream', 'metrics'])) broadPad = comps[4];
    if (broadPad) {
      return {
        text: stage0Explain(broadPad, playerName),
        simple: broadPad.analogyBody,
        action: { label: 'Walk to ' + broadPad.shortName + ' ->', station: broadPad.id },
        topicKey: 'stage0-' + broadPad.id
      };
    }

    // 8. Era 0 grounded fallback (never leaks Era 1 issues!)
    var snip0 = rawQ && rawQ.length > 40 ? rawQ.slice(0, 37) + '...' : (rawQ || '');
    return {
      text: firstName + ': I heard `' + snip0 + '`, ' + playerName + '. Right now in Era 0 we are on Foundation ' + (activePad ? activePad.num + ' (' + activePad.shortName + ')' : '1') +
        (nowStep ? ' — Step ' + (nowIdx + 1) + ': ' + nowStep.title + '.' : '.') +
        ' Ask "what command do I run?", "why did that fail?", or ask about `kubeconfig`, `Cilium CNI`, `nvidia-smi`, `vLLM`, or `ghcr.io`.',
      cmd: nowStep ? nowStep.cmd : '',
      action: activePad ? { label: 'Walk to ' + activePad.shortName + ' ->', station: activePad.id } : null,
      topicKey: null
    };
  }

  function explainStage0PadInChat(world, padId, npcId) {
    var bg = AIPE.BeginnerGuide;
    var pad = bg && bg.getStage0Component(padId);
    if (!world || !pad) return '';
    var activeIds = bg.getStage0ActiveNpcIds ? bg.getStage0ActiveNpcIds(world) : ['maya'];
    var speakerId = (npcId && activeIds.indexOf(npcId) !== -1) ? npcId : ((pad.leadNpc && activeIds.indexOf(pad.leadNpc) !== -1) ? pad.leadNpc : 'maya');
    var meta = getStoryNpcMeta(speakerId);
    var stApi = AIPE.State && AIPE.State.get ? AIPE.State.get() : null;
    var playerName = (stApi && stApi.profile && stApi.profile.playerName) || 'Alex';
    var answer = stage0Explain(pad, playerName);
    logExchange(world, speakerId, 'YOU', 'What is ' + pad.shortName + ' and why do we build it?');
    logExchange(world, speakerId, meta.name, answer, { label: 'Walk to ' + pad.shortName + ' ->', station: pad.id });
    return answer;
  }

  function getSuggestedQuestions(world, npcId) {
    if (world && world.eraIdx === 0) {
      return [
        'What should I build next?',
        'Why does this room start empty?',
        'What is Docker and why do we need it?',
        'What is Kubernetes and how is it initialized?'
      ];
    }
    var m = world.metrics || (AIPE.WorldSim ? AIPE.WorldSim.evaluateWorld(world) : {});
    var issues = m.issues || [];
    var ownIssues = issues.filter(function (i) { return i.ownerNpc === npcId; });
    var topOwn = ownIssues.find(function (i) { return i.severity === 'crit'; }) || ownIssues[0] || issues[0];
    var prompts = ['What is our mission in Era ' + (world.eraIdx || 0) + '?'];

    if (topOwn) {
      prompts.push('Why does ' + topOwn.title.toLowerCase() + ' matter?');
      prompts.push('What is wrong in ' + topOwn.file + '?');
    } else {
      prompts.push('What is my live cluster status?');
    }

    var eraPrompts = {
      maya: ['What is exit 137 and ulimit?', 'Why did 0.9% ECONNRESET happen?'],
      devon: ['How does KV cache math work?', 'Why use Kueue gang + 686 evals?'],
      elena: ['Why do SSE streams drop?', 'How does vLLM prefix cache help?'],
      priya: ['How many H100s for 70B @ 500?', 'Why use SM_ACTIVE over gpu-util?'],
      lukas: ['How do we stop indirect prompt injection?', 'What does EU AI Act Art. 26(6) require?']
    };
    var era5Prompts = {
      maya: ['Why did the trace split at the gateway?'],
      devon: ['How do we gate a prompt change in CI?', "Why does the bot cite last month's policy?"],
      lukas: ["How do we stop RAG returning another tenant's documents?"]
    };
    var extra = (eraPrompts[npcId] || ['What should I fix next?']).slice();
    if (world.eraIdx === 5 && era5Prompts[npcId]) extra = era5Prompts[npcId].concat(extra);
    extra.forEach(function (q) {
      if (prompts.indexOf(q) === -1) prompts.push(q);
    });
    // Era 5 carries the LLMOps prompts (evals, tracing, RAG) on top of the usual four.
    return prompts.slice(0, world.eraIdx === 5 ? 6 : 4);
  }

  function explainIssueInChat(world, npcId, issueId) {
    if (!world) return '';
    var m = world.metrics || (AIPE.WorldSim ? AIPE.WorldSim.evaluateWorld(world) : {});
    var issues = m.issues || [];
    var it = issues.find(function (x) { return x.id === issueId; }) ||
      issues.find(function (x) { return x.ownerNpc === npcId; }) ||
      issues[0];
    if (!it) return buildInteractiveReply(world, npcId, 'What is this task for?').text;

    var meta = getStoryNpcMeta(npcId);
    var q = 'Why does "' + it.title + '" matter?';
    var answer = formatWhyFirstIssue(it);
    var act = { label: 'Open ' + it.file.split('/').pop() + ' in Desk ->', file: it.file, station: 'desk' };
    logExchange(world, npcId, 'YOU', q);
    logExchange(world, npcId, meta.name, answer, act);
    return answer;
  }

  function buildNpcLlmContext(world, npcId) {
    if (world.eraIdx === 0 && AIPE.BeginnerGuide) {
      var pr = AIPE.BeginnerGuide.getStage0Progress(world);
      var pad = (world.activeStation && world.activeStation.indexOf('s0-') === 0)
        ? AIPE.BeginnerGuide.getStage0Component(world.activeStation)
        : pr.nextPad;
      var lt0 = world.lastTerminal;
      return 'Era 0 Ground Zero (' + pr.builtCount + '/' + pr.totalCount + ' Foundations built). ' +
        (pad ? 'Active Foundation: ' + pad.shortName + '. ' : '') +
        (lt0 ? 'Last terminal command: `' + lt0.cmd + '` -> ' + lt0.output : '');
    }
    var m = world.metrics || {};
    var cfgFiles = world.files ? Object.keys(world.files).join(', ') : '';
    var unapp = (AIPE.WorldSim && AIPE.WorldSim.getUnappliedFiles) ? AIPE.WorldSim.getUnappliedFiles(world) : [];
    var lt1 = world.lastTerminal;
    return 'Era ' + (world.eraIdx || 0) + ', TTFT ' + m.ttftMs + 'ms, Err ' + m.errorRatePct + '%, Monthly ' + m.monthlyBurnEur + ' EUR, Sec ' + m.securityScore +
      '/100, Files: ' + cfgFiles +
      ', Unapplied Working Tree: ' + (unapp.length ? unapp.join(', ') : 'none') +
      ', Open Issues: ' + (m.issues || []).slice(0, 5).map(function (i) { return i.title + ' (' + i.file + ')'; }).join('; ') +
      (lt1 ? ', Last terminal: `' + lt1.cmd + '` -> ' + lt1.output : '');
  }

  function askNpc(world, npcId, questionText, stateApi, onAsyncReply, responder) {
    var meta = getStoryNpcMeta(npcId);
    var firstName = meta.name.split(' ')[0];
    var q = String(questionText || '').trim();
    if (!q) return '';
    logExchange(world, npcId, 'YOU', q);

    var res = buildInteractiveReply(world, npcId, q);
    rememberNpcTopic(world, npcId, res);

    // Reward genuine first-time technical/diagnostic questions (capped at +6 per run)
    if (res.topicKey && stateApi && typeof stateApi.adjustTrust === 'function') {
      if (!world.askedTopics) world.askedTopics = {};
      var bonusKeys = Object.keys(world.askedTopics);
      if (!world.askedTopics[res.topicKey] && bonusKeys.length < 6) {
        world.askedTopics[res.topicKey] = true;
        stateApi.adjustTrust(npcId, 1, 'calm');
      }
    }

    var activeResponder = responder || AIPE.OptionalLLM || null;
    var canQuery = !!(activeResponder && typeof activeResponder.queryNpc === 'function' &&
      (typeof activeResponder.isAvailable === 'function'
        ? activeResponder.isAvailable()
        : !!(activeResponder.getConfig && activeResponder.getConfig().enabled)));

    if (canQuery) {
      if (!world.npcHistory) world.npcHistory = {};
      if (!world.npcHistory[npcId]) world.npcHistory[npcId] = [];
      // Exclude the just-logged YOU message so provider adapters do not duplicate it
      var prior = world.npcHistory[npcId].slice(0, -1).filter(function (h) { return h && !h.pending; });
      var histSlice = prior.slice(-6).map(function (h) {
        return { role: (h.from && h.from.indexOf('YOU') === 0) ? 'user' : 'assistant', content: h.text };
      });
      var pendingEntry = createPendingExchange(world, npcId, meta.name, firstName + ' is thinking...');
      var ctxSum = buildNpcLlmContext(world, npcId);
      var started = activeResponder.queryNpc(meta, q, ctxSum, histSlice, function (err, llmReply) {
        var finalText = (!err && llmReply)
          ? llmReply
          : ('(Offline fallback' + ((err && err.message) ? (' — ' + err.message) : '') + ') ' + res.text);
        settleExchange(world, npcId, pendingEntry, finalText, res.action, {
          msgId: 'chat-llm-' + npcId + '-' + Math.round((world.simTimeSec || 0) * 10) + '-' + world.npcHistory[npcId].length
        });
        if (typeof onAsyncReply === 'function') onAsyncReply(pendingEntry.text);
      });
      if (started) return pendingEntry.text;
      // If responder declined synchronously, remove pending and fall through to offline log
      if (world.npcHistory[npcId][world.npcHistory[npcId].length - 1] === pendingEntry) {
        world.npcHistory[npcId].pop();
      }
    }

    logExchange(world, npcId, meta.name, res.text, res.action);
    return res.text;
  }

  function getSignOffReview(world) {
    var m = world.metrics || (AIPE.WorldSim ? AIPE.WorldSim.evaluateWorld(world) : {});
    var crits = (m.issues || []).filter(function (i) { return i.severity === 'crit'; });
    var warns = (m.issues || []).filter(function (i) { return i.severity === 'warn'; });
    return {
      readyClean: m.eraReadyClean,
      readyDebt: m.eraReadyDebt,
      lockdown: !!world.lockdown,
      crits: crits,
      warns: warns,
      activeFaults: world.activeFaults || []
    };
  }

  AIPE.WorldNpcs = {
    DESK_LAYOUT: getNav() ? getNav().DESK_LAYOUT : {},
    FLOOR_WAYPOINTS: getNav() ? getNav().FLOOR_WAYPOINTS : {},
    WAYPOINT_EDGES: getNav() ? getNav().WAYPOINT_EDGES : [],
    findWaypointPath: function (startId, goalId) { var n = getNav(); return n ? n.findWaypointPath(startId, goalId) : [goalId || 'sw_hall']; },
    createActors: function () { var n = getNav(); return n ? n.createActors() : {}; },
    updateActors: function (actors, world, dtSec, activeNpcIds, hooks) { var n = getNav(); if (n) n.updateActors(actors, world, dtSec, activeNpcIds, hooks); },
    updateStage0Actors: function (actors, world, dtSec, activeIds, hooks) { var n = getNav(); if (n) n.updateStage0Actors(actors, world, dtSec, activeIds, hooks); },
    buildProactiveMessage: buildProactiveMessage,
    recordStoryBeatLine: recordStoryBeatLine,
    presentEvidence: presentEvidence,
    askNpc: askNpc,
    explainIssueInChat: explainIssueInChat,
    explainStage0PadInChat: explainStage0PadInChat,
    buildInteractiveReply: buildInteractiveReply,
    buildOfflineReply: buildOfflineReply,
    getSuggestedQuestions: getSuggestedQuestions,
    getSignOffReview: getSignOffReview,
    getStoryNpcMeta: getStoryNpcMeta
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.WorldNpcs;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
