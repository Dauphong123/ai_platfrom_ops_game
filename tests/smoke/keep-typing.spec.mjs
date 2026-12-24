// F37: drawing a screen again never loses what the player is typing.
import { expect, skipToEra1, startEra0, test } from './game-page.mjs';

const startEra1 = async (game) => {
  await startEra0(game);
  await skipToEra1(game);
};

// Makes the next tick of the running game send a Phone alert, and waits for it.
async function waitForAlert(game) {
  const before = await game.evaluate(() => {
    const { world } = window.AIPE.State.get();
    world.beginnerSafeMode = false;
    world.lastGlobalBuzzAt = -999;
    world.lastAlertAt = {};
    world.lastGlobalInterceptAt = world.simTimeSec;
    world.issueTimers = {};
    window.AIPE.WorldSim.evaluateWorld(world).issues.forEach((issue) => { world.issueTimers[issue.id] = 100; });
    return world.notifications.length;
  });
  await expect.poll(() => game.evaluate(() => window.AIPE.State.get().world.notifications.length), 'an alert arrived')
    .toBeGreaterThan(before);
}

const cursor = (field) => field.evaluate((el) => [el.selectionStart, el.selectionEnd]);
const setCursor = (field, start, end) => field.evaluate((el, range) => el.setSelectionRange(...range), [start, end]);

// The AI settings form is on the Phone and on the title screen.
const form = (game, place) => ({
  provider: game.locator(`#${place}-llm-provider`),
  endpoint: game.locator(`#${place}-llm-endpoint`),
  model: game.locator(`#${place}-llm-model`),
  key: game.locator(`#${place}-llm-key`)
});
const TYPED = { provider: 'openai', endpoint: 'http://typed.example/v1/chat/completions', model: 'typed-model', key: 'typed-key' };

async function fillForm(fields) {
  await fields.provider.selectOption(TYPED.provider);
  await fields.endpoint.fill(TYPED.endpoint);
  await fields.key.fill(TYPED.key);
  await fields.model.fill(TYPED.model);
}

async function expectTypedForm(fields) {
  for (const [name, value] of Object.entries(TYPED)) await expect(fields[name], name).toHaveValue(value);
}

const savedConfig = (game) => game.evaluate(() => {
  const { provider, endpoint, model, apiKey } = window.AIPE.OptionalLLM.getConfig();
  return { provider, endpoint, model, key: apiKey };
});

// Answers Test Connection without a network call.
const answerTest = (game, works) => game.evaluate((ok) => {
  window.AIPE.OptionalLLM.testConnection = (config, done) => {
    window.testedConfig = config;
    setTimeout(() => (ok ? done(null, 'pong') : done(new Error('no server'))), 50);
  };
}, works);

async function openPhoneSettings(game) {
  await startEra1(game);
  await game.evaluate(() => window.AIPE.PhoneView.openSettings());
  return form(game, 'phone');
}

test('Phone settings: a new alert keeps the text, provider, cursor and focus', async ({ game }) => {
  const fields = await openPhoneSettings(game);
  await fillForm(fields);
  await setCursor(fields.model, 2, 5);
  await waitForAlert(game);
  await expectTypedForm(fields);
  await expect(fields.model).toBeFocused();
  expect(await cursor(fields.model)).toEqual([2, 5]);
  await expect(fields.key).toHaveAttribute('placeholder', await game.evaluate(() => window.AIPE.OptionalLLM.getProviderPreset('openai').keyPlaceholder));
});

for (const [name, action] of [['speed', 'phone-set-speed'], ['Hardcore', 'phone-toggle-hardcore'], ['AI on/off', 'phone-toggle-llm']]) {
  test(`Phone settings: the ${name} button keeps the text`, async ({ game }) => {
    const fields = await openPhoneSettings(game);
    await fillForm(fields);
    await game.locator(`.phone-body [data-action="${action}"]`).first().click();
    await expectTypedForm(fields);
  });
}

for (const [result, works, message] of [['passes', true, 'Connected! Reply: pong'], ['fails', false, 'Failed: no server']]) {
  test(`Phone settings: when Test Connection ${result}, the tested values stay and Save saves them`, async ({ game }) => {
    const fields = await openPhoneSettings(game);
    const before = await savedConfig(game);
    await answerTest(game, works);
    await fillForm(fields);
    await game.getByRole('button', { name: 'Test Connection' }).click();
    await expect(game.locator('#phone-llm-status')).toHaveText(message);
    await expectTypedForm(fields);
    expect(await savedConfig(game), 'not saved by the test').toEqual(before);
    await game.getByRole('button', { name: 'Save AI Settings' }).click();
    expect(await savedConfig(game)).toEqual(TYPED);
    await expectTypedForm(fields);
  });
}

test('Phone settings: Save drops the typed text for the saved value', async ({ game }) => {
  const fields = await openPhoneSettings(game);
  await fields.model.fill('  spaced-model  ');
  await game.getByRole('button', { name: 'Save AI Settings' }).click();
  await expect(fields.model).toHaveValue('spaced-model');
});

test('Phone settings: closing the Phone or opening another app drops unsaved text', async ({ game }) => {
  const fields = await openPhoneSettings(game);
  const saved = await fields.model.inputValue();
  await fields.model.fill('typed-model');
  await game.evaluate(() => window.AIPE.PhoneView.close());
  await game.evaluate(() => window.AIPE.PhoneView.openSettings());
  await expect(fields.model).toHaveValue(saved);

  await fields.model.fill('typed-model');
  await game.locator('.phone-dock [data-tab="alerts"]').click();
  await expect(fields.model).toHaveCount(0);
  await game.locator('.phone-dock [data-tab="settings"]').click();
  await expect(fields.model).toHaveValue(saved);
});

test('Phone settings: an unsaved API key is not stored anywhere', async ({ game }) => {
  const fields = await openPhoneSettings(game);
  await fields.key.fill('typed-secret');
  await waitForAlert(game);
  await expect(fields.key).toHaveValue('typed-secret');
  const stored = await game.evaluate(() => {
    window.AIPE.State.save();
    return JSON.stringify([{ ...localStorage }, { ...sessionStorage }, window.AIPE.State.get()]) + document.documentElement.outerHTML;
  });
  expect(stored).not.toContain('typed-secret');
});

test('Phone settings: a redraw does not move the focus into a field', async ({ game }) => {
  const fields = await openPhoneSettings(game);
  await fields.model.fill('typed-model');
  await fields.model.blur();
  await waitForAlert(game);
  await expect(fields.model).toHaveValue('typed-model');
  await expect(fields.model).not.toBeFocused();
});

const chatBox = (game) => game.locator('#world-npc-input');
const commandLine = (game) => game.locator('#world-shell-input');
const backToFloor = (game) => game.getByRole('button', { name: 'Back to Floor (Esc)' });

async function openWindow(game, id) {
  await game.evaluate((station) => window.AIPE.WorldView.openStation(station), id);
  const intro = game.locator('[data-action="world-era-intro-continue"], [data-action="world-s0-intro-continue"]');
  if (id === 'desk' || id.startsWith('s0-')) await intro.click();
}

// Uses up the error budget, so the next tick of the running game starts a lockdown.
async function waitForLockdown(game) {
  await game.evaluate(() => {
    const state = window.AIPE.State.get();
    state.world.beginnerSafeMode = false;
    state.errorBudget = 0.000001;
  });
  await expect.poll(() => game.evaluate(() => window.AIPE.State.get().world.lockdown), 'lockdown').toBe(true);
}

for (const [name, id, field] of [['teammate chat', 'npc:maya', chatBox], ['Desk command line', 'desk', commandLine]]) {
  test(`window redraw: a lockdown keeps the text, cursor and focus in the ${name}`, async ({ game }) => {
    await startEra1(game);
    await openWindow(game, id);
    await field(game).fill('kubectl pods');
    await setCursor(field(game), 8, 8);
    await waitForLockdown(game);
    await expect(field(game)).toBeFocused();
    await game.keyboard.type('get ');
    await expect(field(game)).toHaveValue('kubectl get pods');
  });
}

test('window redraw: a build pad keeps the text, cursor and focus in its command line', async ({ game }) => {
  await startEra0(game);
  await openWindow(game, 's0-docker');
  await commandLine(game).fill('docker ps');
  await setCursor(commandLine(game), 0, 6);
  await game.evaluate(() => window.AIPE.WorldView.renderStationOnly());
  await expect(commandLine(game)).toHaveValue('docker ps');
  await expect(commandLine(game)).toBeFocused();
  expect(await cursor(commandLine(game))).toEqual([0, 6]);
});

test('window redraw: a late AI reply keeps the next question', async ({ game }) => {
  await startEra1(game);
  await game.evaluate(() => {
    window.AIPE.OptionalLLM.isAvailable = () => true;
    window.AIPE.OptionalLLM.queryNpc = (npc, question, context, history, done) => {
      window.sendReply = () => done(null, 'a late reply');
      return true;
    };
  });
  await openWindow(game, 'npc:maya');
  await chatBox(game).fill('first question');
  await chatBox(game).press('Enter');
  await expect(chatBox(game)).toHaveValue('');
  await game.keyboard.type('next question');
  await game.evaluate(() => window.sendReply());
  await expect(game.locator('#world-npc-thread')).toContainText('a late reply');
  await expect(chatBox(game)).toHaveValue('next question');
  await expect(chatBox(game)).toBeFocused();
});

test('window redraw: a quick question keeps the typed one', async ({ game }) => {
  await startEra1(game);
  await openWindow(game, 'npc:maya');
  await chatBox(game).fill('half a quest');
  await game.locator('.station-body [data-action="world-npc-quick"]').first().click();
  await expect(game.locator('#world-npc-thread .is-user')).toHaveCount(1);
  await expect(chatBox(game)).toHaveValue('half a quest');
});

const DEPLOYMENT = 'platform/k8s/deployment.yaml';
const cpuLimit = (game) => game.locator('.station-body input[data-key="cpu_limit_cores"]');
const cpuLimitInFile = (game) => game.evaluate((file) => {
  const { world } = window.AIPE.State.get();
  return /^\s*cpu_limit_cores\s*[:=]\s*(\S+)/m.exec((world.workingFiles || world.files)[file])?.[1];
}, DEPLOYMENT);

// Opens a window with a CPU limit box, which starts at 1, and selects its number.
async function selectCpuLimit(game, id) {
  await startEra1(game);
  await openWindow(game, id);
  if (id === 'desk') await game.locator(`[data-action="world-file-tab"][data-file="${DEPLOYMENT}"]`).click();
  await expect(cpuLimit(game)).toHaveValue('1');
  expect(await cpuLimitInFile(game)).toBe('1');
  await cpuLimit(game).focus();
  await cpuLimit(game).press('Control+A');
}

for (const id of ['rack', 'desk']) {
  test(`number box: a lockdown keeps a half-typed number in the ${id} window, and Enter then confirms it`, async ({ game }) => {
    await selectCpuLimit(game, id);
    await game.keyboard.type('3');
    await waitForLockdown(game);
    await expect(cpuLimit(game)).toBeFocused();
    await expect(cpuLimit(game)).toHaveValue('3');
    expect(await cpuLimitInFile(game), 'not confirmed by the redraw').toBe('1');
    await game.keyboard.press('Enter');
    await expect.poll(() => cpuLimitInFile(game), 'confirmed by Enter').toBe('3');
    await expect(cpuLimit(game)).toHaveValue('3');
  });

  test(`number box: after a lockdown, typing goes on in place in the ${id} window, and Tab confirms once`, async ({ game }) => {
    await selectCpuLimit(game, id);
    await game.keyboard.type('1');
    await waitForLockdown(game);
    await game.keyboard.type('2');
    await expect(cpuLimit(game)).toHaveValue('12');
    await game.evaluate(() => window.AIPE.WorldView.renderStationOnly());
    await game.evaluate(() => {
      window.confirms = 0;
      document.addEventListener('change', () => { window.confirms += 1; });
    });
    await game.keyboard.press('Tab');
    await expect.poll(() => cpuLimitInFile(game), 'confirmed by Tab').toBe('12');
    expect(await game.evaluate(() => window.confirms)).toBe(1);
  });

  test(`number box: closing the ${id} window with Escape drops a half-typed number`, async ({ game }) => {
    await selectCpuLimit(game, id);
    await game.keyboard.type('3');
    await game.keyboard.press('Escape');
    await expect(cpuLimit(game)).toHaveCount(0);
    expect(await cpuLimitInFile(game)).toBe('1');
  });
}

test('number box: an emptied box in the Desk window shows the number the game kept', async ({ game }) => {
  await selectCpuLimit(game, 'desk');
  await game.keyboard.press('Delete');
  await game.keyboard.press('Tab');
  await expect(cpuLimit(game)).toHaveValue('1');
  expect(await cpuLimitInFile(game)).toBe('1');
});

for (const [name, confirm] of [
  ['Enter', (game) => game.keyboard.press('Enter')],
  ['leaving the box', (game) => cpuLimit(game).blur()]
]) {
  test(`number box: ${name} shows the value the game accepted`, async ({ game }) => {
    await selectCpuLimit(game, 'rack');
    await game.keyboard.press('Delete');
    await confirm(game);
    await expect(cpuLimit(game), 'an empty box means 1').toHaveValue('1');
  });
}

test('drops: sending clears the chat and the command line', async ({ game }) => {
  await startEra1(game);
  await openWindow(game, 'npc:maya');
  await chatBox(game).fill('why is latency up?');
  await game.getByRole('button', { name: 'Send' }).click();
  await expect(chatBox(game)).toHaveValue('');
  await openWindow(game, 'desk');
  await commandLine(game).fill('git status');
  await commandLine(game).press('Enter');
  await expect(commandLine(game)).toHaveValue('');
  await commandLine(game).fill('git status');
  await game.locator('[data-action="world-shell-exec"]').click();
  await expect(commandLine(game)).toHaveValue('');
});

test('drops: closing the window or opening another teammate or Station clears the text', async ({ game }) => {
  await startEra1(game);
  await openWindow(game, 'npc:maya');
  await chatBox(game).fill('for Maya');
  await openWindow(game, 'npc:priya');
  await expect(chatBox(game)).toHaveValue('');
  await chatBox(game).fill('for Priya');
  await openWindow(game, 'desk');
  await expect(commandLine(game)).toHaveValue('');
  await openWindow(game, 'npc:priya');
  await expect(chatBox(game)).toHaveValue('');
  await chatBox(game).fill('for Priya');
  await backToFloor(game).click();
  await openWindow(game, 'npc:priya');
  await expect(chatBox(game)).toHaveValue('');
});

test('window redraw: the focus does not move into a field', async ({ game }) => {
  await startEra1(game);
  await openWindow(game, 'npc:maya');
  await chatBox(game).fill('half typed');
  await chatBox(game).blur();
  await waitForLockdown(game);
  await expect(chatBox(game)).toHaveValue('half typed');
  await expect(chatBox(game)).not.toBeFocused();
});

async function openTitleSettings(game) {
  await game.getByRole('button', { name: 'Settings' }).first().click();
  return form(game, 'title');
}

for (const [result, works, message] of [['passes', true, 'Connected! Reply: pong'], ['fails', false, 'Failed: no server']]) {
  test(`title screen: when Test Connection ${result}, the tested values stay and Save saves them`, async ({ game }) => {
    const fields = await openTitleSettings(game);
    const before = await savedConfig(game);
    await answerTest(game, works);
    await fillForm(fields);
    await game.locator('[data-action="world-test-llm"]').click();
    await expect(game.getByText(message).first()).toBeVisible();
    await expectTypedForm(fields);
    await expect(fields.key).toHaveAttribute('placeholder', await game.evaluate(() => window.AIPE.OptionalLLM.getProviderPreset('openai').keyPlaceholder));
    expect(await savedConfig(game), 'not saved by the test').toEqual(before);
    await game.locator('[data-action="world-save-llm"]').click();
    expect(await savedConfig(game)).toEqual(TYPED);
    await expectTypedForm(fields);
  });
}

test('title screen: the AI on/off button and a test result keep the text, cursor and focus', async ({ game }) => {
  const fields = await openTitleSettings(game);
  await answerTest(game, true);
  await fillForm(fields);
  await game.locator('[data-action="world-toggle-llm"]').click();
  await expectTypedForm(fields);
  await game.locator('[data-action="world-test-llm"]').click();
  await fields.model.focus();
  await setCursor(fields.model, 2, 5);
  await expect(game.getByText('Connected! Reply: pong').first()).toBeVisible();
  await expect(fields.model).toBeFocused();
  expect(await cursor(fields.model)).toEqual([2, 5]);
});

test('title screen: Save and leaving the page drop the typed text', async ({ game }) => {
  const fields = await openTitleSettings(game);
  await fields.model.fill('  spaced-model  ');
  await game.locator('[data-action="world-save-llm"]').click();
  await expect(fields.model).toHaveValue('spaced-model');
  await fields.model.fill('typed-model');
  await game.keyboard.press('Escape');
  await expect(fields.model).toHaveCount(0);
  await openTitleSettings(game);
  await expect(fields.model).toHaveValue('spaced-model');
});
