// F26: the verification suite runs on GitHub. Called from tests/verify.mjs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const CHECKER_URL = new URL('./check.mjs', import.meta.url).href;

function runInNode(source) {
  return spawnSync(process.execPath, ['--input-type=module', '--eval', source], { encoding: 'utf8' });
}

export function runF26Checks({ check, ROOT }) {
  check('F26 step 1: a failing check is named, stops the run and exits with an error', () => {
    const result = runInNode(`
      import { createChecker } from ${JSON.stringify(CHECKER_URL)};
      const { check } = createChecker();
      check('first one is fine', () => {});
      check('the broken one', () => { throw new Error('boom detail'); });
      console.log('kept going');
    `);
    assert.notEqual(result.status, 0, 'A failing check must exit with an error');
    assert.match(result.stderr, /^FAIL: the broken one$/m, 'The failed check is named');
    assert.match(result.stderr, /boom detail/, 'The original error is still shown');
    assert.doesNotMatch(result.stderr, /first one is fine/, 'Passing checks are not reported as failures');
    assert.doesNotMatch(result.stdout, /kept going/, 'The run stops at the first failure');
  });

  check('F26 step 2: GitHub runs the suite on every pull request and on pushes to main', () => {
    const file = path.join(ROOT, '.github/workflows/verify.yml');
    assert.ok(fs.existsSync(file), 'Missing .github/workflows/verify.yml');
    const workflow = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

    assert.match(workflow, /^on:\n  pull_request:\n  push:\n    branches: \[main\]\n\n/m, 'Every PR, plus pushes to main, and nothing else');
    assert.match(workflow, /^permissions:\n  contents: read\n\n/m, 'The token can only read the code');
    assert.doesNotMatch(workflow, /secrets\.|: write\b/, 'No secrets and no write access');
    assert.match(workflow, /^  verify:\n/m, 'The job is named verify, which the rule on main requires');
    assert.match(workflow, /^    timeout-minutes: 5$/m, 'A stuck run stops after 5 minutes');
    assert.match(workflow, /^          node-version: 24$/m, 'Runs on Node 24');
    assert.match(workflow, /^      - run: node tests\/verify\.mjs$/m, 'Runs the verification suite');
    assert.doesNotMatch(workflow, /continue-on-error|\|\| true|^\s+(- )?if:/m, 'A failure can never be hidden or skipped');

    const actions = [...workflow.matchAll(/uses: (\S+)/g)].map((m) => m[1]);
    assert.equal(actions.length, 2, 'Only checkout and setup-node');
    for (const action of actions) {
      assert.match(action, /^actions\/(checkout|setup-node)@[0-9a-f]{40}$/, `${action} is an official action pinned to a commit`);
    }
  });
}
