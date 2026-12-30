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
}
