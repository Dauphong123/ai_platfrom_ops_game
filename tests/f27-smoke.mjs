// F27: the real-browser smoke test runs on GitHub. Called from tests/verify.mjs.
// The browser tests themselves live in tests/smoke and need their own install.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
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
    const shards = workflow.match(/^        shard: \[(.*)\]$/m)[1].split(', ').map(Number);
    const total = Number(workflow.match(/^      - run: npm test -- --shard=\$\{\{ matrix\.shard \}\}\/(\d+)\n        working-directory: tests\/smoke$/m)[1]);
    assert.deepEqual(shards, Array.from({ length: total }, (_, i) => i + 1), 'The parts together run every browser test');
    assert.match(workflow, /^      fail-fast: false$/m, 'A failed part does not stop the others');
    assert.doesNotMatch(workflow, /continue-on-error|\|\| true/, 'A failure can never be hidden');

    const conditions = [...workflow.matchAll(/^\s+(?:- )?if: (.*)$/gm)].map((m) => m[1]);
    assert.deepEqual(conditions, ['failure()', 'always()'], 'Only the failure upload is conditional; the smoke job always reports');
    assert.match(workflow, /^  smoke:\n    needs: browser\n    if: always\(\)\n/m, 'The smoke job waits for every part');
    assert.match(workflow, /^      - run: test "\$RESULT" = success\n        env:\n          RESULT: \$\{\{ needs\.browser\.result \}\}$/m, 'It passes only if every part passed');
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

  // Runs the real config without Playwright, which is not installed here.
  const resultsFolder = (CI) => {
    const imported = "import { defineConfig } from '@playwright/test';";
    const config = read('tests/smoke/playwright.config.mjs');
    assert.ok(config.includes(imported), 'The config imports only defineConfig from Playwright');
    const code = config.replace(imported, 'const defineConfig = (options) => options;').replace('export default', 'const options =');
    const { status, stdout, stderr } = spawnSync(process.execPath, ['--input-type=module'], {
      input: `${code}\nconsole.log(options.outputDir ?? 'test-results');`,
      encoding: 'utf8',
      env: { ...process.env, CI }
    });
    assert.equal(status, 0, stderr);
    return path.resolve(ROOT, 'tests/smoke', stdout.trim());
  };

  check('F44 step 2: on a computer the browser test results go to its temp folder, not to the project', () => {
    const folder = resultsFolder('');
    assert.equal(path.dirname(folder), path.resolve(os.tmpdir()), 'A folder of its own, because Playwright empties it before each run');
  });

  check('F44 step 2: on GitHub they go to the folder that the workflow uploads', () => {
    const uploaded = read('.github/workflows/smoke.yml').match(/^          path: (.*)$/m)[1];
    assert.equal(resultsFolder('true'), path.resolve(ROOT, uploaded));
  });
}
