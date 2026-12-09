(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var SIMULATOR_PRESETS = {
    capacity: [
      {
        id: 'cap-8b-l4',
        name: 'Llama-3.1-8B BF16 on 1x L4 (24 GB)',
        paramsB: 8.03,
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
      {
        id: 'cap-8b-int4-l4',
        name: 'Llama-3.1-8B INT4 + FP8 KV on 1x L4 (24 GB)',
        paramsB: 8.03,
        weightBytes: 0.5,
        kvBytes: 1,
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
      {
        id: 'cap-70b-fp8-h100',
        name: '70B FP8 + BF16 KV on 2x H100 (TP=2, L10)',
        paramsB: 70.6,
        weightBytes: 1,
        kvBytes: 2,
        layers: 80,
        kvHeads: 8,
        headDim: 128,
        gpuMemGb: 80,
        gpuCount: 2,
        memFrac: 0.9,
        bwGbps: 3350,
        pricePerGpuHr: 3.0,
        ctxLen: 2000,
        activationsGb: 4.0
      },
      {
        id: 'cap-70b-fp8-h100-128k',
        name: '70B FP8 + FP8 KV on 2x H100 at 128k context',
        paramsB: 70.6,
        weightBytes: 1,
        kvBytes: 1,
        layers: 80,
        kvHeads: 8,
        headDim: 128,
        gpuMemGb: 80,
        gpuCount: 2,
        memFrac: 0.9,
        bwGbps: 3350,
        pricePerGpuHr: 3.0,
        ctxLen: 131072,
        activationsGb: 4.0
      }
    ]
  };

  // Pure math helper used by both simulator UI and verification tests.
  // Memory is in binary GiB throughout: GPU GB (decimal, as sold) -> GiB, then memFrac once,
  // minus weights (GiB) and working memory (activationsGb, GiB). The *Gb key names are kept for callers.
  var GIB = 1024 * 1024 * 1024;
  function calcCapacity(cfg) {
    var totalVram = (cfg.gpuMemGb * 1e9 * cfg.gpuCount) / GIB;
    var usableVram = totalVram * cfg.memFrac;
    var weightsDecimalGb = cfg.paramsB * cfg.weightBytes;
    var weightsGb = (weightsDecimalGb * 1e9) / GIB;
    var kvRoomGb = Math.max(0, usableVram - weightsGb - (cfg.activationsGb || 0));
    var kvBytesPerTok = 2 * cfg.layers * cfg.kvHeads * cfg.headDim * cfg.kvBytes;
    var kvKiBPerTok = kvBytesPerTok / 1024;
    var kvTokens = kvBytesPerTok > 0 ? Math.floor((kvRoomGb * GIB) / kvBytesPerTok) : 0;
    var maxUsers = cfg.ctxLen > 0 ? Math.floor(kvTokens / cfg.ctxLen) : 0;
    var totalBw = cfg.bwGbps * cfg.gpuCount;
    // Bandwidth is decimal GB/s, so the ceiling divides by decimal GB of weights.
    var decodeCeiling = weightsDecimalGb > 0 ? totalBw / weightsDecimalGb : 0;
    return {
      totalVram: totalVram,
      usableVram: usableVram,
      weightsGb: weightsGb,
      kvRoomGb: kvRoomGb,
      kvKiBPerTok: kvKiBPerTok,
      kvTokens: kvTokens,
      maxUsers: maxUsers,
      decodeCeiling: decodeCeiling
    };
  }

  var MATH_DRILLS = [
    // Module 1 Math (5)
    {
      id: 'math-01',
      moduleId: 'm1',
      title: 'Signal Exit Code Decoding',
      prompt: 'A Kubernetes pod terminates with Exit Code 137 after hitting `memory.max`. Using `exit_code = 128 + signal`, what POSIX signal number killed it?',
      formula: 'signal = exit_code - 128',
      unit: 'signal #',
      expected: 9,
      tolerance: 0,
      steps: '137 - 128 = 9 (SIGKILL, uncatchable). By contrast, 143 - 128 = 15 (SIGTERM).'
    },
    {
      id: 'math-02',
      moduleId: 'm1',
      title: 'Streaming Proxy File Descriptors',
      prompt: 'Each active SSE stream opens 1 client socket and 1 upstream model socket. Ignoring 4 baseline process FDs, how many total FDs are needed for 500 concurrent streams?',
      formula: 'FDs ≈ streams * 2',
      unit: 'FDs',
      expected: 1000,
      tolerance: 10,
      steps: '500 streams * 2 sockets/stream = 1,000 open file descriptors — right up against Linux\'s default soft limit of 1,024!'
    },
    {
      id: 'math-03',
      moduleId: 'm1',
      title: 'Single-Thread CPU Throttling Wall Time',
      prompt: 'A container limit is `--cpus=0.5` (50 ms quota per 100 ms period). A single-threaded CPU request requires 120 ms of CPU time. How many ms of wall-clock time does it take?',
      formula: 'Run 50ms + wait 50ms per full period + remainder',
      unit: 'ms',
      expected: 220,
      tolerance: 2,
      steps: 'Period 1: 50ms work + 50ms pause = 100ms. Period 2: 50ms work + 50ms pause = 200ms. Period 3: final 20ms work -> 220ms wall time.'
    },
    {
      id: 'math-04',
      moduleId: 'm1',
      title: '4-Thread CPU Throttling Wall Time',
      prompt: 'Same 120 ms CPU work under `--cpus=0.5` (50 ms quota / 100 ms period), now split across 4 threads (30 ms/period if unlimited). How many ms of wall time does it take?',
      formula: '4 threads burn 50ms quota in 12.5ms, wait 87.5ms (x2 periods) + remaining 20ms CPU across 4 threads = 5ms',
      unit: 'ms',
      expected: 205,
      tolerance: 2,
      steps: 'Period 1: 4 threads finish 50ms CPU in 12.5ms, pause 87.5ms (100ms). Period 2: 50ms in 12.5ms, pause 87.5ms (200ms). Period 3: last 20ms across 4 threads = 5ms -> 205ms (nearly 7x slower than 30ms!).'
    },
    {
      id: 'math-05',
      moduleId: 'm1',
      title: 'Curl Stage Timing Subtraction',
      prompt: '`curl -w` prints cumulative seconds: namelookup=0.012, connect=0.045, appconnect=0.110, starttransfer=0.840, total=0.905. How many MILLISECONDS did the TLS handshake stage itself take?',
      formula: 'TLS ms = (time_appconnect - time_connect) * 1000',
      unit: 'ms',
      expected: 65,
      tolerance: 1,
      steps: '0.110 - 0.045 = 0.065 s = 65 ms (DNS=12ms, TCP=33ms, TLS=65ms, Server=730ms, Transfer=65ms).'
    },

    // Module 2 Math (3)
    {
      id: 'math-06',
      moduleId: 'm2',
      title: 'Kubernetes Node Scheduler Packing',
      prompt: 'A node has 7,000m allocatable CPU and 26 GiB allocatable RAM. Each proxy pod requests 500m CPU and 512 MiB RAM. How many pods fit on this node?',
      formula: 'min(floor(alloc_cpu / req_cpu), floor(alloc_mem / req_mem))',
      unit: 'pods',
      expected: 14,
      tolerance: 0,
      steps: 'CPU allows 7000 / 500 = 14 pods; RAM allows (26 * 1024) / 512 = 52 pods. Binding constraint = 14 pods.'
    },
    {
      id: 'math-07',
      moduleId: 'm2',
      title: 'KEDA In-Flight Scaling Formula',
      prompt: '4 proxy pods currently average 75 in-flight requests each. KEDA targets 50 per replica. Using `ceil(current * metric / target)`, what is the desired replica count?',
      formula: 'ceil(4 * 75 / 50)',
      unit: 'replicas',
      expected: 6,
      tolerance: 0,
      steps: 'ceil(4 * 75 / 50) = ceil(300 / 50) = 6 replicas.'
    },
    {
      id: 'math-08',
      moduleId: 'm2',
      title: 'Startup Probe Failure Budget',
      prompt: 'A model server takes up to 150 seconds to load weights. You configure `startupProbe` with `periodSeconds: 10` and `failureThreshold: 30` (2x margin). How many seconds is its startup budget?',
      formula: 'budget = periodSeconds * failureThreshold',
      unit: 'seconds',
      expected: 300,
      tolerance: 0,
      steps: '10 s * 30 = 300 seconds total startup budget before Kubernetes restarts the container.'
    },

    // Module 3 Math (7)
    {
      id: 'math-09',
      moduleId: 'm3',
      title: '8B Model Weights in BF16',
      prompt: 'Using `M_weights = N_params * bytes_per_param`, how many GB do 8B weights require in BF16 (2 bytes)?',
      formula: '8 * 10^9 * 2 bytes (decimal GB)',
      unit: 'GB',
      expected: 16,
      tolerance: 0,
      steps: '8B * 2 bytes = 16 GB (or ~14.9 GiB in binary GiB).'
    },
    {
      id: 'math-10',
      moduleId: 'm3',
      title: '8B KV Cache Per Token (BF16)',
      prompt: 'Llama-3.1-8B has 32 layers, 8 KV heads (GQA), head dim 128, and BF16 KV cache (2 bytes). How many KiB per token does its KV cache need?',
      formula: '(2 * n_layers * n_kv_heads * d_head * bytes) / 1024',
      unit: 'KiB/tok',
      expected: 128,
      tolerance: 0,
      steps: '2 * 32 * 8 * 128 * 2 = 131,072 bytes; 131,072 / 1024 = 128 KiB per token.'
    },
    {
      id: 'math-11',
      moduleId: 'm3',
      title: '70B KV Cache Per Token (BF16)',
      prompt: 'A 70B model has 80 layers, 8 KV heads, head dim 128, in BF16 (2 bytes). How many KiB per token does its KV cache occupy?',
      formula: '(2 * 80 * 8 * 128 * 2) / 1024',
      unit: 'KiB/tok',
      expected: 320,
      tolerance: 0,
      steps: '2 * 80 * 8 * 128 * 2 = 327,680 bytes = 320 KiB per token (160 KiB in FP8 KV).'
    },
    {
      id: 'math-12',
      moduleId: 'm3',
      title: '8B Concurrent Requests on 24 GB GPU',
      prompt: 'On a 24 GB GPU, ~3.7 GiB remains for KV cache (~30,000 cached tokens at 128 KiB/tok). At 4,000 context tokens per request, how many concurrent users fit?',
      formula: 'floor(30,000 / 4,000)',
      unit: 'users',
      expected: 7,
      tolerance: 1,
      steps: '3.7 GiB = 3,879,731 KiB / 128 KiB ≈ 30,310 (~30,000). 30,000 / 4,000 = 7.5 -> 7 concurrent users!'
    },
    {
      id: 'math-13',
      moduleId: 'm3',
      title: 'Decode Speed Ceiling on H100 SXM',
      prompt: 'An H100 SXM delivers ~3.35 TB/s (3,350 GB/s) memory bandwidth. For an 8B BF16 model (16 GB weights), what is the single-request decode ceiling in tokens/s?',
      formula: 'tokens/s <= BW / M_weights',
      unit: 'tok/s',
      expected: 209,
      tolerance: 12,
      steps: '3,350 GB/s / 16 GB = 209.375 tok/s (notes cite ~200 tok/s per request before batching).'
    },
    {
      id: 'math-14',
      moduleId: 'm3',
      title: 'Cost Per 1 Million Tokens',
      prompt: 'A GPU rents for 2 EUR/hour and serves 2,000 total tokens/s. What is the cost per 1 million tokens in EUR? (2 decimal places)',
      formula: '(price_hr / (tok_s * 3600)) * 10^6',
      unit: 'EUR / 1M',
      expected: 0.28,
      tolerance: 0.02,
      steps: '(2 / (2000 * 3600)) * 1,000,000 = 2,000,000 / 7,200,000 ≈ 0.2778 ≈ 0.28 EUR per 1M tokens.'
    },
    {
      id: 'math-15',
      moduleId: 'm3',
      title: 'Full Fine-Tune Memory (Adam Mixed Precision)',
      prompt: 'A full fine-tune with mixed-precision Adam requires ~16 bytes per parameter before activations. How many GB does an 8B full fine-tune require?',
      formula: 'N_params * 16 bytes',
      unit: 'GB',
      expected: 128,
      tolerance: 0,
      steps: '8B * 16 bytes = 128 GB (weights + gradients + FP32 master/Adam states) before activation memory!'
    },

    // Module 7 Math (4)
    {
      id: 'math-16',
      moduleId: 'm7',
      title: '200-Case Eval Standard Error',
      prompt: '200 eval cases pass at 90% (p = 0.90). Using `SE = sqrt(p * (1 - p) / n)`, what is SE in percentage points (1 decimal place)?',
      formula: 'sqrt(0.9 * 0.1 / 200) * 100',
      unit: 'pct pts',
      expected: 2.1,
      tolerance: 0.15,
      steps: 'sqrt(0.09 / 200) = sqrt(0.00045) = 0.02121 -> ~2.1 percentage points (95% CI ≈ ±4.2 pts).'
    },
    {
      id: 'math-17',
      moduleId: 'm7',
      title: 'Sample Size to Catch a 5-Point Drop',
      prompt: 'Around 90% pass rate, roughly how many independent (unpaired) cases per version are needed to reliably detect a 5-point drop (95% confidence, 80% power)?',
      formula: 'Unpaired two-proportion n = (1.96*sqrt(2*p*(1-p)) + 0.84*sqrt(p1*q1 + p2*q2))^2 / d^2, p1 0.90, p2 0.85, p 0.875',
      unit: 'cases',
      expected: 690,
      tolerance: 15,
      steps: '(1.96*sqrt(0.21875) + 0.84*sqrt(0.2175))^2 / 0.05^2 = (0.917 + 0.393)^2 / 0.0025 ~ 686 -> ~690 unpaired cases per version. Paired on the same prompts (McNemar), only discordant pairs (cases that flip between versions) add noise: n = (1.96*sqrt(p_d) + 0.84*sqrt(p_d - d^2))^2 / d^2, so the paired n depends on the discordant rate p_d (5-pt drop with 10% flipping ~ 310).'
    },
    {
      id: 'math-18',
      moduleId: 'm7',
      title: 'Guardrail Inline Latency Budget',
      prompt: 'TTFT p95 SLO is 1,000 ms. The model takes 600 ms at p95. How many milliseconds remain for gateway routing + ALL inline guardrails combined?',
      formula: 'SLO_ms - model_p95_ms',
      unit: 'ms',
      expected: 400,
      tolerance: 0,
      steps: '1,000 ms - 600 ms = 400 ms remaining budget (PII regex ~few ms & small classifier ~tens of ms fit inline; LLM judge hundreds of ms must run async!).'
    },
    {
      id: 'math-19',
      moduleId: 'm7',
      title: 'Monthly Team Spend & Budget Baseline',
      prompt: 'A team averages 2M tokens/day at 3 EUR per million tokens over 30 days. What is their actual monthly spend in EUR (before applying the 1.5-2x gateway budget multiplier)?',
      formula: '2M * 30 days * 3 EUR/M',
      unit: 'EUR / mo',
      expected: 180,
      tolerance: 0,
      steps: '2 * 30 * 3 = 180 EUR/month baseline -> set gateway budget at ~300 EUR (1.5-2x), alert @ 80%, block/downgrade @ 100%.'
    },

    // Module 8 & 10 Math (5)
    {
      id: 'math-20',
      moduleId: 'm8',
      title: '99.9% Monthly Error Budget (Minutes)',
      prompt: 'A 30-day month has 43,200 minutes. With a 99.9% availability SLO, how many minutes of failure are in the monthly error budget?',
      formula: '(1 - 0.999) * 43,200',
      unit: 'minutes',
      expected: 43.2,
      tolerance: 0.1,
      steps: '0.001 * 43,200 = 43.2 minutes of allowed failure per 30 days.'
    },
    {
      id: 'math-21',
      moduleId: 'm8',
      title: '99.5% Allowed Failures on 10M Requests',
      prompt: 'A service handles 10,000,000 requests in 30 days under a 99.5% availability SLO. How many failed requests are allowed?',
      formula: '10,000,000 * 0.005',
      unit: 'failures',
      expected: 50000,
      tolerance: 0,
      steps: '10,000,000 * 0.005 = 50,000 failed requests (or 216 minutes of full outage).'
    },
    {
      id: 'math-22',
      moduleId: 'm8',
      title: 'Hours to Empty Budget at 14.4x Burn',
      prompt: 'A 30-day window has 720 hours. At a burn rate of 14.4x, how many total hours does it take to exhaust 100% of the monthly error budget?',
      formula: '720 hours / 14.4',
      unit: 'hours',
      expected: 50,
      tolerance: 0,
      steps: '720 / 14.4 = 50 hours! That is why 1 hour at 14.4x burns 1/50 = 2% of the entire monthly budget (immediate page).'
    },
    {
      id: 'math-23',
      moduleId: 'm8',
      title: 'Capacity Planning Replicas & Monthly Bill',
      prompt: 'Peak load = 40 req/s, measured goodput = 6 req/s per replica (2 GPUs/rep). Apply `replicas = ceil(40 / 6 * 1.25) + 1` (25% headroom rounded up, then 1 spare). Each GPU costs 3 EUR/h for 730 h/month. What is the monthly bill in EUR?',
      formula: '(ceil((40 / 6) * 1.25) + 1) * 2 GPUs * 730h * 3 EUR',
      unit: 'EUR / mo',
      expected: 43800,
      tolerance: 50,
      steps: '40/6 = 6.67 -> *1.25 = 8.33 -> ceil = 9 -> +1 spare = 10 replicas. 10 * 2 GPUs = 20 GPUs * 730h * 3 EUR = 43,800 EUR/month!'
    },
    {
      id: 'math-24',
      moduleId: 'm10',
      title: 'Worked 70B Interview Design GPU Count',
      prompt: 'Serve 70B FP8 (65.8 GiB on 2x 80 GB H100 TP=2 -> 64.4 GiB KV -> ~211k tokens at 2,000 tokens/user; plan at 100 users/replica) to 500 concurrent users with `replicas = ceil(peak / users_per_replica * 1.25) + 1`. How many total H100 GPUs?',
      formula: '(ceil(500 / 100 * 1.25) + 1) replicas * 2 H100 GPUs per replica',
      unit: 'H100 GPUs',
      expected: 16,
      tolerance: 0,
      steps: '500 / 100 * 1.25 = 6.25 -> ceil = 7 -> + 1 spare for node failure = 8 replicas * 2 H100s (TP=2) = 16 H100 GPUs (warm min ceil(500 / 100) = 5).'
    },
    {
      id: 'math-25',
      moduleId: 'm3',
      title: '8B INT4 Concurrency Upgrade (24 GB L4)',
      prompt: 'Quantize 8.03B weights from BF16 to INT4 (`3.74 GiB` weights) on a 24 GB GPU (`22.35 GiB * 0.9 = 20.1 GiB` usable minus `1.5 GiB` work -> `14.9 GiB` KV). At `128 KiB/tok` (~122k tokens) and `4,000` tokens/user, how many concurrent users fit?',
      formula: '(14.9 * 1024 * 1024 / 128) / 4000',
      unit: 'users',
      expected: 30,
      tolerance: 2,
      steps: '14.9 GiB / 128 KiB = ~122,000 tokens -> 122,000 / 4,000 = ~30 concurrent users (up from 7 in BF16; ~60 at 4k / ~30 at 8k with FP8 KV cache!).'
    },
    {
      id: 'math-26',
      moduleId: 'm3',
      title: '70B FP8 Concurrent Users on 2x 80 GB H100',
      prompt: '70.6B in FP8 (`65.8 GiB` weights) on `2x 80 GB H100` (`2 * 74.5 GiB * 0.9 = 134.1 GiB` usable minus `65.8 GiB` weights and `4 GiB` work = `64.4 GiB` KV). With `320 KiB/tok` (~211k tokens) at `4,000` tokens/user, roughly how many concurrent users fit?',
      formula: '(64.4 * 1024 * 1024 / 320) / 4000',
      unit: 'users',
      expected: 52,
      tolerance: 2,
      steps: '64.4 GiB / 320 KiB = ~211,000 tokens -> 211,000 / 4,000 = ~52 concurrent users.'
    },
    {
      id: 'math-27',
      moduleId: 'm3',
      title: '70B FP8 2x H100 Decode Ceiling',
      prompt: 'Two H100 SXMs read their split of `70.6 GB` FP8 weights in parallel (`2 * 3.35 TB/s`). What is the single-request decode speed ceiling in tokens/s (before communication overhead)?',
      formula: '(2 * 3350 GB/s) / 70.6 GB',
      unit: 'tok/s',
      expected: 95,
      tolerance: 3,
      steps: '2 * 3,350 / 70.6 = 94.9 -> ~95 tokens/s ceiling per request.'
    },
    {
      id: 'math-28',
      moduleId: 'm3',
      title: 'Utilization Cost Cliff at 30% Load',
      prompt: 'The `2x H100` pair rents for `6 EUR/hour` total and sustains `2,500 tok/s` at full load (`0.67 EUR/1M`). At `30%` average utilization, what is the cost per 1M tokens in EUR (2 decimals)?',
      formula: '(6 / (2500 * 0.3 * 3600)) * 1e6',
      unit: 'EUR / 1M',
      expected: 2.22,
      tolerance: 0.05,
      steps: '6 / (2,500 * 0.3 * 3,600) * 1,000,000 = 2.22 EUR per 1M tokens (vs 0.67 EUR at 100% — over 3x cost!).'
    },
    {
      id: 'math-29',
      moduleId: 'm4',
      title: 'Weekend Idle 8-GPU Node Waste',
      prompt: 'A team reserves an `8-GPU` node over a `72-hour` weekend at `3 EUR` per GPU-hour while pods sleep idle. How many EUR were burned?',
      formula: '8 GPUs * 3 EUR/h * 72 hours',
      unit: 'EUR',
      expected: 1728,
      tolerance: 0,
      steps: '8 * 3 * 72 = 1,728 EUR wasted — why SM_ACTIVE idle alerts matter more than error alerts!'
    },
    {
      id: 'math-30',
      moduleId: 'm5',
      title: 'Prefix Caching Prefill Time',
      prompt: 'A request carries a `3,000`-token cached system prompt plus `200` new user tokens on a GPU prefilling `10,000 tokens/s` (`320 ms` uncached). With prefix cache hits routed via `llm-d`, how many milliseconds does prefill take?',
      formula: '(200 / 10000) * 1000',
      unit: 'ms',
      expected: 20,
      tolerance: 1,
      steps: 'Only the 200 new user tokens compute: (200 / 10,000) * 1,000 = 20 ms (down from 320 ms!).'
    },
    {
      id: 'math-31',
      moduleId: 'm6',
      title: 'LoRA r=16 Parameter Count on Llama-3.1-8B',
      prompt: 'For 32 layers with `r=16` on `q_proj, o_proj` (`4096x4096`: 131,072 each) and `k_proj, v_proj` (`4096x1024`: 81,920 each), total per layer = `425,984`. How many MILLION trainable parameters in all 32 layers?',
      formula: '(32 * 425984) / 1e6',
      unit: 'M params',
      expected: 13.6,
      tolerance: 0.2,
      steps: '32 * 425,984 = 13.63 million params (0.17% of 8B -> ~218 MB Adam state vs 128 GB full fine-tune!).'
    },
    {
      id: 'math-32',
      moduleId: 'm6',
      title: 'Young Formula Checkpoint Interval',
      prompt: 'A 64-GPU training run fails on average every `720 minutes` (`12h`), and each atomic checkpoint takes `2 minutes` to write. Using Young\'s formula `sqrt(2 * save * MTBF)`, what is the optimal interval in minutes?',
      formula: 'sqrt(2 * 2 * 720)',
      unit: 'minutes',
      expected: 54,
      tolerance: 1,
      steps: 'sqrt(2 * 2 * 720) = sqrt(2880) = 53.7 -> ~54 minutes (~4% checkpointing overhead, ~27 min expected loss).'
    },
    {
      id: 'math-33',
      moduleId: 'm3',
      title: '128k Context KV Cache Per Request (70B, BF16)',
      prompt: 'A 70B model (80 layers, 8 KV heads, head dim 128, BF16 KV) serves one request with a 131,072-token (128k) context. How many GiB of KV cache does that single request need?',
      formula: '(2 * 80 * 8 * 128 * 2 * 131,072) / 1024^3',
      unit: 'GiB',
      expected: 40,
      tolerance: 0,
      steps: '320 KiB/token * 131,072 tokens = 40 GiB for ONE request. FP8 KV halves it to 20 GiB. On 2x H100 with 70B FP8 weights only ~64.4 GiB is left for KV, so BF16 KV fits one 128k user; FP8 KV (160 KiB/tok) fits 3.'
    },
    {
      id: 'math-34',
      moduleId: 'm5',
      title: 'Speculative Decoding Net Speedup',
      prompt: 'A drafter proposes k = 4 tokens per step and each draft token is accepted independently with probability 80% (0.8). One drafter token costs 5% of a target forward pass (0.05). Expected tokens per verification step is (1 - 0.8^5) / (1 - 0.8). What is the net speedup versus plain decoding, rounded to 1 decimal?',
      formula: '[(1 - a^(k+1)) / (1 - a)] / (1 + k * c)',
      unit: 'x speedup',
      expected: 2.8,
      tolerance: 0.1,
      steps: 'Tokens per step = (1 - 0.8^5) / 0.2 = 3.36 (accepted drafts plus the bonus token). Step cost = 1 + 4 * 0.05 = 1.2 target passes. Speedup = 3.36 / 1.2 = 2.8x. At large batch the extra verification compute is no longer free, so measure real acceptance and throughput.'
    },
    {
      id: 'math-35',
      moduleId: 'm3',
      title: 'MoE Resident Weights (140B total, 20B active)',
      prompt: 'A MoE model has 140B total parameters and 20B active per token, stored in FP8 (1 byte per parameter). How many GiB of weights must be resident in VRAM?',
      formula: '(140e9 * 1) / 1024^3',
      unit: 'GiB',
      expected: 130.4,
      tolerance: 0.5,
      steps: 'Every expert stays resident: 140e9 bytes / 1024^3 = 130.4 GiB, so plan GPUs for TOTAL parameters. Decode reads only the ~20B active parameters per token: on 2x H100 (2 * 3350 GB/s) the ceiling is 6,700 / 20 = 335 tok/s, versus ~48 tok/s for a dense 140B FP8 model.'
    }
  ];

  AIPE.SIMULATOR_PRESETS = SIMULATOR_PRESETS;
  AIPE.calcCapacity = calcCapacity;
  AIPE.MATH_DRILLS = MATH_DRILLS;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      SIMULATOR_PRESETS: SIMULATOR_PRESETS,
      calcCapacity: calcCapacity,
      MATH_DRILLS: MATH_DRILLS
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
