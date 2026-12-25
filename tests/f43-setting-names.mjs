// F43: set and echo change a file only when the setting name exists in it. Called from tests/verify.mjs.
import assert from 'node:assert/strict';

const DEPLOYMENT = 'platform/k8s/deployment.yaml';
const DOCKERFILE = 'apps/proxy/Dockerfile';

export function runF43Checks({ check, WorldSim, WorldShell, FileEditorSchema, BeginnerGuide }) {
  // F45 covers the read-only settings, which set and echo always refuse.
  const settings = Object.entries(FileEditorSchema.ERA_FILE_SCHEMAS).flatMap(([file, fields]) =>
    fields.filter((field) => field.type !== 'readonly').map(({ key }) => ({ file, key })));
  const otherCase = (key) => (key === key.toUpperCase() ? key.toLowerCase() : key.toUpperCase());

  function worldInEra(eraIdx) {
    const world = WorldSim.createDefaultWorld();
    WorldSim.jumpToEra(world, eraIdx);
    WorldSim.ensureWorkingTree(world);
    return world;
  }

  function assertRefused(world, command, message) {
    const before = { ...world.workingFiles };
    const result = WorldShell.run(world, 'desk', command);
    assert.deepEqual([...result.output], [message], command);
    assert.equal(result.ok, false, command);
    assert.equal(result.stateChanged, false, command);
    assert.deepEqual({ ...world.workingFiles }, before, `${command}: no file changes`);
  }

  check('F43 step 1: a name in the wrong case is refused and the message gives the right name', () => {
    const world = worldInEra(7);
    assert.ok(settings.length >= 60, 'the settings are found');
    for (const { file, key } of settings) {
      const typed = otherCase(key);
      const problem = `${file} has no setting ${typed}. Names are case-sensitive: use ${key}.`;
      assertRefused(world, `set ${file} ${typed} 1`, `set: ${problem}`);
      assertRefused(world, `config set ${file} ${typed}=1`, `set: ${problem}`);
      assertRefused(world, `echo "${typed}=1" >> ${file}`, `echo: ${problem}`);
    }
  });

  check('F43 step 1: a name unknown in any case is refused and the message points to cat', () => {
    const world = worldInEra(7);
    const unknown = [[DEPLOYMENT, 'replicas'], [DEPLOYMENT, 'cpu_limit_core'], [DEPLOYMENT, 'RUN_USER'], [DEPLOYMENT, 'constructor'],
      [DOCKERFILE, 'FROM'], [DOCKERFILE, 'CMD'], [DOCKERFILE, 'USER']];
    for (const [file, name] of unknown) {
      const problem = `${file} has no setting ${name}. Run cat ${file} to see its settings.`;
      assertRefused(world, `set ${file} ${name} 3`, `set: ${problem}`);
      assertRefused(world, `echo "${name}: 3" >> ${file}`, `echo: ${problem}`);
    }
    assertRefused(world, 'set deployment.yaml replicas 3', `set: ${DEPLOYMENT} has no setting replicas. Run cat ${DEPLOYMENT} to see its settings.`);
  });

  check('F43 step 1: every real name still works in set and echo', () => {
    for (const { file, key } of settings) {
      const field = FileEditorSchema.ERA_FILE_SCHEMAS[file].find((f) => f.key === key);
      const value = field.suggested || (field.options || ['new-value']).at(-1);
      for (const command of [`set ${file} ${key} ${value}`, `echo "${key}=${value}" >> ${file}`]) {
        const world = worldInEra(7);
        const lines = world.workingFiles[file].split('\n').length;
        assert.equal(WorldShell.run(world, 'desk', command).ok, true, command);
        assert.equal(WorldSim.parseKeyValues(world.workingFiles[file])[key], value, command);
        assert.equal(world.workingFiles[file].split('\n').length, lines, `${command}: no line is added`);
      }
    }
  });

  check('F43 step 1: a refused name stops the commands chained after it', () => {
    const world = worldInEra(1);
    WorldSim.editWorkingFileKey(world, DEPLOYMENT, 'startupProbe_sec', '300');
    const result = WorldShell.run(world, 'desk', `set ${DEPLOYMENT} CPU_LIMIT_CORES 4 && kubectl apply -f ${DEPLOYMENT}`);
    assert.equal(result.ok, false);
    assert.ok(WorldSim.getUnappliedFiles(world).includes(DEPLOYMENT), 'nothing was applied');
  });

  check('F43 step 1: an unused line of an older save stays, and Tab does not suggest it', () => {
    const world = worldInEra(1);
    world.workingFiles[DEPLOYMENT] += '\nCPU_LIMIT_CORES: 4';
    assert.deepEqual([...WorldShell.autocomplete(`set ${DEPLOYMENT} cpu_l`, world, 'desk')], [`set ${DEPLOYMENT} cpu_limit_cores`]);
    assert.equal(WorldShell.run(world, 'desk', `set ${DEPLOYMENT} cpu_limit_cores 8`).ok, true);
    assert.ok(world.workingFiles[DEPLOYMENT].includes('\nCPU_LIMIT_CORES: 4'), 'the line stays');
    assert.equal(WorldSim.parseKeyValues(world.workingFiles[DEPLOYMENT]).cpu_limit_cores, '8');
  });

  const foundationFiles = [
    { pad: 's0-git', file: 'Makefile', names: ['REPO_FOLDERS', 'REBUILD_CMD'] },
    { pad: 's0-k8s-worker', file: 'platform/k8s/worker-vm.yaml', names: ['cloud_vm', 'gpu_driver_enabled'] },
    { pad: 's0-gateway', file: 'platform/k8s/gateway.yaml', names: ['ingress', 'route_target'] }
  ];
  const catFile = (world, pad, file) => [...WorldShell.run(world, pad, `cat ${file}`).output].join('\n');

  function assertRefusedInEra0(pad, file, command, message) {
    const world = WorldSim.createDefaultWorld();
    const before = catFile(world, pad, file);
    const result = WorldShell.run(world, pad, command);
    assert.deepEqual([...result.output], [message], command);
    assert.equal(result.ok, false, command);
    assert.equal(result.infoOnly, false, `${command}: it counts as failed`);
    assert.equal(catFile(world, pad, file), before, `${command}: the file stays the same`);
  }

  check('F43 step 2: Era 0 refuses a name in the wrong case or an unknown one, with the same messages', () => {
    for (const { pad, file, names } of foundationFiles) {
      const short = file.split('/').pop();
      for (const name of names) {
        const typed = otherCase(name);
        const problem = `${file} has no setting ${typed}. Names are case-sensitive: use ${name}.`;
        assertRefusedInEra0(pad, file, `set ${short} ${typed} x`, `set: ${problem}`);
        assertRefusedInEra0(pad, file, `echo "${typed}=x" >> ${short}`, `echo: ${problem}`);
      }
      assertRefusedInEra0(pad, file, `set ${short} my_own_key x`, `set: ${file} has no setting my_own_key. Run cat ${file} to see its settings.`);
    }
    assertRefusedInEra0('s0-docker', DOCKERFILE, 'set Dockerfile USER 10001', `set: ${DOCKERFILE} has no setting USER. Run cat ${DOCKERFILE} to see its settings.`);
  });

  check('F43 step 2: every real Era 0 name still works, and Dockerfile instructions work in any case', () => {
    for (const { pad, file, names } of foundationFiles) {
      for (const name of names) {
        const world = WorldSim.createDefaultWorld();
        WorldShell.run(world, pad, `set ${file} ${name} new-value`);
        assert.equal(WorldSim.parseKeyValues(catFile(world, pad, file))[name], 'new-value', `${file} ${name}`);
      }
    }
    for (const name of ['FROM', 'from', 'BASE_IMAGE', 'CMD', 'cmd', 'APP_CMD']) {
      const world = WorldSim.createDefaultWorld();
      WorldShell.run(world, 's0-docker', `set Dockerfile ${name} new-value`);
      const instruction = /cmd/i.test(name) ? 'CMD' : 'FROM';
      const lines = catFile(world, 's0-docker', 'Dockerfile').split('\n').filter((line) => line.startsWith(`${instruction} `));
      assert.deepEqual(lines, [`${instruction} new-value`], name);
    }
  });

  check('F43 step 2: a refused name in Era 0 stops the commands chained after it', () => {
    const world = WorldSim.createDefaultWorld();
    WorldShell.run(world, 's0-gateway', 'set gateway.yaml INGRESS gateway-api && set gateway.yaml route_target llm-proxy');
    assert.equal(WorldSim.parseKeyValues(catFile(world, 's0-gateway', 'gateway.yaml')).route_target, 'none');
  });

  check('F43 step 2: an unused line of an older Era 0 save stays, and Tab does not suggest it', () => {
    const world = WorldSim.createDefaultWorld();
    world.s0Files = { 's0-gateway:0': 'ingress: none\nroute_target: none\nINGRESS: gateway-api' };
    assert.deepEqual([...WorldShell.autocomplete('set gateway.yaml ing', world, 's0-gateway')], ['set gateway.yaml ingress']);
    assert.equal(WorldShell.run(world, 's0-gateway', 'set gateway.yaml INGRESS gateway-api').ok, false, 'the old line does not make the name real');
    WorldShell.run(world, 's0-gateway', 'set gateway.yaml ingress gateway-api');
    assert.equal(world.s0Files['s0-gateway:0'], 'ingress: gateway-api\nroute_target: none\nINGRESS: gateway-api');
  });

  check('F43 step 3: the text of an Era 0 step names settings the way its file does', () => {
    for (const { pad, names } of foundationFiles) {
      const text = JSON.stringify(BeginnerGuide.getStage0Component(pad).steps);
      for (const name of names) assert.ok(!text.includes(`${otherCase(name)}=`), `${pad} says ${otherCase(name)}=`);
    }
  });
}
