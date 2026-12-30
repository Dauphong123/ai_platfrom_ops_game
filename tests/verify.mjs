import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { makeEl, createScriptVm, bootAppVm } from './vm-harness.mjs';
import { createChecker } from './check.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');

const { check, passedCount } = createChecker();

// 1. Verify index.html script refs, CSS ref, and file:/// compatibility
const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
check('index.html has zero ES module scripts or fetch calls for local file:/// compatibility', () => {
  assert.equal(/type=["']module["']/i.test(indexHtml), false, 'Must not use type="module"');
  assert.equal(fs.existsSync(path.join(ROOT, 'styles.css')), true, 'styles.css missing');
});

const scriptMatches = [...indexHtml.matchAll(/<script\s+defer\s+src="([^"]+)"/g)].map((m) => m[1]);
check('All script refs in index.html exist on disk and parse cleanly', () => {
  assert.ok(scriptMatches.length >= 16, `Expected >= 16 scripts, found ${scriptMatches.length}`);
  for (const rel of scriptMatches) {
    const abs = path.join(ROOT, rel);
    assert.equal(fs.existsSync(abs), true, `Missing script: ${rel}`);
    const src = fs.readFileSync(abs, 'utf8');
    new vm.Script(src, { filename: rel });
    assert.equal(/\bfetch\s*\(/.test(src), false, `Disallowed fetch() in ${rel}`);
  }
});

// 2. Load modules in CommonJS
const { esc, Icons } = require(path.join(ROOT, 'js/icons.js'));
const Sound = require(path.join(ROOT, 'js/sound.js'));
const Visuals = require(path.join(ROOT, 'js/visuals.js'));
const TEAM = require(path.join(ROOT, 'data/team-npcs.js'));
const CAREER_CODEX = require(path.join(ROOT, 'data/career-codex.js'));
const State = require(path.join(ROOT, 'js/state.js'));
const MODULES = require(path.join(ROOT, 'data/curriculum.js'));
const Q_M0_M3 = require(path.join(ROOT, 'data/questions-m0-m3.js'));
const Q_M4_M6 = require(path.join(ROOT, 'data/questions-m4-m6.js'));
const Q_M7_M10 = require(path.join(ROOT, 'data/questions-m7-m10.js'));
const INCIDENTS = require(path.join(ROOT, 'data/incidents.js'));
const PagerLabs = require(path.join(ROOT, 'js/pager-labs.js'));
const { SIMULATOR_PRESETS, calcCapacity, MATH_DRILLS } = require(path.join(ROOT, 'data/math-drills.js'));
const BLUEPRINTS = require(path.join(ROOT, 'data/architectures.js'));
const { INTERVIEWS, LIGHTNING_CARDS } = require(path.join(ROOT, 'data/interviews.js'));
const WORLD_DATA = require(path.join(ROOT, 'data/world-eras.js'));
const BeginnerGuide = require(path.join(ROOT, 'js/beginner-guide.js'));
const WorldSim = require(path.join(ROOT, 'js/world-sim.js'));
const WorldShell = require(path.join(ROOT, 'js/world-shell.js'));
const TerraformSim = require(path.join(ROOT, 'js/terraform-sim.js'));
const CommandArguments = require(path.join(ROOT, 'js/command-arguments.js'));
const WorldTopology = require(path.join(ROOT, 'js/world-topology.js'));
const OptionalLLM = require(path.join(ROOT, 'js/optional-llm.js'));
const WorldNpcs = require(path.join(ROOT, 'js/world-npcs.js'));
const WorldCanvas = require(path.join(ROOT, 'js/world-canvas.js'));

// 3. Curriculum & Campaign questions checks
const ALL_QUESTIONS = [...Q_M0_M3, ...Q_M4_M6, ...Q_M7_M10];
check('All 11 modules m0..m10 exist in curriculum.js', () => {
  assert.equal(MODULES.length, 11);
  for (let i = 0; i <= 10; i++) {
    assert.ok(MODULES.find((m) => m.id === `m${i}`), `Missing m${i}`);
  }
});

check('>= 145 total campaign questions and >= 10 per module with valid answers', () => {
  assert.ok(ALL_QUESTIONS.length >= 145, `Only ${ALL_QUESTIONS.length} questions`);
  const seenIds = new Set();
  for (let i = 0; i <= 10; i++) {
    const count = ALL_QUESTIONS.filter((q) => q.moduleId === `m${i}`).length;
    assert.ok(count >= 10, `Module m${i} has only ${count} questions`);
  }
  for (const q of ALL_QUESTIONS) {
    assert.equal(seenIds.has(q.id), false, `Duplicate question ID: ${q.id}`);
    seenIds.add(q.id);
    assert.ok(q.prompt && q.explanation, `Missing prompt/explanation in ${q.id}`);
    if (q.type === 'choice' || q.type === 'terminal') {
      assert.ok(Array.isArray(q.options) && q.options.length >= 2, `Bad options in ${q.id}`);
      assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length, `Bad answer idx in ${q.id}`);
    } else if (q.type === 'numeric') {
      assert.equal(typeof q.expected, 'number', `Non-numeric expected in ${q.id}`);
    } else if (q.type === 'order') {
      assert.ok(Array.isArray(q.items) && q.items.length >= 2, `Bad order items in ${q.id}`);
    } else {
      assert.fail(`Unknown question type ${q.type} in ${q.id}`);
    }
  }
});

// 4. Incidents checks (12 official drills + 18 case files = 30)
check('All 31 pager incidents (12 drills + 19 case files) validate cleanly with max score == 10', () => {
  assert.equal(INCIDENTS.length, 31);
  assert.equal(INCIDENTS.filter((i) => i.category === 'drill').length, 12);
  assert.equal(INCIDENTS.filter((i) => i.category === 'casefile').length, 19);
  const ids = new Set();
  for (const inc of INCIDENTS) {
    assert.equal(ids.has(inc.id), false, `Duplicate incident ID: ${inc.id}`);
    ids.add(inc.id);
    assert.ok(inc.hops.some((h) => h.id === inc.badHopId), `Invalid badHopId ${inc.badHopId} in ${inc.id}`);
    assert.ok(inc.commands.some((c) => c.tier === 'targeted'), `No targeted command in ${inc.id}`);
    for (const c of inc.commands) {
      assert.ok(['targeted', 'useful', 'noisy'].includes(c.tier), `Invalid tier ${c.tier} in ${inc.id}`);
    }
    const maxP1 = Math.max(...inc.phase1Symptom.map((x) => x.pts));
    const maxP4 = Math.max(...inc.phase4Fix.map((x) => x.pts));
    const maxP5 = Math.max(...inc.phase5Prevention.map((x) => x.pts));
    const correctCauses = inc.phase3Cause.options.filter((o) => o.correct).length;
    assert.equal(correctCauses, 1, `Expected exactly 1 correct cause in ${inc.id}`);
    assert.equal(maxP1 + 2 + 2 + maxP4 + maxP5, 10, `Max score must equal 10 in ${inc.id}`);
  }
});

// 5. Programmatic cross-check of ALL 32 Math Drills + Capacity Simulator presets
check('All 32 math drills match independent programmatic computations', () => {
  assert.equal(MATH_DRILLS.length, 35);
  const independent = {
    'math-01': 137 - 128,
    'math-02': 500 * 2,
    'math-03': 50 + 50 + 50 + 50 + 20,
    'math-04': 100 + 100 + 20 / 4,
    'math-05': Math.round((0.11 - 0.045) * 1000),
    'math-06': Math.min(Math.floor(7000 / 500), Math.floor((26 * 1024) / 512)),
    'math-07': Math.ceil((4 * 75) / 50),
    'math-08': 10 * 30,
    'math-09': 8 * 2,
    'math-10': (2 * 32 * 8 * 128 * 2) / 1024,
    'math-11': (2 * 80 * 8 * 128 * 2) / 1024,
    'math-12': Math.floor(30000 / 4000),
    'math-13': 3350 / 16,
    'math-14': Number(((2 / (2000 * 3600)) * 1e6).toFixed(2)),
    'math-15': 8 * 16,
    'math-16': Number((Math.sqrt((0.9 * 0.1) / 200) * 100).toFixed(1)),
    'math-17': 690,
    'math-18': 1000 - 600,
    'math-19': 2 * 30 * 3,
    'math-20': Number((0.001 * 43200).toFixed(1)),
    'math-21': 10000000 * 0.005,
    'math-22': 720 / 14.4,
    'math-23': (Math.ceil((40 / 6) * 1.25) + 1) * 2 * 730 * 3,
    'math-24': (Math.ceil((500 / 100) * 1.25) + 1) * 2,
    'math-25': Number((((14.9 * 1024 * 1024) / 128) / 4000).toFixed(1)),
    'math-26': Math.floor(((64.4 * 1024 * 1024) / 320) / 4000),
    'math-27': Math.round((2 * 3350) / 70.6),
    'math-28': Number(((6 / (2500 * 0.3 * 3600)) * 1e6).toFixed(2)),
    'math-29': 8 * 3 * 72,
    'math-30': (200 / 10000) * 1000,
    'math-31': Number(((32 * 425984) / 1e6).toFixed(1)),
    'math-32': Math.round(Math.sqrt(2 * 2 * 720)),
    'math-33': (2 * 80 * 8 * 128 * 2 * 131072) / 1024 ** 3,
    'math-34': Number((((1 - 0.8 ** 5) / (1 - 0.8)) / (1 + 4 * 0.05)).toFixed(2)),
    'math-35': (140e9 * 1) / 1024 ** 3
  };
  const seen = new Set();
  for (const d of MATH_DRILLS) {
    assert.equal(seen.has(d.id), false, `Duplicate math ID: ${d.id}`);
    seen.add(d.id);
    const calc = independent[d.id];
    assert.notEqual(calc, undefined, `Missing independent check for ${d.id}`);
    assert.ok(
      Math.abs(calc - d.expected) <= Math.max(0.5, d.tolerance),
      `Math mismatch on ${d.id}: expected ${d.expected}, independent ${calc}`
    );
  }

  const p8b = calcCapacity(SIMULATOR_PRESETS.capacity[0]);
  assert.equal(p8b.kvKiBPerTok, 128);
  assert.equal(p8b.weightsGb.toFixed(2), '14.96'); // GiB (F08)
  const p70b = calcCapacity(SIMULATOR_PRESETS.capacity[2]);
  assert.equal(p70b.kvKiBPerTok, 320);
  assert.equal(p70b.weightsGb.toFixed(1), '65.8');
  assert.equal(p70b.kvRoomGb.toFixed(1), '64.4');
  assert.equal(p70b.maxUsers, 105);
});

// 6. Blueprints, Interviews, Lightning Cards
check('All 4 blueprints, 48 interview prompts, and >= 50 lightning cards validate cleanly', () => {
  assert.equal(BLUEPRINTS.length, 4);
  for (const bp of BLUEPRINTS) {
    assert.ok(bp.sections.length >= 2);
    for (const sec of bp.sections) {
      if (sec.kind === 'sequence') assert.ok(sec.items.length >= 3);
      else if (sec.kind === 'match') {
        for (const p of sec.prompts) {
          assert.ok(p.answer >= 0 && p.answer < p.options.length);
        }
      }
    }
  }
  assert.ok(INTERVIEWS.length >= 36, `Expected >= 36 interview questions, got ${INTERVIEWS.length}`);
  assert.equal(INTERVIEWS.length, 48);
  const intIds = new Set();
  for (const q of INTERVIEWS) {
    assert.equal(intIds.has(q.id), false, `Duplicate interview ID ${q.id}`);
    intIds.add(q.id);
    assert.ok(q.rubric.length >= 3, `Interview ${q.id} needs >= 3 rubric items`);
  }
  assert.ok(LIGHTNING_CARDS.length >= 50);
  for (const c of LIGHTNING_CARDS) {
    assert.ok(c.answer >= 0 && c.answer < c.options.length);
  }
});

// 7. Zero UI emojis in index.html, docs, data, & js/
check('Zero emoji codepoints in index.html, docs, or js/**/*.js', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
  assert.equal(emojiRe.test(indexHtml), false, 'Emoji found in index.html');
  const jsFiles = [
    'GLOSSARY.md',
    'docs/adr/0001-vanilla-canvas-static-runtime.md',
    'docs/adr/0002-offline-evidence-npcs-with-optional-local-llm.md',
    'docs/adr/0003-always-live-floor-with-three-tier-escalation.md',
    'docs/adr/0004-five-cumulative-eras-and-physical-stations.md',
    'data/team-npcs.js',
    'data/career-codex.js',
    'data/world-eras.js',
    'js/icons.js',
    'js/sound.js',
    'js/visuals.js',
    'js/world-sim.js',
    'js/world-shell.js',
    'js/world-topology.js',
    'js/optional-llm.js',
    'js/world-nav.js',
    'js/world-npcs.js',
    'js/world-canvas.js',
    'js/state.js',
    'js/app.js',
    'js/views/checkpoints.js',
    'js/views/campaign.js',
    'js/views/pager.js',
    'js/views/mathlab.js',
    'js/views/codelabs.js',
    'js/code-lab-engine.js',
    'js/views/architect.js',
    'js/views/interview.js',
    'js/views/codex.js',
    'js/views/phone.js',
    'js/views/world-terminal.js',
    'js/views/world-stations.js',
    'js/views/world.js',
    'js/pager-labs.js',
    'js/beginner-guide.js',
    'js/beginner-terms.js',
    'data/beginner-terms.js',
    'js/simulated-clis.js',
    'js/terraform-sim.js',
    'js/command-arguments.js'
  ];
  for (const f of jsFiles) {
    const txt = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.equal(emojiRe.test(txt), false, `Emoji found in ${f}`);
  }
  assert.ok(Object.keys(Icons.PATHS).length >= 22);
});

// 8. HTML escaping & State simulation (XP, Ranks, Burn Alert, Leitner Box 1->2->3->Clear)
check('HTML escaper and State progression/Leitner transitions work end-to-end', () => {
  assert.equal(esc('<old-pod> & "test"'), '&lt;old-pod&gt; &amp; &quot;test&quot;');

  State.resetAll();
  const s0 = State.get();
  assert.equal(s0.xp, 0);
  assert.equal(s0.errorBudget, 100);
  assert.equal(s0.burnAlert, 'NOMINAL');

  const r1 = State.addXp(400);
  assert.equal(r1.leveledUp, true);
  assert.equal(r1.level.title, 'Level 2');

  // 3 rapid misses trigger FAST_BURN
  State.burnErrorBudget(5);
  State.burnErrorBudget(5);
  const b3 = State.burnErrorBudget(5);
  assert.equal(b3.burnAlert, 'FAST_BURN');

  // Leitner Box 1 -> 2 -> 3 -> Cleared
  const wk = State.recordWeakMiss('q', 'm1-q2', 'FD limit');
  assert.equal(wk.box, 1);
  assert.equal(State.recordWeakHit(wk.key).promotedTo, 2);
  assert.equal(State.recordWeakHit(wk.key).promotedTo, 3);
  const finalHit = State.recordWeakHit(wk.key);
  assert.equal(finalHit.cleared, true);
  assert.equal(State.get().weakSpots[wk.key], undefined);
});

// 9. Simulated browser VM boot, live 2D Floor & Phone render, & all 6 Tool Drawers
check('Browser VM boot loads all 51 scripts, boots Interactive Floor & Phone HUD, and opens/closes all 6 Tool Drawers', () => {
  assert.equal(scriptMatches.length, 51, `Expected 51 deferred scripts in index.html, got ${scriptMatches.length}`);
  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  assert.ok(els['view-world'].innerHTML.length > 500, 'Primary World Floor failed to render on boot');
  assert.ok(els['view-world'].innerHTML.includes('world-start'), 'Fresh boot should render Day-1 Badge Pickup');
  assert.equal(els['hud-era'].textContent, 'ERA 1 / 7 · DAY 1 LOFT', 'HUD should show Era 1 at boot');
  assert.equal(ctx.AIPE.App.getActiveTool(), null, 'No tool drawer should be open at boot');

  // Step onto the live floor & confirm floor canvas + phone HUD render
  ctx.AIPE.WorldView.handleAction('world-start', makeEl('start'));
  assert.equal(ctx.AIPE.State.get().world.started, true);
  assert.ok(els['view-world'].innerHTML.includes('floor-canvas'), 'Floor canvas must mount on start');
  assert.ok(els['phone-root'].innerHTML.includes('phone-fab'), 'Engineer Phone FAB must mount on floor');

  for (const toolId of ['campaign', 'pager', 'mathlab', 'architect', 'interview', 'codex']) {
    ctx.AIPE.App.openTool(toolId);
    assert.equal(els['tool-drawer'].attrs['data-open'], 'true');
    assert.ok(els[`view-${toolId}`].innerHTML.length > 100, `Tool ${toolId} rendered empty in drawer`);
  }
  ctx.AIPE.App.closeTool();
  assert.equal(ctx.AIPE.App.getActiveTool(), null);

  // Verify AIPE.TEAM has all 5 teammates and zero deleted legacy scripts
  assert.equal(Object.keys(TEAM.npcs).length, 5, 'TEAM.npcs must define all 5 teammates');
  assert.ok(ctx.AIPE.TEAM && ctx.AIPE.TEAM.npcs && ctx.AIPE.TEAM.npcs.maya, 'AIPE.TEAM must load in browser context');

  // Verify one-way save migration from legacy story/sim into state.profile
  ctx.AIPE.State.importSave(JSON.stringify({
    xp: 200,
    sim: { playerName: 'Sam', stage: 2 },
    story: {
      npcTrust: { maya: 85, devon: 70 },
      npcMood: { maya: 'pleased' },
      unlockedBadges: ['reproducible-builder'],
      unlockedCodex: ['role-overview', 'entry-ch0-bootstrap']
    },
    world: { started: true, bootcampDone: true, carryOver: { techDebt: 0, auditRisk: 0, shortcuts: [], eraOutcomes: { 'era-1': 'clean' } } }
  }));
  const migrated = ctx.AIPE.State.get();
  assert.equal(migrated.sim, undefined, 'Migrated save must drop dead sim subtree');
  assert.equal(migrated.story, undefined, 'Migrated save must drop dead story subtree');
  assert.equal(migrated.profile.playerName, 'Sam', 'Legacy playerName must migrate to profile');
  assert.equal(migrated.profile.npcTrust.maya, 85, 'Legacy npcTrust must migrate to profile');
  assert.ok(migrated.profile.unlockedCodex.includes('entry-ch2-k8s'), 'Era 1 completion must unlock entry-ch2-k8s');
  assert.ok(migrated.profile.unlockedBadges.includes('gitops-architect'), 'Era 1 completion must unlock gitops-architect');

  // Verify CodexView renders Era-unlocked dossiers & badges
  ctx.AIPE.App.openTool('codex', { tab: 'artifacts' });
  assert.ok(els['view-codex'].innerHTML.includes('Era 2 · Kubernetes Probes'), 'CodexView must show Era-keyed dossier');

  // Verify CheckpointsView Era 0-5 rewind strip preserves badges & Codex
  ctx.AIPE.App.openCheckpoints();
  assert.ok(els['checkpoint-drawer-body'].innerHTML.includes('cp-rewind-era'), 'CheckpointsView must render Era rewind strip');
  ctx.AIPE.CheckpointsView.handleAction('cp-rewind-era', makeEl('rw0', { 'data-era': '0' }));
  assert.equal(ctx.AIPE.State.get().world.eraIdx, 0, 'Rewinding to Era 0 must enter Ground Zero');
  assert.ok(ctx.AIPE.State.get().profile.unlockedBadges.includes('gitops-architect'), 'Era rewind must preserve unlocked badges');
});

check("formatRich XSS safety and SVG burn-rate illustration validate cleanly", () => {
  // 6. formatRich XSS safety & SVG burn-rate check
  const { ctx } = createScriptVm({ rootDir: ROOT, scripts: ['js/visuals.js'] });
  const formatted = ctx.AIPE.Visuals.formatRich('<img src=x onerror=alert(1)> `vLLM` **continuous** *batching*');
  assert.ok(formatted.includes('&lt;img src=x onerror=alert(1)&gt;'), 'formatRich must escape HTML tags before markdown parsing');
  assert.ok(formatted.includes('<code class="inline-code">vLLM</code>'));
  assert.ok(formatted.includes('<strong>continuous</strong>'));
  assert.ok(formatted.includes('<em>batching</em>'));

  const ch8Svg = ctx.AIPE.Visuals.renderConceptIllustration('ch8');
  assert.ok(ch8Svg.includes('14.4x') && ch8Svg.includes('6x') && ch8Svg.includes('PAGE') && ch8Svg.includes('3x') && ch8Svg.includes('TICKET'));
});

// 21. Overhauled Walkable 2D Floor, Persistent Stack, Interactive Shell/Topology/NPCs, Escalation & Branching Timeline
check('5-Era persistent simulation, interactive shell, evidence NPCs, 3-tier escalation, branching timeline & glossary/ADRs work cleanly', () => {
  const glossary = fs.readFileSync(path.join(ROOT, 'GLOSSARY.md'), 'utf8');
  for (const term of ['Era', 'Floor', 'Station', 'Phone', 'Persistent Stack', 'Topology', 'Evidence', 'Recurring Fault', 'Escalation', 'Carry-Over State']) {
    assert.ok(glossary.includes(`**${term}**`), `GLOSSARY.md missing canonical term ${term}`);
  }
  for (const adr of [
    'docs/adr/0001-vanilla-canvas-static-runtime.md',
    'docs/adr/0002-offline-evidence-npcs-with-optional-local-llm.md',
    'docs/adr/0003-always-live-floor-with-three-tier-escalation.md',
    'docs/adr/0004-five-cumulative-eras-and-physical-stations.md'
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, adr)) && fs.readFileSync(path.join(ROOT, adr), 'utf8').length > 100, `Missing/empty ADR: ${adr}`);
  }

  assert.equal(WORLD_DATA.WORLD_ERAS.length, 8);
  assert.equal(Object.keys(WORLD_DATA.WORLD_REPO_DEFAULTS).length, 10);
  assert.equal(Object.keys(WORLD_DATA.WORLD_RUNBOOKS).length, 10);
  assert.equal(WORLD_DATA.RECURRING_FAULTS.length, 6);
  assert.equal(Object.keys(WORLD_DATA.CAREER_ENDINGS).length, 3);

  // Verify zero multiple-choice buttons exist in WorldView / PhoneView
  const worldJsSrc = fs.readFileSync(path.join(ROOT, 'js/views/world.js'), 'utf8');
  const phoneJsSrc = fs.readFileSync(path.join(ROOT, 'js/views/phone.js'), 'utf8');
  assert.equal(worldJsSrc.includes('story-pick-choice') || worldJsSrc.includes('story-set-control'), false);
  assert.equal(phoneJsSrc.includes('story-pick-choice') || phoneJsSrc.includes('story-set-control'), false);

  State.resetAll();
  const w = State.get().world;
  w.started = true;
  w.metrics = WorldSim.evaluateWorld(w);
  assert.equal(w.metrics.eraReadyClean, false);
  assert.equal(w.metrics.eraReadyDebt, false);

  // Shell autocomplete, runbooks, evidence capture & NPC evidence presentation
  assert.ok(WorldShell.autocomplete('cat run', w).length >= 5, 'Shell autocomplete should suggest runbooks');
  const rbOut = WorldShell.exec(w, 'cat runbooks/capacity-math.md');
  assert.ok(rbOut.output.some((l) => l.includes('128 KiB/tok')) && w.evidence.some((e) => e.id === 'ev-kv-math'));
  WorldShell.exec(w, 'docker inspect proxy');
  assert.ok(w.evidence.some((e) => e.id === 'ev-oom-137'));
  const beforeTrust = State.get().profile.npcTrust.maya;
  const pres = WorldNpcs.presentEvidence(w, 'maya', 'ev-oom-137', State);
  assert.equal(pres.relevant, true);
  assert.ok(State.get().profile.npcTrust.maya > beforeTrust, 'Presenting relevant evidence to Maya must increase Trust');

  // Escalation Tiers 1 -> 2 -> 3 & Recovery
  for (let s = 0; s < 1050; s++) {
    WorldSim.tick(w, 0.1, { stateApi: State });
  }
  assert.ok(w.notifications.length >= 1, 'Live simulation ticks must emit Tier 1 Phone notifications');
  assert.ok(w.interceptNpc !== null || Object.keys(w.penalties).length >= 1, 'Unfixed issues must trigger Tier 2 NPC interception & penalty');
  State.get().errorBudget = 0.01;
  WorldSim.tick(w, 0.1, { stateApi: State });
  assert.equal(w.lockdown, true, 'Exhausting error budget to 0 must trigger Tier 3 Red Alert Lockdown');

  // Fix Era 1 criticals ONLY (leave warnings -> tech debt branch allowed, lockdown liftable!)
  WorldSim.patchFileKey(w, 'Makefile', 'REBUILD_CMD', 'make-down-up');
  WorldSim.patchFileKey(w, 'Makefile', 'CLOUD_VM', 'full-vm');
  WorldSim.patchFileKey(w, 'apps/proxy/Dockerfile', 'ENTRYPOINT_FORM', 'exec');
  WorldSim.patchFileKey(w, 'apps/proxy/Dockerfile', 'NOFILE_SOFT_LIMIT', '65536');
  WorldSim.patchFileKey(w, 'platform/k8s/deployment.yaml', 'cpu_limit_cores', '4');
  WorldSim.patchFileKey(w, 'platform/k8s/deployment.yaml', 'proxy_workers', '4');
  WorldSim.patchFileKey(w, 'platform/k8s/deployment.yaml', 'startupProbe_sec', '300');
  WorldSim.patchFileKey(w, 'platform/k8s/deployment.yaml', 'preStop_sleep_sec', '15');
  WorldSim.patchFileKey(w, 'platform/k8s/deployment.yaml', 'pdb_min_available', '1');
  assert.equal(WorldSim.recoverLockdown(w, State), true, 'Lockdown should lift cleanly once critical issues are fixed');
  assert.equal(w.metrics.eraReadyDebt, true, 'Warnings still present -> Debt ship allowed');
  assert.equal(w.metrics.eraReadyClean, false, 'Warnings still present -> Clean ship must remain blocked');

  const shipDebt = WorldSim.shipEra(w, 'debt', { stateApi: State });
  assert.equal(shipDebt.ok, true);
  assert.equal(w.eraIdx, 2, 'Shipping Era 1 advances to Era 2');
  assert.ok(w.carryOver.techDebt > 0 && w.timelineNodes.length === 1, 'Debt carry-over & Timeline snapshot must record');
  assert.ok(w.metrics.issues.some((i) => i.eraIdx === 1), 'Era 1 warnings must persist inside Era 2 stack');

  // Timeline Rewind restores Era 1 and allows clean re-branch
  WorldSim.rewindToTimeline(w, 1);
  assert.equal(w.eraIdx, 1);
  assert.equal(w.timelineNodes.length, 0);
  assert.equal(w.carryOver.techDebt, 0);

  // Full Clean Run Across All 5 Cumulative Eras -> staff-architect ending!
  State.resetAll();
  const cw = State.get().world;
  cw.started = true;
  Object.keys(State.get().profile.npcTrust).forEach((id) => State.adjustTrust(id, 20, 'pleased'));

  // Clean Era 1 (Local Lab & Linux Proxy)
  WorldSim.patchFileKey(cw, 'Makefile', 'REBUILD_CMD', 'make-down-up');
  WorldSim.patchFileKey(cw, 'Makefile', 'CLOUD_VM', 'full-vm');
  WorldSim.patchFileKey(cw, 'Makefile', 'BILLING_ALERT_EUR', '50');
  WorldSim.patchFileKey(cw, 'Makefile', 'REPO_FOLDERS', '5-folders-notes');
  WorldSim.patchFileKey(cw, 'apps/proxy/Dockerfile', 'BASE_IMAGE', 'python:3.12-slim@sha256:4c7f1a2e9b3d58f06e1a7c9d2b4f8e30a5c6d7e8f9012a3b4c5d6e7f8091a2b3');
  WorldSim.patchFileKey(cw, 'apps/proxy/Dockerfile', 'RUN_USER', '10001');
  WorldSim.patchFileKey(cw, 'apps/proxy/Dockerfile', 'ENTRYPOINT_FORM', 'exec');
  WorldSim.patchFileKey(cw, 'apps/proxy/Dockerfile', 'NOFILE_SOFT_LIMIT', '65536');
  WorldSim.patchFileKey(cw, 'apps/proxy/Dockerfile', 'SSE_KEEPALIVE_SEC', '15');
  assert.equal(WorldSim.shipEra(cw, 'clean', { stateApi: State }).ok, true);

  // Clean Era 2 (Cluster & GitOps)
  WorldSim.patchFileKey(cw, 'platform/k8s/deployment.yaml', 'cpu_limit_cores', '4');
  WorldSim.patchFileKey(cw, 'platform/k8s/deployment.yaml', 'proxy_workers', '4');
  WorldSim.patchFileKey(cw, 'platform/k8s/deployment.yaml', 'startupProbe_sec', '300');
  WorldSim.patchFileKey(cw, 'platform/k8s/deployment.yaml', 'preStop_sleep_sec', '15');
  WorldSim.patchFileKey(cw, 'platform/k8s/deployment.yaml', 'pdb_min_available', '1');
  WorldSim.patchFileKey(cw, 'platform/k8s/deployment.yaml', 'autoscaler', 'keda-inflight');
  WorldSim.patchFileKey(cw, 'platform/k8s/deployment.yaml', 'ingress', 'gateway-api');
  WorldSim.patchFileKey(cw, 'platform/k8s/deployment.yaml', 'network_policy', 'cilium-default-deny');
  WorldSim.patchFileKey(cw, 'platform/k8s/deployment.yaml', 'gitops_sync', 'argocd');
  assert.equal(WorldSim.shipEra(cw, 'clean', { stateApi: State }).ok, true);

  // Clean Era 3 (The GPU Aisle)
  WorldSim.patchFileKey(cw, 'platform/gpu/fleet.yaml', 'l4_quantization', 'int4');
  WorldSim.patchFileKey(cw, 'platform/gpu/fleet.yaml', 'kv_cache_dtype', 'fp8');
  WorldSim.patchFileKey(cw, 'platform/gpu/fleet.yaml', 'gpu_isolation', 'mig');
  WorldSim.patchFileKey(cw, 'platform/gpu/fleet.yaml', 'l4_isolation', 'whole');
  WorldSim.patchFileKey(cw, 'platform/gpu/fleet.yaml', 'driver_pin', 'gfd-cuda-pinned');
  WorldSim.patchFileKey(cw, 'platform/gpu/fleet.yaml', 'dcgm_alert_metric', 'sm-active');
  WorldSim.patchFileKey(cw, 'platform/gpu/fleet.yaml', 'xid79_action', 'auto-taint');
  WorldSim.patchFileKey(cw, 'platform/gpu/fleet.yaml', 'prompt_layout', 'static-first');
  WorldSim.patchFileKey(cw, 'platform/gpu/fleet.yaml', 'max_num_batched_tokens', '2048');
  WorldSim.patchFileKey(cw, 'platform/gpu/fleet.yaml', 'routing_pool', 'llmd-kv-aware');
  WorldSim.patchFileKey(cw, 'platform/gpu/fleet.yaml', 'weight_loader', 'modelcar-daemonset');
  assert.equal(WorldSim.shipEra(cw, 'clean', { stateApi: State }).ok, true);

  // Clean Era 4 (Distributed Training)
  WorldSim.patchFileKey(cw, 'platform/train/kueue-mlflow.yaml', 'queue_scheduler', 'kueue-gang');
  WorldSim.patchFileKey(cw, 'platform/train/kueue-mlflow.yaml', 'finetune_method', 'fsdp-qlora');
  WorldSim.patchFileKey(cw, 'platform/train/kueue-mlflow.yaml', 'checkpoint_interval_min', '54');
  WorldSim.patchFileKey(cw, 'platform/train/kueue-mlflow.yaml', 'checkpoint_write', 'atomic-last3');
  WorldSim.patchFileKey(cw, 'platform/train/kueue-mlflow.yaml', 'chat_template_pin', 'mlflow-sha-pin');
  assert.equal(WorldSim.shipEra(cw, 'clean', { stateApi: State }).ok, true);

  // Clean Era 5 (30-Team AI Gateway)
  WorldSim.patchFileKey(cw, 'platform/llmops/gateway.yaml', 'gateway_usage_db', 'async-buffer');
  WorldSim.patchFileKey(cw, 'platform/llmops/gateway.yaml', 'ci_eval_cases', '690');
  WorldSim.patchFileKey(cw, 'platform/llmops/gateway.yaml', 'ci_eval_mode', 'paired');
  WorldSim.patchFileKey(cw, 'platform/llmops/gateway.yaml', 'output_guardrail', 'chunk-400ms');
  WorldSim.patchFileKey(cw, 'platform/llmops/gateway.yaml', 'mcp_max_steps', '8');
  WorldSim.patchFileKey(cw, 'platform/llmops/gateway.yaml', 'team_budget_cap_eur', '300');
  WorldSim.patchFileKey(cw, 'platform/llmops/gateway.yaml', 'cache_key_scope', 'tenant-model-prompt');
  WorldSim.patchFileKey(cw, 'platform/llmops/gateway.yaml', 'provider_fallback', 'ordered-before-first-byte');
  WorldSim.patchFileKey(cw, 'platform/llmops/gateway.yaml', 'rate_limit_unit', 'tokens-per-key');
  WorldSim.patchFileKey(cw, 'platform/llmops/gateway.yaml', 'key_revoke_max_hours', '4');
  WorldSim.patchFileKey(cw, 'platform/llmops/gateway.yaml', 'key_rotation_days', '60');
  WorldSim.patchFileKey(cw, 'platform/llmops/gateway.yaml', 'mcp_tool_policy', 'allow-list');
  WorldSim.patchFileKey(cw, 'platform/llmops/gateway.yaml', 'mcp_token_scope', 'per-user-audience');
  WorldSim.patchFileKey(cw, 'platform/llmops/gateway.yaml', 'risky_tool_approval', 'human');
  WorldSim.patchFileKey(cw, 'platform/llmops/gateway.yaml', 'tool_output_guard', 'classifier');
  WorldSim.patchFileKey(cw, 'platform/llmops/gateway.yaml', 'agent_tool_timeout_s', '30');
  WorldSim.patchFileKey(cw, 'platform/llmops/gateway.yaml', 'trace_context', 'w3c-traceparent');
  WorldSim.patchFileKey(cw, 'platform/llmops/gateway.yaml', 'eval_dataset_ref', 'pinned-hash');
  WorldSim.patchFileKey(cw, 'platform/llmops/gateway.yaml', 'judge_min_kappa', '0.7');
  WorldSim.patchFileKey(cw, 'platform/rag/retrieval.yaml', 'retrieval_mode', 'hybrid-bm25-vector');
  WorldSim.patchFileKey(cw, 'platform/rag/retrieval.yaml', 'reranker', 'cross-encoder');
  WorldSim.patchFileKey(cw, 'platform/rag/retrieval.yaml', 'index_sync', 'cdc');
  WorldSim.patchFileKey(cw, 'platform/rag/retrieval.yaml', 'embedding_model_pin', 'pinned-version');
  WorldSim.patchFileKey(cw, 'platform/rag/retrieval.yaml', 'acl_filter', 'pre-filter-tenant');
  WorldSim.patchFileKey(cw, 'platform/rag/retrieval.yaml', 'recall_at_k_min', '0.9');
  assert.equal(WorldSim.shipEra(cw, 'clean', { stateApi: State }).ok, true);

  // Clean Era 6 (Enterprise Reckoning)
  WorldSim.patchFileKey(cw, 'platform/ops/governance.yaml', 'min_replicas_night', '2');
  WorldSim.patchFileKey(cw, 'platform/ops/governance.yaml', 'cost_attribution', 'opencost');
  WorldSim.patchFileKey(cw, 'platform/ops/governance.yaml', 'page_burn_rule', '14.4x-1h-5m-or-6x-6h-30m');
  WorldSim.patchFileKey(cw, 'platform/ops/governance.yaml', 'ticket_burn_rule', '3x-24h-2h-or-1x-3d-6h');
  WorldSim.patchFileKey(cw, 'platform/ops/governance.yaml', 'weight_format', 'safetensors');
  WorldSim.patchFileKey(cw, 'platform/ops/governance.yaml', 'admission_policy', 'kyverno-cosign');
  WorldSim.patchFileKey(cw, 'platform/ops/governance.yaml', 'audit_retention_months', '6');
  WorldSim.patchFileKey(cw, 'platform/ops/governance.yaml', 'art25_provider_check', 'true');
  WorldSim.patchFileKey(cw, 'platform/ops/governance.yaml', 'quality_kpi', 'cost-per-successful-task');
  assert.equal(WorldSim.shipEra(cw, 'clean', { stateApi: State }).ok, true);

  // Clean Era 7 (03:14 War Room): capture tcpdump FIRST (check premature pod delete warning in a fresh temp clone), fix keepalive & 16 H100, run make rebuild-fresh
  WorldShell.exec(cw, 'tcpdump');
  assert.ok(cw.evidence.some((e) => e.id === 'ev-tcpdump-rst'));
  WorldSim.patchFileKey(cw, 'platform/gateway/timeouts.yaml', 'gateway_idle_timeout_sec', '4');
  WorldSim.patchFileKey(cw, 'platform/gateway/timeouts.yaml', 'regression_test_10s', 'true');
  WorldSim.patchFileKey(cw, 'platform/gateway/timeouts.yaml', 'staff_70b_h100_count', '16');
  const rebuildRes = WorldShell.exec(cw, 'make rebuild-fresh');
  assert.ok(rebuildRes.output.some((l) => l.includes('fresh_account_rebuilt: true')));
  const finalShip = WorldSim.shipEra(cw, 'clean', { stateApi: State });
  assert.equal(finalShip.ok, true);
  assert.equal(finalShip.endingId, 'staff-architect');
  assert.equal(State.getCareerTitle(), 'Staff AI Platform Engineer', 'Clean Eras 1-7 with high trust climb to Staff (F05 boundary rule)');

  // Verify Era 7 premature pod delete destroys evidence on an uncaptured world
  const ew = WorldSim.createDefaultWorld();
  ew.started = true;
  ew.eraIdx = 7;
  WorldShell.exec(ew, 'kubectl delete pod proxy');
  assert.equal(ew.evidenceDestroyed, true);

  // Verify 11-lecture knowledge exists inside world runbooks/defaults/eras
  const worldBlob = JSON.stringify(WORLD_DATA).toLowerCase();
  for (const tok of [
    'wsl2', '65536', '137', 'startupprobe', 'keda', 'gateway api', 'cilium',
    '128 kib', '320 kib', '2.22', '1,728', 'sm_active', 'xid 79', 'llm-d',
    'modelcar', 'kueue', '54', '13.6', 'mlflow', '686', '400ms', 'mcp',
    'opencost', '14.4x', '6x', '3x', 'safetensors', 'art. 26(6)', 'art. 25',
    'econnreset', '16 h100'
  ]) {
    assert.ok(worldBlob.includes(tok), `Playable world data missing curriculum token: ${tok}`);
  }

  // Verify articulated walking kinematics for NPCs and player + stub 2D canvas frame execution
  const actors = WorldNpcs.createActors();
  assert.equal(actors.maya.facing, 'down');
  assert.equal(actors.maya.walkCycle, 0);
  assert.equal(actors.maya.isMoving, false);
  const mayaStartX = actors.maya.x;
  const moveW = WorldSim.createDefaultWorld();
  moveW.started = true;
  moveW.metrics = WorldSim.evaluateWorld(moveW);
  for (let st = 0; st < 8; st++) {
    WorldNpcs.updateActors(actors, moveW, 0.05, ['maya', 'priya', 'lukas']);
  }
  assert.notEqual(actors.maya.x, mayaStartX, 'NPC patrol must advance x position');
  assert.ok(actors.maya.walkCycle > 0, 'NPC patrol must advance walkCycle > 0');
  assert.ok(['left', 'right', 'up', 'down'].includes(actors.maya.facing));

  const stubCtx = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', font: '', textAlign: 'left', globalAlpha: 1,
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, setTransform() {}, setLineDash() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, arc() {}, ellipse() {},
    fillRect() {}, strokeRect() {}, rect() {}, roundRect() {}, fill() {}, stroke() {},
    measureText(s) { return { width: String(s || '').length * 6 }; },
    fillText() {}
  };
  const stubCanvas = { width: 960, height: 580, getContext() { return stubCtx; } };
  const startPlayerX = moveW.playerPos.x;
  WorldCanvas.setKey('KeyD', true);
  WorldCanvas.frame(stubCanvas, moveW, 0.05);
  WorldCanvas.frame(stubCanvas, moveW, 0.05);
  const dbg = WorldCanvas.getDebugState(moveW);
  WorldCanvas.setKey('KeyD', false);
  assert.ok(moveW.playerPos.x > startPlayerX, 'Holding KeyD during WorldCanvas.frame must move player right');
  assert.equal(dbg.playerAnim.facing, 'right');
  assert.ok(dbg.playerAnim.walkCycle > 0, 'Walking must advance playerAnim.walkCycle > 0');
  assert.equal(dbg.playerAnim.isMoving, true);

  // Verify WorldView pause toggle + walking auto-closes NPC dialog + prevents page scroll
  require(path.join(ROOT, 'js/keep-typing.js'));
  const WorldView = require(path.join(ROOT, 'js/views/world.js'));
  const stNow = State.get();
  stNow.world = WorldSim.createDefaultWorld();
  stNow.world.started = true;
  stNow.world.simSpeed = 1;
  assert.equal(WorldView.handleAction('world-toggle-pause'), true);
  assert.equal(stNow.world.simSpeed, 0, 'Pause toggle must switch simSpeed 1 -> 0');
  assert.equal(WorldView.handleAction('world-toggle-pause'), true);
  assert.equal(stNow.world.simSpeed, 1, 'Pause toggle must switch simSpeed 0 -> 1');

  stNow.world.activeStation = 'npc:maya';
  let prevented = false;
  const handled = WorldView.handleKeyDown({ code: 'KeyD', key: 'd', preventDefault() { prevented = true; } });
  WorldView.handleKeyUp({ code: 'KeyD' });
  assert.equal(handled, true, 'KeyD while NPC dialog open must be handled cleanly');
  assert.equal(prevented, true, 'KeyD while walking/closing NPC dialog must prevent default browser scroll');
  assert.equal(stNow.world.activeStation, null, 'Walking with KeyD must auto-close open NPC talking dialog');

  // Verify interactive NPC Q&A engine (quick questions, greeting, tech lookup, sizing math, file inspection, EU AI Act, fallback)
  stNow.world.metrics = WorldSim.evaluateWorld(stNow.world);
  assert.ok(WorldNpcs.getSuggestedQuestions(stNow.world, 'maya').length >= 3, 'NPC must provide >= 3 contextual quick questions');
  const qGreet = WorldNpcs.buildInteractiveReply(stNow.world, 'maya', 'hi');
  assert.ok(qGreet.text.includes('Maya Lin'), 'Greeting should introduce teammate in character');
  const q137 = WorldNpcs.buildInteractiveReply(stNow.world, 'maya', 'what is exit 137?');
  assert.ok(q137.text.includes('137') && (q137.text.includes('OOM') || q137.text.includes('SIGKILL')), 'Exit 137 query must explain OOM/SIGKILL');
  const q70b = WorldNpcs.buildInteractiveReply(stNow.world, 'priya', 'how many H100s for 70B?');
  assert.ok(q70b.text.includes('16'), '70B sizing question must answer 16 H100s');
  const qMk = WorldNpcs.buildInteractiveReply(stNow.world, 'maya', 'what is wrong in Makefile?');
  assert.ok(qMk.action && qMk.action.file === 'Makefile' && qMk.text.includes('Makefile'), 'File inspection must cite live Makefile state');
  const qEu = WorldNpcs.buildInteractiveReply(stNow.world, 'lukas', 'what is EU AI Act?');
  assert.ok(qEu.text.includes('26') && qEu.text.includes('6'), 'EU AI Act question must cite Art. 26(6) / 6 months');
  const qFb = WorldNpcs.buildInteractiveReply(stNow.world, 'maya', 'xyzzy banana');
  assert.equal(qFb.topicKey, null, 'Off-topic input should trigger conversational fallback');
  assert.notEqual(qFb.text, q137.text);

  // Verify Era missionPurpose & per-issue symptom/why across all 5 Eras + Why-First NPC replies
  WORLD_DATA.WORLD_ERAS.forEach((era) => {
    assert.ok(era.missionPurpose && era.missionPurpose.length > 20, `Era ${era.num} missing missionPurpose`);
  });
  for (let ei = 1; ei <= 5; ei++) {
    const tmpW = WorldSim.createDefaultWorld();
    tmpW.eraIdx = ei;
    const ev = WorldSim.evaluateWorld(tmpW);
    assert.ok(ev.issues.length > 0);
    ev.issues.forEach((it) => {
      assert.ok(it.symptom && it.symptom.length > 10, `Issue ${it.id} missing symptom`);
      assert.ok(it.why && it.why.length > 15 && it.why !== it.detail, `Issue ${it.id} missing why distinct from detail`);
    });
  }
  const qTask = WorldNpcs.buildInteractiveReply(stNow.world, 'maya', 'What is this task for?');
  assert.ok(qTask.text.includes(WORLD_DATA.WORLD_ERAS[1].missionPurpose), 'Mission query must return Era missionPurpose');
  const qWhyIssue = WorldNpcs.buildInteractiveReply(stNow.world, 'maya', 'Why does Cluster rebuild not scripted matter?');
  assert.ok(qWhyIssue.text.includes('Why this matters:') && qWhyIssue.text.includes('reproducible'), 'Issue why query must explain why before fix');

  // Verify logical corridor waypoint graph never intersects any station & NPC pauses facing player when chatting
  const wps = WorldNpcs.FLOOR_WAYPOINTS;
  const edges = WorldNpcs.WAYPOINT_EDGES;
  edges.forEach(([aId, bId]) => {
    const a = wps[aId];
    const b = wps[bId];
    assert.ok(a && b, `Missing waypoint for edge ${aId}<->${bId}`);
    for (let s = 0; s <= 20; s++) {
      const t = s / 20;
      const px = a.x + (b.x - a.x) * t;
      const py = a.y + (b.y - a.y) * t;
      WorldCanvas.STATIONS.forEach((stBox) => {
        const inside = px > stBox.x && px < stBox.x + stBox.w && py > stBox.y && py < stBox.y + stBox.h;
        assert.equal(inside, false, `Corridor edge ${aId}<->${bId} collided with station ${stBox.id} at (${px}, ${py})`);
      });
    }
  });
  const wpPath = WorldNpcs.findWaypointPath('maya_south', 'espresso');
  assert.ok(wpPath.length >= 4 && wpPath[0] === 'maya_south' && wpPath[wpPath.length - 1] === 'espresso', 'BFS path must connect floor corridors end-to-end');

  const talkActors = WorldNpcs.createActors();
  const talkW = WorldSim.createDefaultWorld();
  talkW.started = true;
  talkW.activeStation = 'npc:maya';
  talkW.playerPos = { x: talkActors.maya.x + 80, y: talkActors.maya.y };
  const talkBeforeX = talkActors.maya.x;
  WorldNpcs.updateActors(talkActors, talkW, 0.1, ['maya', 'priya', 'lukas']);
  assert.equal(talkActors.maya.isMoving, false, 'NPC must hold still while conversing with player');
  assert.equal(talkActors.maya.x, talkBeforeX, 'NPC must not walk away mid-conversation');
  assert.equal(talkActors.maya.facing, 'right', 'NPC must turn to face player during conversation');
});

// 23. Hands-on 3 A.M. Pager War Room labs coverage & grading engine
check('PagerLabs covers all 31 incidents with hands-on terminal, diagnosis, patch, and prevention checks', () => {
  const bt = String.fromCharCode(96);
  for (const inc of INCIDENTS) {
    const lab = PagerLabs.getLab(inc.id);
    assert.ok(lab, `Missing PagerLab entry for ${inc.id}`);
    assert.ok(Array.isArray(lab.causeKeywordGroups) && lab.causeKeywordGroups.length >= 2, `Need >=2 causeKeywordGroups in ${inc.id}`);
    assert.ok(Array.isArray(lab.controls) && lab.controls.length >= 3, `Need >=3 controls in ${inc.id}`);
    assert.ok(lab.controls.some((c) => c.isTarget), `Missing target control in ${inc.id}`);
    assert.ok(lab.controls.some((c) => !c.isTarget), `Missing decoy/unrelated control in ${inc.id}`);
    assert.ok(Array.isArray(lab.recoveredMetrics) && lab.recoveredMetrics.length === inc.metricsSnapshot.length, `Recovered metrics mismatch in ${inc.id}`);
    assert.ok(lab.verifyCmd && lab.verifyOutput, `Missing verifyCmd/verifyOutput in ${inc.id}`);
    assert.equal(lab.verifyOutput.includes(bt), false, `Raw backtick in verifyOutput for ${inc.id}`);
    assert.ok(Array.isArray(lab.preventionItems) && lab.preventionItems.length === 5, `Need 5 preventionItems in ${inc.id}`);
    assert.equal(lab.preventionItems.filter((p) => p.good).length, 3, `Need 3 good preventionItems in ${inc.id}`);
    assert.equal(lab.preventionItems.filter((p) => !p.good).length, 2, `Need 2 bad preventionItems in ${inc.id}`);
    lab.preventionItems.forEach((p) => {
      assert.equal(p.text.includes(bt), false, `Raw backtick in prevention item ${p.id}`);
    });
  }

  const d1 = INCIDENTS[0];
  const l1 = PagerLabs.getLab(d1.id);
  assert.equal(PagerLabs.matchCommand(d1, 'describe pod').kind, 'matched');
  assert.equal(PagerLabs.evaluateDiagnosis(d1, l1, 'cgroup memory.max 2Gi killed process exit code 137').ok, true);
  assert.equal(PagerLabs.evaluateDiagnosis(d1, l1, 'something is slow').ok, false);
  const cleanPatch = PagerLabs.evaluatePatch(l1, { memory_limit: '6Gi', disable_probes: false, base_image: 'python:3.12-slim', reboot_worker: false });
  assert.equal(cleanPatch.fixed, true);
  assert.equal(cleanPatch.cleanSingleFix, true);
  const shotgunPatch = PagerLabs.evaluatePatch(l1, { memory_limit: '6Gi', disable_probes: true, base_image: 'python:3.12-slim', reboot_worker: false });
  assert.equal(shotgunPatch.fixed, true);
  assert.equal(shotgunPatch.cleanSingleFix, false);
  const prevOk = PagerLabs.evaluatePrevention(l1, l1.preventionItems.filter((p) => p.good).map((p) => p.id), 'Run describe pod, check memory.events, raise limit carefully.');
  assert.equal(prevOk.pts, 2);
});

// 24. Guided Era 1 Fixes & Live Floor Integration
check('Guided Fixes resolve all 9 Era-1 issues, and secondary drills reward live Floor', () => {
  // Verify every Era-1 issue has a valid Guided Fix that resolves it cleanly when patched
  const freshW = WorldSim.createDefaultWorld();
  const baseEval = WorldSim.evaluateWorld(freshW);
  assert.equal(baseEval.issues.length, 9);
  baseEval.issues.forEach((it) => {
    const gf = BeginnerGuide.getGuidedFix(it.id);
    assert.ok(gf, `Missing Guided Fix for Era-1 issue ${it.id}`);
    WorldSim.patchFileKey(freshW, gf.file, gf.key, gf.value);
    (gf.extraPatches || []).forEach((ep) => WorldSim.patchFileKey(freshW, gf.file, ep.key, ep.value));
  });
  const afterGuided = WorldSim.evaluateWorld(freshW);
  assert.equal(afterGuided.issues.length, 0, 'Applying all Guided Fixes should resolve all 9 Era-1 issues');

  // Verify all 5 Era integration specs point to real Blueprints, Modules, and Incidents
  BeginnerGuide.ERA_INTEGRATION.forEach((sp) => {
    assert.ok(BLUEPRINTS.some((b) => b.id === sp.blueprintId), `Invalid blueprintId ${sp.blueprintId}`);
    sp.moduleIds.forEach((mId) => assert.ok(MODULES.some((m) => m.id === mId), `Invalid moduleId ${mId}`));
    sp.incidentIds.forEach((iId) => assert.ok(INCIDENTS.some((inc) => inc.id === iId), `Invalid incidentId ${iId}`));
  });

  // Verify Beginner Safe Mode prevents errorBudget burn in Era 1
  State.resetAll();
  const safeSt = State.get();
  safeSt.world.started = true;
  safeSt.world.beginnerSafeMode = true;
  safeSt.errorBudget = 100;
  WorldSim.tick(safeSt.world, 0.1, { stateApi: State });
  assert.equal(safeSt.errorBudget, 100, 'Beginner Safe Mode must protect errorBudget during orientation');

  // Verify live Blueprint (-10% spend) and War Room Pager (+budget, fault clear) integration
  const wBeforeBurn = WorldSim.evaluateWorld(safeSt.world).monthlyBurnEur;
  const devonBefore = safeSt.profile.npcTrust.devon;
  State.recordBlueprintResult('bp-capstone-repo', 92);
  assert.ok(safeSt.world.metrics.blueprintBonusActive, 'Blueprint completion must activate blueprintBonusActive');
  assert.equal(safeSt.world.metrics.monthlyBurnEur, Math.round(wBeforeBurn * 0.9), 'Blueprint must reduce monthlyBurnEur by 10%');
  assert.equal(safeSt.profile.npcTrust.devon, devonBefore, 'Blueprint is a Practice Drill: no trust change (F05)');

  safeSt.world.activeFaults = [{ id: 'fault-test', title: 'Test Chaos Fault', ownerNpc: 'maya' }];
  safeSt.errorBudget = 50;
  State.recordIncidentResult('inc-drill-01', 10, false);
  assert.equal(safeSt.world.activeFaults.length, 0, 'Mastering Pager Lab (>=8/10) must clear 1 active fault');
  assert.ok(safeSt.errorBudget >= 65, 'Mastering Pager Lab must restore +15% error budget live');
});

// 25. Customizable Keybind Settings persistence, collision swap & presets
check('Keybind Settings persist in prefs, swap colliding keys, apply presets, and format labels', () => {
  State.resetAll();
  const defKb = State.getKeybinds();
  assert.equal(defKb.moveUp, 'KeyW');
  assert.equal(defKb.interact, 'KeyE');
  assert.equal(defKb.phone, 'KeyP');
  assert.equal(defKb.pause, 'Space');
  assert.equal(defKb.codex, 'Slash');

  // Rebinding interact to KeyP should automatically swap phone to KeyE (no duplicate bindings)
  State.setKeybind('interact', 'KeyP');
  const swapped = State.getKeybinds();
  assert.equal(swapped.interact, 'KeyP');
  assert.equal(swapped.phone, 'KeyE');

  // AZERTY preset + IJKL preset + Reset
  State.applyKeybindPreset('zqsd');
  assert.equal(State.getKeybinds().moveUp, 'KeyZ');
  assert.equal(State.getKeybinds().moveLeft, 'KeyQ');
  State.applyKeybindPreset('ijkl');
  assert.equal(State.getKeybinds().moveUp, 'KeyI');
  assert.equal(State.getKeybinds().moveRight, 'KeyL');

  // Save export/import must preserve custom keybinds
  const exported = State.exportSave();
  State.resetKeybinds();
  assert.equal(State.getKeybinds().moveUp, 'KeyW');
  State.importSave(exported);
  assert.equal(State.getKeybinds().moveUp, 'KeyI');
  assert.equal(State.formatKeyCode('Space'), 'SPACE');
  assert.equal(State.formatKeyCode('KeyW'), 'W');
  assert.equal(State.formatKeyCode('Slash'), '/');

  State.resetKeybinds();
  assert.equal(State.getKeybinds().interact, 'KeyE');
});

// 26. Stage 0 Ground Zero: empty walkable loft, build every component from scratch, graduate into Era 1
check('Era 0 Ground Zero starts bare, chalks 5 Foundations mission-by-mission, tests live failures, and populates the Persistent Stack', () => {
  const bt = String.fromCharCode(96);
  const WorldView = require(path.join(ROOT, 'js/views/world.js'));
  const PhoneView = require(path.join(ROOT, 'js/views/phone.js'));
  const comps = BeginnerGuide.STAGE0_COMPONENTS;
  assert.equal(comps.length, 5);
  assert.equal(comps.reduce((acc, c) => acc + c.steps.length, 0), 26, 'Era 0 must have 26 authentic steps across 5 Foundations');
  comps.forEach((c, i) => {
    assert.ok(c.steps.length >= 4 && c.steps.length <= 6, `Foundation ${c.id} needs 4-6 steps`);
    const prose = JSON.stringify(c);
    assert.equal(prose.includes(bt), false, `Backtick in Era 0 foundation ${c.id}`);
    const standInside = comps.some((o) => c.standX > o.x && c.standX < o.x + o.w && c.standY > o.y && c.standY < o.y + o.h);
    assert.equal(standInside, false, `Stand point of ${c.id} must be outside every foundation`);
    const mayaInside = 292 > c.x && 292 < c.x + c.w && 470 > c.y && 470 < c.y + c.h;
    assert.equal(mayaInside, false, `Maya mentor spot must not overlap ${c.id}`);
    comps.slice(i + 1).forEach((o) => {
      const overlap = c.x < o.x + o.w && c.x + c.w > o.x && c.y < o.y + o.h && c.y + c.h > o.y;
      assert.equal(overlap, false, `Foundations ${c.id} and ${o.id} overlap`);
    });
  });

  State.resetAll();
  const st26 = State.get();
  WorldView.handleAction('world-start-beginner');
  const w26 = st26.world;
  assert.equal(w26.started, true);
  assert.equal(w26.eraIdx, 0, 'Beginner start must enter Era 0');
  assert.equal(w26.activeStation, null, 'Era 0 must be a walkable floor, not a panel');
  assert.equal(WorldCanvas.getActiveStations(w26).length, 0, 'Bare concrete floor must start with 0 chalked foundations before arrival brief');
  assert.equal(BeginnerGuide.getStage0Progress(w26).builtCount, 0, 'Loft must start empty');

  // Era 0 never burns error budget
  st26.errorBudget = 100;
  WorldSim.tick(w26, 0.1, { stateApi: State });
  assert.equal(st26.errorBudget, 100);

  // Maya answers beginner questions with a walk target
  assert.equal(WorldNpcs.getSuggestedQuestions(w26, 'maya').length, 4);
  const dockerReply = WorldNpcs.buildInteractiveReply(w26, 'maya', 'What is Docker and why do we need it?');
  assert.ok(dockerReply.action && dockerReply.action.station === 's0-docker', 'Maya must point at the Docker foundation');
  assert.equal(dockerReply.text.includes('immutable image'), true);

  // Live cause-and-effect tests fail realistically before initialization
  assert.equal(BeginnerGuide.runStage0LiveTest(w26, 's0-git').state, 'fail');
  assert.equal(BeginnerGuide.runStage0LiveTest(w26, 's0-k8s-cp').state, 'fail');
  assert.equal(BeginnerGuide.runStage0LiveTest(w26, 's0-gateway').state, 'fail');

  comps.forEach((c) => {
    for (let i = 0; i < c.steps.length; i++) {
      assert.equal(BeginnerGuide.initStage0Step(w26, c.id, i).ok, true);
    }
  });
  assert.equal(BeginnerGuide.getStage0Progress(w26).allBuilt, true);
  assert.equal(w26.k8sInitStage, 4);
  assert.equal(w26.bootcampLessons.kubernetes, true);
  assert.equal(BeginnerGuide.runStage0LiveTest(w26, 's0-gateway').ok, true);

  const xpBefore = st26.xp;
  WorldView.handleAction('world-academy-finish');
  assert.equal(w26.eraIdx, 1);
  assert.equal(w26.bootcampDone, true);
  assert.ok(st26.xp >= xpBefore + 120, 'Graduation must award 120 XP');
  assert.equal(WorldCanvas.getActiveStations(w26).length, 5);

  // Persistent Stack continuity: Era 0 choices carry into Era 1, while production hardening remains active
  const e1AfterEra0 = WorldSim.evaluateWorld(w26);
  const issueIds = e1AfterEra0.issues.map((i) => i.id);
  assert.equal(issueIds.includes('e1-make'), false, 'Makefile REBUILD_CMD must carry from Era 0');
  assert.equal(issueIds.includes('e1-vm'), false, 'CLOUD_VM=full-vm must carry from Era 0');
  assert.equal(issueIds.includes('e1-nonroot'), true, 'Production hardening (non-root) must surface in Era 1');
  w26.eraIdx = 2;
  const e2AfterEra0 = WorldSim.evaluateWorld(w26);
  assert.equal(e2AfterEra0.issues.some((i) => i.id === 'e1-startup'), true, 'Production hardening (startupProbe) must surface in Era 2');
  assert.equal(e2AfterEra0.issues.some((i) => i.id === 'e1-gwapi'), false, 'gateway-api must carry from Era 0 into Era 2');
  w26.eraIdx = 1;

  // Revisiting Era 0 from Phone Timeline snapshots current Era without losing progress
  PhoneView.handleAction('phone-open-era0');
  assert.equal(w26.eraIdx, 0);
  assert.ok(w26.timelineNodes.some((n) => n.eraIdx === 1), 'Revisit Era 0 must snapshot current Era on Timeline');

  BeginnerGuide.resetStage0Build(w26);
  assert.equal(BeginnerGuide.getStage0Progress(w26).builtCount, 0);

  // Verify Era 0 story beats, arriving teammates, pattern-only type/edit steps & mission/inbox gating
  const beats = BeginnerGuide.STAGE0_STORY_BEATS;
  assert.equal(Object.keys(beats).length, 6);
  assert.equal(beats.arrival.lines[0].text.includes('Kestrel AI Berlin'), true);
  Object.keys(beats).forEach((bk) => {
    assert.equal(JSON.stringify(beats[bk]).includes(bt), false, `Backtick in beat ${bk}`);
  });
  Object.keys(BeginnerGuide.STAGE0_NPC_SPOTS).forEach((nid) => {
    const sp = BeginnerGuide.STAGE0_NPC_SPOTS[nid];
    comps.forEach((c) => {
      const hit = sp.x > c.x && sp.x < c.x + c.w && sp.y > c.y && sp.y < c.y + c.h;
      assert.equal(hit, false, `Era 0 NPC ${nid} spot overlaps ${c.id}`);
    });
  });

  // All 15 steps must be terminal, file, or prompt with pattern, anatomy & hint
  comps.forEach((c) => {
    c.steps.forEach((s, idx) => {
      const sp = s.interactive;
      assert.ok(sp && ['terminal', 'file', 'prompt'].includes(sp.type), `Step ${c.id}[${idx}] must be terminal, file, or prompt`);
      assert.ok(sp.pattern && sp.hint && Array.isArray(sp.anatomy), `Step ${c.id}[${idx}] must expose pattern, anatomy, and hint`);
    });
  });

  State.resetAll();
  const stInt = State.get();
  WorldView.handleAction('world-start-beginner');
  const wInt = stInt.world;
  assert.equal(wInt.stage0ActiveBeat, 'arrival');
  assert.equal(wInt.missions.length, 0, 'Missions must start empty until given by an NPC');
  assert.deepEqual(BeginnerGuide.getStage0ActiveNpcIds(wInt), ['maya']);
  assert.deepEqual(BeginnerGuide.getUnlockedStage0Ids(wInt), [], 'No foundations chalked until Maya gives Mission 1');

  // Recording story beat line stores in both npcHistory and dialogInbox (deduplicated)
  WorldNpcs.recordStoryBeatLine(wInt, beats.arrival, 0, 'Alex');
  WorldNpcs.recordStoryBeatLine(wInt, beats.arrival, 0, 'Alex');
  assert.equal(wInt.npcHistory.maya.length, 1);
  assert.equal(wInt.dialogInbox.length, 1);

  WorldView.handleAction('world-s0-beat-next');
  assert.equal(wInt.stage0BeatLine, 1);
  WorldView.handleAction('world-s0-beat-dismiss');
  assert.equal(wInt.stage0ActiveBeat, null);
  assert.equal(wInt.missions.length, 1, 'Finishing arrival brief grants ONLY Mission 1');
  assert.equal(wInt.missions[0].padId, 's0-git');
  assert.deepEqual(BeginnerGuide.getUnlockedStage0Ids(wInt), ['s0-git'], 'Mission 1 chalks Foundation 1 onto the floor');

  // Free terminal exploration & broken file edits give diagnostic feedback without passing
  assert.equal(BeginnerGuide.evaluateStage0Interaction(wInt, 's0-git', 0, { cmd: 'ls' }).infoOnly, true);
  assert.equal(BeginnerGuide.evaluateStage0Interaction(wInt, 's0-git', 1, { text: 'REBUILD_CMD=manual' }).ok, false);
  assert.equal(BeginnerGuide.evaluateStage0Interaction(wInt, 's0-docker', 0, { text: 'BASE_IMAGE=none' }).ok, false);
  assert.equal(BeginnerGuide.evaluateStage0Interaction(wInt, 's0-k8s-worker', 0, { text: 'cloud_vm: container-only\ngpu_driver_enabled: false' }).ok, false);

  // Flexible order in Foundation 4: kubectl apply before kubeadm join puts pod in Pending, then join promotes it to Running!
  assert.equal(BeginnerGuide.evaluateStage0Interaction(wInt, 's0-k8s-worker', 0, { text: 'cloud_vm: full-vm\ngpu_driver_enabled: true' }).ok, true);
  assert.equal(BeginnerGuide.evaluateStage0Interaction(wInt, 's0-k8s-worker', 2, { cmd: 'kubectl apply -f platform/k8s/nvidia-device-plugin.yaml' }).ok, true);
  assert.equal(BeginnerGuide.evaluateStage0Interaction(wInt, 's0-k8s-worker', 3, { cmd: 'kubectl apply -f platform/k8s/vllm-server.yaml' }).ok, true);
  const pendRes = BeginnerGuide.evaluateStage0Interaction(wInt, 's0-k8s-worker', 4, { cmd: 'kubectl apply -f platform/k8s/deployment.yaml' });
  assert.equal(pendRes.pendingPod, true);
  const joinRes = BeginnerGuide.evaluateStage0Interaction(wInt, 's0-k8s-worker', 1, { cmd: 'kubeadm join 10.0.0.1:6443 --token kestrel' });
  assert.equal(joinRes.ok, true);
  assert.equal(joinRes.promotedPending, true);
  assert.equal(BeginnerGuide.evaluateStage0Interaction(wInt, 's0-k8s-worker', 5, { cmd: 'kubectl logs deploy/llm-proxy' }).ok, true);
  assert.equal(wInt.academyBuild['s0-k8s-worker'].built, true, 'Completing worker steps must mark Foundation 4 built');

  // Authentic failure modes when skipping real-world prerequisites
  assert.equal(WorldShell.run(wInt, 's0-docker', 'docker build -t kestrel/proxy:v1 .').ok, false, 'Docker build must fail when Engine is stopped');
  assert.equal(WorldShell.run(wInt, 's0-k8s-cp', 'kubectl get nodes').ok, false, 'kubectl must fail before kubeadm init');

  // Valid 26-step commands & edited files pass remaining foundations, unlock all 5 teammates, and echo curl -N prompt
  const validInputs = {
    's0-git': [
      { cmd: 'gh repo create kestrel-ai' },
      { cmd: 'git init' },
      { text: 'REBUILD_CMD=make-down-up' },
      { cmd: 'git commit -m "init base"' },
      { cmd: 'git push -u origin main' }
    ],
    's0-docker': [
      { cmd: 'dockerd' },
      { text: 'FROM python:3.12-slim\nCMD ["uvicorn","main:app","--port","8000"]' },
      { cmd: 'docker build -t kestrel/proxy:v1 .' },
      { cmd: 'docker run -d -p 8000:8000 kestrel/proxy:v1' },
      { cmd: 'curl http://localhost:8000/health' },
      { cmd: 'docker push ghcr.io/kestrel/proxy:v1' }
    ],
    's0-k8s-cp': [
      { cmd: 'kubeadm init' },
      { cmd: 'cp /etc/kubernetes/admin.conf ~/.kube/config' },
      { cmd: 'kubectl get nodes' },
      { cmd: 'cilium install' },
      { cmd: 'kubectl get nodes' }
    ],
    's0-gateway': [
      { text: 'ingress: gateway-api\nroute_target: llm-proxy' },
      { prompt: 'Hello Kestrel Base!' },
      { cmd: 'curl http://kestrel-gw/metrics' },
      { cmd: 'make verify' }
    ]
  };
  // Stage before commit in s0-git
  wInt.s0ToolState = { gitStaged: true };
  ['s0-git', 's0-docker', 's0-k8s-cp', 's0-gateway'].forEach((pid) => {
    validInputs[pid].forEach((inp, idx) => {
      const r = BeginnerGuide.evaluateStage0Interaction(wInt, pid, idx, inp);
      assert.equal(r.ok, true, `Expected ${pid} step ${idx} to pass`);
      if (pid === 's0-gateway' && idx === 1) {
        assert.ok(r.customOutput && r.customOutput.includes('Hello Kestrel Base!'), 'Prompt test must echo user prompt');
      }
    });
  });
  assert.equal(BeginnerGuide.getStage0ActiveNpcIds(wInt).length, 5, 'All 5 teammates must arrive by Foundation 5');
  assert.equal(wInt.stage0ActiveBeat, 'after-s0-gateway');

  // Verify pure terminal WorldShell.run + GUI init (triggerStage0ToolInit) + git add enforcement
  State.resetAll();
  const wTerm = State.get().world;
  WorldView.handleAction('world-start-beginner');
  assert.equal(WorldShell.run(wTerm, 's0-git', 'test').ok, false);
  assert.equal(BeginnerGuide.triggerStage0ToolInit(wTerm, 's0-git', 'git-repo').ok, true);
  assert.equal(WorldShell.run(wTerm, 's0-git', 'git init').ok, true);
  assert.equal(WorldShell.run(wTerm, 's0-git', 'cat Makefile').infoOnly, true);
  assert.equal(WorldShell.run(wTerm, 's0-git', 'set Makefile REBUILD_CMD make-down-up').ok, true);
  assert.equal(WorldShell.run(wTerm, 's0-git', 'git commit -m "base"').ok, false, 'git commit must fail before git add .');
  assert.equal(WorldShell.run(wTerm, 's0-git', 'git add .').infoOnly, true);
  assert.equal(WorldShell.run(wTerm, 's0-git', 'git commit -m "base"').ok, true);
  assert.equal(WorldShell.run(wTerm, 's0-git', 'git push -u origin main').ok, true);
  assert.equal(wTerm.academyBuild['s0-git'].built, true, 'Pure terminal + GUI flow must build Foundation 1');
  assert.ok(WorldShell.autocomplete('set D', wTerm, 's0-docker').includes('set Dockerfile'));

  // Verify Era 1-5 Working Tree vs Live Cluster deploy loop in WorldShell
  const wSh = WorldSim.createDefaultWorld();
  wSh.started = true;
  wSh.eraIdx = 1;
  assert.ok(WorldShell.autocomplete('set Makefile ', wSh).includes('set Makefile REBUILD_CMD'));
  const setSh = WorldShell.exec(wSh, 'set Makefile REBUILD_CMD make-down-up');
  assert.equal(setSh.stateChanged, true);
  assert.equal(WorldSim.parseKeyValues(wSh.workingFiles['Makefile']).REBUILD_CMD, 'make-down-up');
  assert.notEqual(WorldSim.parseKeyValues(wSh.files['Makefile']).REBUILD_CMD, 'make-down-up', 'set must edit Working Tree without mutating Live Cluster yet');
  assert.equal(WorldShell.exec(wSh, 'kubectl apply -f Makefile').stateChanged, true);
  assert.equal(WorldSim.parseKeyValues(wSh.files['Makefile']).REBUILD_CMD, 'make-down-up', 'kubectl apply must promote Working Tree to Live Cluster');

  // Dockerfile edits ship as docker build + docker push + an image: digest bump in deployment.yaml (F13)
  WorldShell.exec(wSh, 'echo "RUN_USER=10001" >> apps/proxy/Dockerfile');
  assert.equal(WorldSim.parseKeyValues(wSh.workingFiles['apps/proxy/Dockerfile']).RUN_USER, '10001');
  assert.equal(WorldShell.exec(wSh, 'kubectl apply -f .').stateChanged, false, 'a Dockerfile edit alone changes nothing live');
  assert.equal(WorldShell.exec(wSh, 'docker build -t ghcr.io/kestrel/proxy:v2 .').stateChanged, true);
  assert.equal(WorldShell.exec(wSh, 'docker push ghcr.io/kestrel/proxy:v2').stateChanged, true);
  WorldShell.exec(wSh, 'set platform/k8s/deployment.yaml image ' + wSh.deployState.lastPushedRef);
  assert.equal(WorldShell.exec(wSh, 'kubectl apply -f .').stateChanged, true);
  assert.equal(WorldSim.parseKeyValues(wSh.files['apps/proxy/Dockerfile']).RUN_USER, '10001');

  // Argo CD GitOps auto-sync via git add -> git commit -> git push
  // Argo CD runs only once gitops_sync: argocd is in origin/main and on the cluster (F13)
  WorldShell.exec(wSh, 'set platform/k8s/deployment.yaml gitops_sync argocd');
  WorldShell.exec(wSh, 'git add . && git commit -m "argo" && git push && kubectl apply -f platform/k8s/deployment.yaml');
  assert.equal(WorldSim.isArgoActive(wSh), true);
  WorldShell.exec(wSh, 'set Makefile BILLING_ALERT_EUR 50');
  assert.equal(WorldShell.exec(wSh, 'git commit -m "billing"').stateChanged, false, 'git commit before git add must fail');
  assert.equal(WorldShell.exec(wSh, 'git add .').stateChanged, true);
  assert.equal(WorldShell.exec(wSh, 'git commit -m "billing"').stateChanged, true);
  const pushSync = WorldShell.exec(wSh, 'git push');
  assert.equal(pushSync.stateChanged, true);
  assert.equal(WorldSim.parseKeyValues(wSh.files['Makefile']).BILLING_ALERT_EUR, '50', 'git push with Argo CD must auto-sync to Live Cluster');
});

// 27. Proactive NPCs walk up to the player and speak automatically on errors & regressions
check('Proactive NPCs approach player and trigger automatic dialogue on regressions and unfixed errors', () => {
  State.resetAll();
  const st27 = State.get();
  const w27 = st27.world;
  w27.started = true;
  w27.eraIdx = 1;
  w27.activeStation = null;
  w27.playerPos = { x: 210, y: 265 };

  // Resolve all Era-1 issues cleanly, then introduce a regression in Makefile
  Object.values(BeginnerGuide.GUIDED_FIXES).forEach((gf) => {
    WorldSim.patchFileKey(w27, gf.file, gf.key, gf.value);
    (gf.extraPatches || []).forEach((ep) => WorldSim.patchFileKey(w27, gf.file, ep.key, ep.value));
  });
  assert.equal(w27.metrics.criticalCount, 0);
  WorldSim.patchFileKey(w27, 'Makefile', 'REBUILD_CMD', 'manual');
  assert.ok(w27.interceptNpc && w27.interceptNpc.npcId === 'maya' && w27.interceptNpc.spoken === false, 'Regression must queue proactive NPC approach');

  const actors27 = WorldNpcs.createActors();
  actors27.maya.x = w27.playerPos.x + 25;
  actors27.maya.y = w27.playerPos.y;
  let spokenInc = null;
  WorldNpcs.updateActors(actors27, w27, 0.05, ['maya', 'priya', 'lukas'], {
    onNpcProactiveTalk(inc) {
      spokenInc = inc;
    }
  });
  assert.ok(spokenInc && spokenInc.npcId === 'maya' && w27.interceptNpc.spoken === true, 'Arriving NPC must speak automatically without user click');
  const msg = WorldNpcs.buildProactiveMessage(w27, spokenInc);
  assert.ok(msg && msg.text.includes('Makefile') && w27.npcHistory.maya.length >= 1);
  assert.ok(w27.dialogInbox.length >= 1 && w27.missions.some((m) => m.issueId === 'e1-make'), 'Proactive NPC must store speech in dialogInbox and grant mission');
});

// 28. Era 0 chalked Foundations are walkable, built hardware is solid, and player is never trapped inside a collider
check('Chalked Era 0 Foundations are walkable, built hardware is solid, and ensurePlayerUnstuck prevents trapping', () => {
  State.resetAll();
  const st28 = State.get();
  const w28 = st28.world;
  w28.started = true;
  w28.eraIdx = 0;
  w28.activeStation = null;
  w28.academyBuild = { 's0-git': { steps: [false, false, false], built: false } };
  WorldSim.grantMission(w28, BeginnerGuide.STAGE0_MISSIONS['s0-git']);
  const s0Git = BeginnerGuide.getStage0Component('s0-git');
  assert.ok(s0Git, 's0-git component must exist');

  // Chalked (unbuilt) pad under player's feet must remain walkable & [E]-interactable
  w28.playerPos = { x: 160, y: 154 };
  assert.equal(WorldCanvas.isStationSolid(s0Git, w28), false, 'Unbuilt chalked Foundation must be walkable');
  const nearChalk = WorldCanvas.findNearestTarget(w28);
  assert.ok(nearChalk && nearChalk.id === 's0-git', 'Standing on chalked Foundation must still allow [E] interaction');
  const mockCanvas = { width: 960, height: 540, getContext() { return null; } };
  WorldCanvas.clearKeys();
  WorldCanvas.setKey('KeyD', true);
  WorldCanvas.frame(mockCanvas, w28, 0.05, {});
  WorldCanvas.clearKeys();
  assert.ok(w28.playerPos.x > 160, 'Player standing on unbuilt chalked Foundation must walk freely');

  // Once built into solid hardware while player stands inside its footprint, player is pushed out & stays mobile
  w28.playerPos = { x: 160, y: 154 };
  w28.academyBuild['s0-git'] = { steps: [true, true, true, true, true], built: true };
  assert.equal(WorldCanvas.isStationSolid(s0Git, w28), true, 'Built Foundation hardware must be solid');
  const pushed = WorldCanvas.ensurePlayerUnstuck(w28);
  assert.equal(pushed, true, 'ensurePlayerUnstuck must detect overlap and push player clear');
  const stillInside =
    w28.playerPos.x + 14 > s0Git.x &&
    w28.playerPos.x - 14 < s0Git.x + s0Git.w &&
    w28.playerPos.y + 14 > s0Git.y &&
    w28.playerPos.y - 14 < s0Git.y + s0Git.h;
  assert.equal(stillInside, false, 'Player must be pushed completely outside solid s0-git bounds');
  const xAfterPush = w28.playerPos.x;
  WorldCanvas.setKey('KeyD', true);
  WorldCanvas.frame(mockCanvas, w28, 0.05, {});
  WorldCanvas.clearKeys();
  assert.ok(w28.playerPos.x > xAfterPush, 'Player pushed out of newly built hardware must walk freely afterward');
});

// 29. Full 26-step pure-terminal playthrough, nvidia-smi preservation, unified codec, && chaining & session tests
check('Full 26-step pure-terminal playthrough, nvidia-smi preservation, && chaining, and save migration', () => {
  State.resetAll();
  const w29 = State.get().world;
  w29.started = true;
  w29.eraIdx = 0;

  // Exact user-reported repro: nvidia-smi before editing must fail WITHOUT wiping worker-vm.yaml,
  // and after setting cloud_vm=full-vm, nvidia-smi must succeed AND preserve cloud_vm: full-vm!
  const nvFail = WorldShell.run(w29, 's0-k8s-worker', 'nvidia-smi');
  assert.equal(nvFail.ok, false);
  const catBefore = WorldShell.run(w29, 's0-k8s-worker', 'cat worker-vm.yaml');
  assert.ok(catBefore.output.join('\n').includes('cloud_vm: container-only'), 'Failed nvidia-smi must NOT wipe worker-vm.yaml');

  assert.equal(WorldShell.run(w29, 's0-k8s-worker', 'set worker-vm.yaml cloud_vm full-vm').infoOnly, true);
  const nvOk = WorldShell.run(w29, 's0-k8s-worker', 'nvidia-smi');
  assert.equal(nvOk.ok, true, 'nvidia-smi after cloud_vm=full-vm must complete Step 0');
  const catAfter = WorldShell.run(w29, 's0-k8s-worker', 'cat worker-vm.yaml');
  assert.ok(catAfter.output.join('\n').includes('cloud_vm: full-vm'), 'nvidia-smi must preserve cloud_vm: full-vm in worker-vm.yaml');
  assert.ok(catAfter.output.join('\n').includes('gpu_driver_enabled: true'), 'nvidia-smi must mark gpu_driver_enabled: true');

  // Unified WorldSim.parseKeyValues & setKeyInFile must handle Dockerfile instructions without splitting colons
  const parsedDf = WorldSim.parseKeyValues('FROM python:3.12-slim\nCMD ["uvicorn","main:app","--port","8000"]');
  assert.equal(parsedDf.FROM, 'python:3.12-slim');
  assert.equal(parsedDf.CMD, '["uvicorn","main:app","--port","8000"]');
  assert.equal(Object.keys(parsedDf).some((k) => k.includes('FROM python')), false);
  const patchedDf = WorldSim.setKeyInFile('FROM python:3.12-slim\nCMD ["uvicorn","main:app"]', 'BASE_IMAGE', 'python:3.12-alpine');
  assert.ok(patchedDf.includes('FROM python:3.12-alpine'), 'BASE_IMAGE alias must update FROM instruction');

  // Unified WorldShell.createSession() headless tests across Era 0 & Era 1-5
  const sess = WorldShell.createSession({ maxLines: 12 });
  const rGit = sess.submit(w29, 's0-git', 'mkdir demo && git status');
  assert.ok(rGit.lines.some((l) => l.includes('$ mkdir demo && git status')));
  assert.equal(w29.lastTerminal.padId, 's0-git');
  assert.equal(sess.historyPrev('s0-git'), 'mkdir demo && git status');
  assert.equal(sess.historyNext('s0-git'), '');
  assert.equal(sess.complete(w29, 's0-git', 'gh repo').value, 'gh repo create kestrel-ai', 'Standalone command completes without trailing space');
  assert.equal(sess.complete(w29, 'desk', 'set Makefile REB').value, 'set Makefile REBUILD_CMD ', 'Arg-taking command completes with trailing space');
  for (let li = 0; li < 20; li++) sess.submit(w29, 's0-git', 'pwd');
  assert.ok(sess.getLines('s0-git').length <= 12, 'Session log buffer must enforce maxLines cap');
  sess.submit(w29, 's0-git', 'clear');
  assert.equal(sess.getLines('s0-git').length, 0, 'clear must empty context log');

  // Full 26-step pure-terminal playthrough from fresh Era 0 including compound && commands
  State.resetAll();
  const wFull = State.get().world;
  wFull.started = true;
  wFull.eraIdx = 0;
  const script = [
    ['s0-git', 'gh repo create kestrel-ai'],
    ['s0-git', 'mkdir kestrel-ai && git init'],
    ['s0-git', 'set Makefile REBUILD_CMD make-down-up'],
    ['s0-git', 'git add . && git commit -m "init base"'],
    ['s0-git', 'git push -u origin main'],
    ['s0-docker', 'dockerd'],
    ['s0-docker', 'set Dockerfile FROM python:3.12-slim'],
    ['s0-docker', 'set Dockerfile CMD ["uvicorn","main:app","--port","8000"]'],
    ['s0-docker', 'docker build -t kestrel/proxy:v1 .'],
    ['s0-docker', 'docker run -d -p 8000:8000 kestrel/proxy:v1'],
    ['s0-docker', 'curl http://localhost:8000/health'],
    ['s0-docker', 'docker tag kestrel/proxy:v1 ghcr.io/kestrel/proxy:v1 && docker push ghcr.io/kestrel/proxy:v1'],
    ['s0-k8s-cp', 'kubeadm init'],
    ['s0-k8s-cp', 'mkdir -p ~/.kube && cp /etc/kubernetes/admin.conf ~/.kube/config'],
    ['s0-k8s-cp', 'kubectl get nodes'],
    ['s0-k8s-cp', 'cilium install'],
    ['s0-k8s-cp', 'kubectl get nodes'],
    ['s0-k8s-worker', 'set worker-vm.yaml cloud_vm full-vm && nvidia-smi'],
    ['s0-k8s-worker', 'kubeadm join 10.0.0.1:6443 --token kestrel'],
    ['s0-k8s-worker', 'kubectl apply -f platform/k8s/nvidia-device-plugin.yaml'],
    ['s0-k8s-worker', 'kubectl apply -f platform/k8s/vllm-server.yaml'],
    ['s0-k8s-worker', 'kubectl apply -f platform/k8s/deployment.yaml'],
    ['s0-k8s-worker', 'kubectl logs deploy/llm-proxy'],
    ['s0-gateway', 'set gateway.yaml ingress gateway-api'],
    ['s0-gateway', 'set gateway.yaml route_target llm-proxy'],
    ['s0-gateway', 'kubectl apply -f platform/k8s/gateway.yaml'],
    ['s0-gateway', 'curl -N http://kestrel-gw/v1/chat/completions -d \'{"prompt":"Hi Kestrel"}\''],
    ['s0-gateway', 'curl http://kestrel-gw/metrics'],
    ['s0-gateway', 'make verify']
  ];
  script.forEach(([padId, cmd]) => {
    const r = WorldShell.run(wFull, padId, cmd);
    assert.ok(r.ok || r.infoOnly, `Command failed unexpectedly (${padId}): ${cmd} -> ${r.output.join('\n')}`);
  });
  assert.equal(BeginnerGuide.getStage0Progress(wFull).allBuilt, true, 'All 5 Foundations (26 steps) must complete cleanly via pure terminal');

  // Era 1-5 WorldShell && chaining + deployment.yaml rollout of pushed Dockerfile
  const wChain = WorldSim.createDefaultWorld();
  wChain.started = true;
  wChain.eraIdx = 1;
  const chainRes = WorldShell.exec(
    wChain,
    'set apps/proxy/Dockerfile RUN_USER 10001 && docker build -t ghcr.io/kestrel/proxy:v2 . && docker push ghcr.io/kestrel/proxy:v2 && set platform/k8s/deployment.yaml image ghcr.io/kestrel/proxy:v2 && kubectl apply -f platform/k8s/deployment.yaml'
  );
  assert.equal(chainRes.stateChanged, true);
  assert.equal(WorldSim.parseKeyValues(wChain.files['apps/proxy/Dockerfile']).RUN_USER, '10001', 'deployment.yaml rollout must promote pushed Dockerfile to Live Cluster');

  // Legacy 3-step save migration normalizes academyBuild & workingFiles
  const migrated = State.loadFromStorage ? null : null;
  const legacyWorld = {
    started: true,
    inAcademyStage: true,
    files: Object.assign({}, wChain.files),
    academyBuild: { 's0-git': { steps: [true, false, false], built: false } }
  };
  const savedBefore = State.get().world;
  State.get().world = legacyWorld;
  State.save();
  const loaded = State.load();
  assert.equal(loaded.world.academyBuild['s0-git'].steps.length, 5, 'Legacy 3-step academyBuild must pad to 5 steps on load');
  assert.ok(loaded.world.workingFiles && loaded.world.deployState, 'Loaded world must initialize workingFiles & deployState');
  State.get().world = savedBefore;
});

// 31. Centralized WorldSim.hydrateWorld & pure-domain Floor transitions
check('WorldSim.hydrateWorld and domain transitions enforce Era, Hardcore, and Escalation invariants headlessly', () => {
  const legacyHydrated = WorldSim.hydrateWorld({
    hardcoreMode: true,
    simSpeed: 0,
    academyBuild: { 's0-git': { built: false, steps: [true, true, false] } }
  });
  assert.equal(legacyHydrated.simSpeed, 1, 'hydrateWorld must enforce Hardcore non-paused invariant');
  assert.equal(legacyHydrated.academyBuild['s0-git'].steps.length, 5, 'hydrateWorld must normalize legacy 3-step academyBuild arrays');
  assert.ok(Array.isArray(legacyHydrated.deployState.gitStaged), 'hydrateWorld must populate deployState');

  State.resetAll();
  const tw = State.get().world;
  WorldSim.startFloor(tw, { beginner: true });
  assert.equal(tw.started, true);
  assert.equal(tw.eraIdx, 0);
  assert.equal(tw.stage0ActiveBeat, 'arrival');

  WorldSim.advanceStage0Beat(tw, 'done');
  assert.equal(tw.stage0ActiveBeat, null);
  assert.equal(tw.stage0SeenBeats.arrival, true);

  WorldSim.graduateEra0(tw, { completed: true, stateApi: State });
  assert.equal(tw.eraIdx, 1);
  assert.equal(tw.bootcampDone, true);
  assert.ok(State.get().profile.unlockedCodex.includes('entry-ch0-bootstrap'), 'Graduating Era 0 must unlock Era 0 Codex');

  tw.lockdown = true;
  tw.penalties = { maya: { code: 'throttle', label: 'Throttled' } };
  tw.issueTimers = { 'e1-make': 42 };
  tw.interceptNpc = { npcId: 'maya', reason: 'test' };
  tw.proactiveDialog = { npcId: 'maya', text: 'hi' };
  tw.activeStation = 'desk';
  WorldSim.jumpToEra(tw, 2);
  assert.equal(tw.eraIdx, 2);
  assert.equal(tw.lockdown, false);
  assert.deepEqual(tw.penalties, {});
  assert.deepEqual(tw.issueTimers, {});
  assert.equal(tw.interceptNpc, null);
  assert.equal(tw.proactiveDialog, null);
  assert.equal(tw.activeStation, null);

  WorldSim.toggleHardcore(tw);
  assert.equal(tw.hardcoreMode, true);
  const pRes = WorldSim.togglePause(tw);
  assert.equal(pRes.locked, true);
  assert.equal(tw.simSpeed, 1);

  WorldSim.setActiveStation(tw, 'npc:maya');
  assert.equal(tw.activeStation, 'npc:maya');
  tw.unreadCount = 3;
  tw.dialogInbox = [{ id: 'd1', read: false }];
  tw.unreadInboxCount = 1;
  WorldSim.markAlertsRead(tw);
  WorldSim.markInboxRead(tw);
  assert.equal(tw.unreadCount, 0);
  assert.equal(tw.unreadInboxCount, 0);
  assert.equal(tw.dialogInbox[0].read, true);
});

// 30. Hybrid Context-Aware NPC Brain: Era 0 specific Q&A, error diagnostics, follow-ups, Working Tree & OptionalLLM
check('Hybrid NPC Brain answers Era 0 concepts, terminal errors, follow-ups, Working Tree drift & OptionalLLM providers', () => {
  const OptionalLLM = require(path.join(ROOT, 'js/optional-llm.js'));
  State.resetAll();
  const w30 = State.get().world;
  w30.started = true;
  w30.eraIdx = 0;
  w30.activeStation = 's0-git';

  // Era 0 specific questions must answer accurately without leaking Era 1
  const rKube = WorldNpcs.buildInteractiveReply(w30, 'maya', 'what is kubeconfig?');
  assert.ok(rKube.text.includes('~/.kube/config') && rKube.text.includes('6443'), 'Maya must explain kubeconfig in Era 0');
  const rCni = WorldNpcs.buildInteractiveReply(w30, 'maya', 'what is Cilium CNI?');
  assert.ok(rCni.text.includes('NotReady') && rCni.text.includes('cilium install'), 'Maya must explain Cilium CNI');
  const rNv = WorldNpcs.buildInteractiveReply(w30, 'devon', 'what is nvidia-smi?');
  assert.ok(rNv.text.includes('full-vm'), 'Devon must explain nvidia-smi & full-vm');
  const rVllm = WorldNpcs.buildInteractiveReply(w30, 'devon', 'what is vLLM?');
  assert.ok(rVllm.text.includes('vllm-server.yaml'), 'Devon must explain vLLM deployment');
  const rGhcr = WorldNpcs.buildInteractiveReply(w30, 'lukas', 'what is ghcr.io?');
  assert.ok(rGhcr.text.includes('docker push'), 'Lukas must explain ghcr.io Container Registry');

  // Two-Gear coaching on active Era 0 step + greeting stays in Era 0
  const rGreet0 = WorldNpcs.buildInteractiveReply(w30, 'maya', 'hi');
  assert.ok(rGreet0.text.includes('Foundation 1') && !rGreet0.text.includes('Cluster rebuild not scripted'), 'Era 0 greeting must stay grounded in Era 0');
  const rCmdNow = WorldNpcs.buildInteractiveReply(w30, 'maya', 'what command do I run right now?');
  assert.ok(rCmdNow.text.includes('gh repo create kestrel-ai'), 'Two-Gear coaching must give exact command for current active step');

  // Live terminal error diagnostics in Era 0 + Two-Gear follow-up
  w30.lastTerminal = { cmd: 'git commit -m "base"', output: 'nothing added to commit (working tree has unstaged Makefile). Run git add . first!', ok: false, padId: 's0-git', eraIdx: 0 };
  const rErr0 = WorldNpcs.buildInteractiveReply(w30, 'maya', 'why did that fail?');
  assert.ok(rErr0.text.includes('staged'), 'NPC must diagnose last terminal git commit failure');
  const rErrCmd = WorldNpcs.buildInteractiveReply(w30, 'maya', 'give me the exact command');
  assert.ok(rErrCmd.text.includes('git add .'), 'Follow-up must supply exact fix command');

  // Era 1-5 Working Tree awareness + follow-up memory ("explain simpler" / "why?")
  w30.eraIdx = 1;
  w30.activeStation = 'npc:maya';
  WorldShell.exec(w30, 'set Makefile REBUILD_CMD make-down-up');
  const rWt = WorldNpcs.buildInteractiveReply(w30, 'maya', 'what is unapplied?');
  assert.ok(rWt.text.includes('Makefile') && rWt.text.includes('kubectl apply'), 'NPC must inspect Working Tree unapplied files');

  const r137b = WorldNpcs.buildInteractiveReply(w30, 'maya', 'what is exit 137?');
  assert.ok(r137b.text.includes('137'));
  const rFollow = WorldNpcs.buildInteractiveReply(w30, 'maya', 'explain simpler');
  assert.ok(rFollow.topicKey && !rFollow.text.includes('did not match'), 'Follow-up must never hit generic unknown fallback');

  // OptionalLLM supports ollama, gemini-2.5-flash, and openai + offline LLM fundamentals
  const rLlmQ = WorldNpcs.buildInteractiveReply(w30, 'devon', 'what is an LLM and prefill vs decode?');
  assert.ok(rLlmQ.text.includes('Prefill') && rLlmQ.text.includes('Decode'), 'NPC must explain LLM prefill vs decode offline');
  const rRagQ = WorldNpcs.buildInteractiveReply(w30, 'elena', 'how does RAG work?');
  assert.ok(rRagQ.text.includes('RAG') && rRagQ.text.includes('embeddings'), 'NPC must explain RAG offline');

  const savedGem = OptionalLLM.saveConfig({ enabled: true, provider: 'gemini', model: 'models/gemini-2.5-flash', apiKey: 'test-key' });
  assert.equal(savedGem.provider, 'gemini');
  assert.equal(savedGem.model, 'gemini-2.5-flash');
  const savedOai = OptionalLLM.saveConfig({ enabled: true, provider: 'openai', endpoint: 'http://localhost:1234/v1', model: 'llama3.2', apiKey: 'sk-test' });
  assert.equal(savedOai.provider, 'openai');
  assert.equal(savedOai.endpoint, 'http://localhost:1234/v1/chat/completions');
  assert.equal(savedOai.model, 'gpt-4o-mini');

  // Mock XHR end-to-end tests for Ollama, Gemini 2.5, OpenAI-compatible, and CORS/network fallback
  const origXHR = globalThis.XMLHttpRequest;
  try {
    let lastReq = null;
    class MockXHR {
      open(m, u) { lastReq = { method: m, url: u, headers: {}, body: null }; }
      setRequestHeader(k, v) { lastReq.headers[k] = v; }
      send(b) {
        lastReq.body = JSON.parse(b);
        this.readyState = 4;
        if (lastReq.url.includes('fail-cors')) {
          this.status = 0;
          this.responseText = '';
          this.onreadystatechange && this.onreadystatechange();
          this.onerror && this.onerror();
          return;
        }
        this.status = 200;
        if (lastReq.url.includes('generativelanguage.googleapis.com')) {
          this.responseText = JSON.stringify({ candidates: [{ content: { parts: [{ thought: true, text: 'internal' }, { text: 'Gemini real reply!' }] } }] });
        } else if (lastReq.url.includes('v1/chat/completions')) {
          this.responseText = JSON.stringify({ choices: [{ message: { content: 'OpenAI real reply!' } }] });
        } else {
          this.responseText = JSON.stringify({ message: { content: 'Ollama real reply!' } });
        }
        this.onreadystatechange && this.onreadystatechange();
      }
    }
    globalThis.XMLHttpRequest = MockXHR;

    // 1. Ollama: bare URL normalized, no duplicate consecutive user message, pendingEntry replaced cleanly
    OptionalLLM.saveConfig({ enabled: true, provider: 'ollama', endpoint: 'http://localhost:11434', model: 'llama3.2', apiKey: '' });
    assert.equal(OptionalLLM.getConfig().endpoint, 'http://localhost:11434/api/chat');
    let asyncText = '';
    WorldNpcs.askNpc(w30, 'maya', 'why is my pod crashing?', State, (txt) => { asyncText = txt; });
    assert.equal(asyncText, 'Ollama real reply!');
    const sentMsgs = lastReq.body.messages;
    assert.equal(sentMsgs.filter((m) => m.role === 'user' && m.content === 'why is my pod crashing?').length, 1, 'Must NOT duplicate user prompt in messages');
    assert.equal(w30.npcHistory.maya[w30.npcHistory.maya.length - 1].text, 'Ollama real reply!');

    // 2. Gemini 2.5: thought part skipped
    let gemReply = '';
    OptionalLLM.testConnection({ provider: 'gemini', model: 'gemini-2.5-flash', apiKey: 'AIzaTest' }, (e, r) => { gemReply = r; });
    assert.equal(gemReply, 'Gemini real reply!');

    // 3. OpenAI-compatible: Bearer header + /chat/completions
    let oaiReply = '';
    OptionalLLM.testConnection({ provider: 'openai', endpoint: 'http://localhost:1234/v1', model: 'gpt-4o-mini', apiKey: 'sk-abc' }, (e, r) => { oaiReply = r; });
    assert.equal(oaiReply, 'OpenAI real reply!');
    assert.equal(lastReq.headers.Authorization, 'Bearer sk-abc');

    // 4. Network/CORS status 0 fires callback ONCE with actionable Offline fallback
    OptionalLLM.saveConfig({ enabled: true, provider: 'ollama', endpoint: 'http://fail-cors:11434/api/chat', model: 'llama3.2', apiKey: '' });
    let cbCount = 0;
    WorldNpcs.askNpc(w30, 'maya', 'what is exit 137?', State, () => { cbCount++; });
    assert.equal(cbCount, 1, 'Double onreadystatechange+onerror must fire callback only once');
    const lastFb = w30.npcHistory.maya[w30.npcHistory.maya.length - 1].text;
    assert.ok(lastFb.includes('Offline fallback') && lastFb.includes('137'), 'Fallback must show error reason AND Offline Brain answer');
  } finally {
    globalThis.XMLHttpRequest = origXHR;
    OptionalLLM.saveConfig({ enabled: false, provider: 'ollama', endpoint: 'http://localhost:11434/api/chat', model: 'llama3.2', apiKey: '' });
  }
});

// 32. Shared WORLD_STATIONS catalog + WorldTerminalView (injected scheduler) & WorldStationsView seams
check('WORLD_STATIONS catalog, WorldTerminalView deterministic scheduler, and WorldStationsView station renders work', () => {
  assert.ok(Array.isArray(WORLD_DATA.WORLD_STATIONS), 'WORLD_STATIONS must be exported');
  assert.equal(WORLD_DATA.WORLD_STATIONS.length, 5);
  const expectedIds = ['desk', 'rack', 'whiteboard', 'warroom', 'boardroom'];
  assert.deepEqual(WORLD_DATA.WORLD_STATIONS.map((s) => s.id), expectedIds);
  for (const s of WORLD_DATA.WORLD_STATIONS) {
    assert.ok(s.phoneName && s.overlayTitle, `Station ${s.id} must define phoneName and overlayTitle`);
    assert.ok(typeof s.x === 'number' && typeof s.y === 'number' && typeof s.w === 'number' && typeof s.h === 'number');
    assert.ok(typeof s.standX === 'number' && typeof s.standY === 'number');
  }

  const WorldCanvasMod = require(path.join(ROOT, 'js/world-canvas.js'));
  assert.deepEqual(WorldCanvasMod.STATIONS.map((s) => s.id), expectedIds);

  const { ctx: sb, els } = createScriptVm({
    rootDir: ROOT,
    scripts: ['js/views/world-terminal.js', 'js/views/world-stations.js'],
    els: { 'term-log': makeEl('term-log') },
    aipe: {
      WORLD_STATIONS: WORLD_DATA.WORLD_STATIONS,
      WORLD_ERAS: WORLD_DATA.WORLD_ERAS,
      WorldSim,
      WorldNpcs,
      Icons,
      esc,
      State,
      WorldShell: require(path.join(ROOT, 'js/world-shell.js')),
      WorldTopology: require(path.join(ROOT, 'js/world-topology.js')),
      OptionalLLM
    }
  });

  const Term = sb.AIPE.WorldTerminalView;
  const Stations = sb.AIPE.WorldStationsView;
  assert.ok(Term && typeof Term.streamLinesToLog === 'function' && typeof Term.stopActiveStream === 'function');
  assert.ok(Stations && typeof Stations.renderStation === 'function');

  // Deterministic fake scheduler for streamLinesToLog & stopActiveStream(true, scheduler)
  let nextTimerId = 1;
  const timers = {};
  const fakeSched = {
    setInterval: (fn) => {
      const id = nextTimerId++;
      timers[id] = fn;
      return id;
    },
    clearInterval: (id) => {
      delete timers[id];
    }
  };
  const logLines = ['init'];
  Term.streamLinesToLog(logLines, ['stream-1', 'stream-2'], ['tail-done'], 'term-log', 50, fakeSched);
  assert.equal(Object.keys(timers).length, 1, 'streamLinesToLog should register one interval on fake scheduler');
  Term.stopActiveStream(true, fakeSched);
  assert.equal(Object.keys(timers).length, 0, 'stopActiveStream should clear interval on fake scheduler');
  assert.deepEqual(logLines, ['init', 'stream-1', 'stream-2', 'tail-done']);
  assert.ok(els['term-log'].textContent.includes('tail-done'));

  // WorldStationsView renders all station panels + NPC dialog cleanly
  State.resetAll();
  const w = State.get().world;
  const ctx = {
    openStation: () => {},
    walkToTarget: () => {},
    renderStationOnly: () => {},
    renderFloorHudPill: () => {},
    renderMissionRail: () => {},
    runShellCommand: () => {},
    getQuestStatus: () => ({
      spec: { eraIdx: 1, blueprintId: 'bp-capstone-repo', blueprintTitle: 'Capstone Blueprint', mathSim: { simId: 'scaling', label: 'Capacity Simulator' }, moduleIds: ['m0'], incidentIds: ['inc-drill-01'], interviewFilter: 'Concept' },
      blueprintDone: false, blueprintPct: 0, mathCount: 0,
      drillCorrectCount: 0, drillDone: false, pagerSolvedCount: 0, pagerDone: false,
      interviewDone: false, bootcampCount: 0, bootcampDone: false
    }),
    focusNoScroll: () => {},
    scrollDialogToLatest: () => {}
  };
  for (const st of ['rack', 'whiteboard', 'warroom', 'boardroom', 'npc:maya']) {
    const html = Stations.renderStation(st, w, ctx);
    assert.ok(typeof html === 'string' && html.length > 40, `Expected non-empty HTML for station ${st}`);
  }
});

// 33. Headless WorldNav (collision, A*, NPC steering, shims) & co-located WorldSim.ISSUE_RULES
check('WorldNav headless navigation/collision and WorldSim.ISSUE_RULES co-location work end-to-end', () => {
  const WorldNav = require(path.join(ROOT, 'js/world-nav.js'));
  const WorldCanvasMod = require(path.join(ROOT, 'js/world-canvas.js'));

  const w = WorldSim.createDefaultWorld();
  w.started = true;
  w.eraIdx = 1;

  // Solid station collision + unstuck recovery
  const desk = WORLD_DATA.WORLD_STATIONS.find((s) => s.id === 'desk');
  assert.ok(WorldNav.isStationSolid(desk, w));
  assert.equal(WorldNav.collidesWithStation(desk.x + 20, desk.y + 20, 14, w), true);
  w.playerPos = { x: desk.x + 20, y: desk.y + 20 };
  assert.equal(WorldNav.ensurePlayerUnstuck(w), true);
  assert.equal(WorldNav.collidesWithStation(w.playerPos.x, w.playerPos.y, 14, w), false);

  // A* pathfinding produces walkable waypoints around stations
  const navPath = WorldNav.computeNavPath(120, 320, 760, 220, w);
  assert.ok(Array.isArray(navPath) && navPath.length >= 1, 'computeNavPath should return waypoints');
  for (const pt of navPath) {
    assert.equal(WorldNav.isPointWalkable(pt.x, pt.y, w, 14), true, `Waypoint (${pt.x}, ${pt.y}) must be walkable`);
  }

  // NPC waypoint routing & Stage 0 steering via STAGE0_NPC_SPOTS
  const wpPath = WorldNav.findWaypointPath('maya_south', 'espresso');
  assert.equal(wpPath[0], 'maya_south');
  assert.equal(wpPath[wpPath.length - 1], 'espresso');

  const actors = WorldNav.createActors();
  const s0World = WorldSim.createDefaultWorld();
  s0World.started = true;
  s0World.eraIdx = 0;
  WorldNav.updateStage0Actors(actors, s0World, 0.05, ['maya'], {});
  assert.equal(actors.maya.x, BeginnerGuide.STAGE0_NPC_SPOTS.maya.x);
  assert.equal(actors.maya.y, BeginnerGuide.STAGE0_NPC_SPOTS.maya.y);

  // Shims delegate cleanly to WorldNav
  assert.deepEqual(WorldCanvasMod.getActiveStations(w).map((s) => s.id), WorldNav.getActiveStations(w).map((s) => s.id));
  assert.deepEqual(WorldNpcs.findWaypointPath('maya_south', 'espresso'), wpPath);

  // Co-located ISSUE_RULES: all 54 rules + 9 Era 1 guidedFixes synced with BeginnerGuide
  assert.equal(WorldSim.ISSUE_RULES.length, 54);
  const era1Rules = WorldSim.ISSUE_RULES.filter((r) => r.eraIdx === 1);
  assert.equal(era1Rules.length, 9);
  for (const r of WorldSim.ISSUE_RULES) {
    assert.ok(r.id && r.file && r.ownerNpc && r.symptom && r.why && typeof r.check === 'function');
  }
  for (const r of era1Rules) {
    const gf = BeginnerGuide.getGuidedFix(r.id);
    assert.ok(gf, `Missing guidedFix for ${r.id}`);
    assert.equal(gf.file, r.file, `GuidedFix file mismatch for ${r.id}`);
    assert.equal(BeginnerGuide.GUIDED_FIXES[r.id].key, gf.key);
  }
});

// 34. OptionalLLM provider presets & WorldNpcs.askNpc responder seam + PhoneView preset rendering
check('OptionalLLM provider presets, WorldNpcs.askNpc fake responder seam, and PhoneView settings rendering work cleanly', () => {
  assert.equal(OptionalLLM.PROVIDERS.length, 3);
  assert.deepEqual(OptionalLLM.PROVIDERS.map((p) => p.id), ['ollama', 'gemini', 'openai']);
  assert.equal(OptionalLLM.getProviderPreset('gemini').defaultModel, 'gemini-2.5-flash');

  const swOpenAi = OptionalLLM.applyProviderPreset({ endpoint: 'http://localhost:11434/api/chat', model: 'llama3.2' }, 'openai');
  assert.equal(swOpenAi.endpoint, 'https://api.openai.com/v1/chat/completions');
  assert.equal(swOpenAi.model, 'gpt-4o-mini');
  const swCustom = OptionalLLM.applyProviderPreset({ endpoint: 'http://my-proxy:8000/v1/chat/completions', model: 'custom-70b' }, 'gemini');
  assert.equal(swCustom.endpoint, 'http://my-proxy:8000/v1/chat/completions');
  assert.equal(swCustom.model, 'custom-70b');

  assert.equal(OptionalLLM.isAvailable({ enabled: false }), false);
  const origXHR = globalThis.XMLHttpRequest;
  try {
    delete globalThis.XMLHttpRequest;
    assert.equal(OptionalLLM.isAvailable({ enabled: true, provider: 'ollama' }), false);
  } finally {
    globalThis.XMLHttpRequest = origXHR;
  }

  const worldNpcsSrc = fs.readFileSync(path.join(ROOT, 'js/world-npcs.js'), 'utf8');
  assert.equal(/XMLHttpRequest/.test(worldNpcsSrc), false, 'world-npcs.js must not probe XMLHttpRequest directly');

  // Test WorldNpcs.askNpc via injected fake responder (no XMLHttpRequest mock)
  const wLive = WorldSim.createDefaultWorld();
  wLive.started = true;
  wLive.eraIdx = 1;
  wLive.metrics = WorldSim.evaluateWorld(wLive);
  let settledLive = '';
  let fireLiveReply = null;
  const fakeOkResponder = {
    isAvailable: () => true,
    queryNpc: (meta, q, ctxSum, hist, cb) => {
      fireLiveReply = () => cb(null, 'Fake LLM says check `apps/proxy/Dockerfile` FD limit.');
      return true;
    }
  };
  const pendingTxt = WorldNpcs.askNpc(wLive, 'maya', 'what is exit 137?', State, (t) => { settledLive = t; }, fakeOkResponder);
  assert.ok(pendingTxt.includes('thinking...'));
  assert.equal(wLive.npcHistory.maya[wLive.npcHistory.maya.length - 1].pending, true);
  fireLiveReply();
  assert.ok(settledLive.includes('Fake LLM says check'));
  const lastHist = wLive.npcHistory.maya[wLive.npcHistory.maya.length - 1];
  assert.equal(lastHist.pending, false);
  assert.ok(lastHist.action && lastHist.action.file === 'apps/proxy/Dockerfile');
  assert.ok(wLive.dialogInbox.some((m) => m.text.includes('Fake LLM says check')));

  // Error fallback path via fake responder
  let settledErr = '';
  const fakeErrResponder = {
    isAvailable: () => true,
    queryNpc: (meta, q, ctxSum, hist, cb) => {
      cb(new Error('rate limited'));
      return true;
    }
  };
  WorldNpcs.askNpc(wLive, 'maya', 'what is exit 137?', State, (t) => { settledErr = t; }, fakeErrResponder);
  assert.ok(settledErr.includes('Offline fallback') && settledErr.includes('rate limited') && settledErr.includes('137'));

  // PhoneView Settings tab renders provider options from OptionalLLM.PROVIDERS
  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  ctx.AIPE.WorldView.handleAction('world-start', makeEl('start'));
  ctx.AIPE.PhoneView.handleAction('phone-toggle');
  ctx.AIPE.PhoneView.handleAction('phone-tab', makeEl('tab-settings', { 'data-tab': 'settings' }));
  for (const p of OptionalLLM.PROVIDERS) {
    assert.ok(els['phone-root'].innerHTML.includes(p.label), `Phone settings must render ${p.label}`);
  }
});

// F01 steps 1-3. Era 0 is index 0 of the Era list; inAcademyStage is derived from eraIdx === 0
check('F01: eight Eras with eraIdx === num, Era 0 at index 0, per-Era data shifted, inAcademyStage derived', () => {
  const eras = WORLD_DATA.WORLD_ERAS;
  assert.equal(eras.length, 8, 'Era list must hold Era 0 through Era 7');
  eras.forEach((e, i) => assert.equal(e.num, i, `Era at index ${i} must have num ${i}`));
  assert.equal(eras[0].id, 'era-0');
  assert.equal(eras[0].name, 'Ground Zero');
  assert.equal(eras[0].leadNpc, 'maya');
  assert.equal(eras[1].id, 'era-1');

  assert.equal(typeof WorldSim.isEra0, 'function');
  assert.equal(WorldSim.isEra0({ eraIdx: 0 }), true);
  assert.equal(WorldSim.isEra0({ eraIdx: 1 }), false);
  assert.equal(WorldSim.isEra0(null), false);

  // No stored flag: no js/ file reads or writes .inAcademyStage (save migration reads rawWorld only)
  const jsFiles = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((ent) => {
    const p = path.join(d, ent.name);
    if (ent.isDirectory()) walk(p); else if (p.endsWith('.js')) jsFiles.push(p);
  });
  walk(path.join(ROOT, 'js'));
  for (const f of jsFiles) {
    fs.readFileSync(f, 'utf8').split('\n').forEach((line, li) => {
      if (/\.inAcademyStage\b/.test(line) && !/rawWorld\.inAcademyStage/.test(line)) {
        assert.fail(`${path.relative(ROOT, f)}:${li + 1} still uses .inAcademyStage`);
      }
    });
  }
  assert.equal('inAcademyStage' in WorldSim.createDefaultWorld(), false, 'Default world must not store inAcademyStage');

  // Per-Era data uses the Era number as index
  assert.ok(WorldSim.ISSUE_RULES.filter((r) => /^e1-(make|vm|bill|folders|digest|nonroot|pid1|fd|sse)$/.test(r.id)).every((r) => r.eraIdx === 1), 'Era 1 rules at eraIdx 1');
  assert.ok(WorldSim.ISSUE_RULES.filter((r) => /^e5-/.test(r.id)).every((r) => r.eraIdx === 7), 'Era 5 rules at eraIdx 7');
  assert.ok(WORLD_DATA.RECURRING_FAULTS.every((f) => f.minEra >= 2), 'Recurring Faults start in Era 2');
  assert.deepEqual(WorldTopology.getVisibleNodes(1).map((n) => n.id), ['users', 'gateway', 'proxy']);
  assert.ok(WorldTopology.getVisibleNodes(3).some((n) => n.id === 'vllm'));
  assert.equal(BeginnerGuide.getIntegrationForEra(1).blueprintId, 'bp-capstone-repo');
  assert.equal(BeginnerGuide.getIntegrationForEra(7).interviewFilter, 'Debugging');

  const dw = WorldSim.createDefaultWorld();
  assert.equal(dw.eraIdx, 1, 'A default (non-beginner) world is Era 1');
  dw.started = true;
  const m1 = WorldSim.evaluateWorld(dw);
  assert.ok(m1.issues.some((i) => /^e1-/.test(i.id)), 'Era 1 issues show at eraIdx 1');
  assert.equal(m1.issues.some((i) => /^e2-/.test(i.id)), false, 'Era 2 issues hidden in Era 1');
  assert.equal(m1.rps, 18, 'Era 1 traffic base unchanged');
  dw.eraIdx = 2;
  assert.equal(WorldSim.evaluateWorld(dw).rps, 38, 'Era 2 traffic base scaled for 8 Eras');
  dw.eraIdx = 0;
  assert.equal(WorldSim.evaluateWorld(dw).issues.length, 0, 'Era 0 has no live-Era issues');

  // Start, graduate, revisit, rewind and jump
  const wb = WorldSim.createDefaultWorld();
  WorldSim.startFloor(wb, { beginner: true });
  assert.equal(wb.eraIdx, 0, 'Beginner start enters Era 0');
  assert.equal(WorldSim.isEra0(wb), true);
  WorldSim.graduateEra0(wb, { completed: false });
  assert.equal(wb.eraIdx, 1, 'Leaving Era 0 lands in Era 1');
  assert.ok(wb.timelineNodes.some((n) => n.eraIdx === 0), 'Leaving Era 0 snapshots an Era 0 node');

  const wn = WorldSim.createDefaultWorld();
  WorldSim.startFloor(wn, { beginner: false });
  assert.equal(wn.eraIdx, 1, 'Non-beginner start lands in Era 1');

  const wr = WorldSim.createDefaultWorld();
  wr.started = true;
  wr.eraIdx = 3;
  WorldSim.enterEra0(wr, { snapshotCurrent: true });
  assert.equal(wr.eraIdx, 0);
  WorldSim.graduateEra0(wr, { completed: true });
  assert.equal(wr.eraIdx, 3, 'Graduating a revisited Era 0 returns to the Era the player left');

  wr.eraIdx = 2;
  WorldSim.rewindToTimeline(wr, 0);
  assert.equal(wr.eraIdx, 0, 'Rewind can target Era 0');
  assert.ok(wr.timelineNodes.some((n) => n.eraIdx === 2), 'Rewinding to Era 0 keeps the left Era on the Timeline');
  wr.eraIdx = 4;
  WorldSim.jumpToEra(wr, 0);
  assert.equal(wr.eraIdx, 0, 'Jump can target Era 0');
  WorldSim.jumpToEra(wr, 5);
  assert.equal(wr.eraIdx, 5, 'Jump can target Era 5');
});

// F01 step 4. Saves from before Era 0 was index 0 migrate once (schemaVersion 2)
check('F01: old saves migrate eraIdx and timeline nodes by +1 and keep their stack', () => {
  assert.ok(WorldSim.createDefaultWorld().schemaVersion >= 2);

  const oldFiles = Object.assign({}, WorldSim.createDefaultWorld().files);
  oldFiles['Makefile'] = oldFiles['Makefile'] + '\n# player-edit';
  const oldEra1 = {
    started: true,
    eraIdx: 0,
    files: oldFiles,
    topology: { gpu2Cordoned: true },
    carryOver: { techDebt: 20, auditRisk: 10, shortcuts: ['e1-fd'], eraOutcomes: { 'era-1': 'debt' } },
    academyBuild: { 's0-git': { steps: [true, true, true, true, true], built: true } },
    timelineNodes: [{ eraIdx: 0, eraId: 'era-1', name: 'Day 1 Loft', outcome: 'debt', snapshot: { files: oldFiles } }]
  };
  const m = WorldSim.hydrateWorld(oldEra1);
  assert.equal(m.eraIdx, 1, 'Old Era 1 at eraIdx 0 migrates to eraIdx 1');
  assert.ok(m.schemaVersion >= 2);
  assert.ok(m.files['Makefile'].includes('# player-edit'), 'Files kept');
  assert.equal(m.topology.gpu2Cordoned, true, 'Topology kept');
  assert.equal(m.carryOver.techDebt, 20, 'Carry-Over State kept');
  assert.deepEqual(m.carryOver.eraOutcomes, { 'era-1': 'debt', 'era-2': 'debt' });
  assert.equal(m.academyBuild['s0-git'].built, true, 'Era 0 build kept');
  assert.equal(m.timelineNodes[0].eraIdx, 1, 'Timeline nodes shift +1 (and stay 1 in v4)');

  const oldEra0 = { started: true, eraIdx: 2, inAcademyStage: true };
  const m0 = WorldSim.hydrateWorld(oldEra0);
  assert.equal(m0.eraIdx, 0, 'Old inAcademyStage: true migrates to Era 0');
  assert.equal('inAcademyStage' in m0, false, 'Legacy flag dropped');
  assert.equal(m0.era0ReturnIdx, 4, 'Old Era 2 (Era 3 in v2/3) migrates to Era 4 in v4');

  const oldEra5 = { started: true, eraIdx: 4 };
  assert.equal(WorldSim.hydrateWorld(oldEra5).eraIdx, 7, 'Old Era 5 at v1 eraIdx 4 migrates to 7 in v4');

  const again = WorldSim.hydrateWorld(JSON.parse(JSON.stringify(m)));
  assert.equal(again.eraIdx, 1, 'A v4 save is not shifted again');
  assert.equal(again.timelineNodes[0].eraIdx, 1);
});

// F01 step 5. Era numbers shown to the player come from era.num (== eraIdx), no +1 offsets
check('F01: HUD, checkpoints, NPC text and toasts show the Era number without off-by-one', () => {
  for (const rel of ['js/state.js', 'js/world-npcs.js', 'js/world-shell.js', 'js/world-sim.js', 'js/views/world-stations.js', 'js/views/phone.js', 'js/views/checkpoints.js']) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(/eraIdx(\s*\|\|\s*0\))?\s*\+\s*1\)/.test(src), false, `${rel} still shows eraIdx + 1 as an Era number`);
  }

  State.resetAll();
  const sw = State.get().world;
  sw.started = true;
  sw.eraIdx = 2;
  State.saveCheckpoint('', 'manual');
  let cp = State.get().checkpoints[0];
  assert.ok(cp.eraTitle.startsWith('Era 2 · Cluster & GitOps'), `Era 2 checkpoint title, got ${cp.eraTitle}`);
  assert.equal(cp.eraIdx, 2);
  sw.eraIdx = 0;
  State.saveCheckpoint('', 'manual');
  cp = State.get().checkpoints[0];
  assert.ok(cp.eraTitle.startsWith('Era 0'), `Era 0 checkpoint title, got ${cp.eraTitle}`);
  assert.equal(cp.eraIdx, 0, 'Era 0 checkpoints store eraIdx 0, not -1');

  const nw = WorldSim.createDefaultWorld();
  nw.started = true;
  nw.eraIdx = 3;
  nw.metrics = WorldSim.evaluateWorld(nw);
  const qs = WorldNpcs.getSuggestedQuestions(nw, 'maya');
  assert.ok(qs.some((q) => q.includes('mission in Era 3')), 'Suggested mission question names Era 3');

  WorldSim.rewindToTimeline(nw, 2);
  assert.ok(nw.notifications.some((n) => n.text.includes('Rewound to Era 2 (Cluster & GitOps)')));
});

// F02 step 1. The Timeline is a tree of Timeline Branches; old linear saves become one Main branch (schemaVersion 4)
check('F02: default world and old linear saves become a single Main branch', () => {
  const d = WorldSim.createDefaultWorld();
  assert.equal(d.schemaVersion, 4);
  assert.ok(d.timeline && d.timeline.activeId === 'main', 'New world has an active Main branch');
  assert.equal(d.timeline.branches.length, 1);
  const main = d.timeline.branches[0];
  assert.equal(main.id, 'main');
  assert.equal(main.label, 'Main');
  assert.equal(main.parentId, null);
  assert.equal(main.head, null, 'Active branch lives in the live world, no head');
  assert.deepEqual(d.timelineNodes, [], 'timelineNodes stays the active branch node list');

  const v2 = {
    schemaVersion: 2,
    started: true,
    eraIdx: 3,
    carryOver: { techDebt: 0, auditRisk: 0, shortcuts: [], eraOutcomes: { 'era-1': 'clean', 'era-2': 'debt' } },
    timelineNodes: [
      { eraIdx: 1, eraId: 'era-1', name: 'A', outcome: 'clean', snapshot: { files: {} } },
      { eraIdx: 2, eraId: 'era-2', name: 'B', outcome: 'debt', snapshot: { files: {} } }
    ]
  };
  const m = WorldSim.hydrateWorld(v2);
  assert.equal(m.schemaVersion, 4);
  assert.equal(m.eraIdx, 4, 'A v2 save at old Era 3 migrates to Era 4 in v4');
  assert.equal(m.timeline.activeId, 'main');
  assert.equal(m.timeline.branches.length, 1, 'Linear save becomes a single branch');
  assert.deepEqual(m.timelineNodes.map((n) => n.eraIdx), [1, 3], 'Linear nodes remap [1, 2] -> [1, 3] on Main');

  const again = WorldSim.hydrateWorld(JSON.parse(JSON.stringify(m)));
  assert.deepEqual(again.timeline, m.timeline, 'Hydrating a v4 save changes nothing');
  assert.deepEqual(again.timelineNodes, m.timelineNodes);

  const broken = WorldSim.hydrateWorld({ schemaVersion: 4, started: true, eraIdx: 1, timeline: { activeId: 'nope', branches: 'x' } });
  assert.equal(broken.timeline.activeId, 'main', 'A malformed tree is repaired to a single Main branch');
  assert.equal(broken.timeline.branches.length, 1);
});

// F02 step 2. Rewinding forks a new Timeline Branch and keeps the abandoned future as a sibling
check('F02: rewinding Era 3 to Era 1 forks a branch and keeps the old future', () => {
  const w = WorldSim.createDefaultWorld();
  w.started = true;
  w.eraIdx = 3;
  w.files['Makefile'] = w.files['Makefile'] + '\n# era3-work';
  w.carryOver.eraOutcomes = { 'era-1': 'clean', 'era-2': 'debt', 'era-3': 'clean' };
  const snapAt = (idx) => ({ files: Object.assign({}, w.files, { Makefile: 'era' + idx }), topology: {}, carryOver: { techDebt: 0, auditRisk: 0, shortcuts: [], eraOutcomes: {} } });
  w.timelineNodes = [1, 2, 3].map((i) => ({ eraIdx: i, eraId: 'era-' + i, name: 'E' + i, outcome: 'clean', snapshot: snapAt(i) }));

  WorldSim.rewindToTimeline(w, 1);

  assert.equal(w.timeline.branches.length, 2, 'Rewind adds a branch');
  const oldB = w.timeline.branches.find((b) => b.id === 'main');
  const newB = w.timeline.branches.find((b) => b.id !== 'main');
  assert.equal(w.timeline.activeId, newB.id, 'The new branch is active');
  assert.equal(newB.parentId, 'main');
  assert.equal(newB.forkEraIdx, 1);
  assert.equal(newB.label, 'B2 · from Era 1');
  assert.equal(newB.head, null);
  assert.deepEqual(oldB.nodes.map((n) => n.eraIdx), [1, 2, 3], 'Old branch keeps its Era 2 and Era 3 nodes');
  assert.ok(oldB.head && oldB.head.world, 'Old branch keeps a head snapshot');
  assert.equal(oldB.head.world.eraIdx, 3, 'Old head is where the engineer left it');
  assert.ok(oldB.head.world.files['Makefile'].includes('# era3-work'), 'Old head keeps its stack');
  assert.equal('timeline' in oldB.head.world, false, 'Heads never nest the tree');
  assert.equal(w.eraIdx, 1);
  assert.equal(w.files['Makefile'], 'era1', 'Live world restored from the Era 1 node');
  assert.deepEqual(w.timelineNodes, [], 'New branch only has nodes before the fork Era');

  WorldSim.rewindToTimeline(w, 1);
  assert.equal(w.timeline.branches.length, 3, 'Rewinding again forks again');
  const third = w.timeline.branches[2];
  assert.equal(third.parentId, newB.id, 'Parent is the branch the engineer was on');
  assert.equal(third.label, 'B3 · from Era 1');

  WorldSim.rewindToTimeline(w, 0);
  assert.equal(w.eraIdx, 0);
  assert.equal(w.timeline.branches.length, 3, 'Revisiting Era 0 is a side trip, not a fork');
});

// F02 step 3. Each Timeline Branch keeps its own Persistent Stack, Carry-Over State, Rank, Career Ending and team trust
check('F02: each branch keeps its own stack, Carry-Over, Rank, Ending and trust', () => {
  const w = WorldSim.createDefaultWorld();
  const profile = { npcTrust: { maya: 90 }, npcMood: { maya: 'happy' } };
  w.started = true;
  w.eraIdx = 5;
  w.files['Makefile'] = 'main-stack';
  w.carryOver.eraOutcomes = { 'era-1': 'clean', 'era-2': 'clean', 'era-3': 'clean', 'era-4': 'clean' };
  w.carryOver.techDebt = 0;
  w.endingId = 'staff-architect';
  w.rank = 3;
  w.timelineNodes = [{ eraIdx: 1, eraId: 'era-1', name: 'E1', outcome: 'clean', snapshot: { files: { Makefile: 'era1' }, carryOver: { techDebt: 0, auditRisk: 0, shortcuts: [], eraOutcomes: {} } } }];

  WorldSim.rewindToTimeline(w, 1, { profile });
  const mainId = 'main';
  const forkId = w.timeline.activeId;
  // Play the fork differently
  w.files['Makefile'] = 'fork-stack';
  w.carryOver.eraOutcomes = { 'era-1': 'debt' };
  w.carryOver.techDebt = 30;
  w.endingId = null;
  w.rank = 1;
  profile.npcTrust.maya = 40;
  profile.npcMood.maya = 'annoyed';
  assert.equal(State.getCareerTitle({ world: w }), 'Mid-Level AI Platform Engineer');

  const res = WorldSim.switchBranch(w, mainId, { profile });
  assert.equal(res.ok, true);
  assert.equal(w.timeline.activeId, mainId);
  assert.equal(w.eraIdx, 5);
  assert.equal(w.files['Makefile'], 'main-stack', 'Main stack restored');
  assert.equal(w.carryOver.techDebt, 0, 'Main Carry-Over restored');
  assert.equal(w.endingId, 'staff-architect', 'Main Career Ending restored');
  assert.equal(State.getCareerTitle({ world: w }), 'Staff AI Platform Engineer', 'Main Rank restored');
  assert.equal(profile.npcTrust.maya, 90, 'Main team trust restored');
  assert.equal(profile.npcMood.maya, 'happy');
  assert.deepEqual(w.timelineNodes.map((n) => n.eraIdx), [1], 'Main nodes restored');
  assert.equal(w.timeline.branches.find((b) => b.id === mainId).head, null, 'Active branch has no head');

  WorldSim.switchBranch(w, forkId, { profile });
  assert.equal(w.files['Makefile'], 'fork-stack', 'Fork stack restored');
  assert.equal(w.carryOver.techDebt, 30);
  assert.equal(w.endingId, null);
  assert.equal(State.getCareerTitle({ world: w }), 'Mid-Level AI Platform Engineer');
  assert.equal(profile.npcTrust.maya, 40, 'Fork team trust restored');
  assert.deepEqual(w.timelineNodes, []);
  assert.equal(w.timeline.branches.length, 2, 'Switching never forks');

  assert.equal(WorldSim.switchBranch(w, forkId, { profile }).ok, false, 'Switching to the active branch is a no-op');
  assert.equal(WorldSim.switchBranch(w, 'missing', { profile }).ok, false, 'Unknown branch is refused');
  assert.equal(w.files['Makefile'], 'fork-stack');
});

// F02 step 4. Restoring a Checkpoint forks a new Timeline Branch and never overwrites the tree
check('F02: restoring a Checkpoint forks a branch and never overwrites the tree', () => {
  State.resetAll();
  const s = State.get();
  s.world.started = true;
  s.world.eraIdx = 2;
  s.world.files['Makefile'] = 'at-checkpoint';
  s.world.timelineNodes = [{ eraIdx: 1, eraId: 'era-1', name: 'E1', outcome: 'clean', snapshot: { files: {} } }];
  const cp = State.saveCheckpoint('mid-era-2', 'manual');
  assert.equal(cp.branchId, 'main', 'Checkpoints are stamped with their branch');
  assert.equal('timeline' in cp.snapshot.world, false, 'Checkpoint snapshots never hold the tree');

  // Keep playing on Main, then rewind to make a second branch
  State.get().world.files['Makefile'] = 'later-main';
  State.get().world.eraIdx = 3;
  WorldSim.rewindToTimeline(State.get().world, 1, { profile: State.get().profile });
  const branchesBefore = State.get().world.timeline.branches.map((b) => b.id);
  assert.equal(branchesBefore.length, 2);

  const restored = State.restoreCheckpoint(cp.id);
  assert.ok(restored, 'Restore succeeds');
  const w = State.get().world;
  assert.equal(w.timeline.branches.length, 3, 'Restoring a Checkpoint adds a branch');
  branchesBefore.forEach((id) => assert.ok(w.timeline.branches.some((b) => b.id === id), 'Earlier branches are kept'));
  const nb = w.timeline.branches[2];
  assert.equal(w.timeline.activeId, nb.id, 'The restored branch is active');
  assert.equal(nb.parentId, 'main', "Parent is the Checkpoint's branch, not the branch the engineer was on");
  assert.equal(nb.forkEraIdx, 2);
  assert.equal(w.eraIdx, 2);
  assert.equal(w.files['Makefile'], 'at-checkpoint', 'Live world is the Checkpoint state');
  assert.deepEqual(w.timelineNodes.map((n) => n.eraIdx), [1], 'Nodes come from the Checkpoint moment');
  const mainB = w.timeline.branches.find((b) => b.id === 'main');
  assert.equal(mainB.head.world.files['Makefile'], 'later-main', 'Main keeps its later future');

  // A Checkpoint saved before F02 (no branchId) forks from the active branch
  const legacy = State.saveCheckpoint('legacy', 'manual');
  delete legacy.branchId;
  const activeBefore = State.get().world.timeline.activeId;
  State.restoreCheckpoint(legacy.id);
  const tl = State.get().world.timeline;
  assert.equal(tl.branches.length, 4);
  assert.equal(tl.branches[3].parentId, activeBefore, 'Legacy Checkpoint forks from the active branch');
  State.resetAll();
});

// F02 step 5. The Phone Timeline Tree lists branches and switches to an abandoned one
check('F02: Phone Timeline lists branches and switches on click', () => {
  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  A.WorldView.handleAction('world-start', makeEl('start'));
  const w = A.State.get().world;
  w.eraIdx = 3;
  w.files['Makefile'] = 'main-at-era3';
  w.timelineNodes = [{ eraIdx: 1, eraId: 'era-1', name: 'E1', outcome: 'clean', snapshot: { files: Object.assign({}, w.files, { Makefile: 'era1' }) } }];
  A.WorldSim.rewindToTimeline(w, 1, { profile: A.State.get().profile });

  A.PhoneView.handleAction('phone-toggle');
  A.PhoneView.handleAction('phone-tab', makeEl('tab-timeline', { 'data-tab': 'timeline' }));
  let html = els['phone-root'].innerHTML;
  const rows = html.match(/class="timeline-branch[ "]/g) || [];
  assert.equal(rows.length, 2, 'Two branch rows render');
  assert.ok(html.includes('Main') && html.includes('B2 · from Era 1'), 'Branch labels render');
  assert.ok(/timeline-branch is-active[^>]*data-branch="b2-/.test(html), 'Active branch row is highlighted');
  assert.ok(html.includes('data-action="phone-switch-branch" data-branch="main"'), 'Abandoned branch has a Switch button');
  assert.equal((html.match(/data-action="phone-switch-branch"/g) || []).length, 1, 'Active branch has no Switch button');
  assert.ok(html.includes('Era 3'), 'Abandoned branch shows the Era it was left in');
  assert.equal(html.includes('timeline-size-warn'), false, 'No size warning for a small save');

  A.PhoneView.handleAction('phone-switch-branch', makeEl('sw', { 'data-branch': 'main' }));
  const w2 = A.State.get().world;
  assert.equal(w2.timeline.activeId, 'main', 'Clicking Switch makes Main active');
  assert.equal(w2.eraIdx, 3);
  assert.equal(w2.files['Makefile'], 'main-at-era3');

  w2.files['big.txt'] = 'x'.repeat(3.2 * 1024 * 1024);
  A.PhoneView.handleAction('phone-toggle');
  A.PhoneView.handleAction('phone-tab', makeEl('tab-timeline', { 'data-tab': 'timeline' }));
  html = els['phone-root'].innerHTML;
  assert.ok(html.includes('timeline-size-warn'), 'Phone warns once the save passes ~3 MB');
  delete w2.files['big.txt'];
});

// F03 step 1. Each Era carries a Canonical Stack delta; buildCanonicalStack folds Eras 0..N over the repo defaults
check('F03: every Era carries a Canonical Stack delta and buildCanonicalStack folds them cumulatively', () => {
  const eras = WORLD_DATA.WORLD_ERAS;
  eras.forEach((era) => {
    const cs = era.canonicalStack;
    assert.ok(cs && typeof cs === 'object', `${era.id} has a canonicalStack`);
    assert.ok(cs.files && typeof cs.files === 'object', `${era.id} canonicalStack.files`);
    assert.ok(cs.topology && typeof cs.topology === 'object', `${era.id} canonicalStack.topology`);
    assert.ok(cs.deploy && typeof cs.deploy === 'object', `${era.id} canonicalStack.deploy`);
  });

  const defaults = { Makefile: 'A=0\nB=0', 'apps/proxy/Dockerfile': 'X=0', 'platform/k8s/deployment.yaml': 'k: v' };
  const fake = [
    { id: 'e0', canonicalStack: { files: { Makefile: { A: '1' } }, topology: {}, deploy: {} } },
    { id: 'e1', canonicalStack: { files: { Makefile: { B: '2' }, 'apps/proxy/Dockerfile': { X: '3' } }, topology: { gpu2Cordoned: true }, deploy: { lastCommitSha: 'canon01' } } },
    { id: 'e2', canonicalStack: { files: { Makefile: { A: '9' } }, topology: {}, deploy: {} } }
  ];
  const before = JSON.stringify({ defaults, fake });
  const kv = (s, f) => WorldSim.parseKeyValues(s.files[f]);

  const s0 = WorldSim.buildCanonicalStack(0, { eras: fake, defaults });
  assert.deepEqual(kv(s0, 'Makefile'), { A: '1', B: '0' }, 'Era 0 applies only its own delta');
  assert.equal(s0.files['apps/proxy/Dockerfile'], 'X=0', 'Untouched files stay at the repo default');
  assert.deepEqual(s0.workingFiles, s0.files, 'Working Tree equals Live Cluster: nothing unapplied');
  assert.deepEqual(s0.deployState.gitCommitted, ['Makefile'], 'Touched files count as committed');
  assert.deepEqual(s0.deployState.gitStaged, []);
  assert.equal(s0.deployState.imageBuilt, false, 'No image build until the Dockerfile changes');
  assert.equal(s0.topology.gpu2Cordoned, false, 'Topology starts from the default');

  const s1 = WorldSim.buildCanonicalStack(1, { eras: fake, defaults });
  assert.deepEqual(kv(s1, 'Makefile'), { A: '1', B: '2' }, 'Deltas apply cumulatively');
  assert.deepEqual(kv(s1, 'apps/proxy/Dockerfile'), { X: '3' });
  assert.equal(s1.topology.gpu2Cordoned, true, 'Topology delta applies');
  assert.equal(s1.deployState.imageBuilt, true, 'Dockerfile change means the image was built');
  assert.equal(s1.deployState.imagePushed, true, 'and pushed');
  assert.equal(s1.deployState.lastCommitSha, 'canon01', 'Deploy delta applies');
  assert.deepEqual(s1.deployState.gitCommitted.slice().sort(), ['Makefile', 'apps/proxy/Dockerfile']);

  const s2 = WorldSim.buildCanonicalStack(2, { eras: fake, defaults });
  assert.deepEqual(kv(s2, 'Makefile'), { A: '9', B: '2' }, 'A later Era overrides an earlier key');
  assert.equal(s2.topology.gpu2Cordoned, true, 'Earlier topology carries forward');
  assert.equal(JSON.stringify({ defaults, fake }), before, 'Inputs are not mutated');

  const real = WorldSim.buildCanonicalStack(eras.length - 1);
  assert.deepEqual(Object.keys(real.files).sort(), Object.keys(WORLD_DATA.WORLD_REPO_DEFAULTS).sort(), 'Real data builds every repo file');
});

// F03 step 2. Each cumulative Canonical Stack clears its Era's exit targets but stays brittle
function canonicalWorld(eraIdx) {
  const s = WorldSim.buildCanonicalStack(eraIdx);
  const w = WorldSim.createDefaultWorld();
  Object.assign(w, { files: s.files, workingFiles: s.workingFiles, topology: s.topology, deployState: s.deployState });
  w.eraIdx = eraIdx;
  w.activeFaults = [];
  w.lockdown = false;
  w.penalties = {};
  return w;
}

check("F03: each cumulative Canonical Stack clears that Era's exit targets", () => {
  const w0 = canonicalWorld(0);
  w0.eraIdx = 1;
  const e1Ids = WorldSim.evaluateWorld(w0).issues.map((i) => i.id);
  ['e1-make', 'e1-vm', 'e1-folders'].forEach((id) => {
    assert.ok(!e1Ids.includes(id), `Era 0 base clears ${id}`);
  });
  w0.eraIdx = 2;
  assert.ok(!WorldSim.evaluateWorld(w0).issues.some((i) => i.id === 'e1-gwapi'), 'Era 0 base clears e1-gwapi in Era 2');

  for (let n = 1; n < WORLD_DATA.WORLD_ERAS.length; n++) {
    const m = WorldSim.evaluateWorld(canonicalWorld(n));
    const crit = m.issues.filter((i) => i.severity === 'crit').map((i) => i.id);
    assert.deepEqual(crit, [], `Era ${n} Canonical Stack has no crit issues`);
    assert.equal(m.eraReadyDebt, true, `Era ${n} Canonical Stack can ship`);
    assert.equal(m.eraReadyClean, false, `Era ${n} Canonical Stack is passing but brittle, not clean`);
    assert.deepEqual(WorldSim.getUnappliedFiles(canonicalWorld(n)), [], `Era ${n} arrives fully applied`);
  }
});

check('F03: each Era owning Recurring Faults leaves at least one unresolved', () => {
  const faults = WORLD_DATA.RECURRING_FAULTS;
  const owning = [...new Set(faults.map((f) => f.minEra))].sort();
  assert.deepEqual(owning, [2, 3, 4, 5, 6], 'Eras 2-6 own Recurring Faults');
  [3, 4, 6].forEach((n) => {
    const w = canonicalWorld(n);
    const parsed = WorldSim.parseAllFiles(w.files);
    const open = faults.filter((f) => f.minEra === n && !f.isResolved(parsed, w)).map((f) => f.id);
    assert.ok(open.length >= 1, `Era ${n} Canonical Stack leaves a Recurring Fault unresolved`);
  });
  const w2 = canonicalWorld(2);
  const p2 = WorldSim.parseAllFiles(w2.files);
  const w3 = canonicalWorld(3);
  const p3 = WorldSim.parseAllFiles(w3.files);
  const byId = Object.fromEntries(faults.map((f) => [f.id, f]));
  assert.equal(byId['fault-oom137'].isResolved(p2, w2), true, 'Era 2: the Era 2 stack (cpu_limit_cores 4) clears e1-cgroup, so oom137 agrees (F14)');
  assert.equal(byId['fault-xid79'].isResolved(p3, w3), false, 'Era 3: GPU-2 never cordoned keeps xid79 open');
});

// F03 step 3. The Era 0 skip path applies exactly the Era 0 Canonical Stack delta (one definition)
check('F03: applyMinimalEra0Base applies exactly the Era 0 Canonical Stack delta', () => {
  const era0 = WORLD_DATA.WORLD_ERAS[0];
  const real = era0.canonicalStack;
  const kv = (w, f) => WorldSim.parseKeyValues(w.files[f]);

  const w = WorldSim.createDefaultWorld();
  BeginnerGuide.applyMinimalEra0Base(w);
  const expected = WorldSim.buildCanonicalStack(0);
  Object.keys(WORLD_DATA.WORLD_REPO_DEFAULTS).forEach((f) => {
    assert.deepEqual(kv(w, f), WorldSim.parseKeyValues(expected.files[f]), `${f} matches the Era 0 Canonical Stack`);
  });

  era0.canonicalStack = {
    files: { Makefile: { REBUILD_CMD: 'probe-x' }, 'platform/gpu/fleet.yaml': { xid79_action: 'probe-y' } },
    topology: {},
    deploy: {}
  };
  try {
    const p = WorldSim.createDefaultWorld();
    BeginnerGuide.applyMinimalEra0Base(p);
    assert.equal(kv(p, 'Makefile').REBUILD_CMD, 'probe-x', 'Skip path follows the Era 0 delta data');
    assert.equal(kv(p, 'platform/gpu/fleet.yaml').xid79_action, 'probe-y');
    assert.equal(kv(p, 'Makefile').CLOUD_VM, 'container-only', 'Keys outside the delta are not hardcoded');
    assert.equal(kv(p, 'platform/k8s/deployment.yaml').ingress, 'ingress-nginx');
  } finally {
    era0.canonicalStack = real;
  }
});

// F04 step 1. A jump from Era a to b fills only the deltas of the Eras skipped past (a..b-1)
const F04_DEFAULTS = { Makefile: 'A=0\nB=0\nC=0', 'apps/proxy/Dockerfile': 'X=0', 'platform/k8s/deployment.yaml': 'k: v' };
const F04_FAKE = [
  { id: 'e0', canonicalStack: { files: { Makefile: { A: 'zero' } }, topology: {}, deploy: {} } },
  { id: 'e1', canonicalStack: { files: { Makefile: { A: '1' } }, topology: {}, deploy: {} } },
  { id: 'e2', canonicalStack: { files: { Makefile: { B: '2' } }, topology: { gpu2Cordoned: true }, deploy: {} } },
  { id: 'e3', canonicalStack: { files: { 'apps/proxy/Dockerfile': { X: '3' }, Makefile: { A: '3' } }, topology: {}, deploy: { lastCommitSha: 'canon03' } } },
  { id: 'e4', canonicalStack: { files: { Makefile: { C: '4' } }, topology: { burstActiveUntilSec: 99 }, deploy: {} } }
];
function f04World() {
  const w = WorldSim.createDefaultWorld();
  w.files = Object.assign({}, F04_DEFAULTS);
  w.workingFiles = Object.assign({}, F04_DEFAULTS);
  return w;
}

check('F04: a jump fills deltas a..b-1 only', () => {
  const w = f04World();
  WorldSim.fillCanonicalSpan(w, 1, 4, { eras: F04_FAKE, defaults: F04_DEFAULTS });
  const mk = WorldSim.parseKeyValues(w.files.Makefile);
  assert.equal(mk.A, '3', 'Era 1 then Era 3 deltas apply in order (later Era wins within the span)');
  assert.equal(mk.B, '2', 'Era 2 delta applies');
  assert.equal(mk.C, '0', 'Era 4 (the target) delta is NOT applied: you land at its start');
  assert.equal(WorldSim.parseKeyValues(w.files['apps/proxy/Dockerfile']).X, '3');
  assert.equal(w.topology.gpu2Cordoned, true, 'Topology delta of a skipped Era applies');
  assert.equal(w.topology.burstActiveUntilSec, 0, 'Target Era topology delta not applied');
  assert.equal(w.deployState.lastCommitSha, 'canon03', 'Deploy delta of a skipped Era applies');
  assert.equal(w.deployState.imageBuilt, true, 'Dockerfile delta means the image was built');
  assert.equal(w.deployState.imagePushed, true);
  assert.deepEqual(w.workingFiles, w.files, 'Arrives fully applied when nothing was unapplied');

  const z = f04World();
  WorldSim.fillCanonicalSpan(z, 0, 1, { eras: F04_FAKE, defaults: F04_DEFAULTS });
  assert.equal(WorldSim.parseKeyValues(z.files.Makefile).A, 'zero', 'A jump 0->1 applies the Era 0 delta only');

  const n = f04World();
  WorldSim.fillCanonicalSpan(n, 3, 3, { eras: F04_FAKE, defaults: F04_DEFAULTS });
  assert.deepEqual(n.files, F04_DEFAULTS, 'An empty span changes nothing');
});

check('F04: a delta overwrites only keys still at the repo default', () => {
  const w = f04World();
  w.files.Makefile = 'A=mine\nB=0\nC=0';
  w.workingFiles.Makefile = 'A=mine\nB=0\nC=0';
  w.workingFiles['apps/proxy/Dockerfile'] = 'X=draft';
  w.topology.gpu2Cordoned = 'player';
  w.deployState.gitCommitted = ['platform/k8s/deployment.yaml'];
  WorldSim.fillCanonicalSpan(w, 1, 4, { eras: F04_FAKE, defaults: F04_DEFAULTS });

  const live = WorldSim.parseKeyValues(w.files.Makefile);
  assert.equal(live.A, 'mine', 'A key the player touched is kept on the Live Cluster');
  assert.equal(live.B, '2', 'Untouched keys in the same file are filled');
  assert.equal(WorldSim.parseKeyValues(w.workingFiles.Makefile).A, 'mine', 'and kept in the Working Tree');
  assert.equal(WorldSim.parseKeyValues(w.files['apps/proxy/Dockerfile']).X, '3', 'Live Cluster key at default is filled');
  assert.equal(WorldSim.parseKeyValues(w.workingFiles['apps/proxy/Dockerfile']).X, 'draft', 'Unapplied Working Tree edit is kept');
  assert.deepEqual(WorldSim.getUnappliedFiles(w), ['apps/proxy/Dockerfile'], 'The pre-jump edit stays unapplied');
  assert.equal(w.topology.gpu2Cordoned, 'player', 'Topology the player changed is kept');
  assert.deepEqual(w.deployState.gitCommitted.slice().sort(), ['Makefile', 'apps/proxy/Dockerfile', 'platform/k8s/deployment.yaml'], 'gitCommitted is a union');
});

// F04 step 2. A forward jump fills the skipped span, keeps Carry-Over neutral, and marks a Jumped Career
check('F04: a forward jump marks a Jumped Career with neutral Carry-Over', () => {
  const fresh = WorldSim.createDefaultWorld();
  assert.deepEqual(fresh.jumpedEras, [], 'A fresh world has no skipped Eras');
  assert.equal(WorldSim.isJumpedCareer(fresh), false);

  const w = WorldSim.createDefaultWorld();
  const base = WorldSim.buildCanonicalStack(0);
  Object.assign(w, { files: base.files, workingFiles: base.workingFiles, topology: base.topology, deployState: base.deployState });
  w.started = true;
  w.eraIdx = 1;
  w.carryOver.techDebt = 10;
  w.carryOver.auditRisk = 5;
  w.carryOver.eraOutcomes = { 'era-0': 'clean' };
  w.workingFiles['apps/proxy/Dockerfile'] = w.files['apps/proxy/Dockerfile'] + '\n# pre-jump draft';
  const preJumpMakefile = w.files.Makefile;

  WorldSim.jumpToEra(w, 4);
  assert.equal(w.eraIdx, 4, 'Lands in Era 4');
  const crit = WorldSim.evaluateWorld(w).issues.filter((i) => i.severity === 'crit' && i.eraIdx < 4).map((i) => i.id);
  assert.deepEqual(crit, [], 'Skipped Eras 1-3 arrive at their Canonical Stack: no crit issues from them');
  assert.equal(w.carryOver.techDebt, 10, 'Played-Era debt is kept, skipped Eras add none');
  assert.equal(w.carryOver.auditRisk, 5);
  assert.deepEqual(w.carryOver.eraOutcomes, { 'era-0': 'clean', 'era-1': 'skipped', 'era-2': 'skipped', 'era-3': 'skipped' });
  assert.deepEqual(w.jumpedEras, [1, 2, 3], 'The skipped Eras are recorded');
  assert.equal(WorldSim.isJumpedCareer(w), true);
  assert.deepEqual(w.jumpUnapplied, ['apps/proxy/Dockerfile'], 'Pre-jump unapplied files are recorded');
  assert.deepEqual(WorldSim.getUnappliedFiles(w), ['apps/proxy/Dockerfile'], 'and stay unapplied');
  const node1 = w.timelineNodes.find((n) => n.eraIdx === 1);
  assert.ok(node1, 'The Era left behind is snapshotted to the Timeline');
  assert.equal(node1.snapshot.files.Makefile, preJumpMakefile, 'with its pre-jump stack');

  const filesAfter = JSON.stringify(w.files);
  WorldSim.jumpToEra(w, 2);
  assert.equal(w.eraIdx, 2);
  assert.equal(JSON.stringify(w.files), filesAfter, 'A backward jump does not fill the stack');
  assert.deepEqual(w.jumpedEras, [1, 2, 3], 'or change the skipped list');

  const h = WorldSim.hydrateWorld({ started: true, schemaVersion: 3, eraIdx: 2 });
  assert.deepEqual(h.jumpedEras, [], 'Old saves load with no skipped Eras');
  assert.deepEqual(h.jumpUnapplied, []);
});

// F04 step 3. The Era Mission Panel flags pre-jump unapplied Working Tree changes until they are applied
check('F04: the Mission Panel flags pre-jump unapplied changes', () => {
  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  A.WorldView.handleAction('world-start', makeEl('start'));
  els['world-mission-rail'] = makeEl('world-mission-rail');
  const w = A.State.get().world;
  const draft = w.files['apps/proxy/Dockerfile'] + '\n# pre-jump draft';
  w.workingFiles['apps/proxy/Dockerfile'] = draft;
  A.WorldSim.jumpToEra(w, 3);
  A.WorldView.renderMissionRail();
  let html = els['world-mission-rail'].innerHTML;
  assert.ok(html.includes('jump-unapplied-banner'), 'Banner shows after a jump with unapplied files');
  assert.ok(html.includes('PRE-JUMP CHANGES NOT APPLIED'));
  assert.ok(html.includes('apps/proxy/Dockerfile'), 'Banner names the unapplied file');

  A.WorldSim.applyConfigEdit(w, 'apps/proxy/Dockerfile', draft);
  A.WorldView.renderMissionRail();
  html = els['world-mission-rail'].innerHTML;
  assert.ok(!html.includes('jump-unapplied-banner'), 'Banner clears once the file is applied');
  A.State.resetAll();
});

// F04 step 4. The Codex and the Phone Timeline show which Eras a Jumped Career skipped
check('F04: Codex and Phone show the skipped Eras', () => {
  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  A.WorldView.handleAction('world-start', makeEl('start'));
  const w = A.State.get().world;
  // The experienced start skips Era 0 (F04 step 5); model an earned career here.
  w.jumpedEras = [];
  delete w.carryOver.eraOutcomes['era-0'];

  A.App.openTool('codex');
  assert.ok(!els['view-codex'].innerHTML.includes('jumped-career-note'), 'An earned career shows no Jumped Career note');
  A.App.closeTool();

  A.WorldSim.jumpToEra(w, 4);
  w.jumpedEras = [0].concat(w.jumpedEras);
  A.App.openTool('codex');
  const codex = els['view-codex'].innerHTML;
  assert.ok(codex.includes('jumped-career-note'), 'Codex shows a Jumped Career note');
  assert.ok(codex.includes('Jumped Career'));
  assert.ok(codex.includes('Skipped Era 0, 1, 2, 3'), 'Codex lists the skipped Eras');
  A.App.closeTool();

  A.PhoneView.handleAction('phone-toggle');
  A.PhoneView.handleAction('phone-tab', makeEl('tab-timeline', { 'data-tab': 'timeline' }));
  const phone = els['phone-root'].innerHTML;
  const skippedNodes = phone.match(/class="timeline-node is-skipped"/g) || [];
  assert.equal(skippedNodes.length, 4, 'Era 0-3 nodes are marked skipped');
  assert.equal((phone.match(/>SKIPPED</g) || []).length, 4, 'with a SKIPPED pill each');
  A.State.resetAll();
});

// F04 step 5. Skipping Era 0 (experienced start, or leaving Era 0 unfinished) is the 0->1 jump
check('F04: skipping Era 0 runs the 0->1 jump path', () => {
  const viaJump = WorldSim.createDefaultWorld();
  viaJump.eraIdx = 0;
  WorldSim.jumpToEra(viaJump, 1);

  const s = WorldSim.createDefaultWorld();
  WorldSim.startFloor(s, { beginner: false, beginnerGuide: BeginnerGuide });
  assert.equal(s.eraIdx, 1);
  assert.deepEqual(s.files, viaJump.files, 'Experienced start fills the same stack as a 0->1 jump');
  assert.deepEqual(s.jumpedEras, [0], 'Era 0 is recorded as skipped');
  assert.equal(s.carryOver.eraOutcomes['era-0'], 'skipped');
  assert.equal(WorldSim.isJumpedCareer(s), true);

  const g = WorldSim.createDefaultWorld();
  g.eraIdx = 0;
  g.files.Makefile = WorldSim.setKeyInFile(g.files.Makefile, 'REBUILD_CMD', 'mine');
  g.workingFiles.Makefile = g.files.Makefile;
  WorldSim.graduateEra0(g, { completed: false, beginnerGuide: BeginnerGuide, stateApi: {} });
  assert.equal(g.eraIdx, 1);
  assert.equal(WorldSim.parseKeyValues(g.files.Makefile).REBUILD_CMD, 'mine', 'An Era 0 key the player set is kept');
  assert.equal(WorldSim.parseKeyValues(g.files.Makefile).CLOUD_VM, WorldSim.parseKeyValues(viaJump.files.Makefile).CLOUD_VM, 'Untouched Era 0 keys are filled');
  assert.deepEqual(g.jumpedEras, [0]);

  const r = WorldSim.createDefaultWorld();
  r.started = true;
  r.eraIdx = 3;
  r.carryOver.eraOutcomes = { 'era-1': 'clean', 'era-2': 'debt' };
  WorldSim.enterEra0(r, { beginnerGuide: BeginnerGuide });
  WorldSim.graduateEra0(r, { completed: false, beginnerGuide: BeginnerGuide, stateApi: {} });
  assert.equal(r.eraIdx, 3, 'Leaving a revisited Era 0 returns to the Era the player left');
  assert.deepEqual(r.jumpedEras, [0], 'Only Era 0 is skipped, not the Eras already played');
  assert.deepEqual(r.carryOver.eraOutcomes, { 'era-1': 'clean', 'era-2': 'debt', 'era-0': 'skipped' });

  const done = WorldSim.createDefaultWorld();
  done.bootcampDone = true;
  done.started = true;
  done.eraIdx = 2;
  WorldSim.enterEra0(done, { beginnerGuide: BeginnerGuide });
  WorldSim.graduateEra0(done, { completed: false, beginnerGuide: BeginnerGuide, stateApi: {} });
  assert.deepEqual(done.jumpedEras, [], 'An Era 0 already completed is never marked skipped');
});

// F05 step 1. XP tiers are Levels; Rank is a separate ladder stored on world.rank (ADR-0010)
check('F05: XP tiers are Levels', () => {
  assert.equal(State.RANKS, undefined, 'RANKS is renamed');
  assert.equal(State.LEVELS.length, 8);
  assert.equal(State.getLevel(0).num, 1);
  assert.equal(State.getLevel(0).title, 'Level 1');
  assert.equal(State.getLevel(400).title, 'Level 2');
  assert.equal(State.getLevel(7200).num, 8);
  State.resetAll();
  const r = State.addXp(400);
  assert.equal(r.leveledUp, true);
  assert.equal(r.level.num, 2);
  assert.equal(r.rankedUp, undefined, 'XP never reports a Rank change');
  assert.equal(State.addXp(10).leveledUp, false);
  State.resetAll();
});

check('F05: Rank lives on world.rank', () => {
  const w = WorldSim.createDefaultWorld();
  assert.equal(w.rank, 0);
  assert.equal(State.getCareerTitle({ world: w }), 'Junior AI Platform Engineer');
  w.carryOver.eraOutcomes = { 'era-1': 'clean', 'era-2': 'debt', 'era-3': 'clean' };
  w.rank = 1;
  assert.equal(State.getCareerTitle({ world: w }), 'Mid-Level AI Platform Engineer', 'Rank comes from world.rank, not the Era count');
  w.rank = 3;
  assert.equal(State.getCareerTitle({ world: w }), 'Staff AI Platform Engineer');

  const old = WorldSim.createDefaultWorld();
  delete old.rank;
  old.carryOver.eraOutcomes = { 'era-0': 'skipped', 'era-1': 'clean', 'era-2': 'skipped', 'era-3': 'debt' };
  assert.equal(WorldSim.hydrateWorld(old).rank, 1, 'Legacy rank counts only clean/debt Eras 1-7');
  old.carryOver.eraOutcomes = { 'era-1': 'clean', 'era-2': 'clean', 'era-3': 'debt', 'era-4': 'clean', 'era-5': 'clean', 'era-6': 'clean' };
  assert.equal(WorldSim.hydrateWorld(old).rank, 3);
  const kept = WorldSim.createDefaultWorld();
  kept.rank = 2;
  assert.equal(WorldSim.hydrateWorld(kept).rank, 2, 'A stored rank is kept');

  const s = WorldSim.createDefaultWorld();
  WorldSim.startFloor(s, { beginner: false, beginnerGuide: BeginnerGuide });
  assert.equal(State.getCareerTitle({ world: s }), 'Junior AI Platform Engineer', 'Skipping Era 0 is no promotion');
});

check('F05: HUD shows Rank and Level separately', () => {
  assert.ok(indexHtml.includes('<span class="hud-lbl">RANK</span>'));
  assert.ok(indexHtml.includes('<span class="hud-lbl">LEVEL</span>'));
  assert.ok(!indexHtml.includes('<span class="hud-lbl">ROLE</span>'));
  assert.ok(!indexHtml.includes('<span class="hud-lbl">XP</span>'));
  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  A.State.resetAll();
  A.State.addXp(400);
  A.App.updateHud();
  assert.equal(els['hud-xp'].textContent, 'Lv 2 · 400 XP');
  assert.equal(els['hud-rank'].textContent, 'Junior AI Platform Engineer', 'XP never moves Rank');
  A.State.get().world.rank = 2;
  A.App.updateHud();
  assert.equal(els['hud-rank'].textContent, 'Senior AI Platform Engineer');
  A.State.resetAll();
});

// F05 step 2. Practice Drills raise Level only; never Rank or Carry-Over State (trust, debt, risk)
check('F05: Practice Drills never change Rank or Carry-Over', () => {
  State.resetAll();
  const st = State.get();
  st.world = WorldSim.createDefaultWorld();
  st.world.started = true;
  st.world.rank = 1;
  st.world.carryOver.techDebt = 10;
  const trustBefore = JSON.stringify(st.profile.npcTrust);
  const carryBefore = JSON.stringify(st.world.carryOver);
  const teamBefore = State.getTeamTrust();
  const xpBefore = st.xp;
  for (let i = 0; i < 6; i++) State.recordModuleAnswer('m1', true, false);
  State.recordModuleCheckpoint('m1', 95);
  State.recordIncidentResult(INCIDENTS[0].id, 10, true);
  State.recordMathResult(MATH_DRILLS[0].id, true);
  State.recordBlueprintResult(BLUEPRINTS[0].id, 95);
  State.recordInterviewScore(INTERVIEWS[0].id, 95);
  State.recordLightningScore(9);
  const after = State.get();
  assert.ok(after.xp > xpBefore, 'Drills still raise XP / Level');
  assert.equal(JSON.stringify(after.profile.npcTrust), trustBefore, 'Team trust untouched');
  assert.equal(State.getTeamTrust(), teamBefore);
  assert.equal(JSON.stringify(after.world.carryOver), carryBefore, 'Carry-Over untouched');
  assert.equal(after.world.rank, 1, 'Rank untouched');
  const texts = (after.world.notifications || []).map((n) => n.text).join(' | ');
  assert.ok(!/Trust/.test(texts), 'Drill notifications no longer promise trust: ' + texts);
  State.resetAll();
});

// F05 step 3. Rank changes only when an Era resolves, from Carry-Over State (ADR-0010)
function rankWorld(rank, outcomes, debt = 0, risk = 0) {
  const w = WorldSim.createDefaultWorld();
  w.rank = rank;
  w.carryOver = { techDebt: debt, auditRisk: risk, shortcuts: [], eraOutcomes: outcomes };
  return w;
}
const CLEAN = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`era-${i + 1}`, 'clean']));
// A clean Era history for a Canonical Stack world. The stack keeps earlier-Era warnings open, and since
// F14 a debt ship charges those too, so they are marked as already charged and only the current Era is billed.
function cleanCarryOver(w, sim = WorldSim) {
  const priorOpen = sim.evaluateWorld(w).issues.filter((i) => i.eraIdx < w.eraIdx).map((i) => i.id);
  return { techDebt: 0, auditRisk: 0, shortcuts: priorOpen, eraOutcomes: CLEAN(w.eraIdx - 1) };
}

check('F05: the Era boundary rule promotes one healthy step up to the ladder cap', () => {
  const R = WorldSim.rankAtEraBoundary;
  assert.equal(R(rankWorld(0, CLEAN(1)), 65), 0, 'One Era played: capped at Junior');
  assert.equal(R(rankWorld(0, CLEAN(2)), 65), 1, 'Healthy two Eras -> Mid-Level');
  assert.equal(R(rankWorld(1, CLEAN(3)), 90), 1, 'Three Eras played: capped at Mid-Level');
  assert.equal(R(rankWorld(1, CLEAN(4)), 90), 2, 'Four Eras played -> Senior');
  assert.equal(R(rankWorld(0, CLEAN(6)), 90), 1, 'At most one step per boundary');
  assert.equal(R(rankWorld(1, { 'era-1': 'clean', 'era-2': 'skipped', 'era-3': 'clean', 'era-4': 'clean' }), 90), 1, 'Skipped Eras do not count toward the cap');
  assert.equal(R(rankWorld(0, CLEAN(2), 20, 10), 60), 1, 'Debt 20 / risk 10 / trust 60 is still healthy');
  assert.equal(R(rankWorld(0, CLEAN(2), 30, 0), 90), 0, 'Debt above 20 holds');
  assert.equal(R(rankWorld(0, CLEAN(2), 0, 20), 90), 0, 'Risk above 10 holds');
  assert.equal(R(rankWorld(0, CLEAN(2)), 59), 0, 'Trust below 60 holds');
  assert.equal(R(rankWorld(2, CLEAN(6), 10, 0), 90), 2, 'Staff needs zero debt');
  assert.equal(R(rankWorld(2, CLEAN(6), 0, 0), 71), 2, 'Staff needs trust >= 72');
  assert.equal(R(rankWorld(2, CLEAN(6), 0, 0), 72), 3, 'Clean bar -> Staff');
  assert.equal(R(rankWorld(3, CLEAN(7), 90, 90), 10), 3, 'Rank never drops');
  assert.equal(R(rankWorld(2, CLEAN(4), 90, 90), 10), 2, 'Unhealthy holds rather than demotes');
});

check('F05: shipEra applies the rule and reports rankChange; Era 0 never moves Rank', () => {
  const stub = (t) => ({ getTeamTrust: () => t, addXp() {}, syncEraCodexUnlocks() {} });
  const up = canonicalWorld(4);
  up.rank = 1;
  up.carryOver = cleanCarryOver(up);
  const res = WorldSim.shipEra(up, 'debt', { stateApi: stub(80) });
  assert.equal(res.ok, true);
  assert.equal(up.rank, 2, 'Healthy Era 4 debt ship -> Senior');
  assert.deepEqual(res.rankChange, { from: 1, to: 2 });

  const hold = canonicalWorld(4);
  hold.rank = 1;
  hold.carryOver = { techDebt: 0, auditRisk: 0, shortcuts: [], eraOutcomes: CLEAN(3) };
  const res2 = WorldSim.shipEra(hold, 'debt', { stateApi: stub(50) });
  assert.equal(hold.rank, 1, 'Low trust holds Rank');
  assert.equal(res2.rankChange, null);

  const g = WorldSim.createDefaultWorld();
  g.eraIdx = 0;
  WorldSim.graduateEra0(g, { completed: true, beginnerGuide: BeginnerGuide, stateApi: stub(90) });
  assert.equal(g.rank, 0, 'Completing Era 0 never moves Rank');
});

check('F05: Boardroom toasts a promotion and the Codex ladder follows world.rank', () => {
  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  A.WorldView.handleAction('world-start', makeEl('start'));
  const w = A.State.get().world;
  const s4 = A.WorldSim.buildCanonicalStack(4);
  Object.assign(w, { files: s4.files, workingFiles: s4.workingFiles, topology: s4.topology, deployState: s4.deployState });
  Object.assign(w, { eraIdx: 4, activeFaults: [], lockdown: false, penalties: {}, rank: 1 });
  w.carryOver = cleanCarryOver(w, A.WorldSim);
  Object.keys(A.State.get().profile.npcTrust).forEach((id) => { A.State.get().profile.npcTrust[id] = 85; });
  A.WorldStationsView.handleAction('world-ship-debt', makeEl('ship'), w, {
    renderStationOnly() {}, walkToTarget() {}
  });
  const toasts = els['toast-host'].children.map((c) => c.textContent);
  assert.ok(toasts.includes('Promoted to Senior AI Platform Engineer'), 'Promotion toast: ' + toasts.join(' | '));

  w.rank = 2;
  w.carryOver.eraOutcomes = {};
  A.App.openTool('codex');
  const codex = els['view-codex'].innerHTML;
  assert.equal((codex.match(/ladder-card[^"]*is-reached/g) || []).length, 3, 'Junior, Mid and Senior reached from world.rank');
  assert.ok(/ladder-card is-current is-reached[\s\S]*?Senior AI Platform Engineer/.test(codex));
  A.App.closeTool();
  A.State.resetAll();
});

// F05 step 4. A Jumped Career gains at most one step per skipped Era, never above Senior from jumping
check('F05: a jump gains at most one step per skipped Era, capped at Senior', () => {
  const at = (eraIdx, rank, outcomes = {}) => {
    const w = rankWorld(rank, outcomes);
    w.eraIdx = eraIdx;
    w.started = true;
    return w;
  };
  let w = at(1, 0);
  WorldSim.jumpToEra(w, 2);
  assert.equal(w.rank, 0, 'Skipping 1 Era -> still Junior (cap 0 at 1 resolved)');

  w = at(1, 0);
  WorldSim.jumpToEra(w, 3);
  assert.equal(w.rank, 1, 'Skipping Eras 1-2 -> Mid-Level');

  w = at(1, 0);
  WorldSim.jumpToEra(w, 5);
  assert.equal(w.rank, 2, 'Skipping Eras 1-4 -> Senior');

  w = at(1, 0);
  WorldSim.jumpToEra(w, 7);
  assert.equal(w.rank, 2, 'Skipping Eras 1-6 never reaches Staff');

  w = at(3, 1, CLEAN(2));
  WorldSim.jumpToEra(w, 6);
  assert.equal(w.rank, 2, 'Mid-Level skipping Eras 3-5 -> Senior, not Staff');

  w = at(2, 0, CLEAN(1));
  WorldSim.jumpToEra(w, 3);
  assert.equal(w.rank, 1, 'Only the Era actually skipped counts (1 played + 1 skipped = 2 -> Mid-Level)');

  w = at(6, 3, CLEAN(6));
  WorldSim.jumpToEra(w, 7);
  assert.equal(w.rank, 3, 'An earned Staff is never lowered by a jump');

  w = at(6, 2, CLEAN(5));
  WorldSim.jumpToEra(w, 3);
  assert.equal(w.rank, 2, 'A backward jump does not change Rank');

  const s = WorldSim.createDefaultWorld();
  WorldSim.startFloor(s, { beginner: false, beginnerGuide: BeginnerGuide });
  assert.equal(s.rank, 0, 'Skipping Era 0 gives no step');
  const g = WorldSim.createDefaultWorld();
  g.eraIdx = 0;
  WorldSim.graduateEra0(g, { completed: false, beginnerGuide: BeginnerGuide });
  assert.equal(g.rank, 0, 'Leaving Era 0 unfinished gives no step');
});

// F05 step 5. A Jumped Career can't get the top Career Ending; rewinding restores that branch's Rank
check("F05: a Jumped Career can't get the top Career Ending", () => {
  const earned = rankWorld(3, CLEAN(5));
  assert.equal(WorldSim.computeEnding(earned, 90), 'staff-architect');
  const jumped = rankWorld(3, CLEAN(5));
  jumped.jumpedEras = [2];
  assert.equal(WorldSim.computeEnding(jumped, 90), 'firefighter-survivor', 'Top ending is locked for a Jumped Career');
  const jumpedBad = rankWorld(2, CLEAN(5), 0, 40);
  jumpedBad.jumpedEras = [0];
  assert.equal(WorldSim.computeEnding(jumpedBad, 90), 'audit-restructuring', 'Lower endings unchanged');

  const { ctx } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  const bw = A.WorldSim.createDefaultWorld();
  bw.endingId = 'firefighter-survivor';
  assert.ok(!A.WorldStationsView.renderBoardroom(bw, { getQuestStatus: () => ({}) }).includes('Jumped Career'), 'Earned career: no note');
  bw.jumpedEras = [1, 2];
  const html = A.WorldStationsView.renderBoardroom(bw, { getQuestStatus: () => ({}) });
  assert.ok(html.includes('Jumped Career — the Staff Architect ending must be earned without skipping Eras.'));
});

check("F05: rewinding restores that branch's Rank", () => {
  const stub = { getTeamTrust: () => 80, addXp() {}, syncEraCodexUnlocks() {} };
  const w = canonicalWorld(4);
  w.rank = 1;
  w.carryOver = cleanCarryOver(w);
  WorldSim.shipEra(w, 'debt', { stateApi: stub });
  assert.equal(w.rank, 2);
  const node4 = w.timelineNodes.find((n) => n.eraIdx === 4);
  assert.equal(node4.snapshot.rank, 1, 'Ship node keeps the Rank held when that Era started');
  w.rank = 3;
  WorldSim.saveEraSnapshot(w);
  assert.equal(w.timelineNodes.find((n) => n.eraIdx === 5).snapshot.rank, 3, 'saveEraSnapshot stores Rank');

  const profile = { npcTrust: { maya: 80 }, npcMood: { maya: 'calm' } };
  WorldSim.rewindToTimeline(w, 4, { profile });
  assert.equal(w.rank, 1, 'Rewind restores the Rank from that node');
  WorldSim.switchBranch(w, 'main', { profile });
  assert.equal(w.rank, 3, 'Switching back restores the abandoned branch Rank');

  const old = rankWorld(3, CLEAN(4));
  old.eraIdx = 4;
  old.timelineNodes = [{ eraIdx: 3, eraId: 'era-3', name: 'E3', outcome: 'clean', snapshot: { files: old.files, carryOver: { techDebt: 0, auditRisk: 0, shortcuts: [], eraOutcomes: CLEAN(2) } } }];
  WorldSim.rewindToTimeline(old, 3, { profile });
  assert.equal(old.rank, 1, 'Old nodes without rank fall back to the legacy rule');
});

// F06. Canonical player-facing names (GLOSSARY.md)
const F06_SOURCES = ['index.html', ...scriptMatches].map((rel) => ({ rel, src: fs.readFileSync(path.join(ROOT, rel), 'utf8') }));
function f06RenderedText() {
  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  A.WorldView.handleAction('world-start', makeEl('start'));
  const out = [];
  A.PhoneView.handleAction('phone-toggle');
  for (const tab of ['home', 'inbox', 'alerts', 'timeline', 'evidence', 'stations', 'settings']) {
    A.PhoneView.handleAction('phone-tab', makeEl('tab-' + tab, { 'data-tab': tab }));
    out.push(els['phone-root'].innerHTML);
  }
  const w = A.State.get().world;
  const sctx = {
    openStation() {}, walkToTarget() {}, renderStationOnly() {}, renderFloorHudPill() {}, renderMissionRail() {}, runShellCommand() {},
    focusNoScroll() {}, scrollDialogToLatest() {},
    getQuestStatus: () => ({
      spec: { eraIdx: 1, blueprintId: 'bp-capstone-repo', blueprintTitle: 'Capstone Blueprint', mathSim: { simId: 'scaling', label: 'Capacity Simulator' }, moduleIds: ['m0'], incidentIds: ['inc-drill-01'], interviewFilter: 'Concept' },
      blueprintDone: false, blueprintPct: 0, mathCount: 0, drillCorrectCount: 0, drillDone: false, pagerSolvedCount: 0, pagerDone: false,
      interviewDone: false, bootcampCount: 0, bootcampDone: false
    })
  };
  for (const st of ['desk', 'rack', 'whiteboard', 'warroom', 'boardroom']) out.push(A.WorldStationsView.renderStation(st, w, sctx));
  out.push(JSON.stringify(A.WORLD_STATIONS.map((s) => [s.label, s.sub, s.phoneName, s.overlayTitle])));
  return { A, els, text: out.join('\n') };
}

// F06 step 1. 'Your Desk' is shown as Desk everywhere
check('F06: Your Desk is shown as Desk everywhere', () => {
  for (const { rel, src } of F06_SOURCES) {
    assert.equal(/your desk/i.test(src), false, `"Your Desk" still in ${rel}`);
  }
  const desk = WORLD_DATA.WORLD_STATIONS.find((s) => s.id === 'desk');
  assert.equal(desk.label, 'DESK');
  assert.equal(desk.phoneName, 'Desk (Shell & Repo)');
  const { text } = f06RenderedText();
  assert.equal(/your desk/i.test(text), false, 'Rendered Phone / Stations never say Your Desk');
  assert.ok(text.includes('<span class="phone-app-label">Desk</span>'), 'Phone app tile says Desk');
});

// F06 step 2. The pager drill tool is Incident Labs; only the Phone's alert app is called Pager
function f06StripCode(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/AIPE\.Pager\w*/g, '');
}
check('F06: the drill tool is Incident Labs and only the Phone alert app is Pager', () => {
  for (const { rel, src } of F06_SOURCES) {
    if (rel === 'js/views/phone.js') continue;
    const m = f06StripCode(src).match(/.{0,40}\bPager\b.{0,40}/);
    assert.equal(m, null, `Player-facing "Pager" outside the Phone app in ${rel}: ${m && m[0]}`);
    assert.equal(/hands-on labs?/i.test(src), false, `"Hands-On Labs" still in ${rel}`);
    assert.equal(/Fix Workbench/.test(src), false, `"Fix Workbench" still in ${rel}`);
  }
  const { A, els, text } = f06RenderedText();
  assert.ok(text.includes('War Room Incident Lab'), 'War Room quest card names the Incident Lab');
  assert.ok(text.includes(`Browse All ${INCIDENTS.length} Incident Labs`), 'War Room links to all Incident Labs');
  assert.ok(text.includes("This Era's Incident Labs"), 'War Room lists this Era\'s Incident Labs');
  const war = A.WORLD_STATIONS.find((s) => s.id === 'warroom');
  assert.equal(war.sub, 'Incident Labs & Chaos Drills');
  A.PhoneView.handleAction('phone-tab', makeEl('tab-alerts', { 'data-tab': 'alerts' }));
  assert.ok(els['phone-root'].innerHTML.includes('<strong class="phone-app-title">Pager</strong>'), 'Phone alert app is titled Pager');
  A.App.openTool('pager');
  const pv = els['view-pager'] ? els['view-pager'].innerHTML : '';
  assert.ok(pv.includes('<h1>Incident Labs</h1>'), 'Pager drill view is headed Incident Labs');
  const st = A.State.get();
  st.world.activeFaults = [];
  A.State.recordIncidentResult(INCIDENTS[0].id, 9, false);
  const note = (st.world.notifications || []).find((n) => n.from === 'WAR ROOM');
  assert.ok(note && note.text.startsWith('Incident Lab mastered (9/10)'), 'Mastery toast says Incident Lab');
});

// F06 step 3. The Phone and Stations open the legacy tools under the Practice Drill name
check('F06: the Phone and Stations open drill tools under the Practice Drill name', () => {
  const DRILLS = {
    campaign: 'Practice Drill · Module Drills & Concept Checks',
    pager: 'Practice Drill · Incident Labs',
    mathlab: 'Practice Drill · Whiteboard Calculator & Simulators',
    codelab: 'Practice Drill · Code Labs',
    architect: 'Practice Drill · System Design Studio',
    interview: 'Practice Drill · Mock Interviewer & 60s Blitz'
  };
  assert.ok(indexHtml.includes('<strong id="tool-drawer-title">Practice Drill</strong>'), 'Default drawer title is Practice Drill');
  const { A, els, text } = f06RenderedText();
  assert.ok(text.includes('<span class="phone-app-label">Practice Drills</span>'), 'Phone app tile says Practice Drills');
  const w = A.State.get().world;
  for (const [tool, title] of Object.entries(DRILLS)) {
    A.PhoneView.handleAction('phone-toggle');
    A.PhoneView.handleAction('phone-open-tool', makeEl('t', { 'data-tool': tool }));
    assert.equal(els['tool-drawer-title'].textContent, title, `Phone opens ${tool} as a Practice Drill`);
    A.App.closeTool && A.App.closeTool();
    A.WorldStationsView.handleAction('world-open-tool', makeEl('t', { 'data-tool': tool }), w, {});
    assert.equal(els['tool-drawer-title'].textContent, title, `Station opens ${tool} as a Practice Drill`);
  }
  A.App.openTool('codex');
  assert.equal(els['tool-drawer-title'].textContent, 'Career Codex, Dossier & Field Manual', 'Career Codex is not a Practice Drill');
});

// F06 step 4. No player-facing text says Chapter, Campaign, Workbench, Sandbox or Hands-On Labs
const F06_BANNED = /\b(chapters?|campaigns?|workbench(es)?|sandbox(es)?|hands-on labs?)\b/i;
// Real infrastructure uses of "sandbox", not the game term (F06 Q3)
const F06_SANDBOX_OK = /non-root sandbox|sandbox GPUs|sandbox budget|sandbox billing|sandbox spend|CNCF Sandbox|daemon sandbox/gi;
function f06VisibleLiterals(rel, src) {
  src = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '');
  const lits = rel.endsWith('.html')
    ? [src.replace(/<script[\s\S]*?<\/script>/g, '')]
    : [...src.matchAll(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g)].map((m) => m[0].slice(1, -1));
  return lits
    .filter((l) => !/^[a-z][\w-]*$/.test(l)) // ids, tool keys, actions
    .map((l) => l.replace(/\s(class|id|data-[\w-]+|aria-[\w-]+|for|src|href)="[^"]*"/g, '').replace(F06_SANDBOX_OK, ''));
}
check('F06: no player-facing text uses legacy names', () => {
  const hits = [];
  for (const { rel, src } of F06_SOURCES) {
    for (const l of f06VisibleLiterals(rel, src)) {
      const m = l.match(new RegExp('.{0,40}' + F06_BANNED.source + '.{0,30}', 'i'));
      if (m) hits.push(`${rel}: ${m[0]}`);
    }
  }
  assert.deepEqual(hits, [], 'Legacy names in player-facing text:\n' + hits.join('\n'));
  assert.ok(f06VisibleLiterals('x.js', "x = 'Open the Campaign'").some((l) => F06_BANNED.test(l)), 'Scanner catches a banned word');
  assert.equal(f06VisibleLiterals('x.js', "openTool('campaign')").length, 0, 'Scanner skips tool ids');
  const beats = BeginnerGuide.STAGE0_STORY_BEATS;
  assert.equal(beats['after-s0-git'].title, 'Foundation 1/5 · Git & Origin Live');
  assert.equal(beats['after-s0-docker'].title, 'Foundation 2/5 · Image on ghcr.io');
  assert.equal(beats['after-s0-k8s-cp'].title, 'Foundation 3/5 · Control Plane Ready');
  assert.equal(beats['after-s0-k8s-worker'].title, 'Foundation 4/5 · vLLM & Proxy Up');
  const { A, els } = f06RenderedText();
  A.App.openTool('codex', { tab: 'artifacts' });
  assert.ok(els['view-codex'].innerHTML.includes('across your Kestrel AI career'), 'Codex speaks of a career, not a campaign');
});

// F07. README describes the Floor in glossary terms
const README = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');

// F07 step 1. The README describes eight Eras (Era 0 through Era 7) on the Floor
check('F07: README describes eight Eras on the Floor', () => {
  const eras = WORLD_DATA.WORLD_ERAS;
  assert.equal(eras.length, 8);
  for (const e of eras) {
    const row = README.split('\n').find((l) => l.includes(`Era ${e.num}`) && l.includes(e.name));
    assert.ok(row, `README names Era ${e.num} as ${e.name}`);
  }
  assert.equal(/Era 8\b/.test(README), false, 'No Era 8');
  assert.ok(/^## The Floor & the Eight Eras$/m.test(README), 'README has a Floor & Eras section');
  assert.ok(/five \*\*Foundations\*\*/.test(README), 'Era 0 builds five Foundations');
  for (const s of WORLD_DATA.WORLD_STATIONS) {
    const name = s.phoneName.replace(/\s*\(.*\)$/, '');
    assert.ok(README.includes(name), `README names the ${name} Station`);
  }
});

// F07 step 2. README uses only glossary terms; Practice Drill counts match the data
check('F07: README uses glossary terms and live Practice Drill counts', () => {
  const m = README.match(new RegExp('.{0,40}' + F06_BANNED.source + '.{0,30}', 'i'));
  assert.equal(m, null, `Legacy name in README: ${m && m[0]}`);
  for (const term of ['Floor', 'Station', 'Phone', 'Timeline Tree', 'Practice Drill', 'Rank', 'Level', 'Era', 'Incident Lab', 'Career Codex']) {
    assert.ok(README.includes(term), `README uses the glossary term ${term}`);
  }
  assert.ok(/^## Practice Drills & Career Codex$/m.test(README), 'README has a Practice Drills section');
  const counts = [
    [ALL_QUESTIONS.length, 'drill questions'],
    [INCIDENTS.length, 'Incident Labs'],
    [MATH_DRILLS.length, 'worked whiteboard math problems'],
    [BLUEPRINTS.length, 'system-design blueprints'],
    [INTERVIEWS.length, 'mock interview prompts'],
    [LIGHTNING_CARDS.length, 'Lightning Triage cards']
  ];
  for (const [n, what] of counts) {
    assert.ok(README.includes(`${n} ${what}`), `README says "${n} ${what}"`);
  }
});

// F07 step 3. How to Play, Controls and Verification still work as written
function f07Section(title) {
  const m = README.match(new RegExp('^## ' + title + '$([\\s\\S]*?)(?=^## |(?![\\s\\S]))', 'm'));
  assert.ok(m, `README has a "## ${title}" section`);
  return m[1];
}
check('F07: README How to Play, Controls and Verification work as written', () => {
  const play = f07Section('How to Play');
  assert.ok(play.includes('`index.html`') && fs.existsSync(path.join(ROOT, 'index.html')), 'How to Play opens index.html');
  assert.ok(play.includes('python -m http.server 8000'), 'How to Play keeps the local server command');

  const controls = f07Section('Controls');
  const fmt = (code) => '`' + code.replace(/^Key/, '') + '`';
  const kb = State.DEFAULT_KEYBINDS;
  assert.ok(controls.includes([kb.moveUp, kb.moveLeft, kb.moveDown, kb.moveRight].map(fmt).join(' ')), 'Controls list the default walk keys');
  assert.ok(controls.includes(fmt(kb.interact)), 'Controls list the interact key');
  assert.ok(controls.includes(fmt(kb.phone)), 'Controls list the Phone key');
  assert.ok(controls.includes('`Space`') && kb.pause === 'Space', 'Controls list the pause key');
  assert.ok(controls.includes('`/`') && kb.codex === 'Slash', 'Controls list the Codex search key');
  assert.ok(controls.includes('`Esc`'), 'Controls list Esc');
  assert.ok(/rebind/i.test(controls), 'Controls say keys can be rebound');

  const verify = f07Section('Verification');
  assert.ok(verify.includes('node tests/verify.mjs') && fs.existsSync(path.join(ROOT, 'tests/verify.mjs')), 'Verification runs tests/verify.mjs');
  assert.equal(/\d+-suite/.test(verify), false, 'Verification does not hard-code a suite count');
});

// F08. Capacity and sizing math: independent formulas, one convention
const F08_GIB = 2 ** 30;
const f08Src = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
// replicas = ceil(peak / users_per_replica * 1.25) + 1 ; warm min = ceil(peak / users_per_replica)
function f08Replicas(peak, usersPerReplica) {
  return Math.ceil((peak / usersPerReplica) * 1.25) + 1;
}
const F08_70B = (() => {
  const replicas = f08Replicas(500, 100);
  return { replicas, gpus: replicas * 2, warm: Math.ceil(500 / 100), costEur: replicas * 2 * 730 * 3 };
})();
const F08_70B_FILES = [
  'data/curriculum.js', 'data/math-drills.js', 'data/questions-m7-m10.js', 'data/architectures.js',
  'data/career-codex.js', 'data/world-eras.js', 'data/interviews.js', 'js/world-sim.js',
  'js/world-npcs.js', 'js/world-shell.js', 'js/visuals.js'
];

// F08 step 1. 70B@500 uses one rounding rule everywhere and states its users-per-replica assumption
check('F08: 70B@500 uses one rounding rule (8 replicas / 16 H100s at 100 users/replica, 2k context)', () => {
  assert.deepEqual(F08_70B, { replicas: 8, gpus: 16, warm: 5, costEur: 35040 });
  const gpuLabel = `${F08_70B.gpus} H100`;
  for (const rel of F08_70B_FILES) {
    const src = f08Src(rel);
    assert.ok(src.includes(gpuLabel), `${rel} states ${gpuLabel}`);
    for (const bad of [/\b14 H100/, /\b7 replicas\b/, /\b7 reps?\b/, /\b7x2\b/, /7\? Wait/, /headroom \(round to 6\)/, /headroom \(`?6`?\)/, /30,660 EUR/]) {
      assert.equal(bad.test(src), false, `${rel} still has old 70B@500 sizing: ${bad}`);
    }
  }
  // Worked texts state the assumption (100 users/replica), the context (2,000 tokens) and the rule result
  const mod10 = MODULES.find((m) => m.id === 'm10');
  const worked = {
    'curriculum m10': JSON.stringify(mod10),
    'math-24': JSON.stringify(MATH_DRILLS.find((d) => d.id === 'math-24')),
    'bp-70b-500': JSON.stringify(BLUEPRINTS.find((b) => b.id === 'bp-70b-500')),
    'int-l10-1': JSON.stringify(INTERVIEWS.find((q) => q.id === 'int-l10-1')),
    'world-eras runbook': JSON.stringify(WORLD_DATA.WORLD_RUNBOOKS),
    'npc k-70b-h100': f08Src('js/world-npcs.js').split('\n').find((l) => l.includes('Llama-3-70B @ 500') || l.includes('70B @ 500 concurrent')) || ''
  };
  for (const [name, text] of Object.entries(worked)) {
    assert.ok(/100 users\/replica/.test(text), `${name} states 100 users/replica`);
    assert.ok(/2,000|2k/.test(text), `${name} states 2,000-token context`);
    assert.ok(text.includes('8 replicas') || text.includes('8 TP=2 replicas'), `${name} says 8 replicas`);
    assert.equal(/\b8k\b|8192/.test(text) && name.startsWith('npc'), false, `${name} must not size 70B@500 at 8k`);
  }
  assert.ok(JSON.stringify(MODULES).includes(`${F08_70B.gpus} H100s = 35,040 EUR`), 'cost line is 16 x 730 x 3 = 35,040 EUR');

  // Graded answers
  const m24 = MATH_DRILLS.find((d) => d.id === 'math-24');
  assert.equal(m24.expected, F08_70B.gpus, 'math-24 expects 16 H100s');
  const q70 = Q_M7_M10.find((q) => /How many total \*\*H100 GPUs\*\*/.test(q.prompt || ''));
  assert.ok(q70, 'the 70B GPU-count question exists');
  assert.equal(q70.expected, F08_70B.gpus, 'the 70B GPU-count question expects 16');
  const s70 = BLUEPRINTS.find((b) => b.id === 'bp-70b-500').sections.find((s) => s.id === 's70-sizing').prompts.find((p) => p.id === 's70-3');
  assert.ok(s70.options[s70.answer].includes('8 replicas (16 H100s)') && s70.options[s70.answer].includes('warm min of 5'), 'blueprint answer is 8 replicas (16 H100s), warm min 5');
  const lt52 = LIGHTNING_CARDS.find((c) => c.id === 'lt-52');
  assert.equal(lt52.options[lt52.answer], '8 replicas (16 H100s)', 'lightning card answer is 8 replicas (16 H100s)');

  // The Era 5 Floor check accepts 16 and flags 14
  const rule = WorldSim.ISSUE_RULES.find((r) => r.id === 'e5-14h100');
  assert.equal(rule.check({ tm: { staff_70b_h100_count: '16' } }), false, 'e5 sizing check passes at 16');
  assert.equal(rule.check({ tm: { staff_70b_h100_count: '14' } }), true, 'e5 sizing check flags 14');
  assert.ok(rule.detail.includes('16') && !/\b8k\b/.test(rule.symptom + rule.why), 'e5 rule text says 16 and drops the 8k claim');
});

// F08 step 2. The 8B INT4 + FP8 KV figure says ~60 users at 4k and ~30 at 8k
const F08_TEXT_FILES = [
  ...fs.readdirSync(path.join(ROOT, 'data')).filter((f) => f.endsWith('.js')).map((f) => 'data/' + f),
  ...fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js')).map((f) => 'js/' + f)
];
function f08L4(weightBytes, kvBytes) {
  const usable = ((24e9 / F08_GIB) * 0.9);
  const weights = (8.03e9 * weightBytes) / F08_GIB;
  const kvGiB = usable - weights - 1.5;
  const tokens = (kvGiB * F08_GIB) / (2 * 32 * 8 * 128 * kvBytes);
  return { usable, weights, kvGiB, tokens, at4k: Math.floor(tokens / 4000), at8k: Math.floor(tokens / 8192) };
}
check('F08: 8B INT4+FP8 KV is ~60 users @4k and ~30 @8k', () => {
  const fp8 = f08L4(0.5, 1);
  assert.equal(fp8.at4k, 60);
  assert.equal(fp8.at8k, 29); // "~30"
  for (const rel of F08_TEXT_FILES) {
    f08Src(rel).split('\n').forEach((line, i) => {
      if (!/fp8/i.test(line) || !/int4|\bL4\b/i.test(line)) return;
      if (!/~`?60`?\s*(users|concurrent|w\/|with)|\(~`?60`? users/i.test(line) && !/~`?60`?\)/.test(line)) return;
      const where = `${rel}:${i + 1}`;
      assert.equal(/60`?\s*(concurrent\s*)?8k/i.test(line), false, `${where} quotes ~60 users at 8k`);
      assert.ok(/\b4k\b|4,000/i.test(line), `${where} quotes ~60 INT4+FP8 KV users without saying 4k`);
    });
  }
  for (const [rel, needle] of [['js/world-sim.js', "id: 'e2-quant'"], ['js/world-npcs.js', 'Paper capacity rule']]) {
    const src = f08Src(rel);
    const chunk = src.slice(src.indexOf(needle), src.indexOf(needle) + 900);
    assert.ok(/~`?30`?\s*(concurrent\s*)?(users\s*)?(at\s*|@\s*)`?8k/i.test(chunk), `${rel} ${needle} states ~30 users at 8k`);
  }
});

// F08 step 3. One memory convention: GB -> GiB first, 0.9 once, minus weights and working memory (GiB)
function f08H100Pair() {
  const one = (80e9 / F08_GIB) * 0.9;
  const usable = 2 * one;
  const weights = 70.6e9 / F08_GIB;
  const kvGiB = usable - weights - 4;
  const tokens = (kvGiB * F08_GIB) / (2 * 80 * 8 * 128 * 2);
  return { one, usable, weights, kvGiB, tokens, at4k: Math.floor(tokens / 4000), at2k: Math.floor(tokens / 2000) };
}
check('F08: GiB memory math applies 0.9 once (L4 20.1 GiB, 2x H100 134.1 GiB)', () => {
  const bf16 = f08L4(2, 2);
  const int4 = f08L4(0.5, 2);
  const h = f08H100Pair();
  const g = (x) => x.toFixed(1);
  assert.deepEqual([g(bf16.usable), g(bf16.weights), g(bf16.kvGiB), bf16.at4k, bf16.at8k], ['20.1', '15.0', '3.7', 7, 3]);
  assert.deepEqual([g(int4.weights), g(int4.kvGiB), int4.at4k], ['3.7', '14.9', 30]);
  assert.deepEqual([g(h.one), g(h.usable), g(h.weights), g(h.kvGiB), h.at4k, h.at2k], ['67.1', '134.1', '65.8', '64.4', 52, 105]);

  const banned = [/20\.25 GiB/, /22\.5 GiB/, /71\.6 GiB/, /143\.3 GiB/, /73\.5/, /15\.0 GiB/, /144 GB usable/, /160 GB \* 0\.9/,
    /\b241k\b|241,000/, /~123,000|~123k/, /~4 GiB/, /~4 users @ 8k/, /`~4` @ `8k`/, /~18\.75 GiB/];
  for (const rel of F08_TEXT_FILES) {
    const src = f08Src(rel);
    for (const bad of banned) assert.equal(bad.test(src), false, `${rel} still has old memory figure ${bad}`);
  }
  const m25 = MATH_DRILLS.find((d) => d.id === 'math-25');
  assert.ok(m25.prompt.includes(`${g(bf16.usable)} GiB`) && m25.prompt.includes(`${g(int4.kvGiB)} GiB`), 'math-25 uses 20.1 GiB usable and 14.9 GiB KV');
  const m26 = MATH_DRILLS.find((d) => d.id === 'math-26');
  assert.ok(m26.prompt.includes(`${g(h.usable)} GiB`) && m26.prompt.includes(`${g(h.kvGiB)} GiB`), 'math-26 uses 134.1 GiB usable and 64.4 GiB KV');
  assert.equal(m26.expected, h.at4k, 'math-26 expects ~52 users at 4k');
  const runbook = JSON.stringify(WORLD_DATA.WORLD_RUNBOOKS);
  for (const v of [g(h.one), g(bf16.usable), g(h.kvGiB)]) assert.ok(runbook.includes(`${v} GiB`), `capacity runbook states ${v} GiB`);
  const m3 = JSON.stringify(MODULES.find((m) => m.id === 'm3'));
  assert.ok(m3.includes(`${g(h.kvGiB)} GiB`) && m3.includes(`~${h.at4k} users`), 'curriculum m3 states 64.4 GiB KV and ~52 users');
  const design = {
    'curriculum m10': JSON.stringify(MODULES.find((m) => m.id === 'm10')),
    'bp-70b-500': JSON.stringify(BLUEPRINTS.find((b) => b.id === 'bp-70b-500')),
    'int-l10-1': JSON.stringify(INTERVIEWS.find((q) => q.id === 'int-l10-1')),
    'q 70B users/replica': JSON.stringify(Q_M7_M10.find((q) => /users fit per replica/.test(q.prompt || '')))
  };
  for (const [name, text] of Object.entries(design)) {
    assert.ok(text.includes(`${g(h.usable)} GiB`) && text.includes(`${g(h.kvGiB)} GiB`), `${name} sizes the 70B replica in GiB (134.1 usable, 64.4 KV)`);
  }
});

// F08 step 4. INT4 decode ceilings use the INT4 weight size (decimal GB, bandwidth in GB/s)
check('F08: INT4 decode ceilings use INT4 weights (L4 ~75, H100 ~830 tok/s)', () => {
  const int4Gb = 8.03 * 0.5;
  const l4 = Math.round(300 / int4Gb);
  const h100 = Math.round(3350 / int4Gb / 10) * 10;
  assert.deepEqual([l4, h100], [75, 830]);
  for (const rel of F08_TEXT_FILES) {
    f08Src(rel).split('\n').forEach((line, i) => {
      if (!/int4/i.test(line) || !/decode ceiling/i.test(line) || !/\d tok\/s/.test(line)) return;
      const where = `${rel}:${i + 1}`;
      assert.equal(/~?19 tok\/s|~?200 tok\/s/.test(line), false, `${where} gives INT4 the BF16 decode ceilings`);
      assert.ok(line.includes(`~${l4} tok/s`) && line.includes(`~${h100} tok/s`), `${where} states INT4 ceilings ~${l4} / ~${h100} tok/s`);
    });
  }
  const m3 = MODULES.find((m) => m.id === 'm3');
  assert.ok(m3.keyTakeaways.some((t) => /8B INT4/.test(t) && t.includes(`~${l4} tok/s`)), 'curriculum m3 INT4 takeaway states the INT4 ceilings');
});

// F08 step 5. calcCapacity computes in GiB and its presets match the worked text
check('F08: calcCapacity uses GiB and matches the text', () => {
  const [b, q, h] = SIMULATOR_PRESETS.capacity;
  assert.deepEqual([b.paramsB, q.paramsB, h.paramsB], [8.03, 8.03, 70.6], 'presets use 8.03B and 70.6B');
  const bf16 = f08L4(2, 2);
  const int4 = f08L4(0.5, 1);
  const pair = f08H100Pair();
  const rb = calcCapacity(b);
  const rq = calcCapacity(q);
  const rh = calcCapacity(h);
  const near = (a, e, what) => assert.ok(Math.abs(a - e) < 0.01, `${what}: ${a} vs ${e}`);
  near(rb.totalVram, 24e9 / F08_GIB, '8B BF16 total GiB');
  near(rb.usableVram, bf16.usable, '8B BF16 usable GiB');
  near(rb.weightsGb, bf16.weights, '8B BF16 weights GiB');
  near(rb.kvRoomGb, bf16.kvGiB, '8B BF16 KV GiB');
  assert.equal(rb.maxUsers, bf16.at4k);
  near(rq.weightsGb, int4.weights, '8B INT4 weights GiB');
  assert.equal(rq.kvKiBPerTok, 64);
  assert.equal(rq.maxUsers, int4.at4k);
  near(rh.usableVram, pair.usable, '70B usable GiB');
  near(rh.kvRoomGb, pair.kvGiB, '70B KV GiB');
  assert.equal(rh.maxUsers, pair.at2k);
  assert.deepEqual([rb.maxUsers, rq.maxUsers, rh.maxUsers], [7, 60, 105]);
  assert.equal(Math.round(rh.decodeCeiling), 95, 'decode ceiling still uses decimal GB weights vs GB/s bandwidth');
  assert.equal(Math.round(rq.decodeCeiling), 75);
  const ml = f08Src('js/views/mathlab.js');
  assert.equal(/' GB<\/span>'/.test(ml), false, 'Math Lab legend labels weights / working / KV in GiB');
  assert.ok(/GiB TOTAL/.test(ml) && /GiB @/.test(ml), 'Math Lab VRAM header shows GiB total and usable');
});

// F08 step 6. Every capacity worked example recomputes from its formula
check('F08: every capacity worked example recomputes from its formula', () => {
  // Little's law fleet: 10 req/s * 20 s = 200 in flight, one rule, users per L4 from the GiB math
  const inflight = 10 * 20;
  const perL4 = { bf16: f08L4(2, 2).at4k, int4: f08L4(0.5, 2).at4k, fp8kv: f08L4(0.5, 1).at4k };
  const fleet = Object.fromEntries(Object.entries(perL4).map(([k, u]) => [k, f08Replicas(inflight, u)]));
  assert.deepEqual(fleet, { bf16: 37, int4: 10, fp8kv: 6 });
  const l4CostEur = fleet.fp8kv * 730 * 1;
  assert.equal(l4CostEur, 4380);
  const curText = JSON.stringify(MODULES);
  const codexText = JSON.stringify(CAREER_CODEX);
  assert.ok(curText.includes(`${fleet.bf16} BF16 vs ${fleet.int4} INT4 vs ${fleet.fp8kv} INT4+FP8 KV GPUs`), 'curriculum Little\'s law fleet is 37 / 10 / 6');
  assert.ok(codexText.includes(`\`${fleet.bf16}\` vs \`${fleet.int4}\` vs \`${fleet.fp8kv}\` GPUs`), 'codex Little\'s law fleet is 37 / 10 / 6');
  assert.ok(curText.includes(`${fleet.fp8kv}x L4 = 4,380 EUR`) && codexText.includes('`4,380 EUR` 8B'), '8B INT4 fleet cost is 6 x 730 x 1 = 4,380 EUR');

  // The 40 req/s drill states the same rule it grades
  const rule40 = 'ceil(40 / 6 * 1.25) + 1';
  assert.equal(f08Replicas(40, 6), 10);
  const m23 = MATH_DRILLS.find((d) => d.id === 'math-23');
  const q40 = Q_M7_M10.find((q) => /Peak = 40 req\/s/.test(q.prompt || ''));
  for (const [name, item] of [['math-23', m23], ['campaign 40 req/s', q40]]) {
    const text = JSON.stringify(item);
    assert.ok(text.includes(rule40), `${name} states ${rule40}`);
    assert.equal(/ceil\(40\/6\)` -> |ceil\(40\/6\) = 7/.test(text), false, `${name} no longer rounds before the headroom`);
  }
  assert.equal(q40.expected, f08Replicas(40, 6) * 2);

  // Every drill's worked steps state its own graded answer
  for (const d of MATH_DRILLS) {
    const forms = [String(d.expected), d.expected.toLocaleString('en-US')];
    assert.ok(forms.some((x) => d.steps.includes(x)), `${d.id} steps state the answer ${d.expected}`);
  }

  // No old figure survives anywhere in the game text
  // ("14 H100s minimum just for static state" in questions-m4-m6 is a different, correct 1,120 GB / 80 GB sum: F08 Q11.)
  const leftovers = [/\b14 H100(?!s minimum just for static state)/, /\b7 replicas\b/, /7\? Wait/, /143\.3 GiB/, /20\.25 GiB/, /~60 concurrent 8k/, /\b38 BF16\b/, /`38` vs/,
    /5x L4 = 3,650/, /3,650 EUR/, /73\.5 GiB/, /144 GB usable/];
  for (const rel of F08_TEXT_FILES) {
    const src = f08Src(rel);
    for (const bad of leftovers) assert.equal(bad.test(src), false, `${rel} still has ${bad}`);
  }
});

// F09: vLLM content matches the V1 engine
const F09_FILES = F08_TEXT_FILES;
const f09Src = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

check('F09: Drill 4 is fixed by partial-prefill knobs, not by enabling chunked prefill', () => {
  const d4 = INCIDENTS.find((i) => i.id === 'inc-drill-04');
  const text = JSON.stringify(d4);
  assert.equal(/enable[-_]chunked[-_]prefill/.test(text), false, 'Drill 4 must not tell you to enable chunked prefill (always on in V1)');
  assert.ok(text.includes('--max-num-partial-prefills') && text.includes('--long-prefill-token-threshold'), 'Drill 4 fix names the partial-prefill knobs');
  assert.ok(text.includes('Chunked prefill is enabled with max_num_batched_tokens=2048'), 'd4-c2 shows the V1 log line');
  const c1 = d4.commands.find((c) => c.id === 'd4-c1');
  assert.ok(c1.output.includes('vllm:kv_cache_usage_perc') && c1.output.includes('vllm:request_prompt_tokens'), 'd4-c1 uses V1 metric names');
  const lab = PagerLabs.getLab('inc-drill-04');
  const keys = lab.controls.filter((c) => c.isTarget).map((c) => c.key).sort();
  assert.deepEqual(keys, ['long_prefill_token_threshold', 'max_num_partial_prefills']);
  const clean = {};
  for (const c of lab.controls) clean[c.key] = c.isTarget ? c.target : c.initial;
  assert.equal(PagerLabs.evaluatePatch(lab, clean).cleanSingleFix, true, 'clean partial-prefill patch passes');
  const bigBudget = lab.controls.find((c) => c.key === 'max_num_batched_tokens');
  assert.ok(bigBudget && !bigBudget.isTarget, 'raising max_num_batched_tokens is a decoy');
  assert.equal(PagerLabs.evaluatePatch(lab, { ...clean, max_num_batched_tokens: 32768 }).cleanSingleFix, false, 'raising the batched-tokens budget is not the clean fix');
  const budgetOnly = { ...Object.fromEntries(lab.controls.map((c) => [c.key, c.initial])), max_num_batched_tokens: 32768 };
  assert.equal(PagerLabs.evaluatePatch(lab, budgetOnly).fixed, false, 'raising the budget alone does not fix it');
  assert.equal(JSON.stringify(lab).includes('enable_chunked_prefill'), false);
});

check('F09: Drill 5 reads the V1 KV metric', () => {
  const d5 = INCIDENTS.find((i) => i.id === 'inc-drill-05');
  const text = JSON.stringify(d5);
  assert.equal(text.includes('gpu_cache_usage'), false, 'Drill 5 must use vllm:kv_cache_usage_perc');
  assert.ok(text.includes('kv_cache_usage'), 'Drill 5 greps kv_cache_usage');
});

check('F09: m3-q11 shows the V1 startup log', () => {
  const q = Q_M0_M3.find((x) => x.id === 'm3-q11');
  assert.ok(q.terminal.includes('GPU KV cache size: 29,600 tokens'), 'V1 logs KV size in tokens');
  assert.ok(q.terminal.includes('Maximum concurrency for 4,096 tokens per request: 7.23x'));
  assert.equal(/GPU blocks|CPU blocks/.test(JSON.stringify(q)), false, 'no V0 block counts');
  assert.equal(Math.round((29600 / 4096) * 100) / 100, 7.23);
  assert.ok(q.options[q.answer].includes('29,600'));
});

check('F09: M5 teaches V1 defaults and the knobs that matter', () => {
  const m5 = MODULES.find((m) => m.id === 'm5');
  const flags = m5.keyTakeaways[0];
  assert.ok(flags.includes('--max-num-batched-tokens'), 'M5 key flags include --max-num-batched-tokens');
  assert.equal(flags.includes('--enable-prefix-caching'), false, 'prefix caching is not a flag to turn on in V1');
  assert.ok(/on by default/.test(flags) && flags.includes('--no-enable-prefix-caching'), 'M5 says prefix caching + chunked prefill are on by default');
  assert.equal(/chunked prefill\.?$/.test(m5.checkpoint.find((c) => /TTFT/.test(c))), false, 'checkpoint no longer ends on "chunked prefill" as an on/off check');
  assert.ok(m5.checkpoint.some((c) => /TTFT/.test(c) && /prefill budget/.test(c)));
  const q4 = Q_M4_M6.find((q) => q.id === 'm5-q4');
  const right = q4.options[q4.answer];
  assert.equal(/whether chunked prefill is enabled/.test(right), false);
  assert.ok(/max-num-batched-tokens/.test(right) && /partial prefills/.test(right), 'm5-q4 checks the chunked-prefill budget');
  for (const rel of ['data/career-codex.js', 'data/world-eras.js', 'data/interviews.js', 'data/curriculum.js']) {
    const src = f09Src(rel);
    assert.equal(/--enable-prefix-caching|--enable-chunked-prefill|enable `chunked prefill`|chunked prefill is (enabled|disabled)|chunked prefill setting/.test(src), false, `${rel} still treats prefix caching / chunked prefill as opt-in`);
  }
});

check('F09: fleet.yaml faults are prompt_layout and max_num_batched_tokens', () => {
  const fleet = WORLD_DATA.WORLD_REPO_DEFAULTS['platform/gpu/fleet.yaml'];
  assert.ok(/^prompt_layout: timestamp-first$/m.test(fleet), 'Era 2 starts with a timestamp at token 0');
  assert.ok(/^max_num_batched_tokens: 256$/m.test(fleet), 'Era 2 starts with a starved prefill budget');
  assert.equal(/vllm_prefix_cache|vllm_chunked_prefill/.test(fleet), false);
  const era2 = WORLD_DATA.WORLD_ERAS.find((e) => e.canonicalStack && e.canonicalStack.files && e.canonicalStack.files['platform/gpu/fleet.yaml'] && 'routing_pool' in e.canonicalStack.files['platform/gpu/fleet.yaml']);
  const cs = era2.canonicalStack.files['platform/gpu/fleet.yaml'];
  assert.equal(cs.prompt_layout, 'static-first');
  assert.ok(Number(cs.max_num_batched_tokens) >= 2048);
  assert.equal('vllm_prefix_cache' in cs || 'vllm_chunked_prefill' in cs, false);

  const issueIds = (w) => WorldSim.evaluateWorld(w).issues.map((i) => i.id);
  const w = WorldSim.createDefaultWorld();
  w.eraIdx = 3;
  assert.ok(issueIds(w).includes('e2-vllm'), 'broken defaults raise e2-vllm');
  WorldSim.patchFileKey(w, 'platform/gpu/fleet.yaml', 'prompt_layout', 'static-first');
  assert.ok(issueIds(w).includes('e2-vllm'), 'still raised while the prefill budget is 256');
  WorldSim.patchFileKey(w, 'platform/gpu/fleet.yaml', 'max_num_batched_tokens', '1024');
  assert.ok(issueIds(w).includes('e2-vllm'), 'still raised below 2048');
  WorldSim.patchFileKey(w, 'platform/gpu/fleet.yaml', 'max_num_batched_tokens', '2048');
  assert.equal(issueIds(w).includes('e2-vllm'), false, 'static-first + 2048 clears e2-vllm');
  WorldSim.patchFileKey(w, 'platform/gpu/fleet.yaml', 'prompt_layout', 'timestamp-first');
  assert.ok(issueIds(w).includes('e2-vllm'), 'timestamp at token 0 alone raises e2-vllm');

  const fault = WORLD_DATA.RECURRING_FAULTS.find((f) => f.id === 'fault-prefix-drop');
  assert.equal(fault.isResolved({ 'platform/gpu/fleet.yaml': { prompt_layout: 'static-first', routing_pool: 'llmd-kv-aware' } }), true);
  assert.equal(fault.isResolved({ 'platform/gpu/fleet.yaml': { prompt_layout: 'timestamp-first', routing_pool: 'llmd-kv-aware' } }), false);
  assert.equal(fault.isResolved({ 'platform/gpu/fleet.yaml': { prompt_layout: 'static-first', routing_pool: 'round-robin' } }), false);
  assert.equal(/vllm_prefix_cache|vllm_chunked_prefill/.test(JSON.stringify(fault) + fault.isResolved.toString()), false);

  const sh = WorldSim.createDefaultWorld();
  sh.eraIdx = 3;
  WorldSim.patchFileKey(sh, 'platform/gpu/fleet.yaml', 'routing_pool', 'llmd-kv-aware');
  assert.ok(WorldShell.exec(sh, 'vllm metrics').output.join(' ').includes('4%'), 'timestamp-first busts the prefix hit rate');
  WorldSim.patchFileKey(sh, 'platform/gpu/fleet.yaml', 'prompt_layout', 'static-first');
  assert.ok(WorldShell.exec(sh, 'vllm metrics').output.join(' ').includes('82%'), 'static-first + llm-d restores the hit rate');

  // The clean Era 2 ship walkthrough can only pass e2-vllm with the new keys.
  for (const rel of ['js/world-sim.js', 'js/world-shell.js', 'js/world-topology.js', 'js/world-npcs.js', 'data/world-eras.js']) {
    const src = f09Src(rel);
    assert.equal(/vllm_prefix_cache|vllm_chunked_prefill/.test(src), false, `${rel} still uses the old vllm_* keys`);
  }
});

check('F09: Drill 3 matches vLLM reserving gpu_memory_utilization at startup', () => {
  const d3 = INCIDENTS.find((i) => i.id === 'inc-drill-03');
  const text = JSON.stringify(d3);
  assert.equal(/assumed whole GPU/i.test(text), false, 'vLLM does not "assume" the GPU at runtime; it reserves its budget at startup');
  const c3 = d3.commands.find((c) => c.id === 'd3-c3');
  assert.ok(c3.output.includes('gpu_memory_utilization=0.50') && /reserved/i.test(c3.output) && /startup/i.test(c3.output), 'd3-c3 shows the startup reservation');
  assert.ok(/reserv\w* .*at startup|at startup.*reserv/i.test(d3.phase3Cause.explanation), 'cause explanation states the startup reservation');
  const lab = PagerLabs.getLab('inc-drill-03');
  assert.equal(lab.causeHintTags.some((t) => /startup/i.test(t)), true, 'lab hint mentions the startup reservation');
  const q = Q_M7_M10.find((x) => x.id === 'm9-q7');
  const right = q.options[q.answer];
  assert.ok(/startup/i.test(right) && /time-slic/i.test(right), 'm9-q7 answer covers startup reservation + time-sliced neighbour');
  assert.ok(/reserv/i.test(q.explanation) && /startup/i.test(q.explanation));
  assert.equal(/activation\/KV headroom/.test(q.explanation), false);
});

check('F09: no vLLM V0 terms anywhere in game text', () => {
  const banned = [/gpu_cache_usage/, /# ?(GPU|CPU) blocks:/, /\bGPU blocks are\b/, /enable[-_]chunked[-_]prefill/i, /enableChunkedPrefill/,
    /(?<!no-)enable[-_]prefix[-_]caching/, /vllm_prefix_cache/, /vllm_chunked_prefill/, /gpu_executor\.py/];
  for (const rel of F09_FILES) {
    const src = f09Src(rel);
    for (const bad of banned) assert.equal(bad.test(src), false, `${rel} still has V0 term ${bad}`);
  }
});

// ---- F10: SLO burn alerts and eval statistics ----
const F10_PAGE_RULE = '14.4x-1h-5m-or-6x-6h-30m';
const F10_TICKET_RULE = '3x-24h-2h-or-1x-3d-6h';

check('F10: e4-burn needs the OR\'d multi-window burn rules', () => {
  const issueIds = (w) => WorldSim.evaluateWorld(w).issues.map((i) => i.id);
  const w = WorldSim.createDefaultWorld();
  w.eraIdx = 6;
  assert.ok(issueIds(w).includes('e4-burn'), 'broken defaults raise e4-burn');
  WorldSim.patchFileKey(w, 'platform/ops/governance.yaml', 'page_burn_rule', '14.4x-1h-and-6x-6h');
  WorldSim.patchFileKey(w, 'platform/ops/governance.yaml', 'ticket_burn_rule', '3x-24h');
  assert.ok(issueIds(w).includes('e4-burn'), 'the AND form without short windows still raises e4-burn');
  WorldSim.patchFileKey(w, 'platform/ops/governance.yaml', 'page_burn_rule', F10_PAGE_RULE);
  assert.ok(issueIds(w).includes('e4-burn'), 'ticket rule without windows still raises e4-burn');
  WorldSim.patchFileKey(w, 'platform/ops/governance.yaml', 'ticket_burn_rule', F10_TICKET_RULE);
  assert.equal(issueIds(w).includes('e4-burn'), false, 'OR\'d long+short windows clear e4-burn');
  const gov = WORLD_DATA.WORLD_REPO_DEFAULTS['platform/ops/governance.yaml'];
  assert.ok(gov.includes(F10_PAGE_RULE) && gov.includes(F10_TICKET_RULE), 'governance.yaml comment shows the correct rules');
  const issue = WorldSim.evaluateWorld(Object.assign(WorldSim.createDefaultWorld(), { eraIdx: 6 })).issues.find((i) => i.id === 'e4-burn');
  assert.ok(issue.detail.includes(F10_PAGE_RULE) && /\bOR\b/.test(issue.why) && /5m/.test(issue.why) && /30m/.test(issue.why), 'e4-burn explains the OR and the short windows');
  assert.ok(f09Src('js/world-npcs.js').includes(F10_PAGE_RULE), 'Maya teaches the correct page rule');
});

check('F10: burnRate = error rate / (1 - SLO target)', () => {
  assert.equal(WorldSim.SLO_TARGET, 0.999, 'the sim names its availability SLO');
  const expectBurn = (m) => Number((m.errorRatePct / 100 / (1 - WorldSim.SLO_TARGET)).toFixed(1));
  let sawSlow = false;
  let sawFault = false;
  for (let era = 1; era <= 7; era++) {
    const w = WorldSim.createDefaultWorld();
    w.eraIdx = era;
    if (era === 3) w.activeFaults = [{ id: 'fault-xid79' }];
    const m = WorldSim.evaluateWorld(w);
    if (m.ttftMs > 1000) sawSlow = true;
    if ((w.activeFaults || []).length) sawFault = true;
    assert.equal(m.burnRate, expectBurn(m), `era ${era}: burn ${m.burnRate}x must be err ${m.errorRatePct}% / (1 - 0.999)`);
  }
  assert.ok(sawSlow && sawFault, 'cases include a slow TTFT and an active fault, so no extras can hide');
  const clean = WorldSim.createDefaultWorld();
  clean.eraIdx = 0;
  const m0 = WorldSim.evaluateWorld(clean);
  assert.equal(m0.burnRate, expectBurn(m0), 'zero errors means zero burn (no floor)');
});

check('F10: Mathlab eval sim pairs with McNemar and agrees with the text', () => {
  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  const ML = ctx.AIPE.MathLabView;
  assert.equal(typeof ML.evalNoise, 'function', 'eval noise math is a pure, testable function');
  const unpaired = ML.evalNoise({ cases: 690, basePct: 88, candPct: 85, paired: false });
  assert.equal(unpaired.hiddenInNoise, true, '690 unpaired cases cannot see a 3-pt drop');
  const paired = ML.evalNoise({ cases: 690, basePct: 88, candPct: 85, paired: true, discordantPct: 8 });
  assert.equal(paired.hiddenInNoise, false, '690 paired cases see a 3-pt drop when 8% of cases flip');
  const flippy = ML.evalNoise({ cases: 690, basePct: 88, candPct: 85, paired: true, discordantPct: 20 });
  assert.equal(flippy.hiddenInNoise, true, 'pairing only helps when few cases flip between versions');
  assert.equal(Math.ceil(ML.evalNoise({ cases: 200, basePct: 90, candPct: 85, paired: false }).requiredN), 686, '5-pt unpaired n = 686');
  const n3 = ML.evalNoise({ cases: 200, basePct: 88, candPct: 85, paired: false }).requiredN;
  assert.ok(n3 > 1900 && n3 < 2100, `3-pt unpaired n is ~2,000 (got ${n3})`);
  const np = ML.evalNoise({ cases: 200, basePct: 88, candPct: 85, paired: true, discordantPct: 8 }).requiredN;
  assert.ok(np > 650 && np < 720, `3-pt paired n at 8% discordant is ~690 (got ${np})`);
  assert.ok(Math.abs(ML.evalNoise({ cases: 120, basePct: 88, candPct: 85, paired: false }).ci1 - 5.8) < 0.05, '120 cases at 88% = +/-5.8 pts');

  ML.openSim({ simId: 'eval' });
  const html = els['view-mathlab'].innerHTML;
  assert.ok(/data-sim-input="evPaired"/.test(html) && /data-sim-input="evDisc"/.test(html), 'paired toggle + discordant slider are shown');
  assert.equal(/Intervals overlap/i.test(html), false, 'the banner describes the difference test it runs');
  assert.ok(/within noise/i.test(html), 'default 200-case 90->85 is within noise');
});

const F10_TEXT_FILES = [...F08_TEXT_FILES, ...fs.readdirSync(path.join(ROOT, 'js/views')).filter((f) => f.endsWith('.js')).map((f) => 'js/views/' + f)];
const f10Literals = (rel) => f09Src(rel).match(/'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`|"(?:[^"\\\n]|\\.)*"/g) || [];

check('F10: eval sample sizes say whether they are paired or unpaired', () => {
  const m17 = MATH_DRILLS.find((d) => d.id === 'math-17');
  assert.ok(/unpaired|independent/i.test(m17.prompt) && /unpaired/i.test(m17.formula), 'math-17 is the unpaired two-proportion estimate');
  assert.ok(/McNemar/.test(m17.steps) && /discordant/i.test(m17.steps), 'math-17 explains the paired case');
  const m7 = MODULES.find((m) => m.id === 'm7');
  const m7text = JSON.stringify([m7.keyTakeaways, m7.formulasOrCommands, m7.checkpoint]);
  assert.ok(/McNemar/.test(m7text) && /discordant/i.test(m7text) && /unpaired/i.test(m7text), 'M7 teaches unpaired vs paired sizing');
  const lt41 = LIGHTNING_CARDS.find((c) => c.id === 'lt-41');
  assert.ok(/unpaired/i.test(lt41.options[lt41.answer]), 'lt-41 answer is labelled unpaired');
  const w = WorldSim.createDefaultWorld();
  w.eraIdx = 5;
  const e3 = WorldSim.evaluateWorld(w).issues.find((i) => /ci eval/i.test(i.title));
  assert.ok(/unpaired/i.test(e3.why) && /5-p(oin)?t/i.test(e3.why) && /discordant|flip/i.test(e3.why), 'e3 eval issue explains unpaired 5-pt vs paired dependence');
  // Any single string tying ~686/690/700 cases to a 3-point (88->85) drop must state the discordant-rate condition or that unpaired needs ~2,000.
  const threePt = /(-?\b3 ?%|\b3[- ]p(oin)?ts?\b|\b3[- ]point|88 ?% ?-+> ?85)/i;
  for (const rel of F10_TEXT_FILES) {
    for (const lit of f10Literals(rel)) {
      if (/\b(686|690|700)\b/.test(lit) && threePt.test(lit)) {
        assert.ok(/discordant|flip|2,000|2000/i.test(lit), `${rel}: ties ~690 cases to a 3-pt drop without the discordant-rate condition (or the ~2,000 unpaired size): ${lit.slice(0, 120)}`);
      }
    }
  }
});

check('F10: 120-case CI half-width is about +/-6 points', () => {
  const d10 = INCIDENTS.find((i) => i.id === 'inc-drill-10');
  const c = d10.commands.find((x) => /cases: 120/.test(x.output || ''));
  assert.ok(/±5\.8/.test(c.output) && !/±5\.4|±4-5/.test(c.output), '120 cases at 88% give +/-5.8 pts');
  const causeText = JSON.stringify(d10.phase3Cause || d10);
  assert.equal(/120-case eval suite had ±5% /.test(causeText), false, 'cause option no longer says +/-5%');
  assert.ok(/120-case eval suite had ~±6 pt/.test(causeText), 'cause option says ~+/-6 pts');
  const lab = PagerLabs.getLab('inc-drill-10');
  assert.ok(lab.causeHintTags.some((t) => /120 evals = ~±6 pt/.test(t)), 'lab hint says ~+/-6 pts');

  const w = WorldSim.createDefaultWorld();
  w.eraIdx = 5;
  const out = WorldShell.exec(w, 'promptfoo eval').output.join('\n');
  assert.ok(/±5\.8 pts/.test(out) && !/4\.2% noise margin/.test(out), 'promptfoo eval computes the half-width for 120 cases');
  WorldSim.patchFileKey(w, 'platform/llmops/gateway.yaml', 'ci_eval_cases', '200');
  assert.ok(/±4\.5 pts/.test(WorldShell.exec(w, 'promptfoo eval').output.join('\n')), 'and for 200 cases at 88%');
  const ev = w.evidence.find((e) => e.id === 'ev-eval-power');
  assert.ok(ev && !/4\.2% noise/.test(ev.summary), 'evidence summary uses the computed half-width');
});

check('F10: no AND burn rule, ad-hoc burn formula or stale eval noise figures', () => {
  const banned = [/14\.4x-1h-and-6x-6h/, /errorRatePct \* 4\.8/, /Intervals overlap/i, /±5\.4% 95% CI/, /4\.2% noise margin/, /120 evals = ~5%/,
    /120-case eval suite had ±5%/, /686 paired before-vs-after/];
  for (const rel of F10_TEXT_FILES) {
    const src = f09Src(rel);
    for (const bad of banned) assert.equal(bad.test(src), false, `${rel} still has ${bad}`);
  }
});

// ---- F11: GPU and Kubernetes facts ----
check('F11: L4 pool cannot clear isolation with mig', () => {
  const issueIds = (w) => WorldSim.evaluateWorld(w).issues.map((i) => i.id);
  const fleet = 'platform/gpu/fleet.yaml';
  const w = WorldSim.createDefaultWorld();
  w.eraIdx = 3;
  WorldSim.patchFileKey(w, fleet, 'gpu_isolation', 'mig');
  assert.ok(issueIds(w).includes('e2-mig'), 'H100 MIG alone leaves the L4 pool time-sliced');
  WorldSim.patchFileKey(w, fleet, 'l4_isolation', 'mig');
  assert.ok(issueIds(w).includes('e2-mig'), 'L4 has no MIG, so l4_isolation: mig does not clear it');
  WorldSim.patchFileKey(w, fleet, 'l4_isolation', 'whole');
  assert.equal(issueIds(w).includes('e2-mig'), false, 'H100 MIG + whole L4 clears e2-mig');
  WorldSim.patchFileKey(w, fleet, 'gpu_isolation', 'time-slicing');
  assert.ok(issueIds(w).includes('e2-mig'), 'a time-sliced H100 pool still raises e2-mig');
  const issue = WorldSim.evaluateWorld(Object.assign(WorldSim.createDefaultWorld(), { eraIdx: 3 })).issues.find((i) => i.id === 'e2-mig');
  assert.ok(/l4_isolation: whole/.test(issue.detail) && /L4 has no MIG/.test(issue.why), 'e2-mig explains the L4 rule');
  const era3 = (WORLD_DATA.ERAS || WORLD_DATA.WORLD_ERAS)[3];
  assert.equal(era3.canonicalStack.files[fleet].l4_isolation, 'whole', 'Era 3 Canonical Stack isolates L4 as whole GPUs');
  const tpl = WORLD_DATA.WORLD_REPO_DEFAULTS[fleet];
  assert.ok(/^l4_isolation: time-slicing$/m.test(tpl) && /L4 has no MIG/.test(tpl), 'fleet.yaml template has the L4 key and rule');
  assert.ok(/'l4_isolation'/.test(f09Src('js/world-topology.js')), 'rack topology can edit l4_isolation');
  assert.ok(/l4_isolation: whole/.test(f09Src('js/world-npcs.js')), 'Lukas teaches whole-GPU L4 isolation');
});

check('F11: CUDA incident is a major mismatch and explains minor-version compat', () => {
  const inc = INCIDENTS.find((i) => i.id === 'inc-case-cudadriver');
  const txt = JSON.stringify(inc);
  assert.ok(/CUDA_VERSION=13\.0/.test(txt) && /CUDA 13\.0/.test(txt), 'the new image is CUDA 13.0 (major version past the 12.4 driver)');
  assert.ok(/minor-version compat/i.test(inc.phase3Cause.explanation) && /PTX/.test(inc.phase3Cause.explanation), 'cause explains minor-version compat and PTX JIT');
  assert.equal(/12\.4` cannot run `12\.8|12\.8 runtime while host/.test(txt), false, 'no longer claims 12.8 cannot run on a 12.4 driver');
  const lab = PagerLabs.getLab('inc-case-cudadriver');
  assert.ok(JSON.stringify(lab).includes('nvidia/cuda:13.0') && !/12\.8-runtime \(too new/.test(JSON.stringify(lab)), 'pager lab broken image is CUDA 13.0');
  const m4 = JSON.stringify(MODULES.find((m) => m.id === 'm4'));
  assert.ok(/minor-version compat/i.test(m4) && !/driver 12\.4 vs image 12\.8 mismatches fail/.test(m4), 'M4 explains minor-version compat');
  assert.equal(/`12\.4` vs `12\.8` crash/.test(f09Src('data/career-codex.js')), false, 'codex no longer calls 12.4 vs 12.8 a crash');
});

check('F11: FSDP hang accounts for the NCCL watchdog', () => {
  const inc = INCIDENTS.find((i) => i.drillNumber === 'Drill 8');
  const clue = inc.commands.find((c) => /timedelta\(hours=2\)/.test(c.output));
  assert.ok(clue && /init_process_group/.test(clue.output), 'a clue shows the job raised the process-group timeout to 2h');
  assert.ok(/watchdog/i.test(inc.phase3Cause.explanation) && /10 min/.test(inc.phase3Cause.explanation), 'cause explains why the 10-min default watchdog has not fired');
  const prev = inc.phase5Prevention[0].text;
  assert.ok(/default/.test(prev) && /10 min/.test(prev) && /NCCL_DEBUG=INFO/.test(prev), 'prevention keeps the ~10 min default watchdog and NCCL_DEBUG=INFO');
});

check('F11: no text claims kindnet ignores NetworkPolicy', () => {
  const banned = [/kindnet\)? (CNI )?(ignores|does not enforce)/i, /kind default CNI/i, /kind's default CNI ignores/i, /kind\\'s default CNI/i];
  for (const rel of F08_TEXT_FILES) {
    const src = f09Src(rel);
    for (const bad of banned) assert.equal(bad.test(src), false, `${rel} still has ${bad}`);
  }
  const q = ALL_QUESTIONS.find((x) => x.id === 'm2-q6');
  assert.ok(/Flannel/.test(q.prompt + q.options[q.answer]) && /v0\.24/.test(q.explanation), 'm2-q6 uses Flannel and notes kind >= v0.24 kindnet enforces policy');
  const lt = LIGHTNING_CARDS.find((c) => c.id === 'lt-16');
  assert.ok(/Flannel/.test(JSON.stringify(lt)), 'lt-16 uses Flannel');
  assert.ok(/Flannel/.test(JSON.stringify(MODULES.find((m) => m.id === 'm2'))), 'M2 names Flannel as the non-enforcing CNI');
});

check('F11: MIG lists include 4g.40gb and 1g.20gb and say Blackwell differs', () => {
  const lists = [JSON.stringify(MODULES.find((m) => m.id === 'm4')), f09Src('data/career-codex.js')];
  for (const src of lists) {
    const line = src.split(/\n|",/).find((l) => /1g\.10gb/.test(l));
    assert.ok(line, 'a MIG profile list exists');
    assert.ok(/4g\.40gb/.test(line) && /1g\.20gb/.test(line), 'list includes 1g.20gb and 4g.40gb');
    assert.ok(/H200/.test(line) && /Blackwell/.test(line) && /differ/.test(line), 'H200/Blackwell are MIG-capable with different profiles');
  }
});

check('F11: one GPU taint value', () => {
  for (const rel of F08_TEXT_FILES) assert.equal(/nvidia\.com\/gpu=true/.test(f09Src(rel)), false, `${rel} still uses nvidia.com/gpu=true`);
  assert.ok(/nvidia\.com\/gpu=present:NoSchedule/.test(JSON.stringify(INCIDENTS.find((i) => i.drillNumber === 'Drill 7'))), 'Drill 7 shows the present taint');
});

check('F11: XID 79 auto-taint credited to DCGM health checks / node-problem-detector', () => {
  const credit = /DCGM health checks?.{0,40}node-problem-detector|node-problem-detector.{0,40}DCGM health/i;
  const xid = WorldSim.evaluateWorld(Object.assign(WorldSim.createDefaultWorld(), { eraIdx: 3 })).issues.find((i) => i.id === 'e2-xid79');
  assert.ok(credit.test(xid.why), 'e2-xid79 credits DCGM health checks + node-problem-detector');
  const runbook = Object.values(WORLD_DATA.WORLD_RUNBOOKS).join('\n').split('\n').find((l) => /Watch `XID 79`/.test(l));
  assert.ok(runbook && credit.test(runbook), 'GPU runbook credits DCGM health checks + node-problem-detector');
  const codex = f09Src('data/career-codex.js');
  assert.ok(/XID 79 Auto-Taint \(DCGM health \/ node-problem-detector\)/.test(codex), 'codex artifact credits the auto-taint');
  assert.equal(/GPU Operator[^'\n]*auto-taint|cordon node immediately on XID 79/i.test(f09Src('js/visuals.js')), false, 'visuals do not fold XID 79 auto-taint into the GPU Operator box');
});

check('F11: InferencePool credited to Gateway API Inference Extension', () => {
  for (const rel of F08_TEXT_FILES) {
    const src = f09Src(rel);
    assert.equal(/llm-d`? `?InferencePool|llm-d InferencePool|\(`llm-d`, CNCF/.test(src), false, `${rel} still credits InferencePool to llm-d`);
  }
  const ext = /Gateway API Inference Extension/;
  const issue = WorldSim.evaluateWorld(Object.assign(WorldSim.createDefaultWorld(), { eraIdx: 3 })).issues.find((i) => i.id === 'e2-llmd');
  assert.ok(ext.test(issue.detail + issue.why) && /llm-d/.test(issue.why), 'e2-llmd credits the Inference Extension and llm-d on top');
  assert.ok(ext.test(f09Src('data/career-codex.js')), 'codex credits the Inference Extension');
  assert.ok(ext.test(Object.values(WORLD_DATA.WORLD_RUNBOOKS).join('\n')), 'serving runbook credits the Inference Extension');
});

check('F11: kubeadm join shows --discovery-token-ca-cert-hash', () => {
  const src = f09Src('js/beginner-guide.js') + f09Src('js/world-npcs.js');
  const shown = src.match(/kubeadm join 10\.0\.0\.1:6443[^'"]*/g) || [];
  assert.ok(shown.length >= 4, 'guide shows the join command in several places');
  for (const cmd of shown) assert.ok(/--discovery-token-ca-cert-hash sha256:/.test(cmd), `shown join lacks the CA hash: ${cmd}`);
  const w = WorldSim.createDefaultWorld();
  w.eraIdx = 0;
  BeginnerGuide.evaluateStage0Interaction(w, 's0-k8s-cp', 0, { cmd: 'kubeadm init' });
  const res = BeginnerGuide.evaluateStage0Interaction(w, 's0-k8s-worker', 1, { cmd: 'kubeadm join 10.0.0.1:6443 --token kestrel' });
  assert.notEqual(res && res.ok, false, 'a bare kubeadm join is still accepted (lenient matcher)');
});

check('F11: pickle incident shows weights_only=False and the 2.6 default', () => {
  const inc = INCIDENTS.find((i) => i.id === 'inc-case-pickle');
  assert.ok(inc.commands.some((c) => /weights_only=False/.test(c.output)), 'a clue shows the loader opted out with weights_only=False');
  const txt = inc.phase3Cause.explanation + JSON.stringify(inc.phase5Prevention);
  assert.ok(/PyTorch 2\.6/.test(txt) && /weights_only=True/.test(txt), 'explains the PyTorch 2.6+ weights_only=True default');
  assert.ok(/safetensors/.test(inc.phase5Prevention[0].text), 'safetensors-only stays the rule');
});

check('F11: Era 0 version strings come from one constant and match it', () => {
  // Verified 2026-12-02 on kubernetes.io/releases, github.com/cilium/cilium/releases, NVIDIA CUDA + R620 data center driver notes.
  const V = BeginnerGuide.ERA0_VERSIONS;
  assert.deepEqual(V, { kubernetes: 'v1.37.3', cilium: 'v1.20.5', driver: '620.70.10', cuda: '13.5' }, 'Era 0 versions are current');
  const guide = f09Src('js/beginner-guide.js');
  const defLine = guide.split('\n').find((l) => /ERA0_VERSIONS = \{/.test(l));
  const rest = guide.replace(defLine, '');
  for (const bad of [/v1\.3\d\.\d/, /v1\.1\d\b/, /550\.54/, /CUDA 12\.4/, /\b620\.70/, /CUDA 13\.5/, /v1\.37/, /v1\.20/]) {
    assert.equal(bad.test(rest), false, `beginner-guide.js hardcodes ${bad} outside ERA0_VERSIONS`);
  }
  assert.equal(/K8s v1\.\d+/.test(f09Src('js/visuals.js')), false, 'visuals read the Kubernetes version from ERA0_VERSIONS');
  const w = WorldSim.createDefaultWorld();
  w.eraIdx = 0;
  const shown = JSON.stringify(BeginnerGuide) + JSON.stringify(w);
  const out = [];
  for (const id of Object.keys(BeginnerGuide)) if (Array.isArray(BeginnerGuide[id]) || typeof BeginnerGuide[id] === 'object') out.push(JSON.stringify(BeginnerGuide[id]));
  const all = shown + out.join('');
  assert.ok(all.includes('Driver ' + V.driver) && all.includes('CUDA ' + V.cuda), 'nvidia-smi output uses the constant');
  assert.ok(all.includes(V.kubernetes) && all.includes('Cilium CNI ' + V.cilium), 'kubectl/cilium output uses the constant');
});

// ---- F12: EU AI Act scope ----
const F12_SCREENING = /(CV|applicant)[- ]screening|screens? job applicants/i;
function f12Block(rel, startRe) {
  const src = f09Src(rel);
  const i = src.search(startRe);
  assert.ok(i >= 0, `${rel} has ${startRe}`);
  const tail = src.slice(i);
  const end = tail.search(/\n\s*[\]}]/);
  return end < 0 ? tail.slice(0, 4000) : tail.slice(0, end);
}
function f12EuIssue(eraIdx, retention, art25) {
  const w = WorldSim.createDefaultWorld();
  w.eraIdx = eraIdx;
  if (retention !== undefined) WorldSim.patchFileKey(w, 'platform/ops/governance.yaml', 'audit_retention_months', retention);
  if (art25 !== undefined) WorldSim.patchFileKey(w, 'platform/ops/governance.yaml', 'art25_provider_check', art25);
  return WorldSim.evaluateWorld(w).issues.find((i) => i.id === 'e4-euai');
}

check('F12: Art. 26(6) is tied to the high-risk hiring-screening deployer', () => {
  for (const rel of F08_TEXT_FILES) {
    if (rel === 'js/visuals.js') continue; // diagram labels only
    const src = f09Src(rel);
    if (!/26\s?\(6\)/.test(src)) continue;
    assert.ok(/high-risk/i.test(src), `${rel} cites Art. 26(6) without saying the system is high-risk`);
    assert.ok(F12_SCREENING.test(src), `${rel} cites Art. 26(6) without the applicant-screening use case`);
  }
  const issue = f12EuIssue(6);
  assert.ok(issue, 'default Era 6 world raises e4-euai');
  assert.ok(/high-risk/i.test(issue.why) && /Annex III/.test(issue.why) && /deployer/i.test(issue.why) && F12_SCREENING.test(issue.why + issue.symptom), 'e4-euai why names the high-risk Annex III deployer case');
  const npc = f12Block('js/world-npcs.js', /id: 'k-eu-ai-act'/);
  assert.ok(/high-risk/i.test(npc) && F12_SCREENING.test(npc) && /internal policy/i.test(npc), 'Lukas explains the high-risk tenant and the platform-wide policy');
  const runbook = f12Block('data/world-eras.js', /# FinOps, Multi-Window SRE Burn Alerts/);
  assert.ok(/Annex III/.test(runbook) && F12_SCREENING.test(runbook), 'Era 6 runbook names the Annex III screening tenant');
  assert.ok(f12EuIssue(6, '5', 'true'), '5 months still raises e4-euai');
  assert.ok(f12EuIssue(6, '6', 'false'), 'art25_provider_check false still raises e4-euai');
  assert.equal(f12EuIssue(6, '6', 'true'), undefined, '6 months + check clears e4-euai');
});

check('F12: Art. 25 is the high-risk value chain; GPAI fine-tunes cite Art. 53', () => {
  const art25 = /Art(?:icle)?\.?\s?25\b|art25/g;
  for (const rel of F08_TEXT_FILES) {
    const src = f09Src(rel);
    let m;
    while ((m = art25.exec(src))) {
      const rest = src.slice(m.index + m[0].length);
      const end = rest.search(/[.;](?=\s|'|`|$)/);
      const sentence = m[0] + rest.slice(0, end < 0 ? 200 : end);
      assert.equal(/GPAI|fine-?tun|weights/i.test(sentence), false, `${rel} ties Art. 25 to GPAI/fine-tuning: "${sentence}"`);
    }
  }
  const gpai = (txt) => /GPAI/.test(txt) && /Art\. 53/.test(txt) && /one third/i.test(txt);
  const m8 = MODULES.find((m) => m.id === 'm8');
  const sources = {
    'Lukas k-eu-ai-act': f12Block('js/world-npcs.js', /id: 'k-eu-ai-act'/),
    'Era 4 runbook': f12Block('data/world-eras.js', /# FinOps, Multi-Window SRE Burn Alerts/),
    'Codex Era 4 bullets': f12Block('data/career-codex.js', /SRE Burn Rules, OpenCost FinOps, Supply Chain & EU AI Act/),
    'M8 takeaways': JSON.stringify(m8.keyTakeaways),
    'e4-euai why': f12EuIssue(6).why
  };
  for (const [name, txt] of Object.entries(sources)) assert.ok(gpai(txt), `${name} explains GPAI fine-tunes via Art. 53 and the one-third compute rule`);
  for (const name of ['Lukas k-eu-ai-act', 'Era 4 runbook', 'e4-euai why']) assert.ok(/Art\. 25|Article 25/.test(sources[name]) && /high-risk/i.test(sources[name]), `${name} keeps Art. 25 for the high-risk system`);
  const q = ALL_QUESTIONS.find((x) => x.id === 'm8-q10');
  assert.ok(/put(s|ting)? (it )?into service/i.test(q.explanation) && /one third/i.test(q.explanation), 'm8-q10 explains own-use provider and the GPAI compute rule');
});

check('F12: EU AI Act dates incl. the adopted Digital Omnibus', () => {
  const m8 = MODULES.find((m) => m.id === 'm8');
  const sources = {
    'Era 4 runbook': f12Block('data/world-eras.js', /# FinOps, Multi-Window SRE Burn Alerts/),
    'Codex Era 4 bullets': f12Block('data/career-codex.js', /SRE Burn Rules, OpenCost FinOps, Supply Chain & EU AI Act/),
    'M8 takeaways': JSON.stringify(m8.keyTakeaways)
  };
  for (const [name, txt] of Object.entries(sources)) {
    for (const d of ['2 Aug 2025', '2 Aug 2027', '2 Dec 2027', '2 Aug 2028', 'Digital Omnibus']) assert.ok(txt.includes(d), `${name} states ${d}`);
    assert.ok(/adopted/i.test(txt), `${name} says the Digital Omnibus was adopted`);
  }
  for (const rel of F08_TEXT_FILES) assert.equal(/proposed Digital Omnibus|Digital Omnibus proposal/i.test(f09Src(rel)), false, `${rel} still calls the Omnibus proposed`);
  assert.ok(/2 Dec 2027/.test(f12EuIssue(6).why), 'e4-euai says when the high-risk duties apply');
});

// ---- F13: realistic Persistent Stack deploy loop ----
const F13_HEX64 = /@sha256:[0-9a-f]{64}\b/;
function f13Issue(w, id) { return WorldSim.evaluateWorld(w).issues.find((i) => i.id === id); }
function f13World(eraIdx = 1) { const w = WorldSim.createDefaultWorld(); w.eraIdx = eraIdx; return w; }

check('F13: digest pinning needs a full 64-hex sha256', () => {
  const w = f13World(2);
  WorldSim.patchFileKey(w, 'apps/proxy/Dockerfile', 'BASE_IMAGE', 'python:3.12-slim@sha256:9f2a');
  assert.ok(f13Issue(w, 'e1-digest'), 'a 4-hex digest still raises e1-digest');
  WorldSim.patchFileKey(w, 'apps/proxy/Dockerfile', 'BASE_IMAGE', 'python:3.12-slim@sha256:' + 'A'.repeat(64));
  assert.ok(f13Issue(w, 'e1-digest'), 'uppercase hex is not a valid digest');
  WorldSim.patchFileKey(w, 'apps/proxy/Dockerfile', 'BASE_IMAGE', 'python:3.12-slim@sha256:' + '0123456789abcdef'.repeat(4));
  assert.equal(f13Issue(w, 'e1-digest'), undefined, 'a full 64-hex digest clears e1-digest');
  const fix = WorldSim.getGuidedFix('e1-digest');
  assert.ok(F13_HEX64.test(fix.value), 'guided fix pins a full digest');
  WorldSim.patchFileKey(w, 'apps/proxy/Dockerfile', 'BASE_IMAGE', fix.value);
  assert.equal(f13Issue(w, 'e1-digest'), undefined, 'the guided fix value clears e1-digest');
  for (const rel of ['js/world-sim.js', 'data/world-eras.js']) {
    assert.equal(/@sha256:[0-9a-f]{1,63}(?![0-9a-f])/.test(f09Src(rel).replace(/@sha256:\.\.\./g, '')), false, `${rel} still shows a truncated digest example`);
  }
});

check('F13: runtime settings live where they live in a real cluster', () => {
  const kv = (txt) => WorldSim.parseKeyValues(txt);
  const w = f13World(2);
  const df = kv(w.files['apps/proxy/Dockerfile']);
  const k8s = kv(w.files['platform/k8s/deployment.yaml']);
  for (const k of ['CPU_QUOTA_CORES', 'OMP_NUM_THREADS', 'ULIMIT_NOFILE']) assert.equal(df[k], undefined, `Dockerfile no longer carries ${k}`);
  assert.equal(df.NOFILE_SOFT_LIMIT, '1024', 'Dockerfile entrypoint soft nofile limit starts at 1024');
  assert.equal(k8s.cpu_limit_cores, '1', 'deployment.yaml carries resources.limits.cpu');
  assert.equal(k8s.proxy_workers, '8', 'deployment.yaml carries the uvicorn worker count');

  const cg = f13Issue(w, 'e1-cgroup');
  assert.ok(cg && cg.file === 'platform/k8s/deployment.yaml', 'CPU throttling is a deployment.yaml issue');
  WorldSim.patchFileKey(w, 'platform/k8s/deployment.yaml', 'cpu_limit_cores', '4');
  assert.ok(f13Issue(w, 'e1-cgroup'), '8 workers on a 4-core limit still throttle');
  WorldSim.patchFileKey(w, 'platform/k8s/deployment.yaml', 'proxy_workers', '4');
  assert.equal(f13Issue(w, 'e1-cgroup'), undefined, '4 workers on a 4-core limit clear throttling');
  const cgFix = WorldSim.getGuidedFix('e1-cgroup');
  assert.equal(cgFix.file, 'platform/k8s/deployment.yaml');
  assert.deepEqual([cgFix.key, ...cgFix.extraPatches.map((x) => x.key)], ['cpu_limit_cores', 'proxy_workers']);

  assert.ok(f13Issue(w, 'e1-fd'), 'soft limit 1024 raises e1-fd');
  WorldSim.patchFileKey(w, 'apps/proxy/Dockerfile', 'NOFILE_SOFT_LIMIT', '65536');
  assert.equal(f13Issue(w, 'e1-fd'), undefined, 'soft limit 65536 clears e1-fd');
  assert.equal(WorldSim.getGuidedFix('e1-fd').key, 'NOFILE_SOFT_LIMIT');
  assert.ok(/ulimit -n/.test(f13Issue(f13World(), 'e1-fd').why) && /exec/.test(f13Issue(f13World(), 'e1-fd').why) && /no .*field|has no/i.test(f13Issue(f13World(), 'e1-fd').why), 'e1-fd explains the entrypoint ulimit and that Kubernetes has no nofile field');

  const old = f13World();
  old.files['apps/proxy/Dockerfile'] = 'BASE_IMAGE=python:3.12-slim\nULIMIT_NOFILE=65536\nCPU_QUOTA_CORES=4\nOMP_NUM_THREADS=2';
  old.workingFiles = { ...old.files, 'apps/proxy/Dockerfile': 'BASE_IMAGE=python:3.12-slim\nULIMIT_NOFILE=4096\nCPU_QUOTA_CORES=2\nOMP_NUM_THREADS=8' };
  old.timelineNodes = [{ eraIdx: 1, snapshot: { files: { ...old.files }, workingFiles: { ...old.files } } }];
  const mig = WorldSim.hydrateWorld(JSON.parse(JSON.stringify(old)));
  const mdf = kv(mig.files['apps/proxy/Dockerfile']);
  const mk8s = kv(mig.files['platform/k8s/deployment.yaml']);
  assert.equal(mdf.NOFILE_SOFT_LIMIT, '65536', 'old ULIMIT_NOFILE value is kept');
  assert.equal(mdf.CPU_QUOTA_CORES, undefined);
  assert.equal(mdf.OMP_NUM_THREADS, undefined);
  assert.equal(mk8s.cpu_limit_cores, '4');
  assert.equal(mk8s.proxy_workers, '2');
  assert.equal(kv(mig.workingFiles['platform/k8s/deployment.yaml']).proxy_workers, '8', 'Working Tree values migrate too');
  assert.equal(kv(mig.timelineNodes[0].snapshot.files['platform/k8s/deployment.yaml']).cpu_limit_cores, '4', 'Timeline snapshots migrate too');
  assert.equal(JSON.stringify(WorldSim.hydrateWorld(JSON.parse(JSON.stringify(mig))).files), JSON.stringify(mig.files), 'migration is idempotent');

  const allowed = new Set(['data/incidents.js', 'js/pager-labs.js']);
  for (const rel of F08_TEXT_FILES) {
    if (allowed.has(rel)) continue;
    const src = f09Src(rel).replace(/LEGACY_CONTAINER_KEYS[\s\S]*?\];/, '');
    assert.equal(/CPU_QUOTA_CORES|OMP_NUM_THREADS|ULIMIT_NOFILE/.test(src), false, `${rel} still names a moved Dockerfile setting`);
  }
});

function f13Sh(w, cmd) { return [].concat(WorldShell.exec(w, cmd).output || []).join('\n'); }
const F13_DEPLOY = 'platform/k8s/deployment.yaml';
const F13_DF = 'apps/proxy/Dockerfile';

check('F13: Dockerfile edits ship by build, push and a digest bump in deployment.yaml', () => {
  const kv = (txt) => WorldSim.parseKeyValues(txt);
  const w = f13World(2);
  const liveImage = kv(w.files[F13_DEPLOY]).image;
  assert.ok(/^ghcr\.io\/kestrel\/proxy:v1@sha256:[0-9a-f]{64}$/.test(liveImage), 'deployment.yaml pins the running image by digest');

  const setOut = f13Sh(w, 'set apps/proxy/Dockerfile RUN_USER 10001');
  assert.equal(/kubectl apply -f apps\/proxy\/Dockerfile/.test(setOut), false, 'the hint never suggests applying a Dockerfile');
  assert.ok(/docker build/.test(setOut) && /docker push/.test(setOut) && /image/.test(setOut), 'the hint names build, push and the image bump');
  const echoOut = f13Sh(w, 'echo "SSE_KEEPALIVE_SEC=15" >> apps/proxy/Dockerfile');
  assert.equal(/kubectl apply -f apps\/proxy\/Dockerfile/.test(echoOut), false);

  const dfApply = f13Sh(w, 'kubectl apply -f apps/proxy/Dockerfile');
  assert.ok(/not a Kubernetes manifest/i.test(dfApply) && /Kind/.test(dfApply), 'applying a Dockerfile fails like kubectl does');
  assert.equal(kv(w.files[F13_DF]).RUN_USER, 'root', 'nothing reached the Live Cluster');

  f13Sh(w, 'docker build -t ghcr.io/kestrel/proxy:v2 .');
  const pushOut = f13Sh(w, 'docker push ghcr.io/kestrel/proxy:v2');
  const digest = (pushOut.match(/digest: sha256:([0-9a-f]{64})/) || [])[1];
  assert.ok(digest, 'docker push prints a full 64-hex digest');
  const ref = 'ghcr.io/kestrel/proxy:v2@sha256:' + digest;
  assert.ok(pushOut.includes('set platform/k8s/deployment.yaml image ' + ref), 'docker push prints the bump command');
  assert.ok(WorldShell.autocomplete('set platform/k8s/deployment.yaml image ', w).some((c) => c.includes(ref)), 'tab completion offers the pushed ref');

  const noBump = f13Sh(w, 'kubectl apply -f .');
  assert.equal(kv(w.files[F13_DF]).RUN_USER, 'root', 'applying without the bump does not change the running image');
  assert.ok(/image:/.test(noBump), 'apply explains the Dockerfile ships through image:');

  f13Sh(w, 'set platform/k8s/deployment.yaml image ghcr.io/kestrel/proxy:v9@sha256:' + 'e'.repeat(64));
  const pullFail = f13Sh(w, 'kubectl apply -f platform/k8s/deployment.yaml');
  assert.ok(/ImagePullBackOff/.test(pullFail), 'an image that is not in the registry fails to pull');
  assert.equal(kv(w.files[F13_DEPLOY]).image, liveImage, 'a failed pull leaves the live image');

  f13Sh(w, 'set platform/k8s/deployment.yaml image ' + ref);
  f13Sh(w, 'kubectl apply -f platform/k8s/deployment.yaml');
  assert.equal(kv(w.files[F13_DEPLOY]).image, ref, 'the bumped image is live');
  assert.equal(kv(w.files[F13_DF]).RUN_USER, '10001', 'the running container now has the Dockerfile edits');
  assert.equal(kv(w.files[F13_DF]).SSE_KEEPALIVE_SEC, '15');
  assert.deepEqual(WorldSim.getUnappliedFiles(w), [], 'Working Tree matches the Live Cluster');

  f13Sh(w, 'set platform/k8s/deployment.yaml image ' + liveImage);
  f13Sh(w, 'kubectl apply -f platform/k8s/deployment.yaml');
  assert.equal(kv(w.files[F13_DF]).RUN_USER, 'root', 'rolling back the digest runs the old image again');

  const b1 = WorldSim.buildWorkingImage(f13World(), 'ghcr.io/kestrel/proxy:v2').digest;
  const b2 = WorldSim.buildWorkingImage(f13World(), 'ghcr.io/kestrel/proxy:v2').digest;
  assert.equal(b1, b2, 'the same Dockerfile builds the same digest');
  for (const rel of ['js/world-shell.js', 'js/world-sim.js']) {
    assert.equal(/kubectl apply -f apps\/proxy\/Dockerfile|sha256:9f2a88c1e4\.\.\./.test(f09Src(rel)), false, `${rel} still suggests applying a Dockerfile or prints a truncated digest`);
  }
});

function f13Ticks(w, seconds) { for (let t = 0; t < seconds * 10; t++) WorldSim.tick(w, 0.1, { stateApi: State }); }
function f13ArgoWorld() {
  const w = f13World(2);
  w.started = true;
  f13Sh(w, 'set platform/k8s/deployment.yaml gitops_sync argocd');
  f13Sh(w, 'git add .');
  f13Sh(w, 'git commit -m "hand the cluster to argo"');
  const pushOut = f13Sh(w, 'git push');
  assert.ok(/kubectl apply/.test(pushOut), 'pushing argocd before Argo runs says to apply once');
  assert.equal(WorldSim.isArgoActive(w), false, 'Argo CD is not active until the cluster runs it');
  f13Sh(w, 'kubectl apply -f platform/k8s/deployment.yaml');
  assert.equal(WorldSim.isArgoActive(w), true, 'Argo CD is active once live and origin/main both say argocd');
  return w;
}

check('F13: Argo CD syncs origin/main and self-heal reverts manual drift', () => {
  const kv = (txt) => WorldSim.parseKeyValues(txt);
  const solo = f13World();
  solo.started = true;
  WorldSim.patchFileKey(solo, F13_DEPLOY, 'gitops_sync', 'argocd');
  assert.equal(WorldSim.isArgoActive(solo), false, 'live argocd alone (not in origin/main) is not an active Argo CD');

  const w = f13ArgoWorld();
  f13Sh(w, 'set Makefile BILLING_ALERT_EUR 50');
  f13Sh(w, 'git add .');
  f13Sh(w, 'git commit -m "billing"');
  f13Sh(w, 'git push');
  assert.equal(kv(w.files['Makefile']).BILLING_ALERT_EUR, '50', 'a pushed change syncs to the Live Cluster');
  f13Ticks(w, 8);
  assert.equal(kv(w.files['Makefile']).BILLING_ALERT_EUR, '50', 'a pushed change is not reverted');

  f13Sh(w, 'set platform/k8s/deployment.yaml startupProbe_sec 300');
  const applyOut = f13Sh(w, 'kubectl apply -f platform/k8s/deployment.yaml');
  assert.ok(/Argo CD/.test(applyOut) && /origin\/main/.test(applyOut), 'a manual apply under Argo CD warns about self-heal');
  assert.equal(kv(w.files[F13_DEPLOY]).startupProbe_sec, '300', 'the manual apply is live at first');
  f13Ticks(w, 3);
  assert.equal(kv(w.files[F13_DEPLOY]).startupProbe_sec, '300', 'not reverted before ~5 sim-seconds');
  f13Ticks(w, 3);
  assert.equal(kv(w.files[F13_DEPLOY]).startupProbe_sec, '10', 'self-heal reverts the drift to origin/main');
  assert.equal(kv(w.workingFiles[F13_DEPLOY]).startupProbe_sec, '300', 'the Working Tree keeps the edit');
  assert.ok(w.notifications.some((n) => n.npcId === 'maya' && /drift/i.test(n.text) && /git push/.test(n.text)), 'Maya explains drift and says to commit and push');

  const paused = f13ArgoWorld();
  f13Sh(paused, 'set Makefile CLOUD_VM full-vm');
  f13Sh(paused, 'kubectl apply -f Makefile');
  paused.simSpeed = 0;
  f13Ticks(paused, 10);
  assert.equal(kv(paused.files['Makefile']).CLOUD_VM, 'full-vm', 'a paused sim does not self-heal');

  const fixed = f13ArgoWorld();
  f13Sh(fixed, 'set Makefile CLOUD_VM full-vm');
  f13Sh(fixed, 'kubectl apply -f Makefile');
  f13Sh(fixed, 'git add .');
  f13Sh(fixed, 'git commit -m "vm"');
  f13Sh(fixed, 'git push');
  f13Ticks(fixed, 8);
  assert.equal(kv(fixed.files['Makefile']).CLOUD_VM, 'full-vm', 'pushing the hotfix before self-heal keeps it');

  const old = WorldSim.hydrateWorld(JSON.parse(JSON.stringify({ ...f13World(), deployState: { gitStaged: [], gitCommitted: [] } })));
  WorldSim.ensureWorkingTree(old);
  assert.equal(old.deployState.originFiles[F13_DEPLOY], old.files[F13_DEPLOY], 'older saves start with origin/main = Live Cluster');
});

check('F13: rack inspector edits go to the Working Tree', () => {
  const kv = (txt) => WorldSim.parseKeyValues(txt);
  require(path.join(ROOT, 'js/keep-typing.js'));
  const Stations = require(path.join(ROOT, 'js/views/world-stations.js'));
  const w = f13World(2);
  w.started = true;
  let rendered = 0;
  const el = makeEl('topo', { 'data-file': F13_DEPLOY, 'data-key': 'startupProbe_sec' });
  el.getAttribute = (k) => el.attrs[k];
  el.value = '300';
  assert.equal(Stations.handleAction('world-topo-num', el, w, { renderStationOnly() { rendered += 1; } }), true);
  assert.equal(kv(w.workingFiles[F13_DEPLOY]).startupProbe_sec, '300', 'the edit lands in the Working Tree');
  assert.equal(kv(w.files[F13_DEPLOY]).startupProbe_sec, '10', 'the Live Cluster is unchanged');
  assert.ok(WorldSim.getUnappliedFiles(w).includes(F13_DEPLOY), 'the file is unapplied');
  assert.ok(rendered > 0, 'the station re-renders');
  const html = WorldTopology.renderInspectorHtml(w, 'proxy');
  assert.ok(/value="300"/.test(html), 'the inspector shows the Working Tree value');
  assert.ok(/unapplied/i.test(html) && /kubectl apply/.test(html) && /git push/.test(html), 'the inspector says how to roll the edit out');
  assert.equal(/unapplied/i.test(WorldTopology.renderInspectorHtml(f13World(), 'proxy')), false, 'a clean Working Tree shows no unapplied note');
  f13Sh(w, 'kubectl apply -f platform/k8s/deployment.yaml');
  assert.equal(kv(w.files[F13_DEPLOY]).startupProbe_sec, '300', 'applying rolls the inspector edit out');
});

// ---- F14: consistency and integrity cleanup ----
function f14World(eraIdx) { const w = WorldSim.createDefaultWorld(); w.eraIdx = eraIdx; return w; }
function f14Issue(w, id) { return WorldSim.evaluateWorld(w).issues.find((i) => i.id === id); }
function f14Fault(id) { return WORLD_DATA.RECURRING_FAULTS.find((f) => f.id === id); }
const F14_THRESHOLD_CASES = [
  { key: 'checkpoint_interval_min', era: 4, file: 'platform/train/kueue-mlflow.yaml', rule: 'e3-young', fault: 'fault-spot-preempt',
    base: { 'platform/train/kueue-mlflow.yaml': { checkpoint_write: 'atomic-last3' } } },
  { key: 'mcp_max_steps', era: 5, file: 'platform/llmops/gateway.yaml', rule: 'e3-mcp', fault: 'fault-mcp-loop',
    base: { 'platform/llmops/gateway.yaml': { team_budget_cap_eur: '300' } } },
  { key: 'team_budget_cap_eur', era: 5, file: 'platform/llmops/gateway.yaml', rule: 'e3-mcp', fault: 'fault-mcp-loop',
    base: { 'platform/llmops/gateway.yaml': { mcp_max_steps: '8' } } },
  { key: 'cpu_limit_cores', era: 2, file: 'platform/k8s/deployment.yaml', rule: 'e1-cgroup', fault: 'fault-oom137',
    base: { 'platform/k8s/deployment.yaml': { proxy_workers: '2' }, 'apps/proxy/Dockerfile': { NOFILE_SOFT_LIMIT: '65536', ENTRYPOINT_FORM: 'exec' } } },
  { key: 'preStop_sleep_sec', era: 2, file: 'platform/k8s/deployment.yaml', rule: 'e1-drain', fault: null,
    base: { 'platform/k8s/deployment.yaml': { pdb_min_available: '1' } } }
];
function f14Probe(c, value) {
  const w = f14World(c.era);
  for (const [file, kvs] of Object.entries(c.base)) for (const [k, v] of Object.entries(kvs)) WorldSim.patchFileKey(w, file, k, v);
  WorldSim.patchFileKey(w, c.file, c.key, String(value));
  const ruleFires = !!f14Issue(w, c.rule);
  const faultOpen = c.fault ? !f14Fault(c.fault).isResolved(WorldSim.parseAllFiles(w.files), w) : null;
  return { ruleFires, faultOpen };
}

check('F14: every fault threshold equals its issue threshold', () => {
  const T = WORLD_DATA.WORLD_THRESHOLDS;
  assert.ok(T, 'data/world-eras.js exports WORLD_THRESHOLDS');
  assert.deepEqual(
    Object.fromEntries(F14_THRESHOLD_CASES.map((c) => [c.key, [T[c.key].min, T[c.key].max ?? null, T[c.key].target]])),
    { checkpoint_interval_min: [45, 65, 54], mcp_max_steps: [4, 12, 8], team_budget_cap_eur: [250, 400, 300], cpu_limit_cores: [4, null, 4], preStop_sleep_sec: [10, null, 15] },
    'canonical ranges agreed in grilling'
  );
  for (const c of F14_THRESHOLD_CASES) {
    const t = T[c.key];
    const inside = [t.min, t.target].concat(t.max != null ? [t.max] : []);
    const outside = [t.min - 1].concat(t.max != null ? [t.max + 1] : []);
    for (const v of inside) {
      const r = f14Probe(c, v);
      assert.equal(r.ruleFires, false, `${c.rule} must clear at ${c.key}=${v}`);
      if (c.fault) assert.equal(r.faultOpen, false, `${c.fault} must resolve at ${c.key}=${v}`);
    }
    for (const v of outside) {
      const r = f14Probe(c, v);
      assert.equal(r.ruleFires, true, `${c.rule} must fire at ${c.key}=${v}`);
      if (c.fault) assert.equal(r.faultOpen, true, `${c.fault} must stay open at ${c.key}=${v}`);
    }
  }
});

check('F14: Canonical Stacks and text use the canonical thresholds', () => {
  for (const era of [3, 4, 5, 6, 7]) {
    const w = f14World(era);
    WorldSim.fillCanonicalSpan(w, 0, era);
    const ids = ['e1-cgroup', 'e1-drain', 'e3-mcp'].filter((id) => WorldSim.getIssueRule(id).eraIdx < era);
    for (const id of ids) assert.equal(f14Issue(w, id), undefined, `Canonical Stacks before Era ${era} must clear ${id}`);
  }
  const files = ['js/world-sim.js', 'js/world-npcs.js', 'js/pager-labs.js', 'data/world-eras.js', 'data/incidents.js', 'data/curriculum.js', 'data/career-codex.js', 'data/questions-m0-m3.js'];
  const stale = [/sleep 5\b/, /\(45-65\)/, /\b40-70\b/, /\(1-12\)/, /150-400/, /100-500/, /cpu_limit_cores >= 2\b/];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const re of stale) assert.equal(re.test(src), false, `${rel} still says ${re}`);
  }
  const rule = (id) => WorldSim.getIssueRule(id);
  assert.ok(/45-65/.test(rule('e3-young').detail) && /45-65/.test(f14Fault('fault-spot-preempt').fixHint));
  assert.ok(/4-12/.test(rule('e3-mcp').detail) && /4-12/.test(f14Fault('fault-mcp-loop').fixHint));
  assert.ok(/250-400/.test(rule('e3-mcp').detail) && /250-400/.test(f14Fault('fault-mcp-loop').fixHint));
});

const F14_REJECTED = /Unknown command|No such file or runbook|command not found/i;
function f14ShellOut(w, station, cmd) {
  const res = station && station.indexOf('s0-') === 0 ? WorldShell.run(w, station, cmd) : WorldShell.exec(w, cmd);
  return (res.output || res.lines || []).join('\n') + (res.message || '');
}

check('F14: every NPC command parses in WorldShell and every runbook it names exists', () => {
  const src = fs.readFileSync(path.join(ROOT, 'js/world-npcs.js'), 'utf8');
  const topics = [...src.matchAll(/shellCmd: '([^']+)',\s*\n\s*station: '([^']+)'/g)].map((m) => ({ cmd: m[1], station: m[2] }));
  assert.ok(topics.length >= 20, `expected the NPC knowledge topics, found ${topics.length}`);
  for (const { cmd, station } of topics) {
    const w = f14World(7);
    w.started = true;
    const out = f14ShellOut(w, station, cmd);
    assert.equal(F14_REJECTED.test(out), false, `NPC command "${cmd}" (${station}) is rejected: ${out.slice(0, 120)}`);
  }
  const runbooks = Object.keys(WORLD_DATA.WORLD_RUNBOOKS);
  for (const rel of ['js/world-npcs.js', 'js/world-shell.js', 'js/beginner-guide.js', 'data/world-eras.js']) {
    const named = [...fs.readFileSync(path.join(ROOT, rel), 'utf8').matchAll(/runbooks\/[a-z0-9-]+\.md/g)].map((m) => m[0]);
    for (const rb of named) assert.ok(runbooks.includes(rb), `${rel} names missing ${rb}`);
  }
});

check('F14: WorldShell accepts the real CLI names', () => {
  const w = f14World(3);
  w.started = true;
  const real = ['dcgmi dmon', 'dmesg | grep XID', 'dmesg', 'kubectl get workloads', 'cosign verify ghcr.io/kestrel/proxy:prod', 'kubectl cost namespace'];
  for (const cmd of real) assert.equal(F14_REJECTED.test(f14ShellOut(w, null, cmd)), false, `${cmd} must be accepted`);
  const xid = f14World(3);
  xid.started = true;
  assert.ok(/Xid.*79/i.test(f14ShellOut(xid, null, 'dmesg | grep XID')), 'dmesg shows the XID 79 kernel line');
  assert.ok(xid.evidence.some((e) => e.id === 'ev-xid79'), 'dmesg captures the XID 79 evidence');
  for (const alias of ['dcgm dmon', 'kueue list', 'opencost report', 'cosign verify']) assert.equal(F14_REJECTED.test(f14ShellOut(w, null, alias)), false, `old name ${alias} stays an alias`);
});

check('F14: fictional CLIs are marked as simulated', () => {
  const simPath = path.join(ROOT, 'js/simulated-clis.js');
  assert.ok(fs.existsSync(simPath), 'js/simulated-clis.js holds the one SIMULATED_CLIS list');
  assert.ok(scriptMatches.includes('js/simulated-clis.js'), 'index.html loads js/simulated-clis.js');
  const Sim = require(simPath);
  for (const cmd of ['gateway-cli usage --team fintech', 'langfuse-cli trace 44c9e --spans', 'mlflow eval compare --baseline a', 'diff -q a b && lm-eval-serving adapter-v7', 'mlflow inspect', 'litellm top-spenders', 'audit-log query']) {
    assert.equal(Sim.isSimulated(cmd), true, `${cmd} is simulated`);
  }
  for (const cmd of ['kubectl get pods', 'nvidia-smi', 'promptfoo eval', 'mlflow models serve', 'diff -q a b']) assert.equal(Sim.isSimulated(cmd), false, `${cmd} is a real CLI`);

  const w = f14World(4);
  w.started = true;
  const help = WorldShell.exec(w, 'help').output.join('\n');
  for (const name of ['mlflow inspect', 'litellm top-spenders', 'audit-log query']) assert.ok(help.includes(name + ' (sim)'), `help marks ${name} (sim)`);
  assert.equal(help.includes('nvidia-smi (sim)'), false, 'real CLIs are not marked');

  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  A.App.openTool('pager');
  A.PagerView.openIncident('inc-drill-11', false);
  A.PagerView.handleAction('pager-fill-symptom', makeEl('fill'));
  A.PagerView.handleAction('pager-commit-p1', makeEl('p1'));
  const html = els['view-pager'] ? els['view-pager'].innerHTML : '';
  assert.ok(/gateway-cli usage[^<]*<\/span>\s*<span class="sim-cli-tag"[^>]*>simulated<\/span>/.test(html), 'incident probe buttons tag gateway-cli as simulated');
  assert.equal(/kubectl[^<]*<\/span>\s*<span class="sim-cli-tag"/.test(html), false, 'real probes carry no tag');
});

check('F14: Lightning card answers are not always the first option', () => {
  const counts = {};
  for (const c of LIGHTNING_CARDS) {
    assert.ok(Number.isInteger(c.answer) && c.answer >= 0 && c.answer < c.options.length, `${c.id} answer index in range`);
    counts[c.answer] = (counts[c.answer] || 0) + 1;
  }
  for (const [idx, n] of Object.entries(counts)) {
    assert.ok(n / LIGHTNING_CARDS.length <= 0.4, `answer index ${idx} holds ${n}/${LIGHTNING_CARDS.length} cards (max 40%)`);
  }
});

check('F14: a debt ship charges unresolved issues from earlier Eras once', () => {
  const open = (w) => WorldSim.evaluateWorld(w).issues;
  const fresh = canonicalWorld(2);
  fresh.carryOver = { techDebt: 0, auditRisk: 0, shortcuts: [], eraOutcomes: {} };
  const left = open(fresh);
  const earlier = left.filter((i) => i.eraIdx < 2).map((i) => i.id);
  assert.ok(earlier.length > 0, 'the Era 2 Canonical Stack leaves Era 1 warnings open');
  assert.equal(WorldSim.shipEra(fresh, 'debt', { stateApi: State }).ok, true);
  assert.equal(fresh.carryOver.techDebt, left.length * 10, 'every unresolved issue, earlier Eras included, adds 10 debt');
  for (const id of earlier) assert.ok(fresh.carryOver.shortcuts.includes(id), `${id} is recorded as a shortcut`);

  const again = canonicalWorld(2);
  again.carryOver = { techDebt: earlier.length * 10, auditRisk: 0, shortcuts: earlier.slice(), eraOutcomes: { 'era-1': 'debt' } };
  assert.equal(WorldSim.shipEra(again, 'debt', { stateApi: State }).ok, true);
  assert.equal(again.carryOver.techDebt, left.length * 10, 'issues already charged at an earlier debt ship are not charged twice');
});

check('F14: stack matrix columns are correct and the interviews header counts 39', () => {
  const roles = (Array.isArray(CAREER_CODEX) ? CAREER_CODEX : CAREER_CODEX.ROLES || Object.values(CAREER_CODEX)).filter((r) => r && Array.isArray(r.toolStack));
  assert.ok(roles.length >= 1, 'a role carries the stack matrix');
  const openSource = ['OpenTofu', 'Ansible', 'NVIDIA Dynamo', 'TensorRT-LLM', 'Run:ai Model Streamer', 'Slurm', 'OpenCost', 'safetensors', 'k6 '];
  for (const role of roles) {
    const oss = role.toolStack.map((r) => r.oss).join(' | ');
    const cloud = role.toolStack.map((r) => r.cloud).join(' | ');
    for (const name of openSource) {
      assert.equal(cloud.includes(name), false, `${name} is open source, not a managed cloud offering`);
      assert.ok(oss.includes(name.trim()), `${name} is listed in the open-source column`);
    }
    for (const r of role.toolStack) assert.ok(r.cloud && r.cloud.length > 3, `${r.layer} names a managed offering`);
  }
  const header = fs.readFileSync(path.join(ROOT, 'data/interviews.js'), 'utf8').match(/\/\/ (\d+) Official Interview Practice Questions/);
  assert.ok(header, 'interviews.js header names the count');
  assert.equal(Number(header[1]), INTERVIEWS.length, 'interviews.js header count matches the data');
});

check('F15: M7 covers the multi-provider gateway and managed APIs', () => {
  const m7 = MODULES.find((m) => m.id === 'm7');
  const text = [...m7.keyTakeaways, ...m7.formulasOrCommands].join('\n');
  const topics = [
    '/v1/chat/completions', '/v1/embeddings', '/v1/models',
    'fallback', 'before the first byte', 'TPM', 'semantic cache', 'semantic_cache_scope',
    'AWS Bedrock', 'Microsoft Foundry', 'Gemini Enterprise Agent Platform', 'Vertex AI',
    'provisioned throughput', 'data residency', 'break-even', 'one working day', 'rotat'
  ];
  for (const t of topics) assert.ok(text.includes(t), `M7 takeaways mention ${t}`);
  const lab5 = m7.labs.find((l) => /^5\./.test(l.name));
  assert.ok(lab5 && /fallback/i.test(lab5.name + lab5.proves), 'M7 has Lab 5 on multi-provider routing & fallback');
  const runbook = WORLD_DATA.WORLD_RUNBOOKS['runbooks/llmops-gateway.md'];
  for (const t of ['fallback', 'TPM', 'semantic_cache_scope', 'AWS Bedrock', 'Microsoft Foundry', 'Gemini Enterprise Agent Platform', 'key_revoke_max_hours', 'key_rotation_days']) {
    assert.ok(runbook.includes(t), `llmops-gateway runbook mentions ${t}`);
  }
});

const F15_GW = 'platform/llmops/gateway.yaml';
const F15_SAFE = {
  cache_key_scope: 'tenant-model-prompt',
  provider_fallback: 'ordered-before-first-byte',
  rate_limit_unit: 'tokens-per-key',
  key_revoke_max_hours: '4',
  key_rotation_days: '60'
};
const F15_RULES = [
  { id: 'e3-tenant', owner: 'lukas', severity: 'crit', keys: ['cache_key_scope'] },
  { id: 'e3-keys', owner: 'lukas', severity: 'warn', keys: ['key_revoke_max_hours', 'key_rotation_days'] },
  { id: 'e3-routing', owner: 'elena', severity: 'crit', keys: ['provider_fallback', 'rate_limit_unit'] }
];

check('F15: unsafe gateway defaults raise the tenant, key and routing issues', () => {
  const w = f14World(5);
  for (const r of F15_RULES) {
    const issue = f14Issue(w, r.id);
    assert.ok(issue, `${r.id} fires on the default Era 5 gateway.yaml`);
    assert.equal(issue.ownerNpc, r.owner, `${r.id} owner`);
    assert.equal(issue.severity, r.severity, `${r.id} severity`);
    assert.equal(issue.file, F15_GW, `${r.id} points at gateway.yaml`);
    for (const k of r.keys) assert.ok(issue.detail.includes(k), `${r.id} detail names ${k}`);
  }
  for (const r of F15_RULES) {
    for (const k of r.keys) {
      const part = f14World(5);
      for (const [sk, sv] of Object.entries(F15_SAFE)) if (sk !== k) WorldSim.patchFileKey(part, F15_GW, sk, sv);
      assert.ok(f14Issue(part, r.id), `${r.id} still fires while ${k} is unsafe`);
      WorldSim.patchFileKey(part, F15_GW, k, F15_SAFE[k]);
      assert.equal(f14Issue(part, r.id), undefined, `${r.id} clears once ${k} is safe`);
    }
  }
  assert.equal(f14Issue(f14World(4), 'e3-tenant'), undefined, 'Era 5 gateway rules stay quiet in Era 4');
});

check('F15: key lifecycle thresholds hold at their boundaries', () => {
  const T = WORLD_DATA.WORLD_THRESHOLDS;
  assert.deepEqual([T.key_revoke_max_hours.min, T.key_revoke_max_hours.max], [1, 8], 'revoke within one working day');
  assert.deepEqual([T.key_rotation_days.min, T.key_rotation_days.max], [30, 90], 'rotate every 30-90 days');
  const base = { [F15_GW]: F15_SAFE };
  const cases = [
    { key: 'key_revoke_max_hours', ok: [1, 8], bad: [0, 9, 72] },
    { key: 'key_rotation_days', ok: [30, 60, 90], bad: [0, 29, 91] }
  ];
  for (const c of cases) {
    const probe = { key: c.key, era: 5, file: F15_GW, rule: 'e3-keys', fault: null, base };
    for (const v of c.ok) assert.equal(f14Probe(probe, v).ruleFires, false, `e3-keys clears at ${c.key}=${v}`);
    for (const v of c.bad) assert.equal(f14Probe(probe, v).ruleFires, true, `e3-keys fires at ${c.key}=${v}`);
  }
});

check('F15: Era 5 Canonical Stack clears the F15 issues', () => {
  for (const era of [5, 6, 7]) {
    const w = canonicalWorld(era);
    for (const r of F15_RULES) assert.equal(f14Issue(w, r.id), undefined, `Era ${era} Canonical Stack clears ${r.id}`);
  }
  const defaults = WORLD_DATA.WORLD_REPO_DEFAULTS[F15_GW];
  for (const k of Object.keys(F15_SAFE)) assert.ok(new RegExp('^' + k + ':', 'm').test(defaults), `default gateway.yaml lists ${k}`);
});

const SimulatedClis = require(path.join(ROOT, 'js/simulated-clis.js'));
const F15_CASES = [
  { id: 'inc-case-provider-outage', code: 'CASE-10', diagnosis: 'primary provider 503 outage and no fallback configured, so every request failed instead of retrying the ordered fallback before the first byte' },
  { id: 'inc-case-cache-leak', code: 'CASE-11', diagnosis: 'the semantic cache key was the prompt only, so team B got team A tenant answer; scope the cache key by tenant and model' },
  { id: 'inc-case-ratelimit-storm', code: 'CASE-12', diagnosis: 'one batch key drained the shared provider TPM quota and synchronized retries without jitter caused a 429 storm; need per-key token limits' }
];
const F15_REAL_TOOLS = ['curl', 'kubectl', 'redis-cli', 'jq', 'git', 'grep', 'diff', 'cat'];

check('F15: gateway case files have complete labs', () => {
  for (const c of F15_CASES) {
    const inc = INCIDENTS.find((i) => i.id === c.id);
    assert.ok(inc, `${c.id} exists`);
    assert.equal(inc.category, 'casefile');
    assert.equal(inc.blindCode, c.code);
    assert.equal(inc.moduleRef, 'm7');
    assert.equal(inc.badHopId, 'gateway', `${c.id} fails at the gateway hop`);
    for (const cmd of inc.commands) {
      const tool = cmd.cmd.trim().split(/\s+/)[0];
      assert.ok(F15_REAL_TOOLS.includes(tool) || SimulatedClis.isSimulated(cmd.cmd), `${c.id} command "${cmd.cmd}" is a real tool or tagged simulated`);
    }
    const lab = PagerLabs.getLab(c.id);
    assert.equal(lab.file, 'platform/llmops/gateway.yaml', `${c.id} lab patches gateway.yaml`);
    assert.equal(PagerLabs.evaluateDiagnosis(inc, lab, c.diagnosis).ok, true, `${c.id} accepts a correct diagnosis`);
    assert.equal(PagerLabs.evaluateDiagnosis(inc, lab, 'the gateway is slow').ok, false, `${c.id} rejects a vague diagnosis`);
    const targetOnly = {};
    for (const ctl of lab.controls) targetOnly[ctl.key] = ctl.isTarget ? ctl.target : ctl.initial;
    const patch = PagerLabs.evaluatePatch(lab, targetOnly);
    assert.equal(patch.fixed, true, `${c.id} target controls fix it`);
    assert.equal(patch.cleanSingleFix, true, `${c.id} target-only patch is clean`);
  }
});

check('F15: M7 has the new gateway questions, interview prompts and glossary terms', () => {
  const ids = Array.from({ length: 10 }, (_, i) => `m7-q${15 + i}`);
  const qs = ids.map((id) => ALL_QUESTIONS.find((q) => q.id === id));
  qs.forEach((q, i) => assert.ok(q && q.moduleId === 'm7', `${ids[i]} exists in m7`));
  const qText = qs.map((q) => JSON.stringify(q)).join('\n');
  for (const t of ['fallback', 'first byte', 'TPM', 'semantic', 'tenant', 'AWS Bedrock', 'Microsoft Foundry', 'Gemini Enterprise Agent Platform', 'provisioned throughput', 'Retry-After', 'rotat', 'working day', '/v1/chat/completions']) {
    assert.ok(qText.includes(t), `new M7 questions cover ${t}`);
  }
  const choiceAnswers = qs.filter((q) => q.type === 'choice' || q.type === 'terminal').map((q) => q.answer);
  assert.ok(new Set(choiceAnswers).size >= 3, 'new choice answers are spread over at least 3 positions');
  const ints = ['int-l7-5', 'int-l7-6', 'int-l7-7'].map((id) => INTERVIEWS.find((q) => q.id === id));
  ints.forEach((q, i) => assert.ok(q && q.moduleId === 'm7' && q.rubric.length >= 3, `int-l7-${5 + i} exists with a rubric`));
  const iText = ints.map((q) => q.question + q.modelAnswer).join('\n');
  for (const t of ['fallback', 'tenant', 'Bedrock', 'TPM']) assert.ok(iText.includes(t), `new interview prompts cover ${t}`);
  const glossary = fs.readFileSync(path.join(ROOT, 'GLOSSARY.md'), 'utf8');
  for (const term of ['**Virtual Key**:', '**Tenant**:']) assert.ok(glossary.includes(term), `GLOSSARY defines ${term}`);
});

check('F16: M7 covers MCP auth, prompt injection and agent runtime', () => {
  const m7 = MODULES.find((m) => m.id === 'm7');
  const text = [...m7.keyTakeaways, ...m7.formulasOrCommands].join('\n');
  const topics = [
    'MCP gateway', 'OAuth 2.1', 'RFC 8707', 'audience', 'token passthrough', 'allow-list', 'least privilege',
    'indirect prompt injection', 'tool output', 'RAG', 'Llama Guard 4', 'Prompt Guard 2', 'NeMo Guardrails',
    'human approval', 'durable execution', 'timeout', 'tool call span'
  ];
  for (const t of topics) assert.ok(text.includes(t), `M7 takeaways mention ${t}`);
  const lab6 = m7.labs.find((l) => /^6\./.test(l.name));
  assert.ok(lab6 && /MCP/.test(lab6.name) && /injection/i.test(lab6.proves), 'M7 has Lab 6 on agent & MCP security');
  assert.ok(m7.checkpoint.some((c) => /prompt injection/i.test(c)), 'M7 checkpoint asks about prompt injection');
  const runbook = WORLD_DATA.WORLD_RUNBOOKS['runbooks/llmops-gateway.md'];
  for (const t of ['mcp_tool_policy', 'mcp_token_scope', 'risky_tool_approval', 'tool_output_guard', 'agent_tool_timeout_s', 'token passthrough']) {
    assert.ok(runbook.includes(t), `llmops-gateway runbook mentions ${t}`);
  }
});

const F16_SAFE = {
  mcp_tool_policy: 'allow-list',
  mcp_token_scope: 'per-user-audience',
  risky_tool_approval: 'human',
  tool_output_guard: 'classifier',
  agent_tool_timeout_s: '30'
};
const F16_RULES = [
  { id: 'e3-mcp-auth', owner: 'lukas', severity: 'crit', keys: ['mcp_tool_policy', 'mcp_token_scope'] },
  { id: 'e3-injection', owner: 'lukas', severity: 'crit', keys: ['tool_output_guard', 'risky_tool_approval'] },
  { id: 'e3-agent-runtime', owner: 'elena', severity: 'warn', keys: ['agent_tool_timeout_s'] }
];

check('F16: unsafe agent defaults raise the MCP auth, injection and runtime issues', () => {
  const w = f14World(5);
  for (const r of F16_RULES) {
    const issue = f14Issue(w, r.id);
    assert.ok(issue, `${r.id} fires on the default Era 5 gateway.yaml`);
    assert.equal(issue.ownerNpc, r.owner, `${r.id} owner`);
    assert.equal(issue.severity, r.severity, `${r.id} severity`);
    assert.equal(issue.file, F15_GW, `${r.id} points at gateway.yaml`);
    for (const k of r.keys) assert.ok(issue.detail.includes(k), `${r.id} detail names ${k}`);
  }
  for (const r of F16_RULES) {
    for (const k of r.keys) {
      const part = f14World(5);
      for (const [sk, sv] of Object.entries(F16_SAFE)) if (sk !== k) WorldSim.patchFileKey(part, F15_GW, sk, sv);
      assert.ok(f14Issue(part, r.id), `${r.id} still fires while ${k} is unsafe`);
      WorldSim.patchFileKey(part, F15_GW, k, F16_SAFE[k]);
      assert.equal(f14Issue(part, r.id), undefined, `${r.id} clears once ${k} is safe`);
    }
  }
  assert.equal(f14Issue(f14World(4), 'e3-mcp-auth'), undefined, 'Era 5 gateway rules stay quiet in Era 4');
});

check('F16: agent tool timeout holds at its boundaries', () => {
  const T = WORLD_DATA.WORLD_THRESHOLDS;
  assert.deepEqual([T.agent_tool_timeout_s.min, T.agent_tool_timeout_s.max], [10, 120], 'tool timeout 10-120 s');
  const probe = { key: 'agent_tool_timeout_s', era: 5, file: F15_GW, rule: 'e3-agent-runtime', fault: null, base: { [F15_GW]: F16_SAFE } };
  for (const v of [10, 30, 120]) assert.equal(f14Probe(probe, v).ruleFires, false, `e3-agent-runtime clears at ${v}`);
  for (const v of [0, 9, 121]) assert.equal(f14Probe(probe, v).ruleFires, true, `e3-agent-runtime fires at ${v}`);
});

check('F16: Era 5 Canonical Stack clears the F16 issues', () => {
  for (const era of [5, 6, 7]) {
    const w = canonicalWorld(era);
    for (const r of F16_RULES) assert.equal(f14Issue(w, r.id), undefined, `Era ${era} Canonical Stack clears ${r.id}`);
  }
  const defaults = WORLD_DATA.WORLD_REPO_DEFAULTS[F15_GW];
  for (const k of Object.keys(F16_SAFE)) assert.ok(new RegExp('^' + k + ':', 'm').test(defaults), `default gateway.yaml lists ${k}`);
});

const F16_CASES = [
  { id: 'inc-case-indirect-injection', code: 'CASE-13', diagnosis: 'indirect prompt injection hidden in a fetched web page (tool output) told the agent to send customer records with the outbound send_email tool; no tool output classifier and no human approval' },
  { id: 'inc-case-mcp-token', code: 'CASE-14', diagnosis: 'the MCP server passed through one shared admin token to the downstream CRM API instead of a per-user audience-bound token, so the agent could read every customer' }
];

check('F16: agent security case files have complete labs', () => {
  for (const c of F16_CASES) {
    const inc = INCIDENTS.find((i) => i.id === c.id);
    assert.ok(inc, `${c.id} exists`);
    assert.equal(inc.category, 'casefile');
    assert.equal(inc.blindCode, c.code);
    assert.equal(inc.moduleRef, 'm7');
    assert.equal(inc.badHopId, 'gateway', `${c.id} fails at the gateway hop`);
    for (const cmd of inc.commands) {
      const tool = cmd.cmd.trim().split(/\s+/)[0];
      assert.ok(F15_REAL_TOOLS.includes(tool), `${c.id} command "${cmd.cmd}" uses a real tool`);
    }
    const lab = PagerLabs.getLab(c.id);
    assert.equal(lab.file, 'platform/llmops/gateway.yaml', `${c.id} lab patches gateway.yaml`);
    assert.equal(PagerLabs.evaluateDiagnosis(inc, lab, c.diagnosis).ok, true, `${c.id} accepts a correct diagnosis`);
    assert.equal(PagerLabs.evaluateDiagnosis(inc, lab, 'the agent is broken').ok, false, `${c.id} rejects a vague diagnosis`);
    const targetOnly = {};
    for (const ctl of lab.controls) targetOnly[ctl.key] = ctl.isTarget ? ctl.target : ctl.initial;
    const patch = PagerLabs.evaluatePatch(lab, targetOnly);
    assert.equal(patch.fixed, true, `${c.id} target controls fix it`);
    assert.equal(patch.cleanSingleFix, true, `${c.id} target-only patch is clean`);
  }
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.ok(readme.includes(`${INCIDENTS.length} Incident Labs`), 'README counts every Incident Lab');
});

check('F16: M7 has the new agent security questions, interview prompts and glossary terms', () => {
  const ids = Array.from({ length: 8 }, (_, i) => `m7-q${25 + i}`);
  const qs = ids.map((id) => ALL_QUESTIONS.find((q) => q.id === id));
  qs.forEach((q, i) => assert.ok(q && q.moduleId === 'm7', `${ids[i]} exists in m7`));
  const qText = qs.map((q) => JSON.stringify(q)).join('\n');
  for (const t of ['indirect prompt injection', 'tool output', 'RAG', 'allow-list', 'audience', 'token passthrough', 'human approval', 'Prompt Guard 2', 'Llama Guard 4', 'durable execution', 'timeout']) {
    assert.ok(qText.includes(t), `new M7 questions cover ${t}`);
  }
  assert.ok(new Set(qs.map((q) => q.type)).size >= 3, 'new questions mix at least 3 types');
  const choiceAnswers = qs.filter((q) => q.type === 'choice' || q.type === 'terminal').map((q) => q.answer);
  assert.ok(new Set(choiceAnswers).size >= 3, 'new choice answers are spread over at least 3 positions');
  const ints = ['int-l7-8', 'int-l7-9'].map((id) => INTERVIEWS.find((q) => q.id === id));
  ints.forEach((q, i) => assert.ok(q && q.moduleId === 'm7' && q.rubric.length >= 3, `int-l7-${8 + i} exists with a rubric`));
  const iText = ints.map((q) => q.question + q.modelAnswer).join('\n');
  for (const t of ['indirect prompt injection', 'human approval', 'audience', 'allow-list']) assert.ok(iText.includes(t), `new interview prompts cover ${t}`);
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.ok(readme.includes(`${ALL_QUESTIONS.length} drill questions`) && readme.includes(`${INTERVIEWS.length} mock interview prompts`), 'README counts questions and every prompt');
  const glossary = fs.readFileSync(path.join(ROOT, 'GLOSSARY.md'), 'utf8');
  for (const term of ['**Indirect Prompt Injection**:', '**Tool Allow-list**:']) assert.ok(glossary.includes(term), `GLOSSARY defines ${term}`);
});

check('F16: Lukas covers MCP auth and prompt injection', () => {
  const calm = canonicalWorld(5);
  const inj = WorldNpcs.buildInteractiveReply(calm, 'lukas', 'How do we stop indirect prompt injection?');
  for (const t of ['tool_output_guard', 'risky_tool_approval', 'Prompt Guard 2']) assert.ok(inj.text.includes(t), `Lukas injection answer names ${t}`);
  const auth = WorldNpcs.buildInteractiveReply(calm, 'lukas', 'How should agents authenticate to MCP servers with OAuth?');
  for (const t of ['mcp_token_scope', 'mcp_tool_policy', 'audience', 'passthrough']) assert.ok(auth.text.includes(t), `Lukas MCP auth answer names ${t}`);
  assert.ok(WorldNpcs.getSuggestedQuestions(calm, 'lukas').includes('How do we stop indirect prompt injection?'), 'Lukas suggests the injection question');

  const w = f14World(5);
  w.metrics = WorldSim.evaluateWorld(w);
  const out = WorldShell.exec(w, 'kubectl logs deploy/support-agent');
  assert.ok(out.output.some((l) => l.includes('send_email')), 'support-agent log shows the risky tool call');
  for (const id of ['ev-agent-injection', 'ev-mcp-admin-token']) {
    assert.ok(w.evidence.some((e) => e.id === id), `${id} captured on unsafe gateway.yaml`);
    assert.equal(WorldNpcs.presentEvidence(w, 'lukas', id, State).relevant, true, `Lukas owns ${id}`);
  }
  const safe = canonicalWorld(5);
  safe.metrics = WorldSim.evaluateWorld(safe);
  WorldShell.exec(safe, 'kubectl logs deploy/support-agent');
  assert.equal((safe.evidence || []).some((e) => e.id === 'ev-agent-injection' || e.id === 'ev-mcp-admin-token'), false, 'no agent evidence once gateway.yaml is safe');
});

check('F17: M7 covers GenAI tracing, eval gate, agent evals and online signals', () => {
  const m7 = MODULES.find((m) => m.id === 'm7');
  const text = [...m7.keyTakeaways, ...m7.formulasOrCommands].join('\n');
  const topics = [
    'gen_ai.operation.name', 'gen_ai.provider.name', 'gen_ai.request.model', 'gen_ai.response.model',
    'gen_ai.usage.input_tokens', 'gen_ai.usage.output_tokens', 'execute_tool', 'invoke_agent', 'opt-in',
    'traceparent', '00-', 'content hash', 'holdout', 'contamination', 'paired', 'Cohen', 'kappa', 'human labels',
    'task success', 'tool-call correctness', 'trajectory', 'pass^k',
    'thumbs', 'drift', 'cost per successful task'
  ];
  for (const t of topics) assert.ok(text.includes(t), `M7 takeaways mention ${t}`);
  const lab7 = m7.labs.find((l) => /^7\./.test(l.name));
  assert.ok(lab7 && /eval/i.test(lab7.name) && /traceparent/.test(lab7.proves) && /kappa/.test(lab7.proves), 'M7 has Lab 7 on eval gate & trace audit');
  assert.ok(m7.checkpoint.some((c) => /judge/i.test(c) && /kappa/.test(c)), 'M7 checkpoint asks about judge calibration');
  const runbook = WORLD_DATA.WORLD_RUNBOOKS['runbooks/llmops-gateway.md'];
  for (const t of ['trace_context', 'w3c-traceparent', 'eval_dataset_ref', 'pinned-hash', 'judge_min_kappa', 'cost per successful task', 'gen_ai.']) {
    assert.ok(runbook.includes(t), `llmops-gateway runbook mentions ${t}`);
  }
});

const F17_GOV = 'platform/ops/governance.yaml';
const F17_SAFE = {
  [F15_GW]: { trace_context: 'w3c-traceparent', eval_dataset_ref: 'pinned-hash', judge_min_kappa: '0.7' },
  [F17_GOV]: { quality_kpi: 'cost-per-successful-task' }
};
const F17_RULES = [
  { id: 'e3-trace-context', era: 5, file: F15_GW, owner: 'maya', severity: 'warn', keys: ['trace_context'] },
  { id: 'e3-eval-gate', era: 5, file: F15_GW, owner: 'devon', severity: 'warn', keys: ['eval_dataset_ref', 'judge_min_kappa'] },
  { id: 'e4-quality-signals', era: 6, file: F17_GOV, owner: 'priya', severity: 'warn', keys: ['quality_kpi'] }
];

check('F17: default config raises the trace, eval gate and quality signal issues', () => {
  for (const r of F17_RULES) {
    const issue = f14Issue(f14World(r.era), r.id);
    assert.ok(issue, `${r.id} fires on the default Era ${r.era} repo`);
    assert.equal(issue.ownerNpc, r.owner, `${r.id} owner`);
    assert.equal(issue.severity, r.severity, `${r.id} severity`);
    assert.equal(issue.file, r.file, `${r.id} file`);
    for (const k of r.keys) {
      assert.ok(issue.detail.includes(k), `${r.id} detail names ${k}`);
      const part = f14World(r.era);
      const safe = F17_SAFE[r.file];
      for (const [sk, sv] of Object.entries(safe)) if (sk !== k) WorldSim.patchFileKey(part, r.file, sk, sv);
      assert.ok(f14Issue(part, r.id), `${r.id} still fires while ${k} is unsafe`);
      WorldSim.patchFileKey(part, r.file, k, safe[k]);
      assert.equal(f14Issue(part, r.id), undefined, `${r.id} clears once ${k} is safe`);
    }
  }
  assert.equal(f14Issue(f14World(4), 'e3-trace-context'), undefined, 'Era 5 gateway rules stay quiet in Era 4');
  assert.equal(f14Issue(f14World(5), 'e4-quality-signals'), undefined, 'Era 6 governance rule stays quiet in Era 5');
});

check('F17: judge kappa holds at its boundaries', () => {
  const T = WORLD_DATA.WORLD_THRESHOLDS;
  assert.deepEqual([T.judge_min_kappa.min, T.judge_min_kappa.max], [0.6, 1], 'judge kappa 0.6-1.0');
  const probe = { key: 'judge_min_kappa', era: 5, file: F15_GW, rule: 'e3-eval-gate', fault: null, base: { [F15_GW]: F17_SAFE[F15_GW] } };
  for (const v of ['0.6', '0.7', '1.0']) assert.equal(f14Probe(probe, v).ruleFires, false, `e3-eval-gate clears at ${v}`);
  for (const v of ['0', '0.59', '1.1', 'high']) assert.equal(f14Probe(probe, v).ruleFires, true, `e3-eval-gate fires at ${v}`);
});

check('F17: Canonical Stacks clear the F17 issues', () => {
  for (const era of [5, 6, 7]) {
    const w = canonicalWorld(era);
    for (const r of F17_RULES) if (r.era <= era) assert.equal(f14Issue(w, r.id), undefined, `Era ${era} Canonical Stack clears ${r.id}`);
  }
  for (const [file, kvs] of Object.entries(F17_SAFE)) {
    const defaults = WORLD_DATA.WORLD_REPO_DEFAULTS[file];
    for (const k of Object.keys(kvs)) assert.ok(new RegExp('^' + k + ':', 'm').test(defaults), `default ${file} lists ${k}`);
  }
});

const F17_CASES = [
  { id: 'inc-case-split-trace', code: 'CASE-15', diagnosis: 'the gateway dropped the W3C traceparent header and started a new trace-id, so the vLLM span landed in a separate trace and the slow TTFT was blamed on the wrong hop; trace_context was none' },
  { id: 'inc-case-judge-drift', code: 'CASE-16', diagnosis: 'the LLM judge was never calibrated against human labels (Cohen kappa about 0.3) and the eval dataset was latest, not a pinned hash, so the gate passed a prompt regression that raised thumbs-down and cost per successful task' }
];

check('F17: tracing and eval gate case files have complete labs', () => {
  for (const c of F17_CASES) {
    const inc = INCIDENTS.find((i) => i.id === c.id);
    assert.ok(inc, `${c.id} exists`);
    assert.equal(inc.category, 'casefile');
    assert.equal(inc.blindCode, c.code);
    assert.equal(inc.moduleRef, 'm7');
    assert.equal(inc.badHopId, 'gateway', `${c.id} fails at the gateway hop`);
    for (const cmd of inc.commands) {
      const tool = cmd.cmd.trim().split(/\s+/)[0];
      assert.ok(F15_REAL_TOOLS.includes(tool), `${c.id} command "${cmd.cmd}" uses a real tool`);
    }
    assert.equal(inc.phase3Cause.options.filter((o) => o.correct).length, 1, `${c.id} has one correct cause`);
    const lab = PagerLabs.getLab(c.id);
    assert.equal(lab.file, 'platform/llmops/gateway.yaml', `${c.id} lab patches gateway.yaml`);
    assert.equal(PagerLabs.evaluateDiagnosis(inc, lab, c.diagnosis).ok, true, `${c.id} accepts a correct diagnosis`);
    assert.equal(PagerLabs.evaluateDiagnosis(inc, lab, 'the model got worse').ok, false, `${c.id} rejects a vague diagnosis`);
    const targetOnly = {};
    for (const ctl of lab.controls) targetOnly[ctl.key] = ctl.isTarget ? ctl.target : ctl.initial;
    const patch = PagerLabs.evaluatePatch(lab, targetOnly);
    assert.equal(patch.fixed, true, `${c.id} target controls fix it`);
    assert.equal(patch.cleanSingleFix, true, `${c.id} target-only patch is clean`);
    const initial = {};
    for (const ctl of lab.controls) initial[ctl.key] = ctl.initial;
    assert.equal(PagerLabs.evaluatePatch(lab, initial).fixed, false, `${c.id} is not fixed untouched`);
  }
  const judgeLab = PagerLabs.getLab('inc-case-judge-drift');
  const kappa = judgeLab.controls.find((ctl) => ctl.key === 'judge_min_kappa');
  const vals = {};
  for (const ctl of judgeLab.controls) vals[ctl.key] = ctl.isTarget ? ctl.target : ctl.initial;
  vals.judge_min_kappa = 0.5;
  assert.ok(kappa, 'CASE-16 lab exposes judge_min_kappa');
  assert.equal(PagerLabs.evaluatePatch(judgeLab, vals).fixed, false, 'kappa 0.5 does not fix CASE-16');
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.ok(readme.includes(`${INCIDENTS.length} Incident Labs`), 'README counts every Incident Lab');
});

check('F17: M7 has the new eval and tracing questions, interview prompts and glossary terms', () => {
  const ids = Array.from({ length: 8 }, (_, i) => `m7-q${33 + i}`);
  const qs = ids.map((id) => ALL_QUESTIONS.find((q) => q.id === id));
  qs.forEach((q, i) => assert.ok(q && q.moduleId === 'm7', `${ids[i]} exists in m7`));
  const qText = qs.map((q) => JSON.stringify(q)).join('\n');
  for (const t of ['traceparent', 'gen_ai.', 'kappa', 'human labels', 'pinned', 'contamination', 'paired', 'task success', 'tool-call', 'pass^k', 'cost per successful task', 'drift']) {
    assert.ok(qText.includes(t), `new M7 questions cover ${t}`);
  }
  assert.ok(new Set(qs.map((q) => q.type)).size >= 3, 'new questions mix at least 3 types');
  const choiceAnswers = qs.filter((q) => q.type === 'choice' || q.type === 'terminal').map((q) => q.answer);
  assert.ok(new Set(choiceAnswers).size >= 3, 'new choice answers are spread over at least 3 positions');
  const ints = ['int-l7-10', 'int-l7-11'].map((id) => INTERVIEWS.find((q) => q.id === id));
  ints.forEach((q, i) => assert.ok(q && q.moduleId === 'm7' && q.rubric.length >= 3, `int-l7-${10 + i} exists with a rubric`));
  const iText = ints.map((q) => q.question + q.modelAnswer).join('\n');
  for (const t of ['pinned', 'kappa', 'paired', 'traceparent', 'execute_tool', 'cost per successful task']) assert.ok(iText.includes(t), `new interview prompts cover ${t}`);
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.ok(readme.includes(`${ALL_QUESTIONS.length} drill questions`) && readme.includes(`${INTERVIEWS.length} mock interview prompts`), 'README counts questions and every prompt');
  const glossary = fs.readFileSync(path.join(ROOT, 'GLOSSARY.md'), 'utf8');
  for (const term of ['**Judge Calibration**:', '**Cost per Successful Task**:']) assert.ok(glossary.includes(term), `GLOSSARY defines ${term}`);
});

check('F17: Devon covers the eval gate and agent evals, Maya covers GenAI tracing', () => {
  const calm = canonicalWorld(5);
  const gate = WorldNpcs.buildInteractiveReply(calm, 'devon', 'How do we gate a prompt change in CI?');
  for (const t of ['eval_dataset_ref', 'judge_min_kappa', 'kappa', 'paired']) assert.ok(gate.text.includes(t), `Devon eval gate answer names ${t}`);
  const agent = WorldNpcs.buildInteractiveReply(calm, 'devon', 'How do we evaluate tool-calling agents?');
  for (const t of ['task success', 'tool-call correctness', 'pass^k']) assert.ok(agent.text.includes(t), `Devon agent eval answer names ${t}`);
  const trace = WorldNpcs.buildInteractiveReply(calm, 'maya', 'Why did the trace split at the gateway?');
  for (const t of ['traceparent', 'trace_context', 'gen_ai.']) assert.ok(trace.text.includes(t), `Maya tracing answer names ${t}`);
  assert.ok(WorldNpcs.getSuggestedQuestions(calm, 'devon').includes('How do we gate a prompt change in CI?'), 'Devon suggests the eval gate question in Era 3');
  assert.ok(WorldNpcs.getSuggestedQuestions(calm, 'maya').includes('Why did the trace split at the gateway?'), 'Maya suggests the trace question in Era 3');
  const era1 = canonicalWorld(1);
  assert.equal(WorldNpcs.getSuggestedQuestions(era1, 'maya').includes('Why did the trace split at the gateway?'), false, 'Era 1 Maya keeps her Era 1 prompts');

  const evid = [
    { cmd: 'kubectl logs deploy/llm-gateway', id: 'ev-split-trace', npc: 'maya', line: 'traceparent' },
    { cmd: 'promptfoo eval', id: 'ev-judge-uncalibrated', npc: 'devon', line: 'kappa' }
  ];
  for (const e of evid) {
    const w = f14World(5);
    w.metrics = WorldSim.evaluateWorld(w);
    const out = WorldShell.exec(w, e.cmd);
    assert.ok(out.output.some((l) => l.includes(e.line)), `${e.cmd} prints ${e.line}`);
    assert.ok(w.evidence.some((x) => x.id === e.id), `${e.id} captured on unsafe gateway.yaml`);
    assert.equal(WorldNpcs.presentEvidence(w, e.npc, e.id, State).relevant, true, `${e.npc} owns ${e.id}`);
    const safe = canonicalWorld(5);
    safe.metrics = WorldSim.evaluateWorld(safe);
    WorldShell.exec(safe, e.cmd);
    assert.equal((safe.evidence || []).some((x) => x.id === e.id), false, `no ${e.id} once gateway.yaml is safe`);
  }
});

check('F18: M7 covers RAG retrieval tier ops', () => {
  const m7 = MODULES.find((m) => m.id === 'm7');
  assert.ok(/RAG/.test(m7.title), 'M7 title names RAG');
  const text = [...m7.keyTakeaways, ...m7.formulasOrCommands].join('\n');
  const topics = [
    'chunk', 'overlap', 'embedding model', 'BM25', 'hybrid search', 'RRF', 'cross-encoder', 'rerank',
    'pgvector', 'hnsw', 'Qdrant', 'Milvus', 'CDC', 'Debezium', 're-embed', 'alias',
    'ACL', 'pre-filter', 'iterative_scan', 'recall@k', 'labelled query set', 'citation'
  ];
  for (const t of topics) assert.ok(text.includes(t), `M7 takeaways mention ${t}`);
  const lab8 = m7.labs.find((l) => /^8\./.test(l.name));
  assert.ok(lab8 && /retrieval/i.test(lab8.name) && /recall@/.test(lab8.proves) && /alias/.test(lab8.proves), 'M7 has Lab 8 on retrieval tier ops');
  assert.ok(m7.checkpoint.some((c) => /re-embed/i.test(c) && /recall/i.test(c)), 'M7 checkpoint asks about re-embedding and recall');
  const runbook = WORLD_DATA.WORLD_RUNBOOKS['runbooks/llmops-gateway.md'];
  for (const t of ['retrieval_mode', 'index_sync', 'embedding_model_pin', 'acl_filter', 'recall_at_k_min', 'alias']) {
    assert.ok(runbook.includes(t), `llmops-gateway runbook mentions ${t}`);
  }
});

const F18_RAG = 'platform/rag/retrieval.yaml';
const F18_SAFE = {
  retrieval_mode: 'hybrid-bm25-vector', reranker: 'cross-encoder', index_sync: 'cdc',
  embedding_model_pin: 'pinned-version', acl_filter: 'pre-filter-tenant', recall_at_k_min: '0.9'
};
const F18_RULES = [
  { id: 'e3-rag-hybrid', owner: 'devon', keys: ['retrieval_mode', 'reranker'] },
  { id: 'e3-index-freshness', owner: 'devon', keys: ['index_sync'] },
  { id: 'e3-embed-pin', owner: 'maya', keys: ['embedding_model_pin', 'recall_at_k_min'] },
  { id: 'e3-rag-acl', owner: 'lukas', keys: ['acl_filter'] }
];

check('F18: retrieval.yaml unlocks in Era 5 with broken defaults', () => {
  const eras = WORLD_DATA.ERAS || WORLD_DATA.WORLD_ERAS;
  for (const e of eras) {
    const has = (e.unlockedFiles || []).includes(F18_RAG);
    assert.equal(has, e.num >= 5, `Era ${e.num} ${e.num >= 5 ? 'unlocks' : 'hides'} ${F18_RAG}`);
  }
  const defaults = WORLD_DATA.WORLD_REPO_DEFAULTS[F18_RAG];
  assert.ok(defaults, 'retrieval.yaml has repo defaults');
  const broken = { retrieval_mode: 'vector-only', reranker: 'none', index_sync: 'nightly-batch', embedding_model_pin: 'unpinned', acl_filter: 'none', recall_at_k_min: '0' };
  for (const [k, v] of Object.entries(broken)) assert.ok(new RegExp('^' + k + ': ' + v + '$', 'm').test(defaults), `default ${k}: ${v}`);
  const era7 = eras.find((e) => e.num === 7);
  assert.equal(era7.unlockedFiles.length, 10, 'Era 7 unlocks 10 repo files (F19 added main.tf)');
  assert.ok(JSON.stringify(WORLD_DATA).includes('all 10 repo files'), 'Era 7 fresh rebuild counts 10 repo files');
  assert.ok(!JSON.stringify(WORLD_DATA).includes('all 8 repo files'), 'no stale 8-file count');
});

check('F18: retrieval rules fire on defaults and clear key by key', () => {
  for (const r of F18_RULES) {
    const issue = f14Issue(f14World(5), r.id);
    assert.ok(issue, `${r.id} fires on the default Era 5 repo`);
    assert.equal(issue.ownerNpc, r.owner, `${r.id} owner`);
    assert.equal(issue.severity, 'warn', `${r.id} severity`);
    assert.equal(issue.file, F18_RAG, `${r.id} file`);
    for (const k of r.keys) {
      assert.ok(issue.detail.includes(k), `${r.id} detail names ${k}`);
      const part = f14World(5);
      for (const [sk, sv] of Object.entries(F18_SAFE)) if (sk !== k) WorldSim.patchFileKey(part, F18_RAG, sk, sv);
      assert.ok(f14Issue(part, r.id), `${r.id} still fires while ${k} is unsafe`);
      WorldSim.patchFileKey(part, F18_RAG, k, F18_SAFE[k]);
      assert.equal(f14Issue(part, r.id), undefined, `${r.id} clears once ${k} is safe`);
    }
  }
  for (const r of F18_RULES) assert.equal(f14Issue(f14World(4), r.id), undefined, `${r.id} stays quiet in Era 4`);
  const acl = WorldSim.ISSUE_RULES.find((r) => r.id === 'e3-rag-acl');
  const hybrid = WorldSim.ISSUE_RULES.find((r) => r.id === 'e3-rag-hybrid');
  const audit = (rule) => { const m = { auditScore: 100, errorRatePct: 0, ttftMs: 0, monthlyBurnEur: 0 }; rule.impact(m); return 100 - m.auditScore; };
  assert.ok(audit(acl) > audit(hybrid), 'a cross-tenant ACL leak costs more audit score than weak ranking');
});

check('F18: recall_at_k_min holds at its boundaries', () => {
  const T = WORLD_DATA.WORLD_THRESHOLDS;
  assert.deepEqual([T.recall_at_k_min.min, T.recall_at_k_min.max, T.recall_at_k_min.target], [0.8, 1, 0.9], 'recall@k 0.8-1.0, target 0.9');
  const probe = { key: 'recall_at_k_min', era: 5, file: F18_RAG, rule: 'e3-embed-pin', fault: null, base: { [F18_RAG]: F18_SAFE } };
  for (const v of ['0.8', '0.9', '1.0']) assert.equal(f14Probe(probe, v).ruleFires, false, `e3-embed-pin clears at ${v}`);
  for (const v of ['0', '0.79', '1.01', 'high']) assert.equal(f14Probe(probe, v).ruleFires, true, `e3-embed-pin fires at ${v}`);
});

check('F18: Canonical Stacks clear the retrieval issues', () => {
  for (const era of [5, 6, 7]) {
    const w = canonicalWorld(era);
    for (const r of F18_RULES) assert.equal(f14Issue(w, r.id), undefined, `Era ${era} Canonical Stack clears ${r.id}`);
  }
});

const F18_CASES = [
  { id: 'inc-case-stale-index', code: 'CASE-17', diagnosis: 'the nightly batch index job failed silently three weeks ago so the vector index is stale and the bot cites the old policy; index_sync was nightly-batch with no freshness alert, it should be cdc' },
  { id: 'inc-case-embed-mismatch', code: 'CASE-18', diagnosis: 'the embedding model alias moved to a new version with the same dimensions so queries and stored vectors no longer match and recall@10 collapsed; embedding_model_pin was unpinned, so build a new index alongside and switch the alias after a recall check' }
];

check('F18: RAG case files have complete labs', () => {
  const tools = [...F15_REAL_TOOLS, 'psql'];
  for (const c of F18_CASES) {
    const inc = INCIDENTS.find((i) => i.id === c.id);
    assert.ok(inc, `${c.id} exists`);
    assert.equal(inc.category, 'casefile');
    assert.equal(inc.blindCode, c.code);
    assert.equal(inc.moduleRef, 'm7');
    assert.equal(inc.metricsSnapshot.length, 4, `${c.id} has 4 metrics`);
    assert.ok(inc.hops.some((h) => h.failHere && h.id === inc.badHopId), `${c.id} badHopId matches a failHere hop`);
    for (const cmd of inc.commands) {
      const tool = cmd.cmd.trim().split(/\s+/)[0];
      assert.ok(tools.includes(tool), `${c.id} command "${cmd.cmd}" uses a real tool`);
    }
    assert.ok(inc.commands.some((cmd) => /psql|curl/.test(cmd.cmd)), `${c.id} inspects the vector store with psql or the Qdrant REST API`);
    assert.equal(inc.phase3Cause.options.filter((o) => o.correct).length, 1, `${c.id} has one correct cause`);
    const lab = PagerLabs.getLab(c.id);
    assert.equal(lab.file, F18_RAG, `${c.id} lab patches retrieval.yaml`);
    assert.equal(PagerLabs.evaluateDiagnosis(inc, lab, c.diagnosis).ok, true, `${c.id} accepts a correct diagnosis`);
    assert.equal(PagerLabs.evaluateDiagnosis(inc, lab, 'the model got worse').ok, false, `${c.id} rejects a vague diagnosis`);
    const targetOnly = {};
    for (const ctl of lab.controls) targetOnly[ctl.key] = ctl.isTarget ? ctl.target : ctl.initial;
    const patch = PagerLabs.evaluatePatch(lab, targetOnly);
    assert.equal(patch.fixed, true, `${c.id} target controls fix it`);
    assert.equal(patch.cleanSingleFix, true, `${c.id} target-only patch is clean`);
    const initial = {};
    for (const ctl of lab.controls) initial[ctl.key] = ctl.initial;
    assert.equal(PagerLabs.evaluatePatch(lab, initial).fixed, false, `${c.id} is not fixed untouched`);
  }
  const embedLab = PagerLabs.getLab('inc-case-embed-mismatch');
  const vals = {};
  for (const ctl of embedLab.controls) vals[ctl.key] = ctl.isTarget ? ctl.target : ctl.initial;
  vals.recall_at_k_min = 0.5;
  assert.ok(embedLab.controls.find((ctl) => ctl.key === 'recall_at_k_min'), 'CASE-18 lab exposes recall_at_k_min');
  assert.equal(PagerLabs.evaluatePatch(embedLab, vals).fixed, false, 'recall@k 0.5 does not fix CASE-18');
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.ok(readme.includes(`${INCIDENTS.length} Incident Labs`), 'README counts every Incident Lab');
});

check('F18: M7 has the new RAG questions, interview prompts and glossary terms', () => {
  const ids = Array.from({ length: 8 }, (_, i) => `m7-q${41 + i}`);
  const qs = ids.map((id) => ALL_QUESTIONS.find((q) => q.id === id));
  qs.forEach((q, i) => assert.ok(q && q.moduleId === 'm7', `${ids[i]} exists in m7`));
  const qText = qs.map((q) => JSON.stringify(q)).join('\n');
  for (const t of ['RRF', 'cross-encoder', 'recall@', 'pre-filter', 'alias', 'CDC', 'chunk', 'overlap', 'HNSW', 'BM25']) {
    assert.ok(qText.includes(t), `new M7 questions cover ${t}`);
  }
  assert.ok(new Set(qs.map((q) => q.type)).size >= 3, 'new questions mix at least 3 types');
  const choiceAnswers = qs.filter((q) => q.type === 'choice' || q.type === 'terminal').map((q) => q.answer);
  assert.ok(new Set(choiceAnswers).size >= 3, 'new choice answers are spread over at least 3 positions');
  const ints = ['int-l7-12', 'int-l7-13'].map((id) => INTERVIEWS.find((q) => q.id === id));
  ints.forEach((q, i) => assert.ok(q && q.moduleId === 'm7' && q.rubric.length >= 3, `int-l7-${12 + i} exists with a rubric`));
  const iText = ints.map((q) => q.question + q.modelAnswer).join('\n');
  for (const t of ['hybrid', 'cross-encoder', 'CDC', 'pre-filter', 'recall@', 'alias', 're-embed', '30 tenants']) assert.ok(iText.includes(t), `new interview prompts cover ${t}`);
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.ok(readme.includes(`${ALL_QUESTIONS.length} drill questions`) && readme.includes('48 mock interview prompts'), 'README counts questions and 48 prompts');
  const glossary = fs.readFileSync(path.join(ROOT, 'GLOSSARY.md'), 'utf8');
  for (const term of ['**Hybrid Search**:', '**Index Freshness**:']) assert.ok(glossary.includes(term), `GLOSSARY defines ${term}`);
});

check('F18: Devon covers RAG freshness and re-embedding, Lukas covers tenant ACL, evidence is captured', () => {
  const calm = canonicalWorld(5);
  const stale = WorldNpcs.buildInteractiveReply(calm, 'devon', "Why does the bot cite last month's policy?");
  for (const t of ['index_sync', 'cdc', 'freshness']) assert.ok(stale.text.includes(t), `Devon stale index answer names ${t}`);
  const embed = WorldNpcs.buildInteractiveReply(calm, 'devon', 'How do we upgrade the embedding model safely?');
  for (const t of ['embedding_model_pin', 'alias', 'recall@']) assert.ok(embed.text.includes(t), `Devon re-embedding answer names ${t}`);
  const hybrid = WorldNpcs.buildInteractiveReply(calm, 'devon', 'Why do we need hybrid search and a reranker?');
  for (const t of ['retrieval_mode', 'BM25', 'RRF', 'cross-encoder']) assert.ok(hybrid.text.includes(t), `Devon hybrid answer names ${t}`);
  const acl = WorldNpcs.buildInteractiveReply(calm, 'lukas', "How do we stop RAG returning another tenant's documents?");
  for (const t of ['acl_filter', 'pre-filter', 'tenant']) assert.ok(acl.text.includes(t), `Lukas ACL answer names ${t}`);
  const sug = (n) => WorldNpcs.getSuggestedQuestions(calm, n);
  assert.ok(sug('devon').includes("Why does the bot cite last month's policy?"), 'Devon suggests the stale index question in Era 3');
  assert.ok(sug('lukas').includes("How do we stop RAG returning another tenant's documents?"), 'Lukas suggests the ACL question in Era 3');
  assert.equal(WorldNpcs.getSuggestedQuestions(canonicalWorld(1), 'devon').includes("Why does the bot cite last month's policy?"), false, 'Era 1 Devon keeps his Era 1 prompts');

  const evid = [
    { cmd: 'kubectl logs job/reindex-nightly', id: 'ev-stale-index', npc: 'devon', line: 'aborted' },
    { cmd: 'curl localhost:6333/collections/docs', id: 'ev-embed-mismatch', npc: 'maya', line: 'embed-v2.1' }
  ];
  for (const e of evid) {
    const w = f14World(5);
    w.metrics = WorldSim.evaluateWorld(w);
    const out = WorldShell.exec(w, e.cmd);
    assert.ok(out.output.some((l) => l.includes(e.line)), `${e.cmd} prints ${e.line}`);
    assert.ok(w.evidence.some((x) => x.id === e.id), `${e.id} captured on unsafe retrieval.yaml`);
    assert.equal(WorldNpcs.presentEvidence(w, e.npc, e.id, State).relevant, true, `${e.npc} owns ${e.id}`);
    const safe = canonicalWorld(5);
    safe.metrics = WorldSim.evaluateWorld(safe);
    WorldShell.exec(safe, e.cmd);
    assert.equal((safe.evidence || []).some((x) => x.id === e.id), false, `no ${e.id} once retrieval.yaml is safe`);
  }
});

// ---------------------------------------------------------------------------
// F19: simulated terraform init/plan/apply loop (step 1)
// ---------------------------------------------------------------------------
const F19_TF = 'platform/terraform/main.tf';
function f19World(eraIdx = 2) { const w = WorldSim.createDefaultWorld(); w.eraIdx = eraIdx; return w; }
function f19Sh(w, cmd) { return [].concat(WorldShell.exec(w, cmd).output || []).join('\n'); }
function f19Set(w, key, val) { return f19Sh(w, `set ${F19_TF} ${key} ${val}`); }
// For a value that set refuses, such as a pool size (F40) or cluster name (F45) from an older save.
function f19Write(w, key, val) { w.workingFiles[F19_TF] = WorldSim.setKeyInFile(w.workingFiles[F19_TF], key, val); }

check('F19: main.tf has repo defaults and unlocks from Era 2 (Cluster & GitOps)', () => {
  const eras = WORLD_DATA.ERAS || WORLD_DATA.WORLD_ERAS;
  const defaults = WORLD_DATA.WORLD_REPO_DEFAULTS[F19_TF];
  assert.ok(defaults, 'main.tf has repo defaults');
  for (const k of ['cluster_name', 'gpu_pool_instance_type', 'gpu_pool_min_size', 'gpu_pool_max_size', 'gpu_pool_capacity_type']) {
    assert.ok(new RegExp('^' + k + ': ', 'm').test(defaults), `default sets ${k}`);
  }
  for (const e of eras) {
    assert.equal((e.unlockedFiles || []).includes(F19_TF), e.num >= 2, `Era ${e.num} ${e.num >= 2 ? 'unlocks' : 'hides'} main.tf`);
  }
  assert.ok(!JSON.stringify(WORLD_DATA).includes('all 9 repo files'), 'Era 7 rebuild text no longer claims 9 repo files');
});

check('F19: terraform plan and apply need terraform init first', () => {
  for (const sub of ['plan', 'apply']) {
    const w = f19World();
    const out = f19Sh(w, `terraform ${sub}`);
    assert.ok(/terraform init/.test(out) && /Error/i.test(out), `terraform ${sub} before init explains: ${out}`);
  }
  const w = f19World();
  const init = f19Sh(w, 'terraform init');
  assert.ok(/successfully initialized/i.test(init), 'init succeeds');
});

check('F19: plan diffs main.tf against state and apply updates the state', () => {
  const w = f19World();
  f19Sh(w, 'terraform init');
  assert.ok(/No changes/.test(f19Sh(w, 'terraform plan')), 'untouched main.tf plans no changes');
  f19Set(w, 'gpu_pool_max_size', '8');
  const plan = f19Sh(w, 'terraform plan');
  assert.ok(plan.includes('gpu_pool_max_size') && /"2"\s*->\s*"8"/.test(plan), `plan shows the diff: ${plan}`);
  assert.ok(plan.includes('Plan: 0 to add, 1 to change, 0 to destroy.'), 'plan summary');
  const apply = f19Sh(w, 'terraform apply');
  assert.ok(apply.includes('Apply complete! Resources: 0 added, 1 changed, 0 destroyed.'), `apply result: ${apply}`);
  assert.ok(/outside of Terraform/.test(f19Sh(w, 'terraform plan')), 'the first plan after an apply shows the scripted drift (step 2)');
  f19Sh(w, 'terraform apply');
  assert.ok(/No changes/.test(f19Sh(w, 'terraform plan')), 'plan is clean once the drift is reconciled');
  f19Write(w, 'cluster_name', 'kestrel-ai-2');
  assert.ok(f19Sh(w, 'terraform plan').includes('Plan: 1 to add, 0 to change, 1 to destroy.'), 'renaming the cluster forces a replacement');
});

check('F19: apply refuses a missing or stale plan', () => {
  const w = f19World();
  f19Sh(w, 'terraform init');
  f19Set(w, 'gpu_pool_max_size', '8');
  assert.ok(/terraform plan/.test(f19Sh(w, 'terraform apply')) && /Error/i.test(f19Sh(w, 'terraform apply')), 'apply with no plan is refused');
  f19Sh(w, 'terraform plan');
  f19Set(w, 'gpu_pool_max_size', '12');
  const stale = f19Sh(w, 'terraform apply');
  assert.ok(/stale/i.test(stale), `a plan made before an edit is stale: ${stale}`);
  f19Sh(w, 'terraform plan');
  assert.ok(f19Sh(w, 'terraform apply').includes('Apply complete!'), 're-planning makes apply work');
});

check('F19: plan rejects unknown keys and invalid values', () => {
  const bad = [
    ['bogus_key', '1', /Unsupported argument.*bogus_key/s],
    ['gpu_pool_max_size', '-3', /Invalid value.*gpu_pool_max_size/s],
    ['gpu_pool_max_size', 'lots', /Invalid value.*gpu_pool_max_size/s],
    ['gpu_pool_capacity_type', 'free', /Invalid value.*gpu_pool_capacity_type/s],
    ['gpu_pool_instance_type', 'z99.mega', /Invalid value.*gpu_pool_instance_type/s],
    ['gpu_pool_min_size', '5', /min_size.*max_size/s]
  ];
  for (const [k, v, re] of bad) {
    const w = f19World();
    f19Sh(w, 'terraform init');
    f19Write(w, k, v);
    const out = f19Sh(w, 'terraform plan');
    assert.ok(/Error/.test(out) && re.test(out), `${k}=${v} rejected: ${out}`);
    assert.ok(/No changes|Plan:/.test(out) === false, `${k}=${v} produces no plan`);
  }
});

check('F19: terraform is hidden in Era 0 and an unknown subcommand prints usage', () => {
  const e0 = f19Sh(f19World(0), 'terraform init');
  assert.ok(/not unlocked|not found/i.test(e0), `Era 0 desk: ${e0}`);
  assert.ok(/Usage: terraform/.test(f19Sh(f19World(), 'terraform destroy')), 'unsupported subcommand prints usage');
});

check('F19: old saves without terraform state hydrate and work', () => {
  const w = f19World();
  delete w.deployState.tf;
  const hydrated = WorldSim.hydrateWorld(JSON.parse(JSON.stringify(w)));
  assert.ok(/successfully initialized/i.test(f19Sh(hydrated, 'terraform init')), 'init works on a save with no tf state');
  const junk = f19World();
  junk.deployState.tf = 'garbage';
  const h2 = WorldSim.hydrateWorld(JSON.parse(JSON.stringify(junk)));
  assert.ok(/successfully initialized/i.test(f19Sh(h2, 'terraform init')), 'init works on a corrupt tf state');
  assert.ok(/No changes/.test(f19Sh(h2, 'terraform plan')), 'corrupt state resets to the repo baseline');
});

check('F19: main.tf edits are not Kubernetes manifests', () => {
  const w = f19World();
  const hint = f19Set(w, 'gpu_pool_max_size', '8');
  assert.ok(/terraform plan/.test(hint) && !/kubectl apply/.test(hint), `set on main.tf hints terraform, not kubectl: ${hint}`);
  const echoHint = f19Sh(w, `echo "gpu_pool_max_size: 9" >> ${F19_TF}`);
  assert.ok(/terraform plan/.test(echoHint) && !/kubectl apply/.test(echoHint), `echo on main.tf hints terraform: ${echoHint}`);
  f19Set(w, 'gpu_pool_max_size', '8');
  assert.ok(/^gpu_pool_max_size: 8$/m.test(w.workingFiles[F19_TF] || ''), 'the edit lands in the Working Tree');
  assert.notEqual(w.workingFiles[F19_TF], w.files[F19_TF], 'Working Tree differs from the baseline');
  assert.equal(WorldSim.getUnappliedFiles(w).includes(F19_TF), false, 'not counted as an unapplied manifest');
  const out = f19Sh(w, 'kubectl apply -f .');
  assert.ok(!out.includes('main.tf'), 'kubectl apply . never rolls out main.tf');
});

check('F19: help and completion list the terraform loop', () => {
  const help = f19Sh(f19World(), 'help');
  for (const c of ['terraform init', 'terraform plan', 'terraform apply']) assert.ok(help.includes(c), `help lists ${c}`);
  assert.deepEqual(WorldShell.autocomplete('terraform p', f19World()), ['terraform plan'], 'completion offers terraform plan');
  assert.ok(WorldShell.autocomplete('terraform ', f19World()).includes('terraform init'), 'completion offers terraform init');
  assert.ok(WorldShell.autocomplete('set platform/terraform/main.tf gpu_pool_m', f19World()).length >= 2, 'completion offers main.tf keys');
});

// F19 step 2: scripted drift (an out-of-band console change appears in the next plan)
function f19Applied(w, key, val) {
  f19Sh(w, 'terraform init');
  f19Set(w, key, val);
  f19Sh(w, 'terraform plan');
  return f19Sh(w, 'terraform apply');
}

check('F19: drift stays silent until the first apply, then shows in the next plan', () => {
  const w = f19World();
  f19Sh(w, 'terraform init');
  assert.ok(!/outside of Terraform/.test(f19Sh(w, 'terraform plan')), 'no drift before anything was applied');
  f19Set(w, 'gpu_pool_max_size', '8');
  assert.ok(!/outside of Terraform/.test(f19Sh(w, 'terraform plan')), 'no drift while only planning');
  assert.ok(!/outside of Terraform/.test(f19Sh(w, 'terraform apply')), 'apply itself reports no drift');
  const plan = f19Sh(w, 'terraform plan');
  assert.ok(plan.includes('Objects have changed outside of Terraform'), `plan reports drift: ${plan}`);
  assert.ok(/gpu_pool_max_size = "8" -> "10"/.test(plan), 'drift section shows the console change 8 -> 10');
  assert.ok(/gpu_pool_max_size = "10" -> "8"/.test(plan), 'the plan proposes restoring the configured 8');
  assert.ok(plan.includes('Plan: 0 to add, 1 to change, 0 to destroy.'), 'one in-place change to reconcile');
});

check('F19: apply reconciles drift once and it does not recur', () => {
  const w = f19World();
  f19Applied(w, 'gpu_pool_max_size', '8');
  f19Sh(w, 'terraform plan');
  assert.ok(f19Sh(w, 'terraform apply').includes('Apply complete! Resources: 0 added, 1 changed, 0 destroyed.'), 'apply restores the configured value');
  const clean = f19Sh(w, 'terraform plan');
  assert.ok(/No changes/.test(clean) && !/outside of Terraform/.test(clean), `clean after reconcile: ${clean}`);
  f19Set(w, 'gpu_pool_max_size', '6');
  f19Sh(w, 'terraform plan');
  f19Sh(w, 'terraform apply');
  assert.ok(!/outside of Terraform/.test(f19Sh(w, 'terraform plan')), 'a second apply does not drift again');
});

check('F19: matching the console value needs no change but still reports the drift', () => {
  const w = f19World();
  f19Applied(w, 'gpu_pool_max_size', '8');
  f19Set(w, 'gpu_pool_max_size', '10');
  const plan = f19Sh(w, 'terraform plan');
  assert.ok(plan.includes('Objects have changed outside of Terraform') && /No changes/.test(plan), `drift noted, nothing to do: ${plan}`);
});

check('F19: a full pool drifts down and an invalid plan does not reveal drift', () => {
  const w = f19World();
  f19Applied(w, 'gpu_pool_max_size', '64');
  const bad = f19World();
  f19Applied(bad, 'gpu_pool_max_size', '8');
  f19Write(bad, 'gpu_pool_max_size', 'lots');
  assert.ok(!/outside of Terraform/.test(f19Sh(bad, 'terraform plan')), 'a plan that fails validation reveals no drift');
  f19Set(bad, 'gpu_pool_max_size', '8');
  assert.ok(/outside of Terraform/.test(f19Sh(bad, 'terraform plan')), 'drift is still pending afterwards');
  assert.ok(/"64" -> "62"/.test(f19Sh(w, 'terraform plan')), 'a pool at the 64 cap drifts down to 62');
});

check('F19: pending drift survives a save and Maya explains the evidence', () => {
  const w = f19World();
  f19Applied(w, 'gpu_pool_max_size', '8');
  const loaded = WorldSim.hydrateWorld(JSON.parse(JSON.stringify(w)));
  loaded.metrics = WorldSim.evaluateWorld(loaded);
  assert.ok(/outside of Terraform/.test(f19Sh(loaded, 'terraform plan')), 'drift pending after hydrate');
  assert.ok(loaded.evidence.some((x) => x.id === 'ev-tf-drift'), 'drift evidence captured');
  const pres = WorldNpcs.presentEvidence(loaded, 'maya', 'ev-tf-drift', State);
  assert.equal(pres.relevant, true, 'Maya owns the drift evidence');
  for (const t of ['console', 'terraform apply', 'main.tf']) assert.ok(pres.reply.includes(t) || JSON.stringify(pres).includes(t), `Maya mentions ${t}`);
  const calm = f19World();
  f19Sh(calm, 'terraform init');
  f19Sh(calm, 'terraform plan');
  assert.equal((calm.evidence || []).some((x) => x.id === 'ev-tf-drift'), false, 'no drift evidence without drift');
});

// F19 step 3: GPU node autoscaling content (curriculum, runbooks, NPC topics, quiz questions, glossary)
check('F19: Module 4 teaches GPU node autoscaling, cold start and spot handling', () => {
  const m4 = MODULES.find((m) => m.id === 'm4');
  const text = [...m4.keyTakeaways, ...m4.formulasOrCommands].join('\n');
  const topics = [
    'Karpenter', 'cluster-autoscaler', 'NodePool', 'consolidat', 'cold start', 'Pending', 'nvidia.com/gpu',
    'spot', '2-minute', 'PodDisruptionBudget', 'on-demand', 'InsufficientInstanceCapacity', 'quota', 'capacity-type', 'warm'
  ];
  for (const t of topics) assert.ok(text.includes(t), `M4 content mentions ${t}`);
  const lab = m4.labs.find((l) => /^5\./.test(l.name));
  assert.ok(lab && /autoscal/i.test(lab.name) && /Pending/.test(lab.proves) && /spot/i.test(lab.proves), 'M4 has Lab 5 on GPU node autoscaling');
  assert.ok(m4.checkpoint.some((c) => /cold start/i.test(c) && /spot/i.test(c)), 'M4 checkpoint covers cold start and spot');
});

check('F19: Module 2 teaches the terraform plan, state and drift loop', () => {
  const m2 = MODULES.find((m) => m.id === 'm2');
  const text = [...m2.keyTakeaways, ...m2.formulasOrCommands].join('\n');
  for (const t of ['terraform plan', 'terraform apply', 'state', 'drift', 'remote state', 'lock']) assert.ok(text.includes(t), `M2 mentions ${t}`);
});

check('F19: runbooks cover terraform and GPU node autoscaling', () => {
  const rb = WORLD_DATA.WORLD_RUNBOOKS;
  for (const t of ['terraform init', 'terraform plan', 'terraform apply', 'drift', 'main.tf']) assert.ok(rb['runbooks/k8s-gitops.md'].includes(t), `k8s-gitops runbook mentions ${t}`);
  for (const t of ['Karpenter', 'NodePool', 'cold start', 'spot', 'InsufficientInstanceCapacity', 'gpu_pool_instance_type', 'gpu_pool_capacity_type']) {
    assert.ok(rb['runbooks/gpu-operator.md'].includes(t), `gpu-operator runbook mentions ${t}`);
  }
});

check('F19: Priya and Maya answer the autoscaling, spot and terraform questions', () => {
  const w = f19World(2);
  const ask = (npc, q) => WorldNpcs.buildInteractiveReply(w, npc, q).text;
  const scale = ask('priya', 'Why will my GPU nodes not scale up?');
  for (const t of ['Pending', 'InsufficientInstanceCapacity', 'quota', 'instance type', 'main.tf']) assert.ok(scale.includes(t), `Priya scale-up answer names ${t}`);
  const spot = ask('priya', 'What happens when a spot GPU node is reclaimed?');
  for (const t of ['2-minute', 'PodDisruptionBudget', 'drain', 'on-demand']) assert.ok(spot.includes(t), `Priya spot answer names ${t}`);
  const cold = ask('priya', 'How long does a new GPU node take to serve traffic?');
  for (const t of ['cold start', 'warm', 'image', 'model']) assert.ok(cold.includes(t), `Priya cold start answer names ${t}`);
  const drift = ask('maya', 'Why does terraform plan show changes I did not make?');
  for (const t of ['drift', 'console', 'state', 'terraform apply']) assert.ok(drift.includes(t), `Maya drift answer names ${t}`);
});

check('F19: quiz questions cover node autoscaling, spot interruption and terraform drift', () => {
  const ids = ['m4-q15', 'm4-q16', 'm4-q17', 'm2-q14'];
  for (const id of ids) {
    const q = ALL_QUESTIONS.find((x) => x.id === id);
    assert.ok(q, `${id} exists`);
    assert.ok(q.options.length === 4 && q.answer >= 0 && q.answer < 4 && q.explanation.length > 40, `${id} is well formed`);
  }
  const all = ids.map((id) => JSON.stringify(ALL_QUESTIONS.find((x) => x.id === id))).join('\n');
  for (const t of ['Karpenter', 'spot', 'drift']) assert.ok(all.includes(t), `questions mention ${t}`);
});

check('F19: glossary defines the cloud terms', () => {
  const glossary = fs.readFileSync(path.join(ROOT, 'GLOSSARY.md'), 'utf8');
  for (const term of ['Terraform State', 'Infrastructure Drift', 'GPU Node Pool', 'Node Cold Start']) assert.ok(glossary.includes(`**${term}**`), `GLOSSARY.md defines ${term}`);
});

// F19 step 4: the GPU node pool cannot scale (InsufficientInstanceCapacity) case file and lab
const F19_CASE = {
  id: 'inc-case-gpu-pool-capacity',
  code: 'CASE-19',
  diagnosis: 'the NodePool is pinned to one instance type g6.12xlarge and the cloud returned InsufficientInstanceCapacity for it in the zone, so the autoscaler cannot launch a node and the GPU pods stay Pending; there is no fallback instance type'
};

check('F19: GPU pool capacity case file has a complete lab', () => {
  const inc = INCIDENTS.find((i) => i.id === F19_CASE.id);
  assert.ok(inc, 'CASE-19 exists');
  assert.equal(inc.category, 'casefile');
  assert.equal(inc.blindCode, F19_CASE.code);
  assert.equal(inc.moduleRef, 'm4');
  assert.equal(inc.metricsSnapshot.length, 4, 'CASE-19 has 4 metrics');
  assert.ok(inc.hops.some((h) => h.failHere && h.id === inc.badHopId), 'badHopId matches a failHere hop');
  const tools = [...F15_REAL_TOOLS, 'terraform'];
  for (const cmd of inc.commands) {
    const tool = cmd.cmd.trim().split(/\s+/)[0];
    assert.ok(tools.includes(tool), `CASE-19 command "${cmd.cmd}" uses a real tool`);
  }
  const text = inc.commands.map((c) => c.cmd + '\n' + c.output).join('\n');
  for (const t of ['Insufficient nvidia.com/gpu', 'InsufficientInstanceCapacity', 'g6.12xlarge', 'No changes']) assert.ok(text.includes(t), `CASE-19 evidence shows ${t}`);
  assert.ok(inc.commands.some((c) => /^terraform plan/.test(c.cmd)), 'CASE-19 rules out drift with terraform plan');
  assert.equal(inc.phase3Cause.options.filter((o) => o.correct).length, 1, 'one correct cause');
  const lab = PagerLabs.getLab(F19_CASE.id);
  assert.equal(lab.file, F19_TF, 'the lab patches main.tf');
  assert.equal(PagerLabs.evaluateDiagnosis(inc, lab, F19_CASE.diagnosis).ok, true, 'accepts a correct diagnosis');
  assert.equal(PagerLabs.evaluateDiagnosis(inc, lab, 'the model got worse').ok, false, 'rejects a vague diagnosis');
  assert.equal(PagerLabs.evaluateDiagnosis(inc, lab, 'we hit the account GPU quota').ok, false, 'rejects a quota diagnosis: quota is fine here');
  const SC = TerraformSim.SCHEMA;
  const targetOnly = {};
  const initial = {};
  for (const ctl of lab.controls) {
    targetOnly[ctl.key] = ctl.isTarget ? ctl.target : ctl.initial;
    initial[ctl.key] = ctl.initial;
    if (SC[ctl.key] && ctl.kind === 'select') {
      for (const o of ctl.options) assert.ok(SC[ctl.key].valid(o.value), `${ctl.key} option ${o.value} is a valid main.tf value`);
    }
  }
  assert.equal(PagerLabs.evaluatePatch(lab, initial).fixed, false, 'untouched (retrying) does not fix it');
  const patch = PagerLabs.evaluatePatch(lab, targetOnly);
  assert.equal(patch.fixed, true, 'a second instance type fixes it');
  assert.equal(patch.cleanSingleFix, true, 'target-only patch is clean');
  for (const decoy of lab.controls.filter((c) => !c.isTarget)) {
    const vals = { ...targetOnly };
    delete vals[lab.controls.find((c) => c.isTarget).key];
    vals[lab.controls.find((c) => c.isTarget).key] = lab.controls.find((c) => c.isTarget).initial;
    vals[decoy.key] = decoy.target === decoy.initial ? !decoy.initial : decoy.target;
    assert.equal(PagerLabs.evaluatePatch(lab, vals).fixed, false, `decoy ${decoy.key} alone does not fix it`);
  }
  assert.ok(lab.controls.some((c) => c.key === 'gpu_pool_instance_type'), 'lab exposes gpu_pool_instance_type');
  assert.ok(lab.controls.some((c) => /quota/i.test(c.key + c.label)), 'lab offers a quota decoy');
});

// F20: modern serving techniques (step 1: MoE and speculative decoding)
const f20Take = (id) => MODULES.find((m) => m.id === id).keyTakeaways.join('\n');
const f20Q = (id) => ALL_QUESTIONS.find((q) => q.id === id);
const f20Right = (q) => q.options[q.answer];

check('F20: Module 3 teaches MoE total versus active parameters and that all experts stay in VRAM', () => {
  const t = f20Take('m3');
  assert.match(t, /MoE/);
  assert.match(t, /total parameters/i, 'memory follows TOTAL parameters');
  assert.match(t, /active parameters/i, 'compute and decode reads follow ACTIVE parameters');
});

check('F20: Module 5 teaches speculative decoding with EAGLE-3/MTP, acceptance rate and the cost case', () => {
  const t = f20Take('m5');
  assert.match(t, /speculative decoding/i);
  assert.match(t, /EAGLE-3/);
  assert.match(t, /MTP/);
  assert.match(t, /acceptance/i, 'acceptance rate decides the speedup');
  assert.match(t, /large batch|high concurrency|compute-bound/i, 'says when it stops helping');
});

check('F20: Module 5 teaches MoE serving with expert parallelism and all-to-all cost', () => {
  const t = f20Take('m5');
  assert.match(t, /expert parallel/i);
  assert.match(t, /--enable-expert-parallel/);
  assert.match(t, /all-to-all|interconnect/i);
});

check('F20: the Era 2 serving runbook carries speculative decoding and expert parallelism', () => {
  const rb = WORLD_DATA.WORLD_RUNBOOKS['runbooks/serving-vllm.md'] || '';
  assert.match(rb, /speculative decoding/i);
  assert.match(rb, /expert parallel/i);
});

check('F20: new MoE and speculative-decoding questions exist with the right answers', () => {
  const moe = f20Q('m3-q14');
  assert.ok(moe, 'm3-q14 exists');
  assert.match(f20Right(moe), /all experts|total parameters/i);
  const spec = f20Q('m5-q15');
  assert.ok(spec, 'm5-q15 exists');
  assert.match(f20Right(spec), /acceptance rate/i);
  const specLimit = f20Q('m5-q16');
  assert.ok(specLimit, 'm5-q16 exists');
  assert.match(f20Right(specLimit), /large batch|compute-bound|high concurrency/i);
  const ep = f20Q('m5-q17');
  assert.ok(ep, 'm5-q17 exists');
  assert.match(f20Right(ep), /expert parallel/i);
});

// F20 step 2: KV offload and sharing, P/D disaggregation
check('F20: Module 5 teaches KV offload with LMCache, when it helps and when it does not', () => {
  const t = f20Take('m5');
  assert.match(t, /--kv-offloading-backend/);
  assert.match(t, /--kv-offloading-size/);
  assert.match(t, /repeated|shared prefix|long prefix/i, 'helps with repeated long prefixes');
  assert.match(t, /recompute|PCIe|hit rate/i, 'says when offload does not pay off');
});

check('F20: Module 5 teaches P/D disaggregation honestly: tail ITL yes, throughput no, KV transfer cost', () => {
  const t = f20Take('m5');
  assert.match(t, /disaggregat/i);
  assert.match(t, /does not improve (total )?throughput/i);
  assert.match(t, /tail ITL/i);
  assert.match(t, /NIXL|KV transfer/i);
});

check('F20: Module 5 names NVIDIA Dynamo KV-aware routing and separates choosing a worker from moving KV', () => {
  const t = f20Take('m5');
  assert.match(t, /Dynamo/);
  assert.match(t, /--router-mode kv/);
  assert.match(t, /router (chooses|selects)/i);
});

check('F20: the Era 2 serving runbook carries KV offload and P/D disaggregation trade-offs', () => {
  const rb = WORLD_DATA.WORLD_RUNBOOKS['runbooks/serving-vllm.md'] || '';
  assert.match(rb, /--kv-offloading-backend/);
  assert.match(rb, /does not improve (total )?throughput/i);
});

check('F20: new KV offload, P/D and KV-aware routing questions exist with the right answers', () => {
  const off = f20Q('m5-q18');
  assert.ok(off, 'm5-q18 exists');
  assert.match(f20Right(off), /repeated|shared prefix/i);
  const pd = f20Q('m5-q19');
  assert.ok(pd, 'm5-q19 exists');
  assert.match(f20Right(pd), /tail ITL|inter-token/i);
  assert.match(f20Right(pd), /not (improve|raise) (total )?throughput|does not improve/i);
  const route = f20Q('m5-q20');
  assert.ok(route, 'm5-q20 exists');
  assert.match(f20Right(route), /router|routing/i);
});

// F20 step 3: long-context (128k) KV sizing
check('F20: the 128k KV drill is 40 GiB for one 70B BF16 request and the steps show the FP8 halving', () => {
  const d = MATH_DRILLS.find((x) => x.id === 'math-33');
  assert.ok(d, 'math-33 exists');
  assert.equal(d.moduleId, 'm3');
  assert.equal(d.expected, 40);
  assert.match(d.prompt, /131,072|128k/i);
  assert.match(d.steps, /20 GiB/, 'steps show FP8 KV halves it');
});

check('F20: a 128k preset shows only 3 long-context users fit beside 70B FP8 weights on 2x H100', () => {
  const p = SIMULATOR_PRESETS.capacity.find((x) => /128k/i.test(x.name));
  assert.ok(p, '128k preset exists');
  assert.equal(p.ctxLen, 131072);
  const r = calcCapacity(p);
  assert.equal(r.kvKiBPerTok, 160, 'FP8 KV is 160 KiB/token');
  assert.equal(r.maxUsers, 3);
});

check('F20: Module 3 teaches the 128k KV arithmetic and Module 3 has a long-context question', () => {
  assert.match(f20Take('m3'), /128k/);
  assert.match(f20Take('m3'), /40 GiB/);
  const q = f20Q('m3-q15');
  assert.ok(q, 'm3-q15 exists');
  assert.match(f20Right(q), /40 GiB/);
});

// F20 step 4: Blackwell, FP4/NVFP4, AMD MI300 and ROCm
check('F20: Module 3 teaches NVFP4 weight math (4 bits plus block scales) and that it needs Blackwell', () => {
  const t = f20Take('m3');
  assert.match(t, /NVFP4/);
  assert.match(t, /0\.5625 bytes/, '4-bit values plus one FP8 scale per 16 values');
  assert.match(t, /37 GiB/, '70B in NVFP4 is about 37 GiB');
  assert.match(t, /Blackwell/);
});

check('F20: Module 4 teaches AMD MI300-series and ROCm basics for a platform engineer', () => {
  const t = f20Take('m4');
  assert.match(t, /MI300/);
  assert.match(t, /ROCm/);
  assert.match(t, /amd\.com\/gpu/);
  assert.match(t, /\/dev\/kfd/);
  assert.match(t, /vllm-openai-rocm/);
});

check('F20: the GPU Operator runbook carries the AMD and Blackwell facts', () => {
  const rb = WORLD_DATA.WORLD_RUNBOOKS['runbooks/gpu-operator.md'] || '';
  assert.match(rb, /AMD/);
  assert.match(rb, /amd\.com\/gpu/);
  assert.match(rb, /Blackwell/);
});

check('F20: new FP4 and AMD questions exist with the right answers', () => {
  const fp4 = f20Q('m3-q16');
  assert.ok(fp4, 'm3-q16 exists');
  assert.match(f20Right(fp4), /Blackwell/);
  assert.match(f20Right(fp4), /0\.5625|block scale|scale per 16/i);
  const amd = f20Q('m4-q18');
  assert.ok(amd, 'm4-q18 exists');
  assert.match(f20Right(amd), /amd\.com\/gpu/);
  const amd2 = f20Q('m4-q19');
  assert.ok(amd2, 'm4-q19 exists');
  assert.match(f20Right(amd2), /ROCm/);
});

// F20 step 5: speculative-decode and MoE math drills
check('F20: the speculative-decode drill computes tokens per step then net speedup after drafter cost', () => {
  const d = MATH_DRILLS.find((x) => x.id === 'math-34');
  assert.ok(d, 'math-34 exists');
  assert.equal(d.moduleId, 'm5');
  assert.ok(Math.abs(d.expected - 2.8) < 0.01);
  assert.match(d.steps, /3\.36/, 'steps show the tokens-per-step intermediate');
  assert.match(d.prompt, /80%|0\.8/);
});

check('F20: the MoE memory drill sizes resident weights from TOTAL parameters and contrasts decode on ACTIVE', () => {
  const d = MATH_DRILLS.find((x) => x.id === 'math-35');
  assert.ok(d, 'math-35 exists');
  assert.equal(d.moduleId, 'm3');
  assert.ok(Math.abs(d.expected - 130.4) < 0.1);
  assert.match(d.prompt, /140B/);
  assert.match(d.steps, /335 tok\/s/, 'steps give the active-parameter decode ceiling');
  assert.match(d.steps, /dense/i);
});

// F20 step 6: Career Codex refresh and stale-claim scan
check('F20: the Career Codex teaches the 2026 serving stack, not just a mention', () => {
  const codex = JSON.stringify(CAREER_CODEX);
  for (const [re, what] of [
    [/speculative decoding[^"]{0,200}acceptance/i, 'speculative decoding judged by acceptance'],
    [/expert parallel/i, 'expert parallelism'],
    [/NVFP4/, 'NVFP4'],
    [/128k/, 'long-context 128k KV sizing'],
    [/kv-offloading|KV offload/i, 'KV offload'],
    [/does not improve throughput/i, 'P/D disaggregation trade-off'],
    [/MI300/, 'AMD MI300'],
    [/ROCm/, 'ROCm']
  ]) {
    assert.match(codex, re, `Career Codex covers ${what}`);
  }
});

check('F20: no data or UI file claims disaggregation raises throughput or that speculation always speeds up', () => {
  const stale = [
    /disaggregat\w*[^.\n]{0,40}(improves|raises|boosts|increases) (total )?throughput/i,
    /speculative decoding[^.\n]{0,40}(always|guaranteed)[^.\n]{0,20}(faster|speed)/i,
    /NVFP4[^.\n]{0,40}(on|for) (Hopper|H100|A100|L4)\b[^.\n]{0,20}(native|runs natively)/i
  ];
  for (const dir of ['data', 'js']) {
    for (const f of fs.readdirSync(path.join(ROOT, dir)).filter((n) => n.endsWith('.js'))) {
      const text = fs.readFileSync(path.join(ROOT, dir, f), 'utf8');
      for (const re of stale) assert.equal(re.test(text), false, `${dir}/${f} has stale claim ${re}`);
    }
  }
});

// F21 step 1: Code Labs data + offline checker engine
const CODE_LABS = require(path.join(ROOT, 'data/code-labs.js'));
const CodeLabEngine = require(path.join(ROOT, 'js/code-lab-engine.js'));
const LAB_GOOD = {
  'lab-shared-client': { created_in: 'lifespan', max_connections: '200', max_keepalive: '50', read_timeout: 'None', closer: 'aclose' },
  'lab-retry-first-byte': { retry_if: 'not first_byte_sent', max_attempts: '3', backoff: 'base * 2 ** attempt', jitter: 'random.uniform(0, delay)' },
  'lab-sse-drain': { media_type: 'text/event-stream', keepalive: '": keep-alive\\n\\n"', interval: '15', drain_timeout: '25' }
};
const labCheck = (id, patch) => CodeLabEngine.checkLab(CodeLabEngine.getLab(id), { ...LAB_GOOD[id], ...patch }, 1);

check('F21 Code Labs data: 3 labs with slots, skeleton markers, reference answers that pass', () => {
  assert.deepEqual(CODE_LABS.map((l) => l.id), Object.keys(LAB_GOOD));
  for (const lab of CODE_LABS) {
    assert.ok(lab.title && lab.goal && lab.hint && lab.xp > 0, `${lab.id} metadata`);
    assert.ok(lab.slots.length >= 4, `${lab.id} slots`);
    for (const sl of lab.slots) assert.ok(lab.skeleton.includes('{{' + sl.id + '}}'), `${lab.id} marker ${sl.id}`);
    const res = CodeLabEngine.checkLab(lab, LAB_GOOD[lab.id], 1);
    assert.equal(res.passed, true, `${lab.id} reference must pass: ${JSON.stringify(res.findings)}`);
    assert.equal(CodeLabEngine.renderCode(lab, LAB_GOOD[lab.id]).includes('{{'), false);
    assert.ok(CodeLabEngine.renderCode(lab, {}).includes('___'));
  }
});

check('F21 shared client lab: equivalent spellings pass; wrong values give named findings', () => {
  assert.equal(labCheck('lab-shared-client', { created_in: ' startup ', read_timeout: '60.0' }).passed, true);
  const perReq = labCheck('lab-shared-client', { created_in: 'request' });
  assert.equal(perReq.passed, false);
  assert.ok(perReq.findings.some((f) => /reuse/i.test(f)));
  assert.equal(labCheck('lab-shared-client', { max_keepalive: '300' }).slots.find((x) => x.id === 'max_keepalive').ok, false);
  assert.ok(labCheck('lab-shared-client', { read_timeout: '5' }).findings.some((f) => /ReadTimeout/.test(f)));
  assert.equal(labCheck('lab-shared-client', { closer: 'close' }).slots.find((x) => x.id === 'closer').ok, false);
});

check('F21 retry lab: only before first byte, backoff grows, jitter spreads', () => {
  for (const eq of ['not  first_byte_sent', 'not first_byte_sent']) assert.equal(labCheck('lab-retry-first-byte', { retry_if: eq }).passed, true);
  assert.equal(labCheck('lab-retry-first-byte', { backoff: 'base*(2**attempt)' }).passed, true);
  assert.ok(labCheck('lab-retry-first-byte', { retry_if: 'True' }).findings.some((f) => /duplicate/i.test(f)));
  assert.ok(labCheck('lab-retry-first-byte', { backoff: 'base' }).findings.some((f) => /backoff/i.test(f)));
  assert.ok(labCheck('lab-retry-first-byte', { jitter: 'delay' }).findings.some((f) => /thundering herd/i.test(f)));
  assert.equal(labCheck('lab-retry-first-byte', { max_attempts: '50' }).passed, false);
});

check('F21 SSE lab: keep-alive is a comment, interval beats idle timeout, drain fits grace period', () => {
  assert.equal(labCheck('lab-sse-drain', { media_type: 'application/json' }).passed, false);
  assert.equal(labCheck('lab-sse-drain', { keepalive: '"data: ping\\n\\n"' }).slots.find((x) => x.id === 'keepalive').ok, false);
  assert.ok(labCheck('lab-sse-drain', { interval: '90' }).findings.some((f) => /idle/i.test(f)));
  assert.ok(labCheck('lab-sse-drain', { drain_timeout: '5' }).findings.some((f) => /truncated/i.test(f)));
  assert.ok(labCheck('lab-sse-drain', { drain_timeout: '120' }).findings.some((f) => /SIGKILL/.test(f)));
});

check('F21 engine is deterministic and survives empty, huge and non-string input', () => {
  for (const lab of CODE_LABS) {
    assert.deepEqual(CodeLabEngine.checkLab(lab, LAB_GOOD[lab.id], 7), CodeLabEngine.checkLab(lab, LAB_GOOD[lab.id], 7));
    const bad = [undefined, null, '', '   ', 5, {}, 'x'.repeat(5000)];
    for (const v of bad) {
      const answers = Object.fromEntries(lab.slots.map((sl) => [sl.id, v]));
      const res = CodeLabEngine.checkLab(lab, answers, 1);
      assert.equal(res.passed, false);
      assert.ok(res.slots.every((x) => !x.ok && typeof x.message === 'string' && x.message.length > 0));
    }
    assert.equal(CodeLabEngine.checkLab(lab, null, 1).passed, false);
  }
  assert.equal(CodeLabEngine.getLab('nope'), null);
});

// F21 step 2: Code Lab progress in State
check('F21 state: codeLabs record XP once on first pass, never touch Rank, and migrate old saves', () => {
  State.resetAll();
  assert.deepEqual(State.get().codeLabs, {});
  const worldBefore = JSON.stringify(State.get().world);
  const xp0 = State.get().xp;
  const miss = State.recordCodeLabResult('lab-shared-client', false);
  assert.equal(miss.xpGain, 0);
  assert.equal(State.get().codeLabs['lab-shared-client'].passed, false);
  const first = State.recordCodeLabResult('lab-shared-client', true);
  assert.equal(first.xpGain, 150);
  assert.equal(State.get().xp, xp0 + 150);
  const replay = State.recordCodeLabResult('lab-shared-client', true);
  assert.equal(replay.xpGain, 0);
  assert.equal(State.get().xp, xp0 + 150);
  assert.deepEqual(State.get().codeLabs['lab-shared-client'], { passed: true, attempts: 3 });
  assert.equal(State.recordCodeLabResult('lab-nope', true), null);
  assert.equal(State.get().codeLabs['lab-nope'], undefined);
  assert.equal(JSON.stringify(State.get().world), worldBefore, 'Code Labs must not change world/Rank/Career Ending state');
  State.importSave(JSON.stringify({ xp: 10 }));
  assert.deepEqual(State.get().codeLabs, {});
  State.importSave(JSON.stringify({ xp: 10, codeLabs: ['bad'] }));
  assert.deepEqual(State.get().codeLabs, {});
  State.importSave(JSON.stringify({ xp: 10, codeLabs: { 'lab-sse-drain': { passed: true, attempts: 2 }, junk: 5 } }));
  assert.deepEqual(State.get().codeLabs, { 'lab-sse-drain': { passed: true, attempts: 2 } });
  State.resetAll();
});

// F21 step 3: Code Labs view
check('F21 view: Code Labs tool lists labs, checks answers, awards XP once, escapes input, hints on request', () => {
  const { A, els } = f06RenderedText();
  A.State.resetAll();
  A.App.openTool('codelab');
  assert.equal(els['tool-drawer-title'].textContent, 'Practice Drill · Code Labs');
  const list = els['view-codelab'].innerHTML;
  assert.ok(list.includes('<h1>Code Labs</h1>'));
  for (const lab of CODE_LABS) assert.ok(list.includes(lab.title), `list shows ${lab.title}`);
  const open = (id) => A.CodeLabView.handleAction('codelab-open-lab', makeEl('o', { 'data-lab': id }));
  const fill = (id, answers) => {
    for (const [slot, v] of Object.entries(answers)) A.CodeLabView.handleInput({ getAttribute: (k) => (k === 'data-codelab-slot' ? slot : null), value: v });
  };
  open('lab-shared-client');
  let html = els['view-codelab'].innerHTML;
  assert.ok(html.includes('data-codelab-slot="max_connections"'), 'slot inputs render');
  assert.ok(html.includes('___'), 'unfilled skeleton shows blanks');
  assert.equal(html.includes(CODE_LABS[0].hint), false, 'hint is opt-in');
  A.CodeLabView.handleAction('codelab-hint', makeEl('h'));
  assert.ok(els['view-codelab'].innerHTML.includes(CODE_LABS[0].hint));
  fill('lab-shared-client', { ...LAB_GOOD['lab-shared-client'], created_in: '<img src=x onerror=alert(1)>' });
  A.CodeLabView.handleAction('codelab-check', makeEl('c'));
  html = els['view-codelab'].innerHTML;
  assert.equal(html.includes('<img src=x'), false, 'player input must be escaped');
  assert.equal(A.State.get().codeLabs['lab-shared-client'].passed, false);
  assert.equal(A.State.get().xp, 0);
  fill('lab-shared-client', LAB_GOOD['lab-shared-client']);
  A.CodeLabView.handleAction('codelab-check', makeEl('c'));
  assert.ok(els['view-codelab'].innerHTML.includes('Lab passed'));
  assert.equal(A.State.get().xp, 150);
  A.CodeLabView.handleAction('codelab-check', makeEl('c'));
  assert.equal(A.State.get().xp, 150, 'replay awards no XP');
  A.CodeLabView.handleAction('codelab-back', makeEl('b'));
  assert.ok(els['view-codelab'].innerHTML.includes('Passed'));
  open('lab-retry-first-byte');
  fill('lab-retry-first-byte', { ...LAB_GOOD['lab-retry-first-byte'], retry_if: 'True' });
  A.CodeLabView.handleAction('codelab-check', makeEl('c'));
  assert.ok(/duplicate tokens/i.test(els['view-codelab'].innerHTML), 'findings are shown');
  A.App.closeTool();
  A.State.resetAll();
});

// F21 step 4: Code Labs entry points and glossary
check('F21 entry points: Phone and Desk link to Code Labs; glossary defines Code Lab', () => {
  const { A, els, text } = f06RenderedText();
  assert.ok(text.includes('data-action="phone-open-tool" data-tool="codelab"'), 'Phone offers Code Labs');
  A.PhoneView.handleAction('phone-toggle');
  A.PhoneView.handleAction('phone-open-tool', makeEl('t', { 'data-tool': 'codelab' }));
  assert.equal(els['tool-drawer-title'].textContent, 'Practice Drill · Code Labs');
  assert.ok(els['view-codelab'].innerHTML.includes('<h1>Code Labs</h1>'));
  A.App.closeTool();
  const worldSrc = fs.readFileSync(path.join(ROOT, 'js/views/world.js'), 'utf8');
  assert.ok(worldSrc.includes('data-action="world-open-tool" data-tool="codelab"'), 'Desk status strip links to Code Labs');
  const glossary = fs.readFileSync(path.join(ROOT, 'GLOSSARY.md'), 'utf8');
  assert.ok(/\*\*Code Lab\*\*:/.test(glossary), 'GLOSSARY defines Code Lab');
  assert.ok(/Practice Drill\*\*:\r?\n[^\n]*Code Labs/.test(glossary), 'Practice Drill lists Code Labs');
});

// F22 step 1: Career Codex core skills match the 2026 market
check('F22 codex: coreSkills cover gateway, MCP/agents, evals, managed APIs, Terraform and coding and keep the original six', () => {
  const skills = CAREER_CODEX.roleOverview.coreSkills;
  const names = skills.map((s) => s.skill);
  for (const orig of ['Linux, Containers & Async HTTP', 'Kubernetes, CNI & GitOps Rebuild', 'Capacity Math, GPUs & Kueue', 'vLLM, llm-d & MLflow Lineage', 'AI Gateway, Evals & Compliance', '6-Step Method & DACH Launch']) {
    assert.ok(names.includes(orig), `original skill kept: ${orig}`);
  }
  const text = JSON.stringify(skills);
  for (const term of ['gateway', 'MCP', 'agent', 'eval', 'Bedrock', 'Terraform', 'coding']) {
    assert.ok(new RegExp(term, 'i').test(text), `coreSkills mention ${term}`);
  }
  assert.ok(skills.length >= 8, 'at least two skills added');
  for (const s of skills) assert.ok(s.skill && s.benchmark, 'every skill has a name and benchmark');
});

// F22 step 2: German salary snapshot with source and date
check('F22 codex: salary snapshot gives the Hamburg 65-95k EUR posting with source, date and single-posting caveat, and renders in the Role tab', () => {
  const m = CAREER_CODEX.roleOverview.market;
  assert.ok(m && Array.isArray(m.salary) && m.salary.length === 1, 'exactly one cited salary posting');
  const row = m.salary[0];
  assert.match(row.role, /Senior AI Platform Engineer/);
  assert.match(row.location, /Hamburg/);
  assert.equal(row.minEur, 65000);
  assert.equal(row.maxEur, 95000);
  assert.ok(row.source && row.source.length > 3, 'source named');
  assert.match(row.date, /^2026-11$/);
  assert.match(m.salaryCaveat, /single posting/i);
  assert.match(m.salaryCaveat, /indicative/i);
  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  ctx.AIPE.State.resetAll();
  ctx.AIPE.App.openTool('codex');
  const html = els['view-codex'].innerHTML;
  assert.ok(html.includes('65') && html.includes('95k EUR'), 'range shown');
  assert.ok(html.includes('Nov 2026') && html.includes('single posting'), 'date and caveat shown');
});

// F22 step 3: hiring tips name real role titles and channels
check('F22 codex: hiring tips name the role titles and channels, invent no companies, and keep the DACH bridge advice', () => {
  const m = CAREER_CODEX.roleOverview.market;
  for (const t of ['AI Platform Engineer', 'LLM Platform Engineer', 'AI Inference Engineer']) {
    assert.ok(m.roleTitles.includes(t), `role title ${t}`);
  }
  for (const c of ['LinkedIn', 'StepStone', 'Xing', 'company career pages']) {
    assert.ok(m.channels.some((x) => x.includes(c)), `channel ${c}`);
  }
  assert.ok(m.hiringTips.length >= 3);
  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  ctx.AIPE.State.resetAll();
  ctx.AIPE.App.openTool('codex');
  const html = els['view-codex'].innerHTML;
  for (const t of ['LLM Platform Engineer', 'AI Inference Engineer', 'StepStone', 'Xing']) assert.ok(html.includes(t), `Role tab shows ${t}`);
  const ch10 = CAREER_CODEX.entries.find((e) => e.id === 'entry-ch10-capstone');
  assert.ok(JSON.stringify(ch10.bullets).includes('2–10 yr'), 'DACH bridge advice kept');
});

// F23 step 1. Phone errorBudget/clock and openStation interception clear
check('F23: Phone errorBudget, shift clock, and openStation interception clear', () => {
  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  A.WorldView.handleAction('world-start', makeEl('start'));
  const st = A.State.get();
  const w = st.world;
  st.errorBudget = 42;
  w.simTimeSec = 150;
  w.eraIdx = 1;

  A.PhoneView.handleAction('phone-toggle');
  const phoneHtml = els['phone-root'].innerHTML;
  assert.ok(phoneHtml.includes('42%'), 'Phone must show State.errorBudget (42%), not stale metrics.errorBudget');
  assert.ok(!phoneHtml.includes('>100%<'), 'Phone battery/meter must not stay stuck at 100%');
  assert.ok(phoneHtml.includes('09:15'), 'Phone shift clock must advance from 09:00 with world.simTimeSec (150s -> 09:15)');

  w.interceptNpc = { npcId: 'maya', reason: 'test', sinceSec: 10 };
  A.WorldView.openStation('npc:maya');
  assert.equal(w.interceptNpc, null, 'openStation("npc:maya") must clear world.interceptNpc');
  assert.equal(w.lastGlobalInterceptAt, 150, 'openStation("npc:maya") must stamp lastGlobalInterceptAt');
  A.State.resetAll();
});

// F23 step 2. Practice Drill (CampaignView) shuffles MCQ and terminal-hint options while preserving accurate grading
check('F23: Practice Drill MCQ options shuffle and grade by original index', () => {
  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  const choiceQs = (A.QUESTIONS_M0_M3 || []).filter((q) => q.type === 'choice' && q.answer === 1);
  assert.ok(choiceQs.length >= 10, 'Need >= 10 choice questions with answer=1 in M0-M3');

  const correctDisplayPositions = new Set();
  A.App.openTool('campaign', { modId: 'm1' });
  for (let run = 0; run < 15; run++) {
    const qObj = choiceQs[run % choiceQs.length];
    A.CampaignView.startSingleQuestion(qObj);
    const html = els['view-campaign'].innerHTML;
    const btnMatches = [...html.matchAll(/data-action="pick-choice" data-idx="(\d+)"[^>]*><span class="opt-key mono">([A-D])<\/span>/g)];
    assert.ok(btnMatches.length >= 2, 'Expected rendered choice buttons');
    const correctBtn = btnMatches.find((m) => Number(m[1]) === qObj.answer);
    assert.ok(correctBtn, 'Correct option button must exist with data-idx=' + qObj.answer);
    correctDisplayPositions.add(correctBtn[2]);

    if (run === 0) {
      let prevented = false;
      const handled = A.CampaignView.handleKey({ key: correctBtn[2], preventDefault: () => { prevented = true; } });
      assert.equal(handled, true, 'handleKey must accept display letter for shuffled option');
      assert.equal(prevented, true, 'handleKey must preventDefault');
    } else {
      A.CampaignView.handleAction('pick-choice', makeEl('pick', { 'data-idx': String(qObj.answer) }));
    }
    assert.ok(els['view-campaign'].innerHTML.includes('is-correct'), 'Picking correct option must mark is-correct');
  }
  A.App.closeTool();
  assert.ok(correctDisplayPositions.size >= 2, 'Shuffled options must place correct answer across multiple display letters, got: ' + [...correctDisplayPositions].join(','));
  A.State.resetAll();
});

// F23 step 3. Era 1-5 pacing grace period, staggered alerts, gentler drain, and Era 2-5 plainEnglish guidance
check('F23: Era 1-5 pacing, staggered alerts, recurring faults, and Era 2-5 plainEnglish', () => {
  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  A.WorldView.handleAction('world-start', makeEl('start'));
  const st = A.State.get();
  const w = st.world;
  w.beginnerSafeMode = false;
  st.errorBudget = 100;

  // 1. 30s grace period: 0 Buzz and 0 Interceptions
  for (let s = 0; s < 300; s++) A.WorldSim.tick(w, 0.1, { stateApi: A.State });
  assert.equal(w.notifications.length, 0, '30s grace period must emit 0 Buzz alerts');
  assert.equal(w.interceptNpc, null, '30s grace period must trigger 0 NPC interceptions');

  // 2. At 50s: staggered Buzz emits 1 alert (not an alert storm)
  for (let s = 0; s < 200; s++) A.WorldSim.tick(w, 0.1, { stateApi: A.State });
  assert.equal(w.notifications.length, 1, 'Staggered Buzz at 50s must emit 1 alert, not an alert storm');

  // 3. At 100s: Tier 2 interception triggers, and dismissing prevents immediate re-intercept
  for (let s = 0; s < 500; s++) A.WorldSim.tick(w, 0.1, { stateApi: A.State });
  assert.ok(w.interceptNpc !== null || Object.keys(w.penalties).length >= 1, 'Tier 2 interception must trigger by 100s');
  A.WorldSim.dismissProactiveDialog(w);
  for (let s = 0; s < 10; s++) A.WorldSim.tick(w, 0.1, { stateApi: A.State });
  assert.equal(w.interceptNpc, null, 'Dismissing interception must prevent immediate back-to-back re-intercept');

  // 4. At 300s (5 minutes): still no Red Alert Lockdown from 100% budget
  for (let s = 0; s < 1990; s++) A.WorldSim.tick(w, 0.1, { stateApi: A.State });
  assert.equal(w.lockdown, false, 'Era 1 must not hit Red Alert Lockdown within 5 minutes at 1x speed');
  assert.ok(st.errorBudget > 0, 'Error budget must remain > 0 after 5 minutes');

  // 5. Era 3 recurring fault pacing: 0 at 45s, >=1 by 125s
  const w3 = A.WorldSim.createDefaultWorld();
  const c2 = A.WorldSim.buildCanonicalStack(2);
  w3.started = true;
  w3.files = c2.files;
  w3.workingFiles = c2.workingFiles;
  w3.topology = c2.topology;
  w3.deployState = c2.deployState;
  w3.eraIdx = 3;
  w3.beginnerSafeMode = false;
  const fakeSt = { errorBudget: 100, burnAlert: 'NOMINAL' };
  const fakeApi = { get: () => fakeSt, adjustTrust: () => {}, addXp: () => {} };
  for (let s = 0; s < 450; s++) A.WorldSim.tick(w3, 0.1, { stateApi: fakeApi });
  assert.equal(w3.activeFaults.length, 0, 'Era 3 must not spawn recurring fault at 45s');
  for (let s = 0; s < 800; s++) A.WorldSim.tick(w3, 0.1, { stateApi: fakeApi });
  assert.ok(w3.activeFaults.length >= 1, 'Era 3 must spawn recurring fault by 125s');

  // 6. Era 2-7 plainEnglish guidance present on all 45 rules
  const era2to7Rules = A.WorldSim.ISSUE_RULES.filter((r) => r.eraIdx >= 2);
  assert.ok(era2to7Rules.length >= 45, 'Expected >= 45 Era 2-7 rules, found ' + era2to7Rules.length);
  for (const r of era2to7Rules) {
    const pe = r.plainEnglish || (r.guidedFix && r.guidedFix.plainEnglish) || '';
    assert.ok(pe.length >= 20, 'Rule ' + r.id + ' must have non-empty plainEnglish guidance');
  }

  // 7. Floor HUD pill no longer duplicates NEXT RISK
  const briefHtml = els['view-world'].innerHTML;
  assert.ok(!briefHtml.includes('NEXT RISK:'), 'Floor HUD pill must not duplicate NEXT RISK bar');

  A.State.resetAll();
});

// ---- F24: Expand from 6 Eras (Era 0-5) to 8 focused Eras (Era 0-7) ----
check('F24: ADR-0012 supersedes ADR-0004 and GLOSSARY defines 8 Eras (Era 0-7)', () => {
  const adr12Path = path.join(ROOT, 'docs', 'adr', '0012-eight-focused-cumulative-eras.md');
  assert.ok(fs.existsSync(adr12Path), 'ADR-0012 must exist');
  const adr12 = fs.readFileSync(adr12Path, 'utf8').replace(/\r\n/g, '\n');
  assert.ok(/Status:\s*accepted/i.test(adr12), 'ADR-0012 must be accepted');
  assert.ok(/ADR-0004/i.test(adr12) && /supersede/i.test(adr12), 'ADR-0012 must state that it supersedes ADR-0004');
  for (let i = 0; i <= 7; i++) {
    assert.ok(adr12.includes('Era ' + i), 'ADR-0012 must name Era ' + i);
  }

  const adr04 = fs.readFileSync(path.join(ROOT, 'docs', 'adr', '0004-five-cumulative-eras-and-physical-stations.md'), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(/Status:\s*superseded by ADR-0012/i.test(adr04), 'ADR-0004 must be marked superseded by ADR-0012');

  const glossary = fs.readFileSync(path.join(ROOT, 'GLOSSARY.md'), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(/\*\*Era\*\*:\n[^\n]*eight cumulative chronological phases[^\n]*Era 0`? through `?Era 7/i.test(glossary), 'GLOSSARY Era entry must define eight phases Era 0 through Era 7');
  assert.ok(/\*\*Career Ending\*\*:\n[^\n]*once Era 7 resolves/i.test(glossary), 'GLOSSARY Career Ending entry must resolve at Era 7');
});

check('F24: WORLD_ERAS defines 8 focused Eras (Era 0-7) with valid cumulative Canonical Stacks and split rule counts', () => {
  assert.equal(WORLD_DATA.WORLD_ERAS.length, 8, 'WORLD_ERAS must have 8 Eras (Era 0-7)');
  const expected = [
    { id: 'era-0', num: 0, name: 'Ground Zero', leadNpc: 'maya' },
    { id: 'era-1', num: 1, name: 'Day 1 Loft', leadNpc: 'maya' },
    { id: 'era-2', num: 2, name: 'Cluster & GitOps', leadNpc: 'maya' },
    { id: 'era-3', num: 3, name: 'The GPU Aisle', leadNpc: 'devon' },
    { id: 'era-4', num: 4, name: 'Distributed Training', leadNpc: 'devon' },
    { id: 'era-5', num: 5, name: '30-Team AI Gateway', leadNpc: 'elena' },
    { id: 'era-6', num: 6, name: 'Enterprise Reckoning', leadNpc: 'priya' },
    { id: 'era-7', num: 7, name: '03:14 War Room & Staff Board', leadNpc: 'maya' }
  ];
  expected.forEach((exp, idx) => {
    const e = WORLD_DATA.WORLD_ERAS[idx];
    assert.equal(e.id, exp.id);
    assert.equal(e.num, exp.num);
    assert.equal(e.name, exp.name);
    assert.equal(e.leadNpc, exp.leadNpc);
  });

  // File unlocks
  assert.ok(WORLD_DATA.WORLD_ERAS[1].unlockedFiles.includes('platform/k8s/deployment.yaml'), 'Era 1 keeps deployment.yaml unlocked for image digest bumps');
  assert.equal(WORLD_DATA.WORLD_ERAS[1].unlockedFiles.includes('platform/terraform/main.tf'), false, 'Era 1 must not unlock main.tf yet');
  assert.ok(WORLD_DATA.WORLD_ERAS[2].unlockedFiles.includes('platform/terraform/main.tf'), 'Era 2 unlocks main.tf');
  assert.ok(WORLD_DATA.WORLD_ERAS[4].unlockedFiles.includes('platform/train/kueue-mlflow.yaml'), 'Era 4 unlocks kueue-mlflow.yaml');
  assert.ok(WORLD_DATA.WORLD_ERAS[5].unlockedFiles.includes('platform/llmops/gateway.yaml'), 'Era 5 unlocks gateway.yaml');
  assert.ok(WORLD_DATA.WORLD_ERAS[5].unlockedFiles.includes('platform/rag/retrieval.yaml'), 'Era 5 unlocks retrieval.yaml');
  assert.ok(WORLD_DATA.WORLD_ERAS[6].unlockedFiles.includes('platform/ops/governance.yaml'), 'Era 6 unlocks governance.yaml');
  assert.ok(WORLD_DATA.WORLD_ERAS[7].unlockedFiles.includes('platform/gateway/timeouts.yaml'), 'Era 7 unlocks timeouts.yaml');
  assert.ok(WORLD_DATA.WORLD_ERAS[7].unlockedStations.includes('warroom'), 'Era 7 unlocks warroom station');

  // Split rule counts across Eras 0..7
  const counts = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => WorldSim.ISSUE_RULES.filter((r) => r.eraIdx === i).length);
  assert.deepEqual(counts, [0, 9, 7, 9, 4, 16, 5, 4], 'Rule counts per Era must match 8-Era split');
  assert.equal(WorldSim.ISSUE_RULES.length, 54, 'Total 54 rule IDs preserved');

  // Every Era 2-7 rule carries plainEnglish guidance
  const era2to7 = WorldSim.ISSUE_RULES.filter((r) => r.eraIdx >= 2);
  assert.equal(era2to7.length, 45, 'Eras 2-7 must have 45 rules');
  for (const r of era2to7) {
    const pe = r.plainEnglish || (r.guidedFix && r.guidedFix.plainEnglish) || '';
    assert.ok(pe.length >= 20, `Rule ${r.id} in Era ${r.eraIdx} must have plainEnglish guidance`);
  }

  // Cumulative Canonical Stacks clear each Era's critical blockers
  for (let e = 0; e <= 7; e++) {
    const stack = WorldSim.buildCanonicalStack(e);
    const w = WorldSim.createDefaultWorld();
    w.started = true;
    w.eraIdx = e;
    w.files = stack.files;
    w.workingFiles = stack.workingFiles;
    w.topology = stack.topology;
    w.deployState = stack.deployState;
    const ev = WorldSim.evaluateWorld(w);
    assert.equal(ev.eraReadyDebt, true, `Canonical Stack for Era ${e} must clear critical blockers (crit=${ev.criticalCount})`);
  }

  // WHITEBOARD_NOTES, RECURRING_FAULTS, and WorldTopology alignment
  assert.equal(WORLD_DATA.WHITEBOARD_NOTES.length, 7, 'WHITEBOARD_NOTES must have 7 production Era entries');
  const faultMap = Object.fromEntries(WORLD_DATA.RECURRING_FAULTS.map((f) => [f.id, f.minEra]));
  assert.deepEqual(faultMap, {
    'fault-oom137': 2,
    'fault-xid79': 3,
    'fault-prefix-drop': 4,
    'fault-spot-preempt': 4,
    'fault-mcp-loop': 5,
    'fault-pickle-deploy': 6
  });

  const visIds = (era) => WorldTopology.getVisibleNodes(era).map((n) => n.id);
  assert.equal(visIds(2).includes('vllm'), false, 'vLLM node stays hidden in Era 2');
  assert.ok(visIds(3).includes('kvrouter') && visIds(3).includes('vllm'), 'GPU Aisle nodes appear in Era 3');
  assert.ok(visIds(4).includes('kueue'), 'Kueue node appears in Era 4');
  assert.ok(visIds(5).includes('guardrail'), 'Gateway+Rail node appears in Era 5');
  assert.ok(visIds(6).includes('governance'), 'Governance node appears in Era 6');
});

check('F24: Rank ladder scales to 7 production Eras (2/4/6) and 8-Era clean playthrough reaches Staff Architect', () => {
  assert.equal(WorldSim.rankCapFor(0), 0);
  assert.equal(WorldSim.rankCapFor(1), 0);
  assert.equal(WorldSim.rankCapFor(2), 1);
  assert.equal(WorldSim.rankCapFor(3), 1);
  assert.equal(WorldSim.rankCapFor(4), 2);
  assert.equal(WorldSim.rankCapFor(5), 2);
  assert.equal(WorldSim.rankCapFor(6), 3);
  assert.equal(WorldSim.rankCapFor(7), 3);

  // Jumped Career capped at Senior (2)
  const jw = WorldSim.createDefaultWorld();
  jw.eraIdx = 0;
  WorldSim.jumpToEra(jw, 7);
  assert.equal(jw.rank, 2, 'Jumping 0->7 must cap Rank at Senior (2)');

  // Clean playthrough across Eras 1..7 reaches Staff (3) and staff-architect ending
  const w = WorldSim.createDefaultWorld();
  w.started = true;
  w.eraIdx = 1;
  const highTrustApi = { getTeamTrust: () => 82, addXp: () => {}, syncEraCodexUnlocks: () => {} };
  const cleanByEra = {
    1: {
      'Makefile': { REBUILD_CMD: 'make-down-up', CLOUD_VM: 'full-vm', BILLING_ALERT_EUR: '50', REPO_FOLDERS: '5-folders-notes' },
      'apps/proxy/Dockerfile': { BASE_IMAGE: 'python:3.12-slim@sha256:4c7f1a2e9b3d58f06e1a7c9d2b4f8e30a5c6d7e8f9012a3b4c5d6e7f8091a2b3', RUN_USER: '10001', ENTRYPOINT_FORM: 'exec', NOFILE_SOFT_LIMIT: '65536', SSE_KEEPALIVE_SEC: '15' }
    },
    2: {
      'platform/k8s/deployment.yaml': { cpu_limit_cores: '4', proxy_workers: '4', startupProbe_sec: '300', preStop_sleep_sec: '15', pdb_min_available: '1', autoscaler: 'keda-inflight', ingress: 'gateway-api', network_policy: 'cilium-default-deny', gitops_sync: 'argocd' }
    },
    3: {
      'platform/gpu/fleet.yaml': { l4_quantization: 'int4', kv_cache_dtype: 'fp8', gpu_isolation: 'mig', l4_isolation: 'whole', driver_pin: 'gfd-cuda-pinned', dcgm_alert_metric: 'sm-active', xid79_action: 'auto-taint', prompt_layout: 'static-first', max_num_batched_tokens: '2048', routing_pool: 'llmd-kv-aware', weight_loader: 'modelcar-daemonset' }
    },
    4: {
      'platform/train/kueue-mlflow.yaml': { queue_scheduler: 'kueue-gang', finetune_method: 'fsdp-qlora', checkpoint_interval_min: '54', checkpoint_write: 'atomic-last3', chat_template_pin: 'mlflow-sha-pin' }
    },
    5: {
      'platform/llmops/gateway.yaml': { gateway_usage_db: 'async-buffer', ci_eval_cases: '690', ci_eval_mode: 'paired', output_guardrail: 'chunk-400ms', mcp_max_steps: '8', team_budget_cap_eur: '300', cache_key_scope: 'tenant-model-prompt', provider_fallback: 'ordered-before-first-byte', rate_limit_unit: 'tokens-per-key', key_revoke_max_hours: '4', key_rotation_days: '60', mcp_tool_policy: 'allow-list', mcp_token_scope: 'per-user-audience', risky_tool_approval: 'human', tool_output_guard: 'classifier', agent_tool_timeout_s: '30', trace_context: 'w3c-traceparent', eval_dataset_ref: 'pinned-hash', judge_min_kappa: '0.7' },
      'platform/rag/retrieval.yaml': { retrieval_mode: 'hybrid-bm25-vector', reranker: 'cross-encoder', index_sync: 'cdc', embedding_model_pin: 'pinned-version', acl_filter: 'pre-filter-tenant', recall_at_k_min: '0.9' }
    },
    6: {
      'platform/ops/governance.yaml': { min_replicas_night: '2', cost_attribution: 'opencost', page_burn_rule: '14.4x-1h-5m-or-6x-6h-30m', ticket_burn_rule: '3x-24h-2h-or-1x-3d-6h', weight_format: 'safetensors', admission_policy: 'kyverno-cosign', audit_retention_months: '6', art25_provider_check: 'true', quality_kpi: 'cost-per-successful-task' }
    },
    7: {
      'platform/gateway/timeouts.yaml': { gateway_idle_timeout_sec: '4', regression_test_10s: 'true', staff_70b_h100_count: '16', fresh_account_rebuilt: 'true' }
    }
  };
  for (let e = 1; e <= 7; e++) {
    assert.equal(w.eraIdx, e);
    for (const [file, kvs] of Object.entries(cleanByEra[e])) {
      for (const [k, v] of Object.entries(kvs)) WorldSim.patchFileKey(w, file, k, v);
    }
    if (e === 3) WorldSim.updateTopology(w, 'cordon-gpu2');
    if (e === 7) w.evidence.push({ id: 'ev-tcpdump-rst', title: 'tcpdump RST', eraIdx: 7 });
    const res = WorldSim.shipEra(w, 'clean', { stateApi: highTrustApi });
    assert.equal(res.ok, true, `Clean shipEra(${e}) must succeed: ${res.reason}`);
  }
  assert.equal(w.rank, 3, 'Clean 7-Era playthrough must promote to Staff (rank 3)');
  assert.equal(w.endingId, 'staff-architect', 'Clean 7-Era playthrough must award staff-architect ending');
});

check('F24: v3->v4 and chained v1->v4 save migration remaps Era indices, split outcomes, Timeline branches, missions, and Checkpoints', () => {
  assert.equal(WorldSim.WORLD_SCHEMA_VERSION, 4, 'WORLD_SCHEMA_VERSION must be 4');

  // 1. Every old Era 0..5 maps to {0->0, 1->1, 2->3, 3->4, 4->6, 5->7}
  const mapExpected = { 0: 0, 1: 1, 2: 3, 3: 4, 4: 6, 5: 7 };
  for (const [oldIdx, newIdx] of Object.entries(mapExpected)) {
    const raw = { schemaVersion: 3, started: true, eraIdx: Number(oldIdx) };
    const h = WorldSim.hydrateWorld(raw);
    assert.equal(h.schemaVersion, 4);
    assert.equal(h.eraIdx, newIdx, `v3 eraIdx ${oldIdx} must migrate to ${newIdx}`);
  }

  // 2. Split outcomes, jumpedEras, era0ReturnIdx, timelineNodes, branches, missions, proactiveEraCleanNotified
  const v3Complex = {
    schemaVersion: 3,
    started: true,
    eraIdx: 0,
    era0ReturnIdx: 4,
    jumpedEras: [0, 1, 3],
    carryOver: {
      techDebt: 10,
      auditRisk: 0,
      shortcuts: ['e1-digest'],
      eraOutcomes: { 'era-0': 'skipped', 'era-1': 'clean', 'era-2': 'debt', 'era-3': 'clean', 'era-4': 'clean' }
    },
    proactiveEraCleanNotified: { 1: true, 3: true, 4: true },
    missions: [
      { id: 'm-s0', scope: 'stage0', eraIdx: 0 },
      { id: 'm-live-2', scope: 'live', eraIdx: 2 },
      { id: 'm-live-4', scope: 'live', eraIdx: 4 }
    ],
    timelineNodes: [
      { eraIdx: 1, eraId: 'era-1', outcome: 'clean', snapshot: { files: {}, carryOver: { eraOutcomes: { 'era-1': 'clean' } } } },
      { eraIdx: 3, eraId: 'era-3', outcome: 'clean', snapshot: { files: {}, carryOver: { eraOutcomes: { 'era-1': 'clean', 'era-3': 'clean' } } } }
    ],
    timeline: {
      activeId: 'main',
      branches: [
        { id: 'main', label: 'Main', parentId: null, forkEraIdx: null, nodes: [], head: null },
        {
          id: 'b2',
          label: 'B2 · from Era 2',
          parentId: 'main',
          forkEraIdx: 2,
          nodes: [{ eraIdx: 1, eraId: 'era-1', outcome: 'clean', snapshot: { files: {} } }],
          head: {
            world: { schemaVersion: 3, eraIdx: 4, jumpedEras: [2], carryOver: { eraOutcomes: { 'era-2': 'clean', 'era-3': 'debt' } } },
            profile: { npcTrust: { maya: 80 }, npcMood: { maya: 'pleased' } }
          }
        }
      ]
    }
  };
  const m3 = WorldSim.hydrateWorld(v3Complex);
  assert.equal(m3.era0ReturnIdx, 6, 'era0ReturnIdx 4 -> 6');
  assert.deepEqual(m3.jumpedEras, [0, 1, 2, 4, 5], 'jumpedEras 1 -> [1,2] and 3 -> [4,5]');
  assert.deepEqual(m3.carryOver.eraOutcomes, {
    'era-0': 'skipped',
    'era-1': 'clean', 'era-2': 'clean',
    'era-3': 'debt',
    'era-4': 'clean', 'era-5': 'clean',
    'era-6': 'clean'
  });
  assert.deepEqual(m3.proactiveEraCleanNotified, { 1: true, 4: true, 6: true });
  assert.equal(m3.missions[0].eraIdx, 0, 'stage0 mission stays 0');
  assert.equal(m3.missions[1].eraIdx, 3, 'live mission 2 -> 3');
  assert.equal(m3.missions[2].eraIdx, 6, 'live mission 4 -> 6');
  assert.equal(m3.timelineNodes[0].eraIdx, 1);
  assert.equal(m3.timelineNodes[1].eraIdx, 4);
  assert.equal(m3.timelineNodes[1].eraId, 'era-4');
  assert.deepEqual(m3.timelineNodes[1].snapshot.carryOver.eraOutcomes, { 'era-1': 'clean', 'era-2': 'clean', 'era-4': 'clean', 'era-5': 'clean' });
  const b2 = m3.timeline.branches.find((b) => b.id === 'b2');
  assert.equal(b2.forkEraIdx, 3, 'branch forkEraIdx 2 -> 3');
  assert.equal(b2.head.world.schemaVersion, 4, 'parked branch head stamped v4');
  assert.equal(b2.head.world.eraIdx, 6, 'parked branch head eraIdx 4 -> 6');
  assert.deepEqual(b2.head.world.jumpedEras, [3]);
  assert.deepEqual(b2.head.world.carryOver.eraOutcomes, { 'era-3': 'clean', 'era-4': 'debt', 'era-5': 'debt' });

  // 3. Idempotent on already-v4 saves & clamps out-of-range eraIdx
  const again = WorldSim.hydrateWorld(JSON.parse(JSON.stringify(m3)));
  assert.equal(again.era0ReturnIdx, 6);
  assert.deepEqual(again.jumpedEras, [0, 1, 2, 4, 5]);
  assert.equal(WorldSim.hydrateWorld({ schemaVersion: 4, eraIdx: 99 }).eraIdx, 7, 'v4 eraIdx clamps to 7');

  // 4. Chained v1 -> v4 migration (no schemaVersion, old 0-based eraIdx=2 means old Era 3 -> new Era 4)
  const v1 = { started: true, eraIdx: 2, missions: [{ id: 'm1', scope: 'live', eraIdx: 2 }], timelineNodes: [{ eraIdx: 1 }] };
  const m1 = WorldSim.hydrateWorld(v1);
  assert.equal(m1.schemaVersion, 4);
  assert.equal(m1.eraIdx, 4, 'v1 eraIdx 2 (old Era 3) -> v2/3 eraIdx 3 -> v4 eraIdx 4');
  assert.equal(m1.missions[0].eraIdx, 4);
  assert.equal(m1.timelineNodes[0].eraIdx, 3, 'v1 node eraIdx 1 (old Era 2) -> v2/3 2 -> v4 3');

  // 5. Checkpoints migration & 8-Era Codex unlocks
  State.resetAll();
  State.importSave(JSON.stringify({
    version: 2,
    xp: 500,
    world: { schemaVersion: 3, started: true, eraIdx: 5, carryOver: { techDebt: 0, auditRisk: 0, shortcuts: [], eraOutcomes: { 'era-1': 'clean', 'era-5': 'clean' } } },
    checkpoints: [
      { id: 'cp-old', label: 'Old E4', mode: 'manual', eraIdx: 4, eraTitle: 'Era 4 · Enterprise Reckoning', snapshot: { xp: 400, world: { schemaVersion: 3, started: true, eraIdx: 4 } } }
    ]
  }));
  const stAfter = State.get();
  assert.equal(stAfter.world.eraIdx, 7);
  assert.equal(stAfter.checkpoints[0].eraIdx, 6, 'Checkpoint eraIdx 4 must migrate to 6');
  assert.equal(stAfter.checkpoints[0].snapshot.world.eraIdx, 6, 'Checkpoint snapshot world eraIdx must migrate to 6');
  assert.ok(stAfter.profile.unlockedCodex.includes('entry-ch1-linux'), 'era-1 unlocks entry-ch1-linux');
  assert.ok(stAfter.profile.unlockedCodex.includes('entry-ch2-k8s'), 'migrated era-2 unlocks entry-ch2-k8s');
  assert.ok(stAfter.profile.unlockedCodex.includes('entry-ch10-capstone'), 'migrated era-7 unlocks entry-ch10-capstone');
  assert.ok(stAfter.profile.unlockedBadges.includes('zero-downtime'), 'clean era-7 unlocks zero-downtime badge');
  State.resetAll();
});

check('F24: HUD, Phone shift clock, Shell gates/hints, Canvas/Nav War Room, NPC prompts, BeginnerGuide, and Codex align to Era 0-7', () => {
  // 1. HUD & Phone shift clock
  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  assert.equal(els['view-world'].innerHTML.includes('Era 0 + 7 Cumulative Production Eras'), true);
  A.WorldView.handleAction('world-start-beginner', makeEl('start-beg'));
  A.App.updateHud();
  assert.equal(els['hud-era'].textContent, 'ERA 0 / 7 · GROUND ZERO', 'Era 0 HUD shows / 7');
  A.State.resetAll();

  // Phone shift clock across Eras 0..7
  A.WorldView.handleAction('world-start', makeEl('start'));
  const w = A.State.get().world;
  w.simTimeSec = 0;
  const clocks = [];
  for (let e = 0; e <= 7; e++) {
    w.eraIdx = e;
    A.PhoneView.handleAction('phone-toggle');
    const m = els['phone-root'].innerHTML.match(/(\d{2}:\d{2})/);
    clocks.push(m ? m[1] : null);
    A.PhoneView.handleAction('phone-toggle');
  }
  assert.equal(new Set(clocks).size, 8, 'All 8 Eras must have distinct shift clock base times: ' + clocks.join(','));
  assert.equal(clocks[7], '03:14', 'Era 7 War Room starts at 03:14');

  // 2. Shell gates & hints
  const e1 = WorldSim.createDefaultWorld(); e1.started = true; e1.eraIdx = 1;
  assert.ok(/Era 2/.test(WorldShell.exec(e1, 'terraform init').output.join('\n')), 'terraform stays locked in Era 1 and points to Era 2');
  const e2 = WorldSim.createDefaultWorld(); e2.started = true; e2.eraIdx = 2;
  assert.ok(/initialized/i.test(WorldShell.exec(e2, 'terraform init').output.join('\n')), 'terraform unlocks in Era 2');

  const podsE2 = WorldShell.exec(e2, 'kubectl get pods').output.join('\n');
  assert.equal(podsE2.includes('vllm-worker'), false, 'GPU pods do not appear in Era 2');
  const e3 = WorldSim.createDefaultWorld(); e3.started = true; e3.eraIdx = 3;
  assert.ok(WorldShell.exec(e3, 'kubectl get pods').output.join('\n').includes('vllm-worker'), 'GPU pods appear in Era 3');
  assert.equal(WorldShell.exec(e3, 'kubectl get pods').output.join('\n').includes('kueue-qlora'), false, 'Kueue job stays hidden in Era 3');
  const e4 = WorldSim.createDefaultWorld(); e4.started = true; e4.eraIdx = 4;
  const podsE4 = WorldShell.exec(e4, 'kubectl get pods').output.join('\n');
  assert.ok(podsE4.includes('kueue-qlora'), 'Kueue job appears in Era 4');
  assert.equal(podsE4.includes('litellm-gateway'), false, 'LiteLLM gateway stays hidden in Era 4');
  const e5 = WorldSim.createDefaultWorld(); e5.started = true; e5.eraIdx = 5;
  assert.ok(WorldShell.exec(e5, 'kubectl get pods').output.join('\n').includes('litellm-gateway'), 'LiteLLM gateway appears in Era 5');

  // ECONNRESET & premature pod delete belong to Era 7, not Era 5
  WorldShell.exec(e5, 'kubectl delete pod proxy');
  assert.equal(e5.evidenceDestroyed, false, 'Era 5 pod delete must not destroy Era 7 ECONNRESET evidence');
  const e7 = WorldSim.createDefaultWorld(); e7.started = true; e7.eraIdx = 7;
  WorldShell.exec(e7, 'kubectl delete pod proxy');
  assert.equal(e7.evidenceDestroyed, true, 'Era 7 premature pod delete destroys evidence');

  // 7 distinct command hint sets
  const hintSets = [1, 2, 3, 4, 5, 6, 7].map((e) => WorldShell.getEraCommandHints(e).join('|'));
  assert.equal(new Set(hintSets).size, 7, 'Each Era 1-7 has its own command hints');

  // 3. Canvas & Nav: War Room at Era 7
  const WorldCanvasMod = require(path.join(ROOT, 'js/world-canvas.js'));
  const wcSrc = fs.readFileSync(path.join(ROOT, 'js/world-canvas.js'), 'utf8');
  const wnSrc = fs.readFileSync(path.join(ROOT, 'js/world-nav.js'), 'utf8');
  assert.ok(/warroom.*>=\s*7/.test(wcSrc) && /isIncident.*>=\s*7/.test(wcSrc), 'Canvas gates War Room and incident mode on Era 7');
  assert.ok(/gpu2Fault.*>=\s*3/.test(wcSrc), 'Canvas gates GPU-2 rack fault on Era 3');
  assert.ok(/isIncident.*>=\s*7/.test(wnSrc), 'Nav gates incident mode on Era 7');

  // 4. NPC prompts: LLMOps/RAG prompts in Era 5 (not Era 3)
  assert.equal(WorldNpcs.getSuggestedQuestions(canonicalWorld(3), 'maya').includes('Why did the trace split at the gateway?'), false, 'Era 3 Maya does not surface Era 5 trace prompt');
  assert.ok(WorldNpcs.getSuggestedQuestions(canonicalWorld(5), 'maya').includes('Why did the trace split at the gateway?'), 'Era 5 Maya surfaces trace prompt');

  // 5. BeginnerGuide ERA_INTEGRATION covers Eras 1..7
  assert.equal(BeginnerGuide.ERA_INTEGRATION.length, 7, 'ERA_INTEGRATION must have 7 entries');
  assert.equal(BeginnerGuide.getIntegrationForEra(7).eraIdx, 7, 'getIntegrationForEra(7) must not clamp to 5');

  // 6. Career Codex alignment
  const codexMod = require(path.join(ROOT, 'data/career-codex.js'));
  assert.deepEqual(codexMod.roleOverview.careerLadder.map((r) => r.erasRequired), [0, 2, 4, 6]);
  assert.ok(codexMod.badges.find((b) => b.id === 'zero-downtime').desc.includes('Era 7'));
  assert.equal(Math.max(...codexMod.entries.map((e) => e.eraNum)), 7);
  A.State.resetAll();
});

check('Cozy painted floor assets exist and are non-empty PNGs', () => {
  for (const rel of ['assets/scenes/floor-cozy-loft.png', 'assets/scenes/floor-cozy-era0.png']) {
    const abs = path.join(ROOT, rel);
    assert.equal(fs.existsSync(abs), true, `Missing floor asset: ${rel}`);
    assert.ok(fs.statSync(abs).size > 10000, `Floor asset too small: ${rel}`);
  }
});

check('Sound exposes cozy foley & urgency APIs and handles NaN/muted/headless safely', () => {
  assert.equal(typeof Sound.keyThock, 'function');
  assert.equal(typeof Sound.footstep, 'function');
  assert.equal(typeof Sound.setUrgency, 'function');
  assert.equal(Sound.setUrgency(NaN), 0);
  assert.equal(Sound.setUrgency(-0.5), 0);
  assert.equal(Sound.setUrgency(2.4), 1);
  assert.equal(Sound.getConfig().urgency, 1);
  assert.equal(Sound.setUrgency(0.25), 0.25);

  const prevVol = Sound.getConfig().volume;
  Sound.setVolume(0);
  Sound.keyThock(false);
  Sound.keyThock(true);
  Sound.footstep();
  Sound.setAmbientEnabled(true);
  Sound.pass();
  Sound.fail();
  Sound.alarm();
  Sound.setAmbientEnabled(false);
  Sound.setVolume(prevVol);
});

check('WorldCanvas computes panic tiers, caps VFX particles <= 120, and renders safely headless', () => {
  assert.equal(typeof WorldCanvas.computePanicLevel, 'function');
  assert.equal(typeof WorldCanvas.getPanicTier, 'function');
  assert.equal(typeof WorldCanvas.triggerJuice, 'function');

  assert.equal(WorldCanvas.computePanicLevel({ eraIdx: 0 }, { errorBudget: 0 }), 0);
  assert.equal(WorldCanvas.computePanicLevel({ eraIdx: 1, beginnerSafeMode: true, bootcampDone: false }, { errorBudget: 10 }), 0);
  assert.equal(WorldCanvas.computePanicLevel({ eraIdx: 2, lockdown: true }, { errorBudget: 100 }), 1);
  assert.equal(WorldCanvas.computePanicLevel(null, null), 0);

  const mid = WorldCanvas.computePanicLevel({ eraIdx: 2, metrics: { burnRate: 6 }, activeFaults: [] }, { errorBudget: 60 });
  assert.ok(mid >= 0.36 && mid < 0.75, `Expected urgent tier, got ${mid}`);
  assert.equal(WorldCanvas.getPanicTier(0.1), 'calm');
  assert.equal(WorldCanvas.getPanicTier(mid), 'urgent');
  assert.equal(WorldCanvas.getPanicTier(0.9), 'panic');

  for (let i = 0; i < 20; i++) WorldCanvas.triggerJuice('fix', 160, 140, '+40 XP');
  assert.ok(WorldCanvas.getVfxDebugState().particleCount <= 120, 'Particles must be capped at 120');

  const noRoundRectCtx = {
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, ellipse() {}, quadraticCurveTo() {},
    fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, clearRect() {}, setTransform() {}, setLineDash() {},
    fillText() {}, measureText(t) { return { width: String(t || '').length * 7 }; },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    drawImage() {}
  };
  const stubCanvas = { width: 960, height: 580, getContext: () => noRoundRectCtx };
  WorldCanvas.frame(stubCanvas, { eraIdx: 2, started: true, playerPos: { x: 220, y: 260 }, metrics: { burnRate: 9 }, activeFaults: [] }, 0.05);
});

check('updateHud syncs data-panic-tier and Sound urgency without altering game logic', () => {
  const { ctx } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  const docAttrs = {};
  const origSetAttr = ctx.document.documentElement.setAttribute;
  ctx.document.documentElement.setAttribute = (k, v) => {
    docAttrs[k] = v;
    if (origSetAttr) origSetAttr.call(ctx.document.documentElement, k, v);
  };
  const st = A.State.get();
  st.world.started = true;
  st.world.eraIdx = 2;
  st.world.lockdown = false;
  st.errorBudget = 100;
  st.world.metrics.burnRate = 1.0;
  A.App.updateHud();
  assert.equal(docAttrs['data-panic-tier'], 'calm');

  st.world.lockdown = true;
  A.App.updateHud();
  assert.equal(docAttrs['data-panic-tier'], 'panic');
  assert.equal(A.Sound.getConfig().urgency, 1);
  A.State.resetAll();
});

check('styles.css includes warm frosted-glass, panic-tier tokens, metric flash, and reduced-motion rules', () => {
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  assert.ok(css.includes("data-panic-tier='panic'"), 'Missing panic-tier dark styling');
  assert.ok(css.includes('backdrop-filter'), 'Missing frosted-glass backdrop-filter');
  assert.ok(css.includes('.is-metric-flash'), 'Missing .is-metric-flash styling');
  assert.ok(css.includes('prefers-reduced-motion'), 'Missing prefers-reduced-motion rule');
  assert.ok(css.includes('--accent: #92400e'), 'Light theme accent must meet WCAG AA contrast');
  assert.ok(css.includes('--ok: #166534'), 'Light theme ok color must meet WCAG AA contrast');
});

check('Important review fixes: plaques render after panic pass and font floors hold', () => {
  const ops = [];
  const spyCtx = {
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, ellipse() {}, quadraticCurveTo() {},
    fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, clearRect() {}, setTransform() {}, setLineDash() {},
    measureText(t) { return { width: String(t || '').length * 7 }; },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    drawImage() {},
    set globalCompositeOperation(v) { ops.push({ type: 'gco', v }); },
    get globalCompositeOperation() { return 'source-over'; },
    set fillStyle(v) { this._fs = v; },
    get fillStyle() { return this._fs; },
    fillText(t) { ops.push({ type: 'text', t, fs: this._fs }); }
  };
  const stubCanvas = { width: 960, height: 580, getContext: () => spyCtx };
  WorldCanvas.frame(stubCanvas, { eraIdx: 2, started: true, lockdown: true, playerPos: { x: 220, y: 260 }, metrics: {}, activeFaults: [] }, 0.5);
  const lastMultiplyIdx = ops.map((o) => o.type === 'gco' && o.v === 'multiply').lastIndexOf(true);
  const deskIdx = ops.findIndex((o) => o.type === 'text' && o.t === 'DESK');
  assert.ok(lastMultiplyIdx >= 0 && deskIdx > lastMultiplyIdx, 'Station plaques must render after panic multiply pass');
});

check('Era 0 Natural Onboarding: Meet-this-Piece intro, plain-English why, guided Run Step, and smooth Era 0 -> Era 1 transition', () => {
  const comps = BeginnerGuide.STAGE0_COMPONENTS;
  assert.equal(comps.length, 5, 'Must have 5 Foundations');
  comps.forEach((c) => {
    assert.ok(c.mapTitle && c.mapTitle.length <= 15, `${c.id} mapTitle must fit narrow plaque`);
    assert.ok(c.mapRole && c.mapRole.length <= 15, `${c.id} mapRole must fit narrow plaque`);
    assert.ok(c.problemHook && !c.problemHook.includes('`'), `${c.id} problemHook must be plain English without backticks`);
    assert.ok(Array.isArray(c.flowChain) && c.flowChain.length === 3, `${c.id} must have 3-box flowChain`);
    assert.ok(c.era1Bridge && !c.era1Bridge.includes('`'), `${c.id} era1Bridge must be plain English without backticks`);
    c.steps.forEach((s, si) => {
      assert.ok(s.goal && !s.goal.includes('`'), `${c.id} step ${si} must have plain-English goal without backticks`);
      assert.ok(s.nudge && !s.nudge.includes('`'), `${c.id} step ${si} must have conceptual nudge without backticks`);
      assert.ok(s.why && !s.why.includes('`'), `${c.id} step ${si} must have plain-English why without backticks`);
    });
  });

  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  A.State.resetAll();
  A.WorldView.handleAction('world-start-beginner');
  const w = A.State.get().world;
  assert.equal(w.eraIdx, 0, 'Beginner start enters Era 0');
  assert.equal(A.BeginnerGuide.hasSeenStage0Intro(w, 's0-git'), false, 'Intro starts unseen');

  const introHtml = A.WorldTerminalView.renderPopup(w, 's0-git');
  assert.ok(introHtml.includes('s0-pipeline-bar'), 'Era 0 popup renders pipeline bar');
  assert.ok(introHtml.includes('s0-intro-card'), 'Era 0 popup renders Meet-this-Piece intro card first');
  assert.ok(!introHtml.includes('world-shell-log'), 'Terminal log hidden until intro is acknowledged');

  w.activeStation = 's0-git';
  A.WorldTerminalView.handleAction('world-s0-intro-continue', { getAttribute: (k) => (k === 'data-pad' ? 's0-git' : null) }, w, {});
  assert.equal(A.BeginnerGuide.hasSeenStage0Intro(w, 's0-git'), true, 'Intro marked seen after continue');
  const termHtml = A.WorldTerminalView.renderPopup(w, 's0-git');
  assert.ok(termHtml.includes('s0-guided-bar'), 'Guided step bar renders after intro');
  assert.ok(termHtml.includes(comps[0].steps[0].goal), 'Guided bar shows spoiler-free goal');
  assert.ok(!termHtml.includes('gh repo create kestrel-ai'), 'Level 0 guided bar must NOT spoil exact command');
  assert.ok(!termHtml.includes('world-s0-run-step'), 'Level 0 guided bar must NOT have auto-run spoiler button');
  assert.ok(termHtml.includes('world-shell-log'), 'Terminal renders after intro');

  A.WorldView.renderMissionRail();
  const railHtml = els['world-mission-rail'] ? els['world-mission-rail'].innerHTML : '';
  assert.ok(!railHtml.includes('Pattern:'), 'Level 0 Mission Rail must NOT spoil Pattern:');
  assert.ok(!railHtml.includes('gh repo create kestrel-ai'), 'Level 0 Mission Rail must NOT spoil exact command');

  // Progressive 3-level nudge: 0 -> 1 (conceptual nudge, no exact cmd) -> 2 (exact cmd opt-in) -> 0
  const nudgeEl = { getAttribute: (k) => (k === 'data-pad' ? 's0-git' : (k === 'data-step' ? '0' : null)) };
  A.WorldTerminalView.handleAction('world-s0-nudge-next', nudgeEl, w, {});
  const lvl1Html = A.WorldTerminalView.renderPopup(w, 's0-git');
  assert.ok(lvl1Html.includes(comps[0].steps[0].nudge), 'Level 1 shows conceptual nudge');
  assert.ok(!lvl1Html.includes('gh repo create kestrel-ai'), 'Level 1 still hides exact command');

  A.WorldTerminalView.handleAction('world-s0-nudge-next', nudgeEl, w, {});
  const lvl2Html = A.WorldTerminalView.renderPopup(w, 's0-git');
  assert.ok(lvl2Html.includes('gh repo create kestrel-ai'), 'Level 2 reveals opt-in exact command');
  assert.ok(lvl2Html.includes('world-s0-fill-step'), 'Level 2 offers Fill in Prompt');

  A.WorldTerminalView.handleAction('world-s0-nudge-reset', nudgeEl, w, {});
  assert.equal(A.WorldTerminalView.getHintLevel('s0-git', 0), 0, 'Reset returns hint level to 0');

  // Drive all 5 Foundations strictly via getStage0RecommendedCommand + WorldShell.run
  let safety = 0;
  for (const c of comps) {
    while (!(w.academyBuild && w.academyBuild[c.id] && w.academyBuild[c.id].built)) {
      safety += 1;
      assert.ok(safety <= 40, `Guided step loop exceeded 40 steps at ${c.id}`);
      const entry = (w.academyBuild && w.academyBuild[c.id]) || { steps: [] };
      let stepIdx = c.steps.findIndex((_, i) => !(entry.steps && entry.steps[i]));
      if (stepIdx < 0) stepIdx = c.steps.length - 1;
      const rec = A.BeginnerGuide.getStage0RecommendedCommand(w, c.id, stepIdx);
      assert.ok(rec && rec.cmd, `Missing recommended command for ${c.id}:${stepIdx}`);
      const res = A.WorldShell.run(w, c.id, rec.cmd);
      assert.ok(res && (res.ok || res.infoOnly), `Recommended cmd "${rec.cmd}" failed at ${c.id}:${stepIdx}: ${(res && res.output || []).join(' ')}`);
    }
  }
  assert.equal(A.BeginnerGuide.getStage0Progress(w).allBuilt, true, 'All 5 Foundations must be built via guided commands');
  assert.equal(w.stage0ActiveBeat, 'after-s0-gateway', 'Completing Foundation 5 triggers graduation beat');

  // Verify smooth transition into Era 1
  A.WorldView.handleAction('world-academy-finish');
  assert.equal(w.eraIdx, 1, 'Graduating Era 0 transitions smoothly to Era 1');
  assert.equal(w.bootcampDone, true, 'bootcampDone is marked true');
  assert.ok(w.missions.some((m) => m.id === 'm-era-1-lead'), 'Era 1 lead mission granted');
  const e1Issues = (w.metrics && w.metrics.issues || []).map((i) => i.id);
  assert.equal(e1Issues.includes('e1-make'), false, 'Era 0 Makefile fix carries cleanly into Era 1');
  assert.equal(e1Issues.includes('e1-vm'), false, 'Era 0 Full VM choice carries cleanly into Era 1');

  // Ensure resetStage0Build clears s0IntroSeen
  A.BeginnerGuide.resetStage0Build(w);
  assert.equal(A.BeginnerGuide.hasSeenStage0Intro(w, 's0-git'), false, 'resetStage0Build clears intro seen state');
  A.State.resetAll();
});

check('Era 1-7 Smooth Chapter Intros & Spoiler-Free Progressive Hints', () => {
  const eras = WORLD_DATA.WORLD_ERAS;
  assert.equal(eras.length, 8, 'Must have 8 Eras (0..7)');
  for (let i = 1; i <= 7; i++) {
    const ci = eras[i].chapterIntro;
    assert.ok(ci && ci.headline && ci.whatChanged && ci.firstLook, `Era ${i} missing chapterIntro fields`);
    assert.ok(Array.isArray(ci.newPieces) && ci.newPieces.length === 3, `Era ${i} must introduce 3 newPieces`);
    ci.newPieces.forEach((p, pi) => {
      assert.ok(p.name && p.everyday && p.plain, `Era ${i} piece ${pi} missing name/everyday/plain`);
    });
    assert.ok(Array.isArray(ci.flowChain) && ci.flowChain.length === 3, `Era ${i} must have 3-box flowChain`);
    assert.ok(Array.isArray(ci.arrivalLines) && ci.arrivalLines.length === 2, `Era ${i} must have 2 arrivalLines`);
    ci.arrivalLines.forEach((ln, li) => {
      assert.ok(ln.npc && ln.mood && ln.text && !ln.text.includes('`'), `Era ${i} arrivalLine ${li} invalid`);
    });
  }

  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  A.State.resetAll();
  els['world-story-beat'] = els['world-story-beat'] || makeEl('world-story-beat');
  A.WorldView.handleAction('world-start');
  const w = A.State.get().world;
  assert.equal(w.eraIdx, 1, 'world-start enters Era 1');
  assert.equal(w.proactiveDialog, null, 'proactiveDialog stays null on start');
  assert.equal(w.eraArrivalBeat, 1, 'world-start triggers Era 1 arrival beat');
  A.WorldView.renderStage0StoryBeat();
  assert.ok(els['world-story-beat'].innerHTML.includes('s0-story-beat'), 'Era 1 arrival beat renders teammate dialogue');

  A.WorldView.handleAction('world-era-arrival-next');
  assert.equal(w.eraArrivalLine, 1, 'Next advances Era 1 arrival dialogue');
  A.WorldView.handleAction('world-era-arrival-done');
  assert.equal(w.eraSeenArrivals[1], true, 'Done marks Era 1 arrival seen');
  assert.equal(w.eraArrivalBeat, null, 'Done clears active arrival beat');
  assert.equal(w.activeStation, 'desk', 'Meet Era 1 CTA opens Engineering Desk');
  assert.equal(A.WorldTerminalView.hasSeenEraIntro(w, 1), false, 'Era 1 intro starts unseen');

  // Opening desk first time shows Meet Era 1 briefing card and hides terminal log
  const deskIntroHtml = A.WorldTerminalView.renderPopup(w, 'desk');
  assert.ok(deskIntroHtml.includes('era-progress-strip'), 'Desk renders 8-era progress strip');
  assert.ok(deskIntroHtml.includes('s0-intro-card'), 'Desk renders Meet Era 1 intro card');
  assert.ok(deskIntroHtml.includes('era-piece-card'), 'Desk renders new concept cards');
  assert.ok(!deskIntroHtml.includes('world-shell-log'), 'Terminal log waits until Era 1 intro is acknowledged');

  // Acknowledge Era 1 intro -> reveals Desk terminal + spoiler-free active issue bar
  w.activeStation = 'desk';
  A.WorldTerminalView.handleAction('world-era-intro-continue', { getAttribute: (k) => (k === 'data-era' ? '1' : null) }, w, {});
  assert.equal(A.WorldTerminalView.hasSeenEraIntro(w, 1), true, 'Era 1 intro marked seen');
  const deskTermHtml = A.WorldTerminalView.renderPopup(w, 'desk');
  assert.ok(deskTermHtml.includes('world-shell-log'), 'Terminal log renders after Era 1 intro');
  assert.ok(deskTermHtml.includes('s0-guided-bar'), 'Active issue bar renders in Desk');

  const focusIssue = A.WorldView.getFocusIssue(w);
  assert.ok(focusIssue && focusIssue.detail && focusIssue.why, 'Era 1 has an active issue with why & detail');
  assert.ok(!deskTermHtml.includes(focusIssue.detail), 'Level 0 Desk bar must NOT spoil exact fix detail');

  // Mission Rail progressive 3-level hint: 0 -> 1 (why, no exact detail) -> 2 (exact detail) -> 0
  els['world-mission-rail'] = els['world-mission-rail'] || makeEl('world-mission-rail');
  A.WorldView.renderMissionRail();
  const rail0 = els['world-mission-rail'].innerHTML;
  assert.ok(!rail0.includes(focusIssue.detail), 'Level 0 Mission Rail must NOT spoil exact fix detail');
  assert.ok(rail0.includes('Need a Nudge?'), 'Level 0 Mission Rail offers opt-in nudge');

  A.WorldView.handleAction('world-era-toggle-hint', { getAttribute: (k) => (k === 'data-issue' ? focusIssue.id : null) });
  assert.equal(A.WorldTerminalView.getEraHintLevel(focusIssue.id), 1, 'First toggle advances to Level 1');
  const rail1 = els['world-mission-rail'].innerHTML;
  assert.ok(rail1.includes(focusIssue.why), 'Level 1 Mission Rail shows why');
  assert.ok(!rail1.includes(focusIssue.detail), 'Level 1 Mission Rail still hides exact fix detail');

  A.WorldView.handleAction('world-era-toggle-hint', { getAttribute: (k) => (k === 'data-issue' ? focusIssue.id : null) });
  assert.equal(A.WorldTerminalView.getEraHintLevel(focusIssue.id), 2, 'Second toggle advances to Level 2');
  const rail2 = els['world-mission-rail'].innerHTML;
  assert.ok(rail2.includes('Exact Fix:'), 'Level 2 Mission Rail reveals opt-in Exact Fix');

  A.WorldTerminalView.handleAction('world-era-nudge-reset', { getAttribute: (k) => (k === 'data-issue' ? focusIssue.id : null) }, w, {});
  assert.equal(A.WorldTerminalView.getEraHintLevel(focusIssue.id), 0, 'Reset returns Era hint level to 0');

  // Transitioning to Era 2 automatically surfaces Era 2's unseen chapter intro
  w.eraIdx = 2;
  assert.equal(A.WorldTerminalView.hasSeenEraIntro(w, 2), false, 'Advancing to Era 2 surfaces Era 2 intro');
  const era2DeskHtml = A.WorldTerminalView.renderPopup(w, 'desk');
  assert.ok(era2DeskHtml.includes('Era 2'), 'Era 2 Desk opens with Era 2 teammate briefing');
  assert.ok(era2DeskHtml.includes('s0-intro-card is-dialogue') && era2DeskHtml.includes('dialogue-bubble'), 'Era 2 briefing renders teammate dialogue card');

  // All 4 non-Desk stations render plain-English station role banners
  const stationCtx = { getQuestStatus: (wd) => A.BeginnerGuide.getEraQuestStatus(wd, A.State.get()) };
  ['rack', 'whiteboard', 'warroom', 'boardroom'].forEach((sid) => {
    const sHtml = A.WorldStationsView.renderStation(sid, w, stationCtx);
    assert.ok(sHtml.includes('station-role-banner'), `Station ${sid} must render plain-English role banner`);
  });

  // Era 1+ floor plaques render both station label and plain-English role after panic lighting pass
  const plaqueOps = [];
  const plaqueSpy = {
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, ellipse() {}, quadraticCurveTo() {},
    fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, clearRect() {}, setTransform() {}, setLineDash() {},
    measureText(t) { return { width: String(t || '').length * 7 }; },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    drawImage() {},
    fillText(t) { plaqueOps.push(t); }
  };
  WorldCanvas.frame({ width: 960, height: 580, getContext: () => plaqueSpy }, w, 0.5);
  assert.ok(plaqueOps.includes('DESK') && plaqueOps.includes('Code & Shell'), 'Era 1+ floor plaques show label and role');

  A.State.resetAll();
});

check('Era 0 chalkboxes and Era 1-7 floorBox hitboxes align with room floor bounds and render cleanly', () => {
  const comps = BeginnerGuide.STAGE0_COMPONENTS;
  assert.equal(comps.length, 5);
  for (const c of comps) {
    assert.ok(c.y >= 125, `Era 0 pad ${c.id} (y=${c.y}) must sit below the y=125 baseboard`);
    assert.ok(c.y + c.h <= 560, `Era 0 pad ${c.id} (bottom=${c.y + c.h}) must stay inside room floor`);
  }

  const stations = WORLD_DATA.WORLD_STATIONS;
  assert.equal(stations.length, 5);
  for (const s of stations) {
    assert.ok(s.floorBox && typeof s.floorBox.x === 'number' && typeof s.floorBox.y === 'number' && typeof s.floorBox.w === 'number' && typeof s.floorBox.h === 'number', `Station ${s.id} must define floorBox`);
    assert.ok(s.floorBox.y >= 122, `Station ${s.id} floorBox.y (${s.floorBox.y}) must sit on the floor below baseboard`);
  }
  const wb = stations.find((s) => s.id === 'whiteboard');
  assert.ok(wb.x >= 500 && wb.x + wb.w <= 650, 'Whiteboard hitbox must align with painted whiteboard');
  const br = stations.find((s) => s.id === 'boardroom');
  assert.ok(br.y >= 310, 'Boardroom hitbox must align with blue rug');
  const wr = stations.find((s) => s.id === 'warroom');
  assert.ok(wr.y >= 340 && wr.y + wr.h >= 540, 'War Room hitbox must cover lower-left booth');

  const mkSpy = () => ({
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, transform() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, ellipse() {}, quadraticCurveTo() {},
    fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, clearRect() {}, setTransform() {}, setLineDash() {},
    measureText(t) { return { width: String(t || '').length * 7 }; },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    drawImage() {}, fillText() {}
  });
  const canvasStub = { width: 960, height: 580, getContext: mkSpy };

  // Era 0: unbuilt, building, and built
  const w0 = WorldSim.createDefaultWorld();
  w0.started = true;
  w0.eraIdx = 0;
  w0.playerPos = { x: 196, y: 470 };
  WorldCanvas.frame(canvasStub, w0, 0.05);
  w0.academyBuild = { 's0-git': { steps: [true, true, false, false, false], built: false } };
  WorldCanvas.frame(canvasStub, w0, 0.05);
  w0.academyBuild['s0-git'] = { steps: [true, true, true, true, true], built: true };
  WorldCanvas.frame(canvasStub, w0, 0.05);

  // Era 1+: calm, near desk, and incident
  const w1 = WorldSim.createDefaultWorld();
  w1.started = true;
  w1.eraIdx = 1;
  WorldCanvas.frame(canvasStub, w1, 0.05);
  w1.playerPos = { x: 266, y: 252 };
  WorldCanvas.frame(canvasStub, w1, 0.05);
  w1.lockdown = true;
  w1.playerPos = { x: 296, y: 424 };
  WorldCanvas.frame(canvasStub, w1, 0.05);
});

check('Fullscreen GTA-style playing field CSS, dynamic canvas scaling, and HUD collapse toggles work cleanly', () => {
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  assert.ok(css.includes("html[data-started='true'] .floor-canvas-wrap"), 'Missing fullscreen .floor-canvas-wrap rule');
  assert.ok(css.includes('100vw') && css.includes('100vh'), 'Fullscreen stage must span 100vw x 100vh');
  assert.ok(css.includes("html[data-started='true'] .mission-rail"), 'Missing docked .mission-rail rule');
  assert.ok(css.includes("html[data-started='true'] #world-brief-host"), 'Missing docked #world-brief-host rule');
  assert.ok(css.includes("html[data-started='true'] .topbar"), 'Missing docked .topbar rule');
  assert.ok(css.includes('.mission-rail.is-collapsed'), 'Missing .mission-rail.is-collapsed rule');
  assert.ok(css.includes('.floor-hud-pill.is-minimized'), 'Missing .floor-hud-pill.is-minimized rule');
  assert.ok(css.includes("html[data-started='true'] .world-play-grid"), 'Missing .world-play-grid rule');
  assert.ok(css.includes('is-rail-collapsed'), 'Missing .is-rail-collapsed rule');

  // Verify mission rail & brief host are docked (never position: fixed over the gameview) and floor-canvas-wrap does not trap stacking context
  const gridBlock = css.match(/html\[data-started='true'\]\s+\.world-play-grid\s*\{[^}]*\}/);
  assert.ok(gridBlock && /display:\s*grid/.test(gridBlock[0]), '.world-play-grid must use display: grid when started');
  const railBlock = css.match(/html\[data-started='true'\]\s+\.mission-rail\s*\{[^}]*\}/);
  assert.ok(railBlock && !/position:\s*fixed/.test(railBlock[0]), '.mission-rail must not use position: fixed over gameview');
  const wrapBlock = css.match(/html\[data-started='true'\]\s+\.floor-canvas-wrap\s*\{[^}]*\}/);
  assert.ok(wrapBlock && !/position:\s*fixed/.test(wrapBlock[0]) && /z-index:\s*auto/.test(wrapBlock[0]), '.floor-canvas-wrap must not use position: fixed or trap z-index');

  // Dynamic backing-store scaling when clientWidth/clientHeight are provided, fallback to 960x580 when absent
  const scaledSpy = {
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, transform() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, ellipse() {}, quadraticCurveTo() {},
    fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, clearRect() {}, setTransform() {}, setLineDash() {},
    measureText(t) { return { width: String(t || '').length * 7 }; },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    drawImage() {}, fillText() {}
  };
  const fsCanvas = { width: 960, height: 580, clientWidth: 1920, clientHeight: 1080, getContext: () => scaledSpy };
  const wScale = WorldSim.createDefaultWorld();
  wScale.started = true;
  wScale.eraIdx = 1;
  WorldCanvas.frame(fsCanvas, wScale, 0.05);
  assert.equal(fsCanvas.width, 1920, 'Canvas backing store width must scale to clientWidth');
  assert.equal(fsCanvas.height, 1080, 'Canvas backing store height must scale to clientHeight');

  const fallbackCanvas = { width: 100, height: 100, getContext: () => scaledSpy };
  WorldCanvas.frame(fallbackCanvas, wScale, 0.05);
  assert.equal(fallbackCanvas.width, 960, 'Canvas backing store width must fall back to 960 without clientWidth');
  assert.equal(fallbackCanvas.height, 580, 'Canvas backing store height must fall back to 580 without clientHeight');

  // HUD collapse/minimize toggles in VM harness
  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  A.State.resetAll();
  els['world-play-grid'] = els['world-play-grid'] || makeEl('world-play-grid');
  els['world-mission-rail'] = els['world-mission-rail'] || makeEl('world-mission-rail');
  els['world-brief-host'] = els['world-brief-host'] || makeEl('world-brief-host');
  A.WorldView.handleAction('world-start');
  assert.equal(A.WorldView.handleAction('world-toggle-mission-rail'), true);
  assert.ok(els['world-mission-rail'].innerHTML.includes('aria-expanded="false"'), 'Mission rail toggle must mark aria-expanded="false"');
  assert.equal(els['world-play-grid'].classList.contains('is-rail-collapsed'), true, 'Collapsing mission rail must add is-rail-collapsed to world-play-grid');
  assert.equal(A.WorldView.handleAction('world-toggle-mission-rail'), true);
  assert.ok(els['world-mission-rail'].innerHTML.includes('aria-expanded="true"'), 'Second toggle must expand mission rail');
  assert.equal(els['world-play-grid'].classList.contains('is-rail-collapsed'), false, 'Expanding mission rail must remove is-rail-collapsed from world-play-grid');

  assert.equal(A.WorldView.handleAction('world-toggle-hud-brief'), true);
  assert.ok(els['world-brief-host'].innerHTML.includes('floor-hud-pill is-minimized'), 'Objective HUD toggle must add is-minimized class');
  assert.equal(A.WorldView.handleAction('world-toggle-hud-brief'), true);
  assert.ok(!els['world-brief-host'].innerHTML.includes('is-minimized'), 'Second toggle must restore objective HUD');
  A.State.resetAll();
});

check('Pressing Escape during gameplay opens and closes the GTA-style Pause Menu cleanly', () => {
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  assert.ok(css.includes('#world-pause-host'), 'Missing #world-pause-host CSS');
  assert.ok(css.includes('.pause-menu-card'), 'Missing .pause-menu-card CSS');

  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  A.State.resetAll();
  els['world-pause-host'] = els['world-pause-host'] || makeEl('world-pause-host');
  A.WorldView.handleAction('world-start');
  A.WorldView.handleAction('world-era-arrival-dismiss');

  assert.equal(A.WorldView.isPauseMenuOpen(), false, 'Pause menu must start closed');

  // Pressing Escape opens the pause menu
  const openHandled = A.WorldView.handleKeyDown({ key: 'Escape', preventDefault() {} });
  assert.equal(openHandled, true, 'Escape on live floor must be handled');
  assert.equal(A.WorldView.isPauseMenuOpen(), true, 'Escape must open pause menu');
  assert.equal(els['world-pause-host'].hidden, false, '#world-pause-host must be visible');
  assert.ok(els['world-pause-host'].innerHTML.includes('Resume Game'), 'Pause menu must render Resume Game button');

  // Movement keys are swallowed while pause menu is open
  const moveSwallowed = A.WorldView.handleKeyDown({ key: 'w', code: 'KeyW', preventDefault() {} });
  assert.equal(moveSwallowed, true, 'Movement keys must be swallowed while pause menu is open');
  assert.equal(A.WorldView.isPauseMenuOpen(), true, 'Pause menu stays open on movement key');

  // Pressing Escape again closes the pause menu
  const closeHandled = A.WorldView.handleKeyDown({ key: 'Escape', preventDefault() {} });
  assert.equal(closeHandled, true, 'Second Escape must be handled');
  assert.equal(A.WorldView.isPauseMenuOpen(), false, 'Second Escape must close pause menu');
  assert.equal(els['world-pause-host'].hidden, true, '#world-pause-host must be hidden after resume');

  // When a station is open, Escape closes the station first without opening the pause menu
  const w = A.State.get().world;
  w.activeStation = 'desk';
  A.WorldView.handleKeyDown({ key: 'Escape', preventDefault() {} });
  assert.equal(w.activeStation, null, 'First Escape must close active station');
  assert.equal(A.WorldView.isPauseMenuOpen(), false, 'Closing a station must not immediately open pause menu');

  // Pressing Escape again on the clear floor opens the pause menu
  A.WorldView.handleKeyDown({ key: 'Escape', preventDefault() {} });
  assert.equal(A.WorldView.isPauseMenuOpen(), true, 'Subsequent Escape on clear floor opens pause menu');
  A.State.resetAll();
});

check('Clear Next-Step Guidance: all 54 rules, 5-step Dockerfile deploy, Argo CD loop, Era 0/1-7 Show Command & Fill, and Codex Commands tab', () => {
  // 1. Every single one of the 54 ISSUE_RULES produces a valid getNextActionForIssue
  const baseW = WorldSim.createDefaultWorld();
  baseW.started = true;
  for (const rule of WorldSim.ISSUE_RULES) {
    baseW.eraIdx = rule.eraIdx;
    const act = WorldSim.getNextActionForIssue(baseW, rule);
    assert.ok(act && act.cmd && act.headline && Array.isArray(act.pipeline) && act.pipeline.length >= 2, `Missing next action for rule ${rule.id}`);
  }

  // 2. Era 1 Dockerfile 5-step deploy progression (edit -> build -> push -> bump image -> apply)
  const dw = WorldSim.createDefaultWorld();
  dw.started = true;
  dw.eraIdx = 1;
  dw.metrics = WorldSim.evaluateWorld(dw);
  const pid1 = dw.metrics.issues.find((i) => i.id === 'e1-pid1');
  assert.ok(pid1, 'e1-pid1 should be open initially');

  let step1 = WorldSim.getNextActionForIssue(dw, pid1);
  assert.equal(step1.phase, 'edit');
  assert.equal(step1.cmd, 'set apps/proxy/Dockerfile ENTRYPOINT_FORM exec');
  WorldShell.exec(dw, step1.cmd);

  let step2 = WorldSim.getNextActionForIssue(dw, pid1);
  assert.equal(step2.phase, 'build');
  assert.ok(step2.cmd.startsWith('docker build'), `Expected docker build, got ${step2.cmd}`);
  WorldShell.exec(dw, step2.cmd);

  let step3 = WorldSim.getNextActionForIssue(dw, pid1);
  assert.equal(step3.phase, 'push');
  assert.ok(step3.cmd.startsWith('docker push'), `Expected docker push, got ${step3.cmd}`);
  WorldShell.exec(dw, step3.cmd);

  let step4 = WorldSim.getNextActionForIssue(dw, pid1);
  assert.equal(step4.phase, 'bump');
  assert.ok(step4.cmd.includes('set platform/k8s/deployment.yaml image ghcr.io/kestrel/proxy:v2@sha256:'), `Expected pinned digest bump, got ${step4.cmd}`);
  WorldShell.exec(dw, step4.cmd);

  let step5 = WorldSim.getNextActionForIssue(dw, pid1);
  assert.equal(step5.phase, 'apply');
  assert.equal(step5.cmd, 'kubectl apply -f platform/k8s/deployment.yaml');
  WorldShell.exec(dw, step5.cmd);

  dw.metrics = WorldSim.evaluateWorld(dw);
  assert.equal(dw.metrics.issues.some((i) => i.id === 'e1-pid1'), false, 'e1-pid1 must be cleared after 5-step Dockerfile deploy');

  // 3. Argo CD active progression (edit -> git add -> git commit -> git push)
  const aw = WorldSim.createDefaultWorld();
  aw.started = true;
  aw.eraIdx = 2;
  WorldSim.patchFileKey(aw, 'platform/k8s/deployment.yaml', 'gitops_sync', 'argocd');
  aw.deployState.originFiles['platform/k8s/deployment.yaml'] = aw.files['platform/k8s/deployment.yaml'];
  assert.equal(WorldSim.isArgoActive(aw), true, 'Argo CD must be active');
  const startupIssue = aw.metrics.issues.find((i) => i.id === 'e1-startup');
  assert.ok(startupIssue);
  let a1 = WorldSim.getNextActionForIssue(aw, startupIssue);
  assert.equal(a1.phase, 'edit');
  WorldShell.exec(aw, a1.cmd);
  let a2 = WorldSim.getNextActionForIssue(aw, startupIssue);
  assert.equal(a2.phase, 'git-add');
  WorldShell.exec(aw, a2.cmd);
  let a3 = WorldSim.getNextActionForIssue(aw, startupIssue);
  assert.equal(a3.phase, 'git-commit');
  WorldShell.exec(aw, a3.cmd);
  let a4 = WorldSim.getNextActionForIssue(aw, startupIssue);
  assert.equal(a4.phase, 'git-push');
  WorldShell.exec(aw, a4.cmd);
  aw.metrics = WorldSim.evaluateWorld(aw);
  assert.equal(aw.metrics.issues.some((i) => i.id === 'e1-startup'), false, 'e1-startup must be cleared after Argo CD git push');

  // 4. Era 0 & Era 1-7 UI: world-s0-show-cmd, world-era-show-cmd, world-era-fill-cmd, world-era-inspect-file, Codex Commands tab
  const { ctx, els } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  A.State.resetAll();
  els['world-shell-input'] = els['world-shell-input'] || makeEl('world-shell-input');
  els['world-mission-rail'] = els['world-mission-rail'] || makeEl('world-mission-rail');
  A.WorldView.handleAction('world-start-beginner');
  const w0 = A.State.get().world;
  w0.activeStation = 's0-git';
  A.BeginnerGuide.markStage0IntroSeen(w0, 's0-git');
  A.WorldTerminalView.handleAction('world-s0-show-cmd', makeEl('sc', { 'data-pad': 's0-git', 'data-step': '0' }), w0, {});
  assert.equal(A.WorldTerminalView.getHintLevel('s0-git', 0), 2, 'world-s0-show-cmd jumps to Level 2');
  A.WorldTerminalView.handleAction('world-s0-fill-step', makeEl('fs', { 'data-pad': 's0-git' }), w0, {});
  assert.equal(els['world-shell-input'].value, 'gh repo create kestrel-ai', 'Fill in Prompt populates shell input');

  // Era 1-7: world-era-show-cmd & world-era-fill-cmd
  A.State.resetAll();
  A.WorldView.handleAction('world-start');
  A.WorldView.handleAction('world-era-arrival-dismiss');
  const w1 = A.State.get().world;
  const f1 = A.WorldView.getFocusIssue(w1);
  A.WorldTerminalView.handleAction('world-era-show-cmd', makeEl('esc', { 'data-issue': f1.id }), w1, {});
  assert.equal(A.WorldTerminalView.getEraHintLevel(f1.id), 2, 'world-era-show-cmd jumps to Level 2');
  const n1 = A.WorldSim.getNextActionForIssue(w1, f1);
  A.WorldTerminalView.handleAction('world-era-fill-cmd', makeEl('efc', { 'data-cmd': n1.cmd }), w1, {});
  assert.equal(els['world-shell-input'].value, n1.cmd, 'world-era-fill-cmd populates shell input');

  // Codex Commands & Next Steps tab + Manual Current Era filter
  A.App.openTool('codex', { tab: 'commands' });
  assert.ok(els['view-codex'].innerHTML.includes('Your Live Next Step Right Now'), 'Codex commands tab shows live next step');
  assert.ok(els['view-codex'].innerHTML.includes('2. Dockerfile Container Fix (5 Steps)'), 'Codex commands tab shows 4 workflows');
  A.CodexView.handleAction('codex-tab', makeEl('ct', { 'data-tab': 'manual' }));
  A.CodexView.handleAction('codex-mod', makeEl('cm', { 'data-mod': 'current-era' }));
  assert.ok(els['view-codex'].innerHTML.includes('Desk Shell Quick Reference'), 'Codex manual tab renders Desk Shell Quick Reference');
  A.App.closeTool();
  A.State.resetAll();
});

check('Performance optimizations and beginner-friendly Era 0 nudges work cleanly', () => {
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  for (const sel of [
    "html[data-started='true'] .topbar",
    "html[data-started='true'] .mission-rail",
    "html[data-started='true'] #world-station-host.is-terminal-popup",
    "html[data-started='true'] .station-overlay"
  ]) {
    const escaped = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = css.match(new RegExp(escaped + '\\s*\\{[^}]*\\}'));
    assert.ok(match && !/backdrop-filter/.test(match[0]), `${sel} must not use backdrop-filter on live gameplay`);
  }
  const pauseMatch = css.match(/#world-pause-host\s*\{[^}]*\}/);
  assert.ok(pauseMatch && /backdrop-filter/.test(pauseMatch[0]), '#world-pause-host retains backdrop-filter when paused');

  // WorldSim.tick() memoizes unchanged world inputs and invalidates on file change
  const tw = WorldSim.createDefaultWorld();
  tw.started = true;
  tw.eraIdx = 1;
  const t1 = WorldSim.tick(tw, 0.016, { stateApi: State });
  const t2 = WorldSim.tick(tw, 0.016, { stateApi: State });
  assert.strictEqual(t1.metrics, t2.metrics, 'WorldSim.tick() should reuse memoized metrics when inputs are unchanged');
  WorldSim.patchFileKey(tw, 'Makefile', 'REBUILD_CMD', 'make-down-up');
  const t3 = WorldSim.tick(tw, 0.016, { stateApi: State });
  assert.notStrictEqual(t2.metrics, t3.metrics, 'WorldSim.tick() must invalidate metrics cache when a file changes');

  // WorldCanvas.frame() clamps high-DPI pixel budget while keeping 1920x1080 at dpr = 1
  const hiDpiSpy = {
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, transform() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, ellipse() {}, quadraticCurveTo() {},
    fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, clearRect() {}, setTransform() {}, setLineDash() {},
    measureText(t) { return { width: String(t || '').length * 7 }; },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    drawImage() {}, fillText() {}
  };
  const { ctx: hiCtx } = bootAppVm(ROOT, scriptMatches);
  hiCtx.window.devicePixelRatio = 3;
  const hiCanvas = { width: 960, height: 580, clientWidth: 1920, clientHeight: 1080, getContext: () => hiDpiSpy };
  const hw = hiCtx.AIPE.WorldSim.createDefaultWorld();
  hw.started = true;
  hw.eraIdx = 1;
  hiCtx.AIPE.WorldCanvas.frame(hiCanvas, hw, 0.016);
  assert.ok(hiCanvas.width * hiCanvas.height <= 1920 * 1080 + 4096, 'High-DPI canvas backing store must be clamped');

  // Beginner-friendly Era 0 nudges, cd handling, and scoped Tab completion
  const gitStep1 = BeginnerGuide.STAGE0_COMPONENTS[0].steps[1];
  assert.ok(gitStep1.nudge.includes('git init'), 's0-git step 2 nudge must clearly mention git init');
  BeginnerGuide.STAGE0_COMPONENTS.forEach((c) => {
    c.steps.forEach((s) => {
      assert.equal(s.nudge.includes('Git initialization command'), false, `${c.id} must not use cryptic Git initialization phrasing`);
      assert.equal(s.nudge.includes('Pattern Hint'), false, `${c.id} must not reference stale Pattern Hint`);
    });
  });
  const cdRes = BeginnerGuide.execStage0Command(WorldSim.createDefaultWorld(), 's0-git', 'cd kestrel-ai');
  assert.equal(cdRes.infoOnly, true, 'cd command should return friendly infoOnly output');
  assert.ok(cdRes.output.join('\n').includes('already inside'), 'cd output should explain user is already in workspace');
  const gitComp = BeginnerGuide.getStage0CompletionContext(WorldSim.createDefaultWorld(), 's0-git');
  assert.equal(gitComp.commands.includes('kubeadm init'), false, 's0-git completion should not include k8s commands');
  assert.ok(gitComp.commands.includes('git init'), 's0-git completion should include git init');
});

check('Global IBM Plex typography and teammate dialogue flow', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  const canvasJs = fs.readFileSync(path.join(ROOT, 'js/world-canvas.js'), 'utf8');
  const topoJs = fs.readFileSync(path.join(ROOT, 'js/world-topology.js'), 'utf8');
  const visualsJs = fs.readFileSync(path.join(ROOT, 'js/visuals.js'), 'utf8');

  assert.ok(html.includes('IBM+Plex+Sans') && html.includes('IBM+Plex+Mono'), 'index.html must load IBM Plex Sans and IBM Plex Mono');
  assert.ok(css.includes("'IBM Plex Sans'") && css.includes("'IBM Plex Mono'"), 'styles.css must configure IBM Plex font tokens');
  assert.ok(css.includes('--text: var(--fg)'), 'styles.css must define --text');
  for (const [name, src] of [['index.html', html], ['styles.css', css], ['world-canvas.js', canvasJs], ['world-topology.js', topoJs], ['visuals.js', visualsJs]]) {
    assert.equal(/Archivo|JetBrains Mono/.test(src), false, `${name} must not reference Archivo or JetBrains Mono`);
  }

  const { ctx } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  A.State.resetAll();
  A.WorldView.handleAction('world-start-beginner');
  const w0 = A.State.get().world;
  const s0Intro = A.WorldTerminalView.renderPopup(w0, 's0-git');
  assert.ok(s0Intro.includes('s0-intro-card is-dialogue') && s0Intro.includes('dialogue-bubble'), 'Era 0 intro renders teammate dialogue card');
  assert.equal(s0Intro.includes('Everyday Analogy'), false, 'Era 0 intro must not show Everyday Analogy textbook label');
  A.State.resetAll();
});

check('Era 0 Docker init handles docker start, systemctl start docker, service docker start, docker init guidance, and UI surface', () => {
  const w1 = WorldSim.createDefaultWorld();
  w1.eraIdx = 0;
  assert.equal(WorldShell.run(w1, 's0-docker', 'docker build -t kestrel/proxy:v1 .').ok, false, 'docker build still fails when engine is stopped');
  const initRes = WorldShell.run(w1, 's0-docker', 'docker init');
  assert.equal(initRes.infoOnly, true, 'docker init should return helpful infoOnly explanation');
  assert.ok(initRes.output.join(' ').includes('does not start the Docker Engine'), 'docker init explains it does not start the daemon');
  assert.equal(WorldShell.run(w1, 's0-docker', 'docker start').ok, true, 'docker start must start Docker Engine');

  const w2 = WorldSim.createDefaultWorld();
  w2.eraIdx = 0;
  assert.equal(WorldShell.run(w2, 's0-docker', 'systemctl start docker').ok, true, 'systemctl start docker starts Docker Engine');

  const w3 = WorldSim.createDefaultWorld();
  w3.eraIdx = 0;
  assert.equal(WorldShell.run(w3, 's0-docker', 'service docker start').ok, true, 'service docker start starts Docker Engine');

  const { ctx } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  A.State.resetAll();
  A.WorldView.handleAction('world-start-beginner');
  const wUi = A.State.get().world;
  A.BeginnerGuide.markStage0IntroSeen(wUi, 's0-docker');
  const docHtml = A.WorldTerminalView.renderPopup(wUi, 's0-docker');
  assert.ok(docHtml.includes('tool-kv-pill mono is-warn'), 'Docker Engine: Stopped pill uses is-warn styling');
  assert.ok(docHtml.includes('s0-guided-bar') && docHtml.includes('data-tool-action="docker-engine"'), 'Step 1/6 guided bar surfaces Start Docker Engine action');
  A.State.resetAll();
});

check('Era 0 cozy 2.5D illustrated foundations render cleanly across every step (0..built) on floor and preview', () => {
  const wcSrc = fs.readFileSync(path.join(ROOT, 'js/world-canvas.js'), 'utf8');
  assert.ok(wcSrc.includes('STAGE0_PAINT_ZONES') && wcSrc.includes('drawPaintedZoneCrop') && wcSrc.includes('selectLoftStage'), 'Missing progressive painted zone reveal and era-evolving loft in world-canvas.js');
  assert.equal(fs.existsSync(path.join(ROOT, 'assets/scenes/prop-cozy-docker.png')), true, 'Missing assets/scenes/prop-cozy-docker.png');
  assert.equal(fs.existsSync(path.join(ROOT, 'assets/scenes/floor-cozy-era1.png')), true, 'Missing assets/scenes/floor-cozy-era1.png');
  assert.equal(fs.existsSync(path.join(ROOT, 'assets/scenes/floor-cozy-era3.png')), true, 'Missing assets/scenes/floor-cozy-era3.png');

  const mkSpy = () => ({
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, transform() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, ellipse() {}, quadraticCurveTo() {},
    fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, clearRect() {}, setTransform() {}, setLineDash() {},
    measureText(t) { return { width: String(t || '').length * 7 }; },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    drawImage() {}, fillText() {}
  });
  const canvasStub = { width: 960, height: 580, getContext: mkSpy };
  const previewStub = { width: 160, height: 92, getContext: mkSpy };

  const comps = BeginnerGuide.STAGE0_COMPONENTS;
  assert.equal(comps.length, 5);
  for (const c of comps) {
    const w = WorldSim.createDefaultWorld();
    w.started = true;
    w.eraIdx = 0;
    w.stage0SeenBeats = { arrival: true };
    w.missions = comps.map((x) => Object.assign({}, BeginnerGuide.STAGE0_MISSIONS[x.id], { done: false }));
    for (let s = 0; s <= c.steps.length; s++) {
      w.academyBuild[c.id] = {
        steps: c.steps.map((_, idx) => idx < s),
        built: s === c.steps.length
      };
      WorldCanvas.frame(canvasStub, w, 0.05);
      WorldCanvas.drawFoundationPreview(previewStub, c.id, w);
    }
  }
});

check('FileEditorSchema, value autocomplete, Live File Card, anatomy strip, and unified Era 1-7 preview canvas work across all Eras', () => {
  const FileEditorSchema = require(path.join(ROOT, 'js/file-editor-schema.js'));
  for (const padId of ['s0-git', 's0-docker', 's0-k8s-worker', 's0-gateway']) {
    assert.ok(FileEditorSchema.getStage0Fields(padId).length >= 1, `Missing Stage 0 schema for ${padId}`);
  }
  for (const filePath of Object.keys(WORLD_DATA.WORLD_REPO_DEFAULTS)) {
    assert.ok(FileEditorSchema.getEraFileFields(filePath).length >= 1, `Missing Era 1-7 schema for ${filePath}`);
  }

  const w0 = WorldSim.createDefaultWorld();
  w0.eraIdx = 0;
  const cmdAC = WorldShell.autocomplete('set Dockerfile CMD ', w0, 's0-docker');
  assert.ok(cmdAC.some((c) => c.includes('["uvicorn","main:app","--port","8000"]')), 'Era 0 Tab autocomplete must suggest uvicorn CMD');

  const w1 = WorldSim.createDefaultWorld();
  w1.eraIdx = 1;
  const epAC = WorldShell.autocomplete('set apps/proxy/Dockerfile ENTRYPOINT_FORM ', w1, 'desk');
  assert.ok(epAC.includes('set apps/proxy/Dockerfile ENTRYPOINT_FORM exec'), 'Era 1 Tab autocomplete must suggest exec');

  const { ctx } = bootAppVm(ROOT, scriptMatches);
  const A = ctx.AIPE;
  A.State.resetAll();
  A.WorldView.handleAction('world-start-beginner');
  const wUi = A.State.get().world;
  A.BeginnerGuide.markStage0IntroSeen(wUi, 's0-docker');
  A.WorldShell.run(wUi, 's0-docker', 'dockerd');
  wUi.activeStation = 's0-docker';
  const s0Html = A.WorldTerminalView.renderPopup(wUi, 's0-docker');
  assert.ok(s0Html.includes('s0-anatomy-strip'), 'Era 0 guided bar must render command anatomy strip');
  assert.ok(s0Html.includes('term-file-card') && s0Html.includes('world-file-edit'), 'Era 0 terminal must render Live File Card');
  assert.ok(s0Html.includes('s0-build-preview'), 'Era 0 terminal must render s0-build-preview canvas');

  const fakeCtx = A.WorldView ? { renderStationOnly() {}, renderFloorHudPill() {}, renderMissionRail() {}, focusNoScroll() {} } : null;
  A.WorldTerminalView.handleAction('world-file-edit', Object.assign(makeEl('select', { 'data-file': 'Dockerfile', 'data-key': 'FROM' }), { value: 'python:3.12-slim' }), wUi, fakeCtx);
  A.WorldTerminalView.handleAction('world-file-edit', Object.assign(makeEl('select', { 'data-file': 'Dockerfile', 'data-key': 'CMD' }), { value: '["uvicorn","main:app","--port","8000"]' }), wUi, fakeCtx);
  assert.equal(wUi.academyBuild['s0-docker'].steps[1], true, 'Editing FROM & CMD via Live File Card must complete s0-docker step 2');

  A.WorldView.handleAction('world-academy-skip');
  const wLive = A.State.get().world;
  A.WorldTerminalView.markEraIntroSeen(wLive, 1);
  wLive.activeStation = 'desk';
  const era1Html = A.WorldTerminalView.renderPopup(wLive, 'desk');
  assert.ok(era1Html.includes('term-file-card') && era1Html.includes('world-file-edit'), 'Era 1 Desk must render Live File Card');
  assert.ok(era1Html.includes('era-component-preview'), 'Era 1 Desk must render unified era-component-preview canvas');

  const beforeLive = wLive.files['Makefile'];
  A.WorldTerminalView.handleAction('world-file-edit', Object.assign(makeEl('select', { 'data-file': 'Makefile', 'data-key': 'REBUILD_CMD' }), { value: 'make-down-up' }), wLive, fakeCtx);
  assert.ok(wLive.workingFiles['Makefile'].includes('REBUILD_CMD=make-down-up'), 'Era 1 Live File Card edit must update workingFiles');
  assert.equal(wLive.files['Makefile'], beforeLive, 'Era 1 Live File Card edit must leave live files untouched until deployed');

  const mkSpy = () => ({
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, transform() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, ellipse() {}, quadraticCurveTo() {},
    fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, clearRect() {}, setTransform() {}, setLineDash() {},
    measureText(t) { return { width: String(t || '').length * 7 }; },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    drawImage() {}, fillText() {}
  });
  const eraPrevStub = { width: 180, height: 100, getContext: mkSpy };
  for (const filePath of Object.keys(WORLD_DATA.WORLD_REPO_DEFAULTS)) {
    WorldCanvas.drawEraComponentPreview(eraPrevStub, wLive, filePath);
  }
  A.State.resetAll();
});

// F25: beginner Primers (checks live in their own file to keep this one navigable)
const { runF25Checks } = await import('./f25-primers.mjs');
runF25Checks({ check, ROOT, require, BeginnerGuide, State, makeEl, bootAppVm, scriptMatches });

// F26: the suite runs on GitHub for every pull request
const { runF26Checks } = await import('./f26-ci.mjs');
runF26Checks({ check, ROOT });

// F27: the real-browser smoke test runs on GitHub too
const { runF27Checks } = await import('./f27-smoke.mjs');
runF27Checks({ check, ROOT });

// F28: story dialogs never hide the player
const { runF28Checks } = await import('./f28-dialog.mjs');
runF28Checks({ check, ROOT, require });

// F30: teammate alerts are short
const { runF30Checks } = await import('./f30-alerts.mjs');
runF30Checks({ check, WorldSim, WorldNpcs, WORLD_DATA, State, makeEl, bootAppVm, ROOT, scriptMatches });

// F31: teammate alerts take turns
const { runF31Checks } = await import('./f31-fair-alerts.mjs');
runF31Checks({ check, WorldSim, State });

// F33: alerts name the right problem and no waiting visit is lost
const { runF33Checks } = await import('./f33-right-alerts.mjs');
runF33Checks({ check, WorldSim, WorldNpcs, State, bootAppVm, ROOT, scriptMatches });

// F34: every teammate visit reaches the player or ends
const { runF34Checks } = await import('./f34-stuck-visits.mjs');
runF34Checks({ check, WorldSim, WorldNpcs, WORLD_DATA, State });

// F35: changing Era never loses the player's place, a penalty or the ready-to-ship message
const { runF35Checks } = await import('./f35-era-changes.mjs');
runF35Checks({ check, WorldSim, WorldNpcs, WorldView: require(path.join(ROOT, 'js/views/world.js')), BeginnerGuide, State });

// F40: number settings accept only values inside their own limits
const { runF40Checks } = await import('./f40-valid-numbers.mjs');
runF40Checks({ check, WorldSim, WorldShell, WorldTopology, FileEditorSchema: require(path.join(ROOT, 'js/file-editor-schema.js')), WORLD_DATA });

// F43: set and echo change a file only when the setting name exists in it
const { runF43Checks } = await import('./f43-setting-names.mjs');
runF43Checks({ check, WorldSim, WorldShell, FileEditorSchema: require(path.join(ROOT, 'js/file-editor-schema.js')), BeginnerGuide });

// F45: set and echo cannot change a setting the Desk shows as read-only
const { runF45Checks } = await import('./f45-read-only-settings.mjs');
runF45Checks({ check, WorldSim, WorldShell, FileEditorSchema: require(path.join(ROOT, 'js/file-editor-schema.js')), WORLD_DATA });

// F46: make rebuild-fresh keeps the edits that are not live yet
const { runF46Checks } = await import('./f46-rebuild-keeps-edits.mjs');
runF46Checks({ check, WorldSim, WorldShell });

// F47: a set, echo or unknown command that changes nothing counts as failed
const { runF47Checks } = await import('./f47-failed-set-stops.mjs');
runF47Checks({ check, WorldSim, WorldShell, WorldNpcs });

// F48: the Fresh Rebuild Proof is recorded in Origin, so Argo CD keeps it
const { runF48Checks } = await import('./f48-argo-keeps-proof.mjs');
runF48Checks({ check, WorldSim, WorldShell });

// F49: other failed commands stop the chain too
const { runF49Checks } = await import('./f49-failed-commands-stop.mjs');
runF49Checks({ check, WorldSim, WorldShell, WorldNpcs });

// F50: git checkout changes only the Working Tree, never the Live Cluster
const { runF50Checks } = await import('./f50-safe-git-checkout.mjs');
runF50Checks({ check, WorldSim, WorldShell });

// F51: Desk commands accept their usual arguments or name the part they do not support
const { runF51Checks } = await import('./f51-usual-arguments.mjs');
runF51Checks({ check, WorldSim, WorldShell, WorldNpcs, MODULES });

// F52: Desk commands follow their flags and words or name the part they do not support
const { runF52Checks } = await import('./f52-commands-follow-flags.mjs');
runF52Checks({ check, WorldSim, WorldShell, WorldNpcs, CommandArguments });

console.log(`PASS: ${passedCount()} verification suites passed.`);
console.log(
  `Inventory: ${(WORLD_DATA.ERAS || WORLD_DATA.WORLD_ERAS || []).length} eras | ${MODULES.length} modules | ${ALL_QUESTIONS.length} campaign Qs | ${INCIDENTS.length} incidents | ${MATH_DRILLS.length} math drills | ${BLUEPRINTS.length} blueprints | ${INTERVIEWS.length} interview Qs | ${LIGHTNING_CARDS.length} lightning cards.`
);
