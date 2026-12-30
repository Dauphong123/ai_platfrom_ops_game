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

  // ---- Step 4: kubectl logs, describe pod, delete pod, rollout and taint ----

  const PROXY_POD = 'llm-proxy-7d9c4b-x2k9m';
  const LOGS_HINT = 'Use kubectl logs proxy.';
  const DESCRIBE_HINT = 'Use kubectl describe pod proxy.';
  const DELETE_HINT = 'Use kubectl delete pod proxy.';
  const TAINT = 'kubectl taint nodes gpu-2 hardware=xid79:NoSchedule';
  const missing = (kind, name) => `Error from server (NotFound): ${kind} "${name}" not found`;

  // Era 5 with a gateway that splits traces and a nightly job that failed.
  function brokenGateway() {
    const world = worldWithEdit(5);
    world.evidence = [];
    WorldSim.patchFileKey(world, 'platform/llmops/gateway.yaml', 'trace_context', 'none');
    WorldSim.patchFileKey(world, 'platform/rag/retrieval.yaml', 'index_sync', 'nightly-batch');
    return world;
  }

  check('F52 step 4: kubectl logs and describe take every name of the proxy pod', () => {
    const world = worldWithEdit();
    const logs = outputOf(world, 'kubectl logs proxy');
    assert.match(logs, /uvicorn access log/);
    for (const name of [PROXY_POD, 'pod/proxy', 'deploy/llm-proxy', 'deployment/llm-proxy', '"proxy"']) assert.equal(outputOf(world, `kubectl logs ${name}`), logs, name);
    for (const args of ['pod proxy', 'pods proxy', 'pod/proxy', `pod ${PROXY_POD}`]) assert.equal(outputOf(world, `kubectl describe ${args}`), logs, args);
  });

  check('F52 step 4: every pod kubectl get pods lists has its own logs and description', () => {
    const world = worldWithEdit();
    const rows = [...run(world, 'kubectl get pods').output].slice(1).map((line) => line.split(/\s+/)[0]);
    assert.equal(rows.length, 5);
    const proxyLogs = outputOf(world, 'kubectl logs proxy');
    for (const name of rows.filter((row) => row !== PROXY_POD)) {
      const described = outputOf(world, `kubectl describe pod ${name}`);
      assert.match(described, new RegExp(`^Name: ${name}\\nStatus: `), name);
      const logs = outputOf(world, `kubectl logs ${name}`);
      assert.notEqual(logs, proxyLogs, name);
      assert.doesNotMatch(logs, /NotFound/, name);
    }
    assert.equal(outputOf(world, 'kubectl logs litellm-gateway-6f8b'), outputOf(world, 'kubectl logs deploy/llm-gateway'));
    const early = () => worldWithEdit(1);
    for (const verb of ['logs', 'describe pod', 'delete pod']) assertRefused(`kubectl ${verb} vllm-worker-gpu2`, missing('pods', 'vllm-worker-gpu2'), early);
  });

  check('F52 step 4: a pod that does not run has a status and no logs', () => {
    const world = worldWithEdit();
    WorldSim.patchFileKey(world, 'platform/train/kueue-mlflow.yaml', 'queue_scheduler', 'best-effort');
    assert.match(outputOf(world, 'kubectl describe pod kueue-qlora-8b-job-0'), /^Name: kueue-qlora-8b-job-0\nStatus: Pending\/Deadlock/);
    const result = run(world, 'kubectl logs kueue-qlora-8b-job-0');
    assert.equal(result.ok, false);
    assert.equal(result.output[0], 'Error from server (BadRequest): pod "kueue-qlora-8b-job-0" has no logs, its status is Pending/Deadlock');
  });

  check('F52 step 4: kubectl logs --tail prints only the last lines and still records the Evidence', () => {
    for (const [target, id] of [['deploy/llm-gateway', 'ev-split-trace'], ['job/reindex-nightly', 'ev-stale-index']]) {
      const all = [...run(brokenGateway(), `kubectl logs ${target}`).output];
      assert.equal(all.length, 3, target);
      for (const [args, count] of [['--tail=2', 2], ['--tail 1', 1], ['--tail=0', 0], ['--tail=99', 3], ['--tail=-1', 3]]) {
        for (const command of [`kubectl logs ${target} ${args}`, `kubectl logs ${args} ${target}`]) {
          const result = run(brokenGateway(), command);
          assert.equal(result.ok, true, command);
          assert.deepEqual([...result.output], count ? all.slice(-count) : [], command);
          assert.deepEqual([...result.capturedEvidence].map((e) => e.id), [id], command);
        }
      }
    }
    for (const args of ['proxy --tail', 'proxy --tail=', '--tail=x proxy', '--tail=1.5 proxy']) {
      assertRefused(`kubectl logs ${args}`, 'error: invalid --tail. It needs a whole number, such as --tail=20.');
    }
  });

  check('F52 step 4: kubectl logs, describe and delete refuse unknown names and flags', () => {
    for (const [verb, usage, hint] of [['logs', 'kubectl logs <pod>', LOGS_HINT], ['describe pod', 'kubectl describe pod <pod>', DESCRIBE_HINT], ['delete pod', 'kubectl delete pod <pod>', DELETE_HINT]]) {
      const command = `kubectl ${verb}`;
      assertRefused(command, `usage: ${usage}. Run kubectl get pods for the names.`);
      assertRefused(`${command} nope`, missing('pods', 'nope'));
      for (const [args, part] of [['proxy -n prod', '-n'], ['proxy --dry-run=client', '--dry-run=client'], ['proxy nope', 'nope'], ['--all', '--all'], ['proxy | grep x', '| grep x']]) {
        assertRefused(`${command} ${args}`, unsupported(part, command, hint));
      }
    }
    for (const flag of ['-f', '--previous']) assertRefused(`kubectl logs proxy ${flag}`, unsupported(flag, 'kubectl logs', LOGS_HINT));
    assertRefused('kubectl logs deploy/nope', missing('deployments.apps', 'nope'));
    assertRefused('kubectl logs job/nope', missing('jobs.batch', 'nope'));
    assertRefused('kubectl logs svc/proxy', unsupported('svc/proxy', 'kubectl logs', LOGS_HINT));
    assertRefused('kubectl logsx', 'Unknown command kubectl logsx. Type help or click a quick CLI chip above.');
  });

  check('F52 step 4: kubectl delete pod deletes only the proxy pod', () => {
    for (const args of ['pod proxy', 'pod/proxy', 'pods proxy', `pod ${PROXY_POD}`]) {
      const result = run(worldWithEdit(5), `kubectl delete ${args}`);
      assert.deepEqual([...result.output], ['Deleted and recreated pod cleanly via ReplicaSet.'], args);
    }
    assert.equal(run(worldWithEdit(), 'kubectl delete pod proxy').trustDelta, -8);
    assertRefused('kubectl delete pod vllm-worker-gpu2', unsupported('vllm-worker-gpu2', 'kubectl delete pod', DELETE_HINT));
  });

  check('F52 step 4: kubectl rollout works for deploy/llm-proxy only', () => {
    for (const verb of ['status', 'restart']) {
      const command = `kubectl rollout ${verb}`;
      const hint = `Use ${command} deploy/llm-proxy.`;
      const plain = outputOf(worldWithEdit(), command);
      for (const args of ['deploy/llm-proxy', 'deployment/llm-proxy', 'deployment llm-proxy', 'deployment.apps/llm-proxy']) assert.equal(outputOf(worldWithEdit(), `${command} ${args}`), plain, args);
      assertRefused(`${command} deploy/nope`, missing('deployments.apps', 'nope'));
      assertRefused(`${command} deploy nope`, missing('deployments.apps', 'nope'));
      for (const [args, part] of [['deploy/llm-proxy --dry-run=client', '--dry-run=client'], ['--watch', '--watch'], ['deploy/llm-proxy x', 'x'], ['deploy llm-proxy x', 'x'], ['sts/db', 'sts/db'], ['deploy', 'deploy']]) {
        assertRefused(`${command} ${args}`, unsupported(part, command, hint));
      }
    }
  });

  check('F52 step 4: kubectl taint adds only the taint it names', () => {
    for (const command of [TAINT, TAINT.replace('nodes', 'node')]) {
      const world = worldWithEdit();
      world.topology.gpu2Cordoned = false;
      assert.equal(run(world, command).stateChanged, true);
      assert.equal(world.topology.gpu2Cordoned, true);
    }
    const hint = `Use ${TAINT}.`;
    for (const [args, part] of [['nodes gpu-2 hardware=xid79:NoSchedule-', 'hardware=xid79:NoSchedule-'], ['nodes gpu-2 hardware=xid79:NoSchedule --dry-run=client', '--dry-run=client'], ['nodes gpu-20 hardware=xid79:NoSchedule', 'gpu-20'], ['nodes gpu-2 a=b:NoSchedule', 'a=b:NoSchedule'], ['pods gpu-2', 'pods']]) {
      assertRefused(`kubectl taint ${args}`, unsupported(part, 'kubectl taint', hint));
    }
    for (const args of ['', ' nodes', ' nodes gpu-2']) assertRefused(`kubectl taint${args}`, `usage: ${TAINT}`);
  });

  check('F52 step 4: a teammate quotes the new kubectl messages', () => {
    for (const command of ['kubectl logs pending', 'kubectl logs', 'kubectl delete pod pending', 'kubectl logs proxy --tail=pending', 'kubectl rollout status deploy/pending']) {
      const world = worldWithEdit();
      const message = outputOf(world, command);
      const reply = WorldNpcs.buildInteractiveReply(world, 'devon', 'why did that fail?').text;
      assert.ok(reply.includes(`reported: ${message}`), `${command}: ${reply}`);
    }
  });

  // ---- Step 5: curl, ls and cosign verify ----

  const CURL_HINT = 'Use curl -N or curl <address>.';
  const COLLECTION = 'localhost:6333/collections/docs';
  const CHAT = 'http://kestrel-gw/v1/chat/completions';

  // The proxy keeps streams open, so curl gets an answer.
  function streamingWorld() {
    const world = worldWithEdit();
    WorldSim.patchFileKey(world, DOCKERFILE, 'SSE_KEEPALIVE_SEC', '15');
    return world;
  }

  check('F52 step 5: curl reaches the gateway and the proxy with the usual flags', () => {
    const throughGateway = outputOf(streamingWorld(), 'curl -w');
    assert.match(throughGateway, /9\/1000 HTTP 502/);
    for (const args of ['', ' -N', ' -sN', ' -s -i', ' -w "%{time_total}\\n"', ` -w "%{time_total}" ${CHAT}`, ` -w ${CHAT}`, ` -N ${CHAT} -d '{"prompt":"a | b & c"}'`, ' http://kestrel-gw/metrics', ' kestrel-gw', ` -H "a: b" -H "c: d" --data='{}' ${CHAT}`]) {
      assert.equal(outputOf(streamingWorld(), `curl${args}`), throughGateway, args);
    }
    const direct = outputOf(streamingWorld(), 'curl --direct');
    assert.match(direct, /direct_bypass=true/);
    for (const args of ['localhost:8000/health', 'http://localhost:8000/health', '-s 127.0.0.1:8000', `--direct ${CHAT}`]) assert.equal(outputOf(streamingWorld(), `curl ${args}`), direct, args);
  });

  check('F52 step 5: curl reads the vector store, also with -s or a scheme', () => {
    const plain = outputOf(worldWithEdit(5), `curl ${COLLECTION}`);
    assert.match(plain, /embed-v2\.1/);
    for (const args of [`-s ${COLLECTION}`, `http://${COLLECTION}`, `"${COLLECTION}/"`]) assert.equal(outputOf(worldWithEdit(5), `curl ${args}`), plain, args);
  });

  check('F52 step 5: curl refuses other hosts, paths and flags', () => {
    const makeWorld = streamingWorld;
    for (const [address, host] of [['https://example.com', 'example.com'], ['nope', 'nope'], ['http://prom:9090/query', 'prom'], ['kestrel-gwx/metrics', 'kestrel-gwx']]) assertRefused(`curl ${address}`, `curl: (6) Could not resolve host: ${host}`, makeWorld);
    assertRefused('curl localhost:9000/health', 'curl: (7) Failed to connect to localhost port 9000: Connection refused', makeWorld);
    assertRefused('curl localhost', 'curl: (7) Failed to connect to localhost port 80: Connection refused', makeWorld);
    for (const [args, part] of [[`-X DELETE ${COLLECTION}`, '-X'], [`-XDELETE ${COLLECTION}`, '-XDELETE'], [`-d {} ${COLLECTION}`, '-d'], ['--data x localhost:8000/health', '-d'], ['kestrel-gw/nope', 'kestrel-gw/nope'], ['localhost:6333/collections', 'localhost:6333/collections'], ['kestrel-gw localhost:8000', 'localhost:8000'], ['--max-time 5', '--max-time'], ['-s kestrel-gw/metrics | grep x', '| grep x']]) {
      assertRefused(`curl ${args}`, unsupported(part, 'curl', CURL_HINT), makeWorld);
    }
    for (const flag of ['-d', '-H']) assertRefused(`curl ${CHAT} ${flag}`, `error: curl ${flag} needs a value. ${CURL_HINT}`, makeWorld);
    assertRefused('curlx', 'Unknown command curlx. Type help or click a quick CLI chip above.', makeWorld);
  });

  check('F52 step 5: ls lists only the folder, file or pattern it names', () => {
    const world = worldWithEdit();
    const everything = outputOf(world, 'ls');
    for (const args of ['.', './', '-l', '-la', '-a .']) assert.equal(outputOf(world, `ls ${args}`), everything, args);
    assert.equal(outputOf(world, 'tree'), everything);
    assert.equal(outputOf(world, 'ls platform/gateway'), `Repo configs (editable):\n  ${TIMEOUTS}`);
    for (const args of ['platform/gateway/', './platform/gateway', TIMEOUTS, '-l "platform/gateway"', 'platform/gateway/*.yaml']) assert.equal(outputOf(world, `ls ${args}`), outputOf(world, 'ls platform/gateway'), args);
    const runbooks = [...run(world, 'ls runbooks').output];
    assert.equal(runbooks[0], 'Runbooks (cat runbooks/<name>):');
    assert.ok(runbooks.length > 1 && runbooks.slice(1).every((line) => line.startsWith('  runbooks/')));
    assert.ok(!everything.split('\n').some((line) => /^ {2}platform/.test(line) && runbooks.includes(line)));
  });

  check('F52 step 5: ls refuses a wrong path, a locked file and other flags', () => {
    for (const path of ['nope', 'platform/nope', '*.nope', '""']) assertRefused(`ls ${path}`, `ls: ${path === '""' ? '' : path}: No such file or folder (run ls).`);
    assertRefused('ls platform/ops', 'ls: platform/ops: No such file or folder (run ls).', () => worldWithEdit(1));
    for (const [args, part] of [['-R', '-R'], ['runbooks platform', 'platform'], ['| grep yaml', '| grep yaml'], ['> out', '> out']]) assertRefused(`ls ${args}`, unsupported(part, 'ls', 'Use ls <folder>.'));
  });

  check('F52 step 5: cosign verify checks only the proxy image', () => {
    const world = worldWithEdit();
    const verified = outputOf(world, 'cosign verify ghcr.io/kestrel/proxy:prod');
    assert.match(verified, /^Weights=/);
    for (const image of [IMAGE, 'ghcr.io/kestrel/proxy', `"${IMAGE}"`, `ghcr.io/kestrel/proxy:v2@sha256:${'a'.repeat(64)}`]) assert.equal(outputOf(world, `cosign verify ${image}`), verified, image);
    assert.equal(outputOf(world, 'audit-log query'), verified);
    for (const image of ['nope', 'ghcr.io/other/proxy:v2', 'ghcr.io/kestrel/proxyx:v2']) assertRefused(`cosign verify ${image}`, `error: the Desk can verify only ghcr.io/kestrel/proxy images, not "${image}".`);
    assertRefused('cosign verify', 'usage: cosign verify ghcr.io/kestrel/proxy:prod');
    for (const [args, part] of [[`--key k ${IMAGE}`, '--key'], [`${IMAGE} nope`, 'nope'], [`${IMAGE} | jq`, '| jq']]) assertRefused(`cosign verify ${args}`, unsupported(part, 'cosign verify', 'Use cosign verify ghcr.io/kestrel/proxy:prod.'));
  });

  check('F52 step 5: a teammate quotes the new curl, ls and cosign messages', () => {
    for (const command of ['curl pending', 'curl localhost:8080/pending', 'ls pending', 'cosign verify pending', 'cosign verify']) {
      const world = worldWithEdit();
      const message = outputOf(world, command);
      const reply = WorldNpcs.buildInteractiveReply(world, 'devon', 'why did that fail?').text;
      assert.ok(reply.includes(`reported: ${message}`), `${command}: ${reply}`);
    }
  });

  check('F52 step 5: the commands a teammate gives for an edit that is not live all work as written', () => {
    for (const [question, edit] of [['what is in timeouts.yaml', `set ${TIMEOUTS} ${EDITED} true`], ['what is in the Dockerfile', `set ${DOCKERFILE} RUN_USER 10009`]]) {
      const world = worldWithEdit();
      run(world, edit);
      const reply = WorldNpcs.buildInteractiveReply(world, 'devon', question).text;
      const note = reply.slice(reply.indexOf('Working Tree has unapplied edits'));
      const commands = [...note.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
      assert.ok(commands.length >= 2, reply);
      for (const command of commands) assert.equal(run(world, command).ok, true, command);
    }
  });

  // ---- Review ----

  check('F52 review: curl -w takes a format, and an address after it stays an address', () => {
    const metrics = outputOf(streamingWorld(), 'curl kestrel-gw/metrics');
    for (const args of ['-w done kestrel-gw/metrics', '-w "" kestrel-gw/metrics', '-w "t: %{time_total}" kestrel-gw/metrics', '--write-out=done kestrel-gw/metrics']) assert.equal(outputOf(streamingWorld(), `curl ${args}`), metrics, args);
    for (const address of ['http://nope/a%20b', 'nope.example/x']) assertRefused(`curl -w ${address}`, `curl: (6) Could not resolve host: ${address.replace('http://', '').split('/')[0]}`, streamingWorld);
  });

  check('F52 review: the long curl flags work and the gateway has one port', () => {
    const plain = outputOf(streamingWorld(), 'curl');
    for (const flag of ['--no-buffer', '--include', '--silent', '--header "a: b"']) assert.equal(outputOf(streamingWorld(), `curl ${flag}`), plain, flag);
    assertRefused('curl kestrel-gw:8000', 'curl: (7) Failed to connect to kestrel-gw port 8000: Connection refused', streamingWorld);
  });

  check('F52 review: docker names the image that can be pushed and builds only the repo folder', () => {
    assertRefused('docker push nginx', `denied: An image does not exist locally with the tag nginx:latest. Run docker build -t ${IMAGE} . first.`);
    assertRefused('docker build ./apps/proxy', unsupported('./apps/proxy', 'docker build', BUILD_HINT));
  });

  check('F52 review: names that JavaScript objects also have are not special', () => {
    for (const name of ['constructor/x', 'toString/x']) assertRefused(`kubectl logs ${name}`, unsupported(name, 'kubectl logs', LOGS_HINT));
    assertRefused('kubectl logs constructor', missing('pods', 'constructor'));
  });

  check('F52 review: kubectl apply names a quoted path with a space as one path', () => {
    assertRefused('kubectl apply -f "a b"', 'error: the path "a b" does not exist (run ls).');
  });
}
