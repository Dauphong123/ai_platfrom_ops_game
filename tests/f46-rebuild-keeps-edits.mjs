// F46: make rebuild-fresh keeps the edits that are not live yet. Called from tests/verify.mjs.
import assert from 'node:assert/strict';

const TIMEOUTS = 'platform/gateway/timeouts.yaml';
const DEPLOYMENT = 'platform/k8s/deployment.yaml';
const PROOF = 'fresh_account_rebuilt';
const EDITED = 'regression_test_10s';
const GOVERNANCE = 'platform/ops/governance.yaml';
const REBUILT = [
  'Fresh clean-account terraform + helm + Argo CD + Gateway verification succeeded in 18m 12s.',
  `Marked ${PROOF}: true in ${TIMEOUTS} and pushed it to origin/main.`
];

export function runF46Checks({ check, WorldSim, WorldShell }) {
  const run = (world, command) => WorldShell.run(world, 'desk', command);
  const working = (world) => WorldSim.parseKeyValues(world.workingFiles[TIMEOUTS]);
  const live = (world) => WorldSim.parseKeyValues(world.files[TIMEOUTS]);
  const passEveryOtherCheck = (world) => { world.metrics = { ...world.metrics, issues: [] }; };

  // Era 7 with nothing left to apply, commit or push, and every other check green.
  function worldReadyToRebuild({ argo = false } = {}) {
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
    const result = run(world, 'make rebuild-fresh');
    assert.ok([...result.output].includes(REBUILT[1]), 'the rebuild ran');
    return result;
  }

  check('F46 step 1: make rebuild-fresh keeps edits in timeouts.yaml, does not make them live, and marks the proof in both copies', () => {
    const world = worldReadyToRebuild();
    run(world, `set ${TIMEOUTS} ${EDITED} true`);
    const edited = world.workingFiles[TIMEOUTS];
    const liveBefore = world.files[TIMEOUTS];
    rebuild(world);
    assert.equal(world.workingFiles[TIMEOUTS], edited.replace(`${PROOF}: false`, `${PROOF}: true`), 'only the proof changes in the Working Tree');
    assert.equal(world.files[TIMEOUTS], liveBefore.replace(`${PROOF}: false`, `${PROOF}: true`), 'only the proof changes in the Live Cluster');
  });

  check('F46 step 1: an edit kept by the rebuild can be applied later and the proof stays', () => {
    const world = worldReadyToRebuild();
    run(world, `set ${TIMEOUTS} ${EDITED} true`);
    rebuild(world);
    assert.equal(run(world, `kubectl apply -f ${TIMEOUTS}`).ok, true);
    assert.equal(live(world)[EDITED], 'true');
    assert.equal(live(world)[PROOF], 'true');
  });

  check('F46 step 1: a staged or committed edit stays so after the rebuild, and a push sends it with the proof', () => {
    for (const committed of [false, true]) {
      const world = worldReadyToRebuild({ argo: true });
      run(world, `set ${TIMEOUTS} ${EDITED} true`);
      run(world, `git add ${TIMEOUTS}`);
      if (committed) run(world, 'git commit -m "add the test"');
      rebuild(world);
      assert.deepEqual([...world.deployState.gitStaged], committed ? [] : [TIMEOUTS]);
      assert.deepEqual([...world.deployState.gitCommitted], committed ? [TIMEOUTS] : []);
      if (!committed) run(world, 'git commit -m "add the test"');
      assert.equal(run(world, 'git push').ok, true);
      const origin = WorldSim.parseKeyValues(world.deployState.originFiles[TIMEOUTS]);
      for (const copy of [origin, live(world), working(world)]) {
        assert.equal(copy[EDITED], 'true');
        assert.equal(copy[PROOF], 'true');
      }
    }
  });

  check('F46 step 1: a refused rebuild changes no file', () => {
    const world = worldReadyToRebuild();
    run(world, `set ${TIMEOUTS} ${EDITED} true`);
    world.metrics = { ...world.metrics, issues: [{ id: 'other', file: 'Makefile', title: 'Still open' }] };
    const before = JSON.stringify([world.files, world.workingFiles]);
    assert.match([...run(world, 'make rebuild-fresh').output].join('\n'), /ABORTED: 1 open/);
    assert.equal(JSON.stringify([world.files, world.workingFiles]), before);
  });

  check('F46 step 2: make rebuild-fresh names the files whose edits are not live, and adds nothing when there are none', () => {
    const world = worldReadyToRebuild();
    assert.deepEqual([...rebuild(world).output], REBUILT);
    run(world, `set ${GOVERNANCE} audit_retention_months 7`);
    assert.deepEqual([...rebuild(world).output], [...REBUILT, `Working Tree edits are not live (${GOVERNANCE}) and were not part of this rebuild.`]);
    run(world, `set ${TIMEOUTS} ${EDITED} true`);
    const named = WorldSim.getUnappliedFiles(world);
    assert.deepEqual([...named].sort(), [TIMEOUTS, GOVERNANCE].sort());
    assert.deepEqual([...rebuild(world).output], [...REBUILT, `Working Tree edits are not live (${named.join(', ')}) and were not part of this rebuild.`]);
    run(world, 'kubectl apply -f .');
    assert.deepEqual([...rebuild(world).output], REBUILT);
  });
}
