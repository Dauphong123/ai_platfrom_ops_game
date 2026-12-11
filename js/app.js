(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var activeTool = null; // null | 'campaign' | 'pager' | 'mathlab' | 'codelab' | 'architect' | 'interview' | 'codex'
  var checkpointsOpen = false;
  var keybindsOpen = false;
  var listeningKbAction = null;
  var lastHudTheme = null;
  var lastHudSoundIcon = null;
  var kbBtnRendered = false;
  var lastHudTtft = null;
  var lastHudBudget = null;

  function flashMetricEl(el) {
    if (!el || !el.classList || typeof el.classList.add !== 'function') return;
    el.classList.add('is-metric-flash');
    if (typeof setTimeout === 'function') {
      setTimeout(function () {
        if (el.classList && typeof el.classList.remove === 'function') {
          el.classList.remove('is-metric-flash');
        }
      }, 450);
    }
  }

  var KEYBIND_META = [
    { id: 'moveUp', label: 'Walk Up (Arrow Up always works too)' },
    { id: 'moveDown', label: 'Walk Down (Arrow Down always works too)' },
    { id: 'moveLeft', label: 'Walk Left (Arrow Left always works too)' },
    { id: 'moveRight', label: 'Walk Right (Arrow Right always works too)' },
    { id: 'interact', label: 'Interact / Open Station or Talk' },
    { id: 'phone', label: 'Open / Close Engineer Phone' },
    { id: 'pause', label: 'Pause / Resume Simulation' },
    { id: 'codex', label: 'Open & Search Career Codex' }
  ];

  var TOOL_META = {
    campaign: {
      title: 'Practice Drill · Module Drills & Concept Checks',
      getMod: function () { return AIPE.CampaignView; }
    },
    pager: {
      title: 'Practice Drill · Incident Labs',
      getMod: function () { return AIPE.PagerView; }
    },
    mathlab: {
      title: 'Practice Drill · Whiteboard Calculator & Simulators',
      getMod: function () { return AIPE.MathLabView; }
    },
    codelab: {
      title: 'Practice Drill · Code Labs',
      getMod: function () { return AIPE.CodeLabView; }
    },
    architect: {
      title: 'Practice Drill · System Design Studio',
      getMod: function () { return AIPE.ArchitectView; }
    },
    interview: {
      title: 'Practice Drill · Mock Interviewer & 60s Blitz',
      getMod: function () { return AIPE.InterviewView; }
    },
    codex: {
      title: 'Career Codex, Dossier & Field Manual',
      getMod: function () { return AIPE.CodexView; }
    }
  };

  function toast(msg, kind) {
    var host = document.getElementById('toast-host');
    if (!host) return;
    var el = document.createElement('div');
    el.className = 'toast toast-' + (kind || 'info');
    el.textContent = msg;
    host.appendChild(el);
    setTimeout(function () {
      el.classList.add('is-leaving');
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 260);
    }, 3200);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme === 'light' ? 'light' : 'dark');
  }

  function isIncidentActive(st) {
    var world = st.world || {};
    if (world.started) {
      var m = world.metrics || {};
      if (world.eraIdx === 0) return false;
      if (world.beginnerSafeMode && world.eraIdx === 1 && !world.bootcampDone) return false;
      return !!(world.lockdown || (world.activeFaults && world.activeFaults.length > 0) || (m.burnRate || 0) >= 6 || (world.eraIdx || 0) >= 7);
    }
    return false;
  }

  function updateHud() {
    var st = AIPE.State.get();
    var world = st.world || {};
    var wm = world.metrics || {};
    var eraList = AIPE.WORLD_ERAS || [];
    var curEra = eraList[world.eraIdx || 0] || { num: 1, name: 'Day 1 Loft' };

    var eraEl = document.getElementById('hud-era');
    var ttftEl = document.getElementById('hud-ttft');
    var spendEl = document.getElementById('hud-spend');
    var clockEl = document.getElementById('hud-clock');
    var rankEl = document.getElementById('hud-rank');
    var xpEl = document.getElementById('hud-xp');
    var trustEl = document.getElementById('hud-trust');
    var budgetEl = document.getElementById('hud-budget');
    var burnEl = document.getElementById('hud-burn-badge');
    var themeBtn = document.getElementById('btn-theme');
    var kbBtn = document.getElementById('btn-keybinds');
    var soundBtn = document.getElementById('btn-sound');
    var muteBtn = document.getElementById('btn-audio-mute');
    var volSlider = document.getElementById('audio-volume-slider');
    var volLbl = document.getElementById('audio-vol-label');
    var ambBtn = document.getElementById('btn-ambient-toggle');

    var s0 = world.started && world.eraIdx === 0 && AIPE.BeginnerGuide ? AIPE.BeginnerGuide.getStage0Progress(world) : null;
    if (eraEl) {
      eraEl.textContent = s0
        ? 'ERA 0 / ' + ((eraList.length || 8) - 1) + ' · GROUND ZERO'
        : 'ERA ' + curEra.num + ' / ' + ((eraList.length || 8) - 1) + ' · ' + curEra.name.toUpperCase();
    }
    if (ttftEl) {
      if (s0) {
        var gwOn = world.academyBuild && world.academyBuild['s0-gateway'] && world.academyBuild['s0-gateway'].built;
        ttftEl.textContent = gwOn ? '240 ms' : '-- ms';
      } else if (typeof wm.ttftMs === 'number') {
        if (lastHudTtft !== null && wm.ttftMs < lastHudTtft) flashMetricEl(ttftEl);
        lastHudTtft = wm.ttftMs;
        ttftEl.textContent = wm.ttftMs + ' ms';
      }
    }
    if (spendEl) {
      if (s0) {
        var wkOn = world.academyBuild && world.academyBuild['s0-k8s-worker'] && world.academyBuild['s0-k8s-worker'].built;
        spendEl.textContent = wkOn ? '50 EUR cap' : '0 EUR/mo';
      } else if (typeof wm.monthlyBurnEur === 'number') {
        spendEl.textContent = wm.monthlyBurnEur + ' EUR/mo';
      }
    }
    if (clockEl) {
      clockEl.textContent = world.simSpeed === 0 ? 'PAUSED' : (world.simSpeed || 1) + 'x LIVE';
      clockEl.className = 'pill pill-btn mono ' + (world.simSpeed === 0 ? 'pill-warn' : '');
    }

    if (rankEl) {
      rankEl.textContent = AIPE.State.getCareerTitle(st);
    }
    if (xpEl) xpEl.textContent = 'Lv ' + AIPE.State.getLevel(st.xp).num + ' · ' + st.xp + ' XP';
    if (trustEl) trustEl.textContent = AIPE.State.getTeamTrust(st) + '%';
    if (budgetEl) {
      if (lastHudBudget !== null && st.errorBudget > lastHudBudget) flashMetricEl(budgetEl);
      lastHudBudget = st.errorBudget;
      budgetEl.textContent = st.errorBudget.toFixed(1) + '%';
    }

    if (burnEl) {
      var burnRate = wm.burnRate || 0;
      if (s0) {
        burnEl.textContent = 'ERA 0 · ' + s0.builtCount + '/' + s0.totalCount + ' BUILT';
        burnEl.className = 'pill pill-ok mono';
      } else if (world.started && world.beginnerSafeMode && world.eraIdx === 1 && !world.bootcampDone) {
        burnEl.textContent = 'SAFE ORIENTATION';
        burnEl.className = 'pill pill-ok mono';
      } else if (world.lockdown || st.burnAlert === 'FAST_BURN' || burnRate >= 14.4) {
        burnEl.textContent = world.lockdown ? 'LOCKDOWN 0%' : '14.4x FAST BURN';
        burnEl.className = 'pill pill-err mono';
      } else if (st.burnAlert === 'SLOW_BURN' || burnRate >= 6) {
        burnEl.textContent = '6x BURN PAGE';
        burnEl.className = 'pill pill-warn mono';
      } else {
        burnEl.textContent = 'SLO NOMINAL';
        burnEl.className = 'pill pill-ok mono';
      }
    }

    var curTheme = st.prefs.theme === 'light' ? 'light' : 'dark';
    if (themeBtn && curTheme !== lastHudTheme) {
      lastHudTheme = curTheme;
      themeBtn.innerHTML =
        AIPE.Icons.svg(curTheme === 'light' ? 'moon' : 'sun', 15) +
        ' <span>' +
        (curTheme === 'light' ? 'Dark' : 'Light') +
        '</span>';
    }
    if (kbBtn && !kbBtnRendered) {
      kbBtnRendered = true;
      kbBtn.innerHTML = AIPE.Icons.svg('keyboard', 15) + ' <span>Keys</span>';
    }

    var soundOn = st.prefs.sound !== false;
    var volPct = Math.round((typeof st.prefs.volume === 'number' ? st.prefs.volume : 0.7) * 100);
    var curSoundState = soundOn && volPct > 0 ? 'on' : 'off';
    if (soundBtn && curSoundState !== lastHudSoundIcon) {
      lastHudSoundIcon = curSoundState;
      soundBtn.innerHTML = AIPE.Icons.svg(curSoundState === 'on' ? 'volume' : 'volumeOff', 15);
      soundBtn.setAttribute('aria-label', soundOn ? 'Audio controls (Sound On)' : 'Audio controls (Muted)');
    }
    if (muteBtn) muteBtn.textContent = soundOn ? 'Mute Audio' : 'Unmute Audio';
    if (volSlider) volSlider.value = String(volPct);
    if (volLbl) volLbl.textContent = volPct + '%';
    if (ambBtn) {
      ambBtn.textContent = 'Ambient: ' + (st.prefs.ambient ? 'ON' : 'OFF');
      ambBtn.classList.toggle('is-active', !!st.prefs.ambient);
    }

    var incActive = isIncidentActive(st);
    var panicLevel = (AIPE.WorldCanvas && AIPE.WorldCanvas.computePanicLevel)
      ? AIPE.WorldCanvas.computePanicLevel(world, st)
      : (incActive ? 1 : 0);
    var panicTier = (AIPE.WorldCanvas && AIPE.WorldCanvas.getPanicTier)
      ? AIPE.WorldCanvas.getPanicTier(panicLevel)
      : (incActive ? 'panic' : 'calm');
    document.documentElement.setAttribute('data-incident', incActive ? 'true' : 'false');
    document.documentElement.setAttribute('data-panic-tier', panicTier);
    if (AIPE.Sound && AIPE.Sound.setAmbientMode) {
      AIPE.Sound.setAmbientMode(incActive ? 'incident' : 'normal');
    }
    if (AIPE.Sound && AIPE.Sound.setUrgency) {
      AIPE.Sound.setUrgency(panicLevel);
    }

    applyTheme(st.prefs.theme);
  }

  function openCheckpoints() {
    if (activeTool) closeTool();
    checkpointsOpen = true;
    var drawer = document.getElementById('checkpoint-drawer');
    if (drawer) {
      drawer.removeAttribute('hidden');
      drawer.setAttribute('data-open', 'true');
    }
    if (AIPE.CheckpointsView) AIPE.CheckpointsView.render();
  }

  function closeCheckpoints() {
    checkpointsOpen = false;
    var drawer = document.getElementById('checkpoint-drawer');
    if (drawer) {
      drawer.setAttribute('hidden', '');
      drawer.removeAttribute('data-open');
    }
  }

  function renderKeybindsModal() {
    var body = document.getElementById('keybinds-modal-body');
    if (!body || !AIPE.State) return;
    var kb = AIPE.State.getKeybinds ? AIPE.State.getKeybinds() : {};
    var fmt = AIPE.State.formatKeyCode || function (c) { return c; };

    var presetsHtml =
      '<div class="kb-presets-row">' +
      '<button type="button" class="btn btn-secondary btn-sm" data-action="kb-preset" data-preset="wasd">WASD (Default)</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-action="kb-preset" data-preset="zqsd">AZERTY (ZQSD)</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-action="kb-preset" data-preset="ijkl">IJKL</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-action="kb-reset">Reset All Defaults</button>' +
      '</div>';

    var rowsHtml = KEYBIND_META.map(function (item) {
      var isList = listeningKbAction === item.id;
      var code = kb[item.id] || '';
      var label = isList ? 'Press any key...' : fmt(code);
      return (
        '<div class="kb-row">' +
        '<div><strong>' + AIPE.esc(item.label) + '</strong></div>' +
        '<button type="button" class="btn kb-keycap-btn mono' + (isList ? ' is-listening' : '') +
        '" data-action="kb-listen" data-kb="' + AIPE.esc(item.id) + '">' +
        AIPE.esc(label) +
        '</button>' +
        '</div>'
      );
    }).join('');

    var prevScroll = body.scrollTop;
    body.innerHTML =
      '<p class="muted">Click any key button below, then press a new key to rebind it. Duplicate keys swap automatically.</p>' +
      presetsHtml +
      '<div class="kb-list mt-12">' + rowsHtml + '</div>';
    body.scrollTop = prevScroll;
  }

  function openKeybinds() {
    if (checkpointsOpen) closeCheckpoints();
    if (AIPE.PhoneView && AIPE.PhoneView.isOpen && AIPE.PhoneView.isOpen()) AIPE.PhoneView.close();
    listeningKbAction = null;
    keybindsOpen = true;
    var modal = document.getElementById('keybinds-modal');
    if (modal) {
      modal.removeAttribute('hidden');
      modal.setAttribute('data-open', 'true');
    }
    renderKeybindsModal();
  }

  function closeKeybinds() {
    keybindsOpen = false;
    listeningKbAction = null;
    var modal = document.getElementById('keybinds-modal');
    if (modal) {
      modal.setAttribute('hidden', '');
      modal.removeAttribute('data-open');
    }
  }

  function openTool(toolId, opts) {
    if (!TOOL_META[toolId]) return;
    if (checkpointsOpen) closeCheckpoints();
    opts = opts || {};
    activeTool = toolId;

    var drawer = document.getElementById('tool-drawer');
    var drawerBody = drawer && drawer.querySelector ? drawer.querySelector('.tool-drawer-body') : null;
    var titleEl = document.getElementById('tool-drawer-title');
    if (drawer) {
      drawer.removeAttribute('hidden');
      drawer.setAttribute('data-open', 'true');
    }
    if (drawerBody) drawerBody.scrollTop = 0;
    if (titleEl) {
      titleEl.textContent = TOOL_META[toolId].title;
    }

    var sections = document.querySelectorAll('#tool-drawer .game-view');
    for (var i = 0; i < sections.length; i++) {
      sections[i].classList.toggle('is-active', sections[i].id === 'view-' + toolId);
    }

    var toolBtns = document.querySelectorAll('[data-tool-btn]');
    for (var j = 0; j < toolBtns.length; j++) {
      toolBtns[j].classList.toggle('is-active', toolBtns[j].getAttribute('data-tool-btn') === toolId);
    }

    var mod = TOOL_META[toolId].getMod();
    if (toolId === 'campaign' && mod && mod.openModule && (opts.modId || opts.checkpoint)) {
      mod.openModule(opts.modId, opts.checkpoint);
    } else if (toolId === 'pager' && mod && mod.openIncident && (opts.incId || opts.blind)) {
      if (opts.blind && !opts.incId && mod.launchRandomBlind) mod.launchRandomBlind();
      else mod.openIncident(opts.incId, opts.blind);
    } else if (toolId === 'mathlab' && mod && mod.openSim && (opts.simId || opts.tab || opts.filter)) {
      mod.openSim(opts);
    } else if (toolId === 'codelab' && mod && mod.openLab && opts.labId) {
      mod.openLab(opts.labId);
    } else if (toolId === 'architect' && mod && mod.openBlueprint && opts.bpId) {
      mod.openBlueprint(opts.bpId);
    } else if (toolId === 'interview' && mod && mod.openTab && opts.tab) {
      mod.openTab(opts.tab);
    } else if (toolId === 'codex' && mod && mod.openTab && opts.tab) {
      mod.openTab(opts.tab);
    } else if (mod && mod.render) {
      mod.render();
    }

    updateHud();
  }

  function closeTool() {
    activeTool = null;
    var drawer = document.getElementById('tool-drawer');
    if (drawer) {
      drawer.setAttribute('hidden', '');
      drawer.removeAttribute('data-open');
    }
    var toolBtns = document.querySelectorAll('[data-tool-btn]');
    for (var j = 0; j < toolBtns.length; j++) {
      toolBtns[j].classList.remove('is-active');
    }
    if (AIPE.WorldView) AIPE.WorldView.renderStationOnly();
    if (AIPE.PhoneView) AIPE.PhoneView.render();
    updateHud();
  }

  function switchView(viewId, opts) {
    openTool(viewId, opts);
  }

  function exportSaveFile() {
    var json = AIPE.State.exportSave();
    var blob = new Blob([json], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'ai-platform-ops-save.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast('Save file exported.', 'success');
  }

  function init() {
    AIPE.State.load();
    if (AIPE.Sound && AIPE.Sound.syncWithPrefs) AIPE.Sound.syncWithPrefs();
    updateHud();

    root.addEventListener('aipe:statechange', updateHud);

    document.addEventListener('click', function (e) {
      var insideSave = e.target.closest ? e.target.closest('details.save-menu') : null;
      if (!insideSave && document.querySelectorAll) {
        var openMenus = document.querySelectorAll('details.save-menu[open]');
        for (var m = 0; m < openMenus.length; m++) {
          openMenus[m].removeAttribute('open');
        }
      }

      var toolBtn = e.target.closest('[data-tool-btn]');
      if (toolBtn) {
        AIPE.Sound && AIPE.Sound.click();
        var tid = toolBtn.getAttribute('data-tool-btn');
        if (activeTool === tid) closeTool();
        else openTool(tid);
        return;
      }

      var actEl = e.target.closest('[data-action]');
      if (!actEl) return;
      var saveMenu = actEl.closest ? actEl.closest('details.save-menu') : null;
      if (saveMenu && !saveMenu.classList.contains('audio-menu')) saveMenu.removeAttribute('open');
      var action = actEl.getAttribute('data-action');

      if (action === 'close-tool-drawer') {
        closeTool();
        return;
      }
      if (action === 'open-checkpoints') {
        if (AIPE.PhoneView && AIPE.PhoneView.isOpen && AIPE.PhoneView.isOpen()) AIPE.PhoneView.close();
        AIPE.Sound && AIPE.Sound.click();
        openCheckpoints();
        return;
      }
      if (action === 'close-checkpoints') {
        closeCheckpoints();
        return;
      }
      if (action === 'open-keybinds') {
        AIPE.Sound && AIPE.Sound.click();
        openKeybinds();
        return;
      }
      if (action === 'close-keybinds') {
        AIPE.Sound && AIPE.Sound.click();
        closeKeybinds();
        return;
      }
      if (action === 'kb-listen') {
        listeningKbAction = actEl.getAttribute('data-kb');
        AIPE.Sound && AIPE.Sound.click();
        renderKeybindsModal();
        return;
      }
      if (action === 'kb-preset') {
        var pre = actEl.getAttribute('data-preset');
        listeningKbAction = null;
        AIPE.State.applyKeybindPreset && AIPE.State.applyKeybindPreset(pre);
        AIPE.WorldCanvas && AIPE.WorldCanvas.clearKeys && AIPE.WorldCanvas.clearKeys();
        AIPE.Sound && AIPE.Sound.pass();
        renderKeybindsModal();
        if (AIPE.WorldView) AIPE.WorldView.renderFloorHudPill();
        if (AIPE.PhoneView) AIPE.PhoneView.render();
        toast('Applied ' + String(pre || '').toUpperCase() + ' movement preset.', 'success');
        return;
      }
      if (action === 'kb-reset') {
        listeningKbAction = null;
        AIPE.State.resetKeybinds && AIPE.State.resetKeybinds();
        AIPE.WorldCanvas && AIPE.WorldCanvas.clearKeys && AIPE.WorldCanvas.clearKeys();
        AIPE.Sound && AIPE.Sound.click();
        renderKeybindsModal();
        if (AIPE.WorldView) AIPE.WorldView.renderFloorHudPill();
        if (AIPE.PhoneView) AIPE.PhoneView.render();
        toast('Restored default keybinds.', 'info');
        return;
      }
      if (action === 'open-career-dossier') {
        if (AIPE.PhoneView && AIPE.PhoneView.isOpen && AIPE.PhoneView.isOpen()) AIPE.PhoneView.close();
        AIPE.Sound && AIPE.Sound.click();
        openTool('codex', { tab: 'role' });
        return;
      }
      if (action === 'toggle-theme') {
        var nextTheme = AIPE.State.get().prefs.theme === 'light' ? 'dark' : 'light';
        AIPE.State.setPref('theme', nextTheme);
        AIPE.Sound && AIPE.Sound.click();
        return;
      }
      if (action === 'toggle-sound') {
        var nextSound = !AIPE.State.get().prefs.sound;
        AIPE.State.setPref('sound', nextSound);
        if (AIPE.Sound && AIPE.Sound.syncWithPrefs) AIPE.Sound.syncWithPrefs();
        return;
      }
      if (action === 'toggle-ambient') {
        var curAmb = !!(AIPE.State.get().prefs && AIPE.State.get().prefs.ambient);
        if (AIPE.Sound && AIPE.Sound.setAmbientEnabled) {
          AIPE.Sound.setAmbientEnabled(!curAmb);
        } else {
          AIPE.State.setPref('ambient', !curAmb);
        }
        updateHud();
        return;
      }
      if (action === 'export-save') {
        exportSaveFile();
        return;
      }
      if (action === 'import-save') {
        var fi = document.getElementById('save-import-file');
        if (fi) fi.click();
        return;
      }
      if (action === 'reset-save') {
        if (window.confirm('Reset all XP, checkpoints, world progress, and weak spots?')) {
          AIPE.State.resetAll();
          closeTool();
          closeCheckpoints();
          if (AIPE.WorldView) AIPE.WorldView.render();
          if (AIPE.PhoneView) AIPE.PhoneView.render();
          toast('All career progress and live workspace reset.', 'info');
        }
        return;
      }

      if (checkpointsOpen && AIPE.CheckpointsView) {
        var cpBody = document.getElementById('checkpoint-drawer-body');
        var cpScroll = cpBody ? cpBody.scrollTop : 0;
        var cpWx = window.scrollX || 0;
        var cpWy = window.scrollY || 0;
        var cpHandled = AIPE.CheckpointsView.handleAction(action, actEl);
        if (cpHandled) {
          if (checkpointsOpen && cpBody) cpBody.scrollTop = cpScroll;
          if ((window.scrollX || 0) !== cpWx || (window.scrollY || 0) !== cpWy) {
            window.scrollTo(cpWx, cpWy);
          }
          return;
        }
      }

      if (activeTool && TOOL_META[activeTool]) {
        var mod = TOOL_META[activeTool].getMod();
        if (mod && mod.handleAction) {
          var drawerBody = document.querySelector ? document.querySelector('#tool-drawer .tool-drawer-body') : null;
          var prevDrawerScroll = drawerBody ? drawerBody.scrollTop : 0;
          var prevTool = activeTool;
          var toolWx = window.scrollX || 0;
          var toolWy = window.scrollY || 0;
          mod.handleAction(action, actEl);
          if (activeTool === prevTool && drawerBody) {
            var isNavAction = actEl.hasAttribute('data-tab') || /^(?:.*-)?(tab|back|open-|select-|list|home|close|next-scene|start-)/i.test(action);
            if (!isNavAction) drawerBody.scrollTop = prevDrawerScroll;
          }
          if ((window.scrollX || 0) !== toolWx || (window.scrollY || 0) !== toolWy) {
            window.scrollTo(toolWx, toolWy);
          }
          return;
        }
      }

      if (action.indexOf('phone-') === 0 && AIPE.PhoneView && AIPE.PhoneView.handleAction(action, actEl)) {
        return;
      }

      if (action.indexOf('world-') === 0 && AIPE.WorldView && AIPE.WorldView.handleAction(action, actEl)) {
        return;
      }
    });

    document.addEventListener('input', function (e) {
      if (e.target.id === 'player-name-input') {
        AIPE.State.setPlayerName(e.target.value);
        return;
      }
      if (e.target.id === 'audio-volume-slider' && AIPE.Sound && AIPE.Sound.setVolume) {
        AIPE.Sound.setVolume(parseInt(e.target.value, 10) / 100);
        return;
      }
      if (e.target.hasAttribute('data-sim-input') && AIPE.MathLabView) {
        AIPE.MathLabView.handleInput(e.target);
        return;
      }
      if (activeTool && TOOL_META[activeTool]) {
        var modIn = TOOL_META[activeTool].getMod();
        if (modIn && modIn.handleInput) {
          modIn.handleInput(e.target);
        }
      }
    });

    document.addEventListener('change', function (e) {
      if (e.target.id === 'save-import-file' && e.target.files && e.target.files[0]) {
        var reader = new FileReader();
        reader.onload = function (ev) {
          try {
            AIPE.State.importSave(ev.target.result);
            closeTool();
            closeCheckpoints();
            if (AIPE.WorldView) AIPE.WorldView.render();
            if (AIPE.PhoneView) AIPE.PhoneView.render();
            toast('Save file imported.', 'success');
          } catch (err) {
            toast('Invalid JSON save file.', 'err');
          }
        };
        reader.readAsText(e.target.files[0]);
        e.target.value = '';
        return;
      }

      if (e.target.hasAttribute('data-sim-input') && AIPE.MathLabView) {
        AIPE.MathLabView.handleInput(e.target);
        return;
      }

      var actEl = e.target.closest('[data-action]');
      if (actEl) {
        var cAct = actEl.getAttribute('data-action');
        if (cAct && cAct.indexOf('world-') === 0 && AIPE.WorldView && AIPE.WorldView.handleAction(cAct, actEl)) {
          return;
        }
        if (activeTool && TOOL_META[activeTool]) {
          var mod = TOOL_META[activeTool].getMod();
          if (mod && mod.handleAction) {
            mod.handleAction(cAct, actEl);
            return;
          }
        }
      }
    });

    document.addEventListener('keydown', function (e) {
      if (keybindsOpen && listeningKbAction) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') {
          listeningKbAction = null;
          renderKeybindsModal();
          return;
        }
        var modKeys = ['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'];
        var code = e.code || e.key;
        if (modKeys.indexOf(code) !== -1) return;
        AIPE.State.setKeybind && AIPE.State.setKeybind(listeningKbAction, code);
        listeningKbAction = null;
        AIPE.WorldCanvas && AIPE.WorldCanvas.clearKeys && AIPE.WorldCanvas.clearKeys();
        AIPE.Sound && AIPE.Sound.pass();
        renderKeybindsModal();
        if (AIPE.WorldView) AIPE.WorldView.renderFloorHudPill();
        if (AIPE.PhoneView) AIPE.PhoneView.render();
        toast('Bound to ' + (AIPE.State.formatKeyCode ? AIPE.State.formatKeyCode(code) : code), 'success');
        return;
      }

      if (e.key === 'Escape') {
        if (keybindsOpen) {
          e.preventDefault();
          closeKeybinds();
          return;
        }
        if (checkpointsOpen) {
          e.preventDefault();
          closeCheckpoints();
          return;
        }
        if (activeTool) {
          e.preventDefault();
          closeTool();
          return;
        }
        if (AIPE.PhoneView && AIPE.PhoneView.isOpen && AIPE.PhoneView.isOpen()) {
          e.preventDefault();
          AIPE.PhoneView.close();
          return;
        }
      }

      if (keybindsOpen) return;

      if (!activeTool && AIPE.WorldView && AIPE.WorldView.handleKeyDown && AIPE.WorldView.handleKeyDown(e)) {
        return;
      }

      var tag = document.activeElement && document.activeElement.tagName;
      var inText = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      var kb = AIPE.State.getKeybinds ? AIPE.State.getKeybinds() : { codex: 'Slash', phone: 'KeyP' };

      if (!inText && (e.code === kb.codex || (kb.codex === 'Slash' && e.key === '/'))) {
        e.preventDefault();
        openTool('codex');
        AIPE.CodexView && AIPE.CodexView.focusSearch();
        return;
      }

      if (!inText && e.code === kb.phone && AIPE.PhoneView && AIPE.PhoneView.isOpen && AIPE.PhoneView.isOpen()) {
        e.preventDefault();
        AIPE.PhoneView.close();
        return;
      }

      if (activeTool && TOOL_META[activeTool]) {
        var mod = TOOL_META[activeTool].getMod();
        if (mod && mod.handleKey && mod.handleKey(e)) return;
      }
    });

    document.addEventListener('keyup', function (e) {
      if (AIPE.WorldView && AIPE.WorldView.handleKeyUp) {
        AIPE.WorldView.handleKeyUp(e);
      }
    });

    if (AIPE.WorldView) AIPE.WorldView.init();
    if (AIPE.PhoneView) AIPE.PhoneView.render();
    updateHud();

    if (typeof requestAnimationFrame === 'function') {
      var lastTs = 0;
      var uiAccum = 0;
      var saveAccum = 0;
      var loop = function (ts) {
        var dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0.016;
        lastTs = ts;
        var curSt = AIPE.State.get();
        var w = curSt && curSt.world;
        if (w && w.started && !activeTool && !checkpointsOpen && !keybindsOpen) {
          var tickRes = AIPE.WorldSim && AIPE.WorldSim.tick(w, dt, {
            stateApi: AIPE.State,
            onAlert: function (sev, item) {
              AIPE.Sound && (sev === 'crit' ? AIPE.Sound.pager() : AIPE.Sound.slackPing());
              AIPE.PhoneView && AIPE.PhoneView.render();
              if (item && item.title) toast(item.title, sev === 'crit' ? 'err' : 'warn');
            },
            onIntercept: function (inc) {
              AIPE.Sound && AIPE.Sound.alarm();
              AIPE.PhoneView && AIPE.PhoneView.render();
              toast(inc.npcId.toUpperCase() + ' is confronting you: ' + inc.reason, 'err');
            },
            onLockdown: function () {
              AIPE.Sound && AIPE.Sound.alarm();
              AIPE.PhoneView && AIPE.PhoneView.render();
              AIPE.WorldView && AIPE.WorldView.renderStationOnly();
            },
            onResolveFault: function (f) {
              AIPE.Sound && AIPE.Sound.pass();
              AIPE.PhoneView && AIPE.PhoneView.render();
              toast('Resolved: ' + f.title, 'success');
            }
          });
          var floorEl = document.getElementById('floor-canvas');
          if (floorEl && AIPE.WorldCanvas) {
            AIPE.WorldCanvas.frame(floorEl, w, dt, {
              onOpenTarget: function (targetId) {
                AIPE.WorldView && AIPE.WorldView.openStation(targetId);
              },
              onNpcProactiveTalk: function (inc) {
                AIPE.WorldView && AIPE.WorldView.handleNpcProactiveTalk && AIPE.WorldView.handleNpcProactiveTalk(inc);
              },
              onStage0NpcArrived: function () {
                AIPE.WorldView && AIPE.WorldView.renderStage0StoryBeat && AIPE.WorldView.renderStage0StoryBeat();
              }
            });
          }
          if (w.activeStation && w.activeStation.indexOf('s0-') === 0) {
            var prevEl = document.getElementById('s0-build-preview');
            if (prevEl && AIPE.WorldCanvas && AIPE.WorldCanvas.drawFoundationPreview) {
              AIPE.WorldCanvas.drawFoundationPreview(prevEl, w.activeStation, w);
            }
          }
          if (w.activeStation === 'rack') {
            var topoEl = document.getElementById('topology-canvas');
            if (topoEl && AIPE.WorldTopology) {
              AIPE.WorldTopology.frame(topoEl, w, dt);
            }
          }
          uiAccum += dt;
          if (uiAccum >= 0.25 || (tickRes && tickRes.changed)) {
            uiAccum = 0;
            updateHud();
            AIPE.WorldView && AIPE.WorldView.renderFloorHudPill();
          }
          saveAccum += dt;
          if (saveAccum >= 2.0) {
            saveAccum = 0;
            AIPE.State.save();
          }
        }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }
  }

  function syncFloorViews(opts) {
    opts = opts || {};
    if (opts.save !== false && AIPE.State) AIPE.State.save();
    updateHud();
    if (AIPE.WorldView) {
      if (opts.fullFloor) AIPE.WorldView.render();
      else {
        if (opts.station !== false && AIPE.WorldView.renderStationOnly) AIPE.WorldView.renderStationOnly();
        if (opts.mission && AIPE.WorldView.renderMissionRail) AIPE.WorldView.renderMissionRail();
        if (opts.hudPill && AIPE.WorldView.renderFloorHudPill) AIPE.WorldView.renderFloorHudPill();
        if (opts.beat && AIPE.WorldView.renderStage0StoryBeat) AIPE.WorldView.renderStage0StoryBeat();
      }
    }
    if (opts.phone !== false && AIPE.PhoneView) AIPE.PhoneView.render();
  }

  AIPE.toast = toast;
  AIPE.App = {
    init: init,
    openTool: openTool,
    closeTool: closeTool,
    openCheckpoints: openCheckpoints,
    closeCheckpoints: closeCheckpoints,
    switchView: switchView,
    updateHud: updateHud,
    syncFloorViews: syncFloorViews,
    getActiveTool: function () { return activeTool; }
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
