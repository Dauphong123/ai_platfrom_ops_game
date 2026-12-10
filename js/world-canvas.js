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
    var light = isLightTheme();
    ctx.fillStyle = light ? '#e9eff6' : '#0a1322';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = light ? 'rgba(37, 99, 235, 0.13)' : 'rgba(56, 189, 248, 0.10)';
    ctx.lineWidth = 1;
    for (var gx = 20; gx <= W - 20; gx += 24) {
      ctx.beginPath(); ctx.moveTo(gx, 40); ctx.lineTo(gx, H - 24); ctx.stroke();
    }
    for (var gy = 40; gy <= H - 24; gy += 24) {
      ctx.beginPath(); ctx.moveTo(20, gy); ctx.lineTo(W - 20, gy); ctx.stroke();
    }

    ctx.fillStyle = pal.wallTop;
    ctx.fillRect(0, 0, W, 40);
    ctx.fillRect(0, 0, 20, H);
    ctx.fillRect(W - 20, 0, 20, H);
    ctx.fillRect(0, H - 24, W, 24);
    ctx.strokeStyle = pal.wallTrim;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(20, 40, W - 40, H - 64);

    [120, 420, 720].forEach(function (wx) {
      ctx.fillStyle = pal.windowSky;
      ctx.fillRect(wx, 7, 104, 28);
      ctx.strokeStyle = pal.wallTrim;
      ctx.strokeRect(wx, 7, 104, 28);
    });

    ctx.fillStyle = light ? 'rgba(30, 41, 59, 0.55)' : 'rgba(148, 163, 184, 0.55)';
    ctx.font = '700 11px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ERA 0: GROUND ZERO  |  BUILD YOUR AI PLATFORM FROM SCRATCH', W / 2, H - 34);
    ctx.textAlign = 'left';

    var builtN = AIPE.BeginnerGuide ? AIPE.BeginnerGuide.getStage0Progress(world).builtCount : 0;
    if (builtN > 0) {
      var wash = Math.min(0.16, builtN * 0.028);
      [120, 420, 720].forEach(function (wx) {
        ctx.fillStyle = 'rgba(255, 226, 160, ' + wash.toFixed(3) + ')';
        ctx.beginPath();
        ctx.moveTo(wx, 42); ctx.lineTo(wx + 104, 42); ctx.lineTo(wx + 150, 200); ctx.lineTo(wx - 46, 200);
        ctx.closePath();
        ctx.fill();
      });
    }
    if (builtN < 4) {
      // Day-0 moving-in props: boxes and a rolled blueprint
      [[40, 496, 26, 22], [66, 502, 24, 18]].forEach(function (b) {
        ctx.fillStyle = '#b08a5c';
        ctx.fillRect(b[0], b[1], b[2], b[3]);
        ctx.strokeStyle = '#7d5f3a';
        ctx.lineWidth = 1;
        ctx.strokeRect(b[0], b[1], b[2], b[3]);
        ctx.fillStyle = 'rgba(240, 225, 190, 0.8)';
        ctx.fillRect(b[0] + b[2] / 2 - 2, b[1], 4, b[3]);
      });
      ctx.fillStyle = light ? '#cfd8e3' : '#d6e4f5';
      drawRoundRect(ctx, 40, 478, 46, 9, 4); ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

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
        ctx.strokeStyle = light ? 'rgba(71, 85, 105, 0.35)' : 'rgba(148, 163, 184, 0.28)';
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
      ctx.strokeStyle = 'rgba(62, 196, 131, 0.75)';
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
      ctx.font = '700 9px JetBrains Mono, monospace';
      var sw = ctx.measureText(status).width + 12;
      ctx.fillStyle = stepsDone > 0 ? '#f09a2b' : (light ? '#cbd5e1' : '#243247');
      drawRoundRect(ctx, pad.x + pad.w / 2 - sw / 2, pad.y + pad.h - 24, sw, 15, 7); ctx.fill();
      ctx.fillStyle = stepsDone > 0 ? '#1a1206' : (light ? '#334155' : '#cbd5e1');
      ctx.textAlign = 'center';
      ctx.fillText(status, pad.x + pad.w / 2, pad.y + pad.h - 13.5);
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
    drawRoundRect(ctx, pad.x + 6, pad.y + 6, pad.w - 12, 28, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = pal.plaqueText;
    ctx.font = '700 10.5px Archivo, sans-serif';
    ctx.fillText(pad.label, pad.x + 14, pad.y + 20);
    ctx.fillStyle = pal.plaqueSub;
    ctx.font = '9.5px JetBrains Mono, monospace';
    ctx.fillText(pad.sub, pad.x + 14, pad.y + 30);

    if (isNear) {
      var kbS = AIPE.State && AIPE.State.getKeybinds ? AIPE.State.getKeybinds() : { interact: 'KeyE' };
      var kLbl = AIPE.State && AIPE.State.formatKeyCode ? AIPE.State.formatKeyCode(kbS.interact) : 'E';
      ctx.fillStyle = '#f09a2b';
      ctx.font = '700 9.5px JetBrains Mono, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('[' + kLbl + '] ' + (built ? 'INSPECT' : 'BUILD'), pad.x + pad.w - 10, pad.y - 6);
      ctx.textAlign = 'left';
    } else if (isNext && !built) {
      ctx.fillStyle = 'rgba(240, 154, 43, ' + pulse.toFixed(2) + ')';
      ctx.font = '700 9.5px JetBrains Mono, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('BUILD NEXT', pad.x + pad.w - 10, pad.y - 6);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }

  function drawHumanCharacter(ctx, id, label, x, y, anim, badgeText, badgeSeverity, isPlayer, pal) {
    var ap = CHAR_APPEARANCE[id] || CHAR_APPEARANCE.player;
    var facing = (anim && anim.facing) || 'down';
    var isMoving = !!(anim && anim.isMoving);
    var walkCycle = (anim && anim.walkCycle) || 0;
    var idlePhase = (anim && anim.idlePhase) || 0;
    var footY = y + 18;
    var stride = isMoving ? Math.sin(walkCycle) : 0;
    var bob = isMoving ? -Math.abs(Math.sin(walkCycle)) * 2.6 : Math.sin(idlePhase) * 0.7;
    var isSide = facing === 'left' || facing === 'right';
    var dir = facing === 'left' ? -1 : 1;

    ctx.save();

    // 1. Grounded contact shadow & player floor locator ring
    if (isPlayer) {
      ctx.strokeStyle = 'rgba(240, 154, 43, 0.52)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(x, footY + 1, 15, 6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(x, footY + 1, 11.5 - Math.abs(stride) * 1.4, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Vertical walking bob starts here (feet anchor near footY)
    var hipY = footY - 11 + bob * 0.45;
    var torsoTopY = hipY - 15;
    var headCY = torsoTopY - 6.5;

    // Helper for articulated arm + hand
    function drawArm(sx, sy, dxTip, dyTip, farSide) {
      ctx.save();
      ctx.strokeStyle = farSide ? pal.wallTrim : ap.jacket;
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(dxTip, dyTip);
      ctx.stroke();
      ctx.fillStyle = farSide ? ap.skinShade : ap.skin;
      ctx.beginPath();
      ctx.arc(dxTip, dyTip, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Helper for articulated leg + shoe
    function drawLeg(hx, hy, fx, fy, farSide) {
      ctx.save();
      ctx.strokeStyle = farSide ? '#101622' : ap.pants;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(fx, fy);
      ctx.stroke();
      ctx.fillStyle = ap.shoes;
      ctx.beginPath();
      ctx.ellipse(fx + (isSide ? dir * 2 : 0), fy + 1, 3.8, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Back arm & Legs (depth ordered)
    var armAmp = isMoving ? stride * 6.5 : Math.sin(idlePhase) * 0.8;
    if (isSide) {
      drawArm(x + dir * 1, torsoTopY + 3, x + dir * 1 - dir * armAmp, hipY + 2, true);
      var liftBack = Math.max(0, -stride) * 3.5;
      var liftFront = Math.max(0, stride) * 3.5;
      drawLeg(x - dir * 1.5, hipY, x - dir * stride * 7, footY - liftBack, true);
      drawLeg(x + dir * 1.5, hipY, x + dir * stride * 7, footY - liftFront, false);
    } else {
      var stepL = isMoving ? Math.max(0, stride) * 3.6 : 0;
      var stepR = isMoving ? Math.max(0, -stride) * 3.6 : 0;
      drawLeg(x - 3.6, hipY, x - 3.8, footY - stepL, stride < 0);
      drawLeg(x + 3.6, hipY, x + 3.8, footY - stepR, stride >= 0);
    }

    // 3. Torso & Engineering Jacket
    var torsoW = isSide ? 12 : 16;
    ctx.fillStyle = ap.jacket;
    drawRoundRect(ctx, x - torsoW / 2, torsoTopY, torsoW, 16, 4.5);
    ctx.fill();
    ctx.strokeStyle = isLightTheme() ? 'rgba(15, 23, 42, 0.2)' : 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (facing !== 'up') {
      // Crisp shirt collar V-neck (proportioned cleanly at chest top)
      ctx.fillStyle = ap.shirt;
      ctx.beginPath();
      ctx.moveTo(x - (isSide ? 0.5 : 2.3), torsoTopY + 1);
      ctx.lineTo(x + (isSide ? dir * 2.5 : 2.3), torsoTopY + 1);
      ctx.lineTo(x + (isSide ? dir * 1.1 : 0), torsoTopY + 7);
      ctx.closePath();
      ctx.fill();

      // Neat chest lanyard & ID badge
      ctx.strokeStyle = ap.lanyard;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x + (isSide ? 0 : -1.5), torsoTopY + 2);
      ctx.lineTo(x + (isSide ? dir * 2 : 1.5), torsoTopY + 9);
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x + (isSide ? dir * 1.6 : 0.8), torsoTopY + 8.5, 2.6, 3.2);
    } else {
      // Back shoulder yoke seam
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - 6, torsoTopY + 5);
      ctx.lineTo(x + 6, torsoTopY + 5);
      ctx.stroke();
    }

    // 4. Front Arm(s)
    if (isSide) {
      drawArm(x + dir * 0.5, torsoTopY + 3, x + dir * 0.5 + dir * armAmp, hipY + 2, false);
    } else {
      drawArm(x - 8.5, torsoTopY + 3, x - 9, hipY + 2 - armAmp * 0.5, false);
      drawArm(x + 8.5, torsoTopY + 3, x + 9, hipY + 2 + armAmp * 0.5, false);
    }

    // 5. Neck & Human Head
    ctx.fillStyle = ap.skinShade;
    ctx.fillRect(x - 2.2, torsoTopY - 2.5, 4.4, 3.5);

    // Back hair layer (tapered behind face/neck; strictly behind head in side view)
    if (ap.hairStyle === 'shoulder' || ap.hairStyle === 'wavy' || ap.hairStyle === 'bob') {
      var hairDrop = ap.hairStyle === 'bob' ? 5.5 : 8.5;
      ctx.fillStyle = ap.hair;
      if (isSide) {
        ctx.beginPath();
        ctx.moveTo(x - dir * 1.5, headCY - 5);
        ctx.lineTo(x - dir * 7.2, headCY - 3);
        ctx.quadraticCurveTo(x - dir * 8.2, headCY + hairDrop, x - dir * 2.4, headCY + hairDrop);
        ctx.lineTo(x - dir * 0.8, headCY + 2);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(x - 6.8, headCY - 3);
        ctx.quadraticCurveTo(x - 8.2, headCY + hairDrop * 0.55, x - 6.2, headCY + hairDrop);
        ctx.lineTo(x + 6.2, headCY + hairDrop);
        ctx.quadraticCurveTo(x + 8.2, headCY + hairDrop * 0.55, x + 6.8, headCY - 3);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.fillStyle = ap.skin;
    ctx.beginPath();
    ctx.ellipse(x, headCY, 6.4, 6.9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Face Features vs Back Hair
    if (facing === 'up') {
      ctx.fillStyle = ap.hair;
      ctx.beginPath();
      ctx.ellipse(x, headCY - 0.4, 6.8, 7.1, 0, 0, Math.PI * 2);
      ctx.fill();
      if (ap.hairHighlight) {
        ctx.strokeStyle = ap.hairHighlight;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(x, headCY - 1, 4.5, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
    } else {
      var eyeShift = isSide ? dir * 2.3 : 0;
      var blink = ((animClock + label.length * 0.7) % 4.3) > 4.16;

      // Soft jawline chin shading + Alex stubble
      if (ap.beard) {
        ctx.fillStyle = 'rgba(40, 26, 18, 0.36)';
        ctx.beginPath();
        ctx.arc(x + eyeShift * 0.4, headCY + 2.4, 4.4, 0.3, Math.PI - 0.3);
        ctx.fill();
      }

      // Eyes (at headCY + 0.6) & friendly mouth dash (headCY + 3.5)
      ctx.fillStyle = '#111622';
      if (isSide) {
        if (blink) {
          ctx.fillRect(x + dir * 2.1, headCY + 0.4, 2.3, 1);
        } else {
          ctx.beginPath(); ctx.arc(x + dir * 3.0, headCY + 0.6, 1.1, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = 'rgba(110, 58, 48, 0.55)';
        ctx.fillRect(x + dir * 2.0, headCY + 3.4, dir * 1.6, 1);
      } else {
        if (blink) {
          ctx.fillRect(x - 3.5, headCY + 0.4, 2.1, 1);
          ctx.fillRect(x + 1.4, headCY + 0.4, 2.1, 1);
        } else {
          ctx.beginPath(); ctx.arc(x - 2.3, headCY + 0.6, 1.1, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(x + 2.3, headCY + 0.6, 1.1, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = 'rgba(110, 58, 48, 0.52)';
        ctx.fillRect(x - 1.2, headCY + 3.5, 2.4, 1);
      }

      // Devon's rectangular glasses
      if (ap.glasses) {
        ctx.strokeStyle = '#93c5fd';
        ctx.lineWidth = 1.1;
        if (isSide) {
          ctx.strokeRect(x + dir * 1.3, headCY - 1.1, 3.5, 3.0);
        } else {
          ctx.strokeRect(x - 4.3, headCY - 1.1, 3.7, 3.0);
          ctx.strokeRect(x + 0.6, headCY - 1.1, 3.7, 3.0);
          ctx.beginPath(); ctx.moveTo(x - 0.6, headCY + 0.2); ctx.lineTo(x + 0.6, headCY + 0.2); ctx.stroke();
        }
      }

      // Natural hair crown/bangs sitting cleanly ABOVE the forehead (never covering eyes)
      ctx.fillStyle = ap.hair;
      if (ap.hairStyle === 'swept' || ap.hairStyle === 'parted') {
        ctx.beginPath();
        ctx.ellipse(x + (isSide ? -dir * 0.8 : 0), headCY - 4.6, 6.8, 3.8, isSide ? -dir * 0.16 : -0.08, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(x + (isSide ? -dir * 3.8 : -5.3), headCY - 2.4, 1.9, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (ap.hairStyle === 'cropped') {
        ctx.beginPath();
        ctx.ellipse(x, headCY - 4.4, 6.6, 3.3, 0, Math.PI, Math.PI * 2);
        ctx.fill();
      } else {
        // Parted top cap + gentle side-swept temple curves framing shoulder / wavy / bob hair
        ctx.beginPath();
        ctx.ellipse(x, headCY - 4.5, 6.8, 3.5, 0, Math.PI * 0.96, Math.PI * 2.04);
        ctx.fill();
        if (!isSide) {
          ctx.beginPath();
          ctx.arc(x - 5.1, headCY - 2.3, 1.8, 0, Math.PI * 2);
          ctx.arc(x + 5.1, headCY - 2.3, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (ap.hairHighlight) {
        ctx.strokeStyle = ap.hairHighlight;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x + (isSide ? -dir * 0.8 : 0), headCY - 3.9, 4.4, Math.PI * 1.18, Math.PI * 1.82);
        ctx.stroke();
      }
    }

    // 6. Crisp Nameplate Pill Below Feet
    ctx.font = '600 10px Archivo, sans-serif';
    var nameW = Math.max(38, ctx.measureText(label).width + 18);
    ctx.fillStyle = pal.nameBg;
    drawRoundRect(ctx, x - nameW / 2, footY + 4, nameW, 15, 7);
    ctx.fill();
    ctx.fillStyle = ap.roleCol;
    ctx.beginPath(); ctx.arc(x - nameW / 2 + 7, footY + 11.5, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pal.nameText;
    ctx.textAlign = 'center';
    ctx.fillText(label, x + 3, footY + 14.5);

    // 7. Alert / Nearby Prompt Badge Above Head
    if (badgeText) {
      var bCol = badgeSeverity === 'crit' ? '#e85950' : '#f09a2b';
      ctx.font = '700 9px JetBrains Mono, monospace';
      var bw = Math.max(20, ctx.measureText(badgeText).width + 10);
      var by = headCY - 25;
      ctx.fillStyle = bCol;
      drawRoundRect(ctx, x - bw / 2, by, bw, 15, 4);
      ctx.fill();
      // Pointer triangle
      ctx.beginPath();
      ctx.moveTo(x - 3.5, by + 15);
      ctx.lineTo(x + 3.5, by + 15);
      ctx.lineTo(x, by + 18.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0c1018';
      ctx.fillText(badgeText, x, by + 10.5);
    }

    ctx.textAlign = 'left';
    ctx.restore();
  }

  function frame(canvasEl, world, dtSec, hooks) {
    if (!canvasEl || !world) return;
    var nav = getNav();
    if (!nav) return;

    var inS0 = (world.eraIdx === 0);
    nav.stepFrame(world, dtSec, Object.assign({}, hooks || {}, { onFootstep: spawnFootstep }));
    updateFootsteps(Math.min(0.1, Math.max(0, dtSec || 0.016)));

    var activeIds = nav.getActiveNpcIds(world);
    var actMap = nav.ensureActors();
    var activeStations = nav.getActiveStations(world);
    var moveTarget = nav.getMoveTarget();
    var playerAnim = nav.getPlayerAnim();

    animClock += Math.min(0.1, dtSec || 0.016) * (world.simSpeed || 1);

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
    var pal = getPalette(isLightTheme());

    // 1. Building Shell, Flooring, Glass Walls & Fiber Channels (Stage 0 = empty blueprint loft)
    if (inS0) {
      drawAcademyFloor(ctx, pal, world, animClock);
    } else {
      drawBuildingFloor(ctx, pal, isIncident, animClock);

      // 2. Non-blocking Studio Decor (Espresso bar, lounge, plants)
      drawAmbientDecor(ctx, pal, animClock);
    }

    // 3. Soft fading footsteps on floor
    footsteps.forEach(function (fs) {
      var alpha = Math.max(0, Math.min(0.32, (fs.life / fs.maxLife) * 0.3));
      ctx.fillStyle = 'rgba(148, 163, 184, ' + alpha.toFixed(3) + ')';
      ctx.beginPath();
      ctx.ellipse(fs.x, fs.y, 4, 2, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // 4. Nearest proximity highlight & 5 Detailed Station Renders
    var nearest = nav.findNearestTarget(world);
    var s0Prog = inS0 && AIPE.BeginnerGuide ? AIPE.BeginnerGuide.getStage0Progress(world) : null;
    activeStations.forEach(function (s) {
      if (inS0) {
        var isNextPad = !!(s0Prog && s0Prog.nextPad && s0Prog.nextPad.id === s.id);
        drawAcademyPad(ctx, s, world, pal, !!(nearest && nearest.id === s.id), isNextPad, animClock);
        return;
      }
      var hasIssue = stationHasIssue(s.id, world);
      var isNear = nearest && nearest.id === s.id;
      drawStationFurniture(ctx, s, world, pal, isNear, hasIssue, isIncident, animClock);
    });

    // 5. Click-to-Walk Destination Beacon + Smart Path Preview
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
    getDebugState: function (world) { var n = getNav(); return n ? n.getDebugState(world) : {}; }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.WorldCanvas;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
