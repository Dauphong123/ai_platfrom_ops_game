// F35: changing Era never loses the player's place, a penalty or the ready-to-ship message. Called from tests/verify.mjs.
// The real buttons are pressed in tests/smoke/game.spec.mjs.
import assert from 'node:assert/strict';

const FIRST_VISIT_SEC = 95;
const PENALTY_TTFT_MS = 90;
const FLEET = 'platform/gpu/fleet.yaml';
// What the working Era 1 stack still lacks to be ready to ship.
const READY_ERA_1 = {
  Makefile: { BILLING_ALERT_EUR: '50' },
  'apps/proxy/Dockerfile': {
    BASE_IMAGE: `python:3.12-slim@sha256:${'4c7f1a2e9b3d58f0'.repeat(4)}`,
    RUN_USER: '10001',
    SSE_KEEPALIVE_SEC: '15'
  }
};

export function runF35Checks({ check, WorldSim, WorldNpcs, WorldView, BeginnerGuide, State }) {
  // An Era with a fully working stack. A tick is at most 0.1 s, so simSpeed 10 makes it 1 s.
  const healthyWorld = (eraIdx) => {
    State.resetAll();
    const world = Object.assign(State.get().world, { started: true, eraIdx, activeStation: null, simSpeed: 10 });
    const { files, topology } = WorldSim.buildCanonicalStack(eraIdx);
    Object.assign(world, { files: { ...world.files, ...files }, topology });
    world.metrics = WorldSim.evaluateWorld(world);
    return world;
  };
  // Changes a file without the alert that an edit raises.
  const setQuietly = (world, file, key, value) => {
    world.files[file] = WorldSim.setKeyInFile(world.files[file], key, value);
  };
  const tick = (world, seconds) => {
    for (let second = 0; second < seconds; second += 1) WorldSim.tick(world, 0.1, {});
  };
  const startFromBareConcrete = (world) => WorldSim.startFloor(world, { beginner: true, beginnerGuide: BeginnerGuide });
  const stepOntoLiveFloor = (world) => WorldSim.startFloor(world, { beginner: false, beginnerGuide: BeginnerGuide });

  check('F35 step 1: Start From Bare Concrete during a career saves the Era and leads back to it', () => {
    for (const completed of [true, false]) {
      const world = healthyWorld(4);
      startFromBareConcrete(world);
      assert.equal(world.eraIdx, 0);
      assert.ok(world.timelineNodes.some(({ eraIdx }) => eraIdx === 4), 'Era 4 is on the Timeline');
      WorldSim.graduateEra0(world, { completed, beginnerGuide: BeginnerGuide });
      assert.equal(world.eraIdx, 4);
    }
  });

  check('F35 step 1: pressing Start From Bare Concrete again in Era 0 still leads back', () => {
    const world = healthyWorld(4);
    startFromBareConcrete(world);
    startFromBareConcrete(world);
    WorldSim.graduateEra0(world, { completed: true, beginnerGuide: BeginnerGuide });
    assert.equal(world.eraIdx, 4);
  });

  check('F35 step 1: Step Onto Live Floor returns from an Era 0 trip, and keeps the Era otherwise', () => {
    for (const goToEra0 of [startFromBareConcrete, (world) => WorldSim.enterEra0(world, { snapshotCurrent: true })]) {
      const world = healthyWorld(4);
      goToEra0(world);
      stepOntoLiveFloor(world);
      assert.equal(world.eraIdx, 4);
      assert.equal(world.era0ReturnIdx, undefined, 'The trip is over');
    }
    const world = healthyWorld(4);
    stepOntoLiveFloor(world);
    assert.equal(world.eraIdx, 4);
  });

  check('F35 step 1: a new career still starts in Era 0 or Era 1', () => {
    for (const [start, eraIdx] of [[startFromBareConcrete, 0], [stepOntoLiveFloor, 1]]) {
      State.resetAll();
      const { world } = State.get();
      start(world);
      assert.equal(world.eraIdx, eraIdx);
      assert.equal(world.era0ReturnIdx, undefined);
      assert.deepEqual(world.timelineNodes.filter((node) => node.eraIdx > 0), []);
    }
  });

  check('F35 step 1: only landing in Era 1 gives the Era 1 welcome mission', () => {
    const hasWelcome = ({ missions }) => missions.some(({ id }) => id === 'm-era-1-lead');
    for (const leaveEra0 of ['world-start', 'world-academy-finish', 'world-academy-skip']) {
      const world = healthyWorld(4);
      startFromBareConcrete(world);
      WorldView.handleAction(leaveEra0);
      assert.equal(world.eraIdx, 4);
      assert.equal(hasWelcome(world), false, leaveEra0);
    }

    State.resetAll();
    WorldView.handleAction('world-start');
    assert.equal(hasWelcome(State.get().world), true);
  });

  // Elena's problem in Era 4, left open until she puts a penalty on the player.
  const penalisedWorld = () => {
    const world = healthyWorld(4);
    setQuietly(world, FLEET, 'prompt_layout', 'timestamp-first');
    tick(world, FIRST_VISIT_SEC);
    assert.equal(world.penalties.elena.code, 'e2-vllm');
    return world;
  };
  const ttftAddedByPenalties = (world) =>
    WorldSim.evaluateWorld(world).ttftMs - WorldSim.evaluateWorld({ ...world, penalties: {} }).ttftMs;

  check('F35 step 2: a penalty waits during Era 0 and counts again on return', () => {
    const world = penalisedWorld();
    const { elena } = world.penalties;
    assert.equal(ttftAddedByPenalties(world), PENALTY_TTFT_MS);
    WorldSim.enterEra0(world, { snapshotCurrent: true });
    tick(world, 5);
    assert.deepEqual(world.penalties, { elena });
    assert.equal(ttftAddedByPenalties(world), 0);
    WorldSim.graduateEra0(world, { beginnerGuide: BeginnerGuide });
    tick(world, 5);
    assert.deepEqual(world.penalties, { elena });
    assert.equal(ttftAddedByPenalties(world), PENALTY_TTFT_MS);
  });

  check('F35 step 2: an edit in Era 0 keeps the penalty, and it clears on return if the problem was fixed', () => {
    const world = penalisedWorld();
    WorldSim.enterEra0(world, { snapshotCurrent: true });
    WorldSim.applyConfigEdit(world, FLEET, WorldSim.setKeyInFile(world.files[FLEET], 'prompt_layout', 'static-first'), {});
    assert.ok(world.penalties.elena);
    WorldSim.graduateEra0(world, { beginnerGuide: BeginnerGuide });
    tick(world, 1);
    assert.deepEqual(world.penalties, {});
  });

  const setRebuild = (world, value) =>
    WorldSim.applyConfigEdit(world, 'Makefile', WorldSim.setKeyInFile(world.files.Makefile, 'REBUILD_CMD', value), {});
  // Era 1 is ready to ship and Maya is on her way to say so.
  const readyWorld = () => {
    const world = healthyWorld(1);
    for (const [file, settings] of Object.entries(READY_ERA_1)) {
      for (const [key, value] of Object.entries(settings)) setQuietly(world, file, key, value);
    }
    tick(world, 1);
    assert.equal(world.interceptNpc.kind, 'celebrate');
    return world;
  };
  // The teammate reaches the player and their dialog opens, as in the view.
  const arrive = (world) => {
    world.interceptNpc.spoken = true;
    world.proactiveDialog = WorldNpcs.buildProactiveMessage(world, world.interceptNpc);
  };
  const isReadyVisitComing = ({ interceptNpc }) => interceptNpc?.kind === 'celebrate';
  // Each way to leave Era 1 and come back to the same ready stack.
  const jumpAwayAndBack = (world) => {
    WorldSim.jumpToEra(world, 2);
    WorldSim.jumpToEra(world, 1);
  };
  const rewind = (world) => {
    WorldSim.saveEraSnapshot(world);
    WorldSim.rewindToTimeline(world, 1);
  };

  check('F35 step 3: a ready-to-ship visit on the way at a jump or rewind comes again', () => {
    for (const change of [jumpAwayAndBack, rewind]) {
      const world = readyWorld();
      change(world);
      assert.equal(world.interceptNpc, null);
      tick(world, 1);
      assert.ok(isReadyVisitComing(world), change.name);
      assert.equal(world.interceptNpc.eraIdx, 1);
    }
  });

  check('F35 step 3: a ready-to-ship visit the player has seen does not come again', () => {
    for (const change of [jumpAwayAndBack, rewind]) {
      for (const dismissed of [true, false]) {
        const world = readyWorld();
        arrive(world);
        if (dismissed) WorldSim.dismissProactiveDialog(world);
        change(world);
        tick(world, FIRST_VISIT_SEC);
        assert.equal(isReadyVisitComing(world), false, change.name);
      }
    }
  });

  check('F35 step 3: a postponed ready-to-ship dialog that is open at a jump counts as seen', () => {
    const world = readyWorld();
    arrive(world);
    setRebuild(world, 'manual'); // a more urgent visit replaces it while its dialog is still open
    setRebuild(world, 'make-down-up');
    assert.equal(world.proactiveDialog.kind, 'celebrate');
    rewind(world);
    tick(world, FIRST_VISIT_SEC);
    assert.equal(isReadyVisitComing(world), false);
  });

  const ship = (world) => {
    const result = WorldSim.shipEra(world, 'clean', { stateApi: State });
    assert.ok(result.ok, result.reason);
    return result;
  };

  check('F35 step 4: shipping cancels the ready-to-ship visit at once, paused or not', () => {
    for (const simSpeed of [0, 10]) {
      const world = Object.assign(readyWorld(), { simSpeed });
      ship(world);
      assert.equal(world.eraIdx, 2);
      assert.equal(world.interceptNpc, null);
    }
  });

  check('F35 step 4: shipping closes an open ready-to-ship dialog', () => {
    const world = readyWorld();
    arrive(world);
    ship(world);
    assert.equal(world.proactiveDialog, null);
    assert.equal(world.interceptNpc, null);
  });

  check('F35 step 4: shipping keeps a dialog about something else open', () => {
    const world = readyWorld();
    setRebuild(world, 'manual');
    arrive(world);
    const opened = world.proactiveDialog;
    assert.equal(opened.kind, 'regression');
    setRebuild(world, 'make-down-up');
    ship(world);
    assert.equal(world.proactiveDialog, opened);
  });

  check('F35 step 4: shipping the last Era ends its ready-to-ship visit too', () => {
    const world = healthyWorld(7);
    world.interceptNpc = { npcId: 'maya', ownerNpc: 'maya', eraIdx: 7, kind: 'celebrate', issueId: '', spoken: false, sinceSec: 0 };
    world.proactiveEraCleanNotified[7] = true;
    const { endingId } = WorldSim.shipEra(world, 'debt', { stateApi: State });
    assert.ok(endingId);
    assert.equal(world.interceptNpc, null);
    assert.ok(world.proactiveEraCleanNotified[7], 'It is not raised again after the ending');
  });

  check('F35 step 4: a failed ship leaves the visit alone', () => {
    const world = readyWorld();
    const { interceptNpc } = world;
    setQuietly(world, 'Makefile', 'REBUILD_CMD', 'manual');
    assert.equal(WorldSim.shipEra(world, 'clean', { stateApi: State }).ok, false);
    assert.equal(world.interceptNpc, interceptNpc);
  });

  check('F35 step 5: no ready-to-ship visit comes after the ending', () => {
    const world = readyWorld();
    Object.assign(world, { interceptNpc: null, proactiveEraCleanNotified: {}, endingId: 'staff-architect' });
    tick(world, FIRST_VISIT_SEC);
    assert.equal(world.interceptNpc, null);
    WorldSim.jumpToEra(world, 1); // playing on after the ending
    tick(world, 1);
    assert.ok(isReadyVisitComing(world));
  });

  check('F35 step 5: alerts work in Era 1 after Start From Bare Concrete and a jump or rewind back', () => {
    for (const goBack of [WorldSim.jumpToEra, WorldSim.rewindToTimeline]) {
      const world = healthyWorld(1);
      startFromBareConcrete(world);
      goBack(world, 1);
      world.simSpeed = 10; // the trip sets it to 1
      setQuietly(world, 'Makefile', 'REBUILD_CMD', 'manual');
      tick(world, FIRST_VISIT_SEC + 1);
      assert.equal(world.interceptNpc?.issueId, 'e1-make', goBack.name);
    }
  });
}
