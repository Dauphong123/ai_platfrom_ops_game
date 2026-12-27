// F51: Desk commands accept their usual arguments or name the part they do not support. Called from tests/verify.mjs.
import assert from 'node:assert/strict';

const TIMEOUTS = 'platform/gateway/timeouts.yaml';
const DEPLOYMENT = 'platform/k8s/deployment.yaml';
const GOVERNANCE = 'platform/ops/governance.yaml';
const DOCKERFILE = 'apps/proxy/Dockerfile';
const CAPACITY = 'runbooks/capacity-math.md';
const MAIN_TF = 'platform/terraform/main.tf';
const EDITED = 'regression_test_10s';

export function runF51Checks({ check, WorldSim, WorldShell, WorldNpcs, MODULES }) {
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

  // Three edited files: two .yaml files in different folders and the Makefile.
  function worldWithEdits() {
    const world = worldWithEdit();
    run(world, `set ${GOVERNANCE} audit_retention_months 9`);
    run(world, 'set Makefile REBUILD_CMD make-down-up');
    assert.deepEqual(unapplied(world), ['Makefile', TIMEOUTS, GOVERNANCE].sort());
    return world;
  }

  // Runs the command on three edited files and returns the files it staged, discarded or applied.
  function filesTouched(command) {
    const world = worldWithEdits();
    const before = unapplied(world);
    const result = run(world, command);
    assert.equal(result.ok, true, `${command}: ${[...result.output].join(' ')}`);
    if (command.startsWith('git add')) return [...world.deployState.gitStaged].sort();
    return before.filter((file) => !unapplied(world).includes(file));
  }

  const ALL_EDITED = ['Makefile', TIMEOUTS, GOVERNANCE].sort();
  const YAML_EDITED = [TIMEOUTS, GOVERNANCE].sort();

  check('F51 step 2: git add without a path stages nothing and stops the chain; -A and -u stage everything', () => {
    for (const command of ['git add', 'git add --', 'git add -v', 'git add -f --']) {
      assertRefused(command, 'Nothing specified, nothing added. Name a file, or use git add . for every file.');
    }
    for (const command of ['git add -A', 'git add --all', 'git add -u', 'git add --update', 'git add -Av', 'git add .']) {
      assert.deepEqual(filesTouched(command), ALL_EDITED, command);
    }
  });

  check('F51 step 2: git add takes -v and -f and refuses other flags by name', () => {
    for (const flags of ['-v', '--verbose', '-f', '--force', '-vf', '-A', '-v --']) {
      assert.deepEqual(filesTouched(`git add ${flags} ${TIMEOUTS}`), [TIMEOUTS], flags);
    }
    assert.deepEqual(filesTouched(`git add ${TIMEOUTS} -v`), [TIMEOUTS]);
    for (const [typed, flag] of [['-p', '-p'], ['-n .', '-n'], ['--dry-run .', '--dry-run'], [`${TIMEOUTS} -p`, '-p'], ['-vp .', '-vp']]) {
      assertRefused(`git add ${typed}`, `error: the Desk does not support "${flag}" in git add. Use git add <file>, or git add . for every file.`);
    }
    assertRefused('git add -- -p', 'fatal: pathspec "-p" did not match any files (run ls).');
  });

  check('F51 step 2: kubectl apply takes several -f, --filename, lists and -R', () => {
    const both = [
      `-f ${TIMEOUTS} -f ${GOVERNANCE}`, `-f ${TIMEOUTS},${GOVERNANCE}`, `--filename ${TIMEOUTS} --filename=${GOVERNANCE}`,
      `-f=${TIMEOUTS} -f "./${GOVERNANCE}"`, '-R -f platform', '-f platform --recursive'
    ];
    for (const args of both) assert.deepEqual(filesTouched(`kubectl apply ${args}`), YAML_EDITED, args);
    assert.deepEqual(filesTouched(`kubectl apply --filename=${TIMEOUTS}`), [TIMEOUTS]);
    assert.deepEqual(filesTouched('kubectl apply -f .'), ALL_EDITED);
  });

  check('F51 step 2: kubectl apply refuses other flags by name and applies nothing', () => {
    const hint = 'Use kubectl apply -f <file>.';
    const cases = [
      [`-f ${TIMEOUTS} -n prod`, '-n'], [`-n prod -f ${TIMEOUTS}`, '-n'], [`-f ${TIMEOUTS} --dry-run=server`, '--dry-run=server'],
      [`--dry-run=client -f ${TIMEOUTS}`, '--dry-run=client'], ['-k platform/k8s', '-k'], [`-f ${TIMEOUTS} ${GOVERNANCE}`, GOVERNANCE], [TIMEOUTS, TIMEOUTS]
    ];
    for (const [args, part] of cases) {
      assertRefused(`kubectl apply ${args}`, `error: the Desk does not support "${part}" in kubectl apply. ${hint}`);
    }
    for (const args of ['', ' -f', ' -R', ' --filename=', ' -f -R']) {
      assertRefused(`kubectl apply${args}`, `error: must specify a file. ${hint}`);
    }
    assertRefused(`kubectl apply -f ${TIMEOUTS} -f nope`, 'error: the path "nope" does not exist (run ls).');
  });

  check('F51 step 2: kubectl apply with a Dockerfile among the files applies nothing', () => {
    const world = worldWithEdit();
    const result = run(world, `kubectl apply -f ${TIMEOUTS} -f ${DOCKERFILE}`);
    assert.equal(result.ok, false);
    assert.match([...result.output].join('\n'), /^error: unable to decode "apps\/proxy\/Dockerfile"/);
    assert.deepEqual(unapplied(world), [TIMEOUTS]);
  });

  check('F51 step 2: cat shows several files and numbers lines with -n', () => {
    const world = worldWithEdit();
    const one = outputOf(world, `cat ${TIMEOUTS}`);
    const two = outputOf(world, `cat ${DEPLOYMENT}`);
    assert.equal(outputOf(world, `cat ${TIMEOUTS} ${DEPLOYMENT}`), `${one}\n${two}`);
    const [header, ...lines] = one.split('\n');
    const numbered = [header, ...lines.map((line, i) => `${String(i + 1).padStart(6)}  ${line}`)].join('\n');
    for (const command of [`cat -n ${TIMEOUTS}`, `cat --number ${TIMEOUTS}`, `cat ${TIMEOUTS} -n`]) assert.equal(outputOf(world, command), numbered, command);

    const reader = cleanWorld();
    reader.evidence = [];
    assert.deepEqual([...run(reader, `cat ${TIMEOUTS} ${CAPACITY}`).capturedEvidence].map((e) => e.id), ['ev-kv-math']);
  });

  check('F51 step 2: cat shows the files that exist, then fails on the missing one', () => {
    const world = worldWithEdit();
    const shown = outputOf(world, `cat ${TIMEOUTS}`);
    const missing = 'cat: nope: No such file or runbook (run ls).';
    assert.equal(outputOf(world, `cat nope ${TIMEOUTS}`), `${missing}\n${shown}`);
    const result = run(world, `cat ${TIMEOUTS} nope && kubectl apply -f .`);
    assert.equal(result.ok, false);
    assert.equal([...result.output].join('\n'), `${shown}\n${missing}`);
    assert.deepEqual(unapplied(world), [TIMEOUTS]);
    for (const command of [`cat ${TIMEOUTS} nope`, `ls && cat ${TIMEOUTS} nope && ls`]) {
      run(world, command);
      const reply = WorldNpcs.buildInteractiveReply(world, 'devon', 'why did that fail?').text;
      assert.ok(reply.includes(`reported: ${missing}`), `a teammate quotes the error, not the file: ${reply}`);
    }
  });

  check('F51 step 2: cat refuses other flags by name and asks for a file', () => {
    assertRefused(`cat -A ${TIMEOUTS}`, 'error: the Desk does not support "-A" in cat. Use cat <file>.');
    for (const command of ['cat', 'cat -n']) assertRefused(command, 'usage: cat <file> (run ls for the files).');
  });

  check('F51 step 2: patterns work in git add, git checkout, kubectl apply and cat', () => {
    for (const command of ['git add', 'git checkout --', 'kubectl apply -f']) {
      for (const pattern of ['*.yaml', '"*.yaml"', './platform/*.yaml', 'platform/*']) {
        assert.deepEqual(filesTouched(`${command} ${pattern}`), YAML_EDITED, `${command} ${pattern}`);
      }
      for (const pattern of ['platform/gateway/*.yaml', 'time*.yaml', 'timeout?.yaml', '*/timeouts.yaml']) {
        assert.deepEqual(filesTouched(`${command} ${pattern}`), [TIMEOUTS], `${command} ${pattern}`);
      }
      assert.deepEqual(filesTouched(`${command} *`), ALL_EDITED, `${command} *`);
    }
    const world = cleanWorld();
    assert.equal(outputOf(world, 'cat platform/gateway/*.yaml'), outputOf(world, `cat ${TIMEOUTS}`));
    assert.equal(outputOf(world, 'cat runbooks/capacity*'), outputOf(world, `cat ${CAPACITY}`));
    const everyYaml = Object.keys(world.files).filter((file) => file.endsWith('.yaml'));
    assert.deepEqual([...run(world, 'cat *.yaml').output].filter((line) => /^--- .* ---$/.test(line)).sort(), everyYaml.map((file) => `--- ${file} ---`).sort());
  });

  check('F51 step 2: a pattern without a match fails and changes nothing', () => {
    // A dot in a pattern is a dot, not any character.
    for (const pattern of ['*.nope', 'platform/*.md', '*timeouts?yaml?', 'timeouts*yam', '*(x)+[*']) {
      for (const command of ['git add', 'git checkout --']) assertRefused(`${command} ${pattern}`, `fatal: pathspec "${pattern}" did not match any files (run ls).`);
      assertRefused(`kubectl apply -f ${pattern}`, `error: the path "${pattern}" does not exist (run ls).`);
      assertRefused(`cat ${pattern}`, `cat: ${pattern}: No such file or runbook (run ls).`);
    }
    assertRefused('git add *xyaml', 'fatal: pathspec "*xyaml" did not match any files (run ls).');
  });

  check('F51 step 2: cat with a pattern does not show files that are still locked', () => {
    const world = WorldSim.createDefaultWorld();
    WorldSim.jumpToEra(world, 1);
    const shown = [...run(world, 'cat *').output].filter((line) => /^--- .* ---$/.test(line)).join('\n');
    assert.ok(shown.includes('Makefile') && !shown.includes(GOVERNANCE), shown);
  });

  check('F51 step 2: pipes and redirects after a path are named and change nothing', () => {
    const cases = [
      [`cat ${TIMEOUTS} | grep idle`, '| grep idle', 'cat', 'Use cat <file>.'],
      [`cat ${TIMEOUTS}|grep idle`, '|grep idle', 'cat', 'Use cat <file>.'],
      ['git add . ; git status', '; git status', 'git add', 'Use git add <file>, or git add . for every file.'],
      ['git checkout -- . > out', '> out', 'git checkout', 'Use git checkout -- <file>.'],
      ['kubectl apply -f . | tee log', '| tee log', 'kubectl apply', 'Use kubectl apply -f <file>.']
    ];
    for (const [command, part, known, hint] of cases) assertRefused(command, `error: the Desk does not support "${part}" in ${known}. ${hint}`);
  });

  // An edited node pool, ready for terraform plan.
  function worldForTerraform() {
    const world = cleanWorld();
    run(world, 'terraform init');
    run(world, `set ${MAIN_TF} gpu_pool_max_size 3`);
    return world;
  }
  const poolSize = (world) => world.deployState.tf.applied.gpu_pool_max_size;

  check('F51 step 3: the terraform line in the curriculum works as written', () => {
    const line = MODULES.flatMap((module) => module.formulasOrCommands || []).find((text) => text.startsWith('terraform init'));
    assert.ok(line.includes('-out=tfplan'), line);
    const world = worldForTerraform();
    const result = run(world, line);
    assert.equal(result.ok, true, [...result.output].join('\n'));
    assert.match([...result.output].join('\n'), /Saved the plan to "tfplan"\. Review it, then run terraform apply tfplan\.[\s\S]*Apply complete!/);
    assert.equal(poolSize(world), '3');
  });

  check('F51 step 3: terraform plan takes -out in every usual spelling, and a plan without it works as before', () => {
    for (const args of ['-out=tfplan', '-out tfplan', '--out=tfplan', '-out="tfplan"', '-out=./tfplan']) {
      for (const apply of ['tfplan', '"tfplan"', './tfplan', '-auto-approve tfplan', '', '-auto-approve']) {
        const world = worldForTerraform();
        assert.equal(run(world, `terraform plan ${args}`).ok, true, args);
        assert.match(outputOf(world, `terraform apply ${apply}`), /Apply complete!/, `${args}, then apply ${apply}`);
      }
    }
    const world = worldForTerraform();
    assert.match(outputOf(world, 'terraform plan'), /\nSaved the plan\. Review it, then run terraform apply\.$/);
    assert.match(outputOf(world, 'terraform apply'), /Apply complete!/);
  });

  check('F51 step 3: terraform apply with another plan name fails, keeps the plan and stops the chain', () => {
    for (const [plan, name] of [['terraform plan -out=tfplan', 'other'], ['terraform plan -out=tfplan', 'TFPLAN'], ['terraform plan', 'tfplan'], ['terraform plan', '""']]) {
      const world = worldForTerraform();
      run(world, plan);
      const before = copyOf(world.deployState.tf);
      const result = run(world, `terraform apply ${name} && git add .`);
      assert.equal(result.ok, false);
      const message = `Error: No plan file "${name}". The Desk keeps only the last plan: run terraform plan -out=${name} first.`;
      assert.deepEqual([...result.output], [message]);
      assert.deepEqual(copyOf(world.deployState.tf), before);
      assert.match(outputOf(world, 'terraform apply'), /Apply complete!/);
    }
  });

  check('F51 step 3: a plan file is used once and goes stale when main.tf changes', () => {
    const world = worldForTerraform();
    run(world, 'terraform plan -out=tfplan');
    run(world, `set ${MAIN_TF} gpu_pool_max_size 5`);
    assert.match(outputOf(world, 'terraform apply tfplan'), /^Error: The saved plan is stale/);
    run(world, 'terraform plan -out=tfplan');
    assert.match(outputOf(world, 'terraform apply tfplan'), /Apply complete!/);
    assert.equal(run(world, 'terraform apply tfplan').ok, false);
    assert.match(outputOf(world, 'terraform apply -auto-approve'), /^Error: No saved plan/, '-auto-approve does not skip the plan');
  });

  check('F51 step 3: a plan without changes is saved under its name too', () => {
    const world = cleanWorld();
    run(world, 'terraform init');
    assert.match(outputOf(world, 'terraform plan -out=tfplan'), /^No changes\..*\nSaved the plan to "tfplan"\./);
    assert.match(outputOf(world, 'terraform apply tfplan'), /Apply complete!/);
  });

  check('F51 step 3: terraform names the part it does not support and changes nothing', () => {
    const cases = [
      ['init -upgrade', '-upgrade', 'init', 'terraform init'],
      ['plan -destroy', '-destroy', 'plan', 'terraform plan -out=<name>'],
      ['plan tfplan', 'tfplan', 'plan', 'terraform plan -out=<name>'],
      ['plan -out=tfplan -var x=1', '-var', 'plan', 'terraform plan -out=<name>'],
      ['apply -target=x', '-target=x', 'apply', 'terraform apply <name>'],
      ['apply a b', 'b', 'apply', 'terraform apply <name>']
    ];
    for (const [args, part, sub, usage] of cases) {
      assertRefused(`terraform ${args}`, `error: the Desk does not support "${part}" in terraform ${sub}. Use ${usage}.`);
    }
    assertRefused('terraform plan -out=a | grep add', 'error: the Desk does not support "| grep add" in terraform plan -out=a. Run terraform plan -out=a on its own.');
    for (const args of ['plan -out', 'plan -out=', 'plan -out=""', 'plan -out -destroy']) {
      assertRefused(`terraform ${args}`, 'error: -out needs a name. Use terraform plan -out=<name>.');
    }
    assertRefused('terraform validate -json', 'Usage: terraform init | terraform plan [-out=<name>] | terraform apply [<name>]');
  });

  check('F51 step 3: a teammate quotes the message about a missing plan file', () => {
    const world = worldForTerraform();
    run(world, 'terraform apply pending');
    const reply = WorldNpcs.buildInteractiveReply(world, 'devon', 'why did that fail?').text;
    assert.ok(reply.includes('reported: Error: No plan file "pending".'), reply);
  });

  check('F51 step 3: saves keep the plan name; a save without one or with a broken one still loads', () => {
    const reload = (world) => WorldSim.hydrateWorld(copyOf(world));
    const world = worldForTerraform();
    run(world, 'terraform plan -out=tfplan');
    assert.match(outputOf(reload(world), 'terraform apply tfplan'), /Apply complete!/);
    for (const file of [undefined, 7, null]) {
      const old = copyOf(world);
      old.deployState.tf.plan.file = file;
      assert.match(outputOf(reload(old), 'terraform apply tfplan'), /^Error: No plan file "tfplan"/);
      assert.match(outputOf(reload(old), 'terraform apply'), /Apply complete!/);
    }
  });

  check('F51 review: lines in Era 0 are not tidied', () => {
    const world = WorldSim.createDefaultWorld();
    const result = WorldShell.run(world, 's0-git', 'cat nope  # note');
    assert.equal([...result.output][0], 'cat: nope  # note: no such file in this Foundation (run ls).');
  });

  check('F51 review: an escaped quote does not open a quoted part', () => {
    assertRefused('cat \\"x   # note', 'cat: \\"x: No such file or runbook (run ls).');
  });

  check('F51 review: every command without arguments names an unsupported part', () => {
    const commands = [
      'help', 'clear', 'tree', 'test', 'status', 'git status', 'git diff', 'make up', 'make down', 'make rebuild-fresh', 'ulimit -n',
      'kubectl get pods', 'kubectl get netpol', 'kubectl get workloads', 'kubectl cost namespace', 'tcpdump', 'nvidia-smi', 'dcgmi dmon',
      'dcgm dmon', 'dmesg', 'nccl-test', 'vllm metrics', 'guidellm bench', 'kueue list', 'mlflow inspect', 'promptfoo eval',
      'litellm top-spenders', 'opencost report', 'audit-log query'
    ];
    for (const command of commands) assertRefused(`${command} --nope`, `error: the Desk does not support "--nope" in ${command}. Run ${command} on its own.`);
  });

  check('F51 review: every shell operator is named, also without a space; one inside quotes is text', () => {
    for (const operator of ['|', '>', '<', ';', '&']) {
      assertRefused(`cat${operator}x`, `error: the Desk does not support "${operator}x" in cat. Use cat <file>.`);
      assertRefused(`git add${operator}x`, `error: the Desk does not support "${operator}x" in git add. Use git add <file>, or git add . for every file.`);
      assertRefused(`kubectl apply${operator}x`, `error: the Desk does not support "${operator}x" in kubectl apply. Use kubectl apply -f <file>.`);
      assertRefused(`cat "a${operator}b"`, `cat: a${operator}b: No such file or runbook (run ls).`);
    }
    for (const command of ['terraform|x', 'terraform validate | x']) {
      assertRefused(command, 'Usage: terraform init | terraform plan [-out=<name>] | terraform apply [<name>]');
    }
  });

  check('F51 review: kubectl apply refuses -f without a file, also next to one that has a file', () => {
    for (const args of [`-f ${TIMEOUTS} -f`, `-f -f ${TIMEOUTS}`, `-f ${TIMEOUTS} --filename=`]) {
      assertRefused(`kubectl apply ${args}`, 'error: must specify a file. Use kubectl apply -f <file>.');
    }
  });

  check('F51 review: a long pattern is matched without a noticeable wait', () => {
    const start = Date.now();
    assertRefused(`cat ${'*?'.repeat(9)}zz`, `cat: ${'*?'.repeat(9)}zz: No such file or runbook (run ls).`);
    assert.ok(Date.now() - start < 300, `${Date.now() - start} ms`);
  });
}
