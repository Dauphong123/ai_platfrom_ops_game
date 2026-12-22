(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  if (!AIPE.esc) {
    AIPE.esc = function (val) {
      if (val === null || val === undefined) return '';
      return String(val)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    };
  }

  var STORAGE_KEY = 'aipe_game_v1';

  // Level: a progress counter driven by XP. It never affects Rank (ADR-0010).
  var LEVEL_MIN_XP = [0, 350, 900, 1650, 2700, 3900, 5400, 7200];
  var LEVELS = LEVEL_MIN_XP.map(function (minXp, i) {
    return { num: i + 1, minXp: minXp, title: 'Level ' + (i + 1) };
  });

  // Rank: the career ladder, stored per Timeline Branch as world.rank (index into this list).
  var RANK_TITLES = [
    'Junior AI Platform Engineer',
    'Mid-Level AI Platform Engineer',
    'Senior AI Platform Engineer',
    'Staff AI Platform Engineer'
  ];

  var DEFAULT_NPC_TRUST = {
    maya: 60,
    devon: 60,
    elena: 60,
    priya: 55,
    lukas: 55
  };

  var DEFAULT_NPC_MOOD = {
    maya: 'calm',
    devon: 'calm',
    elena: 'calm',
    priya: 'calm',
    lukas: 'calm'
  };

  var DEFAULT_KEYBINDS = {
    moveUp: 'KeyW',
    moveDown: 'KeyS',
    moveLeft: 'KeyA',
    moveRight: 'KeyD',
    interact: 'KeyE',
    phone: 'KeyP',
    pause: 'Space',
    codex: 'Slash'
  };

  var KEYBIND_PRESETS = {
    wasd: { moveUp: 'KeyW', moveDown: 'KeyS', moveLeft: 'KeyA', moveRight: 'KeyD' },
    zqsd: { moveUp: 'KeyZ', moveDown: 'KeyS', moveLeft: 'KeyQ', moveRight: 'KeyD' },
    ijkl: { moveUp: 'KeyI', moveDown: 'KeyK', moveLeft: 'KeyJ', moveRight: 'KeyL' }
  };

  var memoryFallback = null;

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  var ERA_CODEX_UNLOCKS = {
    era0: {
      entries: ['entry-ch0-bootstrap'],
      badges: ['reproducible-builder']
    },
    'era-1': {
      entries: ['entry-ch1-linux'],
      badges: ['linux-foundation']
    },
    'era-2': {
      entries: ['entry-ch2-k8s'],
      badges: ['gitops-architect']
    },
    'era-3': {
      entries: ['entry-ch3-math', 'entry-ch4-gpus', 'entry-ch5-serving'],
      badges: ['capacity-mathematician', 'gpu-orchestrator', 'serving-architect']
    },
    'era-4': {
      entries: ['entry-ch6-training'],
      badges: ['training-orchestrator']
    },
    'era-5': {
      entries: ['entry-ch7-llmops'],
      badges: ['llmops-guardian']
    },
    'era-6': {
      entries: ['entry-ch8-governance'],
      badges: ['platform-governor']
    },
    'era-7': {
      entries: ['entry-ch9-debugging', 'entry-ch10-capstone'],
      badges: ['incident-commander', 'staff-capstone']
    }
  };

  function createDefaultProfile() {
    return {
      playerName: 'Alex',
      npcTrust: clone(DEFAULT_NPC_TRUST),
      npcMood: clone(DEFAULT_NPC_MOOD),
      unlockedBadges: [],
      unlockedCodex: ['role-overview']
    };
  }

  function createDefaultWorldState() {
    var wSim = AIPE.WorldSim;
    if (!wSim && typeof require === 'function') {
      try { wSim = require('./world-sim.js'); } catch (e) {}
    }
    return wSim && typeof wSim.createDefaultWorld === 'function'
      ? wSim.createDefaultWorld()
      : { started: false, eraIdx: 1, simSpeed: 1, files: {}, carryOver: { techDebt: 0, auditRisk: 0, eraOutcomes: {} } };
  }

  function mergeWorldDefaults(rawWorld) {
    var wSim = AIPE.WorldSim;
    if (!wSim && typeof require === 'function') {
      try { wSim = require('./world-sim.js'); } catch (e) {}
    }
    if (wSim && typeof wSim.hydrateWorld === 'function') {
      return wSim.hydrateWorld(rawWorld);
    }
    return createDefaultWorldState();
  }

  function defaultState() {
    return {
      version: 2,
      xp: 0,
      streak: 0,
      bestStreak: 0,
      errorBudget: 100,
      burnAlert: 'NOMINAL', // NOMINAL | SLOW_BURN | FAST_BURN
      recentBurns: [],
      moduleStats: {},
      incidentScores: {},
      codeLabs: {},
      primers: {},
      mathSolved: {},
      blueprintScores: {},
      interviewScores: {},
      weakSpots: {},
      lightningHighScore: 0,
      profile: createDefaultProfile(),
      world: createDefaultWorldState(),
      checkpoints: [],
      prefs: {
        theme: 'dark',
        sound: true,
        volume: 0.7,
        ambient: false,
        studyNotesVisible: true,
        keybinds: clone(DEFAULT_KEYBINDS)
      }
    };
  }

  function getStorage() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage;
      }
    } catch (e) {
      return null;
    }
    return null;
  }

  function clampTrust(val) {
    var n = typeof val === 'number' && isFinite(val) ? Math.round(val) : 55;
    return Math.max(0, Math.min(100, n));
  }

  function mergeProfileDefaults(rawProfile, rawStory, rawSim) {
    var def = createDefaultProfile();
    var prof = rawProfile && typeof rawProfile === 'object' ? rawProfile : {};
    var legStory = rawStory && typeof rawStory === 'object' ? rawStory : {};
    var legSim = rawSim && typeof rawSim === 'object' ? rawSim : {};

    var nameCandidate = typeof prof.playerName === 'string' && prof.playerName.trim()
      ? prof.playerName
      : (typeof legSim.playerName === 'string' && legSim.playerName.trim() ? legSim.playerName : 'Alex');
    def.playerName = nameCandidate.trim().slice(0, 24) || 'Alex';

    var trustSrc = prof.npcTrust && typeof prof.npcTrust === 'object' ? prof.npcTrust : legStory.npcTrust;
    if (trustSrc && typeof trustSrc === 'object') {
      Object.keys(DEFAULT_NPC_TRUST).forEach(function (id) {
        if (typeof trustSrc[id] === 'number') {
          def.npcTrust[id] = clampTrust(trustSrc[id]);
        }
      });
    }

    var moodSrc = prof.npcMood && typeof prof.npcMood === 'object' ? prof.npcMood : legStory.npcMood;
    if (moodSrc && typeof moodSrc === 'object') {
      Object.keys(DEFAULT_NPC_MOOD).forEach(function (id) {
        if (['calm', 'pleased', 'skeptical', 'urgent'].indexOf(moodSrc[id]) !== -1) {
          def.npcMood[id] = moodSrc[id];
        }
      });
    }

    var badgesSrc = Array.isArray(prof.unlockedBadges) ? prof.unlockedBadges : legStory.unlockedBadges;
    def.unlockedBadges = Array.isArray(badgesSrc)
      ? badgesSrc.filter(function (x, i, a) { return typeof x === 'string' && a.indexOf(x) === i; })
      : [];

    var codexSrc = Array.isArray(prof.unlockedCodex) ? prof.unlockedCodex : legStory.unlockedCodex;
    def.unlockedCodex = Array.isArray(codexSrc)
      ? codexSrc.filter(function (x, i, a) { return typeof x === 'string' && a.indexOf(x) === i; })
      : ['role-overview'];
    if (def.unlockedCodex.indexOf('role-overview') === -1) {
      def.unlockedCodex.unshift('role-overview');
    }

    return def;
  }

  function mergeDefaults(raw) {
    var base = defaultState();
    if (!raw || typeof raw !== 'object') return base;
    base.xp = typeof raw.xp === 'number' && raw.xp >= 0 ? raw.xp : 0;
    base.streak = typeof raw.streak === 'number' && raw.streak >= 0 ? raw.streak : 0;
    base.bestStreak = typeof raw.bestStreak === 'number' && raw.bestStreak >= 0 ? raw.bestStreak : 0;
    base.errorBudget =
      typeof raw.errorBudget === 'number'
        ? Math.max(0, Math.min(100, Math.round(raw.errorBudget * 10) / 10))
        : 100;
    base.burnAlert = raw.burnAlert || 'NOMINAL';
    base.recentBurns = Array.isArray(raw.recentBurns) ? raw.recentBurns.slice(-6) : [];
    base.moduleStats = raw.moduleStats && typeof raw.moduleStats === 'object' ? raw.moduleStats : {};
    base.incidentScores = raw.incidentScores && typeof raw.incidentScores === 'object' ? raw.incidentScores : {};
    base.codeLabs = sanitizeCodeLabs(raw.codeLabs);
    base.primers = sanitizePrimers(raw.primers);
    base.mathSolved = raw.mathSolved && typeof raw.mathSolved === 'object' ? raw.mathSolved : {};
    base.blueprintScores = raw.blueprintScores && typeof raw.blueprintScores === 'object' ? raw.blueprintScores : {};
    base.interviewScores = raw.interviewScores && typeof raw.interviewScores === 'object' ? raw.interviewScores : {};
    base.weakSpots = raw.weakSpots && typeof raw.weakSpots === 'object' ? raw.weakSpots : {};
    base.lightningHighScore = typeof raw.lightningHighScore === 'number' ? raw.lightningHighScore : 0;

    base.profile = mergeProfileDefaults(raw.profile, raw.story, raw.sim);
    base.world = mergeWorldDefaults(raw.world);
    syncEraCodexUnlocks(base, true);

    if (Array.isArray(raw.checkpoints)) {
      base.checkpoints = raw.checkpoints
        .filter(function (cp) { return cp && typeof cp === 'object' && cp.id && cp.snapshot; })
        .slice(0, 24)
        .map(function (cp) {
          var copy = clone(cp);
          if (copy.snapshot && copy.snapshot.world && typeof copy.snapshot.world === 'object') {
            var cpVer = parseInt(copy.snapshot.world.schemaVersion, 10) || 1;
            if (cpVer < 4) {
              copy.snapshot.world = mergeWorldDefaults(copy.snapshot.world);
              copy.eraIdx = copy.snapshot.world.eraIdx;
            }
          }
          return copy;
        });
    }

    if (raw.prefs && typeof raw.prefs === 'object') {
      base.prefs.theme = raw.prefs.theme === 'light' ? 'light' : 'dark';
      base.prefs.sound = raw.prefs.sound !== false;
      base.prefs.volume = typeof raw.prefs.volume === 'number' && isFinite(raw.prefs.volume)
        ? Math.max(0, Math.min(1, raw.prefs.volume))
        : 0.7;
      base.prefs.ambient = !!raw.prefs.ambient;
      base.prefs.studyNotesVisible = raw.prefs.studyNotesVisible !== false;
      if (raw.prefs.keybinds && typeof raw.prefs.keybinds === 'object') {
        Object.keys(DEFAULT_KEYBINDS).forEach(function (k) {
          var v = raw.prefs.keybinds[k];
          if (typeof v === 'string' && v.trim()) base.prefs.keybinds[k] = v.trim();
        });
      }
    }
    return base;
  }

  var currentState = null;

  function load() {
    var st = getStorage();
    if (st) {
      try {
        var raw = st.getItem(STORAGE_KEY);
        if (raw) {
          currentState = mergeDefaults(JSON.parse(raw));
          return currentState;
        }
      } catch (e) {
        // ignore corrupt storage
      }
    }
    if (memoryFallback) {
      currentState = mergeDefaults(memoryFallback);
      return currentState;
    }
    currentState = defaultState();
    return currentState;
  }

  function save(opts) {
    if (!currentState) currentState = defaultState();
    var st = getStorage();
    if (st) {
      try {
        st.setItem(STORAGE_KEY, JSON.stringify(currentState));
      } catch (e) {
        memoryFallback = clone(currentState);
      }
    } else {
      memoryFallback = clone(currentState);
    }
    if (!(opts && opts.silent) && typeof root.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      root.dispatchEvent(new CustomEvent('aipe:statechange', { detail: currentState }));
    }
  }

  function get() {
    if (!currentState) return load();
    return currentState;
  }

  function getLevel(xpVal) {
    var x = typeof xpVal === 'number' ? xpVal : get().xp;
    var active = LEVELS[0];
    for (var i = 0; i < LEVELS.length; i++) {
      if (x >= LEVELS[i].minXp) active = LEVELS[i];
    }
    var next = LEVELS[active.num] || null;
    return {
      num: active.num,
      title: active.title,
      minXp: active.minXp,
      nextMinXp: next ? next.minXp : active.minXp
    };
  }

  function getTeamTrust(stateArg) {
    var s = stateArg || get();
    var trustMap = (s.profile && s.profile.npcTrust) || DEFAULT_NPC_TRUST;
    var keys = Object.keys(DEFAULT_NPC_TRUST);
    var total = 0;
    keys.forEach(function (k) {
      total += typeof trustMap[k] === 'number' ? trustMap[k] : DEFAULT_NPC_TRUST[k];
    });
    return Math.round(total / keys.length);
  }

  function syncEraCodexUnlocks(stateArg, skipSave) {
    var s = stateArg || get();
    if (!s.profile) s.profile = createDefaultProfile();
    if (!Array.isArray(s.profile.unlockedBadges)) s.profile.unlockedBadges = [];
    if (!Array.isArray(s.profile.unlockedCodex)) s.profile.unlockedCodex = ['role-overview'];
    if (s.profile.unlockedCodex.indexOf('role-overview') === -1) {
      s.profile.unlockedCodex.unshift('role-overview');
    }

    var w = s.world || {};
    var eraOutcomes = (w.carryOver && w.carryOver.eraOutcomes) || {};
    var changed = false;

    function unlockPair(bucket) {
      if (!bucket) return;
      (bucket.entries || []).forEach(function (id) {
        if (s.profile.unlockedCodex.indexOf(id) === -1) {
          s.profile.unlockedCodex.push(id);
          changed = true;
        }
      });
      (bucket.badges || []).forEach(function (id) {
        if (s.profile.unlockedBadges.indexOf(id) === -1) {
          s.profile.unlockedBadges.push(id);
          changed = true;
        }
      });
    }

    if (w.bootcampDone || (w.eraIdx || 0) >= 2 || eraOutcomes['era-1']) {
      unlockPair(ERA_CODEX_UNLOCKS.era0);
    }
    ['era-1', 'era-2', 'era-3', 'era-4', 'era-5', 'era-6', 'era-7'].forEach(function (eraId) {
      if (eraOutcomes[eraId]) unlockPair(ERA_CODEX_UNLOCKS[eraId]);
    });

    if (getTeamTrust(s) >= 80 && s.profile.unlockedBadges.indexOf('trusted-leader') === -1) {
      s.profile.unlockedBadges.push('trusted-leader');
      changed = true;
    }
    if (eraOutcomes['era-7'] === 'clean' && s.profile.unlockedBadges.indexOf('zero-downtime') === -1) {
      s.profile.unlockedBadges.push('zero-downtime');
      changed = true;
    }

    if (changed && !skipSave) save();
    return { unlockedBadges: s.profile.unlockedBadges, unlockedCodex: s.profile.unlockedCodex };
  }

  function adjustTrust(npcId, delta, moodOverride) {
    var s = get();
    if (!s.profile) s.profile = createDefaultProfile();
    if (!s.profile.npcTrust) s.profile.npcTrust = clone(DEFAULT_NPC_TRUST);
    if (!s.profile.npcMood) s.profile.npcMood = clone(DEFAULT_NPC_MOOD);
    var cur = typeof s.profile.npcTrust[npcId] === 'number' ? s.profile.npcTrust[npcId] : 55;
    var nextTrust = clampTrust(cur + (delta || 0));
    s.profile.npcTrust[npcId] = nextTrust;
    if (moodOverride && ['calm', 'pleased', 'skeptical', 'urgent'].indexOf(moodOverride) !== -1) {
      s.profile.npcMood[npcId] = moodOverride;
    } else {
      s.profile.npcMood[npcId] = nextTrust >= 75 ? 'pleased' : nextTrust <= 40 ? 'skeptical' : 'calm';
    }
    syncEraCodexUnlocks(s, true);
    save();
    return nextTrust;
  }

  // Rank title of a world. Worlds without a stored rank (old branch heads) use the legacy rule.
  function getCareerTitle(stateArg) {
    var s = stateArg || get();
    var w = s.world || {};
    var idx = typeof w.rank === 'number'
      ? w.rank
      : AIPE.WorldSim && typeof AIPE.WorldSim.legacyRank === 'function' ? AIPE.WorldSim.legacyRank(w) : 0;
    return RANK_TITLES[Math.max(0, Math.min(RANK_TITLES.length - 1, idx))];
  }

  function addXp(amount) {
    var s = get();
    var before = getLevel(s.xp).num;
    s.xp = Math.max(0, Math.round(s.xp + amount));
    var level = getLevel(s.xp);
    save();
    return { xp: s.xp, leveledUp: level.num > before, level: level };
  }

  function bumpStreak(isCorrect) {
    var s = get();
    if (isCorrect) {
      s.streak += 1;
      if (s.streak > s.bestStreak) s.bestStreak = s.streak;
    } else {
      s.streak = 0;
    }
    save();
    return s.streak;
  }

  function burnErrorBudget(points) {
    var s = get();
    var now = Date.now();
    s.errorBudget = Math.max(0, Math.round((s.errorBudget - points) * 10) / 10);
    s.recentBurns.push({ ts: now, pts: points });
    if (s.recentBurns.length > 6) s.recentBurns = s.recentBurns.slice(-6);
    var twoMinAgo = now - 120000;
    var burstCount = s.recentBurns.filter(function (b) {
      return b.ts >= twoMinAgo;
    }).length;
    if (burstCount >= 3 || s.errorBudget < 45) {
      s.burnAlert = 'FAST_BURN';
    } else if (s.errorBudget < 80) {
      s.burnAlert = 'SLOW_BURN';
    }
    save();
    return { errorBudget: s.errorBudget, burnAlert: s.burnAlert };
  }

  function recoverErrorBudget(points) {
    var s = get();
    s.errorBudget = Math.min(100, Math.round((s.errorBudget + points) * 10) / 10);
    if (s.errorBudget >= 85) {
      s.burnAlert = 'NOMINAL';
      s.recentBurns = [];
    } else if (s.errorBudget >= 55 && s.burnAlert === 'FAST_BURN') {
      s.burnAlert = 'SLOW_BURN';
    }
    save();
    return { errorBudget: s.errorBudget, burnAlert: s.burnAlert };
  }

  function getWorldSim() {
    var wSim = AIPE.WorldSim;
    if (!wSim && typeof require === 'function') {
      try { wSim = require('./world-sim.js'); } catch (e) {}
    }
    return wSim;
  }

  // A Checkpoint snapshot never carries the Timeline Tree, so snapshots do not nest each other.
  function worldWithoutTree(world) {
    var copy = clone(world);
    delete copy.timeline;
    return copy;
  }

  function saveCheckpoint(label, kind) {
    var s = get();
    if (!s.profile) s.profile = createDefaultProfile();
    if (!s.world) s.world = createDefaultWorldState();
    if (!Array.isArray(s.checkpoints)) s.checkpoints = [];
    var eras = AIPE.WORLD_ERAS || [];
    var eraObj = eras[s.world.eraIdx || 0];
    var eraTitle = (s.world.eraIdx === 0)
      ? 'Era 0: Ground Zero'
      : ('Era ' + (eraObj ? eraObj.num : (s.world.eraIdx || 0)) + (eraObj && eraObj.name ? ' · ' + eraObj.name : ''));
    var cpLabel = String(label || '').trim().slice(0, 64) || (eraTitle + ' Snapshot');
    var cp = {
      id: 'cp-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      label: cpLabel,
      kind: kind === 'manual' ? 'manual' : 'auto',
      eraIdx: s.world.eraIdx || 0,
      branchId: (s.world.timeline && s.world.timeline.activeId) || 'main',
      eraTitle: eraTitle,
      step: (s.world.eraIdx === 0) ? 'era-0' : 'live-floor',
      timestamp: new Date().toISOString(),
      xp: s.xp,
      careerTitle: getCareerTitle(s),
      teamTrust: getTeamTrust(s),
      snapshot: {
        xp: s.xp,
        errorBudget: s.errorBudget,
        burnAlert: s.burnAlert,
        world: worldWithoutTree(s.world),
        profile: {
          npcTrust: clone(s.profile.npcTrust),
          npcMood: clone(s.profile.npcMood)
        }
      }
    };
    s.checkpoints.unshift(cp);
    if (s.checkpoints.length > 24) s.checkpoints = s.checkpoints.slice(0, 24);
    save();
    return cp;
  }

  function restoreCheckpoint(checkpointId) {
    var s = get();
    if (!Array.isArray(s.checkpoints)) return null;
    var found = null;
    for (var i = 0; i < s.checkpoints.length; i++) {
      if (s.checkpoints[i].id === checkpointId) {
        found = s.checkpoints[i];
        break;
      }
    }
    if (!found || !found.snapshot) return null;

    var snap = found.snapshot;
    if (!s.profile) s.profile = createDefaultProfile();
    var preservedName = s.profile.playerName || 'Alex';
    var preservedBadges = clone(s.profile.unlockedBadges || []);
    var preservedCodex = clone(s.profile.unlockedCodex || ['role-overview']);

    s.xp = typeof snap.xp === 'number' ? snap.xp : s.xp;
    s.errorBudget = typeof snap.errorBudget === 'number' ? snap.errorBudget : 100;
    s.burnAlert = snap.burnAlert || 'NOMINAL';
    if (snap.world) {
      // Restoring forks a new Timeline Branch off the Checkpoint's branch; the tree is kept.
      var wSim = getWorldSim();
      var tree = null;
      if (wSim && wSim.forkBranch && s.world) {
        var eraIdxCp = typeof found.eraIdx === 'number' ? found.eraIdx : (snap.world.eraIdx || 0);
        wSim.forkBranch(s.world, { forkEraIdx: eraIdxCp, parentId: found.branchId, profile: s.profile });
        tree = s.world.timeline;
      }
      s.world = mergeWorldDefaults(worldWithoutTree(snap.world));
      if (tree) s.world.timeline = tree;
      s.world.activeStation = null;
    }

    var profSnap = snap.profile || snap.story || {};
    s.profile = mergeProfileDefaults({
      playerName: preservedName,
      npcTrust: profSnap.npcTrust || s.profile.npcTrust,
      npcMood: profSnap.npcMood || s.profile.npcMood,
      unlockedBadges: preservedBadges,
      unlockedCodex: preservedCodex
    });
    syncEraCodexUnlocks(s, true);

    save();
    return found;
  }

  function deleteCheckpoint(checkpointId) {
    var s = get();
    if (!Array.isArray(s.checkpoints)) return false;
    var before = s.checkpoints.length;
    s.checkpoints = s.checkpoints.filter(function (cp) { return cp.id !== checkpointId; });
    if (s.checkpoints.length !== before) {
      save();
      return true;
    }
    return false;
  }

  function recordModuleAnswer(moduleId, isCorrect, isCheckpointRun) {
    var s = get();
    if (!s.moduleStats[moduleId]) {
      s.moduleStats[moduleId] = {
        answered: 0,
        correct: 0,
        bestCheckpointPct: 0,
        checkpointPassed: false
      };
    }
    var ms = s.moduleStats[moduleId];
    ms.answered += 1;
    if (isCorrect) {
      ms.correct += 1;
      recoverErrorBudget(2);
    } else {
      burnErrorBudget(isCheckpointRun ? 5 : 3);
    }
    bumpStreak(isCorrect);
    var xpGain = isCorrect ? 20 + Math.min(20, s.streak * 2) : 5;
    var levelRes = addXp(xpGain);
    return { xpGain: xpGain, levelRes: levelRes, stats: ms };
  }

  function recordModuleCheckpoint(moduleId, pct) {
    var s = get();
    if (!s.moduleStats[moduleId]) {
      s.moduleStats[moduleId] = {
        answered: 0,
        correct: 0,
        bestCheckpointPct: 0,
        checkpointPassed: false
      };
    }
    var ms = s.moduleStats[moduleId];
    if (pct > ms.bestCheckpointPct) ms.bestCheckpointPct = pct;
    if (pct >= 80) {
      ms.checkpointPassed = true;
      recoverErrorBudget(10);
      if (s.world && s.world.started) {
        if (AIPE.WorldSim && typeof AIPE.WorldSim.pushNotification === 'function') {
          AIPE.WorldSim.pushNotification(s.world, {
            severity: 'ok',
            from: 'TRAINING LAB',
            station: 'desk',
            text: 'Module ' + moduleId.toUpperCase() + ' Checkpoint cleared (' + pct + '%): +10% Error Budget!'
          });
        }
      }
      addXp(120);
    } else {
      save();
    }
    return ms;
  }

  function recordIncidentResult(incidentId, score, isBlind) {
    var s = get();
    if (!s.incidentScores[incidentId]) {
      s.incidentScores[incidentId] = { bestScore: 0, attempts: 0, blindSolved: false };
    }
    var rec = s.incidentScores[incidentId];
    rec.attempts += 1;
    if (score > rec.bestScore) rec.bestScore = score;
    if (score >= 8 && isBlind) rec.blindSolved = true;
    var xpGain = score * 20 + (score >= 8 && isBlind ? 80 : 0);
    if (score >= 8) {
      recoverErrorBudget(s.world && s.world.started ? 15 : 8);
      if (s.world && s.world.started) {
        if (Array.isArray(s.world.activeFaults) && s.world.activeFaults.length > 0) {
          s.world.activeFaults.shift();
        }
        if (AIPE.WorldSim) {
          if (typeof AIPE.WorldSim.pushNotification === 'function') {
            AIPE.WorldSim.pushNotification(s.world, {
              severity: 'ok',
              from: 'WAR ROOM',
              station: 'warroom',
              text: 'Incident Lab mastered (' + score + '/10): +15% Error Budget restored & chaos fault stabilized!'
            });
          }
          if (typeof AIPE.WorldSim.evaluateWorld === 'function') {
            s.world.metrics = AIPE.WorldSim.evaluateWorld(s.world);
          }
        }
      }
    } else {
      burnErrorBudget(Math.max(4, (8 - score) * 2));
    }
    var levelRes = addXp(xpGain);
    return { rec: rec, xpGain: xpGain, levelRes: levelRes };
  }

  function sanitizeCodeLabs(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach(function (id) {
      var rec = raw[id];
      if (rec && typeof rec === 'object') {
        out[id] = { passed: rec.passed === true, attempts: Math.max(0, Math.floor(Number(rec.attempts) || 0)) };
      }
    });
    return out;
  }

  // Code Labs are off-path Practice Drills: XP once on the first pass, never Rank or Career Ending.
  function recordCodeLabResult(labId, passed) {
    var lab = AIPE.CodeLabEngine && AIPE.CodeLabEngine.getLab(labId);
    if (!lab) return null;
    var s = get();
    var rec = s.codeLabs[labId] || (s.codeLabs[labId] = { passed: false, attempts: 0 });
    rec.attempts += 1;
    var firstPass = !!passed && !rec.passed;
    if (firstPass) rec.passed = true;
    var xpGain = firstPass ? lab.xp : 0;
    var levelRes = xpGain ? addXp(xpGain) : null;
    if (!xpGain) save();
    return { rec: rec, xpGain: xpGain, levelRes: levelRes };
  }

  function recordMathResult(problemId, isCorrect) {
    var s = get();
    if (!s.mathSolved[problemId]) {
      s.mathSolved[problemId] = { solved: false, attempts: 0 };
    }
    var rec = s.mathSolved[problemId];
    rec.attempts += 1;
    if (isCorrect) {
      rec.solved = true;
      recoverErrorBudget(3);
      bumpStreak(true);
      return { rec: rec, xpGain: 35, levelRes: addXp(35) };
    }
    burnErrorBudget(4);
    bumpStreak(false);
    return { rec: rec, xpGain: 5, levelRes: addXp(5) };
  }

  function recordBlueprintResult(blueprintId, pct) {
    var s = get();
    if (!s.blueprintScores[blueprintId]) {
      s.blueprintScores[blueprintId] = { bestPct: 0, completed: false };
    }
    var rec = s.blueprintScores[blueprintId];
    if (pct > rec.bestPct) rec.bestPct = pct;
    if (pct >= 80) {
      rec.completed = true;
      recoverErrorBudget(8);
      if (s.world) {
        if (!s.world.completedBlueprints) s.world.completedBlueprints = {};
        s.world.completedBlueprints[blueprintId] = true;
        if (s.world.started) {
          if (AIPE.WorldSim && typeof AIPE.WorldSim.pushNotification === 'function') {
            AIPE.WorldSim.pushNotification(s.world, {
              severity: 'ok',
              from: 'WHITEBOARD',
              station: 'whiteboard',
              text: 'Blueprint approved (' + pct + '%): -10% live monthly cloud burn unlocked!'
            });
          }
        }
        if (AIPE.WorldSim && typeof AIPE.WorldSim.evaluateWorld === 'function') {
          s.world.metrics = AIPE.WorldSim.evaluateWorld(s.world);
        }
      }
    }
    var xpGain = Math.round(pct * 1.5);
    var levelRes = addXp(xpGain);
    return { rec: rec, xpGain: xpGain, levelRes: levelRes };
  }

  function recordInterviewScore(questionId, pct) {
    var s = get();
    if (!s.interviewScores[questionId]) {
      s.interviewScores[questionId] = { bestPct: 0, lastPracticed: 0 };
    }
    var rec = s.interviewScores[questionId];
    rec.lastPracticed = Date.now();
    if (pct > rec.bestPct) rec.bestPct = pct;
    if (pct >= 75 && s.world && s.world.started) {
      if (AIPE.WorldSim && typeof AIPE.WorldSim.pushNotification === 'function') {
        AIPE.WorldSim.pushNotification(s.world, {
          severity: 'ok',
          from: 'BOARDROOM',
          station: 'boardroom',
          text: 'Staff Interview readiness validated (' + pct + '%). Practice only: Rank is earned on the Floor.'
        });
      }
    }
    var xpGain = Math.max(15, Math.round(pct * 0.8));
    var levelRes = addXp(xpGain);
    return { rec: rec, xpGain: xpGain, levelRes: levelRes };
  }

  // Primers (F25): optional lessons before Era 0. They give XP (Level) and a Codex entry once,
  // and never touch the world, Rank or Carry-Over State.
  var PRIMER_PHASES = ['lesson', 'practice', 'quiz', 'recap'];
  var PRIMER_XP = 60;

  function getPrimerList() {
    if (AIPE.PRIMERS) return AIPE.PRIMERS;
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') {
      return require('../data/primers.js').PRIMERS;
    }
    return [];
  }

  function clampIndex(raw, max) {
    return typeof raw === 'number' && isFinite(raw) ? Math.max(0, Math.min(max, Math.floor(raw))) : 0;
  }

  // One valid progress record from anything found in a save file.
  function sanitizePrimerRecord(primer, raw) {
    var rec = raw && typeof raw === 'object' ? raw : {};
    var answers = Array.isArray(rec.quiz) ? rec.quiz.slice(0, primer.quiz.length) : [];
    return {
      phase: PRIMER_PHASES.indexOf(rec.phase) !== -1 ? rec.phase : PRIMER_PHASES[0],
      page: clampIndex(rec.page, primer.pages.length - 1),
      taskIdx: clampIndex(rec.taskIdx, primer.tasks.length),
      quiz: answers.map(function (choice, i) {
        return Number.isInteger(choice) && choice >= 0 && choice < primer.quiz[i].choices.length ? choice : null;
      }),
      done: rec.done === true
    };
  }

  function sanitizePrimers(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object') return out;
    getPrimerList().forEach(function (primer) {
      if (raw[primer.id]) out[primer.id] = sanitizePrimerRecord(primer, raw[primer.id]);
    });
    return out;
  }

  function findPrimer(id) {
    return getPrimerList().find(function (p) { return p.id === id; }) || null;
  }

  function getPrimerProgress(id) {
    var primer = findPrimer(id);
    return primer ? sanitizePrimerRecord(primer, get().primers[id]) : null;
  }

  // Merge `patch` into one Primer's progress. Finishing goes through completePrimer.
  function savePrimerProgress(id, patch) {
    var primer = findPrimer(id);
    if (!primer) return null;
    var s = get();
    s.primers[id] = sanitizePrimerRecord(primer, Object.assign(getPrimerProgress(id), patch));
    save();
    return getPrimerProgress(id);
  }

  function completePrimer(id) {
    var before = getPrimerProgress(id);
    if (!before) return null;
    if (before.done) return { xpGain: 0, levelRes: null };
    var s = get();
    var codexId = 'primer-' + id;
    if (s.profile.unlockedCodex.indexOf(codexId) === -1) s.profile.unlockedCodex.push(codexId);
    savePrimerProgress(id, { done: true });
    return { xpGain: PRIMER_XP, levelRes: addXp(PRIMER_XP) };
  }

  function recordLightningScore(score) {
    var s = get();
    if (score > s.lightningHighScore) {
      s.lightningHighScore = score;
    }
    var xpGain = Math.max(20, score * 10);
    var levelRes = addXp(xpGain);
    return { highScore: s.lightningHighScore, xpGain: xpGain, levelRes: levelRes };
  }

  function recordWeakMiss(kind, refId, label) {
    var s = get();
    var key = kind + ':' + refId;
    var prev = s.weakSpots[key];
    s.weakSpots[key] = {
      key: key,
      kind: kind,
      refId: refId,
      label: label || refId,
      box: 1,
      misses: prev ? prev.misses + 1 : 1,
      lastSeen: Date.now()
    };
    save();
    return s.weakSpots[key];
  }

  function recordWeakHit(key) {
    var s = get();
    var item = s.weakSpots[key];
    if (!item) return { promotedTo: 0, cleared: false };
    if (item.box >= 3) {
      delete s.weakSpots[key];
      recoverErrorBudget(5);
      addXp(45);
      return { promotedTo: 4, cleared: true };
    }
    item.box += 1;
    item.lastSeen = Date.now();
    recoverErrorBudget(2);
    addXp(25);
    return { promotedTo: item.box, cleared: false };
  }

  function setPref(key, value) {
    var s = get();
    s.prefs[key] = value;
    save();
  }

  function getKeybinds() {
    var s = get();
    var kb = (s.prefs && s.prefs.keybinds) || {};
    var out = {};
    Object.keys(DEFAULT_KEYBINDS).forEach(function (k) {
      out[k] = typeof kb[k] === 'string' && kb[k] ? kb[k] : DEFAULT_KEYBINDS[k];
    });
    return out;
  }

  function setKeybind(actionId, code) {
    if (!Object.prototype.hasOwnProperty.call(DEFAULT_KEYBINDS, actionId)) return getKeybinds();
    var cleanCode = typeof code === 'string' ? code.trim() : '';
    if (!cleanCode) return getKeybinds();
    var s = get();
    if (!s.prefs.keybinds || typeof s.prefs.keybinds !== 'object') {
      s.prefs.keybinds = clone(DEFAULT_KEYBINDS);
    }
    var kb = getKeybinds();
    var prevCode = kb[actionId];
    Object.keys(kb).forEach(function (otherKey) {
      if (otherKey !== actionId && kb[otherKey] === cleanCode) {
        kb[otherKey] = prevCode;
      }
    });
    kb[actionId] = cleanCode;
    s.prefs.keybinds = kb;
    save();
    return kb;
  }

  function applyKeybindPreset(presetName) {
    var preset = KEYBIND_PRESETS[presetName];
    if (!preset) return getKeybinds();
    Object.keys(preset).forEach(function (k) {
      setKeybind(k, preset[k]);
    });
    return getKeybinds();
  }

  function resetKeybinds() {
    var s = get();
    s.prefs.keybinds = clone(DEFAULT_KEYBINDS);
    save();
    return getKeybinds();
  }

  function formatKeyCode(code) {
    var c = String(code || '');
    if (!c) return '?';
    if (c.indexOf('Key') === 0) return c.slice(3).toUpperCase();
    if (c.indexOf('Digit') === 0) return c.slice(5);
    if (c.indexOf('Numpad') === 0) return 'NUM ' + c.slice(6).toUpperCase();
    var map = {
      Space: 'SPACE',
      Slash: '/',
      Period: '.',
      Comma: ',',
      Semicolon: ';',
      Quote: "'",
      BracketLeft: '[',
      BracketRight: ']',
      Backslash: '\\',
      Minus: '-',
      Equal: '=',
      Backquote: '~',
      ArrowUp: 'UP',
      ArrowDown: 'DOWN',
      ArrowLeft: 'LEFT',
      ArrowRight: 'RIGHT',
      Tab: 'TAB',
      Enter: 'ENTER'
    };
    return map[c] || c.toUpperCase();
  }

  function setPlayerName(name) {
    var s = get();
    if (!s.profile) s.profile = createDefaultProfile();
    var cleaned = typeof name === 'string' ? name.trim().slice(0, 24) : '';
    s.profile.playerName = cleaned || 'Alex';
    save();
    return s.profile.playerName;
  }

  function exportSave() {
    return JSON.stringify(get(), null, 2);
  }

  function importSave(jsonStr) {
    var parsed = JSON.parse(jsonStr);
    currentState = mergeDefaults(parsed);
    save();
    return currentState;
  }

  function resetAll() {
    currentState = defaultState();
    save();
    return currentState;
  }

  AIPE.State = {
    STORAGE_KEY: STORAGE_KEY,
    LEVELS: LEVELS,
    RANK_TITLES: RANK_TITLES,
    DEFAULT_KEYBINDS: DEFAULT_KEYBINDS,
    get: get,
    peek: function () { return currentState; },
    load: load,
    save: save,
    getKeybinds: getKeybinds,
    setKeybind: setKeybind,
    applyKeybindPreset: applyKeybindPreset,
    resetKeybinds: resetKeybinds,
    formatKeyCode: formatKeyCode,
    getLevel: getLevel,
    getTeamTrust: getTeamTrust,
    adjustTrust: adjustTrust,
    syncEraCodexUnlocks: syncEraCodexUnlocks,
    getCareerTitle: getCareerTitle,
    addXp: addXp,
    bumpStreak: bumpStreak,
    burnErrorBudget: burnErrorBudget,
    recoverErrorBudget: recoverErrorBudget,
    saveCheckpoint: saveCheckpoint,
    restoreCheckpoint: restoreCheckpoint,
    deleteCheckpoint: deleteCheckpoint,
    recordModuleAnswer: recordModuleAnswer,
    recordModuleCheckpoint: recordModuleCheckpoint,
    recordIncidentResult: recordIncidentResult,
    recordCodeLabResult: recordCodeLabResult,
    getPrimerProgress: getPrimerProgress,
    savePrimerProgress: savePrimerProgress,
    completePrimer: completePrimer,
    recordMathResult: recordMathResult,
    recordBlueprintResult: recordBlueprintResult,
    recordInterviewScore: recordInterviewScore,
    recordLightningScore: recordLightningScore,
    recordWeakMiss: recordWeakMiss,
    recordWeakHit: recordWeakHit,
    setPlayerName: setPlayerName,
    setPref: setPref,
    exportSave: exportSave,
    importSave: importSave,
    resetAll: resetAll
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.State;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
