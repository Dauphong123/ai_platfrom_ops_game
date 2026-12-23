// F35: changing Era never loses the player's place, a penalty or the ready-to-ship message. Called from tests/verify.mjs.
// The real buttons are pressed in tests/smoke/game.spec.mjs.
import assert from 'node:assert/strict';

const FIRST_VISIT_SEC = 95;
const PENALTY_TTFT_MS = 90;
const FLEET = 'platform/gpu/fleet.yaml';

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
}
