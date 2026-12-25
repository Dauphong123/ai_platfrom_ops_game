(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var ui = {
    mountedFloor: false,
    briefExpanded: false,
    // null: follow the window size until the player chooses
    missionRailCollapsed: null,
    hudBriefMinimized: null,
    pauseMenuOpen: false,
    returnToTitle: false,
    titlePage: 'menu',
    titleTab: 'guide',
    titleLlmStatus: '',
    titleLlmStatusOk: true,
    wikiFilter: 'all',
    wikiLabKind: 'all',
    wikiSearch: '',
    lastBriefHtml: '',
    lastMissionHtml: '',
    lastBeatHtml: '',
    shownVisit: null, // the teammate visit in the story dialog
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
      selectIssue: function (issueId) { if (issueId) ui.eraFocusIssueId = issueId; },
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

  function getTitleEraPhase(num) {
    if (num === 0) return { label: 'FOUNDATION', cls: 'is-foundation' };
    if (num <= 2) return { label: 'PRODUCTION', cls: 'is-prod' };
    if (num <= 5) return { label: 'GPU SCALE', cls: 'is-scale' };
    if (num === 6) return { label: 'GOVERNANCE', cls: 'is-gov' };
    return { label: 'SEV-1 FINALE', cls: 'is-finale' };
  }

  function isOnTitle() {
    var w = getWorld();
    return !w || !w.started || !!ui.returnToTitle;
  }

  function setReturnToTitle(flag) {
    ui.returnToTitle = !!flag;
    if (!flag) ui.titlePage = 'menu';
  }

  function resetTitleUi() {
    ui.returnToTitle = false;
    ui.titlePage = 'menu';
    ui.mountedFloor = false;
    ui.pauseMenuOpen = false;
  }

  function openTitleMenu(page) {
    if (AIPE.WorldTerminalView && AIPE.WorldTerminalView.stopActiveStream) {
      AIPE.WorldTerminalView.stopActiveStream(true);
    }
    var nav = AIPE.WorldNav || AIPE.WorldCanvas;
    if (nav && nav.clearKeys) nav.clearKeys();
    ui.pauseMenuOpen = false;
    ui.returnToTitle = true;
    ui.titlePage = (page === 'briefing' || page === 'saves' || page === 'settings') ? page : 'menu';
    ui.mountedFloor = false;
    AIPE.State && AIPE.State.save && AIPE.State.save();
    render();
    AIPE.PhoneView && AIPE.PhoneView.render && AIPE.PhoneView.render();
    AIPE.App && AIPE.App.updateHud && AIPE.App.updateHud();
  }

  function resumeFloor() {
    ui.pauseMenuOpen = false;
    ui.returnToTitle = false;
    ui.titlePage = 'menu';
    AIPE.Sound && AIPE.Sound.pass && AIPE.Sound.pass();
    render();
    AIPE.PhoneView && AIPE.PhoneView.render && AIPE.PhoneView.render();
    AIPE.App && AIPE.App.updateHud && AIPE.App.updateHud();
  }

  function isPauseMenuOpen() {
    return !!ui.pauseMenuOpen;
  }

  function renderPauseMenu() {
    var host = byId('world-pause-host');
    if (!host) return;
    var st = AIPE.State && AIPE.State.get();
    var world = st && st.world;
    if (!ui.pauseMenuOpen || !world || !world.started || ui.returnToTitle) {
      host.hidden = true;
      host.innerHTML = '';
      return;
    }
    var eras = AIPE.WORLD_ERAS || [];
    var curEra = eras[world.eraIdx || 0] || { num: 0, name: 'Ground Zero' };
    var lv = (AIPE.State && AIPE.State.getLevel) ? AIPE.State.getLevel((st && st.xp) || 0).num : 1;
    var trust = (AIPE.State && AIPE.State.getTeamTrust) ? AIPE.State.getTeamTrust(st) : 58;
    var cps = (st && st.checkpoints) || [];

    host.hidden = false;
    host.innerHTML =
      '<div class="pause-menu-card" role="dialog" aria-modal="true" aria-label="Game Menu">' +
        '<div class="pause-menu-head">' +
          '<span class="pause-menu-kicker mono">GAME PAUSED</span>' +
          '<h2 class="pause-menu-title">RUNBOOK // MENU</h2>' +
          '<p class="pause-menu-sub mono">ERA ' + curEra.num + ': ' + esc(curEra.name.toUpperCase()) + ' &middot; LV ' + lv + ' &middot; ' + trust + '% TRUST</p>' +
        '</div>' +
        '<nav class="pause-menu-stack" aria-label="Pause Menu">' +
          '<button type="button" class="btn btn-primary title-menu-btn is-primary" data-action="world-pause-resume">' +
            '<span class="title-menu-btn-left">' + AIPE.Icons.svg('play', 17) + '<span>Resume Game</span></span>' +
            '<span class="title-menu-tag mono">ESC</span>' +
          '</button>' +
          '<button type="button" class="btn title-menu-btn" data-action="world-pause-checkpoints">' +
            '<span class="title-menu-btn-left">' + AIPE.Icons.svg('download', 16) + '<span>Save &amp; Checkpoints</span></span>' +
            '<span class="title-menu-tag mono">' + cps.length + ' SAVED &middot; REWIND</span>' +
          '</button>' +
          '<div class="pause-menu-row">' +
            '<button type="button" class="btn title-menu-btn is-half" data-action="world-pause-keybinds">' +
              AIPE.Icons.svg('sliders', 15) +
              '<span>Controls</span>' +
            '</button>' +
            '<button type="button" class="btn title-menu-btn is-half" data-action="world-quick-checkpoint">' +
              AIPE.Icons.svg('check', 15) +
              '<span>Quick Save</span>' +
            '</button>' +
          '</div>' +
          '<div class="pause-menu-row">' +
            '<button type="button" class="btn title-menu-btn is-half" data-action="world-pause-title-page" data-page="briefing" data-tab="guide">' +
              AIPE.Icons.svg('book', 15) +
              '<span>Help &amp; Wiki</span>' +
            '</button>' +
            '<button type="button" class="btn title-menu-btn is-half" data-action="world-pause-title-page" data-page="settings">' +
              AIPE.Icons.svg('sliders', 15) +
              '<span>Settings</span>' +
            '</button>' +
          '</div>' +
          '<div class="pause-menu-row">' +
            '<button type="button" class="btn title-menu-btn is-half" data-action="toggle-theme">' +
              AIPE.Icons.svg('sun', 15) +
              '<span>Toggle Theme</span>' +
            '</button>' +
            '<button type="button" class="btn title-menu-btn is-half" data-action="world-pause-dossier">' +
              AIPE.Icons.svg('layers', 15) +
              '<span>Role Dossier</span>' +
            '</button>' +
          '</div>' +
          '<button type="button" class="btn title-menu-btn" data-action="world-pause-title">' +
            '<span class="title-menu-btn-left">' + AIPE.Icons.svg('arrowLeft', 16) + '<span>Return to Title Screen</span></span>' +
            '<span class="title-menu-tag mono">MAIN MENU</span>' +
          '</button>' +
        '</nav>' +
        '<div class="pause-menu-footer mono">Press <kbd>Esc</kbd> to resume &middot; Simulation paused while menu is open</div>' +
      '</div>';
  }

  function openPauseMenu() {
    var nav = AIPE.WorldNav || AIPE.WorldCanvas;
    if (nav && nav.clearKeys) nav.clearKeys();
    ui.pauseMenuOpen = true;
    AIPE.State && AIPE.State.save && AIPE.State.save();
    AIPE.Sound && AIPE.Sound.click && AIPE.Sound.click();
    renderPauseMenu();
  }

  function closePauseMenu(silent) {
    if (!ui.pauseMenuOpen) return;
    ui.pauseMenuOpen = false;
    if (!silent) AIPE.Sound && AIPE.Sound.click && AIPE.Sound.click();
    renderPauseMenu();
  }

  function refreshTitleSettings() {
    if (isOnTitle() && ui.titlePage === 'settings') {
      preserveWindowScroll(render);
    }
  }

  function renderTitleFrontpage(player, st) {
    var s = st || {};
    var world = s.world || {};
    var started = !!world.started;
    var cps = s.checkpoints || [];
    var eras = AIPE.WORLD_ERAS || [];
    var curEra = eras[world.eraIdx || 0] || { num: 0, name: 'Ground Zero' };
    var lv = (AIPE.State && AIPE.State.getLevel) ? AIPE.State.getLevel(s.xp || 0).num : 1;
    var trust = (AIPE.State && AIPE.State.getTeamTrust) ? AIPE.State.getTeamTrust(s) : 58;

    var basicsDone = (AIPE.PRIMERS || []).filter(function (p) { return AIPE.State.getPrimerProgress(p.id).done; }).length;
    var basicsBtnHtml =
      '<button type="button" class="btn title-menu-btn" data-tool-btn="basics">' +
        '<span class="title-menu-btn-left">' + AIPE.Icons.svg('terminal', 17) + '<span>Learn the Basics</span></span>' +
        '<span class="title-menu-tag mono">' + (basicsDone ? basicsDone + ' OF ' + AIPE.PRIMERS.length + ' DONE' : 'NEW TO THIS? START HERE') + '</span>' +
      '</button>';

    var menuHtml;
    if (started) {
      menuHtml =
        '<button type="button" class="btn btn-primary title-menu-btn is-primary" data-action="world-resume-floor">' +
          '<span class="title-menu-btn-left">' + AIPE.Icons.svg('play', 18) + '<span>Continue Career</span></span>' +
          '<span class="title-menu-tag mono">ERA ' + curEra.num + ' &middot; RESUME</span>' +
        '</button>' +
        '<button type="button" class="btn title-menu-btn" data-action="world-new-game">' +
          '<span class="title-menu-btn-left">' + AIPE.Icons.svg('refresh', 17) + '<span>New Game</span></span>' +
          '<span class="title-menu-tag mono">FRESH RUN &middot; ERA 0</span>' +
        '</button>' +
        basicsBtnHtml +
        '<div class="title-menu-row">' +
          '<button type="button" class="btn title-menu-btn is-half" data-action="world-title-page" data-page="saves">' +
            AIPE.Icons.svg('download', 16) +
            '<span>Save &amp; Checkpoints</span>' +
            (cps.length > 0 ? '<span class="title-menu-count mono">' + cps.length + '</span>' : '') +
          '</button>' +
          '<button type="button" class="btn title-menu-btn is-half" data-action="world-title-page" data-page="briefing" data-tab="guide">' +
            AIPE.Icons.svg('book', 16) +
            '<span>Help &amp; Wiki</span>' +
          '</button>' +
        '</div>' +
        '<div class="title-menu-row">' +
          '<button type="button" class="btn title-menu-btn is-half" data-action="world-title-page" data-page="settings">' +
            AIPE.Icons.svg('sliders', 16) +
            '<span>Settings</span>' +
          '</button>' +
          '<button type="button" class="btn title-menu-btn is-half" data-action="open-career-dossier">' +
            AIPE.Icons.svg('layers', 16) +
            '<span>Role Dossier</span>' +
          '</button>' +
        '</div>';
    } else {
      menuHtml =
        '<button type="button" class="btn btn-primary title-menu-btn is-primary" data-action="world-offer-basics">' +
          '<span class="title-menu-btn-left">' + AIPE.Icons.svg('play', 18) + '<span>New Game</span></span>' +
          '<span class="title-menu-tag mono">ERA 0 &middot; GROUND ZERO</span>' +
        '</button>' +
        '<button type="button" class="btn title-menu-btn" data-action="world-start">' +
          '<span class="title-menu-btn-left">' + AIPE.Icons.svg('zap', 17) + '<span>Jump to Era 1: Day 1 Loft</span></span>' +
          '<span class="title-menu-tag mono">PRE-BUILT BASE</span>' +
        '</button>' +
        basicsBtnHtml +
        '<div class="title-menu-row">' +
          '<button type="button" class="btn title-menu-btn is-half" data-action="world-title-page" data-page="briefing" data-tab="guide">' +
            AIPE.Icons.svg('book', 16) +
            '<span>Help &amp; Wiki</span>' +
          '</button>' +
          '<button type="button" class="btn title-menu-btn is-half" data-action="world-title-page" data-page="saves">' +
            AIPE.Icons.svg('download', 16) +
            '<span>Save &amp; Checkpoints</span>' +
            (cps.length > 0 ? '<span class="title-menu-count mono">' + cps.length + '</span>' : '') +
          '</button>' +
        '</div>' +
        '<div class="title-menu-row">' +
          '<button type="button" class="btn title-menu-btn is-half" data-action="world-title-page" data-page="settings">' +
            AIPE.Icons.svg('sliders', 16) +
            '<span>Settings</span>' +
          '</button>' +
          '<button type="button" class="btn title-menu-btn is-half" data-action="open-career-dossier">' +
            AIPE.Icons.svg('layers', 16) +
            '<span>Role Dossier</span>' +
          '</button>' +
        '</div>';
    }

    return (
      '<section class="title-frontpage world-arrival">' +
        '<img class="title-front-bg" src="assets/scenes/scene-office.png" alt="Kestrel AI Berlin engineering loft at dusk" ' +
        'onerror="if(window.AIPE&&AIPE.Visuals)AIPE.Visuals.handleImgError(this,\'scene\',\'office\')" />' +
        '<div class="title-front-scrim" aria-hidden="true"></div>' +
        '<div class="title-front-center">' +
          '<div class="title-front-header">' +
            '<h1 class="title-front-logo">RUNBOOK<span class="title-wordmark-slash mono" aria-hidden="true">//</span></h1>' +
            '<p class="title-front-sub">AI Platform Engineer Career Simulator</p>' +
            '<p class="title-front-tagline">Walk a live Berlin loft. Debug real terminals, wire GPU clusters, survive 03:14 UTC.</p>' +
            (started
              ? '<div class="title-career-pill mono">PAUSED &middot; ERA ' + curEra.num + ': ' + esc(curEra.name.toUpperCase()) + ' &middot; LV ' + lv + ' &middot; ' + trust + '% TRUST</div>'
              : '') +
          '</div>' +
          '<nav class="title-menu-stack" aria-label="Main Menu">' +
            menuHtml +
          '</nav>' +
          '<div class="title-callsign-bar">' +
            (AIPE.Visuals ? AIPE.Visuals.renderPortrait('player', 'calm', 'sm', false) : '') +
            '<label for="player-name-input" class="title-callsign-lbl mono">CALLSIGN</label>' +
            '<input id="player-name-input" type="text" class="input title-callsign-input mono" maxlength="24" value="' + esc(player) + '" placeholder="Alex" />' +
          '</div>' +
        '</div>' +
        '<footer class="title-front-footer mono">' +
          '<span>Kestrel AI Berlin &middot; Era 0 + 7 Cumulative Production Eras</span>' +
          '<span class="title-front-controls" aria-label="Default Controls">' +
            '<span class="title-ctrl-item"><kbd>WASD</kbd> Walk</span>' +
            '<span class="title-ctrl-item"><kbd>E</kbd> Interact</span>' +
            '<span class="title-ctrl-item"><kbd>P</kbd> Phone</span>' +
            '<span class="title-ctrl-item"><kbd>Esc</kbd> Back</span>' +
          '</span>' +
        '</footer>' +
      '</section>'
    );
  }

  var WIKI_MOD_META = {
    m0: { era: 0, entryId: 'entry-ch0-bootstrap' },
    m1: { era: 1, entryId: 'entry-ch1-linux' },
    m2: { era: 2, entryId: 'entry-ch2-k8s' },
    m3: { era: 3, entryId: 'entry-ch3-math' },
    m4: { era: 3, entryId: 'entry-ch4-gpus' },
    m5: { era: 3, entryId: 'entry-ch5-serving' },
    m6: { era: 4, entryId: 'entry-ch6-training' },
    m7: { era: 5, entryId: 'entry-ch7-llmops' },
    m8: { era: 6, entryId: 'entry-ch8-governance' },
    m9: { era: 7, entryId: 'entry-ch9-debugging' },
    m10: { era: 7, entryId: 'entry-ch10-capstone' }
  };

  var WIKI_NPC_FIRST_ERA = {
    maya: 0,
    priya: 1,
    lukas: 1,
    devon: 3,
    elena: 5
  };

  function buildWikiRevealModel(st) {
    if (AIPE.State && AIPE.State.syncEraCodexUnlocks) {
      AIPE.State.syncEraCodexUnlocks(st, true);
    }
    var s = st || {};
    var prof = s.profile || {};
    var w = s.world || {};
    var unlockedCodex = Array.isArray(prof.unlockedCodex) ? prof.unlockedCodex : [];
    var modStats = s.moduleStats || {};
    var incScores = s.incidentScores || {};
    var codeLabs = s.codeLabs || {};
    var bpScores = s.blueprintScores || {};
    var mathSolved = s.mathSolved || {};
    var eraOutcomes = (w.carryOver && w.carryOver.eraOutcomes) || {};
    var npcLogs = w.npcLogs || {};

    function isMod(modId) {
      var meta = WIKI_MOD_META[modId];
      if (meta && unlockedCodex.indexOf(meta.entryId) !== -1) return true;
      var ms = modStats[modId];
      return !!(ms && ((ms.answered || 0) > 0 || ms.checkpointPassed));
    }

    function isInc(incId) {
      if (unlockedCodex.indexOf('entry-ch9-debugging') !== -1) return true;
      var rec = incScores[incId];
      return !!(rec && ((rec.attempts || 0) > 0 || (rec.bestScore || 0) > 0));
    }

    function isCodeLab(labId) {
      return !!(codeLabs[labId] && codeLabs[labId].passed);
    }

    function isBlueprint(bpId) {
      var rec = bpScores[bpId];
      return !!(rec && (rec.completed || (rec.bestPct || 0) > 0));
    }

    function isMath(drill) {
      if (!drill) return false;
      if (mathSolved[drill.id] && mathSolved[drill.id].solved) return true;
      return isMod(drill.moduleId);
    }

    function isEra(eraObj) {
      if (!eraObj) return false;
      if (eraObj.num <= 1) return true;
      if (eraOutcomes[eraObj.id]) return true;
      return !!(w.started && (w.eraIdx || 0) >= eraObj.num);
    }

    function isNpc(npcId) {
      if (npcId === 'maya') return true;
      var firstEra = typeof WIKI_NPC_FIRST_ERA[npcId] === 'number' ? WIKI_NPC_FIRST_ERA[npcId] : 0;
      if (w.started && (w.eraIdx || 0) >= firstEra) return true;
      if (Array.isArray(npcLogs[npcId]) && npcLogs[npcId].length > 0) return true;
      return !!eraOutcomes['era-' + firstEra];
    }

    var mods = AIPE.MODULES || [];
    var incs = AIPE.INCIDENTS || [];
    var cLabs = AIPE.CODE_LABS || [];
    var bps = AIPE.BLUEPRINTS || [];
    var maths = AIPE.MATH_DRILLS || [];
    var eras = AIPE.WORLD_ERAS || [];
    var npcs = ['maya', 'devon', 'elena', 'priya', 'lukas'];

    var modsRev = mods.filter(function (m) { return isMod(m.id); }).length;
    var incsRev = incs.filter(function (x) { return isInc(x.id); }).length;
    var cLabsRev = cLabs.filter(function (x) { return isCodeLab(x.id); }).length;
    var bpsRev = bps.filter(function (x) { return isBlueprint(x.id); }).length;
    var labsRev = incsRev + cLabsRev + bpsRev;
    var labsTotal = incs.length + cLabs.length + bps.length;
    var mathRev = maths.filter(isMath).length;
    var npcsRev = npcs.filter(isNpc).length;
    var erasRev = eras.filter(isEra).length;
    var worldRev = npcsRev + erasRev;
    var worldTotal = npcs.length + eras.length;

    return {
      isMod: isMod,
      isInc: isInc,
      isCodeLab: isCodeLab,
      isBlueprint: isBlueprint,
      isMath: isMath,
      isEra: isEra,
      isNpc: isNpc,
      counts: {
        mods: { rev: modsRev, total: mods.length },
        incs: { rev: incsRev, total: incs.length },
        cLabs: { rev: cLabsRev, total: cLabs.length },
        bps: { rev: bpsRev, total: bps.length },
        labs: { rev: labsRev, total: labsTotal },
        math: { rev: mathRev, total: maths.length },
        world: { rev: worldRev, total: worldTotal },
        knowledge: {
          rev: modsRev + labsRev + mathRev,
          total: mods.length + labsTotal + maths.length
        }
      }
    };
  }

  function renderVoidBars(widths) {
    var list = widths || [78, 92, 60];
    return (
      '<div class="wiki-void-lines" aria-label="Redacted until revealed">' +
      list.map(function (w) {
        return '<span class="wiki-void-bar" style="width:' + w + '%" aria-hidden="true"></span>';
      }).join('') +
      '</div>'
    );
  }

  function renderWikiToolbar(extraChipsHtml) {
    var filters = [
      { id: 'all', label: 'All' },
      { id: 'revealed', label: 'Revealed' },
      { id: 'voided', label: 'Voided' }
    ];
    return (
      '<div class="wiki-toolbar">' +
        (extraChipsHtml || '') +
        '<div class="filter-group" role="group" aria-label="Reveal Status Filter">' +
          filters.map(function (f) {
            return '<button type="button" class="chip' + (ui.wikiFilter === f.id ? ' is-active' : '') + '" data-action="world-wiki-filter" data-filter="' + f.id + '">' + esc(f.label) + '</button>';
          }).join('') +
        '</div>' +
      '</div>'
    );
  }

  function renderGlobalWikiSearchResults(model, rawQuery, teamNpcs) {
    var q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return '';
    var hits = [];
    var codexEntries = (AIPE.CAREER_CODEX && AIPE.CAREER_CODEX.entries) || [];

    (AIPE.MODULES || []).forEach(function (m) {
      if (!model.isMod(m.id)) return;
      var meta = WIKI_MOD_META[m.id];
      var entry = meta ? codexEntries.find(function (e) { return e.id === meta.entryId; }) : null;
      var blob = [m.code, m.title, m.goal, (m.keyTakeaways || []).join(' '), (m.formulasOrCommands || []).join(' '), entry ? entry.artifactTemplate : ''].join(' ');
      if (blob.toLowerCase().indexOf(q) !== -1) {
        hits.push({ kind: 'MODULE', tab: 'modules', title: m.code + ' · ' + m.title, snippet: m.goal });
      }
    });

    (AIPE.INCIDENTS || []).forEach(function (inc) {
      if (!model.isInc(inc.id)) return;
      var exp = inc.phase3Cause && inc.phase3Cause.explanation ? inc.phase3Cause.explanation : '';
      var blob = [inc.drillNumber, inc.title, inc.badHopId, exp].join(' ');
      if (blob.toLowerCase().indexOf(q) !== -1) {
        hits.push({ kind: 'INCIDENT', tab: 'labs', title: (inc.drillNumber ? inc.drillNumber + ' · ' : '') + inc.title, snippet: exp });
      }
    });

    (AIPE.CODE_LABS || []).forEach(function (lab) {
      if (!model.isCodeLab(lab.id)) return;
      var blob = [lab.title, lab.goal, lab.hint].join(' ');
      if (blob.toLowerCase().indexOf(q) !== -1) {
        hits.push({ kind: 'CODE LAB', tab: 'labs', title: lab.title, snippet: lab.goal });
      }
    });

    (AIPE.BLUEPRINTS || []).forEach(function (bp) {
      if (!model.isBlueprint(bp.id)) return;
      var seqSec = (bp.sections || []).find(function (s) { return s.kind === 'sequence'; });
      var blob = [bp.title, bp.summary, seqSec ? seqSec.explanation : ''].join(' ');
      if (blob.toLowerCase().indexOf(q) !== -1) {
        hits.push({ kind: 'BLUEPRINT', tab: 'labs', title: bp.title, snippet: bp.summary });
      }
    });

    (AIPE.MATH_DRILLS || []).forEach(function (d) {
      if (!model.isMath(d)) return;
      var blob = [d.id, d.title, d.formula, d.steps, d.moduleId].join(' ');
      if (blob.toLowerCase().indexOf(q) !== -1) {
        hits.push({ kind: 'MATH', tab: 'math', title: d.id.toUpperCase() + ' · ' + d.title, snippet: d.formula + ' (' + d.expected + ' ' + (d.unit || '') + ')' });
      }
    });

    ['maya', 'devon', 'elena', 'priya', 'lukas'].forEach(function (id) {
      if (!model.isNpc(id)) return;
      var npc = teamNpcs[id] || (AIPE.WorldNpcs ? AIPE.WorldNpcs.getStoryNpcMeta(id) : null);
      if (!npc) return;
      var blob = [npc.name, npc.role, npc.shortRole, npc.bio].join(' ');
      if (blob.toLowerCase().indexOf(q) !== -1) {
        hits.push({ kind: 'TEAMMATE', tab: 'world', title: npc.name + ' — ' + (npc.role || ''), snippet: npc.bio || '' });
      }
    });

    (AIPE.WORLD_ERAS || []).forEach(function (e) {
      if (!model.isEra(e)) return;
      var blob = ['Era ' + e.num, e.name, e.subtitle].join(' ');
      if (blob.toLowerCase().indexOf(q) !== -1) {
        hits.push({ kind: 'ERA ' + e.num, tab: 'world', title: e.name, snippet: e.subtitle });
      }
    });

    if (!hits.length) {
      return (
        '<div class="panel empty-panel">' +
          '<h3>No Revealed Matches for &ldquo;' + esc(rawQuery.trim()) + '&rdquo;</h3>' +
          '<p class="muted">Voided entries stay hidden until unlocked on the Floor or in Practice Drills.</p>' +
        '</div>'
      );
    }

    return (
      '<section class="wiki-search-results" aria-label="Search Results across Revealed Wiki">' +
        '<div class="wiki-search-head">' +
          '<h3>Revealed Matches (' + hits.length + ')</h3>' +
        '</div>' +
        '<div class="wiki-labs-grid">' +
          hits.slice(0, 24).map(function (h) {
            return (
              '<article class="wiki-card is-revealed wiki-search-hit">' +
                '<div class="wiki-card-head">' +
                  '<div>' +
                    '<span class="wiki-slot-tag mono">' + esc(h.kind) + '</span>' +
                    '<h3>' + esc(h.title) + '</h3>' +
                  '</div>' +
                  '<button type="button" class="btn btn-secondary btn-xs" data-action="world-title-tab" data-tab="' + esc(h.tab) + '">Open Tab</button>' +
                '</div>' +
                (h.snippet ? '<p class="muted">' + rich(h.snippet) + '</p>' : '') +
              '</article>'
            );
          }).join('') +
        '</div>' +
      '</section>'
    );
  }

  function wikiMatchesFilter(revealed, searchBlob) {
    if (ui.wikiFilter === 'revealed' && !revealed) return false;
    if (ui.wikiFilter === 'voided' && revealed) return false;
    var q = String(ui.wikiSearch || '').trim().toLowerCase();
    if (!q) return true;
    // Never match or leak voided entries in search results.
    if (!revealed) return false;
    return String(searchBlob || '').toLowerCase().indexOf(q) !== -1;
  }

  function renderTitleBriefing(tab, st) {
    var model = buildWikiRevealModel(st);
    var c = model.counts;
    var teamNpcs = (AIPE.TEAM && AIPE.TEAM.npcs) || {};
    var teamIds = ['maya', 'devon', 'elena', 'priya', 'lukas'];
    var activeTab = (tab === 'modules' || tab === 'labs' || tab === 'math' || tab === 'world') ? tab : 'guide';
    var kPct = c.knowledge.total ? Math.round((c.knowledge.rev / c.knowledge.total) * 100) : 0;
    var bodyHtml = '';

    if (activeTab === 'guide') {
      var stations = [
        { ico: 'terminal', name: 'Desk', desc: 'Shell, Git repo, and live config editor' },
        { ico: 'cpu', name: 'GPU Server Aisle', desc: 'Live animated Topology and GPU nodes' },
        { ico: 'blueprint', name: 'Glass Whiteboard', desc: 'Capacity math, blueprints, and simulators' },
        { ico: 'alert', name: 'SEV-1 War Room', desc: 'Incident Labs and fault containment (Era 7)' },
        { ico: 'trophy', name: 'Boardroom', desc: 'Era sign-off and career review' }
      ];
      var stationsHtml = stations.map(function (stItem) {
        return (
          '<article class="title-station-card">' +
            '<span class="title-station-ico">' + AIPE.Icons.svg(stItem.ico, 18) + '</span>' +
            '<h3>' + esc(stItem.name) + '</h3>' +
            '<p>' + esc(stItem.desc) + '</p>' +
          '</article>'
        );
      }).join('');

      var searchHitsHtml = renderGlobalWikiSearchResults(model, ui.wikiSearch, teamNpcs);
      bodyHtml =
        searchHitsHtml +
        '<section class="title-section title-wiki-guide" aria-labelledby="title-guide-heading">' +
          '<div class="title-guide-top">' +
            '<div class="title-section-head">' +
              '<h2 id="title-guide-heading">Help &amp; Wiki &mdash; How Kestrel AI Works</h2>' +
              '<p class="muted">Core loop, controls, floor stations, and entry paths. Curriculum entries stay voided until you reveal them.</p>' +
            '</div>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-action="world-title-tab" data-tab="modules">' +
              AIPE.Icons.svg('book', 15) +
              '<span>Browse ' + c.knowledge.total + '-Entry Knowledge Wiki</span>' +
            '</button>' +
          '</div>' +

          '<div class="title-wiki-grid">' +
            '<article class="title-wiki-card">' +
              '<h3>Core Loop &amp; Progression</h3>' +
              '<ul class="title-wiki-list">' +
                '<li><strong>Walk the 2D Floor:</strong> Move between stations and teammates while production traffic runs continuously.</li>' +
                '<li><strong>Inspect &amp; Ship:</strong> Debug logs in real terminals, edit repo configs, and wire GPU clusters.</li>' +
                '<li><strong>Evidence-First Triage:</strong> Capture real diagnostic output on your Engineer Phone before asking leads to sign off.</li>' +
                '<li><strong>Persistent Stack:</strong> Every config you ship carries from Era 0 through Era 7 on a rewindable Timeline Tree.</li>' +
                '<li><strong>3-Tier Escalation:</strong> Unresolved faults escalate from a Phone Buzz to Floor Interception to Red Alert Lockdown.</li>' +
              '</ul>' +
            '</article>' +

            '<article class="title-wiki-card">' +
              '<div class="title-wiki-card-head">' +
                '<h3>Controls &amp; Shortcuts</h3>' +
                '<button type="button" class="btn btn-secondary btn-xs" data-action="open-keybinds">' +
                  AIPE.Icons.svg('keyboard', 14) +
                  '<span>Customize Keybinds</span>' +
                '</button>' +
              '</div>' +
              '<div class="title-kb-grid">' +
                '<div class="title-kb-row"><span class="title-kb-keys mono"><kbd>WASD</kbd> / <kbd>Arrows</kbd></span><span>Walk the Floor (or click to move)</span></div>' +
                '<div class="title-kb-row"><span class="title-kb-keys mono"><kbd>E</kbd></span><span>Interact with Station or Teammate</span></div>' +
                '<div class="title-kb-row"><span class="title-kb-keys mono"><kbd>P</kbd></span><span>Open or close Engineer Phone</span></div>' +
                '<div class="title-kb-row"><span class="title-kb-keys mono"><kbd>Space</kbd></span><span>Pause or resume live simulation</span></div>' +
                '<div class="title-kb-row"><span class="title-kb-keys mono"><kbd>/</kbd></span><span>Open Career Codex &amp; Dossier</span></div>' +
                '<div class="title-kb-row"><span class="title-kb-keys mono"><kbd>Esc</kbd></span><span>Close station, drawer, or return to Title</span></div>' +
              '</div>' +
            '</article>' +
          '</div>' +

          '<div class="title-stations-wrap">' +
            '<h3 class="title-subhead">Floor Stations &amp; Engineer Phone</h3>' +
            '<div class="title-stations-grid">' + stationsHtml + '</div>' +
          '</div>' +

          '<div class="title-stations-wrap">' +
            '<h3 class="title-subhead">Two Ways Into Kestrel AI</h3>' +
            '<div class="title-paths-grid">' +
              '<article class="title-path-card is-recommended">' +
                '<div class="title-path-media">' +
                  '<img src="assets/scenes/floor-cozy-era0.png" alt="Bare concrete Era 0 loft before infrastructure is built" />' +
                  '<div class="title-path-scrim" aria-hidden="true"></div>' +
                  '<span class="title-path-tag mono is-accent">RECOMMENDED · ERA 0</span>' +
                '</div>' +
                '<div class="title-path-body">' +
                  '<h3>Ground Zero — Bare Loft</h3>' +
                  '<p>Build all 5 Foundations step by step in the shell—Git &amp; Make, Docker, Kubernetes, GPU vLLM worker, and Gateway API—before live traffic arrives.</p>' +
                  '<div class="title-spec-chips mono">' +
                    '<span class="title-spec-chip">5 Foundations</span>' +
                    '<span class="title-spec-chip">Guided &amp; Safe</span>' +
                    '<span class="title-spec-chip">Top Ending Eligible</span>' +
                  '</div>' +
                  '<button type="button" class="btn btn-primary title-path-btn" data-action="world-offer-basics">' +
                    '<span>Start From Bare Concrete</span>' +
                    AIPE.Icons.svg('arrowRight', 16) +
                  '</button>' +
                '</div>' +
              '</article>' +
              '<article class="title-path-card">' +
                '<div class="title-path-media">' +
                  '<img src="assets/scenes/floor-cozy-loft.png" alt="Live Kestrel AI studio floor with server aisle and workstations" />' +
                  '<div class="title-path-scrim" aria-hidden="true"></div>' +
                  '<span class="title-path-tag mono">FAST START · ERA 1</span>' +
                '</div>' +
                '<div class="title-path-body">' +
                  '<h3>Day 1 Loft — Live Production</h3>' +
                  '<p>Skip Era 0 onto the Canonical Stack with real beta traffic flowing. Harden Linux PID 1 signals, file descriptors, and SSE streams while teammates watch.</p>' +
                  '<div class="title-spec-chips mono">' +
                    '<span class="title-spec-chip">Live Telemetry</span>' +
                    '<span class="title-spec-chip">Jumped Career</span>' +
                    '<span class="title-spec-chip">Immediate Ops</span>' +
                  '</div>' +
                  '<button type="button" class="btn btn-secondary title-path-btn" data-action="world-start">' +
                    '<span>Step Onto Live Floor</span>' +
                    AIPE.Icons.svg('arrowRight', 16) +
                  '</button>' +
                '</div>' +
              '</article>' +
            '</div>' +
          '</div>' +
        '</section>';
    } else if (activeTab === 'modules') {
      var codexEntries = (AIPE.CAREER_CODEX && AIPE.CAREER_CODEX.entries) || [];
      var modsList = (AIPE.MODULES || []).filter(function (m) {
        var rev = model.isMod(m.id);
        var meta = WIKI_MOD_META[m.id];
        var entry = meta ? codexEntries.find(function (e) { return e.id === meta.entryId; }) : null;
        var blob = rev
          ? [m.code, m.title, m.goal, (m.keyTakeaways || []).join(' '), (m.formulasOrCommands || []).join(' '), entry ? entry.artifactTemplate : ''].join(' ')
          : '';
        return wikiMatchesFilter(rev, blob);
      });

      var modCardsHtml = modsList.length
        ? modsList.map(function (m) {
          var rev = model.isMod(m.id);
          var meta = WIKI_MOD_META[m.id] || { era: 0, entryId: '' };
          var entry = codexEntries.find(function (e) { return e.id === meta.entryId; });
          if (!rev) {
            var lessonCount = (m.keyTakeaways || []).length;
            var cmdCount = (m.formulasOrCommands || []).length;
            return (
              '<article class="wiki-card is-voided">' +
                '<div class="wiki-card-head">' +
                  '<span class="wiki-slot-tag mono">' + esc(m.code) + ' &middot; ERA ' + meta.era + '</span>' +
                  '<span class="pill wiki-pill-void mono">' + AIPE.Icons.svg('lock', 13) + ' VOIDED</span>' +
                '</div>' +
                renderVoidBars([46, 88, 72]) +
                '<div class="wiki-unlock-hint mono">' +
                  lessonCount + ' lessons &middot; ' + cmdCount + ' formulas' + (entry ? ' &middot; 1 playbook' : '') +
                  ' &mdash; Complete Era ' + meta.era + ' on the Floor or practice ' + esc(m.code) + ' to reveal.' +
                '</div>' +
              '</article>'
            );
          }
          return (
            '<article class="wiki-card is-revealed">' +
              '<div class="wiki-card-head">' +
                '<div>' +
                  '<span class="wiki-slot-tag mono">' + esc(m.code) + ' &middot; ' + esc(m.level || '') + '</span>' +
                  '<h3>' + esc(m.title) + '</h3>' +
                '</div>' +
                '<span class="pill pill-ok wiki-pill-revealed mono">REVEALED</span>' +
              '</div>' +
              '<p class="muted">' + rich(m.goal) + '</p>' +
              '<ul class="wiki-bullet-list">' +
                (m.keyTakeaways || []).map(function (t) { return '<li>' + rich(t) + '</li>'; }).join('') +
              '</ul>' +
              (m.formulasOrCommands && m.formulasOrCommands.length
                ? '<pre class="term-block">' + esc(m.formulasOrCommands.join('\n')) + '</pre>'
                : '') +
              (entry && entry.artifactTemplate
                ? '<div class="wiki-playbook-box mono"><strong>Playbook:</strong> ' + esc(entry.artifactTemplate) + '</div>'
                : '') +
            '</article>'
          );
        }).join('')
        : '<div class="panel empty-panel"><h3>No Matching Modules</h3><p class="muted">Try another search term or switch the reveal filter.</p></div>';

      bodyHtml =
        '<section class="title-section" aria-labelledby="title-modules-heading">' +
          '<div class="title-section-head">' +
            '<h2 id="title-modules-heading">Curriculum Modules &amp; Playbooks (' + c.mods.rev + ' / ' + c.mods.total + ')</h2>' +
            '<p class="muted">Every engineering lesson, command, and Era playbook taught in RUNBOOK.</p>' +
          '</div>' +
          renderWikiToolbar('') +
          '<div class="wiki-cards-stack">' + modCardsHtml + '</div>' +
        '</section>';
    } else if (activeTab === 'labs') {
      var labKinds = [
        { id: 'all', label: 'All (' + c.labs.total + ')' },
        { id: 'incidents', label: 'Incidents (' + c.incs.total + ')' },
        { id: 'codelabs', label: 'Code Labs (' + c.cLabs.total + ')' },
        { id: 'blueprints', label: 'Blueprints (' + c.bps.total + ')' }
      ];
      var kindChips =
        '<div class="filter-group" role="group" aria-label="Lab Category Filter">' +
        labKinds.map(function (k) {
          return '<button type="button" class="chip' + (ui.wikiLabKind === k.id ? ' is-active' : '') + '" data-action="world-wiki-lab-kind" data-kind="' + k.id + '">' + esc(k.label) + '</button>';
        }).join('') +
        '</div>';

      var labCards = [];
      if (ui.wikiLabKind === 'all' || ui.wikiLabKind === 'incidents') {
        (AIPE.INCIDENTS || []).forEach(function (inc, idx) {
          var rev = model.isInc(inc.id);
          var exp = inc.phase3Cause && inc.phase3Cause.explanation ? inc.phase3Cause.explanation : '';
          var blob = rev ? [inc.drillNumber, inc.title, inc.badHopId, exp].join(' ') : '';
          if (!wikiMatchesFilter(rev, blob)) return;
          if (!rev) {
            var numLbl = (idx + 1 < 10 ? '0' : '') + (idx + 1);
            labCards.push(
              '<article class="wiki-card is-voided">' +
                '<div class="wiki-card-head">' +
                  '<span class="wiki-slot-tag mono">INCIDENT ' + numLbl + ' &middot; ' + esc(inc.severity || 'SEV-2') + '</span>' +
                  '<span class="pill wiki-pill-void mono">' + AIPE.Icons.svg('lock', 13) + ' VOIDED</span>' +
                '</div>' +
                renderVoidBars([68, 90]) +
                '<div class="wiki-unlock-hint mono">Attempt in Incident Labs or complete Era 7 War Room to reveal.</div>' +
              '</article>'
            );
          } else {
            labCards.push(
              '<article class="wiki-card is-revealed">' +
                '<div class="wiki-card-head">' +
                  '<div>' +
                    '<span class="wiki-slot-tag mono">' + esc(inc.drillNumber || 'INCIDENT') + ' &middot; ' + esc(inc.severity || '') + ' &middot; Hop: ' + esc(inc.badHopId || '') + '</span>' +
                    '<h3>' + esc(inc.title) + '</h3>' +
                  '</div>' +
                  '<span class="pill pill-ok wiki-pill-revealed mono">REVEALED</span>' +
                '</div>' +
                '<p class="muted">' + rich(exp) + '</p>' +
              '</article>'
            );
          }
        });
      }
      if (ui.wikiLabKind === 'all' || ui.wikiLabKind === 'codelabs') {
        (AIPE.CODE_LABS || []).forEach(function (lab, idx) {
          var rev = model.isCodeLab(lab.id);
          var blob = rev ? [lab.title, lab.goal, lab.hint].join(' ') : '';
          if (!wikiMatchesFilter(rev, blob)) return;
          if (!rev) {
            labCards.push(
              '<article class="wiki-card is-voided">' +
                '<div class="wiki-card-head">' +
                  '<span class="wiki-slot-tag mono">CODE LAB 0' + (idx + 1) + '</span>' +
                  '<span class="pill wiki-pill-void mono">' + AIPE.Icons.svg('lock', 13) + ' VOIDED</span>' +
                '</div>' +
                renderVoidBars([62, 86]) +
                '<div class="wiki-unlock-hint mono">Pass this Python proxy lab in Code Labs to reveal.</div>' +
              '</article>'
            );
          } else {
            labCards.push(
              '<article class="wiki-card is-revealed">' +
                '<div class="wiki-card-head">' +
                  '<div>' +
                    '<span class="wiki-slot-tag mono">CODE LAB &middot; +' + (lab.xp || 0) + ' XP</span>' +
                    '<h3>' + esc(lab.title) + '</h3>' +
                  '</div>' +
                  '<span class="pill pill-ok wiki-pill-revealed mono">REVEALED</span>' +
                '</div>' +
                '<p class="muted">' + rich(lab.goal) + '</p>' +
                (lab.hint ? '<p class="wiki-note"><strong>Takeaway:</strong> ' + rich(lab.hint) + '</p>' : '') +
              '</article>'
            );
          }
        });
      }
      if (ui.wikiLabKind === 'all' || ui.wikiLabKind === 'blueprints') {
        (AIPE.BLUEPRINTS || []).forEach(function (bp, idx) {
          var rev = model.isBlueprint(bp.id);
          var seqSec = (bp.sections || []).find(function (s) { return s.kind === 'sequence'; });
          var blob = rev ? [bp.title, bp.summary, seqSec ? seqSec.explanation : ''].join(' ') : '';
          if (!wikiMatchesFilter(rev, blob)) return;
          if (!rev) {
            labCards.push(
              '<article class="wiki-card is-voided">' +
                '<div class="wiki-card-head">' +
                  '<span class="wiki-slot-tag mono">BLUEPRINT 0' + (idx + 1) + '</span>' +
                  '<span class="pill wiki-pill-void mono">' + AIPE.Icons.svg('lock', 13) + ' VOIDED</span>' +
                '</div>' +
                renderVoidBars([70, 92]) +
                '<div class="wiki-unlock-hint mono">Complete in System Design Studio to reveal.</div>' +
              '</article>'
            );
          } else {
            labCards.push(
              '<article class="wiki-card is-revealed">' +
                '<div class="wiki-card-head">' +
                  '<div>' +
                    '<span class="wiki-slot-tag mono">BLUEPRINT &middot; ' + esc(bp.moduleRef || '') + '</span>' +
                    '<h3>' + esc(bp.title) + '</h3>' +
                  '</div>' +
                  '<span class="pill pill-ok wiki-pill-revealed mono">REVEALED</span>' +
                '</div>' +
                '<p class="muted">' + rich(bp.summary) + '</p>' +
                (seqSec && seqSec.explanation ? '<p class="wiki-note"><strong>Flow:</strong> ' + rich(seqSec.explanation) + '</p>' : '') +
              '</article>'
            );
          }
        });
      }

      bodyHtml =
        '<section class="title-section" aria-labelledby="title-labs-heading">' +
          '<div class="title-section-head">' +
            '<h2 id="title-labs-heading">Incidents, Code Labs &amp; Blueprints (' + c.labs.rev + ' / ' + c.labs.total + ')</h2>' +
            '<p class="muted">31 scripted 3 A.M. incidents, 3 async Python proxy labs, and 4 architecture blueprints.</p>' +
          '</div>' +
          renderWikiToolbar(kindChips) +
          (labCards.length
            ? '<div class="wiki-labs-grid">' + labCards.join('') + '</div>'
            : '<div class="panel empty-panel"><h3>No Matching Labs</h3><p class="muted">Try another search term or filter.</p></div>') +
        '</section>';
    } else if (activeTab === 'math') {
      var mathList = (AIPE.MATH_DRILLS || []).filter(function (d) {
        var rev = model.isMath(d);
        var blob = rev ? [d.title, d.formula, d.steps, d.moduleId].join(' ') : '';
        return wikiMatchesFilter(rev, blob);
      });

      var mathCardsHtml = mathList.length
        ? mathList.map(function (d) {
          var rev = model.isMath(d);
          var modUpper = String(d.moduleId || '').toUpperCase();
          if (!rev) {
            return (
              '<article class="wiki-card is-voided">' +
                '<div class="wiki-card-head">' +
                  '<span class="wiki-slot-tag mono">' + esc(d.id.toUpperCase()) + ' &middot; ' + esc(modUpper) + '</span>' +
                  '<span class="pill wiki-pill-void mono">' + AIPE.Icons.svg('lock', 13) + ' VOIDED</span>' +
                '</div>' +
                renderVoidBars([58, 86, 70]) +
                '<div class="wiki-unlock-hint mono">Solve in Whiteboard Math or reveal ' + esc(modUpper) + ' to unlock.</div>' +
              '</article>'
            );
          }
          return (
            '<article class="wiki-card is-revealed">' +
              '<div class="wiki-card-head">' +
                '<div>' +
                  '<span class="wiki-slot-tag mono">' + esc(d.id.toUpperCase()) + ' &middot; ' + esc(modUpper) + '</span>' +
                  '<h3>' + esc(d.title) + '</h3>' +
                '</div>' +
                '<span class="pill pill-ok wiki-pill-revealed mono">' + esc(String(d.expected)) + ' ' + esc(d.unit || '') + '</span>' +
              '</div>' +
              '<div class="code-strip mono">' + esc(d.formula) + '</div>' +
              '<p class="muted">' + rich(d.steps) + '</p>' +
            '</article>'
          );
        }).join('')
        : '<div class="panel empty-panel"><h3>No Matching Formulas</h3><p class="muted">Try another search term or switch the reveal filter.</p></div>';

      bodyHtml =
        '<section class="title-section" aria-labelledby="title-math-heading">' +
          '<div class="title-section-head">' +
            '<h2 id="title-math-heading">Whiteboard Math &amp; Capacity Formulas (' + c.math.rev + ' / ' + c.math.total + ')</h2>' +
            '<p class="muted">Every VRAM, KV-cache, Little\'s law, Young checkpoint, and SRE burn-rate formula.</p>' +
          '</div>' +
          renderWikiToolbar('') +
          '<div class="wiki-math-grid">' + mathCardsHtml + '</div>' +
        '</section>';
    } else {
      var worldQuery = String(ui.wikiSearch || '').trim().toLowerCase();
      var castHtml = teamIds.filter(function (id) {
        if (!worldQuery) return true;
        if (!model.isNpc(id)) return false;
        var npc = teamNpcs[id] || (AIPE.WorldNpcs ? AIPE.WorldNpcs.getStoryNpcMeta(id) : null) || {};
        return [npc.name, npc.role, npc.shortRole, npc.bio].join(' ').toLowerCase().indexOf(worldQuery) !== -1;
      }).map(function (id) {
        var rev = model.isNpc(id);
        var npc = teamNpcs[id] || (AIPE.WorldNpcs ? AIPE.WorldNpcs.getStoryNpcMeta(id) : null) || { name: id, role: '', shortRole: '', bio: '', accent: 'cyan' };
        var portraitSrc = npc.portrait || ('assets/portraits/' + id + '.png');
        var accent = npc.accent || 'cyan';
        var firstEra = typeof WIKI_NPC_FIRST_ERA[id] === 'number' ? WIKI_NPC_FIRST_ERA[id] : 0;
        if (!rev) {
          return (
            '<article class="title-crew-card is-voided">' +
              '<div class="title-crew-media">' +
                '<img class="title-crew-img is-silhouette" src="' + esc(portraitSrc) + '" alt="Unmet teammate silhouette" ' +
                'onerror="if(window.AIPE&&AIPE.Visuals)AIPE.Visuals.handleImgError(this,\'portrait\',\'' + esc(id) + '\')" />' +
                '<span class="title-crew-role-pill mono">' + AIPE.Icons.svg('lock', 12) + ' VOIDED</span>' +
              '</div>' +
              '<div class="title-crew-body">' +
                '<div class="title-crew-fullrole mono">CLASSIFIED LEAD</div>' +
                renderVoidBars([72, 92, 64]) +
                '<div class="wiki-unlock-hint mono">Meet on the Floor in Era ' + firstEra + ' to reveal.</div>' +
              '</div>' +
            '</article>'
          );
        }
        var badgeLabel = npc.shortRole || npc.role || 'Teammate';
        return (
          '<article class="title-crew-card" data-accent="' + esc(accent) + '">' +
            '<div class="title-crew-media">' +
              '<img class="title-crew-img" src="' + esc(portraitSrc) + '" alt="' + esc(npc.name) + ' portrait" ' +
              'onerror="if(window.AIPE&&AIPE.Visuals)AIPE.Visuals.handleImgError(this,\'portrait\',\'' + esc(id) + '\')" />' +
              '<span class="title-crew-role-pill mono">' + esc(badgeLabel) + '</span>' +
            '</div>' +
            '<div class="title-crew-body">' +
              '<h3>' + esc(npc.name) + '</h3>' +
              '<div class="title-crew-fullrole">' + esc(npc.role || '') + '</div>' +
              (npc.bio ? '<p class="title-crew-bio">' + esc(npc.bio) + '</p>' : '') +
            '</div>' +
          '</article>'
        );
      }).join('');

      var erasHtml = (AIPE.WORLD_ERAS || []).filter(function (e) {
        if (!worldQuery) return true;
        if (!model.isEra(e)) return false;
        return ['Era ' + e.num, e.name, e.subtitle].join(' ').toLowerCase().indexOf(worldQuery) !== -1;
      }).map(function (e) {
        var rev = model.isEra(e);
        var phase = getTitleEraPhase(e.num);
        var idxStr = (e.num < 10 ? '0' : '') + e.num;
        if (!rev) {
          return (
            '<article class="title-era-card is-voided ' + phase.cls + '">' +
              '<div class="title-era-top">' +
                '<span class="title-era-num mono">' + esc(idxStr) + '</span>' +
                '<span class="title-era-phase mono">' + AIPE.Icons.svg('lock', 12) + ' VOIDED</span>' +
              '</div>' +
              renderVoidBars([68, 90]) +
              '<div class="title-era-foot mono">Reach Era ' + e.num + ' on the Floor to reveal</div>' +
            '</article>'
          );
        }
        var leadMeta = e.leadNpc && (teamNpcs[e.leadNpc] || (AIPE.WorldNpcs ? AIPE.WorldNpcs.getStoryNpcMeta(e.leadNpc) : null));
        var leadName = leadMeta ? leadMeta.name : (e.leadNpc || 'Kestrel Team');
        var leadAccent = (teamNpcs[e.leadNpc] && teamNpcs[e.leadNpc].accent) || 'accent';
        return (
          '<article class="title-era-card ' + phase.cls + '">' +
            '<div class="title-era-top">' +
              '<span class="title-era-num mono">' + esc(idxStr) + '</span>' +
              '<span class="title-era-phase mono">' + esc(phase.label) + '</span>' +
            '</div>' +
            '<h3 class="title-era-name">' + esc(e.name) + '</h3>' +
            '<p class="title-era-sub">' + esc(e.subtitle) + '</p>' +
            '<div class="title-era-foot">' +
              '<span class="title-era-dot" data-accent="' + esc(leadAccent) + '" aria-hidden="true"></span>' +
              '<span>Lead: ' + esc(leadName) + '</span>' +
            '</div>' +
          '</article>'
        );
      }).join('');

      bodyHtml =
        '<section class="title-section" aria-labelledby="title-crew-heading">' +
          '<div class="title-section-head">' +
            '<h2 id="title-crew-heading">Teammates &amp; Production Eras (' + c.world.rev + ' / ' + c.world.total + ')</h2>' +
            '<p class="muted">Unmet leads and future Eras stay classified until you reach them on the Floor.</p>' +
          '</div>' +
          '<div class="title-crew-grid">' + castHtml + '</div>' +
          '<h3 class="title-subhead">Era 0 + 7 Cumulative Production Eras</h3>' +
          '<div class="title-roadmap-grid">' + erasHtml + '</div>' +
        '</section>';
    }

    return (
      '<section class="title-briefing world-arrival">' +
        '<div class="title-briefing-bar">' +
          '<button type="button" class="btn btn-secondary btn-sm" data-action="world-title-page" data-page="menu">' +
            AIPE.Icons.svg('arrowLeft', 15) +
            '<span>Back to Title</span>' +
          '</button>' +
          '<div class="title-briefing-tabs" role="tablist" aria-label="Help and Wiki Sections">' +
            '<button type="button" role="tab" aria-selected="' + (activeTab === 'guide' ? 'true' : 'false') + '" class="title-briefing-tab' + (activeTab === 'guide' ? ' is-active' : '') + '" data-action="world-title-tab" data-tab="guide">How to Play</button>' +
            '<button type="button" role="tab" aria-selected="' + (activeTab === 'modules' ? 'true' : 'false') + '" class="title-briefing-tab' + (activeTab === 'modules' ? ' is-active' : '') + '" data-action="world-title-tab" data-tab="modules">Modules (' + c.mods.rev + '/' + c.mods.total + ')</button>' +
            '<button type="button" role="tab" aria-selected="' + (activeTab === 'labs' ? 'true' : 'false') + '" class="title-briefing-tab' + (activeTab === 'labs' ? ' is-active' : '') + '" data-action="world-title-tab" data-tab="labs">Incidents &amp; Labs (' + c.labs.rev + '/' + c.labs.total + ')</button>' +
            '<button type="button" role="tab" aria-selected="' + (activeTab === 'math' ? 'true' : 'false') + '" class="title-briefing-tab' + (activeTab === 'math' ? ' is-active' : '') + '" data-action="world-title-tab" data-tab="math">Math (' + c.math.rev + '/' + c.math.total + ')</button>' +
            '<button type="button" role="tab" aria-selected="' + (activeTab === 'world' ? 'true' : 'false') + '" class="title-briefing-tab' + (activeTab === 'world' ? ' is-active' : '') + '" data-action="world-title-tab" data-tab="world">Crew &amp; Eras (' + c.world.rev + '/' + c.world.total + ')</button>' +
          '</div>' +
          '<button type="button" class="btn btn-primary btn-sm" data-action="' + ((st && st.world && st.world.started) ? 'world-resume-floor' : 'world-offer-basics') + '">' +
            AIPE.Icons.svg('play', 14) +
            '<span>' + ((st && st.world && st.world.started) ? 'Continue Career' : 'New Game') + '</span>' +
          '</button>' +
        '</div>' +
        '<div class="wiki-progress-strip">' +
          '<div class="wiki-progress-top">' +
            '<strong class="mono">RUNBOOK KNOWLEDGE BASE &middot; ' + c.knowledge.rev + ' / ' + c.knowledge.total + ' ENTRIES REVEALED (' + kPct + '%)</strong>' +
            '<span class="muted">Unrevealed entries stay voided until you earn them on the Floor or in Practice Drills.</span>' +
          '</div>' +
          '<div class="wiki-progress-track" aria-hidden="true"><div class="wiki-progress-fill" style="width:' + kPct + '%"></div></div>' +
          '<div class="wiki-global-search">' +
            '<div class="search-wrap">' +
              AIPE.Icons.svg('search', 15) +
              '<input id="wiki-search-input" class="input" type="search" placeholder="Search all revealed wiki info (modules, commands, incidents, math, crew, eras)..." value="' + esc(ui.wikiSearch || '') + '" />' +
            '</div>' +
            (String(ui.wikiSearch || '').trim()
              ? '<button type="button" class="btn btn-secondary btn-sm" data-action="world-wiki-clear-search">' + AIPE.Icons.svg('x', 14) + '<span>Clear</span></button>'
              : '') +
          '</div>' +
        '</div>' +
        bodyHtml +
      '</section>'
    );
  }

  function renderTitleSubpageBar(activePage, st) {
    var started = !!(st && st.world && st.world.started);
    return (
      '<div class="title-briefing-bar">' +
        '<button type="button" class="btn btn-secondary btn-sm" data-action="world-title-page" data-page="menu">' +
          AIPE.Icons.svg('arrowLeft', 15) +
          '<span>Back to Title</span>' +
        '</button>' +
        '<div class="title-briefing-tabs" role="tablist" aria-label="Title Subpages">' +
          '<button type="button" role="tab" aria-selected="' + (activePage === 'saves' ? 'true' : 'false') + '" class="title-briefing-tab' + (activePage === 'saves' ? ' is-active' : '') + '" data-action="world-title-page" data-page="saves">Save &amp; Checkpoints</button>' +
          '<button type="button" role="tab" aria-selected="' + (activePage === 'settings' ? 'true' : 'false') + '" class="title-briefing-tab' + (activePage === 'settings' ? ' is-active' : '') + '" data-action="world-title-page" data-page="settings">Settings</button>' +
          '<button type="button" role="tab" aria-selected="' + (activePage === 'briefing' ? 'true' : 'false') + '" class="title-briefing-tab' + (activePage === 'briefing' ? ' is-active' : '') + '" data-action="world-title-page" data-page="briefing" data-tab="guide">Help &amp; Wiki</button>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="' + (started ? 'world-resume-floor' : 'world-offer-basics') + '">' +
          AIPE.Icons.svg('play', 14) +
          '<span>' + (started ? 'Continue Career' : 'New Game') + '</span>' +
        '</button>' +
      '</div>'
    );
  }

  function renderTitleSaves(st) {
    var s = st || {};
    var world = s.world || {};
    var cps = s.checkpoints || [];
    var eras = AIPE.WORLD_ERAS || [];
    var curEraIdx = world.eraIdx || 0;
    var curEra = eras[curEraIdx] || { num: 0, name: 'Ground Zero' };
    var careerTitle = (AIPE.State && AIPE.State.getCareerTitle) ? AIPE.State.getCareerTitle(s) : 'Junior AI Platform Engineer';
    var lv = (AIPE.State && AIPE.State.getLevel) ? AIPE.State.getLevel(s.xp || 0).num : 1;
    var trust = (AIPE.State && AIPE.State.getTeamTrust) ? AIPE.State.getTeamTrust(s) : 58;
    var exportStr = (AIPE.State && AIPE.State.exportSave) ? AIPE.State.exportSave() : '';
    var sizeKb = ((exportStr || '').length / 1024).toFixed(1);

    var cpListHtml = cps.length
      ? cps.map(function (cp) {
          var badgeCls = cp.kind === 'auto' ? 'pill-muted' : 'pill-ok';
          var when = cp.createdAt ? cp.createdAt.replace('T', ' ').slice(0, 16) : '';
          var cpEra = (cp.world && typeof cp.world.eraIdx === 'number') ? cp.world.eraIdx : curEraIdx;
          return (
            '<article class="title-cp-card">' +
              '<div class="title-cp-main">' +
                '<div class="title-cp-top">' +
                  '<span class="pill ' + badgeCls + ' mono">' + esc(String(cp.kind || 'manual').toUpperCase()) + '</span>' +
                  '<span class="title-cp-era mono">ERA ' + cpEra + '</span>' +
                  '<span class="muted mono">' + esc(when) + '</span>' +
                '</div>' +
                '<h4>' + esc(cp.label || 'Checkpoint') + '</h4>' +
                '<div class="muted mono">XP ' + (cp.xp || 0) + ' &middot; Trust ' + (cp.teamTrust || 58) + '% &middot; Drills ' + (cp.drillsPassed || 0) + '</div>' +
              '</div>' +
              '<div class="title-cp-actions">' +
                '<button type="button" class="btn btn-primary btn-sm" data-action="world-cp-restore" data-cp="' + esc(cp.id) + '">' + AIPE.Icons.svg('play', 14) + '<span>Restore</span></button>' +
                '<button type="button" class="btn btn-ghost btn-sm" data-action="world-cp-delete" data-cp="' + esc(cp.id) + '" aria-label="Delete checkpoint">' + AIPE.Icons.svg('trash', 14) + '</button>' +
              '</div>' +
            '</article>'
          );
        }).join('')
      : '<div class="panel empty-panel"><h3>No Saved Checkpoints Yet</h3><p class="muted">Create a manual checkpoint above before an Era promotion, risky refactor, or incident drill.</p></div>';

    var rewindHtml = eras.map(function (e) {
      var activeCls = curEraIdx === e.num ? 'btn-primary' : 'btn-secondary';
      return (
        '<button type="button" class="btn ' + activeCls + ' btn-sm" data-action="world-cp-rewind-era" data-era="' + e.num + '">' +
          'Era ' + e.num + ': ' + esc(e.name) +
        '</button>'
      );
    }).join('');

    return (
      '<section class="title-briefing world-arrival">' +
        renderTitleSubpageBar('saves', s) +
        '<div class="title-section-head">' +
          '<h2>Save Checkfile &amp; Checkpoints</h2>' +
          '<p class="muted">Snapshot your current run, export or import a portable JSON checkfile, or branch back to any Era.</p>' +
        '</div>' +
        '<div class="title-saves-grid">' +
          '<article class="title-save-card">' +
            '<div class="title-save-card-head">' +
              '<h3>Manual Checkpoint Snapshot</h3>' +
              '<span class="stat-chip mono">' + cps.length + ' / 15 SAVED</span>' +
            '</div>' +
            '<div class="title-save-meta mono">' +
              '<span>Era ' + curEra.num + ': ' + esc(curEra.name) + '</span>' +
              '<span>' + esc(careerTitle) + '</span>' +
              '<span>Lv ' + lv + ' &middot; ' + (s.xp || 0) + ' XP</span>' +
              '<span>Trust ' + trust + '%</span>' +
            '</div>' +
            '<div class="bot-input-row">' +
              '<input id="title-cp-label-input" type="text" class="input" maxlength="60" placeholder="Optional label, e.g. Before Era 4 GPU Scale..." />' +
              '<button type="button" class="btn btn-primary btn-sm" data-action="world-cp-save">' + AIPE.Icons.svg('check', 15) + '<span>Save Checkpoint</span></button>' +
            '</div>' +
          '</article>' +
          '<article class="title-save-card">' +
            '<div class="title-save-card-head">' +
              '<h3>Portable Save Checkfile (.json)</h3>' +
              '<span class="stat-chip mono">' + esc(sizeKb) + ' KB</span>' +
            '</div>' +
            '<p class="muted">Back up your entire career, unlocked Wiki entries, terminal filesystem edits, and checkpoints to disk or restore from a file.</p>' +
            '<div class="title-save-btn-row">' +
              '<button type="button" class="btn btn-secondary btn-sm" data-action="export-save">' + AIPE.Icons.svg('download', 15) + '<span>Export Checkfile (.json)</span></button>' +
              '<button type="button" class="btn btn-secondary btn-sm" data-action="import-save">' + AIPE.Icons.svg('upload', 15) + '<span>Import Checkfile (.json)</span></button>' +
            '</div>' +
            '<div class="title-danger-row">' +
              '<span class="muted">Wipe local save, XP, and checkpoints</span>' +
              '<button type="button" class="btn btn-ghost btn-sm title-danger-btn" data-action="reset-save">' + AIPE.Icons.svg('trash', 15) + '<span>Reset All Progress</span></button>' +
            '</div>' +
          '</article>' +
        '</div>' +
        '<section class="title-section">' +
          '<div class="title-save-card">' +
            '<div class="title-save-card-head">' +
              '<h3>Timeline Rewind &amp; Jump to Any Era</h3>' +
              '<span class="muted">Keep unlocked badges and branch into any Era</span>' +
            '</div>' +
            '<div class="title-era-strip">' + rewindHtml + '</div>' +
          '</div>' +
        '</section>' +
        '<section class="title-section">' +
          '<h3>Saved Checkpoints (' + cps.length + ')</h3>' +
          '<div class="title-cp-list">' + cpListHtml + '</div>' +
        '</section>' +
      '</section>'
    );
  }

  function renderTitleSettings(st) {
    var s = st || {};
    var prefs = s.prefs || {};
    var world = s.world || {};
    var curTheme = prefs.theme === 'light' ? 'light' : 'dark';
    var soundOn = prefs.sound !== false;
    var volPct = Math.round((typeof prefs.volume === 'number' ? prefs.volume : 0.7) * 100);
    var ambientOn = !!prefs.ambient;
    var kb = (AIPE.State && AIPE.State.getKeybinds) ? AIPE.State.getKeybinds() : {};
    var fmtKey = (AIPE.State && AIPE.State.formatKeyCode) ? AIPE.State.formatKeyCode : function (c) { return c || ''; };
    var curSpeed = typeof world.simSpeed === 'number' ? world.simSpeed : 1;
    var llmCfg = (AIPE.OptionalLLM && AIPE.OptionalLLM.getConfig)
      ? AIPE.OptionalLLM.getConfig()
      : { enabled: false, provider: 'ollama', endpoint: 'http://localhost:11434/api/chat', model: 'llama3.2', apiKey: '' };
    var providers = (AIPE.OptionalLLM && AIPE.OptionalLLM.PROVIDERS) ? AIPE.OptionalLLM.PROVIDERS : [];
    var preset = (AIPE.OptionalLLM && AIPE.OptionalLLM.getProviderPreset) ? AIPE.OptionalLLM.getProviderPreset(llmCfg.provider) : { keyPlaceholder: 'Optional API Key' };

    var speedBtnsHtml = [0, 1, 2, 4].map(function (sp) {
      var lbl = sp === 0 ? 'Pause' : (sp + 'x');
      var active = curSpeed === sp ? 'btn-primary' : 'btn-secondary';
      var dis = world.hardcore ? ' disabled' : '';
      return '<button type="button" class="btn ' + active + ' btn-sm" data-action="world-set-speed" data-speed="' + sp + '"' + dis + '>' + lbl + '</button>';
    }).join('');

    var providerOptsHtml = providers.map(function (p) {
      return '<option value="' + esc(p.id) + '"' + (p.id === llmCfg.provider ? ' selected' : '') + '>' + esc(p.label) + '</option>';
    }).join('');

    return (
      '<section class="title-briefing world-arrival">' +
        renderTitleSubpageBar('settings', s) +
        '<div class="title-section-head">' +
          '<h2>Settings &amp; Environment</h2>' +
          '<p class="muted">Configure theme, audio, keyboard layout, simulation rules, and optional AI companion directly from the Title Page.</p>' +
        '</div>' +
        '<div class="title-settings-grid">' +
          '<article class="title-setting-card">' +
            '<h3>Appearance &amp; Audio</h3>' +
            '<div class="title-setting-row">' +
              '<div><strong>Color Theme</strong><div class="muted">Cozy Berlin Dusk (Dark) or Crisp Daylight (Light)</div></div>' +
              '<div class="title-seg-group">' +
                '<button type="button" class="btn btn-sm ' + (curTheme === 'dark' ? 'btn-primary' : 'btn-secondary') + '" data-action="world-set-theme" data-theme-val="dark">' + AIPE.Icons.svg('moon', 14) + '<span>Dark</span></button>' +
                '<button type="button" class="btn btn-sm ' + (curTheme === 'light' ? 'btn-primary' : 'btn-secondary') + '" data-action="world-set-theme" data-theme-val="light">' + AIPE.Icons.svg('sun', 14) + '<span>Light</span></button>' +
              '</div>' +
            '</div>' +
            '<div class="title-setting-row">' +
              '<div><strong>Sound Effects</strong><div class="muted">Terminal clicks, pager alerts, and checkpoint chimes</div></div>' +
              '<button type="button" class="btn btn-sm ' + (soundOn ? 'btn-primary' : 'btn-secondary') + '" data-action="toggle-sound">' +
                AIPE.Icons.svg(soundOn ? 'volume' : 'volumeOff', 14) +
                '<span>' + (soundOn ? 'Sound: ON' : 'Sound: MUTED') + '</span>' +
              '</button>' +
            '</div>' +
            '<div class="title-setting-row">' +
              '<div><strong>Master Volume</strong><div class="muted">Adjust synth SFX &amp; ambient mix level</div></div>' +
              '<label class="title-vol-row mono" for="title-audio-volume-slider">' +
                '<input id="title-audio-volume-slider" type="range" min="0" max="100" value="' + volPct + '" />' +
                '<span id="title-audio-vol-label">' + volPct + '%</span>' +
              '</label>' +
            '</div>' +
            '<div class="title-setting-row">' +
              '<div><strong>Adaptive Ambient Soundscape</strong><div class="muted">Server-room hum that shifts during SEV-1 incidents</div></div>' +
              '<button type="button" class="btn btn-sm ' + (ambientOn ? 'btn-primary' : 'btn-secondary') + '" data-action="toggle-ambient">' +
                '<span>Ambient: ' + (ambientOn ? 'ON' : 'OFF') + '</span>' +
              '</button>' +
            '</div>' +
          '</article>' +

          '<article class="title-setting-card">' +
            '<div class="title-save-card-head">' +
              '<h3>Controls &amp; Keybinds</h3>' +
              '<button type="button" class="btn btn-primary btn-sm" data-action="open-keybinds">' + AIPE.Icons.svg('keyboard', 14) + '<span>Customize Keybinds</span></button>' +
            '</div>' +
            '<p class="muted">Switch movement presets for QWERTY or AZERTY keyboards, or rebind individual floor actions.</p>' +
            '<div class="title-seg-group">' +
              '<button type="button" class="btn btn-secondary btn-sm" data-action="kb-preset" data-preset="wasd">WASD</button>' +
              '<button type="button" class="btn btn-secondary btn-sm" data-action="kb-preset" data-preset="zqsd">AZERTY (ZQSD)</button>' +
              '<button type="button" class="btn btn-secondary btn-sm" data-action="kb-preset" data-preset="ijkl">IJKL</button>' +
              '<button type="button" class="btn btn-ghost btn-sm" data-action="kb-reset">Reset</button>' +
            '</div>' +
            '<div class="title-kb-summary mono">' +
              '<span><kbd>' + esc(fmtKey(kb.moveUp)) + esc(fmtKey(kb.moveLeft)) + esc(fmtKey(kb.moveDown)) + esc(fmtKey(kb.moveRight)) + '</kbd> Move</span>' +
              '<span><kbd>' + esc(fmtKey(kb.interact)) + '</kbd> Interact</span>' +
              '<span><kbd>' + esc(fmtKey(kb.phone)) + '</kbd> Phone</span>' +
              '<span><kbd>' + esc(fmtKey(kb.pause)) + '</kbd> Pause</span>' +
              '<span><kbd>' + esc(fmtKey(kb.codex)) + '</kbd> Codex</span>' +
            '</div>' +
          '</article>' +

          '<article class="title-setting-card">' +
            '<h3>Simulation &amp; Difficulty</h3>' +
            '<div class="title-setting-row">' +
              '<div><strong>Floor Simulation Speed</strong><div class="muted">' + (world.hardcore ? 'Hardcore locks speed at 1x' : 'Control live traffic &amp; clock speed') + '</div></div>' +
              '<div class="title-seg-group">' + speedBtnsHtml + '</div>' +
            '</div>' +
            '<div class="title-setting-row">' +
              '<div><strong>Hardcore On-Call (No Pause)</strong><div class="muted">Disables pausing during active live floor shifts</div></div>' +
              '<button type="button" class="btn btn-sm ' + (world.hardcore ? 'btn-primary' : 'btn-secondary') + '" data-action="world-toggle-hardcore">' +
                '<span>Hardcore: ' + (world.hardcore ? 'ON' : 'OFF') + '</span>' +
              '</button>' +
            '</div>' +
            '<div class="title-setting-row">' +
              '<div><strong>All-Access Free Explore</strong><div class="muted">Unlock all stations &amp; practice tools immediately</div></div>' +
              '<button type="button" class="btn btn-sm ' + (world.freeExplore ? 'btn-primary' : 'btn-secondary') + '" data-action="world-toggle-free">' +
                '<span>Free Explore: ' + (world.freeExplore ? 'ON' : 'OFF') + '</span>' +
              '</button>' +
            '</div>' +
          '</article>' +

          '<article class="title-setting-card">' +
            '<div class="title-save-card-head">' +
              '<h3>Optional AI Companion (BYOK)</h3>' +
              '<span class="pill ' + (llmCfg.enabled ? 'pill-ok' : 'pill-muted') + ' mono">' + (llmCfg.enabled ? 'EXTERNAL AI' : 'OFFLINE BRAIN') + '</span>' +
            '</div>' +
            '<p class="muted">RUNBOOK runs 100% offline by default. Optionally connect local Ollama, Gemini, or an OpenAI-compatible API.</p>' +
            '<div class="title-llm-fields">' +
              '<label class="title-field"><span class="title-field-lbl mono">Provider</span><select id="title-llm-provider" class="input" data-action="world-llm-provider">' + providerOptsHtml + '</select></label>' +
              '<label class="title-field"><span class="title-field-lbl mono">Endpoint</span><input id="title-llm-endpoint" class="input mono" type="text" value="' + esc(llmCfg.endpoint || '') + '" placeholder="Endpoint URL" /></label>' +
              '<label class="title-field"><span class="title-field-lbl mono">Model</span><input id="title-llm-model" class="input mono" type="text" value="' + esc(llmCfg.model || '') + '" placeholder="Model ID" /></label>' +
              '<label class="title-field"><span class="title-field-lbl mono">API Key</span><input id="title-llm-key" class="input mono" type="password" value="' + esc(llmCfg.apiKey || '') + '" placeholder="' + esc(preset.keyPlaceholder || 'API Key') + '" /></label>' +
            '</div>' +
            '<div class="title-save-btn-row">' +
              '<button type="button" class="btn btn-sm ' + (llmCfg.enabled ? 'btn-primary' : 'btn-secondary') + '" data-action="world-toggle-llm">' + (llmCfg.enabled ? 'Disable External AI' : 'Enable External AI') + '</button>' +
              '<button type="button" class="btn btn-secondary btn-sm" data-action="world-save-llm">Save Config</button>' +
              '<button type="button" class="btn btn-ghost btn-sm" data-action="world-test-llm">Test Connection</button>' +
            '</div>' +
            (ui.titleLlmStatus
              ? '<div class="title-llm-status mono ' + (ui.titleLlmStatusOk ? 'is-ok' : 'is-err') + '">' + esc(ui.titleLlmStatus) + '</div>'
              : '') +
          '</article>' +
        '</div>' +
      '</section>'
    );
  }

  function readTitleLlmFormConfig() {
    var doc = typeof document !== 'undefined' ? document : null;
    var prEl = doc && doc.getElementById('title-llm-provider');
    var epEl = doc && doc.getElementById('title-llm-endpoint');
    var mdEl = doc && doc.getElementById('title-llm-model');
    var keyEl = doc && doc.getElementById('title-llm-key');
    return {
      provider: prEl ? prEl.value : 'ollama',
      endpoint: epEl ? epEl.value : '',
      model: mdEl ? mdEl.value : '',
      apiKey: keyEl ? keyEl.value : ''
    };
  }

  function renderWelcomeOverlay(container, st) {
    ui.mountedFloor = false;
    ui.lastBriefHtml = '';
    ui.lastMissionHtml = '';
    ui.lastBeatHtml = '';
    ui.lastRenderedStation = null;

    var player = (st.profile && st.profile.playerName) || 'Alex';
    if (ui.titlePage === 'briefing') {
      container.innerHTML = renderTitleBriefing(ui.titleTab, st);
    } else if (ui.titlePage === 'saves') {
      container.innerHTML = renderTitleSaves(st);
    } else if (ui.titlePage === 'settings') {
      AIPE.KeepTyping.redraw(container, function () { container.innerHTML = renderTitleSettings(st); });
      if (AIPE.OptionalLLM) AIPE.OptionalLLM.showKeyHint('title'); // a provider chosen but not saved yet is still chosen after a redraw
    } else {
      container.innerHTML = renderTitleFrontpage(player, st);
    }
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

  function triggerEraArrivalBeat(world) {
    if (!world || (world.eraIdx || 0) < 1 || world.endingId) return;
    var era = (AIPE.WORLD_ERAS || [])[world.eraIdx];
    var lines = era && era.chapterIntro && era.chapterIntro.arrivalLines;
    if (!Array.isArray(lines) || !lines.length) return;
    if (world.eraSeenArrivals && world.eraSeenArrivals[world.eraIdx]) return;
    world.eraArrivalBeat = world.eraIdx;
    world.eraArrivalLine = 0;
  }

  function hideStoryDialog(host) {
    if (!ui.lastBeatHtml && (typeof host.hasAttribute !== 'function' || host.hasAttribute('hidden'))) return;
    ui.lastBeatHtml = '';
    host.innerHTML = '';
    host.setAttribute('hidden', '');
    setBannerRoom(null);
  }

  // F41: the story dialog, Missions and the Era banner all wait for a click that is going on, because a change
  // in one of them can also move the buttons of the others.
  function renderStage0StoryBeat() {
    if (AIPE.KeepTyping.waitsForClick(renderStage0StoryBeat)) return;
    ui.shownVisit = null;
    var host = byId('world-story-beat');
    var world = getWorld();
    if (!host || !world || !world.started || world.activeStation) {
      if (host) hideStoryDialog(host);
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
      ui.shownVisit = pd;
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
        '<p class="s0-story-text">' + rich(pd.shortText || pd.text) + '</p>' +
        '</div>' +
        '<div class="s0-story-actions">' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="world-proactive-dismiss">I am On It</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-action="world-proactive-chat">Why? / Reply</button>' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="world-proactive-go">' + goLabel + '</button>' +
        '</div></div>';
      host.removeAttribute('hidden');
      if (proHtml !== ui.lastBeatHtml) {
        ui.lastBeatHtml = proHtml;
        preserveWindowScroll(function () { host.innerHTML = proHtml; });
      }
      return;
    }

    if (world.eraIdx >= 1 && world.eraArrivalBeat === world.eraIdx && !world.proactiveDialog) {
      var arrEra = (AIPE.WORLD_ERAS || [])[world.eraIdx];
      var arrLines = arrEra && arrEra.chapterIntro && arrEra.chapterIntro.arrivalLines;
      if (Array.isArray(arrLines) && arrLines.length) {
        var arrIdx = Math.max(0, Math.min(arrLines.length - 1, world.eraArrivalLine || 0));
        var arrLine = arrLines[arrIdx];
        var arrMeta = AIPE.WorldNpcs ? AIPE.WorldNpcs.getStoryNpcMeta(arrLine.npc) : { name: arrLine.npc, role: '' };
        var arrIsLast = arrIdx >= arrLines.length - 1;
        var arrText = String(arrLine.text || '').replace(/\{player\}/g, playerName);
        var arrHtml =
          '<div class="s0-story-beat">' +
          (AIPE.Visuals ? AIPE.Visuals.renderPortrait(arrLine.npc, arrLine.mood || 'calm', 'sm', false) : '') +
          '<div class="s0-story-copy">' +
          '<div class="s0-story-head">' +
          '<span class="pill pill-accent mono">ERA ' + arrEra.num + ' &middot; ' + esc(arrEra.name) + '</span>' +
          '<strong>' + esc(arrMeta.name) + '</strong>' +
          '<span class="muted">' + esc(arrMeta.role) + '</span>' +
          '<span class="muted mono">(' + (arrIdx + 1) + '/' + arrLines.length + ')</span>' +
          '</div>' +
          '<p class="s0-story-text">' + esc(arrText) + '</p>' +
          '</div>' +
          '<div class="s0-story-actions">' +
          '<button type="button" class="btn btn-ghost btn-xs" data-action="world-era-arrival-dismiss">Skip</button>' +
          (arrIsLast
            ? '<button type="button" class="btn btn-primary btn-sm" data-action="world-era-arrival-done">Meet Era ' + arrEra.num + ' &amp; Open Desk &rarr;</button>'
            : '<button type="button" class="btn btn-primary btn-sm" data-action="world-era-arrival-next">Next &rarr;</button>') +
          '</div></div>';
        host.removeAttribute('hidden');
        if (arrHtml !== ui.lastBeatHtml) {
          ui.lastBeatHtml = arrHtml;
          preserveWindowScroll(function () { host.innerHTML = arrHtml; });
        }
        return;
      }
    }

    hideStoryDialog(host);
  }

  // Fades the last visible line of a long text while there is more to scroll to.
  function markMoreText(dialog) {
    var copy = dialog.querySelector('.s0-story-copy');
    var hiddenBelow = copy.scrollHeight - copy.clientHeight - copy.scrollTop;
    copy.classList.toggle('has-more', hiddenBelow > 1);
  }

  // In a small window the open Era banner covers the top of the Floor. In a larger one it is above it.
  function openBanner() {
    if (isBriefMinimized() || !windowMatches(SMALL_WINDOW)) return null;
    return byId('world-brief-host').firstElementChild;
  }

  // A dialog at the bottom of the Floor or below it can be under a long banner, so the banner ends above
  // the dialog and scrolls.
  function setBannerRoom(dialog) {
    var host = byId('world-brief-host');
    if (!host || !host.style || !host.style.setProperty) return;
    if (dialog) {
      host.style.setProperty('--banner-room', dialog.getBoundingClientRect().top - host.getBoundingClientRect().top + 'px');
    } else {
      host.style.removeProperty('--banner-room');
    }
  }

  // A dialog below the Floor makes the Floor shorter, so its room can only be measured again on the
  // Floor. That happens when something that affects the room has changed, not on every frame.
  function dialogRoomKey() {
    var grid = byId('world-play-grid');
    var banner = openBanner();
    var bannerLength = banner ? banner.scrollHeight : 0; // the same with and without --banner-room
    return [ui.lastBeatHtml, grid.clientWidth, grid.clientHeight, isMissionRailCollapsed(), bannerLength].join('|');
  }

  // Keeps the open story dialog off the player. Runs after every Floor frame.
  function placeStoryDialog() {
    var host = byId('world-story-beat');
    var canvas = byId('floor-canvas');
    var dialog = host && !host.hidden && host.firstElementChild;
    var player = AIPE.WorldCanvas.getPlayerBounds();
    if (!dialog || !canvas || !player) return;
    var current = host.getAttribute('data-side');
    var roomKey = dialogRoomKey();
    if (current === 'below') {
      if (roomKey === ui.dialogRoomKey) {
        markMoreText(dialog);
        setBannerRoom(dialog);
        return;
      }
      setBannerRoom(null);
      current = 'bottom';
      host.setAttribute('data-side', current);
    }
    ui.dialogRoomKey = roomKey;
    var floor = canvas.getBoundingClientRect();
    var box = dialog.getBoundingClientRect();
    var scaleX = floor.width / AIPE.WorldCanvas.WIDTH;
    var scaleY = floor.height / AIPE.WorldCanvas.HEIGHT;
    var topGap = AIPE.DialogPlacement.EDGE_GAP;
    if (isMissionRailCollapsed()) {
      topGap += byId('world-mission-rail').getBoundingClientRect().bottom - floor.top;
    }
    var boxes = {
      floor: floor,
      dialog: box,
      topGap: topGap,
      player: {
        left: floor.left + player.left * scaleX,
        right: floor.left + player.right * scaleX,
        top: floor.top + player.top * scaleY,
        bottom: floor.top + player.bottom * scaleY
      }
    };
    var side = AIPE.DialogPlacement.chooseSide(current, boxes);
    var banner = openBanner();
    if (side === 'top' && banner) {
      setBannerRoom(null); // measure the banner in full
      var gapBelowBanner = banner.getBoundingClientRect().bottom - floor.top + AIPE.DialogPlacement.EDGE_GAP;
      boxes.topGap = Math.max(topGap, gapBelowBanner);
      side = AIPE.DialogPlacement.chooseSide('top', boxes);
    }
    host.style.setProperty('--dialog-top-gap', boxes.topGap + 'px');
    if (side !== current) host.setAttribute('data-side', side);
    setBannerRoom(side === 'top' ? null : dialog);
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
    if (!world || world.eraIdx !== 1 || !AIPE.WorldSim || !AIPE.WorldSim.grantMission) return;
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

  // F29: the same sizes as the small-window rules in styles.css. A short one is a phone held sideways.
  var SMALL_WINDOW = '(max-width: 960px)';
  var SHORT_WINDOW = '(max-width: 960px) and (max-height: 500px)';

  function windowMatches(query) {
    return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(query).matches;
  }

  function isBriefMinimized() {
    return ui.hudBriefMinimized === null ? windowMatches(SMALL_WINDOW) : ui.hudBriefMinimized;
  }

  function isMissionRailCollapsed() {
    return ui.missionRailCollapsed === null ? windowMatches(SHORT_WINDOW) : ui.missionRailCollapsed;
  }

  // F32: Station windows open below the top bar, which can be two rows. F36: and below the More panel while it is open.
  function watchTopBarHeight() {
    var bar = document.querySelector('.topbar');
    if (!bar || typeof ResizeObserver !== 'function') return;
    var morePanel = bar.querySelector('.hud-extra'); // no box of its own, so all zeros, unless More is open
    var observer = new ResizeObserver(function () {
      var barBox = bar.getBoundingClientRect();
      var bottom = Math.max(barBox.bottom, morePanel.getBoundingClientRect().bottom);
      document.documentElement.style.setProperty('--top-bar-height', Math.ceil(bottom - barBox.top) + 'px');
    });
    observer.observe(bar);
    observer.observe(morePanel);
  }

  // Only the Era banner and Missions depend on the window size. An open Station window or title page is
  // not drawn again, because that would lose what the player is typing.
  function fitWindowSize() {
    renderFloorHudPill();
    renderMissionRail();
    var stationHost = byId('world-station-host');
    var field = document.activeElement;
    if (stationHost && stationHost.contains(field)) {
      preserveWindowScroll(function () { field.scrollIntoView({ block: 'center' }); });
    }
  }

  function init() {
    render();
    if (typeof document !== 'undefined') watchTopBarHeight();
    if (typeof window === 'undefined' || !window.matchMedia) return;
    [SMALL_WINDOW, SHORT_WINDOW].forEach(function (query) {
      window.matchMedia(query).addEventListener('change', fitWindowSize);
    });
  }

  function getFocusIssue(world) {
    var issues = getSortedIssues((world && world.metrics) || {});
    var found = issues.find(function (it) { return it.id === ui.eraFocusIssueId; }) || issues[0] || null;
    if (found) ui.eraFocusIssueId = found.id;
    return found;
  }

  function syncMissionRailCollapsed(host) {
    if (host && host.classList && typeof host.classList.toggle === 'function') {
      host.classList.toggle('is-collapsed', isMissionRailCollapsed());
    }
    var grid = byId('world-play-grid') || (host && host.parentNode);
    if (grid && grid.classList && typeof grid.classList.toggle === 'function') {
      grid.classList.toggle('is-rail-collapsed', isMissionRailCollapsed());
    }
  }

  function renderMissionRail() {
    if (AIPE.KeepTyping.waitsForClick(renderMissionRail)) return;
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
        bodyHtml = '<div class="mission-empty muted">No missions yet. Read Maya&apos;s brief to chalk Foundation 1 onto the floor.</div>';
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
        // F25: underline beginner-dictionary words once per panel render.
        var termSeen = {};
        var lk = function (text) {
          return AIPE.BeginnerTerms ? AIPE.BeginnerTerms.linkify(esc(text), termSeen) : esc(text);
        };
        var npcMeta = AIPE.WorldNpcs ? AIPE.WorldNpcs.getStoryNpcMeta(activeM.givenBy || 'maya') : { name: 'Maya' };
        var giver = npcMeta.name.split(' ')[0];
        var hintKey = fId + ':' + nowIdx;
        var hintLvl = (AIPE.WorldTerminalView && AIPE.WorldTerminalView.getHintLevel)
          ? AIPE.WorldTerminalView.getHintLevel(fId, nowIdx)
          : (typeof ui.s0HintsOpen[hintKey] === 'number' ? ui.s0HintsOpen[hintKey] : (ui.s0HintsOpen[hintKey] ? 1 : 0));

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

        var railRec = (AIPE.BeginnerGuide && AIPE.BeginnerGuide.getStage0RecommendedCommand)
          ? AIPE.BeginnerGuide.getStage0RecommendedCommand(world, fId, nowIdx)
          : null;
        var railSubHint = (railRec && railRec.subHint)
          ? '<div class="s0-part-banner mono mt-4">' + esc(railRec.subHint) + '</div>'
          : '';
        var railHintBox = '';
        if (hintLvl === 1) {
          var nudgeCopy = (nowStep && nowStep.nudge) || (nowSpec && nowSpec.hint) || '';
          if (nudgeCopy) {
            railHintBox = '<div class="s0-hint-box mt-8"><strong>Nudge:</strong> ' + lk(nudgeCopy) + '</div>';
          }
        } else if (hintLvl >= 2) {
          var solCopy = (railRec && railRec.cmd) || (nowSpec && nowSpec.hint) || (nowStep && nowStep.cmd) || '';
          if (solCopy) {
            railHintBox =
              '<div class="s0-hint-box mt-8">' +
              '<div><strong>Solution:</strong> <code class="mono">' + esc(solCopy) + '</code></div>' +
              '<div class="pane-actions mt-4">' +
              '<button type="button" class="btn btn-primary btn-xs" data-action="world-s0-fill-step" data-pad="' + esc(fId) + '">Fill in Prompt</button>' +
              '</div></div>';
          }
        }

        var railDockerInitBtn = (fId === 's0-docker' && nowIdx === 0 && !fEntry.built)
          ? '<button type="button" class="btn btn-primary btn-xs" data-action="world-s0-tool-init" data-pad="s0-docker" data-tool-action="docker-engine">Start Docker Engine</button>'
          : '';
        var hintBtnLbl = hintLvl === 0 ? 'Need a Nudge?' : (hintLvl === 1 ? 'Show Solution' : 'Hide Hint');
        var nowBoxHtml = (nowStep && nowSpec && !fEntry.built) ? (
          '<div class="mission-now-box mt-8">' +
          '<div><span class="dialogue-speaker-tag">' + esc(giver) + ':</span>' + lk(nowStep.goal || nowStep.detail) + '</div>' +
          railSubHint +
          (nowStep.why ? '<div class="s0-mission-why muted mt-4">' + lk(nowStep.why) + '</div>' : '') +
          railHintBox +
          '<div class="pane-actions mt-8">' +
          railDockerInitBtn +
          '<button type="button" class="btn btn-ghost btn-xs" data-action="world-s0-toggle-hint" data-pad="' + esc(fId) + '" data-step="' + nowIdx + '">' + hintBtnLbl + '</button>' +
          (hintLvl === 0 ? '<button type="button" class="btn btn-secondary btn-xs" data-action="world-s0-show-cmd" data-pad="' + esc(fId) + '" data-step="' + nowIdx + '">Show Command</button>' : '') +
          (hintLvl === 1 ? '<button type="button" class="btn btn-ghost btn-xs" data-action="world-s0-nudge-reset" data-pad="' + esc(fId) + '" data-step="' + nowIdx + '">Hide</button>' : '') +
          '<button type="button" class="btn btn-secondary btn-xs" data-action="world-s0-test-now" data-pad="' + esc(fId) + '">Test Now</button>' +
          (world.activeStation !== fId
            ? '<button type="button" class="btn btn-primary btn-xs" data-action="world-mission-go" data-mid="' + esc(activeM.id) + '">Walk Here &rarr;</button>'
            : '') +
          '</div></div>'
        ) : (
          '<div class="mission-now-box mt-8"><strong style="color:var(--ok);">Foundation complete!</strong> Step back to the Floor to continue.</div>'
        );

        var primer = AIPE.PrimerEngine && AIPE.PrimerEngine.getPrimer((AIPE.ERA0_PRIMER_LINKS || {})[fId]);
        var primerLinkHtml = primer
          ? '<div class="mission-primer-link muted mt-8">New to this? <button type="button" class="btn btn-ghost btn-xs" data-action="world-open-primer" data-primer="' + esc(primer.id) + '">' +
            'Learn the basics: ' + esc(primer.title) + '</button></div>'
          : '';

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
          '<div class="muted mt-4">' + esc(giver) + ' &middot; ' + lk(activeM.summary || '') + '</div>' +
          stepsListHtml + nowBoxHtml + primerLinkHtml +
          '</div>' + otherHtml;
      }

      syncMissionRailCollapsed(host);
      var nextHtmlS0 =
        '<div class="mission-rail-head">' +
        '<div><strong class="mono">MISSIONS</strong> <span class="pill pill-muted mono">' + openCount + ' open</span></div>' +
        '<div class="mission-rail-head-actions">' +
        '<button type="button" class="btn btn-secondary btn-xs" data-action="phone-open-inbox">' +
        AIPE.Icons.svg('mail', 14) + ' Inbox' + (unreadInbox > 0 ? ' (' + unreadInbox + ')' : '') +
        '</button>' +
        '<button type="button" class="btn btn-ghost btn-xs hud-collapse-btn" data-action="world-toggle-mission-rail" aria-expanded="' + (!isMissionRailCollapsed()) + '" title="' + (isMissionRailCollapsed() ? 'Expand Missions' : 'Minimize Missions') + '">' + (isMissionRailCollapsed() ? '+' : '&minus;') + '</button>' +
        '</div></div>' +
        '<div class="mission-rail-body mt-8">' + bodyHtml + '</div>';

      if (nextHtmlS0 === ui.lastMissionHtml) return;
      var prevS0Scroll = host.scrollTop;
      ui.lastMissionHtml = nextHtmlS0;
      preserveWindowScroll(function () { host.innerHTML = nextHtmlS0; });
      host.scrollTop = prevS0Scroll;
      return;
    }

    // Era 1-7 Left Mission Panel: Priority Risk Focus + Terminal Pattern + Clickable Issue List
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
      var eraHintLvl = (AIPE.WorldTerminalView && AIPE.WorldTerminalView.getEraHintLevel)
        ? AIPE.WorldTerminalView.getEraHintLevel(focusIssue.id)
        : (typeof ui.eraHintOpen[focusIssue.id] === 'number' ? ui.eraHintOpen[focusIssue.id] : (ui.eraHintOpen[focusIssue.id] ? 1 : 0));
      var shortFile = focusIssue.file.split('/').pop();
      var ownerLbl = focusIssue.ownerNpc ? focusIssue.ownerNpc.charAt(0).toUpperCase() + focusIssue.ownerNpc.slice(1) : 'Maya';
      var unappList = (AIPE.WorldSim && AIPE.WorldSim.getUnappliedFiles) ? AIPE.WorldSim.getUnappliedFiles(world) : [];
      var deployStep = (AIPE.WorldSim && AIPE.WorldSim.getDeployNextStep)
        ? AIPE.WorldSim.getDeployNextStep(world, focusIssue.file)
        : null;
      var nextAct = (AIPE.WorldSim && AIPE.WorldSim.getNextActionForIssue)
        ? AIPE.WorldSim.getNextActionForIssue(world, focusIssue)
        : null;
      var deployBanner = (unappList.length && deployStep)
        ? '<div class="deploy-banner mt-8">' +
          '<strong>UNAPPLIED WORKING TREE (' + unappList.length + ')</strong>' +
          '<div class="muted mt-4">' + esc(deployStep.headline) + '</div>' +
          '<div class="mt-4"><code class="mono">' + esc(deployStep.cmd) + '</code></div>' +
          '<div class="pane-actions mt-4">' +
          '<button type="button" class="btn btn-primary btn-xs" data-action="world-era-fill-cmd" data-cmd="' + esc(deployStep.cmd) + '">Fill in Prompt</button>' +
          '</div></div>'
        : '';
      var eraWhyCopy = focusIssue.why || (gf && gf.plainEnglish) || '';
      var eraHintBox = '';
      if (nextAct && nextAct.isDeployPhase) {
        eraHintBox =
          '<div class="s0-deploy-ready-box mt-8">' +
          '<div><strong>Edit ready in Working Tree!</strong> ' + esc(nextAct.headline) + '</div>' +
          '<div class="mt-4"><code class="mono">' + esc(nextAct.cmd) + '</code></div>' +
          '<div class="pane-actions mt-4">' +
          '<button type="button" class="btn btn-primary btn-xs" data-action="world-era-fill-cmd" data-cmd="' + esc(nextAct.cmd) + '">Fill in Prompt</button>' +
          '</div></div>';
      } else if (eraHintLvl === 1 && eraWhyCopy) {
        eraHintBox = '<div class="s0-hint-box mt-8"><strong>Why:</strong> ' + esc(eraWhyCopy) + '</div>';
      } else if (eraHintLvl >= 2) {
        eraHintBox =
          '<div class="s0-hint-box mt-8">' +
          '<div><strong>Exact Fix:</strong> ' + rich(focusIssue.detail) + '</div>' +
          (nextAct && nextAct.cmd
            ? '<div class="mt-4"><code class="mono">' + esc(nextAct.cmd) + '</code></div>' +
              '<div class="pane-actions mt-4"><button type="button" class="btn btn-primary btn-xs" data-action="world-era-fill-cmd" data-cmd="' + esc(nextAct.cmd) + '">Fill in Prompt</button></div>'
            : '') +
          '</div>';
      }
      var eraHintBtnLbl = eraHintLvl === 0 ? 'Need a Nudge?' : (eraHintLvl === 1 ? 'Show Exact Fix' : 'Hide Hint');
      focusHtml =
        '<div class="mission-focus-card">' +
        '<div class="summary-top"><strong>' + esc(focusIssue.title) + '</strong>' +
        '<span class="pill ' + (focusIssue.severity === 'crit' ? 'pill-err' : 'pill-warn') + ' mono">' + (focusIssue.severity === 'crit' ? 'CRIT' : 'WARN') + '</span></div>' +
        '<div class="mt-4"><span class="pill pill-muted mono">' + esc(focusIssue.file) + '</span></div>' +
        '<div class="muted mt-4">' + esc(focusIssue.symptom || focusIssue.title) + '</div>' +
        deployBanner +
        '<div class="mission-now-box mt-8">' +
        '<div class="s0-discover-tip muted mono">Inspect with <code>cat ' + esc(shortFile) + '</code> at the Desk.</div>' +
        eraHintBox +
        '<div class="pane-actions mt-8">' +
        (focusIssue.file ? '<button type="button" class="btn btn-ghost btn-xs" data-action="world-era-inspect-file" data-file="' + esc(focusIssue.file) + '">Inspect File</button>' : '') +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="world-era-toggle-hint" data-issue="' + esc(focusIssue.id) + '">' + eraHintBtnLbl + '</button>' +
        (eraHintLvl === 0 ? '<button type="button" class="btn btn-secondary btn-xs" data-action="world-era-show-cmd" data-issue="' + esc(focusIssue.id) + '">Show Command</button>' : '') +
        (eraHintLvl === 1 ? '<button type="button" class="btn btn-ghost btn-xs" data-action="world-era-nudge-reset" data-issue="' + esc(focusIssue.id) + '">Hide</button>' : '') +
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

    var eraLeadId = era.leadNpc || 'maya';
    var eraLeadFirst = eraLeadId.charAt(0).toUpperCase() + eraLeadId.slice(1);
    var eraContextHtml = (era && era.chapterIntro) ? (
      '<div class="s0-analogy-card mb-8">' +
      '<div class="summary-top">' +
      '<span class="s0-analogy-title">' + esc(eraLeadFirst) + ' &middot; Era ' + era.num + '</span>' +
      '<button type="button" class="btn btn-ghost btn-xs" data-action="world-era-open-brief">Briefing</button>' +
      '</div>' +
      '<div class="muted">' + esc(era.chapterIntro.headline || era.missionPurpose || '') + '</div>' +
      '</div>'
    ) : '';

    syncMissionRailCollapsed(host);
    var nextHtml =
      '<div class="mission-rail-head">' +
      '<div><strong class="mono">MISSIONS</strong> <span class="pill pill-muted mono">' + issues.length + ' open</span></div>' +
      '<div class="mission-rail-head-actions">' +
      '<button type="button" class="btn btn-secondary btn-xs" data-action="phone-open-inbox">' +
      AIPE.Icons.svg('mail', 14) + ' Inbox' + (unreadInbox > 0 ? ' (' + unreadInbox + ')' : '') +
      '</button>' +
      '<button type="button" class="btn btn-ghost btn-xs hud-collapse-btn" data-action="world-toggle-mission-rail" aria-expanded="' + (!isMissionRailCollapsed()) + '" title="' + (isMissionRailCollapsed() ? 'Expand Missions' : 'Minimize Missions') + '">' + (isMissionRailCollapsed() ? '+' : '&minus;') + '</button>' +
      '</div></div>' +
      '<div class="mission-rail-body mt-8">' + jumpBanner + eraContextHtml + focusHtml + issueListHtml +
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
        '<span class="muted">&mdash; Check the dialogue or your Inbox anytime.</span></div></div>';
    } else if (next) {
      var askNpc = (next.leadNpc && activeNpcs.indexOf(next.leadNpc) !== -1) ? next.leadNpc : 'maya';
      var askName = askNpc.charAt(0).toUpperCase() + askNpc.slice(1);
      var s0EntHud = (world.academyBuild && world.academyBuild[next.id]) || { steps: [] };
      var s0StepIdx = 0;
      if (next.steps) {
        var foundS0 = next.steps.findIndex(function (_, si) { return !(s0EntHud.steps && s0EntHud.steps[si]); });
        s0StepIdx = foundS0 >= 0 ? foundS0 : Math.max(0, next.steps.length - 1);
      }
      var s0StepObj = next.steps && next.steps[s0StepIdx];
      var stepTitleText = s0StepObj ? (' · Step ' + (s0StepIdx + 1) + '/' + next.steps.length + ': ' + s0StepObj.title) : '';
      nextBar =
        '<div class="walkthrough-next"><div class="walkthrough-next-text">' +
        '<span class="pill pill-warn mono">FOUNDATION ' + next.num + '/' + prog.totalCount + '</span>' +
        '<strong>' + esc(next.shortName) + esc(stepTitleText) + '</strong>' +
        '<span class="muted">&mdash; ' + esc(next.problemHook || next.whatIsIt) + '</span></div>' +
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
            '<div><strong>' + esc(c.mapTitle || c.label) + '</strong> <span class="muted">' + esc(c.mapRole || c.sub) + ' (' + pc.stepsDone + '/' + pc.totalSteps + ' steps)</span></div></div>' +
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
      '<div class="floor-hud-pill' + (isBriefMinimized() ? ' is-minimized' : '') + '">' +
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
      '<button type="button" class="btn btn-ghost btn-xs hud-collapse-btn" data-action="world-toggle-hud-brief" aria-expanded="' + (!isBriefMinimized()) + '" title="' + (isBriefMinimized() ? 'Expand Objective Panel' : 'Minimize Objective Panel') + '">' + (isBriefMinimized() ? '+' : '&minus;') + '</button>' +
      '</div></div>' +
      '<div class="floor-hud-body">' +
      '<div class="walkthrough-mission"><span class="dialogue-speaker-tag">Maya:</span>' + esc(storyLine) + '</div>' +
      nextBar + checklist + '</div></div>';
    if (html !== ui.lastBriefHtml) {
      ui.lastBriefHtml = html;
      preserveWindowScroll(function () {
        host.innerHTML = html;
      });
    }
    renderMissionRail();
  }

  function renderFloorHudPill() {
    if (AIPE.KeepTyping.waitsForClick(renderFloorHudPill)) return;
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
      var ci = era && era.chapterIntro;
      var eraIntroSeen = (AIPE.WorldTerminalView && AIPE.WorldTerminalView.hasSeenEraIntro)
        ? AIPE.WorldTerminalView.hasSeenEraIntro(world, era.num)
        : true;
      if (ci && !eraIntroSeen) {
        nextBarHtml =
          '<div class="walkthrough-next">' +
          '<div class="walkthrough-next-text">' +
          '<span class="pill pill-accent mono">NEW IN ERA ' + era.num + '</span>' +
          '<strong>' + esc(ci.headline || era.name) + '</strong>' +
          '<span class="muted">&mdash; Meet the new concepts before diving in.</span>' +
          '</div>' +
          '<button type="button" class="btn btn-primary btn-xs" data-action="world-era-open-brief">Meet Era ' + era.num + ' &rarr;</button>' +
          '</div>';
      } else {
        var hudFocus = issues.find(function (it) { return it.id === ui.eraFocusIssueId; }) || nextIssue;
        var hudDeploy = (AIPE.WorldSim && AIPE.WorldSim.getDeployNextStep)
          ? AIPE.WorldSim.getDeployNextStep(world, hudFocus && hudFocus.file)
          : null;
        var hudShortFile = hudFocus && hudFocus.file ? hudFocus.file.split('/').pop() : '';
        nextBarHtml =
          '<div class="walkthrough-next">' +
          '<div class="walkthrough-next-text">' +
          (hudDeploy
            ? '<span class="pill pill-warn mono">DEPLOY PENDING</span>' +
              '<strong>' + esc(hudDeploy.headline) + '</strong>' +
              '<span class="muted">&mdash; Run <code>' + esc(hudDeploy.cmd) + '</code> at the Desk.</span>'
            : '<span class="pill pill-muted mono">NEXT TASK</span>' +
              '<strong>' + esc(hudFocus.title) + (hudShortFile ? ' (' + esc(hudShortFile) + ')' : '') + '</strong>' +
              '<span class="muted">&mdash; Inspect &amp; edit in the Engineering Desk (<code>Space</code> pauses).</span>') +
          '</div>' +
          '<div class="walkthrough-actions">' +
          (world.activeStation !== 'desk'
            ? '<button type="button" class="btn btn-primary btn-xs" data-action="world-goto-issue" data-station="desk">Open Desk &rarr;</button>'
            : '') +
          (ci ? '<button type="button" class="btn btn-ghost btn-xs" data-action="world-era-open-brief">Era ' + era.num + ' Concepts (?)</button>' : '') +
          '</div>' +
          '</div>';
      }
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
                '<button type="button" class="btn btn-secondary btn-xs" data-action="world-goto-issue" data-issue="' + esc(it.id) + '" data-file="' + esc(it.file) + '" data-station="desk">Go Fix &rarr;</button>' +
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

    var hudLeadId = era.leadNpc || 'maya';
    var hudLeadName = hudLeadId.charAt(0).toUpperCase() + hudLeadId.slice(1);
    var nextHtml =
      '<div class="floor-hud-pill' + (isBriefMinimized() ? ' is-minimized' : '') + '">' +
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
      '<button type="button" class="btn btn-ghost btn-xs hud-collapse-btn" data-action="world-toggle-hud-brief" aria-expanded="' + (!isBriefMinimized()) + '" title="' + (isBriefMinimized() ? 'Expand Objective Panel' : 'Minimize Objective Panel') + '">' + (isBriefMinimized() ? '+' : '&minus;') + '</button>' +
      '</div>' +
      '</div>' +
      '<div class="floor-hud-body">' +
      (era.missionPurpose
        ? '<div class="walkthrough-mission"><span class="dialogue-speaker-tag">' + esc(hudLeadName) + ':</span>' + esc(era.missionPurpose) + '</div>'
        : '') +
      nextBarHtml +
      checklistHtml +
      (world.lockdown
        ? '<div class="feedback-banner is-err mt-8"><strong>RED ALERT LOCKDOWN:</strong> Error budget hit 0%. Fix critical issues then recover in the War Room.</div>'
        : '') +
      '</div></div>';

    if (nextHtml !== ui.lastBriefHtml) {
      ui.lastBriefHtml = nextHtml;
      preserveWindowScroll(function () {
        host.innerHTML = nextHtml;
      });
    }
    renderMissionRail();
  }

  // Scrolls to the end, but not past the start of an element too tall to show in full.
  function scrollToShow(box, element) {
    box.scrollTop = box.scrollHeight;
    if (!element) return;
    var hiddenAbove = box.getBoundingClientRect().top - element.getBoundingClientRect().top;
    if (hiddenAbove > 0) box.scrollTop -= hiddenAbove;
  }

  function chatScrollBoxes() {
    var host = byId('world-station-host');
    var body = host && host.querySelector ? host.querySelector('.station-body') : null;
    return [byId('world-npc-thread'), body].filter(Boolean);
  }

  function scrollDialogToLatest(kind) {
    if (kind === 'npc') {
      var latest = byId('world-npc-thread') && byId('world-npc-thread').lastElementChild;
      chatScrollBoxes().forEach(function (box) { scrollToShow(box, latest); });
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
      // The message box is at the end of the chat, so this keeps it in view while it is used.
      chatScrollBoxes().forEach(function (box) { scrollToShow(box, null); });
    } else if (e.target.id === 'world-shell-input') {
      scrollDialogToLatest('shell');
      preserveWindowScroll(function () { e.target.scrollIntoView({ block: 'nearest' }); });
    }
  }

  function renderStationOnly() {
    var world = getWorld();
    if (!world || !world.started) return;
    renderFloorHudPill();
    var host = byId('world-station-host');
    if (!host || AIPE.KeepTyping.waitsForClick(renderStationOnly)) return;
    var active = world.activeStation;
    if (active === 'academy') {
      if (AIPE.WorldSim) AIPE.WorldSim.enterEra0(world, { snapshotCurrent: true });
      world.activeStation = null;
      active = null;
    }
    if (!active) {
      ui.lastRenderedStation = null;
      host.classList && host.classList.remove('is-terminal-popup');
      AIPE.KeepTyping.replace(function () { host.innerHTML = ''; });
      host.setAttribute('hidden', '');
      AIPE.PhoneView && AIPE.PhoneView.placeButton();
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
    var hasWin = typeof window !== 'undefined' && typeof window.scrollTo === 'function';
    var wx = hasWin ? (window.scrollX || 0) : 0;
    var wy = hasWin ? (window.scrollY || 0) : 0;

    host.classList && host.classList.toggle('is-terminal-popup', isTermPopup);
    host.removeAttribute('hidden');
    var windowHtml =
      '<div class="station-overlay panel' + (isTermPopup ? ' terminal-popup' : '') + '">' +
      '<div class="station-header">' +
      '<strong class="' + (isTermPopup ? 'mono' : '') + '">' + esc(title) + '</strong>' +
      '<span id="station-phone-spot"></span>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-action="world-close-station">Back to Floor (Esc)</button>' +
      '</div>' +
      tmuxBarHtml +
      '<div class="station-body ' + (isTermPopup ? 'term-station-body' : 'mt-12') + '">' + inner + '</div>' +
      '</div>';
    var draw = function () { host.innerHTML = windowHtml; };
    if (sameStation) AIPE.KeepTyping.redraw(host, draw);
    else AIPE.KeepTyping.replace(draw);
    ui.lastRenderedStation = active;
    AIPE.PhoneView && AIPE.PhoneView.placeButton();

    if (active === 'rack' && AIPE.WorldTopology) {
      var tCanvas = document.getElementById('topology-canvas');
      if (tCanvas) AIPE.WorldTopology.frame(tCanvas, world, 0.016);
    } else if (s0Pad && AIPE.WorldCanvas && AIPE.WorldCanvas.drawFoundationPreview) {
      var s0Prev = document.getElementById('s0-build-preview');
      if (s0Prev) AIPE.WorldCanvas.drawFoundationPreview(s0Prev, active, world);
    } else if (active === 'desk' && AIPE.WorldCanvas && AIPE.WorldCanvas.drawEraComponentPreview) {
      var eraPrev = document.getElementById('era-component-preview');
      if (eraPrev) {
        var eraF = (AIPE.WorldTerminalView && AIPE.WorldTerminalView.getActiveEraFile)
          ? AIPE.WorldTerminalView.getActiveEraFile(world, getFocusIssue(world))
          : null;
        AIPE.WorldCanvas.drawEraComponentPreview(eraPrev, world, eraF);
      }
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

  // Opening a teammate's chat ends their visit, unless keepVisit is set because they come about something else.
  function openStation(targetId, keepVisit) {
    var world = getWorld();
    if (!world) return;
    if (AIPE.WorldTerminalView && targetId !== 'desk') {
      AIPE.WorldTerminalView.stopActiveStream(true);
    }
    world.activeStation = targetId || null;
    if (!keepVisit && targetId && targetId.indexOf('npc:') === 0 && world.interceptNpc && world.interceptNpc.npcId === targetId.slice(4)) {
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
      if (!world || !world.started || world.activeStation || ui.pauseMenuOpen) return;
      var nav = AIPE.WorldNav || AIPE.WorldCanvas;
      if (!nav || !nav.handleClick) return;
      var logicalW = (AIPE.WorldCanvas && AIPE.WorldCanvas.WIDTH) || 960;
      var logicalH = (AIPE.WorldCanvas && AIPE.WorldCanvas.HEIGHT) || 580;
      var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: logicalW, height: logicalH };
      var lx = ((e.clientX - rect.left) / (rect.width || logicalW)) * logicalW;
      var ly = ((e.clientY - rect.top) / (rect.height || logicalH)) * logicalH;
      nav.handleClick(lx, ly, world, { onOpenTarget: openStation });
    });
  }

  function render() {
    var container = byId('view-world');
    if (!container || !AIPE.State) return;
    var st = AIPE.State.get();
    var world = st.world;
    if (!world || !world.started || ui.returnToTitle) {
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
        '<div id="world-play-grid" class="world-play-grid">' +
        '<aside id="world-mission-rail" class="mission-rail" aria-label="Mission List"></aside>' +
        '<div class="floor-canvas-wrap">' +
        '<canvas id="floor-canvas" width="960" height="580" aria-label="Interactive Kestrel AI Office Floor"></canvas>' +
        '<div id="world-station-host" hidden></div>' +
        '<div id="world-story-beat" hidden></div>' +
        '<div id="world-pause-host" hidden></div>' +
        '</div>' +
        '</div>' +
        '</div>';
      bindCanvasEvents();
      if (container.getAttribute('data-world-listeners') !== '1') {
        container.setAttribute('data-world-listeners', '1');
        container.addEventListener('click', function (e) {
          if (e.target && e.target.id === 'world-pause-host') {
            closePauseMenu();
            return;
          }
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
    renderPauseMenu();
  }

  function handleKeyDown(e) {
    var world = getWorld();
    if (!world || !world.started || ui.returnToTitle) {
      if (e.key === 'Escape') {
        if (ui.titlePage !== 'menu') {
          e.preventDefault();
          ui.titlePage = 'menu';
          AIPE.Sound && AIPE.Sound.click();
          render();
          return true;
        }
        if (world && world.started && ui.returnToTitle) {
          e.preventDefault();
          resumeFloor();
          return true;
        }
      }
      return false;
    }
    if (ui.pauseMenuOpen) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePauseMenu();
        return true;
      }
      return true;
    }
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

    // F41: a visit that came during a press is not on the screen yet, so the keys are not for it.
    if (!world.activeStation && ((world.eraIdx === 0 && world.stage0ActiveBeat) || (world.eraIdx !== 0 && ui.shownVisit))) {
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

    if (!world.activeStation && world.eraIdx >= 1 && world.eraArrivalBeat === world.eraIdx && !ui.shownVisit) {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleAction('world-era-arrival-dismiss');
        return true;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        var arrE = (AIPE.WORLD_ERAS || [])[world.eraIdx];
        var arrLs = arrE && arrE.chapterIntro && arrE.chapterIntro.arrivalLines;
        var arrOnLast = !!(arrLs && (world.eraArrivalLine || 0) >= arrLs.length - 1);
        handleAction(arrOnLast ? 'world-era-arrival-done' : 'world-era-arrival-next');
        return true;
      }
    }

    if (!world.activeStation && e.key === 'Escape') {
      e.preventDefault();
      openPauseMenu();
      return true;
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

    if (action === 'world-title-page') {
      var reqPage = el && el.getAttribute('data-page');
      ui.titlePage = (reqPage === 'briefing' || reqPage === 'saves' || reqPage === 'settings') ? reqPage : 'menu';
      var reqTab = el && el.getAttribute('data-tab');
      if (reqTab === 'guide' || reqTab === 'modules' || reqTab === 'labs' || reqTab === 'math' || reqTab === 'world') {
        ui.titleTab = reqTab;
      }
      AIPE.Sound && AIPE.Sound.click();
      render();
      return true;
    }
    if (action === 'world-resume-floor') {
      resumeFloor();
      return true;
    }
    if (action === 'world-new-game') {
      if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
        if (!window.confirm('Start a New Game from Era 0: Ground Zero? Current career progress will be reset (export a Save Checkfile first if you want to keep it).')) {
          return true;
        }
      }
      var curBeforeReset = AIPE.State.get();
      var savedName = (curBeforeReset && curBeforeReset.profile && curBeforeReset.profile.playerName) || 'Alex';
      var savedPrefs = curBeforeReset && curBeforeReset.prefs ? JSON.parse(JSON.stringify(curBeforeReset.prefs)) : null;
      // Primers sit outside the career (GLOSSARY: Primer), so a New Game keeps them and their Codex recaps.
      var savedPrimers = curBeforeReset && curBeforeReset.primers ? JSON.parse(JSON.stringify(curBeforeReset.primers)) : null;
      var savedPrimerCodex = ((curBeforeReset && curBeforeReset.profile && curBeforeReset.profile.unlockedCodex) || [])
        .filter(function (id) { return typeof id === 'string' && id.indexOf('primer-') === 0; });
      AIPE.State.resetAll();
      var freshSt = AIPE.State.get();
      if (freshSt && freshSt.profile) freshSt.profile.playerName = savedName;
      if (freshSt && savedPrefs) freshSt.prefs = savedPrefs;
      if (freshSt && savedPrimers) freshSt.primers = savedPrimers;
      if (freshSt && freshSt.profile) {
        savedPrimerCodex.forEach(function (id) {
          if (freshSt.profile.unlockedCodex.indexOf(id) === -1) freshSt.profile.unlockedCodex.push(id);
        });
      }
      AIPE.WorldTerminalView && AIPE.WorldTerminalView.resetStage0 && AIPE.WorldTerminalView.resetStage0();
      ui.pauseMenuOpen = false;
      ui.returnToTitle = false;
      ui.titlePage = 'menu';
      ui.mountedFloor = false;
      ui.s0HintsOpen = {};
      ui.s0LastTest = {};
      ui.eraFocusIssueId = null;
      ui.eraHintOpen = {};
      AIPE.WorldSim.startFloor(freshSt.world, { beginner: true, beginnerGuide: AIPE.BeginnerGuide });
      AIPE.Sound && AIPE.Sound.pass();
      if (AIPE.App && AIPE.App.syncFloorViews) {
        AIPE.App.syncFloorViews({ fullFloor: true });
      } else {
        AIPE.State.save();
        render();
        AIPE.PhoneView && AIPE.PhoneView.render();
        AIPE.App && AIPE.App.updateHud && AIPE.App.updateHud();
      }
      AIPE.toast && AIPE.toast('Started a new career in Era 0: Ground Zero.', 'info');
      return true;
    }
    if (action === 'world-quick-checkpoint') {
      var qcp = AIPE.State.saveCheckpoint('', 'manual');
      AIPE.Sound && AIPE.Sound.checkpoint && AIPE.Sound.checkpoint();
      if (AIPE.toast && qcp) AIPE.toast('Checkpoint saved: ' + qcp.label, 'success');
      render();
      return true;
    }
    if (action === 'world-cp-save') {
      var cpInp = byId('title-cp-label-input');
      var cpLabel = cpInp && cpInp.value.trim() ? cpInp.value.trim() : '';
      if (cpInp) cpInp.value = '';
      var savedCp = AIPE.State.saveCheckpoint(cpLabel, 'manual');
      AIPE.Sound && AIPE.Sound.checkpoint && AIPE.Sound.checkpoint();
      if (AIPE.toast && savedCp) AIPE.toast('Checkpoint saved: ' + savedCp.label, 'success');
      preserveWindowScroll(render);
      return true;
    }
    if (action === 'world-cp-restore') {
      var cpId = el && el.getAttribute('data-cp');
      var restoredCp = AIPE.State.restoreCheckpoint(cpId);
      if (restoredCp) {
        ui.returnToTitle = false;
        ui.titlePage = 'menu';
        AIPE.Sound && AIPE.Sound.pass();
        if (AIPE.toast) AIPE.toast('Restored checkpoint: ' + restoredCp.label, 'accent');
        render();
        if (AIPE.PhoneView) AIPE.PhoneView.render();
        if (AIPE.App && AIPE.App.updateHud) AIPE.App.updateHud();
      }
      return true;
    }
    if (action === 'world-cp-delete') {
      var delId = el && el.getAttribute('data-cp');
      AIPE.State.deleteCheckpoint(delId);
      AIPE.Sound && AIPE.Sound.click();
      preserveWindowScroll(render);
      return true;
    }
    if (action === 'world-cp-rewind-era') {
      var eraNum = parseInt(el && el.getAttribute('data-era'), 10);
      if (!isFinite(eraNum)) eraNum = 1;
      var curSt = AIPE.State.get();
      var rewWorld = curSt.world;
      if (AIPE.WorldSim && AIPE.WorldSim.rewindToTimeline) {
        AIPE.WorldSim.rewindToTimeline(rewWorld, eraNum, { profile: curSt.profile });
      }
      rewWorld.started = true;
      ui.returnToTitle = false;
      ui.titlePage = 'menu';
      var navRew = AIPE.WorldNav || AIPE.WorldCanvas;
      if (navRew && navRew.ensurePlayerUnstuck) navRew.ensurePlayerUnstuck(rewWorld);
      AIPE.Sound && AIPE.Sound.click();
      if (AIPE.toast) AIPE.toast(eraNum <= 0 ? 'Returned to Era 0: Ground Zero.' : 'Jumped to Era ' + eraNum + '.', 'info');
      if (AIPE.App && AIPE.App.syncFloorViews) {
        AIPE.App.syncFloorViews({ fullFloor: true });
      } else {
        AIPE.State.save();
        render();
        if (AIPE.PhoneView) AIPE.PhoneView.render();
      }
      return true;
    }
    if (action === 'world-set-theme') {
      var nextTh = el && el.getAttribute('data-theme-val') === 'light' ? 'light' : 'dark';
      AIPE.State.setPref('theme', nextTh);
      AIPE.Sound && AIPE.Sound.click();
      preserveWindowScroll(render);
      return true;
    }
    if (action === 'world-set-speed') {
      var reqSp = parseFloat(el && el.getAttribute('data-speed'));
      if (!isNaN(reqSp) && AIPE.WorldSim && AIPE.WorldSim.setSimSpeed) {
        AIPE.WorldSim.setSimSpeed(world, reqSp);
        AIPE.Sound && AIPE.Sound.click();
        AIPE.State.save();
        AIPE.App && AIPE.App.updateHud && AIPE.App.updateHud();
        preserveWindowScroll(render);
      }
      return true;
    }
    if (action === 'world-toggle-hardcore') {
      if (AIPE.WorldSim && AIPE.WorldSim.toggleHardcore) AIPE.WorldSim.toggleHardcore(world);
      AIPE.Sound && AIPE.Sound.click();
      AIPE.State.save();
      AIPE.App && AIPE.App.updateHud && AIPE.App.updateHud();
      preserveWindowScroll(render);
      return true;
    }
    if (action === 'world-toggle-free') {
      if (AIPE.WorldSim && AIPE.WorldSim.toggleFreeExplore) AIPE.WorldSim.toggleFreeExplore(world);
      AIPE.Sound && AIPE.Sound.click();
      AIPE.State.save();
      AIPE.App && AIPE.App.updateHud && AIPE.App.updateHud();
      preserveWindowScroll(render);
      return true;
    }
    if (action === 'world-llm-provider' && AIPE.OptionalLLM && AIPE.OptionalLLM.applyProviderPreset) {
      var epEl = byId('title-llm-endpoint');
      var mdEl = byId('title-llm-model');
      var nextProv = el ? el.value : 'ollama';
      var nextPreset = AIPE.OptionalLLM.applyProviderPreset({
        endpoint: epEl ? epEl.value : '',
        model: mdEl ? mdEl.value : ''
      }, nextProv);
      if (epEl) epEl.value = nextPreset.endpoint;
      if (mdEl) mdEl.value = nextPreset.model;
      AIPE.OptionalLLM.showKeyHint('title');
      return true;
    }
    if (action === 'world-toggle-llm' && AIPE.OptionalLLM) {
      var curLlm = AIPE.OptionalLLM.getConfig();
      AIPE.OptionalLLM.saveConfig({ enabled: !curLlm.enabled });
      ui.titleLlmStatus = !curLlm.enabled ? 'External AI enabled (' + curLlm.provider + ').' : 'Switched to Offline Brain.';
      ui.titleLlmStatusOk = true;
      AIPE.Sound && AIPE.Sound.click();
      preserveWindowScroll(render);
      return true;
    }
    if (action === 'world-save-llm' && AIPE.OptionalLLM) {
      var formLlm = readTitleLlmFormConfig();
      var savedLlm = AIPE.OptionalLLM.saveConfig(Object.assign({ enabled: true }, formLlm));
      ['title-llm-provider', 'title-llm-endpoint', 'title-llm-model', 'title-llm-key'].forEach(function (id) {
        AIPE.KeepTyping.done(byId(id));
      });
      ui.titleLlmStatus = 'Saved ' + savedLlm.provider + ' (' + savedLlm.model + ').';
      ui.titleLlmStatusOk = true;
      AIPE.toast && AIPE.toast('Saved external AI companion configuration.', 'success');
      preserveWindowScroll(render);
      return true;
    }
    if (action === 'world-test-llm' && AIPE.OptionalLLM && AIPE.OptionalLLM.testConnection) {
      var testLlm = readTitleLlmFormConfig();
      ui.titleLlmStatus = 'Testing ' + (testLlm.provider || 'ollama') + '...';
      ui.titleLlmStatusOk = true;
      preserveWindowScroll(render);
      AIPE.OptionalLLM.testConnection(testLlm, function (err, reply) {
        if (err) {
          ui.titleLlmStatus = 'Failed: ' + err.message;
          ui.titleLlmStatusOk = false;
          AIPE.toast && AIPE.toast('AI test failed: ' + err.message, 'warn');
        } else {
          ui.titleLlmStatus = 'Connected! Reply: ' + reply;
          ui.titleLlmStatusOk = true;
          AIPE.toast && AIPE.toast('AI Connected: ' + reply, 'success');
        }
        if (isOnTitle() && ui.titlePage === 'settings') preserveWindowScroll(render);
      });
      return true;
    }
    if (action === 'world-title-tab') {
      var nextTab = el && el.getAttribute('data-tab');
      ui.titleTab = (nextTab === 'modules' || nextTab === 'labs' || nextTab === 'math' || nextTab === 'world') ? nextTab : 'guide';
      AIPE.Sound && AIPE.Sound.click();
      render();
      return true;
    }
    if (action === 'world-wiki-filter') {
      var nf = el && el.getAttribute('data-filter');
      ui.wikiFilter = (nf === 'revealed' || nf === 'voided') ? nf : 'all';
      AIPE.Sound && AIPE.Sound.click();
      render();
      return true;
    }
    if (action === 'world-wiki-lab-kind') {
      var nk = el && el.getAttribute('data-kind');
      ui.wikiLabKind = (nk === 'incidents' || nk === 'codelabs' || nk === 'blueprints') ? nk : 'all';
      AIPE.Sound && AIPE.Sound.click();
      render();
      return true;
    }
    if (action === 'world-wiki-clear-search') {
      ui.wikiSearch = '';
      AIPE.Sound && AIPE.Sound.click();
      render();
      focusNoScroll(byId('wiki-search-input'));
      return true;
    }
    // F25: the beginner path shows the Primers first (that screen has "Skip to Era 0").
    if (action === 'world-offer-basics') {
      var primersLeft = (AIPE.PRIMERS || []).some(function (p) { return !AIPE.State.getPrimerProgress(p.id).done; });
      if (world.started || !primersLeft) return handleAction('world-start-beginner', el);
      AIPE.Sound && AIPE.Sound.click();
      AIPE.App.openTool('basics');
      return true;
    }
    if (action === 'world-open-primer') {
      // The app skips tool key handling while paused, so the Primer terminal needs the pause menu closed.
      closePauseMenu(true);
      AIPE.Sound && AIPE.Sound.click();
      AIPE.App.openTool('basics', { primerId: el.getAttribute('data-primer') });
      return true;
    }
    if (action === 'world-start' || action === 'world-start-beginner') {
      ui.returnToTitle = false;
      ui.titlePage = 'menu';
      var beginner = action === 'world-start-beginner';
      AIPE.WorldSim.startFloor(world, { beginner: beginner, beginnerGuide: AIPE.BeginnerGuide });
      if (!beginner) {
        grantEra1WelcomeMission(world);
        triggerEraArrivalBeat(world);
      }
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
    if (action === 'world-era-arrival-next') {
      var eArr = (AIPE.WORLD_ERAS || [])[world.eraIdx];
      var eLines = eArr && eArr.chapterIntro && eArr.chapterIntro.arrivalLines;
      if (Array.isArray(eLines) && eLines.length) {
        world.eraArrivalLine = Math.min(eLines.length - 1, (world.eraArrivalLine || 0) + 1);
      }
      AIPE.Sound && AIPE.Sound.click();
      AIPE.State.save();
      renderStage0StoryBeat();
      return true;
    }
    if (action === 'world-era-arrival-dismiss' || action === 'world-era-arrival-done') {
      if (!world.eraSeenArrivals) world.eraSeenArrivals = {};
      if ((world.eraIdx || 0) >= 1) world.eraSeenArrivals[world.eraIdx] = true;
      world.eraArrivalBeat = null;
      world.eraArrivalLine = 0;
      AIPE.Sound && AIPE.Sound.click();
      AIPE.State.save();
      renderStage0StoryBeat();
      if (action === 'world-era-arrival-done') {
        if (AIPE.WorldTerminalView && AIPE.WorldTerminalView.setEraIntroPeek) {
          AIPE.WorldTerminalView.setEraIntroPeek(world.eraIdx || 1, true);
        }
        openStation('desk');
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
      var hPad = el.getAttribute('data-pad') || '';
      var hStep = parseInt(el.getAttribute('data-step') || '0', 10) || 0;
      var hk = hPad + ':' + hStep;
      var curLvl = (AIPE.WorldTerminalView && AIPE.WorldTerminalView.getHintLevel)
        ? AIPE.WorldTerminalView.getHintLevel(hPad, hStep)
        : (typeof ui.s0HintsOpen[hk] === 'number' ? ui.s0HintsOpen[hk] : 0);
      var nextLvl = (curLvl + 1) % 3;
      ui.s0HintsOpen[hk] = nextLvl;
      if (AIPE.WorldTerminalView && AIPE.WorldTerminalView.setHintLevel) {
        AIPE.WorldTerminalView.setHintLevel(hPad, hStep, nextLvl);
      }
      renderMissionRail();
      if (world.activeStation === hPad) renderStationOnly();
      return true;
    }
    if (action === 'world-mission-select-issue') {
      ui.eraFocusIssueId = el.getAttribute('data-issue') || null;
      renderMissionRail();
      if (world.activeStation === 'desk') renderStationOnly();
      return true;
    }
    if (action === 'world-era-toggle-hint') {
      var eIss = el.getAttribute('data-issue') || '';
      if (eIss) {
        var curE = (AIPE.WorldTerminalView && AIPE.WorldTerminalView.getEraHintLevel)
          ? AIPE.WorldTerminalView.getEraHintLevel(eIss)
          : (typeof ui.eraHintOpen[eIss] === 'number' ? ui.eraHintOpen[eIss] : 0);
        var nextE = (curE + 1) % 3;
        ui.eraHintOpen[eIss] = nextE;
        if (AIPE.WorldTerminalView && AIPE.WorldTerminalView.setEraHintLevel) {
          AIPE.WorldTerminalView.setEraHintLevel(eIss, nextE);
        }
      }
      renderMissionRail();
      if (world.activeStation === 'desk') renderStationOnly();
      return true;
    }
    if (action === 'world-era-open-brief') {
      if (AIPE.WorldTerminalView && AIPE.WorldTerminalView.setEraIntroPeek) {
        AIPE.WorldTerminalView.setEraIntroPeek(world.eraIdx || 1, true);
      }
      openStation('desk');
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
      var pd = AIPE.WorldSim.dismissProactiveDialog(world, ui.shownVisit);
      AIPE.State.save();
      renderStage0StoryBeat();
      if (pd && action === 'world-proactive-chat') {
        openStation('npc:' + (pd.npcId || 'maya'), true);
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
      triggerEraArrivalBeat(world);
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
    if (action === 'world-toggle-mission-rail') {
      ui.missionRailCollapsed = !isMissionRailCollapsed();
      ui.lastMissionHtml = '';
      AIPE.Sound && AIPE.Sound.click();
      renderMissionRail();
      return true;
    }
    if (action === 'world-toggle-hud-brief') {
      ui.hudBriefMinimized = !isBriefMinimized();
      ui.lastBriefHtml = '';
      AIPE.Sound && AIPE.Sound.click();
      renderFloorHudPill();
      return true;
    }
    if (action === 'world-pause-resume') {
      closePauseMenu();
      return true;
    }
    if (action === 'world-pause-checkpoints') {
      closePauseMenu(true);
      AIPE.App && AIPE.App.openCheckpoints && AIPE.App.openCheckpoints();
      return true;
    }
    if (action === 'world-pause-keybinds') {
      closePauseMenu(true);
      AIPE.App && AIPE.App.openKeybinds && AIPE.App.openKeybinds();
      return true;
    }
    if (action === 'world-pause-dossier') {
      closePauseMenu(true);
      AIPE.App && AIPE.App.openTool && AIPE.App.openTool('codex', { tab: 'role' });
      return true;
    }
    if (action === 'world-pause-title-page') {
      var pausePage = el && el.getAttribute('data-page');
      var pauseTab = el && el.getAttribute('data-tab');
      if (pauseTab === 'guide' || pauseTab === 'modules' || pauseTab === 'labs' || pauseTab === 'math' || pauseTab === 'world') {
        ui.titleTab = pauseTab;
      }
      closePauseMenu(true);
      openTitleMenu((pausePage === 'briefing' || pausePage === 'saves' || pausePage === 'settings') ? pausePage : 'menu');
      return true;
    }
    if (action === 'world-pause-title') {
      closePauseMenu(true);
      openTitleMenu('menu');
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

  function handleWikiSearch(val) {
    ui.wikiSearch = String(val || '');
    var doc = typeof document !== 'undefined' ? document : null;
    var prevInp = doc ? doc.getElementById('wiki-search-input') : null;
    var cursor = prevInp && typeof prevInp.selectionStart === 'number' ? prevInp.selectionStart : ui.wikiSearch.length;
    preserveWindowScroll(function () {
      render();
    });
    var nextInp = doc ? doc.getElementById('wiki-search-input') : null;
    if (nextInp) {
      focusNoScroll(nextInp);
      try { nextInp.setSelectionRange(cursor, cursor); } catch (_) {}
    }
  }

  AIPE.WorldView = {
    init: init,
    render: render,
    isOnTitle: isOnTitle,
    isPauseMenuOpen: isPauseMenuOpen,
    openPauseMenu: openPauseMenu,
    closePauseMenu: closePauseMenu,
    openTitleMenu: openTitleMenu,
    resumeFloor: resumeFloor,
    setReturnToTitle: setReturnToTitle,
    resetTitleUi: resetTitleUi,
    refreshTitleSettings: refreshTitleSettings,
    renderStationOnly: renderStationOnly,
    renderFloorHudPill: renderFloorHudPill,
    renderMissionRail: renderMissionRail,
    getFocusIssue: getFocusIssue,
    triggerEraArrivalBeat: triggerEraArrivalBeat,
    renderStage0StoryBeat: renderStage0StoryBeat,
    placeStoryDialog: placeStoryDialog,
    handleNpcProactiveTalk: handleNpcProactiveTalk,
    openStation: openStation,
    walkToTarget: walkToTarget,
    runShellCommand: runShellCommand,
    handleWikiSearch: handleWikiSearch,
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
