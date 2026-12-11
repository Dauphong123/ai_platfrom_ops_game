(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var termUi = {
    termSession: null,
    streamTimer: null,
    streamScheduler: null,
    activeStream: null
  };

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

  function renderStage0ToolApp(world, padId) {
    var entry = (world.academyBuild && world.academyBuild[padId]) || { steps: [], built: false };
    var st = entry.steps || [];
    var ts = world.s0ToolState || {};
    var title = 'LIVE TOOL APP';
    var pills = [];
    var actionBtn = '';

    if (padId === 's0-git') {
      title = 'GIT HOST & WORKSPACE APP';
      pills = [
        { k: 'origin', v: st[0] ? 'kestrel-ai' : 'none', ok: !!st[0] },
        { k: '.git', v: st[1] ? 'main' : 'uninit', ok: !!st[1] },
        { k: 'Makefile', v: st[3] ? 'committed' : (ts.gitStaged ? 'staged' : (st[2] ? 'unstaged' : 'default')), ok: !!st[3] },
        { k: 'push', v: st[4] ? 'origin/main' : 'pending', ok: !!st[4] }
      ];
      if (!st[0]) {
        actionBtn = '<button type="button" class="btn btn-primary btn-xs" data-action="world-s0-tool-init" data-pad="s0-git" data-tool-action="git-repo">Create New Repo (kestrel-ai)</button>';
      }
    } else if (padId === 's0-docker') {
      title = 'DOCKER DESKTOP APP';
      pills = [
        { k: 'Engine', v: st[0] ? 'Running' : 'Stopped', ok: !!st[0] },
        { k: 'Image', v: st[2] ? 'proxy:v1' : (st[1] ? 'Dockerfile OK' : 'none'), ok: !!st[2] },
        { k: 'Container', v: st[4] ? ':8000 200 OK' : (st[3] ? ':8000 Up' : 'none'), ok: !!st[4] },
        { k: 'Registry', v: st[5] ? 'ghcr.io OK' : 'local', ok: !!st[5] }
      ];
      if (!st[0]) {
        actionBtn = '<button type="button" class="btn btn-primary btn-xs" data-action="world-s0-tool-init" data-pad="s0-docker" data-tool-action="docker-engine">Start Docker Engine</button>';
      }
    } else if (padId === 's0-k8s-cp') {
      title = 'K8S CLUSTER MONITOR';
      pills = [
        { k: 'ControlPlane', v: st[0] ? 'etcd+api' : 'offline', ok: !!st[0] },
        { k: 'kubeconfig', v: st[1] ? '~/.kube/config' : 'missing', ok: !!st[1] },
        { k: 'CNI', v: st[3] ? 'Cilium' : 'missing', ok: !!st[3] },
        { k: 'Node', v: st[4] ? 'Ready' : (st[2] ? 'NotReady' : 'unknown'), ok: !!st[4] }
      ];
    } else if (padId === 's0-k8s-worker') {
      title = 'GPU NODE & WORKLOADS';
      pills = [
        { k: 'nvidia-smi', v: st[0] ? 'H100 OK' : 'blocked', ok: !!st[0] },
        { k: 'Worker', v: st[1] ? 'Ready' : 'unjoined', ok: !!st[1] },
        { k: 'GPU Plugin', v: st[2] ? 'gpu: 1' : '0', ok: !!st[2] },
        { k: 'vLLM + Proxy', v: st[5] ? 'Logs OK' : (st[4] ? 'Running' : (st[3] ? 'vLLM Up' : 'none')), ok: !!st[5] }
      ];
    } else {
      title = 'GATEWAY & TELEMETRY';
      pills = [
        { k: 'HTTPRoute', v: st[0] ? 'PROGRAMMED' : '503', ok: !!st[0] },
        { k: 'curl -N', v: st[1] ? '240ms TTFT' : 'untested', ok: !!st[1] },
        { k: '/metrics', v: st[2] ? 'scraping' : 'off', ok: !!st[2] },
        { k: 'Verify', v: st[3] ? 'PASS' : 'pending', ok: !!st[3] }
      ];
    }

    var pillsHtml = pills.map(function (p) {
      return '<span class="tool-kv-pill mono ' + (p.ok ? 'is-ok' : '') + '">' + esc(p.k) + ': ' + esc(p.v) + '</span>';
    }).join('');

    return (
      '<div class="live-tool-app">' +
      '<canvas id="s0-build-preview" class="s0-build-preview" width="160" height="92"></canvas>' +
      '<div class="tool-app-main">' +
      '<div class="tool-app-head"><strong class="mono">' + esc(title) + '</strong>' + actionBtn + '</div>' +
      '<div class="tool-app-grid">' + pillsHtml + '</div>' +
      '</div></div>'
    );
  }

  function renderEraDeployAppBar(world) {
    var sim = AIPE.WorldSim;
    var unapp = sim && sim.getUnappliedFiles ? sim.getUnappliedFiles(world) : [];
    var ds = (world && world.deployState) || { gitStaged: [], gitCommitted: [], imageBuilt: false, imagePushed: false };
    var imgDirty = sim && sim.isImageDirty ? sim.isImageDirty(world) : false;
    var k8sLive = sim && sim.parseKeyValues ? sim.parseKeyValues((world.files && world.files['platform/k8s/deployment.yaml']) || '') : {};
    var argo = k8sLive.gitops_sync === 'argocd';
    return (
      '<div class="live-tool-app is-era-bar">' +
      '<div class="tool-app-main">' +
      '<div class="tool-app-head"><strong class="mono">DEPLOY PIPELINE (WORKING TREE &rarr; LIVE CLUSTER)</strong></div>' +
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
    var lines;

    if (isS0) {
      var bg = AIPE.BeginnerGuide;
      var pad = bg.getStage0Component(ctx);
      if (!pad) return '<p class="muted">Unknown foundation.</p>';
      var prog = bg.getStage0Progress(world);
      var entry = (world.academyBuild && world.academyBuild[ctx]) || { steps: [], built: false };
      lines = sess
        ? sess.getLines(ctx, ['Kestrel Era 0 Terminal — ' + pad.shortName + '. Follow the active step on the left (type help, ls, cat <file>, test).'])
        : [];
      toolBarHtml = renderStage0ToolApp(world, ctx);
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
      lines = sess ? sess.getLines('desk') : [];
      toolBarHtml = renderEraDeployAppBar(world);
    }

    return (
      '<div class="term-popup-inner">' +
      toolBarHtml +
      '<pre id="world-shell-log" class="term-transcript mono">' + lines.map(esc).join('\n') + '</pre>' +
      footerHtml +
      '<div class="term-input-bar">' +
      '<span class="term-prompt-sigil mono">$</span>' +
      '<input id="world-shell-input" type="text" class="term-cmd-input mono" data-context="' + esc(ctx) + '" placeholder="' + esc(placeholder) + '" autocomplete="off" />' +
      '<button type="button" class="btn btn-primary btn-xs" data-action="world-shell-exec" data-context="' + esc(ctx) + '">Run</button>' +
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

  function runCommand(world, contextId, rawCmd, ctx) {
    var sess = getTermSession();
    if (!world || !sess) return;
    var cId = (contextId && String(contextId).indexOf('s0-') === 0) ? String(contextId) : 'desk';
    var isS0 = cId !== 'desk';
    var cmd = String(rawCmd || '').trim();
    if (!cmd) return;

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
    AIPE.App && AIPE.App.updateHud && AIPE.App.updateHud();
    if (ctx && ctx.renderFloorHudPill) ctx.renderFloorHudPill();
    if (ctx && ctx.renderMissionRail) ctx.renderMissionRail();
    if (ctx && ctx.renderStationOnly) ctx.renderStationOnly();
    if (isS0 && typeof window !== 'undefined' && AIPE.WorldCanvas && AIPE.WorldCanvas.drawFoundationPreview) {
      AIPE.WorldCanvas.drawFoundationPreview(byId('s0-build-preview'), cId, world);
    }
    AIPE.PhoneView && AIPE.PhoneView.render();
    if (ctx && ctx.focusNoScroll) ctx.focusNoScroll(byId('world-shell-input'));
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
    if (action === 'world-shell-exec') {
      var inp = byId('world-shell-input');
      var execCtx = (el && el.getAttribute('data-context')) || (inp && inp.getAttribute('data-context')) || world.activeStation || 'desk';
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
    getDeskLines: getDeskLines
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.WorldTerminalView;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
