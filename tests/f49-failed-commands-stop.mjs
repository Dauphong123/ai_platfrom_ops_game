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

export function runF49Checks({ check, WorldSim, WorldShell, WorldNpcs }) {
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
    const unknownPaths = ['nope.yaml', 'platform/gateway/nope.yaml', 'platform/gateway/timeouts', 'platform/gate/', 'nope/Dockerfile'];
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
    ['git add .', 'git add -A', 'git add --all', 'git add runbooks/capacity-math.md'].forEach((command) => assertContinues(cleanWorld, command));
    ['git add', 'kubectl apply -f'].forEach((command) => assertContinues(() => deskWorld({ before: [EDIT] }), `${command} Makefile`));
    [`cat ${TIMEOUTS}`, 'cat timeouts.yaml', 'cat ./Makefile', 'cat "Makefile"', 'cat runbooks/capacity-math.md'].forEach((command) => assertContinues(cleanWorld, command));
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

  check('F49 step 1: git add takes quotes, flags and several files, and stages nothing if one does not exist', () => {
    for (const args of [`"${TIMEOUTS}"`, `Makefile ${TIMEOUTS}`, `-- ${TIMEOUTS}`, '-A .', '--all', '-u', '*']) {
      const world = deskWorld({ before: [EDIT] });
      assert.equal(run(world, `git add ${args}`).ok, true, args);
      assert.ok(world.deployState.gitStaged.includes(TIMEOUTS), args);
    }
    assertStops(() => deskWorld({ before: [EDIT] }), `git add ${TIMEOUTS} nope.yaml`, noFileMessage['git add']('nope.yaml'));
    for (const args of ['-u Makefile', '-A Makefile', '--all ./Makefile', '-u -- Makefile']) {
      const world = deskWorld({ before: [EDIT, 'set Makefile REBUILD_CMD make-down-up'] });
      run(world, `git add ${args}`);
      assert.deepEqual([...world.deployState.gitStaged], ['Makefile'], `${args}: only the named file`);
    }
    for (const command of ['git add', 'kubectl apply -f']) {
      const message = noFileMessage[command]('""');
      assertStops(() => deskWorld({ before: [EDIT] }), `${command} ""`, message);
    }
    const applied = deskWorld({ before: [EDIT] });
    run(applied, `kubectl apply -f "${TIMEOUTS}"`);
    assert.equal(WorldSim.parseKeyValues(applied.files[TIMEOUTS]).gateway_idle_timeout_sec, '4');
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
    ['cat Makefile', 'cat ./Makefile', 'cat "Makefile"'].forEach((command) => assert.match(text(runEra0('s0-git', command)), whoamiRan, command));
    assert.match(text(runEra0('s0-git', 'nvidia-smi')), whoamiRan);
    assert.match(text(runEra0('s0-docker', 'docker init')), whoamiRan);
  });

  const SCRIPTED_REBUILD = ['set Makefile REBUILD_CMD make-down-up', 'kubectl apply -f Makefile'];
  const TERRAFORM_USAGE = 'Usage: terraform init | terraform plan [-out=<name>] | terraform apply [<name>]';
  const TERRAFORM_LOCKED = 'terraform: platform/terraform/main.tf is not unlocked yet (the cloud config arrives in Era 2).';
  const MAKEFILE_ERROR = 'Makefile error: REBUILD_CMD is manual — no scripted 3-node kind/k3d target found.';
  const STREAM_CUT = 'HTTP/1.1 200 SSE start... [hung 60s on quiet thinking pause] -> curl: (18) transfer closed with outstanding read data';

  check('F49 step 2: a failed tool (terraform, make or curl) stops the chain', () => {
    ['terraform', 'terraform destroy', 'terraform aply'].forEach((command) => assertStops(deskWorld, command, TERRAFORM_USAGE));
    ['terraform', 'terraform init', 'terraform plan'].forEach((command) => assertStops(() => deskWorld({ era: 1 }), command, TERRAFORM_LOCKED));
    ['make down', 'make up', 'make rebuild-fresh'].forEach((command) => assertStops(deskWorld, command, MAKEFILE_ERROR));
    const scripted = () => deskWorld({ before: SCRIPTED_REBUILD });
    const openIssues = scripted().metrics.issues.filter((issue) => issue.id !== 'e5-fresh').length;
    assertStops(scripted, 'make rebuild-fresh', `make rebuild-fresh ABORTED: ${openIssues} open repo issue(s) remain:`);
    ['curl -N', 'curl -w', 'curl --direct'].forEach((command) => assertStops(deskWorld, command, STREAM_CUT));
  });

  check('F49 step 2: errors that already stopped the chain still do', () => {
    const MAIN_TF = 'platform/terraform/main.tf';
    const withTerraform = (...commands) => () => deskWorld({ before: ['terraform init', ...commands] });
    const noInit = 'Error: Backend initialization required, please run "terraform init".';
    ['terraform plan', 'terraform apply'].forEach((command) => assertStops(deskWorld, command, noInit));
    assertStops(withTerraform(), 'terraform apply', 'Error: No saved plan for this configuration. Run terraform plan, review it, then terraform apply.');
    assertStops(withTerraform('terraform plan', `set ${MAIN_TF} gpu_pool_max_size 7`), 'terraform apply',
      `Error: The saved plan is stale: ${MAIN_TF} changed since terraform plan. Run terraform plan again.`);
    assertStops(withTerraform(`set ${MAIN_TF} gpu_pool_instance_type nope`), 'terraform plan',
      `Error: Invalid value "nope" for gpu_pool_instance_type in ${MAIN_TF}: expected one of g6.12xlarge, g5.12xlarge, p4d.24xlarge, p5.48xlarge.`);
    for (const [before, command, message] of [
      [[], `kubectl apply -f ${DOCKERFILE}`, /^error: unable to decode/],
      [['set platform/k8s/deployment.yaml image ghcr.io/kestrel/proxy:nope'], 'kubectl apply -f platform/k8s/deployment.yaml', /^Error from server/]
    ]) {
      const result = run(deskWorld({ before }), `${command} && ${NEXT}`);
      assert.equal(result.ok, false, command);
      assert.match(text(result), message);
      assert.doesNotMatch(text(result), NEXT_RAN, command);
    }
  });

  check('F49 step 2: a failed make or curl still captures its evidence, also in a chain', () => {
    for (const [command, id] of [['make down', 'ev-day0-lab'], ['make rebuild-fresh', 'ev-day0-lab'], ['curl -N', 'ev-sse-drop']]) {
      for (const typed of [command, `${command} && ${NEXT}`]) {
        const world = deskWorld();
        const result = run(world, typed);
        assert.deepEqual([...result.capturedEvidence].map((evidence) => evidence.id), [id], typed);
        assert.ok(world.evidence.some((evidence) => evidence.id === id), typed);
      }
    }
  });

  check('F49 step 2: reports and working tools still let the chain run', () => {
    ['test', 'status', 'kubectl get pods', 'nvidia-smi', 'terraform init', 'curl localhost:6333/collections/docs'].forEach((command) => assertContinues(deskWorld, command));
    const withPlan = (...edits) => () => deskWorld({ before: ['terraform init', ...edits, 'terraform plan'] });
    const poolEdit = 'set platform/terraform/main.tf gpu_pool_max_size 7';
    for (const makeWorld of [withPlan(), withPlan(poolEdit)]) ['terraform plan', 'terraform apply'].forEach((command) => assertContinues(makeWorld, command));
    assertContinues(() => deskWorld({ before: [EDIT] }), 'kubectl rollout status deploy/llm-proxy');
    ['make down', 'make up'].forEach((command) => assertContinues(() => deskWorld({ before: SCRIPTED_REBUILD }), command));
    const keepalive = [`set ${DOCKERFILE} SSE_KEEPALIVE_SEC 15`, `docker build -t ghcr.io/kestrel/proxy:v2 .`, 'docker push ghcr.io/kestrel/proxy:v2'];
    const streaming = () => {
      const world = deskWorld({ before: keepalive });
      run(world, `set platform/k8s/deployment.yaml image ${world.deployState.lastPushedRef} && kubectl apply -f platform/k8s/deployment.yaml`);
      return world;
    };
    assert.match(text(run(streaming(), 'curl -w')), /9\/1000 HTTP 502/);
    ['curl -w', 'curl --direct'].forEach((command) => assertContinues(streaming, command));
  });

  check('F49 step 3: a teammate quotes the message of a failed command, whatever words were typed', () => {
    const askWhy = (world) => WorldNpcs.buildInteractiveReply(world, 'devon', 'why did that fail?').text;
    // Words that have an explanation of their own when they come from a tool's output.
    const misleadingWords = ['nvidia-smi', 'pending', '503', 'notready'];
    const failures = misleadingWords.flatMap((word) => Object.entries(noFileMessage).map(([command, message]) => [deskWorld, `${command} ${word}`, message(word)]));
    failures.push(
      [deskWorld, 'terraform aply', TERRAFORM_USAGE],
      [() => deskWorld({ era: 1 }), 'terraform plan', TERRAFORM_LOCKED],
      [deskWorld, 'make up', MAKEFILE_ERROR],
      [deskWorld, 'curl -N', STREAM_CUT]
    );
    for (const word of misleadingWords) {
      failures.push(
        [() => deskWorld({ before: [`set Makefile REBUILD_CMD ${word}`, 'kubectl apply -f Makefile'] }), 'make up', `Makefile error: REBUILD_CMD is ${word} `],
        [() => deskWorld({ before: ['terraform init', `set main.tf gpu_pool_instance_type ${word}`] }), 'terraform plan', `Error: Invalid value "${word}"`]
      );
    }
    for (const [makeWorld, command, message] of failures) {
      for (const typed of [command, `ls && ${command} && ${NEXT}`]) {
        const world = makeWorld();
        run(world, typed);
        const reply = askWhy(world);
        assert.ok(reply.includes(`(\`${typed}\`) reported: ${message}`), `${typed}: ${reply}`);
      }
    }
  });

  check('F49 step 3: a teammate quotes an aborted rebuild, whatever the open issues are called', () => {
    const world = deskWorld({ before: SCRIPTED_REBUILD });
    run(world, 'make rebuild-fresh');
    const [firstLine, ...issueLines] = world.lastTerminal.output.split('\n');
    assert.ok(issueLines.length > 0, 'the output lists open issues');
    world.lastTerminal.output = [firstLine, '  [platform/gpu/fleet.yaml] Pods stay Pending'].join('\n');
    const reply = WorldNpcs.buildInteractiveReply(world, 'devon', 'why did that fail?').text;
    assert.ok(reply.includes(`reported: ${firstLine}`), reply);
  });

  check('F49 step 3: in Era 0 a teammate quotes a cat with an unknown file', () => {
    for (const word of ['nope', 'nvidia-smi', 'pending']) {
      const world = WorldSim.createDefaultWorld();
      WorldShell.run(world, 's0-git', `cat ${word}`);
      const reply = WorldNpcs.buildInteractiveReply(world, 'maya', 'why did that fail?').text;
      assert.ok(reply.includes(`reported: cat: ${word}: no such file in this Foundation (run ls).`), `${word}: ${reply}`);
    }
  });
}
