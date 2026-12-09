(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var ui = {
    mountedFloor: false,
    briefExpanded: false,
    lastBriefHtml: '',
    lastMissionHtml: '',
    lastBeatHtml: '',
    lastRenderedStation: null,
    s0HintsOpen: {},
    s0LastTest: {},
    eraFocusIssueId: null,
    eraHintOpen: {}
  };

  function viewCtx() {
    return {
      openStation: openStation,
      walkToTarget: walkToTarget,
      renderStationOnly: renderStationOnly,
      renderFloorHudPill: renderFloorHudPill,
      renderMissionRail: renderMissionRail,
      runShellCommand: runShellCommand,
      getQuestStatus: getQuestStatus,
      focusNoScroll: focusNoScroll,
      scrollDialogToLatest: scrollDialogToLatest
    };
  }

  function esc(s) {
    return AIPE.esc ? AIPE.esc(s) : String(s || '');
  }

  function rich(s) {
    return AIPE.Visuals && AIPE.Visuals.formatRich ? AIPE.Visuals.formatRich(s) : esc(s);
  }

  function getWorld() {
    var st = AIPE.State && AIPE.State.get();
    return st && st.world;
  }

  function byId(id) {
    return typeof document !== 'undefined' ? document.getElementById(id) : null;
  }

  function preserveWindowScroll(fn) {
    var hasWin = typeof window !== 'undefined' && typeof window.scrollTo === 'function';
    var wx = hasWin ? (window.scrollX || 0) : 0;
    var wy = hasWin ? (window.scrollY || 0) : 0;
    fn();
    if (hasWin && ((window.scrollX || 0) !== wx || (window.scrollY || 0) !== wy)) {
      window.scrollTo(wx, wy);
    }
  }

  function focusNoScroll(el) {
    if (!el || !el.focus) return;
    try {
      el.focus({ preventScroll: true });
    } catch (_) {
      el.focus();
    }
  }

  function renderWelcomeOverlay(container, st) {
    ui.mountedFloor = false;
    ui.lastBriefHtml = '';
    ui.lastMissionHtml = '';
    ui.lastBeatHtml = '';
    ui.lastRenderedStation = null;
    var player = (st.profile && st.profile.playerName) || 'Alex';
    var teamIds = ['maya', 'devon', 'elena', 'priya', 'lukas'];
    var cast = teamIds.map(function (id) {
      var npc = AIPE.WorldNpcs ? AIPE.WorldNpcs.getStoryNpcMeta(id) : { name: id, role: '' };
      return (
        '<div class="story-cast-card">' +
        (AIPE.Visuals ? AIPE.Visuals.renderPortrait(id, 'calm', 'sm', false) : '') +
        '<div class="story-cast-info"><strong>' + esc(npc.name) + '</strong><span class="muted">' + esc(npc.role) + '</span></div>' +
        '</div>'
      );
    }).join('');

    var eras = (AIPE.WORLD_ERAS || []).map(function (e) {
      return (
        '<div class="roadmap-item">' +
        '<span class="roadmap-num mono">ERA ' + e.num + '</span>' +
        '<strong>' + esc(e.name) + '</strong>' +
        '<span class="muted">' + esc(e.subtitle) + '</span>' +
        '</div>'
      );
    }).join('');

    container.innerHTML =
      '<section class="story-welcome world-arrival">' +
      (AIPE.Visuals ? AIPE.Visuals.renderSceneBanner('office', {
        badge: 'LIVE WORKSPACE SIMULATION · BERLIN',
        concept: 'ALWAYS-LIVE 5-ERA CUMULATIVE PLATFORM',
        title: 'Walk Into Kestrel AI as Platform Engineer',
        subtitle: 'No multiple-choice cards: explore the 2D Floor, inspect logs in a real terminal, edit repo configs live, wire your GPU Topology, and bring real Evidence to teammates.'
      }) : '') +
      '<div class="panel story-welcome-body">' +
      '<div class="story-welcome-top">' +
      '<div class="story-player-card">' +
      (AIPE.Visuals ? AIPE.Visuals.renderPortrait('player', 'calm', 'md', false) : '') +
      '<div>' +
      '<h2>Day-1 Badge Pickup</h2>' +
      '<p class="muted">Production runs continuously while you walk. Ignoring alerts brings teammates directly to you with real operational consequences.</p>' +
      '<div class="player-row mt-12">' +
      '<label for="player-name-input" class="mono muted">CALLSIGN:</label>' +
      '<input id="player-name-input" type="text" class="input" maxlength="24" value="' + esc(player) + '" placeholder="Alex" />' +
      '</div></div></div>' +
      '<div class="story-welcome-actions">' +
      '<button type="button" class="btn btn-primary" data-action="world-start-beginner">' + AIPE.Icons.svg('book', 16) + ' Start Era 0: Ground Zero (Build From Scratch)</button>' +
      '<button type="button" class="btn btn-accent" data-action="world-start">' + AIPE.Icons.svg('play', 16) + ' Skip to Era 1 (Pre-Built Base)</button>' +
      '<button type="button" class="btn btn-secondary" data-action="open-career-dossier">' + AIPE.Icons.svg('sliders', 15) + ' Read Role Dossier</button>' +
      '</div></div>' +
      '<h3 class="mt-20">Your Cross-Functional Teammates</h3>' +
      '<div class="story-cast-grid mt-12">' + cast + '</div>' +
      '<h3 class="mt-20">Era 0 + 5 Cumulative Production Eras (Persistent Stack &amp; Rewindable Timeline)</h3>' +
      '<div class="roadmap-grid mt-12">' + eras + '</div>' +
      '</div></section>';
  }

  function getSortedIssues(m) {
    var list = (m && m.issues ? m.issues : []).slice();
    list.sort(function (a, b) {
      var sa = a.severity === 'crit' ? 0 : 1;
      var sb = b.severity === 'crit' ? 0 : 1;
      if (sa !== sb) return sa - sb;
      return (a.eraIdx || 0) - (b.eraIdx || 0);
    });
    return list;
  }

  function getQuestStatus(world) {
    var st = AIPE.State && AIPE.State.get ? AIPE.State.get() : {};
    if (AIPE.BeginnerGuide && AIPE.BeginnerGuide.getEraQuestStatus) {
      return AIPE.BeginnerGuide.getEraQuestStatus(world, st);
    }
    return {
      spec: { eraIdx: 1, blueprintId: 'bp-capstone-repo', blueprintTitle: 'Capstone Blueprint', mathSim: { simId: 'scaling', label: 'Capacity Simulator' }, moduleIds: ['m0'], incidentIds: ['inc-drill-01'], interviewFilter: 'Concept' },
      blueprintDone: false, blueprintPct: 0, mathCount: 0,
      drillCorrectCount: 0, drillDone: false, pagerSolvedCount: 0, pagerDone: false,
      interviewDone: false, bootcampCount: 0, bootcampDone: !!(world && world.bootcampDone)
    };
  }

  function renderStage0StoryBeat() {
    var host = byId('world-story-beat');
    var world = getWorld();
    if (!host || !world || !world.started || world.activeStation) {
      if (host && (ui.lastBeatHtml || !host.hasAttribute('hidden'))) {
        ui.lastBeatHtml = '';
        host.innerHTML = '';
        host.setAttribute('hidden', '');
      }
      return;
    }

    var st = AIPE.State.get();
    var playerName = (st.profile && st.profile.playerName) || 'Alex';

    if (world.eraIdx === 0 && world.stage0ActiveBeat && AIPE.BeginnerGuide) {
      var beat = AIPE.BeginnerGuide.getStage0Beat(world.stage0ActiveBeat);
      if (!beat || !beat.lines || !beat.lines.length) {
        ui.lastBeatHtml = '';
        host.innerHTML = '';
        host.setAttribute('hidden', '');
        return;
      }
      var idx = Math.max(0, Math.min(beat.lines.length - 1, world.stage0BeatLine || 0));
      var line = beat.lines[idx];
      var meta = AIPE.WorldNpcs ? AIPE.WorldNpcs.getStoryNpcMeta(line.npc) : { name: line.npc, role: '' };
      var isLast = idx >= beat.lines.length - 1;
      if (AIPE.WorldNpcs && AIPE.WorldNpcs.recordStoryBeatLine) {
        if (AIPE.WorldNpcs.recordStoryBeatLine(world, beat, idx, playerName)) {
          AIPE.PhoneView && AIPE.PhoneView.render();
        }
      }
      renderMissionRail();
      var beatHtml =
        '<div class="s0-story-beat">' +
        (AIPE.Visuals ? AIPE.Visuals.renderPortrait(line.npc, line.mood || 'calm', 'sm', false) : '') +
        '<div class="s0-story-copy">' +
        '<div class="s0-story-head">' +
        '<span class="pill pill-accent mono">' + esc(beat.title) + '</span>' +
        '<strong>' + esc(meta.name) + '</strong>' +
        '<span class="muted">' + esc(meta.role) + '</span>' +
        '<span class="muted mono">(' + (idx + 1) + '/' + beat.lines.length + ')</span>' +
        '</div>' +
        '<p class="s0-story-text">' + esc(AIPE.BeginnerGuide.formatStage0Line(line.text, playerName)) + '</p>' +
        '</div>' +
        '<div class="s0-story-actions">' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="world-s0-beat-dismiss">Skip</button>' +
        (isLast
          ? '<button type="button" class="btn btn-primary btn-sm" data-action="world-s0-beat-done">' + esc(beat.ctaLabel) + ' &rarr;</button>'
          : '<button type="button" class="btn btn-primary btn-sm" data-action="world-s0-beat-next">Next &rarr;</button>') +
        '</div></div>';
      host.removeAttribute('hidden');
      if (beatHtml !== ui.lastBeatHtml) {
        ui.lastBeatHtml = beatHtml;
        preserveWindowScroll(function () { host.innerHTML = beatHtml; });
      }
      return;
    }

    if (world.eraIdx !== 0 && world.proactiveDialog) {
      var pd = world.proactiveDialog;
      var goLabel = pd.kind === 'celebrate' ? 'Walk to Boardroom &rarr;' : 'Let us Fix It &rarr;';
      var pillCls = pd.kind === 'celebrate' ? 'pill-ok' : 'pill-err';
      var proHtml =
        '<div class="s0-story-beat">' +
        (AIPE.Visuals ? AIPE.Visuals.renderPortrait(pd.npcId || 'maya', pd.mood || 'urgent', 'sm', false) : '') +
        '<div class="s0-story-copy">' +
        '<div class="s0-story-head">' +
        '<span class="pill ' + pillCls + ' mono">' + esc(pd.badge || 'TEAMMATE') + '</span>' +
        '<strong>' + esc(pd.speakerName || 'Teammate') + '</strong>' +
        '<span class="muted">' + esc(pd.speakerRole || '') + '</span>' +
        '</div>' +
        '<p class="s0-story-text">' + rich(pd.text) + '</p>' +
        '</div>' +
        '<div class="s0-story-actions">' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="world-proactive-dismiss">I am On It</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-action="world-proactive-chat">Reply / Ask Why</button>' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="world-proactive-go">' + goLabel + '</button>' +
        '</div></div>';
      host.removeAttribute('hidden');
      if (proHtml !== ui.lastBeatHtml) {
        ui.lastBeatHtml = proHtml;
        preserveWindowScroll(function () { host.innerHTML = proHtml; });
      }
      return;
    }

    if (ui.lastBeatHtml || !host.hasAttribute('hidden')) {
      ui.lastBeatHtml = '';
      host.innerHTML = '';
      host.setAttribute('hidden', '');
    }
  }

  function handleNpcProactiveTalk(intercept) {
    var world = getWorld();
    if (!world || !AIPE.WorldNpcs || !AIPE.WorldNpcs.buildProactiveMessage) return;
    var msg = AIPE.WorldNpcs.buildProactiveMessage(world, intercept);
    if (!msg) return;
    world.proactiveDialog = msg;
    AIPE.Sound && (msg.kind === 'celebrate' ? AIPE.Sound.pass() : AIPE.Sound.slackPing());
    AIPE.State.save();
    renderStage0StoryBeat();
    AIPE.PhoneView && AIPE.PhoneView.render();
  }

  function grantStage0MissionForPad(world, padId) {
    var bg = AIPE.BeginnerGuide;
    var spec = bg && bg.STAGE0_MISSIONS && bg.STAGE0_MISSIONS[padId];
    if (!world || !spec || !AIPE.WorldSim || !AIPE.WorldSim.grantMission) return false;
    return AIPE.WorldSim.grantMission(world, spec);
  }

  function grantEra1WelcomeMission(world) {
    if (!world || !AIPE.WorldSim || !AIPE.WorldSim.grantMission) return;
    var era1 = (AIPE.WORLD_ERAS || [])[1] || { num: 1, name: 'Day 1 Loft', leadNpc: 'maya', missionPurpose: 'Make Kestrel AI reproducible before renting cloud GPUs.' };
    AIPE.WorldSim.grantMission(world, {
      id: 'm-era-1-lead',
      scope: 'live',
      kind: 'era-lead',
      eraIdx: 1,
      targetStation: 'desk',
      givenBy: era1.leadNpc || 'maya',
      title: 'Era 1: ' + era1.name,
      summary: era1.missionPurpose
    });
    if (AIPE.WorldSim.recordDialogInbox) {
      AIPE.WorldSim.recordDialogInbox(world, {
        id: 'era1-welcome-maya',
        npcId: 'maya',
        from: 'Maya Lin',
        role: 'Staff SRE / Infra Lead',
        kind: 'story',
        title: 'Era 1 Brief',
        text: era1.missionPurpose,
        station: 'desk'
      });
    }
  }

  function renderMissionRail() {
    var host = byId('world-mission-rail');
    var world = getWorld();
    if (!host || !world) return;
    AIPE.WorldSim && AIPE.WorldSim.syncMissionStatuses && AIPE.WorldSim.syncMissionStatuses(world);
    var scope = world.eraIdx === 0 ? 'stage0' : 'live';
    var list = (world.missions || []).filter(function (m) {
      if (m.scope !== scope) return false;
      if (scope === 'live' && m.eraIdx < (world.eraIdx || 0) && m.done) return false;
      return true;
    });
    var unreadInbox = world.unreadInboxCount || 0;
    var bodyHtml = '';

    if (world.eraIdx === 0 && AIPE.BeginnerGuide) {
      var openCount = list.filter(function (m) { return !m.done; }).length;
      var activeM = null;
      if (world.activeStation && world.activeStation.indexOf('s0-') === 0) {
        activeM = list.find(function (m) { return m.padId === world.activeStation; }) || null;
      }
      if (!activeM) activeM = list.find(function (m) { return !m.done; }) || list[0] || null;

      if (!activeM) {
        bodyHtml = '<div class="mission-empty muted">No missions yet. Read Maya&apos;s brief below to chalk Foundation 1 onto the floor.</div>';
      } else {
        var fId = activeM.padId;
        var comp = AIPE.BeginnerGuide.getStage0Component(fId);
        var fEntry = (world.academyBuild && world.academyBuild[fId]) || { steps: [], built: false };
        var stepsDone = (fEntry.steps || []).filter(Boolean).length;
        var nowIdx = -1;
        if (comp && comp.steps) {
          comp.steps.forEach(function (s, idx) { if (nowIdx === -1 && !(fEntry.steps && fEntry.steps[idx])) nowIdx = idx; });
        }
        if (nowIdx === -1 && comp) nowIdx = comp.steps.length - 1;
        var nowStep = comp && comp.steps[nowIdx];
        var nowSpec = nowStep && nowStep.interactive;
        var npcMeta = AIPE.WorldNpcs ? AIPE.WorldNpcs.getStoryNpcMeta(activeM.givenBy || 'maya') : { name: 'Maya' };
        var giver = npcMeta.name.split(' ')[0];
        var hintKey = fId + ':' + nowIdx;
        var hintOpen = !!ui.s0HintsOpen[hintKey];

        var stepsListHtml = comp ? (
          '<div class="mission-steps-list mt-8">' +
          comp.steps.map(function (stItem, idx) {
            var isDone = !!(fEntry.steps && fEntry.steps[idx]);
            var isNow = !isDone && idx === nowIdx;
            var tag = isDone ? '[OK]' : (isNow ? '[NOW]' : '[ ]');
            var cls = isDone ? 'is-done' : (isNow ? 'is-now' : '');
            return '<div class="mission-step-row ' + cls + '"><span class="mono">' + tag + '</span><span>' + (idx + 1) + '. ' + esc(stItem.title) + '</span></div>';
          }).join('') +
          '</div>'
        ) : '';

        var anatomyHtml = (nowSpec && Array.isArray(nowSpec.anatomy) && nowSpec.anatomy.length)
          ? '<div class="s0-anatomy-row mt-8">' + nowSpec.anatomy.map(function (a) {
              return '<span class="s0-anatomy-chip"><code>' + esc(a.token) + '</code> <span class="muted">' + esc(a.role) + '</span></span>';
            }).join('') + '</div>'
          : '';

        var nowBoxHtml = (nowStep && nowSpec && !fEntry.built) ? (
          '<div class="mission-now-box mt-8">' +
          '<div><strong>Do now:</strong> ' + esc(nowStep.detail) + '</div>' +
          '<div class="mt-4"><span class="muted">Pattern:</span> <code class="mono">' + esc(nowSpec.pattern || 'command') + '</code></div>' +
          anatomyHtml +
          (hintOpen && nowSpec.hint ? '<div class="s0-hint-box mt-8">' + esc(nowSpec.hint) + '</div>' : '') +
          '<div class="pane-actions mt-8">' +
          (nowSpec.hint ? '<button type="button" class="btn btn-ghost btn-xs" data-action="world-s0-toggle-hint" data-pad="' + esc(fId) + '" data-step="' + nowIdx + '">' + (hintOpen ? 'Hide Hint' : 'Hint') + '</button>' : '') +
          '<button type="button" class="btn btn-secondary btn-xs" data-action="world-s0-test-now" data-pad="' + esc(fId) + '">Test Now</button>' +
          (world.activeStation !== fId ? '<button type="button" class="btn btn-primary btn-xs" data-action="world-mission-go" data-mid="' + esc(activeM.id) + '">Walk Here &rarr;</button>' : '') +
          '</div></div>'
        ) : (
          '<div class="mission-now-box mt-8"><strong style="color:var(--ok);">Foundation complete!</strong> Step back to the Floor to continue.</div>'
        );

        var otherMissions = list.filter(function (m) { return m.id !== activeM.id; });
        var otherHtml = otherMissions.length
          ? '<div class="mission-list mt-8">' + otherMissions.map(function (m) {
              return (
                '<button type="button" class="mission-compact-row' + (m.done ? ' is-done' : '') + '" data-action="world-mission-go" data-mid="' + esc(m.id) + '">' +
                '<span>' + esc(m.title) + '</span>' +
                '<span class="pill ' + (m.done ? 'pill-ok' : 'pill-warn') + ' mono">' + (m.done ? 'DONE' : 'OPEN') + '</span>' +
                '</button>'
              );
            }).join('') + '</div>'
          : '';

        bodyHtml =
          '<div class="mission-focus-card">' +
          '<div class="summary-top"><strong>' + esc(activeM.title) + '</strong>' +
          '<span class="pill ' + (fEntry.built ? 'pill-ok' : 'pill-accent') + ' mono">' + stepsDone + '/' + (comp ? comp.steps.length : 5) + '</span></div>' +
          '<div class="muted mt-4">Given by ' + esc(giver) + ' &middot; ' + esc(activeM.summary || '') + '</div>' +
          stepsListHtml + nowBoxHtml +
          '</div>' + otherHtml;
      }

      var nextHtmlS0 =
        '<div class="mission-rail-head">' +
        '<div><strong class="mono">MISSIONS</strong> <span class="pill pill-muted mono">' + openCount + ' open</span></div>' +
        '<button type="button" class="btn btn-secondary btn-xs" data-action="phone-open-inbox">' +
        AIPE.Icons.svg('mail', 14) + ' Inbox' + (unreadInbox > 0 ? ' (' + unreadInbox + ')' : '') +
        '</button></div>' +
        '<div class="mt-8">' + bodyHtml + '</div>';

      if (nextHtmlS0 === ui.lastMissionHtml) return;
      var prevS0Scroll = host.scrollTop;
      ui.lastMissionHtml = nextHtmlS0;
      preserveWindowScroll(function () { host.innerHTML = nextHtmlS0; });
      host.scrollTop = prevS0Scroll;
      return;
    }

    // Era 1-5 Left Mission Panel: Priority Risk Focus + Terminal Pattern + Clickable Issue List
    var era = (AIPE.WORLD_ERAS || [])[world.eraIdx || 0] || { num: 1, name: 'Day 1 Loft', missionPurpose: '' };
    var issues = getSortedIssues(world.metrics || {});
    var focusIssue = issues.find(function (it) { return it.id === ui.eraFocusIssueId; }) || issues[0] || null;
    if (focusIssue) ui.eraFocusIssueId = focusIssue.id;
    var qst = getQuestStatus(world);

    var focusHtml = '';
    if (!focusIssue) {
      focusHtml =
        '<div class="mission-focus-card">' +
        '<div class="summary-top"><strong>Era ' + era.num + ' Ready to Ship</strong><span class="pill pill-ok mono">ALL CLEAR</span></div>' +
        '<div class="muted mt-4">All repo checks pass! Walk to the Boardroom to ship Era ' + era.num + '.</div>' +
        '<div class="pane-actions mt-8"><button type="button" class="btn btn-primary btn-xs" data-action="world-goto-issue" data-station="boardroom">Walk to Boardroom &rarr;</button></div>' +
        '</div>';
    } else {
      var gf = AIPE.BeginnerGuide && AIPE.BeginnerGuide.getGuidedFix ? AIPE.BeginnerGuide.getGuidedFix(focusIssue.id) : null;
      var eraHintOn = !!ui.eraHintOpen[focusIssue.id];
      var shortFile = focusIssue.file.split('/').pop();
      var ownerLbl = focusIssue.ownerNpc ? focusIssue.ownerNpc.charAt(0).toUpperCase() + focusIssue.ownerNpc.slice(1) : 'Maya';
      var unappList = (AIPE.WorldSim && AIPE.WorldSim.getUnappliedFiles) ? AIPE.WorldSim.getUnappliedFiles(world) : [];
      var imgDirty = (AIPE.WorldSim && AIPE.WorldSim.isImageDirty) ? AIPE.WorldSim.isImageDirty(world) : false;
      var deployBanner = unappList.length
        ? '<div class="deploy-banner mt-8">' +
          '<strong>UNAPPLIED WORKING TREE (' + unappList.length + ')</strong>' +
          '<div class="muted">' +
          (imgDirty
            ? 'Dockerfile edited: run <code>docker build -t ghcr.io/kestrel/proxy:v2 .</code> &rarr; <code>docker push ghcr.io/kestrel/proxy:v2</code> &rarr; <code>kubectl apply -f .</code>'
            : 'Run <code>kubectl apply -f ' + esc(unappList[0]) + '</code> (or <code>git add .</code> &rarr; <code>git commit -m "fix"</code> &rarr; <code>git push</code>)') +
          '</div></div>'
        : '';
      focusHtml =
        '<div class="mission-focus-card">' +
        '<div class="summary-top"><strong>' + esc(focusIssue.title) + '</strong>' +
        '<span class="pill ' + (focusIssue.severity === 'crit' ? 'pill-err' : 'pill-warn') + ' mono">' + (focusIssue.severity === 'crit' ? 'CRIT' : 'WARN') + '</span></div>' +
        '<div class="mt-4"><span class="pill pill-muted mono">' + esc(focusIssue.file) + '</span></div>' +
        '<div class="muted mt-4">' + esc((gf && gf.plainEnglish) || focusIssue.why || focusIssue.symptom || '') + '</div>' +
        deployBanner +
        '<div class="mission-now-box mt-8">' +
        '<div><span class="muted">Inspect:</span> <code class="mono">cat ' + esc(shortFile) + '</code></div>' +
        '<div class="mt-4"><span class="muted">Edit:</span> <code class="mono">set ' + esc(shortFile) + ' &lt;KEY&gt; &lt;VALUE&gt;</code></div>' +
        (eraHintOn ? '<div class="s0-hint-box mt-8">' + rich(focusIssue.detail) + '</div>' : '') +
        '<div class="pane-actions mt-8">' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="world-era-toggle-hint" data-issue="' + esc(focusIssue.id) + '">' + (eraHintOn ? 'Hide Hint' : 'Hint') + '</button>' +
        '<button type="button" class="btn btn-secondary btn-xs" data-action="world-ask-npc-why" data-npc="' + esc(focusIssue.ownerNpc || 'maya') + '" data-issue="' + esc(focusIssue.id) + '">Ask ' + esc(ownerLbl) + '</button>' +
        (world.activeStation !== 'desk' ? '<button type="button" class="btn btn-primary btn-xs" data-action="world-goto-issue" data-station="desk">Walk to Desk &rarr;</button>' : '') +
        '</div></div></div>';
    }

    // ADR-0009: Working Tree edits left unapplied when a jump filled the Canonical Stack.
    var nowUnapplied = (AIPE.WorldSim && AIPE.WorldSim.getUnappliedFiles) ? AIPE.WorldSim.getUnappliedFiles(world) : [];
    var jumpLeft = (world.jumpUnapplied || []).filter(function (f) { return nowUnapplied.indexOf(f) !== -1; });
    var jumpBanner = jumpLeft.length
      ? '<div class="deploy-banner jump-unapplied-banner">' +
        '<strong>PRE-JUMP CHANGES NOT APPLIED (' + jumpLeft.length + ')</strong>' +
        '<div class="muted">Your Working Tree edits from before the jump are not on the Live Cluster: ' +
        jumpLeft.map(function (f) { return '<code>' + esc(f) + '</code>'; }).join(', ') +
        '. Apply with <code>kubectl apply -f .</code> or discard with a reset.</div></div>'
      : '';

    var restIssues = issues.filter(function (it) { return !focusIssue || it.id !== focusIssue.id; });
    var issueListHtml = restIssues.length
      ? '<div class="mission-list mt-8">' + restIssues.slice(0, 8).map(function (it) {
          return (
            '<button type="button" class="mission-compact-row" data-action="world-mission-select-issue" data-issue="' + esc(it.id) + '">' +
            '<span>' + esc(it.title) + '</span>' +
            '<span class="pill ' + (it.severity === 'crit' ? 'pill-err' : 'pill-warn') + ' mono">' + (it.severity === 'crit' ? 'CRIT' : 'WARN') + '</span>' +
            '</button>'
          );
        }).join('') + '</div>'
      : '';

    var nextHtml =
      '<div class="mission-rail-head">' +
      '<div><strong class="mono">MISSIONS</strong> <span class="pill pill-muted mono">' + issues.length + ' open</span></div>' +
      '<button type="button" class="btn btn-secondary btn-xs" data-action="phone-open-inbox">' +
      AIPE.Icons.svg('mail', 14) + ' Inbox' + (unreadInbox > 0 ? ' (' + unreadInbox + ')' : '') +
      '</button></div>' +
      '<div class="mt-8">' + jumpBanner + focusHtml + issueListHtml +
      '<div class="pane-actions mt-8">' +
      '<button type="button" class="btn btn-ghost btn-xs" data-action="world-open-era-module" data-mod="' + esc(qst.spec.moduleIds[0]) + '">Era Concept Drills</button>' +
      '</div></div>';

    if (nextHtml === ui.lastMissionHtml) return;
    var prevHostScroll = host.scrollTop;
    var prevList = host.querySelector ? host.querySelector('.mission-list') : null;
    var prevListScroll = prevList ? prevList.scrollTop : 0;
    ui.lastMissionHtml = nextHtml;
    preserveWindowScroll(function () {
      host.innerHTML = nextHtml;
    });
    host.scrollTop = prevHostScroll;
    var nextList = host.querySelector ? host.querySelector('.mission-list') : null;
    if (nextList) nextList.scrollTop = prevListScroll;
  }

  function renderStage0HudPill(host, world) {
    var bg = AIPE.BeginnerGuide;
    var prog = bg.getStage0Progress(world);
    var comps = bg.STAGE0_COMPONENTS;
    var next = prog.nextPad;
    var st = AIPE.State.get();
    var playerName = (st.profile && st.profile.playerName) || 'Alex';
    var kb = AIPE.State.getKeybinds ? AIPE.State.getKeybinds() : { moveUp: 'KeyW', moveLeft: 'KeyA', moveDown: 'KeyS', moveRight: 'KeyD', interact: 'KeyE', phone: 'KeyP', pause: 'Space' };
    var fmt = AIPE.State.formatKeyCode || function (c) { return c; };
    var moveStr = fmt(kb.moveUp) + fmt(kb.moveLeft) + fmt(kb.moveDown) + fmt(kb.moveRight);
    var activeNpcs = bg.getStage0ActiveNpcIds ? bg.getStage0ActiveNpcIds(world) : ['maya'];
    var grantedS0 = (world.missions || []).filter(function (m) { return m.scope === 'stage0'; });
    var hasMission = grantedS0.length > 0;
    var unlockedIds = bg.getUnlockedStage0Ids ? bg.getUnlockedStage0Ids(world) : comps.map(function (c) { return c.id; });

    var storyLine = prog.allBuilt
      ? 'Base online! Every teammate is here and all 5 Foundations work. Step through the doors to Era 1.'
      : !hasMission
        ? 'Maya: Okay, ' + playerName + ' - from now on this is our base. Finish my brief to chalk Foundation 1 onto the floor.'
        : 'Type real commands and edit real files yourself — watch each Foundation react live before Era 1 traffic arrives.';

    var nextBar = '';
    if (prog.allBuilt) {
      nextBar =
        '<div class="walkthrough-next"><div class="walkthrough-next-text">' +
        '<span class="pill pill-ok mono">ALL 5 ONLINE</span>' +
        '<strong>Your AI platform base is alive and written into your live repository.</strong></div>' +
        '<button type="button" class="btn btn-primary btn-xs" data-action="world-academy-finish">Enter Era 1 Live Floor (+120 XP) &rarr;</button></div>';
    } else if (!hasMission) {
      nextBar =
        '<div class="walkthrough-next"><div class="walkthrough-next-text">' +
        '<span class="pill pill-accent mono">AWAITING BRIEF</span>' +
        '<strong>Maya is waiting to brief you.</strong>' +
        '<span class="muted">&mdash; Check the dialogue below or your Inbox anytime.</span></div></div>';
    } else if (next) {
      var askNpc = (next.leadNpc && activeNpcs.indexOf(next.leadNpc) !== -1) ? next.leadNpc : 'maya';
      var askName = askNpc.charAt(0).toUpperCase() + askNpc.slice(1);
      nextBar =
        '<div class="walkthrough-next"><div class="walkthrough-next-text">' +
        '<span class="pill pill-warn mono">FOUNDATION ' + next.num + '/' + prog.totalCount + '</span>' +
        '<strong>CURRENT MISSION: ' + esc(next.shortName) + '</strong>' +
        '<span class="muted">&mdash; ' + esc(next.whatIsIt) + '</span></div>' +
        '<div class="walkthrough-actions">' +
        '<button type="button" class="btn btn-secondary btn-xs" data-action="world-s0-ask-maya" data-npc="' + esc(askNpc) + '" data-pad="' + esc(next.id) + '">Ask ' + esc(askName) + ' Why</button>' +
        '<button type="button" class="btn btn-primary btn-xs" data-action="world-s0-walk" data-pad="' + esc(next.id) + '">Walk to Foundation ' + next.num + ' &rarr;</button>' +
        '</div></div>';
    }

    var checklist = '';
    if (ui.briefExpanded) {
      checklist =
        '<div class="walkthrough-checklist mt-8">' +
        comps.map(function (c, i) {
          var pc = prog.comps[i];
          var isLocked = unlockedIds.indexOf(c.id) === -1;
          var label = pc.built ? 'DONE' : (pc.stepsDone > 0 ? 'IN PROGRESS' : (isLocked ? 'UPCOMING' : 'CHALKED'));
          var cls = pc.built ? 'pill-ok' : (pc.stepsDone > 0 ? 'pill-warn' : 'pill-muted');
          return (
            '<div class="walkthrough-next"><div class="walkthrough-next-text">' +
            '<span class="pill ' + cls + ' mono">' + label + '</span>' +
            '<div><strong>' + esc(c.label) + '</strong> <span class="muted">' + esc(c.sub) + ' (' + pc.stepsDone + '/' + pc.totalSteps + ' steps)</span></div></div>' +
            (isLocked
              ? '<span class="muted mono">Unlocks via story</span>'
              : '<button type="button" class="btn btn-secondary btn-xs" data-action="world-s0-walk" data-pad="' + esc(c.id) + '">Walk Here &rarr;</button>') +
            '</div>'
          );
        }).join('') +
        '</div>' +
        '<div class="muted mono mt-4">Controls: ' + esc(moveStr) + ' / Arrows or Click to Walk &middot; [' + esc(fmt(kb.interact)) + '] Open Foundation or Talk &middot; [' + esc(fmt(kb.phone)) + '] Phone</div>';
    }

    var html =
      '<div class="floor-hud-pill">' +
      '<div class="walkthrough-strip"><div class="walkthrough-title-group">' +
      '<strong class="mono">ERA 0 · GROUND ZERO</strong>' +
      '<span class="pill pill-ok mono">Foundations: ' + prog.builtCount + ' / ' + prog.totalCount + '</span>' +
      '<span class="pill pill-muted mono">Team: ' + activeNpcs.length + '/5</span></div>' +
      '<div class="walkthrough-actions">' +
      '<button type="button" class="btn btn-ghost btn-xs" data-action="world-toggle-brief">' + (ui.briefExpanded ? 'Hide Foundations' : 'Explore Foundations') + '</button>' +
      (prog.builtCount > 0 ? '<button type="button" class="btn btn-ghost btn-xs" data-action="world-s0-reset">Reset Empty</button>' : '') +
      (prog.allBuilt
        ? '<button type="button" class="btn btn-accent btn-xs" data-action="world-academy-finish">Enter Era 1 Live Floor (+120 XP)</button>'
        : '<button type="button" class="btn btn-secondary btn-xs" data-action="world-academy-skip">Skip to Era 1</button>') +
      '</div></div>' +
      '<div class="walkthrough-mission"><strong class="mono">STORY:</strong> ' + esc(storyLine) + '</div>' +
      nextBar + checklist + '</div>';
    if (html !== ui.lastBriefHtml) {
      ui.lastBriefHtml = html;
      preserveWindowScroll(function () {
        host.innerHTML = html;
      });
    }
    renderMissionRail();
  }

  function renderFloorHudPill() {
    var host = byId('world-brief-host');
    var world = getWorld();
    if (!host || !world) return;
    if (world.eraIdx === 0 && AIPE.BeginnerGuide && AIPE.BeginnerGuide.getStage0Progress) {
      renderStage0HudPill(host, world);
      return;
    }
    var era = (AIPE.WORLD_ERAS || [])[world.eraIdx || 0] || AIPE.WORLD_ERAS[0];
    var m = world.metrics || {};
    var qst = getQuestStatus(world);
    var issues = getSortedIssues(m);
    var faults = world.activeFaults || [];
    var critRemaining = issues.filter(function (i) { return i.severity === 'crit'; }).length;
    var warnRemaining = issues.filter(function (i) { return i.severity !== 'crit'; }).length;
    var isPaused = (world.simSpeed || 0) === 0;
    var isSafeMode = !!(world.beginnerSafeMode && world.eraIdx === 1 && !world.bootcampDone);
    var nextIssue = issues[0] || null;

    var nextBarHtml = '';
    if (world.lockdown) {
      nextBarHtml =
        '<div class="walkthrough-next">' +
        '<div class="walkthrough-next-text">' +
        '<span class="pill pill-err mono">LOCKDOWN</span>' +
        '<strong>Fix remaining Required issues, then recover in SEV-1 War Room.</strong>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-xs" data-action="world-goto-issue" data-station="warroom">Go War Room &rarr;</button>' +
        '</div>';
    } else if (faults.length > 0) {
      var f0 = faults[0];
      var fStation = f0.id === 'fault-xid79' ? 'rack' : 'desk';
      nextBarHtml =
        '<div class="walkthrough-next">' +
        '<div class="walkthrough-next-text">' +
        '<span class="pill pill-err mono">ACTIVE FAULT</span>' +
        '<strong>' + esc(f0.title) + '</strong>' +
        '<span class="muted">&mdash; ' + rich(f0.fixHint) + '</span>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-xs" data-action="world-goto-issue" data-file="' + esc(f0.fileHint || '') + '" data-station="' + esc(fStation) + '">Go Fix &rarr;</button>' +
        '</div>';
    } else if (nextIssue) {
      var ownerLabel = nextIssue.ownerNpc ? nextIssue.ownerNpc.charAt(0).toUpperCase() + nextIssue.ownerNpc.slice(1) : 'Teammate';
      nextBarHtml =
        '<div class="walkthrough-next">' +
        '<div class="walkthrough-next-text">' +
        '<span class="pill ' + (nextIssue.severity === 'crit' ? 'pill-err' : 'pill-warn') + ' mono">' + (nextIssue.severity === 'crit' ? 'CRIT' : 'WARN') + '</span>' +
        '<strong>NEXT RISK: ' + esc(nextIssue.title) + '</strong>' +
        '<span class="pill pill-muted mono">' + esc(nextIssue.file) + '</span>' +
        '<span class="muted">&mdash; ' + rich(nextIssue.symptom || nextIssue.why || nextIssue.detail) + '</span>' +
        '</div>' +
        '<div class="walkthrough-actions">' +
        '<button type="button" class="btn btn-secondary btn-xs" data-action="world-ask-npc-why" data-npc="' + esc(nextIssue.ownerNpc || 'maya') + '" data-issue="' + esc(nextIssue.id) + '">Ask ' + esc(ownerLabel) + ' Why</button>' +
        '<button type="button" class="btn btn-primary btn-xs" data-action="world-goto-issue" data-file="' + esc(nextIssue.file) + '" data-station="desk">Go Fix &rarr;</button>' +
        '</div>' +
        '</div>';
    } else {
      nextBarHtml =
        '<div class="walkthrough-next">' +
        '<div class="walkthrough-next-text">' +
        '<span class="pill pill-ok mono">ALL CLEAR</span>' +
        '<strong>ALL ERA CHECKS PASSED &mdash; Head to Boardroom to Ship Era ' + era.num + '!</strong>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-xs" data-action="world-goto-issue" data-station="boardroom">Walk to Boardroom &rarr;</button>' +
        '</div>';
    }

    var checklistHtml = '';
    if (ui.briefExpanded) {
      checklistHtml =
        '<div class="station-quest-grid mt-8">' +
        '<div class="station-quest-card"><span>Whiteboard Blueprint</span>' +
        '<span class="pill ' + (qst.blueprintDone ? 'pill-ok' : 'pill-muted') + ' mono">' + (qst.blueprintDone ? 'ACTIVE (-10% Spend)' : 'OPEN') + '</span>' +
        '<button type="button" class="btn btn-secondary btn-xs" data-action="world-open-era-blueprint">Open Blueprint</button></div>' +
        '<div class="station-quest-card"><span>War Room Incident Lab</span>' +
        '<span class="pill ' + (qst.pagerDone ? 'pill-ok' : 'pill-muted') + ' mono">' + qst.pagerSolvedCount + '/' + qst.spec.incidentIds.length + ' Mastered</span>' +
        '<button type="button" class="btn btn-secondary btn-xs" data-action="world-open-era-incident" data-inc="' + esc(qst.spec.incidentIds[0]) + '">Open War Room Lab</button></div>' +
        '<div class="station-quest-card"><span>Era Concept Drills</span>' +
        '<span class="pill ' + (qst.drillDone ? 'pill-ok' : 'pill-muted') + ' mono">' + qst.drillCorrectCount + ' Correct</span>' +
        '<button type="button" class="btn btn-secondary btn-xs" data-action="world-open-era-module" data-mod="' + esc(qst.spec.moduleIds[0]) + '">Open Drills</button></div>' +
        '</div>' +
        '<ul class="bullet-list mt-8">' +
        era.phoneBrief.map(function (b) { return '<li>' + rich(b) + '</li>'; }).join('') +
        '</ul>' +
        '<div class="walkthrough-checklist">' +
        (issues.length
          ? issues.map(function (it) {
              return (
                '<div class="walkthrough-next">' +
                '<div class="walkthrough-next-text">' +
                '<span class="pill ' + (it.severity === 'crit' ? 'pill-err' : 'pill-warn') + ' mono">' + (it.severity === 'crit' ? 'CRIT' : 'WARN') + '</span>' +
                '<div><strong>' + esc(it.title) + '</strong> <span class="pill pill-muted mono">' + esc(it.file) + '</span>' +
                '<div class="file-check-why"><strong>Impact:</strong> ' + rich(it.symptom || '') + ' <strong>Why:</strong> ' + rich(it.why || '') + '</div>' +
                '<div class="file-check-fix mono">Fix: ' + rich(it.detail) + '</div></div>' +
                '</div>' +
                '<button type="button" class="btn btn-secondary btn-xs" data-action="world-goto-issue" data-file="' + esc(it.file) + '" data-station="desk">Go Fix &rarr;</button>' +
                '</div>'
              );
            }).join('')
          : '<div class="muted mono">All repo &amp; platform checks passing for Era ' + era.num + '.</div>') +
        '</div>' +
        (function () {
          var kb = AIPE.State.getKeybinds ? AIPE.State.getKeybinds() : { moveUp: 'KeyW', moveLeft: 'KeyA', moveDown: 'KeyS', moveRight: 'KeyD', interact: 'KeyE', phone: 'KeyP', pause: 'Space' };
          var fmt = AIPE.State.formatKeyCode || function (c) { return c; };
          var moveStr = fmt(kb.moveUp) + fmt(kb.moveLeft) + fmt(kb.moveDown) + fmt(kb.moveRight);
          return '<div class="muted mono mt-4">Target: ' + esc(era.targetSummary) + ' | Controls: ' + esc(moveStr) + ' / Arrows or Click to Walk &middot; [' + esc(fmt(kb.interact)) + '] Interact &middot; [' + esc(fmt(kb.phone)) + '] Phone &middot; [' + esc(fmt(kb.pause)) + '] Pause</div>';
        })();
    }

    var nextHtml =
      '<div class="floor-hud-pill">' +
      '<div class="walkthrough-strip">' +
      '<div class="walkthrough-title-group">' +
      '<strong class="mono">ERA ' + era.num + ': ' + esc(era.name) + '</strong>' +
      (critRemaining === 0 && !world.lockdown && faults.length === 0
        ? '<span class="pill pill-ok mono">Ready to Ship!</span>'
        : '<span class="pill pill-err mono">Required left: ' + critRemaining + '</span>') +
      '<span class="pill pill-muted mono">Bonus polish: ' + warnRemaining + '</span>' +
      (isSafeMode ? '<span class="pill pill-ok mono">SAFE ORIENTATION</span>' : '') +
      '</div>' +
      '<div class="walkthrough-actions">' +
      '<button type="button" class="btn btn-secondary btn-xs" data-action="world-toggle-pause">' + (isPaused ? 'Resume' : 'Pause') + '</button>' +
      '<button type="button" class="btn btn-ghost btn-xs" data-action="world-toggle-brief">' + (ui.briefExpanded ? 'Hide Checklist' : 'Steps Checklist (' + issues.length + ')') + '</button>' +
      '</div>' +
      '</div>' +
      (era.missionPurpose
        ? '<div class="walkthrough-mission"><strong class="mono">MISSION:</strong> ' + esc(era.missionPurpose) + '</div>'
        : '') +
      nextBarHtml +
      checklistHtml +
      (world.lockdown
        ? '<div class="feedback-banner is-err mt-8"><strong>RED ALERT LOCKDOWN:</strong> Error budget hit 0%. Fix critical issues then recover in the War Room.</div>'
        : '') +
      '</div>';

    if (nextHtml !== ui.lastBriefHtml) {
      ui.lastBriefHtml = nextHtml;
      preserveWindowScroll(function () {
        host.innerHTML = nextHtml;
      });
    }
    renderMissionRail();
  }

  function scrollDialogToLatest(kind) {
    if (kind === 'npc') {
      var thr = byId('world-npc-thread');
      if (thr) thr.scrollTop = thr.scrollHeight;
      var host = byId('world-station-host');
      var body = host && host.querySelector ? host.querySelector('.station-body') : null;
      if (body) body.scrollTop = body.scrollHeight;
      return;
    }
    if (kind === 'shell') {
      var logEl = byId('world-shell-log');
      if (logEl) logEl.scrollTop = logEl.scrollHeight;
    }
  }

  function handleInputOrFocusScroll(e) {
    if (!e || !e.target) return;
    if (e.target.id === 'world-npc-input') {
      scrollDialogToLatest('npc');
    } else if (e.target.id === 'world-shell-input') {
      scrollDialogToLatest('shell');
    }
  }

  function renderStationOnly() {
    var world = getWorld();
    if (!world || !world.started) return;
    renderFloorHudPill();
    var host = byId('world-station-host');
    if (!host) return;
    var active = world.activeStation;
    if (active === 'academy') {
      if (AIPE.WorldSim) AIPE.WorldSim.enterEra0(world, { snapshotCurrent: true });
      world.activeStation = null;
      active = null;
    }
    if (!active) {
      ui.lastRenderedStation = null;
      host.classList && host.classList.remove('is-terminal-popup');
      host.innerHTML = '';
      host.setAttribute('hidden', '');
      renderStage0StoryBeat();
      return;
    }

    var era = (AIPE.WORLD_ERAS || [])[world.eraIdx || 0] || AIPE.WORLD_ERAS[0];
    var stMeta = (AIPE.WORLD_STATIONS || []).find(function (s) { return s.id === active; });
    var s0Pad = active.indexOf('s0-') === 0 && AIPE.BeginnerGuide ? AIPE.BeginnerGuide.getStage0Component(active) : null;
    var isTermPopup = !!(s0Pad || active === 'desk');
    var title = active.indexOf('npc:') === 0
      ? ('Teammate Conversation — ' + active.slice(4).toUpperCase())
      : (s0Pad
          ? ('alex@kestrel:~/base [' + s0Pad.shortName + ']')
          : (stMeta ? (active === 'desk' ? stMeta.overlayTitle + ' [Era ' + era.num + ']' : stMeta.overlayTitle) : 'Station'));

    var inner = '';
    if (s0Pad || active === 'desk') {
      inner = AIPE.WorldTerminalView ? AIPE.WorldTerminalView.renderPopup(world, active) : '';
    } else if (AIPE.WorldStationsView) {
      inner = AIPE.WorldStationsView.renderStation(active, world, viewCtx());
    }

    var tmuxBarHtml = '';
    if (s0Pad) {
      var s0Ent = (world.academyBuild && world.academyBuild[active]) || { steps: [] };
      var s0Parts = (s0Pad.parts || []).map(function (pt, idx) {
        var on = !!(s0Ent.steps && s0Ent.steps[idx]);
        return '<span class="tmux-pill ' + (on ? 'is-ok' : 'is-off') + '">' + (idx + 1) + '. ' + esc(pt) + '</span>';
      }).join('');
      tmuxBarHtml = '<div class="term-tmux-bar mono">' + s0Parts + '</div>';
    } else if (active === 'desk') {
      var mDesk = world.metrics || {};
      var cCnt = mDesk.criticalCount || 0;
      var wCnt = Math.max(0, (mDesk.issues || []).length - cCnt);
      tmuxBarHtml =
        '<div class="term-tmux-bar mono">' +
        '<span class="tmux-pill ' + (cCnt ? 'is-err' : 'is-ok') + '">' + cCnt + ' CRIT</span>' +
        '<span class="tmux-pill ' + (wCnt ? 'is-warn' : 'is-ok') + '">' + wCnt + ' WARN</span>' +
        '<span class="tmux-pill is-off">TTFT ' + (mDesk.ttftMs || 0) + 'ms</span>' +
        '<button type="button" class="tmux-pill is-off" data-action="world-open-tool" data-tool="codelab">Code Labs</button>' +
        '</div>';
    }

    var sameStation = ui.lastRenderedStation === active;
    var prevBody = sameStation && host.querySelector ? host.querySelector('.station-body') : null;
    var prevBodyScroll = prevBody ? prevBody.scrollTop : 0;
    var hasWin = typeof window !== 'undefined' && typeof window.scrollTo === 'function';
    var wx = hasWin ? (window.scrollX || 0) : 0;
    var wy = hasWin ? (window.scrollY || 0) : 0;

    host.classList && host.classList.toggle('is-terminal-popup', isTermPopup);
    host.removeAttribute('hidden');
    host.innerHTML =
      '<div class="station-overlay panel' + (isTermPopup ? ' terminal-popup' : '') + '">' +
      '<div class="station-header">' +
      '<strong class="' + (isTermPopup ? 'mono' : '') + '">' + esc(title) + '</strong>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-action="world-close-station">Back to Floor (Esc)</button>' +
      '</div>' +
      tmuxBarHtml +
      '<div class="station-body ' + (isTermPopup ? 'term-station-body' : 'mt-12') + '">' + inner + '</div>' +
      '</div>';
    ui.lastRenderedStation = active;

    if (sameStation && active.indexOf('npc:') !== 0 && !isTermPopup) {
      var newBody = host.querySelector ? host.querySelector('.station-body') : null;
      if (newBody) newBody.scrollTop = prevBodyScroll;
    }

    if (active === 'rack' && AIPE.WorldTopology) {
      var tCanvas = document.getElementById('topology-canvas');
      if (tCanvas) AIPE.WorldTopology.frame(tCanvas, world, 0.016);
    }
    scrollDialogToLatest('shell');
    if (isTermPopup && !sameStation) {
      focusNoScroll(byId('world-shell-input'));
    }
    if (active.indexOf('npc:') === 0) {
      scrollDialogToLatest('npc');
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(function () { scrollDialogToLatest('npc'); });
      }
    }
    if (sameStation && hasWin && ((window.scrollX || 0) !== wx || (window.scrollY || 0) !== wy)) {
      window.scrollTo(wx, wy);
    }
    renderStage0StoryBeat();
  }

  function openStation(targetId) {
    var world = getWorld();
    if (!world) return;
    if (AIPE.WorldTerminalView && targetId !== 'desk') {
      AIPE.WorldTerminalView.stopActiveStream(true);
    }
    world.activeStation = targetId || null;
    if (targetId && targetId.indexOf('npc:') === 0 && world.interceptNpc && world.interceptNpc.npcId === targetId.slice(4)) {
      world.interceptNpc = null;
      world.lastGlobalInterceptAt = world.simTimeSec || 0;
    }
    AIPE.State && AIPE.State.save();
    renderStationOnly();
    renderFloorHudPill();
  }

  function walkToTarget(targetId) {
    var world = getWorld();
    if (!world || !targetId) return;
    if (world.activeStation && world.activeStation !== targetId) {
      if (AIPE.WorldTerminalView) AIPE.WorldTerminalView.stopActiveStream(true);
      world.activeStation = null;
      renderStationOnly();
    }
    if (AIPE.WorldNav && AIPE.WorldNav.walkToTarget) {
      AIPE.WorldNav.walkToTarget(targetId, world, { onOpenTarget: openStation });
    } else if (AIPE.WorldCanvas && AIPE.WorldCanvas.walkToTarget) {
      AIPE.WorldCanvas.walkToTarget(targetId, world, { onOpenTarget: openStation });
    } else {
      openStation(targetId);
    }
  }

  function runShellCommand(rawCmd, contextId) {
    if (AIPE.WorldTerminalView) {
      AIPE.WorldTerminalView.runCommand(getWorld(), contextId || 'desk', rawCmd, viewCtx());
    }
  }

  function bindCanvasEvents() {
    var canvas = byId('floor-canvas');
    if (!canvas || !canvas.addEventListener || canvas.getAttribute('data-bound') === '1') return;
    canvas.setAttribute('data-bound', '1');
    canvas.addEventListener('click', function (e) {
      var world = getWorld();
      if (!world || !world.started || world.activeStation) return;
      var nav = AIPE.WorldNav || AIPE.WorldCanvas;
      if (!nav || !nav.handleClick) return;
      var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: canvas.width || 960, height: canvas.height || 580 };
      var scaleX = (canvas.width || 960) / (rect.width || canvas.width || 960);
      var scaleY = (canvas.height || 580) / (rect.height || canvas.height || 580);
      var lx = (e.clientX - rect.left) * scaleX;
      var ly = (e.clientY - rect.top) * scaleY;
      nav.handleClick(lx, ly, world, { onOpenTarget: openStation });
    });
  }

  function render() {
    var container = byId('view-world');
    if (!container || !AIPE.State) return;
    var st = AIPE.State.get();
    var world = st.world;
    if (!world || !world.started) {
      renderWelcomeOverlay(container, st);
      return;
    }

    if (!ui.mountedFloor || !byId('floor-canvas')) {
      ui.mountedFloor = true;
      ui.lastBriefHtml = '';
      ui.lastMissionHtml = '';
      ui.lastBeatHtml = '';
      ui.lastRenderedStation = null;
      container.innerHTML =
        '<div class="world-stage">' +
        '<div id="world-brief-host"></div>' +
        '<div class="world-play-grid">' +
        '<aside id="world-mission-rail" class="mission-rail" aria-label="Mission List"></aside>' +
        '<div class="floor-canvas-wrap">' +
        '<canvas id="floor-canvas" width="960" height="580" aria-label="Interactive Kestrel AI Office Floor"></canvas>' +
        '<div id="world-station-host" hidden></div>' +
        '<div id="world-story-beat" hidden></div>' +
        '</div>' +
        '</div>' +
        '</div>';
      bindCanvasEvents();
      if (container.getAttribute('data-world-listeners') !== '1') {
        container.setAttribute('data-world-listeners', '1');
        container.addEventListener('click', function (e) {
          if (e.target && e.target.id === 'world-station-host') {
            var curW = getWorld();
            if (curW && curW.activeStation) {
              curW.activeStation = null;
              renderStationOnly();
            }
            return;
          }
          AIPE.WorldStationsView && AIPE.WorldStationsView.handleTopologyClick(e, getWorld(), viewCtx());
        });
        container.addEventListener('input', handleInputOrFocusScroll);
        container.addEventListener('focusin', handleInputOrFocusScroll);
      }
    }
    renderFloorHudPill();
    renderMissionRail();
    renderStationOnly();
  }

  function handleKeyDown(e) {
    var world = getWorld();
    if (!world || !world.started) return false;
    var doc = typeof document !== 'undefined' ? document : null;
    var tag = doc && doc.activeElement && doc.activeElement.tagName;
    var inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if (e.key === 'Escape' && world.activeStation) {
      e.preventDefault();
      AIPE.WorldSim && AIPE.WorldSim.setActiveStation(world, null);
      renderStationOnly();
      return true;
    }

    if (AIPE.WorldTerminalView && AIPE.WorldTerminalView.handleKeyDown(e, world, viewCtx())) {
      return true;
    }

    if (AIPE.WorldStationsView && AIPE.WorldStationsView.handleKeyDown(e, world, viewCtx())) {
      return true;
    }

    if (inInput) return false;

    if (!world.activeStation && ((world.eraIdx === 0 && world.stage0ActiveBeat) || (world.eraIdx !== 0 && world.proactiveDialog))) {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleAction(world.eraIdx === 0 ? 'world-s0-beat-dismiss' : 'world-proactive-dismiss');
        return true;
      }
      if (e.key === 'Enter' && world.eraIdx === 0 && world.stage0ActiveBeat) {
        e.preventDefault();
        var curBeat = AIPE.BeginnerGuide && AIPE.BeginnerGuide.getStage0Beat(world.stage0ActiveBeat);
        var onLast = !!(curBeat && (world.stage0BeatLine || 0) >= curBeat.lines.length - 1);
        handleAction(onLast ? 'world-s0-beat-done' : 'world-s0-beat-next');
        return true;
      }
    }

    var kb = AIPE.State && AIPE.State.getKeybinds
      ? AIPE.State.getKeybinds()
      : { moveUp: 'KeyW', moveDown: 'KeyS', moveLeft: 'KeyA', moveRight: 'KeyD', interact: 'KeyE', phone: 'KeyP', pause: 'Space' };
    var isNpcDialog = !!(world.activeStation && world.activeStation.indexOf('npc:') === 0);
    var isMoveKey = [kb.moveUp, kb.moveDown, kb.moveLeft, kb.moveRight, 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(e.code) !== -1;
    var isScrollKey = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'PageUp', 'PageDown'].indexOf(e.code) !== -1;

    if (!world.activeStation || isNpcDialog) {
      if (isScrollKey || e.code === kb.pause) {
        e.preventDefault();
      }
      if (isMoveKey) {
        e.preventDefault();
        if (isNpcDialog) {
          world.activeStation = null;
          renderStationOnly();
        }
        if (typeof document !== 'undefined' && document.activeElement && document.activeElement.tagName === 'BUTTON' && document.activeElement.blur) {
          document.activeElement.blur();
        }
        (AIPE.WorldNav || AIPE.WorldCanvas) && (AIPE.WorldNav || AIPE.WorldCanvas).setKey(e.code, true);
        return true;
      }
      if (isScrollKey && e.code !== kb.pause) return true;
    }

    if (world.activeStation) return false;

    if (e.code === kb.interact) {
      e.preventDefault();
      (AIPE.WorldNav || AIPE.WorldCanvas) && (AIPE.WorldNav || AIPE.WorldCanvas).interactNearest(world, { onOpenTarget: openStation });
      return true;
    }
    if (e.code === kb.phone) {
      e.preventDefault();
      AIPE.PhoneView && AIPE.PhoneView.handleAction('phone-toggle');
      return true;
    }
    if (e.code === kb.pause) {
      e.preventDefault();
      handleAction('world-toggle-pause');
      return true;
    }
    return false;
  }

  function handleKeyUp(e) {
    (AIPE.WorldNav || AIPE.WorldCanvas) && (AIPE.WorldNav || AIPE.WorldCanvas).setKey(e.code, false);
  }

  function handleAction(action, el) {
    var world = getWorld();
    if (!world) return false;

    if (action === 'world-start' || action === 'world-start-beginner') {
      var beginner = action === 'world-start-beginner';
      AIPE.WorldSim.startFloor(world, { beginner: beginner, beginnerGuide: AIPE.BeginnerGuide });
      if (!beginner) grantEra1WelcomeMission(world);
      AIPE.Sound && AIPE.Sound.pass();
      if (AIPE.App && AIPE.App.syncFloorViews) {
        AIPE.App.syncFloorViews({ fullFloor: true });
      } else {
        AIPE.State.save();
        render();
        AIPE.PhoneView && AIPE.PhoneView.render();
      }
      return true;
    }
    if (action === 'world-s0-beat-next') {
      AIPE.WorldSim.advanceStage0Beat(world, 'next', { beginnerGuide: AIPE.BeginnerGuide });
      AIPE.Sound && AIPE.Sound.click();
      AIPE.State.save();
      renderStage0StoryBeat();
      return true;
    }
    if (action === 'world-s0-beat-done' || action === 'world-s0-beat-dismiss') {
      var beatRes = AIPE.WorldSim.advanceStage0Beat(world, 'done', { beginnerGuide: AIPE.BeginnerGuide });
      var curBeatObj = beatRes && beatRes.beatObj;
      if (curBeatObj && curBeatObj.nextPadId) {
        grantStage0MissionForPad(world, curBeatObj.nextPadId);
      }
      AIPE.Sound && AIPE.Sound.click();
      AIPE.State.save();
      renderFloorHudPill();
      renderStage0StoryBeat();
      if (action === 'world-s0-beat-done' && curBeatObj) {
        if (curBeatObj.ctaAction === 'walk' && curBeatObj.nextPadId) walkToTarget(curBeatObj.nextPadId);
        else if (curBeatObj.ctaAction === 'finish') handleAction('world-academy-finish');
      }
      return true;
    }
    if (action === 'world-s0-toggle-hint') {
      var hk = (el.getAttribute('data-pad') || '') + ':' + (el.getAttribute('data-step') || '0');
      ui.s0HintsOpen[hk] = !ui.s0HintsOpen[hk];
      renderMissionRail();
      return true;
    }
    if (action === 'world-mission-select-issue') {
      ui.eraFocusIssueId = el.getAttribute('data-issue') || null;
      renderMissionRail();
      return true;
    }
    if (action === 'world-era-toggle-hint') {
      var eIss = el.getAttribute('data-issue') || '';
      if (eIss) ui.eraHintOpen[eIss] = !ui.eraHintOpen[eIss];
      renderMissionRail();
      return true;
    }
    if (AIPE.WorldTerminalView && AIPE.WorldTerminalView.handleAction(action, el, world, viewCtx())) {
      return true;
    }
    if (AIPE.WorldStationsView && AIPE.WorldStationsView.handleAction(action, el, world, viewCtx())) {
      return true;
    }
    if (action === 'world-mission-go') {
      var mId = el.getAttribute('data-mid');
      var ms = (world.missions || []).find(function (m) { return m.id === mId; });
      if (ms) {
        ms.isNew = false;
        AIPE.State.save();
        renderMissionRail();
        walkToTarget(ms.targetStation || 'desk');
      }
      return true;
    }
    if (action === 'world-proactive-dismiss' || action === 'world-proactive-chat' || action === 'world-proactive-go') {
      var pd = AIPE.WorldSim.dismissProactiveDialog(world);
      AIPE.State.save();
      renderStage0StoryBeat();
      if (pd && action === 'world-proactive-chat') {
        openStation('npc:' + (pd.npcId || 'maya'));
      } else if (pd && action === 'world-proactive-go') {
        walkToTarget(pd.station || 'desk');
      }
      return true;
    }
    if (action === 'world-s0-walk') {
      AIPE.WorldSim.setActiveStation(world, null);
      renderStationOnly();
      walkToTarget(el && el.getAttribute('data-pad'));
      return true;
    }
    if (action === 'world-s0-ask-maya') {
      var askNpcId = (el && el.getAttribute('data-npc')) || 'maya';
      var padTarget = el && el.getAttribute('data-pad');
      var activeS0 = (AIPE.BeginnerGuide && AIPE.BeginnerGuide.getStage0ActiveNpcIds)
        ? AIPE.BeginnerGuide.getStage0ActiveNpcIds(world)
        : ['maya'];
      if (activeS0.indexOf(askNpcId) === -1) askNpcId = 'maya';
      if (AIPE.WorldNpcs && AIPE.WorldNpcs.explainStage0PadInChat) {
        AIPE.WorldNpcs.explainStage0PadInChat(world, padTarget, askNpcId);
      }
      openStation('npc:' + askNpcId);
      AIPE.State.save();
      return true;
    }
    if (action === 'world-s0-reset') {
      AIPE.WorldTerminalView && AIPE.WorldTerminalView.resetStage0();
      AIPE.BeginnerGuide.resetStage0Build(world);
      world.activeStation = null;
      world.playerPos = { x: 196, y: 470 };
      ui.s0HintsOpen = {};
      ui.s0LastTest = {};
      AIPE.State.save();
      AIPE.App && AIPE.App.updateHud && AIPE.App.updateHud();
      render();
      AIPE.toast && AIPE.toast('Stage 0 loft reset to empty!', 'info');
      AIPE.PhoneView && AIPE.PhoneView.render();
      return true;
    }
    if (action === 'world-academy-finish' || action === 'world-academy-skip') {
      var isFin = action === 'world-academy-finish';
      AIPE.WorldSim.graduateEra0(world, { completed: isFin, stateApi: AIPE.State, beginnerGuide: AIPE.BeginnerGuide });
      if (isFin) {
        AIPE.toast && AIPE.toast('Orientation complete (+120 XP)! Your live floor & Guided Fixes are ready.', 'success');
      }
      (AIPE.WorldNav || AIPE.WorldCanvas) && (AIPE.WorldNav || AIPE.WorldCanvas).ensurePlayerUnstuck && (AIPE.WorldNav || AIPE.WorldCanvas).ensurePlayerUnstuck(world);
      grantEra1WelcomeMission(world);
      AIPE.Sound && AIPE.Sound.pass();
      if (AIPE.App && AIPE.App.syncFloorViews) {
        AIPE.App.syncFloorViews({ fullFloor: true });
      } else {
        AIPE.State.save();
        render();
        AIPE.PhoneView && AIPE.PhoneView.render();
      }
      return true;
    }
    if (action === 'world-toggle-brief') {
      ui.briefExpanded = !ui.briefExpanded;
      renderFloorHudPill();
      return true;
    }
    if (action === 'world-close-station') {
      AIPE.WorldSim.setActiveStation(world, null);
      AIPE.Sound && AIPE.Sound.click();
      renderStationOnly();
      return true;
    }
    if (action === 'world-toggle-pause') {
      var pauseRes = AIPE.WorldSim.togglePause(world);
      if (pauseRes.locked) {
        AIPE.toast && AIPE.toast('Hardcore On-Call locks simulation speed at 1x.', 'warn');
        return true;
      }
      if (AIPE.App && AIPE.App.syncFloorViews) {
        AIPE.App.syncFloorViews({ station: false, hudPill: true });
      } else {
        AIPE.State.save();
        renderFloorHudPill();
        AIPE.PhoneView && AIPE.PhoneView.render();
      }
      return true;
    }
    return false;
  }

  AIPE.WorldView = {
    init: function () { render(); },
    render: render,
    renderStationOnly: renderStationOnly,
    renderFloorHudPill: renderFloorHudPill,
    renderMissionRail: renderMissionRail,
    renderStage0StoryBeat: renderStage0StoryBeat,
    handleNpcProactiveTalk: handleNpcProactiveTalk,
    openStation: openStation,
    walkToTarget: walkToTarget,
    runShellCommand: runShellCommand,
    handleAction: handleAction,
    handleKeyDown: handleKeyDown,
    handleKeyUp: handleKeyUp,
    getShellLines: function () {
      return AIPE.WorldTerminalView ? AIPE.WorldTerminalView.getDeskLines() : [];
    }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.WorldView;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
