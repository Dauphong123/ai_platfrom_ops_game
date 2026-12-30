(function (root) {
  'use strict';

  // Availability SLO for the simulated platform (99.9% over 30 days = 43.2 min of errors).
  var SLO_TARGET = 0.999;
  var AIPE = (root.AIPE = root.AIPE || {});

  function getErasData() {
    if (AIPE.WORLD_ERAS && AIPE.WORLD_REPO_DEFAULTS) {
      return {
        ERAS: AIPE.WORLD_ERAS,
        DEFAULTS: AIPE.WORLD_REPO_DEFAULTS,
        FAULTS: AIPE.RECURRING_FAULTS || [],
        WITHIN: AIPE.withinThreshold,
        ENDINGS: AIPE.CAREER_ENDINGS || {}
      };
    }
    if (typeof require === 'function') {
      try {
        var mod = require('../data/world-eras.js');
        return {
          ERAS: mod.WORLD_ERAS || [],
          DEFAULTS: mod.WORLD_REPO_DEFAULTS || {},
          FAULTS: mod.RECURRING_FAULTS || [],
          WITHIN: mod.withinThreshold,
          ENDINGS: mod.CAREER_ENDINGS || {}
        };
      } catch (e) {
        // ignore in browser
      }
    }
    return { ERAS: [], DEFAULTS: {}, FAULTS: [], WITHIN: null, ENDINGS: {} };
  }

  function clone(v) {
    return JSON.parse(JSON.stringify(v));
  }

  function parseKeyValues(text) {
    var out = {};
    String(text || '')
      .split(/\r?\n/)
      .forEach(function (raw) {
        var line = raw.replace(/#.*$/, '').trim();
        if (!line) return;
        var dm = line.match(/^(FROM|WORKDIR|COPY|RUN|EXPOSE|CMD|ENTRYPOINT)\s+(.+)$/i);
        if (dm) {
          out[dm[1].toUpperCase()] = dm[2].trim().replace(/^["']|["']$/g, '');
          return;
        }
        var eqIdx = line.indexOf('=');
        var colIdx = line.indexOf(':');
        var sepIdx = -1;
        if (eqIdx > 0 && (colIdx === -1 || eqIdx < colIdx)) sepIdx = eqIdx;
        else if (colIdx > 0) sepIdx = colIdx;
        if (sepIdx === -1) return;
        var k = line.slice(0, sepIdx).trim();
        var v = line.slice(sepIdx + 1).trim().replace(/^["']|["']$/g, '');
        if (k) out[k] = v;
      });
    return out;
  }

  function parseAllFiles(files) {
    var parsed = {};
    var src = files || {};
    Object.keys(src).forEach(function (path) {
      parsed[path] = parseKeyValues(src[path]);
    });
    return parsed;
  }

  function setKeyInFile(text, key, newVal) {
    var rawText = String(text || '');
    var lines = rawText.split(/\r?\n/);
    var upper = String(key || '').toUpperCase();
    if (upper === 'BASE_IMAGE' && /^\s*FROM\s+/im.test(rawText)) upper = 'FROM';
    if (upper === 'APP_CMD' && /^\s*CMD\s+/im.test(rawText)) upper = 'CMD';
    if (['FROM', 'CMD', 'WORKDIR', 'COPY', 'RUN', 'EXPOSE', 'ENTRYPOINT'].indexOf(upper) !== -1) {
      var replacedDocker = false;
      var reDocker = new RegExp('^\\s*' + upper + '\\s+.*$', 'i');
      var nextLines = lines.map(function (ln) {
        if (!replacedDocker && reDocker.test(ln)) {
          replacedDocker = true;
          return upper + ' ' + String(newVal);
        }
        return ln;
      });
      if (!replacedDocker) nextLines.push(upper + ' ' + String(newVal));
      return nextLines.join('\n');
    }
    var found = false;
    var sepIsEq = rawText.indexOf(key + '=') !== -1;
    var updated = lines.map(function (line) {
      if (line.trim().indexOf('#') === 0) return line;
      var eqRe = new RegExp('^(\\s*' + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*=\\s*)([^#\\n]*)');
      var colRe = new RegExp('^(\\s*' + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*:\\s*)([^#\\n]*)');
      if (eqRe.test(line)) {
        found = true;
        return line.replace(eqRe, '$1' + String(newVal));
      }
      if (colRe.test(line)) {
        found = true;
        return line.replace(colRe, '$1' + String(newVal));
      }
      return line;
    });
    if (!found) {
      updated.push(key + (sepIsEq ? '=' : ': ') + String(newVal));
    }
    return updated.join('\n');
  }

  function defaultTopology() {
    return {
      burstActiveUntilSec: 0,
      gpu2Cordoned: false
    };
  }

  function defaultDeployState() {
    return {
      gitStaged: [],
      gitCommitted: [],
      imageBuilt: false,
      imagePushed: false,
      lastCommitSha: 'a1b2c3d'
    };
  }

  // Canonical Stack (ADR-0009): fold the Era 0..N deltas over the repo defaults.
  // Pure: returns a fully applied stack (Working Tree === Live Cluster), never touches a world.
  function buildCanonicalStack(eraIdx, opts) {
    var data = getErasData();
    var eras = (opts && opts.eras) || data.ERAS;
    var files = clone((opts && opts.defaults) || data.DEFAULTS);
    var topology = defaultTopology();
    var deployState = defaultDeployState();
    var last = Math.max(0, Math.min(eras.length - 1, parseInt(eraIdx, 10) || 0));
    for (var i = 0; i <= last; i++) {
      var cs = (eras[i] && eras[i].canonicalStack) || {};
      var deltaFiles = cs.files || {};
      Object.keys(deltaFiles).forEach(function (path) {
        var keys = deltaFiles[path] || {};
        Object.keys(keys).forEach(function (key) {
          files[path] = setKeyInFile(files[path] || '', key, keys[key]);
        });
        if (deployState.gitCommitted.indexOf(path) === -1) deployState.gitCommitted.push(path);
        if (path === 'apps/proxy/Dockerfile') {
          deployState.imageBuilt = true;
          deployState.imagePushed = true;
        }
      });
      Object.keys(cs.topology || {}).forEach(function (k) { topology[k] = cs.topology[k]; });
      Object.keys(cs.deploy || {}).forEach(function (k) { deployState[k] = clone(cs.deploy[k]); });
    }
    deployState.originFiles = clone(files); // a Canonical Stack is in Git and live alike
    return { files: files, workingFiles: clone(files), topology: topology, deployState: deployState };
  }

  // Jump fill (ADR-0009): apply the Canonical Stack deltas of Eras from..to-1 (the Eras skipped
  // past) onto a live world. A key is written only while its PRE-JUMP value still equals the repo
  // default, checked separately on the Live Cluster (files) and the Working Tree (workingFiles),
  // so player work and pre-jump unapplied edits are kept. Later Eras in the span win.
  function fillCanonicalSpan(world, fromIdx, toIdx, opts) {
    if (!world) return world;
    var data = getErasData();
    var eras = (opts && opts.eras) || data.ERAS;
    var defaults = (opts && opts.defaults) || data.DEFAULTS;
    var from = Math.max(0, parseInt(fromIdx, 10) || 0);
    var to = Math.min(eras.length, parseInt(toIdx, 10) || 0);
    if (!world.files) world.files = {};
    if (!world.workingFiles) world.workingFiles = clone(world.files);
    if (!world.topology) world.topology = defaultTopology();
    if (!world.deployState) world.deployState = defaultDeployState();
    if (!Array.isArray(world.deployState.gitCommitted)) world.deployState.gitCommitted = [];

    var preLive = {};
    var preWork = {};
    var defKv = {};
    function kvOf(cache, src, path) {
      if (!cache[path]) cache[path] = parseKeyValues(src[path] || '');
      return cache[path];
    }
    var preTopo = clone(world.topology);
    var defTopo = defaultTopology();
    var preDeploy = clone(world.deployState);
    var defDeploy = defaultDeployState();

    for (var i = from; i < to; i++) {
      var cs = (eras[i] && eras[i].canonicalStack) || {};
      var deltaFiles = cs.files || {};
      Object.keys(deltaFiles).forEach(function (path) {
        var keys = deltaFiles[path] || {};
        var live = kvOf(preLive, world.files, path);
        var work = kvOf(preWork, world.workingFiles, path);
        var def = kvOf(defKv, defaults, path);
        var wroteLive = false;
        Object.keys(keys).forEach(function (key) {
          if (live[key] === def[key]) {
            world.files[path] = setKeyInFile(world.files[path] || '', key, keys[key]);
            wroteLive = true;
          }
          if (work[key] === def[key]) {
            world.workingFiles[path] = setKeyInFile(world.workingFiles[path] || '', key, keys[key]);
          }
        });
        if (wroteLive) {
          if (world.deployState.gitCommitted.indexOf(path) === -1) world.deployState.gitCommitted.push(path);
          if (path === 'apps/proxy/Dockerfile') {
            world.deployState.imageBuilt = true;
            world.deployState.imagePushed = true;
          }
        }
      });
      Object.keys(cs.topology || {}).forEach(function (k) {
        if (preTopo[k] === defTopo[k]) world.topology[k] = cs.topology[k];
      });
      Object.keys(cs.deploy || {}).forEach(function (k) {
        if (JSON.stringify(preDeploy[k]) === JSON.stringify(defDeploy[k])) world.deployState[k] = clone(cs.deploy[k]);
      });
    }
    return world;
  }

  function getBeginnerGuide(hooks) {
    if (hooks && hooks.beginnerGuide) return hooks.beginnerGuide;
    if (AIPE.BeginnerGuide) return AIPE.BeginnerGuide;
    if (typeof require === 'function') {
      try { return require('./beginner-guide.js'); } catch (e) {}
    }
    return null;
  }

  // 2 = Era 0 is index 0 of the Era list (saves before it stored Era 1 at eraIdx 0).
  // 4 = 8 focused Eras (Era 0-7, ADR-0012): splits Era 1 -> 1+2 and Era 3 -> 4+5.
  var WORLD_SCHEMA_VERSION = 4;
  // An image digest is only a pin when it is the full 64 lowercase hex characters.
  var SHA256_DIGEST_RE = /@sha256:[0-9a-f]{64}$/;
  var PINNED_BASE_IMAGE = 'python:3.12-slim@sha256:4c7f1a2e9b3d58f06e1a7c9d2b4f8e30a5c6d7e8f9012a3b4c5d6e7f8091a2b3';
  var DOCKERFILE_PATH = 'apps/proxy/Dockerfile';
  var DEPLOYMENT_PATH = 'platform/k8s/deployment.yaml';
  var TIMEOUTS_PATH = 'platform/gateway/timeouts.yaml';
  var PROXY_IMAGE_REPO = 'ghcr.io/kestrel/proxy';
  var DEFAULT_BUILD_REF = PROXY_IMAGE_REPO + ':v2';
  // Teammate visits: 60 s apart, and each problem is raised after 95 s open and at most every 95 s.
  var VISIT_GAP_SEC = 60;
  var VISIT_TIMING = { firstAfterSec: 95, repeatAfterSec: 95 };
  // Phone Buzzes: 30 s apart, and each problem is raised after 45 s open and at most every 90 s.
  var BUZZ_GAP_SEC = 30;
  var BUZZ_TIMING = { firstAfterSec: 45, repeatAfterSec: 90 };
  var CLOCK_ROUNDING_SEC = 1; // sums of small time steps can differ slightly
  // The image every fresh world runs; data/world-eras.js DEFAULTS pins the same digest in deployment.yaml.
  // Argo CD self-heal retries a drifted app after ~5s.
  var ARGO_SELF_HEAL_SEC = 5;
  var INITIAL_PROXY_IMAGE = PROXY_IMAGE_REPO + ':v1@sha256:7d1e5a0c3b9f42e8a6d0c1b7e3f95a28d4c6b0e1f7a3925c8e0d4b6a1f3c7e92';

  // The Timeline Tree: world.timeline = { activeId, branches: [...] }. The active branch's live
  // state IS the world (its nodes are world.timelineNodes, head null); an inactive branch keeps
  // its own node list and a head snapshot of the world as it was when the engineer left it.
  function makeBranch(id, label, parentId, forkEraIdx) {
    return { id: id, label: label, parentId: parentId, forkEraIdx: forkEraIdx, createdAt: new Date().toISOString(), nodes: [], head: null };
  }

  function ensureTimeline(world) {
    var tl = world.timeline;
    var ok = tl && typeof tl === 'object' && Array.isArray(tl.branches) && tl.branches.length &&
      tl.branches.some(function (b) { return b && b.id === tl.activeId; });
    if (!ok) world.timeline = { activeId: 'main', branches: [makeBranch('main', 'Main', null, null)] };
    return world.timeline;
  }

  function getActiveBranch(world) {
    var tl = ensureTimeline(world);
    return tl.branches.find(function (b) { return b.id === tl.activeId; });
  }

  // Park the live world into the active branch: its nodes plus a head snapshot (world minus the
  // tree, plus the team trust that belongs to the branch when a profile is given).
  function parkActiveBranch(world, profile) {
    var cur = getActiveBranch(world);
    var headWorld = {};
    Object.keys(world).forEach(function (k) {
      if (k !== 'timeline' && k !== 'timelineNodes') headWorld[k] = world[k];
    });
    cur.nodes = clone(world.timelineNodes || []);
    cur.head = {
      world: clone(headWorld),
      profile: profile ? { npcTrust: clone(profile.npcTrust || {}), npcMood: clone(profile.npcMood || {}) } : null
    };
    return cur;
  }

  // Fork a new Timeline Branch off the active one at forkEraIdx and make it active. The new branch
  // starts with copies of the parent's nodes before the fork Era; the live world is left for the
  // caller to restore.
  function forkBranch(world, opts) {
    opts = opts || {};
    var tl = ensureTimeline(world);
    var parent = parkActiveBranch(world, opts.profile);
    var forkEraIdx = typeof opts.forkEraIdx === 'number' ? opts.forkEraIdx : (world.eraIdx || 0);
    var n = tl.branches.length + 1;
    var label = opts.label || ('B' + n + ' · from Era ' + forkEraIdx);
    var parentId = tl.branches.some(function (x) { return x.id === opts.parentId; }) ? opts.parentId : parent.id;
    var b = makeBranch('b' + n + '-' + Date.now().toString(36), label, parentId, forkEraIdx);
    tl.branches.push(b);
    tl.activeId = b.id;
    world.timelineNodes = clone(parent.nodes.filter(function (nd) { return nd.eraIdx < forkEraIdx; }));
    return b;
  }

  // Leave the active branch (parking it) and resume another branch exactly where it was left.
  // Team trust belongs to the branch, so it is written back into the given profile.
  function switchBranch(world, branchId, opts) {
    var tl = ensureTimeline(world);
    var target = tl.branches.find(function (b) { return b.id === branchId; });
    if (!target || branchId === tl.activeId || !target.head || !target.head.world) return { ok: false };
    var profile = opts && opts.profile;
    parkActiveBranch(world, profile);
    var head = target.head;
    Object.keys(world).forEach(function (k) { if (k !== 'timeline') delete world[k]; });
    Object.assign(world, clone(head.world));
    world.timelineNodes = clone(target.nodes || []);
    if (profile && head.profile) {
      profile.npcTrust = clone(head.profile.npcTrust);
      profile.npcMood = clone(head.profile.npcMood);
    }
    target.head = null;
    target.nodes = [];
    tl.activeId = target.id;
    world.activeStation = null;
    world.proactiveDialog = null;
    world.interceptNpc = null;
    world.postponedVisits = [];
    world.metrics = evaluateWorld(world);
    return { ok: true, branch: target };
  }

  // Era 0 (Ground Zero) is simply eraIdx 0; there is no separate stored flag.
  function isEra0(world) {
    return !!world && world.eraIdx === 0;
  }

  function createDefaultWorld() {
    var data = getErasData();
    var world = {
      schemaVersion: WORLD_SCHEMA_VERSION,
      started: false,
      eraIdx: 1, // Era number; 0 = Era 0 (Ground Zero). A fresh non-beginner world starts in Era 1.
      simSpeed: 1, // 0 | 0.5 | 1 | 2
      hardcoreMode: false,
      freeExplore: false,
      beginnerSafeMode: false,
      bootcampDone: false,
      bootcampLessons: {},
      academyBuild: {},
      stage0ActiveBeat: null,
      stage0BeatLine: 0,
      stage0SeenBeats: {},
      stage0ApproachingNpc: null,
      proactiveDialog: null,
      proactiveCooldowns: {},
      proactiveEraCleanNotified: {},
      missions: [],
      dialogInbox: [],
      unreadInboxCount: 0,
      s0Files: {},
      s0ToolState: {},
      lastTerminal: null,
      npcContext: {},
      k8sInitStage: 0,
      completedBlueprints: {},
      simTimeSec: 0,
      lastFaultAtSec: 0,
      faultSeq: 0,
      files: clone(data.DEFAULTS),
      workingFiles: clone(data.DEFAULTS),
      deployState: defaultDeployState(),
      topology: defaultTopology(),
      activeFaults: [],
      penalties: {}, // { [npcId]: { code, label, detail } }
      interceptNpc: null, // { npcId, reason, sinceSec }
      postponedVisits: [], // visits replaced by a more urgent one before the player dismissed them
      evidence: [],
      notifications: [],
      unreadCount: 0,
      issueTimers: {},
      lastAlertAt: {},
      lastEscalationAt: {},
      lastGlobalBuzzAt: -999,
      lastGlobalInterceptAt: -999,
      npcHistory: {},
      carryOver: {
        techDebt: 0,
        auditRisk: 0,
        shortcuts: [],
        eraOutcomes: {} // { 'era-1': 'clean' | 'debt' | 'escalation' }
      },
      timelineNodes: [],
      timeline: null,
      rank: 0, // Rank index (0 Junior .. 3 Staff), owned by the Timeline Branch (ADR-0010)
      jumpedEras: [], // Era indexes skipped by a jump (Jumped Career, ADR-0009)
      jumpUnapplied: [], // Working Tree files left unapplied when the last jump happened
      lockdown: false,
      evidenceDestroyed: false,
      sessionSpendEur: 0,
      endingId: null,
      activeStation: null, // null | 'desk' | 'rack' | 'whiteboard' | 'warroom' | 'boardroom' | 'npc:<id>'
      playerPos: { x: 274, y: 265 },
      metrics: {}
    };
    ensureTimeline(world);
    world.deployState.originFiles = clone(world.files); // origin/main starts equal to the Live Cluster
    world.metrics = evaluateWorld(world);
    return world;
  }

  function pushNotification(world, notif) {
    if (!world.notifications) world.notifications = [];
    var item = {
      id: 'n-' + Math.round((world.simTimeSec || 0) * 10) + '-' + (world.notifications.length + 1),
      timeSec: Math.round(world.simTimeSec || 0),
      severity: notif.severity || 'info', // 'info' | 'warn' | 'crit' | 'ok'
      from: notif.from || 'System',
      npcId: notif.npcId || null,
      station: notif.station || null,
      text: notif.text || ''
    };
    world.notifications.unshift(item);
    if (world.notifications.length > 40) world.notifications.length = 40;
    world.unreadCount = (world.unreadCount || 0) + 1;
    return item;
  }

  function addEvidence(world, ev) {
    if (!world.evidence) world.evidence = [];
    for (var i = 0; i < world.evidence.length; i++) {
      if (world.evidence[i].id === ev.id) return false;
    }
    world.evidence.push({
      id: ev.id,
      title: ev.title,
      source: ev.source || 'Shell',
      summary: ev.summary,
      capturedAtSec: Math.round(world.simTimeSec || 0)
    });
    return true;
  }

  // True when value sits inside the canonical range for key (data/world-eras.js WORLD_THRESHOLDS).
  function withinThreshold(key, value) {
    var within = getErasData().WITHIN;
    return typeof within === 'function' && within(key, value);
  }

  var ISSUE_RULES = [
    // ---- ERA 1 RULES (Foundations, Linux Proxy, K8s GitOps) ----
    {
      id: 'e1-make',
      eraIdx: 1,
      file: 'Makefile',
      ownerNpc: 'maya',
      severity: 'crit',
      title: 'Cluster rebuild not scripted',
      detail: 'Set REBUILD_CMD=make-down-up so kind/k3d rebuilds cleanly.',
      symptom: 'Teammates cannot destroy and recreate the local Kubernetes lab cleanly from a single command.',
      why: 'Nothing is reproducible unless it is scripted in Git; manual local setups drift across laptops and break onboarding and disaster recovery.',
      check: function (ctx) { return ctx.mk.REBUILD_CMD !== 'make-down-up'; },
      impact: function (m) { m.errorRatePct += 0.2; },
      guidedFix: {
        conceptTag: 'Reproducible Lab',
        lessonId: 'git-makefile',
        plainEnglish: 'Save one rebuild shortcut command (make-down-up) in Makefile so anyone can wipe broken local state and rebuild the cluster cleanly.',
        key: 'REBUILD_CMD',
        value: 'make-down-up'
      }
    },
    {
      id: 'e1-vm',
      eraIdx: 1,
      file: 'Makefile',
      ownerNpc: 'priya',
      severity: 'crit',
      title: 'Container-only GPU blocks kernel drivers',
      detail: 'Set CLOUD_VM=full-vm for host kernel driver & GPU Operator setup.',
      symptom: 'NVIDIA GPU Operator driver pods fail to install on rented worker nodes.',
      why: 'Container-only GPU rentals share a locked host kernel, whereas Kubernetes GPU Operator needs a full VM so it can compile and load host kernel drivers.',
      check: function (ctx) { return ctx.mk.CLOUD_VM !== 'full-vm'; },
      impact: function (m) { m.securityScore -= 5; },
      guidedFix: {
        conceptTag: 'Cloud Virtual Machine vs Container Rental',
        lessonId: 'ai-serving',
        plainEnglish: 'GPU drivers live inside the Linux kernel. Renting a Full VM lets Kubernetes install NVIDIA drivers; shared container rentals lock the kernel.',
        key: 'CLOUD_VM',
        value: 'full-vm'
      }
    },
    {
      id: 'e1-bill',
      eraIdx: 1,
      file: 'Makefile',
      ownerNpc: 'priya',
      severity: 'warn',
      title: 'No 50 EUR cloud billing circuit breaker',
      detail: 'Set BILLING_ALERT_EUR=50 in Makefile to prevent idle spend.',
      symptom: 'Idle sandbox GPUs can silently run all weekend with zero automated spend alerts.',
      why: 'An unguarded cloud GPU rental wastes your entire monthly sandbox budget overnight; a 50 EUR circuit breaker stops surprise bills early.',
      check: function (ctx) {
        var b = parseFloat(ctx.mk.BILLING_ALERT_EUR) || 0;
        return b <= 0 || b > 100;
      },
      impact: function (m) { m.monthlyBurnEur += 450; },
      guidedFix: {
        conceptTag: 'Cost Circuit Breaker',
        lessonId: 'ai-serving',
        plainEnglish: 'Set an automatic 50 EUR spend warning in Makefile so a forgotten cloud GPU never surprises you with an overnight bill.',
        key: 'BILLING_ALERT_EUR',
        value: '50'
      }
    },
    {
      id: 'e1-folders',
      eraIdx: 1,
      file: 'Makefile',
      ownerNpc: 'maya',
      severity: 'warn',
      title: 'Missing 5-folder structure + notes log',
      detail: 'Set REPO_FOLDERS=5-folders-notes in Makefile.',
      symptom: 'Application code, Kubernetes YAML, benchmarks, and post-mortem notes are mixed into flat scripts.',
      why: 'Separating apps/, platform/, bench/, runbooks/, and notes/ lets GitOps tools deploy cleanly while keeping incident runbooks easy to find.',
      check: function (ctx) { return ctx.mk.REPO_FOLDERS !== '5-folders-notes'; },
      guidedFix: {
        conceptTag: 'Repository Layout',
        lessonId: 'git-makefile',
        plainEnglish: 'Organize code into 5 clean folders (apps/, platform/, bench/, runbooks/, notes/) so deployment tools and incident docs stay separate.',
        key: 'REPO_FOLDERS',
        value: '5-folders-notes'
      }
    },
    {
      id: 'e1-digest',
      eraIdx: 1,
      file: 'apps/proxy/Dockerfile',
      ownerNpc: 'lukas',
      severity: 'warn',
      title: 'Mutable base image tag without sha256 digest',
      detail: 'Pin BASE_IMAGE to a full 64-hex sha256 digest (e.g. ' + PINNED_BASE_IMAGE + ').',
      symptom: 'Container rebuilds silently pull a different Python base OS when upstream pushes new tags.',
      why: 'Mutable tags can introduce breaking library changes overnight; pinning a sha256 digest guarantees bit-identical container builds.',
      check: function (ctx) { return !SHA256_DIGEST_RE.test(String(ctx.df.BASE_IMAGE || '')); },
      impact: function (m) { m.securityScore -= 8; },
      guidedFix: {
        conceptTag: 'Docker Digest Pinning',
        lessonId: 'docker',
        plainEnglish: 'Pin an immutable sha256 fingerprint on python:3.12-slim so container builds never silently change dependencies next month.',
        key: 'BASE_IMAGE',
        value: PINNED_BASE_IMAGE
      }
    },
    {
      id: 'e1-nonroot',
      eraIdx: 1,
      file: 'apps/proxy/Dockerfile',
      ownerNpc: 'lukas',
      severity: 'warn',
      title: 'Proxy container runs as root UID 0',
      detail: 'Set RUN_USER=10001 in apps/proxy/Dockerfile.',
      symptom: 'The FastAPI proxy process runs inside containers with root UID 0 privileges.',
      why: 'If an SSRF or dependency bug compromises the proxy while running as root, attackers gain full UID 0 container permissions instead of hitting a sandboxed UID 10001 user.',
      check: function (ctx) { return ctx.df.RUN_USER === 'root' || !ctx.df.RUN_USER; },
      impact: function (m) { m.securityScore -= 10; },
      guidedFix: {
        conceptTag: 'Container Non-Root Security',
        lessonId: 'docker',
        plainEnglish: 'Run the proxy container as regular guest UID 10001 instead of admin UID 0 (root) so bugs cannot take over container privileges.',
        key: 'RUN_USER',
        value: '10001'
      }
    },
    {
      id: 'e1-pid1',
      eraIdx: 1,
      file: 'apps/proxy/Dockerfile',
      ownerNpc: 'maya',
      severity: 'crit',
      title: 'Shell PID 1 ignores SIGTERM during drains',
      detail: 'Set ENTRYPOINT_FORM=exec so uvicorn receives SIGTERM cleanly.',
      symptom: 'Active SSE user streams get severed with errors every time a rolling deploy replaces proxy pods.',
      why: 'Shell-form entrypoints launch /bin/sh -c as PID 1, which drops Linux SIGTERM signals during Kubernetes drains until kubelet hard-kills connections at 30s with SIGKILL.',
      check: function (ctx) { return ctx.df.ENTRYPOINT_FORM !== 'exec'; },
      impact: function (m) { m.errorRatePct += 0.8; },
      guidedFix: {
        conceptTag: 'Linux PID 1 & Graceful Stop',
        lessonId: 'docker',
        plainEnglish: 'Use exec form instead of a shell wrapper so Kubernetes shutdown signals reach Python/uvicorn cleanly without cutting user chats.',
        key: 'ENTRYPOINT_FORM',
        value: 'exec'
      }
    },
    {
      id: 'e1-fd',
      eraIdx: 1,
      file: 'apps/proxy/Dockerfile',
      ownerNpc: 'maya',
      severity: 'crit',
      title: 'FD limit stuck at 1024 causing EMFILE crashes',
      detail: 'Raise NOFILE_SOFT_LIMIT=65536 in apps/proxy/Dockerfile (entrypoint ulimit -n, then exec).',
      symptom: 'Concurrent streaming connections start crashing with EMFILE Too many open files under ~500 users.',
      why: 'Each SSE request holds two file descriptors (inbound client + upstream backend socket), exhausting the soft limit of 1024 the container inherits from containerd (hard limit 524288) long before memory runs out. Kubernetes has no nofile field in the Pod spec, so entrypoint.sh runs ulimit -n 65536 and then exec uvicorn.',
      check: function (ctx) { return (parseInt(ctx.df.NOFILE_SOFT_LIMIT, 10) || 0) < 65536; },
      impact: function (m) { m.errorRatePct += 1.4; m.ttftMs += 190; },
      guidedFix: {
        conceptTag: 'Open Socket Limits (EMFILE)',
        lessonId: 'docker',
        plainEnglish: 'Every streaming chat uses 2 Linux file descriptors (sockets). Have the entrypoint raise the soft limit from 1024 to 65536 (NOFILE_SOFT_LIMIT) so 500+ users never hit Too many open files.',
        key: 'NOFILE_SOFT_LIMIT',
        value: '65536'
      }
    },
    {
      id: 'e1-sse',
      eraIdx: 1,
      file: 'apps/proxy/Dockerfile',
      ownerNpc: 'elena',
      severity: 'warn',
      title: 'SSE streams drop on idle 60s reverse proxies',
      detail: 'Set SSE_KEEPALIVE_SEC=15 so clients stay alive.',
      symptom: 'Long model thinking pauses cause load balancers to drop streaming responses at 60 seconds.',
      why: 'Reverse proxies close idle TCP streams with zero bytes flowing; emitting lightweight SSE comment heartbeats every 15s resets the idle timer.',
      check: function (ctx) {
        var s = parseInt(ctx.df.SSE_KEEPALIVE_SEC, 10) || 0;
        return s <= 0 || s > 25;
      },
      impact: function (m) { m.errorRatePct += 0.4; },
      guidedFix: {
        conceptTag: 'SSE Streaming Heartbeat',
        lessonId: 'ai-serving',
        plainEnglish: 'Send a silent keep-alive pulse every 15 seconds while the AI thinks so load balancers do not hang up idle connections at 60s.',
        key: 'SSE_KEEPALIVE_SEC',
        value: '15'
      }
    },
    {
      id: 'e1-cgroup',
      eraIdx: 2,
      file: 'platform/k8s/deployment.yaml',
      ownerNpc: 'maya',
      severity: 'crit',
      title: 'CPU cgroup throttling (uvicorn workers > CPU limit)',
      detail: 'Raise cpu_limit_cores >= 4 and keep proxy_workers <= cpu_limit_cores in platform/k8s/deployment.yaml.',
      symptom: 'Token proxy responses stall even though total host CPU looks underutilized.',
      why: 'When 8 uvicorn workers (WEB_CONCURRENCY) share a 1-core resources.limits.cpu (cgroup cpu.max), they burn the quota early in each 100ms period and the kernel CFS bandwidth limiter throttles them.',
      check: function (ctx) { return !withinThreshold('cpu_limit_cores', ctx.cpuLimitCores) || ctx.proxyWorkers > ctx.cpuLimitCores; },
      impact: function (m) { m.ttftMs += 310; },
      guidedFix: {
        conceptTag: 'CPU Cgroup Quota vs Threads',
        lessonId: 'docker',
        plainEnglish: 'Give the pod a 4-core CPU limit and run no more uvicorn workers (2) than that, so workers stop fighting over the quota and pausing mid-request.',
        key: 'cpu_limit_cores',
        value: '4',
        extraPatches: [{ key: 'proxy_workers', value: '2' }]
      }
    },
    {
      id: 'e1-startup',
      eraIdx: 2,
      file: 'platform/k8s/deployment.yaml',
      ownerNpc: 'maya',
      severity: 'crit',
      title: 'Startup probe kills slow-loading model containers',
      detail: 'Set startupProbe_sec >= 180 (e.g. 300) in platform/k8s/deployment.yaml.',
      symptom: 'Slow-loading model pods get trapped in CrashLoopBackOff before weights finish loading.',
      why: 'Short liveness probes kill healthy containers during 60-200s model initialization; a long startupProbe gives weights time to load before liveness begins.',
      check: function (ctx) { return (parseInt(ctx.k8s.startupProbe_sec, 10) || 0) < 180; },
      impact: function (m) { m.errorRatePct += 1.1; },
      guidedFix: {
        conceptTag: 'Kubernetes Startup Probe',
        lessonId: 'kubernetes',
        plainEnglish: 'Give Kubernetes 300s (startupProbe_sec: 300) to finish loading heavy AI weights into GPU memory before restarting the pod.',
        key: 'startupProbe_sec',
        value: '300'
      }
    },
    {
      id: 'e1-drain',
      eraIdx: 2,
      file: 'platform/k8s/deployment.yaml',
      ownerNpc: 'maya',
      severity: 'crit',
      title: 'Zero-downtime drain missing preStop + PDB',
      detail: 'Set preStop_sleep_sec >= 10 (15) and pdb_min_available >= 1.',
      symptom: 'Rolling updates return brief 502 Bad Gateway spikes while kube-proxy still routes to terminating pods.',
      why: 'Endpoints removal propagates asynchronously across nodes; a preStop sleep (10-15s) plus PodDisruptionBudget (minAvailable >= 1) keeps old pods serving until traffic shifts.',
      check: function (ctx) {
        return !withinThreshold('preStop_sleep_sec', ctx.k8s.preStop_sleep_sec) || (parseInt(ctx.k8s.pdb_min_available, 10) || 0) < 1;
      },
      impact: function (m) { m.errorRatePct += 0.7; },
      guidedFix: {
        conceptTag: 'Zero-Downtime Rolling Drain',
        lessonId: 'kubernetes',
        plainEnglish: 'Add a 15s preStop wait plus PodDisruptionBudget (min 1 ready pod) so upgrades finish old requests before pulling the plug.',
        key: 'preStop_sleep_sec',
        value: '15',
        extraPatches: [{ key: 'pdb_min_available', value: '1' }]
      }
    },
    {
      id: 'e1-keda',
      eraIdx: 2,
      file: 'platform/k8s/deployment.yaml',
      ownerNpc: 'maya',
      severity: 'warn',
      title: 'CPU HPA ignores GPU queue & KV saturation',
      detail: 'Switch autoscaler: keda-inflight in platform/k8s/deployment.yaml.',
      symptom: 'Requests queue behind saturated inference servers while CPU-based autoscaling refuses to scale out.',
      why: 'IO-bound LLM proxies sit around ~14% CPU while GPU KV caches fill up; scaling via KEDA on inflight_requests reacts immediately to real queue pressure.',
      check: function (ctx) { return ctx.k8s.autoscaler !== 'keda-inflight'; },
      impact: function (m) { m.ttftMs += 110; },
      guidedFix: {
        conceptTag: 'Queue-Aware KEDA Autoscaling',
        lessonId: 'kubernetes',
        plainEnglish: 'Scale replicas by real waiting requests (keda-inflight) rather than slow CPU percentages.',
        key: 'autoscaler',
        value: 'keda-inflight'
      }
    },
    {
      id: 'e1-gwapi',
      eraIdx: 2,
      file: 'platform/k8s/deployment.yaml',
      ownerNpc: 'maya',
      severity: 'warn',
      title: 'Retiring Ingress NGINX still wired at edge',
      detail: 'Set ingress: gateway-api in platform/k8s/deployment.yaml.',
      symptom: 'Edge traffic still relies on retiring Ingress NGINX annotations with fragile timeout support.',
      why: 'Kubernetes Gateway API gives vendor-neutral HTTRoute streaming timeouts, traffic splitting, and explicit policy attachments needed for AI inference routes.',
      check: function (ctx) { return ctx.k8s.ingress !== 'gateway-api'; },
      guidedFix: {
        conceptTag: 'Kubernetes Gateway API',
        lessonId: 'kubernetes',
        plainEnglish: 'Upgrade from legacy Ingress NGINX to modern Kubernetes Gateway API for safe traffic routing.',
        key: 'ingress',
        value: 'gateway-api'
      }
    },
    {
      id: 'e1-cilium',
      eraIdx: 2,
      file: 'platform/k8s/deployment.yaml',
      ownerNpc: 'lukas',
      severity: 'warn',
      title: 'Namespace wide open without Cilium NetworkPolicy',
      detail: 'Enforce network_policy: cilium-default-deny.',
      symptom: 'Any compromised pod in the cluster can talk directly to internal admin APIs and metadata endpoints.',
      why: 'Kubernetes allows all pod-to-pod traffic by default; Cilium default-deny NetworkPolicies block lateral movement and unauthorized egress.',
      check: function (ctx) { return ctx.k8s.network_policy !== 'cilium-default-deny'; },
      impact: function (m) { m.securityScore -= 15; },
      guidedFix: {
        conceptTag: 'Network Policy Firewall',
        lessonId: 'kubernetes',
        plainEnglish: 'Turn on cilium-default-deny so only approved services can talk to your internal pods and GPU nodes.',
        key: 'network_policy',
        value: 'cilium-default-deny'
      }
    },
    {
      id: 'e1-argocd',
      eraIdx: 2,
      file: 'platform/k8s/deployment.yaml',
      ownerNpc: 'maya',
      severity: 'warn',
      title: 'Cluster drift risk from manual kubectl applies',
      detail: 'Set gitops_sync: argocd in platform/k8s/deployment.yaml.',
      symptom: 'Hotfixes applied via manual kubectl apply leave cluster state out of sync with Git.',
      why: 'Manual cluster changes vanish on rebuild or block teammates; Argo CD continuously reconciles cluster state directly from your Git repository.',
      check: function (ctx) { return ctx.k8s.gitops_sync !== 'argocd'; },
      guidedFix: {
        conceptTag: 'GitOps Continuous Sync (Argo CD)',
        lessonId: 'git-makefile',
        plainEnglish: 'Let Argo CD watch your Git repo and sync Kubernetes automatically so nobody makes undocumented manual changes.',
        key: 'gitops_sync',
        value: 'argocd'
      }
    },

    // ---- ERA 2 RULES (Capacity Math, GPU Isolation, vLLM + llm-d + ModelCar) ----
    {
      id: 'e2-quant',
      eraIdx: 3,
      file: 'platform/gpu/fleet.yaml',
      ownerNpc: 'devon',
      severity: 'crit',
      title: '8B BF16 overflows 24 GB L4 concurrency budget',
      plainEnglish: 'Unquantized 16-bit weights take up most of the L4 card memory, leaving almost no room for user conversations. Quantize the L4 deployment to 4-bit weights so ~60 users at 4k context (~30 at 8k) fit comfortably.',
      detail: 'Quantize 8B L4 deployment to int4 (~30 users at 4k) + fp8 KV cache (~60 users at 4k, ~30 at 8k).',
      symptom: 'Llama-3 BF16 weights leave almost zero VRAM for KV cache, bottlenecking an L4 card to a handful of concurrent users.',
      why: 'A 24 GB L4 (22.35 GiB, ~20.1 GiB usable at 0.9) loses ~15 GiB to unquantized BF16 weights; INT4 shrinks weights to ~3.7 GiB, leaving ~14.9 GiB for KV: ~60 concurrent users at 4k (~30 at 8k) with FP8 KV.',
      check: function (ctx) { return ctx.gpu.l4_quantization !== 'int4' && ctx.gpu.l4_quantization !== 'fp8'; },
      impact: function (m) { m.kvCachePct += 42; m.ttftMs += 420; },
      fixPatches: [{ key: 'l4_quantization', value: 'int4' }]
    },
    {
      id: 'e2-kvfp8',
      eraIdx: 3,
      file: 'platform/gpu/fleet.yaml',
      ownerNpc: 'devon',
      severity: 'warn',
      title: 'FP16 KV cache halves L4 concurrent context capacity',
      plainEnglish: 'Storing conversation history in 16-bit precision uses twice the GPU memory per token. Switch the KV cache format to 8-bit floating point to double concurrent users.',
      detail: 'Set kv_cache_dtype: fp8 to double concurrency on 24 GB L4.',
      symptom: 'Concurrent 8k context sessions exhaust GPU VRAM at half the L4 target capacity.',
      why: 'KV cache memory scales linearly with token count and dtype precision; switching kv_cache_dtype from FP16 to FP8 halves bytes per token and doubles user concurrency.',
      check: function (ctx) { return ctx.gpu.kv_cache_dtype !== 'fp8'; },
      impact: function (m) { m.kvCachePct += 18; },
      fixPatches: [{ key: 'kv_cache_dtype', value: 'fp8' }]
    },
    {
      id: 'e2-mig',
      eraIdx: 3,
      file: 'platform/gpu/fleet.yaml',
      ownerNpc: 'lukas',
      severity: 'crit',
      title: 'Time-sliced GPUs propagate single-tenant OOM faults',
      plainEnglish: 'Sharing a GPU without hardware partitioning lets one crashing tenant take down everyone else. Enable hardware MIG or whole-GPU isolation on the H100 pool, and give each tenant whole GPUs on the L4 pool.',
      detail: 'Isolate production pools in platform/gpu/fleet.yaml: gpu_isolation: mig or whole (H100 pool) AND l4_isolation: whole (L4 pool).',
      symptom: 'A memory spike in one research pod crashes co-located tenant inference workloads on the same GPU.',
      why: 'Time-slicing and basic MPS share one GPU fault domain; hardware MIG partitions SM compute and HBM memory per slice so one tenant cannot starve or crash another. L4 has no MIG (MIG needs A100/H100/H200/Blackwell), so the L4 pool must use whole GPUs per tenant.',
      check: function (ctx) {
        var h100 = ctx.gpu.gpu_isolation === 'mig' || ctx.gpu.gpu_isolation === 'whole';
        return !h100 || ctx.gpu.l4_isolation !== 'whole';
      },
      impact: function (m) { m.securityScore -= 12; m.errorRatePct += 0.6; },
      fixPatches: [{ key: 'gpu_isolation', value: 'mig' }, { key: 'l4_isolation', value: 'whole' }]
    },
    {
      id: 'e2-gfd',
      eraIdx: 3,
      file: 'platform/gpu/fleet.yaml',
      ownerNpc: 'maya',
      severity: 'warn',
      title: 'Unpinned CUDA/driver images drift on node upgrades',
      plainEnglish: 'Letting GPU host drivers auto-update causes subtle runtime mismatches across cluster nodes. Pin both the driver discovery and CUDA versions to one tested release.',
      detail: 'Set driver_pin: gfd-cuda-pinned.',
      symptom: 'Mixed CUDA and driver minor versions across worker nodes cause sporadic kernel mismatch failures.',
      why: 'Auto-updating host drivers breaks running inference containers; pinning GFD and CUDA images ensures deterministic GPU runtime compatibility across nodes.',
      check: function (ctx) { return ctx.gpu.driver_pin !== 'gfd-cuda-pinned'; },
      fixPatches: [{ key: 'driver_pin', value: 'gfd-cuda-pinned' }]
    },
    {
      id: 'e2-sm',
      eraIdx: 3,
      file: 'platform/gpu/fleet.yaml',
      ownerNpc: 'priya',
      severity: 'warn',
      title: 'GPU-Util hides 1,728 EUR idle weekend nodes',
      plainEnglish: 'Basic utilization metrics report a GPU as busy even when most compute cores sit idle. Alert on active streaming-multiprocessor usage and power draw instead to spot wasted spend.',
      detail: 'Monitor sm-active (DCGM_FI_DEV_SM_ACTIVE) + power instead of gpu-util.',
      symptom: 'Weekend monitoring reports 98% gpu-util while Finance pays 1,728 EUR for completely idle GPUs.',
      why: 'gpu-util only measures whether any single kernel touched the GPU, not how busy SMs are; DCGM SM_ACTIVE plus board power exposes idle wasted reservations.',
      check: function (ctx) { return ctx.gpu.dcgm_alert_metric !== 'sm-active'; },
      impact: function (m) { m.smActivePct = 28; m.monthlyBurnEur += 1728; },
      fixPatches: [{ key: 'dcgm_alert_metric', value: 'sm-active' }]
    },
    {
      id: 'e2-xid79',
      eraIdx: 3,
      file: 'platform/gpu/fleet.yaml',
      ownerNpc: 'maya',
      severity: 'crit',
      title: 'XID 79 bus faults are ignored by scheduler',
      plainEnglish: 'When a GPU drops off the PCIe bus with XID 79, Kubernetes keeps sending pods to it unless health checks taint the node automatically. Enable auto-tainting on XID 79 faults.',
      detail: 'Set xid79_action: auto-taint in platform/gpu/fleet.yaml.',
      symptom: 'Kubernetes keeps scheduling fresh pods onto broken GPU-2, failing every request immediately.',
      why: 'NVRM XID 79 means the GPU fell off the PCIe/NVLink bus; auto-tainting (plus cordoning the node) stops the scheduler from sending traffic into dead hardware. The GPU Operator does not taint on its own: DCGM health checks feed node-problem-detector (or similar automation), which applies the taint.',
      check: function (ctx) { return ctx.gpu.xid79_action !== 'auto-taint'; },
      impact: function (m) { m.errorRatePct += 0.9; },
      fixPatches: [{ key: 'xid79_action', value: 'auto-taint' }]
    },
    {
      id: 'e2-vllm',
      eraIdx: 3,
      file: 'platform/gpu/fleet.yaml',
      ownerNpc: 'elena',
      severity: 'crit',
      title: 'Prefix cache busted by token-0 timestamp or prefill budget starved',
      plainEnglish: 'A dynamic timestamp at the start of every prompt invalidates prefix caching, and a tiny prefill token budget stretches long prompts into many slow steps. Put static prompt text first and raise the batched prefill budget.',
      detail: 'Set prompt_layout: static-first and max_num_batched_tokens: 2048 (or more).',
      symptom: 'First-token latency spikes over 300ms: every request re-prefills the 3,000-token system prompt, and long prompts crawl through 256-token prefill steps.',
      why: 'vLLM V1 keeps prefix caching and chunked prefill on by default, but a cache hit needs an identical prefix from token 0, so a leading timestamp misses every time; and a 256-token max_num_batched_tokens budget splits a 3,000-token prefill into 12 steps.',
      check: function (ctx) { return ctx.gpu.prompt_layout !== 'static-first' || (parseInt(ctx.gpu.max_num_batched_tokens, 10) || 0) < 2048; },
      impact: function (m) { m.ttftMs += 300; },
      fixPatches: [{ key: 'prompt_layout', value: 'static-first' }, { key: 'max_num_batched_tokens', value: '2048' }]
    },
    {
      id: 'e2-llmd',
      eraIdx: 3,
      file: 'platform/gpu/fleet.yaml',
      ownerNpc: 'maya',
      severity: 'crit',
      title: 'Round-robin router misses warm KV blocks',
      plainEnglish: 'Blind round-robin routing sends repeated system prompts to pods with cold caches. Switch to KV-aware inference pool routing so requests hit pods already holding warm KV blocks.',
      detail: 'Switch routing_pool: llmd-kv-aware (InferencePool from the Gateway API Inference Extension, scored by llm-d).',
      symptom: 'Round-robin routing sends repeated system prompts to cold pods, throwing away cached KV state.',
      why: 'An InferencePool (Gateway API Inference Extension) with llm-d\'s KV-aware scheduler on top steers matching prompt prefixes straight to the pod already holding those warm KV cache pages in GPU memory.',
      check: function (ctx) { return ctx.gpu.routing_pool !== 'llmd-kv-aware'; },
      impact: function (m) { m.ttftMs += 240; },
      fixPatches: [{ key: 'routing_pool', value: 'llmd-kv-aware' }]
    },
    {
      id: 'e2-modelcar',
      eraIdx: 3,
      file: 'platform/gpu/fleet.yaml',
      ownerNpc: 'maya',
      severity: 'warn',
      title: 'Uncached Hub weight downloads take 210-360s cold starts',
      plainEnglish: 'Downloading multi-gigabyte model weights from the internet on every pod scale-up causes 3-6 minute cold starts. Pre-stage weights on host NVMe via a ModelCar DaemonSet.',
      detail: 'Set weight_loader: modelcar-daemonset for <40s OCI pre-pull.',
      symptom: 'Autoscaling new GPU pods takes 3 to 6 minutes downloading multi-gigabyte weights over the network.',
      why: 'Cold hub pulls bottleneck on internet bandwidth during traffic spikes; ModelCar DaemonSets pre-stage OCI weight images on host NVMe so pods boot in under 40s.',
      check: function (ctx) { return ctx.gpu.weight_loader !== 'modelcar-daemonset'; },
      impact: function (m) { m.ttftMs += 130; },
      fixPatches: [{ key: 'weight_loader', value: 'modelcar-daemonset' }]
    },

    // ---- ERA 3 RULES (Training Kueue/QLoRA/Young/MLflow & 30-Team AI Gateway) ----
    {
      id: 'e3-kueue',
      eraIdx: 4,
      file: 'platform/train/kueue-mlflow.yaml',
      ownerNpc: 'devon',
      severity: 'crit',
      title: 'Partial BestEffort workers deadlock NCCL over GPUs',
      plainEnglish: 'Multi-GPU training hangs if only some workers get scheduled. Use Kueue gang scheduling so all workers start together or wait cleanly.',
      detail: 'Set queue_scheduler: kueue-gang with cohort preemption.',
      symptom: 'Multi-GPU training jobs reserve partial GPUs and hang indefinitely waiting for missing peer workers.',
      why: 'All-or-nothing NCCL collectives deadlock unless every gang worker starts together; Kueue gang scheduling admits full jobs atomically and preempts cleanly by cohort.',
      check: function (ctx) { return ctx.trn.queue_scheduler !== 'kueue-gang'; },
      impact: function (m) { m.smActivePct = Math.min(m.smActivePct, 32); m.monthlyBurnEur += 2400; },
      fixPatches: [{ key: 'queue_scheduler', value: 'kueue-gang' }]
    },
    {
      id: 'e3-qlora',
      eraIdx: 4,
      file: 'platform/train/kueue-mlflow.yaml',
      ownerNpc: 'devon',
      severity: 'warn',
      title: 'Full-weight tuning wastes 128 GB Adam state vs 13.6M LoRA',
      plainEnglish: 'Full fine-tuning burns huge optimizer memory for small domain tweaks. Use FSDP QLoRA so only lightweight LoRA adapters are trained.',
      detail: 'Use finetune_method: fsdp-qlora for multi-adapter serving.',
      symptom: 'Full-parameter fine-tuning burns 128 GB of optimizer VRAM state for a tiny domain adaptation.',
      why: 'FSDP QLoRA freezes quantized base weights and trains only ~13.6M LoRA adapter parameters, cutting optimizer memory sharply while letting serving pods hot-swap adapters.',
      check: function (ctx) { return ctx.trn.finetune_method !== 'fsdp-qlora'; },
      impact: function (m) { m.monthlyBurnEur += 1900; },
      fixPatches: [{ key: 'finetune_method', value: 'fsdp-qlora' }]
    },
    {
      id: 'e3-young',
      eraIdx: 4,
      file: 'platform/train/kueue-mlflow.yaml',
      ownerNpc: 'devon',
      severity: 'warn',
      title: 'Non-Young / unsafe checkpoints lose hours on spot reclaim',
      plainEnglish: 'Spot GPU reclaims can kill a training run at any moment. Checkpoint at the Young optimal interval (~54 min, 45-65 min) and write atomically so saves never corrupt.',
      detail: 'Set checkpoint_interval_min to the Young optimum 54m (range 45-65) and checkpoint_write: atomic-last3.',
      symptom: 'Preemptible spot reclaims wipe out 4 to 6 hours of training progress or leave corrupt checkpoints.',
      why: 'Young optimal checkpoint interval (~54m from sqrt(2*t*M)) balances save overhead against lost work, while atomic writes prevent half-written files on sudden termination.',
      check: function (ctx) {
        return !withinThreshold('checkpoint_interval_min', ctx.trn.checkpoint_interval_min) || ctx.trn.checkpoint_write !== 'atomic-last3';
      },
      impact: function (m) { m.monthlyBurnEur += 1200; },
      fixPatches: [{ key: 'checkpoint_interval_min', value: '54' }, { key: 'checkpoint_write', value: 'atomic-last3' }]
    },
    {
      id: 'e3-template',
      eraIdx: 4,
      file: 'platform/train/kueue-mlflow.yaml',
      ownerNpc: 'devon',
      severity: 'crit',
      title: 'Training/serving chat_template mismatch corrupts outputs',
      plainEnglish: 'If serving uses a different chat template than training, the model emits broken role tokens. Pin the exact MLflow artifact template SHA.',
      detail: 'Pin chat_template_pin: mlflow-sha-pin before PR promotion.',
      symptom: 'Fine-tuned models output raw role tokens or ignore stop markers in production chat.',
      why: 'Training and serving with mismatched tokenizer chat templates breaks prompt framing; pinning the exact MLflow artifact SHA keeps tokenization identical end to end.',
      check: function (ctx) { return ctx.trn.chat_template_pin !== 'mlflow-sha-pin'; },
      impact: function (m) { m.errorRatePct += 1.2; },
      fixPatches: [{ key: 'chat_template_pin', value: 'mlflow-sha-pin' }]
    },
    {
      id: 'e3-dbbuf',
      eraIdx: 5,
      file: 'platform/llmops/gateway.yaml',
      ownerNpc: 'elena',
      severity: 'crit',
      title: 'Synchronous usage DB locks stall streaming chat paths',
      plainEnglish: 'Writing token usage synchronously to Postgres blocks live chat responses. Buffer telemetry writes asynchronously off the request path.',
      detail: 'Set gateway_usage_db: async-buffer in platform/llmops/gateway.yaml.',
      symptom: 'Token billing writes lock database connections, adding 260ms of jitter to live streaming replies.',
      why: 'Synchronous SQL inserts put Postgres contention on the critical response path; async-buffered telemetry decouples usage metering from user-facing latency.',
      check: function (ctx) { return ctx.gw.gateway_usage_db !== 'async-buffer'; },
      impact: function (m) { m.ttftMs += 260; m.errorRatePct += 0.7; },
      fixPatches: [{ key: 'gateway_usage_db', value: 'async-buffer' }]
    },
    {
      id: 'e3-evals',
      eraIdx: 5,
      file: 'platform/llmops/gateway.yaml',
      ownerNpc: 'devon',
      severity: 'warn',
      title: 'Low-power unpaired CI evals miss -3% prompt regressions',
      plainEnglish: 'Small unpaired eval suites hide real 3-point drops in noise (~2,000 unpaired needed). Run at least 686 paired cases on identical prompts, which detects a 3-point drop when the discordant flip rate stays low.',
      detail: 'Require >= 686 (690) paired CI eval cases in platform/llmops/gateway.yaml.',
      symptom: 'Unpaired 200-sample CI eval runs hide real -3% model regressions inside +/-4.2% statistical noise.',
      why: 'Power math: ~686 unpaired cases per version detect a 5-pt drop (90% -> 85%); a 3-pt drop needs ~2,000 unpaired. Pairing both versions on identical prompts (McNemar) lets 690 cases catch a 3-pt drop only if <= ~8% of cases flip between versions (the discordant rate).',
      check: function (ctx) {
        var evalCases = parseInt(ctx.gw.ci_eval_cases, 10) || 0;
        return evalCases < 686 || ctx.gw.ci_eval_mode !== 'paired';
      },
      impact: function (m) { m.auditScore -= 10; },
      fixPatches: [{ key: 'ci_eval_cases', value: '690' }, { key: 'ci_eval_mode', value: 'paired' }]
    },
    {
      id: 'e3-rail',
      eraIdx: 5,
      file: 'platform/llmops/gateway.yaml',
      ownerNpc: 'elena',
      severity: 'crit',
      title: 'Full-response safety buffering destroys <1s streaming TTFT',
      plainEnglish: 'Holding the entire answer before running safety checks adds seconds to first-token latency. Moderate incrementally in ~400ms streaming chunks.',
      detail: 'Switch output_guardrail: chunk-400ms (inline rails <= 60ms + async judge).',
      symptom: 'Full-response safety moderation holds every token hostage for ~3 seconds before the user sees a word.',
      why: 'Checking safety incrementally in ~400ms streaming chunks (with fast inline classifiers <= 60ms) preserves sub-second TTFT without giving up content moderation.',
      check: function (ctx) { return ctx.gw.output_guardrail !== 'chunk-400ms'; },
      impact: function (m) { m.ttftMs += 3100; },
      fixPatches: [{ key: 'output_guardrail', value: 'chunk-400ms' }]
    },
    {
      id: 'e3-mcp',
      eraIdx: 5,
      file: 'platform/llmops/gateway.yaml',
      ownerNpc: 'priya',
      severity: 'crit',
      title: 'Unbounded MCP agent loops triple daily token spend',
      plainEnglish: 'Runaway agent tool loops can burn through your token budget in minutes. Cap maximum MCP steps per run and enforce a monthly EUR cap per team.',
      detail: 'Cap mcp_max_steps (4-12) and team_budget_cap_eur (250-400 EUR/mo).',
      symptom: 'Runaway MCP tool-calling loops retry 40 times per prompt, tripling daily token spend.',
      why: 'Agentic workflows can enter infinite retry cycles; hard mcp_max_steps limits plus per-team EUR monthly budget caps contain blast radius per team.',
      check: function (ctx) {
        return !withinThreshold('mcp_max_steps', ctx.gw.mcp_max_steps) || !withinThreshold('team_budget_cap_eur', ctx.gw.team_budget_cap_eur);
      },
      impact: function (m) { m.monthlyBurnEur += 4800; },
      fixPatches: [{ key: 'mcp_max_steps', value: '8' }, { key: 'team_budget_cap_eur', value: '300' }]
    },
    {
      id: 'e3-tenant',
      eraIdx: 5,
      file: 'platform/llmops/gateway.yaml',
      ownerNpc: 'lukas',
      severity: 'crit',
      title: 'Prompt-only semantic cache leaks answers across tenants',
      plainEnglish: 'Caching solely by prompt text lets one team receive another team\'s private answers. Include both tenant and model in the cache key scope.',
      detail: 'Set cache_key_scope: tenant-model-prompt in platform/llmops/gateway.yaml.',
      symptom: 'Team B receives a cached answer generated for Team A because the semantic cache key ignores who asked.',
      why: 'A semantic cache matches similar prompts by embedding, so the tenant (virtual key / team) and model must be part of the key; otherwise one team\'s private context is served to another.',
      check: function (ctx) { return ctx.gw.cache_key_scope !== 'tenant-model-prompt'; },
      impact: function (m) { m.auditScore -= 15; },
      fixPatches: [{ key: 'cache_key_scope', value: 'tenant-model-prompt' }]
    },
    {
      id: 'e3-keys',
      eraIdx: 5,
      file: 'platform/llmops/gateway.yaml',
      ownerNpc: 'lukas',
      severity: 'warn',
      title: 'Leaked or orphaned gateway keys stay valid for days',
      plainEnglish: 'Leaked virtual keys and stale master keys leave the gateway exposed. Revoke virtual keys within one working day (<= 8h) and rotate master keys every 30-90 days.',
      detail: 'Set key_revoke_max_hours <= 8 (one working day) and key_rotation_days 30-90 in platform/llmops/gateway.yaml.',
      symptom: 'A leaver\'s virtual key still works 3 days later and provider master keys have never been rotated.',
      why: 'Virtual keys are revoked per team within one working day of a leak or leaver; provider master keys rotate every 30-90 days with two overlapping keys so no request fails mid-rotation.',
      check: function (ctx) {
        return !withinThreshold('key_revoke_max_hours', ctx.gw.key_revoke_max_hours) || !withinThreshold('key_rotation_days', ctx.gw.key_rotation_days);
      },
      impact: function (m) { m.auditScore -= 8; },
      fixPatches: [{ key: 'key_revoke_max_hours', value: '4' }, { key: 'key_rotation_days', value: '60' }]
    },
    {
      id: 'e3-routing',
      eraIdx: 5,
      file: 'platform/llmops/gateway.yaml',
      ownerNpc: 'elena',
      severity: 'crit',
      title: 'Single-provider routing with request limits fails on outages and 429 storms',
      plainEnglish: 'A single upstream provider outage or noisy neighbor batch job will drop all chat traffic. Configure ordered pre-first-byte fallbacks and per-key token rate limits.',
      detail: 'Set provider_fallback: ordered-before-first-byte and rate_limit_unit: tokens-per-key in platform/llmops/gateway.yaml.',
      symptom: 'One provider 503 fails every chat request, and one team\'s batch job drains the shared TPM quota so every team gets 429.',
      why: 'An ordered fallback list (retried only before the first byte streams) survives a provider outage; per-key token limits that sum below the provider quota stop one tenant from starving the rest.',
      check: function (ctx) { return ctx.gw.provider_fallback !== 'ordered-before-first-byte' || ctx.gw.rate_limit_unit !== 'tokens-per-key'; },
      impact: function (m) { m.errorRatePct += 1.5; },
      fixPatches: [{ key: 'provider_fallback', value: 'ordered-before-first-byte' }, { key: 'rate_limit_unit', value: 'tokens-per-key' }]
    },
    {
      id: 'e3-mcp-auth',
      eraIdx: 5,
      file: 'platform/llmops/gateway.yaml',
      ownerNpc: 'lukas',
      severity: 'crit',
      title: 'Agents call any MCP tool with one shared admin token',
      plainEnglish: 'Giving an agent a shared admin token lets a hijacked prompt hit any downstream API. Enforce a per-agent tool allow-list and short-lived, audience-scoped per-user tokens.',
      detail: 'Set mcp_tool_policy: allow-list and mcp_token_scope: per-user-audience in platform/llmops/gateway.yaml.',
      symptom: 'The support agent can call every registered MCP tool, and each MCP server forwards the same shared admin token to downstream APIs.',
      why: 'Remote MCP servers are OAuth 2.1 resource servers: each must accept only tokens issued for its own audience (RFC 8707) and never pass the client token through. A per-agent tool allow-list plus short-lived per-user tokens keeps a hijacked agent inside one user\'s rights.',
      check: function (ctx) { return ctx.gw.mcp_tool_policy !== 'allow-list' || ctx.gw.mcp_token_scope !== 'per-user-audience'; },
      impact: function (m) { m.auditScore -= 15; },
      fixPatches: [{ key: 'mcp_tool_policy', value: 'allow-list' }, { key: 'mcp_token_scope', value: 'per-user-audience' }]
    },
    {
      id: 'e3-injection',
      eraIdx: 5,
      file: 'platform/llmops/gateway.yaml',
      ownerNpc: 'lukas',
      severity: 'crit',
      title: 'Tool output and RAG chunks reach the agent unchecked',
      plainEnglish: 'Hidden instructions inside fetched web pages or documents can trick agents into leaking data. Scan tool outputs with a classifier and require human approval for risky actions.',
      detail: 'Set tool_output_guard: classifier and risky_tool_approval: human in platform/llmops/gateway.yaml.',
      symptom: 'Hidden instructions in a fetched web page make the agent email customer records to an outside address without anyone approving it.',
      why: 'Indirect prompt injection rides in on tool output and retrieved documents, not the user prompt. Scan that text with a classifier (Prompt Guard 2 / Llama Guard 4) before the model sees it, and require human approval for send, pay, delete and outbound calls.',
      check: function (ctx) { return ctx.gw.tool_output_guard !== 'classifier' || ctx.gw.risky_tool_approval !== 'human'; },
      impact: function (m) { m.auditScore -= 15; },
      fixPatches: [{ key: 'tool_output_guard', value: 'classifier' }, { key: 'risky_tool_approval', value: 'human' }]
    },
    {
      id: 'e3-agent-runtime',
      eraIdx: 5,
      file: 'platform/llmops/gateway.yaml',
      ownerNpc: 'elena',
      severity: 'warn',
      title: 'One hung tool call holds an agent run forever',
      plainEnglish: 'A stalled external tool ties up agent sessions and GPU KV cache indefinitely. Set an explicit per-tool timeout (10-120s) so runs fail or retry cleanly.',
      detail: 'Set agent_tool_timeout_s 10-120 in platform/llmops/gateway.yaml.',
      symptom: 'A slow CRM tool never answers, so agent runs sit open for hours holding sessions and KV cache.',
      why: 'Every tool call needs its own timeout so a run can retry or fail cleanly; durable execution then resumes from the last finished step instead of re-running paid tool calls.',
      check: function (ctx) { return !withinThreshold('agent_tool_timeout_s', ctx.gw.agent_tool_timeout_s); },
      impact: function (m) { m.errorRatePct += 0.5; },
      fixPatches: [{ key: 'agent_tool_timeout_s', value: '30' }]
    },
    {
      id: 'e3-trace-context',
      eraIdx: 5,
      file: 'platform/llmops/gateway.yaml',
      ownerNpc: 'maya',
      severity: 'warn',
      title: 'Gateway drops traceparent, so one request becomes two traces',
      plainEnglish: 'Dropping the W3C traceparent header splits one user request into disconnected app and vLLM traces. Propagate traceparent end to end through the gateway.',
      detail: 'Set trace_context: w3c-traceparent in platform/llmops/gateway.yaml.',
      symptom: 'A slow chat request shows an app trace that ends at the gateway and a separate vLLM trace with a new trace-id, so nobody can tell which hop added the latency.',
      why: 'The W3C traceparent header (00-<trace-id>-<parent-id>-<flags>) must pass app -> gateway -> vLLM so every span, with its gen_ai.* attributes, lands under one trace-id; a gateway that drops or regenerates it splits the trace.',
      check: function (ctx) { return ctx.gw.trace_context !== 'w3c-traceparent'; },
      impact: function (m) { m.auditScore -= 5; },
      fixPatches: [{ key: 'trace_context', value: 'w3c-traceparent' }]
    },
    {
      id: 'e3-eval-gate',
      eraIdx: 5,
      file: 'platform/llmops/gateway.yaml',
      ownerNpc: 'devon',
      severity: 'warn',
      title: 'Eval gate runs on a moving dataset with an uncalibrated judge',
      plainEnglish: 'Unpinned eval sets and uncalibrated LLM judges make CI pass/fail scores meaningless. Pin the eval dataset by content hash and require judge agreement (kappa >= 0.6) with human labels.',
      detail: 'Set eval_dataset_ref: pinned-hash and judge_min_kappa 0.6-1.0 in platform/llmops/gateway.yaml.',
      symptom: 'CI scores jump between runs of the same prompt because the eval set is "latest", and the LLM judge passes changes that human reviewers fail.',
      why: 'Pin the eval dataset by content hash so a score change means the model or prompt changed, and trust an LLM judge only after it agrees with ~100-200 human labels at Cohen kappa >= 0.6; re-calibrate when the judge model or rubric changes.',
      check: function (ctx) { return ctx.gw.eval_dataset_ref !== 'pinned-hash' || !withinThreshold('judge_min_kappa', ctx.gw.judge_min_kappa); },
      impact: function (m) { m.auditScore -= 8; },
      fixPatches: [{ key: 'eval_dataset_ref', value: 'pinned-hash' }, { key: 'judge_min_kappa', value: '0.7' }]
    },
    {
      id: 'e3-rag-hybrid',
      eraIdx: 5,
      file: 'platform/rag/retrieval.yaml',
      ownerNpc: 'devon',
      severity: 'warn',
      title: 'Vector-only retrieval misses exact terms and ranks weakly',
      plainEnglish: 'Pure vector search blurs exact IDs and error codes. Combine BM25 keyword search with vector search and rerank top candidates using a cross-encoder.',
      detail: 'Set retrieval_mode: hybrid-bm25-vector and reranker: cross-encoder in platform/rag/retrieval.yaml.',
      symptom: 'The bot cannot find "policy HR-114" or a product SKU, and the right chunk sits at rank 9 so the answer cites the wrong passage.',
      why: 'Embeddings blur exact tokens such as IDs and error codes, so fuse BM25 with vector search (RRF), then rerank the top 50-100 candidates with a cross-encoder before the top few reach the prompt.',
      check: function (ctx) { return ctx.rag.retrieval_mode !== 'hybrid-bm25-vector' || ctx.rag.reranker !== 'cross-encoder'; },
      impact: function (m) { m.auditScore -= 4; },
      fixPatches: [{ key: 'retrieval_mode', value: 'hybrid-bm25-vector' }, { key: 'reranker', value: 'cross-encoder' }]
    },
    {
      id: 'e3-index-freshness',
      eraIdx: 5,
      file: 'platform/rag/retrieval.yaml',
      ownerNpc: 'devon',
      severity: 'warn',
      title: 'Nightly batch index silently serves last month\'s policy',
      plainEnglish: 'When a nightly batch re-index fails silently, users get outdated answers for weeks. Switch index synchronization to continuous CDC streaming.',
      detail: 'Set index_sync: cdc in platform/rag/retrieval.yaml.',
      symptom: 'The nightly re-index failed three weeks ago with no alert, so the bot keeps citing a policy that was replaced.',
      why: 'Stream changes into the index with CDC and alert on index freshness lag (newest document age vs source), instead of a batch job whose failure nobody sees.',
      check: function (ctx) { return ctx.rag.index_sync !== 'cdc'; },
      impact: function (m) { m.auditScore -= 5; },
      fixPatches: [{ key: 'index_sync', value: 'cdc' }]
    },
    {
      id: 'e3-embed-pin',
      eraIdx: 5,
      file: 'platform/rag/retrieval.yaml',
      ownerNpc: 'maya',
      severity: 'warn',
      title: 'Embedding model can change under the index with no recall check',
      plainEnglish: 'Unpinned embedding aliases silently mix incompatible vector spaces and tank retrieval recall. Pin the exact embedding model version and gate updates on recall@k.',
      detail: 'Set embedding_model_pin: pinned-version and recall_at_k_min 0.8-1.0 in platform/rag/retrieval.yaml.',
      symptom: 'A provider alias moved to a new embedding model with the same dimensions: no error, but queries and stored vectors no longer match and recall@10 collapses.',
      why: 'Pin the exact embedding model version, and on any change build a new index alongside, gate on recall@k over a labelled query set, then switch the alias. Mixed-model vectors fail silently.',
      check: function (ctx) { return ctx.rag.embedding_model_pin !== 'pinned-version' || !withinThreshold('recall_at_k_min', ctx.rag.recall_at_k_min); },
      impact: function (m) { m.auditScore -= 6; },
      fixPatches: [{ key: 'embedding_model_pin', value: 'pinned-version' }, { key: 'recall_at_k_min', value: '0.9' }]
    },
    {
      id: 'e3-rag-acl',
      eraIdx: 5,
      file: 'platform/rag/retrieval.yaml',
      ownerNpc: 'lukas',
      severity: 'warn',
      title: 'Retrieval can return another tenant\'s documents',
      plainEnglish: 'Filtering permissions after top-k search can leak another tenant\'s documents or return empty results. Enforce tenant ACL pre-filtering inside the vector query.',
      detail: 'Set acl_filter: pre-filter-tenant in platform/rag/retrieval.yaml.',
      symptom: 'Tenant A asks a question and a chunk from tenant B\'s contract is in the retrieved context.',
      why: 'Apply the tenant/ACL filter inside the vector search (pre-filter) so no other tenant\'s chunk is ever a candidate; filtering after top-k leaks and also returns too few results.',
      check: function (ctx) { return ctx.rag.acl_filter !== 'pre-filter-tenant'; },
      impact: function (m) { m.auditScore -= 20; },
      fixPatches: [{ key: 'acl_filter', value: 'pre-filter-tenant' }]
    },

    // ---- ERA 4 RULES (FinOps OpenCost, SRE Burn Alerts, Cosign/Kyverno, EU AI Act) ----
    {
      id: 'e4-finops',
      eraIdx: 6,
      file: 'platform/ops/governance.yaml',
      ownerNpc: 'priya',
      severity: function (ctx) { return ctx.minRep > 3 ? 'crit' : 'warn'; },
      title: '34,560 EUR/mo GPU bill inflated by static night replicas & blind billing',
      plainEnglish: 'Keeping peak GPUs running 24/7 with no team chargeback wastes tens of thousands of EUR. Scale down night replicas and enable OpenCost team attribution.',
      detail: 'Schedule min_replicas_night <= 3 (2) and enable cost_attribution: opencost.',
      symptom: 'Keeping 8 peak GPUs hot 24/7 with no team chargeback pushes monthly spend to 34,560 EUR.',
      why: 'Off-peak night traffic needs far fewer replicas, and OpenCost attribution ties every GPU-hour back to product teams so unused capacity gets right-sized.',
      check: function (ctx) { return ctx.minRep > 3 || ctx.gov.cost_attribution !== 'opencost'; },
      impact: function (m, ctx) {
        m.monthlyBurnEur += (ctx.minRep - 2) * 2800 + (ctx.gov.cost_attribution !== 'opencost' ? 3200 : 0);
      },
      fixPatches: [{ key: 'min_replicas_night', value: '2' }, { key: 'cost_attribution', value: 'opencost' }]
    },
    {
      id: 'e4-burn',
      eraIdx: 6,
      file: 'platform/ops/governance.yaml',
      ownerNpc: 'maya',
      severity: 'warn',
      title: 'Broken burn alerts page on 1m noise or downgrade 6x to ticket',
      plainEnglish: 'Single-window alerts page engineers on harmless 1-minute blips while missing slow outages. Use Google SRE multi-window burn rules for both page and ticket thresholds.',
      detail: 'Set page_burn_rule: 14.4x-1h-5m-or-6x-6h-30m and ticket_burn_rule: 3x-24h-2h-or-1x-3d-6h.',
      symptom: 'Engineers get paged at 3 AM for harmless 1-minute spikes while real slow SLO burns go unnoticed.',
      why: 'Google SRE multi-window burn alerts page on (14.4x over 1h AND 5m) OR (6x over 6h AND 30m), and ticket on (3x over 24h AND 2h) OR (1x over 3d AND 6h). The long window proves real budget is gone; the short window proves it is still burning, so alerts fire fast on outages and clear fast after the fix.',
      check: function (ctx) {
        return ctx.gov.page_burn_rule !== '14.4x-1h-5m-or-6x-6h-30m' || ctx.gov.ticket_burn_rule !== '3x-24h-2h-or-1x-3d-6h';
      },
      fixPatches: [{ key: 'page_burn_rule', value: '14.4x-1h-5m-or-6x-6h-30m' }, { key: 'ticket_burn_rule', value: '3x-24h-2h-or-1x-3d-6h' }]
    },
    {
      id: 'e4-supply',
      eraIdx: 6,
      file: 'platform/ops/governance.yaml',
      ownerNpc: 'lukas',
      severity: 'crit',
      title: 'Unsigned pickle (.bin) weights expose cluster to deserialization RCE',
      plainEnglish: 'Legacy pickle model files can run arbitrary Python code on load. Require safe tensor weights and enforce Kyverno + Cosign signature verification at admission.',
      detail: 'Enforce weight_format: safetensors and admission_policy: kyverno-cosign.',
      symptom: 'Unverified pickle (.bin) model files can execute arbitrary Python malware when loaded onto GPU nodes.',
      why: 'PyTorch pickle deserialization runs code during torch.load(); requiring safetensors weights plus Kyverno + Cosign signature checks blocks unsigned tampered artifacts.',
      check: function (ctx) {
        return ctx.gov.weight_format !== 'safetensors' || ctx.gov.admission_policy !== 'kyverno-cosign';
      },
      impact: function (m) { m.securityScore -= 25; },
      fixPatches: [{ key: 'weight_format', value: 'safetensors' }, { key: 'admission_policy', value: 'kyverno-cosign' }]
    },
    {
      id: 'e4-euai',
      eraIdx: 6,
      file: 'platform/ops/governance.yaml',
      ownerNpc: 'lukas',
      severity: 'crit',
      title: 'EU AI Act Art. 26(6) (>=6m logs) or Art. 25 provider check missing',
      plainEnglish: 'High-risk deployer duties (EU AI Act Art. 26(6)) require retaining automatically generated logs for at least 6 months, and Art. 25 requires checking whether branding or substantial modification shifts provider duties onto Kestrel.',
      detail: 'Set audit_retention_months >= 6 and art25_provider_check: true.',
      symptom: 'External compliance auditors flag missing automatic log history for the People team\'s vendor CV-screening system and an unreviewed provider-role check.',
      why: 'Applicant screening is high-risk (EU AI Act Annex III point 4) and Kestrel is its deployer, so Art. 26(6) requires keeping its automatically generated logs >= 6 months (applied to all gateway logs as internal policy), and Art. 25 would make Kestrel the provider of that high-risk system if we put our name on it, substantially modify it, or change its intended purpose (art25_provider_check records that review). Fine-tuned GPAI models are a separate question: GPAI provider duties sit in Art. 53ff, and under the Commission GPAI guidelines a fine-tuner becomes provider of the modified model only if the modification uses more than one third of the original model\'s training compute, with duties limited to the modification. Annex III high-risk duties apply from 2 Dec 2027 (after the adopted Digital Omnibus); the auditors want the controls in place now.',
      check: function (ctx) {
        var retMonths = parseInt(ctx.gov.audit_retention_months, 10) || 0;
        return retMonths < 6 || ctx.gov.art25_provider_check !== 'true';
      },
      impact: function (m) { m.auditScore -= 40; },
      fixPatches: [{ key: 'audit_retention_months', value: '6' }, { key: 'art25_provider_check', value: 'true' }]
    },
    {
      id: 'e4-quality-signals',
      eraIdx: 6,
      file: 'platform/ops/governance.yaml',
      ownerNpc: 'priya',
      severity: 'warn',
      title: 'Cost per token looks fine while tasks quietly fail',
      plainEnglish: 'Cheap tokens mean nothing if users reject the answers. Track cost per successful task alongside feedback and drift instead of raw cost per token.',
      detail: 'Set quality_kpi: cost-per-successful-task in platform/ops/governance.yaml.',
      symptom: 'A cheaper prompt cut cost per token 10%, but thumbs-down doubled and support tickets rose: nobody tracks how many tasks actually succeed.',
      why: 'Offline evals miss production drift. Cost per successful task (spend / tasks that succeeded) moves when quality drops, so track it with the thumbs-down rate and input drift instead of cost per token alone.',
      check: function (ctx) { return ctx.gov.quality_kpi !== 'cost-per-successful-task'; },
      impact: function (m) { m.monthlyBurnEur += 1200; },
      fixPatches: [{ key: 'quality_kpi', value: 'cost-per-successful-task' }]
    },

    // ---- ERA 5 RULES (03:14 ECONNRESET SEV-1, 70B @ 500 = 16 H100s, Fresh Rebuild) ----
    {
      id: 'e5-econnreset',
      eraIdx: 7,
      file: 'platform/gateway/timeouts.yaml',
      ownerNpc: 'maya',
      severity: 'crit',
      title: '0.9% ECONNRESET: gateway idle timeout >= server keepalive (FIN/RST race)',
      plainEnglish: 'When the gateway keeps pooled connections open longer than Uvicorn keeps them alive, it reuses closing sockets and hits TCP RST errors. Keep gateway idle timeout strictly below server keepalive.',
      detail: 'Keep gateway_idle_timeout_sec strictly < uvicorn_keepalive_sec (set 4 < 5s).',
      symptom: 'At 03:14 UTC, 0.9% of gateway traffic fails intermittently with ECONNRESET right during high throughput.',
      why: 'The gateway pools connections for 30s while Uvicorn closes idle sockets at 5s; reusing an about-to-close socket collides with Uvicorn FIN frames and triggers TCP RST. Setting gateway idle timeout to 4s (< 5s) stops the race.',
      check: function (ctx) {
        var gwTo = parseFloat(ctx.tm.gateway_idle_timeout_sec) || 30;
        var srvKa = parseFloat(ctx.tm.uvicorn_keepalive_sec) || 5;
        return gwTo >= srvKa || gwTo <= 0;
      },
      impact: function (m) { m.errorRatePct += 0.9; m.rps = Math.round(m.rps * 0.85); },
      fixPatches: [{ key: 'gateway_idle_timeout_sec', value: '4' }]
    },
    {
      id: 'e5-regtest',
      eraIdx: 7,
      file: 'platform/gateway/timeouts.yaml',
      ownerNpc: 'maya',
      severity: 'warn',
      title: 'Missing automated 10s regression test for keepalive skew',
      plainEnglish: 'Without a soak test in CI, a future config bump can silently reintroduce the keepalive race. Enable the 10-second automated regression test.',
      detail: 'Set regression_test_10s: true in platform/gateway/timeouts.yaml.',
      symptom: 'A future Helm upgrade could silently reintroduce the Gateway-vs-Uvicorn keepalive mismatch.',
      why: 'Running an automated 10s soak test across idle pool boundaries in CI guarantees keepalive configuration drift fails tests before reaching production.',
      check: function (ctx) { return ctx.tm.regression_test_10s !== 'true'; },
      fixPatches: [{ key: 'regression_test_10s', value: 'true' }]
    },
    {
      id: 'e5-14h100',
      eraIdx: 7,
      file: 'platform/gateway/timeouts.yaml',
      ownerNpc: 'priya',
      severity: 'warn',
      title: '70B @ 500 whiteboard sizing off (expected 8 x 2 = 16 H100 GPUs)',
      plainEnglish: 'Executive sizing for 500 concurrent users on 70B needs 8 TP=2 replicas (25% headroom plus N+1 spare), which equals 16 H100 GPUs.',
      detail: 'Size staff_70b_h100_count: 16 (ceil(500 / 100 * 1.25) + 1 = 8 replicas x 2 H100s).',
      symptom: 'Executive capacity sizing for Llama-3-70B @ 500 concurrent users (2,000-token context) has not been validated.',
      why: 'Each TP=2 pair of 80 GB H100s holds 65.8 GiB FP8 weights plus 64.4 GiB KV (~211k tok at 320 KiB/tok, ~105 users by memory). Plan at 100 users/replica: ceil(500 / 100 * 1.25) + 1 = 8 TP=2 replicas (25% headroom + 1 N+1 spare) = 16 H100 GPUs.',
      check: function (ctx) { return parseInt(ctx.tm.staff_70b_h100_count, 10) !== 16; },
      fixPatches: [{ key: 'staff_70b_h100_count', value: '16' }]
    },
    {
      id: 'e5-fresh',
      eraIdx: 7,
      file: 'platform/gateway/timeouts.yaml',
      ownerNpc: 'priya',
      severity: 'warn',
      title: 'Fresh-account portfolio rebuild not yet executed',
      plainEnglish: 'Prove zero hidden manual state exists outside Git by running a clean fresh-account rebuild in the Desk shell once all checks pass.',
      detail: 'Run `make rebuild-fresh` in Desk shell once your stack is green.',
      symptom: 'Your GitOps repository has not been proven to bootstrap cleanly on a brand-new empty cloud account.',
      why: 'Running `make rebuild-fresh` proves zero hidden manual state or snowflake secrets exist outside Git before Staff capstone sign-off.',
      check: function (ctx) { return ctx.tm.fresh_account_rebuilt !== 'true'; },
      fixCmd: 'make rebuild-fresh'
    }
  ];

  var ISSUE_RULE_BY_ID = {};
  ISSUE_RULES.forEach(function (rule) {
    ISSUE_RULE_BY_ID[rule.id] = rule;
  });

  function getIssueRule(id) {
    return ISSUE_RULE_BY_ID[id] || null;
  }

  function getGuidedFix(id) {
    var rule = ISSUE_RULE_BY_ID[id];
    if (!rule || !rule.guidedFix) return null;
    return Object.assign({ file: rule.file }, rule.guidedFix);
  }

  function getGuidedFixesMap() {
    var out = {};
    ISSUE_RULES.forEach(function (rule) {
      if (rule.guidedFix) {
        out[rule.id] = Object.assign({ file: rule.file }, rule.guidedFix);
      }
    });
    return out;
  }

  function buildEvalCtxFromFiles(world, filesMap, eraIdx) {
    var parsed = parseAllFiles(filesMap || {});
    var mk = parsed['Makefile'] || {};
    var df = parsed[DOCKERFILE_PATH] || {};
    var k8s = parsed[DEPLOYMENT_PATH] || {};
    var gpu = parsed['platform/gpu/fleet.yaml'] || {};
    var trn = parsed['platform/train/kueue-mlflow.yaml'] || {};
    var gw = parsed['platform/llmops/gateway.yaml'] || {};
    var gov = parsed['platform/ops/governance.yaml'] || {};
    var tm = parsed['platform/gateway/timeouts.yaml'] || {};
    var rag = parsed['platform/rag/retrieval.yaml'] || {};
    return {
      eraIdx: eraIdx,
      world: world,
      parsed: parsed,
      mk: mk,
      df: df,
      k8s: k8s,
      gpu: gpu,
      trn: trn,
      gw: gw,
      gov: gov,
      rag: rag,
      tm: tm,
      cpuLimitCores: parseFloat(k8s.cpu_limit_cores) || 1,
      proxyWorkers: parseFloat(k8s.proxy_workers) || 8,
      minRep: parseInt(gov.min_replicas_night, 10) || 8
    };
  }

  function getIssueFixPatches(rule) {
    if (!rule) return [];
    if (rule.guidedFix && rule.guidedFix.key) {
      var list = [{ key: rule.guidedFix.key, value: String(rule.guidedFix.value) }];
      if (Array.isArray(rule.guidedFix.extraPatches)) {
        rule.guidedFix.extraPatches.forEach(function (ep) {
          if (ep && ep.key) list.push({ key: ep.key, value: String(ep.value) });
        });
      }
      return list;
    }
    if (Array.isArray(rule.fixPatches)) {
      return rule.fixPatches.map(function (p) { return { key: p.key, value: String(p.value) }; });
    }
    return [];
  }

  function isRuleStillFailingInWorkingTree(world, rule) {
    if (!world || !rule || typeof rule.check !== 'function') return false;
    var workFiles = (world.workingFiles && Object.keys(world.workingFiles).length) ? world.workingFiles : world.files;
    var ctx = buildEvalCtxFromFiles(world, workFiles, world.eraIdx || 0);
    return !!rule.check(ctx);
  }

  function makePipeline(steps, activeIdx) {
    return steps.map(function (label, idx) {
      return {
        label: label,
        status: idx < activeIdx ? 'done' : (idx === activeIdx ? 'now' : 'todo')
      };
    });
  }

  function getDeployNextStep(world, preferredFile) {
    if (!world) return null;
    ensureWorkingTree(world);
    var unapplied = getUnappliedFiles(world);
    var dirtyImg = isImageDirty(world);
    if (!unapplied.length && !dirtyImg) return null;

    var ds = world.deployState || {};
    var argo = isArgoActive(world);
    var useDockerFlow = (preferredFile === DOCKERFILE_PATH && dirtyImg) || (dirtyImg && unapplied.every(function (f) { return f === DOCKERFILE_PATH; }));

    if (useDockerFlow) {
      var builtCur = !!(ds.lastBuild && ds.lastBuild.dockerfile === world.workingFiles[DOCKERFILE_PATH]);
      var pushedCur = builtCur && !!ds.imagePushed && !!ds.lastPushedRef;
      var depKv = parseKeyValues(world.workingFiles[DEPLOYMENT_PATH] || '');
      var bumpedCur = pushedCur && depKv.image === ds.lastPushedRef;
      var pipeLabels = argo
        ? ['Edit Dockerfile', 'docker build', 'docker push', 'Bump image:', 'git add', 'git commit', 'git push']
        : ['Edit Dockerfile', 'docker build', 'docker push', 'Bump image:', 'kubectl apply'];

      if (!builtCur) {
        return {
          phase: 'build',
          isDeployPhase: true,
          file: DOCKERFILE_PATH,
          stepNum: 2,
          totalSteps: pipeLabels.length,
          headline: 'Dockerfile edited — build the container image',
          cmd: 'docker build -t ' + DEFAULT_BUILD_REF + ' .',
          pipeline: makePipeline(pipeLabels, 1)
        };
      }
      if (!pushedCur) {
        return {
          phase: 'push',
          isDeployPhase: true,
          file: DOCKERFILE_PATH,
          stepNum: 3,
          totalSteps: pipeLabels.length,
          headline: 'Image built — push to Container Registry',
          cmd: 'docker push ' + ds.lastBuild.ref,
          pipeline: makePipeline(pipeLabels, 2)
        };
      }
      if (!bumpedCur) {
        return {
          phase: 'bump',
          isDeployPhase: true,
          file: DEPLOYMENT_PATH,
          stepNum: 4,
          totalSteps: pipeLabels.length,
          headline: 'Image pushed — pin new digest in deployment.yaml',
          cmd: 'set ' + DEPLOYMENT_PATH + ' image ' + ds.lastPushedRef,
          pipeline: makePipeline(pipeLabels, 3)
        };
      }
      preferredFile = DEPLOYMENT_PATH;
    }

    var manifestTargets = unapplied.filter(function (f) { return f !== DOCKERFILE_PATH; });
    var targetFile = (preferredFile && manifestTargets.indexOf(preferredFile) !== -1) ? preferredFile : manifestTargets[0];
    if (!targetFile) return null;

    var fromDocker = dirtyImg && targetFile === DEPLOYMENT_PATH;
    if (argo) {
      var argoLabels = fromDocker
        ? ['Edit Dockerfile', 'docker build', 'docker push', 'Bump image:', 'git add', 'git commit', 'git push']
        : ['Edit Config', 'git add .', 'git commit', 'git push'];
      var baseIdx = fromDocker ? 4 : 1;
      var isCommitted = (ds.gitCommitted || []).indexOf(targetFile) !== -1;
      var isStaged = (ds.gitStaged || []).indexOf(targetFile) !== -1;
      if (!isStaged && !isCommitted) {
        return {
          phase: 'git-add',
          isDeployPhase: true,
          file: targetFile,
          stepNum: baseIdx + 1,
          totalSteps: argoLabels.length,
          headline: 'Argo CD active — stage your changes for GitOps',
          cmd: 'git add .',
          pipeline: makePipeline(argoLabels, baseIdx)
        };
      }
      if (isStaged && !isCommitted) {
        return {
          phase: 'git-commit',
          isDeployPhase: true,
          file: targetFile,
          stepNum: baseIdx + 2,
          totalSteps: argoLabels.length,
          headline: 'Changes staged — commit snapshot',
          cmd: 'git commit -m "platform fix"',
          pipeline: makePipeline(argoLabels, baseIdx + 1)
        };
      }
      return {
        phase: 'git-push',
        isDeployPhase: true,
        file: targetFile,
        stepNum: baseIdx + 3,
        totalSteps: argoLabels.length,
        headline: 'Committed — push to origin/main so Argo CD syncs live',
        cmd: 'git push',
        pipeline: makePipeline(argoLabels, baseIdx + 2)
      };
    }

    var stdLabels = fromDocker
      ? ['Edit Dockerfile', 'docker build', 'docker push', 'Bump image:', 'kubectl apply']
      : ['Edit Config', 'kubectl apply'];
    var applyIdx = stdLabels.length - 1;
    return {
      phase: 'apply',
      isDeployPhase: true,
      file: targetFile,
      stepNum: applyIdx + 1,
      totalSteps: stdLabels.length,
      headline: 'Working Tree updated — apply to Live Cluster',
      cmd: 'kubectl apply -f ' + targetFile,
      pipeline: makePipeline(stdLabels, applyIdx)
    };
  }

  function getNextActionForIssue(world, issue) {
    if (!world || !issue) return null;
    var rule = ISSUE_RULE_BY_ID[issue.id] || issue;
    var file = rule.file || issue.file || '';
    var shortFile = file.split('/').pop();
    var inspectCmd = shortFile ? ('cat ' + shortFile) : 'status';

    if (rule.fixCmd) {
      var otherIssues = ((world.metrics && world.metrics.issues) || []).filter(function (it) { return it.id !== rule.id; });
      if (otherIssues.length > 0) {
        return {
          phase: 'blocked',
          isDeployPhase: false,
          file: file,
          inspectCmd: inspectCmd,
          headline: 'Clear the other open issues first, then run ' + rule.fixCmd,
          cmd: 'status',
          pipeline: makePipeline(['Fix Open Issues', rule.fixCmd], 0)
        };
      }
      return {
        phase: 'run',
        isDeployPhase: false,
        file: file,
        inspectCmd: inspectCmd,
        headline: 'All repo checks green — run final fresh-account rebuild',
        cmd: rule.fixCmd,
        pipeline: makePipeline(['Fix Open Issues', rule.fixCmd], 1)
      };
    }

    if (!isRuleStillFailingInWorkingTree(world, rule)) {
      var depStep = getDeployNextStep(world, file);
      if (depStep) {
        depStep.inspectCmd = inspectCmd;
        return depStep;
      }
    }

    var patches = getIssueFixPatches(rule);
    var workKv = parseKeyValues(((world.workingFiles && world.workingFiles[file]) || (world.files && world.files[file])) || '');
    var remaining = patches.filter(function (p) { return String(workKv[p.key] || '') !== String(p.value); });
    var activePatch = remaining[0] || patches[0] || null;
    var cmd = activePatch ? ('set ' + file + ' ' + activePatch.key + ' ' + activePatch.value) : inspectCmd;
    var allEditCmds = patches.map(function (p) { return 'set ' + file + ' ' + p.key + ' ' + p.value; });

    var argo = isArgoActive(world);
    var pipeLabels = file === DOCKERFILE_PATH
      ? (argo
        ? ['Edit Dockerfile', 'docker build', 'docker push', 'Bump image:', 'git add', 'git commit', 'git push']
        : ['Edit Dockerfile', 'docker build', 'docker push', 'Bump image:', 'kubectl apply'])
      : (argo
        ? ['Edit Config', 'git add .', 'git commit', 'git push']
        : ['Edit Config', 'kubectl apply']);

    var donePatches = Math.max(0, patches.length - remaining.length);
    var partTotal = patches.length;
    var partNum = Math.min(partTotal, donePatches + 1);

    return {
      phase: 'edit',
      isDeployPhase: false,
      file: file,
      inspectCmd: inspectCmd,
      headline: partTotal > 1
        ? ('Update ' + shortFile + ' (Part ' + partNum + ' of ' + partTotal + ': ' + activePatch.key + ')')
        : ('Update ' + shortFile + (activePatch ? ' (' + activePatch.key + ')' : '')),
      cmd: cmd,
      allEditCmds: allEditCmds,
      partNum: partNum,
      partTotal: partTotal,
      pipeline: makePipeline(pipeLabels, 0)
    };
  }

  function evaluateWorld(world) {
    var data = getErasData();
    var eraIdx = Math.max(0, Math.min((data.ERAS.length || 8) - 1, world.eraIdx || 0));
    var ctx = buildEvalCtxFromFiles(world, world.files, eraIdx);
    var parsed = ctx.parsed;
    var mk = ctx.mk;
    var df = ctx.df;
    var k8s = ctx.k8s;
    var gpu = ctx.gpu;
    var trn = ctx.trn;
    var gw = ctx.gw;
    var gov = ctx.gov;
    var tm = ctx.tm;
    var rag = ctx.rag;

    var m = {
      ttftMs: 170,
      itlMs: 24,
      rps: 18 + Math.max(0, eraIdx - 1) * 20,
      errorRatePct: 0.0,
      kvCachePct: 38,
      smActivePct: 76,
      gpuUtilPct: 78,
      monthlyBurnEur: eraIdx <= 2 ? 380 : eraIdx === 3 ? 6400 : eraIdx === 4 ? 9600 : eraIdx === 5 ? 12800 : 14400,
      securityScore: 100,
      auditScore: 100
    };

    if (world.topology && (world.topology.burstActiveUntilSec || 0) > (world.simTimeSec || 0)) {
      m.rps = Math.round(m.rps * 1.9);
      m.ttftMs += 85;
      m.kvCachePct += 14;
    }

    var issues = [];
    for (var ri = 0; ri < ISSUE_RULES.length; ri++) {
      var rule = ISSUE_RULES[ri];
      if (rule.eraIdx > eraIdx) continue;
      if (!rule.check(ctx)) continue;
      issues.push({
        id: rule.id,
        eraIdx: rule.eraIdx,
        file: rule.file,
        ownerNpc: rule.ownerNpc,
        severity: typeof rule.severity === 'function' ? rule.severity(ctx) : rule.severity,
        title: rule.title,
        symptom: rule.symptom,
        why: rule.why,
        detail: rule.detail
      });
      if (rule.impact) rule.impact(m, ctx);
    }

    // Active recurring fault impacts
    var activeFaults = world.activeFaults || [];
    for (var fi = 0; fi < activeFaults.length; fi++) {
      var fid = activeFaults[fi].id;
      m.ttftMs += 260;
      m.errorRatePct += 1.4;
      if (fid === 'fault-xid79') m.itlMs += 22;
      if (fid === 'fault-mcp-loop') m.monthlyBurnEur += 3500;
      if (fid === 'fault-pickle-deploy') m.securityScore -= 20;
    }

    // Penalty impacts from physical NPC interceptions
    var penCount = isEra0(world) ? 0 : Object.keys(world.penalties || {}).length;
    if (penCount > 0) {
      m.ttftMs += penCount * 90;
    }

    var kvCachePct = Math.max(12, Math.min(98, Math.round(m.kvCachePct)));
    var securityScore = Math.max(0, Math.min(100, m.securityScore));
    var auditScore = Math.max(0, Math.min(100, m.auditScore));
    var errorRatePct = Number(m.errorRatePct.toFixed(2));
    // Burn rate = observed error rate / allowed error rate (1 - SLO). 1x spends the 30-day budget in exactly 30 days.
    var burnRate = Number((errorRatePct / 100 / (1 - SLO_TARGET)).toFixed(1));

    var criticalCount = issues.filter(function (x) { return x.severity === 'crit'; }).length;
    var warningCount = issues.filter(function (x) { return x.severity === 'warn'; }).length;

    var bg = AIPE.BeginnerGuide;
    var peekSt = (AIPE.State && typeof AIPE.State.peek === 'function') ? AIPE.State.peek() : null;
    var blueprintBonusActive = false;
    var monthlyBurnEur = m.monthlyBurnEur;
    if (bg && typeof bg.getIntegrationForEra === 'function') {
      var intSpec = bg.getIntegrationForEra(eraIdx);
      var cb = world.completedBlueprints || {};
      var bpRec = peekSt && peekSt.blueprintScores && peekSt.blueprintScores[intSpec.blueprintId];
      if (cb[intSpec.blueprintId] || (bpRec && (bpRec.completed || bpRec.bestPct >= 80))) {
        blueprintBonusActive = true;
        monthlyBurnEur = Math.round(monthlyBurnEur * 0.9);
      }
    }

    var eraReadyClean = issues.length === 0 && activeFaults.length === 0 && !world.lockdown;
    var eraReadyDebt = criticalCount === 0 && activeFaults.length === 0 && !world.lockdown;

    return {
      parsed: parsed,
      issues: issues,
      criticalCount: criticalCount,
      warningCount: warningCount,
      blueprintBonusActive: blueprintBonusActive,
      ttftMs: Math.round(m.ttftMs),
      itlMs: Math.round(m.itlMs),
      rps: m.rps,
      errorRatePct: errorRatePct,
      kvCachePct: kvCachePct,
      smActivePct: m.smActivePct,
      gpuUtilPct: Math.min(99, m.gpuUtilPct),
      monthlyBurnEur: Math.round(monthlyBurnEur),
      securityScore: securityScore,
      auditScore: auditScore,
      burnRate: burnRate,
      eraReadyClean: eraReadyClean,
      eraReadyDebt: eraReadyDebt
    };
  }

  function grantMission(world, mission) {
    if (!world || !mission || !mission.id) return false;
    if (!Array.isArray(world.missions)) world.missions = [];
    if (world.missions.some(function (m) { return m.id === mission.id; })) return false;
    world.missions.push({
      id: mission.id,
      scope: mission.scope || 'live',
      kind: mission.kind || 'task',
      padId: mission.padId || '',
      issueId: mission.issueId || '',
      eraIdx: typeof mission.eraIdx === 'number' ? mission.eraIdx : (world.eraIdx || 0),
      targetStation: mission.targetStation || 'desk',
      file: mission.file || '',
      givenBy: mission.givenBy || 'maya',
      title: mission.title || 'Platform Task',
      summary: mission.summary || '',
      givenAtSec: Math.round(world.simTimeSec || 0),
      isNew: true,
      done: false
    });
    return true;
  }

  function recordDialogInbox(world, entry) {
    if (!world || !entry || !entry.text) return false;
    if (!Array.isArray(world.dialogInbox)) world.dialogInbox = [];
    var eid = entry.id || ('dlg-' + Math.round((world.simTimeSec || 0) * 10) + '-' + (world.dialogInbox.length + 1));
    if (world.dialogInbox.some(function (d) { return d.id === eid; })) return false;
    world.dialogInbox.unshift({
      id: eid,
      npcId: entry.npcId || 'maya',
      from: entry.from || 'Maya Lin',
      role: entry.role || '',
      kind: entry.kind || 'chat',
      title: entry.title || 'Message',
      text: entry.text,
      station: entry.station || '',
      file: entry.file || '',
      timeSec: Math.round(world.simTimeSec || 0),
      read: false
    });
    if (world.dialogInbox.length > 60) world.dialogInbox.length = 60;
    world.unreadInboxCount = (world.unreadInboxCount || 0) + 1;
    return true;
  }

  function syncMissionStatuses(world) {
    if (!world || !Array.isArray(world.missions)) return;
    var ab = world.academyBuild || {};
    var m = world.metrics || {};
    var openIssues = {};
    (m.issues || []).forEach(function (i) { openIssues[i.id] = true; });
    (world.activeFaults || []).forEach(function (f) { openIssues[f.id] = true; });
    world.missions.forEach(function (ms) {
      if (ms.scope === 'stage0' && ms.padId) {
        ms.done = !!(ab[ms.padId] && ab[ms.padId].built);
      } else if (ms.scope === 'live') {
        if (ms.kind === 'era-lead') {
          ms.done = !!m.eraReadyClean || (world.eraIdx || 0) > (ms.eraIdx || 0);
        } else if (ms.kind === 'celebrate') {
          ms.done = (world.eraIdx || 0) > (ms.eraIdx || 0) || !!world.endingId;
        } else if (ms.issueId) {
          ms.done = !openIssues[ms.issueId];
        }
      }
    });
  }

  // The open problem that is due again and has waited longest since it was last raised, or since it opened.
  // Ties keep the order of `items`, so earlier Eras come first.
  function pickLongestWaiting(world, items, lastRaisedAt, timing) {
    var now = world.simTimeSec;
    var picked = null;
    var pickedSince = Infinity;
    items.forEach(function (item) {
      var openFor = world.issueTimers[item.id];
      var lastRaised = lastRaisedAt[item.id] || -999;
      if (openFor < timing.firstAfterSec || now - lastRaised < timing.repeatAfterSec) return;
      var waitingSince = Math.max(lastRaised, now - openFor);
      if (waitingSince < pickedSince) {
        picked = item;
        pickedSince = waitingSince;
      }
    });
    return picked;
  }

  // Problem timers stop in Era 0 and beginner safe mode, so the time since each turn stops with them.
  function pauseTurns(world, dt) {
    [world.lastAlertAt, world.lastEscalationAt].forEach(function (raisedAt) {
      Object.keys(raisedAt || {}).forEach(function (id) { raisedAt[id] += dt; });
    });
  }

  function recordBuzzTurn(world, problemId) {
    if (!world.lastAlertAt) world.lastAlertAt = {};
    world.lastAlertAt[problemId] = world.simTimeSec || 0;
  }

  // Keeps the current visit for later when a more urgent one replaces it before the player dismissed it.
  function postponeCurrentVisit(world, urgentIssueId) {
    var current = world.interceptNpc;
    var visits = (world.postponedVisits || []).filter(function (visit) { return visit.issueId !== urgentIssueId; });
    if (current && current.kind === 'celebrate') {
      delete world.proactiveEraCleanNotified[current.eraIdx]; // raised again if the Era is still ready
    } else if (current && current.issueId && current.issueId !== urgentIssueId) {
      visits.push(current);
    }
    world.postponedVisits = visits;
  }

  // Drops postponed visits whose problem was fixed or belongs to another Era.
  function keepOpenPostponedVisits(world, openIds) {
    world.postponedVisits = (world.postponedVisits || []).filter(function (visit) {
      return openIds[visit.issueId] && visit.eraIdx === world.eraIdx;
    });
  }

  // Who walks over about a problem: its owner, or the Era's lead when the owner is not on the Floor in that Era.
  function visitorFor(eraIdx, ownerNpc) {
    var era = getErasData().ERAS[eraIdx];
    return !era || era.activeNpcs.indexOf(ownerNpc) !== -1 ? ownerNpc : era.leadNpc;
  }

  function visitOwner(visit) {
    return visit.ownerNpc || visit.npcId;
  }

  // After a change of Era, or in a save from before F34, the teammate on the way may not be on this Floor.
  function sendVisitorOnFloor(world) {
    var visit = world.interceptNpc;
    if (isEra0(world) || !visit || visit.spoken) return;
    if (visit.kind === 'celebrate' && typeof visit.eraIdx === 'number' && visit.eraIdx !== world.eraIdx) {
      delete world.proactiveEraCleanNotified[visit.eraIdx]; // raised again in that Era
      world.interceptNpc = null;
      return;
    }
    var ownerNpc = visitOwner(visit);
    var visitorNpc = visitorFor(world.eraIdx, ownerNpc);
    if (visitorNpc !== visit.npcId) world.interceptNpc = Object.assign({}, visit, { npcId: visitorNpc, ownerNpc: ownerNpc });
  }

  function queueProactiveApproach(world, req, hooks) {
    if (!world || !req || !req.npcId || isEra0(world)) return false;
    if (!world.proactiveCooldowns) world.proactiveCooldowns = {};
    var nowSec = world.simTimeSec || 0;
    var lastT = world.proactiveCooldowns[req.key] || -999;
    if (!req.force && nowSec - lastT < 55) return false;
    world.proactiveCooldowns[req.key] = nowSec;
    // Every visit counts as the problem's turn, including the immediate ones.
    if (req.issueId) {
      if (!world.lastEscalationAt) world.lastEscalationAt = {};
      world.lastEscalationAt[req.issueId] = nowSec;
    }
    postponeCurrentVisit(world, req.issueId);
    var ownerNpc = visitOwner(req);
    world.interceptNpc = {
      npcId: visitorFor(world.eraIdx, ownerNpc),
      ownerNpc: ownerNpc,
      eraIdx: world.eraIdx,
      kind: req.kind || 'error',
      issueId: req.issueId || '',
      file: req.file || '',
      station: req.station || 'desk',
      reason: req.reason || '',
      symptom: req.symptom || '',
      detail: req.detail || '',
      spoken: false,
      sinceSec: nowSec
    };
    if (hooks && hooks.onIntercept) hooks.onIntercept(world.interceptNpc);
    return true;
  }

  function applyPenalty(world, npcId, issue) {
    if (!world.penalties) world.penalties = {};
    if (world.penalties[npcId]) return;
    var labelMap = {
      maya: 'Deploy Freeze Alert',
      priya: 'GPU Quota Throttled (-25%)',
      lukas: 'Security Admission Blocked',
      devon: 'Model Promotion On Hold',
      elena: 'Feature Launch Escalated'
    };
    world.penalties[npcId] = {
      code: issue.id,
      label: labelMap[npcId] || 'Operational Escalation',
      detail: issue.title
    };
  }

  function clearResolvedPenalties(world, openProblems) {
    if (!world.penalties) return;
    var hasOpenProblem = {};
    openProblems.forEach(function (problem) { hasOpenProblem[problem.ownerNpc] = true; });
    Object.keys(world.penalties).forEach(function (npcId) {
      if (!hasOpenProblem[npcId]) delete world.penalties[npcId];
    });
  }

  // A teammate still on the way turns back when their problem is fixed. An open dialog waits for the player.
  function endFixedVisit(world, openProblems) {
    var visit = world.interceptNpc;
    if (!visit || visit.spoken || !visit.issueId) return;
    if (openProblems.some(function (problem) { return problem.id === visit.issueId; })) return;
    world.interceptNpc = null;
    world.lastGlobalInterceptAt = world.simTimeSec || 0;
  }

  function settleFixedProblems(world, metrics) {
    if (isEra0(world)) return; // Era 0 counts no problems as open, so nothing there shows that one was fixed
    var openProblems = criticalIssues(metrics).concat(world.activeFaults || []);
    clearResolvedPenalties(world, openProblems);
    endFixedVisit(world, openProblems);
  }

  var evalCache = typeof WeakMap === 'function' ? new WeakMap() : null;

  function shallowCopyFiles(files) {
    var out = {};
    var src = files || {};
    var keys = Object.keys(src);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      out[k] = src[k];
    }
    return out;
  }

  function filesMatch(a, b) {
    if (!a || !b) return false;
    var ka = Object.keys(a);
    var kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (var i = 0; i < ka.length; i++) {
      var k = ka[i];
      if (a[k] !== b[k]) return false;
    }
    return true;
  }

  function buildEvalSignature(world) {
    var eraIdx = world.eraIdx || 0;
    var burstOn = (world.topology && (world.topology.burstActiveUntilSec || 0) > (world.simTimeSec || 0)) ? 1 : 0;
    var gpu2Cordoned = (world.topology && world.topology.gpu2Cordoned) ? 1 : 0;
    var faults = world.activeFaults || [];
    var faultSig = '';
    for (var i = 0; i < faults.length; i++) {
      faultSig += (i ? ',' : '') + faults[i].id;
    }
    var penCount = Object.keys(world.penalties || {}).length;
    var tfSig = world.terraform ? JSON.stringify(world.terraform) : '';
    var bpBonus = 0;
    var bg = AIPE.BeginnerGuide;
    if (bg && typeof bg.getIntegrationForEra === 'function') {
      var intSpec = bg.getIntegrationForEra(eraIdx);
      var cb = world.completedBlueprints || {};
      var peekSt = (AIPE.State && typeof AIPE.State.peek === 'function') ? AIPE.State.peek() : null;
      var bpRec = peekSt && peekSt.blueprintScores && peekSt.blueprintScores[intSpec.blueprintId];
      if (cb[intSpec.blueprintId] || (bpRec && (bpRec.completed || bpRec.bestPct >= 80))) {
        bpBonus = 1;
      }
    }
    return [
      eraIdx,
      world.lockdown ? 1 : 0,
      world.evidenceDestroyed ? 1 : 0,
      (world.evidence || []).length,
      burstOn,
      gpu2Cordoned,
      faultSig,
      penCount,
      tfSig,
      bpBonus
    ].join('|');
  }

  function getTickEvaluation(world) {
    if (!evalCache || !world || typeof world !== 'object') {
      return evaluateWorld(world);
    }
    var sig = buildEvalSignature(world);
    var cached = evalCache.get(world);
    if (cached && cached.sig === sig && filesMatch(cached.files, world.files)) {
      return cached.metrics;
    }
    var res = evaluateWorld(world);
    evalCache.set(world, {
      sig: sig,
      files: shallowCopyFiles(world.files),
      metrics: res
    });
    return res;
  }

  function tick(world, dtSec, hooks) {
    if (!world || !world.started) return { changed: false };
    var data = getErasData();
    var simScale = world.hardcoreMode ? Math.max(1, world.simSpeed || 1) : (typeof world.simSpeed === 'number' ? world.simSpeed : 1);
    var rawDt = Math.min(0.1, Math.max(0, dtSec || 0));
    var dt = rawDt * simScale;

    var res = getTickEvaluation(world);
    world.metrics = res;
    if (dt <= 0) return { changed: false, metrics: res };

    world.simTimeSec = (world.simTimeSec || 0) + dt;
    var deploy = world.deployState;
    if (deploy && deploy.driftSince != null && world.simTimeSec - deploy.driftSince >= ARGO_SELF_HEAL_SEC) {
      selfHealDrift(world, hooks);
    }
    world.sessionSpendEur = Number(((world.sessionSpendEur || 0) + (res.monthlyBurnEur / (730 * 3600)) * dt * 20).toFixed(2));

    var changed = false;
    var stateApi = hooks && hooks.stateApi ? hooks.stateApi : AIPE.State;

    // Auto-clear resolved recurring faults
    if (Array.isArray(world.activeFaults) && world.activeFaults.length) {
      for (var i = world.activeFaults.length - 1; i >= 0; i--) {
        var f = world.activeFaults[i];
        var fDef = data.FAULTS.find(function (x) { return x.id === f.id; });
        if (fDef && typeof fDef.isResolved === 'function' && fDef.isResolved(res.parsed, world)) {
          world.activeFaults.splice(i, 1);
          pushNotification(world, {
            severity: 'ok',
            from: 'Platform Guard',
            npcId: f.ownerNpc,
            text: 'Resolved recurring fault: ' + f.title
          });
          if (stateApi && typeof stateApi.adjustTrust === 'function') stateApi.adjustTrust(f.ownerNpc, 3, 'pleased');
          if (stateApi && typeof stateApi.addXp === 'function') stateApi.addXp(35);
          if (hooks && hooks.onResolveFault) hooks.onResolveFault(f);
          changed = true;
        }
      }
      if (changed) {
        res = evaluateWorld(world);
        world.metrics = res;
        if (evalCache) {
          evalCache.set(world, {
            sig: buildEvalSignature(world),
            files: shallowCopyFiles(world.files),
            metrics: res
          });
        }
      }
    }

    settleFixedProblems(world, res);
    sendVisitorOnFloor(world);

    // Beginner Orientation Safe Mode pauses Era-1 escalations & error budget burn until finished
    if (isEra0(world) || (world.beginnerSafeMode && world.eraIdx === 1 && !world.bootcampDone)) {
      pauseTurns(world, dt);
      if (stateApi && typeof stateApi.get === 'function') {
        var safeSt = stateApi.get();
        if (safeSt && safeSt.errorBudget < 100) {
          safeSt.errorBudget = Math.min(100, safeSt.errorBudget + 0.5 * dt);
          safeSt.burnAlert = 'NOMINAL';
        }
      }
      return { changed: changed, metrics: res };
    }

    // Trigger paced recurring faults in Era 2+
    var debtBoost = Math.min(35, ((world.carryOver && world.carryOver.techDebt) || 0) * 0.6);
    var faultInterval = Math.max(60, 120 - debtBoost);
    if (
      (world.eraIdx || 0) >= 2 &&
      !world.lockdown &&
      (!world.activeFaults || world.activeFaults.length === 0) &&
      (world.simTimeSec - (world.lastFaultAtSec || 0)) >= faultInterval
    ) {
      var candidates = data.FAULTS.filter(function (f) {
        return f.minEra <= (world.eraIdx || 0) && !(f.isResolved && f.isResolved(res.parsed, world));
      });
      if (candidates.length > 0) {
        var picked = candidates[(world.faultSeq || 0) % candidates.length];
        world.faultSeq = (world.faultSeq || 0) + 1;
        world.lastFaultAtSec = world.simTimeSec;
        world.activeFaults.push({
          id: picked.id,
          title: picked.title,
          ownerNpc: picked.ownerNpc,
          fileHint: picked.fileHint,
          symptom: picked.symptom,
          shellSymptom: picked.shellSymptom,
          fixHint: picked.fixHint,
          startedAtSec: world.simTimeSec
        });
        pushNotification(world, {
          severity: 'crit',
          from: picked.ownerNpc.toUpperCase(),
          npcId: picked.ownerNpc,
          station: picked.id === 'fault-xid79' ? 'rack' : 'desk',
          text: picked.phoneAlert
        });
        recordBuzzTurn(world, picked.id);
        queueProactiveApproach(world, {
          key: 'fault-' + picked.id,
          force: true,
          npcId: picked.ownerNpc,
          kind: 'fault',
          issueId: picked.id,
          file: picked.fileHint,
          station: picked.id === 'fault-xid79' ? 'rack' : 'desk',
          reason: picked.title,
          symptom: picked.symptom,
          detail: picked.fixHint
        }, hooks);
        if (hooks && hooks.onAlert) hooks.onAlert('crit', picked);
        changed = true;
      }
    }

    // Track unfixed timers & 3-tier Escalation
    if (!world.issueTimers) world.issueTimers = {};
    if (!world.lastAlertAt) world.lastAlertAt = {};
    if (!world.lastEscalationAt) world.lastEscalationAt = {};
    var activeKeys = {};
    var tierItems = res.issues.filter(function (it) { return it.severity === 'crit'; }).map(function (it) {
      return { id: it.id, ownerNpc: it.ownerNpc, title: it.title, symptom: it.symptom, detail: it.why || it.detail, file: it.file, station: 'desk' };
    });
    (world.activeFaults || []).forEach(function (f) {
      tierItems.push({ id: f.id, ownerNpc: f.ownerNpc, title: f.title, symptom: f.symptom, detail: f.fixHint, file: f.fileHint || '', station: 'warroom' });
    });

    tierItems.forEach(function (item) {
      activeKeys[item.id] = true;
      world.issueTimers[item.id] = (world.issueTimers[item.id] || 0) + dt;
    });

    var buzzDue = world.simTimeSec - (world.lastGlobalBuzzAt || -999) >= BUZZ_GAP_SEC;
    var buzzItem = buzzDue ? pickLongestWaiting(world, tierItems, world.lastAlertAt, BUZZ_TIMING) : null;
    if (buzzItem) {
      recordBuzzTurn(world, buzzItem.id);
      world.lastGlobalBuzzAt = world.simTimeSec;
      pushNotification(world, {
        severity: 'warn',
        from: buzzItem.ownerNpc.toUpperCase(),
        npcId: buzzItem.ownerNpc,
        station: buzzItem.station,
        text: buzzItem.title + ' — ' + buzzItem.detail
      });
      if (hooks && hooks.onAlert) hooks.onAlert('warn', buzzItem);
      changed = true;
    }

    // Nobody walks over while a dialog is open.
    var visitDue = !world.interceptNpc && !world.proactiveDialog && world.simTimeSec - (world.lastGlobalInterceptAt || -999) >= VISIT_GAP_SEC;
    keepOpenPostponedVisits(world, activeKeys);
    var returning = visitDue && world.postponedVisits[0];
    if (returning) {
      // Its trust loss and penalty, if any, were applied the first time.
      world.lastGlobalInterceptAt = world.simTimeSec;
      queueProactiveApproach(world, Object.assign({}, returning, { key: returning.issueId, force: true }), hooks);
      changed = true;
    }
    var visitItem = visitDue && !returning ? pickLongestWaiting(world, tierItems, world.lastEscalationAt, VISIT_TIMING) : null;
    if (visitItem) {
      world.lastGlobalInterceptAt = world.simTimeSec;
      applyPenalty(world, visitItem.ownerNpc, visitItem);
      if (stateApi && typeof stateApi.adjustTrust === 'function') stateApi.adjustTrust(visitItem.ownerNpc, -3, 'urgent');
      var visitorNpc = visitorFor(world.eraIdx, visitItem.ownerNpc);
      var errand = visitorNpc === visitItem.ownerNpc ? 'to confront you' : 'for ' + visitItem.ownerNpc.toUpperCase();
      pushNotification(world, {
        severity: 'crit',
        from: 'INTERCEPT · ' + visitItem.ownerNpc.toUpperCase(),
        npcId: visitItem.ownerNpc,
        station: 'npc:' + visitorNpc,
        text: visitorNpc.toUpperCase() + ' is walking over ' + errand + ' about: ' + visitItem.title
      });
      queueProactiveApproach(world, {
        key: visitItem.id,
        force: true,
        npcId: visitItem.ownerNpc,
        kind: 'error',
        issueId: visitItem.id,
        file: visitItem.file || '',
        station: visitItem.station || 'desk',
        reason: visitItem.title,
        symptom: visitItem.symptom,
        detail: visitItem.detail
      }, hooks);
      changed = true;
    }
    Object.keys(world.issueTimers).forEach(function (k) {
      if (!activeKeys[k]) delete world.issueTimers[k];
    });

    if (res.eraReadyClean && !isEra0(world) && !world.endingId && !world.interceptNpc && !world.proactiveDialog) {
      if (!world.proactiveEraCleanNotified) world.proactiveEraCleanNotified = {};
      if (!world.proactiveEraCleanNotified[world.eraIdx]) {
        var curEraObj = data.ERAS[world.eraIdx] || { num: world.eraIdx, leadNpc: 'maya' };
        world.proactiveEraCleanNotified[world.eraIdx] = true;
        queueProactiveApproach(world, {
          key: 'ready-' + world.eraIdx,
          force: true,
          npcId: curEraObj.leadNpc || 'maya',
          kind: 'celebrate',
          station: 'boardroom',
          reason: 'Era ' + curEraObj.num + ' is green and ready to ship!',
          detail: 'Every check passed with zero critical debt. Walk to the Boardroom to sign off.'
        }, hooks);
        changed = true;
      }
    }

    // Error budget continuous drift
    if (stateApi && typeof stateApi.get === 'function') {
      var st = stateApi.get();
      if (res.burnRate > 1.5 && res.criticalCount + (world.activeFaults ? world.activeFaults.length : 0) > 0) {
        var drain = Math.min(0.18, res.burnRate * 0.012) * dt;
        var nextBudget = Math.max(0, st.errorBudget - drain);
        st.errorBudget = nextBudget;
        st.burnAlert = res.burnRate >= 14.4 ? 'FAST_BURN' : res.burnRate >= 6 ? 'SLOW_BURN' : 'NOMINAL';
        if (nextBudget <= 0 && !world.lockdown) {
          world.lockdown = true;
          pushNotification(world, {
            severity: 'crit',
            from: 'SRE LOCKDOWN',
            station: 'warroom',
            text: 'Error budget exhausted (0.0%)! Red Alert Lockdown active — stabilize critical configs or roll back.'
          });
          if (hooks && hooks.onLockdown) hooks.onLockdown();
          changed = true;
        }
      } else if (!world.lockdown && st.errorBudget < 100) {
        st.errorBudget = Math.min(100, st.errorBudget + 0.35 * dt);
        if (st.errorBudget >= 50) st.burnAlert = 'NOMINAL';
      }
    }

    return { changed: changed, metrics: res };
  }

  function criticalIssues(metrics) {
    return metrics.issues.filter(function (issue) { return issue.severity === 'crit'; });
  }

  // The critical problem an edit caused: the first new one in the edited file, or else the first new one.
  function findCausedProblem(before, after, filePath) {
    var alreadyOpen = {};
    criticalIssues(before).forEach(function (issue) { alreadyOpen[issue.id] = true; });
    var caused = criticalIssues(after).filter(function (issue) { return !alreadyOpen[issue.id]; });
    return caused.find(function (issue) { return issue.file === filePath; }) || caused[0] || null;
  }

  function applyConfigEdit(world, filePath, newText, hooks) {
    if (!world || !filePath) return null;
    if (!world.files) world.files = {};
    if (!world.workingFiles) world.workingFiles = clone(world.files);
    var prevMetrics = evaluateWorld(world);
    world.files[filePath] = String(newText || '');
    world.workingFiles[filePath] = String(newText || '');
    var nextMetrics = evaluateWorld(world);
    world.metrics = nextMetrics;
    syncMissionStatuses(world);
    settleFixedProblems(world, nextMetrics);

    var caused = findCausedProblem(prevMetrics, nextMetrics, filePath);
    if (caused) {
      pushNotification(world, {
        severity: 'crit',
        from: caused.ownerNpc.toUpperCase(),
        npcId: caused.ownerNpc,
        station: 'desk',
        text: 'Regression in ' + filePath + ': ' + caused.title
      });
      recordBuzzTurn(world, caused.id);
      queueProactiveApproach(world, {
        key: 'reg-' + caused.id,
        force: true,
        npcId: caused.ownerNpc,
        kind: 'regression',
        issueId: caused.id,
        file: filePath,
        station: 'desk',
        reason: caused.title,
        symptom: caused.symptom,
        detail: caused.why || caused.detail
      }, hooks);
      if (hooks && hooks.onAlert) hooks.onAlert('crit', caused);
    } else if (nextMetrics.criticalCount < prevMetrics.criticalCount) {
      pushNotification(world, {
        severity: 'ok',
        from: 'GitOps Sync',
        text: 'Applied ' + filePath + ' — resolved critical issue! Critical remaining: ' + nextMetrics.criticalCount
      });
    }
    return nextMetrics;
  }

  function patchFileKey(world, filePath, key, val, hooks) {
    var cur = (world.files && world.files[filePath]) || '';
    var updated = setKeyInFile(cur, key, val);
    return applyConfigEdit(world, filePath, updated, hooks);
  }

  function ensureWorkingTree(world) {
    if (!world) return;
    if (!world.files) world.files = {};
    if (!world.workingFiles) world.workingFiles = clone(world.files);
    Object.keys(world.files).forEach(function (f) {
      if (typeof world.workingFiles[f] !== 'string') world.workingFiles[f] = world.files[f];
    });
    if (!world.deployState || typeof world.deployState !== 'object') {
      world.deployState = defaultDeployState();
    }
    if (!Array.isArray(world.deployState.gitStaged)) world.deployState.gitStaged = [];
    if (!Array.isArray(world.deployState.gitCommitted)) world.deployState.gitCommitted = [];
    if (!world.deployState.originFiles || typeof world.deployState.originFiles !== 'object') {
      world.deployState.originFiles = clone(world.files); // origin/main starts equal to the Live Cluster
    }
    if (!world.deployState.registry || typeof world.deployState.registry !== 'object') {
      // The Container Registry already holds the image the Live Cluster runs.
      world.deployState.registry = {};
      var liveRef = parseImageRef(parseKeyValues(world.files[DEPLOYMENT_PATH] || '').image);
      if (liveRef && liveRef.digest) {
        world.deployState.registry[liveRef.digest] = { tag: liveRef.tag, dockerfile: world.files[DOCKERFILE_PATH] || '' };
      }
    }
  }

  // Deterministic 64-hex stand-in for the sha256 of a built image (no crypto needed in a file:/// game).
  function contentDigest(text) {
    var src = String(text || '');
    var out = '';
    for (var seed = 0; seed < 8; seed++) {
      var h = (0x811c9dc5 ^ Math.imul(seed + 1, 0x9e3779b1)) >>> 0;
      for (var i = 0; i < src.length; i++) {
        h ^= src.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
      }
      out += ('0000000' + h.toString(16)).slice(-8);
    }
    return out;
  }

  // 'ghcr.io/kestrel/proxy:v2@sha256:<hex>' -> { repo, tag, digest }; tag or digest may be missing.
  function parseImageRef(ref) {
    var r = String(ref || '').trim();
    if (!r) return null;
    var at = r.indexOf('@sha256:');
    var digest = at === -1 ? null : r.slice(at + 8);
    var name = at === -1 ? r : r.slice(0, at);
    var colon = name.lastIndexOf(':');
    var hasTag = colon > name.lastIndexOf('/');
    return {
      repo: hasTag ? name.slice(0, colon) : name,
      tag: hasTag ? name.slice(colon + 1) : 'latest',
      digest: digest && /^[0-9a-f]{64}$/.test(digest) ? digest : null
    };
  }

  function findRegistryImage(world, ref) {
    var parsed = parseImageRef(ref);
    var reg = world.deployState.registry;
    if (!parsed || parsed.repo !== PROXY_IMAGE_REPO) return null;
    if (parsed.digest) return reg[parsed.digest] || null;
    var hit = null;
    Object.keys(reg).forEach(function (d) { if (reg[d].tag === parsed.tag) hit = reg[d]; });
    return hit;
  }

  function getUnappliedFiles(world) {
    ensureWorkingTree(world);
    return Object.keys(world.workingFiles).filter(function (f) {
      return !/\.tf$/.test(f) && world.workingFiles[f] !== world.files[f]; // terraform files are applied with terraform, not kubectl
    });
  }

  function isImageDirty(world) {
    ensureWorkingTree(world);
    return world.workingFiles[DOCKERFILE_PATH] !== world.files[DOCKERFILE_PATH];
  }

  function getSchema() {
    if (AIPE.FileEditorSchema) return AIPE.FileEditorSchema;
    return typeof require === 'function' ? require('./file-editor-schema.js') : null;
  }

  // The message for a read-only setting (F45), a name the file does not have (F43) or a number outside its limits (F40),
  // or '' when the edit is fine.
  function whyRefused(world, filePath, key, val) {
    var badName = getSchema().getReadOnlyProblem(filePath, key) || getSchema().getNameProblem(filePath, key);
    if (badName) return badName;
    var problem = getSchema().getNumberProblem(filePath, key, val);
    if (!problem) return '';
    ensureWorkingTree(world);
    var kept = parseKeyValues(world.workingFiles[filePath])[key];
    return problem + (kept ? ' Kept ' + kept + '.' : '');
  }

  // Every edit the player makes comes through here, so this is where a read-only setting and a bad name or number are refused.
  function editWorkingFileKey(world, filePath, key, val) {
    ensureWorkingTree(world);
    var refused = whyRefused(world, filePath, key, val);
    if (refused) return { ok: false, reason: refused };
    var cur = world.workingFiles[filePath] || world.files[filePath] || '';
    var updated = setKeyInFile(cur, key, val);
    world.workingFiles[filePath] = updated;
    world.deployState.gitStaged = world.deployState.gitStaged.filter(function (f) { return f !== filePath; });
    world.deployState.gitCommitted = world.deployState.gitCommitted.filter(function (f) { return f !== filePath; });
    if (filePath === DOCKERFILE_PATH) {
      world.deployState.imageBuilt = false;
      world.deployState.imagePushed = false;
    }
    return {
      ok: true,
      filePath: filePath,
      dirty: updated !== world.files[filePath],
      unapplied: getUnappliedFiles(world)
    };
  }

  // Files git sees as changed: the Working Tree differs from the Live Cluster or from origin/main.
  function getGitChangedFiles(world) {
    ensureWorkingTree(world);
    var origin = world.deployState.originFiles;
    return Object.keys(world.workingFiles).filter(function (f) {
      return world.workingFiles[f] !== world.files[f] || (typeof origin[f] === 'string' && world.workingFiles[f] !== origin[f]);
    });
  }

  // Quotes and a leading "./" do not change which file a path names.
  function normalizeRepoPath(path) {
    var typed = String(path || '.').trim();
    var unquoted = typed.replace(/^(["'])(.*)\1$/, '$2');
    if (!unquoted) return typed; // "" names no file, so it must not mean the whole repo
    return unquoted.replace(/^(\.\/)+/, '') || '.';
  }

  function isRepoPattern(path) { return /[*?]/.test(path); }

  // As in a Git path, * also matches a slash, so *.yaml finds files in every folder. Only the last * is ever
  // retried, so a long pattern stays fast; a regular expression would try every combination.
  function matchesPattern(text, pattern) {
    var t = 0;
    var p = 0;
    var lastStar = -1;
    var starEnd = 0;
    while (t < text.length) {
      if (pattern[p] === '*') {
        lastStar = p++;
        starEnd = t;
      } else if (p < pattern.length && (pattern[p] === '?' || pattern[p] === text[t])) {
        p++;
        t++;
      } else if (lastStar !== -1) {
        p = lastStar + 1;
        t = ++starEnd;
      } else {
        return false;
      }
    }
    while (pattern[p] === '*') p++;
    return p === pattern.length;
  }

  // path is a full path, a file name, a folder or a pattern with * or ?.
  function matchesRepoPath(file, path) {
    if (isRepoPattern(path)) return matchesPattern(file, path) || matchesPattern(file.split('/').pop(), path);
    var folder = path.replace(/\/+$/, '') + '/';
    return file === path || file.split('/').pop() === path || file.indexOf(folder) === 0;
  }

  function repoPathExists(world, path) {
    var runbooks = AIPE.WORLD_RUNBOOKS || {};
    return Object.keys(world.files).concat(Object.keys(runbooks)).some(function (f) { return matchesRepoPath(f, path); });
  }

  var EVERY_FILE = ['.', '*', 'all'];

  function splitRepoPaths(target) {
    return String(target || '').trim().split(/\s+/).map(normalizeRepoPath);
  }

  function matchesAnyRepoPath(file, paths) {
    return paths.some(function (p) { return EVERY_FILE.indexOf(p) !== -1 || matchesRepoPath(file, p); });
  }

  // The first path that names nothing in the repo, or undefined when every path exists.
  function findUnknownPath(world, paths) {
    return paths.find(function (p) { return EVERY_FILE.indexOf(p) === -1 && !repoPathExists(world, p); });
  }

  // Git's message for the first path that names nothing in the repo, or '' when every path exists.
  function whyUnknownPath(world, paths) {
    var missing = findUnknownPath(world, paths);
    return missing ? 'fatal: pathspec "' + missing + '" did not match any files (run ls).' : '';
  }

  // target: one or more paths.
  // staged is empty when the target exists but has no changes; note then says so.
  function stageWorkingFiles(world, target) {
    ensureWorkingTree(world);
    var changed = getGitChangedFiles(world);
    var paths = splitRepoPaths(target);
    var unknown = whyUnknownPath(world, paths);
    if (unknown) return { ok: false, reason: unknown };
    if (!changed.length) {
      return { ok: true, staged: [], note: 'Working tree clean — nothing modified to stage.' };
    }
    var matched = changed.filter(function (f) { return matchesAnyRepoPath(f, paths); });
    if (!matched.length) {
      return { ok: true, staged: [], note: 'No modified file matching "' + paths.join(' ') + '" in working tree.' };
    }
    matched.forEach(function (f) {
      if (world.deployState.gitStaged.indexOf(f) === -1) world.deployState.gitStaged.push(f);
    });
    return { ok: true, staged: world.deployState.gitStaged.slice() };
  }

  function commitStagedFiles(world, message) {
    ensureWorkingTree(world);
    if (!world.deployState.gitStaged.length) {
      return { ok: false, reason: 'nothing added to commit (run git add . first)' };
    }
    var files = world.deployState.gitStaged.slice();
    files.forEach(function (f) {
      if (world.deployState.gitCommitted.indexOf(f) === -1) world.deployState.gitCommitted.push(f);
    });
    world.deployState.gitStaged = [];
    var sha = Math.random().toString(16).slice(2, 9).padEnd(7, '0');
    world.deployState.lastCommitSha = sha;
    return { ok: true, sha: sha, message: message || 'platform update', files: files };
  }

  function buildWorkingImage(world, ref) {
    ensureWorkingTree(world);
    var target = parseImageRef(ref || DEFAULT_BUILD_REF);
    var dockerfile = world.workingFiles[DOCKERFILE_PATH] || '';
    var build = {
      ref: target.repo + ':' + target.tag,
      repo: target.repo,
      tag: target.tag,
      digest: contentDigest(dockerfile),
      dockerfile: dockerfile
    };
    world.deployState.lastBuild = build;
    world.deployState.imageBuilt = true;
    world.deployState.imagePushed = false;
    return { ok: true, tag: build.ref, digest: build.digest, dirty: isImageDirty(world) };
  }

  // Only the last build exists locally, so ref must name it.
  function pushWorkingImage(world, ref) {
    ensureWorkingTree(world);
    var build = world.deployState.lastBuild;
    var named = parseImageRef(ref || (build ? build.ref : DEFAULT_BUILD_REF));
    var wanted = named.repo + ':' + named.tag;
    if (!build || wanted !== build.ref) {
      return {
        ok: false,
        reason: 'An image does not exist locally with the tag ' + wanted + '. ' +
          (build ? 'The last build is ' + build.ref + '.' : 'Run docker build -t ' + (named.repo === PROXY_IMAGE_REPO ? wanted : DEFAULT_BUILD_REF) + ' . first.')
      };
    }
    if (build.dockerfile !== world.workingFiles[DOCKERFILE_PATH]) {
      return { ok: false, reason: 'apps/proxy/Dockerfile changed after the last build. Run docker build -t ' + build.ref + ' . again first.' };
    }
    if (build.repo !== PROXY_IMAGE_REPO) {
      return { ok: false, reason: 'requested access to ' + build.repo + ' is denied (push to ' + PROXY_IMAGE_REPO + ').' };
    }
    world.deployState.registry[build.digest] = { tag: build.tag, dockerfile: build.dockerfile };
    world.deployState.imagePushed = true;
    var pinned = build.ref + '@sha256:' + build.digest;
    world.deployState.lastPushedRef = pinned;
    return { ok: true, tag: build.ref, digest: build.digest, ref: pinned };
  }

  // Rolls manifests out to the Live Cluster. A Dockerfile is never applied; the container only changes when
  // deployment.yaml's image: points at another image, which must already be in the Container Registry.
  // source is the file map being rolled out: the Working Tree (kubectl apply) or origin/main (Argo CD).
  function rolloutManifests(world, targets, hooks, source) {
    var from = source || world.workingFiles;
    var manifests = targets.filter(function (f) { return f !== DOCKERFILE_PATH; });
    var nextImage = null;
    if (manifests.indexOf(DEPLOYMENT_PATH) !== -1) {
      var wantRef = parseKeyValues(from[DEPLOYMENT_PATH] || '').image;
      var liveRef = parseKeyValues(world.files[DEPLOYMENT_PATH] || '').image;
      if (wantRef && wantRef !== liveRef) {
        nextImage = findRegistryImage(world, wantRef);
        if (!nextImage) {
          return {
            ok: false,
            errCode: 'ImagePullBackOff',
            reason: 'Failed to pull image "' + wantRef + '": not found in the Container Registry. docker push it first, then bump image: to the digest docker push printed.'
          };
        }
      }
    }
    manifests.forEach(function (f) { applyLiveOnly(world, f, from[f], hooks); });
    if (nextImage) {
      applyLiveOnly(world, DOCKERFILE_PATH, nextImage.dockerfile, hooks);
      if (!isImageDirty(world)) {
        world.deployState.imageBuilt = false;
        world.deployState.imagePushed = false;
      }
    }
    return { ok: true, applied: manifests, imageChanged: !!nextImage };
  }

  // Changes the Live Cluster and leaves the engineer's Working Tree copy as it was.
  function applyLiveOnly(world, filePath, text, hooks) {
    var working = world.workingFiles[filePath];
    applyConfigEdit(world, filePath, text, hooks);
    world.workingFiles[filePath] = working;
  }

  // Marks the Fresh Rebuild Proof in the Live Cluster, the Working Tree and Origin, and keeps edits that are not live
  // or not pushed yet. Without the proof in Origin, the next Argo CD sync would reset it.
  function markFreshRebuild(world, hooks) {
    ensureWorkingTree(world);
    var origin = world.deployState.originFiles;
    var marked = function (text) { return setKeyInFile(text, 'fresh_account_rebuilt', 'true'); };
    applyLiveOnly(world, TIMEOUTS_PATH, marked(world.files[TIMEOUTS_PATH]), hooks);
    world.workingFiles[TIMEOUTS_PATH] = marked(world.workingFiles[TIMEOUTS_PATH]);
    if (typeof origin[TIMEOUTS_PATH] === 'string') origin[TIMEOUTS_PATH] = marked(origin[TIMEOUTS_PATH]);
  }

  function isArgoActive(world) {
    ensureWorkingTree(world);
    var live = parseKeyValues(world.files[DEPLOYMENT_PATH] || '').gitops_sync;
    var origin = parseKeyValues(world.deployState.originFiles[DEPLOYMENT_PATH] || '').gitops_sync;
    return live === 'argocd' && origin === 'argocd';
  }

  function driftedManifests(world, candidates) {
    var origin = world.deployState.originFiles;
    return (candidates || Object.keys(origin)).filter(function (f) {
      return f !== DOCKERFILE_PATH && typeof origin[f] === 'string' && world.files[f] !== origin[f];
    });
  }

  // Argo CD reconciles the Live Cluster to origin/main.
  function syncFromOrigin(world, files, hooks) {
    var targets = driftedManifests(world, files);
    if (!targets.length) return { ok: true, applied: [] };
    return rolloutManifests(world, targets, hooks, world.deployState.originFiles);
  }

  function selfHealDrift(world, hooks) {
    var ds = world.deployState;
    var drifted = driftedManifests(world, ds.driftFiles || []);
    ds.driftSince = null;
    ds.driftFiles = [];
    if (!isArgoActive(world) || !drifted.length) return;
    var res = syncFromOrigin(world, drifted, hooks);
    if (!res.ok || !res.applied.length) return;
    pushNotification(world, {
      severity: 'warn',
      from: 'MAYA',
      npcId: 'maya',
      station: 'desk',
      text: 'Argo CD self-heal reverted ' + res.applied.join(', ') + ' to origin/main. That was drift: a kubectl apply that is not in Git. ' +
        'Your edit is still in the Working Tree; git add, git commit and git push it so Argo CD keeps it.'
    });
  }

  function dockerfileNote(world) {
    return isImageDirty(world)
      ? 'apps/proxy/Dockerfile is not a manifest: ship it with docker build, docker push and a new image: digest in platform/k8s/deployment.yaml.'
      : '';
  }

  // targetSpec: one or more paths. One that is unknown or a Dockerfile applies nothing.
  function applyWorkingFiles(world, targetSpec, hooks) {
    ensureWorkingTree(world);
    var paths = splitRepoPaths(targetSpec);
    var unknown = findUnknownPath(world, paths);
    if (unknown) {
      return { ok: false, errCode: 'PathNotFound', reason: 'error: the path "' + unknown + '" does not exist (run ls).' };
    }
    var dockerfile = paths.find(function (p) { return /Dockerfile$/.test(p); });
    if (dockerfile) {
      return {
        ok: false,
        errCode: 'NotAManifest',
        reason: 'error: unable to decode "' + dockerfile + '": Object \'Kind\' is missing. A Dockerfile is not a Kubernetes manifest: docker build, docker push, then bump image: in platform/k8s/deployment.yaml.'
      };
    }
    var unapplied = getUnappliedFiles(world).filter(function (f) { return f !== DOCKERFILE_PATH; });
    var targets = unapplied.filter(function (f) { return matchesAnyRepoPath(f, paths); });
    if (!targets.length) {
      var idle = isImageDirty(world) ? dockerfileNote(world) : (unapplied.length ? 'No unapplied changes match "' + paths.join(' ') + '".' : 'Live Cluster already matches Working Tree.');
      return { ok: true, applied: [], note: idle };
    }
    var res = rolloutManifests(world, targets, hooks);
    if (!res.ok) return res;
    var note = dockerfileNote(world);
    var drift = isArgoActive(world) ? driftedManifests(world, res.applied) : [];
    if (drift.length) {
      var ds = world.deployState;
      if (ds.driftSince == null) ds.driftSince = world.simTimeSec || 0;
      ds.driftFiles = (ds.driftFiles || []).concat(drift.filter(function (f) { return (ds.driftFiles || []).indexOf(f) === -1; }));
      note = 'Argo CD self-heal will revert ' + drift.join(', ') + ' to origin/main in ~' + ARGO_SELF_HEAL_SEC + 's: commit and push instead.' + (note ? ' ' + note : '');
    }
    return { ok: true, applied: res.applied, imageChanged: res.imageChanged, note: note, metrics: world.metrics };
  }

  function pushGitOps(world, hooks) {
    ensureWorkingTree(world);
    var ds = world.deployState;
    if (!ds.gitCommitted.length) {
      if (ds.gitStaged.length) {
        return { ok: false, reason: 'Changes are staged but not committed. Run git commit -m "..." before git push.' };
      }
      return { ok: false, reason: 'Everything up-to-date (no local commits to push).' };
    }
    var pushed = ds.gitCommitted.slice();
    pushed.forEach(function (f) { ds.originFiles[f] = world.workingFiles[f]; });
    ds.gitCommitted = [];
    if (!isArgoActive(world)) {
      var originArgo = parseKeyValues(ds.originFiles[DEPLOYMENT_PATH] || '').gitops_sync === 'argocd';
      return {
        ok: true,
        synced: false,
        pushed: pushed,
        note: originArgo
          ? 'Pushed to origin/main. Argo CD is in Git but not running on the cluster yet: kubectl apply -f platform/k8s/deployment.yaml once.'
          : 'Pushed to origin/main. Run kubectl apply -f <file> to roll out (or commit gitops_sync: argocd and apply it once for auto-sync).'
      };
    }
    var synced = syncFromOrigin(world, null, hooks);
    if (!synced.ok) {
      return { ok: true, synced: false, pushed: pushed, note: 'Pushed to origin/main, but Argo CD sync failed (' + synced.errCode + '): ' + synced.reason };
    }
    ds.driftSince = null;
    ds.driftFiles = [];
    return { ok: true, synced: true, pushed: pushed, applied: synced.applied, metrics: world.metrics };
  }

  // Puts the Working Tree copy back to the version in the Live Cluster and changes nothing else.
  // Not to Origin: an Era jump does not update Origin, so that would wipe the settings the jump filled in.
  function revertWorkingFile(world, filePath) {
    var ds = world.deployState;
    var hadLocal = world.workingFiles[filePath] !== world.files[filePath];
    var origin = ds.originFiles[filePath];
    var result = {
      filePath: filePath,
      hadLocal: hadLocal,
      wasStaged: hadLocal && ds.gitStaged.indexOf(filePath) !== -1,
      wasCommitted: hadLocal && ds.gitCommitted.indexOf(filePath) !== -1,
      differsFromOrigin: typeof origin === 'string' && world.files[filePath] !== origin
    };
    if (!hadLocal) return result;
    world.workingFiles[filePath] = world.files[filePath];
    ds.gitStaged = ds.gitStaged.filter(function (f) { return f !== filePath; });
    ds.gitCommitted = ds.gitCommitted.filter(function (f) { return f !== filePath; });
    if (filePath === DOCKERFILE_PATH) {
      ds.imageBuilt = false;
      ds.imagePushed = false;
    }
    return result;
  }

  // git checkout -- <paths>: takes the paths git add takes, and a file name in any case.
  // discarded lists the files that had edits; unchanged lists the files named one by one that had none.
  function checkoutWorkingFiles(world, target) {
    ensureWorkingTree(world);
    var files = Object.keys(world.files);
    var paths = splitRepoPaths(target).map(function (p) {
      if (repoPathExists(world, p)) return p;
      var low = p.toLowerCase();
      return files.find(function (f) { return f.toLowerCase() === low || f.split('/').pop().toLowerCase() === low; }) || p;
    });
    var unknown = whyUnknownPath(world, paths);
    if (unknown) return { ok: false, reason: unknown };
    var results = files.filter(function (f) { return matchesAnyRepoPath(f, paths); })
      .map(function (f) { return revertWorkingFile(world, f); });
    return {
      ok: true,
      discarded: results.filter(function (r) { return r.hadLocal; }),
      unchanged: results.filter(function (r) {
        return !r.hadLocal && (paths.indexOf(r.filePath) !== -1 || paths.indexOf(r.filePath.split('/').pop()) !== -1);
      })
    };
  }

  function updateTopology(world, action, payload, hooks) {
    if (!world) return null;
    if (!world.topology) world.topology = defaultTopology();
    if (action === 'cordon-gpu2') {
      world.topology.gpu2Cordoned = !world.topology.gpu2Cordoned;
      if (world.topology.gpu2Cordoned) {
        addEvidence(world, {
          id: 'ev-xid79',
          title: 'GPU-2 XID 79 Tainted',
          source: 'Rack Topology',
          summary: 'Isolated wedged GPU-2 (XID 79 bus fault) via node cordon/taint.'
        });
      }
      world.metrics = evaluateWorld(world);
      return world.metrics;
    }
    if (action === 'load-burst') {
      world.topology.burstActiveUntilSec = (world.simTimeSec || 0) + 12;
      pushNotification(world, {
        severity: 'info',
        from: 'Rack Loadgen',
        station: 'rack',
        text: 'Injected 12s live traffic burst onto Platform Topology!'
      });
      world.metrics = evaluateWorld(world);
      return world.metrics;
    }
    if (action === 'patch-key' && payload && payload.file && payload.key) {
      return patchFileKey(world, payload.file, payload.key, payload.val, hooks);
    }
    return evaluateWorld(world);
  }

  function recoverLockdown(world, stateApi) {
    if (!world) return false;
    var m = evaluateWorld(world);
    if (m.criticalCount > 0 || (world.activeFaults && world.activeFaults.length > 0)) {
      world.metrics = m;
      return false;
    }
    world.lockdown = false;
    world.metrics = evaluateWorld(world);
    var api = stateApi || AIPE.State;
    if (api && typeof api.get === 'function') {
      var st = api.get();
      st.errorBudget = Math.max(35, st.errorBudget || 0);
      st.burnAlert = 'NOMINAL';
    }
    pushNotification(world, {
      severity: 'ok',
      from: 'War Room',
      text: 'Production stabilized! Red Alert Lockdown lifted with 35% recovery error budget.'
    });
    return true;
  }

  function computeEnding(world, trustAvg) {
    var debt = (world.carryOver && world.carryOver.techDebt) || 0;
    var risk = (world.carryOver && world.carryOver.auditRisk) || 0;
    if (risk >= 30 || world.evidenceDestroyed || trustAvg < 52 || debt >= 40) {
      return 'audit-restructuring';
    }
    // A Jumped Career can earn any ending except the top one (ADR-0010).
    if (debt === 0 && risk === 0 && trustAvg >= 72 && !isJumpedCareer(world)) {
      return 'staff-architect';
    }
    return 'firefighter-survivor';
  }

  // The Era is shipped, so nobody needs to say it is ready.
  function endReadyVisit(world) {
    if (world.proactiveDialog && world.proactiveDialog.kind === 'celebrate') dismissProactiveDialog(world);
    if (world.interceptNpc && world.interceptNpc.kind === 'celebrate') world.interceptNpc = null;
  }

  function shipEra(world, mode, hooks) {
    var data = getErasData();
    var m = evaluateWorld(world);
    world.metrics = m;
    var curEra = data.ERAS[world.eraIdx || 0];
    if (!curEra) return { ok: false, reason: 'Invalid Era' };

    var wantClean = mode === 'clean';
    if (wantClean && !m.eraReadyClean) {
      return { ok: false, reason: 'Resolve remaining critical and warning issues first to ship cleanly.' };
    }
    if (!wantClean && !m.eraReadyDebt) {
      return { ok: false, reason: 'Resolve critical reliability blockers & active faults before shipping with tech debt.' };
    }
    endReadyVisit(world);

    if (!world.carryOver) world.carryOver = { techDebt: 0, auditRisk: 0, shortcuts: [], eraOutcomes: {} };
    if (!Array.isArray(world.timelineNodes)) world.timelineNodes = [];
    var snapCopy = clone({
      eraIdx: world.eraIdx,
      files: world.files,
      topology: world.topology,
      carryOver: world.carryOver,
      evidence: world.evidence,
      rank: typeof world.rank === 'number' ? world.rank : legacyRank(world)
    });

    var outcome = wantClean ? 'clean' : 'debt';
    world.carryOver.eraOutcomes[curEra.id] = outcome;

    if (!wantClean) {
      // Charge every unresolved issue up to this Era; one already charged at an earlier debt ship is not charged again.
      m.issues.filter(function (i) {
        return i.eraIdx <= world.eraIdx && world.carryOver.shortcuts.indexOf(i.id) === -1;
      }).forEach(function (i) {
        world.carryOver.techDebt += 10;
        if (i.ownerNpc === 'lukas') world.carryOver.auditRisk += 10;
        world.carryOver.shortcuts.push(i.id);
      });
    }

    var existingIdx = world.timelineNodes.findIndex(function (n) { return n.eraId === curEra.id; });
    var nodeObj = {
      eraIdx: world.eraIdx,
      eraId: curEra.id,
      name: curEra.name,
      outcome: outcome,
      warningCount: m.warningCount,
      snapshot: snapCopy
    };
    if (existingIdx >= 0) world.timelineNodes[existingIdx] = nodeObj;
    else world.timelineNodes.push(nodeObj);

    var stateApi = hooks && hooks.stateApi ? hooks.stateApi : AIPE.State;
    var trustAvg = stateApi && typeof stateApi.getTeamTrust === 'function' ? stateApi.getTeamTrust() : 65;
    var rankBefore = typeof world.rank === 'number' ? world.rank : legacyRank(world);
    world.rank = (world.eraIdx || 0) === 0 ? rankBefore : rankAtEraBoundary(world, trustAvg);
    var rankChange = world.rank !== rankBefore ? { from: rankBefore, to: world.rank } : null;
    if (stateApi && typeof stateApi.addXp === 'function') {
      stateApi.addXp(wantClean ? 180 : 110);
    }
    if (stateApi && typeof stateApi.syncEraCodexUnlocks === 'function') {
      stateApi.syncEraCodexUnlocks();
    }

    if (world.eraIdx < data.ERAS.length - 1) {
      world.eraIdx += 1;
      var nextEra = data.ERAS[world.eraIdx];
      world.activeFaults = [];
      world.issueTimers = {};
      world.lastFaultAtSec = world.simTimeSec || 0;
      world.lastGlobalBuzzAt = world.simTimeSec || 0;
      world.lastGlobalInterceptAt = world.simTimeSec || 0;
      world.metrics = evaluateWorld(world);
      grantMission(world, {
        id: 'm-era-' + nextEra.num + '-lead',
        scope: 'live',
        kind: 'era-lead',
        eraIdx: world.eraIdx,
        targetStation: 'desk',
        givenBy: nextEra.leadNpc,
        title: 'Era ' + nextEra.num + ': ' + nextEra.name,
        summary: nextEra.missionPurpose
      });
      syncMissionStatuses(world);
      pushNotification(world, {
        severity: 'info',
        from: nextEra.leadNpc.toUpperCase(),
        npcId: nextEra.leadNpc,
        station: 'desk',
        text: 'Welcome to Era ' + nextEra.num + ' (' + nextEra.name + '): ' + nextEra.phoneBrief[0]
      });
      return { ok: true, outcome: outcome, nextEra: nextEra, endingId: null, rankChange: rankChange };
    }

    world.endingId = computeEnding(world, trustAvg);
    return { ok: true, outcome: outcome, nextEra: null, endingId: world.endingId, rankChange: rankChange };
  }

  function saveEraSnapshot(world) {
    if (!world) return;
    var data = getErasData();
    var idx = Math.max(0, Math.min((data.ERAS.length || 8) - 1, world.eraIdx || 0));
    var era = data.ERAS[idx] || { id: 'era-' + idx, name: 'Era ' + idx };
    if (!Array.isArray(world.timelineNodes)) world.timelineNodes = [];
    var snap = {
      eraIdx: idx,
      eraId: era.id,
      name: era.name,
      outcome: (world.carryOver && world.carryOver.eraOutcomes && world.carryOver.eraOutcomes[era.id]) || 'active',
      snapshot: {
        files: clone(world.files),
        workingFiles: clone(world.workingFiles || world.files),
        deployState: clone(world.deployState || {}),
        topology: clone(world.topology || defaultTopology()),
        carryOver: clone(world.carryOver),
        rank: typeof world.rank === 'number' ? world.rank : legacyRank(world)
      }
    };
    var existing = world.timelineNodes.findIndex(function (n) { return n.eraIdx === idx; });
    if (existing !== -1) world.timelineNodes[existing] = snap;
    else world.timelineNodes.push(snap);
  }

  // Keys older saves stored that are now derived (inAcademyStage is eraIdx === 0).
  var LEGACY_WORLD_KEYS = ['inAcademyStage'];

  // Older saves kept runtime settings in the Dockerfile. [legacy Dockerfile key, new file, new key].
  var LEGACY_CONTAINER_KEYS = [
    ['ULIMIT_NOFILE', 'apps/proxy/Dockerfile', 'NOFILE_SOFT_LIMIT'],
    ['CPU_QUOTA_CORES', 'platform/k8s/deployment.yaml', 'cpu_limit_cores'],
    ['OMP_NUM_THREADS', 'platform/k8s/deployment.yaml', 'proxy_workers']
  ];
  var MAX_MIGRATION_DEPTH = 8;

  function dropKeyLine(text, key) {
    var re = new RegExp('^\\s*' + key + '\\s*[=:]');
    return String(text || '').split(/\r?\n/).filter(function (ln) { return !re.test(ln); }).join('\n');
  }

  // Moves legacy Dockerfile settings of one file map (files, workingFiles or a snapshot) to where they live now.
  function migrateLegacyFileMap(files) {
    var df = files[DOCKERFILE_PATH];
    if (typeof df !== 'string') return;
    var old = parseKeyValues(df);
    if (typeof files[DEPLOYMENT_PATH] === 'string' && parseKeyValues(files[DEPLOYMENT_PATH]).image === undefined) {
      files[DEPLOYMENT_PATH] = setKeyInFile(files[DEPLOYMENT_PATH], 'image', INITIAL_PROXY_IMAGE);
    }
    LEGACY_CONTAINER_KEYS.forEach(function (m) {
      if (old[m[0]] === undefined) return;
      if (m[1] === DOCKERFILE_PATH) {
        files[DOCKERFILE_PATH] = files[DOCKERFILE_PATH].replace(new RegExp('^(\\s*)' + m[0] + '(?=\\s*=)', 'm'), '$1' + m[2]);
        return;
      }
      files[DOCKERFILE_PATH] = dropKeyLine(files[DOCKERFILE_PATH], m[0]);
      var target = typeof files[m[1]] === 'string' ? files[m[1]] : (getErasData().DEFAULTS[m[1]] || '');
      files[m[1]] = setKeyInFile(target, m[2], old[m[0]]);
    });
  }

  // Walks a save (files, workingFiles, Timeline snapshots, parked branch heads) and migrates every file map.
  function migrateLegacyContainerSettings(node, depth) {
    if (!node || typeof node !== 'object' || (depth || 0) > MAX_MIGRATION_DEPTH) return;
    if (typeof node[DOCKERFILE_PATH] === 'string') migrateLegacyFileMap(node);
    Object.keys(node).forEach(function (k) {
      if (node[k] && typeof node[k] === 'object') migrateLegacyContainerSettings(node[k], (depth || 0) + 1);
    });
  }

  var LEGACY_6_TO_8_MAP = { 0: 0, 1: 1, 2: 3, 3: 4, 4: 6, 5: 7 };

  function mapLegacy6To8EraIdx(oldIdx) {
    var n = parseInt(oldIdx, 10);
    if (!isFinite(n)) return 1;
    if (n <= 0) return 0;
    if (n in LEGACY_6_TO_8_MAP) return LEGACY_6_TO_8_MAP[n];
    return 7;
  }

  function migrateEraOutcomes6To8(outcomes) {
    if (!outcomes || typeof outcomes !== 'object') return {};
    var next = {};
    if (outcomes['era-0']) next['era-0'] = outcomes['era-0'];
    if (outcomes['era-1']) { next['era-1'] = outcomes['era-1']; next['era-2'] = outcomes['era-1']; }
    if (outcomes['era-2']) next['era-3'] = outcomes['era-2'];
    if (outcomes['era-3']) { next['era-4'] = outcomes['era-3']; next['era-5'] = outcomes['era-3']; }
    if (outcomes['era-4']) next['era-6'] = outcomes['era-4'];
    if (outcomes['era-5']) next['era-7'] = outcomes['era-5'];
    return next;
  }

  function migrateJumpedEras6To8(arr) {
    if (!Array.isArray(arr)) return [];
    var seen = {};
    var out = [];
    arr.forEach(function (idx) {
      var mapped = idx === 1 ? [1, 2] : idx === 3 ? [4, 5] : [mapLegacy6To8EraIdx(idx)];
      mapped.forEach(function (m) {
        if (!seen[m]) { seen[m] = true; out.push(m); }
      });
    });
    return out.sort(function (a, b) { return a - b; });
  }

  function migrateTimelineNodes6To8(nodes) {
    if (!Array.isArray(nodes)) return [];
    return nodes.map(function (nd) {
      if (!nd || typeof nd !== 'object') return nd;
      var copy = clone(nd);
      if (typeof copy.eraIdx === 'number') {
        copy.eraIdx = mapLegacy6To8EraIdx(copy.eraIdx);
        copy.eraId = 'era-' + copy.eraIdx;
      }
      if (copy.snapshot && typeof copy.snapshot === 'object') {
        if (typeof copy.snapshot.eraIdx === 'number') {
          copy.snapshot.eraIdx = mapLegacy6To8EraIdx(copy.snapshot.eraIdx);
        }
        if (copy.snapshot.carryOver && copy.snapshot.carryOver.eraOutcomes) {
          copy.snapshot.carryOver.eraOutcomes = migrateEraOutcomes6To8(copy.snapshot.carryOver.eraOutcomes);
        }
      }
      return copy;
    });
  }

  function migrateWorld6To8(w) {
    if (!w || typeof w !== 'object') return w;
    if (typeof w.eraIdx === 'number') w.eraIdx = mapLegacy6To8EraIdx(w.eraIdx);
    if (typeof w.era0ReturnIdx === 'number') w.era0ReturnIdx = mapLegacy6To8EraIdx(w.era0ReturnIdx);
    if (w.carryOver && w.carryOver.eraOutcomes) {
      w.carryOver.eraOutcomes = migrateEraOutcomes6To8(w.carryOver.eraOutcomes);
    }
    if (Array.isArray(w.jumpedEras)) w.jumpedEras = migrateJumpedEras6To8(w.jumpedEras);
    if (Array.isArray(w.timelineNodes)) w.timelineNodes = migrateTimelineNodes6To8(w.timelineNodes);
    if (Array.isArray(w.missions)) {
      w.missions.forEach(function (ms) {
        if (ms && typeof ms.eraIdx === 'number' && ms.scope !== 'stage0') {
          ms.eraIdx = mapLegacy6To8EraIdx(ms.eraIdx);
        }
      });
    }
    if (w.proactiveEraCleanNotified && typeof w.proactiveEraCleanNotified === 'object') {
      var shiftedClean = {};
      Object.keys(w.proactiveEraCleanNotified).forEach(function (k) {
        var ki = parseInt(k, 10);
        shiftedClean[isFinite(ki) ? mapLegacy6To8EraIdx(ki) : k] = w.proactiveEraCleanNotified[k];
      });
      w.proactiveEraCleanNotified = shiftedClean;
    }
    if (w.timeline && Array.isArray(w.timeline.branches)) {
      w.timeline.branches.forEach(function (b) {
        if (!b || typeof b !== 'object') return;
        if (typeof b.forkEraIdx === 'number') b.forkEraIdx = mapLegacy6To8EraIdx(b.forkEraIdx);
        if (Array.isArray(b.nodes)) b.nodes = migrateTimelineNodes6To8(b.nodes);
        if (b.head && b.head.world && typeof b.head.world === 'object') {
          var headVer = parseInt(b.head.world.schemaVersion, 10) || 1;
          if (headVer < 4) {
            migrateWorld6To8(b.head.world);
            b.head.world.schemaVersion = WORLD_SCHEMA_VERSION;
          }
        }
      });
    }
    w.schemaVersion = WORLD_SCHEMA_VERSION;
    return w;
  }

  // Keeps the problem times of a save that the simulation clock could have produced. A damaged one would
  // stop alerts about that problem for good.
  function validTimes(times, nowSec) {
    var valid = {};
    if (!times || typeof times !== 'object') return valid;
    Object.keys(times).forEach(function (problemId) {
      var time = times[problemId];
      if (typeof time === 'number' && time >= 0 && time <= nowSec + CLOCK_ROUNDING_SEC) valid[problemId] = time;
    });
    return valid;
  }

  // Saves from before F34 can hold a delivered visit whose dialog is gone, which would never end.
  function repairSavedVisits(world) {
    var visit = world.interceptNpc;
    if (!visit || typeof visit.npcId !== 'string' || (visit.spoken && !world.proactiveDialog)) world.interceptNpc = null;
    [world.interceptNpc].concat(world.postponedVisits).forEach(function (saved) {
      if (saved && typeof saved.ownerNpc !== 'string') delete saved.ownerNpc;
    });
  }

  function hydrateWorld(rawWorld, hooks) {
    var def = createDefaultWorld();
    if (!rawWorld || typeof rawWorld !== 'object') return def;
    var out = Object.assign({}, def, clone(rawWorld));
    out.started = !!out.started;
    var rawVer = parseInt(rawWorld.schemaVersion, 10) || 1;
    var rawEraIdx = parseInt(out.eraIdx, 10);
    var legacyIndexing = rawVer < 2;
    if (legacyIndexing) {
      var oldIdx = isFinite(rawEraIdx) ? rawEraIdx : 0;
      if (rawWorld.inAcademyStage) {
        rawEraIdx = 0;
        if (out.started && oldIdx + 1 > 1) out.era0ReturnIdx = oldIdx + 1;
      } else {
        rawEraIdx = oldIdx + 1;
      }
    }
    out.eraIdx = Math.max(0, Math.min((getErasData().ERAS.length || 8) - 1, isFinite(rawEraIdx) ? rawEraIdx : def.eraIdx));
    out.simSpeed = (typeof out.simSpeed === 'number' && isFinite(out.simSpeed)) ? out.simSpeed : 1;
    out.hardcoreMode = !!out.hardcoreMode;
    if (out.hardcoreMode && out.simSpeed === 0) out.simSpeed = 1;
    out.freeExplore = !!out.freeExplore;
    out.beginnerSafeMode = !!out.beginnerSafeMode;
    out.bootcampDone = !!out.bootcampDone;
    LEGACY_WORLD_KEYS.forEach(function (k) { delete out[k]; });
    out.lockdown = !!out.lockdown;
    out.evidenceDestroyed = !!out.evidenceDestroyed;
    out.k8sInitStage = typeof out.k8sInitStage === 'number' ? out.k8sInitStage : 0;

    out.files = Object.assign({}, def.files || {}, rawWorld.files || {});
    out.workingFiles = Object.assign({}, out.files, rawWorld.workingFiles || {});
    out.deployState = Object.assign(defaultDeployState(), (rawWorld.deployState && typeof rawWorld.deployState === 'object') ? clone(rawWorld.deployState) : {});
    if (!Array.isArray(out.deployState.gitStaged)) out.deployState.gitStaged = [];
    if (!Array.isArray(out.deployState.gitCommitted)) out.deployState.gitCommitted = [];
    if (!out.deployState.originFiles || typeof out.deployState.originFiles !== 'object') out.deployState.originFiles = clone(out.files);

    out.topology = Object.assign(defaultTopology(), (rawWorld.topology && typeof rawWorld.topology === 'object') ? rawWorld.topology : {});
    out.carryOver = Object.assign({}, def.carryOver || {}, (rawWorld.carryOver && typeof rawWorld.carryOver === 'object') ? clone(rawWorld.carryOver) : {});
    if (!Array.isArray(out.carryOver.shortcuts)) out.carryOver.shortcuts = [];
    if (!out.carryOver.eraOutcomes || typeof out.carryOver.eraOutcomes !== 'object') out.carryOver.eraOutcomes = {};

    out.bootcampLessons = Object.assign({}, def.bootcampLessons || {}, rawWorld.bootcampLessons || {});
    out.completedBlueprints = Object.assign({}, def.completedBlueprints || {}, rawWorld.completedBlueprints || {});
    out.stage0ActiveBeat = typeof out.stage0ActiveBeat === 'string' ? out.stage0ActiveBeat : null;
    out.stage0BeatLine = typeof out.stage0BeatLine === 'number' ? out.stage0BeatLine : 0;
    out.stage0SeenBeats = Object.assign({}, def.stage0SeenBeats || {}, rawWorld.stage0SeenBeats || {});
    out.stage0ApproachingNpc = typeof out.stage0ApproachingNpc === 'string' ? out.stage0ApproachingNpc : null;
    out.proactiveDialog = out.proactiveDialog && typeof out.proactiveDialog === 'object' ? clone(out.proactiveDialog) : null;
    out.proactiveCooldowns = Object.assign({}, def.proactiveCooldowns || {}, rawWorld.proactiveCooldowns || {});
    out.proactiveEraCleanNotified = Object.assign({}, def.proactiveEraCleanNotified || {}, rawWorld.proactiveEraCleanNotified || {});
    out.lastTerminal = out.lastTerminal && typeof out.lastTerminal === 'object' ? clone(out.lastTerminal) : null;
    out.npcContext = (rawWorld.npcContext && typeof rawWorld.npcContext === 'object') ? clone(rawWorld.npcContext) : {};
    out.npcHistory = (rawWorld.npcHistory && typeof rawWorld.npcHistory === 'object') ? clone(rawWorld.npcHistory) : {};
    out.penalties = (rawWorld.penalties && typeof rawWorld.penalties === 'object') ? clone(rawWorld.penalties) : {};
    out.issueTimers = validTimes(rawWorld.issueTimers, out.simTimeSec);
    out.lastAlertAt = validTimes(rawWorld.lastAlertAt, out.simTimeSec);
    out.lastEscalationAt = validTimes(rawWorld.lastEscalationAt, out.simTimeSec);
    out.lastGlobalBuzzAt = typeof rawWorld.lastGlobalBuzzAt === 'number' ? rawWorld.lastGlobalBuzzAt : -999;
    out.lastGlobalInterceptAt = typeof rawWorld.lastGlobalInterceptAt === 'number' ? rawWorld.lastGlobalInterceptAt : -999;
    out.interceptNpc = out.interceptNpc && typeof out.interceptNpc === 'object' ? clone(out.interceptNpc) : null;
    out.postponedVisits = (Array.isArray(out.postponedVisits) ? out.postponedVisits : []).filter(function (visit) {
      return visit && typeof visit.npcId === 'string' && typeof visit.issueId === 'string';
    });
    out.activeStation = typeof out.activeStation === 'string' ? out.activeStation : null;

    out.missions = Array.isArray(rawWorld.missions) ? clone(rawWorld.missions) : [];
    out.dialogInbox = Array.isArray(rawWorld.dialogInbox) ? clone(rawWorld.dialogInbox) : [];
    out.unreadInboxCount = typeof out.unreadInboxCount === 'number' ? out.unreadInboxCount : 0;
    out.unreadCount = typeof out.unreadCount === 'number' ? out.unreadCount : 0;
    out.activeFaults = Array.isArray(rawWorld.activeFaults) ? clone(rawWorld.activeFaults) : [];
    out.evidence = Array.isArray(rawWorld.evidence) ? clone(rawWorld.evidence) : [];
    out.notifications = Array.isArray(rawWorld.notifications) ? clone(rawWorld.notifications) : [];
    out.timelineNodes = Array.isArray(rawWorld.timelineNodes) ? clone(rawWorld.timelineNodes) : [];
    if (legacyIndexing) {
      out.timelineNodes.forEach(function (n) { if (typeof n.eraIdx === 'number') n.eraIdx += 1; });
      out.missions.forEach(function (ms) { if (typeof ms.eraIdx === 'number' && ms.scope !== 'stage0') ms.eraIdx += 1; });
      var shiftedClean = {};
      Object.keys(out.proactiveEraCleanNotified).forEach(function (k) {
        var ki = parseInt(k, 10);
        shiftedClean[isFinite(ki) ? ki + 1 : k] = out.proactiveEraCleanNotified[k];
      });
      out.proactiveEraCleanNotified = shiftedClean;
    }
    out.rank = typeof rawWorld.rank === 'number' ? rawWorld.rank : legacyRank(out);
    out.jumpedEras = Array.isArray(rawWorld.jumpedEras) ? rawWorld.jumpedEras.filter(function (n) { return typeof n === 'number'; }) : [];
    out.jumpUnapplied = Array.isArray(rawWorld.jumpUnapplied) ? rawWorld.jumpUnapplied.filter(function (f) { return typeof f === 'string'; }) : [];
    out.timeline = (rawWorld.timeline && typeof rawWorld.timeline === 'object') ? clone(rawWorld.timeline) : null;
    ensureTimeline(out);
    if (rawVer < 4) migrateWorld6To8(out);
    out.schemaVersion = WORLD_SCHEMA_VERSION;
    out.eraIdx = Math.max(0, Math.min((getErasData().ERAS.length || 8) - 1, parseInt(out.eraIdx, 10) || 0));
    // Saves from before F33 do not say which Era a visit belongs to. An Era-ready visit is from an earlier Era
    // if this one has not been announced yet.
    [out.interceptNpc, out.proactiveDialog].forEach(function (visit) {
      if (!visit || typeof visit.eraIdx === 'number') return;
      if (visit.kind === 'celebrate' && !out.proactiveEraCleanNotified[out.eraIdx]) return;
      visit.eraIdx = out.eraIdx;
    });
    repairSavedVisits(out);
    migrateLegacyContainerSettings(out, 0);
    out.s0Files = Object.assign({}, def.s0Files || {}, rawWorld.s0Files || {});
    out.s0ToolState = Object.assign({}, def.s0ToolState || {}, rawWorld.s0ToolState || {});
    out.academyBuild = Object.assign({}, def.academyBuild || {}, (rawWorld.academyBuild && typeof rawWorld.academyBuild === 'object') ? clone(rawWorld.academyBuild) : {});
    if (!out.playerPos || typeof out.playerPos.x !== 'number' || typeof out.playerPos.y !== 'number') {
      out.playerPos = { x: 274, y: 265 };
    }

    var bg = getBeginnerGuide(hooks);
    if (bg && Array.isArray(bg.STAGE0_COMPONENTS)) {
      bg.STAGE0_COMPONENTS.forEach(function (comp) {
        var ent = out.academyBuild[comp.id];
        if (ent && Array.isArray(ent.steps) && ent.steps.length !== comp.steps.length) {
          ent.steps = comp.steps.map(function (_, si) {
            return ent.built ? true : !!ent.steps[si];
          });
        }
      });
    }
    out.metrics = evaluateWorld(out);
    return out;
  }

  // During a career, going to Era 0 is a trip: the player returns to the Era they left. New Game starts over.
  function startFloor(world, opts) {
    if (!world) return null;
    var beginner = !!(opts && opts.beginner);
    if (beginner) {
      enterEra0(world, Object.assign({}, opts, { snapshotCurrent: true }));
      world.beginnerSafeMode = true;
      world.simSpeed = 1;
    } else if (world.started && isEra0(world)) {
      graduateEra0(world, opts);
    } else {
      if (world.proactiveDialog) dismissProactiveDialog(world);
      world.started = true;
      world.activeStation = null;
      world.eraIdx = Math.max(1, world.eraIdx || 0);
      world.playerPos = { x: 274, y: 265 };
      skipEra0(world);
      world.metrics = evaluateWorld(world);
    }
    return { beginner: beginner, metrics: world.metrics };
  }

  function enterEra0(world, opts) {
    if (!world) return null;
    if (!isEra0(world) && world.started && (world.eraIdx || 0) > 0) {
      if (opts && opts.snapshotCurrent) saveEraSnapshot(world);
      world.era0ReturnIdx = world.eraIdx;
    }
    if (world.proactiveDialog) dismissProactiveDialog(world);
    var bg = getBeginnerGuide(opts);
    world.started = true;
    world.eraIdx = 0;
    world.activeStation = null;
    world.playerPos = { x: 196, y: 470 };
    var bCount = bg && bg.getStage0Progress ? bg.getStage0Progress(world).builtCount : 0;
    if (bCount === 0 && !(world.stage0SeenBeats && world.stage0SeenBeats.arrival)) {
      world.stage0ActiveBeat = 'arrival';
      world.stage0BeatLine = 0;
      world.stage0ApproachingNpc = 'maya';
    }
    world.metrics = evaluateWorld(world);
    return world.metrics;
  }

  function graduateEra0(world, opts) {
    if (!world) return null;
    var completed = !!(opts && opts.completed);
    var bg = getBeginnerGuide(opts);
    var stateApi = (opts && opts.stateApi) || AIPE.State;
    if (completed) {
      if (!world.bootcampDone && stateApi && typeof stateApi.addXp === 'function') {
        stateApi.addXp(120);
      }
      world.bootcampDone = true;
      if (stateApi && typeof stateApi.syncEraCodexUnlocks === 'function') {
        stateApi.syncEraCodexUnlocks();
      }
    } else {
      skipEra0(world);
    }
    if (isEra0(world)) saveEraSnapshot(world);
    world.beginnerSafeMode = false;
    world.eraIdx = Math.max(1, parseInt(world.era0ReturnIdx, 10) || 1);
    delete world.era0ReturnIdx;
    world.lastGlobalBuzzAt = world.simTimeSec || 0;
    world.lastGlobalInterceptAt = world.simTimeSec || 0;
    if ((world.simSpeed || 0) === 0) world.simSpeed = 1;
    world.activeStation = null;
    world.proactiveDialog = null;
    world.playerPos = { x: 274, y: 265 };
    world.metrics = evaluateWorld(world);
    return { completed: completed, metrics: world.metrics };
  }

  // Skipped Eras (no outcome yet) get the neutral 'skipped' outcome and join world.jumpedEras;
  // Eras the engineer already shipped keep their outcome. No debt or risk is added.
  function markSkippedSpan(world, fromIdx, toIdx) {
    var data = getErasData();
    var skipped = [];
    if (!world.carryOver) world.carryOver = { techDebt: 0, auditRisk: 0, shortcuts: [], eraOutcomes: {} };
    if (!world.carryOver.eraOutcomes) world.carryOver.eraOutcomes = {};
    if (!Array.isArray(world.jumpedEras)) world.jumpedEras = [];
    for (var i = fromIdx; i < toIdx; i++) {
      var era = data.ERAS[i];
      if (!era || world.carryOver.eraOutcomes[era.id]) continue;
      world.carryOver.eraOutcomes[era.id] = 'skipped';
      if (world.jumpedEras.indexOf(i) === -1) world.jumpedEras.push(i);
      skipped.push(i);
    }
    world.jumpedEras.sort(function (a, b) { return a - b; });
    return skipped;
  }

  // ADR-0010 jump rule: one neutral step per skipped Era 1-7 (Era 0 gives none), capped by the
  // ladder for Eras resolved or skipped and never above Senior from jumping. Never lowers Rank.
  function rankAfterJump(world, skippedIdxs) {
    var cur = typeof world.rank === 'number' ? world.rank : legacyRank(world);
    var steps = skippedIdxs.filter(function (i) { return i >= 1; }).length;
    var outcomes = (world.carryOver && world.carryOver.eraOutcomes) || {};
    var prodIds = ['era-1', 'era-2', 'era-3', 'era-4', 'era-5', 'era-6', 'era-7'];
    var resolved = prodIds.filter(function (id) { return !!outcomes[id]; }).length;
    return Math.max(cur, Math.min(cur + steps, rankCapFor(resolved), 2));
  }

  // ADR-0009: skipping Era 0 is the 0->1 jump (fills Era 0's Canonical Stack delta, marks Era 0
  // skipped). An Era 0 already completed is never skipped; Eras already played are not touched.
  function skipEra0(world) {
    if (!world || world.bootcampDone) return;
    fillCanonicalSpan(world, 0, 1);
    markSkippedSpan(world, 0, 1);
  }

  // Ladder cap (ADR-0010, scaled for 7 production Eras per ADR-0012):
  // the highest Rank reachable after this many resolved Eras 1-7.
  function rankCapFor(resolvedCount) {
    if (resolvedCount >= 6) return 3;
    if (resolvedCount >= 4) return 2;
    if (resolvedCount >= 2) return 1;
    return 0;
  }

  // Eras 1-7 resolved as clean or debt (skipped Eras and Era 0 excluded).
  function countPlayedEras(world) {
    var outcomes = (world && world.carryOver && world.carryOver.eraOutcomes) || {};
    return ['era-1', 'era-2', 'era-3', 'era-4', 'era-5', 'era-6', 'era-7'].filter(function (id) {
      return outcomes[id] === 'clean' || outcomes[id] === 'debt';
    }).length;
  }

  // Rank for saves made before Rank was stored: the ladder cap of the Eras actually played.
  function legacyRank(world) {
    return rankCapFor(countPlayedEras(world));
  }

  // ADR-0010 Era boundary rule: one step at most, up to the ladder cap, only while Carry-Over
  // State is healthy after the Era (Staff needs the clean bar). Rank never drops.
  function rankAtEraBoundary(world, trustAvg) {
    var cur = typeof world.rank === 'number' ? world.rank : legacyRank(world);
    var next = cur + 1;
    if (next > rankCapFor(countPlayedEras(world))) return cur;
    var debt = (world.carryOver && world.carryOver.techDebt) || 0;
    var risk = (world.carryOver && world.carryOver.auditRisk) || 0;
    var healthy = next === 3
      ? debt === 0 && risk === 0 && trustAvg >= 72
      : debt <= 20 && risk <= 10 && trustAvg >= 60;
    return healthy ? next : cur;
  }

  function isJumpedCareer(world) {
    return !!world && Array.isArray(world.jumpedEras) && world.jumpedEras.length > 0;
  }

  // A jump or rewind starts the Era with no alerts. A ready-to-ship visit the player has not seen is raised again.
  function resetFloorAlerts(world) {
    if (world.proactiveDialog) dismissProactiveDialog(world); // an open dialog counts as seen
    var visit = world.interceptNpc;
    if (visit && !visit.spoken && visit.kind === 'celebrate') delete world.proactiveEraCleanNotified[visit.eraIdx];
    world.beginnerSafeMode = false; // leaving Era 0 this way ends the orientation, as finishing or skipping it does
    world.endingId = null;
    world.lockdown = false;
    world.activeFaults = [];
    world.issueTimers = {};
    world.lastGlobalBuzzAt = world.simTimeSec || 0;
    world.lastGlobalInterceptAt = world.simTimeSec || 0;
    world.penalties = {};
    world.interceptNpc = null;
    world.postponedVisits = [];
    world.proactiveDialog = null;
    world.activeStation = null;
  }

  function jumpToEra(world, eraIdx) {
    if (!world) return null;
    var data = getErasData();
    var target = Math.max(0, Math.min((data.ERAS.length || 8) - 1, parseInt(eraIdx, 10) || 0));
    if (target === 0) return enterEra0(world, { snapshotCurrent: true });
    var from = Math.max(0, parseInt(world.eraIdx, 10) || 0);
    if (target > from) {
      saveEraSnapshot(world);
      fillCanonicalSpan(world, from, target);
      world.rank = rankAfterJump(world, markSkippedSpan(world, from, target));
      world.jumpUnapplied = getUnappliedFiles(world);
    }
    world.started = true;
    world.eraIdx = target;
    resetFloorAlerts(world);
    world.metrics = evaluateWorld(world);
    return world.metrics;
  }

  function setSimSpeed(world, speed) {
    if (!world) return 1;
    var sp = parseFloat(speed);
    if (isNaN(sp)) return world.simSpeed || 1;
    if (world.hardcoreMode && sp === 0) sp = 1;
    world.simSpeed = sp;
    return world.simSpeed;
  }

  function togglePause(world) {
    if (!world) return { ok: false, locked: false, simSpeed: 1 };
    if (world.hardcoreMode) {
      return { ok: false, locked: true, simSpeed: world.simSpeed || 1 };
    }
    world.simSpeed = (world.simSpeed || 0) === 0 ? 1 : 0;
    return { ok: true, locked: false, simSpeed: world.simSpeed };
  }

  function toggleHardcore(world) {
    if (!world) return false;
    world.hardcoreMode = !world.hardcoreMode;
    if (world.hardcoreMode && (world.simSpeed || 0) === 0) {
      world.simSpeed = 1;
    }
    return world.hardcoreMode;
  }

  function toggleFreeExplore(world) {
    if (!world) return false;
    world.freeExplore = !world.freeExplore;
    return world.freeExplore;
  }

  function setActiveStation(world, stationId) {
    if (!world) return null;
    world.activeStation = stationId || null;
    if (stationId && world.interceptNpc && 'npc:' + world.interceptNpc.npcId === stationId) {
      world.interceptNpc = null;
      world.lastGlobalInterceptAt = world.simTimeSec || 0;
    }
    return world.activeStation;
  }

  function advanceStage0Beat(world, mode, hooks) {
    if (!world) return { beatId: null, beatObj: null };
    var bg = getBeginnerGuide(hooks);
    var beatId = world.stage0ActiveBeat;
    var beatObj = bg && bg.getStage0Beat ? bg.getStage0Beat(beatId) : null;
    if (mode === 'next') {
      if (beatObj && Array.isArray(beatObj.lines) && beatObj.lines.length) {
        world.stage0BeatLine = Math.min(beatObj.lines.length - 1, (world.stage0BeatLine || 0) + 1);
      }
      return { beatId: beatId, beatObj: beatObj };
    }
    if (!world.stage0SeenBeats) world.stage0SeenBeats = {};
    if (beatId) world.stage0SeenBeats[beatId] = true;
    world.stage0ActiveBeat = null;
    world.stage0BeatLine = 0;
    world.stage0ApproachingNpc = null;
    return { beatId: beatId, beatObj: beatObj };
  }

  function forgetPostponedVisit(world, dialog) {
    if (dialog.kind === 'celebrate') {
      if (typeof dialog.eraIdx !== 'number') return;
      world.proactiveEraCleanNotified[dialog.eraIdx] = true;
      return;
    }
    world.postponedVisits = (world.postponedVisits || []).filter(function (visit) { return visit.issueId !== dialog.issueId; });
  }

  // F41: shown is the visit the player answered. If a newer one took its place meanwhile, that one stays open.
  function dismissProactiveDialog(world, shown) {
    if (!world) return null;
    var pd = world.proactiveDialog || null;
    if (shown && shown !== pd) {
      if (!pd) return null; // it was withdrawn
      forgetPostponedVisit(world, shown);
      return shown;
    }
    world.proactiveDialog = null;
    if (pd) forgetPostponedVisit(world, pd);
    // The dialog can belong to an earlier visit. A teammate still on the way keeps coming.
    if (pd && world.interceptNpc && !world.interceptNpc.spoken) return pd;
    world.interceptNpc = null;
    world.lastGlobalInterceptAt = world.simTimeSec || 0;
    return pd;
  }

  function markAlertsRead(world) {
    if (world) world.unreadCount = 0;
  }

  function markInboxRead(world) {
    if (!world) return;
    world.unreadInboxCount = 0;
    (world.dialogInbox || []).forEach(function (d) { d.read = true; });
  }

  function rewindToTimeline(world, eraIdx, opts) {
    var data = getErasData();
    var target = Math.max(0, Math.min((data.ERAS.length || 8) - 1, parseInt(eraIdx, 10) || 0));
    if (target === 0) return enterEra0(world, { snapshotCurrent: true });
    var node = clone((world.timelineNodes || []).find(function (n) { return n.eraIdx === target; }) || null);
    forkBranch(world, { forkEraIdx: target, profile: opts && opts.profile });
    world.started = true;
    world.eraIdx = target;
    resetFloorAlerts(world);
    if (node && node.snapshot) {
      world.files = clone(node.snapshot.files);
      world.workingFiles = clone(node.snapshot.workingFiles || node.snapshot.files);
      world.deployState = clone(node.snapshot.deployState || defaultDeployState());
      world.topology = clone(node.snapshot.topology || defaultTopology());
      if (node.snapshot.carryOver) world.carryOver = clone(node.snapshot.carryOver);
      world.rank = typeof node.snapshot.rank === 'number' ? node.snapshot.rank : legacyRank(world);
    }
    world.metrics = evaluateWorld(world);
    pushNotification(world, {
      severity: 'info',
      from: 'Timeline Rewind',
      text: 'Rewound to Era ' + data.ERAS[target].num + ' (' + data.ERAS[target].name + '). Re-engineer cleanly to branch history!'
    });
    return world.metrics;
  }

  AIPE.WorldSim = {
    WORLD_SCHEMA_VERSION: WORLD_SCHEMA_VERSION,
    SLO_TARGET: SLO_TARGET,
    isEra0: isEra0,
    buildCanonicalStack: buildCanonicalStack,
    fillCanonicalSpan: fillCanonicalSpan,
    isJumpedCareer: isJumpedCareer,
    legacyRank: legacyRank,
    rankCapFor: rankCapFor,
    rankAtEraBoundary: rankAtEraBoundary,
    ISSUE_RULES: ISSUE_RULES,
    getIssueRule: getIssueRule,
    getGuidedFix: getGuidedFix,
    getGuidedFixesMap: getGuidedFixesMap,
    getDeployNextStep: getDeployNextStep,
    getNextActionForIssue: getNextActionForIssue,
    parseKeyValues: parseKeyValues,
    parseAllFiles: parseAllFiles,
    setKeyInFile: setKeyInFile,
    createDefaultWorld: createDefaultWorld,
    hydrateWorld: hydrateWorld,
    startFloor: startFloor,
    enterEra0: enterEra0,
    graduateEra0: graduateEra0,
    jumpToEra: jumpToEra,
    setSimSpeed: setSimSpeed,
    togglePause: togglePause,
    toggleHardcore: toggleHardcore,
    toggleFreeExplore: toggleFreeExplore,
    setActiveStation: setActiveStation,
    advanceStage0Beat: advanceStage0Beat,
    dismissProactiveDialog: dismissProactiveDialog,
    markAlertsRead: markAlertsRead,
    markInboxRead: markInboxRead,
    evaluateWorld: evaluateWorld,
    tick: tick,
    pushNotification: pushNotification,
    grantMission: grantMission,
    recordDialogInbox: recordDialogInbox,
    syncMissionStatuses: syncMissionStatuses,
    addEvidence: addEvidence,
    applyConfigEdit: applyConfigEdit,
    patchFileKey: patchFileKey,
    ensureWorkingTree: ensureWorkingTree,
    getUnappliedFiles: getUnappliedFiles,
    getGitChangedFiles: getGitChangedFiles,
    isImageDirty: isImageDirty,
    whyRefused: whyRefused,
    editWorkingFileKey: editWorkingFileKey,
    normalizeRepoPath: normalizeRepoPath,
    stageWorkingFiles: stageWorkingFiles,
    commitStagedFiles: commitStagedFiles,
    buildWorkingImage: buildWorkingImage,
    pushWorkingImage: pushWorkingImage,
    isArgoActive: isArgoActive,
    applyWorkingFiles: applyWorkingFiles,
    isRepoPattern: isRepoPattern,
    matchesRepoPath: matchesRepoPath,
    pushGitOps: pushGitOps,
    markFreshRebuild: markFreshRebuild,
    checkoutWorkingFiles: checkoutWorkingFiles,
    updateTopology: updateTopology,
    recoverLockdown: recoverLockdown,
    computeEnding: computeEnding,
    shipEra: shipEra,
    saveEraSnapshot: saveEraSnapshot,
    rewindToTimeline: rewindToTimeline,
    ensureTimeline: ensureTimeline,
    getActiveBranch: getActiveBranch,
    forkBranch: forkBranch,
    switchBranch: switchBranch
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.WorldSim;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
