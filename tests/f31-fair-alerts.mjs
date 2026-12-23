// F31: teammate alerts take turns through every open problem. Called from tests/verify.mjs.
import assert from 'node:assert/strict';

const VISIT_GAP_SEC = 60;
const VISIT_REPEAT_SEC = 95;
const BUZZ_GAP_SEC = 30;
const BUZZ_REPEAT_SEC = 90;
const ERAS_TO_CHECK = [1, 4, 7];

export function runF31Checks({ check, WorldSim, State }) {
  // A tick is at most 0.1 s, so simSpeed 10 makes it 1 s.
  const newWorld = (eraIdx) => {
    State.resetAll();
    return Object.assign(State.get().world, { started: true, eraIdx, activeStation: null, simSpeed: 10 });
  };
  const openIds = (world) => [
    ...world.metrics.issues.filter(({ severity }) => severity === 'crit').map(({ id }) => id),
    ...world.activeFaults.map(({ id }) => id)
  ];
  const ids = (alerts) => alerts.map(({ id }) => id);

  // Runs the simulation, dismissing every visit at once, and returns what was raised.
  const run = (world, seconds) => {
    const visits = [];
    const phoneAlerts = []; // Buzzes, plus the immediate alert when a fault starts
    const hooks = {
      onIntercept: ({ issueId, kind }) => visits.push({ id: issueId, kind, at: world.simTimeSec }),
      onAlert: (severity, { id }) => phoneAlerts.push({ id, severity, at: world.simTimeSec })
    };
    for (let second = 0; second < seconds; second += 1) {
      WorldSim.tick(world, 0.1, hooks);
      world.interceptNpc = null;
    }
    return { visits, phoneAlerts, buzzes: phoneAlerts.filter(({ severity }) => severity === 'warn') };
  };
  const secondsForOneRound = (world) => {
    WorldSim.tick(world, 0.1, {});
    return VISIT_REPEAT_SEC + (openIds(world).length + 2) * (VISIT_GAP_SEC + 1);
  };
  const assertEveryoneOnceBeforeRepeats = (raised, world, label) => {
    const open = openIds(world);
    const firstRound = ids(raised).slice(0, open.length);
    assert.deepEqual([...firstRound].sort(), [...open].sort(), `${label}: every open problem is raised once before any repeats`);
  };

  check('F31 step 1: every open problem gets a visit before any repeats, in Eras 1, 4 and 7', () => {
    for (const era of ERAS_TO_CHECK) {
      const world = newWorld(era);
      const { visits } = run(world, secondsForOneRound(world));
      assertEveryoneOnceBeforeRepeats(visits, world, `Era ${era}`);
    }
  });

  check('F31 step 1: a Recurring Fault left unfixed is raised again while other problems are open', () => {
    const world = newWorld(4);
    const { visits } = run(world, 2 * secondsForOneRound(world));
    const faultVisits = visits.filter(({ id }) => id.startsWith('fault-'));
    assert.equal(faultVisits[0].kind, 'fault', 'The first visit comes when the fault starts');
    assert.ok(faultVisits.some(({ kind }) => kind === 'error'), 'A later visit reminds about it');
  });

  check('F31 step 1: the visit right after a breaking change counts as that problem\'s turn', () => {
    const world = newWorld(1);
    WorldSim.patchFileKey(world, 'Makefile', 'CLOUD_VM', 'full-vm');
    run(world, 90);
    let immediate = null;
    WorldSim.patchFileKey(world, 'Makefile', 'CLOUD_VM', 'none', { onIntercept: ({ issueId, kind }) => { immediate = { issueId, kind }; } });
    world.interceptNpc = null;
    assert.deepEqual(immediate, { issueId: 'e1-vm', kind: 'regression' });
    const { visits } = run(world, 150);
    assert.deepEqual(ids(visits).slice(0, 3), ['e1-make', 'e1-pid1', 'e1-fd'], 'Problems that have not been raised yet come first');
  });

  check('F31 step 1: a fixed problem gets no more visits, and waits its turn if it comes back', () => {
    const world = newWorld(1);
    assert.deepEqual(ids(run(world, 100).visits), ['e1-make']);
    WorldSim.patchFileKey(world, 'Makefile', 'REBUILD_CMD', 'make-down-up');
    const whileFixed = ids(run(world, 400).visits);
    assert.ok(whileFixed.length >= 3 && !whileFixed.includes('e1-make'), 'No visits about a fixed problem');
    WorldSim.patchFileKey(world, 'Makefile', 'REBUILD_CMD', 'manual');
    world.interceptNpc = null;
    const afterwards = ids(run(world, 300).visits);
    assert.deepEqual(afterwards.slice(0, 4).sort(), ['e1-fd', 'e1-make', 'e1-pid1', 'e1-vm']);
    assert.equal(afterwards[3], 'e1-make', 'The others have waited longer');
  });

  check('F31 step 1: a problem that opens later does not jump the queue', () => {
    const world = newWorld(1);
    WorldSim.patchFileKey(world, 'Makefile', 'CLOUD_VM', 'full-vm');
    assert.deepEqual(ids(run(world, 290).visits), ['e1-make', 'e1-pid1', 'e1-fd', 'e1-make']);
    WorldSim.patchFileKey(world, 'Makefile', 'CLOUD_VM', 'none');
    world.interceptNpc = null;
    const { visits } = run(world, 300);
    assert.deepEqual(ids(visits).slice(0, 2), ['e1-pid1', 'e1-fd']);
    assert.ok(ids(visits).slice(2, 4).includes('e1-vm'), 'The new problem still gets its turn');
  });

  check('F31: a detour to Era 0 keeps the turn order', () => {
    const world = newWorld(1);
    const before = run(world, 170);
    WorldSim.enterEra0(world, {});
    const during = run(world, 300);
    WorldSim.graduateEra0(world, { completed: true });
    const after = run(world, 300);
    assert.deepEqual([during.visits, during.phoneAlerts], [[], []], 'Era 0 stays quiet');
    assert.deepEqual(ids([...before.visits, ...after.visits]).slice(0, 5), ['e1-make', 'e1-vm', 'e1-pid1', 'e1-fd', 'e1-make']);
    const buzzOrder = ids([...before.buzzes, ...after.buzzes]);
    buzzOrder.slice(4).forEach((id, i) => assert.equal(id, buzzOrder[i], 'Buzzes keep going round in the same order'));
  });

  check('F31: beginner safe mode keeps the turn order', () => {
    const world = newWorld(1);
    const before = run(world, 170).visits;
    Object.assign(world, { beginnerSafeMode: true, bootcampDone: false });
    assert.deepEqual(run(world, 300).visits, [], 'Safe mode stays quiet');
    world.beginnerSafeMode = false;
    const after = run(world, 200).visits;
    assert.deepEqual(ids([...before, ...after]).slice(0, 4), ['e1-make', 'e1-vm', 'e1-pid1', 'e1-fd']);
  });

  const worldWithOneProblem = () => {
    const world = newWorld(1);
    const { files, topology } = WorldSim.buildCanonicalStack(1);
    Object.assign(world, { files: { ...files, Makefile: WorldSim.setKeyInFile(files.Makefile, 'REBUILD_CMD', 'manual') }, topology });
    return world;
  };

  check('F31 step 1: visits keep their timing, also when only one problem is open', () => {
    const planned = run(newWorld(7), 1200).visits.filter(({ kind }) => kind === 'error');
    planned.slice(1).forEach(({ at }, i) => assert.ok(at - planned[i].at >= VISIT_GAP_SEC - 0.01, `Visits at ${planned[i].at} and ${at}`));

    const single = worldWithOneProblem();
    const repeats = run(single, 400).visits;
    assert.deepEqual(openIds(single), ['e1-make']);
    assert.deepEqual(repeats.map(({ at }) => Math.round(at)), [95, 190, 285, 380]);
  });

  check('F31 step 1: the turn order survives save and reload', () => {
    const world = newWorld(4);
    const total = secondsForOneRound(world);
    const before = run(world, 400);
    const reloaded = WorldSim.hydrateWorld(JSON.parse(JSON.stringify(world)));
    const after = run(reloaded, total - 400);
    assert.ok(before.visits.length >= 3, 'Some problems were raised before the save');
    assertEveryoneOnceBeforeRepeats([...before.visits, ...after.visits], reloaded, 'Visits across a reload');
    assertEveryoneOnceBeforeRepeats([...before.phoneAlerts, ...after.phoneAlerts], reloaded, 'Buzzes across a reload');
  });

  check('F31 step 2: every open problem gets a Buzz before any repeats, in Eras 1, 4 and 7', () => {
    for (const era of ERAS_TO_CHECK) {
      const world = newWorld(era);
      const { phoneAlerts } = run(world, secondsForOneRound(world));
      assertEveryoneOnceBeforeRepeats(phoneAlerts, world, `Era ${era}`);
    }
  });

  check('F31 step 2: Buzzes keep their timing, also when only one problem is open', () => {
    const { buzzes } = run(newWorld(4), 1200);
    const lastAt = {};
    buzzes.forEach(({ id, at }, i) => {
      if (i > 0) assert.equal(Math.round(at - buzzes[i - 1].at), BUZZ_GAP_SEC, `Buzzes at ${buzzes[i - 1].at} and ${at}`);
      if (id in lastAt) assert.ok(at - lastAt[id] >= BUZZ_REPEAT_SEC - 0.01, `${id} again after ${at - lastAt[id]} s`);
      lastAt[id] = at;
    });
    const repeats = run(worldWithOneProblem(), 400).buzzes;
    assert.deepEqual(repeats.map(({ at }) => Math.round(at)), [45, 135, 225, 315]);
  });

  check('F31 step 2: the Phone alert for a new fault or a breaking change counts as its Buzz turn', () => {
    const faulty = newWorld(4);
    const { files, topology } = WorldSim.buildCanonicalStack(4);
    Object.assign(faulty, { files, topology: { ...topology, gpu2Cordoned: false } });
    const { visits, buzzes } = run(faulty, 400);
    const { id: faultId, at: startedAt } = visits.find(({ kind }) => kind === 'fault');
    const reminder = buzzes.find(({ id }) => id === faultId);
    assert.ok(reminder.at - startedAt >= BUZZ_REPEAT_SEC - 0.01, `Reminder ${reminder.at - startedAt} s after the fault started`);

    const world = newWorld(1);
    Object.assign(world, WorldSim.buildCanonicalStack(1));
    run(world, 10);
    WorldSim.patchFileKey(world, 'Makefile', 'CLOUD_VM', 'none');
    world.interceptNpc = null;
    const [firstReminder] = run(world, 120).buzzes;
    assert.deepEqual([firstReminder.id, Math.round(firstReminder.at)], ['e1-vm', 10 + BUZZ_REPEAT_SEC]);
  });

  check('F31 step 2: visits and Buzzes have separate turn orders', () => {
    const world = newWorld(1);
    const { visits, buzzes } = run(world, 100);
    assert.deepEqual(ids(buzzes), ['e1-make', 'e1-vm']);
    assert.deepEqual(ids(visits), ['e1-make'], 'A Buzz does not use up the visit');
  });
}
