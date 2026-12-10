(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  // Era 0 tool versions, verified 2026-12-02 against official release pages. Bump here only.
  var ERA0_VERSIONS = { kubernetes: 'v1.37.3', cilium: 'v1.20.5', driver: '620.70.10', cuda: '13.5' };
  var NVSMI_LINE = 'NVIDIA H100 80GB | Driver ' + ERA0_VERSIONS.driver + ' | CUDA ' + ERA0_VERSIONS.cuda;

  function getWorldSim() {
    if (AIPE.WorldSim) return AIPE.WorldSim;
    if (typeof require === 'function') {
      try { return require('./world-sim.js'); } catch (e) {}
    }
    return null;
  }

  // Maps all 5 playable Eras to specific Blueprints, Math Sims, Modules, Pager Labs, and Interview tracks
  var ERA_INTEGRATION = [
    {
      eraIdx: 1,
      blueprintId: 'bp-capstone-repo',
      blueprintTitle: 'Local Lab & Linux Proxy Foundations',
      mathSim: { simId: 'scaling', label: 'Async Drain & Worker Scaling Sim' },
      moduleIds: ['m0', 'm1'],
      incidentIds: ['inc-drill-01', 'inc-case-pid1deploy', 'inc-case-fdlimit'],
      interviewFilter: 'Concept'
    },
    {
      eraIdx: 2,
      blueprintId: 'bp-capstone-repo',
      blueprintTitle: 'Kubernetes Probes, CNI & GitOps',
      mathSim: { simId: 'scaling', label: 'Async Drain & Worker Scaling Sim' },
      moduleIds: ['m2'],
      incidentIds: ['inc-drill-02', 'inc-case-cputhrottle'],
      interviewFilter: 'Concept'
    },
    {
      eraIdx: 3,
      blueprintId: 'bp-70b-500',
      blueprintTitle: '70B & GPU Aisle Capacity Design',
      mathSim: { simId: 'capacity', label: 'VRAM & KV Capacity Calculator' },
      moduleIds: ['m3', 'm4', 'm5'],
      incidentIds: ['inc-drill-03', 'inc-drill-04', 'inc-drill-05', 'inc-case-cudadriver'],
      interviewFilter: 'Math'
    },
    {
      eraIdx: 4,
      blueprintId: 'bp-gateway-30',
      blueprintTitle: 'Distributed Training & MLflow Registry',
      mathSim: { simId: 'capacity', label: 'VRAM & KV Capacity Calculator' },
      moduleIds: ['m6'],
      incidentIds: ['inc-drill-08', 'inc-case-chattemplate'],
      interviewFilter: 'Design'
    },
    {
      eraIdx: 5,
      blueprintId: 'bp-gateway-30',
      blueprintTitle: '30-Team AI Gateway & RAG Blueprint',
      mathSim: { simId: 'eval', label: 'Statistical CI Eval Gate Simulator' },
      moduleIds: ['m7'],
      incidentIds: ['inc-drill-07', 'inc-drill-10', 'inc-case-streamguard'],
      interviewFilter: 'Design'
    },
    {
      eraIdx: 6,
      blueprintId: 'bp-multitenant-10',
      blueprintTitle: '10-Team Multi-Tenant & EU AI Act',
      mathSim: { simId: 'slo', label: 'SRE Multi-Window Burn Alert Sim' },
      moduleIds: ['m8', 'm10'],
      incidentIds: ['inc-drill-11', 'inc-drill-12', 'inc-case-pickle', 'inc-case-powercap'],
      interviewFilter: 'Behavioral'
    },
    {
      eraIdx: 7,
      blueprintId: 'bp-70b-500',
      blueprintTitle: 'Flagship 70B @ 500 Users Architecture',
      mathSim: { simId: 'guardrail', label: 'Streaming Guardrail & TTFT Budget Sim' },
      moduleIds: ['m9', 'm10'],
      incidentIds: ['inc-case-econnreset', 'inc-case-streamguard', 'inc-case-cputhrottle', 'inc-drill-09'],
      interviewFilter: 'Debugging'
    }
  ];

  function getIntegrationForEra(eraIdx) {
    // Indexed by Era number; Era 0 shares Era 1's integration track.
    var idx = Math.max(1, Math.min(ERA_INTEGRATION.length, parseInt(eraIdx, 10) || 0));
    return ERA_INTEGRATION[idx - 1] || ERA_INTEGRATION[0];
  }

  function getEraQuestStatus(world, st) {
    var w = world || {};
    var s = st || {};
    var eraIdx = Math.max(0, Math.min(ERA_INTEGRATION.length, w.eraIdx || 0));
    var spec = getIntegrationForEra(eraIdx);

    var bpScores = s.blueprintScores || {};
    var bpRec = bpScores[spec.blueprintId];
    var blueprintDone = !!(bpRec && (bpRec.completed || bpRec.bestPct >= 80));
    var blueprintPct = bpRec ? bpRec.bestPct : 0;

    var modStats = s.moduleStats || {};
    var drillCorrectCount = 0;
    var checkpointPassedCount = 0;
    spec.moduleIds.forEach(function (mId) {
      var ms = modStats[mId];
      if (ms) {
        drillCorrectCount += ms.correct || 0;
        if (ms.checkpointPassed) checkpointPassedCount += 1;
      }
    });
    var drillDone = checkpointPassedCount > 0 || drillCorrectCount >= 3;

    var incScores = s.incidentScores || {};
    var pagerSolvedCount = 0;
    spec.incidentIds.forEach(function (incId) {
      if (incScores[incId] && incScores[incId].bestScore >= 8) pagerSolvedCount += 1;
    });
    var pagerDone = pagerSolvedCount >= 1;

    var intScores = s.interviewScores || {};
    var interviewPassCount = Object.keys(intScores).filter(function (qid) {
      return intScores[qid] && intScores[qid].bestPct >= 75;
    }).length;
    var interviewDone = interviewPassCount >= 1;

    var mathSolved = s.mathSolved || {};
    var mathCount = Object.keys(mathSolved).filter(function (pid) {
      return mathSolved[pid] && mathSolved[pid].solved;
    }).length;

    return {
      stage0BuiltCount: getStage0Progress(w).builtCount,
      stage0Total: STAGE0_COMPONENTS.length,
      spec: spec,
      blueprintDone: blueprintDone,
      blueprintPct: blueprintPct,
      mathCount: mathCount,
      drillCorrectCount: drillCorrectCount,
      checkpointPassedCount: checkpointPassedCount,
      drillDone: drillDone,
      pagerSolvedCount: pagerSolvedCount,
      pagerDone: pagerDone,
      interviewPassCount: interviewPassCount,
      interviewDone: interviewDone,
      bootcampDone: !!w.bootcampDone
    };
  }

  // ---- Era 0: Ground Zero. An empty loft where 5 Foundations (26 real-world steps) are built from scratch ----
  var STAGE0_COMPONENTS = [
    {
      id: 's0-git', num: 1, lessonId: 'git-makefile',
      label: '1. WORKSPACE, GIT & REMOTE', shortName: 'Git & Remote Repo', sub: 'Repo · Makefile · Push',
      parts: ['Remote Repo', 'Local .git', 'Makefile', 'Commit', 'Origin Sync'],
      x: 68, y: 98, w: 184, h: 112, standX: 160, standY: 242, prereq: null,
      whatIsIt: 'A workstation where you create a remote repository, initialize local Git + folders, write a Makefile recipe, stage/commit, and push to origin.',
      analogyTitle: 'Everyday Analogy: A Shared Recipe Book & Cloud Backup',
      analogyBody: 'Before cooking anything, a kitchen needs a recipe book (Git) and a cloud backup (remote origin) so nothing vanishes if a laptop dies.',
      whyItMatters: 'Everything you build lives in Git. Staging before committing and pushing to a remote prevents lost work and undocumented drift.',
      steps: [
        { title: 'Create Remote Repository (kestrel-ai)', cmd: 'gh repo create kestrel-ai',
          detail: 'Click Create New Repo in the Git Host App above, or run gh repo create kestrel-ai to provision origin.',
          output: 'Created remote repository github.com/kestrel-ai/platform (origin ready).' },
        { title: 'Init Local Workspace & Folders', cmd: 'mkdir kestrel-ai && git init',
          detail: 'Initialize .git history and scaffold apps/, platform/, bench/, runbooks/, notes/.',
          output: 'Initialized empty Git repository in .git/ + created 5 workspace folders.' },
        { title: 'Configure Makefile Rebuild Recipe', cmd: 'set Makefile REBUILD_CMD make-down-up',
          detail: 'Set REBUILD_CMD=make-down-up in Makefile so anyone can rebuild cleanly.',
          output: 'Makefile modified in working tree: REBUILD_CMD=make-down-up (unstaged).' },
        { title: 'Stage (git add) & Commit Snapshot', cmd: 'git add . && git commit -m "init base"',
          detail: 'Run git add . to stage changes, then git commit -m "init base" to save snapshot.',
          output: '[main (root-commit) a1b2c3d] init base — 2 files changed' },
        { title: 'Push Branch to Origin Remote', cmd: 'git push -u origin main',
          detail: 'Upload your local main branch commit to the remote repository.',
          output: 'Branch main set up to track origin/main. Pushed commit a1b2c3d!' }
      ]
    },
    {
      id: 's0-docker', num: 2, lessonId: 'docker',
      label: '2. DOCKER ENGINE & REGISTRY', shortName: 'Docker & Registry', sub: 'Engine · Run · Push',
      parts: ['Docker Engine', 'Dockerfile', 'Image', 'Container :8000', 'Health OK', 'ghcr.io'],
      x: 68, y: 312, w: 184, h: 112, standX: 160, standY: 280, prereq: 's0-git',
      whatIsIt: 'Start the Docker Engine, author a real Dockerfile, build and run the container locally, verify /health, and push to ghcr.io Registry.',
      analogyTitle: 'Everyday Analogy: Factory, Shipping Box & Warehouse',
      analogyBody: 'Docker Desktop runs the packing machine (Engine), builds a sealed box (Image), tests it at the Desk (Container), and ships it to a warehouse (Registry) so cloud servers can pull it.',
      whyItMatters: 'Cloud Kubernetes nodes cannot run images sitting only on your laptop — you must test locally and push to a Container Registry.',
      steps: [
        { title: 'Start Docker Engine Daemon', cmd: 'dockerd',
          detail: 'Click Start Docker Engine in the Docker App above, or run dockerd / open -a Docker.',
          output: 'Docker Engine daemon running (unix:///var/run/docker.sock ready).' },
        { title: 'Author Real Dockerfile (FROM & CMD)', cmd: 'set Dockerfile FROM python:3.12-slim',
          detail: 'Inspect apps/proxy/Dockerfile and set FROM python:3.12-slim and CMD ["uvicorn","main:app","--port","8000"].',
          output: 'Dockerfile saved with FROM python:3.12-slim and uvicorn CMD on port 8000.' },
        { title: 'Build Container Image', cmd: 'docker build -t kestrel/proxy:v1 .',
          detail: 'Pack runtime, requirements, and app into kestrel/proxy:v1.',
          output: 'Successfully built and tagged kestrel/proxy:v1 (sha256:9f2a).' },
        { title: 'Run Container Locally', cmd: 'docker run -d -p 8000:8000 kestrel/proxy:v1',
          detail: 'Start proxy-local container exposing port 8000.',
          output: 'Started container proxy-local (0.0.0.0:8000->8000/tcp).' },
        { title: 'Test Live Container Health', cmd: 'curl http://localhost:8000/health',
          detail: 'Probe localhost:8000/health to confirm FastAPI/uvicorn responds 200 OK.',
          output: 'HTTP/1.1 200 OK {"status":"ok","app":"kestrel-proxy"}' },
        { title: 'Push Image to Container Registry', cmd: 'docker push ghcr.io/kestrel/proxy:v1',
          detail: 'Push your tested image to ghcr.io so remote Kubernetes nodes can pull it.',
          output: 'Pushed ghcr.io/kestrel/proxy:v1 (digest sha256:9f2a) to Container Registry!' }
      ]
    },
    {
      id: 's0-k8s-cp', num: 3, lessonId: 'kubernetes',
      label: '3. K8S CONTROL PLANE & CNI', shortName: 'K8s Control Plane', sub: 'kubeadm · kubeconfig · CNI',
      parts: ['kubeadm', 'kubeconfig', 'NotReady Check', 'Cilium CNI', 'Node Ready'],
      x: 320, y: 84, w: 158, h: 124, standX: 399, standY: 238, prereq: 's0-docker',
      whatIsIt: 'Bootstrap the Kubernetes Control Plane, wire ~/.kube/config auth, observe the real NotReady state, install Cilium CNI, and verify Ready.',
      analogyTitle: 'Everyday Analogy: Control Tower + Radio Wiring',
      analogyBody: 'A newly built harbor tower cannot talk to ships until you issue radio credentials (kubeconfig) and lay the port network cables (CNI).',
      whyItMatters: 'Real Kubernetes clusters always boot in NotReady until a CNI network plugin (like Cilium) is installed.',
      steps: [
        { title: 'Bootstrap Control Plane (kubeadm init)', cmd: 'kubeadm init',
          detail: 'Initialize etcd, kube-apiserver (:6443), scheduler, and controller-manager.',
          output: 'Kubernetes control-plane initialized! etcd + apiserver :6443 + scheduler running.' },
        { title: 'Configure kubeconfig Credentials', cmd: 'cp /etc/kubernetes/admin.conf ~/.kube/config',
          detail: 'Copy admin.conf into ~/.kube/config so kubectl can authenticate to :6443.',
          output: 'Configured ~/.kube/config (context: kubernetes-admin@kestrel).' },
        { title: 'Inspect Initial Node Status (NotReady)', cmd: 'kubectl get nodes',
          detail: 'Check node health right after init — notice why it is NotReady without CNI.',
          output: 'control-plane   NotReady   control-plane   1m   (NetworkPluginNotReady: cni plugin not initialized)' },
        { title: 'Install Cilium CNI Network Plugin', cmd: 'cilium install',
          detail: 'Deploy Cilium CNI so pods and nodes can route network packets.',
          output: 'Cilium CNI ' + ERA0_VERSIONS.cilium + ' installed and DaemonSet pods Running.' },
        { title: 'Verify Control Plane Node Ready', cmd: 'kubectl get nodes',
          detail: 'Confirm control-plane flipped from NotReady to Ready!',
          output: 'control-plane   Ready   control-plane   2m   ' + ERA0_VERSIONS.kubernetes + ' (CNI active)' }
      ]
    },
    {
      id: 's0-k8s-worker', num: 4, lessonId: 'kubernetes',
      label: '4. GPU WORKER, VLLM & SERVICE', shortName: 'GPU Worker & vLLM', sub: 'nvidia-smi · vLLM · Service',
      parts: ['GPU VM', 'Worker Join', 'Device Plugin', 'vLLM + PVC', 'Proxy + Svc', 'Pod Logs'],
      x: 504, y: 84, w: 158, h: 124, standX: 583, standY: 238, prereq: 's0-k8s-cp',
      whatIsIt: 'Rent a full GPU VM, verify nvidia-smi, join worker-gpu-1, install NVIDIA Device Plugin, deploy vLLM + Proxy Service, and inspect logs.',
      analogyTitle: 'Everyday Analogy: Heavy Crane + Engine + Front Desk',
      analogyBody: 'Renting a crane (Full VM), checking its hydraulics (nvidia-smi), wiring it to the tower (kubeadm join + Device Plugin), then installing both the AI Engine (vLLM) and Proxy Service.',
      whyItMatters: 'Without the NVIDIA Device Plugin, Kubernetes schedules zero GPUs; without a Service, the proxy cannot discover vLLM.',
      steps: [
        { title: 'Rent Full GPU VM & Run nvidia-smi', cmd: 'set worker-vm.yaml cloud_vm full-vm && nvidia-smi',
          detail: 'Set cloud_vm: full-vm in worker-vm.yaml, then verify host GPU driver with nvidia-smi.',
          output: NVSMI_LINE + ' healthy (CLOUD_VM=full-vm).' },
        { title: 'Join GPU Worker Node to Cluster', cmd: 'kubeadm join 10.0.0.1:6443 --token kestrel --discovery-token-ca-cert-hash sha256:$CA_HASH',
          detail: 'Connect worker-gpu-1 to the Control Plane API server.',
          output: 'Node worker-gpu-1 joined cluster and reports Ready.' },
        { title: 'Install NVIDIA Device Plugin', cmd: 'kubectl apply -f platform/k8s/nvidia-device-plugin.yaml',
          detail: 'Advertise nvidia.com/gpu: 1 resource capacity to the Kubernetes scheduler.',
          output: 'daemonset/nvidia-device-plugin created — worker-gpu-1 now advertises nvidia.com/gpu: 1.' },
        { title: 'Deploy vLLM Model Server & Weights PVC', cmd: 'kubectl apply -f platform/k8s/vllm-server.yaml',
          detail: 'Provision model-weights PVC and launch vLLM GPU inference pod.',
          output: 'pvc/model-weights Bound | pod/vllm-0 1/1 Running (16 GiB weights loaded).' },
        { title: 'Deploy Proxy Pod & Kubernetes Service', cmd: 'kubectl apply -f platform/k8s/deployment.yaml',
          detail: 'Pull ghcr.io/kestrel/proxy:v1 and expose service/llm-proxy (ClusterIP :8000).',
          output: 'deployment/llm-proxy + service/llm-proxy created -> Pod llm-proxy-0 Running!' },
        { title: 'Inspect Live Proxy Logs', cmd: 'kubectl logs deploy/llm-proxy',
          detail: 'Verify uvicorn started cleanly and connected to vllm-service:8001.',
          output: 'INFO: Uvicorn running on 0.0.0.0:8000 | Connected upstream: vllm-service:8001' }
      ]
    },
    {
      id: 's0-gateway', num: 5, lessonId: 'ai-serving',
      label: '5. GATEWAY, CURL & METRICS', shortName: 'Gateway & Live Stream', sub: 'HTTPRoute · curl -N · /metrics',
      parts: ['HTTPRoute', 'curl -N SSE', '/metrics', 'make verify'],
      x: 364, y: 292, w: 256, h: 108, standX: 492, standY: 432, prereq: 's0-k8s-worker',
      whatIsIt: 'Wire Gateway API + HTTPRoute, stream tokens with curl -N, check Prometheus /metrics, and run final end-to-end verification.',
      analogyTitle: 'Everyday Analogy: Opening the Public Highway & Gauges',
      analogyBody: 'Wire the front entrance (Gateway + HTTPRoute), send a real streaming request (curl -N), check dashboard gauges (/metrics), and sign off.',
      whyItMatters: 'Verifying real streaming and metrics before users arrive catches routing and observability gaps early.',
      steps: [
        { title: 'Configure Gateway & Apply HTTPRoute', cmd: 'kubectl apply -f platform/k8s/gateway.yaml',
          detail: 'Set ingress: gateway-api & route_target: llm-proxy in gateway.yaml, then apply it.',
          output: 'Gateway kestrel-gw PROGRAMMED -> HTTPRoute forwarding /v1/* to svc/llm-proxy.' },
        { title: 'Stream Live AI Chat via curl -N', cmd: 'curl -N http://kestrel-gw/v1/chat/completions -d \'{"prompt":"Hello"}\'',
          detail: 'Send a live SSE streaming request through Gateway -> Proxy -> vLLM GPU.',
          output: 'data: {"token":"Hello!"} ... first token in 240 ms, stream [DONE].' },
        { title: 'Scrape Live Gateway /metrics', cmd: 'curl http://kestrel-gw/metrics',
          detail: 'Verify Prometheus telemetry endpoints report TTFT and inflight metrics.',
          output: 'kestrel_ttft_ms 240 | kestrel_inflight_requests 1 | up 1' },
        { title: 'Run End-to-End Base Sign-Off', cmd: 'make verify',
          detail: 'Verify Git remote, Registry, CNI, GPU node, vLLM, Proxy Service, and Gateway together.',
          output: 'All 5 Foundations (26 real-world steps) verified! Persistent Stack ready for Era 1.' }
      ]
    }
  ];

  // ---- Era 0 story layer: lead teammate, in-character intro and step reactions per Foundation ----
  var STAGE0_STORY_DATA = {
    's0-git': {
      leadNpc: 'maya',
      storyIntro: 'Alright {player}, let us set up our real engineering workflow from scratch: create a remote repo, init local Git + folders, write our Makefile, stage and commit, and push to origin.',
      reactions: [
        'Maya: Remote kestrel-ai repository exists on origin! Now initialize your local workspace.',
        'Maya: .git and our 5 clean folders are created on disk.',
        'Maya: Makefile updated in your working tree. Notice it is unstaged until you run git add!',
        'Maya: Staged and committed cleanly to main.',
        'Maya: Pushed to origin/main! Nothing we build can vanish now.'
      ]
    },
    's0-docker': {
      leadNpc: 'lukas',
      storyIntro: 'Hi {player}. Lukas, security. To ship containers to cloud GPUs, we start Docker Engine, write a real Dockerfile, build and run locally, test /health, and push to ghcr.io.',
      reactions: [
        'Lukas: Docker Engine daemon is running. Now inspect and author apps/proxy/Dockerfile.',
        'Lukas: Real Dockerfile saved with FROM python:3.12-slim and uvicorn CMD.',
        'Lukas: Image kestrel/proxy:v1 built! Now run a container locally to test it.',
        'Lukas: Container proxy-local is up on port 8000. Hit /health with curl.',
        'Lukas: 200 OK from localhost:8000/health! Now push it to our Container Registry.',
        'Lukas: Pushed ghcr.io/kestrel/proxy:v1! Remote Kubernetes nodes can pull it now.'
      ]
    },
    's0-k8s-cp': {
      leadNpc: 'maya',
      storyIntro: 'Now we build the Kubernetes Control Plane, {player}. Watch what happens in real life: kubeadm init, ~/.kube/config auth, NotReady before CNI, then Cilium flips it Ready.',
      reactions: [
        'Maya: Control plane booted! Next, copy admin.conf into ~/.kube/config so kubectl can talk to it.',
        'Maya: kubeconfig is active. Run kubectl get nodes to inspect the cluster.',
        'Maya: See that NotReady? Every real cluster starts NotReady until you install a CNI network plugin.',
        'Maya: Cilium CNI installed! Check kubectl get nodes again.',
        'Maya: control-plane is Ready! Ready for our GPU worker.'
      ]
    },
    's0-k8s-worker': {
      leadNpc: 'devon',
      storyIntro: 'Devon here, {player}. We need a Full GPU VM with nvidia-smi, kubeadm join, NVIDIA Device Plugin, our vLLM model server + PVC, Proxy + Service, and live pod logs.',
      reactions: [
        'Devon: Full VM + NVIDIA H100 driver verified via nvidia-smi!',
        'Devon: worker-gpu-1 joined Maya\'s tower. Next, install the NVIDIA Device Plugin.',
        'Devon: NVIDIA Device Plugin active — scheduler now sees nvidia.com/gpu: 1.',
        'Devon: vLLM model server and weights PVC are Running on H100!',
        'Devon: Proxy deployment pulled from ghcr.io and wired to service/llm-proxy!',
        'Devon: Logs confirm uvicorn is talking cleanly to vllm-service:8001.'
      ]
    },
    's0-gateway': {
      leadNpc: 'elena',
      storyIntro: 'Elena and Priya here! Let us apply Gateway API + HTTPRoute, stream a live response with curl -N, verify /metrics, and run make verify.',
      reactions: [
        'Elena: Gateway kestrel-gw is PROGRAMMED and routing to svc/llm-proxy!',
        'Elena: Live curl -N SSE stream delivered first token in 240 ms!',
        'Priya: /metrics endpoint is scraping TTFT and inflight requests.',
        'Priya: All 26 real-world steps verified! Ready for Era 1 production traffic!'
      ]
    }
  };

  var STAGE0_INTERACTIVE = {
    's0-git': [
      {
        type: 'terminal',
        pattern: 'gh repo create kestrel-ai  (or click Create New Repo)',
        placeholder: 'gh repo create kestrel-ai',
        anatomy: [
          { token: 'gh repo create', role: 'provision remote origin' },
          { token: 'kestrel-ai', role: 'repository name' }
        ],
        prompt: 'Create the remote repository first using the Git Host App button above or CLI.',
        hint: 'Click "Create New Repo (kestrel-ai)" in the Git Host App above, or run: gh repo create kestrel-ai',
        matchIncludes: ['gh repo create', 'git remote add']
      },
      {
        type: 'terminal',
        pattern: 'mkdir kestrel-ai && git init',
        placeholder: 'git init',
        anatomy: [
          { token: 'git init', role: 'initialize .git directory' },
          { token: 'mkdir', role: 'create workspace folders' }
        ],
        prompt: 'Initialize your local Git repository and workspace directories.',
        hint: 'Run: git init (or mkdir kestrel-ai && git init)',
        matchIncludes: ['git init']
      },
      {
        type: 'file',
        fileName: 'Makefile',
        pattern: 'set Makefile REBUILD_CMD make-down-up',
        anatomy: [
          { token: 'cat Makefile', role: 'inspect file' },
          { token: 'set Makefile', role: 'target file' },
          { token: 'REBUILD_CMD make-down-up', role: 'rebuild recipe' }
        ],
        checks: [
          { label: 'REBUILD_CMD=make-down-up', test: function (kv) { return kv.REBUILD_CMD === 'make-down-up'; } }
        ],
        hint: 'Run: set Makefile REBUILD_CMD make-down-up',
        starterText: [
          '# Kestrel AI Platform Makefile',
          'REPO_FOLDERS=5-folders-notes',
          'REBUILD_CMD=manual'
        ].join('\n'),
        validate: function (kv) {
          if (kv.REBUILD_CMD !== 'make-down-up') {
            return { ok: false, msg: 'REBUILD_CMD=' + (kv.REBUILD_CMD || 'manual') + ' still requires manual steps. Set REBUILD_CMD=make-down-up.' };
          }
          return { ok: true };
        }
      },
      {
        type: 'terminal',
        pattern: 'git add .  then  git commit -m "init base"',
        placeholder: 'git add .  then  git commit -m "init base"',
        anatomy: [
          { token: 'git add .', role: 'stage modified files' },
          { token: 'git commit -m "..."', role: 'save staged snapshot' }
        ],
        prompt: 'Stage your modified Makefile with git add ., then create your first commit.',
        hint: 'First run: git add .  — then run: git commit -m "init base"',
        matchPrefixes: ['git commit']
      },
      {
        type: 'terminal',
        pattern: 'git push -u origin main',
        placeholder: 'git push -u origin main',
        anatomy: [
          { token: 'git push', role: 'upload commits' },
          { token: '-u origin main', role: 'track remote branch' }
        ],
        prompt: 'Push your committed snapshot to origin/main.',
        hint: 'Run: git push -u origin main (or git push)',
        matchPrefixes: ['git push']
      }
    ],
    's0-docker': [
      {
        type: 'terminal',
        pattern: 'dockerd  (or click Start Docker Engine)',
        placeholder: 'dockerd',
        anatomy: [
          { token: 'dockerd', role: 'start Docker daemon' },
          { token: 'Docker App', role: 'click Start Engine' }
        ],
        prompt: 'Start the Docker Engine daemon before building or running containers.',
        hint: 'Click "Start Docker Engine" in the Docker App above, or run: dockerd (or open -a Docker)',
        matchIncludes: ['dockerd', 'open -a docker', 'systemctl start docker', 'docker start']
      },
      {
        type: 'file',
        fileName: 'apps/proxy/Dockerfile',
        pattern: 'set Dockerfile FROM python:3.12-slim  &  CMD ...',
        anatomy: [
          { token: 'cat Dockerfile', role: 'inspect Dockerfile' },
          { token: 'FROM', role: 'python:3.12-slim' },
          { token: 'CMD', role: '["uvicorn","main:app","--port","8000"]' }
        ],
        checks: [
          { label: 'FROM python:3.12', test: function (kv) { return String(kv.FROM || kv.BASE_IMAGE || '').indexOf('python:3.12') !== -1; } },
          { label: 'CMD uvicorn', test: function (kv) { return String(kv.CMD || kv.APP_CMD || '').toLowerCase().indexOf('uvicorn') !== -1; } }
        ],
        hint: 'Run: set Dockerfile FROM python:3.12-slim   then: set Dockerfile CMD ["uvicorn","main:app","--port","8000"]',
        starterText: [
          '# apps/proxy/Dockerfile',
          'FROM none',
          'WORKDIR /app',
          'COPY requirements.txt .',
          'RUN pip install -r requirements.txt',
          'COPY . .',
          'EXPOSE 8000',
          'CMD none'
        ].join('\n'),
        validate: function (kv) {
          var fromVal = String(kv.FROM || kv.BASE_IMAGE || '');
          if (fromVal.indexOf('python:3.12') === -1) {
            return { ok: false, msg: 'FROM=' + (fromVal || 'none') + ' lacks Python 3.12. Set FROM python:3.12-slim.' };
          }
          var cmdVal = String(kv.CMD || kv.APP_CMD || '').toLowerCase();
          if (cmdVal.indexOf('uvicorn') === -1 && cmdVal.indexOf('python') === -1) {
            return { ok: false, msg: 'CMD=' + (kv.CMD || 'none') + ' will not launch the proxy. Set CMD ["uvicorn","main:app","--port","8000"].' };
          }
          return { ok: true };
        }
      },
      {
        type: 'terminal',
        pattern: 'docker build -t kestrel/proxy:v1 .',
        placeholder: 'docker build -t kestrel/proxy:v1 .',
        anatomy: [
          { token: 'docker build', role: 'build layers from Dockerfile' },
          { token: '-t kestrel/proxy:v1', role: 'image tag' }
        ],
        prompt: 'Build the container image from apps/proxy/Dockerfile.',
        hint: 'Run: docker build -t kestrel/proxy:v1 .',
        streamLines: [
          '[1/5] FROM docker.io/library/python:3.12-slim',
          '[2/5] WORKDIR /app',
          '[3/5] COPY requirements.txt .',
          '[4/5] RUN pip install --no-cache-dir -r requirements.txt',
          '[5/5] EXPOSE 8000 && CMD ["uvicorn","main:app","--port","8000"]',
          'Successfully built and tagged kestrel/proxy:v1'
        ],
        matchIncludes: ['docker build']
      },
      {
        type: 'terminal',
        pattern: 'docker run -d -p 8000:8000 kestrel/proxy:v1',
        placeholder: 'docker run -d -p 8000:8000 kestrel/proxy:v1',
        anatomy: [
          { token: 'docker run -d', role: 'start container detached' },
          { token: '-p 8000:8000', role: 'publish port 8000' }
        ],
        prompt: 'Start the container locally on port 8000.',
        hint: 'Run: docker run -d -p 8000:8000 kestrel/proxy:v1',
        matchIncludes: ['docker run']
      },
      {
        type: 'terminal',
        pattern: 'curl http://localhost:8000/health',
        placeholder: 'curl http://localhost:8000/health',
        anatomy: [
          { token: 'curl', role: 'HTTP health probe' },
          { token: 'localhost:8000/health', role: 'container endpoint' }
        ],
        prompt: 'Test the running local container endpoint before pushing it.',
        hint: 'Run: curl http://localhost:8000/health',
        matchIncludes: ['curl']
      },
      {
        type: 'terminal',
        pattern: 'docker push ghcr.io/kestrel/proxy:v1',
        placeholder: 'docker push ghcr.io/kestrel/proxy:v1',
        anatomy: [
          { token: 'docker push', role: 'upload to registry' },
          { token: 'ghcr.io/kestrel/proxy:v1', role: 'registry image' }
        ],
        prompt: 'Push your verified image to the Container Registry so Kubernetes nodes can pull it.',
        hint: 'Run: docker push ghcr.io/kestrel/proxy:v1',
        streamLines: [
          'The push refers to repository [ghcr.io/kestrel/proxy]',
          'Layer 1/3: Pushed [=====>] 100%',
          'Layer 2/3: Pushed [=====>] 100%',
          'Layer 3/3: Pushed [=====>] 100%',
          'v1: digest: sha256:9f2a88c1e4... pushed to ghcr.io'
        ],
        matchIncludes: ['docker push']
      }
    ],
    's0-k8s-cp': [
      {
        type: 'terminal',
        pattern: 'kubeadm init',
        placeholder: 'kubeadm init',
        anatomy: [
          { token: 'kubeadm init', role: 'bootstrap etcd, apiserver, scheduler' }
        ],
        prompt: 'Bootstrap the Kubernetes Control Plane with kubeadm init.',
        hint: 'Run: kubeadm init (or kubeadm init phase etcd local)',
        streamLines: [
          '[preflight] Running pre-flight checks...',
          '[certs] Generating apiserver, etcd, and CA certificates...',
          '[etcd] Creating static Pod manifest for local etcd...',
          '[control-plane] Starting kube-apiserver (:6443), scheduler, controller-manager...',
          'Your Kubernetes control-plane has initialized successfully!'
        ],
        matchIncludes: ['kubeadm init', 'etcd']
      },
      {
        type: 'terminal',
        pattern: 'cp /etc/kubernetes/admin.conf ~/.kube/config',
        placeholder: 'mkdir -p ~/.kube && cp /etc/kubernetes/admin.conf ~/.kube/config',
        anatomy: [
          { token: 'cp admin.conf', role: 'install cluster credentials' },
          { token: '~/.kube/config', role: 'kubectl default kubeconfig' }
        ],
        prompt: 'Configure ~/.kube/config so kubectl can authenticate to kube-apiserver (:6443).',
        hint: 'Run: cp /etc/kubernetes/admin.conf ~/.kube/config (or export KUBECONFIG=/etc/kubernetes/admin.conf)',
        matchIncludes: ['kube/config', 'admin.conf', 'kubeconfig']
      },
      {
        type: 'terminal',
        pattern: 'kubectl get nodes',
        placeholder: 'kubectl get nodes',
        anatomy: [
          { token: 'kubectl get nodes', role: 'inspect node readiness (NotReady)' }
        ],
        prompt: 'Check node status right after bootstrap to see why it reports NotReady.',
        hint: 'Run: kubectl get nodes',
        matchIncludes: ['kubectl get nodes']
      },
      {
        type: 'terminal',
        pattern: 'cilium install',
        placeholder: 'cilium install',
        anatomy: [
          { token: 'cilium install', role: 'install CNI pod networking' }
        ],
        prompt: 'Install the Cilium CNI network plugin so nodes can route pod traffic.',
        hint: 'Run: cilium install (or kubectl apply -f cilium.yaml)',
        streamLines: [
          'Installing Cilium CNI ' + ERA0_VERSIONS.cilium + ' into kube-system...',
          'daemonset/cilium scheduled on control-plane',
          'Waiting for Cilium agent pods to become Ready...',
          'Cilium CNI active: pod CIDR 10.244.0.0/16 ready!'
        ],
        matchIncludes: ['cilium install', 'cilium.yaml', 'cni']
      },
      {
        type: 'terminal',
        pattern: 'kubectl get nodes',
        placeholder: 'kubectl get nodes',
        anatomy: [
          { token: 'kubectl get nodes', role: 'confirm Ready after CNI' }
        ],
        prompt: 'Re-run kubectl get nodes to verify control-plane flipped to Ready.',
        hint: 'Run: kubectl get nodes',
        matchIncludes: ['kubectl get nodes']
      }
    ],
    's0-k8s-worker': [
      {
        type: 'file',
        fileName: 'platform/k8s/worker-vm.yaml',
        pattern: 'set worker-vm.yaml cloud_vm full-vm  then  nvidia-smi',
        anatomy: [
          { token: 'cloud_vm: full-vm', role: 'dedicated kernel for NVIDIA' },
          { token: 'nvidia-smi', role: 'verify GPU driver' }
        ],
        checks: [
          { label: 'cloud_vm: full-vm', test: function (kv) { return kv.cloud_vm === 'full-vm'; } }
        ],
        hint: 'First run: set worker-vm.yaml cloud_vm full-vm   then run: nvidia-smi',
        starterText: [
          '# platform/k8s/worker-vm.yaml',
          'cloud_vm: container-only',
          'gpu_driver_enabled: false'
        ].join('\n'),
        validate: function (kv) {
          if (kv.cloud_vm !== 'full-vm') return { ok: false, msg: 'container-only locks the host kernel and blocks NVIDIA drivers. Set cloud_vm: full-vm.' };
          return { ok: true };
        }
      },
      {
        type: 'terminal',
        pattern: 'kubeadm join 10.0.0.1:6443 --token kestrel --discovery-token-ca-cert-hash sha256:$CA_HASH',
        placeholder: 'kubeadm join 10.0.0.1:6443 --token kestrel --discovery-token-ca-cert-hash sha256:$CA_HASH',
        anatomy: [
          { token: 'kubeadm join', role: 'attach GPU worker node' },
          { token: '10.0.0.1:6443', role: 'control-plane endpoint' },
          { token: '--discovery-token-ca-cert-hash', role: 'pins the control-plane CA so the node cannot join an impostor API server' }
        ],
        prompt: 'Join worker-gpu-1 to the Control Plane.',
        hint: 'Run: kubeadm join 10.0.0.1:6443 --token kestrel --discovery-token-ca-cert-hash sha256:$CA_HASH',
        streamLines: [
          '[preflight] Reading join configuration from 10.0.0.1:6443...',
          '[kubelet-start] Starting kubelet & containerd on worker-gpu-1...',
          'This node has joined the cluster: worker-gpu-1 Ready!'
        ],
        matchIncludes: ['kubeadm join']
      },
      {
        type: 'terminal',
        pattern: 'kubectl apply -f platform/k8s/nvidia-device-plugin.yaml',
        placeholder: 'kubectl apply -f platform/k8s/nvidia-device-plugin.yaml',
        anatomy: [
          { token: 'kubectl apply -f', role: 'deploy GPU DaemonSet' },
          { token: 'nvidia-device-plugin.yaml', role: 'expose nvidia.com/gpu' }
        ],
        prompt: 'Install the NVIDIA Device Plugin so Kubernetes can schedule GPU pods.',
        hint: 'Run: kubectl apply -f platform/k8s/nvidia-device-plugin.yaml',
        matchIncludes: ['nvidia-device-plugin']
      },
      {
        type: 'terminal',
        pattern: 'kubectl apply -f platform/k8s/vllm-server.yaml',
        placeholder: 'kubectl apply -f platform/k8s/vllm-server.yaml',
        anatomy: [
          { token: 'kubectl apply -f', role: 'create PVC & GPU model pod' },
          { token: 'vllm-server.yaml', role: 'vLLM inference server' }
        ],
        prompt: 'Deploy the vLLM Model Server and model-weights PersistentVolumeClaim.',
        hint: 'Run: kubectl apply -f platform/k8s/vllm-server.yaml',
        streamLines: [
          'persistentvolumeclaim/model-weights created (Bound 80Gi)',
          'pod/vllm-0 Pending -> scheduled onto worker-gpu-1 (nvidia.com/gpu: 1)',
          'pod/vllm-0 ContainerCreating -> loading weights into H100 VRAM...',
          'pod/vllm-0 1/1 Running (service/vllm-service :8001 ready)'
        ],
        matchIncludes: ['vllm-server', 'vllm']
      },
      {
        type: 'terminal',
        pattern: 'kubectl apply -f platform/k8s/deployment.yaml',
        placeholder: 'kubectl apply -f platform/k8s/deployment.yaml',
        anatomy: [
          { token: 'kubectl apply -f', role: 'deploy Proxy & K8s Service' },
          { token: 'deployment.yaml', role: 'pulls ghcr.io/kestrel/proxy:v1' }
        ],
        prompt: 'Deploy your FastAPI Proxy Deployment and Kubernetes Service.',
        hint: 'Run: kubectl apply -f platform/k8s/deployment.yaml',
        streamLines: [
          'Pulling image "ghcr.io/kestrel/proxy:v1"...',
          'deployment.apps/llm-proxy created',
          'service/llm-proxy (ClusterIP :8000) created',
          'pod/llm-proxy-0 1/1 Running!'
        ],
        matchIncludes: ['deployment.yaml']
      },
      {
        type: 'terminal',
        pattern: 'kubectl logs deploy/llm-proxy',
        placeholder: 'kubectl logs deploy/llm-proxy',
        anatomy: [
          { token: 'kubectl logs', role: 'inspect stdout logs' },
          { token: 'deploy/llm-proxy', role: 'running proxy pod' }
        ],
        prompt: 'Inspect pod logs to confirm the proxy connected to vLLM.',
        hint: 'Run: kubectl logs deploy/llm-proxy',
        matchIncludes: ['kubectl logs']
      }
    ],
    's0-gateway': [
      {
        type: 'file',
        fileName: 'platform/k8s/gateway.yaml',
        pattern: 'set gateway.yaml ingress gateway-api  &  route_target llm-proxy  then  kubectl apply -f gateway.yaml',
        anatomy: [
          { token: 'set gateway.yaml', role: 'configure HTTPRoute' },
          { token: 'kubectl apply -f gateway.yaml', role: 'program gateway' }
        ],
        checks: [
          { label: 'ingress: gateway-api', test: function (kv) { return kv.ingress === 'gateway-api'; } },
          { label: 'route_target: llm-proxy', test: function (kv) { return String(kv.route_target || '').indexOf('proxy') !== -1; } }
        ],
        hint: 'Run: set gateway.yaml ingress gateway-api, set gateway.yaml route_target llm-proxy, then kubectl apply -f platform/k8s/gateway.yaml',
        starterText: [
          '# platform/k8s/gateway.yaml',
          'ingress: none',
          'route_target: none'
        ].join('\n'),
        validate: function (kv) {
          if (kv.ingress !== 'gateway-api') return { ok: false, msg: 'ingress=' + (kv.ingress || 'none') + ' leaves the front door unwired. Set ingress: gateway-api.' };
          if (String(kv.route_target || '').indexOf('proxy') === -1) return { ok: false, msg: 'route_target=' + (kv.route_target || 'none') + ' does not reach svc/llm-proxy. Set route_target: llm-proxy.' };
          return { ok: true };
        }
      },
      {
        type: 'prompt',
        pattern: 'curl -N http://kestrel-gw/v1/chat/completions -d \'{"prompt":"Hello"}\'',
        placeholder: 'curl -N http://kestrel-gw/v1/chat/completions',
        anatomy: [
          { token: 'curl -N', role: 'stream SSE tokens unbuffered' },
          { token: 'kestrel-gw/v1/chat/completions', role: 'Gateway route' }
        ],
        hint: 'Run: curl -N http://kestrel-gw/v1/chat/completions -d \'{"prompt":"Hello"}\' (or chat Hello!)',
        btnLabel: 'Send Live Prompt'
      },
      {
        type: 'terminal',
        pattern: 'curl http://kestrel-gw/metrics',
        placeholder: 'curl http://kestrel-gw/metrics',
        anatomy: [
          { token: 'curl', role: 'scrape telemetry' },
          { token: '/metrics', role: 'Prometheus metrics endpoint' }
        ],
        prompt: 'Verify live Prometheus metrics are exposed by your Gateway & Proxy.',
        hint: 'Run: curl http://kestrel-gw/metrics',
        matchIncludes: ['/metrics', 'metrics']
      },
      {
        type: 'terminal',
        pattern: 'make verify',
        placeholder: 'make verify',
        anatomy: [
          { token: 'make verify', role: 'end-to-end platform check' }
        ],
        prompt: 'Run final verification across all 5 Foundations before entering Era 1.',
        hint: 'Run: make verify',
        streamLines: [
          '[1/5] Git origin/main synced...',
          '[2/5] Container Registry ghcr.io/kestrel/proxy:v1 verified...',
          '[3/5] K8s Control Plane + Cilium CNI Ready...',
          '[4/5] worker-gpu-1 + NVIDIA Device Plugin + vLLM + svc/llm-proxy Running...',
          '[5/5] Gateway HTTPRoute + SSE + /metrics healthy -> Era 0 COMPLETE!'
        ],
        matchIncludes: ['make verify', 'make launch', 'make test']
      }
    ]
  };

  var STAGE0_MISSIONS = {
    's0-git': { id: 'm-s0-git', scope: 'stage0', padId: 's0-git', targetStation: 's0-git', givenBy: 'maya', title: 'Set up Git & Makefile', summary: 'Start our team notebook and one-command rebuild recipe at Foundation 1.' },
    's0-docker': { id: 'm-s0-docker', scope: 'stage0', padId: 's0-docker', targetStation: 's0-docker', givenBy: 'lukas', title: 'Pack the Docker Box', summary: 'Give our AI app Python 3.12, a start command, and build kestrel/proxy:v1 at Foundation 2.' },
    's0-k8s-cp': { id: 'm-s0-k8s-cp', scope: 'stage0', padId: 's0-k8s-cp', targetStation: 's0-k8s-cp', givenBy: 'maya', title: 'Boot K8s Control Plane', summary: 'Initialize etcd, kube-apiserver (6443), and scheduler at Foundation 3.' },
    's0-k8s-worker': { id: 'm-s0-k8s-worker', scope: 'stage0', padId: 's0-k8s-worker', targetStation: 's0-k8s-worker', givenBy: 'devon', title: 'Attach GPU Worker & Pod', summary: 'Rent a full GPU VM, join worker-gpu-1, and launch llm-proxy at Foundation 4.' },
    's0-gateway': { id: 'm-s0-gateway', scope: 'stage0', padId: 's0-gateway', targetStation: 's0-gateway', givenBy: 'elena', title: 'Wire Gateway & Live Chat', summary: 'Connect Gateway API, send a live AI prompt, and verify your base at Foundation 5.' }
  };

  STAGE0_COMPONENTS.forEach(function (c) {
    var d = STAGE0_STORY_DATA[c.id];
    c.leadNpc = d.leadNpc;
    c.storyIntro = d.storyIntro;
    var specs = STAGE0_INTERACTIVE[c.id] || [];
    c.steps.forEach(function (s, i) {
      s.reaction = d.reactions[i];
      s.interactive = specs[i] || { type: 'confirm', btnLabel: 'Initialize Step ' + (i + 1) };
    });
  });

  var STAGE0_NPC_SPOTS = {
    maya: { x: 292, y: 470, unlockPad: null },
    lukas: { x: 304, y: 360, unlockPad: 's0-git' },
    devon: { x: 688, y: 152, unlockPad: 's0-k8s-cp' },
    elena: { x: 568, y: 468, unlockPad: 's0-k8s-worker' },
    priya: { x: 782, y: 456, unlockPad: 's0-k8s-worker' }
  };

  var STAGE0_STORY_BEATS = {
    'arrival': {
      id: 'arrival', title: 'Era 0 · Our New Base', nextPadId: 's0-git',
      ctaLabel: 'Chalk Foundation 1', ctaAction: 'walk',
      lines: [
        { npc: 'maya', mood: 'calm', text: 'Okay, {player}. Look around. Bare concrete, echoing walls, zero servers. From now on, this is our base.' },
        { npc: 'maya', mood: 'pleased', text: 'Most engineers walk into a giant black box nobody understands. Not us. We wire 5 clean Foundations from bare ground: Git, Docker, Kubernetes Control Plane, GPU Worker, and our front Gateway.' },
        { npc: 'maya', mood: 'calm', text: 'No coding knowledge needed. Finish my brief and I will chalk Foundation 1 onto the floor for you.' }
      ]
    },
    'after-s0-git': {
      id: 'after-s0-git', title: 'Foundation 1/5 · Desk & Git Online', nextPadId: 's0-docker',
      ctaLabel: 'Walk to Foundation 2 (Docker)', ctaAction: 'walk',
      lines: [
        { npc: 'maya', mood: 'pleased', text: 'Look at that, {player}. We have a desk, a Git notebook, and a rebuild recipe. Our base has its first living corner.' },
        { npc: 'lukas', mood: 'calm', text: 'Lukas, security. I just walked in. Trying to run Python directly on a bare server fails cleanly. Let us pack our app inside a Docker container at Foundation 2.' }
      ]
    },
    'after-s0-docker': {
      id: 'after-s0-docker', title: 'Foundation 2/5 · Container Running', nextPadId: 's0-k8s-cp',
      ctaLabel: 'Walk to Foundation 3 (K8s Brain)', ctaAction: 'walk',
      lines: [
        { npc: 'lukas', mood: 'pleased', text: 'kestrel/proxy:v1 is packed and runs cleanly. Now it will work the same on any server.' },
        { npc: 'maya', mood: 'calm', text: 'One box is easy. To schedule and restart containers automatically, we need the Kubernetes control tower at Foundation 3.' }
      ]
    },
    'after-s0-k8s-cp': {
      id: 'after-s0-k8s-cp', title: 'Foundation 3/5 · Control Tower Awake', nextPadId: 's0-k8s-worker',
      ctaLabel: 'Meet Devon at Foundation 4', ctaAction: 'walk',
      lines: [
        { npc: 'maya', mood: 'pleased', text: 'The control tower is awake. It remembers the plan, listens on port 6443, and runs the scheduler.' },
        { npc: 'devon', mood: 'calm', text: 'Devon, ML. A tower needs a machine with real GPU silicon to lift containers. Meet me at Foundation 4 and let us join our GPU worker.' }
      ]
    },
    'after-s0-k8s-worker': {
      id: 'after-s0-k8s-worker', title: 'Foundation 4/5 · First AI Pod Running', nextPadId: 's0-gateway',
      ctaLabel: 'Meet Elena & Priya at Foundation 5', ctaAction: 'walk',
      lines: [
        { npc: 'devon', mood: 'pleased', text: 'Our AI pod is Running on real GPU silicon, inside your Docker box, scheduled by your tower.' },
        { npc: 'elena', mood: 'pleased', text: 'Elena, product — and Priya just arrived! Nobody can chat with the pod without a front Gateway. Let us wire Foundation 5 and run a live test.' }
      ]
    },
    'after-s0-gateway': {
      id: 'after-s0-gateway', title: 'Era 0 Complete · Base Online', nextPadId: null,
      ctaLabel: 'Open Kestrel AI: Enter Era 1 (+120 XP)', ctaAction: 'finish',
      lines: [
        { npc: 'maya', mood: 'pleased', text: 'Look around, {player}. An hour ago this was bare concrete. Now every Foundation here is one you wired and tested yourself.' },
        { npc: 'priya', mood: 'pleased', text: 'The whole team is here and your minimal base carries straight into our live repository. Now let us see what happens when 500 beta users hit it in Era 1!' }
      ]
    }
  };

  function getStage0ActiveNpcIds(world) {
    var ab = (world && world.academyBuild) || {};
    return Object.keys(STAGE0_NPC_SPOTS).filter(function (id) {
      var up = STAGE0_NPC_SPOTS[id].unlockPad;
      return !up || !!(ab[up] && ab[up].built);
    });
  }

  function getStage0Beat(beatId) {
    return STAGE0_STORY_BEATS[beatId] || null;
  }

  function formatStage0Line(text, playerName) {
    return String(text || '').replace(/\{player\}/g, playerName || 'Alex');
  }

  function getUnlockedStage0Ids(world) {
    if (world && world.freeExplore) return STAGE0_COMPONENTS.map(function (c) { return c.id; });
    var unlocked = {};
    var ab = (world && world.academyBuild) || {};
    Object.keys(ab).forEach(function (k) {
      if (ab[k] && (ab[k].built || (ab[k].steps && ab[k].steps.some(Boolean)))) unlocked[k] = true;
    });
    ((world && world.missions) || []).forEach(function (m) {
      if (m.scope === 'stage0' && m.padId) unlocked[m.padId] = true;
    });
    return STAGE0_COMPONENTS.filter(function (c) { return !!unlocked[c.id]; }).map(function (c) { return c.id; });
  }

  function patchRealStackKey(world, file, key, val) {
    if (!world || !world.files || typeof world.files[file] !== 'string') return;
    if (AIPE.WorldSim && AIPE.WorldSim.patchFileKey) {
      AIPE.WorldSim.patchFileKey(world, file, key, val);
    } else if (AIPE.WorldSim && AIPE.WorldSim.setKeyInFile) {
      world.files[file] = AIPE.WorldSim.setKeyInFile(world.files[file], key, val);
    }
  }

  function applyEra0FoundationToStack(world, compId, stepIdx) {
    if (!world || !world.files) return;
    if (compId === 's0-git') {
      if (stepIdx === 1) patchRealStackKey(world, 'Makefile', 'REPO_FOLDERS', '5-folders-notes');
      if (stepIdx === 2) patchRealStackKey(world, 'Makefile', 'REBUILD_CMD', 'make-down-up');
    } else if (compId === 's0-k8s-worker') {
      if (stepIdx === 0) patchRealStackKey(world, 'Makefile', 'CLOUD_VM', 'full-vm');
    } else if (compId === 's0-gateway') {
      if (stepIdx === 0) patchRealStackKey(world, 'platform/k8s/deployment.yaml', 'ingress', 'gateway-api');
    }
  }

  function getEra0CanonicalFiles() {
    var eras = AIPE.WORLD_ERAS;
    if (!eras && typeof require === 'function') {
      try { eras = require('../data/world-eras.js').WORLD_ERAS; } catch (e) { eras = null; }
    }
    var cs = eras && eras[0] && eras[0].canonicalStack;
    return (cs && cs.files) || {};
  }

  // ADR-0005 minimal base = Era 0's Canonical Stack delta (single definition in data/world-eras.js).
  function applyMinimalEra0Base(world) {
    if (!world || !world.files) return;
    var files = getEra0CanonicalFiles();
    Object.keys(files).forEach(function (path) {
      Object.keys(files[path] || {}).forEach(function (key) {
        patchRealStackKey(world, path, key, files[path][key]);
      });
    });
  }

  function runStage0LiveTest(world, compId) {
    var ab = (world && world.academyBuild) || {};
    var comp = getStage0Component(compId);
    var len = comp ? comp.steps.length : 5;
    var e = ab[compId] || { steps: [], built: false };
    var st = e.steps || [];
    if (compId === 's0-git') {
      if (!st[0]) return { ok: false, state: 'fail', cmd: 'git remote -v', output: 'No remote repository created yet. Click Create New Repo or run gh repo create kestrel-ai.', reaction: 'Maya: Create the remote repository first.' };
      if (!st[1]) return { ok: false, state: 'fail', cmd: 'git status', output: 'fatal: not a git repository (or any of the parent directories): .git', reaction: 'Maya: Empty concrete folder! Run git init next.' };
      if (!st[2]) return { ok: false, state: 'pending', cmd: 'make rebuild', output: 'Makefile: REBUILD_CMD=manual — no automated rebuild recipe yet.', reaction: 'Maya: Set REBUILD_CMD=make-down-up in Makefile.' };
      if (!st[3]) return { ok: false, state: 'pending', cmd: 'git log -1', output: 'fatal: your current branch main does not have any commits yet (stage with git add . then commit).', reaction: 'Maya: Stage with git add . and commit.' };
      if (!st[4]) return { ok: false, state: 'pending', cmd: 'git push --dry-run', output: 'Local commit exists on main, not pushed to origin/main yet.', reaction: 'Maya: Push to origin/main!' };
      return { ok: true, state: 'ok', cmd: 'git status && git remote -v', output: 'On branch main · synced with origin/main · REBUILD_CMD=make-down-up ready.', reaction: 'Maya: Foundation 1 is live and synced to origin!' };
    }
    if (compId === 's0-docker') {
      if (!st[0]) return { ok: false, state: 'fail', cmd: 'docker ps', output: 'Cannot connect to the Docker daemon. Start Docker Engine first!', reaction: 'Lukas: Start Docker Engine in the Docker App or run dockerd.' };
      if (!st[2]) return { ok: false, state: 'pending', cmd: 'docker images', output: 'REPOSITORY   TAG   IMAGE ID — no kestrel/proxy image built yet.', reaction: 'Lukas: Author Dockerfile and run docker build.' };
      if (!st[4]) return { ok: false, state: 'pending', cmd: 'curl localhost:8000/health', output: 'curl: (7) Failed to connect to localhost port 8000 — run container & test /health.', reaction: 'Lukas: Start container with docker run and test /health.' };
      if (!st[5]) return { ok: false, state: 'pending', cmd: 'docker push --check', output: 'Image kestrel/proxy:v1 is local only — push to ghcr.io/kestrel/proxy:v1.', reaction: 'Lukas: Push to Container Registry so K8s nodes can pull it!' };
      return { ok: true, state: 'ok', cmd: 'curl localhost:8000/health', output: '200 OK · Docker Engine running · ghcr.io/kestrel/proxy:v1 pushed.', reaction: 'Lukas: Container verified locally and pushed to ghcr.io!' };
    }
    if (compId === 's0-k8s-cp') {
      if (!st[0]) return { ok: false, state: 'fail', cmd: 'kubectl get nodes', output: 'The connection to the server localhost:6443 was refused - run kubeadm init first.', reaction: 'Maya: Bootstrap the Control Plane with kubeadm init.' };
      if (!st[1]) return { ok: false, state: 'fail', cmd: 'kubectl get nodes', output: 'The connection to localhost:8080 was refused — configure ~/.kube/config first!', reaction: 'Maya: Copy admin.conf into ~/.kube/config.' };
      if (!st[3]) return { ok: false, state: 'pending', cmd: 'kubectl get nodes', output: 'control-plane   NotReady   (NetworkPluginNotReady: cni plugin not initialized)', reaction: 'Maya: Install Cilium CNI so control-plane flips Ready.' };
      if (!st[4]) return { ok: false, state: 'pending', cmd: 'kubectl get nodes', output: 'Cilium installed — run kubectl get nodes to confirm Ready status.', reaction: 'Maya: Verify control-plane is Ready!' };
      return { ok: true, state: 'ok', cmd: 'kubectl get nodes', output: 'control-plane   Ready   control-plane   ' + ERA0_VERSIONS.kubernetes + ' (etcd, apiserver :6443, Cilium CNI)', reaction: 'Maya: Control Plane + CNI Ready!' };
    }
    if (compId === 's0-k8s-worker') {
      if (!st[1]) return { ok: false, state: 'pending', cmd: 'kubectl get nodes', output: 'worker-gpu-1 not joined yet. Set cloud_vm: full-vm, run nvidia-smi, then kubeadm join.', reaction: 'Devon: Rent full VM, run nvidia-smi, and join worker-gpu-1!' };
      if (!st[2]) return { ok: false, state: 'pending', cmd: 'kubectl describe node worker-gpu-1', output: 'Capacity: cpu: 16 | nvidia.com/gpu: 0 (Install NVIDIA Device Plugin!)', reaction: 'Devon: Apply nvidia-device-plugin.yaml so K8s sees the H100.' };
      if (!st[3]) return { ok: false, state: 'pending', cmd: 'kubectl get pods', output: 'worker-gpu-1 Ready (nvidia.com/gpu: 1) — deploy vllm-server.yaml next.', reaction: 'Devon: Deploy vLLM model server + PVC!' };
      if (!st[4]) return { ok: false, state: 'pending', cmd: 'kubectl get svc,pods', output: 'pod/vllm-0 Running — deploy deployment.yaml for Proxy + Service.', reaction: 'Devon: Apply deployment.yaml for Proxy & Service!' };
      if (!st[5]) return { ok: false, state: 'pending', cmd: 'kubectl logs deploy/llm-proxy', output: 'pod/llm-proxy-0 Running — inspect logs with kubectl logs deploy/llm-proxy.', reaction: 'Devon: Check proxy logs to verify vLLM connection!' };
      return { ok: true, state: 'ok', cmd: 'kubectl get nodes,pods,svc', output: 'worker-gpu-1 Ready (1x H100) · vllm-0 Running · llm-proxy Running · svc/llm-proxy :8000', reaction: 'Devon: Full GPU + vLLM + Proxy Service stack healthy!' };
    }
    if (compId === 's0-gateway') {
      if (!st[0]) return { ok: false, state: 'fail', cmd: 'curl -i http://kestrel-gw/v1/chat/completions', output: 'HTTP/1.1 503 Service Unavailable — no Gateway HTTPRoute wired.', reaction: 'Elena: Configure gateway.yaml and kubectl apply it!' };
      if (!st[1]) return { ok: false, state: 'pending', cmd: 'kubectl get gateway kestrel-gw', output: 'Gateway kestrel-gw PROGRAMMED -> svc/llm-proxy. Stream a request with curl -N!', reaction: 'Elena: Send a live curl -N streaming request!' };
      if (!st[2]) return { ok: false, state: 'pending', cmd: 'curl http://kestrel-gw/metrics', output: 'Streaming verified — scrape /metrics next.', reaction: 'Priya: Verify /metrics endpoint!' };
      if (!e.built) return { ok: false, state: 'pending', cmd: 'make verify', output: 'Metrics live — run make verify for final Era 0 sign-off.', reaction: 'Priya: Run make verify!' };
      return { ok: true, state: 'ok', cmd: 'make verify', output: '200 OK · Gateway -> Proxy -> vLLM H100 (240 ms TTFT, /metrics active)', reaction: 'Priya: All ' + len + ' steps in Gateway & Full Stack verified for Era 1!' };
    }
    return { ok: false, state: 'fail', cmd: 'status', output: 'Unknown Foundation.', reaction: '' };
  }

  function getStage0Component(id) {
    return STAGE0_COMPONENTS.find(function (c) { return c.id === id; }) || null;
  }

  function getStage0Progress(world) {
    var ab = (world && world.academyBuild) || {};
    var comps = STAGE0_COMPONENTS.map(function (c) {
      var e = ab[c.id] || { steps: [], built: false };
      var done = (e.steps || []).filter(Boolean).length;
      return { id: c.id, num: c.num, stepsDone: done, totalSteps: c.steps.length, built: !!e.built };
    });
    var builtCount = comps.filter(function (c) { return c.built; }).length;
    var allCoreBuilt = comps.slice(0, 4).every(function (c) { return c.built; });
    var nextComp = comps.find(function (c) { return !c.built; });
    return {
      comps: comps,
      builtCount: builtCount,
      totalCount: STAGE0_COMPONENTS.length,
      allCoreBuilt: allCoreBuilt,
      allBuilt: builtCount === STAGE0_COMPONENTS.length,
      nextPad: nextComp ? getStage0Component(nextComp.id) : null
    };
  }

  function initStage0Step(world, compId, stepIdx) {
    var comp = getStage0Component(compId);
    if (!world || !comp) return { ok: false, reason: 'Unknown component.' };
    var idx = Math.max(0, Math.min(comp.steps.length - 1, parseInt(stepIdx, 10) || 0));
    if (!world.academyBuild) world.academyBuild = {};
    var entry = world.academyBuild[compId];
    if (!entry || !Array.isArray(entry.steps)) {
      entry = { steps: comp.steps.map(function () { return false; }), built: false };
      world.academyBuild[compId] = entry;
    } else if (entry.steps.length !== comp.steps.length) {
      var normSteps = comp.steps.map(function (_, si) {
        return entry.built ? true : !!entry.steps[si];
      });
      entry.steps = normSteps;
    }
    var wasBuilt = !!entry.built;
    entry.steps[idx] = true;
    var promotedPending = false;
    if (compId === 's0-k8s-worker' && idx === 1 && entry.podPending) {
      entry.podPending = false;
      entry.steps[4] = true;
      promotedPending = true;
    }
    entry.built = entry.steps.every(Boolean);
    applyEra0FoundationToStack(world, compId, idx);
    if (!world.bootcampLessons) world.bootcampLessons = {};
    var ab = world.academyBuild;
    var cpBuilt = !!(ab['s0-k8s-cp'] && ab['s0-k8s-cp'].built);
    var wkBuilt = !!(ab['s0-k8s-worker'] && ab['s0-k8s-worker'].built);
    if (cpBuilt) world.k8sInitStage = Math.max(world.k8sInitStage || 0, 1);
    if (compId === 's0-k8s-worker' && entry.steps[1]) world.k8sInitStage = Math.max(world.k8sInitStage || 0, 2);
    if (wkBuilt) world.k8sInitStage = Math.max(world.k8sInitStage || 0, 3);
    if (ab['s0-gateway'] && ab['s0-gateway'].built) world.k8sInitStage = Math.max(world.k8sInitStage || 0, 4);
    if (entry.built) {
      if (comp.lessonId === 'kubernetes') {
        if (cpBuilt && wkBuilt) world.bootcampLessons.kubernetes = true;
      } else {
        world.bootcampLessons[comp.lessonId] = true;
      }
      if (compId === 's0-gateway') world.bootcampLessons.stations = true;
    }
    var after = getStage0Progress(world);
    var justBuilt = entry.built && !wasBuilt;
    var beatId = null;
    if (justBuilt) {
      beatId = 'after-' + compId;
      world.stage0ActiveBeat = beatId;
      world.stage0BeatLine = 0;
      var qBeat = getStage0Beat(beatId);
      if (qBeat && qBeat.lines && qBeat.lines[0]) {
        world.stage0ApproachingNpc = qBeat.lines[0].npc;
      }
    }
    var stepStream = (comp.steps[idx] && comp.steps[idx].interactive && comp.steps[idx].interactive.streamLines) || null;
    return {
      ok: true,
      comp: comp,
      step: comp.steps[idx],
      stepIdx: idx,
      promotedPending: promotedPending,
      streamLines: stepStream,
      customOutput: promotedPending ? ('$ ' + comp.steps[1].cmd + '\n' + comp.steps[1].output + '\nPending pod llm-proxy-0 automatically scheduled -> Running on worker-gpu-1!') : null,
      reaction: comp.steps[idx].reaction || '',
      beatId: beatId,
      justBuilt: justBuilt,
      allBuilt: after.allBuilt
    };
  }

  function getSimCodec() {
    if (AIPE.WorldSim && AIPE.WorldSim.parseKeyValues) return AIPE.WorldSim;
    if (typeof require === 'function') {
      try { return require('./world-sim.js'); } catch (e) {}
    }
    return null;
  }

  function parseConfig(text) {
    var codec = getSimCodec();
    return codec && codec.parseKeyValues ? codec.parseKeyValues(text) : {};
  }

  function patchConfig(baseText, key, val) {
    var codec = getSimCodec();
    return (codec && codec.setKeyInFile)
      ? codec.setKeyInFile(baseText, key, val)
      : (String(baseText || '') + '\n' + key + '=' + val);
  }

  function evaluateStage0Interaction(world, compId, stepIdx, payload) {
    var comp = getStage0Component(compId);
    if (!world || !comp) return { ok: false, output: 'Unknown component.', reaction: '' };
    var idx = Math.max(0, Math.min(comp.steps.length - 1, parseInt(stepIdx, 10) || 0));
    var step = comp.steps[idx];
    var spec = step.interactive || { type: 'terminal' };
    var leadName = comp.leadNpc ? comp.leadNpc.charAt(0).toUpperCase() + comp.leadNpc.slice(1) : 'Maya';
    var fail = function (outMsg, reactMsg) {
      return {
        ok: false,
        output: '[LIVE TEST] ' + outMsg,
        reaction: leadName + ': ' + (reactMsg || outMsg)
      };
    };

    if (spec.type === 'terminal') {
      var raw = String((payload && payload.cmd) || '').trim();
      var low = raw.toLowerCase();
      if (!raw) {
        return fail('Empty command.', 'Type a command following the pattern: ' + (spec.pattern || 'command'));
      }
      if (low === 'help') {
        return {
          ok: false, infoOnly: true,
          output: 'Available Stage 0 commands: help, ls, pwd, whoami, status, cat <file>, clear.\nStep pattern: ' + spec.pattern,
          reaction: leadName + ': Explore freely with ls/pwd/status/cat, or follow the pattern "' + spec.pattern + '".'
        };
      }
      if (low === 'clear') {
        return { ok: false, infoOnly: true, clearLog: true, output: '', reaction: '' };
      }
      if (low.indexOf('cat ') === 0) {
        var catTarget = raw.slice(4).trim();
        var s0f = (world && world.s0Files) || {};
        var foundKey = Object.keys(s0f).find(function (k) { return k.indexOf(catTarget) !== -1; });
        return {
          ok: false, infoOnly: true,
          output: foundKey ? s0f[foundKey] : ('No saved edits for "' + catTarget + '" yet. Complete file steps to write it.'),
          reaction: ''
        };
      }
      if (low === 'ls') {
        return {
          ok: false, infoOnly: true,
          output: 'apps/  platform/  bench/  runbooks/  notes/  Makefile',
          reaction: leadName + ': Those are our 5 clean folders. Pattern here: ' + spec.pattern
        };
      }
      if (low === 'pwd') {
        return { ok: false, infoOnly: true, output: '/home/kestrel/ai-platform', reaction: '' };
      }
      if (low === 'whoami') {
        return { ok: false, infoOnly: true, output: 'platform-engineer (non-root sandbox)', reaction: '' };
      }
      if (low === 'status') {
        var pr = getStage0Progress(world);
        return {
          ok: false, infoOnly: true,
          output: 'Stage 0 Progress: ' + pr.builtCount + '/' + pr.totalCount + ' components built.',
          reaction: pr.nextPad ? (leadName + ': Next unbuilt pad is ' + pr.nextPad.shortName + '.') : ''
        };
      }
      if (!world.s0ToolState) world.s0ToolState = {};
      var ts = world.s0ToolState;
      var abNow = (world.academyBuild && world.academyBuild[compId]) || { steps: [], built: false };
      var stNow = abNow.steps || [];

      if (compId === 's0-git') {
        if (low.indexOf('git add') === 0) {
          ts.gitStaged = true;
          return {
            ok: false, infoOnly: true,
            output: 'Staged Makefile and folder layout for commit.',
            reaction: 'Maya: Changes staged! Now run git commit -m "init base".'
          };
        }
        if (low.indexOf('git commit') === 0 && !ts.gitStaged && idx === 3) {
          return fail('nothing added to commit (working tree has unstaged Makefile). Run git add . first!', 'Stage your edits with git add . before committing.');
        }
      }
      if (compId === 's0-docker' && !stNow[0] && (low.indexOf('docker ') === 0 || low.indexOf('curl') === 0)) {
        return fail('Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Start Docker Engine first!', 'Click Start Docker Engine in the Docker App above or run dockerd.');
      }
      if (compId === 's0-k8s-cp' && low.indexOf('kubectl get nodes') === 0 && !stNow[0]) {
        return fail('The connection to localhost:6443 was refused. Run kubeadm init first!', 'Bootstrap the Control Plane with kubeadm init.');
      }
      if (compId === 's0-k8s-cp' && low.indexOf('kubectl get nodes') === 0 && stNow[0] && !stNow[1]) {
        return fail('The connection to localhost:8080 was refused — configure ~/.kube/config first!', 'Run: cp /etc/kubernetes/admin.conf ~/.kube/config');
      }
      if (compId === 's0-k8s-worker') {
        if (low === 'nvidia-smi') {
          var vmTxt = (world.s0Files && world.s0Files['s0-k8s-worker:0']) || (comp.steps[0].interactive && comp.steps[0].interactive.starterText) || '';
          var vmKv = parseConfig(vmTxt);
          if (vmKv.cloud_vm !== 'full-vm') {
            return fail('NVIDIA-SMI has failed: container-only runtime blocks host kernel drivers!', 'Set cloud_vm: full-vm in worker-vm.yaml first, then run nvidia-smi.');
          }
          ts.nvidiaVerified = true;
          return initStage0Step(world, 's0-k8s-worker', 0);
        }
        if (low.indexOf('vllm-server') !== -1 && !stNow[2]) {
          return fail('0/2 nodes are available: Insufficient nvidia.com/gpu (install NVIDIA Device Plugin first)!', 'Run: kubectl apply -f platform/k8s/nvidia-device-plugin.yaml');
        }
      }
      if (low === 'git' || low === 'docker' || low === 'kubeadm' || low === 'kubectl' || low === 'make') {
        return fail('Incomplete command "' + raw + '".', 'You typed the tool "' + low + '" — add the action/subcommand from the pattern: ' + spec.pattern);
      }
      if (compId === 's0-git' && low === 'git status') {
        var gitTest = runStage0LiveTest(world, 's0-git');
        return { ok: false, infoOnly: true, output: gitTest.output, reaction: gitTest.reaction };
      }
      if ((compId === 's0-k8s-cp' || compId === 's0-k8s-worker') && (low === 'kubectl get nodes' || low === 'kubectl get pods') && !(compId === 's0-k8s-cp' && (idx === 2 || idx === 4))) {
        var kTest = runStage0LiveTest(world, compId);
        return { ok: false, infoOnly: true, output: kTest.output, reaction: kTest.reaction };
      }
      var matched = false;
      if (Array.isArray(spec.matchPrefixes)) {
        matched = spec.matchPrefixes.some(function (p) { return low.indexOf(p) === 0; });
      }
      if (!matched && Array.isArray(spec.matchIncludes)) {
        matched = spec.matchIncludes.some(function (p) { return low.indexOf(p) !== -1; });
      }
      if (!matched) {
        return fail('Unrecognized command "' + raw + '".', 'Follow the pattern "' + spec.pattern + '" (open Pattern Hint if stuck).');
      }
      if (compId === 's0-k8s-worker' && idx === 4) {
        var wEntry = world.academyBuild && world.academyBuild['s0-k8s-worker'];
        if (!(wEntry && wEntry.steps && wEntry.steps[1])) {
          if (!world.academyBuild) world.academyBuild = {};
          if (!world.academyBuild['s0-k8s-worker']) world.academyBuild['s0-k8s-worker'] = { steps: comp.steps.map(function () { return false; }), built: false };
          world.academyBuild['s0-k8s-worker'].podPending = true;
          return {
            ok: false,
            infoOnly: true,
            pendingPod: true,
            output: 'deployment.apps/llm-proxy created\nSTATUS: Pending (0/1 nodes available — join a GPU worker node first!)',
            reaction: 'Devon: Deployment accepted, but Kubernetes has 0 worker nodes! Join worker-gpu-1 and watch this pod flip Pending -> Running.'
          };
        }
      }
    } else if (spec.type === 'file') {
      if (!payload || typeof payload.text !== 'string') {
        return fail('This step edits ' + spec.fileName + '. Use: ' + spec.pattern, 'Use set <file> <KEY> <VALUE> to update ' + spec.fileName + '.');
      }
      var fileText = String(payload.text);
      if (!world.s0Files) world.s0Files = {};
      world.s0Files[compId + ':' + idx] = fileText;
      var parsed = parseConfig(fileText);
      var vRes = spec.validate ? spec.validate(parsed) : { ok: true };
      if (!vRes.ok) {
        return fail('Validation failed in ' + spec.fileName + ': ' + vRes.msg, vRes.msg);
      }
    } else if (spec.type === 'prompt') {
      var userMsg = String((payload && payload.prompt) || '').trim();
      if (!userMsg) return fail('Prompt is empty.', 'Type any chat message to send through your new AI stack!');
      var resPrompt = initStage0Step(world, compId, idx);
      if (!resPrompt.ok) return resPrompt;
      resPrompt.customOutput =
        '> POST /v1/chat/completions  prompt="' + userMsg + '"\n' +
        'Gateway -> Exec Proxy (UID 10001) -> K8s Pod (worker-gpu-1)\n' +
        'data: {"reply":"Hello! Kestrel AI streaming online (first token in 240 ms, 0 errors)."}\n' +
        'Stream drained cleanly [DONE]';
      return resPrompt;
    }

    return initStage0Step(world, compId, idx);
  }

  function resetStage0Build(world) {
    if (!world) return;
    world.academyBuild = {};
    world.s0Files = {};
    world.s0ToolState = {};
    world.k8sInitStage = 0;
    world.bootcampLessons = {};
    world.stage0ActiveBeat = 'arrival';
    world.stage0BeatLine = 0;
    world.stage0ApproachingNpc = 'maya';
    world.stage0SeenBeats = {};
    if (Array.isArray(world.missions)) {
      world.missions = world.missions.filter(function (m) { return m.scope !== 'stage0'; });
    }
  }

  function getStage0FileSpecs(compId) {
    var comp = getStage0Component(compId);
    if (!comp) return [];
    var out = [];
    comp.steps.forEach(function (s, idx) {
      if (s.interactive && s.interactive.type === 'file') {
        out.push({ stepIdx: idx, spec: s.interactive, key: compId + ':' + idx });
      }
    });
    return out;
  }

  function resolveStage0FileSpec(world, compId, fileArg) {
    var specs = getStage0FileSpecs(compId);
    var clean = String(fileArg || '').trim().toLowerCase();
    var matches = specs.filter(function (item) {
      var fn = String(item.spec.fileName || '').toLowerCase();
      return fn === clean || fn.split('/').pop() === clean;
    });
    if (!matches.length) return null;
    var ab = (world && world.academyBuild && world.academyBuild[compId]) || { steps: [] };
    var undone = matches.find(function (m) { return !(ab.steps && ab.steps[m.stepIdx]); });
    return undone || matches[0];
  }

  function formatStage0Result(res) {
    var outText = res.customOutput || (res.ok && res.step ? res.step.output : (res.output || ''));
    return {
      ok: !!res.ok,
      infoOnly: !!res.infoOnly,
      clear: !!(res.clear || res.clearLog),
      output: Array.isArray(res.output) ? res.output : (outText ? String(outText).split('\n') : []),
      streamLines: res.streamLines || null,
      reaction: res.reaction || '',
      justBuilt: !!res.justBuilt,
      allBuilt: !!res.allBuilt,
      comp: res.comp || null,
      step: res.step || null
    };
  }

  function execStage0Command(world, compId, rawCmd) {
    var comp = getStage0Component(compId);
    if (!world || !comp) return formatStage0Result({ ok: false, output: 'Unknown Foundation.', reaction: '' });
    var raw = String(rawCmd || '').trim();
    var low = raw.toLowerCase();
    var leadName = comp.leadNpc ? comp.leadNpc.charAt(0).toUpperCase() + comp.leadNpc.slice(1) : 'Maya';
    var entry = (world.academyBuild && world.academyBuild[compId]) || { steps: comp.steps.map(function () { return false; }), built: false };
    var stArr = entry.steps || [];
    var activeIdx = -1;
    comp.steps.forEach(function (s, i) { if (activeIdx === -1 && !stArr[i]) activeIdx = i; });
    if (activeIdx === -1) activeIdx = comp.steps.length - 1;
    var activeSpec = comp.steps[activeIdx].interactive || { type: 'terminal' };

    if (!raw) return formatStage0Result({ ok: false, infoOnly: true, output: '', reaction: '' });
    if (low === 'clear') return formatStage0Result({ ok: false, infoOnly: true, clear: true, output: '', reaction: '' });
    if (low === 'help') {
      return formatStage0Result({
        ok: false, infoOnly: true,
        output: 'Commands: ls | pwd | mkdir | cat <file> | set <file> <KEY> <VALUE> | echo "KEY=VALUE" >> <file> | test | clear\nCurrent pattern: ' + (activeSpec.pattern || 'command'),
        reaction: leadName + ': Follow the Active Mission on the left -> pattern: ' + activeSpec.pattern
      });
    }
    if (low === 'ls') {
      var fList = getStage0FileSpecs(compId).map(function (x) { return x.spec.fileName; });
      var uniq = fList.filter(function (v, i) { return fList.indexOf(v) === i; });
      return formatStage0Result({
        ok: false, infoOnly: true,
        output: 'apps/  platform/  bench/  runbooks/  notes/' + (uniq.length ? ('\nFoundation files: ' + uniq.join('  ')) : ''),
        reaction: ''
      });
    }
    if (low === 'pwd') return formatStage0Result({ ok: false, infoOnly: true, output: '/home/kestrel/base', reaction: '' });
    if (low === 'whoami') return formatStage0Result({ ok: false, infoOnly: true, output: 'platform-engineer (era-0)', reaction: '' });
    if (low.indexOf('mkdir ') === 0) {
      return formatStage0Result({ ok: false, infoOnly: true, output: 'Created directory: ' + raw.slice(6).trim(), reaction: '' });
    }
    if (low === 'status') {
      var pr = getStage0Progress(world);
      return formatStage0Result({ ok: false, infoOnly: true, output: 'Era 0 Progress: ' + pr.builtCount + '/' + pr.totalCount + ' Foundations online.', reaction: '' });
    }
    if (low === 'test') {
      var tRes = runStage0LiveTest(world, compId);
      return formatStage0Result({ ok: tRes.ok, infoOnly: !tRes.ok, output: tRes.output, reaction: tRes.reaction });
    }
    if (low.indexOf('cat ') === 0) {
      var catTarget = raw.slice(4).trim();
      var matchCat = resolveStage0FileSpec(world, compId, catTarget);
      if (!matchCat) {
        return formatStage0Result({ ok: false, infoOnly: true, output: 'cat: ' + catTarget + ': no such file in this Foundation (run ls).', reaction: '' });
      }
      var curTxt = (world.s0Files && typeof world.s0Files[matchCat.key] === 'string')
        ? world.s0Files[matchCat.key]
        : (matchCat.spec.starterText || '');
      return formatStage0Result({ ok: false, infoOnly: true, output: '--- ' + matchCat.spec.fileName + ' ---\n' + curTxt, reaction: '' });
    }

    if (compId === 's0-docker' && !stArr[0] && /^docker\s+(build|run|push|ps|images|tag)\b/.test(low)) {
      return formatStage0Result({
        ok: false,
        output: '[LIVE TEST] Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Start Docker Engine first!',
        reaction: 'Lukas: Click Start Docker Engine in the Docker App above or run dockerd.'
      });
    }
    if (compId === 's0-docker' && stArr[0] && low.indexOf('docker tag ') === 0) {
      return formatStage0Result({
        ok: false, infoOnly: true,
        output: 'Tagged kestrel/proxy:v1 -> ghcr.io/kestrel/proxy:v1 (Next: docker push ghcr.io/kestrel/proxy:v1)',
        reaction: ''
      });
    }

    if (low === 'nvidia-smi') {
      if (compId !== 's0-k8s-worker') {
        return formatStage0Result({ ok: false, infoOnly: true, output: 'No local GPU on this Foundation. Run nvidia-smi at Foundation 4 (GPU Worker).', reaction: '' });
      }
      var vmSpec = resolveStage0FileSpec(world, 's0-k8s-worker', 'worker-vm.yaml');
      var vmKey = vmSpec ? vmSpec.key : 's0-k8s-worker:0';
      var vmTxt = (world.s0Files && typeof world.s0Files[vmKey] === 'string')
        ? world.s0Files[vmKey]
        : ((vmSpec && vmSpec.spec.starterText) || '');
      var vmKv = parseConfig(vmTxt);
      if (vmKv.cloud_vm !== 'full-vm') {
        return formatStage0Result({
          ok: false,
          output: '[LIVE TEST] NVIDIA-SMI has failed: container-only runtime blocks host kernel drivers!',
          reaction: 'Devon: Set cloud_vm: full-vm in worker-vm.yaml first, then run nvidia-smi.'
        });
      }
      if (!world.s0Files) world.s0Files = {};
      world.s0Files[vmKey] = patchConfig(vmTxt, 'gpu_driver_enabled', 'true');
      if (!world.s0ToolState) world.s0ToolState = {};
      world.s0ToolState.nvidiaVerified = true;
      if (!stArr[0]) {
        return formatStage0Result(initStage0Step(world, 's0-k8s-worker', 0));
      }
      return formatStage0Result({
        ok: false, infoOnly: true,
        output: NVSMI_LINE + ' | 0 MiB / 81920 MiB',
        reaction: ''
      });
    }

    if (low.indexOf('set ') === 0 || low.indexOf('echo ') === 0) {
      var fTarget = null;
      var kName = '';
      var kVal = '';
      if (low.indexOf('set ') === 0) {
        var sp = raw.slice(4).trim().match(/^(\S+)\s+([A-Za-z0-9_.-]+)(?:\s*=\s*|\s+)(.+)$/);
        if (!sp) {
          return formatStage0Result({ ok: false, output: 'Usage: set <file> <KEY> <VALUE>  (e.g. ' + (activeSpec.pattern || 'set Makefile KEY VALUE') + ')', reaction: leadName + ': Use format: set <file> <KEY> <VALUE>' });
        }
        fTarget = sp[1];
        kName = sp[2].trim();
        kVal = sp[3].trim().replace(/^["']|["']$/g, '');
      } else {
        var em = raw.match(/^echo\s+["']?([^"']+?)["']?\s*>>?\s*(\S+)$/i);
        var km = em && em[1].trim().match(/^([A-Za-z0-9_.-]+)\s*(?:=|:)\s*(.+)$/);
        if (!em || !km) {
          return formatStage0Result({ ok: false, output: 'Usage: echo "KEY=VALUE" >> <file>', reaction: leadName + ': Put KEY=VALUE in quotes, e.g. echo "REBUILD_CMD=make-down-up" >> Makefile' });
        }
        fTarget = em[2];
        kName = km[1].trim();
        kVal = km[2].trim().replace(/^["']|["']$/g, '');
      }
      var resolvedSpec = resolveStage0FileSpec(world, compId, fTarget);
      if (!resolvedSpec) {
        return formatStage0Result({ ok: false, output: 'File "' + fTarget + '" not found in this Foundation (run ls).', reaction: leadName + ': Run ls to see which file belongs to this Foundation.' });
      }
      if (!world.s0Files) world.s0Files = {};
      var baseText = typeof world.s0Files[resolvedSpec.key] === 'string'
        ? world.s0Files[resolvedSpec.key]
        : (resolvedSpec.spec.starterText || '');
      var updatedText = patchConfig(baseText, kName, kVal);
      world.s0Files[resolvedSpec.key] = updatedText;
      var parsedKv = parseConfig(updatedText);
      var vRes = resolvedSpec.spec.validate ? resolvedSpec.spec.validate(parsedKv) : { ok: true };
      if (!vRes.ok) {
        return formatStage0Result({
          ok: false, infoOnly: true,
          output: 'Updated ' + resolvedSpec.spec.fileName + ': ' + kName + '=' + kVal + '\nRemaining check: ' + vRes.msg,
          reaction: leadName + ': Saved ' + kName + '=' + kVal + '. ' + vRes.msg
        });
      }
      if (compId === 's0-k8s-worker' && resolvedSpec.stepIdx === 0 && !(world.s0ToolState && world.s0ToolState.nvidiaVerified)) {
        return formatStage0Result({
          ok: false, infoOnly: true,
          output: 'Updated worker-vm.yaml: cloud_vm=' + (parsedKv.cloud_vm || 'full-vm') + '\nNext: run nvidia-smi to verify the GPU driver!',
          reaction: 'Devon: Full VM configured! Now run nvidia-smi to verify the H100 driver.'
        });
      }
      if (compId === 's0-gateway' && resolvedSpec.stepIdx === 0 && !(world.s0ToolState && world.s0ToolState.gwApplied)) {
        return formatStage0Result({
          ok: false, infoOnly: true,
          output: 'Updated gateway.yaml (' + kName + '=' + kVal + ') in Working Tree.\nNext: kubectl apply -f platform/k8s/gateway.yaml',
          reaction: 'Elena: gateway.yaml saved! Now run kubectl apply -f platform/k8s/gateway.yaml.'
        });
      }
      var stepDone = initStage0Step(world, compId, resolvedSpec.stepIdx);
      stepDone.customOutput = 'Updated ' + resolvedSpec.spec.fileName + ': ' + kName + '=' + kVal + '\n' + stepDone.step.output;
      return formatStage0Result(stepDone);
    }

    if (compId === 's0-gateway' && activeIdx === 0 && low.indexOf('kubectl apply') !== -1 && low.indexOf('gateway') !== -1) {
      var gwSpec = resolveStage0FileSpec(world, 's0-gateway', 'gateway.yaml');
      var gwTxt = (world.s0Files && gwSpec && world.s0Files[gwSpec.key]) || (gwSpec && gwSpec.spec.starterText) || '';
      var gwV = gwSpec && gwSpec.spec.validate ? gwSpec.spec.validate(parseConfig(gwTxt)) : { ok: true };
      if (!gwV.ok) {
        return formatStage0Result({ ok: false, output: 'Error applying gateway.yaml: ' + gwV.msg, reaction: 'Elena: ' + gwV.msg });
      }
      if (!world.s0ToolState) world.s0ToolState = {};
      world.s0ToolState.gwApplied = true;
      return formatStage0Result(initStage0Step(world, 's0-gateway', 0));
    }

    var candidateIdx = activeIdx;
    if (compId === 's0-k8s-worker' && low.indexOf('kubectl apply') !== -1 && low.indexOf('deployment.yaml') !== -1) candidateIdx = 4;
    else if (compId === 's0-k8s-worker' && low.indexOf('kubeadm join') !== -1) candidateIdx = 1;
    else if (activeSpec.type === 'file') {
      return formatStage0Result({
        ok: false,
        output: 'Current step configures ' + activeSpec.fileName + '. Use: ' + activeSpec.pattern,
        reaction: leadName + ': Inspect with "cat ' + activeSpec.fileName.split('/').pop() + '" then update it using "' + activeSpec.pattern + '".'
      });
    }

    var candSpec = comp.steps[candidateIdx] && comp.steps[candidateIdx].interactive;
    if (candSpec && candSpec.type === 'prompt') {
      if (low.indexOf('curl') !== 0 && low.indexOf('chat') !== 0 && low.indexOf('ask') !== 0) {
        return formatStage0Result({
          ok: false,
          output: 'Send a live request using: ' + (candSpec.pattern || 'curl -N http://kestrel-gw/v1/chat/completions -d \'{"prompt":"Hello"}\''),
          reaction: leadName + ': Follow "' + (candSpec.pattern || 'curl -N ...') + '" to stream tokens.'
        });
      }
      var jsonPrompt = raw.match(/"prompt"\s*:\s*"([^"]+)"/i);
      var chatMsg = jsonPrompt ? jsonPrompt[1].trim() : raw.replace(/^(chat|ask)\s+/i, '').trim();
      return formatStage0Result(evaluateStage0Interaction(world, compId, candidateIdx, { prompt: chatMsg || 'Hello Kestrel!' }));
    }
    return formatStage0Result(evaluateStage0Interaction(world, compId, candidateIdx, { cmd: raw }));
  }

  function triggerStage0ToolInit(world, compId, toolAction) {
    if (!world || !compId) return { ok: false, output: 'Unknown tool action.' };
    if (!world.s0ToolState) world.s0ToolState = {};
    if (compId === 's0-git' && toolAction === 'git-repo') {
      world.s0ToolState.remoteRepoCreated = true;
      var rGit = initStage0Step(world, 's0-git', 0);
      rGit.customOutput = '$ gh repo create kestrel-ai --public\n' + rGit.step.output;
      return rGit;
    }
    if (compId === 's0-docker' && toolAction === 'docker-engine') {
      world.s0ToolState.dockerEngineRunning = true;
      var rDoc = initStage0Step(world, 's0-docker', 0);
      rDoc.customOutput = '$ dockerd --host unix:///var/run/docker.sock\n' + rDoc.step.output;
      return rDoc;
    }
    return { ok: false, output: 'Unsupported tool action: ' + toolAction };
  }

  function getStage0CompletionContext(world, compId) {
    var specs = getStage0FileSpecs(compId);
    var fileNames = specs.map(function (s) { return s.spec.fileName.split('/').pop(); });
    var uniqFiles = fileNames.filter(function (v, i) { return fileNames.indexOf(v) === i; });
    return {
      files: uniqFiles,
      resolveFileText: function (fToken) {
        var resolved = resolveStage0FileSpec(world, compId, fToken);
        if (!resolved) return '';
        return (world && world.s0Files && world.s0Files[resolved.key]) || resolved.spec.starterText || '';
      },
      commands: [
        'help', 'ls', 'pwd', 'cat', 'set', 'echo', 'test', 'clear',
        'gh repo create kestrel-ai', 'mkdir kestrel-ai && git init', 'git init', 'git status',
        'git add .', 'git commit -m "init base"', 'git push -u origin main',
        'dockerd', 'docker build -t kestrel/proxy:v1 .', 'docker run -d -p 8000:8000 kestrel/proxy:v1',
        'curl http://localhost:8000/health', 'docker push ghcr.io/kestrel/proxy:v1',
        'kubeadm init', 'cp /etc/kubernetes/admin.conf ~/.kube/config', 'kubectl get nodes',
        'cilium install', 'nvidia-smi', 'kubeadm join 10.0.0.1:6443 --token kestrel --discovery-token-ca-cert-hash sha256:$CA_HASH',
        'kubectl apply -f platform/k8s/nvidia-device-plugin.yaml',
        'kubectl apply -f platform/k8s/vllm-server.yaml',
        'kubectl apply -f platform/k8s/deployment.yaml',
        'kubectl logs deploy/llm-proxy', 'kubectl apply -f platform/k8s/gateway.yaml',
        'curl -N http://kestrel-gw/v1/chat/completions -d \'{"prompt":"Hello"}\'',
        'curl http://kestrel-gw/metrics', 'make verify'
      ]
    };
  }

  AIPE.BeginnerGuide = {
    ERA0_VERSIONS: ERA0_VERSIONS,
    execStage0Command: execStage0Command,
    getStage0CompletionContext: getStage0CompletionContext,
    triggerStage0ToolInit: triggerStage0ToolInit,
    STAGE0_NPC_SPOTS: STAGE0_NPC_SPOTS,
    STAGE0_STORY_BEATS: STAGE0_STORY_BEATS,
    STAGE0_MISSIONS: STAGE0_MISSIONS,
    getStage0ActiveNpcIds: getStage0ActiveNpcIds,
    getStage0Beat: getStage0Beat,
    formatStage0Line: formatStage0Line,
    STAGE0_COMPONENTS: STAGE0_COMPONENTS,
    ERA0_FOUNDATIONS: STAGE0_COMPONENTS,
    getUnlockedStage0Ids: getUnlockedStage0Ids,
    applyEra0FoundationToStack: applyEra0FoundationToStack,
    applyMinimalEra0Base: applyMinimalEra0Base,
    runStage0LiveTest: runStage0LiveTest,
    getStage0Component: getStage0Component,
    getStage0Progress: getStage0Progress,
    initStage0Step: initStage0Step,
    evaluateStage0Interaction: evaluateStage0Interaction,
    resetStage0Build: resetStage0Build,
    ERA_INTEGRATION: ERA_INTEGRATION,
    getIntegrationForEra: getIntegrationForEra,
    getEraQuestStatus: getEraQuestStatus,
    getGuidedFix: function (issueId) {
      var sim = getWorldSim();
      return sim && sim.getGuidedFix ? sim.getGuidedFix(issueId) : null;
    }
  };

  Object.defineProperty(AIPE.BeginnerGuide, 'GUIDED_FIXES', {
    enumerable: true,
    configurable: true,
    get: function () {
      var sim = getWorldSim();
      return sim && sim.getGuidedFixesMap ? sim.getGuidedFixesMap() : {};
    }
  });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.BeginnerGuide;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
