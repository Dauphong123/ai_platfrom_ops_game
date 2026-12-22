// F27: the real-browser smoke test runs on GitHub. Called from tests/verify.mjs.
// The browser tests themselves live in tests/smoke and need their own install.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

export function runF27Checks({ check, ROOT }) {
  const read = (file) => {
    const fullPath = path.join(ROOT, file);
    assert.ok(fs.existsSync(fullPath), `Missing ${file}`);
    return fs.readFileSync(fullPath, 'utf8').replace(/\r\n/g, '\n');
  };

  check('F27 step 3: GitHub runs the browser smoke test on every pull request and on pushes to main', () => {
    const workflow = read('.github/workflows/smoke.yml');
    assert.match(workflow, /^on:\n  pull_request:\n  push:\n    branches: \[main\]\n\n/m, 'Every PR, plus pushes to main, and nothing else');
    assert.match(workflow, /^permissions:\n  contents: read\n\n/m, 'The token can only read the code');
    assert.doesNotMatch(workflow, /secrets\.|: write\b/, 'No secrets and no write access');
    assert.match(workflow, /^  smoke:\n/m, 'The job is named smoke, which the rule on main requires');
    assert.match(workflow, /^    timeout-minutes: 5$/m, 'A stuck run stops after 5 minutes');
    assert.match(workflow, /^          node-version: 24$/m, 'Runs on Node 24');
    assert.match(workflow, /^      - run: npm ci\n        working-directory: tests\/smoke$/m, 'Installs exactly what the lockfile says');
    assert.match(workflow, /^      - run: npm test\n        working-directory: tests\/smoke$/m, 'Runs the browser tests');
    assert.doesNotMatch(workflow, /continue-on-error|\|\| true/, 'A failure can never be hidden');

    const conditions = [...workflow.matchAll(/^\s+(?:- )?if: (.*)$/gm)].map((m) => m[1]);
    assert.deepEqual(conditions, ['failure()'], 'Only the failure upload is conditional');
    assert.match(workflow, /if: failure\(\)\n        uses: actions\/upload-artifact@/, 'Screenshots and traces are kept when a test fails');
    assert.match(workflow, /^          path: tests\/smoke\/test-results\/$/m, 'The upload is the Playwright output folder');
    assert.match(workflow, /^          retention-days: 7$/m, 'They are deleted after a week');

    const actions = [...workflow.matchAll(/uses: (\S+)/g)].map((m) => m[1]);
    assert.equal(actions.length, 3, 'Only checkout, setup-node and upload-artifact');
    for (const action of actions) {
      assert.match(action, /^actions\/(checkout|setup-node|upload-artifact)@[0-9a-f]{40}$/, `${action} is an official action pinned to a commit`);
    }
  });

  check('F27 step 3: the browser tests never retry, and the game stays free of npm files', () => {
    const { devDependencies, dependencies } = JSON.parse(read('tests/smoke/package.json'));
    assert.equal(dependencies, undefined, 'Nothing the game needs at runtime');
    assert.deepEqual(Object.keys(devDependencies), ['@playwright/test'], 'Playwright is the only dependency');
    assert.match(devDependencies['@playwright/test'], /^\d+\.\d+\.\d+$/, 'Pinned to an exact version');
    assert.match(read('tests/smoke/playwright.config.mjs'), /^  retries: 0,$/m, 'An unreliable test must show up');
    assert.equal(fs.existsSync(path.join(ROOT, 'package.json')), false, 'The project root has no package.json');
  });
}
