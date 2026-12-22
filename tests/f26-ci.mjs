// F26: the verification suite runs on GitHub. Called from tests/verify.mjs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const CHECKER_URL = new URL('./check.mjs', import.meta.url).href;

function runInNode(source) {
  return spawnSync(process.execPath, ['--input-type=module', '--eval', source], { encoding: 'utf8' });
}

export function runF26Checks({ check }) {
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
}
