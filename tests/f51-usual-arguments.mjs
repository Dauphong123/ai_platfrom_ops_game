// F51: Desk commands accept their usual arguments or name the part they do not support. Called from tests/verify.mjs.
import assert from 'node:assert/strict';

const TIMEOUTS = 'platform/gateway/timeouts.yaml';
const EDITED = 'regression_test_10s';

export function runF51Checks({ check, WorldSim, WorldShell, WorldNpcs }) {
  const run = (world, command) => WorldShell.run(world, 'desk', command);
  const outputOf = (world, command) => [...run(world, command).output].join('\n');
  const copyOf = (value) => JSON.parse(JSON.stringify(value));
  const unapplied = (world) => [...WorldSim.getUnappliedFiles(world)].sort();

  // Era 7 with every file alike in Git, in the Working Tree and live.
  function cleanWorld() {
    const world = WorldSim.createDefaultWorld();
    WorldSim.jumpToEra(world, 7);
    world.deployState.originFiles = { ...world.files };
    return world;
  }

  function worldWithEdit() {
    const world = cleanWorld();
    run(world, `set ${TIMEOUTS} ${EDITED} true`);
    assert.deepEqual(unapplied(world), [TIMEOUTS]);
    return world;
  }

  // The command fails with exactly this message, changes nothing and stops the chain.
  function assertRefused(command, message) {
    const world = worldWithEdit();
    const before = copyOf(world);
    const result = run(world, command);
    assert.equal(result.ok, false, command);
    assert.equal([...result.output].join('\n'), message, command);
    assert.equal(result.stateChanged, false, command);
    const after = copyOf(world);
    delete before.lastTerminal;
    delete after.lastTerminal;
    assert.deepEqual(after, before, `${command} changes nothing`);
    assert.deepEqual([...run(world, `${command} && kubectl apply -f .`).output], [...result.output], `${command} stops the chain`);
  }

  check('F51 step 1: extra spaces and tabs do not matter in any Desk command', () => {
    for (const command of ['git status', 'git diff', 'kubectl get pods', 'git checkout -- .', 'git add .', 'kubectl apply -f .', 'docker inspect proxy']) {
      for (const gap of ['  ', '\t', ' \t  ']) {
        const spaced = run(worldWithEdit(), ` ${command.split(' ').join(gap)} `);
        assert.deepEqual(copyOf(spaced), copyOf(run(worldWithEdit(), command)), command);
      }
    }
  });

  check('F51 step 1: extra spaces inside quotes stay as typed', () => {
    const world = worldWithEdit();
    run(world, 'git  add  .');
    assert.match(outputOf(world, 'git   commit  -m  "two  spaces  # here"'), /\] two {2}spaces {2}# here$/m);
  });

  check('F51 step 1: a comment at the end of a line is ignored, also when it holds && or a quote', () => {
    const world = worldWithEdit();
    assert.equal(outputOf(world, "git diff   # don't stop && kubectl apply -f ."), outputOf(world, 'git diff'));
    assert.deepEqual(unapplied(world), [TIMEOUTS]);
    assert.equal(run(world, '# only a comment').ok, true);
    assert.match(outputOf(world, 'nope#1'), /^Unknown command nope#1/, '# inside a word is not a comment');
  });

  check('F51 step 1: a known command names the unsupported part', () => {
    const cases = [
      ['git status -s', '-s', 'git status'],
      ['git  status  --short  -b', '--short -b', 'git status'],
      ['kubectl get pods -n prod', '-n prod', 'kubectl get pods'],
      ['kubectl get pods | grep proxy', '| grep proxy', 'kubectl get pods'],
      ['git diff|head', '|head', 'git diff'],
      [`git diff ${TIMEOUTS}`, TIMEOUTS, 'git diff'],
      ['make up -j4', '-j4', 'make up'],
      ['nvidia-smi -L', '-L', 'nvidia-smi']
    ];
    for (const [command, part, known] of cases) {
      assertRefused(command, `error: the Desk does not support "${part}" in ${known}. Run ${known} on its own.`);
    }
    assertRefused('git checkout main', 'error: the Desk does not support "main" in git checkout. Use git checkout -- <file>.');
  });

  check('F51 step 1: a command the Desk does not know is still unknown', () => {
    for (const command of ['nope', 'git statusx', 'git stash', 'kubectl get podsy']) {
      assert.match(outputOf(cleanWorld(), command), /^Unknown command /, command);
    }
  });

  check('F51 step 1: a teammate quotes the message about the unsupported part', () => {
    for (const command of ['kubectl get pods pending', 'git status 503']) {
      const world = cleanWorld();
      const message = outputOf(world, command);
      const reply = WorldNpcs.buildInteractiveReply(world, 'devon', 'why did that fail?').text;
      assert.ok(reply.includes(`reported: ${message}`), `${command}: ${reply}`);
    }
  });
}
