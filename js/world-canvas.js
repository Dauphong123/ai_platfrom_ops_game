(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var W = 960;
  var H = 580;

  var STATIONS = AIPE.WORLD_STATIONS;
  if (!STATIONS && typeof require === 'function') {
    try { STATIONS = require('../data/world-eras.js').WORLD_STATIONS; } catch (e) {}
  }
  STATIONS = STATIONS || [];

  var CONDUITS = [
    [165, 226, 165, 250, 445, 250, 445, 194],
    [480, 194, 480, 274],
    [585, 322, 702, 322],
    [253, 372, 355, 325]
  ];

  var CHAR_APPEARANCE = {
    player: {
      roleCol: '#f09a2b', skin: '#deb092', skinShade: '#c29072', hair: '#2e2017', hairHighlight: '#4b372a',
      hairStyle: 'swept', jacket: '#233852', jacketAccent: '#38bdf8', shirt: '#7aa2bd',
      pants: '#1a2333', shoes: '#10151f', lanyard: '#f09a2b', beard: true, glasses: false
    },
    maya: {
      roleCol: '#3ec483', skin: '#efd2bf', skinShade: '#d4b099', hair: '#262e42', hairHighlight: '#4b5b7d',
      hairStyle: 'shoulder', jacket: '#1f5a54', jacketAccent: '#3ec483', shirt: '#e6eef5',
      pants: '#1c2638', shoes: '#111827', lanyard: '#3ec483', beard: false, glasses: false
    },
    devon: {
      roleCol: '#c084fc', skin: '#ecd1bd', skinShade: '#d1af96', hair: '#1d2230', hairHighlight: '#363d54',
      hairStyle: 'cropped', jacket: '#3b335c', jacketAccent: '#c084fc', shirt: '#d7dcf0',
      pants: '#1e2436', shoes: '#10141f', lanyard: '#c084fc', beard: false, glasses: true
    },
    elena: {
      roleCol: '#fbbf24', skin: '#f1d4c2', skinShade: '#d8b29b', hair: '#d2a24c', hairHighlight: '#f0cc7a',
      hairStyle: 'wavy', jacket: '#26395c', jacketAccent: '#fbbf24', shirt: '#f0ede6',
      pants: '#1e273a', shoes: '#121722', lanyard: '#fbbf24', beard: false, glasses: false
    },
    priya: {
      roleCol: '#f09a2b', skin: '#c48660', skinShade: '#a46945', hair: '#2c2029', hairHighlight: '#5c4454',
      hairStyle: 'bob', jacket: '#2b436b', jacketAccent: '#f09a2b', shirt: '#c76d8c',
      pants: '#1b2436', shoes: '#111622', lanyard: '#f09a2b', beard: false, glasses: false
    },
    lukas: {
      roleCol: '#e85950', skin: '#eccbb8', skinShade: '#d0a890', hair: '#694b34', hairHighlight: '#8f6b4f',
      hairStyle: 'parted', jacket: '#2d3f52', jacketAccent: '#38bdf8', shirt: '#c6d2df',
      pants: '#1d2431', shoes: '#12161e', lanyard: '#e85950', beard: false, glasses: false
    }
  };

  var animClock = 0;
  var footsteps = [];
  var lastFootstepSoundAt = -99;
  var panicLevel = 0;
  var particles = [];
  var floatTexts = [];
  var steamPuffs = [];
  var celebrationWave = 0;
  var motes = [];
  for (var mi = 0; mi < 24; mi++) {
    motes.push({
      x: 40 + ((mi * 97) % 880),
      y: 30 + ((mi * 53) % 230),
      vx: ((mi % 5) - 2) * 1.4,
      vy: -2 - (mi % 4) * 0.9,
      r: 1.2 + (mi % 3) * 0.5
    });
  }

  var floorImages = {
    loft: null,
    loftReady: false,
    era0: null,
    era0Ready: false,
    initDone: false
  };

  function ensureFloorImages() {
    if (floorImages.initDone || typeof Image === 'undefined') return;
    floorImages.initDone = true;
    try {
      var imgLoft = new Image();
      imgLoft.onload = function () { floorImages.loftReady = true; };
      imgLoft.src = 'assets/scenes/floor-cozy-loft.png';
      floorImages.loft = imgLoft;

      var imgEra0 = new Image();
      imgEra0.onload = function () { floorImages.era0Ready = true; };
      imgEra0.src = 'assets/scenes/floor-cozy-era0.png';
      floorImages.era0 = imgEra0;
    } catch (e) {
      // ignore in headless environments
    }
  }

  function isReducedMotion() {
    try {
      return typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      return false;
    }
  }

  function clamp01(v) {
    var n = Number(v);
    if (!isFinite(n)) return 0;
    return Math.max(0, Math.min(1, n));
  }

  function computePanicLevel(world, state) {
    if (!world || typeof world !== 'object') return 0;
    var eraIdx = Number(world.eraIdx) || 0;
    if (eraIdx === 0) return 0;
    if (world.beginnerSafeMode && eraIdx === 1 && !world.bootcampDone) return 0;
    if (world.lockdown) return 1;

    var st = state || (AIPE.State && typeof AIPE.State.get === 'function' ? AIPE.State.get() : null) || {};
    var m = world.metrics || {};
    var budget = typeof st.errorBudget === 'number' && isFinite(st.errorBudget) ? st.errorBudget : 100;
    var burn = typeof m.burnRate === 'number' && isFinite(m.burnRate) ? m.burnRate : 0;
    var faults = Array.isArray(world.activeFaults) ? world.activeFaults.length : 0;

    var budgetStress = clamp01((100 - budget) / 80);
    var burnStress = clamp01((burn - 1.5) / 8.5);
    var faultStress = Math.min(1, faults * 0.45);
    var era7Floor = eraIdx >= 7 ? 0.55 : 0;

    return clamp01(Math.max(budgetStress, burnStress, faultStress, era7Floor));
  }

  function getPanicTier(level) {
    var n = clamp01(level);
    if (n < 0.36) return 'calm';
    if (n < 0.75) return 'urgent';
    return 'panic';
  }

  function triggerJuice(kind, x, y, label) {
    var px = typeof x === 'number' && isFinite(x) ? x : W / 2;
    var py = typeof y === 'number' && isFinite(y) ? y : H / 2;
    var reduced = isReducedMotion();
    var cols = kind === 'alert'
      ? ['#fecaca', '#f87171', '#fbbf24']
      : kind === 'ship'
        ? ['#fde68a', '#6ee7b7', '#7dd3fc', '#c4b5fd']
        : ['#fde68a', '#6ee7b7', '#7dd3fc'];
    var count = reduced ? 4 : (kind === 'ship' ? 28 : 18);
    for (var i = 0; i < count; i++) {
      if (particles.length >= 120) particles.shift();
      var ang = Math.random() * Math.PI * 2;
      var spd = 24 + Math.random() * 82;
      particles.push({
        x: px,
        y: py,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 28,
        life: 0.9 + Math.random() * 0.45,
        maxLife: 1.35,
        size: 3 + Math.random() * 3.2,
        color: cols[i % cols.length]
      });
    }
    if (kind === 'ship' && !reduced) {
      celebrationWave = 1.0;
    }
    if (label) {
      if (floatTexts.length >= 14) floatTexts.shift();
      floatTexts.push({
        x: px,
        y: py - 18,
        text: String(label),
        color: kind === 'alert' ? '#fecaca' : (kind === 'evidence' ? '#7dd3fc' : '#fde68a'),
        life: 1.55
      });
    }
  }

  function getVfxDebugState() {
    return {
      panic: panicLevel,
      tier: getPanicTier(panicLevel),
      particleCount: particles.length,
      floatTextCount: floatTexts.length
    };
  }

  function getNav() {
    if (AIPE.WorldNav) return AIPE.WorldNav;
    if (typeof require === 'function') {
      try { return require('./world-nav.js'); } catch (e) {}
    }
    return null;
  }

  function isLightTheme() {
    return typeof document !== 'undefined' &&
      document.documentElement &&
      document.documentElement.getAttribute('data-theme') === 'light';
  }

  function getPalette(isLight) {
    if (isLight) {
      return {
        wallTop: '#d7d1c6', wallShade: '#c6bfb2', wallTrim: '#8c8376',
        pillar: '#b5ada0', floorBase: '#ebe6dc', floorPlank: 'rgba(110,98,80,0.12)',
        deskZone: 'rgba(217, 119, 6, 0.08)', rackFloor: '#dde5ee', rackTile: 'rgba(14, 116, 144, 0.14)',
        warFloor: '#e3dcd9', warTile: 'rgba(180, 60, 50, 0.10)',
        boardFloor: '#e2dfeb', boardRug: 'rgba(99, 102, 241, 0.10)',
        glassFrame: 'rgba(71, 85, 105, 0.65)', glassPane: 'rgba(148, 163, 184, 0.14)',
        windowSky: '#b8cde0', windowGlow: 'rgba(255, 248, 225, 0.16)',
        furnitureTop: '#c49d74', furnitureEdge: '#8a6845', cabinetBg: '#273242',
        plaqueBg: 'rgba(24, 30, 42, 0.90)', plaqueBorder: '#475569',
        plaqueText: '#f5f2eb', plaqueSub: '#cbd5e1',
        nameBg: 'rgba(20, 26, 36, 0.88)', nameText: '#f5f2eb'
      };
    }
    return {
      wallTop: '#161d2b', wallShade: '#0d121c', wallTrim: '#283448',
      pillar: '#1f293c', floorBase: '#111622', floorPlank: 'rgba(255,255,255,0.032)',
      deskZone: 'rgba(240, 154, 43, 0.055)', rackFloor: '#0d1522', rackTile: 'rgba(56, 189, 248, 0.08)',
      warFloor: '#14131c', warTile: 'rgba(232, 89, 80, 0.06)',
      boardFloor: '#151928', boardRug: 'rgba(139, 92, 246, 0.08)',
      glassFrame: 'rgba(148, 163, 184, 0.35)', glassPane: 'rgba(56, 189, 248, 0.06)',
      windowSky: '#09111f', windowGlow: 'rgba(125, 190, 255, 0.055)',
      furnitureTop: '#4f3a2a', furnitureEdge: '#32241a', cabinetBg: '#0b121c',
      plaqueBg: 'rgba(12, 16, 26, 0.92)', plaqueBorder: '#334155',
      plaqueText: '#f0ede6', plaqueSub: '#9aa6ba',
      nameBg: 'rgba(10, 14, 22, 0.88)', nameText: '#e7edf7'
    };
  }

  function drawRoundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r || 0, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, rr);
    } else {
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
      ctx.lineTo(x + w, y + h - rr);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      ctx.lineTo(x + rr, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
      ctx.lineTo(x, y + rr);
      ctx.quadraticCurveTo(x, y, x + rr, y);
      ctx.closePath();
    }
  }

  function stationHasIssue(stId, world) {
    var m = world.metrics || {};
    var issues = m.issues || [];
    var faults = world.activeFaults || [];
    if (stId === 'warroom') return !!(world.lockdown || faults.length > 0 || (world.eraIdx || 0) >= 7);
    if (stId === 'desk') return issues.some(function (i) { return i.file === 'Makefile' || i.file === 'apps/proxy/Dockerfile' || i.file === 'platform/k8s/deployment.yaml' || i.file === 'platform/gateway/timeouts.yaml'; });
    if (stId === 'rack') return issues.some(function (i) { return i.file && (i.file.indexOf('gpu') !== -1 || i.file.indexOf('train') !== -1 || i.file.indexOf('llmops') !== -1); }) || faults.some(function (f) { return f.id === 'fault-xid79' || f.id === 'fault-prefix-drop'; });
    if (stId === 'boardroom') return !!world.endingId || !!m.eraReadyClean || !!m.eraReadyDebt;
    return false;
  }

  function updateFootsteps(dt) {
    for (var i = footsteps.length - 1; i >= 0; i--) {
      footsteps[i].life -= dt;
      if (footsteps[i].life <= 0) footsteps.splice(i, 1);
    }
  }

  function spawnFootstep(x, y) {
    if (footsteps.length >= 18) footsteps.shift();
    footsteps.push({ x: x + (Math.random() - 0.5) * 4, y: y + (Math.random() - 0.5) * 2, life: 0.55, maxLife: 0.55 });
    if (animClock - lastFootstepSoundAt >= 0.26 && AIPE.Sound && typeof AIPE.Sound.footstep === 'function') {
      lastFootstepSoundAt = animClock;
      AIPE.Sound.footstep();
    }
  }

  function samplePolyline(pts, t) {
    var segs = [];
    var total = 0;
    for (var i = 0; i < pts.length - 2; i += 2) {
      var dx = pts[i + 2] - pts[i];
      var dy = pts[i + 3] - pts[i + 1];
      var len = Math.hypot(dx, dy);
      segs.push({ x1: pts[i], y1: pts[i + 1], x2: pts[i + 2], y2: pts[i + 3], len: len });
      total += len;
    }
    if (total <= 0) return { x: pts[0], y: pts[1] };
    var target = t * total;
    for (var s = 0; s < segs.length; s++) {
      var seg = segs[s];
      if (target <= seg.len || s === segs.length - 1) {
        var frac = seg.len > 0 ? Math.max(0, Math.min(1, target / seg.len)) : 0;
        return {
          x: seg.x1 + (seg.x2 - seg.x1) * frac,
          y: seg.y1 + (seg.y2 - seg.y1) * frac
        };
      }
      target -= seg.len;
    }
    return { x: pts[pts.length - 2], y: pts[pts.length - 1] };
  }

  function drawPlant(ctx, x, y, scale, pal) {
    var sc = scale || 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath(); ctx.ellipse(1, 10, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pal.furnitureEdge;
    drawRoundRect(ctx, -9, -1, 18, 11, 3);
    ctx.fill();
    ctx.fillStyle = '#332218';
    ctx.fillRect(-7, -3, 14, 3);
    var angles = [-2.2, -1.5, -0.7, 0.1, 0.9, 2.1];
    angles.forEach(function (ang, idx) {
      ctx.save();
      ctx.translate(0, -4);
      ctx.rotate(ang);
      ctx.fillStyle = idx % 2 === 0 ? '#246c49' : '#328f61';
      ctx.beginPath();
      ctx.ellipse(6, 0, 7, 3.2, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
    ctx.restore();
  }

  function drawBuildingFloor(ctx, pal, isIncident, anim) {
    // 1. Exterior concrete wall shell + timber studio floor
    ctx.fillStyle = pal.floorBase;
    ctx.fillRect(0, 0, W, H);

    // Timber floorboards inside main studio
    ctx.strokeStyle = pal.floorPlank;
    ctx.lineWidth = 1;
    for (var py = 46; py < H - 24; py += 22) {
      ctx.beginPath(); ctx.moveTo(20, py); ctx.lineTo(W - 20, py); ctx.stroke();
      var stagger = ((py / 22) % 2) * 56;
      for (var px = 20 + stagger; px < W - 20; px += 112) {
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, Math.min(H - 24, py + 22)); ctx.stroke();
      }
    }

    // 2. Room Zone Floors & Rugs
    // Engineering Desk Mat
    ctx.fillStyle = pal.deskZone;
    drawRoundRect(ctx, 42, 52, 226, 200, 8); ctx.fill();

    // Raised Anti-Static Tile Floor inside GPU Server Aisle
    ctx.fillStyle = pal.rackFloor;
    drawRoundRect(ctx, 316, 44, 326, 174, 8); ctx.fill();
    ctx.strokeStyle = pal.rackTile;
    ctx.lineWidth = 1;
    for (var rx = 316; rx <= 642; rx += 27) {
      ctx.beginPath(); ctx.moveTo(rx, 44); ctx.lineTo(rx, 218); ctx.stroke();
    }
    for (var ry = 44; ry <= 218; ry += 25) {
      ctx.beginPath(); ctx.moveTo(316, ry); ctx.lineTo(642, ry); ctx.stroke();
    }

    // Acoustic War Room Carpet
    ctx.fillStyle = isIncident ? 'rgba(232, 89, 80, 0.14)' : pal.warFloor;
    drawRoundRect(ctx, 42, 294, 232, 152, 8); ctx.fill();
    ctx.strokeStyle = pal.warTile;
    for (var wx = 42; wx <= 274; wx += 29) {
      ctx.beginPath(); ctx.moveTo(wx, 294); ctx.lineTo(wx, 446); ctx.stroke();
    }

    // Boardroom Executive Rug
    ctx.fillStyle = pal.boardFloor;
    drawRoundRect(ctx, 682, 244, 240, 162, 10); ctx.fill();
    ctx.fillStyle = pal.boardRug;
    drawRoundRect(ctx, 694, 256, 216, 138, 8); ctx.fill();

    // Lounge accent rug near bottom entrance row
    ctx.fillStyle = isIncident ? 'rgba(232, 89, 80, 0.045)' : 'rgba(56, 189, 248, 0.045)';
    drawRoundRect(ctx, 370, 502, 200, 44, 8); ctx.fill();

    // 3. Extruded Studio Perimeter Walls (Berlin Brick/Concrete Loft)
    ctx.fillStyle = pal.wallTop;
    ctx.fillRect(0, 0, W, 40);
    ctx.fillRect(0, 0, 20, H);
    ctx.fillRect(W - 20, 0, 20, H);
    ctx.fillRect(0, H - 24, W, 24);

    // Baseboard shadow trim
    ctx.fillStyle = pal.wallShade;
    ctx.fillRect(20, 40, W - 40, 5);
    ctx.strokeStyle = pal.wallTrim;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(20, 40, W - 40, H - 64);

    // Structural concrete pilasters along back wall
    [20, 292, 650, 922].forEach(function (cx) {
      ctx.fillStyle = pal.pillar;
      ctx.fillRect(cx, 6, 18, 38);
      ctx.strokeStyle = pal.wallTrim;
      ctx.strokeRect(cx, 6, 18, 38);
    });

    // 4. Tall Berlin Loft North Windows + Soft Light Beams
    [46, 168, 678, 800].forEach(function (wx) {
      ctx.fillStyle = pal.windowSky;
      ctx.fillRect(wx, 7, 104, 28);
      ctx.strokeStyle = pal.wallTrim;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(wx, 7, 104, 28);
      ctx.beginPath();
      ctx.moveTo(wx + 52, 7); ctx.lineTo(wx + 52, 35);
      ctx.stroke();

      // Distant skyline silhouettes
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.fillRect(wx + 12, 22, 16, 13);
      ctx.fillRect(wx + 34, 17, 12, 18);
      ctx.fillRect(wx + 60, 20, 22, 15);

      // Diagonal light spill onto studio floor
      ctx.fillStyle = pal.windowGlow;
      ctx.beginPath();
      ctx.moveTo(wx, 42);
      ctx.lineTo(wx + 104, 42);
      ctx.lineTo(wx + 122, 118);
      ctx.lineTo(wx + 18, 118);
      ctx.closePath();
      ctx.fill();
    });

    // 5. Glass Interior Partitions with Open Doorways
    function glassWall(x1, y1, x2, y2) {
      ctx.save();
      ctx.strokeStyle = pal.glassFrame;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = pal.glassPane;
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.restore();
    }

    // GPU Aisle glass enclosure (door open center 446..514)
    glassWall(316, 44, 316, 218);
    glassWall(642, 44, 642, 218);
    glassWall(316, 218, 444, 218);
    glassWall(516, 218, 642, 218);

    // SEV-1 War Room glass enclosure (door open right 338..396)
    glassWall(42, 294, 274, 294);
    glassWall(274, 294, 274, 336);
    glassWall(274, 398, 274, 446);
    glassWall(42, 446, 274, 446);

    // Boardroom glass enclosure (door open left 296..356)
    glassWall(682, 244, 922, 244);
    glassWall(682, 244, 682, 294);
    glassWall(682, 358, 682, 406);
    glassWall(682, 406, 922, 406);

    // 6. Recessed Fiber Conduits along floor with true polyline animation
    var pulseCol = isIncident ? '#ff8b84' : '#7ee8ff';
    var railCol = isIncident ? 'rgba(232, 89, 80, 0.45)' : 'rgba(56, 189, 248, 0.34)';
    CONDUITS.forEach(function (pts, cIdx) {
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (var pi = 2; pi < pts.length; pi += 2) ctx.lineTo(pts[pi], pts[pi + 1]);
      ctx.stroke();

      ctx.strokeStyle = railCol;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (var qi = 2; qi < pts.length; qi += 2) ctx.lineTo(pts[qi], pts[qi + 1]);
      ctx.stroke();

      var pulseT = (anim * (isIncident ? 1.25 : 0.65) + cIdx * 0.25) % 1;
      var pos = samplePolyline(pts, pulseT);
      ctx.fillStyle = pulseCol;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 3.6, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawAmbientDecor(ctx, pal, anim) {
    // Upper-Right Berlin Espresso Bar Counter (clear of Lukas & Boardroom)
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    drawRoundRect(ctx, 816, 56, 102, 54, 6); ctx.fill();
    ctx.fillStyle = pal.furnitureTop;
    drawRoundRect(ctx, 812, 52, 102, 52, 6); ctx.fill();
    ctx.fillStyle = pal.furnitureEdge;
    ctx.fillRect(812, 96, 102, 8);
    // Espresso machine + warm indicator light + grinder + cups
    ctx.fillStyle = '#334155';
    drawRoundRect(ctx, 822, 59, 36, 26, 3); ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(826, 63, 28, 7);
    ctx.fillStyle = '#f09a2b';
    ctx.beginPath(); ctx.arc(852, 76, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.arc(872, 72, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e7edf7';
    ctx.beginPath(); ctx.arc(892, 69, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(903, 76, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pal.plaqueSub;
    ctx.font = '700 8px JetBrains Mono, monospace';
    ctx.fillText('ESPRESSO BAR', 826, 92);

    // Bottom center lounge sofa + coffee table (below NPC row y=460)
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    drawRoundRect(ctx, 412, 518, 118, 28, 6); ctx.fill();
    ctx.fillStyle = '#253145';
    drawRoundRect(ctx, 410, 514, 118, 26, 6); ctx.fill();
    ctx.fillStyle = '#31415c';
    drawRoundRect(ctx, 416, 518, 33, 18, 4); ctx.fill();
    drawRoundRect(ctx, 453, 518, 33, 18, 4); ctx.fill();
    drawRoundRect(ctx, 490, 518, 32, 18, 4); ctx.fill();
    ctx.restore();

    // Studio Monstera/Ficus plants in building corners
    drawPlant(ctx, 36, 66, 0.95, pal);
    drawPlant(ctx, 666, 68, 0.9, pal);
    drawPlant(ctx, 38, 526, 1.05, pal);
    drawPlant(ctx, 910, 524, 1.05, pal);
  }

  function drawStationFurniture(ctx, s, world, pal, isNear, hasIssue, isIncident, anim) {
    var m = world.metrics || {};
    var eraIdx = world.eraIdx || 0;
    var activeBorder = (s.id === 'warroom' && isIncident)
      ? '#e85950'
      : (isNear ? '#f09a2b' : hasIssue ? '#f09a2b' : pal.plaqueBorder);

    ctx.save();
    // Subtle zone selection aura
    if (isNear || (s.id === 'warroom' && isIncident)) {
      ctx.strokeStyle = activeBorder;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      drawRoundRect(ctx, s.x - 4, s.y - 4, s.w + 8, s.h + 8, 12);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (s.id === 'desk') {
      // Drop shadow + Swivel Chair tucked front-right
      ctx.fillStyle = 'rgba(0,0,0,0.36)';
      drawRoundRect(ctx, s.x + 12, s.y + 44, s.w - 16, 62, 7); ctx.fill();

      // Ergonomic swivel chair at front
      ctx.fillStyle = '#182232';
      ctx.beginPath(); ctx.arc(s.x + 118, s.y + 98, 12, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(s.x + 118, s.y + 98, 12, 0, Math.PI * 0.95); ctx.stroke();

      // Walnut workstation desk with 3D front lip
      ctx.fillStyle = pal.furnitureTop;
      drawRoundRect(ctx, s.x + 10, s.y + 40, s.w - 20, 56, 6); ctx.fill();
      ctx.fillStyle = pal.furnitureEdge;
      ctx.fillRect(s.x + 10, s.y + 89, s.w - 20, 7);

      // Extended dark desk mat + keyboard + mouse
      ctx.fillStyle = '#0d1420';
      drawRoundRect(ctx, s.x + 38, s.y + 68, 92, 20, 3); ctx.fill();
      ctx.fillStyle = '#253247';
      ctx.fillRect(s.x + 48, s.y + 73, 52, 10);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(s.x + 51, s.y + 75, 46, 2);
      ctx.fillStyle = '#475569';
      drawRoundRect(ctx, s.x + 110, s.y + 73, 9, 12, 4); ctx.fill();

      // PC workstation tower (left)
      ctx.fillStyle = '#111824';
      drawRoundRect(ctx, s.x + 15, s.y + 48, 18, 36, 3); ctx.fill();
      ctx.fillStyle = (m.criticalCount || 0) > 0 ? '#e85950' : '#3ec483';
      ctx.fillRect(s.x + 18, s.y + 54, 4, 8);

      // Dual ultrawide angled displays
      var scrCol = (m.criticalCount || 0) > 0 ? '#f09a2b' : '#3ec483';
      [0, 1].forEach(function (mi) {
        var mx = s.x + 40 + mi * 52;
        var my = s.y + 42;
        ctx.fillStyle = '#070c14';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.2;
        drawRoundRect(ctx, mx, my, 46, 22, 3);
        ctx.fill(); ctx.stroke();
        if (mi === 0) {
          ctx.fillStyle = scrCol;
          for (var ln = 0; ln < 4; ln++) {
            var wBar = 14 + ((ln * 11 + Math.floor(anim * 3)) % 22);
            ctx.fillRect(mx + 5, my + 5 + ln * 4, wBar, 2);
          }
        } else {
          ctx.strokeStyle = (m.criticalCount || 0) > 0 ? '#e85950' : '#38bdf8';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          for (var gx = 0; gx <= 34; gx += 5) {
            var gy = my + 11 + Math.sin(anim * 4 + gx * 0.35) * 5;
            if (gx === 0) ctx.moveTo(mx + 5 + gx, gy); else ctx.lineTo(mx + 5 + gx, gy);
          }
          ctx.stroke();
        }
      });

      // Steaming coffee mug
      ctx.fillStyle = '#e7edf7';
      ctx.beginPath(); ctx.arc(s.x + 148, s.y + 62, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5c3a21';
      ctx.beginPath(); ctx.arc(s.x + 148, s.y + 62, 3.6, 0, Math.PI * 2); ctx.fill();
      var steamY = (anim * 12) % 9;
      ctx.strokeStyle = 'rgba(255,255,255,0.38)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(s.x + 147, s.y + 56 - steamY);
      ctx.lineTo(s.x + 149, s.y + 50 - steamY);
      ctx.stroke();
    } else if (s.id === 'rack') {
      var rackCount = eraIdx <= 2 ? 1 : Math.min(4, eraIdx - 1);
      for (var rk = 0; rk < 4; rk++) {
        var rx = s.x + 15 + rk * 62;
        var ry = s.y + 44;
        var activeRk = rk < rackCount;
        var gpu2Fault = rk === 1 && eraIdx >= 3 && !(world.topology && world.topology.gpu2Cordoned);
        var gpu2Cordoned = rk === 1 && eraIdx >= 3 && !!(world.topology && world.topology.gpu2Cordoned);

        if (activeRk) {
          // 3D cast shadow + rack top bevel + chassis body
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.fillRect(rx + 4, ry + 5, 50, 78);
          ctx.fillStyle = '#1e2b3d';
          ctx.fillRect(rx, ry, 50, 9);
          ctx.fillStyle = pal.cabinetBg;
          ctx.strokeStyle = gpu2Fault ? '#e85950' : gpu2Cordoned ? '#f09a2b' : '#38bdf8';
          ctx.lineWidth = 1.5;
          drawRoundRect(ctx, rx, ry + 5, 50, 75, 3);
          ctx.fill(); ctx.stroke();

          // 6 Blade U-slots with NVLink telemetry LEDs
          for (var sl = 0; sl < 6; sl++) {
            var sy = ry + 13 + sl * 10;
            ctx.fillStyle = '#141e2e';
            ctx.fillRect(rx + 5, sy, 40, 7);
            var blink = Math.sin(anim * 5.5 + rk * 1.4 + sl * 0.9) > -0.2;
            ctx.fillStyle = gpu2Fault ? '#e85950' : gpu2Cordoned ? '#f09a2b' : (blink ? '#3ec483' : '#1b4736');
            ctx.fillRect(rx + 8, sy + 2, 4, 3);
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(rx + 15, sy + 2, 18, 2);
          }
          ctx.fillStyle = gpu2Fault ? '#ff9d97' : '#94a3b8';
          ctx.font = '700 8px JetBrains Mono, monospace';
          ctx.fillText(gpu2Fault ? 'XID 79' : gpu2Cordoned ? 'CORDON' : 'RACK-0' + (rk + 1), rx + 6, ry + 78);
        } else {
          // Reserved empty floor expansion bay
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(rx + 3, ry + 8, 44, 70);
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
          ctx.font = '700 8px JetBrains Mono, monospace';
          ctx.fillText('BAY ' + (rk + 1), rx + 11, ry + 46);
        }
      }
    } else if (s.id === 'whiteboard') {
      // Architectural standing frosted-glass whiteboard + metal feet + sketches
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      drawRoundRect(ctx, s.x + 12, s.y + 42, s.w - 20, 46, 5); ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.fillRect(s.x + 28, s.y + 84, 14, 5);
      ctx.fillRect(s.x + s.w - 42, s.y + 84, 14, 5);

      ctx.fillStyle = isLightTheme() ? '#f1f5f9' : '#1b2638';
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 1.5;
      drawRoundRect(ctx, s.x + 10, s.y + 38, s.w - 20, 48, 5);
      ctx.fill(); ctx.stroke();

      // Diagonal glass specular sheen
      ctx.fillStyle = 'rgba(255,255,255,0.055)';
      ctx.beginPath();
      ctx.moveTo(s.x + 18, s.y + 39);
      ctx.lineTo(s.x + 56, s.y + 39);
      ctx.lineTo(s.x + 34, s.y + 85);
      ctx.lineTo(s.x + 10, s.y + 85);
      ctx.closePath();
      ctx.fill();

      // Sketched diagram nodes on glass left side
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(s.x + 22, s.y + 46, 26, 12);
      ctx.strokeRect(s.x + 62, s.y + 46, 26, 12);
      ctx.strokeRect(s.x + 42, s.y + 66, 30, 11);
      ctx.beginPath();
      ctx.moveTo(s.x + 48, s.y + 52); ctx.lineTo(s.x + 62, s.y + 52);
      ctx.moveTo(s.x + 75, s.y + 58); ctx.lineTo(s.x + 60, s.y + 66);
      ctx.stroke();

      // Three sticky notes on right side
      var noteCols = ['#f09a2b', '#38bdf8', '#3ec483'];
      for (var nb = 0; nb < 3; nb++) {
        ctx.fillStyle = noteCols[nb];
        ctx.fillRect(s.x + 114 + nb * 33, s.y + 46, 26, 28);
        ctx.fillStyle = 'rgba(12,16,26,0.45)';
        ctx.fillRect(s.x + 118 + nb * 33, s.y + 53, 16, 2);
        ctx.fillRect(s.x + 118 + nb * 33, s.y + 59, 12, 2);
      }

      // Marker tray
      ctx.fillStyle = '#334155';
      ctx.fillRect(s.x + 70, s.y + 83, 90, 4);
      ctx.fillStyle = '#e85950'; ctx.fillRect(s.x + 76, s.y + 81, 10, 3);
      ctx.fillStyle = '#38bdf8'; ctx.fillRect(s.x + 92, s.y + 81, 10, 3);
      ctx.fillStyle = '#3ec483'; ctx.fillRect(s.x + 108, s.y + 81, 10, 3);
    } else if (s.id === 'warroom') {
      // Incident alert wash when active
      if (isIncident) {
        var pulseA = 0.08 + Math.abs(Math.sin(anim * 3.8)) * 0.10;
        ctx.fillStyle = 'rgba(232, 89, 80, ' + pulseA.toFixed(3) + ')';
        drawRoundRect(ctx, s.x + 6, s.y + 38, s.w - 12, s.h - 44, 7); ctx.fill();
      }
      // Three Grafana / Pager telemetry screens on top wall of War Room
      for (var wm = 0; wm < 3; wm++) {
        var wx = s.x + 14 + wm * 57;
        ctx.fillStyle = '#090d16';
        ctx.strokeStyle = isIncident ? '#e85950' : '#475569';
        ctx.lineWidth = 1.2;
        ctx.fillRect(wx, s.y + 42, 48, 22);
        ctx.strokeRect(wx, s.y + 42, 48, 22);
        ctx.strokeStyle = isIncident ? '#ff7c74' : '#3ec483';
        ctx.beginPath();
        for (var pt = 0; pt <= 38; pt += 6) {
          var sy2 = s.y + 53 + Math.sin(anim * 5 + wm * 1.3 + pt * 0.4) * (isIncident ? 6 : 3);
          if (pt === 0) ctx.moveTo(wx + 5 + pt, sy2); else ctx.lineTo(wx + 5 + pt, sy2);
        }
        ctx.stroke();
      }
      // Incident command console table + 2 chairs
      ctx.fillStyle = '#1b2230';
      drawRoundRect(ctx, s.x + 22, s.y + 72, s.w - 44, 24, 5); ctx.fill();
      ctx.strokeStyle = isIncident ? '#e85950' : '#334155';
      ctx.strokeRect(s.x + 22, s.y + 72, s.w - 44, 24);
      // Red pager hardware beacon
      ctx.fillStyle = isIncident ? '#ff5b52' : '#475569';
      ctx.beginPath(); ctx.arc(s.x + s.w / 2, s.y + 84, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#18202c';
      ctx.beginPath(); ctx.arc(s.x + 56, s.y + 102, 8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(s.x + s.w - 56, s.y + 102, 8, 0, Math.PI * 2); ctx.fill();
    } else if (s.id === 'boardroom') {
      // Polished Oval Conference Table + 6 Executive Chairs + Right Presentation Screen
      var tcx = s.x + 92;
      var tcy = s.y + 82;
      [
        [tcx - 30, tcy - 28], [tcx + 30, tcy - 28],
        [tcx - 30, tcy + 28], [tcx + 30, tcy + 28],
        [tcx - 64, tcy], [tcx + 64, tcy]
      ].forEach(function (ch) {
        ctx.fillStyle = '#182132';
        ctx.beginPath(); ctx.arc(ch[0], ch[1], 9.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1; ctx.stroke();
      });

      ctx.fillStyle = 'rgba(0,0,0,0.40)';
      ctx.beginPath(); ctx.ellipse(tcx + 3, tcy + 4, 58, 26, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pal.furnitureTop;
      ctx.beginPath(); ctx.ellipse(tcx, tcy, 58, 26, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8b6f4e'; ctx.lineWidth = 1.4; ctx.stroke();

      // Table centerpiece power dock + laptops
      ctx.fillStyle = '#1e293b';
      drawRoundRect(ctx, tcx - 16, tcy - 5, 32, 10, 3); ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(tcx - 38, tcy - 15, 16, 10);
      ctx.fillRect(tcx + 22, tcy + 6, 16, 10);

      // Right wall Boardroom Sign-Off Display
      var readyShip = !!(m.eraReadyClean || m.eraReadyDebt);
      ctx.fillStyle = '#090e18';
      ctx.strokeStyle = readyShip ? '#3ec483' : '#a78bfa';
      ctx.lineWidth = 1.6;
      drawRoundRect(ctx, s.x + s.w - 22, s.y + 44, 14, 72, 3);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = readyShip ? '#3ec483' : '#a78bfa';
      ctx.fillRect(s.x + s.w - 17, s.y + 52, 4, 56);
    }

    // Crisp Station Plaque Banner
    ctx.fillStyle = pal.plaqueBg;
    ctx.strokeStyle = activeBorder;
    ctx.lineWidth = isNear ? 1.8 : 1.1;
    drawRoundRect(ctx, s.x + 6, s.y + 6, s.w - 12, 28, 6);
    ctx.fill(); ctx.stroke();

    ctx.fillStyle = pal.plaqueText;
    ctx.font = '700 10.5px Archivo, sans-serif';
    ctx.fillText(s.label, s.x + 14, s.y + 20);
    ctx.fillStyle = pal.plaqueSub;
    ctx.font = '9.5px JetBrains Mono, monospace';
    ctx.fillText(s.sub, s.x + 14, s.y + 30);

    if (isNear) {
      var kbS = AIPE.State && AIPE.State.getKeybinds ? AIPE.State.getKeybinds() : { interact: 'KeyE' };
      var kLbl = AIPE.State && AIPE.State.formatKeyCode ? AIPE.State.formatKeyCode(kbS.interact) : 'E';
      ctx.fillStyle = '#f09a2b';
      ctx.font = '700 9.5px JetBrains Mono, monospace';
      ctx.fillText('[' + kLbl + '] OPEN', s.x + s.w - 60, s.y + 20);
    }
    ctx.restore();
  }

  // ---- Era 0 (Ground Zero): empty blueprint loft that fills up as Foundations are initialized ----
  var STAGE0_CONDUITS = [
    { a: 's0-git', b: 's0-docker', pts: [160, 210, 160, 312] },
    { a: 's0-git', b: 's0-k8s-cp', pts: [252, 154, 320, 154] },
    { a: 's0-k8s-cp', b: 's0-k8s-worker', pts: [478, 146, 504, 146] },
    { a: 's0-docker', b: 's0-k8s-worker', pts: [252, 368, 290, 368, 290, 250, 583, 250, 583, 208] },
    { a: 's0-k8s-worker', b: 's0-gateway', pts: [583, 208, 583, 250, 492, 250, 492, 292] }
  ];

  function s0Built(world, id) {
    var e = world && world.academyBuild && world.academyBuild[id];
    return !!(e && e.built);
  }

  function drawAcademyFloor(ctx, pal, world, anim) {
    ensureFloorImages();
    var light = isLightTheme();
    if (floorImages.era0Ready && floorImages.era0) {
      ctx.drawImage(floorImages.era0, 0, 0, W, H);
    } else {
      ctx.fillStyle = light ? '#efe6d8' : '#261e26';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = light ? '#e6d8c4' : '#32262e';
      ctx.fillRect(20, 42, W - 40, H - 66);
    }

    ctx.strokeStyle = light ? 'rgba(37, 99, 235, 0.10)' : 'rgba(125, 211, 252, 0.08)';
    ctx.lineWidth = 1;
    for (var gx = 24; gx <= W - 24; gx += 32) {
      ctx.beginPath(); ctx.moveTo(gx, 44); ctx.lineTo(gx, H - 26); ctx.stroke();
    }
    for (var gy = 44; gy <= H - 26; gy += 32) {
      ctx.beginPath(); ctx.moveTo(24, gy); ctx.lineTo(W - 24, gy); ctx.stroke();
    }

    ctx.fillStyle = 'rgba(20, 15, 22, 0.72)';
    drawRoundRect(ctx, W / 2 - 235, H - 46, 470, 22, 11);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 12px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ERA 0: GROUND ZERO  |  BUILD YOUR AI PLATFORM', W / 2, H - 31);
    ctx.textAlign = 'left';

    var unlockedIds = (AIPE.BeginnerGuide && AIPE.BeginnerGuide.getUnlockedStage0Ids)
      ? AIPE.BeginnerGuide.getUnlockedStage0Ids(world)
      : [];
    STAGE0_CONDUITS.forEach(function (c, idx) {
      if (unlockedIds.indexOf(c.a) === -1 || unlockedIds.indexOf(c.b) === -1) return;
      var on = s0Built(world, c.a) && s0Built(world, c.b);
      var pts = c.pts;
      if (!on) {
        ctx.save();
        ctx.setLineDash([5, 6]);
        ctx.strokeStyle = light ? 'rgba(71, 85, 105, 0.45)' : 'rgba(253, 230, 138, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pts[0], pts[1]);
        for (var i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
        ctx.stroke();
        ctx.restore();
        return;
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (var j = 2; j < pts.length; j += 2) ctx.lineTo(pts[j], pts[j + 1]);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(62, 196, 131, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (var k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]);
      ctx.stroke();
      for (var p = 0; p < 2; p++) {
        var pos = samplePolyline(pts, (anim * 0.55 + idx * 0.19 + p * 0.5) % 1);
        ctx.fillStyle = '#7ee8ff';
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  var s0BuildAnim = {};

  function drawS0Hardware(ctx, pad, anim, pal, stepsDone, totalSteps, sweepFrac) {
    var x = pad.x;
    var y = pad.y;
    var w = pad.w;
    var h = pad.h;
    var sCnt = typeof stepsDone === 'number' ? stepsDone : (pad.steps ? pad.steps.length : 5);
    var blink = Math.sin(anim * 5) > -0.1;
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    drawRoundRect(ctx, x + 6, y + 44, w - 8, h - 40, 6); ctx.fill();

    if (pad.id === 's0-git') {
      // Step 2+: Desk frame
      if (sCnt >= 2) {
        ctx.fillStyle = pal.furnitureTop;
        drawRoundRect(ctx, x + 8, y + 54, w - 16, 44, 6); ctx.fill();
        ctx.fillStyle = pal.furnitureEdge;
        ctx.fillRect(x + 8, y + 92, w - 16, 6);
        ctx.fillStyle = '#253247';
        ctx.fillRect(x + 62, y + 76, 56, 10);
      }
      // Step 1+: Remote origin badge
      if (sCnt >= 1) {
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = sCnt >= 5 ? '#3ec483' : '#38bdf8';
        ctx.lineWidth = 1.2;
        drawRoundRect(ctx, x + w - 42, y + 74, 30, 12, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = sCnt >= 5 ? '#3ec483' : '#7ee8ff';
        ctx.font = '700 7px JetBrains Mono, monospace';
        ctx.fillText(sCnt >= 5 ? 'SYNC' : 'REPO', x + w - 37, y + 83);
      }
      // Step 3+: Left monitor (Makefile & code lines)
      if (sCnt >= 3) {
        var mx0 = x + 24;
        ctx.fillStyle = '#070c14';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.2;
        drawRoundRect(ctx, mx0, y + 40, 66, 30, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#3ec483';
        for (var ln = 0; ln < 4; ln++) ctx.fillRect(mx0 + 6, y + 46 + ln * 5, 14 + ((ln * 9 + Math.floor(anim * 3)) % 30), 2);
      }
      // Step 4+: Right monitor (Git commit graph)
      if (sCnt >= 4) {
        var mx1 = x + 100;
        ctx.fillStyle = '#070c14';
        ctx.strokeStyle = '#f09a2b';
        ctx.lineWidth = 1.2;
        drawRoundRect(ctx, mx1, y + 40, 66, 30, 3); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#f09a2b';
        ctx.beginPath();
        ctx.moveTo(mx1 + 8, y + 64); ctx.lineTo(mx1 + 24, y + 56); ctx.lineTo(mx1 + 40, y + 60); ctx.lineTo(mx1 + 56, y + 48);
        ctx.stroke();
        ctx.fillStyle = '#f09a2b';
        [[8, 64], [24, 56], [40, 60], [56, 48]].forEach(function (pt) {
          ctx.beginPath(); ctx.arc(mx1 + pt[0], y + pt[1], 2, 0, Math.PI * 2); ctx.fill();
        });
      }
    } else if (pad.id === 's0-docker') {
      // Step 1+: Docker Engine spinner
      if (sCnt >= 1) {
        ctx.fillStyle = '#0b1220';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(x + 28, y + 74, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#7ee8ff';
        ctx.beginPath();
        var ang = anim * 4;
        ctx.moveTo(x + 28 + Math.cos(ang) * 7, y + 74 + Math.sin(ang) * 7);
        ctx.lineTo(x + 28 - Math.cos(ang) * 7, y + 74 - Math.sin(ang) * 7);
        ctx.stroke();
      }
      // Step 2+: Container hull frame
      if (sCnt >= 2) {
        ctx.fillStyle = sCnt >= 3 ? '#0e7490' : 'rgba(14, 116, 144, 0.28)';
        drawRoundRect(ctx, x + 44, y + 48, w - 60, 50, 4); ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      // Step 3+: Corrugated sealed ribs
      if (sCnt >= 3) {
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        for (var cx = x + 56; cx < x + w - 24; cx += 12) {
          ctx.beginPath(); ctx.moveTo(cx, y + 50); ctx.lineTo(cx, y + 96); ctx.stroke();
        }
      }
      // Step 4+: Running container port :8000 badge
      if (sCnt >= 4) {
        ctx.fillStyle = '#0b1220';
        ctx.fillRect(x + 54, y + 60, 62, 18);
        ctx.fillStyle = '#e7edf7';
        ctx.font = '700 8.5px JetBrains Mono, monospace';
        ctx.fillText(':8000 RUN', x + 59, y + 72);
      }
      // Step 5+: Health LED
      if (sCnt >= 5) {
        ctx.fillStyle = blink ? '#3ec483' : '#1b4736';
        ctx.beginPath(); ctx.arc(x + w - 24, y + 56, 3.6, 0, Math.PI * 2); ctx.fill();
      }
      // Step 6: Registry ghcr.io badge
      if (sCnt >= 6) {
        ctx.fillStyle = '#052e1b';
        ctx.fillRect(x + 54, y + 81, 62, 12);
        ctx.fillStyle = '#3ec483';
        ctx.font = '700 7.5px JetBrains Mono, monospace';
        ctx.fillText('ghcr.io OK', x + 59, y + 90);
      }
    } else if (pad.id === 's0-k8s-cp') {
      var mods = ['ETCD', 'API', 'SCHED'];
      mods.forEach(function (label, i) {
        var mx = x + 12 + i * 46;
        var cabOn = sCnt >= 1;
        ctx.fillStyle = cabOn ? pal.cabinetBg : 'rgba(15, 23, 42, 0.3)';
        ctx.strokeStyle = (i === 1 && sCnt < 2) ? '#64748b' : '#38bdf8';
        ctx.lineWidth = 1.4;
        drawRoundRect(ctx, mx, y + 42, 40, 70, 3); ctx.fill(); ctx.stroke();
        if (cabOn) {
          for (var sl = 0; sl < 5; sl++) {
            ctx.fillStyle = '#141e2e';
            ctx.fillRect(mx + 4, y + 48 + sl * 10, 32, 7);
            var ledOn = (i === 0 && sCnt >= 1) || (i === 1 && sCnt >= 2) || (i === 2 && sCnt >= 1);
            ctx.fillStyle = !ledOn ? '#334155' : (sCnt >= 5 ? (Math.sin(anim * 5 + i + sl) > -0.2 ? '#3ec483' : '#1b4736') : '#f09a2b');
            ctx.fillRect(mx + 6, y + 50 + sl * 10, 4, 3);
          }
          ctx.fillStyle = '#94a3b8';
          ctx.font = '700 8px JetBrains Mono, monospace';
          ctx.fillText(label, mx + 6, y + 108);
        }
      });
      // Step 4+: Cilium CNI mesh across cabinets
      if (sCnt >= 4) {
        ctx.strokeStyle = sCnt >= 5 ? '#3ec483' : '#38bdf8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x + 32, y + 76); ctx.lineTo(x + 78, y + 76); ctx.lineTo(x + 124, y + 76);
        ctx.stroke();
      }
    } else if (pad.id === 's0-k8s-worker') {
      // Step 1+: Full GPU VM chassis
      if (sCnt >= 1) {
        ctx.fillStyle = pal.cabinetBg;
        ctx.strokeStyle = sCnt >= 3 ? '#c084fc' : '#64748b';
        ctx.lineWidth = 1.5;
        drawRoundRect(ctx, x + 12, y + 42, w - 24, 72, 3); ctx.fill(); ctx.stroke();
        for (var f = 0; f < 6; f++) {
          ctx.fillStyle = '#1e2b3d';
          ctx.fillRect(x + 20 + f * 20, y + 50, 14, 24);
          ctx.fillStyle = sCnt >= 3 ? (Math.sin(anim * 4 + f) > 0 ? '#c084fc' : '#4c3a73') : '#38bdf8';
          ctx.fillRect(x + 22 + f * 20, y + 54, 10, 3);
        }
      }
      // Step 2+: Joined kubelet label
      if (sCnt >= 2) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 7.5px JetBrains Mono, monospace';
        ctx.fillText('KUBELET', x + 18, y + 88);
      }
      // Step 4+: vLLM pod
      if (sCnt >= 4) {
        ctx.fillStyle = '#312e81';
        ctx.fillRect(x + 18, y + 92, 52, 13);
        ctx.fillStyle = '#c4b5fd';
        ctx.font = '700 7.5px JetBrains Mono, monospace';
        ctx.fillText('vLLM GPU', x + 22, y + 101);
      }
      // Step 5+: Proxy + Service
      if (sCnt >= 5) {
        ctx.fillStyle = sCnt >= 6 ? '#3ec483' : '#38bdf8';
        ctx.fillRect(x + 76, y + 86, 62, 18);
        ctx.fillStyle = '#052e1b';
        ctx.font = '700 7.5px JetBrains Mono, monospace';
        ctx.fillText(sCnt >= 6 ? 'SVC + LOGS' : 'PROXY SVC', x + 80, y + 98);
      }
    } else if (pad.id === 's0-gateway') {
      // Step 1+: Gateway HTTPRoute chassis
      if (sCnt >= 1) {
        ctx.fillStyle = '#10192a';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        drawRoundRect(ctx, x + 14, y + 40, w - 28, 56, 6); ctx.fill(); ctx.stroke();
      }
      // Step 2+: Live SSE wave
      if (sCnt >= 2) {
        ctx.strokeStyle = '#7ee8ff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (var sx = 0; sx <= 120; sx += 5) {
          var sy = y + 66 + Math.sin(anim * 4 + sx * 0.18) * 8;
          if (sx === 0) ctx.moveTo(x + 26 + sx, sy); else ctx.lineTo(x + 26 + sx, sy);
        }
        ctx.stroke();
      }
      // Step 3+: Metrics & Route LEDs
      if (sCnt >= 3) {
        ['ROUTE', 'SSE', '/METRICS'].forEach(function (lb, i) {
          ctx.fillStyle = sCnt >= 4 ? '#3ec483' : '#f09a2b';
          ctx.beginPath(); ctx.arc(x + w - 92 + i * 32, y + 52, 3, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#94a3b8';
          ctx.font = '700 7px JetBrains Mono, monospace';
          ctx.fillText(lb, x + w - 104 + i * 32, y + 88);
        });
      }
    }

    // Animated construction scanline sweep when a step just completed
    if (sweepFrac > 0 && sweepFrac < 1) {
      var sweepY = y + 36 + (h - 40) * sweepFrac;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.fillRect(x + 6, y + 36, w - 12, Math.max(0, sweepY - (y + 36)));
      ctx.fillStyle = '#7ee8ff';
      ctx.fillRect(x + 6, sweepY, w - 12, 2.5);
    }
  }

  function getBuildSweepFrac(padId, stepsDone, anim) {
    var rec = s0BuildAnim[padId];
    if (!rec) {
      s0BuildAnim[padId] = { lastSteps: stepsDone, sweepStart: -99 };
      return 0;
    }
    if (stepsDone > rec.lastSteps) {
      rec.lastSteps = stepsDone;
      rec.sweepStart = anim;
    } else if (stepsDone < rec.lastSteps) {
      rec.lastSteps = stepsDone;
      rec.sweepStart = -99;
    }
    var elapsed = anim - rec.sweepStart;
    if (elapsed >= 0 && elapsed <= 2.2) return elapsed / 2.2;
    return 0;
  }

  function drawAcademyPad(ctx, pad, world, pal, isNear, isNext, anim) {
    var entry = (world.academyBuild && world.academyBuild[pad.id]) || { steps: [], built: false };
    var stepsDone = (entry.steps || []).filter(Boolean).length;
    var totalSteps = (pad.steps && pad.steps.length) || 5;
    var built = !!entry.built;
    var light = isLightTheme();
    var pulse = 0.55 + Math.abs(Math.sin(anim * 3.2)) * 0.45;
    var sweepFrac = getBuildSweepFrac(pad.id, stepsDone, anim);

    ctx.save();
    if (!built) {
      ctx.fillStyle = light ? 'rgba(255,255,255,0.55)' : 'rgba(10, 19, 34, 0.72)';
      drawRoundRect(ctx, pad.x, pad.y, pad.w, pad.h, 8); ctx.fill();
      ctx.setLineDash([7, 5]);
      ctx.lineWidth = (isNear || isNext) ? 2.4 : 1.4;
      ctx.strokeStyle = (isNear || isNext) ? 'rgba(240, 154, 43, ' + pulse.toFixed(2) + ')' : (light ? 'rgba(71,85,105,0.6)' : 'rgba(148,163,184,0.5)');
      drawRoundRect(ctx, pad.x, pad.y, pad.w, pad.h, 8); ctx.stroke();
      ctx.setLineDash([]);

      if (stepsDone > 0) {
        drawS0Hardware(ctx, pad, anim, pal, stepsDone, totalSteps, sweepFrac);
      } else {
        ctx.strokeStyle = light ? 'rgba(37,99,235,0.6)' : 'rgba(56,189,248,0.6)';
        ctx.lineWidth = 2;
        var bl = 12;
        [[pad.x, pad.y, 1, 1], [pad.x + pad.w, pad.y, -1, 1], [pad.x, pad.y + pad.h, 1, -1], [pad.x + pad.w, pad.y + pad.h, -1, -1]].forEach(function (c) {
          ctx.beginPath();
          ctx.moveTo(c[0] + c[2] * bl, c[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(c[0], c[1] + c[3] * bl);
          ctx.stroke();
        });
        ctx.fillStyle = light ? 'rgba(37,99,235,0.18)' : 'rgba(56,189,248,0.16)';
        ctx.font = '700 56px Archivo, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(pad.num), pad.x + pad.w / 2, pad.y + pad.h / 2 + 22);
        ctx.textAlign = 'left';
      }

      var status = stepsDone > 0 ? 'BUILDING ' + stepsDone + '/' + totalSteps : 'CHALKED PAD';
      ctx.font = '700 12px JetBrains Mono, monospace';
      var sw = ctx.measureText(status).width + 12;
      ctx.fillStyle = stepsDone > 0 ? '#f09a2b' : (light ? '#cbd5e1' : '#243247');
      drawRoundRect(ctx, pad.x + pad.w / 2 - sw / 2, pad.y + pad.h - 24, sw, 18, 7); ctx.fill();
      ctx.fillStyle = stepsDone > 0 ? '#1a1206' : (light ? '#334155' : '#cbd5e1');
      ctx.textAlign = 'center';
      ctx.fillText(status, pad.x + pad.w / 2, pad.y + pad.h - 11);
      ctx.textAlign = 'left';
      if (stepsDone > 0) {
        ctx.fillStyle = 'rgba(148,163,184,0.3)';
        ctx.fillRect(pad.x + 14, pad.y + pad.h - 6, pad.w - 28, 3);
        ctx.fillStyle = '#f09a2b';
        ctx.fillRect(pad.x + 14, pad.y + pad.h - 6, (pad.w - 28) * (stepsDone / totalSteps), 3);
      }
    } else {
      drawS0Hardware(ctx, pad, anim, pal, totalSteps, totalSteps, sweepFrac);
      ctx.strokeStyle = isNear ? '#f09a2b' : 'rgba(62,196,131,0.7)';
      ctx.lineWidth = isNear ? 2.2 : 1.4;
      drawRoundRect(ctx, pad.x - 2, pad.y - 2, pad.w + 4, pad.h + 4, 9); ctx.stroke();
    }

    ctx.fillStyle = pal.plaqueBg;
    ctx.strokeStyle = (isNear || isNext) && !built ? '#f09a2b' : (built ? '#3ec483' : pal.plaqueBorder);
    ctx.lineWidth = isNear ? 1.8 : 1.1;
    drawRoundRect(ctx, pad.x + 6, pad.y + 6, pad.w - 12, 32, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = pal.plaqueText;
    ctx.font = '700 12px Archivo, sans-serif';
    ctx.fillText(pad.label, pad.x + 14, pad.y + 21);
    ctx.fillStyle = pal.plaqueSub;
    ctx.font = '12px JetBrains Mono, monospace';
    ctx.fillText(pad.sub, pad.x + 14, pad.y + 34);

    if (isNear) {
      var kbS = AIPE.State && AIPE.State.getKeybinds ? AIPE.State.getKeybinds() : { interact: 'KeyE' };
      var kLbl = AIPE.State && AIPE.State.formatKeyCode ? AIPE.State.formatKeyCode(kbS.interact) : 'E';
      ctx.fillStyle = '#f09a2b';
      ctx.font = '700 12px JetBrains Mono, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('[' + kLbl + '] ' + (built ? 'INSPECT' : 'BUILD'), pad.x + pad.w - 10, pad.y - 6);
      ctx.textAlign = 'left';
    } else if (isNext && !built) {
      ctx.fillStyle = 'rgba(240, 154, 43, ' + pulse.toFixed(2) + ')';
      ctx.font = '700 12px JetBrains Mono, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('BUILD NEXT', pad.x + pad.w - 10, pad.y - 6);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }

  function softRadialFill(ctx, x, y, r0, r1, col0, col1) {
    if (typeof ctx.createRadialGradient === 'function') {
      var gr = ctx.createRadialGradient(x, y, r0, x, y, r1);
      gr.addColorStop(0, col0);
      gr.addColorStop(1, col1);
      ctx.fillStyle = gr;
    } else {
      ctx.fillStyle = col0;
    }
  }

  function drawCozyLoftScene(ctx, world, pal, nearest, isIncident, anim, panic) {
    ensureFloorImages();
    if (floorImages.loftReady && floorImages.loft) {
      ctx.drawImage(floorImages.loft, 0, 0, W, H);
    } else {
      ctx.fillStyle = isLightTheme() ? '#efe6d8' : '#251e28';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = isLightTheme() ? '#e2d2bc' : '#352932';
      ctx.fillRect(20, 42, W - 40, H - 66);
    }

    var cozyDim = Math.max(0.15, 1 - panic * 0.85);
    var glowA = (0.22 + Math.sin(anim * 2.0) * 0.04) * cozyDim;
    [[198, 116, 92], [802, 73, 86], [890, 73, 86], [632, 518, 76]].forEach(function (lp) {
      softRadialFill(ctx, lp[0], lp[1], 6, lp[2], 'rgba(254, 240, 138, ' + glowA.toFixed(3) + ')', 'rgba(254, 240, 138, 0)');
      ctx.beginPath(); ctx.arc(lp[0], lp[1], lp[2], 0, Math.PI * 2); ctx.fill();
    });

    steamPuffs.forEach(function (sp) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (Math.max(0, sp.life * 0.32 * cozyDim)).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(sp.x, sp.y, 2.5 + (1.1 - sp.life) * 2.5, 0, Math.PI * 2); ctx.fill();
    });

    CONDUITS.forEach(function (pts, idx) {
      var u = (anim * (0.38 + panic * 0.45) + idx * 0.24) % 1;
      var pos = samplePolyline(pts, u);
      ctx.fillStyle = panic >= 0.36 ? 'rgba(248, 113, 113, 0.88)' : 'rgba(125, 211, 252, 0.82)';
      ctx.beginPath(); ctx.arc(pos.x, pos.y, 3.4, 0, Math.PI * 2); ctx.fill();
    });
  }

  function drawCozyStationPlaques(ctx, world, nearest, isIncident) {
    var kbS = AIPE.State && AIPE.State.getKeybinds ? AIPE.State.getKeybinds() : { interact: 'KeyE' };
    var kLbl = AIPE.State && AIPE.State.formatKeyCode ? AIPE.State.formatKeyCode(kbS.interact) : 'E';
    STATIONS.forEach(function (s) {
      var hasIssue = stationHasIssue(s.id, world);
      var isNear = nearest && nearest.id === s.id;
      var borderCol = (s.id === 'warroom' && isIncident)
        ? '#f87171'
        : (isNear ? '#fbbf24' : hasIssue ? '#f59e0b' : 'rgba(251, 191, 36, 0.32)');
      if (isNear) {
        ctx.save();
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        drawRoundRect(ctx, s.x - 4, s.y - 4, s.w + 8, s.h + 8, 12);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(22, 17, 23, 0.88)';
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = isNear ? 1.8 : 1.1;
      drawRoundRect(ctx, s.x + 8, s.y + 6, s.w - 16, 26, 8);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fdf6ec';
      ctx.font = '700 12px Archivo, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(s.label, s.x + 16, s.y + 23);
      if (isNear) {
        ctx.fillStyle = '#fbbf24';
        ctx.font = '700 12px JetBrains Mono, monospace';
        ctx.textAlign = 'right';
        ctx.fillText('[' + kLbl + '] OPEN', s.x + s.w - 16, s.y + 23);
        ctx.textAlign = 'left';
      }
    });
  }

  function drawPanicLightingPass(ctx, world, anim, panic, reduced) {
    var eraIdx = world.eraIdx || 0;
    if (panic > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = 'rgba(34, 14, 26, ' + (panic * 0.78).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();

      ctx.fillStyle = 'rgba(6, 3, 10, ' + (panic * 0.52).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);

      var scrGlow = 0.08 + panic * 0.28;
      softRadialFill(ctx, 112, 112, 8, 86, panic > 0.5 ? 'rgba(248, 113, 113, ' + scrGlow.toFixed(3) + ')' : 'rgba(125, 211, 252, ' + scrGlow.toFixed(3) + ')', 'rgba(0,0,0,0)');
      ctx.beginPath(); ctx.arc(112, 112, 86, 0, Math.PI * 2); ctx.fill();

      if (panic > 0.08) {
        var strobe = reduced ? 0.65 : (0.5 + 0.5 * Math.sin(anim * (3.5 + panic * 3.5)));
        softRadialFill(ctx, 138, 435, 10, 175, 'rgba(239, 68, 68, ' + ((0.22 + strobe * 0.34) * panic).toFixed(3) + ')', 'rgba(239, 68, 68, 0)');
        ctx.beginPath(); ctx.arc(138, 435, 175, 0, Math.PI * 2); ctx.fill();

        softRadialFill(ctx, 465, 128, 12, 165, 'rgba(239, 68, 68, ' + ((0.18 + strobe * 0.28) * panic).toFixed(3) + ')', 'rgba(239, 68, 68, 0)');
        ctx.beginPath(); ctx.arc(465, 128, 165, 0, Math.PI * 2); ctx.fill();
      }
    }

    [382, 438, 498, 554].forEach(function (rx, rk) {
      var gpu2Fault = rk === 1 && eraIdx >= 3 && !(world.topology && world.topology.gpu2Cordoned);
      var faultRk = gpu2Fault || (panic >= 0.36 && (rk === 1 || (panic >= 0.75 && rk === 2)));
      for (var row = 0; row < 4; row++) {
        var blink = reduced ? true : (Math.sin(anim * (4.8 + panic * 4) + rk * 1.4 + row * 0.9) > -0.15);
        ctx.fillStyle = faultRk ? (blink ? '#ff4d4d' : '#7f1d1d') : (blink ? '#6ee7b7' : '#7dd3fc');
        ctx.fillRect(rx + 18, 90 + row * 13, 6, 3);
        ctx.fillRect(rx + 30, 90 + row * 13, 6, 3);
      }
    });

    if (panic > 0.05) {
      softRadialFill(ctx, W / 2, H / 2, H * (0.45 - panic * 0.2), W * 0.65, 'rgba(0,0,0,0)', 'rgba(14, 2, 6, ' + (0.78 * panic).toFixed(3) + ')');
      ctx.fillRect(0, 0, W, H);
    }
  }

  function updateAndDrawVfx(ctx, dt, panic, reduced, inS0) {
    if (!inS0 && !reduced && Math.random() < dt * 4.2) {
      if (steamPuffs.length < 18) {
        steamPuffs.push({ x: 171 + (Math.random() - 0.5) * 4, y: 145, life: 1.1 });
        steamPuffs.push({ x: 775 + (Math.random() - 0.5) * 5, y: 158, life: 1.1 });
      }
    }
    for (var si = steamPuffs.length - 1; si >= 0; si--) {
      var sp = steamPuffs[si];
      sp.life -= dt;
      if (sp.life <= 0) { steamPuffs.splice(si, 1); continue; }
      sp.y -= 16 * dt;
      sp.x += Math.sin(animClock * 4 + si) * 6 * dt;
    }

    var cozyDim = Math.max(0.15, 1 - panic * 0.85);
    if (!reduced) {
      motes.forEach(function (m) {
        var mx = (m.x + animClock * m.vx + W) % W;
        var my = 30 + ((m.y + animClock * m.vy + 230) % 230);
        ctx.fillStyle = 'rgba(254, 240, 138, ' + (0.36 * cozyDim).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(mx, my, m.r, 0, Math.PI * 2); ctx.fill();
      });
    }

    if (celebrationWave > 0.01) {
      celebrationWave = Math.max(0, celebrationWave - dt * 0.7);
      ctx.strokeStyle = 'rgba(251, 191, 36, ' + (celebrationWave * 0.55).toFixed(3) + ')';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(794, 344, (1 - celebrationWave) * 440, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (var pi = particles.length - 1; pi >= 0; pi--) {
      var p = particles[pi];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(pi, 1); continue; }
      p.vy += 110 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.6, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }

    for (var ti = floatTexts.length - 1; ti >= 0; ti--) {
      var ft = floatTexts[ti];
      ft.life -= dt;
      if (ft.life <= 0) { floatTexts.splice(ti, 1); continue; }
      ft.y -= 26 * dt;
      ctx.globalAlpha = Math.min(1, ft.life);
      ctx.font = '800 13px Archivo, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#1e1620';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    }
  }

  function drawHumanCharacter(ctx, id, label, x, y, anim, badgeText, badgeSeverity, isPlayer, pal) {
    var ap = CHAR_APPEARANCE[id] || CHAR_APPEARANCE.player;
    var facing = (anim && anim.facing) || 'down';
    var isMoving = !!(anim && anim.isMoving);
    var walkCycle = (anim && anim.walkCycle) || 0;
    var idlePhase = (anim && anim.idlePhase) || 0;
    var pLvl = panicLevel;
    var speedMult = 1 + pLvl * 0.85;
    var hop = isMoving
      ? -Math.abs(Math.sin(walkCycle * speedMult)) * (3.6 + pLvl * 2.0)
      : Math.sin(idlePhase * speedMult) * (0.9 + pLvl * 0.8);
    var swing = isMoving ? Math.sin(walkCycle * speedMult) * 3.2 : 0;
    var armRaise = pLvl >= 0.75 ? -5 : 0;
    var isSide = facing === 'left' || facing === 'right';
    var dir = facing === 'left' ? -1 : 1;
    var blinkSeed = label.length * 0.7;
    var isBlink = pLvl < 0.36 && (((animClock + blinkSeed) % 3.8) > 3.66);

    ctx.save();

    if (isPlayer) {
      ctx.strokeStyle = pLvl >= 0.75 ? 'rgba(248, 113, 113, 0.7)' : 'rgba(251, 191, 36, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y + 14, 15, 6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(18, 10, 18, 0.42)';
    ctx.beginPath();
    ctx.ellipse(x, y + 14, 12.5, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = ap.jacket;
    ctx.beginPath(); ctx.arc(x - 10, y - 1 + hop + swing + armRaise, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 10, y - 1 + hop - swing + armRaise, 3.5, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = ap.jacket;
    ctx.strokeStyle = '#1e1b24';
    ctx.lineWidth = 1.6;
    drawRoundRect(ctx, x - 9, y - 9 + hop, 18, 17, 7);
    ctx.fill(); ctx.stroke();
    if (facing !== 'up') {
      ctx.fillStyle = ap.lanyard;
      ctx.fillRect(x - 1.5, y - 7 + hop, 3, 8);
    }

    var headY = y - 18 + hop;
    ctx.fillStyle = ap.skin;
    ctx.beginPath();
    ctx.arc(x, headY, 10.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (facing === 'up') {
      ctx.fillStyle = ap.hair;
      ctx.beginPath();
      ctx.arc(x, headY - 0.5, 11.0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = ap.hair;
      ctx.beginPath();
      ctx.arc(x, headY - 2, 11.0, Math.PI * 0.92, Math.PI * 2.08);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x - 2, headY - 11.5, 4, 2.4, -0.35, 0, Math.PI * 2);
      ctx.fill();

      if (ap.beard) {
        ctx.fillStyle = 'rgba(40, 26, 18, 0.32)';
        ctx.beginPath();
        ctx.arc(x + (isSide ? dir * 1.2 : 0), headY + 3.5, 5.2, 0.3, Math.PI - 0.3);
        ctx.fill();
      }

      if (pLvl < 0.75) {
        ctx.fillStyle = 'rgba(255, 148, 168, 0.55)';
        ctx.beginPath(); ctx.ellipse(x - 5.8, headY + 3, 2.4, 1.4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(x + 5.8, headY + 3, 2.4, 1.4, 0, 0, Math.PI * 2); ctx.fill();
      }

      var eyeOffset = isSide ? dir * 2.0 : 0;
      if (pLvl >= 0.75) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(x - 4 + eyeOffset, headY, 2.8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 4 + eyeOffset, headY, 2.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1e1b24';
        ctx.beginPath(); ctx.arc(x - 4 + eyeOffset, headY, 1.3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 4 + eyeOffset, headY, 1.3, 0, Math.PI * 2); ctx.fill();
        var swY = Math.sin(animClock * 6 + blinkSeed) * 1.5;
        ctx.fillStyle = '#7dd3fc';
        ctx.beginPath(); ctx.arc(x + 11, headY - 6 + swY, 2.2, 0, Math.PI * 2); ctx.fill();
      } else if (isBlink) {
        ctx.fillStyle = '#1e1b24';
        ctx.fillRect(x - 5.5 + eyeOffset, headY, 3.4, 1.4);
        ctx.fillRect(x + 2.1 + eyeOffset, headY, 3.4, 1.4);
      } else {
        ctx.fillStyle = '#1e1b24';
        ctx.beginPath(); ctx.arc(x - 4 + eyeOffset, headY, 1.9, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 4 + eyeOffset, headY, 1.9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(x - 4.5 + eyeOffset, headY - 0.6, 0.7, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 3.5 + eyeOffset, headY - 0.6, 0.7, 0, Math.PI * 2); ctx.fill();
        if (pLvl >= 0.36) {
          ctx.strokeStyle = '#1e1b24';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(x - 6 + eyeOffset, headY - 3.5); ctx.lineTo(x - 2 + eyeOffset, headY - 2.3);
          ctx.moveTo(x + 6 + eyeOffset, headY - 3.5); ctx.lineTo(x + 2 + eyeOffset, headY - 2.3);
          ctx.stroke();
        }
      }

      if (ap.glasses) {
        ctx.strokeStyle = '#93c5fd';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(x - 6.8 + eyeOffset, headY - 2.3, 5.2, 4.4);
        ctx.strokeRect(x + 1.6 + eyeOffset, headY - 2.3, 5.2, 4.4);
        ctx.beginPath(); ctx.moveTo(x - 1.6 + eyeOffset, headY); ctx.lineTo(x + 1.6 + eyeOffset, headY); ctx.stroke();
      }
    }

    ctx.font = '700 12px Archivo, sans-serif';
    var nameW = Math.max(46, ctx.measureText(label).width + 20);
    ctx.fillStyle = 'rgba(20, 14, 20, 0.88)';
    drawRoundRect(ctx, x - nameW / 2, y + 17, nameW, 18, 9);
    ctx.fill();
    ctx.fillStyle = ap.roleCol;
    ctx.beginPath(); ctx.arc(x - nameW / 2 + 8, y + 26, 2.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fdf6ec';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + 4, y + 30);

    if (badgeText) {
      var isCrit = badgeSeverity === 'crit' || pLvl >= 0.75;
      ctx.font = '700 12px JetBrains Mono, monospace';
      var bw = Math.max(30, ctx.measureText(badgeText).width + 16);
      var by = headY - 34;
      ctx.fillStyle = isCrit ? 'rgba(185, 28, 28, 0.95)' : 'rgba(255, 251, 245, 0.95)';
      ctx.strokeStyle = isCrit ? '#fecaca' : '#d97706';
      ctx.lineWidth = 1.4;
      drawRoundRect(ctx, x - bw / 2, by, bw, 21, 10);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = isCrit ? '#ffffff' : '#29201b';
      ctx.fillText(badgeText, x, by + 14.5);
    }

    ctx.textAlign = 'left';
    ctx.restore();
  }

  function frame(canvasEl, world, dtSec, hooks) {
    if (!canvasEl || !world) return;
    var nav = getNav();
    if (!nav) return;

    var dt = Math.min(0.1, Math.max(0, dtSec || 0.016));
    var inS0 = (world.eraIdx === 0);
    nav.stepFrame(world, dtSec, Object.assign({}, hooks || {}, { onFootstep: spawnFootstep }));
    updateFootsteps(dt);

    var activeIds = nav.getActiveNpcIds(world);
    var actMap = nav.ensureActors();
    var activeStations = nav.getActiveStations(world);
    var moveTarget = nav.getMoveTarget();
    var playerAnim = nav.getPlayerAnim();

    animClock += dt * (world.simSpeed || 1);

    var ctx = canvasEl.getContext && canvasEl.getContext('2d');
    if (!ctx) return;
    var dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    if (canvasEl.width !== W * dpr || canvasEl.height !== H * dpr) {
      canvasEl.width = W * dpr;
      canvasEl.height = H * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var m = world.metrics || {};
    var isIncident = !inS0 && !!(world.lockdown || (world.activeFaults && world.activeFaults.length > 0) || (m.burnRate || 0) >= 6 || (world.eraIdx || 0) >= 7);
    var targetPanic = computePanicLevel(world);
    panicLevel += (targetPanic - panicLevel) * Math.min(1, dt * 4.5);
    var pal = getPalette(isLightTheme());
    var nearest = nav.findNearestTarget(world);
    var reduced = isReducedMotion();

    // 1. Cozy Painted Loft Backdrop + Live Overlays (Stage 0 = bare cozy starter loft)
    if (inS0) {
      drawAcademyFloor(ctx, pal, world, animClock);
    } else {
      drawCozyLoftScene(ctx, world, pal, nearest, isIncident, animClock, panicLevel);
    }

    // 2. Soft fading footsteps on floor
    footsteps.forEach(function (fs) {
      var alpha = Math.max(0, Math.min(0.32, (fs.life / fs.maxLife) * 0.3));
      ctx.fillStyle = 'rgba(255, 240, 215, ' + alpha.toFixed(3) + ')';
      ctx.beginPath();
      ctx.ellipse(fs.x, fs.y, 4, 2, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // 3. Era 0 Foundation Pads
    var s0Prog = inS0 && AIPE.BeginnerGuide ? AIPE.BeginnerGuide.getStage0Progress(world) : null;
    if (inS0) {
      activeStations.forEach(function (s) {
        var isNextPad = !!(s0Prog && s0Prog.nextPad && s0Prog.nextPad.id === s.id);
        drawAcademyPad(ctx, s, world, pal, !!(nearest && nearest.id === s.id), isNextPad, animClock);
      });
    } else {
      drawPanicLightingPass(ctx, world, animClock, panicLevel, reduced);
      drawCozyStationPlaques(ctx, world, nearest, isIncident);
    }

    // 4. Click-to-Walk Destination Beacon + Smart Path Preview
    if (moveTarget) {
      if (moveTarget.path && moveTarget.path.length) {
        ctx.save();
        ctx.strokeStyle = 'rgba(240, 154, 43, 0.45)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(world.playerPos.x, world.playerPos.y + 14);
        for (var pi = 0; pi < moveTarget.path.length; pi++) {
          ctx.lineTo(moveTarget.path[pi].x, moveTarget.path[pi].y + 14);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      ctx.strokeStyle = 'rgba(240, 154, 43, 0.78)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(moveTarget.x, moveTarget.y + 14, 10 + Math.sin(animClock * 6) * 2.5, 4.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 6. Y-Sorted Articulated Walking Humans (Active NPCs + Player)
    var issues = inS0 ? [] : (m.issues || []);
    var renderQueue = [];
    activeIds.forEach(function (nid) {
      var a = actMap[nid];
      if (!a) return;
      var hasCrit = !inS0 && (issues.some(function (i) { return i.ownerNpc === nid && i.severity === 'crit'; }) ||
        (world.activeFaults || []).some(function (f) { return f.ownerNpc === nid; }));
      var isNearNpc = nearest && nearest.id === 'npc:' + nid;
      var kbN = AIPE.State && AIPE.State.getKeybinds ? AIPE.State.getKeybinds() : { interact: 'KeyE' };
      var nLbl = AIPE.State && AIPE.State.formatKeyCode ? AIPE.State.formatKeyCode(kbN.interact) : 'E';
      var callsignU = ((AIPE.State && AIPE.State.get().profile && AIPE.State.get().profile.playerName) || 'Alex').toUpperCase();
      var s0App = inS0 && world.stage0ApproachingNpc === nid;
      var eraApp = !inS0 && a.intercepting && world.interceptNpc && !world.interceptNpc.spoken;
      var s0New = inS0 && s0Prog && s0Prog.nextPad && s0Prog.nextPad.leadNpc === nid && nid !== 'maya';
      var badge = (eraApp || s0App) ? 'HEY ' + callsignU + '!' : a.intercepting ? 'TALK NOW!' : isNearNpc ? '[' + nLbl + '] TALK' : hasCrit ? '!' : (inS0 && s0Prog && s0Prog.builtCount === 0 && nid === 'maya' ? 'GUIDE' : (s0New ? 'NEW' : ''));
      renderQueue.push({
        id: nid,
        label: nid.toUpperCase(),
        x: a.x,
        y: a.y,
        anim: a,
        badge: badge,
        sev: (hasCrit || a.intercepting) ? 'crit' : 'warn',
        isPlayer: false
      });
    });

    var callsign = (AIPE.State && AIPE.State.get().profile && AIPE.State.get().profile.playerName) || 'Alex';
    renderQueue.push({
      id: 'player',
      label: callsign,
      x: world.playerPos.x,
      y: world.playerPos.y,
      anim: playerAnim,
      badge: '',
      sev: '',
      isPlayer: true
    });

    renderQueue.sort(function (a, b) { return a.y - b.y; });
    renderQueue.forEach(function (c) {
      drawHumanCharacter(ctx, c.id, c.label, c.x, c.y, c.anim, c.badge, c.sev, c.isPlayer, pal);
    });

    updateAndDrawVfx(ctx, dt, panicLevel, reduced, inS0);
  }

  function drawFoundationPreview(canvasEl, padId, world) {
    if (!canvasEl || !padId || !world || !AIPE.BeginnerGuide) return;
    var pad = AIPE.BeginnerGuide.getStage0Component(padId);
    if (!pad) return;
    var ctx = canvasEl.getContext && canvasEl.getContext('2d');
    if (!ctx) return;
    var cw = canvasEl.width || 160;
    var ch = canvasEl.height || 92;
    ctx.clearRect(0, 0, cw, ch);
    ctx.fillStyle = '#070c16';
    ctx.fillRect(0, 0, cw, ch);
    var pal = getPalette(isLightTheme());
    var sx = (cw - 14) / pad.w;
    var sy = (ch - 10) / pad.h;
    var sc = Math.min(sx, sy);
    var ox = (cw - pad.w * sc) / 2 - pad.x * sc;
    var oy = (ch - pad.h * sc) / 2 - pad.y * sc;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(sc, sc);
    drawAcademyPad(ctx, pad, world, pal, false, true, animClock);
    ctx.restore();
  }

  AIPE.WorldCanvas = {
    WIDTH: W,
    HEIGHT: H,
    STATIONS: STATIONS,
    getActiveStations: function (world) { var n = getNav(); return n ? n.getActiveStations(world) : STATIONS; },
    isStationSolid: function (s, world) { var n = getNav(); return n ? n.isStationSolid(s, world) : true; },
    ensurePlayerUnstuck: function (world) { var n = getNav(); return n ? n.ensurePlayerUnstuck(world) : false; },
    drawFoundationPreview: drawFoundationPreview,
    frame: frame,
    handleClick: function (lx, ly, world, hooks) { var n = getNav(); if (n) n.handleClick(lx, ly, world, hooks); },
    walkToTarget: function (targetId, world, hooks) { var n = getNav(); if (n) n.walkToTarget(targetId, world, hooks); },
    interactNearest: function (world, hooks) { var n = getNav(); return n ? n.interactNearest(world, hooks) : null; },
    findNearestTarget: function (world) { var n = getNav(); return n ? n.findNearestTarget(world) : null; },
    setKey: function (code, down) { var n = getNav(); if (n) n.setKey(code, down); },
    clearKeys: function () { var n = getNav(); if (n) n.clearKeys(); },
    getDebugState: function (world) { var n = getNav(); return n ? n.getDebugState(world) : {}; },
    computePanicLevel: computePanicLevel,
    getPanicTier: getPanicTier,
    triggerJuice: triggerJuice,
    getVfxDebugState: getVfxDebugState
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.WorldCanvas;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
