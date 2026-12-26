// F47: a set, echo or unknown command that changes nothing counts as failed. Called from tests/verify.mjs.
import assert from 'node:assert/strict';

const TIMEOUTS = 'platform/gateway/timeouts.yaml';
const KEY = 'gateway_idle_timeout_sec';
const SET_USAGE = 'Usage: set <file> <KEY> <VALUE>  (e.g. set Makefile REBUILD_CMD make-down-up)';
const ECHO_USAGE = 'Usage: echo "KEY=VALUE" >> <file>  (e.g. echo "RUN_USER=10001" >> apps/proxy/Dockerfile)';
const NOT_FOUND = 'nope.yaml: file not unlocked or not found (run ls).';
const unknown = (command) => `Unknown command ${command}. Type help or click a quick CLI chip above.`;

const FAILED_EDITS = [
  [`set ${TIMEOUTS}`, SET_USAGE],
  [`set ${TIMEOUTS} ${KEY}`, SET_USAGE],
  [`config set ${TIMEOUTS}`, SET_USAGE],
  ['set nope.yaml a 1', `set: ${NOT_FOUND}`],
  ['config set nope.yaml a=1', `set: ${NOT_FOUND}`],
  ['echo hello', ECHO_USAGE],
  [`echo "${KEY}=5"`, ECHO_USAGE],
  [`echo "hello" >> ${TIMEOUTS}`, 'echo: expected KEY=VALUE or key: value inside quotes.'],
  ['echo "a=1" >> nope.yaml', `echo: ${NOT_FOUND}`]
];
const UNKNOWN_COMMANDS = ['set', 'config set', 'echo', `sett ${TIMEOUTS} ${KEY} 5`].map((command) => [command, unknown(command)]);
const ERA0_FOUNDATIONS = ['s0-git', 's0-docker', 's0-k8s-cp', 's0-k8s-worker', 's0-gateway'];
const ERA0_MISTAKES = ['set', 'set Makefile', 'set nope a 1', 'echo', 'echo hello', 'echo "hello" >> Makefile', 'echo "a=1" >> nope', 'sett a b'];

export function runF47Checks({ check, WorldSim, WorldShell, WorldNpcs }) {
  function worldWithUnappliedEdit() {
    const world = WorldSim.createDefaultWorld();
    WorldSim.jumpToEra(world, 7);
    WorldSim.ensureWorkingTree(world);
    WorldSim.editWorkingFileKey(world, TIMEOUTS, KEY, '4');
    return world;
  }
  const run = (world, command) => WorldShell.run(world, 'desk', command);

  function assertFailsAndStops([command, message]) {
    const world = worldWithUnappliedEdit();
    const filesBefore = { ...world.workingFiles };
    const alone = run(world, command);
    assert.equal(alone.ok, false, command);
    assert.equal(alone.stateChanged, false, command);
    assert.deepEqual([...alone.output], [message], command);
    const chained = run(world, `${command} && kubectl apply -f ${TIMEOUTS}`);
    assert.equal(chained.ok, false, command);
    assert.deepEqual([...chained.output], [message], `${command}: nothing ran after it`);
    assert.deepEqual({ ...world.workingFiles }, filesBefore, `${command}: no file changes`);
    assert.ok(WorldSim.getUnappliedFiles(world).includes(TIMEOUTS), `${command}: nothing was applied`);
  }

  check('F47 step 1: a mistyped set or echo, or one with an unknown file, fails and stops the chain', () => {
    FAILED_EDITS.forEach(assertFailsAndStops);
  });

  check('F47 step 1: an unknown command fails and stops the chain', () => {
    UNKNOWN_COMMANDS.forEach(assertFailsAndStops);
  });

  check('F47 step 1: the commands after a valid set or echo still run', () => {
    for (const edit of [`set ${TIMEOUTS} ${KEY} 5`, `config set ${TIMEOUTS} ${KEY}=5`, `echo "${KEY}: 5" >> ${TIMEOUTS}`]) {
      const world = worldWithUnappliedEdit();
      const result = run(world, `${edit} && kubectl apply -f ${TIMEOUTS}`);
      assert.equal(result.ok, true, edit);
      assert.equal(WorldSim.parseKeyValues(world.files[TIMEOUTS])[KEY], '5', `${edit}: applied`);
    }
  });

  check('F47 step 2: in Era 0 the same mistakes stop the chain in every Foundation', () => {
    for (const foundation of ERA0_FOUNDATIONS) {
      for (const command of ERA0_MISTAKES) {
        const result = WorldShell.run(WorldSim.createDefaultWorld(), foundation, `${command} && ls`);
        assert.equal(result.ok, false, `${foundation}: ${command}`);
        assert.doesNotMatch([...result.output].join('\n'), /apps\/ {2}platform\//, `${foundation}: ${command}: ls did not run`);
      }
    }
  });

  const askWhy = (command) => {
    const world = worldWithUnappliedEdit();
    run(world, command);
    return WorldNpcs.buildInteractiveReply(world, 'devon', 'why did that fail?').text;
  };

  check('F47 step 2: a teammate quotes the message of a failed command, whatever words were typed', () => {
    const failures = [
      ['set nope.yaml a 1', `set: ${NOT_FOUND}`],
      ['set nvidia-smi a 1', 'set: nvidia-smi: file not unlocked or not found (run ls).'],
      ['echo "a=1" >> pending', 'echo: pending: file not unlocked or not found (run ls).'],
      ['nvidia-smii', unknown('nvidia-smii')]
    ];
    for (const [command, message] of failures) {
      const reply = askWhy(command);
      assert.ok(reply.includes(`(\`${command}\`) reported: ${message}`), `${command}: ${reply}`);
    }
  });

  check('F47 step 2: after a failed chain a teammate quotes the command that failed', () => {
    for (const worked of ['ls', `set ${TIMEOUTS} ${KEY} 5`, 'help']) {
      const reply = askWhy(`${worked} && sett x`);
      assert.ok(reply.includes(`reported: ${unknown('sett x')}`), `${worked}: ${reply}`);
    }
  });
}
