// F25: beginner Primers before Era 0. Called from tests/verify.mjs.
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';

export const PRIMER_IDS = ['p1-terminal', 'p2-yaml', 'p3-git', 'p4-containers', 'p5-kubernetes', 'p6-gpu-serving'];

export function runF25Checks(ctx) {
  const { check, ROOT, require, BeginnerGuide, makeEl, bootAppVm, scriptMatches } = ctx;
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

  // Step 2: beginner dictionary (one shared source) + clickable term underlining
  check('F25 step 2: the beginner dictionary defines every basic word the Primers teach, in plain words', () => {
    const { BEGINNER_TERMS } = require(path.join(ROOT, 'data/beginner-terms.js'));
    const ids = new Set();
    const words = new Set();
    for (const t of BEGINNER_TERMS) {
      assert.ok(/^[a-z0-9-]+$/.test(t.id) && !ids.has(t.id), `term id ${t.id} unique kebab-case`);
      ids.add(t.id);
      for (const w of [t.word].concat(t.aliases || [])) {
        const k = w.toLowerCase();
        assert.ok(!words.has(k), `"${w}" defined twice`);
        words.add(k);
      }
      assert.ok(typeof t.plain === 'string' && t.plain.length > 30, `${t.id} needs a plain-words definition`);
      assert.ok(!t.plain.includes('`'), `${t.id} definition must be plain text`);
    }
    const must = ['terminal', 'command', 'folder', 'path', 'yaml', 'git', 'repository', 'commit', 'push', 'container',
      'image', 'docker', 'registry', 'kubernetes', 'cluster', 'node', 'pod', 'gpu', 'driver', 'device-plugin', 'model', 'vllm', 'gateway', 'api'];
    for (const id of must) assert.ok(ids.has(id), `dictionary must define ${id}`);
  });

  check('F25 step 2: linkify underlines the first mention of each known word and leaves markup and code alone', () => {
    const { linkify, definitionHtml } = require(path.join(ROOT, 'js/beginner-terms.js'));
    const html = linkify('Push the image to the registry. Then push again. Docker runs a GitHub-free container.');
    assert.equal((html.match(/data-term-id="push"/g) || []).length, 1, 'only the first "push" is linked');
    assert.ok(html.includes('<button type="button" class="term-link" data-term-id="push" aria-expanded="false">Push</button>'), 'original casing kept');
    for (const id of ['image', 'registry', 'docker', 'container']) assert.ok(html.includes(`data-term-id="${id}"`), `${id} linked`);
    assert.ok(!/data-term-id="git"/.test(html), 'no match inside a longer word (GitHub)');

    assert.ok(linkify('the device plugin runs').includes('data-term-id="device-plugin" aria-expanded="false">device plugin</button>'), 'longest phrase wins');
    assert.equal(linkify('<code class="mono">git push</code>'), '<code class="mono">git push</code>', 'code is never linked');
    assert.equal(linkify('<span title="pod">x</span>'), '<span title="pod">x</span>', 'attributes are never linked');
    assert.equal(linkify(''), '');
    assert.equal(linkify(null), '');

    const seen = {};
    linkify('a pod', seen);
    assert.ok(!linkify('another pod', seen).includes('term-link'), 'a shared seen map links a word once per panel');

    const def = definitionHtml('gpu');
    assert.ok(def.includes('role="note"') && def.includes('GPU'), 'definition card names the word');
    assert.equal(definitionHtml('no-such-term'), '', 'unknown term gives nothing');
  });

  check('F25 step 2: the Era 0 Mission Panel underlines dictionary words and the app opens their definitions', () => {
    const { ctx, els } = bootAppVm(ROOT, scriptMatches);
    const A = ctx.AIPE;
    A.State.resetAll();
    A.WorldView.handleAction('world-start-beginner');
    const w = A.State.get().world;
    A.WorldSim.grantMission(w, A.BeginnerGuide.STAGE0_MISSIONS['s0-git']);
    els['world-mission-rail'] = makeEl('world-mission-rail');
    A.WorldView.renderMissionRail();
    const html = els['world-mission-rail'].innerHTML;
    assert.ok(/class="term-link" data-term-id="[a-z0-9-]+"/.test(html), 'Era 0 Mission Panel has clickable dictionary words');
    const appSrc = readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    assert.ok(appSrc.includes("closest('[data-term-id]')") && appSrc.includes('BeginnerTerms.toggleDefinition'), 'app click handler opens definitions');
    A.State.resetAll();
  });
}

