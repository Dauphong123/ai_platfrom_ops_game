(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  var W = 960;
  var H = 580;
  var NAV_CELL = 16;
  var NAV_COLS = Math.floor(W / NAV_CELL);
  var NAV_ROWS = Math.floor(H / NAV_CELL);
  var NAV_MARGIN = 15;

  var DESK_LAYOUT = {
    maya: { id: 'maya', x: 165, y: 476, domain: 'Linux, K8s, Burn Alerts & Triage' },
    devon: { id: 'devon', x: 412, y: 404, domain: 'Capacity Math, Kueue, MLflow & Evals' },
    elena: { id: 'elena', x: 532, y: 404, domain: 'Streaming SSE UX, vLLM Prefix & Rails' },
    priya: { id: 'priya', x: 765, y: 464, domain: 'GPU Cloud Cost, OpenCost & Staff 70B Sizing' },
    lukas: { id: 'lukas', x: 740, y: 160, domain: 'Containers, MIG, Cosign & EU AI Act' }
  };

  var FLOOR_WAYPOINTS = {
    maya_south: { x: 165, y: 476 },
    sw_hall: { x: 296, y: 472 },
    warroom_door: { x: 296, y: 368 },
    nw_hall: { x: 296, y: 244 },
    desk_front: { x: 205, y: 252 },
    rack_door: { x: 480, y: 238 },
    ne_hall: { x: 658, y: 238 },
    lukas_post: { x: 740, y: 160 },
    espresso: { x: 845, y: 134 },
    boardroom_door: { x: 658, y: 326 },
    se_hall: { x: 658, y: 464 },
    priya_south: { x: 765, y: 464 },
    wb_front_left: { x: 412, y: 404 },
    wb_front_right: { x: 532, y: 404 },
    mid_south: { x: 472, y: 468 }
  };

  var WAYPOINT_EDGES = [
    ['maya_south', 'sw_hall'],
    ['sw_hall', 'warroom_door'],
    ['warroom_door', 'nw_hall'],
    ['nw_hall', 'desk_front'],
    ['nw_hall', 'rack_door'],
    ['rack_door', 'ne_hall'],
    ['ne_hall', 'lukas_post'],
    ['lukas_post', 'espresso'],
    ['ne_hall', 'boardroom_door'],
    ['boardroom_door', 'se_hall'],
    ['se_hall', 'priya_south'],
    ['sw_hall', 'mid_south'],
    ['mid_south', 'se_hall'],
    ['sw_hall', 'wb_front_left'],
    ['wb_front_left', 'wb_front_right'],
    ['wb_front_right', 'se_hall'],
    ['wb_front_left', 'mid_south'],
    ['wb_front_right', 'mid_south']
  ];

  var NPC_ROUTINES = {
    maya: [
      { wp: 'maya_south', look: 'up', dwellSec: 2.8 },
      { wp: 'warroom_door', look: 'left', dwellSec: 3.8 },
      { wp: 'rack_door', look: 'up', dwellSec: 3.4 },
      { wp: 'desk_front', look: 'up', dwellSec: 3.0 }
    ],
    mayaIncident: [
      { wp: 'warroom_door', look: 'left', dwellSec: 3.2 },
      { wp: 'rack_door', look: 'up', dwellSec: 2.8 }
    ],
    devon: [
      { wp: 'wb_front_left', look: 'up', dwellSec: 4.0 },
      { wp: 'rack_door', look: 'up', dwellSec: 3.4 },
      { wp: 'espresso', look: 'up', dwellSec: 2.6 }
    ],
    elena: [
      { wp: 'wb_front_right', look: 'up', dwellSec: 3.6 },
      { wp: 'boardroom_door', look: 'right', dwellSec: 3.4 },
      { wp: 'espresso', look: 'up', dwellSec: 2.6 }
    ],
    priya: [
      { wp: 'priya_south', look: 'up', dwellSec: 3.2 },
      { wp: 'boardroom_door', look: 'right', dwellSec: 4.0 },
      { wp: 'rack_door', look: 'up', dwellSec: 3.2 },
      { wp: 'espresso', look: 'up', dwellSec: 2.5 }
    ],
    lukas: [
      { wp: 'lukas_post', look: 'down', dwellSec: 3.4 },
      { wp: 'rack_door', look: 'up', dwellSec: 3.6 },
      { wp: 'boardroom_door', look: 'right', dwellSec: 3.8 },
      { wp: 'espresso', look: 'up', dwellSec: 2.5 }
    ]
  };

  var actors = null;
  var keysDown = {};
  var moveTarget = null;
  var playerAnim = {
    vx: 0,
    vy: 0,
    facing: 'down',
    walkCycle: 0,
    isMoving: false,
    idlePhase: 0,
    lastStepSign: 1
  };

  function getStations() {
    if (AIPE.WORLD_STATIONS && AIPE.WORLD_STATIONS.length) return AIPE.WORLD_STATIONS;
    if (typeof require === 'function') {
      try {
        var mod = require('../data/world-eras.js');
        if (mod && mod.WORLD_STATIONS) return mod.WORLD_STATIONS;
      } catch (e) {}
    }
    return [];
  }

  function getBeginnerGuide() {
    if (AIPE.BeginnerGuide) return AIPE.BeginnerGuide;
    if (typeof require === 'function') {
      try {
        return require('./beginner-guide.js');
      } catch (e) {}
    }
    return null;
  }

  function getStage0Components() {
    var bg = getBeginnerGuide();
    return (bg && bg.STAGE0_COMPONENTS) || [];
  }

  function getStage0NpcSpots() {
    var bg = getBeginnerGuide();
    return (bg && bg.STAGE0_NPC_SPOTS) || {};
  }

  function getAcademyPads(world) {
    var bg = getBeginnerGuide();
    var all = (bg && bg.STAGE0_COMPONENTS) || [];
    if (!world || !bg || !bg.getUnlockedStage0Ids) return all;
    var ids = bg.getUnlockedStage0Ids(world);
    return all.filter(function (c) { return ids.indexOf(c.id) !== -1; });
  }

  function getActiveStations(world) {
    return world && world.inAcademyStage ? getAcademyPads(world) : getStations();
  }

  function getActiveNpcIds(world) {
    if (world && world.inAcademyStage) {
      var bg = getBeginnerGuide();
      return (bg && bg.getStage0ActiveNpcIds)
        ? bg.getStage0ActiveNpcIds(world)
        : ['maya'];
    }
    var eras = AIPE.WORLD_ERAS;
    if (!eras && typeof require === 'function') {
      try {
        eras = require('../data/world-eras.js').WORLD_ERAS;
      } catch (e) {}
    }
    var era = (eras || [])[(world && world.eraIdx) || 0];
    return (era && era.activeNpcs) || ['maya', 'priya', 'lukas'];
  }

  function overlapsRect(nx, ny, r, box) {
    return nx + r > box.x && nx - r < box.x + box.w && ny + r > box.y && ny - r < box.y + box.h;
  }

  function isStationSolid(s, world) {
    if (!s) return false;
    if (!world || !world.inAcademyStage) return true;
    return !!(world.academyBuild && world.academyBuild[s.id] && world.academyBuild[s.id].built);
  }

  function findOverlappingSolidStation(nx, ny, r, world) {
    var list = getActiveStations(world);
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!isStationSolid(s, world)) continue;
      if (overlapsRect(nx, ny, r, s)) {
        return s;
      }
    }
    return null;
  }

  function collidesWithStation(nx, ny, r, world) {
    return !!findOverlappingSolidStation(nx, ny, r, world);
  }

  function collidesWithStage0Pad(nx, ny, r) {
    var pads = getStage0Components();
    var rad = r || 12;
    for (var i = 0; i < pads.length; i++) {
      if (overlapsRect(nx, ny, rad, pads[i])) return true;
    }
    return false;
  }

  function isPointWalkable(x, y, world, margin) {
    if (x < 30 || x > W - 30 || y < 50 || y > H - 36) return false;
    return !collidesWithStation(x, y, margin || NAV_MARGIN, world);
  }

  function isCellWalkable(gx, gy, world) {
    if (gx < 0 || gx >= NAV_COLS || gy < 0 || gy >= NAV_ROWS) return false;
    return isPointWalkable(gx * NAV_CELL + 8, gy * NAV_CELL + 8, world, NAV_MARGIN);
  }

  function nearestWalkableCell(x, y, world) {
    var cgx = Math.max(0, Math.min(NAV_COLS - 1, Math.floor(x / NAV_CELL)));
    var cgy = Math.max(0, Math.min(NAV_ROWS - 1, Math.floor(y / NAV_CELL)));
    if (isCellWalkable(cgx, cgy, world)) return { gx: cgx, gy: cgy };
    var best = null;
    var bestDist = 999999;
    for (var r = 1; r <= 14; r++) {
      for (var dy = -r; dy <= r; dy++) {
        for (var dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          var nx = cgx + dx;
          var ny = cgy + dy;
          if (!isCellWalkable(nx, ny, world)) continue;
          var d = Math.hypot((nx * NAV_CELL + 8) - x, (ny * NAV_CELL + 8) - y);
          if (d < bestDist) {
            bestDist = d;
            best = { gx: nx, gy: ny };
          }
        }
      }
      if (best) return best;
    }
    return { gx: cgx, gy: cgy };
  }

  function ensurePlayerUnstuck(world) {
    if (!world || !world.playerPos) return false;
    var overlap = findOverlappingSolidStation(world.playerPos.x, world.playerPos.y, 14, world);
    if (!overlap) return false;
    if (typeof overlap.standX === 'number' && typeof overlap.standY === 'number' &&
        isPointWalkable(overlap.standX, overlap.standY, world, 14)) {
      world.playerPos.x = overlap.standX;
      world.playerPos.y = overlap.standY;
      moveTarget = null;
      return true;
    }
    var cell = nearestWalkableCell(world.playerPos.x, world.playerPos.y, world);
    var nx = cell.gx * NAV_CELL + 8;
    var ny = cell.gy * NAV_CELL + 8;
    if (!collidesWithStation(nx, ny, 14, world)) {
      world.playerPos.x = nx;
      world.playerPos.y = ny;
      moveTarget = null;
      return true;
    }
    return false;
  }

  function hasLineOfSight(x1, y1, x2, y2, world) {
    var dist = Math.hypot(x2 - x1, y2 - y1);
    var steps = Math.max(2, Math.ceil(dist / 8));
    for (var i = 1; i < steps; i++) {
      var t = i / steps;
      if (!isPointWalkable(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, world, NAV_MARGIN)) {
        return false;
      }
    }
    return true;
  }

  function computeNavPath(sx, sy, tx, ty, world) {
    var txOk = isPointWalkable(tx, ty, world, 14);
    if (txOk && hasLineOfSight(sx, sy, tx, ty, world)) {
      return [{ x: tx, y: ty }];
    }
    var start = nearestWalkableCell(sx, sy, world);
    var goal = nearestWalkableCell(tx, ty, world);
    var startIdx = start.gy * NAV_COLS + start.gx;
    var goalIdx = goal.gy * NAV_COLS + goal.gx;

    var rawPts = [];
    if (startIdx !== goalIdx) {
      var total = NAV_COLS * NAV_ROWS;
      var gScore = new Array(total);
      var fScore = new Array(total);
      var cameFrom = new Array(total);
      var closed = new Array(total);
      var inOpen = new Array(total);
      for (var i = 0; i < total; i++) {
        gScore[i] = 1e9;
        fScore[i] = 1e9;
        cameFrom[i] = -1;
      }
      var open = [startIdx];
      gScore[startIdx] = 0;
      fScore[startIdx] = Math.hypot(goal.gx - start.gx, goal.gy - start.gy);
      inOpen[startIdx] = 1;

      var dirs = [
        [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
        [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]
      ];
      var found = false;
      var iters = 0;
      while (open.length > 0 && iters < 3000) {
        iters++;
        var bestPos = 0;
        for (var oi = 1; oi < open.length; oi++) {
          if (fScore[open[oi]] < fScore[open[bestPos]]) bestPos = oi;
        }
        var cur = open.splice(bestPos, 1)[0];
        inOpen[cur] = 0;
        if (cur === goalIdx) {
          found = true;
          break;
        }
        closed[cur] = 1;
        var cx = cur % NAV_COLS;
        var cy = Math.floor(cur / NAV_COLS);
        for (var di = 0; di < dirs.length; di++) {
          var dx = dirs[di][0];
          var dy = dirs[di][1];
          var nx = cx + dx;
          var ny = cy + dy;
          if (!isCellWalkable(nx, ny, world)) continue;
          if (dx !== 0 && dy !== 0 && (!isCellWalkable(cx + dx, cy, world) || !isCellWalkable(cx, cy + dy, world))) {
            continue;
          }
          var nIdx = ny * NAV_COLS + nx;
          if (closed[nIdx]) continue;
          var tentG = gScore[cur] + dirs[di][2];
          if (tentG < gScore[nIdx]) {
            cameFrom[nIdx] = cur;
            gScore[nIdx] = tentG;
            var adx = Math.abs(goal.gx - nx);
            var ady = Math.abs(goal.gy - ny);
            var h = Math.max(adx, ady) + 0.414 * Math.min(adx, ady);
            fScore[nIdx] = tentG + h;
            if (!inOpen[nIdx]) {
              open.push(nIdx);
              inOpen[nIdx] = 1;
            }
          }
        }
      }
      if (found) {
        var rev = [];
        var c = goalIdx;
        while (c !== -1 && c !== startIdx) {
          rev.push({ x: (c % NAV_COLS) * NAV_CELL + 8, y: Math.floor(c / NAV_COLS) * NAV_CELL + 8 });
          c = cameFrom[c];
        }
        rev.reverse();
        rawPts = rev;
      }
    }
    if (txOk) {
      if (rawPts.length > 0) rawPts[rawPts.length - 1] = { x: tx, y: ty };
      else rawPts.push({ x: tx, y: ty });
    } else if (!rawPts.length) {
      rawPts.push({ x: goal.gx * NAV_CELL + 8, y: goal.gy * NAV_CELL + 8 });
    }

    // String-pull smoothing: keep straight legs around corners
    var smoothed = [];
    var anchor = { x: sx, y: sy };
    var idx = 0;
    while (idx < rawPts.length) {
      var farthest = idx;
      for (var j = rawPts.length - 1; j > idx; j--) {
        if (hasLineOfSight(anchor.x, anchor.y, rawPts[j].x, rawPts[j].y, world)) {
          farthest = j;
          break;
        }
      }
      smoothed.push(rawPts[farthest]);
      anchor = rawPts[farthest];
      idx = farthest + 1;
    }
    return smoothed;
  }

  function setMoveTarget(world, tx, ty, openTarget) {
    if (!world || !world.playerPos) return;
    var path = computeNavPath(world.playerPos.x, world.playerPos.y, tx, ty, world);
    var dest = path.length ? path[path.length - 1] : { x: tx, y: ty };
    moveTarget = {
      x: dest.x,
      y: dest.y,
      openTarget: openTarget || null,
      path: path,
      stallSec: 0,
      repathed: false
    };
  }

  function clearMoveTarget() {
    moveTarget = null;
  }

  function getMoveTarget() {
    return moveTarget;
  }

  function pickNpcStandSpot(act, world) {
    var candidates = [
      { x: act.x, y: act.y - 40 },
      { x: act.x, y: act.y + 40 },
      { x: act.x - 40, y: act.y },
      { x: act.x + 40, y: act.y }
    ];
    for (var i = 0; i < candidates.length; i++) {
      if (isPointWalkable(candidates[i].x, candidates[i].y, world, 14)) return candidates[i];
    }
    var cell = nearestWalkableCell(act.x, act.y, world);
    return { x: cell.gx * NAV_CELL + 8, y: cell.gy * NAV_CELL + 8 };
  }

  function nearestWaypointId(x, y) {
    var bestId = 'sw_hall';
    var bestD = 999999;
    Object.keys(FLOOR_WAYPOINTS).forEach(function (wpId) {
      var wp = FLOOR_WAYPOINTS[wpId];
      var d = Math.hypot(x - wp.x, y - wp.y);
      if (d < bestD) {
        bestD = d;
        bestId = wpId;
      }
    });
    return bestId;
  }

  function findWaypointPath(startId, goalId) {
    if (!FLOOR_WAYPOINTS[startId] || !FLOOR_WAYPOINTS[goalId]) return [goalId || 'sw_hall'];
    if (startId === goalId) return [goalId];
    var adj = {};
    Object.keys(FLOOR_WAYPOINTS).forEach(function (k) { adj[k] = []; });
    WAYPOINT_EDGES.forEach(function (pair) {
      if (adj[pair[0]]) adj[pair[0]].push(pair[1]);
      if (adj[pair[1]]) adj[pair[1]].push(pair[0]);
    });
    var queue = [[startId]];
    var visited = {};
    visited[startId] = true;
    while (queue.length > 0) {
      var path = queue.shift();
      var tail = path[path.length - 1];
      var neighbors = adj[tail] || [];
      for (var i = 0; i < neighbors.length; i++) {
        var nxt = neighbors[i];
        if (visited[nxt]) continue;
        var nextPath = path.concat([nxt]);
        if (nxt === goalId) return nextPath;
        visited[nxt] = true;
        queue.push(nextPath);
      }
    }
    return [startId, goalId];
  }

  function createActors() {
    var out = {};
    Object.keys(DESK_LAYOUT).forEach(function (id) {
      var routine = NPC_ROUTINES[id] || [];
      var firstStop = routine[0] && FLOOR_WAYPOINTS[routine[0].wp] ? FLOOR_WAYPOINTS[routine[0].wp] : DESK_LAYOUT[id];
      out[id] = {
        id: id,
        x: firstStop.x,
        y: firstStop.y,
        stopIdx: 0,
        path: [],
        dwellTimer: 0,
        intercepting: false,
        interceptPath: null,
        interceptGoalWp: null,
        vx: 0,
        vy: 0,
        facing: 'down',
        walkCycle: 0,
        isMoving: false,
        idlePhase: Math.random() * Math.PI * 2
      };
    });
    return out;
  }

  function ensureActors() {
    if (!actors) {
      actors = createActors();
    }
    return actors;
  }

  function stepAlongTarget(act, tx, ty, speed, dt) {
    var dx = tx - act.x;
    var dy = ty - act.y;
    var dist = Math.hypot(dx, dy);
    if (dist <= 0.001) return true;
    var step = Math.min(dist, speed * dt);
    act.x += (dx / dist) * step;
    act.y += (dy / dist) * step;
    return dist - step <= 2.5;
  }

  function updateActors(actorMap, world, dtSec, activeNpcIds, hooks) {
    var dt = Math.min(0.1, Math.max(0, dtSec || 0.016));
    var interceptId = world && world.interceptNpc ? world.interceptNpc.npcId : null;
    var px = world && world.playerPos ? world.playerPos.x : 220;
    var py = world && world.playerPos ? world.playerPos.y : 265;
    var isIncident = !!(world && (world.lockdown || (world.activeFaults && world.activeFaults.length > 0) || (world.eraIdx || 0) >= 4));

    Object.keys(DESK_LAYOUT).forEach(function (id) {
      var act = actorMap[id];
      var home = DESK_LAYOUT[id];
      if (!act || !home) return;
      var visible = !activeNpcIds || activeNpcIds.indexOf(id) !== -1;
      if (!visible) {
        act.vx = 0;
        act.vy = 0;
        act.isMoving = false;
        return;
      }

      if (world && world.activeStation === 'npc:' + id) {
        act.vx = 0;
        act.vy = 0;
        act.isMoving = false;
        act.intercepting = false;
        act.idlePhase = (act.idlePhase || 0) + dt * 2.2;
        var cdx = px - act.x;
        var cdy = py - act.y;
        act.facing = Math.abs(cdx) >= Math.abs(cdy) ? (cdx >= 0 ? 'right' : 'left') : (cdy >= 0 ? 'down' : 'up');
        return;
      }

      var prevX = act.x;
      var prevY = act.y;

      if (interceptId === id) {
        act.intercepting = true;
        var goalWp = nearestWaypointId(px, py);
        if (act.interceptGoalWp !== goalWp || !act.interceptPath) {
          act.interceptGoalWp = goalWp;
          act.interceptPath = findWaypointPath(nearestWaypointId(act.x, act.y), goalWp);
          if (act.interceptPath.length > 1) {
            var fp = FLOOR_WAYPOINTS[act.interceptPath[0]];
            if (fp && Math.hypot(act.x - fp.x, act.y - fp.y) <= 10) act.interceptPath.shift();
          }
        }
        if (act.interceptPath && act.interceptPath.length > 0) {
          var iwp = FLOOR_WAYPOINTS[act.interceptPath[0]];
          if (iwp && stepAlongTarget(act, iwp.x, iwp.y, 132, dt)) {
            act.interceptPath.shift();
          }
        } else {
          var approachX = px + (act.x >= px ? 36 : -36);
          if (Math.hypot(px - act.x, py - act.y) > 46) {
            stepAlongTarget(act, approachX, py, 132, dt);
          }
        }
        if (Math.hypot(px - act.x, py - act.y) <= 58) {
          var adx = px - act.x;
          var ady = py - act.y;
          act.facing = Math.abs(adx) >= Math.abs(ady) ? (adx >= 0 ? 'right' : 'left') : (ady >= 0 ? 'down' : 'up');
          act.isMoving = false;
          act.vx = 0;
          act.vy = 0;
          if (world.interceptNpc && !world.interceptNpc.spoken && !world.activeStation) {
            world.interceptNpc.spoken = true;
            if (hooks && typeof hooks.onNpcProactiveTalk === 'function') {
              hooks.onNpcProactiveTalk(world.interceptNpc);
            }
          }
        }
      } else {
        act.intercepting = false;
        act.interceptPath = null;
        act.interceptGoalWp = null;

        var routine = (id === 'maya' && isIncident) ? NPC_ROUTINES.mayaIncident : (NPC_ROUTINES[id] || []);
        if (routine.length > 0) {
          var curIdx = (act.stopIdx || 0) % routine.length;
          if (act.path && act.path.length > 0) {
            var nextWp = FLOOR_WAYPOINTS[act.path[0]];
            if (nextWp) {
              var arrived = stepAlongTarget(act, nextWp.x, nextWp.y, 52, dt);
              if (arrived) {
                act.path.shift();
                if (act.path.length === 0) {
                  act.dwellTimer = routine[curIdx].dwellSec || 3.0;
                  act.facing = routine[curIdx].look || 'down';
                }
              }
            } else {
              act.path.shift();
            }
          } else {
            act.dwellTimer = (act.dwellTimer || 0) - dt;
            if (act.dwellTimer <= 0) {
              var prevWp = routine[curIdx].wp || nearestWaypointId(act.x, act.y);
              var nxtIdx = (curIdx + 1) % routine.length;
              act.stopIdx = nxtIdx;
              var planned = findWaypointPath(prevWp, routine[nxtIdx].wp);
              if (planned.length > 1) {
                var p0 = FLOOR_WAYPOINTS[planned[0]];
                if (p0 && Math.hypot(act.x - p0.x, act.y - p0.y) <= 8) planned.shift();
              }
              act.path = planned;
              if (act.path.length > 0) {
                var firstLeg = FLOOR_WAYPOINTS[act.path[0]];
                if (firstLeg) stepAlongTarget(act, firstLeg.x, firstLeg.y, 52, dt);
              }
            } else {
              act.facing = routine[curIdx].look || act.facing;
            }
          }
        }
      }

      var mx = act.x - prevX;
      var my = act.y - prevY;
      var moved = Math.hypot(mx, my);
      act.vx = dt > 0 ? mx / dt : 0;
      act.vy = dt > 0 ? my / dt : 0;
      act.isMoving = moved > 0.15;
      if (act.isMoving) {
        if (Math.abs(mx) >= Math.abs(my)) {
          act.facing = mx >= 0 ? 'right' : 'left';
        } else {
          act.facing = my >= 0 ? 'down' : 'up';
        }
        act.walkCycle = (act.walkCycle || 0) + moved * 0.24;
      } else {
        act.idlePhase = (act.idlePhase || 0) + dt * 2.2;
      }
    });
  }

  function updateStage0Actors(actorMap, world, dtSec, activeIds, hooks) {
    var dt = Math.min(0.1, Math.max(0, dtSec || 0.016));
    var spots = getStage0NpcSpots();
    var px = world && world.playerPos ? world.playerPos.x : 196;
    var py = world && world.playerPos ? world.playerPos.y : 470;
    var fallbackHome = spots.maya || { x: 200, y: 470 };

    (activeIds || ['maya']).forEach(function (id) {
      var act = actorMap[id];
      if (!act) return;
      var home = spots[id] || fallbackHome;
      if (!act.s0Placed) {
        act.x = home.x;
        act.y = home.y;
        act.s0Placed = true;
        act.s0ApproachSec = 0;
      }
      var prevX = act.x;
      var prevY = act.y;
      var isApp = world && world.stage0ApproachingNpc === id && !world.activeStation;
      var tx = isApp ? (px + (act.x >= px ? 44 : -44)) : home.x;
      var ty = isApp ? py : home.y;
      var dist = Math.hypot(tx - act.x, ty - act.y);
      var spd = isApp ? 125 : 68;
      if ((isApp && Math.hypot(px - act.x, py - act.y) > 60) || (!isApp && dist > 6)) {
        var step = Math.min(dist, spd * dt);
        var candX = act.x + (dist > 0 ? ((tx - act.x) / dist) * step : 0);
        var candY = act.y + (dist > 0 ? ((ty - act.y) / dist) * step : 0);
        if (!collidesWithStage0Pad(candX, act.y, 12)) act.x = candX;
        if (!collidesWithStage0Pad(act.x, candY, 12)) act.y = candY;
      }
      if (isApp) {
        act.s0ApproachSec = (act.s0ApproachSec || 0) + dt;
        if (Math.hypot(px - act.x, py - act.y) <= 60 || act.s0ApproachSec >= 3.5) {
          act.s0ApproachSec = 0;
          world.stage0ApproachingNpc = null;
          if (hooks && typeof hooks.onStage0NpcArrived === 'function') {
            hooks.onStage0NpcArrived(id);
          }
        }
      } else {
        act.s0ApproachSec = 0;
      }

      var mx = act.x - prevX;
      var my = act.y - prevY;
      var moved = Math.hypot(mx, my);
      act.vx = dt > 0 ? mx / dt : 0;
      act.vy = dt > 0 ? my / dt : 0;
      act.isMoving = moved > 0.15;
      if (act.isMoving) {
        act.facing = Math.abs(mx) >= Math.abs(my) ? (mx >= 0 ? 'right' : 'left') : (my >= 0 ? 'down' : 'up');
        act.walkCycle = (act.walkCycle || 0) + moved * 0.24;
      } else {
        var fdx = px - act.x;
        var fdy = py - act.y;
        act.facing = Math.abs(fdx) >= Math.abs(fdy) ? (fdx >= 0 ? 'right' : 'left') : (fdy >= 0 ? 'down' : 'up');
        act.idlePhase = (act.idlePhase || 0) + dt * 2.4;
      }
    });
  }

  function stepPlayer(world, dtSec, hooks) {
    if (!world || !world.playerPos) return;
    ensurePlayerUnstuck(world);
    var dt = Math.min(0.1, Math.max(0, dtSec || 0.016));
    var px = world.playerPos.x;
    var py = world.playerPos.y;
    var prevX = px;
    var prevY = py;
    var vx = 0;
    var vy = 0;
    var kb = AIPE.State && AIPE.State.getKeybinds
      ? AIPE.State.getKeybinds()
      : { moveUp: 'KeyW', moveDown: 'KeyS', moveLeft: 'KeyA', moveRight: 'KeyD', interact: 'KeyE' };

    if (keysDown[kb.moveUp] || keysDown.ArrowUp) vy -= 1;
    if (keysDown[kb.moveDown] || keysDown.ArrowDown) vy += 1;
    if (keysDown[kb.moveLeft] || keysDown.ArrowLeft) vx -= 1;
    if (keysDown[kb.moveRight] || keysDown.ArrowRight) vx += 1;

    var speed = 215;
    var usingAutoPath = false;
    if (vx !== 0 || vy !== 0) {
      moveTarget = null;
      var mag = Math.hypot(vx, vy);
      vx = (vx / mag) * speed * dt;
      vy = (vy / mag) * speed * dt;
    } else if (moveTarget) {
      usingAutoPath = true;
      var wp = (moveTarget.path && moveTarget.path.length) ? moveTarget.path[0] : moveTarget;
      var dx = wp.x - px;
      var dy = wp.y - py;
      var dist = Math.hypot(dx, dy);
      var isFinal = !moveTarget.path || moveTarget.path.length <= 1;
      if (dist <= (isFinal ? 16 : 14)) {
        if (!isFinal) {
          moveTarget.path.shift();
          wp = moveTarget.path[0];
          dx = wp.x - px;
          dy = wp.y - py;
          dist = Math.hypot(dx, dy);
        } else {
          var arrivedTarget = moveTarget.openTarget;
          moveTarget = null;
          usingAutoPath = false;
          if (arrivedTarget && hooks && typeof hooks.onOpenTarget === 'function') {
            hooks.onOpenTarget(arrivedTarget);
          }
        }
      }
      if (moveTarget && dist > 0.001) {
        var step = Math.min(dist, speed * 1.25 * dt);
        vx = (dx / dist) * step;
        vy = (dy / dist) * step;
      }
    }

    var stuckNow = findOverlappingSolidStation(px, py, 14, world);
    if (vx !== 0) {
      var candX = Math.max(32, Math.min(W - 32, px + vx));
      if (!collidesWithStation(candX, py, 14, world)) {
        px = candX;
      } else if (stuckNow) {
        var cxBox = stuckNow.x + stuckNow.w / 2;
        if (Math.abs(candX - cxBox) > Math.abs(px - cxBox)) px = candX;
      }
    }
    if (vy !== 0) {
      var candY = Math.max(52, Math.min(H - 38, py + vy));
      if (!collidesWithStation(px, candY, 14, world)) {
        py = candY;
      } else if (stuckNow) {
        var cyBox = stuckNow.y + stuckNow.h / 2;
        if (Math.abs(candY - cyBox) > Math.abs(py - cyBox)) py = candY;
      }
    }
    world.playerPos.x = px;
    world.playerPos.y = py;

    var mx = px - prevX;
    var my = py - prevY;
    var moved = Math.hypot(mx, my);
    if (usingAutoPath && moveTarget) {
      if (moved < 0.25) {
        moveTarget.stallSec = (moveTarget.stallSec || 0) + dt;
        if (moveTarget.stallSec > 0.35 && !moveTarget.repathed) {
          moveTarget.repathed = true;
          moveTarget.path = computeNavPath(px, py, moveTarget.x, moveTarget.y, world);
        } else if (moveTarget.stallSec > 0.8) {
          var stallTarget = moveTarget.openTarget;
          moveTarget = null;
          if (stallTarget && hooks && typeof hooks.onOpenTarget === 'function') {
            var stNear = findNearestTarget(world);
            if (stNear && stNear.id === stallTarget) hooks.onOpenTarget(stallTarget);
          }
        }
      } else {
        moveTarget.stallSec = 0;
      }
    }
    playerAnim.vx = dt > 0 ? mx / dt : 0;
    playerAnim.vy = dt > 0 ? my / dt : 0;
    playerAnim.isMoving = moved > 0.15;

    if (playerAnim.isMoving) {
      if (Math.abs(mx) >= Math.abs(my)) {
        playerAnim.facing = mx >= 0 ? 'right' : 'left';
      } else {
        playerAnim.facing = my >= 0 ? 'down' : 'up';
      }
      playerAnim.walkCycle += moved * 0.23;
      var sign = Math.sin(playerAnim.walkCycle) >= 0 ? 1 : -1;
      if (sign !== playerAnim.lastStepSign) {
        playerAnim.lastStepSign = sign;
        if (hooks && typeof hooks.onFootstep === 'function') {
          hooks.onFootstep(px, py + 18);
        }
      }
    } else {
      playerAnim.idlePhase += dt * 2.4;
    }
  }

  function stepFrame(world, dtSec, hooks) {
    if (!world || !world.started) return;
    var activeIds = getActiveNpcIds(world);
    var actMap = ensureActors();
    if (world.inAcademyStage) {
      updateStage0Actors(actMap, world, dtSec, activeIds, hooks);
    } else {
      updateActors(actMap, world, dtSec, activeIds, hooks);
    }
    stepPlayer(world, dtSec, hooks);
  }

  function findNearestTarget(world) {
    if (!world || !world.playerPos) return null;
    var px = world.playerPos.x;
    var py = world.playerPos.y;
    var best = null;
    var bestD = 9999;

    getActiveStations(world).forEach(function (s) {
      var cx = Math.max(s.x, Math.min(px, s.x + s.w));
      var cy = Math.max(s.y, Math.min(py, s.y + s.h));
      var d = Math.hypot(px - cx, py - cy);
      if (d < 56 && d < bestD) {
        bestD = d;
        best = { type: 'station', id: s.id, label: s.label, dist: d };
      }
    });

    var activeIds = getActiveNpcIds(world);
    var actMap = ensureActors();
    activeIds.forEach(function (nid) {
      var a = actMap[nid];
      if (!a) return;
      var d = Math.hypot(px - a.x, py - a.y);
      if (d < 62 && d < bestD) {
        bestD = d;
        best = { type: 'npc', id: 'npc:' + nid, label: nid.toUpperCase(), dist: d };
      }
    });

    return best;
  }

  function handleClick(logicalX, logicalY, world, hooks) {
    if (!world) return;
    var activeIds = getActiveNpcIds(world);
    var actMap = ensureActors();

    for (var ni = 0; ni < activeIds.length; ni++) {
      var nid = activeIds[ni];
      var a = actMap[nid];
      if (a && Math.hypot(logicalX - a.x, logicalY - a.y) <= 28) {
        if (Math.hypot(world.playerPos.x - a.x, world.playerPos.y - a.y) <= 80) {
          moveTarget = null;
          if (hooks && hooks.onOpenTarget) hooks.onOpenTarget('npc:' + nid);
        } else {
          var spot = pickNpcStandSpot(a, world);
          setMoveTarget(world, spot.x, spot.y, 'npc:' + nid);
        }
        return;
      }
    }

    var stList = getActiveStations(world);
    for (var si = 0; si < stList.length; si++) {
      var s = stList[si];
      if (logicalX >= s.x - 10 && logicalX <= s.x + s.w + 10 && logicalY >= s.y - 10 && logicalY <= s.y + s.h + 10) {
        var cx = Math.max(s.x, Math.min(world.playerPos.x, s.x + s.w));
        var cy = Math.max(s.y, Math.min(world.playerPos.y, s.y + s.h));
        if (Math.hypot(world.playerPos.x - cx, world.playerPos.y - cy) <= 72) {
          moveTarget = null;
          if (hooks && hooks.onOpenTarget) hooks.onOpenTarget(s.id);
        } else {
          setMoveTarget(world, s.standX, s.standY, s.id);
        }
        return;
      }
    }

    setMoveTarget(
      world,
      Math.max(32, Math.min(W - 32, logicalX)),
      Math.max(52, Math.min(H - 38, logicalY)),
      null
    );
  }

  function walkToTarget(targetId, world, hooks) {
    if (!world || !targetId) return;
    if (targetId.indexOf('npc:') === 0) {
      var nid = targetId.slice(4);
      var act = ensureActors()[nid];
      if (act) {
        if (Math.hypot(world.playerPos.x - act.x, world.playerPos.y - act.y) <= 58 && hooks && hooks.onOpenTarget) {
          moveTarget = null;
          hooks.onOpenTarget(targetId);
          return;
        }
        var spot = pickNpcStandSpot(act, world);
        setMoveTarget(world, spot.x, spot.y, targetId);
        return;
      }
    }
    var st = getActiveStations(world).find(function (s) { return s.id === targetId; });
    if (st) {
      var cx = Math.max(st.x, Math.min(world.playerPos.x, st.x + st.w));
      var cy = Math.max(st.y, Math.min(world.playerPos.y, st.y + st.h));
      if (Math.hypot(world.playerPos.x - cx, world.playerPos.y - cy) <= 42 && hooks && hooks.onOpenTarget) {
        moveTarget = null;
        hooks.onOpenTarget(st.id);
        return;
      }
      setMoveTarget(world, st.standX, st.standY, st.id);
    } else if (hooks && hooks.onOpenTarget) {
      hooks.onOpenTarget(targetId);
    }
  }

  function interactNearest(world, hooks) {
    var n = findNearestTarget(world);
    if (n && hooks && typeof hooks.onOpenTarget === 'function') {
      hooks.onOpenTarget(n.id);
      return n.id;
    }
    return null;
  }

  function getDebugState(world) {
    var actMap = ensureActors();
    var npcSummary = {};
    Object.keys(actMap).forEach(function (k) {
      var a = actMap[k];
      npcSummary[k] = { x: a.x, y: a.y, facing: a.facing, walkCycle: a.walkCycle, isMoving: a.isMoving };
    });
    return {
      player: world && world.playerPos,
      playerAnim: {
        vx: playerAnim.vx,
        vy: playerAnim.vy,
        facing: playerAnim.facing,
        walkCycle: playerAnim.walkCycle,
        isMoving: playerAnim.isMoving
      },
      npcs: npcSummary,
      inAcademyStage: !!(world && world.inAcademyStage),
      stations: getActiveStations(world).map(function (s) { return s.id; }),
      activeNpcs: Object.keys(actMap),
      moveTarget: moveTarget
    };
  }

  AIPE.WorldNav = {
    WIDTH: W,
    HEIGHT: H,
    STATIONS: getStations(),
    DESK_LAYOUT: DESK_LAYOUT,
    FLOOR_WAYPOINTS: FLOOR_WAYPOINTS,
    WAYPOINT_EDGES: WAYPOINT_EDGES,
    NPC_ROUTINES: NPC_ROUTINES,
    getActiveStations: getActiveStations,
    getActiveNpcIds: getActiveNpcIds,
    isStationSolid: isStationSolid,
    collidesWithStation: collidesWithStation,
    collidesWithStage0Pad: collidesWithStage0Pad,
    isPointWalkable: isPointWalkable,
    ensurePlayerUnstuck: ensurePlayerUnstuck,
    computeNavPath: computeNavPath,
    setMoveTarget: setMoveTarget,
    clearMoveTarget: clearMoveTarget,
    getMoveTarget: getMoveTarget,
    pickNpcStandSpot: pickNpcStandSpot,
    findNearestTarget: findNearestTarget,
    handleClick: handleClick,
    walkToTarget: walkToTarget,
    interactNearest: interactNearest,
    findWaypointPath: findWaypointPath,
    createActors: createActors,
    ensureActors: ensureActors,
    updateActors: updateActors,
    updateStage0Actors: updateStage0Actors,
    stepPlayer: stepPlayer,
    stepFrame: stepFrame,
    setKey: function (code, down) { keysDown[code] = !!down; },
    clearKeys: function () { keysDown = {}; },
    getPlayerAnim: function () { return playerAnim; },
    getDebugState: getDebugState
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AIPE.WorldNav;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
