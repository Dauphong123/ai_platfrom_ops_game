// F30: teammate alerts are short. Called from tests/verify.mjs.
// The same behavior in a real browser is in tests/smoke/dialog.spec.mjs.
import assert from 'node:assert/strict';

const MAX_ALERT_LENGTH = 260;
// File keys such as nofile_soft_limit or NOFILE_SOFT_LIMIT, which only the fix names.
const CONFIG_KEY = /\b\w+_\w+\b/;

export function runF30Checks({ check, WorldSim, WorldNpcs, WORLD_DATA, State, makeEl, bootAppVm, ROOT, scriptMatches }) {
  const faults = WORLD_DATA.RECURRING_FAULTS;
  const newWorld = (eraIdx) => {
    State.resetAll();
    return Object.assign(State.get().world, { started: true, eraIdx, activeStation: null });
  };
  const problemAlert = (rule, kind) => WorldNpcs.buildProactiveMessage(newWorld(7), {
    npcId: rule.ownerNpc, kind, issueId: rule.id, file: rule.file, reason: rule.title, symptom: rule.symptom, detail: rule.why
  });
  const faultAlert = (fault) => WorldNpcs.buildProactiveMessage(newWorld(7), {
    npcId: fault.ownerNpc, kind: 'fault', issueId: fault.id, file: fault.fileHint, reason: fault.title, symptom: fault.symptom, detail: fault.fixHint
  });

  check('F30 step 1: a problem alert says what broke and what it does, not why, in 260 characters', () => {
    for (const rule of WorldSim.ISSUE_RULES) {
      for (const kind of ['regression', 'error']) {
        const { shortText } = problemAlert(rule, kind);
        assert.ok(shortText, `${rule.id} has a short alert`);
        assert.ok(shortText.includes(rule.title), `${rule.id} names the problem`);
        assert.ok(shortText.includes(rule.symptom), `${rule.id} says what it does`);
        assert.ok(!shortText.includes(rule.why), `${rule.id} leaves out the why`);
        assert.ok(shortText.length <= MAX_ALERT_LENGTH, `${rule.id} ${kind} alert has ${shortText.length} characters`);
      }
    }
  });

  check('F30 step 1: a fault alert gives a plain symptom and does not give away the fix', () => {
    for (const fault of faults) {
      const { shortText } = faultAlert(fault);
      assert.ok(fault.symptom, `${fault.id} has a symptom`);
      assert.doesNotMatch(fault.symptom, CONFIG_KEY, `${fault.id} symptom names no config key`);
      assert.ok(shortText.includes(fault.title) && shortText.includes(fault.symptom), `${fault.id} names the fault and its symptom`);
      assert.ok(!shortText.includes(fault.fixHint), `${fault.id} leaves out the fix`);
      assert.ok(shortText.length <= MAX_ALERT_LENGTH, `${fault.id} alert has ${shortText.length} characters`);
    }
  });

  check('F30 step 1: the chat, Dialog Inbox and Mission keep the full text', () => {
    const rule = WorldSim.getIssueRule('e1-fd');
    problemAlert(rule, 'regression');
    const { npcHistory, dialogInbox, missions } = State.get().world;
    const chat = npcHistory[rule.ownerNpc].at(-1).text;
    assert.ok(chat.includes(rule.why) && chat.includes(rule.file), 'Chat has the why and the file');
    assert.ok(dialogInbox.some((entry) => entry.text.includes(rule.why)), 'Dialog Inbox has the why');
    assert.equal(missions.find((mission) => mission.issueId === rule.id).summary, rule.why);
  });

  // Runs the simulation, letting every teammate alert through, and returns the alerts.
  const alertsRaisedIn = (world, seconds) => {
    const raised = [];
    world.simSpeed = 10; // a tick is at most 0.1 s, so this makes it 1 s
    for (let second = 0; second < seconds; second += 1) {
      WorldSim.tick(world, 0.1, { onIntercept: (intercept) => raised.push({ ...intercept }) });
      world.interceptNpc = null;
    }
    return raised;
  };

  check('F30 step 1: every real trigger passes the symptom on to the alert', () => {
    const regression = newWorld(1);
    WorldSim.patchFileKey(regression, 'Makefile', 'REBUILD_CMD', 'make-down-up');
    WorldSim.patchFileKey(regression, 'Makefile', 'REBUILD_CMD', 'manual');
    assert.equal(regression.interceptNpc.kind, 'regression');
    assert.equal(regression.interceptNpc.symptom, WorldSim.getIssueRule('e1-make').symptom, 'A change that breaks something');

    // Era 4 with many open problems, then with a healthy stack where only the GPU fault is left.
    const healthy = newWorld(4);
    const { files, topology } = WorldSim.buildCanonicalStack(4);
    Object.assign(healthy, { files, topology: { ...topology, gpu2Cordoned: false } });
    const raised = [...alertsRaisedIn(newWorld(4), 400), ...alertsRaisedIn(healthy, 400)];
    const isFault = ({ issueId }) => issueId.startsWith('fault-');
    assert.ok(raised.some(({ kind }) => kind === 'fault'), 'A live fault');
    assert.ok(raised.some((alert) => alert.kind === 'error' && !isFault(alert)), 'A problem left unfixed');
    assert.ok(raised.some((alert) => alert.kind === 'error' && isFault(alert)), 'A fault left unfixed');
    for (const { issueId, kind, symptom } of raised.filter(({ kind }) => kind !== 'celebrate')) assert.ok(symptom, `${issueId} (${kind}) has its symptom`);
  });

  check('F30 step 1: the Floor shows the short text, and falls back to the full one', () => {
    const { ctx, els } = bootAppVm(ROOT, scriptMatches);
    const app = ctx.AIPE;
    app.State.resetAll();
    els['world-story-beat'] = makeEl('world-story-beat');
    const world = Object.assign(app.State.get().world, { started: true, eraIdx: 1, activeStation: null });
    const shown = (proactiveDialog) => {
      world.proactiveDialog = proactiveDialog;
      app.WorldView.renderStage0StoryBeat();
      return els['world-story-beat'].innerHTML;
    };
    const html = shown({ npcId: 'maya', kind: 'error', text: 'The long why.', shortText: 'The short alert.' });
    assert.ok(html.includes('The short alert.') && !html.includes('The long why.'));
    assert.ok(shown({ npcId: 'maya', kind: 'error', text: 'From an old save.' }).includes('From an old save.'));
  });

  check('F30 step 1: an alert without a symptom is still a sentence, and ready to ship is unchanged', () => {
    const noSymptom = WorldNpcs.buildProactiveMessage(newWorld(1), { npcId: 'maya', kind: 'error', reason: 'Latency is up' });
    assert.match(noSymptom.shortText, /Latency is up\.$/);
    assert.doesNotMatch(noSymptom.shortText, /undefined/);
    const ready = WorldNpcs.buildProactiveMessage(newWorld(1), { npcId: 'maya', kind: 'celebrate', reason: 'Era 1 is green', detail: 'Walk to the Boardroom.' });
    assert.equal(ready.shortText, ready.text);
    assert.match(ready.text, /Every check is green right now with zero critical debt\. Walk to the Boardroom\.$/);
  });
}
