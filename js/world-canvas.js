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
    era1: null,
    era1Ready: false,
    era3: null,
    era3Ready: false,
    docker: null,
    dockerReady: false,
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

      var imgEra1 = new Image();
      imgEra1.onload = function () { floorImages.era1Ready = true; };
      imgEra1.src = 'assets/scenes/floor-cozy-era1.png';
      floorImages.era1 = imgEra1;

      var imgEra3 = new Image();
      imgEra3.onload = function () { floorImages.era3Ready = true; };
      imgEra3.src = 'assets/scenes/floor-cozy-era3.png';
      floorImages.era3 = imgEra3;

      var imgDocker = new Image();
      imgDocker.onload = function () { floorImages.dockerReady = true; };
      imgDocker.src = 'assets/scenes/prop-cozy-docker.png';
      floorImages.docker = imgDocker;
    } catch (e) {
      // ignore in headless environments
    }
  }

  var reducedMotionCached = null;

  function isReducedMotion() {
    if (reducedMotionCached !== null) return reducedMotionCached;
    try {
      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
        reducedMotionCached = !!(mq && mq.matches);
        if (mq && typeof mq.addEventListener === 'function') {
          mq.addEventListener('change', function (ev) { reducedMotionCached = !!(ev && ev.matches); });
        }
        return reducedMotionCached;
      }
    } catch (e) {
      // ignore
    }
    reducedMotionCached = false;
    return false;
  }

  var measureCache = {};
  var measureCacheCount = 0;

  function measureTextCached(ctx, text) {
    var s = String(text || '');
    var key = (ctx.font || '') + '|' + s;
    var cached = measureCache[key];
    if (cached !== undefined) return cached;
    var w = ctx.measureText(s).width;
    if (measureCacheCount >= 256) {
      measureCache = {};
      measureCacheCount = 0;
    }
    measureCache[key] = w;
    measureCacheCount += 1;
    return w;
  }

  var canvasSizeCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  var observedCanvases = typeof WeakSet === 'function' ? new WeakSet() : null;
  var sharedResizeObserver = null;

  function getCachedCanvasCssSize(canvasEl) {
    if (canvasSizeCache && observedCanvases && typeof ResizeObserver === 'function') {
      if (!observedCanvases.has(canvasEl)) {
        observedCanvases.add(canvasEl);
        if (!sharedResizeObserver) {
          sharedResizeObserver = new ResizeObserver(function (entries) {
            for (var i = 0; i < entries.length; i++) {
              var ent = entries[i];
              var el = ent.target;
              var cr = ent.contentRect;
              if (el && cr && cr.width > 0 && cr.height > 0) {
                canvasSizeCache.set(el, { w: cr.width, h: cr.height });
              }
            }
          });
        }
        try { sharedResizeObserver.observe(canvasEl); } catch (e) {}
      }
      var hit = canvasSizeCache.get(canvasEl);
      if (hit && hit.w > 0 && hit.h > 0) return hit;
    }
    var cw = (canvasEl.clientWidth && canvasEl.clientWidth > 0) ? canvasEl.clientWidth : W;
    var ch = (canvasEl.clientHeight && canvasEl.clientHeight > 0) ? canvasEl.clientHeight : H;
    if (canvasSizeCache && canvasEl.clientWidth > 0 && canvasEl.clientHeight > 0) {
      canvasSizeCache.set(canvasEl, { w: cw, h: ch });
    }
    return { w: cw, h: ch };
  }

  var floorOffscreenCache = {
    loft: { canvas: null, w: 0, h: 0 },
    era0: { canvas: null, w: 0, h: 0 },
    era1: { canvas: null, w: 0, h: 0 },
    era3: { canvas: null, w: 0, h: 0 }
  };

  function drawCachedFloorImage(ctx, kind, img, targetW, targetH) {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
      ctx.drawImage(img, 0, 0, W, H);
      return;
    }
    var rec = floorOffscreenCache[kind];
    var tw = Math.max(1, targetW || W);
    var th = Math.max(1, targetH || H);
    if (!rec.canvas || rec.w !== tw || rec.h !== th) {
      var off = document.createElement('canvas');
      off.width = tw;
      off.height = th;
      var octx = off.getContext && off.getContext('2d');
      if (!octx) {
        ctx.drawImage(img, 0, 0, W, H);
        return;
      }
      octx.drawImage(img, 0, 0, tw, th);
      rec.canvas = off;
      rec.w = tw;
      rec.h = th;
    }
    ctx.drawImage(rec.canvas, 0, 0, W, H);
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
      typeof document.documentElement.getAttribute === 'function' &&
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
    ctx.font = '700 8px "IBM Plex Mono", monospace';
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
          ctx.font = '700 8px "IBM Plex Mono", monospace';
          ctx.fillText(gpu2Fault ? 'XID 79' : gpu2Cordoned ? 'CORDON' : 'RACK-0' + (rk + 1), rx + 6, ry + 78);
        } else {
          // Reserved empty floor expansion bay
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(rx + 3, ry + 8, 44, 70);
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
          ctx.font = '700 8px "IBM Plex Mono", monospace';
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
    ctx.font = '700 10.5px "IBM Plex Sans", sans-serif';
    ctx.fillText(s.label, s.x + 14, s.y + 20);
    ctx.fillStyle = pal.plaqueSub;
    ctx.font = '9.5px "IBM Plex Mono", monospace';
    ctx.fillText(s.sub, s.x + 14, s.y + 30);

    if (isNear) {
      var kbS = AIPE.State && AIPE.State.getKeybinds ? AIPE.State.getKeybinds() : { interact: 'KeyE' };
      var kLbl = AIPE.State && AIPE.State.formatKeyCode ? AIPE.State.formatKeyCode(kbS.interact) : 'E';
      ctx.fillStyle = '#f09a2b';
      ctx.font = '700 9.5px "IBM Plex Mono", monospace';
      ctx.fillText('[' + kLbl + '] OPEN', s.x + s.w - 60, s.y + 20);
    }
    ctx.restore();
  }

  // ---- 3D Floor-Plane Perspective Geometry Helpers ----
  var ROOM_VP_X = W * 0.5;
  var ROOM_VP_Y = -5400;

  function makeFloorQuad(x, y, w, h, opts) {
    var o = opts || {};
    var topDrop = o.topDrop != null ? o.topDrop : 0;
    var botDrop = o.botDrop || 0;
    var yTop = y + h * topDrop;
    var yBot = y + h + botDrop;
    var cx = x + w * 0.5;
    var ratio = (yTop - ROOM_VP_Y) / Math.max(1, yBot - ROOM_VP_Y);
    return {
      tl: { x: ROOM_VP_X + (x - ROOM_VP_X) * ratio, y: yTop },
      tr: { x: ROOM_VP_X + (x + w - ROOM_VP_X) * ratio, y: yTop },
      br: { x: x + w, y: yBot },
      bl: { x: x, y: yBot },
      cx: cx,
      yTop: yTop,
      yBot: yBot
    };
  }

  function quadPt(q, u, v) {
    var topX = q.tl.x + (q.tr.x - q.tl.x) * u;
    var botX = q.bl.x + (q.br.x - q.bl.x) * u;
    return {
      x: topX + (botX - topX) * v,
      y: q.yTop + (q.yBot - q.yTop) * v
    };
  }

  function traceChamferQuad(ctx, q, cu, cv) {
    var u0 = cu != null ? cu : 0.03;
    var v0 = cv != null ? cv : 0.05;
    var pts = [
      quadPt(q, u0, 0),
      quadPt(q, 1 - u0, 0),
      quadPt(q, 1, v0),
      quadPt(q, 1, 1 - v0),
      quadPt(q, 1 - u0, 1),
      quadPt(q, u0, 1),
      quadPt(q, 0, 1 - v0),
      quadPt(q, 0, v0)
    ];
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  }

  function drawQuadCornerBrackets(ctx, q, fu, fv) {
    var u = fu != null ? fu : 0.10;
    var v = fv != null ? fv : 0.17;
    var corners = [
      [quadPt(q, u, 0), quadPt(q, 0, 0), quadPt(q, 0, v)],
      [quadPt(q, 1 - u, 0), quadPt(q, 1, 0), quadPt(q, 1, v)],
      [quadPt(q, 1, 1 - v), quadPt(q, 1, 1), quadPt(q, 1 - u, 1)],
      [quadPt(q, 0, 1 - v), quadPt(q, 0, 1), quadPt(q, u, 1)]
    ];
    corners.forEach(function (c) {
      ctx.beginPath();
      ctx.moveTo(c[0].x, c[0].y);
      ctx.lineTo(c[1].x, c[1].y);
      ctx.lineTo(c[2].x, c[2].y);
      ctx.stroke();
    });
  }

  function drawFloorPlaneText(ctx, q, u, v, text, font, fillStyle, scaleY) {
    var p = quadPt(q, u, v);
    var topMidX = (q.tl.x + q.tr.x) * 0.5;
    var botMidX = (q.bl.x + q.br.x) * 0.5;
    var shearX = (botMidX - topMidX) / Math.max(1, q.yBot - q.yTop);
    var sy = scaleY != null ? scaleY : 0.88;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (typeof ctx.transform === 'function') {
      ctx.transform(1, 0, shearX, sy, 0, 0);
    } else {
      ctx.scale(1, sy);
    }
    ctx.fillStyle = fillStyle;
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  function draw3DFloorSlab(ctx, q, opts) {
    var o = opts || {};
    var depth = o.depth != null ? o.depth : 5;
    // Cast contact shadow shifted down onto wood floor
    if (o.shadowFill) {
      ctx.save();
      ctx.translate(0, depth + 3);
      ctx.fillStyle = o.shadowFill;
      traceChamferQuad(ctx, q, 0.035, 0.06);
      ctx.fill();
      ctx.restore();
    }
    // Extruded 3D front bevel face
    if (depth > 0 && o.lipFill) {
      ctx.fillStyle = o.lipFill;
      ctx.beginPath();
      ctx.moveTo(q.bl.x, q.bl.y);
      ctx.lineTo(q.br.x, q.br.y);
      ctx.lineTo(q.br.x, q.br.y + depth);
      ctx.lineTo(q.bl.x, q.bl.y + depth);
      ctx.closePath();
      ctx.fill();
    }
    // Top perspective face
    traceChamferQuad(ctx, q, 0.035, 0.06);
    if (o.topFill0 && o.topFill1 && typeof ctx.createLinearGradient === 'function') {
      var gr = ctx.createLinearGradient(0, q.yTop, 0, q.yBot);
      gr.addColorStop(0, o.topFill0);
      gr.addColorStop(1, o.topFill1);
      ctx.fillStyle = gr;
    } else {
      ctx.fillStyle = o.topFill0 || 'rgba(28, 22, 26, 0.6)';
    }
    ctx.fill();
    if (o.stroke) {
      ctx.strokeStyle = o.stroke;
      ctx.lineWidth = o.lineWidth || 1.4;
      ctx.stroke();
    }
    // Subtle front-edge specular crease highlight
    if (o.highlight) {
      ctx.strokeStyle = o.highlight;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(q.bl.x + 4, q.bl.y - 0.5);
      ctx.lineTo(q.br.x - 4, q.br.y - 0.5);
      ctx.stroke();
    }
  }

  // ---- Era 0 (Ground Zero): empty blueprint loft that fills up as Foundations are initialized ----
  var STAGE0_CONDUITS = [
    { a: 's0-git', b: 's0-k8s-cp', pts: [242, 184, 326, 184] },
    { a: 's0-k8s-cp', b: 's0-k8s-worker', pts: [476, 176, 480, 176] },
    { a: 's0-git', b: 's0-docker', pts: [242, 232, 310, 296, 688, 376] },
    { a: 's0-docker', b: 's0-k8s-worker', pts: [740, 320, 740, 274, 556, 274, 556, 232] },
    { a: 's0-k8s-worker', b: 's0-gateway', pts: [556, 232, 556, 312, 296, 312, 296, 424, 266, 424] }
  ];

  var STAGE0_PAINT_ZONES = {
    's0-git': { img: 'era1', x: 8, y: 92, w: 244, h: 196 },
    's0-k8s-cp': { img: 'loft', x: 306, y: 14, w: 174, h: 276 },
    's0-k8s-worker': { img: 'loft', x: 480, y: 14, w: 180, h: 276 },
    's0-gateway': { img: 'loft', x: 0, y: 334, w: 280, h: 246 },
    's0-docker': { img: 'docker', x: 676, y: 308, w: 238, h: 176 }
  };

  function hasPaintedZoneImage(padId) {
    var z = STAGE0_PAINT_ZONES[padId];
    if (!z) return false;
    if (z.img === 'era1') return !!((floorImages.era1Ready && floorImages.era1) || (floorImages.loftReady && floorImages.loft));
    if (z.img === 'loft') return !!(floorImages.loftReady && floorImages.loft);
    if (z.img === 'docker') return !!(floorImages.dockerReady && floorImages.docker);
    return false;
  }

  function drawPaintedZoneCrop(ctx, zone, dx, dy, dw, dh, alpha, radius) {
    if (!zone) return false;
    var isDocker = zone.img === 'docker';
    var img = isDocker
      ? (floorImages.dockerReady ? floorImages.docker : null)
      : (zone.img === 'era1' && floorImages.era1Ready && floorImages.era1)
        ? floorImages.era1
        : (floorImages.loftReady ? floorImages.loft : null);
    if (!img) return false;
    var iw = img.naturalWidth || img.width || W;
    var ih = img.naturalHeight || img.height || H;
    ctx.save();
    ctx.globalAlpha = typeof alpha === 'number' ? alpha : 1;
    drawRoundRect(ctx, dx, dy, dw, dh, radius || 10);
    ctx.clip();
    if (!isDocker) {
      var sx = (zone.x / W) * iw;
      var sy = (zone.y / H) * ih;
      var sw = (zone.w / W) * iw;
      var sh = (zone.h / H) * ih;
      ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
    } else {
      ctx.drawImage(img, 0, 0, iw, ih, dx, dy, dw, dh);
    }
    ctx.restore();
    return true;
  }

  function s0Built(world, id) {
    var e = world && world.academyBuild && world.academyBuild[id];
    return !!(e && e.built);
  }

  function drawAcademyFloor(ctx, pal, world, anim, lightArg, targetW, targetH) {
    ensureFloorImages();
    var light = typeof lightArg === 'boolean' ? lightArg : isLightTheme();
    if (floorImages.era0Ready && floorImages.era0) {
      drawCachedFloorImage(ctx, 'era0', floorImages.era0, targetW, targetH);
    } else {
      ctx.fillStyle = light ? '#efe6d8' : '#261e26';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = light ? '#e6d8c4' : '#32262e';
      ctx.fillRect(20, 42, W - 40, H - 66);
    }

    ctx.fillStyle = light ? 'rgba(255, 250, 242, 0.88)' : 'rgba(28, 20, 24, 0.84)';
    ctx.strokeStyle = light ? 'rgba(146, 64, 14, 0.35)' : 'rgba(245, 198, 128, 0.35)';
    ctx.lineWidth = 1.2;
    drawRoundRect(ctx, W / 2 - 235, H - 46, 470, 22, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = light ? '#78350f' : '#fde68a';
    ctx.font = '700 12px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ERA 0: GROUND ZERO  ·  BUILD YOUR 5 AI FOUNDATIONS', W / 2, H - 31);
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
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = light ? 'rgba(146, 64, 14, 0.38)' : 'rgba(253, 215, 148, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pts[0], pts[1]);
        for (var i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
        ctx.stroke();
        ctx.setLineDash([]);
        var midPos = samplePolyline(pts, 0.5);
        var aheadPos = samplePolyline(pts, 0.54);
        var ang = Math.atan2(aheadPos.y - midPos.y, aheadPos.x - midPos.x);
        ctx.translate(midPos.x, midPos.y);
        ctx.rotate(ang);
        ctx.fillStyle = light ? 'rgba(146, 64, 14, 0.55)' : 'rgba(253, 215, 148, 0.65)';
        ctx.beginPath();
        ctx.moveTo(5, 0); ctx.lineTo(-4, -4); ctx.lineTo(-4, 4); ctx.closePath();
        ctx.fill();
        ctx.restore();
        return;
      }
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(44, 34, 42, 0.52)';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (var j = 2; j < pts.length; j += 2) ctx.lineTo(pts[j], pts[j + 1]);
      ctx.stroke();
      ctx.strokeStyle = '#5ee2a0';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (var k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]);
      ctx.stroke();
      ctx.restore();
      for (var p = 0; p < 2; p++) {
        var pos = samplePolyline(pts, (anim * 0.55 + idx * 0.19 + p * 0.5) % 1);
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  var s0BuildAnim = {};

  var COZY_ART = {
    ink: '#3a2d2f',
    shadow: 'rgba(46, 28, 22, 0.25)',
    woodTop: '#c99666',
    woodMid: '#b58052',
    woodEdge: '#8f5f3a',
    woodHi: 'rgba(255, 240, 214, 0.36)',
    rugCream: '#f1e1c9',
    rugTrim: '#d3a37c',
    matSlate: '#bac6d3',
    matBorder: '#7c8ca1',
    periwinkle: '#8c97ba',
    periwinkleBorder: '#636f94',
    tileBase: '#c6d1dc',
    tileLine: '#9fb0c2',
    tileLip: '#8d9eb2',
    rackTop: '#4c5c75',
    rackTopHi: '#627694',
    rackFront: '#2f3d52',
    rackSlot: '#1e2838',
    containerTop: '#6391ba',
    containerRib: '#7faad0',
    containerFront: '#466f94',
    consoleTop: '#c5d0de',
    consoleFront: '#96a5ba',
    screenGlass: '#d8eef8',
    screenMint: '#b7f5d8',
    screenCream: '#fef3c7',
    ledOk: '#5ee2a0',
    ledCyan: '#7dd3fc',
    ledWarn: '#fbbf24'
  };

  function drawCozyPadBase(ctx, pad, q, built, isNear, stepsDone, totalSteps, pulse) {
    var id = pad.id;
    var activeStroke = isNear
      ? '#f59e0b'
      : (built ? COZY_ART.ink : ('rgba(245, 158, 11, ' + pulse.toFixed(2) + ')'));

    // Soft warm cast shadow onto oak floor
    ctx.save();
    ctx.translate(2, 4);
    traceChamferQuad(ctx, q, 0.03, 0.05);
    ctx.fillStyle = COZY_ART.shadow;
    ctx.fill();
    ctx.restore();

    if (id === 's0-k8s-cp' || id === 's0-k8s-worker') {
      // Raised anti-static pale-slate server room tile floor (matches Era 1 GPU Server Aisle)
      draw3DFloorSlab(ctx, q, {
        depth: 3,
        shadowFill: null,
        lipFill: COZY_ART.tileLip,
        topFill0: '#d0dae5',
        topFill1: '#bfcbd8',
        stroke: activeStroke,
        lineWidth: isNear ? 2.0 : 1.5,
        highlight: 'rgba(255, 255, 255, 0.48)'
      });
      ctx.strokeStyle = COZY_ART.tileLine;
      ctx.lineWidth = 1;
      [0.25, 0.5, 0.75].forEach(function (u) {
        var t0 = quadPt(q, u, 0.04);
        var t1 = quadPt(q, u, 0.96);
        ctx.beginPath(); ctx.moveTo(t0.x, t0.y); ctx.lineTo(t1.x, t1.y); ctx.stroke();
      });
      [0.33, 0.67].forEach(function (v) {
        var s0 = quadPt(q, 0.03, v);
        var s1 = quadPt(q, 0.97, v);
        ctx.beginPath(); ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.stroke();
      });
    } else if (id === 's0-git') {
      // Warm cream woven rug with stitched inner border & side fringes (matches Era 1 Desk rug)
      traceChamferQuad(ctx, q, 0.03, 0.05);
      ctx.fillStyle = COZY_ART.rugCream;
      ctx.fill();
      ctx.strokeStyle = activeStroke;
      ctx.lineWidth = isNear ? 2.0 : 1.4;
      ctx.stroke();

      var i0 = quadPt(q, 0.05, 0.09);
      var i1 = quadPt(q, 0.95, 0.09);
      var i2 = quadPt(q, 0.95, 0.91);
      var i3 = quadPt(q, 0.05, 0.91);
      ctx.strokeStyle = COZY_ART.rugTrim;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(i0.x, i0.y); ctx.lineTo(i1.x, i1.y);
      ctx.lineTo(i2.x, i2.y); ctx.lineTo(i3.x, i3.y);
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = '#d7c3a6';
      ctx.lineWidth = 1.2;
      for (var fi = 1; fi <= 7; fi++) {
        var fv = fi / 8;
        var fl = quadPt(q, 0, fv);
        var fr = quadPt(q, 1, fv);
        ctx.beginPath();
        ctx.moveTo(fl.x - 4, fl.y); ctx.lineTo(fl.x, fl.y);
        ctx.moveTo(fr.x, fr.y); ctx.lineTo(fr.x + 4, fr.y);
        ctx.stroke();
      }
    } else if (id === 's0-docker') {
      // Cool workshop slate-canvas floor mat
      traceChamferQuad(ctx, q, 0.03, 0.05);
      ctx.fillStyle = COZY_ART.matSlate;
      ctx.fill();
      ctx.strokeStyle = activeStroke;
      ctx.lineWidth = isNear ? 2.0 : 1.4;
      ctx.stroke();

      var m0 = quadPt(q, 0.05, 0.09);
      var m1 = quadPt(q, 0.95, 0.09);
      var m2 = quadPt(q, 0.95, 0.91);
      var m3 = quadPt(q, 0.05, 0.91);
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = COZY_ART.matBorder;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(m0.x, m0.y); ctx.lineTo(m1.x, m1.y);
      ctx.lineTo(m2.x, m2.y); ctx.lineTo(m3.x, m3.y);
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else {
      // s0-gateway: Soft dusty-periwinkle woven rug (matches Era 1 Boardroom / War Room rugs)
      traceChamferQuad(ctx, q, 0.04, 0.06);
      ctx.fillStyle = COZY_ART.periwinkle;
      ctx.fill();
      ctx.strokeStyle = activeStroke;
      ctx.lineWidth = isNear ? 2.0 : 1.4;
      ctx.stroke();

      var g0 = quadPt(q, 0.05, 0.09);
      var g1 = quadPt(q, 0.95, 0.09);
      var g2 = quadPt(q, 0.95, 0.91);
      var g3 = quadPt(q, 0.05, 0.91);
      ctx.strokeStyle = COZY_ART.periwinkleBorder;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(g0.x, g0.y); ctx.lineTo(g1.x, g1.y);
      ctx.lineTo(g2.x, g2.y); ctx.lineTo(g3.x, g3.y);
      ctx.closePath();
      ctx.stroke();
    }

    if (built) {
      ctx.strokeStyle = isNear ? '#f59e0b' : 'rgba(62, 196, 131, 0.85)';
      ctx.lineWidth = 2.0;
      drawQuadCornerBrackets(ctx, q, 0.08, 0.14);
    } else {
      var stripPad = 10;
      var stripX0 = q.bl.x + stripPad;
      var stripW = Math.max(20, (q.br.x - q.bl.x) - stripPad * 2);
      var stripY = q.yBot + 1;
      ctx.fillStyle = 'rgba(58, 45, 47, 0.35)';
      ctx.fillRect(stripX0, stripY, stripW, 2.5);
      var frac = Math.max(0.08, stepsDone / totalSteps);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(stripX0, stripY, stripW * frac, 2.5);
    }
  }

  function drawCozyRackCabinet(ctx, rx, ry, rw, rh, opts) {
    var o = opts || {};
    // Cast shadow
    ctx.fillStyle = COZY_ART.shadow;
    drawRoundRect(ctx, rx + 2, ry + 4, rw, rh, 4);
    ctx.fill();

    // Front chassis
    ctx.fillStyle = COZY_ART.rackFront;
    drawRoundRect(ctx, rx, ry + 4, rw, rh - 4, 4);
    ctx.fill();

    // Top beveled lid
    ctx.fillStyle = COZY_ART.rackTop;
    drawRoundRect(ctx, rx, ry, rw, Math.min(12, rh * 0.22), 4);
    ctx.fill();
    ctx.fillStyle = COZY_ART.rackTopHi;
    ctx.fillRect(rx + 3, ry + 1.5, rw - 6, 2);

    // Ink outline
    ctx.strokeStyle = o.stroke || COZY_ART.ink;
    ctx.lineWidth = 1.4;
    drawRoundRect(ctx, rx, ry, rw, rh, 4);
    ctx.stroke();

    // Blade slots & LEDs
    var slots = o.slots || 4;
    var slotTop = ry + 11;
    var slotStep = Math.max(8, Math.floor((rh - 22) / slots));
    for (var sl = 0; sl < slots; sl++) {
      var sy = slotTop + sl * slotStep;
      ctx.fillStyle = COZY_ART.rackSlot;
      ctx.fillRect(rx + 4, sy, rw - 8, Math.max(5, slotStep - 3));
      ctx.fillStyle = o.ledColorFn ? o.ledColorFn(sl) : COZY_ART.ledOk;
      ctx.fillRect(rx + 6, sy + 1.5, 3.5, 2.5);
      ctx.fillStyle = o.barColor || COZY_ART.ledCyan;
      ctx.fillRect(rx + 12, sy + 1.5, Math.max(6, rw - 20), 2);
    }

    if (o.label) {
      ctx.fillStyle = o.labelColor || '#f1e1c9';
      ctx.font = '700 7.5px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(o.label, rx + rw / 2, ry + rh - 3.5);
      ctx.textAlign = 'left';
    }
  }

  function drawS0Hardware(ctx, pad, anim, pal, stepsDone, totalSteps, sweepFrac) {
    var x = pad.x;
    var y = pad.y - 20;
    var w = pad.w;
    var sCnt = typeof stepsDone === 'number' ? stepsDone : (pad.steps ? pad.steps.length : 5);
    var blink = Math.sin(anim * 5) > -0.1;

    if (pad.id === 's0-git') {
      // Step 1+: Cream notebook/blueprint sheet + REPO/SYNC stamp on the rug
      if (sCnt >= 1 && sCnt < 2) {
        ctx.fillStyle = '#fffaf0';
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 1.2;
        drawRoundRect(ctx, x + 28, y + 66, 56, 32, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#c4a98c';
        ctx.fillRect(x + 34, y + 74, 34, 2);
        ctx.fillRect(x + 34, y + 80, 26, 2);
      }
      // Step 2+: Honey-oak 3D studio desk + mechanical keyboard + cozy tan swivel chair
      if (sCnt >= 2) {
        ctx.fillStyle = COZY_ART.shadow;
        drawRoundRect(ctx, x + 16, y + 65, w - 30, 34, 6); ctx.fill();

        // Swivel chair tucked at front
        ctx.fillStyle = '#d4a982';
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(x + 86, y + 98, 9.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#b98962';
        drawRoundRect(ctx, x + 76, y + 102, 20, 6, 3); ctx.fill(); ctx.stroke();

        // Honey-oak desk top + 3D front bevel + right drawer unit
        ctx.fillStyle = COZY_ART.woodEdge;
        drawRoundRect(ctx, x + 14, y + 62, w - 28, 34, 6); ctx.fill();
        ctx.fillStyle = COZY_ART.woodTop;
        drawRoundRect(ctx, x + 14, y + 60, w - 28, 29, 6); ctx.fill();
        ctx.fillStyle = COZY_ART.woodHi;
        ctx.fillRect(x + 18, y + 62, w - 36, 2);
        ctx.fillStyle = COZY_ART.woodMid;
        ctx.fillRect(x + w - 42, y + 66, 22, 20);
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 1.4;
        drawRoundRect(ctx, x + 14, y + 60, w - 28, 36, 6); ctx.stroke();

        // Pale mechanical keyboard
        ctx.fillStyle = '#ede5da';
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 1.1;
        drawRoundRect(ctx, x + 60, y + 76, 48, 10, 2.5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#9e8c7a';
        ctx.fillRect(x + 64, y + 79, 40, 2);
        ctx.fillRect(x + 64, y + 82, 32, 2);
      }
      // Step 1+: Remote origin badge
      if (sCnt >= 1) {
        ctx.fillStyle = sCnt >= 5 ? '#dff7ea' : '#fef3c7';
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 1.2;
        drawRoundRect(ctx, x + w - 50, y + 76, 32, 13, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = sCnt >= 5 ? '#166534' : '#92400e';
        ctx.font = '700 7.5px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(sCnt >= 5 ? 'SYNC' : 'REPO', x + w - 34, y + 85.5);
        ctx.textAlign = 'left';
      }
      // Step 3+: Left monitor (mint code screen) + steaming coffee mug
      if (sCnt >= 3) {
        var mx0 = x + 24;
        ctx.fillStyle = '#434b5c';
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 1.3;
        drawRoundRect(ctx, mx0, y + 46, 62, 26, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = COZY_ART.screenMint;
        drawRoundRect(ctx, mx0 + 3, y + 49, 56, 20, 2.5); ctx.fill();
        ctx.fillStyle = '#1f6f54';
        for (var ln = 0; ln < 4; ln++) {
          ctx.fillRect(mx0 + 7, y + 52 + ln * 4, 14 + ((ln * 9 + Math.floor(anim * 3)) % 28), 2);
        }
        // Ceramic coffee mug + gentle steam curl
        ctx.fillStyle = '#fffdf8';
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.arc(x + 150, y + 66, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#6f472b';
        ctx.beginPath(); ctx.arc(x + 150, y + 66, 2.5, 0, Math.PI * 2); ctx.fill();
        var mugS = (anim * 10) % 7;
        ctx.strokeStyle = 'rgba(255, 250, 240, 0.65)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x + 149, y + 60 - mugS);
        ctx.lineTo(x + 151, y + 55 - mugS);
        ctx.stroke();
      }
      // Step 4+: Right monitor (cream Git graph) + warm brass desk lamp
      if (sCnt >= 4) {
        var mx1 = x + 94;
        ctx.fillStyle = '#434b5c';
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 1.3;
        drawRoundRect(ctx, mx1, y + 46, 60, 26, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = COZY_ART.screenCream;
        drawRoundRect(ctx, mx1 + 3, y + 49, 54, 20, 2.5); ctx.fill();
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(mx1 + 8, y + 64); ctx.lineTo(mx1 + 22, y + 57); ctx.lineTo(mx1 + 36, y + 61); ctx.lineTo(mx1 + 49, y + 53);
        ctx.stroke();
        ctx.fillStyle = '#d97706';
        [[8, 64], [22, 57], [36, 61], [49, 53]].forEach(function (pt) {
          ctx.beginPath(); ctx.arc(mx1 + pt[0], y + pt[1], 2.1, 0, Math.PI * 2); ctx.fill();
        });

        // Brass desk lamp + soft warm glow
        softRadialFill(ctx, x + w - 26, y + 56, 2, 24, 'rgba(254, 240, 138, 0.36)', 'rgba(254, 240, 138, 0)');
        ctx.beginPath(); ctx.arc(x + w - 26, y + 56, 24, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#d9a441';
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.arc(x + w - 24, y + 55, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      // Step 5+: Emerald sync LED
      if (sCnt >= 5) {
        ctx.fillStyle = COZY_ART.ledOk;
        ctx.beginPath(); ctx.arc(x + w - 22, y + 82, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    } else if (pad.id === 's0-docker') {
      // Step 1+: Cozy brass/slate Docker Engine packing unit
      if (sCnt >= 1) {
        ctx.fillStyle = COZY_ART.shadow;
        ctx.beginPath(); ctx.ellipse(x + 28, y + 80, 12, 10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#4c5c75';
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(x + 27, y + 76, 11.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#dbe4ee';
        ctx.beginPath(); ctx.arc(x + 27, y + 76, 7.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#3b4a61';
        ctx.lineWidth = 1.6;
        var ang = anim * 4;
        ctx.beginPath();
        ctx.moveTo(x + 27 + Math.cos(ang) * 6.5, y + 76 + Math.sin(ang) * 6.5);
        ctx.lineTo(x + 27 - Math.cos(ang) * 6.5, y + 76 - Math.sin(ang) * 6.5);
        ctx.moveTo(x + 27 + Math.cos(ang + Math.PI / 2) * 6.5, y + 76 + Math.sin(ang + Math.PI / 2) * 6.5);
        ctx.lineTo(x + 27 - Math.cos(ang + Math.PI / 2) * 6.5, y + 76 - Math.sin(ang + Math.PI / 2) * 6.5);
        ctx.stroke();
      }
      // Step 2+: 3D cozy cerulean shipping container hull
      if (sCnt >= 2) {
        var cx0 = x + 46;
        var cy0 = y + 48;
        var cw0 = w - 60;
        var ch0 = 52;
        if (sCnt < 3) {
          ctx.save();
          ctx.setLineDash([5, 4]);
          ctx.fillStyle = 'rgba(99, 145, 186, 0.30)';
          ctx.strokeStyle = COZY_ART.ink;
          ctx.lineWidth = 1.3;
          drawRoundRect(ctx, cx0, cy0, cw0, ch0, 5); ctx.fill(); ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        } else {
          ctx.fillStyle = COZY_ART.shadow;
          drawRoundRect(ctx, cx0 + 2, cy0 + 4, cw0, ch0, 5); ctx.fill();
          ctx.fillStyle = COZY_ART.containerFront;
          drawRoundRect(ctx, cx0, cy0 + 4, cw0, ch0 - 4, 5); ctx.fill();
          ctx.fillStyle = COZY_ART.containerTop;
          drawRoundRect(ctx, cx0, cy0, cw0, ch0 - 9, 5); ctx.fill();
          ctx.strokeStyle = COZY_ART.ink;
          ctx.lineWidth = 1.5;
          drawRoundRect(ctx, cx0, cy0, cw0, ch0, 5); ctx.stroke();
        }
      }
      // Step 3+: Corrugated roof ribs + front locking bars
      if (sCnt >= 3) {
        ctx.strokeStyle = COZY_ART.containerRib;
        ctx.lineWidth = 1.6;
        for (var cx = x + 56; cx < x + w - 24; cx += 11) {
          ctx.beginPath(); ctx.moveTo(cx, y + 51); ctx.lineTo(cx, y + 88); ctx.stroke();
        }
        ctx.fillStyle = '#d4e2ef';
        ctx.fillRect(x + 52, y + 92, 4, 6);
        ctx.fillRect(x + w - 26, y + 92, 4, 6);
      }
      // Step 4+: Curved hose + :8000 running badge
      if (sCnt >= 4) {
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(x + 37, y + 78);
        ctx.quadraticCurveTo(x + 41, y + 88, x + 47, y + 83);
        ctx.stroke();

        ctx.fillStyle = '#fffaf0';
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 1.1;
        drawRoundRect(ctx, x + 55, y + 57, 62, 16, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#1f2937';
        ctx.font = '700 8px "IBM Plex Mono", monospace';
        ctx.fillText(':8000 RUN', x + 60, y + 68);
      }
      // Step 5+: Health LED beacon
      if (sCnt >= 5) {
        ctx.fillStyle = blink ? COZY_ART.ledOk : '#236b48';
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(x + w - 24, y + 58, 3.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      // Step 6: Stenciled ghcr.io badge
      if (sCnt >= 6) {
        ctx.fillStyle = '#dff7ea';
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 1.1;
        drawRoundRect(ctx, x + 55, y + 75, 62, 14, 3.5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#166534';
        ctx.font = '700 7.5px "IBM Plex Mono", monospace';
        ctx.fillText('ghcr.io OK', x + 59, y + 85);
      }
    } else if (pad.id === 's0-k8s-cp') {
      // Step 4+: Curved Cilium CNI floor cables looping across tiles below racks
      if (sCnt >= 4) {
        var cableCore = sCnt >= 5 ? COZY_ART.ledOk : COZY_ART.ledCyan;
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(x + 32, y + 109);
        ctx.quadraticCurveTo(x + 55, y + 119, x + 78, y + 109);
        ctx.quadraticCurveTo(x + 101, y + 119, x + 124, y + 109);
        ctx.stroke();
        ctx.strokeStyle = cableCore;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      var mods = ['ETCD', 'API', 'SCHED'];
      mods.forEach(function (label, i) {
        var mx = x + 12 + i * 46;
        if (sCnt < 1) return;
        drawCozyRackCabinet(ctx, mx, y + 46, 40, 64, {
          slots: 4,
          stroke: (i === 1 && sCnt < 2) ? '#8c7a6b' : COZY_ART.ink,
          barColor: sCnt >= 5 ? COZY_ART.ledCyan : '#8ea2ba',
          ledColorFn: function (sl) {
            var ledOn = (i === 0 && sCnt >= 1) || (i === 1 && sCnt >= 2) || (i === 2 && sCnt >= 1);
            if (!ledOn) return '#4b5563';
            if (sCnt >= 5) return Math.sin(anim * 5 + i + sl) > -0.2 ? COZY_ART.ledOk : '#2b6f50';
            return COZY_ART.ledWarn;
          },
          label: label
        });
      });
    } else if (pad.id === 's0-k8s-worker') {
      // Step 2+: Curved floor power/join cable
      if (sCnt >= 2) {
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(x + 44, y + 104);
        ctx.quadraticCurveTo(x + w / 2, y + 117, x + w - 44, y + 104);
        ctx.stroke();
        ctx.strokeStyle = sCnt >= 5 ? COZY_ART.ledOk : COZY_ART.ledCyan;
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
      // Step 1+: Twin Era-1-style illustrated H100 server rack cabinets
      if (sCnt >= 1) {
        drawCozyRackCabinet(ctx, x + 14, y + 45, 60, 60, {
          slots: 4,
          barColor: sCnt >= 4 ? '#fde68a' : '#7dd3fc',
          ledColorFn: function (sl) {
            if (sCnt >= 3) return Math.sin(anim * 4.5 + sl) > -0.2 ? COZY_ART.ledOk : '#2b6f50';
            return COZY_ART.ledWarn;
          },
          label: sCnt >= 4 ? 'vLLM GPU' : 'GPU-VM'
        });
        drawCozyRackCabinet(ctx, x + 84, y + 45, 60, 60, {
          slots: 4,
          barColor: sCnt >= 5 ? '#7dd3fc' : '#64748b',
          ledColorFn: function (sl) {
            if (sCnt >= 5) return Math.sin(anim * 4.5 + sl + 2) > -0.2 ? COZY_ART.ledOk : '#2b6f50';
            if (sCnt >= 2) return COZY_ART.ledCyan;
            return '#4b5563';
          },
          label: sCnt >= 6 ? 'SVC OK' : (sCnt >= 5 ? 'PROXY' : 'KUBELET')
        });
      }
      // Step 2+: KUBELET cream badge pill when not yet replaced by SVC
      if (sCnt >= 2 && sCnt < 5) {
        ctx.fillStyle = '#fffaf0';
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 1;
        drawRoundRect(ctx, x + w / 2 - 26, y + 106, 52, 12, 3.5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#3a2d2f';
        ctx.font = '700 7px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('KUBELET', x + w / 2, y + 114.5);
        ctx.textAlign = 'left';
      }
    } else if (pad.id === 's0-gateway') {
      // Step 1+: Cozy War-Room-style curved pale-slate console + 3 angled screens + 2 tan chairs
      if (sCnt >= 1) {
        // Two cozy tan swivel chairs in front
        [x + 92, x + w - 92].forEach(function (cxp) {
          ctx.fillStyle = COZY_ART.shadow;
          ctx.beginPath(); ctx.arc(cxp + 1, y + 99, 8.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#d4a982';
          ctx.strokeStyle = COZY_ART.ink;
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(cxp, y + 96, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        });

        // Console desk shadow + 3D front bevel + top surface
        ctx.fillStyle = COZY_ART.shadow;
        drawRoundRect(ctx, x + 28, y + 70, w - 54, 24, 7); ctx.fill();
        ctx.fillStyle = COZY_ART.consoleFront;
        drawRoundRect(ctx, x + 26, y + 68, w - 52, 22, 7); ctx.fill();
        ctx.fillStyle = COZY_ART.consoleTop;
        drawRoundRect(ctx, x + 26, y + 65, w - 52, 18, 7); ctx.fill();
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 1.4;
        drawRoundRect(ctx, x + 26, y + 65, w - 52, 25, 7); ctx.stroke();

        // Three pale-blue angled monitor panels (echoing Era 1 War Room)
        [0, 1, 2].forEach(function (mi) {
          var mw = mi === 1 ? 74 : 56;
          var mx = mi === 0 ? (x + 28) : (mi === 1 ? (x + w / 2 - 37) : (x + w - 84));
          ctx.fillStyle = '#4c5c75';
          ctx.strokeStyle = COZY_ART.ink;
          ctx.lineWidth = 1.3;
          drawRoundRect(ctx, mx, y + 45, mw, 22, 4); ctx.fill(); ctx.stroke();
          ctx.fillStyle = COZY_ART.screenGlass;
          drawRoundRect(ctx, mx + 3, y + 48, mw - 6, 16, 2.5); ctx.fill();
        });
      }
      // Step 2+: Live SSE streaming wave on center screen
      if (sCnt >= 2) {
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        for (var sx = 0; sx <= 60; sx += 5) {
          var sy = y + 56 + Math.sin(anim * 4 + sx * 0.22) * 4.5;
          if (sx === 0) ctx.moveTo(x + w / 2 - 30 + sx, sy); else ctx.lineTo(x + w / 2 - 30 + sx, sy);
        }
        ctx.stroke();
      }
      // Step 3+: Left/right screen telemetry + console status pills
      if (sCnt >= 3) {
        ctx.fillStyle = '#166534';
        ctx.fillRect(x + 34, y + 52, 22, 2.5);
        ctx.fillRect(x + 34, y + 57, 34, 2.5);
        ctx.fillStyle = '#0369a1';
        ctx.fillRect(x + w - 76, y + 52, 28, 2.5);
        ctx.fillRect(x + w - 76, y + 57, 20, 2.5);

        ['ROUTE', 'SSE', '/METRICS'].forEach(function (lb, i) {
          var lx = x + w / 2 - 64 + i * 48;
          ctx.fillStyle = sCnt >= 4 ? COZY_ART.ledOk : COZY_ART.ledWarn;
          ctx.strokeStyle = COZY_ART.ink;
          ctx.lineWidth = 0.9;
          ctx.beginPath(); ctx.arc(lx, y + 73, 2.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = COZY_ART.ink;
          ctx.font = '700 7px "IBM Plex Mono", monospace';
          ctx.fillText(lb, lx + 5, y + 75.5);
        });
      }
      // Step 4+: Soft screen glow
      if (sCnt >= 4) {
        softRadialFill(ctx, x + w / 2, y + 60, 4, 48, 'rgba(125, 211, 252, 0.22)', 'rgba(125, 211, 252, 0)');
        ctx.beginPath(); ctx.arc(x + w / 2, y + 60, 48, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Animated construction scanline sweep when a step just completed
    if (sweepFrac > 0 && sweepFrac < 1) {
      var sweepTop = pad.y + 22;
      var sweepBot = pad.y + pad.h - 10;
      var sweepY = sweepTop + (sweepBot - sweepTop) * sweepFrac;
      ctx.fillStyle = 'rgba(254, 240, 138, 0.22)';
      ctx.fillRect(x + 6, sweepTop, w - 12, Math.max(0, sweepY - sweepTop));
      ctx.fillStyle = '#fde68a';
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

  function drawAcademyPad(ctx, pad, world, pal, isNear, isNext, anim, lightArg, interactLblArg) {
    var entry = (world.academyBuild && world.academyBuild[pad.id]) || { steps: [], built: false };
    var stepsDone = (entry.steps || []).filter(Boolean).length;
    var totalSteps = (pad.steps && pad.steps.length) || 5;
    var built = !!entry.built;
    var light = typeof lightArg === 'boolean' ? lightArg : isLightTheme();
    var pulse = 0.58 + Math.abs(Math.sin(anim * 3.2)) * 0.42;
    var sweepFrac = getBuildSweepFrac(pad.id, stepsDone, anim);
    var q = makeFloorQuad(pad.x, pad.y, pad.w, pad.h, { topDrop: 0, botDrop: 0 });

    ctx.save();
    if (!built && stepsDone === 0) {
      // Authentic 1-point perspective chalked zone directly over the hardwood planks
      traceChamferQuad(ctx, q, 0.03, 0.05);
      ctx.fillStyle = light ? 'rgba(120, 53, 15, 0.06)' : 'rgba(255, 248, 232, 0.08)';
      ctx.fill();

      // Double-stroke chalk outline (soft dust smudge + crisp dashed chalk line)
      traceChamferQuad(ctx, q, 0.03, 0.05);
      ctx.strokeStyle = (isNear || isNext)
        ? 'rgba(245, 158, 11, 0.20)'
        : (light ? 'rgba(120, 53, 15, 0.12)' : 'rgba(255, 245, 224, 0.14)');
      ctx.lineWidth = 3.5;
      ctx.stroke();

      ctx.setLineDash([8, 5]);
      ctx.lineWidth = (isNear || isNext) ? 2.0 : 1.6;
      ctx.strokeStyle = (isNear || isNext)
        ? 'rgba(245, 178, 84, ' + pulse.toFixed(2) + ')'
        : (light ? 'rgba(120, 53, 15, 0.54)' : 'rgba(255, 245, 224, 0.62)');
      ctx.stroke();
      ctx.setLineDash([]);

      // Perspective corner L-brackets
      ctx.strokeStyle = (isNear || isNext)
        ? '#f59e0b'
        : (light ? 'rgba(146, 64, 14, 0.72)' : 'rgba(253, 224, 158, 0.78)');
      ctx.lineWidth = 2.0;
      drawQuadCornerBrackets(ctx, q, 0.09, 0.16);

      // Flat floor stencil number ("01".."05") and "CHALKED SPOT"
      drawFloorPlaneText(
        ctx, q, 0.5, 0.54,
        '0' + pad.num,
        '800 32px "IBM Plex Sans", sans-serif',
        light ? 'rgba(120, 53, 15, 0.20)' : 'rgba(255, 244, 218, 0.20)',
        0.88
      );
      drawFloorPlaneText(
        ctx, q, 0.5, 0.84,
        'CHALKED SPOT',
        '700 9.5px "IBM Plex Mono", monospace',
        (isNear || isNext) ? (light ? '#92400e' : '#fde68a') : (light ? 'rgba(120, 53, 15, 0.72)' : 'rgba(255, 244, 218, 0.72)'),
        0.90
      );
    } else {
      ensureFloorImages();
      var pz = STAGE0_PAINT_ZONES[pad.id];
      if (pz && hasPaintedZoneImage(pad.id)) {
        var revealAlpha = built ? 1 : (0.45 + 0.50 * (stepsDone / totalSteps));
        drawPaintedZoneCrop(ctx, pz, pz.x, pz.y, pz.w, pz.h, revealAlpha, 12);
        if (sweepFrac > 0 && sweepFrac < 1) {
          var sTop = pz.y + 8;
          var sBot = pz.y + pz.h - 8;
          var sY = sTop + (sBot - sTop) * sweepFrac;
          ctx.fillStyle = 'rgba(254, 240, 138, 0.20)';
          ctx.fillRect(pz.x + 6, sTop, pz.w - 12, Math.max(0, sY - sTop));
          ctx.fillStyle = '#fde68a';
          ctx.fillRect(pz.x + 6, sY, pz.w - 12, 2.5);
        }
        ctx.strokeStyle = isNear ? '#f59e0b' : (built ? 'rgba(62, 196, 131, 0.72)' : 'rgba(245, 158, 11, ' + pulse.toFixed(2) + ')');
        ctx.lineWidth = isNear ? 2.0 : 1.6;
        drawQuadCornerBrackets(ctx, q, 0.08, 0.14);
      } else {
        // Headless/offline fallback: Cozy Floor Pad + Canvas 2D hardware
        drawCozyPadBase(ctx, pad, q, built, isNear, stepsDone, totalSteps, pulse);
        drawS0Hardware(ctx, pad, anim, pal, built ? totalSteps : stepsDone, totalSteps, sweepFrac);
      }

      if (!built) {
        var bStatus = 'BUILDING ' + stepsDone + '/' + totalSteps;
        ctx.font = '700 10.5px "IBM Plex Mono", monospace';
        var bsw = measureTextCached(ctx, bStatus) + 14;
        var bcx = (q.bl.x + q.br.x) * 0.5;
        ctx.fillStyle = '#f59e0b';
        drawRoundRect(ctx, bcx - bsw / 2, q.yBot - 18, bsw, 16, 6); ctx.fill();
        ctx.fillStyle = '#1f1612';
        ctx.textAlign = 'center';
        ctx.fillText(bStatus, bcx, q.yBot - 6.5);
        ctx.textAlign = 'left';
      }
    }

    // Single compact Header Pill anchored neatly at the top edge (with inline CTA badge)
    var titleText = pad.mapTitle || pad.shortName || pad.label;
    var roleText = pad.mapRole || pad.sub;
    var showCta = isNear || (isNext && !built);
    var ctaLbl = '';
    var ctaW = 0;
    if (showCta) {
      var kLbl = interactLblArg || (function () {
        var kbS = AIPE.State && AIPE.State.getKeybinds ? AIPE.State.getKeybinds() : { interact: 'KeyE' };
        return AIPE.State && AIPE.State.formatKeyCode ? AIPE.State.formatKeyCode(kbS.interact) : 'E';
      })();
      ctaLbl = isNear ? ('[' + kLbl + '] ' + (built ? 'INSPECT' : 'BUILD')) : 'NEXT';
      ctx.font = '700 9.5px "IBM Plex Mono", monospace';
      ctaW = measureTextCached(ctx, ctaLbl) + 10;
    }
    ctx.font = '700 11px "IBM Plex Sans", sans-serif';
    var tw = measureTextCached(ctx, titleText);
    ctx.font = '600 10px "IBM Plex Mono", monospace';
    var rw = measureTextCached(ctx, roleText);
    var topRowW = tw + 12 + (showCta ? ctaW + 8 : 0);
    var pillW = Math.min(pad.w + 26, Math.max(122, Math.max(topRowW, rw + 12) + 22));
    var pillX = (q.tl.x + q.tr.x) * 0.5 - pillW / 2;
    var pillY = Math.max(126, q.yTop - 10);

    ctx.fillStyle = light ? 'rgba(255, 252, 246, 0.94)' : 'rgba(18, 14, 20, 0.92)';
    ctx.strokeStyle = (isNear || isNext) && !built
      ? '#f59e0b'
      : (built ? '#3ec483' : (light ? 'rgba(146, 64, 14, 0.32)' : 'rgba(255, 244, 224, 0.24)'));
    ctx.lineWidth = isNear ? 1.8 : 1.1;
    drawRoundRect(ctx, pillX, pillY, pillW, 32, 8);
    ctx.fill(); ctx.stroke();

    // Matching status dot (unified with Era 1-7 station plaques)
    ctx.fillStyle = built ? '#3ec483' : ((isNear || isNext || stepsDone > 0) ? '#f59e0b' : 'rgba(255, 244, 224, 0.45)');
    ctx.beginPath();
    ctx.arc(pillX + 10, pillY + 11, 2.8, 0, Math.PI * 2);
    ctx.fill();

    if (showCta) {
      ctx.textAlign = 'left';
      ctx.fillStyle = light ? '#1f1916' : '#fdf6ec';
      ctx.font = '700 11px "IBM Plex Sans", sans-serif';
      ctx.fillText(titleText, pillX + 18, pillY + 14.5);

      var cxBadge = pillX + pillW - ctaW - 6;
      ctx.fillStyle = isNear ? '#f09a2b' : 'rgba(245, 158, 11, 0.18)';
      drawRoundRect(ctx, cxBadge, pillY + 4, ctaW, 14, 5);
      ctx.fill();
      if (!isNear) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.fillStyle = isNear ? '#171216' : (light ? '#92400e' : '#fde68a');
      ctx.font = '700 9.5px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(ctaLbl, cxBadge + ctaW / 2, pillY + 14);

      ctx.fillStyle = light ? '#92400e' : '#fcd38d';
      ctx.font = '600 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(roleText, pillX + 18, pillY + 27);
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = light ? '#1f1916' : '#fdf6ec';
      ctx.font = '700 11px "IBM Plex Sans", sans-serif';
      ctx.fillText(titleText, pillX + pillW / 2 + 4, pillY + 14.5);
      ctx.fillStyle = light ? '#92400e' : '#fcd38d';
      ctx.font = '600 10px "IBM Plex Mono", monospace';
      ctx.fillText(roleText, pillX + pillW / 2 + 4, pillY + 27);
    }

    ctx.textAlign = 'left';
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

  function selectLoftStage(world) {
    var eraIdx = (world && world.eraIdx) || 0;
    var hasIncident = !!(world && (world.lockdown || (world.activeFaults && world.activeFaults.length > 0)));
    if (eraIdx >= 7 || hasIncident || (world && world.freeExplore)) return 'loft';
    if (eraIdx >= 3) return 'era3';
    return 'era1';
  }

  function drawCozyLoftScene(ctx, world, pal, nearest, isIncident, anim, panic, lightArg, targetW, targetH) {
    ensureFloorImages();
    var stage = selectLoftStage(world);
    var stageImg = (stage === 'era1' && floorImages.era1Ready && floorImages.era1)
      ? { key: 'era1', img: floorImages.era1 }
      : (stage === 'era3' && floorImages.era3Ready && floorImages.era3)
        ? { key: 'era3', img: floorImages.era3 }
        : (floorImages.loftReady && floorImages.loft)
          ? { key: 'loft', img: floorImages.loft }
          : null;
    if (stageImg) {
      drawCachedFloorImage(ctx, stageImg.key, stageImg.img, targetW, targetH);
    } else {
      var light = typeof lightArg === 'boolean' ? lightArg : isLightTheme();
      ctx.fillStyle = light ? '#efe6d8' : '#251e28';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = light ? '#e2d2bc' : '#352932';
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

  var STATION_ROLES = {
    desk: 'Code & Shell',
    rack: 'Live Cluster Map',
    whiteboard: 'Blueprints & Math',
    warroom: 'Incidents & Drills',
    boardroom: 'Ship Era'
  };

  function drawCozyStationPlaques(ctx, world, nearest, isIncident, anim, reduced, interactLblArg) {
    var kLbl = interactLblArg || (function () {
      var kbS = AIPE.State && AIPE.State.getKeybinds ? AIPE.State.getKeybinds() : { interact: 'KeyE' };
      return AIPE.State && AIPE.State.formatKeyCode ? AIPE.State.formatKeyCode(kbS.interact) : 'E';
    })();
    var eraIdx = (world && world.eraIdx) || 0;
    var warroomActive = eraIdx >= 7 || isIncident || !!(world && (world.lockdown || (world.activeFaults && world.activeFaults.length > 0) || world.freeExplore));
    STATIONS.forEach(function (s) {
      if (s.id === 'warroom' && !warroomActive) return;
      var sLabel = (s.id === 'rack' && eraIdx < 3) ? 'STARTER LAB RACK' : s.label;
      var hasIssue = stationHasIssue(s.id, world);
      var isNear = !!(nearest && nearest.id === s.id);
      var isCritZone = s.id === 'warroom' && isIncident;
      var borderCol = isCritZone
        ? '#f87171'
        : (isNear ? '#fbbf24' : hasIssue ? '#f59e0b' : 'rgba(255, 244, 224, 0.34)');
      var fb = s.floorBox || s;
      var q = makeFloorQuad(fb.x, fb.y, fb.w, fb.h, { topDrop: 0, botDrop: 0 });

      ctx.save();
      if (isNear || hasIssue || isCritZone) {
        // Flat, floor-integrated translucent highlight so painted rugs & furniture stay crisp
        var critPulse = 0.09 + (reduced ? 0.03 : Math.abs(Math.sin((anim || 0) * 3.4)) * 0.06);
        traceChamferQuad(ctx, q, 0.03, 0.05);
        ctx.fillStyle = isCritZone
          ? ('rgba(232, 89, 80, ' + critPulse.toFixed(3) + ')')
          : (isNear ? 'rgba(240, 154, 43, 0.11)' : 'rgba(240, 154, 43, 0.06)');
        ctx.fill();
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = isNear ? 1.8 : 1.2;
        ctx.stroke();

        ctx.strokeStyle = isCritZone ? '#fecaca' : '#fbbf24';
        ctx.lineWidth = isNear ? 2.0 : 1.5;
        drawQuadCornerBrackets(ctx, q, 0.08, 0.14);

        if (isNear && typeof s.standX === 'number' && typeof s.standY === 'number') {
          ctx.strokeStyle = isCritZone ? 'rgba(248, 113, 113, 0.6)' : 'rgba(251, 191, 36, 0.58)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(s.standX, s.standY + 12, 13, 5, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else {
        // Calm idle footprint: subtle perspective corner brackets only
        ctx.strokeStyle = 'rgba(255, 244, 224, 0.28)';
        ctx.lineWidth = 1.4;
        drawQuadCornerBrackets(ctx, q, 0.08, 0.14);
      }

      // Grounded compact nameplate pill anchored along the front edge (never blocks screens/racks)
      var roleText = (s.id === 'rack' && eraIdx < 3) ? 'Local Cluster' : (STATION_ROLES[s.id] || '');
      var openLbl = '[' + kLbl + '] OPEN';
      ctx.font = '700 11px "IBM Plex Sans", sans-serif';
      var lblW = measureTextCached(ctx, sLabel);
      ctx.font = '600 10.5px "IBM Plex Mono", monospace';
      var roleW = roleText ? measureTextCached(ctx, roleText) : 0;
      var badgeW = isNear ? (measureTextCached(ctx, openLbl) + 12) : 0;
      var plateW = Math.max(lblW + (isNear ? badgeW + 10 : 0), roleW) + 28;
      var plateH = roleText ? 32 : 22;
      var qcx = (q.bl.x + q.br.x) * 0.5;
      var px = Math.max(24, Math.min(W - plateW - 24, qcx - plateW / 2));
      var py = Math.min(H - plateH - 12, q.yBot + 4);

      ctx.fillStyle = 'rgba(18, 14, 20, 0.90)';
      ctx.strokeStyle = isCritZone ? '#f87171' : (isNear ? '#fbbf24' : hasIssue ? '#f59e0b' : 'rgba(255, 244, 224, 0.22)');
      ctx.lineWidth = isNear ? 1.6 : 1.0;
      drawRoundRect(ctx, px, py, plateW, plateH, 8);
      ctx.fill(); ctx.stroke();

      ctx.fillStyle = isCritZone ? '#f87171' : (hasIssue ? '#f59e0b' : '#3ec483');
      ctx.beginPath();
      ctx.arc(px + 10, py + 11, 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fdf6ec';
      ctx.font = '700 11px "IBM Plex Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(sLabel, px + 18, py + 14.5);

      if (isNear) {
        var bx = px + plateW - badgeW - 6;
        ctx.fillStyle = isCritZone ? '#f87171' : '#f09a2b';
        drawRoundRect(ctx, bx, py + 4, badgeW, 14, 5);
        ctx.fill();
        ctx.fillStyle = '#171216';
        ctx.font = '700 9.5px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(openLbl, bx + badgeW / 2, py + 14);
        ctx.textAlign = 'left';
      }

      if (roleText) {
        ctx.fillStyle = '#fcd38d';
        ctx.font = '600 10.5px "IBM Plex Mono", monospace';
        ctx.fillText(roleText, px + 18, py + 27);
      }
      ctx.restore();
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

    var rackXs = eraIdx >= 3 ? [382, 438, 498, 554] : [456];
    rackXs.forEach(function (rx, rk) {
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
      ctx.font = '800 13px "IBM Plex Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#1e1620';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    }
  }

  // The player's character and name tag as last drawn, in Floor units.
  var playerBounds = null;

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

    ctx.font = '700 12px "IBM Plex Sans", sans-serif';
    var nameW = Math.max(46, measureTextCached(ctx, label) + 20);
    if (isPlayer) playerBounds = { left: x - nameW / 2, right: x + nameW / 2, top: y - 38, bottom: y + 35 };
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
      ctx.font = '700 12px "IBM Plex Mono", monospace';
      var bw = Math.max(30, measureTextCached(ctx, badgeText) + 16);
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

    var ctx = canvasEl.getContext && (canvasEl.getContext('2d', { alpha: false }) || canvasEl.getContext('2d'));
    if (!ctx) return;
    var rawDpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    var cssSize = getCachedCanvasCssSize(canvasEl);
    var cssW = cssSize.w;
    var cssH = cssSize.h;
    var dpr = rawDpr > 1 ? Math.min(rawDpr, 1.5) : 1;
    if (dpr > 1 && cssW * dpr * cssH * dpr > 1920 * 1080) {
      dpr = Math.max(1, Math.sqrt((1920 * 1080) / Math.max(1, cssW * cssH)));
    }
    var targetW = Math.round(cssW * dpr);
    var targetH = Math.round(cssH * dpr);
    if (canvasEl.width !== targetW || canvasEl.height !== targetH) {
      canvasEl.width = targetW;
      canvasEl.height = targetH;
    }
    ctx.setTransform(targetW / W, 0, 0, targetH / H, 0, 0);

    var m = world.metrics || {};
    var isIncident = !inS0 && !!(world.lockdown || (world.activeFaults && world.activeFaults.length > 0) || (m.burnRate || 0) >= 6 || (world.eraIdx || 0) >= 7);
    var targetPanic = computePanicLevel(world);
    panicLevel += (targetPanic - panicLevel) * Math.min(1, dt * 4.5);
    var light = isLightTheme();
    var pal = getPalette(light);
    var nearest = nav.findNearestTarget(world);
    var reduced = isReducedMotion();
    var kbNow = AIPE.State && AIPE.State.getKeybinds ? AIPE.State.getKeybinds() : { interact: 'KeyE' };
    var interactLbl = AIPE.State && AIPE.State.formatKeyCode ? AIPE.State.formatKeyCode(kbNow.interact) : 'E';
    var stState = AIPE.State && AIPE.State.get ? AIPE.State.get() : null;
    var callsign = (stState && stState.profile && stState.profile.playerName) || 'Alex';
    var callsignU = callsign.toUpperCase();

    // 1. Cozy Painted Loft Backdrop + Live Overlays (Stage 0 = bare cozy starter loft)
    if (inS0) {
      drawAcademyFloor(ctx, pal, world, animClock, light, targetW, targetH);
    } else {
      drawCozyLoftScene(ctx, world, pal, nearest, isIncident, animClock, panicLevel, light, targetW, targetH);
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
        drawAcademyPad(ctx, s, world, pal, !!(nearest && nearest.id === s.id), isNextPad, animClock, light, interactLbl);
      });
    } else {
      drawPanicLightingPass(ctx, world, animClock, panicLevel, reduced);
      drawCozyStationPlaques(ctx, world, nearest, isIncident, animClock, reduced, interactLbl);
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
      var s0App = inS0 && world.stage0ApproachingNpc === nid;
      var eraApp = !inS0 && a.intercepting && world.interceptNpc && !world.interceptNpc.spoken;
      var s0New = inS0 && s0Prog && s0Prog.nextPad && s0Prog.nextPad.leadNpc === nid && nid !== 'maya';
      var badge = (eraApp || s0App) ? 'HEY ' + callsignU + '!' : a.intercepting ? 'TALK NOW!' : isNearNpc ? '[' + interactLbl + '] TALK' : hasCrit ? '!' : (inS0 && s0Prog && s0Prog.builtCount === 0 && nid === 'maya' ? 'GUIDE' : (s0New ? 'NEW' : ''));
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
    ensureFloorImages();
    var cw = canvasEl.width || 180;
    var ch = canvasEl.height || 100;
    ctx.clearRect(0, 0, cw, ch);
    var pz = STAGE0_PAINT_ZONES[padId];
    var entry = (world.academyBuild && world.academyBuild[padId]) || { steps: [], built: false };
    var stepsDone = (entry.steps || []).filter(Boolean).length;
    var totalSteps = (pad.steps && pad.steps.length) || 5;
    if (pz && hasPaintedZoneImage(padId)) {
      ctx.fillStyle = '#251e28';
      ctx.fillRect(0, 0, cw, ch);
      var alpha = entry.built ? 1 : (0.35 + 0.60 * (stepsDone / totalSteps));
      drawPaintedZoneCrop(ctx, pz, 0, 0, cw, ch, alpha, 4);
      drawPreviewBadge(ctx, 6, ch - 20, cw - 12, entry.built ? 'ONLINE (' + totalSteps + '/' + totalSteps + ')' : ('STEP ' + stepsDone + '/' + totalSteps), !!entry.built, !entry.built);
      return;
    }
    ctx.fillStyle = '#d4a678';
    ctx.fillRect(0, 0, cw, ch);
    ctx.strokeStyle = 'rgba(120, 74, 42, 0.18)';
    ctx.lineWidth = 1;
    for (var py = 14; py < ch; py += 14) {
      ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(cw, py); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(46, 28, 22, 0.14)';
    ctx.fillRect(0, 0, cw, 6);
    var pal = getPalette(isLightTheme());
    var sx = (cw - 22) / pad.w;
    var sy = (ch - 26) / pad.h;
    var sc = Math.min(sx, sy);
    var ox = (cw - pad.w * sc) / 2 - pad.x * sc;
    var oy = (ch - pad.h * sc) / 2 - pad.y * sc + 5;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(sc, sc);
    drawAcademyPad(ctx, pad, world, pal, false, true, animClock);
    ctx.restore();
  }

  function drawPreviewBadge(ctx, x, y, w, text, ok, warn) {
    ctx.fillStyle = ok ? '#dff7ea' : (warn ? '#fef3c7' : '#fee2e2');
    ctx.strokeStyle = COZY_ART.ink;
    ctx.lineWidth = 1;
    drawRoundRect(ctx, x, y, w, 14, 3.5);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = ok ? '#166534' : (warn ? '#92400e' : '#991b1b');
    ctx.font = '700 7.5px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(text, x + w / 2, y + 10);
    ctx.textAlign = 'left';
  }

  function drawEraComponentPreview(canvasEl, world, focusFile) {
    if (!canvasEl || !world) return;
    var ctx = canvasEl.getContext && canvasEl.getContext('2d');
    if (!ctx) return;
    ensureFloorImages();
    var cw = canvasEl.width || 180;
    var ch = canvasEl.height || 100;
    ctx.clearRect(0, 0, cw, ch);

    var sim = AIPE.WorldSim;
    var filesMap = world.workingFiles || world.files || {};
    var kv = (sim && sim.parseKeyValues && focusFile) ? sim.parseKeyValues(filesMap[focusFile] || '') : {};
    var f = focusFile || 'apps/proxy/Dockerfile';
    var anim = animClock;
    var blink = Math.sin(anim * 5) > -0.1;

    var eraZoneMap = {
      'Makefile': STAGE0_PAINT_ZONES['s0-git'],
      'apps/proxy/Dockerfile': STAGE0_PAINT_ZONES['s0-docker'],
      'platform/k8s/deployment.yaml': { img: 'loft', x: 306, y: 14, w: 354, h: 276 },
      'platform/terraform/main.tf': { img: 'loft', x: 306, y: 14, w: 354, h: 276 },
      'platform/gpu/fleet.yaml': { img: 'loft', x: 306, y: 14, w: 354, h: 276 },
      'platform/train/kueue-mlflow.yaml': { img: 'loft', x: 306, y: 14, w: 354, h: 276 },
      'platform/llmops/gateway.yaml': STAGE0_PAINT_ZONES['s0-gateway'],
      'platform/rag/retrieval.yaml': STAGE0_PAINT_ZONES['s0-gateway'],
      'platform/ops/governance.yaml': STAGE0_PAINT_ZONES['s0-gateway'],
      'platform/gateway/timeouts.yaml': STAGE0_PAINT_ZONES['s0-gateway']
    };
    var eraPz = eraZoneMap[f];
    var paintedBg = false;
    if (eraPz && ((eraPz.img === 'loft' && floorImages.loftReady && floorImages.loft) || (eraPz.img === 'docker' && floorImages.dockerReady && floorImages.docker))) {
      paintedBg = drawPaintedZoneCrop(ctx, eraPz, 0, 0, cw, ch, 1, 4);
      ctx.fillStyle = 'rgba(18, 14, 20, 0.22)';
      ctx.fillRect(0, 0, cw, ch);
    }
    if (!paintedBg) {
      ctx.fillStyle = '#d4a678';
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = 'rgba(120, 74, 42, 0.18)';
      ctx.lineWidth = 1;
      for (var py = 14; py < ch; py += 14) {
        ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(cw, py); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(46, 28, 22, 0.14)';
      ctx.fillRect(0, 0, cw, 6);
    }

    if (f === 'apps/proxy/Dockerfile') {
      if (!paintedBg) {
        // Cerulean shipping container fallback
        ctx.fillStyle = COZY_ART.shadow;
        drawRoundRect(ctx, 18, 22, 114, 58, 5); ctx.fill();
        ctx.fillStyle = COZY_ART.containerFront;
        drawRoundRect(ctx, 16, 20, 114, 56, 5); ctx.fill();
        ctx.fillStyle = COZY_ART.containerTop;
        drawRoundRect(ctx, 16, 16, 114, 48, 5); ctx.fill();
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 1.5;
        drawRoundRect(ctx, 16, 16, 114, 60, 5); ctx.stroke();
        ctx.strokeStyle = COZY_ART.containerRib;
        ctx.lineWidth = 1.6;
        for (var rx = 28; rx < 118; rx += 12) {
          ctx.beginPath(); ctx.moveTo(rx, 20); ctx.lineTo(rx, 58); ctx.stroke();
        }
      }
      var execOk = kv.ENTRYPOINT_FORM === 'exec';
      var nonRoot = kv.RUN_USER && kv.RUN_USER !== 'root';
      var fdOk = (parseInt(kv.NOFILE_SOFT_LIMIT, 10) || 0) >= 65536;
      // Animated SIGTERM signal pulse into PID 1
      var sigX = 136 + ((anim * 22) % 24);
      ctx.fillStyle = execOk ? COZY_ART.ledOk : COZY_ART.ledErr;
      ctx.beginPath(); ctx.arc(execOk ? sigX : 138, 36, 3.5, 0, Math.PI * 2); ctx.fill();
      drawPreviewBadge(ctx, 10, 12, 56, execOk ? 'PID1:EXEC' : 'PID1:SH!', execOk, false);
      drawPreviewBadge(ctx, 70, 12, 52, nonRoot ? 'UID10001' : 'ROOT!', nonRoot, false);
      drawPreviewBadge(ctx, 10, 76, 68, fdOk ? 'FD:65536' : 'FD:1024!', fdOk, false);
      drawPreviewBadge(ctx, 126, 76, 46, (parseInt(kv.SSE_KEEPALIVE_SEC, 10) || 0) > 0 ? 'SSE:15s' : 'SSE:0s', (parseInt(kv.SSE_KEEPALIVE_SEC, 10) || 0) > 0, true);
    } else if (f === 'Makefile' || f === 'platform/terraform/main.tf') {
      if (!paintedBg) {
        ctx.fillStyle = COZY_ART.shadow;
        drawRoundRect(ctx, 18, 30, 144, 52, 6); ctx.fill();
        ctx.fillStyle = COZY_ART.woodEdge;
        drawRoundRect(ctx, 16, 28, 144, 50, 6); ctx.fill();
        ctx.fillStyle = COZY_ART.woodTop;
        drawRoundRect(ctx, 16, 26, 144, 44, 6); ctx.fill();
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 1.4;
        drawRoundRect(ctx, 16, 26, 144, 52, 6); ctx.stroke();
      }
      if (f === 'Makefile') {
        var mkOk = kv.REBUILD_CMD === 'make-down-up';
        var vmOk = kv.CLOUD_VM === 'full-vm';
        var billOk = (parseFloat(kv.BILLING_ALERT_EUR) || 0) > 0;
        drawPreviewBadge(ctx, 12, 12, 66, mkOk ? 'MAKE:UP' : 'MANUAL', mkOk, false);
        drawPreviewBadge(ctx, 102, 12, 66, vmOk ? 'FULL-VM' : 'CONT-VM', vmOk, false);
        drawPreviewBadge(ctx, 12, 76, 80, billOk ? 'ALERT:' + kv.BILLING_ALERT_EUR + 'E' : 'NO CAP!', billOk, true);
      } else {
        drawPreviewBadge(ctx, 12, 12, 76, String(kv.gpu_pool_instance_type || 'g6.12x'), true, false);
        drawPreviewBadge(ctx, 112, 12, 56, 'MIN:' + (kv.gpu_pool_min_size || 0), (parseInt(kv.gpu_pool_min_size, 10) || 0) >= 1, true);
        drawPreviewBadge(ctx, 12, 76, 70, String(kv.gpu_pool_capacity_type || 'on-demand'), kv.gpu_pool_capacity_type === 'on-demand', true);
      }
    } else if (f === 'platform/k8s/deployment.yaml' || f === 'platform/gpu/fleet.yaml' || f === 'platform/train/kueue-mlflow.yaml') {
      var isGpu = f === 'platform/gpu/fleet.yaml';
      var isTrn = f === 'platform/train/kueue-mlflow.yaml';
      var okA = isGpu ? (kv.gpu_isolation === 'mig' || kv.gpu_isolation === 'whole') : isTrn ? (kv.queue_scheduler === 'kueue-gang') : ((parseInt(kv.cpu_limit_cores, 10) || 1) >= (parseInt(kv.proxy_workers, 10) || 8));
      var okB = isGpu ? (kv.routing_pool === 'llmd-kv-aware') : isTrn ? (kv.chat_template_pin === 'mlflow-sha-pin') : ((parseInt(kv.preStop_sleep_sec, 10) || 0) >= 10);
      if (!paintedBg) {
        drawCozyRackCabinet(ctx, 20, 14, 62, 68, {
          slots: 4,
          barColor: okA ? '#7dd3fc' : '#f59e0b',
          ledColorFn: function (sl) { return okA ? (blink || sl % 2 === 0 ? COZY_ART.ledOk : '#2b6f50') : COZY_ART.ledErr; },
          label: isGpu ? 'H100 MIG' : (isTrn ? 'KUEUE' : 'CGROUP')
        });
        drawCozyRackCabinet(ctx, 96, 14, 62, 68, {
          slots: 4,
          barColor: okB ? '#fde68a' : '#64748b',
          ledColorFn: function (sl) { return okB ? (blink || sl % 2 === 1 ? COZY_ART.ledOk : '#2b6f50') : COZY_ART.ledWarn; },
          label: isGpu ? 'llm-d' : (isTrn ? 'MLFLOW' : 'DRAIN')
        });
      }
      drawPreviewBadge(ctx, 14, 78, 70, okA ? 'SPEC OK' : 'CHECK!', okA, false);
      drawPreviewBadge(ctx, 96, 78, 70, okB ? 'ROUTING OK' : 'TUNE', okB, true);
    } else if (f === 'platform/gateway/timeouts.yaml') {
      var gwTo = parseFloat(kv.gateway_idle_timeout_sec) || 30;
      var uvKa = parseFloat(kv.uvicorn_keepalive_sec) || 5;
      var safe = gwTo < uvKa && gwTo > 0;
      ctx.fillStyle = 'rgba(20, 16, 22, 0.82)';
      ctx.strokeStyle = COZY_ART.ink;
      ctx.lineWidth = 1.4;
      drawRoundRect(ctx, 12, 12, 156, 76, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fdf6ec';
      ctx.font = '700 8px "IBM Plex Mono", monospace';
      ctx.fillText('GW idle: ' + gwTo + 's', 20, 28);
      ctx.fillStyle = safe ? COZY_ART.ledOk : COZY_ART.ledErr;
      ctx.fillRect(20, 32, Math.min(130, gwTo * 4), 7);
      ctx.fillStyle = '#fdf6ec';
      ctx.fillText('Uvicorn: ' + uvKa + 's', 20, 52);
      ctx.fillStyle = COZY_ART.ledCyan;
      ctx.fillRect(20, 56, Math.min(130, uvKa * 4), 7);
      drawPreviewBadge(ctx, 92, 66, 68, safe ? '0% RST' : 'ECONNRESET!', safe, false);
    } else {
      if (!paintedBg) {
        ctx.fillStyle = COZY_ART.consoleTop;
        ctx.strokeStyle = COZY_ART.ink;
        ctx.lineWidth = 1.4;
        drawRoundRect(ctx, 16, 52, 148, 28, 6); ctx.fill(); ctx.stroke();
        [0, 1, 2].forEach(function (mi) {
          var mx = 20 + mi * 48;
          ctx.fillStyle = '#4c5c75';
          drawRoundRect(ctx, mx, 20, 44, 28, 4); ctx.fill(); ctx.stroke();
          ctx.fillStyle = COZY_ART.screenGlass;
          drawRoundRect(ctx, mx + 3, 23, 38, 22, 2.5); ctx.fill();
        });
      }
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (var sx = 0; sx <= 38; sx += 4) {
        var sy = 26 + Math.sin(anim * 4 + sx * 0.25) * 4;
        if (sx === 0) ctx.moveTo(71 + sx, sy); else ctx.lineTo(71 + sx, sy);
      }
      ctx.stroke();
      var badgeA = f === 'platform/ops/governance.yaml'
        ? (kv.weight_format === 'safetensors' ? 'SAFETENSORS' : 'PICKLE!')
        : (f === 'platform/rag/retrieval.yaml' ? (kv.acl_filter === 'pre-filter-tenant' ? 'ACL:PRE' : 'ACL:NONE') : (kv.output_guardrail === 'chunk-400ms' ? 'RAIL:400ms' : 'BUFFER!'));
      var okGov = badgeA.indexOf('!') === -1 && badgeA.indexOf('NONE') === -1;
      drawPreviewBadge(ctx, 42, 76, 96, badgeA, okGov, !okGov);
    }
  }

  AIPE.WorldCanvas = {
    WIDTH: W,
    HEIGHT: H,
    STATIONS: STATIONS,
    getActiveStations: function (world) { var n = getNav(); return n ? n.getActiveStations(world) : STATIONS; },
    isStationSolid: function (s, world) { var n = getNav(); return n ? n.isStationSolid(s, world) : true; },
    ensurePlayerUnstuck: function (world) { var n = getNav(); return n ? n.ensurePlayerUnstuck(world) : false; },
    drawFoundationPreview: drawFoundationPreview,
    drawEraComponentPreview: drawEraComponentPreview,
    frame: frame,
    getPlayerBounds: function () { return playerBounds; },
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
