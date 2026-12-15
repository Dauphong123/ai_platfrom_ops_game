// F25: beginner Primers before Era 0. Called from tests/verify.mjs.
import assert from 'node:assert/strict';
import path from 'node:path';

export const PRIMER_IDS = ['p1-terminal', 'p2-yaml', 'p3-git', 'p4-containers', 'p5-kubernetes', 'p6-gpu-serving'];

export function runF25Checks(ctx) {
  const { check, ROOT, require, BeginnerGuide } = ctx;
  const { PRIMERS, ERA0_PRIMER_LINKS } = require(path.join(ROOT, 'data/primers.js'));

  // Step 1: content data
  check('F25 step 1: six Primers in the agreed order with lesson pages, tasks, recap and quiz', () => {
    assert.deepEqual(PRIMERS.map((p) => p.id), PRIMER_IDS);
    PRIMERS.forEach((p, i) => {
      assert.equal(p.num, i + 1, `${p.id} num`);
      assert.ok(p.title && p.summary && p.minutes > 0, `${p.id} metadata`);
      assert.ok(Array.isArray(p.pages) && p.pages.length >= 3, `${p.id} needs >= 3 lesson pages`);
      for (const pg of p.pages) {
        assert.ok(pg.title && Array.isArray(pg.body) && pg.body.length >= 1, `${p.id} page shape`);
        for (const para of pg.body) assert.ok(typeof para === 'string' && para.length > 20, `${p.id} paragraph too short`);
      }
      assert.ok(p.tasks.length >= 3 && p.tasks.length <= 6, `${p.id} needs 3-6 terminal tasks`);
      assert.ok(p.recap && p.recap.oneLine && p.recap.points.length >= 3, `${p.id} recap`);
      assert.ok(p.quiz.length >= 2 && p.quiz.length <= 3, `${p.id} needs 2-3 quiz questions`);
      for (const q of p.quiz) {
        assert.ok(q.q && q.choices.length >= 3 && q.why, `${p.id} quiz shape`);
        assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.choices.length, `${p.id} quiz answer index`);
        assert.ok(Number.isInteger(q.page) && q.page >= 0 && q.page < p.pages.length, `${p.id} quiz page link`);
      }
    });
  });

  check('F25 step 1: every task explains its command in plain words and game-only commands are tagged simulated', () => {
    for (const p of PRIMERS) {
      const ids = new Set();
      for (const t of p.tasks) {
        assert.ok(t.id && !ids.has(t.id), `${p.id} task ids unique`);
        ids.add(t.id);
        assert.ok(t.goal && t.explain && t.explain.length > 20, `${p.id}/${t.id} needs goal + plain explanation`);
        assert.ok(typeof t.command === 'string' && t.command.length > 1, `${p.id}/${t.id} command`);
        assert.equal(typeof t.real, 'boolean', `${p.id}/${t.id} must say real or simulated`);
        if (/^set\s/.test(t.command)) assert.equal(t.real, false, `${p.id}/${t.id}: set is a game-only command`);
        assert.ok(Array.isArray(t.output) && t.output.length >= 1, `${p.id}/${t.id} output`);
      }
    }
  });

  check('F25 step 1: the YAML Primer explains the GPU driver file and every Era 0 Foundation links to a Primer', () => {
    const yaml = PRIMERS[1];
    const yamlText = JSON.stringify(yaml.pages);
    assert.ok(yamlText.includes('nvidia-device-plugin.yaml'), 'YAML Primer must explain nvidia-device-plugin.yaml');
    assert.ok(yamlText.includes('deployment.yaml'), 'YAML Primer must walk through deployment.yaml');
    const foundationIds = BeginnerGuide.STAGE0_COMPONENTS.map((c) => c.id);
    assert.deepEqual(Object.keys(ERA0_PRIMER_LINKS).sort(), foundationIds.slice().sort());
    for (const pid of Object.values(ERA0_PRIMER_LINKS)) assert.ok(PRIMER_IDS.includes(pid), `bad link ${pid}`);
  });
}
