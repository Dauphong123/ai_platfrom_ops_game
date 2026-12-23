// F33: alerts name the right problem and no waiting visit is lost. Called from tests/verify.mjs.
import assert from 'node:assert/strict';

export function runF33Checks({ check, WorldSim, State }) {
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
}
