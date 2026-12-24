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

test('Phone settings: a redraw does not move the focus into a field', async ({ game }) => {
  const fields = await openPhoneSettings(game);
  await fields.model.fill('typed-model');
  await fields.model.blur();
  await waitForAlert(game);
  await expect(fields.model).toHaveValue('typed-model');
  await expect(fields.model).not.toBeFocused();
});
