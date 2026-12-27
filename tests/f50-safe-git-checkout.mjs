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
  const editedFiles = (world) => [...WorldSim.getUnappliedFiles(world)].sort();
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
    const originBefore = copyOf(jumped.deployState.originFiles);
    run(jumped, `set ${GOVERNANCE} audit_retention_months 9`);
    assert.notEqual(jumped.workingFiles[GOVERNANCE], filledIn);
    assert.match(checkout(jumped, GOVERNANCE), /^Discarded .* It differs from origin\/main\.$/);
    assert.equal(jumped.workingFiles[GOVERNANCE], filledIn);
    assert.deepEqual(copyOf(jumped.deployState.originFiles), originBefore, 'Origin still differs');
  });

  check('F50 step 1: git checkout reports a change only when it discards one, and a discarded Dockerfile needs a new build', () => {
    const world = worldInLastEra();
    assert.equal(run(world, `git checkout -- ${DOCKERFILE}`).stateChanged, false);
    world.workingFiles[DOCKERFILE] += '\n# local edit';
    world.deployState.imageBuilt = true;
    world.deployState.imagePushed = true;
    assert.equal(run(world, `git checkout -- ${DOCKERFILE}`).stateChanged, true);
    assert.deepEqual([world.deployState.imageBuilt, world.deployState.imagePushed], [false, false]);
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

  // Two edited files in different folders.
  function worldWithEdits() {
    const world = worldInLastEra();
    editTimeouts(world);
    run(world, `set ${GOVERNANCE} audit_retention_months 9`);
    assert.deepEqual(editedFiles(world), [TIMEOUTS, GOVERNANCE].sort());
    return world;
  }

  check('F50 step 2: git checkout takes the same paths as git add', () => {
    const onlyTimeouts = [`./${TIMEOUTS}`, `"${TIMEOUTS}"`, `'./${TIMEOUTS}'`, 'timeouts.yaml', 'TIMEOUTS.YAML', TIMEOUTS.toUpperCase(), 'platform/gateway', './platform/gateway/', `${TIMEOUTS} Makefile`];
    for (const path of onlyTimeouts) {
      const world = worldWithEdits();
      const result = run(world, `git checkout -- ${path}`);
      assert.notEqual(result.ok, false, path);
      assert.equal(result.output[0], `Discarded unapplied Working Tree edits in ${TIMEOUTS}.`, path);
      assert.deepEqual(editedFiles(world), [GOVERNANCE], path);
    }
    for (const path of ['.', './', '*', 'platform', `${TIMEOUTS} ${GOVERNANCE}`]) {
      const world = worldWithEdits();
      assert.equal(run(world, `git checkout -- ${path}`).output.length, 2, `${path} lists only the discarded files`);
      assert.deepEqual(editedFiles(world), [], path);
    }
  });

  check('F50 step 2: git checkout of a named file, a folder or everything says when there is nothing to discard', () => {
    const world = worldInLastEra();
    editTimeouts(world);
    assert.deepEqual([...run(world, `git checkout -- Makefile ${TIMEOUTS}`).output], [
      `Discarded unapplied Working Tree edits in ${TIMEOUTS}.`,
      'Nothing to discard: Makefile already matches the Live Cluster.'
    ]);
    assert.equal(checkout(world, 'platform/gateway'), 'Nothing to discard in platform/gateway.');
    assert.equal(checkout(world, '.'), 'Nothing to discard in the Working Tree.');
  });

  check('F50 step 2: one unknown or missing path fails git checkout, discards nothing and stops the chain', () => {
    for (const [path, unknown] of [['nope', 'nope'], ['PLATFORM', 'PLATFORM'], [`${TIMEOUTS} nope`, 'nope'], ['""', '""'], ['-A', '-A'], [`-- ${TIMEOUTS}`, '--']]) {
      const world = worldWithEdits();
      const before = copyOf(world.workingFiles);
      const result = run(world, `git checkout -- ${path} && kubectl apply -f .`);
      assert.equal(result.ok, false, path);
      assert.deepEqual([...result.output].filter((line) => line.includes('pathspec')), [`fatal: pathspec "${unknown}" did not match any files (run ls).`], path);
      assert.deepEqual(copyOf(world.workingFiles), before, path);
      assert.deepEqual(editedFiles(world), [TIMEOUTS, GOVERNANCE].sort(), 'nothing was applied');
    }
    const world = worldWithEdits();
    const result = run(world, 'git checkout -- && kubectl apply -f .');
    assert.equal(result.ok, false);
    assert.match([...result.output].join('\n'), /usage: git checkout -- <file>/);
    assert.equal(editedFiles(world).length, 2);
  });
}
