// F45: set and echo cannot change a setting the Desk shows as read-only. Called from tests/verify.mjs.
import assert from 'node:assert/strict';

const TIMEOUTS = 'platform/gateway/timeouts.yaml';
const MAIN_TF = 'platform/terraform/main.tf';
const PROOF = 'fresh_account_rebuilt';
const CLUSTER = 'cluster_name';
const READ_ONLY = [
  { file: TIMEOUTS, key: PROOF, current: 'false', other: 'true', problem: `${PROOF} in ${TIMEOUTS} is read-only. Run make rebuild-fresh in the Desk shell once every other check is green.` },
  { file: MAIN_TF, key: CLUSTER, current: 'kestrel-ai', other: 'other', problem: `${CLUSTER} in ${MAIN_TF} is read-only. It identifies the managed cluster.` }
];

export function runF45Checks({ check, WorldSim, WorldShell, FileEditorSchema, WORLD_DATA }) {
  function worldInLastEra() {
    const world = WorldSim.createDefaultWorld();
    WorldSim.jumpToEra(world, 7);
    WorldSim.ensureWorkingTree(world);
    return world;
  }
  const run = (world, command) => WorldShell.run(world, 'desk', command);
  const outputOf = (world, command) => [...run(world, command).output].join('\n');
  const settingIn = (world, file, key) => WorldSim.parseKeyValues(world.workingFiles[file])[key];

  check('F45 step 1: set and echo refuse a read-only setting with any value, in any case', () => {
    const shownReadOnly = Object.entries(FileEditorSchema.ERA_FILE_SCHEMAS).flatMap(([file, fields]) =>
      fields.filter((field) => field.type === 'readonly').map(({ key }) => `${file} ${key}`));
    assert.deepEqual(shownReadOnly.sort(), READ_ONLY.map(({ file, key }) => `${file} ${key}`).sort(), 'the tests cover every read-only setting');
    const world = worldInLastEra();
    for (const { file, key, current, other, problem } of READ_ONLY) {
      for (const name of [key, key.toUpperCase()]) {
        for (const value of [current, other]) {
          const commands = [
            [`set ${file} ${name} ${value}`, 'set'],
            [`config set ${file} ${name}=${value}`, 'set'],
            [`echo "${name}: ${value}" >> ${file}`, 'echo']
          ];
          for (const [command, tool] of commands) {
            const before = { ...world.workingFiles };
            const result = run(world, command);
            assert.deepEqual([...result.output], [`${tool}: ${problem}`], command);
            assert.equal(result.ok, false, command);
            assert.equal(result.stateChanged, false, command);
            assert.deepEqual({ ...world.workingFiles }, before, `${command}: no file changes`);
          }
        }
      }
    }
  });

  check('F45 step 1: a refused read-only setting stops the commands chained after it', () => {
    const world = worldInLastEra();
    WorldSim.editWorkingFileKey(world, TIMEOUTS, 'gateway_idle_timeout_sec', '4');
    const result = run(world, `set ${TIMEOUTS} ${PROOF} true && kubectl apply -f ${TIMEOUTS}`);
    assert.equal(result.ok, false);
    assert.ok(WorldSim.getUnappliedFiles(world).includes(TIMEOUTS), 'nothing was applied');
  });

  check('F45 step 1: make rebuild-fresh still marks the proof and git checkout still restores the file', () => {
    const world = worldInLastEra();
    WorldSim.patchFileKey(world, 'Makefile', 'REBUILD_CMD', 'make-down-up');
    world.metrics = { ...world.metrics, issues: [] }; // every other check is green
    assert.match(outputOf(world, 'make rebuild-fresh'), /Marked fresh_account_rebuilt: true/);
    assert.equal(settingIn(world, TIMEOUTS, PROOF), 'true');
    run(world, `git checkout -- ${TIMEOUTS}`);
    assert.equal(settingIn(world, TIMEOUTS, PROOF), 'false');
  });

  check('F45 step 1: a cluster renamed in an older save keeps its name until the file is restored', () => {
    const older = worldInLastEra();
    older.workingFiles[MAIN_TF] = WorldSim.setKeyInFile(older.workingFiles[MAIN_TF], CLUSTER, 'other');
    const world = WorldSim.hydrateWorld(JSON.parse(JSON.stringify(older)));
    assert.equal(settingIn(world, MAIN_TF, CLUSTER), 'other');
    run(world, 'terraform init');
    assert.match(outputOf(world, 'terraform plan'), /must be replaced/);
    assert.equal(run(world, `set ${MAIN_TF} ${CLUSTER} kestrel-ai`).ok, false);
    run(world, `git checkout -- ${MAIN_TF}`);
    assert.equal(settingIn(world, MAIN_TF, CLUSTER), 'kestrel-ai');
  });

  check('F45 step 2: Tab suggests the settings of a file without the read-only ones', () => {
    const world = worldInLastEra();
    for (const { file, key } of READ_ONLY) {
      const editable = FileEditorSchema.ERA_FILE_SCHEMAS[file].map((field) => field.key).filter((name) => name !== key);
      const suggested = [...WorldShell.autocomplete(`set ${file} `, world, 'desk')];
      assert.deepEqual(suggested.sort(), editable.map((name) => `set ${file} ${name}`).sort());
      assert.deepEqual([...WorldShell.autocomplete(`set ${file} ${key.slice(0, 5)}`, world, 'desk')], []);
      assert.ok(outputOf(world, `cat ${file}`).includes(`${key}: `), 'cat still shows it');
    }
  });

  check('F45 step 2: the comment in main.tf says cluster_name is read-only', () => {
    const comments = WORLD_DATA.WORLD_REPO_DEFAULTS[MAIN_TF].split('\n').filter((line) => line.startsWith('#'));
    const naming = comments.filter((line) => line.includes(CLUSTER));
    assert.equal(naming.length, 1);
    assert.match(naming[0], /cluster_name is read-only/);
  });
}
