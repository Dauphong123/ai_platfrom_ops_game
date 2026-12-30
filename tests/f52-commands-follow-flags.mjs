// F52: Desk commands follow their flags and words, or name the part they do not support. Called from tests/verify.mjs.
import assert from 'node:assert/strict';

const TIMEOUTS = 'platform/gateway/timeouts.yaml';
const DEPLOYMENT = 'platform/k8s/deployment.yaml';
const DOCKERFILE = 'apps/proxy/Dockerfile';
const IMAGE = 'ghcr.io/kestrel/proxy:v2';
const EDITED = 'regression_test_10s';

export function runF52Checks({ check, WorldSim, WorldShell, WorldNpcs, CommandArguments }) {
  const run = (world, command) => WorldShell.run(world, 'desk', command);
  const outputOf = (world, command) => [...run(world, command).output].join('\n');
  const copyOf = (value) => JSON.parse(JSON.stringify(value));

  // An Era with every file alike in Git, in the Working Tree and live, except one edited file.
  function worldWithEdit(eraIdx = 7) {
    const world = WorldSim.createDefaultWorld();
    WorldSim.jumpToEra(world, eraIdx);
    world.deployState.originFiles = { ...world.files };
    world.deployState.gitCommitted = []; // the jump leaves its own files waiting for a push
    if (eraIdx === 7) run(world, `set ${TIMEOUTS} ${EDITED} true`);
    return world;
  }

  function worldAfter(...commands) {
    const world = worldWithEdit();
    for (const command of commands) assert.equal(run(world, command).ok, true, command);
    return world;
  }

  // The command fails with exactly this message, changes nothing, records nothing and stops the chain.
  function assertRefused(command, message, makeWorld = worldWithEdit) {
    const world = makeWorld();
    const before = copyOf(world);
    const result = run(world, command);
    assert.equal([...result.output].join('\n'), message, command);
    assert.equal(result.ok, false, command);
    assert.equal(result.stateChanged, false, command);
    assert.equal(result.trustDelta, 0, command);
    assert.deepEqual([...result.capturedEvidence], [], command);
    const after = copyOf(world);
    delete before.lastTerminal;
    delete after.lastTerminal;
    assert.deepEqual(after, before, `${command} changes nothing`);
    assert.deepEqual([...run(world, `${command} && kubectl apply -f .`).output], [...result.output], `${command} stops the chain`);
  }

  const unsupported = (part, command, hint) => `error: the Desk does not support "${part}" in ${command}. ${hint}`;

  // ---- Step 1: the shared argument rules ----

  const FLAGS = { '-a': 'all', '-v': 'verbose', '--all': 'all', '-m': { name: 'message', takesValue: true }, '--message': { name: 'message', takesValue: true }, '-H': { name: 'header', takesValue: true, isRepeatable: true } };
  const parse = (args) => copyOf(CommandArguments.parseArguments(args, FLAGS));

  check('F52 step 1: a flag takes its value in every usual spelling', () => {
    for (const args of ['-m "two  words"', '-m"two  words"', "-m 'two  words'", '--message "two  words"', '--message="two  words"', '-am "two  words"', '-m two"  "words']) {
      const parsed = parse(args);
      assert.equal(parsed.values.message, 'two  words', args);
      assert.equal(parsed.unsupported, '', args);
      assert.deepEqual(parsed.words, [], args);
    }
    assert.equal(parse('-am x').found.all, true);
    for (const [typed, text] of [['"it\'s ok"', "it's ok"], ['"say \\"hi\\""', 'say "hi"'], ["'a \"b\"'", 'a "b"'], ['"a | b && c"', 'a | b && c'], ['""', '']]) {
      assert.equal(parse(`-m ${typed}`).values.message, text, typed);
    }
  });

  check('F52 step 1: a missing value, a repeated value and an unknown flag are reported', () => {
    for (const args of ['-m', '--message', '-am', 'x -m']) assert.match(parse(args).missingValue, /^(-m|--message)$/, args);
    for (const [args, part] of [['-m a -m b', '-m'], ['--all=x', '--all=x'], ['-ax', '-ax'], ['-', '-'], ['--toString', '--toString'], ['x --nope y', '--nope'], ['-a | x', '| x']]) {
      assert.equal(parse(args).unsupported, part, args);
    }
    assert.equal(parse('-H a -H b').unsupported, '');
    assert.deepEqual(parse('-- -m x').words, ['-m', 'x']);
    assert.equal(CommandArguments.findOpenQuote('-m "x'), '"');
    assert.equal(CommandArguments.findOpenQuote('-m "it\'s"'), '');
  });

  // Every command the game offers the player for the Desk.
  function suggestedCommands() {
    const world = worldWithEdit();
    const suggested = new Set(WorldShell.autocomplete('', world).concat(
      ['git', 'docker', 'kubectl', 'curl', 'cosign', 'ls'].flatMap((start) => [...WorldShell.autocomplete(start, world)])));
    for (let era = 1; era <= 7; era++) WorldShell.getEraCommandHints(era).forEach((command) => suggested.add(command));
    // The lines the help text and the teammates give that the lists above do not hold.
    ['docker inspect proxy', 'kubectl logs proxy', 'kubectl rollout status deploy/llm-proxy', 'git push -u origin main', 'curl localhost:8000/health', 'curl -N',
      'curl -N http://kestrel-gw/v1/chat/completions -d \'{"prompt":"Hello"}\'', 'curl http://kestrel-gw/metrics', 'kubectl logs deploy/llm-proxy', 'kubectl describe pod proxy',
      'kubectl logs job/reindex-nightly --tail=2', 'curl -w "%{time_namelookup} %{time_connect} %{time_total}"'].forEach((command) => suggested.add(command));
    return [...suggested].filter((command) => /^(git (commit|push)|docker|kubectl (logs|describe|delete|rollout|taint)|curl|ls|cosign)\b/.test(command));
  }

  check('F52 step 1: the Desk accepts every command it suggests', () => {
    const commands = suggestedCommands();
    assert.ok(commands.length >= 25, `${commands.length} commands`);
    for (const command of commands) {
      const world = worldAfter(`docker build -t ${IMAGE} .`, 'git add .');
      if (command.startsWith('git push')) run(world, 'git commit -m "x"');
      const output = outputOf(world, command);
      assert.doesNotMatch(output, /does not support|Unknown command|usage:|not found|No such|Could not resolve|needs a|denied/i, `${command}: ${output}`);
    }
  });

  // ---- Step 2: git commit and git push ----

  const COMMIT_HINT = 'Use git commit -m "<message>".';
  const PUSH_HINT = 'Use git push or git push origin main.';
  const staged = () => worldAfter('git add .');
  const committed = () => worldAfter('git add .', 'git commit -m "x"');

  check('F52 step 2: git commit takes the whole message in every usual spelling', () => {
    for (const [args, message] of [['-m "it\'s ok"', "it's ok"], ["-m 'say \"hi\"'", 'say "hi"'], ['--message="a -m b"', 'a -m b'], ['--message fix', 'fix'], ['-mfix', 'fix'], ['-m "a && b | c"', 'a && b | c']]) {
      const world = staged();
      const result = run(world, `git commit ${args}`);
      assert.equal(result.ok, true, args);
      assert.ok(result.output[0].endsWith(`] ${message}`), `${args}: ${result.output[0]}`);
      assert.deepEqual([...world.deployState.gitCommitted], [TIMEOUTS]);
    }
  });

  check('F52 step 2: git commit -a stages every changed file first', () => {
    for (const args of ['-am "fix"', '-a -m fix', '-m fix -a', '--all --message=fix']) {
      const world = worldWithEdit();
      assert.equal(run(world, `git commit ${args}`).ok, true, args);
      assert.deepEqual([...world.deployState.gitCommitted], [TIMEOUTS], args);
      assert.deepEqual([...world.deployState.gitStaged], [], args);
    }
    const clean = () => worldAfter(`git checkout -- ${TIMEOUTS}`);
    assertRefused('git commit -am "fix"', 'error: nothing to commit, no file has changed.', clean);
  });

  check('F52 step 2: git commit without a message or with another flag commits nothing', () => {
    for (const args of ['', ' -a', ' -m', ' -am', ' -m ""', ' -m "  "']) assertRefused(`git commit${args}`, `error: git commit needs a message. ${COMMIT_HINT}`, staged);
    for (const [args, part] of [['--amend', '--amend'], ['-m x --dry-run', '--dry-run'], ['-m x --no-verify', '--no-verify'], [`-m x ${TIMEOUTS}`, TIMEOUTS], ['-m x -m y', '-m'], ['-m fix the pod', 'the'], ['-m x | cat', '| cat']]) {
      assertRefused(`git commit ${args}`, unsupported(part, 'git commit', COMMIT_HINT), staged);
    }
    assertRefused('git commit -m "x', 'error: a quote is not closed. Add the missing ".', staged);
    assertRefused("git commit -m it's", "error: a quote is not closed. Add the missing '.", staged);
    assertRefused('git commit -m x', 'error: nothing added to commit (run git add . first)');
  });

  check('F52 step 2: git push sends to origin main in every usual spelling', () => {
    for (const args of ['', ' origin', ' origin main', ' -u origin main', ' --set-upstream origin main', ' origin main -u']) {
      const world = committed();
      assert.equal(run(world, `git push${args}`).ok, true, args);
      assert.equal(WorldSim.parseKeyValues(world.deployState.originFiles[TIMEOUTS])[EDITED], 'true', args);
    }
  });

  check('F52 step 2: git push to another place or with another flag pushes nothing', () => {
    for (const [args, part] of [['--dry-run', '--dry-run'], ['--force', '--force'], ['-f origin main', '-f'], ['origin feature', 'feature'], ['upstream main', 'upstream'], ['main', 'main'], ['origin main extra', 'extra'], ['origin main --tags', '--tags'], ['origin main ""', '""'], ['; git status', '; git status']]) {
      assertRefused(`git push ${args}`, unsupported(part, 'git push', PUSH_HINT), committed);
    }
  });

  check('F52 step 2: a longer word is not the command', () => {
    for (const command of ['git pushx', 'git commits -m x']) assertRefused(command, `Unknown command ${command}. Type help or click a quick CLI chip above.`, committed);
  });

  check('F52 step 2: a teammate quotes the new git messages', () => {
    for (const command of ['git commit', 'git commit -m "pending', 'git push --dry-run']) {
      const world = staged();
      const message = outputOf(world, command);
      const reply = WorldNpcs.buildInteractiveReply(world, 'devon', 'why did that fail?').text;
      assert.ok(reply.includes(`reported: ${message}`), `${command}: ${reply}`);
    }
  });

  // ---- Step 3: docker build, docker push and docker inspect ----

  const BUILD_HINT = `Use docker build -t ${IMAGE} .`;
  const DOCKER_PUSH_HINT = `Use docker push ${IMAGE}.`;
  const INSPECT_HINT = 'Use docker inspect proxy.';
  const built = (ref = IMAGE) => () => worldAfter(`docker build -t ${ref} .`);

  check('F52 step 3: docker build tags the image in every usual spelling', () => {
    for (const args of ['-t ghcr.io/kestrel/proxy:v3 .', '--tag ghcr.io/kestrel/proxy:v3 .', '--tag=ghcr.io/kestrel/proxy:v3 ./', '. -t "ghcr.io/kestrel/proxy:v3"', '--no-cache -t ghcr.io/kestrel/proxy:v3 .']) {
      const world = worldAfter(`docker build ${args}`);
      assert.equal(world.deployState.lastBuild.ref, 'ghcr.io/kestrel/proxy:v3', args);
    }
    assert.equal(worldAfter('docker build .').deployState.lastBuild.ref, IMAGE);
  });

  check('F52 step 3: docker build without a folder, a tag or with another flag builds nothing', () => {
    for (const args of ['', ` -t ${IMAGE}`, ' --no-cache']) assertRefused(`docker build${args}`, `error: docker build needs the folder to build. ${BUILD_HINT}`);
    for (const args of ['. -t', '-t "" .', '. --tag=', '-t --no-cache .', '-t kestrel/proxy: .', '-t "a b" .']) assertRefused(`docker build ${args}`, `error: docker build -t needs an image name. ${BUILD_HINT}`);
    for (const [args, part] of [[`-f ${DOCKERFILE} .`, '-f'], [`-t ${IMAGE} --push .`, '--push'], ['apps/proxy', 'apps/proxy'], ['. apps', 'apps'], [`-t ${IMAGE} -t a:1 .`, '-t'], ['. | cat', '| cat']]) {
      assertRefused(`docker build ${args}`, unsupported(part, 'docker build', BUILD_HINT));
    }
  });

  check('F52 step 3: docker push sends only the image it names', () => {
    const world = built()();
    assert.equal(run(world, `docker push "${IMAGE}"`).ok, true);
    assert.equal(world.deployState.imagePushed, true);
    const missing = (ref, last) => `denied: An image does not exist locally with the tag ${ref}. The last build is ${last}.`;
    assertRefused('docker push ghcr.io/kestrel/proxy:v9', missing('ghcr.io/kestrel/proxy:v9', IMAGE), built());
    assertRefused('docker push ghcr.io/kestrel/proxy', missing('ghcr.io/kestrel/proxy:latest', IMAGE), built());
    assertRefused('docker push kestrel/proxy:v2', missing('kestrel/proxy:v2', IMAGE), built());
    assertRefused('docker push ghcr.io/kestrel/proxy:v3', 'denied: An image does not exist locally with the tag ghcr.io/kestrel/proxy:v3. Run docker build -t ghcr.io/kestrel/proxy:v3 . first.');
    assertRefused('docker push kestrel/proxy:v2', 'denied: requested access to kestrel/proxy is denied (push to ghcr.io/kestrel/proxy).', built('kestrel/proxy:v2'));
  });

  check('F52 step 3: docker push without a name or with another flag pushes nothing', () => {
    for (const args of ['', ' ""']) assertRefused(`docker push${args}`, `error: docker push needs an image name. ${DOCKER_PUSH_HINT}`, built());
    for (const [args, part] of [[`-a ${IMAGE}`, '-a'], [`${IMAGE} --quiet`, '--quiet'], [`${IMAGE} a:1`, 'a:1'], [`${IMAGE}@sha256:abc`, `${IMAGE}@sha256:abc`]]) {
      assertRefused(`docker push ${args}`, unsupported(part, 'docker push', DOCKER_PUSH_HINT), built());
    }
  });

  check('F52 step 3: docker inspect shows only a container that exists', () => {
    assert.match(outputOf(worldWithEdit(), 'docker inspect proxy'), /^Container proxy: /);
    assert.match(outputOf(worldWithEdit(), 'ulimit -n'), /^Container proxy: /);
    assertRefused('docker inspect nope', 'Error: No such object: nope');
    assertRefused('docker inspect', `usage: docker inspect <container>. ${INSPECT_HINT}`);
    for (const [args, part] of [['--format x proxy', '--format'], ['-s proxy', '-s'], ['proxy nope', 'nope'], ['proxy | jq', '| jq']]) {
      assertRefused(`docker inspect ${args}`, unsupported(part, 'docker inspect', INSPECT_HINT));
    }
  });

  check('F52 step 3: a longer docker word is not the command', () => {
    for (const command of ['docker buildx build .', 'docker pushx', 'docker inspector']) assertRefused(command, `Unknown command ${command}. Type help or click a quick CLI chip above.`, built());
  });

  check('F52 step 3: a teammate quotes the new docker messages', () => {
    for (const command of ['docker build', 'docker push', 'docker push ghcr.io/kestrel/proxy:pending', 'docker inspect pending']) {
      const world = built()();
      const message = outputOf(world, command);
      const reply = WorldNpcs.buildInteractiveReply(world, 'devon', 'why did that fail?').text;
      assert.ok(reply.includes(`reported: ${message}`), `${command}: ${reply}`);
    }
  });
}
