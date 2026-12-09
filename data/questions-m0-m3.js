(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var QUESTIONS_M0_M3 = [
    // ================= MODULE 0 (12 questions) =================
    {
      id: 'm0-q1',
      moduleId: 'm0',
      type: 'choice',
      prompt: 'What is the core operational rule established in Lecture 0 for the entire 46-week course?',
      options: [
        'Run every lab manually first before writing automation at the end of Module 10',
        'Nothing exists unless it is in Git and can be rebuilt by a script',
        'Keep one persistent cluster alive for all 46 weeks so state is preserved',
        'Use container-only GPU marketplaces so you never deal with host drivers'
      ],
      answer: 1,
      explanation: 'Lecture 0 states: "Nothing exists unless it is in Git and can be rebuilt by a script." Cheap rebuilds make breaking things on purpose safe.'
    },
    {
      id: 'm0-q2',
      moduleId: 'm0',
      type: 'choice',
      prompt: 'Why does Lecture 0 require renting FULL virtual machines rather than container-only GPU marketplaces for cloud GPU labs?',
      options: [
        'Container-only providers cannot expose HTTP ports over 8000',
        'The NVIDIA GPU Operator in Module 4 must install drivers on the host machine',
        'Docker Desktop cannot build multi-stage images against container marketplaces',
        'Virtual machines automatically set a 50 EUR billing alert'
      ],
      answer: 1,
      explanation: 'In Module 4, the NVIDIA GPU Operator installs kernel drivers on the host. Container-only GPU offers do not give you host access to do that.'
    },
    {
      id: 'm0-q3',
      moduleId: 'm0',
      type: 'numeric',
      prompt: 'At what amount (in EUR) does Lecture 0 tell you to set your cloud billing alert BEFORE renting any cloud resource?',
      unit: 'EUR',
      expected: 50,
      tolerance: 0,
      explanation: 'Set a billing alert at 50 EUR before renting anything so a forgotten high-end GPU never surprises you.'
    },
    {
      id: 'm0-q4',
      moduleId: 'm0',
      type: 'choice',
      prompt: 'Why should you request cloud GPU quota in Module 0 (Week 1) instead of waiting until Module 3?',
      options: [
        'Free local kind clusters refuse to start without an approved cloud quota ID',
        'New cloud accounts often start with zero GPU quota and approval can take days',
        'Module 1 requires an H100 GPU to run the FastAPI proxy acceptance tests',
        'GPU Operator Helm charts expire 48 hours after download'
      ],
      answer: 1,
      explanation: 'Cloud providers routinely start new accounts at zero GPU quota, and quota increases can take days. Have a backup provider lined up too.'
    },
    {
      id: 'm0-q5',
      moduleId: 'm0',
      type: 'numeric',
      prompt: 'In Lecture 0, how much minimum RAM (in GB) should you allocate to Docker Desktop for local Kubernetes labs?',
      unit: 'GB RAM',
      expected: 8,
      tolerance: 0,
      explanation: 'Give Docker at least 8 GB of RAM in its settings (a 16 GB laptop runs a 3-node kind cluster with monitoring comfortably).'
    },
    {
      id: 'm0-q6',
      moduleId: 'm0',
      type: 'numeric',
      prompt: 'What is the maximum passing rebuild time (in minutes) for running `make down && make up` in Module 0?',
      unit: 'minutes',
      expected: 15,
      tolerance: 0,
      explanation: 'Under 15 minutes passes the Module 0 checkpoint (under 3 minutes is typical for a local kind cluster).'
    },
    {
      id: 'm0-q7',
      moduleId: 'm0',
      type: 'choice',
      prompt: 'In the capstone repo layout, which folder stores the cluster setup, GitOps, GPU, training, LLMOps, and ops configurations?',
      options: ['apps/', 'platform/', 'bench/', 'runbooks/'],
      answer: 1,
      explanation: 'platform/ holds Cluster, GitOps, GPU, training, LLMOps, and ops (Modules 2, 4, 6-8), while apps/ holds your proxy and serving configs (Modules 1, 5).'
    },
    {
      id: 'm0-q8',
      moduleId: 'm0',
      type: 'choice',
      prompt: 'Where in the capstone repo should your local kind cluster config (node count, port mappings) be stored?',
      options: ['apps/kind.yaml', 'notes/cluster.yaml', 'platform/local/kind.yaml', 'bench/local-nodes.yaml'],
      answer: 2,
      explanation: 'Keep the cluster config in platform/local/kind.yaml so `make up` creates the cluster from versioned code, not memory.'
    },
    {
      id: 'm0-q9',
      moduleId: 'm0',
      type: 'choice',
      prompt: 'On Windows, what shell environment does Lecture 0 instruct you to use for all course work?',
      options: [
        'Windows Command Prompt (cmd.exe)',
        'WSL2 with Ubuntu',
        'Git Bash with Docker disabled',
        'PowerShell ISE running as Administrator'
      ],
      answer: 1,
      explanation: 'On Windows, install WSL2 with Ubuntu and run all course work inside Linux, because every server you run in production is Linux.'
    },
    {
      id: 'm0-q10',
      moduleId: 'm0',
      type: 'order',
      prompt: 'Order the four sections of the weekly 200-400 word notes habit from Lecture 0:',
      items: [
        'What you learned (one concept in your own words)',
        'What broke (the symptom, exactly as you saw it)',
        'How you fixed it (steps and the command that worked)',
        'Why it matters (becomes Module 10 interview stories)'
      ],
      explanation: 'The weekly habit captures: What you learned -> What broke -> How you fixed it -> Why it matters.'
    },
    {
      id: 'm0-q11',
      moduleId: 'm0',
      type: 'choice',
      prompt: 'What is the expected cloud spending budget for the entire 46-week course if you destroy GPU VMs and managed clusters after every session?',
      options: ['0-50 EUR', '300-450 EUR', '1,500-2,000 EUR', '5,000+ EUR'],
      answer: 1,
      explanation: 'Budget roughly 300-450 EUR total across the course, contingent on destroying cloud GPU VMs after every session.'
    },
    {
      id: 'm0-q12',
      moduleId: 'm0',
      type: 'terminal',
      prompt: 'You run the Module 0 checkpoint test and inspect the cluster makefile:',
      terminal: '$ make down && time make up\nCreating cluster "ai-lab" ...\nreal  2m41.18s\n$ kubectl get nodes\nNAME                 STATUS   ROLES           AGE\nai-lab-control-plane Ready    control-plane   45s\nai-lab-worker        Ready    <none>          22s\nai-lab-worker2       Ready    <none>          22s',
      options: [
        'Fails because it took under 3 minutes instead of 15',
        'Passes: rebuilt with no manual steps in 2m41s (well under the 15 min cap)',
        'Fails because a 3-node kind cluster cannot run on 16 GB RAM',
        'Fails because workers must be named worker-gpu'
      ],
      answer: 1,
      explanation: '2m41s is right around the typical <3 min time and comfortably passes the 15-minute ceiling with zero manual steps.'
    },

    // ================= MODULE 1 (14 questions) =================
    {
      id: 'm1-q1',
      moduleId: 'm1',
      type: 'choice',
      prompt: 'Strip away marketing: what is a Linux container actually made of?',
      options: [
        'A lightweight Type-2 hypervisor booting an isolated guest kernel',
        'An ordinary Linux process constrained by namespaces (visibility) and cgroups v2 (resource limits)',
        'A Docker daemon sandbox emulating syscalls in Python',
        'A chroot jail with a virtual GPU driver'
      ],
      answer: 1,
      explanation: 'A container shares the host Linux kernel; namespaces restrict what it sees (pid, net, mnt, uts, user) and cgroups limit what it uses (memory.max, cpu.max, pids.max).'
    },
    {
      id: 'm1-q2',
      moduleId: 'm1',
      type: 'terminal',
      prompt: 'Your proxy stops accepting new connections under 500 concurrent streams while CPU and RAM look low. You run:',
      terminal: '$ ls /proc/$(pgrep -f uvicorn)/fd | wc -l\n1024\n$ grep \'open files\' /proc/$(pgrep -f uvicorn)/limits\nMax open files   1024   1048576   files',
      options: [
        'The OOM killer killed half the worker threads',
        'The process hit its 1,024 soft file descriptor limit (500 streams * ~2 sockets each = ~1,000 FDs -> EMFILE)',
        'TCP keep-alive dropped every connection after 5 seconds',
        'CPU throttling paused the process in 90% of 100 ms periods'
      ],
      answer: 1,
      explanation: 'Each streaming request holds 1 client socket + 1 upstream socket (~2 FDs). Raising ulimit / --ulimit nofile=65536:65536 fixes the ceiling, then watch FD count at steady load for leaks.'
    },
    {
      id: 'm1-q3',
      moduleId: 'm1',
      type: 'numeric',
      prompt: 'A container exits with code 143 after `kubectl delete pod`. Which POSIX signal number (128 + N = 143) killed it?',
      unit: 'signal number',
      expected: 15,
      tolerance: 0,
      explanation: '143 - 128 = 15, which is SIGTERM (catchable stop request). 137 - 128 = 9 is SIGKILL (uncatchable).'
    },
    {
      id: 'm1-q4',
      moduleId: 'm1',
      type: 'terminal',
      prompt: 'Every `docker stop proxy` takes almost exactly 10 seconds and ends in exit code 137. You inspect PID 1:',
      terminal: '$ time docker stop proxy\nreal  0m10.214s\n$ docker inspect -f \'{{.State.ExitCode}}\' proxy\n137\n$ docker exec proxy ps -o pid,cmd\n  1 /bin/sh /entrypoint.sh',
      options: [
        'The container ran out of swap memory during shutdown',
        '/bin/sh is PID 1 and does not forward SIGTERM to uvicorn, so Docker waits 10s then sends SIGKILL (137)',
        'Docker stop always returns 137 even when a container exits cleanly',
        'uvicorn ignores SIGKILL because it runs in async mode'
      ],
      answer: 1,
      explanation: 'The PID 1 trap: a shell wrapper does not forward SIGTERM (and PID 1 ignores default actions). Fix: put `exec` before uvicorn in entrypoint.sh, use exec-form CMD [...], or run `docker run --init`.'
    },
    {
      id: 'm1-q5',
      moduleId: 'm1',
      type: 'choice',
      prompt: 'A node has 40 GB of free RAM, yet a pod inside a 2 GiB memory limit is killed with exit code 137 and zero error lines in application logs. Why?',
      options: [
        'Linux kills any Python process using more than 1 GiB of RSS regardless of node RAM',
        'The kernel OOM killer enforces the container cgroup memory.max (2 GiB), sending uncatchable SIGKILL before logs can flush',
        'Page cache leaked across namespaces and rebooted the host kernel',
        'The liveness probe always sends exit code 137 when free node RAM drops below 50%'
      ],
      answer: 1,
      explanation: 'In a container, cgroup memory.max decides OOM kills, not host free RAM. The kernel sends SIGKILL (9) so the process gets no chance to log.'
    },
    {
      id: 'm1-q6',
      moduleId: 'm1',
      type: 'choice',
      prompt: 'Which three pieces of evidence prove an OOM kill in Lecture 1?',
      options: [
        'kubectl top node, curl -w timings, and ps -o stat',
        'docker inspect / describe pod (OOMKilled true, exit 137), /sys/fs/cgroup/memory.events (oom_kill), and host dmesg | grep -i oom',
        'uvicorn startup logs, /proc/cpuinfo, and netstat -an',
        'Git commit SHA, Trivy scan output, and /etc/resolv.conf'
      ],
      answer: 1,
      explanation: 'Lecture 1 Lab 1 proves OOM kill via: (1) docker inspect / kubectl describe pod showing OOMKilled + 137, (2) cgroup memory.events oom_kill counter, and (3) dmesg | grep -i oom.'
    },
    {
      id: 'm1-q7',
      moduleId: 'm1',
      type: 'numeric',
      prompt: 'A container has a 0.5 CPU limit (`50000 100000` in cpu.max: 50 ms per 100 ms period). A single-threaded request needs 120 ms of CPU time. How many ms of wall time will it take?',
      unit: 'ms',
      expected: 220,
      tolerance: 5,
      explanation: 'Period 1: runs 50 ms, paused 50 ms (100 ms elapsed). Period 2: runs 50 ms, paused 50 ms (200 ms elapsed). Period 3: runs remaining 20 ms -> 220 ms total.'
    },
    {
      id: 'm1-q8',
      moduleId: 'm1',
      type: 'terminal',
      prompt: 'The tokenizer service p99 latency tripled while its CPU graph shows only 30% average usage. You check cpu.stat twice, 60s apart:',
      terminal: '$ cat /sys/fs/cgroup/cpu.stat\nnr_periods 600\nnr_throttled 540\nthrottled_usec 47250000',
      options: [
        'Wait on disk I/O (D state) is starving the thread pool',
        'Multithreaded quota burn: 4 threads burn the 50ms quota in 12.5ms then pause 87.5ms (throttled in 90% of periods)',
        'DNS resolution took 47 seconds',
        'The GIL crashed the Python interpreter'
      ],
      answer: 1,
      explanation: 'A 4-thread workload burns a 50ms/100ms CPU quota in 12.5ms and sits paused for 87.5ms! Average CPU looks low, but nr_throttled climbs (540/600 = 90%). Raise/remove CPU limit or pin thread count.'
    },
    {
      id: 'm1-q9',
      moduleId: 'm1',
      type: 'numeric',
      prompt: 'You run `curl -w` and get cumulative seconds: namelookup=0.012, connect=0.045, appconnect=0.110, starttransfer=0.840, total=0.905. How many MILLISECONDS did the server take to produce the first byte (server work stage)?',
      unit: 'ms',
      expected: 730,
      tolerance: 2,
      explanation: 'curl prints cumulative timings from t=0: starttransfer (0.840s) - appconnect (0.110s) = 0.730s = 730 ms!'
    },
    {
      id: 'm1-q10',
      moduleId: 'm1',
      type: 'choice',
      prompt: 'Users report that long LLM answers always cut off at exactly 60.0 seconds (each at a different word), while short answers succeed. Direct `kubectl port-forward` to the model never cuts. What is the cause and fix?',
      options: [
        'Model context window is full; lower max_tokens',
        'An idle timeout (60s) on an intermediate hop (ingress/LB); raise that read timeout and send SSE `: keep-alive` comments every 15s',
        'The OOM killer stops SSE streams at 60s',
        'httpx.AsyncClient cannot handle responses longer than 60 KB'
      ],
      answer: 1,
      explanation: 'A fixed cut time (60.0s) across different word counts means an idle timeout on a network hop, not the model. Raise the hop timeout and send SSE keep-alive comments every 15s.'
    },
    {
      id: 'm1-q11',
      moduleId: 'm1',
      type: 'choice',
      prompt: 'When is it safe for your FastAPI LLM proxy to automatically retry a failed upstream request?',
      options: [
        'On any HTTP 200 stream that stalls halfway through generation',
        'Only BEFORE the first byte arrives, on connect errors or 502/503/504, using exponential backoff with jitter and at most 3 attempts',
        'Immediately in a tight while-true loop on every HTTP 400 and 429',
        'Only after reading the entire upstream JSON response into memory'
      ],
      answer: 1,
      explanation: 'Retrying after tokens have started streaming duplicates output for the user. Retry only before the first byte, with backoff + jitter, capped at 3 attempts.'
    },
    {
      id: 'm1-q12',
      moduleId: 'm1',
      type: 'choice',
      prompt: 'Why should your proxy create ONE shared `httpx.AsyncClient` at startup instead of creating a new client inside every request handler?',
      options: [
        'FastAPI refuses to start unless a global httpx object exists',
        'Connection pooling pays DNS, TCP, and TLS setup once per pooled connection instead of on every request, avoiding slow setup & FD leaks',
        'AsyncClient automatically bypasses Kubernetes ResourceQuotas',
        'One shared client converts SSE streams into gRPC automatically'
      ],
      answer: 1,
      explanation: 'Reusing one shared AsyncClient reuses keep-alive connections (avoiding repeated DNS/TCP/TLS handshakes) and enforces bounded pool & timeout settings.'
    },
    {
      id: 'm1-q13',
      moduleId: 'm1',
      type: 'order',
      prompt: 'Order the 5 stages of an HTTPS request latency measured by `curl -w` from first to last:',
      items: [
        'DNS lookup (time_namelookup)',
        'TCP connect (time_connect - namelookup)',
        'TLS handshake (time_appconnect - connect)',
        'Server work to first byte (time_starttransfer - appconnect)',
        'Response transfer (time_total - starttransfer)'
      ],
      explanation: 'Every HTTPS request flows: DNS -> TCP connect (1 RTT) -> TLS handshake (1-2 RTTs) -> Server TTFB -> Transfer.'
    },
    {
      id: 'm1-q14',
      moduleId: 'm1',
      type: 'choice',
      prompt: 'Which Dockerfile practice from Lecture 1 prevents silent base-image drift, shrinks image size under 200 MB, and passes security admission checks?',
      options: [
        'FROM python:latest, copy all files first, run pip install, CMD uvicorn app:app',
        'Multi-stage build, base pinned by @sha256 digest, copy requirements before code, non-root USER, exec-form CMD',
        'Run docker commit on a live Ubuntu VM running as root',
        'Install gcc inside a single-stage image and tag every build as :latest'
      ],
      answer: 1,
      explanation: 'Pin by digest (never deploy :latest!), install deps before copying code for layer caching, use multi-stage slim runtime (<200 MB), non-root USER, and exec-form CMD.'
    },

    // ================= MODULE 2 (13 questions) =================
    {
      id: 'm2-q1',
      moduleId: 'm2',
      type: 'choice',
      prompt: 'For bringing outside HTTP traffic into a Kubernetes cluster in new platform work, what replaces the legacy Ingress resource (especially after Ingress NGINX retired in March 2026)?',
      options: [
        'NodePort Services on port 80',
        'The Gateway API (Gateway + HTTPRoute)',
        'kubectl port-forward running in a DaemonSet',
        'HostNetwork pods on the control plane'
      ],
      answer: 1,
      explanation: 'Module 2 specifies the Gateway API (`Gateway` + `HTTPRoute`), noting that Ingress NGINX was retired in March 2026.'
    },
    {
      id: 'm2-q2',
      moduleId: 'm2',
      type: 'numeric',
      prompt: 'A node has 7,000m allocatable CPU and 26 GiB allocatable memory. Each proxy pod requests 500m CPU and 512 MiB memory. Even though `kubectl top node` shows 20% CPU use, what is the MAXIMUM number of proxy pods the scheduler can place on this node?',
      unit: 'pods',
      expected: 14,
      tolerance: 0,
      explanation: 'The scheduler counts REQUESTS (reservations), not actual usage! CPU allows 7000 / 500 = 14 pods (binding); memory allows ~52 pods.'
    },
    {
      id: 'm2-q3',
      moduleId: 'm2',
      type: 'terminal',
      prompt: 'A vLLM model server pod keeps restarting in CrashLoopBackOff every 30 seconds while still loading weights:',
      terminal: '$ kubectl get pod vllm-0\nvllm-0   0/1   CrashLoopBackOff   14\n$ kubectl describe pod vllm-0 | tail -n 3\nLast State: Terminated (Exit Code: 137)\nWarning  Unhealthy  Liveness probe failed: connection refused',
      options: [
        'Lower memory requests to 32Mi',
        'Move slow initialization tolerance to a startupProbe (e.g. 10s * 30 = 300s, ~1.5-2x load time) so liveness only runs after ready',
        'Disable readinessProbe and set restartPolicy: Never',
        'Change the base image tag to :latest'
      ],
      answer: 1,
      explanation: 'Model weights take minutes to load. A liveness probe without a startup probe kills the pod mid-load. Slow starts belong to a startupProbe; temporary busyness belongs to readinessProbe.'
    },
    {
      id: 'm2-q4',
      moduleId: 'm2',
      type: 'choice',
      prompt: 'In Lab 3 (Zero-error rollout), removing `lifecycle.preStop: sleep 15` causes a few connection errors during rollout/drain even though `terminationGracePeriodSeconds: 60` is set. Why?',
      options: [
        'Without preStop sleep, the pod closes its listening socket immediately upon SIGTERM before kube-proxy/Gateway endpoints finish removing it from load-balancing',
        'preStop is required by Kubernetes to allocate a PodDisruptionBudget',
        'Without preStop, Kubernetes sends SIGKILL after 1 second instead of 60',
        'uvicorn refuses to bind port 8080 without a preStop hook'
      ],
      answer: 0,
      explanation: 'Deleting a pod runs endpoint removal and SIGTERM delivery in parallel. A `preStop: sleep 15` lets the pod stay alive while all upstream load balancers drop its IP from endpoints.'
    },
    {
      id: 'm2-q5',
      moduleId: 'm2',
      type: 'terminal',
      prompt: 'In Lab 1 (Break a Deployment 5 ways), you inspect a broken pod and see:',
      terminal: '$ kubectl get pods\nproxy-7d9f8c-xk2p9   0/1   CreateContainerConfigError   0   42s\n$ kubectl describe pod proxy-7d9f8c-xk2p9 | grep Warning\nWarning  Failed  Error: secret "gateway-api-keys" not found',
      options: [
        'Bad image tag (ErrImagePull / ImagePullBackOff)',
        'Missing Secret referenced via envFrom / volumeMount before container start',
        'Liveness probe returning HTTP 404',
        'Pod exceeds node CPU allocatable (Pending)'
      ],
      answer: 1,
      explanation: 'CreateContainerConfigError with `secret "..." not found` means a referenced Secret or ConfigMap is missing in that namespace.'
    },
    {
      id: 'm2-q6',
      moduleId: 'm2',
      type: 'choice',
      prompt: 'You applied a default-deny NetworkPolicy in `team-b`, yet a pod in `team-a` still successfully curls `http://svc.team-b` inside a cluster whose only CNI is Flannel. Why?',
      options: [
        'NetworkPolicy only blocks UDP, not HTTP TCP traffic',
        'Flannel does not enforce NetworkPolicy; you need an enforcing CNI such as Calico or Cilium',
        'ResourceQuota overrides NetworkPolicy inside namespaces',
        'ServiceAccounts automatically bypass NetworkPolicies'
      ],
      answer: 1,
      explanation: 'NetworkPolicy objects are only enforced by the CNI. Flannel ignores them, so install Calico or Cilium (or use kind >= v0.24, whose default kindnet CNI does enforce NetworkPolicy).'
    },
    {
      id: 'm2-q7',
      moduleId: 'm2',
      type: 'choice',
      prompt: 'You scale a Deployment to 20 replicas in `team-a`, and NO new pods appear in `kubectl get pods` (not even Pending pods!). Where does the error message live?',
      options: [
        'In `kubectl top nodes`',
        'In `kubectl describe replicaset` (`exceeded quota` from ResourceQuota)',
        'In `/sys/fs/cgroup/memory.events`',
        'In the container\'s uvicorn logs'
      ],
      answer: 1,
      explanation: 'A ResourceQuota admission rejection stops pods from being created at all, so `kubectl describe pod` shows nothing — inspect the ReplicaSet events instead!'
    },
    {
      id: 'm2-q8',
      moduleId: 'm2',
      type: 'numeric',
      prompt: 'Your LLM proxy runs 4 replicas and averages 75 in-flight requests per pod. KEDA targets 50 in-flight requests per replica (`desired = ceil(current * metric / target)`). What replica count does KEDA scale to?',
      unit: 'replicas',
      expected: 6,
      tolerance: 0,
      explanation: 'ceil(4 * 75 / 50) = ceil(300 / 50) = 6 replicas. Contrast with CPU HPA @ 15% vs 70% target: ceil(4 * 15 / 70) = 1 replica (scales DOWN mid-spike!).'
    },
    {
      id: 'm2-q9',
      moduleId: 'm2',
      type: 'choice',
      prompt: 'Why is CPU utilization a dangerous autoscaling signal for an LLM proxy or model server?',
      options: [
        'Prometheus cannot scrape CPU counters inside containers',
        'An LLM proxy is I/O-bound (waiting on network/model), so CPU stays ~15% while requests queue — causing CPU HPA to scale DOWN during traffic spikes',
        'CPU utilization always reads 100% when a single pod is idle',
        'KEDA only supports CPU scaling metrics'
      ],
      answer: 1,
      explanation: 'Scaling a proxy on CPU is like "checking if the waiter sweats to see if the restaurant is full." Scale on what users feel: `inflight_requests` or queue depth via KEDA.'
    },
    {
      id: 'm2-q10',
      moduleId: 'm2',
      type: 'choice',
      prompt: 'Which Prometheus metric type is used to compute p99 TTFT (`histogram_quantile(0.99, sum by (le) (rate(ttfb_seconds_bucket[5m])))`)?',
      options: ['Counter', 'Gauge', 'Histogram', 'Summary-only label'],
      answer: 2,
      explanation: 'Histograms bucket request durations (`_bucket` with `le` labels), enabling accurate cluster-wide p99 quantile aggregation via `histogram_quantile`.'
    },
    {
      id: 'm2-q11',
      moduleId: 'm2',
      type: 'choice',
      prompt: 'What key capability does GitOps with Argo CD give you that running `kubectl apply` in CI alone does not?',
      options: [
        'Argo CD compiles Python FastAPI code into native CUDA binaries',
        'Continuous reconciliation: Argo CD detects manual out-of-band cluster drift (like `kubectl scale`) and automatically reverts it to match Git',
        'Argo CD eliminates the need for Docker registries',
        'Argo CD automatically requests AWS GPU quota increases'
      ],
      answer: 1,
      explanation: 'With `kubectl apply` in CI, drift happens silently until the next deploy. Argo CD continuously reconciles cluster state toward Git and reverts manual edits.'
    },
    {
      id: 'm2-q12',
      moduleId: 'm2',
      type: 'terminal',
      prompt: 'You run an RBAC verification check from Lab 2:',
      terminal: '$ kubectl auth can-i get secrets -n team-b --as=system:serviceaccount:team-a:deployer\nno',
      options: [
        'The cluster API server is down',
        'RBAC isolation works: team-a\'s deployer ServiceAccount cannot read Secrets in team-b',
        'The NetworkPolicy blocked kubectl from reaching the control plane',
        'The PodDisruptionBudget prevented secret rotation'
      ],
      answer: 1,
      explanation: 'Printing `no` proves least-privilege namespace-scoped Role/RoleBinding isolation prevents team-a from reading team-b\'s Secrets.'
    },
    {
      id: 'm2-q13',
      moduleId: 'm2',
      type: 'choice',
      prompt: 'In the Module 2 optional on-prem / air-gapped track (requested by 5 of 8 job postings checked), what three practices enable clusters with zero internet access?',
      options: [
        'Public Docker Hub pulls, Ingress NGINX, and root containers',
        'A private image registry, mirrored Helm charts / offline installs, and Ansible for host machines',
        'Running minikube inside Windows CMD with container-only GPUs',
        'Disabling TLS and storing secrets directly in ConfigMaps'
      ],
      answer: 1,
      explanation: 'Air-gapped / on-prem environments rely on a private container registry, mirrored Helm charts/offline artifact bundles, and Ansible to provision underlying nodes.'
    },
    {
      id: 'm2-q14',
      moduleId: 'm2',
      type: 'choice',
      prompt: 'terraform plan shows the GPU node pool max_size changing from 10 back to 8, but nobody committed that change. What is this and what do you do?',
      options: [
        'A Terraform bug: delete the state file and start again',
        'Infrastructure drift: someone raised it in the cloud console. Decide whether to edit main.tf to keep it or apply the reviewed plan to revert it',
        'Argo CD syncing the node pool from Git',
        'A provider upgrade that rewrites every resource'
      ],
      answer: 1,
      explanation: 'Drift is a change made outside Terraform. The plan refreshes real state and shows the difference; you either codify the change in the configuration or apply to revert it, then keep the state in a locked remote backend and stop console edits.'
    },

    // ================= MODULE 3 (13 questions) =================
    {
      id: 'm3-q1',
      moduleId: 'm3',
      type: 'numeric',
      prompt: 'Using `M_weights = N_params * bytes_per_param`, how many GB of weights does a 70B parameter model occupy in BF16 (2 bytes/param)?',
      unit: 'GB',
      expected: 140,
      tolerance: 1,
      explanation: '70B * 2 bytes = 140 GB in BF16 (requiring e.g. four 80 GB GPUs at TP=4). In FP8 (1 byte/param) it drops to 70 GB.'
    },
    {
      id: 'm3-q2',
      moduleId: 'm3',
      type: 'numeric',
      prompt: 'Calculate KV cache bytes per token (`2 * n_layers * n_kv_heads * d_head * bytes`) for Llama-3.1-8B: 32 layers, 8 KV heads, head dim 128, BF16 (2 bytes). Answer in KiB/token:',
      unit: 'KiB/token',
      expected: 128,
      tolerance: 1,
      explanation: '2 * 32 * 8 * 128 * 2 bytes = 131,072 bytes = 128 KiB per token.'
    },
    {
      id: 'm3-q3',
      moduleId: 'm3',
      type: 'numeric',
      prompt: 'Calculate KV cache bytes per token in BF16 (2 bytes) for a 70B model with 80 layers, 8 KV heads, and head dim 128. Answer in KiB/token:',
      unit: 'KiB/token',
      expected: 320,
      tolerance: 1,
      explanation: '2 * 80 * 8 * 128 * 2 bytes = 327,680 bytes = 320 KiB per token (or 160 KiB/token if FP8 KV cache is enabled).'
    },
    {
      id: 'm3-q4',
      moduleId: 'm3',
      type: 'choice',
      prompt: 'Can you serve Llama-3.1-8B (BF16) on a SINGLE 24 GB NVIDIA L4 GPU for 200 concurrent users at 4,000 context tokens each?',
      options: [
        'Yes — 24 GB fits 200 concurrent users easily with ~200 KiB per user',
        'No — ~15 GiB weights + ~1.5 GiB activations leave only ~3.7 GiB for KV (~30,000 tokens -> ~7 users @ 4k ctx; even INT4+FP8 KV only reaches ~60 @ 4k)',
        'Yes, if you set gpu_memory_utilization to 0.4',
        'No, because L4 GPUs cannot run BF16 inference at all'
      ],
      answer: 1,
      explanation: 'On 24 GB (22.35 GiB * 0.9 = 20.1 GiB usable - 15 - 1.5 = ~3.7 GiB KV), 3.7 GiB / 128 KiB ≈ 30,000 cached tokens -> ~7 users at 4k context. 200 users requires more replicas or larger GPUs.'
    },
    {
      id: 'm3-q5',
      moduleId: 'm3',
      type: 'choice',
      prompt: 'Why is the PREFILL phase compute-bound while the DECODE phase is memory-bandwidth-bound?',
      options: [
        'Prefill only runs on CPU while decode runs on NVLink',
        'Prefill processes all prompt tokens at once (high math per weight read); decode outputs 1 token per request per step (reads all weights for tiny math)',
        'Decode encrypts every token with TLS 1.3',
        'Prefill stores zero KV cache entries'
      ],
      answer: 1,
      explanation: 'Prefill drives TTFT and saturates tensor-core FLOPs across many prompt tokens; decode drives ITL by streaming all model weights from HBM for each single generated token.'
    },
    {
      id: 'm3-q6',
      moduleId: 'm3',
      type: 'numeric',
      prompt: 'An H100 SXM has ~3.35 TB/s memory bandwidth (3,350 GB/s). Using `tokens/s <= BW / M_weights`, what is the approximate batch-1 decode ceiling (in tok/s) for an 8B BF16 model (16 GB weights)?',
      unit: 'tok/s',
      expected: 209,
      tolerance: 15,
      explanation: '3,350 GB/s / 16 GB ≈ 209 tokens/s (notes summarize ~200 tok/s per request before batching; real measured batch-1 lands at 50-90% of this ceiling).'
    },
    {
      id: 'm3-q7',
      moduleId: 'm3',
      type: 'numeric',
      prompt: 'A GPU rents for 2 EUR/hour and serves 2,000 total tokens/s. Using `(price_hr / (tok_s * 3600)) * 10^6`, what is the cost per 1M tokens in EUR? (Round to 2 decimals)',
      unit: 'EUR / 1M tok',
      expected: 0.28,
      tolerance: 0.02,
      explanation: '(2 / (2000 * 3600)) * 1,000,000 = 2,000,000 / 7,200,000 = 0.2778 ≈ 0.28 EUR per 1M tokens.'
    },
    {
      id: 'm3-q8',
      moduleId: 'm3',
      type: 'numeric',
      prompt: 'Roughly how much GPU memory (in GB) does a FULL fine-tune of an 8B model with Adam in mixed precision (~16 bytes/param) require BEFORE activations?',
      unit: 'GB',
      expected: 128,
      tolerance: 2,
      explanation: '8B params * ~16 bytes/param (BF16 weights + FP32 master/gradients/Adam optimizer states) = ~128 GB before activations (requiring multiple GPUs).'
    },
    {
      id: 'm3-q9',
      moduleId: 'm3',
      type: 'choice',
      prompt: 'Why does batching multiple user requests allow one GPU to raise total tokens/s dramatically?',
      options: [
        'Batching deletes half the transformer layers dynamically',
        'Model weights are read from HBM once per decode step for the entire batch, raising arithmetic intensity (math per byte)',
        'Batching turns decode into disk-only sequential reads',
        'Batching eliminates the KV cache completely'
      ],
      answer: 1,
      explanation: 'Reading 16 GB of weights once serves 16 or 32 tokens in a single step instead of 1, multiplying total tok/s while individual per-user speed dips slightly.'
    },
    {
      id: 'm3-q10',
      moduleId: 'm3',
      type: 'choice',
      prompt: 'What 2026 model-architecture caveats require checking `config.json` before blindly applying the standard 4 formulas?',
      options: [
        'Dockerfile layers and non-root UIDs',
        'Mixture-of-Experts (MoE keeps ALL experts in VRAM even if few activate per token) and MLA / sliding-window attention (shrink KV cache)',
        'Argo CD sync intervals and PodDisruptionBudgets',
        'Sigstore cosign signatures and Kyverno policies'
      ],
      answer: 1,
      explanation: 'MoE models still consume memory for total parameter count (e.g. all experts), while MLA / sliding-window attention dramatically reduce KV bytes per token.'
    },
    {
      id: 'm3-q11',
      moduleId: 'm3',
      type: 'terminal',
      prompt: 'In Lab 2, `bench/capacity.py` predicted 31,000 KV tokens, and you check vLLM\'s startup log:',
      terminal: 'INFO kv_cache_utils.py: GPU KV cache size: 29,600 tokens\nINFO kv_cache_utils.py: Maximum concurrency for 4,096 tokens per request: 7.23x',
      options: [
        'vLLM failed because the KV cache is under 31,000 tokens',
        '29,600 tokens (~7.23x @ 4k ctx) vs the 31,000 prediction — off by ~4.5%, inside the <20% tolerance!',
        'The prediction missed by 80% because GB vs GiB is off by 10x',
        'vLLM is swapping KV cache to disk'
      ],
      answer: 1,
      explanation: '29,600 vs 31,000 tokens is well within the 20% Lab 2 checkpoint tolerance! Larger gaps usually stem from GB vs GiB, attention variants, or >1.5 GiB activations.'
    },
    {
      id: 'm3-q12',
      moduleId: 'm3',
      type: 'choice',
      prompt: 'In Lab 3 (The batching curve), what is the "knee" of the throughput-vs-concurrency curve?',
      options: [
        'Concurrency = 1 where weights fail to load',
        'The point where KV memory or compute saturates so total tok/s flattens and requests begin queueing (TTFT spikes)',
        'The moment Docker finishes building the runtime image',
        'When CPU utilization hits 5%'
      ],
      answer: 1,
      explanation: 'Below the knee, batching scales total tok/s steeply while p95 TTFT stays flat. Past the knee (when KV or prefill compute saturates), doubling prompt lengths forces queueing and TTFT jumps.'
    },
    {
      id: 'm3-q13',
      moduleId: 'm3',
      type: 'choice',
      prompt: 'How do you make the Module 3 `capacity-report.md` stand out in interviews rather than just "hireable"?',
      options: [
        'Remove all negative numbers so every chart slopes up',
        'Explain one prediction where capacity.py differed from real vLLM measurements and diagnose exactly why',
        'Only benchmark batch size 1 and skip the 30% utilization cost comparison',
        'Hide the real GPU rental price'
      ],
      answer: 1,
      explanation: 'The Capstone Milestone 3 rubric explicitly notes: "it stands out if the report also explains one prediction that was wrong and why."'
    },
    {
      id: 'm3-q14',
      moduleId: 'm3',
      type: 'choice',
      prompt: 'A MoE model has 140B total parameters but only 20B active per token. How do you size it on GPUs?',
      options: [
        'Budget memory for 20B parameters because only the active experts are ever loaded',
        'Budget weight memory for all experts (140B total parameters); decode reads roughly the 20B active parameters per token',
        'Budget 140B for decode speed and 20B for memory',
        'MoE models need no KV cache'
      ],
      answer: 1,
      explanation: 'Every expert must be resident because the router can pick any of them, so weight memory follows total parameters. Compute and the per-token weight read follow active parameters, which is why a MoE decodes faster than a dense model of the same total size.'
    },
    {
      id: 'm3-q15',
      moduleId: 'm3',
      type: 'choice',
      prompt: 'A 70B GQA model (320 KiB of BF16 KV per token) must serve 128k-token contexts. How much KV does one request need, and what is the first lever?',
      options: [
        'About 40 MiB; no lever is needed',
        'About 40 GiB per request in BF16; use FP8 KV (about 20 GiB) and plan for very low concurrency per replica',
        'About 400 GiB; buy a bigger CPU',
        'The same as a 4k request because KV does not depend on context length'
      ],
      answer: 1,
      explanation: '320 KiB x 131,072 tokens = 40 GiB per request. KV scales linearly with context, so at 128k the question becomes how many such requests fit. FP8 KV halves the cost, and offload, prefix sharing or MLA/sliding-window models are the next levers.'
    },
    {
      id: 'm3-q16',
      moduleId: 'm3',
      type: 'choice',
      prompt: 'Why does a 70B model in NVFP4 weigh about 37 GiB, and where does it run natively?',
      options: [
        'Exactly 0.5 bytes per parameter with no scales, and on any GPU',
        'About 0.5625 bytes/param (4-bit values plus one FP8 scale per 16 values), with native kernels on Blackwell GPUs',
        'It is 2 bytes per parameter, like BF16, on Hopper',
        'It uses 8 bytes per parameter on AMD only'
      ],
      answer: 1,
      explanation: '4 bits is 0.5 byte, and the per-16-value FP8 block scale adds 1/16 byte, so 70.6e9 x 0.5625 bytes is about 37 GiB. Native NVFP4 kernels require Blackwell; elsewhere use FP8 or INT4, and re-run evals because 4-bit loses some quality.'
    }
  ];

  AIPE.QUESTIONS_M0_M3 = QUESTIONS_M0_M3;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = QUESTIONS_M0_M3;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
