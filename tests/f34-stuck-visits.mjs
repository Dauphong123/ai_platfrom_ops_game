// F34: every teammate visit reaches the player or ends. Called from tests/verify.mjs.
// That the teammate really walks over is checked in tests/smoke/dialog.spec.mjs.
import assert from 'node:assert/strict';

const VISIT_GAP_SEC = 60;
const FIRST_VISIT_SEC = 95;
const FLEET = 'platform/gpu/fleet.yaml';
const MAX_ALERT_LENGTH = 260;

export function runF34Checks({ check, WorldSim, WorldNpcs, WORLD_DATA, State }) {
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
  const edit = (world, file, key, value) => WorldSim.applyConfigEdit(world, file, WorldSim.setKeyInFile(world.files[file], key, value), {});
  const tick = (world, seconds, hooks = {}) => {
    for (let second = 0; second < seconds; second += 1) WorldSim.tick(world, 0.1, hooks);
  };
  const isOnFloor = ({ eraIdx }, npcId) => WORLD_DATA.WORLD_ERAS[eraIdx].activeNpcs.includes(npcId);
  // The teammate reaches the player and their dialog opens, as in the view.
  const arrive = (world) => {
    world.interceptNpc.spoken = true;
    world.proactiveDialog = WorldNpcs.buildProactiveMessage(world, world.interceptNpc);
    return world.proactiveDialog;
  };
  // Runs the simulation and returns the visits. Only teammates on the Floor arrive, and each is dismissed at once.
  const run = (world, seconds) => {
    const visits = [];
    for (let second = 0; second < seconds; second += 1) {
      tick(world, 1, { onIntercept: ({ npcId, issueId, kind }) => visits.push({ npcId, visit: `${kind}:${issueId}`, at: Math.round(world.simTimeSec) }) });
      const { interceptNpc } = world;
      if (!interceptNpc || interceptNpc.spoken || !isOnFloor(world, interceptNpc.npcId)) continue;
      arrive(world);
      WorldSim.dismissProactiveDialog(world);
    }
    return visits;
  };
  const names = (visits) => visits.map(({ visit }) => visit);
  const breakElenasProblem = (world) => edit(world, FLEET, 'prompt_layout', 'timestamp-first');

  check('F34 step 1: the Era\'s lead comes about a problem whose owner is not on the Floor, and says so', () => {
    for (const eraIdx of [3, 4]) {
      const world = healthyWorld(eraIdx);
      setQuietly(world, FLEET, 'prompt_layout', 'timestamp-first');
      tick(world, FIRST_VISIT_SEC);
      assert.equal(world.interceptNpc.issueId, 'e2-vllm');
      assert.equal(world.interceptNpc.npcId, 'devon');
      const { speakerName, text, shortText } = arrive(world);
      assert.match(speakerName, /^Devon/);
      assert.match(text, /^I'm here for Elena\. /);
      assert.match(shortText, /, I'm here for Elena: /);
    }
  });

  check('F34 step 1: breaking edits and faults of an absent owner are brought by the lead too', () => {
    const broken = healthyWorld(3);
    breakElenasProblem(broken);
    assert.deepEqual([broken.interceptNpc.npcId, broken.interceptNpc.kind], ['devon', 'regression']);

    const faulty = healthyWorld(4);
    setQuietly(faulty, FLEET, 'prompt_layout', 'timestamp-first');
    const faults = WORLD_DATA.RECURRING_FAULTS.filter((fault) => fault.minEra <= 4 && !fault.isResolved(WorldSim.evaluateWorld(faulty).parsed, faulty));
    faulty.faultSeq = faults.findIndex(({ id }) => id === 'fault-prefix-drop');
    assert.ok(faulty.faultSeq >= 0);
    const raised = [];
    tick(faulty, 121, { onIntercept: ({ npcId, issueId }) => raised.push(`${npcId}:${issueId}`) });
    assert.ok(raised.includes('devon:fault-prefix-drop'), raised.join());
  });

  check('F34 step 1: the trust loss, the penalty and the Phone alert stay with the owner', () => {
    const world = healthyWorld(3);
    const { npcTrust } = State.get().profile;
    const before = { ...npcTrust };
    setQuietly(world, FLEET, 'prompt_layout', 'timestamp-first');
    tick(world, FIRST_VISIT_SEC);
    assert.ok(npcTrust.elena < before.elena);
    assert.equal(npcTrust.devon, before.devon);
    assert.deepEqual(Object.keys(world.penalties), ['elena']);
    const alert = world.notifications.find(({ from }) => from.startsWith('INTERCEPT'));
    assert.equal(alert.from, 'INTERCEPT · ELENA');
    assert.match(alert.text, /^DEVON is walking over for ELENA about: /);
    assert.equal(alert.station, 'npc:devon', 'It leads to the teammate who is on the Floor');
  });

  check('F34 step 1: other problems get their visits while the absent owner\'s problem is open', () => {
    const world = healthyWorld(3);
    world.topology.gpu2Cordoned = true;
    setQuietly(world, FLEET, 'prompt_layout', 'timestamp-first');
    setQuietly(world, 'Makefile', 'REBUILD_CMD', 'manual');
    const visits = names(run(world, 1000));
    for (const issueId of ['e1-make', 'e2-vllm']) {
      assert.ok(visits.filter((visit) => visit === `error:${issueId}`).length > 2, `${issueId}: ${visits.join()}`);
    }
  });

  check('F34 step 1: a teammate on the Floor still comes in person', () => {
    const world = healthyWorld(5);
    breakElenasProblem(world);
    assert.equal(world.interceptNpc.npcId, 'elena');
    assert.doesNotMatch(arrive(world).text, /here for/);
  });

  check('F34 step 1: a replaced visit from the lead still names the owner when it comes back', () => {
    const world = healthyWorld(3);
    breakElenasProblem(world);
    edit(world, 'Makefile', 'REBUILD_CMD', 'manual');
    arrive(world);
    WorldSim.dismissProactiveDialog(world);
    tick(world, VISIT_GAP_SEC + 1);
    assert.deepEqual([world.interceptNpc.npcId, world.interceptNpc.issueId], ['devon', 'e2-vllm']);
    assert.match(arrive(world).text, /^I'm here for Elena\. /);
  });

  check('F34 step 1: alerts brought by the lead stay within 260 characters', () => {
    const world = healthyWorld(4);
    const problems = [...WorldSim.ISSUE_RULES.filter(({ eraIdx }) => eraIdx <= 4), ...WORLD_DATA.RECURRING_FAULTS.filter(({ minEra }) => minEra <= 4)]
      .filter(({ ownerNpc }) => !isOnFloor(world, ownerNpc));
    assert.ok(problems.length >= 2);
    for (const { id, ownerNpc, title, symptom } of problems) {
      for (const kind of ['regression', 'fault', 'error']) {
        const { shortText } = WorldNpcs.buildProactiveMessage(world, { npcId: 'devon', ownerNpc, kind, issueId: id, reason: title, symptom });
        assert.ok(shortText.length <= MAX_ALERT_LENGTH, `${id} ${kind}: ${shortText.length}`);
      }
    }
  });

  const visitEra0 = (world, seconds) => {
    world.bootcampDone = true; // leaving Era 0 unfinished would repair the Era 1 files
    WorldSim.enterEra0(world, { snapshotCurrent: true });
    tick(world, seconds);
    WorldSim.graduateEra0(world, {});
  };
  // Era 1 where the player's own edit just brought Maya over.
  const worldWithRegression = () => {
    const world = healthyWorld(1);
    edit(world, 'Makefile', 'REBUILD_CMD', 'manual');
    assert.equal(world.interceptNpc.kind, 'regression');
    return world;
  };

  check('F34 step 2: visits go on after a trip to Era 0 with a dialog open', () => {
    for (const secondsInEra0 of [0, 5, 200]) {
      const world = worldWithRegression();
      arrive(world);
      visitEra0(world, secondsInEra0);
      assert.equal(world.interceptNpc, null, 'The visit counts as dismissed');
      const visits = run(world, 3 * FIRST_VISIT_SEC);
      assert.ok(names(visits).includes('error:e1-make'), `The open problem gets its normal turns (${secondsInEra0} s in Era 0)`);
      assert.ok(!names(visits).includes('regression:e1-make'), 'The dismissed visit does not come back');
    }
  });

  check('F34 step 2: a teammate still on the way keeps coming after a trip to Era 0', () => {
    const regression = worldWithRegression();
    const normal = healthyWorld(1);
    setQuietly(normal, 'Makefile', 'REBUILD_CMD', 'manual');
    tick(normal, FIRST_VISIT_SEC);
    for (const world of [regression, normal]) {
      const { kind } = world.interceptNpc;
      visitEra0(world, 5);
      tick(world, 1);
      assert.ok(world.interceptNpc, `The ${kind} visit goes on`);
      assert.deepEqual([world.interceptNpc.issueId, world.interceptNpc.spoken], ['e1-make', false]);
    }
  });

  check('F34 step 2: going to Era 0 with an old dialog open keeps the new teammate on the way', () => {
    const world = worldWithRegression();
    arrive(world);
    edit(world, 'Makefile', 'CLOUD_VM', 'none');
    visitEra0(world, 5);
    assert.deepEqual([world.interceptNpc.issueId, world.interceptNpc.spoken], ['e1-vm', false]);
    assert.deepEqual(world.postponedVisits, [], 'The old visit was dismissed');
  });
}
