// F33: alerts name the right problem and no waiting visit is lost. Called from tests/verify.mjs.
import assert from 'node:assert/strict';

const VISIT_GAP_SEC = 60;
const FIRST_VISIT_SEC = 95;
const DOCKERFILE = 'apps/proxy/Dockerfile';
const READY_FIXES = {
  BASE_IMAGE: 'python:3.12-slim@sha256:4c7f1a2e9b3d58f06e1a7c9d2b4f8e30a5c6d7e8f9012a3b4c5d6e7f8091a2b3',
  RUN_USER: '10001',
  SSE_KEEPALIVE_SEC: '15'
};

export function runF33Checks({ check, WorldSim, WorldNpcs, State, bootAppVm, ROOT, scriptMatches }) {
  // A tick is at most 0.1 s, so simSpeed 10 makes it 1 s.
  const newWorld = (eraIdx) => {
    State.resetAll();
    return Object.assign(State.get().world, { started: true, eraIdx, activeStation: null, simSpeed: 10 });
  };
  const setKeys = (text, values) => Object.entries(values)
    .reduce((updated, [key, value]) => WorldSim.setKeyInFile(updated, key, value), text);

  // Era 1 with only the given Makefile values changed from a fully working stack.
  const worldWithMakefile = (values) => {
    const world = newWorld(1);
    const { files, topology } = WorldSim.buildCanonicalStack(1);
    Object.assign(world, { files: { ...files, Makefile: setKeys(files.Makefile, values) }, topology });
    world.metrics = WorldSim.evaluateWorld(world);
    return world;
  };

  // Applies an edit to the Makefile and returns every alert it raised.
  const editMakefile = (world, values) => {
    const raised = { visits: [], alerts: [], phone: [] };
    const known = new Set(world.notifications);
    WorldSim.applyConfigEdit(world, 'Makefile', setKeys(world.files.Makefile, values), {
      onIntercept: ({ issueId, kind }) => raised.visits.push(`${kind}:${issueId}`),
      onAlert: (severity, { id }) => raised.alerts.push(`${severity}:${id}`)
    });
    raised.phone = world.notifications.filter((note) => !known.has(note)).map(({ severity, text }) => ({ severity, text }));
    return raised;
  };

  check('F33 step 1: a breaking change alerts about the problem it caused, not an older one in the same file', () => {
    const world = worldWithMakefile({ REBUILD_CMD: 'manual' });
    const { visits, alerts, phone } = editMakefile(world, { CLOUD_VM: 'none' });
    assert.deepEqual(visits, ['regression:e1-vm']);
    assert.deepEqual(alerts, ['crit:e1-vm']);
    const { title } = world.metrics.issues.find(({ id }) => id === 'e1-vm');
    assert.deepEqual(phone, [{ severity: 'crit', text: `Regression in Makefile: ${title}` }]);
  });

  check('F33 step 1: an edit that fixes one critical problem and causes another still alerts', () => {
    const world = worldWithMakefile({ REBUILD_CMD: 'manual' });
    const { visits, alerts } = editMakefile(world, { REBUILD_CMD: 'make-down-up', CLOUD_VM: 'none' });
    assert.deepEqual(visits, ['regression:e1-vm']);
    assert.deepEqual(alerts, ['crit:e1-vm']);
  });

  check('F33 step 1: an edit that causes several problems names the first and leaves the others their turns', () => {
    const world = worldWithMakefile({});
    const { visits } = editMakefile(world, { REBUILD_CMD: 'manual', CLOUD_VM: 'none' });
    assert.deepEqual(visits, ['regression:e1-make']);
    assert.deepEqual(Object.keys(world.lastEscalationAt), ['e1-make']);
    assert.deepEqual(Object.keys(world.lastAlertAt), ['e1-make']);
  });

  check('F33 step 1: an edit that causes nothing new raises no alert', () => {
    const world = worldWithMakefile({ REBUILD_CMD: 'manual', CLOUD_VM: 'none' });
    assert.deepEqual(editMakefile(world, {}), { visits: [], alerts: [], phone: [] });
    const fixed = editMakefile(world, { REBUILD_CMD: 'make-down-up' });
    assert.deepEqual([fixed.visits, fixed.alerts], [[], []]);
    assert.deepEqual(fixed.phone.map(({ severity }) => severity), ['ok'], 'Fixing a problem still sends the good news');
  });

  const tick = (world, seconds, hooks = {}) => {
    for (let second = 0; second < seconds; second += 1) WorldSim.tick(world, 0.1, hooks);
  };
  // The teammate reaches the player and their dialog opens, as in the view.
  const arrive = (world) => {
    world.interceptNpc.spoken = true;
    world.proactiveDialog = WorldNpcs.buildProactiveMessage(world, world.interceptNpc);
  };
  // Runs the simulation, dismissing every visit as soon as it arrives, and returns the visits.
  const run = (world, seconds) => {
    const visits = [];
    for (let second = 0; second < seconds; second += 1) {
      tick(world, 1, { onIntercept: ({ issueId, kind }) => visits.push({ visit: `${kind}:${issueId}`, at: Math.round(world.simTimeSec) }) });
      if (!world.interceptNpc) continue;
      arrive(world);
      WorldSim.dismissProactiveDialog(world);
    }
    return visits;
  };
  // Era 1 with every warning fixed too, so it is ready to ship.
  const readyWorld = () => {
    const world = worldWithMakefile({ BILLING_ALERT_EUR: '50' });
    world.files[DOCKERFILE] = setKeys(world.files[DOCKERFILE], READY_FIXES);
    tick(world, 1);
    assert.ok(world.metrics.eraReadyClean);
    return world;
  };
  const trustIn = (npcId) => State.get().profile.npcTrust[npcId];

  // Maya is on the way about e1-make when the player breaks CLOUD_VM.
  const worldWithReplacedVisit = () => {
    const world = worldWithMakefile({ REBUILD_CMD: 'manual' });
    tick(world, FIRST_VISIT_SEC);
    assert.equal(world.interceptNpc.issueId, 'e1-make');
    editMakefile(world, { CLOUD_VM: 'none' });
    assert.equal(world.interceptNpc.issueId, 'e1-vm', 'The new problem goes first');
    return world;
  };
  const meetTeammate = (world) => {
    arrive(world);
    WorldSim.dismissProactiveDialog(world);
  };

  check('F33 step 2: a replaced visit comes back after the usual gap, once, with no second trust loss', () => {
    const world = worldWithReplacedVisit();
    const { ownerNpc } = world.metrics.issues.find(({ id }) => id === 'e1-make');
    const trustBefore = trustIn(ownerNpc);
    const phoneBefore = new Set(world.notifications);
    meetTeammate(world);
    const visits = run(world, VISIT_GAP_SEC + 1);
    assert.deepEqual(visits, [{ visit: 'error:e1-make', at: FIRST_VISIT_SEC + VISIT_GAP_SEC }]);
    assert.equal(trustIn(ownerNpc), trustBefore, 'No second trust loss');
    const newPhoneAlerts = world.notifications.filter((note) => !phoneBefore.has(note));
    assert.ok(!newPhoneAlerts.some(({ from }) => from.startsWith('INTERCEPT')), 'No second Phone alert either');

    const next = run(world, 2 * FIRST_VISIT_SEC);
    assert.equal(next[0].visit, 'error:e1-vm', 'The normal turn order goes on');
    assert.ok(trustIn(ownerNpc) < trustBefore, 'Later visits cost trust as usual');
  });

  check('F33 step 2: a visit replaced after its dialog opened comes back too', () => {
    const world = worldWithMakefile({ REBUILD_CMD: 'manual' });
    tick(world, FIRST_VISIT_SEC);
    arrive(world);
    editMakefile(world, { CLOUD_VM: 'none' });
    meetTeammate(world);
    assert.deepEqual(run(world, VISIT_GAP_SEC + 1).map(({ visit }) => visit), ['error:e1-make']);
  });

  check('F33 step 2: several replaced visits all come back, one per gap', () => {
    const world = worldWithMakefile({});
    editMakefile(world, { REBUILD_CMD: 'manual' });
    editMakefile(world, { CLOUD_VM: 'none' });
    WorldSim.applyConfigEdit(world, DOCKERFILE, '');
    const lastCaused = world.interceptNpc.issueId;
    assert.ok(!['e1-make', 'e1-vm'].includes(lastCaused));
    meetTeammate(world);
    const visits = run(world, 2 * VISIT_GAP_SEC + 2);
    assert.deepEqual(visits.slice(0, 2).map(({ visit }) => visit), ['regression:e1-make', 'regression:e1-vm']);
    assert.ok(visits[1].at - visits[0].at >= VISIT_GAP_SEC);
  });

  check('F33 step 2: a replaced visit does not come back once its problem is fixed', () => {
    const world = worldWithReplacedVisit();
    editMakefile(world, { REBUILD_CMD: 'make-down-up' });
    meetTeammate(world);
    assert.deepEqual(run(world, VISIT_GAP_SEC + 5), []);
    assert.deepEqual(world.postponedVisits, []);
  });

  check('F33 step 2: a replaced visit comes back even when other problems have waited longer', () => {
    const world = newWorld(1);
    WorldSim.patchFileKey(world, 'Makefile', 'CLOUD_VM', 'full-vm');
    tick(world, FIRST_VISIT_SEC);
    assert.equal(world.interceptNpc.issueId, 'e1-make');
    editMakefile(world, { CLOUD_VM: 'none' });
    meetTeammate(world);
    const visits = run(world, 2 * VISIT_GAP_SEC + 2).map(({ visit }) => visit);
    assert.deepEqual(visits, ['error:e1-make', 'error:e1-pid1']);
  });

  check('F33 step 2: a replaced visit does not follow the player to another Era', () => {
    const world = worldWithMakefile({});
    editMakefile(world, { REBUILD_CMD: 'manual' });
    editMakefile(world, { CLOUD_VM: 'none' });
    meetTeammate(world);
    world.eraIdx = 2; // Era 1 problems stay open in Era 2
    const visits = run(world, 4 * VISIT_GAP_SEC).map(({ visit }) => visit);
    assert.ok(visits.includes('error:e1-make'), 'The open problem still gets normal visits');
    assert.ok(!visits.includes('regression:e1-make'), 'The old visit is dropped');

    const jumped = worldWithReplacedVisit();
    WorldSim.jumpToEra(jumped, 3);
    assert.deepEqual(jumped.postponedVisits, []);
    const rewound = worldWithReplacedVisit();
    WorldSim.rewindToTimeline(rewound, 1);
    assert.deepEqual(rewound.postponedVisits, []);
  });

  check('F33 step 2: dismissing the old dialog leaves the new teammate on the way', () => {
    const world = worldWithMakefile({ REBUILD_CMD: 'manual' });
    tick(world, FIRST_VISIT_SEC);
    arrive(world);
    editMakefile(world, { CLOUD_VM: 'none' });
    const dismissed = WorldSim.dismissProactiveDialog(world);
    assert.equal(dismissed.issueId, 'e1-make');
    assert.equal(world.proactiveDialog, null);
    assert.equal(world.interceptNpc.issueId, 'e1-vm');
    meetTeammate(world);
    assert.equal(world.interceptNpc, null);
    assert.deepEqual(run(world, VISIT_GAP_SEC + 1), [], 'A dismissed visit has had its turn');
  });

  check('F33 step 2: replying to the old dialog leaves the new teammate on the way, also when it is the same one', () => {
    const { ctx } = bootAppVm(ROOT, scriptMatches);
    const { State: AppState, WorldView } = ctx.AIPE;
    const { world } = AppState.get();
    Object.assign(world, { started: true, eraIdx: 1, activeStation: null });
    const visit = (issueId, spoken) => ({ npcId: 'maya', kind: 'regression', issueId, spoken, eraIdx: 1 });
    world.proactiveDialog = { npcId: 'maya', kind: 'error', issueId: 'e1-make' };
    world.interceptNpc = visit('e1-vm', false);
    WorldView.handleAction('world-proactive-chat');
    assert.equal(world.activeStation, 'npc:maya');
    assert.equal(world.interceptNpc && world.interceptNpc.issueId, 'e1-vm');

    world.interceptNpc = visit('e1-vm', true);
    world.proactiveDialog = { npcId: 'maya', kind: 'regression', issueId: 'e1-vm' };
    WorldView.handleAction('world-proactive-chat');
    assert.equal(world.interceptNpc, null, 'Replying to the current dialog ends that visit');
  });

  check('F33 step 2: a replaced Era-ready visit comes back only if the Era is ready again', () => {
    const world = readyWorld();
    assert.equal(world.interceptNpc.kind, 'celebrate');
    editMakefile(world, { CLOUD_VM: 'none' });
    meetTeammate(world);
    assert.ok(!run(world, 30).some(({ visit }) => visit.startsWith('celebrate')), 'Not while something is broken');
    editMakefile(world, { CLOUD_VM: 'full-vm' });
    assert.deepEqual(run(world, 30).map(({ visit }) => visit), ['celebrate:']);
    assert.deepEqual(run(world, 30), [], 'Only once');
  });

  check('F33 step 2: a dismissed Era-ready visit does not come back, even with another teammate on the way', () => {
    const world = readyWorld();
    arrive(world);
    editMakefile(world, { CLOUD_VM: 'none' });
    WorldSim.dismissProactiveDialog(world);
    meetTeammate(world);
    editMakefile(world, { CLOUD_VM: 'full-vm' });
    assert.deepEqual(run(world, 30), []);
  });

  check('F33 step 2: a dismissed visit stays dismissed when the new teammate\'s visit ended first', () => {
    const world = worldWithMakefile({ REBUILD_CMD: 'manual' });
    tick(world, FIRST_VISIT_SEC);
    arrive(world);
    editMakefile(world, { CLOUD_VM: 'none' });
    WorldSim.setActiveStation(world, `npc:${world.interceptNpc.npcId}`); // the player opens the new teammate's chat first
    WorldSim.dismissProactiveDialog(world);
    assert.deepEqual(run(world, VISIT_GAP_SEC + 1), []);

    const ready = readyWorld();
    arrive(ready);
    editMakefile(ready, { CLOUD_VM: 'none' });
    WorldSim.setActiveStation(ready, `npc:${ready.interceptNpc.npcId}`);
    WorldSim.dismissProactiveDialog(ready);
    editMakefile(ready, { CLOUD_VM: 'full-vm' });
    assert.deepEqual(run(ready, 30), [], 'Nor does an Era-ready visit');
  });

  check('F33 step 2: a visit under way in a save from before F33 comes back too', () => {
    const reloadOldSave = (world) => {
      const saved = JSON.parse(JSON.stringify(world));
      delete saved.interceptNpc.eraIdx;
      delete saved.postponedVisits;
      return WorldSim.hydrateWorld(saved);
    };
    const original = worldWithMakefile({ REBUILD_CMD: 'manual' });
    tick(original, FIRST_VISIT_SEC);
    const world = reloadOldSave(original);
    editMakefile(world, { CLOUD_VM: 'none' });
    meetTeammate(world);
    assert.deepEqual(run(world, VISIT_GAP_SEC + 1).map(({ visit }) => visit), ['error:e1-make']);

    const ready = reloadOldSave(readyWorld());
    editMakefile(ready, { CLOUD_VM: 'none' });
    meetTeammate(ready);
    editMakefile(ready, { CLOUD_VM: 'full-vm' });
    assert.deepEqual(run(ready, 30).map(({ visit }) => visit), ['celebrate:']);
  });

  check('F33 step 2: no visit starts about the problem whose dialog is still open', () => {
    for (const secondsAway of [VISIT_GAP_SEC + 1, 3 * FIRST_VISIT_SEC]) {
      const world = worldWithMakefile({ REBUILD_CMD: 'manual' });
      tick(world, FIRST_VISIT_SEC);
      arrive(world);
      editMakefile(world, { CLOUD_VM: 'none' });
      WorldSim.setActiveStation(world, `npc:${world.interceptNpc.npcId}`);
      const visits = [];
      for (let second = 0; second < secondsAway; second += 1) {
        tick(world, 1, { onIntercept: ({ issueId }) => visits.push(issueId) });
        world.interceptNpc = null;
      }
      assert.ok(!visits.includes('e1-make'), `Not in ${secondsAway} s with the dialog open`);
      WorldSim.dismissProactiveDialog(world);
      assert.deepEqual(world.postponedVisits, []);
      assert.ok(run(world, 3 * FIRST_VISIT_SEC).some(({ visit }) => visit === 'error:e1-make'), 'Its normal turns go on afterwards');
    }
  });

  check('F33 step 2: an old Era-ready dialog in a save from before F33 does not use up the next Era\'s visit', () => {
    const world = readyWorld();
    arrive(world);
    const saved = JSON.parse(JSON.stringify(world));
    delete saved.interceptNpc.eraIdx;
    delete saved.proactiveDialog.eraIdx;
    saved.eraIdx = 2; // shipped with the dialog still open
    const shipped = WorldSim.hydrateWorld(saved);
    WorldSim.dismissProactiveDialog(shipped);
    assert.ok(!shipped.proactiveEraCleanNotified[2]);
    const sameEra = WorldSim.hydrateWorld({ ...saved, eraIdx: 1 });
    WorldSim.dismissProactiveDialog(sameEra);
    assert.ok(sameEra.proactiveEraCleanNotified[1]);
  });

  check('F33 step 2: a visit in a save from the six-Era layout belongs to the renumbered Era', () => {
    const saved = JSON.parse(JSON.stringify(newWorld(2)));
    saved.schemaVersion = 3;
    saved.interceptNpc = { npcId: 'maya', kind: 'error', issueId: 'e1-make', spoken: true };
    saved.proactiveDialog = { npcId: 'maya', kind: 'error', issueId: 'e1-make' };
    const world = WorldSim.hydrateWorld(saved);
    assert.notEqual(world.eraIdx, 2, 'Old Era 2 has a new number');
    assert.equal(world.interceptNpc.eraIdx, world.eraIdx);
    assert.equal(world.proactiveDialog.eraIdx, world.eraIdx);
  });

  check('F33 step 2: replaced visits survive a reload, and damaged ones are dropped', () => {
    const world = worldWithReplacedVisit();
    meetTeammate(world);
    const saved = JSON.parse(JSON.stringify(world));
    saved.postponedVisits.push(null, 'x', { issueId: 'e1-vm' }, { npcId: 'maya' });
    const reloaded = WorldSim.hydrateWorld(saved);
    assert.deepEqual(reloaded.postponedVisits.map(({ issueId }) => issueId), ['e1-make']);
    assert.deepEqual(run(reloaded, VISIT_GAP_SEC + 1).map(({ visit }) => visit), ['error:e1-make']);
    for (const postponedVisits of [undefined, null, 'x', {}]) {
      assert.deepEqual(WorldSim.hydrateWorld({ ...saved, postponedVisits }).postponedVisits, []);
    }
  });

  // Era 1 saved after some visits and Buzzes, as the plain object a save file holds.
  const savedGame = () => {
    const world = newWorld(1);
    run(world, 200);
    return JSON.parse(JSON.stringify(world));
  };
  const TURN_FIELDS = ['issueTimers', 'lastEscalationAt', 'lastAlertAt'];

  check('F33 step 3: a damaged timer or turn time no longer stops a problem from being raised', () => {
    for (const field of TURN_FIELDS) {
      for (const damaged of [null, 'x', '95', {}, [], true, -5, 1e9]) {
        const saved = savedGame();
        saved[field]['e1-make'] = damaged;
        const world = WorldSim.hydrateWorld(saved);
        const label = `${field} = ${JSON.stringify(damaged)}`;
        assert.ok(!('e1-make' in world[field]), `${label} is dropped`);
        const phoneAlerts = [];
        const visits = [];
        for (let second = 0; second < 500; second += 1) {
          tick(world, 1, { onIntercept: ({ issueId }) => visits.push(issueId), onAlert: (_, { id }) => phoneAlerts.push(id) });
          world.interceptNpc = null;
        }
        assert.ok(visits.includes('e1-make'), `${label}: visits go on`);
        assert.ok(phoneAlerts.includes('e1-make'), `${label}: Buzzes go on`);
      }
    }
  });

  check('F33 step 3: only the damaged values are dropped, and a healthy save is unchanged', () => {
    const healthy = savedGame();
    for (const field of TURN_FIELDS) {
      assert.ok(Object.keys(healthy[field]).length > 1);
      assert.deepEqual(WorldSim.hydrateWorld(healthy)[field], healthy[field]);
      const saved = savedGame();
      const { 'e1-make': _, ...others } = saved[field];
      saved[field]['e1-make'] = 'x';
      assert.deepEqual(WorldSim.hydrateWorld(saved)[field], others);
      assert.deepEqual(WorldSim.hydrateWorld({ ...saved, [field]: ['x'] })[field], {});
    }
  });
}
