// F40: a number setting accepts only values inside its own limits. Called from tests/verify.mjs.
import assert from 'node:assert/strict';

const DEPLOYMENT = 'platform/k8s/deployment.yaml';
const LLMOPS = 'platform/llmops/gateway.yaml';

export function runF40Checks({ check, WorldSim, WorldShell, WorldTopology, FileEditorSchema, WORLD_DATA }) {
  const numberFields = Object.entries(FileEditorSchema.ERA_FILE_SCHEMAS).flatMap(([file, fields]) =>
    fields.filter((field) => field.type === 'number').map((field) => ({ file, ...field })));

  function worldInEra(eraIdx) {
    const world = WorldSim.createDefaultWorld();
    WorldSim.jumpToEra(world, eraIdx);
    WorldSim.ensureWorkingTree(world);
    return world;
  }
  const inFile = (world, file, key) => WorldSim.parseKeyValues(world.workingFiles[file])[key];
  const isAccepted = (file, key, value) => {
    const world = worldInEra(7);
    const { ok } = WorldSim.editWorkingFileKey(world, file, key, value);
    assert.equal(inFile(world, file, key) === value, ok, `${key} ${value}: the file changes only if the value is accepted`);
    return ok;
  };

  check('F40 step 1: both limits of every number setting are accepted, and nothing outside them', () => {
    assert.ok(numberFields.length >= 20, 'the number settings are found');
    for (const { file, key, min, max } of numberFields) {
      for (const value of [min, max]) assert.equal(isAccepted(file, key, String(value)), true, `${key} accepts ${value}`);
      for (const value of [min - 1, max + 1]) assert.equal(isAccepted(file, key, String(value)), false, `${key} refuses ${value}`);
    }
  });

  check('F40 step 1: only plain numbers are accepted, and decimals only where they make sense', () => {
    for (const value of ['2.5', '4.0', 'abc', '4abc', '1e1', '0x4', '-0', '', ' ', 'Infinity', 'NaN']) {
      assert.equal(isAccepted(DEPLOYMENT, 'cpu_limit_cores', value), false, `"${value}" is refused`);
    }
    assert.equal(isAccepted(LLMOPS, 'judge_min_kappa', '0.7'), true);
    assert.equal(isAccepted('platform/rag/retrieval.yaml', 'recall_at_k_min', '0.85'), true);
    assert.equal(isAccepted(LLMOPS, 'judge_min_kappa', '1.01'), false);
    assert.equal(isAccepted(DEPLOYMENT, 'startupProbe_sec', '301'), true, 'the step of a box is not a rule');
  });

  check('F40 step 1: every number the game itself uses or suggests is accepted', () => {
    const own = [];
    const collect = (file, kv) => numberFields.forEach((field) => {
      if (field.file === file && kv[field.key] !== undefined) own.push([file, field.key, String(kv[field.key])]);
    });
    for (const [file, text] of Object.entries(WORLD_DATA.WORLD_REPO_DEFAULTS)) collect(file, WorldSim.parseKeyValues(text));
    for (const era of WORLD_DATA.WORLD_ERAS) {
      for (const [file, kv] of Object.entries(era.canonicalStack?.files || {})) collect(file, kv);
    }
    for (const field of numberFields) {
      own.push([field.file, field.key, field.suggested]);
      const target = WORLD_DATA.WORLD_THRESHOLDS[field.key]?.target;
      if (target !== undefined) own.push([field.file, field.key, String(target)]);
    }
    assert.ok(own.length > numberFields.length * 2, 'starting and solved values are found');
    for (const [file, key, value] of own) assert.equal(isAccepted(file, key, value), true, `${file} ${key} ${value}`);
  });

  check('F40 step 1: set and echo refuse a bad number, keep the file and say why', () => {
    for (const command of [`set ${DEPLOYMENT} cpu_limit_cores 99`, `config set ${DEPLOYMENT} cpu_limit_cores=99`, `echo "cpu_limit_cores: 99" >> ${DEPLOYMENT}`]) {
      const world = worldInEra(1);
      const before = world.workingFiles[DEPLOYMENT];
      const result = WorldShell.exec(world, command);
      const name = command.split(' ')[0] === 'echo' ? 'echo' : 'set';
      assert.deepEqual([...result.output], [`${name}: CPU Limit (cores) must be a whole number from 1 to 16. Kept 1.`], command);
      assert.equal(result.stateChanged, false);
      assert.equal(world.workingFiles[DEPLOYMENT], before);
    }
  });

  check('F40 step 1: a refused number stops the commands chained after it', () => {
    const world = worldInEra(1);
    WorldSim.editWorkingFileKey(world, DEPLOYMENT, 'startupProbe_sec', '300');
    const result = WorldShell.exec(world, `set ${DEPLOYMENT} cpu_limit_cores 99 && kubectl apply -f ${DEPLOYMENT}`);
    assert.equal(result.ok, false);
    assert.ok(WorldSim.getUnappliedFiles(world).includes(DEPLOYMENT), 'nothing was applied');
  });

  check('F40 step 1: a refused number leaves staged and committed work alone', () => {
    const world = worldInEra(1);
    WorldSim.editWorkingFileKey(world, DEPLOYMENT, 'cpu_limit_cores', '4');
    WorldSim.stageWorkingFiles(world, '.');
    const staged = [...world.deployState.gitStaged];
    assert.ok(staged.includes(DEPLOYMENT));
    WorldSim.editWorkingFileKey(world, DEPLOYMENT, 'cpu_limit_cores', '99');
    assert.deepEqual([...world.deployState.gitStaged], staged);
  });

  check('F40 step 2: the Rack shows the same limits as the Desk', () => {
    const world = worldInEra(7);
    const html = ['gateway', 'proxy', 'kvrouter', 'vllm', 'kueue', 'guardrail', 'governance']
      .map((node) => WorldTopology.renderInspectorHtml(world, node)).join('');
    const boxes = [...html.matchAll(/<input type="number"[^>]*>/g)].map(([box]) => (name) => new RegExp(` ${name}="([^"]*)"`).exec(box)[1]);
    assert.equal(boxes.length, 12, 'every number box of the Rack is found');
    for (const attr of boxes) {
      const { min, max } = numberFields.find((field) => field.file === attr('data-file') && field.key === attr('data-key'));
      assert.deepEqual([attr('min'), attr('max')], [String(min), String(max)], attr('data-key'));
    }
  });

  check('F40 step 1: other settings, comments and the message for decimals work', () => {
    const world = worldInEra(7);
    assert.equal(WorldSim.editWorkingFileKey(world, DEPLOYMENT, 'gitops_sync', 'argocd').ok, true);
    assert.equal(WorldSim.editWorkingFileKey(world, DEPLOYMENT, 'my_own_key', '-3').ok, false, 'a name the file does not have is refused (F43)');
    WorldShell.exec(world, `set ${DEPLOYMENT} cpu_limit_cores 4 # enough`);
    assert.equal(inFile(world, DEPLOYMENT, 'cpu_limit_cores'), '4', 'a comment after the number is fine');
    assert.equal(WorldShell.exec(world, `set ${DEPLOYMENT} cpu_limit_cores "8" # quoted`).ok, true);
    assert.equal(inFile(world, DEPLOYMENT, 'cpu_limit_cores'), '8', 'so are quotes before a comment');
    WorldSim.editWorkingFileKey(world, LLMOPS, 'judge_min_kappa', '0.7');
    assert.equal(WorldSim.editWorkingFileKey(world, LLMOPS, 'judge_min_kappa', '7').reason, 'Judge Min Kappa must be a number from 0 to 1. Kept 0.7.');
  });
}
