// F25: beginner Primers before Era 0. Called from tests/verify.mjs.
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';

export const PRIMER_IDS = ['p1-terminal', 'p2-yaml', 'p3-git', 'p4-containers', 'p5-kubernetes', 'p6-gpu-serving'];

export function runF25Checks(ctx) {
  const { check, ROOT, require, BeginnerGuide, State, makeEl, bootAppVm, scriptMatches } = ctx;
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

  // Step 3: the pretend terminal. submit() judges one typed line against the current task.
  const loadEngine = () => require(path.join(ROOT, 'js/primer-engine.js'));

  check('F25 step 3: every Primer can be finished by typing its commands, and every listed spelling counts', () => {
    const E = loadEngine();
    for (const p of PRIMERS) {
      let s = E.createSession(p.id);
      for (const t of p.tasks) {
        assert.equal(E.currentTask(s).id, t.id, `${p.id} task order`);
        for (const line of [t.command].concat(t.accept || [])) {
          const r = E.submit(s, line);
          assert.equal(r.kind, 'correct', `${p.id}/${t.id} accepts "${line}"`);
          assert.deepEqual(r.output, t.output);
          assert.equal(r.message, t.explain, 'a right answer is explained in plain words');
          assert.equal(r.simulated, !t.real, 'game-only commands are tagged');
        }
        s = E.submit(s, t.command).session;
      }
      assert.equal(E.currentTask(s), null);
      assert.equal(E.isFinished(s), true, `${p.id} finished`);
      assert.equal(E.submit(s, 'ls').kind, 'finished');
    }
    assert.equal(E.createSession('nope'), null, 'unknown Primer gives no session');
  });

  check('F25 step 3: small typing differences a beginner makes still count', () => {
    const E = loadEngine();
    const p1 = E.createSession('p1-terminal');
    for (const line of ['  pwd  ', '$ pwd', 'pwd\n']) assert.equal(E.submit(p1, line).kind, 'correct', line);
    const commit = E.createSession('p3-git', { taskIdx: 3 });
    assert.equal(E.submit(commit, 'git  commit   -m  \u201cfirst commit\u201d').kind, 'correct', 'curly quotes and extra spaces');
  });

  check('F25 step 3: a wrong command is explained in plain words, stays on the task and costs nothing', () => {
    const E = loadEngine();
    const at = (id, taskIdx) => E.createSession(id, { taskIdx });
    const cases = [
      [at('p1-terminal', 3), 'cat readme.txt', /capital/i],
      [at('p1-terminal', 2), 'cdkestrel', /space/i],
      [at('p1-terminal', 2), 'cd', /needs more/i],
      [at('p1-terminal', 1), 'sl', /did you mean "ls"/i],
      [at('p1-terminal', 1), 'pwd', /already/i],
      [at('p1-terminal', 0), 'ls', /later/i],
      [at('p1-terminal', 3), 'cat notes.txt', /"cat" is right/i],
      [at('p3-git', 3), 'git commit -m "my message"', /message/i],
      [at('p1-terminal', 0), 'vim', /real command/i],
      [at('p1-terminal', 0), 'flibbertigibbet', /does not know/i]
    ];
    for (const [s, line, re] of cases) {
      const before = JSON.stringify(s);
      const r = E.submit(s, line);
      assert.equal(r.kind, 'wrong', line);
      assert.match(r.message, re, line);
      assert.equal(r.session.taskIdx, s.taskIdx, 'still on the same task');
      assert.equal(r.session.misses, s.misses + 1);
      assert.equal(JSON.stringify(s), before, 'submit does not mutate its input');
    }
    const inherited = E.submit(at('p1-terminal', 0), 'constructor');
    assert.equal(inherited.kind, 'wrong', 'object property names are just unknown commands');
    assert.match(inherited.message, /does not know/i);
  });

  check('F25 step 3: the Hint glows after 2 misses, types the command, and resets on the next task', () => {
    const E = loadEngine();
    let s = E.createSession('p1-terminal');
    assert.equal(E.hintGlows(s), false);
    s = E.submit(s, 'nope').session;
    assert.equal(E.hintGlows(s), false, 'one miss is not enough');
    for (const free of ['', '   ', 'help', 'clear']) s = E.submit(s, free).session;
    assert.equal(E.hintGlows(s), false, 'empty lines, help and clear are never misses');
    s = E.submit(s, 'nope').session;
    assert.equal(E.hintGlows(s), true);
    assert.equal(E.hint(s), 'pwd', 'the Hint is the exact command');
    s = E.submit(s, E.hint(s)).session;
    assert.equal(s.taskIdx, 1);
    assert.equal(E.hintGlows(s), false, 'misses reset');
    assert.match(E.submit(s, 'help').message, /List what is inside/, 'help repeats the goal');
  });

  check('F25 step 3: a saved task number that is out of range or damaged is clamped', () => {
    const E = loadEngine();
    const n = PRIMERS[0].tasks.length;
    for (const [raw, want] of [[99, n], [-3, 0], ['2', 0], [NaN, 0], [1.7, 1], [null, 0]]) {
      assert.equal(E.createSession('p1-terminal', { taskIdx: raw }).taskIdx, want, String(raw));
    }
  });

  // Step 4: progress in the save file
  check('F25 step 4: Primer progress is saved and resumes at the exact page, task and quick-check answers', () => {
    State.resetAll();
    const fresh = { phase: 'lesson', page: 0, taskIdx: 0, quiz: [], done: false };
    assert.deepEqual(State.getPrimerProgress('p2-yaml'), fresh);
    State.savePrimerProgress('p2-yaml', { page: 2 });
    State.savePrimerProgress('p2-yaml', { phase: 'practice', taskIdx: 3 });
    State.savePrimerProgress('p2-yaml', { quiz: [1, null] });
    State.importSave(State.exportSave());
    assert.deepEqual(State.getPrimerProgress('p2-yaml'), { phase: 'practice', page: 2, taskIdx: 3, quiz: [1, null], done: false });
    assert.deepEqual(State.getPrimerProgress('p3-git'), fresh, 'other Primers are untouched');
    State.getPrimerProgress('p2-yaml').quiz.push(9);
    assert.equal(State.getPrimerProgress('p2-yaml').quiz.length, 2, 'callers get a copy');
    assert.equal(State.savePrimerProgress('nope', { page: 1 }), null);
    assert.equal(State.getPrimerProgress('nope'), null);
    State.resetAll();
  });

  check('F25 step 4: finishing a Primer gives XP and its Codex entry once, and never touches Rank or the Floor', () => {
    State.resetAll();
    const before = JSON.stringify(State.get().world);
    const title = State.getCareerTitle();
    const first = State.completePrimer('p1-terminal');
    assert.ok(first.xpGain > 0 && first.levelRes);
    assert.equal(State.get().xp, first.xpGain);
    assert.ok(State.get().profile.unlockedCodex.includes('primer-p1-terminal'));
    assert.equal(State.getPrimerProgress('p1-terminal').done, true);

    State.savePrimerProgress('p1-terminal', { phase: 'lesson', page: 0, taskIdx: 0, quiz: [] });
    assert.equal(State.getPrimerProgress('p1-terminal').done, true, 'a replay keeps the checkmark');
    assert.equal(State.completePrimer('p1-terminal').xpGain, 0, 'no XP for a replay');
    assert.equal(State.get().xp, first.xpGain);
    assert.equal(State.get().profile.unlockedCodex.filter((id) => id === 'primer-p1-terminal').length, 1);

    assert.equal(JSON.stringify(State.get().world), before, 'the world is untouched');
    assert.equal(State.getCareerTitle(), title, 'Rank is untouched');
    assert.equal(State.completePrimer('nope'), null);
    State.resetAll();
  });

  check('F25 step 4: old and damaged saves load with safe Primer progress', () => {
    const load = (primers) => {
      const raw = JSON.parse(State.exportSave());
      if (primers === undefined) delete raw.primers; else raw.primers = primers;
      State.importSave(JSON.stringify(raw));
      return State.getPrimerProgress('p1-terminal');
    };
    const fresh = { phase: 'lesson', page: 0, taskIdx: 0, quiz: [], done: false };
    State.resetAll();
    for (const bad of [undefined, null, 'x', [], { 'p1-terminal': 7 }, { 'p1-terminal': { phase: 'x', page: 'a', taskIdx: -4, quiz: 'no', done: 'yes' } }]) {
      assert.deepEqual(load(bad), fresh, JSON.stringify(bad));
    }
    const wild = load({ 'p1-terminal': { phase: 'quiz', page: 999, taskIdx: 999, quiz: [0, 99, 'a', 1, 1, 1], done: true }, ghost: { done: true } });
    assert.equal(wild.page, PRIMERS[0].pages.length - 1);
    assert.equal(wild.taskIdx, PRIMERS[0].tasks.length);
    assert.deepEqual(wild.quiz, [0, null, null]);
    assert.equal(State.get().primers.ghost, undefined, 'unknown Primers are dropped');
    State.resetAll();
  });

  // Step 5: pictures that change as the tasks are done
  check('F25 step 5: every Primer has a described picture that changes after each task', () => {
    const { picture } = require(path.join(ROOT, 'js/primer-pictures.js'));
    for (const p of PRIMERS) {
      const seen = new Set();
      const captions = new Set();
      for (let done = 0; done <= p.tasks.length; done++) {
        const pic = picture(p.id, done);
        assert.ok(pic.caption.length > 20, `${p.id}@${done} caption`);
        assert.ok(pic.svg.startsWith('<svg') && pic.svg.endsWith('</svg>'), `${p.id}@${done} svg`);
        assert.ok(pic.svg.includes('role="img"') && pic.svg.includes('aria-label="'), `${p.id}@${done} is described for screen readers`);
        assert.ok(!/undefined|NaN|<image|href=|url\(/.test(pic.svg), `${p.id}@${done} is self-contained`);
        seen.add(pic.svg);
        captions.add(pic.caption);
      }
      assert.equal(seen.size, p.tasks.length + 1, `${p.id}: each task changes the picture`);
      assert.equal(captions.size, p.tasks.length + 1, `${p.id}: each change is put into words`);
      assert.equal(picture(p.id, 99).svg, picture(p.id, p.tasks.length).svg, 'past the end shows the finished picture');
      assert.equal(picture(p.id, -1).svg, picture(p.id, 0).svg);
    }
    assert.equal(picture('nope', 0), null);
  });

  check('F25 step 5: the pictures show the same facts the practice terminal prints', () => {
    const { picture } = require(path.join(ROOT, 'js/primer-pictures.js'));
    const labels = (id, done) => [...picture(id, done).svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
    assert.ok(!labels('p1-terminal', 1).includes('notes.txt') && labels('p1-terminal', 2).includes('notes.txt'), 'ls reveals the files');
    assert.ok(labels('p2-yaml', 1).some((t) => t.includes('replicas:3')) && labels('p2-yaml', 2).some((t) => t.includes('replicas: 3')), 'the broken line is fixed');
    assert.ok(labels('p5-kubernetes', 3).includes('proxy-1'));
    const healed = labels('p5-kubernetes', 4);
    assert.ok(healed.includes('proxy-4'), 'Kubernetes replaced the deleted pod');
    assert.equal(labels('p5-kubernetes', 5).filter((t) => /^proxy-\d$/.test(t)).length, 5, 'scaled to 5');
  });

  // Step 6: the Basics screen
  const bootBasics = () => {
    const { ctx, els } = bootAppVm(ROOT, scriptMatches);
    const A = ctx.AIPE;
    els['view-basics'] = makeEl('view-basics');
    els['basics-cmd'] = makeEl('basics-cmd');
    const attrs = (data) => ({ getAttribute: (k) => (k.slice(5) in data ? String(data[k.slice(5)]) : null) });
    return {
      A,
      html: () => els['view-basics'].innerHTML,
      input: els['basics-cmd'],
      open: (opts) => A.App.openTool('basics', opts),
      act: (action, data = {}) => A.BasicsView.handleAction(action, attrs(data)),
      type(line) {
        els['basics-cmd'].value = line;
        return A.BasicsView.handleKey({ key: 'Enter', target: { id: 'basics-cmd' }, preventDefault() {} });
      }
    };
  };

  check('F25 step 6: the Basics screen lists six Primers and offers to skip to Era 0', () => {
    const b = bootBasics();
    b.open();
    for (const p of PRIMERS) assert.ok(b.html().includes(`data-primer="${p.id}"`), p.id);
    assert.ok(b.html().includes('0 of 6 done'));
    assert.ok(b.html().includes('data-action="basics-start-era0"'), 'nobody has to do the Primers');
    b.act('basics-start-era0');
    assert.equal(b.A.State.get().world.started, true);
    assert.equal(b.A.State.get().world.eraIdx, 0);
    b.open();
    assert.ok(!b.html().includes('basics-start-era0'), 'no second start once the career runs');
  });

  check('F25 step 6: a player can read, practice, answer and finish a whole Primer', () => {
    const b = bootBasics();
    const p = PRIMERS[0];
    b.open({ primerId: p.id });
    for (let i = 0; i < p.pages.length; i++) {
      assert.ok(b.html().includes(`Page ${i + 1} of ${p.pages.length}`));
      assert.ok(b.html().includes('primer-picture'), 'every page has the picture');
      if (i < p.pages.length - 1) b.act('basics-open-page', { page: i + 1 });
    }
    assert.ok(/class="term-link"/.test(b.html()), 'hard words are clickable');
    b.act('basics-tab', { phase: 'quiz' });
    assert.ok(b.html().includes('Page '), 'the quick check is locked until the practice is done');

    b.act('basics-tab', { phase: 'practice' });
    b.type('<b>oops</b>');
    assert.ok(b.html().includes('&lt;b&gt;oops') && !b.html().includes('<b>oops'), 'typed text is escaped');
    assert.ok(!b.html().includes('is-glowing'));
    b.type('nope');
    assert.ok(b.html().includes('is-glowing'), 'the Hint glows after 2 misses');
    b.act('basics-hint');
    assert.equal(b.input.value, p.tasks[0].command, 'the Hint types the command, the player presses Enter');
    assert.equal(b.A.State.getPrimerProgress(p.id).taskIdx, 0);
    for (const t of p.tasks) b.type(t.command);
    assert.equal(b.A.State.getPrimerProgress(p.id).taskIdx, p.tasks.length);

    b.act('basics-tab', { phase: 'quiz' });
    const wrong = (p.quiz[0].answer + 1) % p.quiz[0].choices.length;
    b.act('basics-answer', { q: 0, choice: wrong });
    assert.ok(b.html().includes(`data-action="basics-open-page" data-page="${p.quiz[0].page}"`), 'a wrong answer links the page to read again');
    assert.ok(!b.html().includes('basics-open-recap'), 'finish waits for every answer');
    p.quiz.slice(1).forEach((q, i) => b.act('basics-answer', { q: i + 1, choice: q.answer }));
    b.act('basics-open-recap');
    assert.equal(b.A.State.getPrimerProgress(p.id).done, true, 'wrong answers do not block finishing');
    assert.equal(b.A.State.get().xp, 60);
    for (const pt of p.recap.points) assert.ok(b.html().includes(b.A.esc(pt).slice(0, 12)));
    assert.ok(b.html().includes(`data-primer="${PRIMERS[1].id}"`), 'the next Primer is one click away');
    b.act('basics-list');
    assert.ok(b.html().includes('1 of 6 done'));
  });

  check('F25 step 6: the screen resumes where the player stopped, and simulated commands are tagged', () => {
    const b = bootBasics();
    b.A.State.savePrimerProgress('p2-yaml', { phase: 'practice', page: 2, taskIdx: 1 });
    b.open();
    assert.ok(/data-primer="p2-yaml"[\s\S]*?Continue/.test(b.html()), 'the card says Continue');
    b.open({ primerId: 'p2-yaml' });
    assert.ok(b.html().includes('Task 2 of 4'));
    b.type('set deployment.yaml replicas 3');
    assert.ok(/simulated/i.test(b.html()));

    b.A.State.savePrimerProgress('p2-yaml', { phase: 'recap', done: true });
    b.open({ primerId: 'p2-yaml' });
    assert.ok(b.html().includes('Page 1 of'), 'a finished Primer replays from the first page');
    b.open({ primerId: 'nope' });
    assert.ok(b.html().includes('0 of 6 done') || b.html().includes('1 of 6 done'), 'an unknown Primer falls back to the list');
  });

  // Step 7: ways into the Basics screen
  const recordTools = (A) => {
    const opened = [];
    A.App.openTool = (id, opts) => opened.push([id, (opts && opts.primerId) || null]);
    return opened;
  };
  const btn = (data) => makeEl('btn', data);

  check('F25 step 7: the title menu has Learn the Basics, and New Game offers it before Era 0', () => {
    const { ctx, els } = bootAppVm(ROOT, scriptMatches);
    const A = ctx.AIPE;
    const title = () => els['view-world'].innerHTML;
    A.State.resetAll();
    A.WorldView.render();
    assert.ok(/data-tool-btn="basics"[\s\S]*?Learn the Basics/.test(title()), 'fresh title menu');
    assert.ok(/data-action="world-offer-basics"[\s\S]{0,400}New Game/.test(title()), 'New Game goes through the offer');

    const opened = recordTools(A);
    A.WorldView.handleAction('world-offer-basics', btn());
    assert.deepEqual(opened, [['basics', null]], 'a new player sees the Primers first');
    assert.equal(A.State.get().world.started, false, 'nothing starts behind their back');

    for (const id of PRIMER_IDS) A.State.completePrimer(id);
    A.WorldView.handleAction('world-offer-basics', btn());
    assert.equal(opened.length, 1, 'with every Primer done the offer is skipped');
    assert.equal(A.State.get().world.started, true);
    assert.equal(A.State.get().world.eraIdx, 0);

    A.WorldView.openTitleMenu('menu');
    assert.ok(/data-tool-btn="basics"[\s\S]*?Learn the Basics/.test(title()), 'title menu of a running career');
  });

  check('F25 step 7: the Phone has a Basics app and each Era 0 Foundation links to its Primer', () => {
    const { ctx, els } = bootAppVm(ROOT, scriptMatches);
    const A = ctx.AIPE;
    A.State.resetAll();
    A.WorldView.handleAction('world-start-beginner');
    A.PhoneView.handleAction('phone-toggle');
    assert.ok(/data-action="phone-open-tool" data-tool="basics"[\s\S]*?Basics/.test(els['phone-root'].innerHTML));

    const opened = recordTools(A);
    const w = A.State.get().world;
    els['world-mission-rail'] = makeEl('world-mission-rail');
    for (const [pad, primerId] of Object.entries(ERA0_PRIMER_LINKS)) {
      w.missions = [];
      A.WorldSim.grantMission(w, A.BeginnerGuide.STAGE0_MISSIONS[pad]);
      w.activeStation = pad;
      A.WorldView.renderMissionRail();
      const primer = PRIMERS.find((p) => p.id === primerId);
      const html = els['world-mission-rail'].innerHTML;
      assert.ok(html.includes(`data-action="world-open-primer" data-primer="${primerId}"`), pad);
      assert.ok(html.includes(A.esc(primer.title)), `${pad} names the Primer`);
    }
    A.WorldView.handleAction('world-open-primer', btn({ 'data-primer': 'p3-git' }));
    assert.deepEqual(opened, [['basics', 'p3-git']]);
    A.State.resetAll();
  });

  // Step 8: Codex recaps and README
  check('F25 step 8: the Career Codex keeps the recap of every finished Primer', () => {
    const { ctx, els } = bootAppVm(ROOT, scriptMatches);
    const A = ctx.AIPE;
    A.State.resetAll();
    A.State.completePrimer('p3-git');
    A.App.openTool('codex', { tab: 'artifacts' });
    const html = els['view-codex'].innerHTML;
    assert.ok(html.includes(A.esc(PRIMERS[2].recap.oneLine)), 'finished: recap shown');
    for (const pt of PRIMERS[2].recap.points) assert.ok(html.includes(A.esc(pt)));
    assert.ok(!html.includes(A.esc(PRIMERS[3].recap.oneLine)), 'unfinished: recap hidden');
    assert.ok(html.includes('1 / 6 Done'));

    A.CodexView.handleAction('codex-open-primer', makeEl('b', { 'data-primer': 'p4-containers' }));
    assert.equal(A.App.getActiveTool(), 'basics', 'an unfinished one opens from here');
    A.State.resetAll();
  });

  // Review fixes for PR #7
  check('F25 review: New Game resets the career but keeps finished Primers and their Codex recaps', () => {
    const { ctx } = bootAppVm(ROOT, scriptMatches);
    const A = ctx.AIPE;
    A.State.resetAll();
    for (const id of PRIMER_IDS) A.State.completePrimer(id);
    A.WorldView.handleAction('world-start-beginner');
    A.State.get().profile.unlockedCodex.push('some-career-entry');
    if (ctx.window) ctx.window.confirm = () => true;
    A.WorldView.handleAction('world-new-game', btn());
    const st = A.State.get();
    for (const id of PRIMER_IDS) {
      assert.equal(A.State.getPrimerProgress(id).done, true, `${id} stays done`);
      assert.ok(st.profile.unlockedCodex.includes('primer-' + id), `${id} recap stays unlocked`);
    }
    assert.ok(!st.profile.unlockedCodex.includes('some-career-entry'), 'career Codex entries are still reset');
    A.State.resetAll();
  });

  check('F25 review: opening a Primer from the Mission List closes the pause menu so its terminal gets keys', () => {
    const { ctx } = bootAppVm(ROOT, scriptMatches);
    const A = ctx.AIPE;
    A.State.resetAll();
    A.WorldView.handleAction('world-start-beginner');
    A.WorldView.openPauseMenu();
    assert.equal(A.WorldView.isPauseMenuOpen(), true);
    A.WorldView.handleAction('world-open-primer', btn({ 'data-primer': 'p3-git' }));
    assert.equal(A.WorldView.isPauseMenuOpen(), false, 'pause menu closed');
    assert.equal(A.App.getActiveTool(), 'basics');
    A.State.resetAll();
  });

  check('F25 step 8: README explains the Primers and how a new player starts', () => {
    const readme = readFileSync(path.join(ROOT, 'README.md'), 'utf8');
    assert.ok(/^## Learn the Basics/m.test(readme));
    for (const word of ['Primer', 'New Game', 'Skip to Era 0', '**Basics**']) assert.ok(readme.includes(word), word);
    assert.ok(!readme.includes('Choose **Start Era 0: Ground Zero**'), 'names the real button');
  });
}
