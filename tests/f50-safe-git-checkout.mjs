// F50: git checkout -- changes only the Working Tree, never the Live Cluster. Called from tests/verify.mjs.
import assert from 'node:assert/strict';

const TIMEOUTS = 'platform/gateway/timeouts.yaml';
const DEPLOYMENT = 'platform/k8s/deployment.yaml';
const GOVERNANCE = 'platform/ops/governance.yaml';
const DOCKERFILE = 'apps/proxy/Dockerfile';
const MAIN_TF = 'platform/terraform/main.tf';
const EDITED = 'regression_test_10s';

export function runF50Checks({ check, WorldSim, WorldShell }) {
  const run = (world, command) => WorldShell.run(world, 'desk', command);
  const outputOf = (world, command) => [...run(world, command).output].join('\n');
  const checkout = (world, path) => outputOf(world, `git checkout -- ${path}`);
  const settingIn = (text, key) => WorldSim.parseKeyValues(text)[key];
  const copyOf = (value) => JSON.parse(JSON.stringify(value));
  const editTimeouts = (world) => run(world, `set ${TIMEOUTS} ${EDITED} true`);

  // Era 7 with every file in Git and live alike, but not equal to the starter version.
  function worldInLastEra() {
    const world = WorldSim.createDefaultWorld();
    WorldSim.jumpToEra(world, 7);
    WorldSim.patchFileKey(world, DEPLOYMENT, 'gitops_sync', 'argocd');
    WorldSim.patchFileKey(world, TIMEOUTS, 'gateway_idle_timeout_sec', '77');
    world.deployState.originFiles = { ...world.files };
    world.deployState.gitStaged = [];
    world.deployState.gitCommitted = [];
    return world;
  }

  check('F50 step 1: git checkout never changes the Live Cluster, Origin or Argo CD, whichever file it names', () => {
    for (const isEdited of [false, true]) {
      const world = worldInLastEra();
      const live = copyOf(world.files);
      const origin = copyOf(world.deployState.originFiles);
      for (const file of Object.keys(live)) {
        if (isEdited) world.workingFiles[file] += '\n# local edit';
        assert.equal(run(world, `git checkout -- ${file}`).ok !== false, true, file);
        assert.deepEqual(copyOf(world.files), live, file);
        assert.deepEqual(copyOf(world.deployState.originFiles), origin, file);
        assert.equal(world.workingFiles[file], live[file], file);
      }
      assert.equal(WorldSim.isArgoActive(world), true);
    }
  });

  check('F50 step 1: with nothing to discard, git checkout keeps an applied edit, the commit and the built image', () => {
    const world = worldInLastEra();
    assert.equal(checkout(world, TIMEOUTS), `Nothing to discard: ${TIMEOUTS} already matches the Live Cluster.`);

    editTimeouts(world);
    run(world, `kubectl apply -f ${TIMEOUTS}`);
    for (const [command, list] of [[`git add ${TIMEOUTS}`, 'gitStaged'], ['git commit -m "test"', 'gitCommitted']]) {
      run(world, command);
      assert.equal(checkout(world, TIMEOUTS), `Nothing to discard: ${TIMEOUTS} already matches the Live Cluster. It differs from origin/main.`);
      assert.deepEqual([...world.deployState[list]], [TIMEOUTS]);
    }
    assert.equal(settingIn(world.workingFiles[TIMEOUTS], EDITED), 'true');

    world.deployState.imageBuilt = true;
    world.deployState.imagePushed = true;
    assert.match(checkout(world, DOCKERFILE), /^Nothing to discard/);
    assert.equal(world.deployState.imageBuilt && world.deployState.imagePushed, true);
  });

  check('F50 step 1: git checkout discards unapplied edits and keeps the settings an Era jump filled in', () => {
    const world = worldInLastEra();
    editTimeouts(world);
    assert.equal(checkout(world, TIMEOUTS), `Discarded unapplied Working Tree edits in ${TIMEOUTS}.`);
    assert.equal(world.workingFiles[TIMEOUTS], world.files[TIMEOUTS]);

    const jumped = WorldSim.createDefaultWorld();
    WorldSim.jumpToEra(jumped, 7);
    const filledIn = jumped.files[GOVERNANCE];
    assert.notEqual(filledIn, jumped.deployState.originFiles[GOVERNANCE], 'the jump did not update Origin');
    run(jumped, `set ${GOVERNANCE} audit_retention_months 9`);
    assert.notEqual(jumped.workingFiles[GOVERNANCE], filledIn);
    assert.match(checkout(jumped, GOVERNANCE), /^Discarded .* It differs from origin\/main\.$/);
    assert.equal(jumped.workingFiles[GOVERNANCE], filledIn);
  });

  check('F50 step 1: discarding staged and committed edits drops them from Git and says so', () => {
    const world = worldInLastEra();
    editTimeouts(world);
    run(world, `git add ${TIMEOUTS}`);
    assert.match(checkout(world, TIMEOUTS), /^Discarded .* The staged change was dropped too\.$/);
    assert.deepEqual([...world.deployState.gitStaged], []);

    editTimeouts(world);
    run(world, `git add ${TIMEOUTS}`);
    run(world, 'git commit -m "test"');
    assert.match(checkout(world, TIMEOUTS), /^Discarded .* The local commit was dropped too\.$/);
    assert.deepEqual([...world.deployState.gitCommitted], []);
    assert.equal(run(world, 'git push').ok, false, 'nothing is left to push');
  });

  check('F50 step 1: git checkout of main.tf says that only terraform apply changes the cloud', () => {
    const world = worldInLastEra();
    assert.equal(checkout(world, MAIN_TF), `Nothing to discard: ${MAIN_TF} has no edits.`);
    run(world, `set ${MAIN_TF} gpu_pool_max_size 3`);
    for (const command of ['terraform init', 'terraform plan', 'terraform apply']) run(world, command);
    assert.equal(world.deployState.tf.applied.gpu_pool_max_size, '3');
    assert.equal(checkout(world, MAIN_TF), `Discarded the edits in ${MAIN_TF}. The cloud only changes with terraform apply.`);
    assert.equal(settingIn(world.workingFiles[MAIN_TF], 'gpu_pool_max_size'), '2');
    assert.equal(world.deployState.tf.applied.gpu_pool_max_size, '3');
  });
}
