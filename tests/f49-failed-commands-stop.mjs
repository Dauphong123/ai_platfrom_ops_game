// F49: Desk commands other than set and echo that fail also stop the chain. Called from tests/verify.mjs.
import assert from 'node:assert/strict';

const TIMEOUTS = 'platform/gateway/timeouts.yaml';
const DOCKERFILE = 'apps/proxy/Dockerfile';
const EDIT = `set ${TIMEOUTS} gateway_idle_timeout_sec 4`;
const DOCKERFILE_EDIT = `set ${DOCKERFILE} RUN_USER 12345`;
const NEXT = 'git status';
const NEXT_RAN = /On branch main/;
const ERA0_FOUNDATIONS = ['s0-git', 's0-docker', 's0-k8s-cp', 's0-k8s-worker', 's0-gateway'];

const noFileMessage = {
  cat: (path) => `cat: ${path}: No such file or runbook (run ls).`,
  'git add': (path) => `fatal: pathspec "${path}" did not match any files (run ls).`,
  'kubectl apply -f': (path) => `error: the path "${path}" does not exist (run ls).`
};

export function runF49Checks({ check, WorldSim, WorldShell }) {
  const run = (world, command) => WorldShell.run(world, 'desk', command);
  const text = (result) => [...result.output].join('\n');

  function deskWorld({ era = 7, before = [] } = {}) {
    const world = WorldSim.createDefaultWorld();
    WorldSim.jumpToEra(world, era);
    WorldSim.ensureWorkingTree(world);
    before.forEach((command) => assert.equal(run(world, command).ok, true, command));
    return world;
  }

  // Leaves every file as it is in Origin and the Live Cluster.
  const cleanWorld = () => deskWorld({ before: ['git add . && git commit -m "x" && git push'] });

  function assertStops(makeWorld, command, message) {
    const world = makeWorld();
    const filesBefore = { ...world.files };
    const stagedBefore = [...world.deployState.gitStaged];
    const alone = run(world, command);
    assert.equal(alone.ok, false, command);
    assert.equal(text(alone).split('\n')[0], message, command);
    const chained = run(makeWorld(), `${command} && ${NEXT}`);
    assert.equal(chained.ok, false, command);
    assert.doesNotMatch(text(chained), NEXT_RAN, `${command}: nothing ran after it`);
    assert.deepEqual({ ...world.files }, filesBefore, `${command}: the Live Cluster is unchanged`);
    assert.deepEqual([...world.deployState.gitStaged], stagedBefore, `${command}: nothing was staged`);
    return alone;
  }

  function assertContinues(makeWorld, command) {
    assert.equal(run(makeWorld(), command).ok, true, command);
    assert.match(text(run(makeWorld(), `${command} && ${NEXT}`)), NEXT_RAN, `${command}: the next command ran`);
  }

  check('F49 step 1: cat, git add and kubectl apply with an unknown file fail and stop the chain', () => {
    const worlds = [cleanWorld, () => deskWorld({ before: [EDIT] }), () => deskWorld({ before: [DOCKERFILE_EDIT] })];
    // The last two are typos of a real file and a real folder.
    const unknownPaths = ['nope.yaml', 'platform/gateway/nope.yaml', 'platform/gateway/timeouts', 'platform/gate/'];
    for (const makeWorld of worlds) {
      for (const [command, message] of Object.entries(noFileMessage)) {
        unknownPaths.forEach((path) => assertStops(makeWorld, `${command} ${path}`, message(path)));
      }
    }
  });

  check('F49 step 1: an existing file or folder with nothing to stage or apply still succeeds', () => {
    const paths = ['.', './', TIMEOUTS, `./${TIMEOUTS}`, 'timeouts.yaml', 'platform/gateway', 'platform/gateway/', 'Makefile'];
    for (const command of ['git add', 'kubectl apply -f']) {
      paths.forEach((path) => assertContinues(cleanWorld, `${command} ${path}`));
    }
    ['git add', 'git add -A', 'git add --all', 'git add runbooks/capacity-math.md'].forEach((command) => assertContinues(cleanWorld, command));
    [`cat ${TIMEOUTS}`, 'cat timeouts.yaml', 'cat runbooks/capacity-math.md'].forEach((command) => assertContinues(cleanWorld, command));
  });

  check('F49 step 1: a changed file is still staged and applied by path, name or folder', () => {
    for (const path of [TIMEOUTS, `./${TIMEOUTS}`, 'timeouts.yaml', 'platform/gateway', 'platform/gateway/', 'platform/', '.', './']) {
      const staged = deskWorld({ before: [EDIT] });
      run(staged, `git add ${path}`);
      assert.ok(staged.deployState.gitStaged.includes(TIMEOUTS), `git add ${path}`);
      const applied = deskWorld({ before: [EDIT] });
      run(applied, `kubectl apply -f ${path}`);
      assert.equal(WorldSim.parseKeyValues(applied.files[TIMEOUTS]).gateway_idle_timeout_sec, '4', `kubectl apply -f ${path}`);
    }
  });

  check('F49 step 1: in Era 0 cat with an unknown file stops the chain, and hints do not', () => {
    const runEra0 = (foundation, command) => WorldShell.run(WorldSim.createDefaultWorld(), foundation, `${command} && whoami`);
    const whoamiRan = /platform-engineer/;
    for (const foundation of ERA0_FOUNDATIONS) {
      const missing = runEra0(foundation, 'cat nope');
      assert.equal(missing.ok || missing.infoOnly, false, foundation);
      assert.equal(text(missing), 'cat: nope: no such file in this Foundation (run ls).', foundation);
      assert.match(text(runEra0(foundation, 'test')), whoamiRan, `${foundation}: test`);
    }
    assert.match(text(runEra0('s0-git', 'cat Makefile')), whoamiRan);
    assert.match(text(runEra0('s0-git', 'nvidia-smi')), whoamiRan);
    assert.match(text(runEra0('s0-docker', 'docker init')), whoamiRan);
  });
}
