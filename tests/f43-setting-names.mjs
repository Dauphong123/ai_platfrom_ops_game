// F43: set and echo change a file only when the setting name exists in it. Called from tests/verify.mjs.
import assert from 'node:assert/strict';

const DEPLOYMENT = 'platform/k8s/deployment.yaml';
const DOCKERFILE = 'apps/proxy/Dockerfile';

export function runF43Checks({ check, WorldSim, WorldShell, FileEditorSchema }) {
  const settings = Object.entries(FileEditorSchema.ERA_FILE_SCHEMAS).flatMap(([file, fields]) =>
    fields.map(({ key }) => ({ file, key })));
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
}
