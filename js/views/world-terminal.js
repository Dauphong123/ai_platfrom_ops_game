(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var termUi = {
    termSession: null,
    streamTimer: null,
    streamScheduler: null,
    activeStream: null,
    introPeek: {},
    hintLevel: {},
    eraIntroPeek: {},
    eraHintLevel: {},
    editorCollapsed: false,
    selectedEraFile: null,
    lastFocusIssueId: null
  };

  function getSchemaApi() {
    if (AIPE.FileEditorSchema) return AIPE.FileEditorSchema;
    if (typeof require === 'function') {
      try { return require('../file-editor-schema.js'); } catch (e) {}
    }
    return null;
  }

  function getAccessibleEraFiles(world) {
    if (world && world.freeExplore && AIPE.WORLD_REPO_DEFAULTS) {
      return Object.keys(AIPE.WORLD_REPO_DEFAULTS);
    }
    var eras = AIPE.WORLD_ERAS || [];
    var era = eras[(world && world.eraIdx) || 0] || eras[1] || eras[0];
    return (era && era.unlockedFiles) || Object.keys((world && world.files) || {});
  }

  function getActiveEraFile(world, focusIssue) {
    var files = getAccessibleEraFiles(world);
    if (!files.length) return null;
    var fId = focusIssue && focusIssue.id;
    if (fId && fId !== termUi.lastFocusIssueId) {
      termUi.lastFocusIssueId = fId;
      if (focusIssue.file && files.indexOf(focusIssue.file) !== -1) {
        termUi.selectedEraFile = focusIssue.file;
      }
    }
    if (termUi.selectedEraFile && files.indexOf(termUi.selectedEraFile) !== -1) {
      return termUi.selectedEraFile;
    }
    if (focusIssue && focusIssue.file && files.indexOf(focusIssue.file) !== -1) {
      termUi.selectedEraFile = focusIssue.file;
      return focusIssue.file;
    }
    termUi.selectedEraFile = files[0];
    return files[0];
  }

  function getHintLevel(padId, stepIdx) {
    var k = String(padId || '') + ':' + String(parseInt(stepIdx, 10) || 0);
    return termUi.hintLevel[k] || 0;
  }

  function setHintLevel(padId, stepIdx, lvl) {
    var k = String(padId || '') + ':' + String(parseInt(stepIdx, 10) || 0);
    termUi.hintLevel[k] = Math.max(0, Math.min(2, parseInt(lvl, 10) || 0));
  }

  function getEraHintLevel(issueId) {
    return termUi.eraHintLevel[String(issueId || '')] || 0;
  }

  function setEraHintLevel(issueId, lvl) {
    if (!issueId) return;
    termUi.eraHintLevel[String(issueId)] = Math.max(0, Math.min(2, parseInt(lvl, 10) || 0));
  }

  function hasSeenEraIntro(world, eraIdx) {
    var idx = parseInt(eraIdx, 10) || 0;
    if (idx <= 0) return true;
    var eras = AIPE.WORLD_ERAS || [];
    var era = eras[idx];
    if (!era || !era.chapterIntro) return true;
    return !!(world && world.eraIntroSeen && world.eraIntroSeen[idx]);
  }

  function markEraIntroSeen(world, eraIdx) {
    var idx = parseInt(eraIdx, 10) || 0;
    if (!world || idx <= 0) return;
    if (!world.eraIntroSeen) world.eraIntroSeen = {};
    world.eraIntroSeen[idx] = true;
  }

  function setEraIntroPeek(eraIdx, val) {
    var idx = parseInt(eraIdx, 10) || 0;
    if (idx > 0) termUi.eraIntroPeek[idx] = !!val;
  }

  function esc(s) {
    return AIPE.esc ? AIPE.esc(s) : String(s || '');
  }

  function byId(id) {
    return typeof document !== 'undefined' ? document.getElementById(id) : null;
  }

  function getTermSession() {
    if (!termUi.termSession && AIPE.WorldShell && AIPE.WorldShell.createSession) {
      termUi.termSession = AIPE.WorldShell.createSession({ maxLines: 90 });
    }
    return termUi.termSession;
  }

  function getActiveStepIndex(pad, entry) {
    var steps = (pad && pad.steps) || [];
    var st = (entry && entry.steps) || [];
    for (var i = 0; i < steps.length; i++) {
      if (!st[i]) return i;
    }
    return Math.max(0, steps.length - 1);
  }

  function renderStage0PipelineBar(world, activePadId) {
    var comps = (AIPE.BeginnerGuide && AIPE.BeginnerGuide.STAGE0_COMPONENTS) || [];
    if (!comps.length) return '';
    var ab = (world && world.academyBuild) || {};
    var nodes = comps.map(function (c, idx) {
      var entry = ab[c.id] || { built: false };
      var isDone = !!entry.built;
      var isActive = c.id === activePadId;
      var cls = 's0-pipe-node' + (isDone ? ' is-done' : '') + (isActive ? ' is-active' : '');
      var arrow = idx < comps.length - 1 ? '<span class="s0-pipe-arrow" aria-hidden="true">&rarr;</span>' : '';
      return (
        '<div class="' + cls + '">' +
        '<span class="s0-pipe-title">' + esc(c.mapTitle || c.shortName) + '</span>' +
        '<span class="s0-pipe-role">' + esc(c.mapRole || c.sub) + '</span>' +
        '</div>' + arrow
      );
    }).join('');
    return '<div class="s0-pipeline-bar" aria-label="AI Platform Pipeline">' + nodes + '</div>';
  }

  function renderStage0IntroCard(world, pad, isPeek) {
    var npcId = pad.leadNpc || 'maya';
    var npcMeta = (AIPE.WorldNpcs && AIPE.WorldNpcs.getStoryNpcMeta)
      ? AIPE.WorldNpcs.getStoryNpcMeta(npcId)
      : { name: npcId.charAt(0).toUpperCase() + npcId.slice(1), role: 'Teammate' };
    var portrait = (AIPE.Visuals && AIPE.Visuals.renderPortrait)
      ? AIPE.Visuals.renderPortrait(npcId, 'calm', 'sm', false)
      : '';
    var flow = Array.isArray(pad.flowChain) ? pad.flowChain : [];
    var flowHtml = flow.map(function (box, idx) {
      var arrow = idx < flow.length - 1 ? '<span class="s0-flow-arrow" aria-hidden="true">&rarr;</span>' : '';
      return '<span class="s0-flow-box">' + esc(box) + '</span>' + arrow;
    }).join('');
    var spoken = pad.storyIntro || pad.problemHook || pad.whatIsIt || '';
    var aside = pad.whyItMatters || pad.analogyBody || '';
    var ctaLabel = isPeek ? 'Back to terminal' : "Let's build it";

    return (
      '<div class="s0-intro-card is-dialogue">' +
      '<div class="s0-intro-head">' +
      portrait +
      '<div class="s0-intro-who">' +
      '<div class="dialogue-meta-row">' +
      '<strong>' + esc(npcMeta.name) + '</strong>' +
      (npcMeta.role ? '<span class="muted">' + esc(npcMeta.role) + '</span>' : '') +
      '<span class="pill pill-muted mono">Foundation ' + pad.num + ' of 5</span>' +
      '</div>' +
      '<h3>' + esc(pad.shortName) + '</h3>' +
      '</div></div>' +
      '<div class="dialogue-bubble">' +
      '<p>' + esc(spoken) + '</p>' +
      '</div>' +
      (aside ? '<div class="dialogue-aside">' + esc(aside) + '</div>' : '') +
      (flowHtml
        ? '<div class="s0-flow-wrap s0-flow-wrap--compact"><div class="s0-flow-diagram">' + flowHtml + '</div></div>'
        : '') +
      '<div class="s0-intro-actions">' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="world-s0-intro-continue" data-pad="' + esc(pad.id) + '">' + ctaLabel + ' &rarr;</button>' +
      '</div></div>'
    );
  }

  function renderStage0ToolApp(world, padId) {
    var entry = (world.academyBuild && world.academyBuild[padId]) || { steps: [], built: false };
    var st = entry.steps || [];
    var ts = world.s0ToolState || {};
    var title = 'LIVE TOOL APP';
    var pills = [];
    var actionBtn = '';

    if (padId === 's0-git') {
      title = 'Git & Workspace';
      pills = [
        { k: 'Remote (origin)', v: st[0] ? 'kestrel-ai' : 'none', ok: !!st[0] },
        { k: 'Local (.git)', v: st[1] ? 'main' : 'uninit', ok: !!st[1] },
        { k: 'Makefile', v: st[3] ? 'committed' : (ts.gitStaged ? 'staged' : (st[2] ? 'unstaged' : 'default')), ok: !!st[3] },
        { k: 'Push Sync', v: st[4] ? 'origin/main' : 'pending', ok: !!st[4] }
      ];
      if (!st[0]) {
        actionBtn = '<button type="button" class="btn btn-primary btn-xs" data-action="world-s0-tool-init" data-pad="s0-git" data-tool-action="git-repo">Create New Repo (kestrel-ai)</button>';
      }
    } else if (padId === 's0-docker') {
      title = 'Docker Desktop';
      pills = [
        { k: 'Docker Engine', v: st[0] ? 'Running' : 'Stopped', ok: !!st[0], warn: !st[0] },
        { k: 'Image', v: st[2] ? 'proxy:v1' : (st[1] ? 'Dockerfile OK' : 'none'), ok: !!st[2] },
        { k: 'Container (:8000)', v: st[4] ? ':8000 200 OK' : (st[3] ? ':8000 Up' : 'none'), ok: !!st[4] },
        { k: 'Registry (ghcr.io)', v: st[5] ? 'pushed' : 'local only', ok: !!st[5] }
      ];
      if (!st[0]) {
        actionBtn = '<button type="button" class="btn btn-primary btn-xs" data-action="world-s0-tool-init" data-pad="s0-docker" data-tool-action="docker-engine">Start Docker Engine</button>';
      }
    } else if (padId === 's0-k8s-cp') {
      title = 'Kubernetes Control Plane';
      pills = [
        { k: 'Control Plane', v: st[0] ? 'etcd+api' : 'offline', ok: !!st[0] },
        { k: 'kubeconfig', v: st[1] ? '~/.kube/config' : 'missing', ok: !!st[1] },
        { k: 'CNI', v: st[3] ? 'Cilium' : 'missing', ok: !!st[3] },
        { k: 'Node Status', v: st[4] ? 'Ready' : (st[2] ? 'NotReady' : 'unknown'), ok: !!st[4] }
      ];
    } else if (padId === 's0-k8s-worker') {
      title = 'GPU Node & Workloads';
      pills = [
        { k: 'H100 GPU', v: st[0] ? 'H100 OK' : 'blocked', ok: !!st[0] },
        { k: 'Worker Node', v: st[1] ? 'Ready' : 'unjoined', ok: !!st[1] },
        { k: 'Device Plugin', v: st[2] ? 'gpu: 1' : '0', ok: !!st[2] },
        { k: 'vLLM + Proxy', v: st[5] ? 'Logs OK' : (st[4] ? 'Running' : (st[3] ? 'vLLM Up' : 'none')), ok: !!st[5] }
      ];
    } else {
      title = 'Gateway & Telemetry';
      pills = [
        { k: 'HTTPRoute', v: st[0] ? 'PROGRAMMED' : '503', ok: !!st[0] },
        { k: 'SSE Stream', v: st[1] ? '240ms TTFT' : 'untested', ok: !!st[1] },
        { k: '/metrics', v: st[2] ? 'scraping' : 'off', ok: !!st[2] },
        { k: 'Verify', v: st[3] ? 'PASS' : 'pending', ok: !!st[3] }
      ];
    }

    var pillsHtml = pills.map(function (p) {
      return '<span class="tool-kv-pill mono ' + (p.ok ? 'is-ok' : (p.warn ? 'is-warn' : '')) + '">' + esc(p.k) + ': ' + esc(p.v) + '</span>';
    }).join('');
    var helpBtn = '<button type="button" class="btn btn-ghost btn-xs" data-action="world-s0-intro-toggle" data-pad="' + esc(padId) + '">Briefing</button>';

    return (
      '<div class="live-tool-app">' +
      '<canvas id="s0-build-preview" class="s0-build-preview" width="180" height="100"></canvas>' +
      '<div class="tool-app-main">' +
      '<div class="tool-app-head"><strong>' + esc(title) + '</strong><div class="pane-actions">' + actionBtn + helpBtn + '</div></div>' +
      '<div class="tool-app-grid">' + pillsHtml + '</div>' +
      '</div></div>'
    );
  }

  function renderPipelinePills(pipeline) {
    if (!Array.isArray(pipeline) || !pipeline.length) return '';
    return (
      '<div class="next-step-pipeline" aria-label="Deploy Workflow">' +
      pipeline.map(function (st, idx) {
        var cls = st.status === 'done' ? 'is-done' : (st.status === 'now' ? 'is-now' : 'is-todo');
        var arrow = idx < pipeline.length - 1 ? '<span class="next-step-arrow" aria-hidden="true">&rarr;</span>' : '';
        return '<span class="next-step-pill mono ' + cls + '">' + (idx + 1) + '. ' + esc(st.label) + '</span>' + arrow;
      }).join('') +
      '</div>'
    );
  }

  function renderStage0GuidedBar(world, pad, entry) {
    if (!pad || (entry && entry.built)) return '';
    var nowIdx = getActiveStepIndex(pad, entry);
    var nowStep = pad.steps && pad.steps[nowIdx];
    if (!nowStep) return '';
    var bg = AIPE.BeginnerGuide;
    var rec = (bg && bg.getStage0RecommendedCommand)
      ? bg.getStage0RecommendedCommand(world, pad.id, nowIdx)
      : { cmd: nowStep.cmd || 'help', actionLabel: 'Run Step', subHint: '' };
    var lvl = getHintLevel(pad.id, nowIdx);
    var goalText = nowStep.goal || nowStep.detail || '';
    var whyText = nowStep.why || '';
    var partBadge = '';
    var partBanner = '';
    if (rec && rec.subHint) {
      var partMatch = String(rec.subHint).match(/^Part\s+\d+\s+of\s+\d+/i);
      if (partMatch) partBadge = '<span class="pill pill-warn mono">' + esc(partMatch[0]) + '</span>';
      partBanner = '<div class="s0-part-banner mono">' + esc(rec.subHint) + '</div>';
    }

    var speakerId = pad.leadNpc || 'maya';
    var speakerMeta = (AIPE.WorldNpcs && AIPE.WorldNpcs.getStoryNpcMeta)
      ? AIPE.WorldNpcs.getStoryNpcMeta(speakerId)
      : { name: speakerId.charAt(0).toUpperCase() + speakerId.slice(1) };
    var speakerFirst = String(speakerMeta.name || 'Maya').split(' ')[0];

    var hintArea = '';
    if (lvl === 1) {
      var nudgeText = nowStep.nudge || (nowStep.interactive && nowStep.interactive.hint) || '';
      hintArea =
        '<div class="s0-nudge-box">' +
        '<div><span class="dialogue-speaker-tag">' + esc(speakerFirst) + ':</span>' + esc(nudgeText) + '</div>' +
        '<div class="pane-actions mt-4">' +
        '<button type="button" class="btn btn-secondary btn-xs" data-action="world-s0-nudge-next" data-pad="' + esc(pad.id) + '" data-step="' + nowIdx + '">Show Exact Command</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="world-s0-nudge-reset" data-pad="' + esc(pad.id) + '" data-step="' + nowIdx + '">Hide Hint</button>' +
        '</div></div>';
    } else if (lvl >= 2) {
      var exactCmd = (rec && rec.cmd) || nowStep.cmd || '';
      hintArea =
        '<div class="s0-nudge-box">' +
        '<div class="s0-guided-cmd-row">' +
        '<code class="mono s0-guided-cmd">' + esc(exactCmd) + '</code>' +
        '<div class="pane-actions">' +
        '<button type="button" class="btn btn-primary btn-xs" data-action="world-s0-fill-step" data-pad="' + esc(pad.id) + '">Fill in Prompt</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="world-s0-nudge-reset" data-pad="' + esc(pad.id) + '" data-step="' + nowIdx + '">Hide Hint</button>' +
        '</div></div></div>';
    } else {
      var stepStarter = (bg && bg.getStage0StepNextHint)
        ? bg.getStage0StepNextHint(world, pad.id, nowIdx)
        : 'Try: ls · cat <file> · test · Tab autocomplete';
      var dockerInitBtn = (pad.id === 's0-docker' && nowIdx === 0)
        ? '<button type="button" class="btn btn-primary btn-xs" data-action="world-s0-tool-init" data-pad="s0-docker" data-tool-action="docker-engine">Start Docker Engine</button>'
        : '';
      hintArea =
        '<div class="s0-guided-cmd-row">' +
        '<span class="s0-discover-tip muted mono">' + esc(stepStarter) + '</span>' +
        '<div class="pane-actions">' +
        dockerInitBtn +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="world-s0-nudge-next" data-pad="' + esc(pad.id) + '" data-step="' + nowIdx + '">Need a Nudge?</button>' +
        '<button type="button" class="btn btn-secondary btn-xs" data-action="world-s0-show-cmd" data-pad="' + esc(pad.id) + '" data-step="' + nowIdx + '">Show Command</button>' +
        '</div></div>';
    }

    var anatomyList = (nowStep.interactive && Array.isArray(nowStep.interactive.anatomy)) ? nowStep.interactive.anatomy : [];
    var anatomyHtml = anatomyList.length
      ? '<div class="s0-anatomy-strip">' + anatomyList.map(function (a) {
          return '<span class="s0-anatomy-chip"><code class="mono">' + esc(a.token) + '</code><span class="muted">' + esc(a.role) + '</span></span>';
        }).join('') + '</div>'
      : '';

    return (
      '<div class="s0-guided-bar">' +
      '<div class="s0-guided-top">' +
      '<span class="pill pill-accent mono">STEP ' + (nowIdx + 1) + '/' + pad.steps.length + '</span>' +
      '<strong>' + esc(nowStep.title) + '</strong>' +
      partBadge +
      '</div>' +
      partBanner +
      (goalText ? '<div class="s0-guided-why"><span class="dialogue-speaker-tag">' + esc(speakerFirst) + ':</span>' + esc(goalText) + '</div>' : '') +
      (whyText ? '<div class="s0-guided-why muted">' + esc(whyText) + '</div>' : '') +
      anatomyHtml +
      hintArea +
      '</div>'
    );
  }

  function renderEraProgressStrip(world) {
    var eras = AIPE.WORLD_ERAS || [];
    if (!eras.length) return '';
    var cur = (world && world.eraIdx) || 0;
    return (
      '<div class="era-progress-strip" aria-label="Career Era Progress">' +
      eras.map(function (e) {
        var cls = 'era-progress-pill mono' + (e.num < cur ? ' is-done' : (e.num === cur ? ' is-active' : ''));
        return '<span class="' + cls + '">E' + e.num + ' · ' + esc(e.name) + '</span>';
      }).join('') +
      '</div>'
    );
  }

  function renderEraIntroCard(world, era, isPeek) {
    var ci = era && era.chapterIntro;
    if (!ci) return '';
    var npcId = era.leadNpc || 'maya';
    var npcMeta = (AIPE.WorldNpcs && AIPE.WorldNpcs.getStoryNpcMeta)
      ? AIPE.WorldNpcs.getStoryNpcMeta(npcId)
      : { name: npcId.charAt(0).toUpperCase() + npcId.slice(1), role: 'Teammate' };
    var portrait = (AIPE.Visuals && AIPE.Visuals.renderPortrait)
      ? AIPE.Visuals.renderPortrait(npcId, 'calm', 'sm', false)
      : '';
    var piecesHtml = (ci.newPieces || []).map(function (p) {
      return (
        '<div class="era-piece-card">' +
        '<div class="era-piece-name">' + esc(p.name) + '</div>' +
        '<div class="era-piece-everyday">' + esc(p.everyday) + '</div>' +
        '<p class="era-piece-plain">' + esc(p.plain) + '</p>' +
        '</div>'
      );
    }).join('');
    var ctaLabel = isPeek ? 'Back to terminal' : 'Open Desk';

    return (
      '<div class="s0-intro-card is-dialogue">' +
      '<div class="s0-intro-head">' +
      portrait +
      '<div class="s0-intro-who">' +
      '<div class="dialogue-meta-row">' +
      '<strong>' + esc(npcMeta.name) + '</strong>' +
      (npcMeta.role ? '<span class="muted">' + esc(npcMeta.role) + '</span>' : '') +
      '<span class="pill pill-muted mono">Era ' + era.num + ' · ' + esc(era.name) + '</span>' +
      '</div>' +
      '<h3>' + esc(ci.headline || era.name) + '</h3>' +
      '</div></div>' +
      '<div class="dialogue-bubble">' +
      '<p>' + esc(ci.whatChanged || era.missionPurpose || '') + '</p>' +
      '</div>' +
      (piecesHtml
        ? '<div><div class="dialogue-inline-label">What\'s new on the stack</div><div class="era-new-pieces-grid">' + piecesHtml + '</div></div>'
        : '') +
      '<div class="dialogue-aside">' +
      esc(ci.firstLook || '') +
      ' <span class="muted">Press [Space] on the floor anytime to pause.</span>' +
      '</div>' +
      '<div class="s0-intro-actions">' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="world-era-intro-continue" data-era="' + era.num + '">' + ctaLabel + ' &rarr;</button>' +
      '</div></div>'
    );
  }

  function renderEraActiveIssueBar(world) {
    var issue = (AIPE.WorldView && AIPE.WorldView.getFocusIssue)
      ? AIPE.WorldView.getFocusIssue(world)
      : ((world && world.metrics && world.metrics.issues && world.metrics.issues[0]) || null);
    if (!issue) return '';
    var shortFile = String(issue.file || '').split('/').pop();
    var lvl = getEraHintLevel(issue.id);
    var gf = AIPE.BeginnerGuide && AIPE.BeginnerGuide.getGuidedFix ? AIPE.BeginnerGuide.getGuidedFix(issue.id) : null;
    var whyCopy = issue.why || (gf && gf.plainEnglish) || '';
    var nextAct = (AIPE.WorldSim && AIPE.WorldSim.getNextActionForIssue)
      ? AIPE.WorldSim.getNextActionForIssue(world, issue)
      : null;
    var pipeHtml = nextAct ? renderPipelinePills(nextAct.pipeline) : '';

    var ownerId = issue.ownerNpc || 'maya';
    var ownerFirst = ownerId.charAt(0).toUpperCase() + ownerId.slice(1);
    var hintArea = '';
    if (nextAct && nextAct.isDeployPhase) {
      hintArea =
        '<div class="s0-deploy-ready-box">' +
        '<div><span class="pill pill-ok mono">DEPLOY</span> <strong>' + esc(nextAct.headline) + '</strong></div>' +
        '<div class="s0-guided-cmd-row mt-4">' +
        '<code class="mono s0-guided-cmd">' + esc(nextAct.cmd) + '</code>' +
        '<div class="pane-actions">' +
        '<button type="button" class="btn btn-primary btn-xs" data-action="world-era-fill-cmd" data-cmd="' + esc(nextAct.cmd) + '">Fill in Prompt</button>' +
        '</div></div></div>';
    } else if (lvl === 1) {
      hintArea =
        '<div class="s0-nudge-box">' +
        '<div><span class="dialogue-speaker-tag">' + esc(ownerFirst) + ':</span>' + esc(whyCopy) + '</div>' +
        '<div class="muted mt-4">Check <code>cat ' + esc(shortFile || '<file>') + '</code>, then update it with <code>set &lt;file&gt; &lt;KEY&gt; &lt;VALUE&gt;</code>.</div>' +
        '<div class="pane-actions mt-4">' +
        '<button type="button" class="btn btn-secondary btn-xs" data-action="world-era-nudge-next" data-issue="' + esc(issue.id) + '">Show Exact Fix</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="world-era-nudge-reset" data-issue="' + esc(issue.id) + '">Hide Hint</button>' +
        '</div></div>';
    } else if (lvl >= 2) {
      var partNote = (nextAct && nextAct.partTotal > 1)
        ? ' <span class="pill pill-warn mono">Part ' + nextAct.partNum + ' of ' + nextAct.partTotal + '</span>'
        : '';
      hintArea =
        '<div class="s0-nudge-box">' +
        '<div><strong>Exact Fix:</strong> ' + esc(issue.detail || '') + partNote + '</div>' +
        (nextAct && nextAct.cmd
          ? '<div class="s0-guided-cmd-row mt-4">' +
            '<code class="mono s0-guided-cmd">' + esc(nextAct.cmd) + '</code>' +
            '<div class="pane-actions">' +
            '<button type="button" class="btn btn-primary btn-xs" data-action="world-era-fill-cmd" data-cmd="' + esc(nextAct.cmd) + '">Fill in Prompt</button>' +
            '<button type="button" class="btn btn-ghost btn-xs" data-action="world-era-nudge-reset" data-issue="' + esc(issue.id) + '">Hide Hint</button>' +
            '</div></div>'
          : '<div class="pane-actions mt-4"><button type="button" class="btn btn-ghost btn-xs" data-action="world-era-nudge-reset" data-issue="' + esc(issue.id) + '">Hide Hint</button></div>') +
        '</div>';
    } else {
      hintArea =
        '<div class="s0-guided-cmd-row">' +
        '<span class="s0-discover-tip muted mono">Inspect with <code>cat ' + esc(shortFile || '<file>') + '</code>, then update with <code>set &lt;file&gt; &lt;KEY&gt; &lt;VAL&gt;</code></span>' +
        '<div class="pane-actions">' +
        (issue.file ? '<button type="button" class="btn btn-ghost btn-xs" data-action="world-era-inspect-file" data-file="' + esc(issue.file) + '">Inspect File</button>' : '') +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="world-era-nudge-next" data-issue="' + esc(issue.id) + '">Need a Nudge?</button>' +
        '<button type="button" class="btn btn-secondary btn-xs" data-action="world-era-show-cmd" data-issue="' + esc(issue.id) + '">Show Exact Command</button>' +
        '</div></div>';
    }

    return (
      '<div class="s0-guided-bar">' +
      '<div class="s0-guided-top">' +
      '<span class="pill ' + (issue.severity === 'crit' ? 'pill-err' : 'pill-warn') + ' mono">' + (issue.severity === 'crit' ? 'CRIT' : 'WARN') + '</span>' +
      '<strong>' + esc(issue.title) + '</strong>' +
      '<span class="pill pill-muted mono">' + esc(issue.file) + '</span>' +
      '</div>' +
      pipeHtml +
      '<div class="s0-guided-why"><span class="dialogue-speaker-tag">' + esc(ownerFirst) + ':</span>' + esc(issue.symptom || issue.title) + '</div>' +
      hintArea +
      '</div>'
    );
  }

  function renderFieldControl(fileArg, field, curVal, isFlagged) {
    var valStr = curVal !== undefined && curVal !== null ? String(curVal) : '';
    var ctrlHtml = '';
    if (field.type === 'readonly') {
      ctrlHtml = '<code class="mono term-field-ro">' + esc(valStr || '—') + '</code>';
    } else if (field.type === 'number') {
      var minA = field.min !== undefined ? ' min="' + esc(field.min) + '"' : '';
      var maxA = field.max !== undefined ? ' max="' + esc(field.max) + '"' : '';
      var stepA = field.step !== undefined ? ' step="' + esc(field.step) + '"' : '';
      ctrlHtml =
        '<input type="number" class="input term-field-ctrl mono" value="' + esc(valStr) + '"' +
        minA + maxA + stepA +
        ' data-action="world-file-edit" data-file="' + esc(fileArg) + '" data-key="' + esc(field.key) + '" />';
    } else {
      var opts = Array.isArray(field.options) ? field.options.slice() : [];
      if (valStr && opts.indexOf(valStr) === -1) opts.unshift(valStr);
      ctrlHtml =
        '<select class="input term-field-ctrl mono" data-action="world-file-edit" data-file="' + esc(fileArg) + '" data-key="' + esc(field.key) + '">' +
        opts.map(function (o) {
          var sel = String(o) === valStr ? ' selected' : '';
          return '<option value="' + esc(o) + '"' + sel + '>' + esc(o) + '</option>';
        }).join('') +
        '</select>';
    }
    return (
      '<div class="term-field-row' + (isFlagged ? ' is-flagged' : '') + '">' +
      '<div class="term-field-meta">' +
      '<label class="term-field-lbl mono">' + esc(field.label || field.key) + (isFlagged ? ' <span class="pill pill-warn mono">FIX</span>' : '') + '</label>' +
      (field.hint ? '<div class="term-field-hint muted">' + esc(field.hint) + '</div>' : '') +
      '</div>' +
      ctrlHtml +
      '</div>'
    );
  }

  function getFlaggedKeysForFile(world, filePath) {
    var flagged = {};
    var issues = (world && world.metrics && world.metrics.issues) || [];
    var sim = AIPE.WorldSim;
    issues.forEach(function (iss) {
      if (iss.file !== filePath) return;
      var rule = sim && sim.getIssueRule ? sim.getIssueRule(iss.id) : null;
      if (!rule) return;
      if (rule.guidedFix) {
        if (rule.guidedFix.key) flagged[rule.guidedFix.key] = true;
        if (Array.isArray(rule.guidedFix.extraPatches)) {
          rule.guidedFix.extraPatches.forEach(function (ep) { if (ep && ep.key) flagged[ep.key] = true; });
        }
      }
      if (Array.isArray(rule.fixPatches)) {
        rule.fixPatches.forEach(function (fp) { if (fp && fp.key) flagged[fp.key] = true; });
      }
    });
    return flagged;
  }

  function renderFileEditorCard(world, ctx, focusIssue) {
    var schema = getSchemaApi();
    var sim = AIPE.WorldSim;
    if (!schema || !sim || !sim.parseKeyValues) return '';

    if (ctx !== 'desk') {
      var s0Schema = schema.getStage0Schema ? schema.getStage0Schema(ctx) : null;
      var bg = AIPE.BeginnerGuide;
      var specs = (bg && bg.getStage0FileSpecs) ? bg.getStage0FileSpecs(ctx) : [];
      if (!s0Schema || !specs.length) return '';
      var fSpec = specs[0];
      var s0Text = (world.s0Files && typeof world.s0Files[fSpec.key] === 'string')
        ? world.s0Files[fSpec.key]
        : (fSpec.spec.starterText || '');
      var s0Kv = sim.parseKeyValues(s0Text);
      var shortF = String(s0Schema.fileName || '').split('/').pop();
      var checksHtml = (fSpec.spec.checks || []).map(function (c) {
        var pass = !!(c.test && c.test(s0Kv));
        return '<span class="pill ' + (pass ? 'pill-ok' : 'pill-warn') + ' mono">' + (pass ? 'OK ' : '') + esc(c.label) + '</span>';
      }).join('');
      var fieldsHtml = s0Schema.fields.map(function (f) {
        return renderFieldControl(shortF, f, s0Kv[f.key], false);
      }).join('');
      return (
        '<aside class="term-file-card" data-scroll-key="' + esc(s0Schema.fileName) + '" aria-label="Live File Editor">' +
        '<div class="term-file-head">' +
        '<div><strong class="mono">' + esc(s0Schema.fileName) + '</strong>' +
        (checksHtml ? '<div class="term-file-checks">' + checksHtml + '</div>' : '') +
        '</div>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="world-file-editor-toggle">Hide</button>' +
        '</div>' +
        '<div class="term-file-fields">' + fieldsHtml + '</div>' +
        '<pre class="term-file-preview mono">' + esc(s0Text) + '</pre>' +
        '</aside>'
      );
    }

    var files = getAccessibleEraFiles(world);
    var activeFile = getActiveEraFile(world, focusIssue);
    if (!activeFile) return '';
    var issues = (world.metrics && world.metrics.issues) || [];
    var unapp = sim.getUnappliedFiles ? sim.getUnappliedFiles(world) : [];
    var dirtyImg = sim.isImageDirty ? sim.isImageDirty(world) : false;

    var tabsHtml = files.map(function (f) {
      var bn = f.split('/').pop();
      var isAct = f === activeFile;
      var hasIss = issues.some(function (it) { return it.file === f; });
      var isDirty = unapp.indexOf(f) !== -1 || (f === 'apps/proxy/Dockerfile' && dirtyImg);
      var dotCls = isDirty ? 'is-dirty' : (hasIss ? 'is-warn' : 'is-ok');
      return (
        '<button type="button" class="term-file-tab mono' + (isAct ? ' is-active' : '') + '" data-action="world-file-tab" data-file="' + esc(f) + '" title="' + esc(f) + '">' +
        '<span class="term-file-dot ' + dotCls + '"></span>' + esc(bn) +
        '</button>'
      );
    }).join('');

    var workText = (world.workingFiles && typeof world.workingFiles[activeFile] === 'string')
      ? world.workingFiles[activeFile]
      : ((world.files && world.files[activeFile]) || '');
    var kv = sim.parseKeyValues(workText);
    var eraFields = schema.getEraFileFields ? schema.getEraFileFields(activeFile, world, kv) : [];
    var flaggedKeys = getFlaggedKeysForFile(world, activeFile);
    var eraFieldsHtml = eraFields.map(function (f) {
      return renderFieldControl(activeFile, f, kv[f.key], !!flaggedKeys[f.key]);
    }).join('');

    return (
      '<aside class="term-file-card" data-scroll-key="' + esc(activeFile) + '" aria-label="Live File Editor">' +
      '<div class="term-file-head">' +
      '<div><strong class="mono">' + esc(activeFile) + '</strong>' +
      (unapp.indexOf(activeFile) !== -1 || (activeFile === 'apps/proxy/Dockerfile' && dirtyImg)
        ? ' <span class="pill pill-warn mono">UNAPPLIED</span>'
        : '') +
      '</div>' +
      '<button type="button" class="btn btn-ghost btn-xs" data-action="world-file-editor-toggle">Hide</button>' +
      '</div>' +
      '<div class="term-file-tabs">' + tabsHtml + '</div>' +
      '<div class="term-file-fields">' + eraFieldsHtml + '</div>' +
      '<pre class="term-file-preview mono">' + esc(workText) + '</pre>' +
      '</aside>'
    );
  }

  function renderEraDeployAppBar(world, hasEditor) {
    var sim = AIPE.WorldSim;
    var unapp = sim && sim.getUnappliedFiles ? sim.getUnappliedFiles(world) : [];
    var ds = (world && world.deployState) || { gitStaged: [], gitCommitted: [], imageBuilt: false, imagePushed: false };
    var imgDirty = sim && sim.isImageDirty ? sim.isImageDirty(world) : false;
    var k8sLive = sim && sim.parseKeyValues ? sim.parseKeyValues((world.files && world.files['platform/k8s/deployment.yaml']) || '') : {};
    var argo = k8sLive.gitops_sync === 'argocd';
    var eraNum = (world && world.eraIdx) || 1;
    var eras = AIPE.WORLD_ERAS || [];
    var briefBtn = (eras[eraNum] && eras[eraNum].chapterIntro)
      ? '<button type="button" class="btn btn-ghost btn-xs" data-action="world-era-intro-toggle" data-era="' + eraNum + '">Era ' + eraNum + ' briefing</button>'
      : '';
    var editorBtn = hasEditor
      ? '<button type="button" class="btn btn-secondary btn-xs" data-action="world-file-editor-toggle">' + (termUi.editorCollapsed ? 'Show File Editor' : 'Hide File Editor') + '</button>'
      : '';
    return (
      '<div class="live-tool-app is-era-bar">' +
      '<canvas id="era-component-preview" class="s0-build-preview" width="180" height="100"></canvas>' +
      '<div class="tool-app-main">' +
      '<div class="tool-app-head"><strong>Deploy Pipeline</strong><div class="pane-actions">' + editorBtn + briefBtn + '</div></div>' +
      '<div class="tool-app-grid">' +
      '<span class="tool-kv-pill mono ' + (unapp.length === 0 ? 'is-ok' : 'is-warn') + '">Working Tree: ' + (unapp.length === 0 ? 'Clean' : unapp.length + ' unapplied') + '</span>' +
      '<span class="tool-kv-pill mono ' + (!imgDirty ? 'is-ok' : (ds.imagePushed ? 'is-ok' : 'is-warn')) + '">Image: ' + (!imgDirty ? 'Synced' : (ds.imagePushed ? 'Pushed (bump image:)' : (ds.imageBuilt ? 'Built (Push!)' : 'Dirty (Build!)'))) + '</span>' +
      '<span class="tool-kv-pill mono ' + (ds.gitCommitted.length ? 'is-ok' : '') + '">Git: ' + ds.gitStaged.length + ' staged / ' + ds.gitCommitted.length + ' committed</span>' +
      '<span class="tool-kv-pill mono ' + (argo ? 'is-ok' : '') + '">Argo CD: ' + (argo ? 'Auto-Sync' : 'Manual kubectl') + '</span>' +
      '</div></div></div>'
    );
  }

  function renderPopup(world, contextId) {
    var ctx = (contextId && String(contextId).indexOf('s0-') === 0) ? String(contextId) : 'desk';
    var isS0 = ctx !== 'desk';
    var sess = getTermSession();
    var toolBarHtml = '';
    var footerHtml = '';
    var placeholder = 'set <file> <KEY> <VAL> | docker build/push | kubectl apply -f . | git add/commit/push';
    var pipelineHtml = '';
    var guidedBarHtml = '';
    var lines;

    var fileCardHtml = '';
    if (isS0) {
      var bg = AIPE.BeginnerGuide;
      var pad = bg.getStage0Component(ctx);
      if (!pad) return '<p class="muted">Unknown foundation.</p>';
      var prog = bg.getStage0Progress(world);
      var entry = (world.academyBuild && world.academyBuild[ctx]) || { steps: [], built: false };
      pipelineHtml = renderStage0PipelineBar(world, ctx);
      var introSeen = bg.hasSeenStage0Intro ? bg.hasSeenStage0Intro(world, ctx) : true;
      var peeking = !!termUi.introPeek[ctx];
      if (!introSeen || peeking) {
        return (
          '<div class="term-popup-inner">' +
          pipelineHtml +
          renderStage0IntroCard(world, pad, peeking && introSeen) +
          '</div>'
        );
      }
      lines = sess
        ? sess.getLines(ctx, ['Kestrel Era 0 Terminal — ' + pad.shortName + '. Read the goal above and try commands yourself (type help, ls, cat <file>, test).'])
        : [];
      toolBarHtml = renderStage0ToolApp(world, ctx);
      guidedBarHtml = renderStage0GuidedBar(world, pad, entry);
      fileCardHtml = renderFileEditorCard(world, ctx, null);
      placeholder = 'Type command (Tab autocomplete, ↑/↓ history)...';
      var nextPad = prog.nextPad;
      if (entry.built) {
        footerHtml =
          '<div class="term-done-bar">' +
          '<span><strong style="color:var(--ok);">' + esc(pad.shortName) + ' online!</strong> Step back to the Floor to see it assembled.</span>' +
          '<div class="pane-actions">' +
          '<button type="button" class="btn btn-primary btn-xs" data-action="world-close-station">Back to Floor (Esc)</button>' +
          (prog.allBuilt
            ? '<button type="button" class="btn btn-accent btn-xs" data-action="world-academy-finish">Enter Era 1 (+120 XP)</button>'
            : (nextPad ? '<button type="button" class="btn btn-secondary btn-xs" data-action="world-s0-walk" data-pad="' + esc(nextPad.id) + '">Next Foundation &rarr;</button>' : '')) +
          '</div></div>';
      }
    } else {
      var eraNumNow = (world && world.eraIdx) || 0;
      var eraObj = (AIPE.WORLD_ERAS || [])[eraNumNow];
      pipelineHtml = renderEraProgressStrip(world);
      if (eraNumNow >= 1 && eraObj && eraObj.chapterIntro) {
        var eraSeen = hasSeenEraIntro(world, eraNumNow);
        var eraPeeking = !!termUi.eraIntroPeek[eraNumNow];
        if (!eraSeen || eraPeeking) {
          return (
            '<div class="term-popup-inner">' +
            pipelineHtml +
            renderEraIntroCard(world, eraObj, eraPeeking && eraSeen) +
            '</div>'
          );
        }
      }
      var focusIss = (AIPE.WorldView && AIPE.WorldView.getFocusIssue)
        ? AIPE.WorldView.getFocusIssue(world)
        : ((world && world.metrics && world.metrics.issues && world.metrics.issues[0]) || null);
      lines = sess ? sess.getLines('desk') : [];
      fileCardHtml = renderFileEditorCard(world, 'desk', focusIss);
      toolBarHtml = renderEraDeployAppBar(world, !!fileCardHtml);
      guidedBarHtml = renderEraActiveIssueBar(world);
    }

    var showFileCard = !!(fileCardHtml && !termUi.editorCollapsed);
    return (
      '<div class="term-popup-inner' + (showFileCard ? ' has-file-editor' : '') + '">' +
      pipelineHtml +
      toolBarHtml +
      guidedBarHtml +
      '<div class="term-split-pane' + (showFileCard ? ' has-file-editor' : '') + '">' +
      '<div class="term-main-col">' +
      '<pre id="world-shell-log" class="term-transcript mono">' + lines.map(esc).join('\n') + '</pre>' +
      footerHtml +
      '<div class="term-input-bar">' +
      '<span class="term-prompt-sigil mono">$</span>' +
      '<input id="world-shell-input" type="text" class="term-cmd-input mono" data-context="' + esc(ctx) + '" placeholder="' + esc(placeholder) + '" autocomplete="off" />' +
      '<button type="button" class="btn btn-primary btn-xs" data-action="world-shell-exec" data-context="' + esc(ctx) + '">Run</button>' +
      '</div></div>' +
      (showFileCard ? fileCardHtml : '') +
      '</div></div>'
    );
  }

  function stopActiveStream(flush, scheduler) {
    var sched = scheduler || termUi.streamScheduler;
    var clearFn = (sched && sched.clearInterval) || (typeof clearInterval === 'function' ? clearInterval : null);
    if (flush && termUi.activeStream) {
      var strm = termUi.activeStream;
      while (strm.idx < strm.streamLines.length) {
        strm.linesArr.push(strm.streamLines[strm.idx++]);
      }
      (strm.tailLines || []).forEach(function (l) { strm.linesArr.push(l); });
      if (strm.linesArr.length > strm.maxKeep) strm.linesArr.splice(0, strm.linesArr.length - strm.maxKeep);
      var el = byId(strm.logElId);
      if (el) {
        el.textContent = strm.linesArr.join('\n');
        el.scrollTop = el.scrollHeight;
      }
      termUi.activeStream = null;
    }
    if (termUi.streamTimer && clearFn) {
      clearFn(termUi.streamTimer);
      termUi.streamTimer = null;
    }
    if (!flush) termUi.activeStream = null;
  }

  function streamLinesToLog(linesArr, streamLines, tailLines, logElId, maxKeep, scheduler) {
    stopActiveStream(true, scheduler);
    var setFn = (scheduler && scheduler.setInterval) || (typeof window !== 'undefined' && typeof setInterval === 'function' ? setInterval : null);
    var canStream = !!(setFn && streamLines && streamLines.length > 1);
    if (!canStream) {
      (streamLines || []).forEach(function (l) { linesArr.push(l); });
      (tailLines || []).forEach(function (l) { linesArr.push(l); });
      if (linesArr.length > maxKeep) linesArr.splice(0, linesArr.length - maxKeep);
      return false;
    }
    var strm = { linesArr: linesArr, streamLines: streamLines, tailLines: tailLines || [], logElId: logElId, maxKeep: maxKeep, idx: 1 };
    termUi.activeStream = strm;
    termUi.streamScheduler = scheduler || null;
    linesArr.push(streamLines[0]);
    var pump = function () {
      var el = byId(logElId);
      if (strm.idx < strm.streamLines.length) {
        strm.linesArr.push(strm.streamLines[strm.idx++]);
      } else {
        (strm.tailLines || []).forEach(function (l) { strm.linesArr.push(l); });
        if (strm.linesArr.length > strm.maxKeep) strm.linesArr.splice(0, strm.linesArr.length - strm.maxKeep);
        stopActiveStream(false, scheduler);
      }
      if (el) {
        el.textContent = strm.linesArr.join('\n');
        el.scrollTop = el.scrollHeight;
      }
    };
    termUi.streamTimer = setFn(pump, 380);
    return true;
  }

  // Runs the command and returns the function that shows its result, or null when there was nothing to run.
  function submitCommand(world, contextId, rawCmd, ctx) {
    var sess = getTermSession();
    if (!world || !sess) return null;
    var cId = (contextId && String(contextId).indexOf('s0-') === 0) ? String(contextId) : 'desk';
    var isS0 = cId !== 'desk';
    var cmd = String(rawCmd || '').trim();
    if (!cmd) return null;

    var out = sess.submit(world, cId, cmd);
    var res = out.res;
    if (res.clear) {
      stopActiveStream(false);
    } else if (out.shouldStream) {
      streamLinesToLog(out.lines, out.streamLines, out.tailLines, 'world-shell-log', 90);
    }

    if (isS0) {
      if (res.ok) {
        AIPE.Sound && AIPE.Sound.pass();
        if (res.justBuilt) {
          AIPE.WorldNav && AIPE.WorldNav.ensurePlayerUnstuck && AIPE.WorldNav.ensurePlayerUnstuck(world);
          AIPE.WorldCanvas && AIPE.WorldCanvas.triggerJuice && AIPE.WorldCanvas.triggerJuice('fix', 165, 165, 'ONLINE!');
          AIPE.toast && AIPE.toast('Built ' + res.comp.shortName + '! Step back to the floor to see it online.', 'success');
        }
      } else {
        AIPE.Sound && (res.infoOnly ? AIPE.Sound.terminalKey() : AIPE.Sound.fail());
      }
    } else {
      if (res.trustDelta && res.alertNpc && AIPE.State.adjustTrust) {
        AIPE.State.adjustTrust(res.alertNpc, res.trustDelta, 'urgent');
      }
      if (res.capturedEvidence && res.capturedEvidence.length) {
        AIPE.WorldCanvas && AIPE.WorldCanvas.triggerJuice && AIPE.WorldCanvas.triggerJuice('evidence', 165, 165, '+EVIDENCE');
        AIPE.toast && AIPE.toast('Captured Evidence: ' + res.capturedEvidence[0].title, 'info');
      }
      AIPE.Sound && AIPE.Sound.terminalKey();
    }

    AIPE.State.save();
    return function () { drawCommandResult(world, cId, ctx); };
  }

  function drawCommandResult(world, cId, ctx) {
    var isS0 = cId !== 'desk';
    AIPE.App && AIPE.App.updateHud && AIPE.App.updateHud();
    if (ctx && ctx.renderFloorHudPill) ctx.renderFloorHudPill();
    if (ctx && ctx.renderMissionRail) ctx.renderMissionRail();
    if (ctx && ctx.renderStationOnly) ctx.renderStationOnly();
    if (isS0 && typeof window !== 'undefined' && AIPE.WorldCanvas && AIPE.WorldCanvas.drawFoundationPreview) {
      AIPE.WorldCanvas.drawFoundationPreview(byId('s0-build-preview'), cId, world);
    } else if (!isS0 && typeof window !== 'undefined' && AIPE.WorldCanvas && AIPE.WorldCanvas.drawEraComponentPreview) {
      AIPE.WorldCanvas.drawEraComponentPreview(byId('era-component-preview'), world, getActiveEraFile(world));
    }
    AIPE.PhoneView && AIPE.PhoneView.render();
  }

  function focusCommandLine(ctx) {
    if (ctx && ctx.focusNoScroll) ctx.focusNoScroll(byId('world-shell-input'));
  }

  function runCommand(world, contextId, rawCmd, ctx) {
    var draw = submitCommand(world, contextId, rawCmd, ctx);
    if (!draw) return;
    draw();
    focusCommandLine(ctx);
  }

  function handleKeyDown(e, world, ctx) {
    if (!e || !e.target || e.target.id !== 'world-shell-input') return false;
    var termCtx = e.target.getAttribute('data-context') || world.activeStation || 'desk';
    var sess = getTermSession();
    if (AIPE.Sound && AIPE.Sound.keyThock && e.key && ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].indexOf(e.key) === -1) {
      AIPE.Sound.keyThock(e.key === 'Enter' || e.key === ' ' || e.key === 'Backspace');
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      AIPE.KeepTyping.done(e.target);
      runCommand(world, termCtx, e.target.value, ctx);
      return true;
    }
    if (e.key === 'Tab' && sess) {
      e.preventDefault();
      var compRes = sess.complete(world, termCtx, e.target.value);
      if (compRes.value !== null) {
        e.target.value = compRes.value;
      } else if (compRes.candidates.length > 1) {
        if (ctx && ctx.renderStationOnly) ctx.renderStationOnly();
        var sEl = byId('world-shell-input');
        if (sEl) {
          sEl.value = e.target.value;
          if (ctx && ctx.focusNoScroll) ctx.focusNoScroll(sEl);
        }
      }
      return true;
    }
    if (e.key === 'ArrowUp' && sess) {
      var prevCmd = sess.historyPrev(termCtx);
      if (prevCmd !== null) {
        e.preventDefault();
        e.target.value = prevCmd;
        return true;
      }
    }
    if (e.key === 'ArrowDown' && sess) {
      var nextCmd = sess.historyNext(termCtx);
      if (nextCmd !== null) {
        e.preventDefault();
        e.target.value = nextCmd;
        return true;
      }
    }
    return false;
  }

  function handleAction(action, el, world, ctx) {
    if (action === 'world-era-intro-continue') {
      var eiIdx = parseInt((el && el.getAttribute('data-era')) || world.eraIdx || '1', 10) || 1;
      markEraIntroSeen(world, eiIdx);
      termUi.eraIntroPeek[eiIdx] = false;
      AIPE.Sound && AIPE.Sound.click();
      AIPE.State && AIPE.State.save && AIPE.State.save();
      if (ctx && ctx.renderFloorHudPill) ctx.renderFloorHudPill();
      if (ctx && ctx.renderStationOnly) ctx.renderStationOnly();
      if (ctx && ctx.focusNoScroll) ctx.focusNoScroll(byId('world-shell-input'));
      return true;
    }
    if (action === 'world-era-intro-toggle') {
      var etIdx = parseInt((el && el.getAttribute('data-era')) || world.eraIdx || '1', 10) || 1;
      termUi.eraIntroPeek[etIdx] = !termUi.eraIntroPeek[etIdx];
      AIPE.Sound && AIPE.Sound.click();
      if (ctx && ctx.renderStationOnly) ctx.renderStationOnly();
      return true;
    }
    if (action === 'world-era-nudge-next' || action === 'world-era-nudge-reset' || action === 'world-era-show-cmd') {
      var enIss = el && el.getAttribute('data-issue');
      if (enIss) {
        if (action === 'world-era-nudge-reset') {
          setEraHintLevel(enIss, 0);
        } else if (action === 'world-era-show-cmd') {
          setEraHintLevel(enIss, 2);
        } else {
          setEraHintLevel(enIss, Math.min(2, getEraHintLevel(enIss) + 1));
        }
        AIPE.Sound && AIPE.Sound.click();
        if (ctx && ctx.renderMissionRail) ctx.renderMissionRail();
        if (ctx && ctx.renderStationOnly) ctx.renderStationOnly();
      }
      return true;
    }
    if (action === 'world-era-fill-cmd') {
      var fillCmd = (el && el.getAttribute('data-cmd')) || '';
      if (!fillCmd) return true;
      var curEraN = (world && world.eraIdx) || 1;
      markEraIntroSeen(world, curEraN);
      termUi.eraIntroPeek[curEraN] = false;
      if (world.activeStation !== 'desk' && ctx && ctx.openStation) {
        ctx.openStation('desk');
      } else if (ctx && ctx.renderStationOnly) {
        ctx.renderStationOnly();
      }
      var eraInp = byId('world-shell-input');
      if (eraInp) {
        eraInp.value = fillCmd;
        if (ctx && ctx.focusNoScroll) ctx.focusNoScroll(eraInp);
        if (typeof eraInp.setSelectionRange === 'function') {
          eraInp.setSelectionRange(fillCmd.length, fillCmd.length);
        }
      }
      AIPE.Sound && AIPE.Sound.click();
      return true;
    }
    if (action === 'world-era-inspect-file') {
      var inspFile = (el && el.getAttribute('data-file')) || '';
      if (!inspFile) return true;
      var curEraI = (world && world.eraIdx) || 1;
      markEraIntroSeen(world, curEraI);
      termUi.eraIntroPeek[curEraI] = false;
      if (world.activeStation !== 'desk' && ctx && ctx.openStation) {
        ctx.openStation('desk');
      }
      runCommand(world, 'desk', 'cat ' + inspFile, ctx);
      return true;
    }
    if (action === 'world-s0-intro-continue') {
      var icPadId = (el && el.getAttribute('data-pad')) || world.activeStation;
      if (icPadId && AIPE.BeginnerGuide && AIPE.BeginnerGuide.markStage0IntroSeen) {
        AIPE.BeginnerGuide.markStage0IntroSeen(world, icPadId);
      }
      if (icPadId) termUi.introPeek[icPadId] = false;
      AIPE.Sound && AIPE.Sound.click();
      AIPE.State && AIPE.State.save && AIPE.State.save();
      if (ctx && ctx.renderStationOnly) ctx.renderStationOnly();
      if (icPadId && typeof window !== 'undefined' && AIPE.WorldCanvas && AIPE.WorldCanvas.drawFoundationPreview) {
        AIPE.WorldCanvas.drawFoundationPreview(byId('s0-build-preview'), icPadId, world);
      }
      if (ctx && ctx.focusNoScroll) ctx.focusNoScroll(byId('world-shell-input'));
      return true;
    }
    if (action === 'world-s0-intro-toggle') {
      var itPadId = (el && el.getAttribute('data-pad')) || world.activeStation;
      if (itPadId) {
        termUi.introPeek[itPadId] = !termUi.introPeek[itPadId];
      }
      AIPE.Sound && AIPE.Sound.click();
      if (ctx && ctx.renderStationOnly) ctx.renderStationOnly();
      if (itPadId && !termUi.introPeek[itPadId] && typeof window !== 'undefined' && AIPE.WorldCanvas && AIPE.WorldCanvas.drawFoundationPreview) {
        AIPE.WorldCanvas.drawFoundationPreview(byId('s0-build-preview'), itPadId, world);
      }
      return true;
    }
    if (action === 'world-s0-nudge-next' || action === 'world-s0-nudge-reset' || action === 'world-s0-show-cmd') {
      var nPadId = (el && el.getAttribute('data-pad')) || world.activeStation;
      var nPad = AIPE.BeginnerGuide && AIPE.BeginnerGuide.getStage0Component && AIPE.BeginnerGuide.getStage0Component(nPadId);
      var nEntry = (world.academyBuild && world.academyBuild[nPadId]) || { steps: [], built: false };
      var nIdxAttr = el && el.getAttribute('data-step');
      var nIdx = nIdxAttr !== null && nIdxAttr !== '' ? (parseInt(nIdxAttr, 10) || 0) : getActiveStepIndex(nPad, nEntry);
      if (action === 'world-s0-nudge-reset') {
        setHintLevel(nPadId, nIdx, 0);
      } else if (action === 'world-s0-show-cmd') {
        setHintLevel(nPadId, nIdx, 2);
      } else {
        setHintLevel(nPadId, nIdx, Math.min(2, getHintLevel(nPadId, nIdx) + 1));
      }
      AIPE.Sound && AIPE.Sound.click();
      if (ctx && ctx.renderMissionRail) ctx.renderMissionRail();
      if (ctx && ctx.renderStationOnly) ctx.renderStationOnly();
      if (nPadId && typeof window !== 'undefined' && AIPE.WorldCanvas && AIPE.WorldCanvas.drawFoundationPreview) {
        AIPE.WorldCanvas.drawFoundationPreview(byId('s0-build-preview'), nPadId, world);
      }
      return true;
    }
    if (action === 'world-s0-fill-step') {
      var gPadId = (el && el.getAttribute('data-pad')) || world.activeStation;
      var bgApi = AIPE.BeginnerGuide;
      var gPad = bgApi && bgApi.getStage0Component && bgApi.getStage0Component(gPadId);
      if (!gPad) return true;
      var gEntry = (world.academyBuild && world.academyBuild[gPadId]) || { steps: [], built: false };
      var gIdx = getActiveStepIndex(gPad, gEntry);
      var gRec = (bgApi && bgApi.getStage0RecommendedCommand)
        ? bgApi.getStage0RecommendedCommand(world, gPadId, gIdx)
        : null;
      var gCmd = (gRec && gRec.cmd) || (gPad.steps[gIdx] && gPad.steps[gIdx].cmd) || '';
      if (!gCmd) return true;
      if (bgApi && bgApi.markStage0IntroSeen) bgApi.markStage0IntroSeen(world, gPadId);
      termUi.introPeek[gPadId] = false;
      if (world.activeStation !== gPadId && ctx && ctx.openStation) {
        ctx.openStation(gPadId);
      }
      var inpFill = byId('world-shell-input');
      if (inpFill) {
        inpFill.value = gCmd;
        if (ctx && ctx.focusNoScroll) ctx.focusNoScroll(inpFill);
        if (typeof inpFill.setSelectionRange === 'function') {
          inpFill.setSelectionRange(gCmd.length, gCmd.length);
        }
      }
      AIPE.Sound && AIPE.Sound.click();
      return true;
    }
    if (action === 'world-shell-exec') {
      var inp = byId('world-shell-input');
      var execCtx = (el && el.getAttribute('data-context')) || (inp && inp.getAttribute('data-context')) || world.activeStation || 'desk';
      AIPE.KeepTyping.done(inp);
      if (inp) runCommand(world, execCtx, inp.value, ctx);
      return true;
    }
    if (action === 'world-s0-tool-init') {
      var tPadId2 = el.getAttribute('data-pad') || world.activeStation;
      var tAct = el.getAttribute('data-tool-action');
      var sessInit = getTermSession();
      if (tPadId2 && tAct && AIPE.BeginnerGuide && AIPE.BeginnerGuide.triggerStage0ToolInit) {
        var toolRes = AIPE.BeginnerGuide.triggerStage0ToolInit(world, tPadId2, tAct);
        var toolOut = toolRes.customOutput || toolRes.output || '';
        var addL = toolOut ? toolOut.split('\n') : [];
        if (toolRes.reaction) addL.push(toolRes.reaction);
        if (sessInit && addL.length) sessInit.appendLines(tPadId2, addL);
        AIPE.Sound && AIPE.Sound.pass();
        AIPE.State.save();
        if (ctx && ctx.renderFloorHudPill) ctx.renderFloorHudPill();
        if (ctx && ctx.renderMissionRail) ctx.renderMissionRail();
        if (ctx && ctx.renderStationOnly) ctx.renderStationOnly();
        if (typeof window !== 'undefined' && AIPE.WorldCanvas && AIPE.WorldCanvas.drawFoundationPreview) {
          AIPE.WorldCanvas.drawFoundationPreview(byId('s0-build-preview'), tPadId2, world);
        }
        if (ctx && ctx.focusNoScroll) ctx.focusNoScroll(byId('world-shell-input'));
      }
      return true;
    }
    if (action === 'world-file-edit') {
      var edFile = el && el.getAttribute('data-file');
      var edKey = el && el.getAttribute('data-key');
      var edVal = el ? el.value : '';
      var edCtx = (world && world.activeStation && String(world.activeStation).indexOf('s0-') === 0) ? world.activeStation : 'desk';
      var emptied = !el || (edVal === '' && !AIPE.KeepTyping.isUnreadable(el));
      var refused = emptied ? '' : AIPE.WorldSim.whyRefused(world, edFile, edKey, edVal);
      if (refused) AIPE.toast && AIPE.toast(refused, 'err');
      if (edFile && edKey && !emptied && !refused) {
        AIPE.KeepTyping.done(el);
        var drawEdit = submitCommand(world, edCtx, 'set ' + edFile + ' ' + edKey + ' ' + edVal, ctx);
        if (drawEdit) {
          // Enter goes on to the command line; after a click or Tab the player stays where they went.
          var toCommandLine = AIPE.KeepTyping.isEnterDown();
          AIPE.KeepTyping.afterPress(function () {
            drawEdit();
            if (toCommandLine) focusCommandLine(ctx);
          });
        }
      } else if (el) {
        el.value = el.defaultValue; // nothing to set, so show the value the game kept
      }
      return true;
    }
    if (action === 'world-file-tab') {
      var tabFile = el && el.getAttribute('data-file');
      if (tabFile) {
        termUi.selectedEraFile = tabFile;
        AIPE.Sound && AIPE.Sound.click();
        if (ctx && ctx.renderStationOnly) ctx.renderStationOnly();
      }
      return true;
    }
    if (action === 'world-file-editor-toggle') {
      termUi.editorCollapsed = !termUi.editorCollapsed;
      AIPE.Sound && AIPE.Sound.click();
      if (ctx && ctx.renderStationOnly) ctx.renderStationOnly();
      return true;
    }
    if (action === 'world-s0-test-now') {
      var tPad = el.getAttribute('data-pad');
      if (world.activeStation === tPad) {
        runCommand(world, tPad, 'test', ctx);
      } else {
        var sessTest = getTermSession();
        var tRes = AIPE.BeginnerGuide && AIPE.BeginnerGuide.runStage0LiveTest
          ? AIPE.BeginnerGuide.runStage0LiveTest(world, tPad)
          : null;
        if (tRes) {
          var testLines = ['$ test'].concat(tRes.output.split('\n'));
          if (tRes.reaction) testLines.push(tRes.reaction);
          if (sessTest) sessTest.appendLines(tPad, testLines);
          AIPE.toast && AIPE.toast(tRes.output.split('\n')[0], tRes.ok ? 'success' : 'warn');
        }
        if (ctx && ctx.walkToTarget) ctx.walkToTarget(tPad);
      }
      return true;
    }
    return false;
  }

  function resetStage0() {
    stopActiveStream(false);
    termUi.introPeek = {};
    termUi.hintLevel = {};
    if (termUi.termSession) termUi.termSession.resetStage0();
  }

  function getDeskLines() {
    var sess = getTermSession();
    return sess ? sess.getLines('desk') : [];
  }

  AIPE.WorldTerminalView = {
    renderPopup: renderPopup,
    stopActiveStream: stopActiveStream,
    streamLinesToLog: streamLinesToLog,
    runCommand: runCommand,
    handleKeyDown: handleKeyDown,
    handleAction: handleAction,
    resetStage0: resetStage0,
    getHintLevel: getHintLevel,
    setHintLevel: setHintLevel,
    getEraHintLevel: getEraHintLevel,
    setEraHintLevel: setEraHintLevel,
    hasSeenEraIntro: hasSeenEraIntro,
    markEraIntroSeen: markEraIntroSeen,
    setEraIntroPeek: setEraIntroPeek,
    renderPipelinePills: renderPipelinePills,
    getDeskLines: getDeskLines,
    getActiveEraFile: getActiveEraFile
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.WorldTerminalView;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
