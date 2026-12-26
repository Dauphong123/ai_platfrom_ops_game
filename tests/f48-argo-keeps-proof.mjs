// F48: the Fresh Rebuild Proof is recorded in Origin, so Argo CD keeps it. Called from tests/verify.mjs.
import assert from 'node:assert/strict';

const TIMEOUTS = 'platform/gateway/timeouts.yaml';
const DEPLOYMENT = 'platform/k8s/deployment.yaml';
const GOVERNANCE = 'platform/ops/governance.yaml';
const PROOF = 'fresh_account_rebuilt';
const EDITED = 'regression_test_10s';
const MARKED = `Marked ${PROOF}: true in ${TIMEOUTS} and pushed it to origin/main.`;

export function runF48Checks({ check, WorldSim, WorldShell }) {
  const run = (world, command) => WorldShell.run(world, 'desk', command);
  const values = (text) => WorldSim.parseKeyValues(text);
  const originFile = (world) => world.deployState.originFiles[TIMEOUTS];
  const passEveryOtherCheck = (world) => { world.metrics = { ...world.metrics, issues: [] }; };

  // Era 7 with nothing left to apply, commit or push, and every other check green.
  function worldReadyToRebuild({ argo = true } = {}) {
    const world = WorldSim.createDefaultWorld();
    WorldSim.jumpToEra(world, 7);
    WorldSim.ensureWorkingTree(world);
    WorldSim.patchFileKey(world, 'Makefile', 'REBUILD_CMD', 'make-down-up');
    WorldSim.patchFileKey(world, DEPLOYMENT, 'gitops_sync', argo ? 'argocd' : 'manual');
    world.deployState.originFiles = { ...world.files };
    world.deployState.gitStaged = [];
    world.deployState.gitCommitted = [];
    passEveryOtherCheck(world);
    return world;
  }

  function rebuild(world) {
    passEveryOtherCheck(world);
    const output = [...run(world, 'make rebuild-fresh').output];
    assert.ok(output.some((line) => line.startsWith(`Marked ${PROOF}: true`)), 'the rebuild ran');
    return output;
  }

  function editAndPush(world, file, key, value) {
    run(world, `set ${file} ${key} ${value}`);
    run(world, `git add ${file}`);
    run(world, 'git commit -m "update"');
    assert.equal(run(world, 'git push').ok, true);
    assert.equal(values(world.deployState.originFiles[file])[key], value, 'the push reached Origin');
  }

  function assertProofEverywhere(world) {
    for (const text of [world.files[TIMEOUTS], world.workingFiles[TIMEOUTS], originFile(world)]) {
      assert.equal(values(text)[PROOF], 'true');
    }
  }

  check('F48: the proof survives a later git push of another file while Argo CD runs', () => {
    const world = worldReadyToRebuild();
    assert.equal(WorldSim.isArgoActive(world), true);
    rebuild(world);
    editAndPush(world, GOVERNANCE, 'audit_retention_months', '7');
    assert.equal(values(world.files[GOVERNANCE]).audit_retention_months, '7', 'Argo CD synced the push');
    assertProofEverywhere(world);
  });

  check('F48: the proof survives turning Argo CD on after the rebuild', () => {
    const world = worldReadyToRebuild({ argo: false });
    rebuild(world);
    editAndPush(world, DEPLOYMENT, 'gitops_sync', 'argocd');
    run(world, `kubectl apply -f ${DEPLOYMENT}`);
    assert.equal(WorldSim.isArgoActive(world), true);
    editAndPush(world, GOVERNANCE, 'audit_retention_months', '7');
    assertProofEverywhere(world);
  });

  check('F48: self-heal reverts another edit in timeouts.yaml and keeps the proof', () => {
    const world = worldReadyToRebuild();
    const before = values(world.files[TIMEOUTS])[EDITED];
    rebuild(world);
    run(world, `set ${TIMEOUTS} ${EDITED} true`);
    run(world, `kubectl apply -f ${TIMEOUTS}`);
    assert.equal(values(world.files[TIMEOUTS])[EDITED], 'true');
    world.started = true;
    for (let i = 0; i < 80; i++) WorldSim.tick(world, 0.1);
    assert.equal(values(world.files[TIMEOUTS])[EDITED], before, 'self-heal reverted the edit');
    assertProofEverywhere(world);
  });

  check('F48: only the proof reaches Origin; unapplied, applied, staged and committed edits stay as they were', () => {
    for (const state of ['unapplied', 'applied', 'staged', 'committed']) {
      const world = worldReadyToRebuild();
      const before = originFile(world);
      run(world, `set ${TIMEOUTS} ${EDITED} true`);
      if (state === 'applied') run(world, `kubectl apply -f ${TIMEOUTS}`);
      if (state === 'staged' || state === 'committed') run(world, `git add ${TIMEOUTS}`);
      if (state === 'committed') run(world, 'git commit -m "add the test"');
      const { gitStaged, gitCommitted } = JSON.parse(JSON.stringify(world.deployState));
      rebuild(world);
      assert.equal(values(world.files[TIMEOUTS])[EDITED] === 'true', state === 'applied', state);
      assert.equal(originFile(world), before.replace(`${PROOF}: false`, `${PROOF}: true`), state);
      assert.deepEqual([...world.deployState.gitStaged], gitStaged, state);
      assert.deepEqual([...world.deployState.gitCommitted], gitCommitted, state);
      assert.equal(values(world.workingFiles[TIMEOUTS])[EDITED], 'true', state);
    }
  });

  check('F48: a refused rebuild leaves Origin unchanged', () => {
    const world = worldReadyToRebuild();
    world.metrics = { ...world.metrics, issues: [{ id: 'other', file: 'Makefile', title: 'Still open' }] };
    const before = JSON.stringify(world.deployState.originFiles);
    assert.match([...run(world, 'make rebuild-fresh').output].join('\n'), /ABORTED: 1 open/);
    assert.equal(JSON.stringify(world.deployState.originFiles), before);
  });

  check('F48: a save whose Origin lacks timeouts.yaml does not get a one-line file there', () => {
    const world = worldReadyToRebuild();
    delete world.deployState.originFiles[TIMEOUTS];
    rebuild(world);
    assert.equal(originFile(world), undefined);
    assert.equal(values(world.files[TIMEOUTS])[PROOF], 'true');
  });

  check('F48: the rebuild says the proof was pushed and leaves git status clean', () => {
    for (const argo of [true, false]) {
      const world = worldReadyToRebuild({ argo });
      assert.equal(rebuild(world)[1], MARKED);
      assert.match([...run(world, 'git status').output].join('\n'), /working tree clean/);
    }
  });
}
