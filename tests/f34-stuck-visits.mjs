// F34: every teammate visit reaches the player or ends. Called from tests/verify.mjs.
// That the teammate really walks over is checked in tests/smoke/dialog.spec.mjs.
import assert from 'node:assert/strict';

const VISIT_GAP_SEC = 60;
const FIRST_VISIT_SEC = 95;
const FLEET = 'platform/gpu/fleet.yaml';
const MAX_ALERT_LENGTH = 260;
// What the working Era 1 stack still lacks to be ready to ship.
const READY_DOCKERFILE = {
  BASE_IMAGE: `python:3.12-slim@sha256:${'4c7f1a2e9b3d58f0'.repeat(4)}`,
  RUN_USER: '10001',
  SSE_KEEPALIVE_SEC: '15'
};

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

  check('F34 step 3: fixing a problem cancels its visit, whatever kind it is', () => {
    const regression = worldWithRegression();
    const normal = healthyWorld(1);
    setQuietly(normal, 'Makefile', 'REBUILD_CMD', 'manual');
    tick(normal, FIRST_VISIT_SEC);
    for (const world of [regression, normal]) {
      const { kind } = world.interceptNpc;
      edit(world, 'Makefile', 'REBUILD_CMD', 'make-down-up');
      assert.equal(world.interceptNpc, null, `${kind} visit`);
    }

    const faulty = healthyWorld(3);
    faulty.topology.gpu2Cordoned = false;
    tick(faulty, 121);
    assert.deepEqual([faulty.interceptNpc.kind, faulty.interceptNpc.issueId], ['fault', 'fault-xid79']);
    faulty.topology.gpu2Cordoned = true;
    const visits = names(run(faulty, 2));
    assert.ok(!visits.some((visit) => visit.startsWith('fault')) && faulty.interceptNpc?.issueId !== 'fault-xid79', 'fault visit');
  });

  check('F34 step 3: the visit is cancelled even if that teammate has another open problem', () => {
    const world = healthyWorld(1);
    setQuietly(world, 'Makefile', 'REBUILD_CMD', 'manual');
    setQuietly(world, 'apps/proxy/Dockerfile', 'ENTRYPOINT_FORM', 'shell');
    const mayas = WorldSim.evaluateWorld(world).issues.filter(({ severity, ownerNpc }) => severity === 'crit' && ownerNpc === 'maya');
    assert.ok(mayas.length > 1, 'Maya has two problems');
    tick(world, FIRST_VISIT_SEC);
    assert.equal(world.interceptNpc.issueId, 'e1-make');
    edit(world, 'Makefile', 'REBUILD_CMD', 'make-down-up');
    assert.equal(world.interceptNpc, null);
    assert.ok(world.penalties.maya, 'Her penalty stays while she has an open problem');
  });

  check('F34 step 3: a visit about an open problem is not cancelled when another one is fixed', () => {
    const world = healthyWorld(1);
    setQuietly(world, 'Makefile', 'CLOUD_VM', 'none');
    edit(world, 'Makefile', 'REBUILD_CMD', 'manual');
    edit(world, 'Makefile', 'CLOUD_VM', 'full-vm');
    tick(world, 5);
    assert.equal(world.interceptNpc.issueId, 'e1-make');
  });

  check('F34 step 3: after a fix ends a visit, the next normal one waits the full gap', () => {
    const world = healthyWorld(1);
    setQuietly(world, 'Makefile', 'REBUILD_CMD', 'manual');
    setQuietly(world, 'Makefile', 'CLOUD_VM', 'none');
    tick(world, 2 * FIRST_VISIT_SEC); // Maya never gets to the player
    const { issueId } = world.interceptNpc;
    assert.equal(issueId, 'e1-make');
    const fixedAt = Math.round(world.simTimeSec);
    edit(world, 'Makefile', 'REBUILD_CMD', 'make-down-up');
    const [next] = run(world, VISIT_GAP_SEC + 2);
    assert.equal(next.visit, 'error:e1-vm');
    assert.ok(next.at - fixedAt >= VISIT_GAP_SEC, `${next.at - fixedAt} s after the fix`);
  });

  check('F34 step 3: a breaking edit and an Era-ready visit do not wait for the gap', () => {
    const world = worldWithRegression();
    edit(world, 'Makefile', 'REBUILD_CMD', 'make-down-up');
    edit(world, 'Makefile', 'CLOUD_VM', 'none');
    assert.equal(world.interceptNpc.issueId, 'e1-vm');

    const ready = healthyWorld(1);
    setQuietly(ready, 'Makefile', 'BILLING_ALERT_EUR', '50');
    for (const [key, value] of Object.entries(READY_DOCKERFILE)) setQuietly(ready, 'apps/proxy/Dockerfile', key, value);
    ready.metrics = WorldSim.evaluateWorld(ready);
    assert.deepEqual(ready.metrics.issues.map(({ id }) => id), [], 'Era 1 is ready to ship');
    edit(ready, 'Makefile', 'REBUILD_CMD', 'manual');
    edit(ready, 'Makefile', 'REBUILD_CMD', 'make-down-up');
    assert.deepEqual(names(run(ready, 2)), ['celebrate:']);
  });

  check('F34 step 3: a fix leaves an open dialog until the player dismisses it', () => {
    for (const makeWorld of [worldWithRegression, () => {
      const world = healthyWorld(1);
      setQuietly(world, 'Makefile', 'REBUILD_CMD', 'manual');
      tick(world, FIRST_VISIT_SEC);
      return world;
    }]) {
      const world = makeWorld();
      const opened = arrive(world);
      setQuietly(world, 'Makefile', 'CLOUD_VM', 'none');
      edit(world, 'Makefile', 'REBUILD_CMD', 'make-down-up');
      assert.deepEqual(run(world, 3 * FIRST_VISIT_SEC), [], 'Nobody comes to replace the dialog');
      assert.equal(world.proactiveDialog, opened);
      WorldSim.dismissProactiveDialog(world);
      assert.ok(names(run(world, VISIT_GAP_SEC + 1)).includes('error:e1-vm'), 'Visits go on afterwards');
    }
  });

  const reload = (world, changes = {}) => WorldSim.hydrateWorld({ ...JSON.parse(JSON.stringify(world)), ...changes });

  check('F34 step 4: a save whose visit was delivered but has no open dialog gets visits again', () => {
    const world = worldWithRegression();
    world.bootcampDone = true;
    world.interceptNpc.spoken = true; // as a trip to Era 0 left it before F34
    const reloaded = reload(world);
    assert.equal(reloaded.interceptNpc, null);
    assert.ok(names(run(reloaded, 2 * FIRST_VISIT_SEC)).includes('error:e1-make'));

    const inEra0 = reload(world, { eraIdx: 0, era0ReturnIdx: 1 });
    WorldSim.graduateEra0(inEra0, {});
    assert.ok(names(run(inEra0, 2 * FIRST_VISIT_SEC)).includes('error:e1-make'), 'Also when saved in Era 0');
  });

  check('F34 step 4: in a save where an absent teammate is on the way, the Era\'s lead comes instead', () => {
    const world = healthyWorld(3);
    world.bootcampDone = true;
    breakElenasProblem(world);
    const { ownerNpc, ...visitBeforeF34 } = { ...world.interceptNpc, npcId: 'elena' };
    assert.equal(ownerNpc, 'elena');
    const stuck = { interceptNpc: visitBeforeF34 };
    const inEra0 = reload(world, { ...stuck, eraIdx: 0, era0ReturnIdx: 3 });
    WorldSim.graduateEra0(inEra0, {});
    for (const reloaded of [reload(world, stuck), inEra0]) {
      tick(reloaded, 1);
      assert.deepEqual([reloaded.interceptNpc.npcId, reloaded.interceptNpc.issueId], ['devon', 'e2-vllm']);
      assert.match(arrive(reloaded).text, /^I'm here for Elena\. /);
    }
  });

  check('F34 step 4: a replaced visit of an absent teammate in an old save comes back with the lead', () => {
    const world = healthyWorld(3);
    breakElenasProblem(world);
    const { ownerNpc, ...visitBeforeF34 } = { ...world.interceptNpc, npcId: 'elena' };
    const reloaded = reload(world, { interceptNpc: null, postponedVisits: [visitBeforeF34], lastGlobalInterceptAt: -999 });
    tick(reloaded, 1);
    assert.deepEqual([reloaded.interceptNpc.npcId, reloaded.interceptNpc.ownerNpc], ['devon', 'elena']);
  });

  check('F34 step 4: a damaged visit is dropped, and healthy ones are unchanged', () => {
    const world = worldWithRegression();
    for (const interceptNpc of [{}, { npcId: 5, issueId: 'e1-make' }, 'x', []]) {
      assert.equal(reload(world, { interceptNpc }).interceptNpc, null, JSON.stringify(interceptNpc));
    }
    const onTheWay = JSON.parse(JSON.stringify(world));
    assert.deepEqual(reload(world).interceptNpc, onTheWay.interceptNpc);
    arrive(world);
    const talking = JSON.parse(JSON.stringify(world));
    const reloaded = reload(world);
    assert.deepEqual([reloaded.interceptNpc, reloaded.proactiveDialog], [talking.interceptNpc, talking.proactiveDialog]);
  });

  check('F34 step 5: visits go on after starting the Floor again from Help & Wiki with a dialog open', () => {
    for (const beginner of [false, true]) {
      const world = worldWithRegression();
      arrive(world);
      world.bootcampDone = true;
      WorldSim.startFloor(world, { beginner });
      if (beginner) WorldSim.graduateEra0(world, {});
      world.simSpeed = 10; // starting the Floor as a beginner resets it
      assert.equal(world.interceptNpc, null, 'The visit counts as dismissed');
      assert.ok(names(run(world, 3 * FIRST_VISIT_SEC)).includes('error:e1-make'), `beginner: ${beginner}`);
    }
  });

  check('F34 step 5: a visit under way when the Era changes comes from someone on the Floor there', () => {
    const world = healthyWorld(5);
    breakElenasProblem(world);
    assert.equal(world.interceptNpc.npcId, 'elena');
    world.eraIdx = 3;
    tick(world, 1);
    assert.deepEqual([world.interceptNpc.npcId, world.interceptNpc.issueId], ['devon', 'e2-vllm']);
  });

  check('F34 step 5: an Era-ready visit does not follow the player to another Era', () => {
    const world = healthyWorld(1);
    world.eraIdx = 3;
    world.proactiveEraCleanNotified[3] = true;
    world.interceptNpc = { npcId: 'devon', ownerNpc: 'devon', kind: 'celebrate', issueId: '', eraIdx: 3, spoken: false };
    world.eraIdx = 1;
    setQuietly(world, 'Makefile', 'REBUILD_CMD', 'manual');
    assert.ok(names(run(world, 2 * FIRST_VISIT_SEC)).includes('error:e1-make'));
    assert.ok(!world.proactiveEraCleanNotified[3], 'It is raised again in its own Era');
  });

  check('F34 step 5: no normal or Era-ready visit replaces an open dialog after a newer visit was cancelled', () => {
    for (const isEraReady of [false, true]) {
      const world = healthyWorld(1);
      setQuietly(world, 'Makefile', 'BILLING_ALERT_EUR', '50');
      for (const [key, value] of Object.entries(READY_DOCKERFILE)) setQuietly(world, 'apps/proxy/Dockerfile', key, value);
      edit(world, 'Makefile', 'REBUILD_CMD', 'manual');
      const opened = arrive(world);
      edit(world, 'Makefile', 'CLOUD_VM', 'none');
      edit(world, 'Makefile', 'CLOUD_VM', 'full-vm');
      assert.equal(world.interceptNpc, null);
      if (!isEraReady) setQuietly(world, 'apps/proxy/Dockerfile', 'ENTRYPOINT_FORM', 'shell');
      edit(world, 'Makefile', 'REBUILD_CMD', 'make-down-up');
      assert.deepEqual(run(world, 3 * FIRST_VISIT_SEC), []);
      assert.equal(world.proactiveDialog, opened);
      WorldSim.dismissProactiveDialog(world);
      assert.deepEqual(names(run(world, VISIT_GAP_SEC + 1)), [isEraReady ? 'celebrate:' : 'error:e1-pid1']);
    }
  });

  check('F34 step 5: a damaged owner in a saved visit is ignored', () => {
    const world = worldWithRegression();
    for (const ownerNpc of [5, {}, null, true]) {
      const visit = { ...world.interceptNpc, ownerNpc };
      const reloaded = reload(world, { interceptNpc: visit });
      tick(reloaded, 1);
      assert.match(arrive(reloaded).speakerName, /^Maya/);
      const later = reload(world, { interceptNpc: null, postponedVisits: [visit], lastGlobalInterceptAt: -999 });
      tick(later, 1);
      assert.match(arrive(later).speakerName, /^Maya/);
    }
  });
}
