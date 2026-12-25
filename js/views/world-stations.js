(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  function esc(s) {
    return AIPE.esc ? AIPE.esc(s) : String(s || '');
  }

  function rich(s) {
    return AIPE.Visuals && AIPE.Visuals.formatRich ? AIPE.Visuals.formatRich(s) : esc(s);
  }

  function byId(id) {
    return typeof document !== 'undefined' ? document.getElementById(id) : null;
  }

  function renderStationRoleBanner(title, body, eraNum) {
    var eNum = parseInt(eraNum, 10) || 1;
    var eras = AIPE.WORLD_ERAS || [];
    var hasBrief = !!(eras[eNum] && eras[eNum].chapterIntro);
    return (
      '<div class="station-role-banner mb-12">' +
      '<div class="station-role-copy">' +
      '<strong>' + esc(title) + '</strong>' +
      '<div class="muted">' + esc(body) + '</div>' +
      '</div>' +
      (hasBrief ? '<button type="button" class="btn btn-ghost btn-xs" data-action="world-era-open-brief">Era ' + eNum + ' briefing</button>' : '') +
      '</div>'
    );
  }

  function renderRack(world) {
    var sel = AIPE.WorldTopology ? AIPE.WorldTopology.getSelectedNode() : 'proxy';
    var visible = AIPE.WorldTopology ? AIPE.WorldTopology.getVisibleNodes(world.eraIdx || 0) : [];
    var insHtml = AIPE.WorldTopology ? AIPE.WorldTopology.renderInspectorHtml(world, sel) : '';
    var m = world.metrics || {};

    return (
      renderStationRoleBanner(
        'Live Cluster Map (Server Rack)',
        'Watch live traffic flow across your Gateway, Proxy, and GPUs. Click any box below to inspect why it is healthy or overloaded.',
        world.eraIdx || 1
      ) +
      '<div class="summary-top">' +
      '<span class="pill mono">TTFT: ' + m.ttftMs + 'ms | ITL: ' + m.itlMs + 'ms</span>' +
      '<span class="pill mono">Throughput: ' + m.rps + ' req/s | Err: ' + m.errorRatePct + '%</span>' +
      '</div>' +
      '<div class="topology-canvas-wrap mt-8">' +
      '<canvas id="topology-canvas" width="740" height="264"></canvas>' +
      '</div>' +
      '<div class="filter-group mt-8">' +
      visible.map(function (n) {
        return '<button type="button" class="chip ' + (sel === n.id ? 'is-active' : '') +
          '" data-action="world-topo-node" data-node="' + esc(n.id) + '">' + esc(n.title) + '</button>';
      }).join('') +
      '</div>' +
      '<div class="mt-12">' + insHtml + '</div>'
    );
  }

  function renderWhiteboard(world, ctx) {
    var qst = ctx.getQuestStatus(world);
    var notes = (AIPE.WHITEBOARD_NOTES || [])[Math.max(0, (world.eraIdx || 0) - 1)] || (AIPE.WHITEBOARD_NOTES || [])[0] || []; // notes start at Era 1
    return (
      renderStationRoleBanner(
        'Blueprints & Capacity Math (Whiteboard)',
        'Practice architecture diagrams (-10% cloud spend) and capacity formulas (+3% Error Budget) safely without breaking live traffic.',
        world.eraIdx || 1
      ) +
      '<div class="station-quest-grid mb-12">' +
      '<div class="station-quest-card">' +
      '<div class="summary-top"><strong>Integrated Era Blueprint: ' + esc(qst.spec.blueprintTitle) + '</strong>' +
      '<span class="pill ' + (qst.blueprintDone ? 'pill-ok' : 'pill-accent') + ' mono">' +
      (qst.blueprintDone ? 'ACTIVE (-10% CLOUD SPEND)' : 'REWARD: -10% SPEND') + '</span></div>' +
      '<p class="muted">Wire the Era architecture cleanly (&gt;=80%) on the Interactive Whiteboard to cut live monthly cloud spend across the cluster.</p>' +
      '<div class="pane-actions mt-8">' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="world-open-era-blueprint">Open Era Blueprint &rarr;</button>' +
      '</div></div>' +
      '<div class="station-quest-card">' +
      '<div class="summary-top"><strong>Interactive Simulator: ' + esc(qst.spec.mathSim.label) + '</strong>' +
      '<span class="pill mono">' + qst.mathCount + ' / 32 Drills Solved</span></div>' +
      '<p class="muted">Test capacity math &amp; queue scaling interactively. Each solved math drill restores Error Budget (+3%). Drills raise your Level, never Rank or trust.</p>' +
      '<div class="pane-actions mt-8">' +
      '<button type="button" class="btn btn-secondary btn-sm" data-action="world-open-era-math">Launch Simulator &rarr;</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-action="world-open-tool" data-tool="mathlab">All 32 Math Drills</button>' +
      '</div></div>' +
      '</div>' +
      '<p class="muted">Formula sticky notes pinned for Era ' + (world.eraIdx || 0) + '.</p>' +
      '<div class="building-blocks-grid mt-8">' +
      notes.map(function (n) {
        return '<div class="bb-chip"><strong class="mono">' + esc(n.title) + '</strong><p class="muted">' + rich(n.body) + '</p></div>';
      }).join('') +
      '</div>'
    );
  }

  function renderWarRoom(world, ctx) {
    var m = world.metrics || {};
    var faults = world.activeFaults || [];
    var st = AIPE.State.get();
    var qst = ctx.getQuestStatus(world);
    var canRecover = world.lockdown && (m.criticalCount || 0) === 0 && faults.length === 0;
    var allIncs = AIPE.INCIDENTS || [];

    var eraLabsHtml = qst.spec.incidentIds.map(function (incId) {
      var inc = allIncs.find(function (x) { return x.id === incId; }) || { id: incId, drillNumber: 'Lab', title: incId, severity: 'SEV-2' };
      var sc = (st.incidentScores || {})[incId];
      var passed = !!(sc && sc.bestScore >= 8);
      return (
        '<div class="station-quest-card">' +
        '<div class="summary-top"><strong>' + esc(inc.drillNumber + ' · ' + inc.title) + '</strong>' +
        '<span class="pill ' + (passed ? 'pill-ok' : 'pill-muted') + ' mono">' + (sc ? sc.bestScore + '/10' : 'UNTRIED') + '</span></div>' +
        '<div class="pane-actions mt-8">' +
        '<button type="button" class="btn ' + (passed ? 'btn-secondary' : 'btn-primary') + ' btn-sm" data-action="world-open-era-incident" data-inc="' + esc(incId) + '">Launch War Room Lab &rarr;</button>' +
        '</div></div>'
      );
    }).join('');

    return (
      renderStationRoleBanner(
        'Incident Response & Drills (War Room)',
        'Diagnose live chaos faults, lift SEV-1 lockdowns after fixing critical issues, or run Incident Labs (+15% Error Budget).',
        world.eraIdx || 1
      ) +
      '<div class="summary-top">' +
      '<span class="pill mono">Error Budget: ' + st.errorBudget.toFixed(1) + '%</span>' +
      '<span class="pill ' + (m.burnRate >= 6 ? 'pill-err' : 'pill-ok') + ' mono">Burn Rate: ' + m.burnRate + 'x</span>' +
      '</div>' +
      (world.lockdown
        ? '<div class="feedback-banner is-err mt-12"><strong>RED ALERT LOCKDOWN ACTIVE</strong><p class="mt-4">Fix all critical repo errors and active faults, then restore error budget headroom.</p>' +
          '<button type="button" class="btn btn-primary btn-sm mt-8" data-action="world-recover-lockdown"' + (canRecover ? '' : ' disabled') + '>Lift Lockdown &amp; Restore Budget</button></div>'
        : '') +
      '<h3 class="mt-16">Live Active Faults (' + faults.length + ')</h3>' +
      (faults.length
        ? faults.map(function (f) {
            return (
              '<div class="phone-item is-crit mt-8">' +
              '<strong>' + esc(f.title) + '</strong>' +
              '<div class="mono muted mt-4">' + esc(f.shellSymptom) + '</div>' +
              '<p class="mt-4">' + rich(f.fixHint) + '</p>' +
              '<div class="mt-8"><button type="button" class="btn btn-primary btn-sm" data-action="world-goto-issue" data-file="' +
              esc(f.fileHint || '') + '" data-station="desk">Go Fix in Desk &rarr;</button></div>' +
              '</div>'
            );
          }).join('')
        : '<div class="muted mt-8">No uncontained recurring chaos faults active.</div>') +
      '<h3 class="mt-16">This Era\'s Incident Labs</h3>' +
      '<p class="muted">Mastering any War Room lab (&gt;=8/10) restores +15% live Error Budget, and clears 1 active chaos fault.</p>' +
      '<div class="station-quest-grid mt-8">' + eraLabsHtml + '</div>' +
      '<div class="pane-actions mt-12">' +
      '<button type="button" class="btn btn-secondary btn-sm" data-action="world-open-tool" data-tool="pager">Browse All ' + allIncs.length + ' Incident Labs</button>' +
      '</div>'
    );
  }

  function renderBoardroom(world, ctx) {
    var review = AIPE.WorldNpcs ? AIPE.WorldNpcs.getSignOffReview(world) : { crits: [], warns: [], activeFaults: [] };
    var ending = world.endingId && AIPE.CAREER_ENDINGS && AIPE.CAREER_ENDINGS[world.endingId];
    var qst = ctx.getQuestStatus(world);

    if (ending) {
      return (
        '<section class="panel celebration-panel">' +
        '<span class="pill pill-accent mono">' + esc(ending.badge) + '</span>' +
        '<h2 class="mt-8">' + esc(ending.rank) + '</h2>' +
        '<p class="mt-8">' + rich(ending.summary) + '</p>' +
        '<p class="muted mt-8">' + rich(ending.epilogue) + '</p>' +
        (AIPE.WorldSim && AIPE.WorldSim.isJumpedCareer(world)
          ? '<p class="muted mt-8 jumped-career-note">Jumped Career — the Staff Architect ending must be earned without skipping Eras.</p>'
          : '') +
        '<div class="pane-actions mt-16">' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="phone-toggle">Open Phone Timeline Tree to Re-Branch</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-action="world-open-tool" data-tool="interview">Open Staff Interview Simulator</button>' +
        '</div></section>'
      );
    }

    return (
      renderStationRoleBanner(
        'Era ' + (world.eraIdx || 1) + ' Sign-Off & Promotion (Boardroom)',
        'When your live checks are green, present your work here to ship this Era cleanly and unlock the next Era of Kestrel AI.',
        world.eraIdx || 1
      ) +
      '<p class="muted">Ship cleanly for maximum career rank, or strengthen this Era across all integrated rooms before sign-off.</p>' +
      '<div class="station-quest-grid mt-12">' +
      '<div class="station-quest-card"><div class="summary-top"><strong>Whiteboard Blueprint</strong><span class="pill ' + (qst.blueprintDone ? 'pill-ok' : 'pill-muted') + ' mono">' + (qst.blueprintDone ? 'APPROVED' : 'OPEN') + '</span></div>' +
      '<button type="button" class="btn btn-secondary btn-xs mt-8" data-action="world-open-era-blueprint">Open Blueprint</button></div>' +
      '<div class="station-quest-card"><div class="summary-top"><strong>War Room Incident Lab</strong><span class="pill ' + (qst.pagerDone ? 'pill-ok' : 'pill-muted') + ' mono">' + qst.pagerSolvedCount + '/' + qst.spec.incidentIds.length + '</span></div>' +
      '<button type="button" class="btn btn-secondary btn-xs mt-8" data-action="world-open-era-incident" data-inc="' + esc(qst.spec.incidentIds[0]) + '">Open War Room Lab</button></div>' +
      '<div class="station-quest-card"><div class="summary-top"><strong>Desk Concept Drills</strong><span class="pill ' + (qst.drillDone ? 'pill-ok' : 'pill-muted') + ' mono">' + qst.drillCorrectCount + ' Correct</span></div>' +
      '<button type="button" class="btn btn-secondary btn-xs mt-8" data-action="world-open-era-module" data-mod="' + esc(qst.spec.moduleIds[0]) + '">Open Drills</button></div>' +
      '<div class="station-quest-card"><div class="summary-top"><strong>Staff Defense (' + esc(qst.spec.interviewFilter) + ')</strong><span class="pill ' + (qst.interviewDone ? 'pill-ok' : 'pill-muted') + ' mono">' + (qst.interviewDone ? 'DEFENDED' : 'PRACTICE') + '</span></div>' +
      '<button type="button" class="btn btn-secondary btn-xs mt-8" data-action="world-open-era-interview">Open Defense</button></div>' +
      '</div>' +
      '<div class="mt-12">' +
      '<h3>Critical Blockers (' + review.crits.length + ')</h3>' +
      (review.crits.length
        ? '<ul class="bullet-list mt-4">' + review.crits.map(function (c) { return '<li>[' + esc(c.file) + '] ' + esc(c.title) + '</li>'; }).join('') + '</ul>'
        : '<div class="muted mt-4">Zero critical blockers!</div>') +
      '<h3 class="mt-12">Tech Debt Warnings (' + review.warns.length + ')</h3>' +
      (review.warns.length
        ? '<ul class="bullet-list mt-4">' + review.warns.map(function (w) { return '<li>[' + esc(w.file) + '] ' + esc(w.title) + '</li>'; }).join('') + '</ul>'
        : '<div class="muted mt-4">Zero warnings!</div>') +
      '</div>' +
      '<div class="pane-actions mt-16">' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="world-ship-clean"' + (review.readyClean ? '' : ' disabled') + '>Ship Era Cleanly (+180 XP)</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-action="world-ship-debt"' + (review.readyDebt && !review.readyClean ? '' : ' disabled') + '>Accept Debt &amp; Ship Compromise (+110 XP)</button>' +
      '</div>'
    );
  }

  function renderNpc(world, npcId) {
    var st = AIPE.State.get();
    var meta = AIPE.WorldNpcs ? AIPE.WorldNpcs.getStoryNpcMeta(npcId) : { name: npcId, role: '' };
    var trust = (st.profile && st.profile.npcTrust && st.profile.npcTrust[npcId]) || 55;
    var mood = (st.profile && st.profile.npcMood && st.profile.npcMood[npcId]) || 'calm';
    var penalty = world.penalties && world.penalties[npcId];
    var history = (world.npcHistory && world.npcHistory[npcId]) || [];
    var evs = world.evidence || [];
    var quickQs = (AIPE.WorldNpcs && AIPE.WorldNpcs.getSuggestedQuestions)
      ? AIPE.WorldNpcs.getSuggestedQuestions(world, npcId)
      : [];
    var llmCfg = (AIPE.OptionalLLM && AIPE.OptionalLLM.getConfig) ? AIPE.OptionalLLM.getConfig() : { enabled: false, provider: 'ollama' };
    var llmOn = !!llmCfg.enabled;
    var llmBadge = llmOn ? ('AI Connected · ' + String(llmCfg.provider || 'ollama').toUpperCase()) : 'Offline Brain';

    return (
      '<div class="npc-chat-layout">' +
      '<div class="story-npc-lead">' +
      (AIPE.Visuals ? AIPE.Visuals.renderPortrait(npcId, mood, 'md', true) : '') +
      '<div style="flex:1;min-width:0;">' +
      '<div class="npc-header-line"><strong>' + esc(meta.name) + '</strong> <span class="muted">' + esc(meta.role) + '</span></div>' +
      '<div class="pane-actions mt-4" style="align-items:center;">' +
      '<span class="mono">Trust: <strong>' + trust + '%</strong></span>' +
      '<span class="pill ' + (llmOn ? 'pill-ok' : 'pill-muted') + ' mono">' + esc(llmBadge) + '</span>' +
      '<button type="button" class="btn btn-ghost btn-xs" data-action="world-open-ai-settings">AI Settings</button>' +
      '</div></div></div>' +
      (penalty
        ? '<div class="feedback-banner is-err mt-12"><strong>ACTIVE ESCALATION: ' + esc(penalty.label) + '</strong><p class="mt-4">' + esc(penalty.detail) + '</p></div>'
        : '') +
      '<div class="mt-8">' +
      '<strong>Present Captured Evidence (' + evs.length + ')</strong>' +
      '<div class="probe-btn-row mt-4">' +
      (evs.length
        ? evs.map(function (ev) {
            return '<button type="button" class="probe-cmd-btn" data-action="world-present-evidence" data-npc="' + esc(npcId) + '" data-ev="' + esc(ev.id) + '">' + esc(ev.title) + '</button>';
          }).join('')
        : '<span class="muted">No captured Evidence yet — run diagnostic CLI checks at the Desk first.</span>') +
      '</div></div>' +
      (quickQs.length
        ? '<div class="mt-8"><strong>Quick Questions</strong><div class="npc-quick-row mt-4">' +
          quickQs.map(function (qText) {
            return '<button type="button" class="probe-cmd-btn" data-action="world-npc-quick" data-npc="' + esc(npcId) + '" data-q="' + esc(qText) + '">' + esc(qText) + '</button>';
          }).join('') +
          '</div></div>'
        : '') +
      '<div id="world-npc-thread" class="ask-thread mt-8">' +
      (history.length
        ? history.map(function (h) {
            var actHtml = h.action && h.action.label
              ? '<div class="mt-8"><button type="button" class="btn btn-secondary btn-sm" data-action="world-npc-action" data-file="' + esc(h.action.file || '') + '" data-station="' + esc(h.action.station || '') + '" data-cmd="' + esc(h.action.cmd || '') + '">' + esc(h.action.label) + '</button></div>'
              : '';
            return '<div class="ask-msg ' + (h.from.indexOf('YOU') === 0 ? 'is-user' : 'is-npc') + '"><strong class="mono">' + esc(h.from) + '</strong><p class="mt-4">' + rich(h.text) + '</p>' + actHtml + '</div>';
          }).join('')
        : '<div class="muted">Ask ' + esc(meta.name.split(' ')[0]) + ' about open issues, configs, or live metrics, or tap a Quick Question above.</div>') +
      '</div>' +
      '<div class="chat-input-row mt-8">' +
      '<input id="world-npc-input" type="text" class="input" data-npc="' + esc(npcId) + '" placeholder="Ask ' + esc(meta.name.split(' ')[0]) + ' about any bug, metric, file, or runbook..." />' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="world-npc-ask" data-npc="' + esc(npcId) + '">Send</button>' +
      '</div>' +
      '<div class="npc-meta-foot mt-8">' +
      '<span class="muted">' + (llmOn ? 'External Local/BYOK AI enabled + Offline Engine' : 'Offline Knowledge Engine active (all 11 lectures + live files)') + '</span>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-action="phone-open-settings">AI Settings</button>' +
      '</div>' +
      '</div>'
    );
  }

  function renderStation(active, world, ctx) {
    if (active === 'rack') return renderRack(world);
    if (active === 'whiteboard') return renderWhiteboard(world, ctx);
    if (active === 'warroom') return renderWarRoom(world, ctx);
    if (active === 'boardroom') return renderBoardroom(world, ctx);
    if (active && active.indexOf('npc:') === 0) return renderNpc(world, active.slice(4));
    return '';
  }

  function submitNpcQuestion(world, npcId, text, focusInput, ctx) {
    var clean = String(text || '').trim();
    if (!world || !npcId || !clean || !AIPE.WorldNpcs) return;
    AIPE.WorldNpcs.askNpc(world, npcId, clean, AIPE.State, function () {
      AIPE.State.save();
      if (ctx && ctx.renderStationOnly) ctx.renderStationOnly();
      AIPE.PhoneView && AIPE.PhoneView.render();
    });
    AIPE.Sound && AIPE.Sound.slackPing();
    AIPE.State.save();
    if (ctx && ctx.renderStationOnly) ctx.renderStationOnly();
    if (focusInput && ctx && ctx.focusNoScroll) {
      ctx.focusNoScroll(byId('world-npc-input'));
    }
  }

  function handleTopologyClick(e, world, ctx) {
    var tCanvas = byId('topology-canvas');
    if (!tCanvas || e.target !== tCanvas || !AIPE.WorldTopology) return false;
    var rect = tCanvas.getBoundingClientRect();
    var lx = ((e.clientX - rect.left) / rect.width) * 740;
    var ly = ((e.clientY - rect.top) / rect.height) * 264;
    var hit = AIPE.WorldTopology.hitTest(lx, ly, (world || {}).eraIdx || 0);
    if (hit) {
      AIPE.WorldTopology.selectNode(hit);
      if (ctx && ctx.renderStationOnly) ctx.renderStationOnly();
    }
    return true;
  }

  function handleKeyDown(e, world, ctx) {
    if (e && e.target && e.target.id === 'world-npc-input' && e.key === 'Enter') {
      e.preventDefault();
      AIPE.KeepTyping.done(e.target);
      submitNpcQuestion(world, e.target.getAttribute('data-npc'), e.target.value, true, ctx);
      return true;
    }
    return false;
  }

  function handleAction(action, el, world, ctx) {
    if (action === 'world-open-era-module') {
      var modId = el.getAttribute('data-mod') || 'm0';
      var cpFlag = el.getAttribute('data-cp') === '1';
      AIPE.App && AIPE.App.openTool('campaign', { modId: modId, checkpoint: cpFlag });
      return true;
    }
    if (action === 'world-open-era-blueprint') {
      var spBp = ctx.getQuestStatus(world).spec;
      AIPE.App && AIPE.App.openTool('architect', { bpId: spBp.blueprintId });
      return true;
    }
    if (action === 'world-open-era-math') {
      var spM = ctx.getQuestStatus(world).spec;
      AIPE.App && AIPE.App.openTool('mathlab', { simId: spM.mathSim.simId, tab: 'sim' });
      return true;
    }
    if (action === 'world-open-era-incident') {
      var incTarget = el.getAttribute('data-inc') || ctx.getQuestStatus(world).spec.incidentIds[0];
      AIPE.App && AIPE.App.openTool('pager', { incId: incTarget });
      return true;
    }
    if (action === 'world-open-era-interview') {
      AIPE.App && AIPE.App.openTool('interview', { tab: 'mock' });
      return true;
    }
    if (action === 'world-open-tool') {
      var toolId = el.getAttribute('data-tool') || 'codex';
      AIPE.App && AIPE.App.openTool(toolId);
      return true;
    }
    if (action === 'world-topo-node') {
      AIPE.WorldTopology && AIPE.WorldTopology.selectNode(el.getAttribute('data-node'));
      ctx.renderStationOnly();
      return true;
    }
    if (action === 'world-topo-select' || action === 'world-topo-num') {
      var tf = el.getAttribute('data-file');
      var tk = el.getAttribute('data-key');
      var emptied = el.value === '' && !AIPE.KeepTyping.isUnreadable(el);
      var refused = emptied ? '' : AIPE.WorldSim.whyRefused(world, tf, tk, el.value);
      if (refused) AIPE.toast && AIPE.toast(refused, 'err');
      if (emptied || refused) {
        el.value = el.defaultValue; // nothing to set, so show the value the file kept
      } else if (tf && tk) {
        // Like set in the shell: the Working Tree changes; kubectl apply or git push rolls it out.
        AIPE.WorldSim.editWorkingFileKey(world, tf, tk, el.value);
        AIPE.KeepTyping.done(el);
        AIPE.State.save();
        AIPE.KeepTyping.afterPress(function () {
          ctx.renderStationOnly();
          AIPE.PhoneView && AIPE.PhoneView.render();
        });
      }
      return true;
    }
    if (action === 'world-topo-cordon') {
      AIPE.WorldSim.updateTopology(world, 'cordon-gpu2');
      AIPE.State.save();
      ctx.renderStationOnly();
      return true;
    }
    if (action === 'world-topo-burst') {
      AIPE.WorldSim.updateTopology(world, 'load-burst');
      AIPE.State.save();
      ctx.renderStationOnly();
      return true;
    }
    if (action === 'world-present-evidence') {
      var npcId = el.getAttribute('data-npc');
      var evId = el.getAttribute('data-ev');
      if (AIPE.WorldNpcs) {
        var res = AIPE.WorldNpcs.presentEvidence(world, npcId, evId, AIPE.State);
        AIPE.Sound && (res.relevant ? AIPE.Sound.pass() : AIPE.Sound.slackPing());
        AIPE.State.save();
        ctx.renderStationOnly();
      }
      return true;
    }
    if (action === 'world-open-ai-settings') {
      AIPE.PhoneView && AIPE.PhoneView.openSettings && AIPE.PhoneView.openSettings();
      return true;
    }
    if (action === 'world-npc-ask') {
      var qNpc = el.getAttribute('data-npc');
      var qInp = byId('world-npc-input');
      AIPE.KeepTyping.done(qInp);
      if (qNpc && qInp) submitNpcQuestion(world, qNpc, qInp.value, false, ctx);
      return true;
    }
    if (action === 'world-ask-npc-why') {
      var whyNpc = el.getAttribute('data-npc') || 'maya';
      var whyIssue = el.getAttribute('data-issue') || '';
      if (AIPE.WorldNpcs && AIPE.WorldNpcs.explainIssueInChat) {
        AIPE.WorldNpcs.explainIssueInChat(world, whyNpc, whyIssue);
      }
      ctx.openStation('npc:' + whyNpc);
      AIPE.State.save();
      return true;
    }
    if (action === 'world-npc-quick') {
      var qqNpc = el.getAttribute('data-npc');
      var qqText = el.getAttribute('data-q');
      submitNpcQuestion(world, qqNpc, qqText, false, ctx);
      return true;
    }
    if (action === 'world-npc-action') {
      var actCmd = el.getAttribute('data-cmd') || '';
      var actFile = el.getAttribute('data-file') || '';
      var actStation = el.getAttribute('data-station') || (actFile ? 'desk' : 'boardroom');
      if (actCmd) {
        AIPE.WorldSim.setActiveStation(world, 'desk');
        ctx.renderStationOnly();
        ctx.runShellCommand(actCmd);
      } else {
        ctx.walkToTarget(actStation);
      }
      return true;
    }
    if (action === 'world-recover-lockdown') {
      if (AIPE.WorldSim.recoverLockdown(world, AIPE.State)) {
        AIPE.State.save();
        AIPE.Sound && AIPE.Sound.checkpoint();
        AIPE.WorldCanvas && AIPE.WorldCanvas.triggerJuice && AIPE.WorldCanvas.triggerJuice('fix', 155, 375, 'LOCKDOWN LIFTED');
        ctx.renderStationOnly();
      }
      return true;
    }
    if (action === 'world-ship-clean' || action === 'world-ship-debt') {
      var shipRes = AIPE.WorldSim.shipEra(world, action === 'world-ship-clean' ? 'clean' : 'debt', { stateApi: AIPE.State });
      if (shipRes.ok) {
        AIPE.State.saveCheckpoint('Era ' + world.eraIdx + (shipRes.endingId ? ' Finale' : ' Transition'), 'auto');
        AIPE.Sound && AIPE.Sound.rankUp();
        AIPE.WorldCanvas && AIPE.WorldCanvas.triggerJuice && AIPE.WorldCanvas.triggerJuice('ship', 794, 344, 'ERA SHIPPED!');
        if (shipRes.rankChange && AIPE.toast) {
          AIPE.toast('Promoted to ' + AIPE.State.getCareerTitle(), 'accent');
        }
        AIPE.WorldSim.setActiveStation(world, shipRes.endingId ? 'boardroom' : null);
        if (!shipRes.endingId && AIPE.WorldView && AIPE.WorldView.triggerEraArrivalBeat) {
          AIPE.WorldView.triggerEraArrivalBeat(world);
        }
        if (AIPE.App && AIPE.App.syncFloorViews) AIPE.App.syncFloorViews({ save: false });
        else { ctx.renderStationOnly(); AIPE.PhoneView && AIPE.PhoneView.render(); }
      } else {
        AIPE.Sound && AIPE.Sound.fail();
        AIPE.toast && AIPE.toast(shipRes.reason, 'err');
      }
      return true;
    }
    if (action === 'world-goto-issue') {
      var targetIssue = el ? (el.getAttribute('data-issue') || '') : '';
      if (targetIssue && ctx && ctx.selectIssue) ctx.selectIssue(targetIssue);
      var targetFile = el ? (el.getAttribute('data-file') || '') : '';
      var targetStation = (el && el.getAttribute('data-station')) || (targetFile ? 'desk' : 'boardroom');
      ctx.walkToTarget(targetStation);
      return true;
    }
    return false;
  }

  AIPE.WorldStationsView = {
    renderStation: renderStation,
    renderRack: renderRack,
    renderWhiteboard: renderWhiteboard,
    renderWarRoom: renderWarRoom,
    renderBoardroom: renderBoardroom,
    renderNpc: renderNpc,
    handleTopologyClick: handleTopologyClick,
    handleKeyDown: handleKeyDown,
    handleAction: handleAction
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.WorldStationsView;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
