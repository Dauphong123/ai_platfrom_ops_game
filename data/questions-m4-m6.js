(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var QUESTIONS_M4_M6 = [
    // ================= MODULE 4 (14 questions) =================
    {
      id: 'm4-q1',
      moduleId: 'm4',
      type: 'order',
      prompt: 'Order the path from a Kubernetes Pod requesting `nvidia.com/gpu: 1` to a CUDA call executing inside the container:',
      items: [
        'GPU Operator installs host driver, container toolkit, and device plugin; plugin advertises nvidia.com/gpu',
        'Scheduler places the Pod onto a node with an available GPU and matching toleration',
        'Kubelet asks the NVIDIA device plugin to allocate a specific GPU device',
        'Container toolkit mounts the GPU device and host driver libraries into the container',
        'CUDA inside the container image communicates with the host driver'
      ],
      explanation: 'Lecture 4 Interview #1 details this exact sequence: GPU Operator/Device Plugin advertises -> Scheduler places -> Kubelet asks plugin -> Container Toolkit mounts device & driver libs -> CUDA talks to host driver.'
    },
    {
      id: 'm4-q2',
      moduleId: 'm4',
      type: 'choice',
      prompt: 'Which Kubernetes API (GA since 2025) replaces simple integer `nvidia.com/gpu: 1` counts with flexible `ResourceClaim` and `DeviceClass` objects?',
      options: [
        'Ingress NGINX Extensions',
        'Dynamic Resource Allocation (DRA)',
        'HorizontalPodAutoscaler v1',
        'PodSecurityPolicy'
      ],
      answer: 1,
      explanation: 'Dynamic Resource Allocation (DRA, GA since 2025) uses ResourceClaims and DeviceClasses via NVIDIA\'s DRA driver.'
    },
    {
      id: 'm4-q3',
      moduleId: 'm4',
      type: 'choice',
      prompt: 'You run Lab 2 (time-slicing with 2 replicas on one GPU). Two pods start, each allocating ~40% of GPU memory. Pod A then allocates until CUDA OOM. What happens to Pod B?',
      options: [
        'Pod B stays completely isolated thanks to hardware memory partitioning',
        'Pod B can also fail CUDA allocations and break, even though Pod B did nothing wrong',
        'Kubernetes automatically migrates Pod B to CPU RAM seamlessly',
        'The NVIDIA driver converts time-slicing into MIG mid-flight'
      ],
      answer: 1,
      explanation: 'Time-slicing provides NO memory or fault isolation! Both pods share the same GPU memory space, so one pod growing breaks its neighbor.'
    },
    {
      id: 'm4-q4',
      moduleId: 'm4',
      type: 'choice',
      prompt: 'Three teams want GPUs: (1) Production high-load serving, (2) Small models from separate isolated teams, (3) Shared dev experiments. Which sharing policy fits each?',
      options: [
        'Time-slicing for prod serving, Whole GPUs for dev, MIG for nothing',
        'Whole GPUs for prod serving, MIG slices on A100/H100+ for isolated small-model teams, Time-slicing for dev (with warning) + namespace quotas on all three',
        'MIG on L4 cards for prod, Time-slicing for HIPAA compliance, no quotas',
        'Run all three inside one container without GPU Operator'
      ],
      answer: 1,
      explanation: 'Lecture 4 Interview #2: Whole GPUs for prod serving; MIG slices (A100/H100+) for small isolated models; time-slicing for dev only (remember L4/A10/consumer GPUs lack MIG!).'
    },
    {
      id: 'm4-q5',
      moduleId: 'm4',
      type: 'choice',
      prompt: 'Why could you NOT test hardware MIG partitioning on a rented NVIDIA L4, A10, or consumer GPU?',
      options: [
        'MIG requires Kubernetes 1.18 only',
        'L4, A10, and consumer cards do not support MIG hardware partitions (available on A100, H100, and newer data-center GPUs)',
        'MIG only works over PCIe, not inside Docker',
        'MIG requires disabling DCGM exporter'
      ],
      answer: 1,
      explanation: 'MIG requires data-center GPUs such as A100, H100, and newer (and some cloud single-GPU VMs also block MIG mode).'
    },
    {
      id: 'm4-q6',
      moduleId: 'm4',
      type: 'choice',
      prompt: 'DCGM reports `GPU utilization = 100%`, yet tokens/s is tiny. Why can 100% GPU utilization still mean a mostly idle GPU?',
      options: [
        'DCGM reports 100% whenever power is plugged in',
        'GPU utilization only measures the fraction of time ANY kernel is running on the GPU, not how many SMs or tensor cores are actually busy',
        'PCIe bandwidth always reads as 100% GPU utilization',
        'Time-slicing divides utilization by 100'
      ],
      answer: 1,
      explanation: 'Always check SM activity, tensor core activity, clocks/throttle reasons, and compare tokens/s against your Module 3 decode ceiling.'
    },
    {
      id: 'm4-q7',
      moduleId: 'm4',
      type: 'terminal',
      prompt: 'A multi-GPU training job hangs with zero error messages. You rerun with `NCCL_DEBUG=INFO` and inspect the output:',
      terminal: 'node1: [0] NCCL INFO Ring 00 : 0 -> 1 [send] via NET/Socket\nnode2: [1] NCCL INFO Waiting for rank 3 all_reduce\n$ dmesg | grep -i xid\nNVRM: Xid (PCI:0000:08:00): 79, GPU has fallen off the bus',
      options: [
        'Increase Python HTTP read timeout to 60s',
        'Rank 3/GPU node suffered a hardware/driver fault (XID 79) and NCCL is stuck waiting on that lost peer; cordon & drain the bad node',
        'Switch the container base image from slim to alpine',
        'Lower PodDisruptionBudget minAvailable to 0'
      ],
      answer: 1,
      explanation: 'A silent training hang is almost always NCCL waiting on a peer. `NCCL_DEBUG=INFO` reveals transport (here slow Socket instead of NVLink P2P/NVLS) and missing rank, while `dmesg`/DCGM reveals XID 79.'
    },
    {
      id: 'm4-q8',
      moduleId: 'm4',
      type: 'choice',
      prompt: 'Comparing GPU interconnects: which link is inside a single node and makes tensor parallelism (TP) practical, versus links between nodes?',
      options: [
        'Ethernet inside a node; PCIe between nodes',
        'NVLink / NVSwitch inside a node makes TP practical (PCIe is much slower); InfiniBand or RoCE connects across nodes',
        'InfiniBand inside a single GPU; USB-C between nodes',
        'CoreDNS handles tensor-parallel all-reduce across GPUs'
      ],
      answer: 1,
      explanation: 'PCIe inside a node runs TP slowly; NVLink/NVSwitch makes intra-node TP fast; InfiniBand/RoCE connects separate nodes (still slower than intra-node NVLink).'
    },
    {
      id: 'm4-q9',
      moduleId: 'm4',
      type: 'terminal',
      prompt: 'In Lab 1 ("Break it"), you run a pod requesting 2 GPUs on a 1-GPU node:',
      terminal: '$ kubectl get pod gpu-test\nNAME       READY   STATUS    RESTARTS   AGE\ngpu-test   0/1     Pending   0          2m\n$ kubectl describe pod gpu-test | tail -n 2\nEvents:\n  Warning  FailedScheduling  0/1 nodes are available: 1 Insufficient nvidia.com/gpu.',
      options: [
        'The GPU Operator driver crashed with exit code 137',
        'Scheduler rejected placement because requested nvidia.com/gpu (2) exceeds node Allocatable (1)',
        'The pod lacks a startupProbe',
        'MIG sliced the GPU into zero pieces'
      ],
      answer: 1,
      explanation: 'A Pending pod with `Insufficient nvidia.com/gpu` means no node has enough unallocated GPU resources (check ResourceQuota too if no scheduling event exists).'
    },
    {
      id: 'm4-q10',
      moduleId: 'm4',
      type: 'choice',
      prompt: 'Why must GPU nodes carry a taint (such as `nvidia.com/gpu=present:NoSchedule`) in Milestone 4?',
      options: [
        'To force CPU-only web proxies onto expensive GPU nodes',
        'So non-GPU pods without a matching toleration cannot land on scarce GPU nodes and block GPU workloads',
        'Because Kubernetes refuses to run DCGM exporter without a taint',
        'To disable Argo CD drift reconciliation'
      ],
      answer: 1,
      explanation: 'Taints keep general pods off GPU nodes so only workloads explicitly requesting GPUs and carrying the toleration schedule there.'
    },
    {
      id: 'm4-q11',
      moduleId: 'm4',
      type: 'numeric',
      prompt: 'In Milestone 4 Capstone, a team\'s `ResourceQuota` is set to `requests.nvidia.com/gpu: 4` and they already hold 4 GPUs. If they submit a 5th GPU request (1 GPU), how many GPUs will be admitted?',
      unit: 'admitted',
      expected: 0,
      tolerance: 0,
      explanation: 'The quota is full (4/4), so the 5th GPU request is refused (0 admitted) — tested explicitly in the Milestone 4 Quota acceptance test.'
    },
    {
      id: 'm4-q12',
      moduleId: 'm4',
      type: 'numeric',
      prompt: 'In the Milestone 4 Capstone piece (`platform/gpu/`), a DCGM alert triggers when a reserved GPU sits idle for longer than how many minutes?',
      unit: 'minutes',
      expected: 30,
      tolerance: 0,
      explanation: 'Milestone 4 specifies an alert for a GPU idle longer than 30 minutes (tested with a 10-minute window in Lab 3 using a sleeping GPU pod).'
    },
    {
      id: 'm4-q13',
      moduleId: 'm4',
      type: 'choice',
      prompt: 'In Lab 4 (`nccl-tests`), what does `NCCL_DEBUG=INFO` log lines containing `P2P` or `NVLS` tell you when running `all_reduce_perf -b 8M -e 1G -f 2 -g 2`?',
      options: [
        'The GPU is falling back to slow host PCIe/SHM',
        'NCCL successfully used direct GPU-to-GPU NVLink transport (P2P or NVSwitch NVLS)',
        'The container has hit its 1,024 file descriptor limit',
        'Argo CD synced the cluster'
      ],
      answer: 1,
      explanation: 'P2P / NVLS in NCCL logs proves high-speed NVLink transport is active rather than falling back to PCIe or shared memory.'
    },
    {
      id: 'm4-q14',
      moduleId: 'm4',
      type: 'choice',
      prompt: 'Which component installed by the NVIDIA GPU Operator automatically applies hardware metadata labels (GPU model, memory, MIG capability) to Kubernetes nodes?',
      options: [
        'KEDA ScaledObject',
        'GPU Feature Discovery',
        'Slurm squeue',
        'Syft SBOM generator'
      ],
      answer: 1,
      explanation: 'GPU Feature Discovery labels nodes with GPU capabilities so pods can target specific GPU types cleanly.'
    },
    {
      id: 'm4-q15',
      moduleId: 'm4',
      type: 'choice',
      prompt: 'A vLLM pod requesting 4 GPUs stays Pending ("Insufficient nvidia.com/gpu"). The Karpenter log shows InsufficientInstanceCapacity for the only instance type the NodePool allows. What is the right fix?',
      options: [
        'Delete and recreate the pod until a node appears',
        'Raise the pod CPU request so the scheduler tries harder',
        'Widen the NodePool: allow more GPU instance types, zones or on-demand beside spot (or raise the quota if the error is an account limit)',
        'Remove the GPU taint so the pod lands on CPU nodes'
      ],
      answer: 2,
      explanation: 'InsufficientInstanceCapacity means the cloud has no stock of that instance type in that zone, so retrying cannot create a node. Karpenter caches the failed offering and falls back to other instance types, zones and capacity types only if the NodePool allows them; a quota error needs an increase instead.'
    },
    {
      id: 'm4-q16',
      moduleId: 'm4',
      type: 'choice',
      prompt: 'A spot GPU node running two replicas of your chat model gets an interruption warning. What do you get and what should happen?',
      options: [
        'A 30-minute notice, enough to rebuild the image',
        'A 2-minute notice: cordon and drain through the eviction API so the PodDisruptionBudget holds, with on-demand capacity for the baseline',
        'No notice at all, so spot must never serve inference',
        'A 2-hour notice, so the node can finish any training run'
      ],
      answer: 1,
      explanation: 'EC2 sends a 2-minute spot interruption notice. Draining through the eviction API respects PodDisruptionBudgets and the grace period; keep baseline serving on on-demand nodes and use spot for burst or restartable work.'
    },
    {
      id: 'm4-q17',
      moduleId: 'm4',
      type: 'choice',
      prompt: 'Scale-up launched a new GPU node, yet requests still queue 60 seconds later. What explains it, and what reduces it?',
      options: [
        'The node needs a cold start: launch and join, driver readiness, a multi-GB image pull and the model load. Keep warm capacity, pre-pull images, cache weights and scale on queue depth',
        'GPUs need to be reformatted before first use',
        'Kubernetes waits one hour before using any new node',
        'The autoscaler must be restarted after every scale-up'
      ],
      answer: 0,
      explanation: 'A Running node is not a serving node. Launch, driver readiness, image pull and model load often total 5-10 minutes, so you scale on a leading signal and keep warm capacity for serving pools.'
    },
    {
      id: 'm4-q18',
      moduleId: 'm4',
      type: 'choice',
      prompt: 'A team adds an AMD MI300X node pool. How does a pod request the GPU?',
      options: [
        'With nvidia.com/gpu: 1, because all GPUs use the NVIDIA plugin',
        'With the amd.com/gpu resource advertised by the AMD device plugin, on nodes labeled and tainted for AMD',
        'It cannot request a GPU; AMD GPUs are only for bare metal',
        'With a resource named gpu.google.com/tpu'
      ],
      answer: 1,
      explanation: 'The AMD device plugin advertises amd.com/gpu. Keep AMD nodes separately labeled and tainted so CUDA-only images never schedule there.'
    },
    {
      id: 'm4-q19',
      moduleId: 'm4',
      type: 'choice',
      prompt: 'What changes in the container when you serve with vLLM on AMD instead of NVIDIA?',
      options: [
        'Nothing: the same CUDA image and flags work unchanged',
        'You use a ROCm build (vllm/vllm-openai-rocm), pass /dev/kfd and /dev/dri to the container, and re-test your model, flags and quantization on that hardware',
        'You must rewrite the model in C',
        'The model must be converted to ONNX first'
      ],
      answer: 1,
      explanation: 'ROCm is a different software stack. The official ROCm image exists and MI300-series is supported, but kernels, quantization options and performance differ, so validate your exact model.'
    },

    // ================= MODULE 5 (14 questions) =================
    {
      id: 'm5-q1',
      moduleId: 'm5',
      type: 'choice',
      prompt: 'What problem does vLLM\'s PagedAttention solve inside the model server?',
      options: [
        'It signs container images with Sigstore cosign',
        'It eliminates KV cache memory fragmentation by storing keys and values in non-contiguous fixed-size blocks (like OS virtual memory pages)',
        'It converts Python FastAPI into C++ machine code',
        'It enforces per-team virtual API keys at the gateway'
      ],
      answer: 1,
      explanation: 'PagedAttention avoids pre-allocating massive contiguous max-context KV buffers per request, packing KV blocks tightly and raising effective concurrency.'
    },
    {
      id: 'm5-q2',
      moduleId: 'm5',
      type: 'choice',
      prompt: 'In Lab 2, you turn on prefix caching for a 3,000-token shared system prompt and TTFT drops sharply. Then you prepend a current timestamp at the very START of the prompt. What happens?',
      options: [
        'Prefix caching speeds up another 2x',
        'The prefix cache benefit disappears completely because every request now diverges at token 1',
        'ITL drops below 1 ms',
        'vLLM switches automatically from BF16 to FP8'
      ],
      answer: 1,
      explanation: 'Prefix caching matches longest common prefixes from the start of the sequence. Placing a changing timestamp at position 0 invalidates the entire 3,000-token prefix!'
    },
    {
      id: 'm5-q3',
      moduleId: 'm5',
      type: 'choice',
      prompt: 'Why is plain Kubernetes Service round-robin load balancing wrong for multi-replica LLM serving?',
      options: [
        'Round-robin does not support HTTP POST requests',
        'Requests differ wildly in length/cost, and replicas hold DIFFERENT warm prefix KV caches; round-robin overloads busy pods and throws away cache hits',
        'Round-robin adds 5 seconds of DNS lookup per request',
        'vLLM refuses traffic from ClusterIP Services'
      ],
      answer: 1,
      explanation: 'Use Gateway API Inference Extension (`InferencePool` / `llm-d` scheduler) to route based on queue depth, KV load, and prefix cache affinity.'
    },
    {
      id: 'm5-q4',
      moduleId: 'm5',
      type: 'choice',
      prompt: 'Users report that TTFT (Time To First Token) is terrible, while ITL (Inter-Token Latency) streams fast once generation starts. Which checks do you inspect first?',
      options: [
        'Check Dockerfile USER UID and kube-state-metrics',
        'Check waiting queue depth and KV cache usage first, then prompt lengths, prefix cache hit rate, and the chunked prefill budget (`--max-num-batched-tokens`, partial prefills)',
        'Lower Sigstore cosign key size',
        'Disable PagedAttention'
      ],
      answer: 1,
      explanation: 'TTFT = queueing + prefill. Fast decode after first token proves bandwidth isn\'t starved; long queue wait (full KV) or huge prefills hogging the per-step prefill budget are the prime suspects. vLLM V1 always chunks prefill, so you tune the budget, not an on/off switch.'
    },
    {
      id: 'm5-q5',
      moduleId: 'm5',
      type: 'choice',
      prompt: 'How does **chunked prefill** protect p99 TTFT and decode ITL when a few users send giant prompts?',
      options: [
        'It silently truncates prompts over 500 tokens',
        'It splits long prompt prefills into bounded chunks interleaved with ongoing decode/short-prefill batches so one giant prompt cannot stall everyone else',
        'It runs prefill on a Kubernetes CronJob overnight',
        'It buffers the entire response before streaming'
      ],
      answer: 1,
      explanation: 'Without chunked prefill, a single 16k-token prompt occupies the GPU for hundreds of milliseconds while short requests wait. Chunked prefill caps each step\'s prefill work.'
    },
    {
      id: 'm5-q6',
      moduleId: 'm5',
      type: 'choice',
      prompt: 'Why should model weights NEVER be baked directly into a giant 16 GB application container image (Lecture 2 & Lecture 5)?',
      options: [
        'Docker refuses to push images larger than 2 GB',
        'Huge images wreck CI rebuilds, image pulls, and autoscaling cold starts; store/cache weights on fast node storage, OCI image volumes (ModelCar), or stream with Run:ai Model Streamer',
        'Kubernetes deletes images larger than 10 GB on startup',
        'vLLM cannot read local filesystem paths'
      ],
      answer: 1,
      explanation: 'Separating app code from multi-GB weights (via node cache, KServe ModelCar / OCI image volumes, or Run:ai Model Streamer) cuts scale-up cold-start times dramatically.'
    },
    {
      id: 'm5-q7',
      moduleId: 'm5',
      type: 'numeric',
      prompt: 'In Capstone Milestone 5 acceptance tests, at your stated target concurrency, p95 TTFT must stay under 1,000 ms (1 s) and p95 ITL must stay under how many milliseconds?',
      unit: 'ms',
      expected: 60,
      tolerance: 0,
      explanation: 'Milestone 5 SLO test pass condition: "At your stated concurrency, p95 TTFT under 1 s and p95 ITL under 60 ms, from a rerunnable benchmark."'
    },
    {
      id: 'm5-q8',
      moduleId: 'm5',
      type: 'choice',
      prompt: 'What happens in Lab 5 when you switch an 8B BF16 vLLM deployment to INT4 weights with an FP8 KV cache under increasing concurrency?',
      options: [
        'The latency knee moves to a LOWER concurrency (worse capacity)',
        'The latency knee moves to a MUCH HIGHER concurrency (closer to ~60 users at 4k on an L4 instead of ~7)',
        'Prefix caching stops working completely',
        'Cost per million tokens automatically quadruples'
      ],
      answer: 1,
      explanation: 'INT4 weights shrink memory footprint ~4x and FP8 KV halves KV per token, freeing huge KV headroom and pushing the saturation knee much higher.'
    },
    {
      id: 'm5-q9',
      moduleId: 'm5',
      type: 'choice',
      prompt: 'Which set of practices makes an LLM serving benchmark **honest** (Lecture 5 Interview #4)?',
      options: [
        'Benchmark a single 10-token prompt at concurrency=1, include warm-up spikes, report only total tok/s without latency',
        'Fixed realistic input/output length distributions, throughput paired with p50/p95/p99 latency at stated concurrency, warm-up excluded, identical workload across setups, rerunnable script',
        'Measure CPU utilization from kubectl top and extrapolate tok/s',
        'Cache all answers in Redis before running vllm bench serve'
      ],
      answer: 1,
      explanation: '"Throughput means nothing without the latency it was measured at." Always state concurrency, realistic length mix, exclude warm-up, and keep scripts rerunnable.'
    },
    {
      id: 'm5-q10',
      moduleId: 'm5',
      type: 'terminal',
      prompt: 'You run Lab 4 (autoscaling on queue depth) and time a cold-start burst from scale decision to first served token:',
      terminal: 'Stage                  Before    After (ModelCar + pre-pull)\nPod scheduling          3s         3s\nImage pull (vLLM)      95s         0s (pre-pulled)\nWeight download/load  112s        38s (node cache)\nTOTAL to 1st request  210s        41s',
      options: [
        'Fails Lab 4 because scheduling still takes 3 seconds',
        'Passes Lab 4: pre-pulled image and cached weights cut total scale-up time by ~80% (aim was >=50%)',
        'Suggests switching KEDA metric back to CPU utilization',
        'Means weights should be downloaded from GitHub on every request'
      ],
      answer: 1,
      explanation: 'Lab 4 asks for a timeline before/after table cutting total cold-start time by at least half (210s -> 41s achieves ~80% reduction).'
    },
    {
      id: 'm5-q11',
      moduleId: 'm5',
      type: 'choice',
      prompt: 'What is **prefill/decode disaggregation** (covered in Module 5 & 10) and when should you mention it?',
      options: [
        'Running prefill in Python and decode in Bash',
        'Running prefill and decode on separate GPU pools (transferring KV cache) so long prefills never spike decode ITL — worth the extra complexity when long prompts heavily disrupt streaming ITL',
        'Turning off KV caching during decode',
        'Splitting one token across 10 separate clusters'
      ],
      answer: 1,
      explanation: 'Prefill/decode disaggregation (supported in llm-d / Dynamo architectures) isolates compute-heavy prefills from bandwidth-heavy decode workers when prompt lengths threaten ITL.'
    },
    {
      id: 'm5-q12',
      moduleId: 'm5',
      type: 'choice',
      prompt: 'What tools besides `vllm bench serve` are named in Module 5 for realistic LLM load benchmarking?',
      options: [
        'Syft and Kyverno',
        'GuideLLM and inference-perf',
        'Sloth and OpenCost',
        'Kubeflow TrainJob and MinIO'
      ],
      answer: 1,
      explanation: 'Module 5 lists `vllm bench serve`, `GuideLLM`, and `inference-perf` for measuring TTFT, ITL, and goodput at realistic prompt/answer mixes.'
    },
    {
      id: 'm5-q13',
      moduleId: 'm5',
      type: 'choice',
      prompt: 'What is `LMCache` / `llm-d tiered prefix cache` used for in Module 5?',
      options: [
        'Scanning Docker images for CVEs',
        'Offloading KV cache prefixes from GPU HBM to CPU RAM or fast local disk so larger shared histories stay cached',
        'Generating SBOM JSON files',
        'Managing Kubernetes RBAC roles'
      ],
      answer: 1,
      explanation: 'KV offload to CPU or disk (LMCache, llm-d tiered prefix cache) extends prefix cache capacity beyond scarce GPU HBM.'
    },
    {
      id: 'm5-q15',
      moduleId: 'm5',
      type: 'choice',
      prompt: 'You enable EAGLE-3 speculative decoding and see no speedup. Which metric explains it first?',
      options: [
        'GPU fan speed',
        'Mean acceptance length and draft acceptance rate: if drafts are rarely accepted, each step emits about one token and the drafter is overhead',
        'The container image size',
        'The number of Kubernetes namespaces'
      ],
      answer: 1,
      explanation: 'Speedup tracks tokens emitted per verification step (1 to k+1). A drafter that does not match the traffic (different domain, high temperature) gets low acceptance, so you pay for drafting and gain nothing.'
    },
    {
      id: 'm5-q16',
      moduleId: 'm5',
      type: 'choice',
      prompt: 'Why can speculative decoding lower total throughput on a heavily loaded server?',
      options: [
        'Speculation only works on CPUs',
        'At large batch decode is already compute-bound, so verifying and discarding rejected draft tokens spends compute that real requests needed',
        'It disables continuous batching permanently',
        'It doubles the KV cache for every user by definition'
      ],
      answer: 1,
      explanation: 'Speculative decoding trades spare compute for fewer sequential steps. That spare compute exists at low concurrency (memory-bound decode) and disappears at large batch, so benchmark at your real concurrency before enabling it.'
    },
    {
      id: 'm5-q17',
      moduleId: 'm5',
      type: 'choice',
      prompt: 'You serve a large MoE model with vLLM and turn on `--enable-expert-parallel`. What changes and what do you watch?',
      options: [
        'Nothing; it is a logging flag',
        'Experts are sharded across GPUs (expert parallel size = TP x DP) and each MoE layer does an all-to-all, so interconnect bandwidth becomes the thing to watch',
        'It removes the need for KV cache',
        'It converts the model to INT4'
      ],
      answer: 1,
      explanation: 'Expert parallelism places different experts on different GPUs instead of tensor-sharding every expert. Tokens are routed to the GPUs holding their experts, which costs an all-to-all per layer, so NVLink or InfiniBand sets the ceiling.'
    },
    {
      id: 'm5-q18',
      moduleId: 'm5',
      type: 'choice',
      prompt: 'When does LMCache-style KV offload to CPU RAM pay off?',
      options: [
        'Every request has a unique short prompt, so nothing is ever reused',
        'Many requests repeat long shared prefixes (RAG corpora, long system prompts, multi-turn chat) that GPU HBM would evict and recompute',
        'You want to raise decode tok/s for a single request',
        'The GPU has no KV cache at all'
      ],
      answer: 1,
      explanation: 'Offload extends prefix-cache capacity beyond HBM, so a returning long prefix is loaded instead of recomputed. With unique prompts or a low hit rate there is nothing to reload, and a PCIe copy can cost more than recomputing a short prefix.'
    },
    {
      id: 'm5-q19',
      moduleId: 'm5',
      type: 'choice',
      prompt: 'Your SLO is p99 ITL, but 16k-token prompts keep stalling decodes. What does P/D disaggregation buy you, and what does it not?',
      options: [
        'It raises total throughput and removes the need for a KV transfer',
        'It isolates prefill from decode so tail ITL is controlled and each pool tunes independently, but it does not improve throughput and adds KV transfer between pools',
        'It only works with INT4 models',
        'It replaces the need to measure anything'
      ],
      answer: 1,
      explanation: 'vLLM documents disaggregated prefill as a way to tune TTFT and ITL separately and to control tail ITL; it explicitly does not improve throughput. Try chunked prefill and partial-prefill limits first because disaggregation adds a KV transfer hop and more to operate.'
    },
    {
      id: 'm5-q20',
      moduleId: 'm5',
      type: 'choice',
      prompt: 'In a Dynamo or llm-d disaggregated deployment, what is the router\'s job versus the KV transfer layer\'s (for example NIXL)?',
      options: [
        'The router moves the KV bytes and the transfer layer picks the pod',
        'The router chooses the prefill and decode workers using KV-cache state and load; the transfer layer moves the KV between them',
        'Both only run in the Kubernetes control plane',
        'Neither is needed once prefix caching is on'
      ],
      answer: 1,
      explanation: 'Selection and transfer are separate responsibilities: KV-aware routing decides where a request should run, and a transfer mechanism such as NIXL moves KV state between prefill and decode workers.'
    },
    {
      id: 'm5-q14',
      moduleId: 'm5',
      type: 'choice',
      prompt: 'In the Module 5 optional edge/defense track (2 of 8 postings checked), what stack optimizes models for NVIDIA Jetson or small edge GPUs?',
      options: [
        'Argo CD + Langfuse + LiteLLM',
        'Exporting to ONNX, optimizing with TensorRT and quantization',
        'Running 70B BF16 with TP=8 over PCIe',
        'Kueue + Slurm + MLflow'
      ],
      answer: 1,
      explanation: 'The optional edge/robotics/defense track covers ONNX export + TensorRT optimization + quantization benchmarked on Jetson or small GPUs.'
    },

    // ================= MODULE 6 (14 questions) =================
    {
      id: 'm6-q1',
      moduleId: 'm6',
      type: 'choice',
      prompt: 'Why does the default Kubernetes pod scheduler fail for an 8-GPU distributed training job when only 5 GPUs are currently free?',
      options: [
        'Kubernetes automatically converts the job into LoRA on CPU',
        'Default scheduling places 5 pods that sit holding 5 GPUs idle while waiting forever for the remaining 3 — causing deadlock/waste',
        'The default scheduler rejects any pod requesting more than 1 GPU',
        'Kubelet deletes pods that wait longer than 10 seconds'
      ],
      answer: 1,
      explanation: 'Distributed training requires gang (all-or-nothing) admission: Kueue holds the whole job in a queue until all 8 GPUs are available simultaneously.'
    },
    {
      id: 'm6-q2',
      moduleId: 'm6',
      type: 'terminal',
      prompt: 'In Lab 1 (Kueue), Team A and Team B each have a ClusterQueue of 8 nominal GPUs inside one Cohort. Team A is idle, Team B submits 12 GPU jobs, then Team A submits a 6-GPU job:',
      terminal: '$ kubectl get workloads -A\nNAMESPACE   NAME       QUEUE      ADMITTED   STATE\nteam-b      job-1..8   lq-b       True       Admitted\nteam-b      job-9..12  lq-b       True       Admitted (borrowed 4 from team-a)\nteam-a      job-a1     lq-a       True       Admitted',
      options: [
        'Team A stays Pending until Team B finishes all 12 jobs tomorrow',
        'Kueue preempts 2 of Team B\'s borrowed jobs (evicting them cleanly so they resume from checkpoints) to reclaim Team A\'s guaranteed quota',
        'Kueue doubles the physical GPU count on the cloud account',
        'Team B\'s pods are OOM killed with exit code 137'
      ],
      answer: 1,
      explanation: 'A Kueue cohort lets teams borrow idle quota when neighbors are quiet, then uses preemption when the owning team submits work — which is why every training job must checkpoint!'
    },
    {
      id: 'm6-q3',
      moduleId: 'm6',
      type: 'choice',
      prompt: 'When must you choose FSDP (Fully Sharded Data Parallel) instead of plain Data Parallelism (DP)?',
      options: [
        'When your dataset has fewer than 100 rows',
        'When the model weights + gradients + optimizer state (~16 bytes/param) do not fit on a single GPU; FSDP shards them across GPUs and gathers each layer on demand',
        'When serving 1-token chat completions behind LiteLLM',
        'Whenever you run a single 0.5B QLoRA job on 1 GPU'
      ],
      answer: 1,
      explanation: 'Plain DP replicates the full model/optimizer on every GPU (e.g. 128 GB for 8B Adam). FSDP shards weights, gradients, and optimizer states across GPUs, trading all-gather/reduce-scatter communication for far less VRAM per GPU.'
    },
    {
      id: 'm6-q4',
      moduleId: 'm6',
      type: 'choice',
      prompt: 'Why are LoRA and QLoRA so popular on enterprise AI platforms (Lecture 6 Interview #3)?',
      options: [
        'They require 10x more GPUs than full fine-tuning',
        'Training memory drops by orders of magnitude (freezing a 4-bit base lets 8B fit on 1 GPU), AND tiny adapters let one base vLLM server host many teams\' adapters simultaneously',
        'LoRA eliminates the need for evaluation suites',
        'QLoRA converts safetensors into pickle .bin files'
      ],
      answer: 1,
      explanation: 'LoRA trains tiny low-rank adapter matrices with a frozen base (only adapters need gradients/Adam state), and vLLM dynamically multiplexes many teams\' LoRA adapters onto one base deployment.'
    },
    {
      id: 'm6-q5',
      moduleId: 'm6',
      type: 'choice',
      prompt: 'In Lab 2 ("Break it"), you write training checkpoints directly to the final object-storage path instead of using the **atomic-write pattern**, then kill the pod mid-write. What happens?',
      options: [
        'Training speeds up by 30%',
        'A partial/corrupt checkpoint file is left at the final path, breaking resume on restart',
        'Kueue automatically heals the truncated tensor file',
        'MLflow rolls back the base model weights'
      ],
      answer: 1,
      explanation: 'Writing directly to the final path leaves half-written corrupt checkpoints if preempted or killed mid-save. Always write to a temp path and atomically rename/promote once complete, and also save on SIGTERM.'
    },
    {
      id: 'm6-q6',
      moduleId: 'm6',
      type: 'choice',
      prompt: 'A training job keeps losing hours of compute whenever a preemptible/spot node fails. What five changes from Lecture 6 fix this?',
      options: [
        'Disable checkpoints, switch to time-slicing, remove taints, ignore SIGTERM, use CPU only',
        'Measure checkpoint write time & failure rate, set optimal interval with Young\'s formula, use atomic writes, save checkpoint on SIGTERM, move checkpoints to faster storage if slow',
        'Switch from vLLM to SGLang',
        'Set pod restartPolicy to Never'
      ],
      answer: 1,
      explanation: 'Lecture 6 Interview #4: tune checkpoint interval using Young\'s formula, guarantee atomic writes, trap SIGTERM for a clean final save, and put checkpoints on fast object storage (MinIO/S3).'
    },
    {
      id: 'm6-q7',
      moduleId: 'm6',
      type: 'choice',
      prompt: 'In Lab 3 (MLflow tracking & registry), which four tags must be attached to a registered LoRA adapter version so anyone can trace full lineage?',
      options: [
        'pod_ip, node_kernel, dockerfile_cmd, kubectl_version',
        'base model, dataset version, chat template, and evaluation score',
        'trivy_score, curl_dns_ms, sigint_count, ulimit_n',
        'eu_ai_act_fine, open_cost_usd, pdb_min, ingress_ip'
      ],
      answer: 1,
      explanation: 'Milestone 6 explicitly checks: "MLflow tracking and registry with base model, data version, chat template and score" so every served adapter traces cleanly back.'
    },
    {
      id: 'm6-q8',
      moduleId: 'm6',
      type: 'numeric',
      prompt: 'For a 70B full fine-tune with mixed-precision Adam (~16 bytes/param), roughly how many GB of memory are needed BEFORE activations (making multi-node FSDP mandatory)?',
      unit: 'GB',
      expected: 1120,
      tolerance: 20,
      explanation: '70B * 16 bytes ≈ 1,120 GB (~1.1 TB) before activations — far beyond a single 80 GB GPU (14 H100s minimum just for static state!), whereas an 8B QLoRA uses ~4-5 GB base + tiny adapter and fits on 1 GPU.'
    },
    {
      id: 'm6-q9',
      moduleId: 'm6',
      type: 'choice',
      prompt: 'Which three Slurm CLI commands should an AI Platform Engineer recognize when collaborating with research labs / HPC teams?',
      options: [
        'helm, kustomize, argocd',
        'sbatch (submit job script), squeue (inspect queue), srun (run/launch job step)',
        'trivy, cosign, kyverno',
        'dig, tcpdump, curl'
      ],
      answer: 1,
      explanation: 'Module 6 teaches `sbatch`, `squeue`, and `srun` as essential Slurm vocabulary alongside Kubernetes-native `KubeRay` and `Kubeflow Trainer` (`TrainJob`).'
    },
    {
      id: 'm6-q10',
      moduleId: 'm6',
      type: 'choice',
      prompt: 'How are newly registered LoRA adapters promoted to production serving in Capstone Milestone 6?',
      options: [
        'Manually `kubectl exec` into vLLM pods and copy `.bin` files via scp',
        'Promotion by pull request: adding the registered adapter version to the GitOps vLLM serving config (<10 min from job completion)',
        'Restarting the cloud VM from scratch',
        'Storing adapter weights inside a Kubernetes Secret'
      ],
      answer: 1,
      explanation: 'GitOps stays unbroken: MLflow registers the scored adapter, and a PR updates the vLLM serving config so Argo CD deploys it within 10 minutes.'
    },
    {
      id: 'm6-q11',
      moduleId: 'm6',
      type: 'choice',
      prompt: 'In Kueue, which object links a team\'s namespace (`team-a`) to a cluster-wide `ClusterQueue`?',
      options: ['PodDisruptionBudget', 'LocalQueue', 'DeviceClass', 'HTTPRoute'],
      answer: 1,
      explanation: 'Teams submit TrainJobs targeting a namespaced `LocalQueue`, which routes into a shared `ClusterQueue` backed by a `ResourceFlavor` and optional `Cohort`.'
    },
    {
      id: 'm6-q12',
      moduleId: 'm6',
      type: 'choice',
      prompt: 'What is Kubernetes\' native gang scheduling feature mentioned in Module 6 as currently in alpha?',
      options: [
        'The Workload API',
        'Gateway API InferencePool',
        'PodSecurityAdmission',
        'NetworkPolicy v2'
      ],
      answer: 0,
      explanation: 'Module 6 notes that native gang scheduling in Kubernetes (the Workload API) is in alpha, while Kueue handles production queues, borrowing, and preemption today.'
    },
    {
      id: 'm6-q13',
      moduleId: 'm6',
      type: 'terminal',
      prompt: 'You run Lab 4 (Serving base model + LoRA adapter on one GPU with vLLM). You send identical prompts to `qwen-3b-base` and `support-lora-v2`:',
      terminal: '$ curl -s http://proxy/v1/chat/completions -d \'{"model":"support-lora-v2","messages":[...]}\'\n# Served from same vLLM GPU process as qwen-3b-base\n# Memory delta for 1 adapter: +180 MiB; 3 adapters: +510 MiB',
      options: [
        'Three separate 24 GB GPUs were spun up automatically',
        'One GPU and one frozen base model serve both base requests and multiple named LoRA adapters with minimal memory overhead',
        'The adapter overwrote the base model weights permanently on disk',
        'vLLM rejected the request because it only supports one model name'
      ],
      answer: 1,
      explanation: 'Multi-LoRA serving lets one base model deployment serve many teams\' adapters simultaneously by `model` name.'
    },
    {
      id: 'm6-q14',
      moduleId: 'm6',
      type: 'order',
      prompt: 'Order the end-to-end Milestone 6 fine-tuning-to-serving lifecycle:',
      items: [
        'Submit QLoRA Kubeflow TrainJob to team LocalQueue (Kueue admits gang/borrows quota)',
        'Save atomic checkpoints to object storage (MinIO/S3) every N steps + on SIGTERM',
        'Log parameters, metrics, base model, dataset version, chat template, and eval score to MLflow',
        'Open a Git pull request adding the registered adapter version to vLLM serving config',
        'Serve the named adapter alongside the base model through the Milestone 5 proxy'
      ],
      explanation: 'Kueue admission -> fault-tolerant atomic checkpointing -> MLflow lineage registration -> GitOps PR promotion -> vLLM multi-LoRA serving.'
    }
  ];

  AIPE.QUESTIONS_M4_M6 = QUESTIONS_M4_M6;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = QUESTIONS_M4_M6;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
