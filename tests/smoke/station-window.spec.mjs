import { expect, skipToEra1, startEra0, test } from './game-page.mjs';

const WINDOWS = ['npc:maya', 'desk', 'rack', 'whiteboard', 'warroom', 'boardroom'];
const topBar = (game) => game.getByRole('banner');
const stationWindow = (game) => game.locator('.station-overlay');
const backButton = (game) => stationWindow(game).getByRole('button', { name: 'Back to Floor (Esc)' }).first();

const openStation = (game, id) => game.evaluate((station) => {
  window.AIPE.State.get().world.activeStation = station;
  window.AIPE.WorldView.renderStationOnly();
}, id);

// What is wrong with where the open window is: under the top bar, outside the page, or with a covered button.
const placementProblems = (game) => game.evaluate(async () => {
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  for (let frame = 0; frame < 2; frame += 1) await nextFrame();
  const box = (selector) => document.querySelector(selector).getBoundingClientRect();
  const found = [];
  const overlay = box('.station-overlay');
  const barBottom = box('.topbar').bottom;
  if (overlay.top < barBottom) found.push(`starts ${barBottom - overlay.top}px under the top bar`);
  if (overlay.bottom > window.innerHeight || overlay.left < 0 || overlay.right > window.innerWidth) found.push('does not fit in the page');
  const title = box('.station-header strong');
  if (title.top < overlay.top || title.bottom > overlay.bottom) found.push('title is cut off');
  const button = document.querySelector('.station-header [data-action="world-close-station"]');
  const { left, top, width, height } = button.getBoundingClientRect();
  for (const y of [3, height / 2, height - 3]) {
    if (!button.contains(document.elementFromPoint(left + width / 2, top + y))) found.push(`Back to Floor is covered at ${y}px`);
  }
  return found;
});

const expectClearOfTopBar = (game, name) => expect.poll(() => placementProblems(game), name).toEqual([]);

for (const [width, height] of [[1920, 1080], [1440, 900], [1366, 768], [1024, 768], [961, 700], [390, 844], [844, 390], [667, 375]]) {
  test.describe(`${width} x ${height}`, () => {
    test.use({ viewport: { width, height } });

    test('every Station and the teammate chat open below the top bar', async ({ game }) => {
      await startEra0(game);
      await skipToEra1(game);
      for (const id of WINDOWS) {
        await openStation(game, id);
        await expectClearOfTopBar(game, id);
      }
      await backButton(game).click();
      await expect(stationWindow(game)).toBeHidden();
    });
  });
}

test('an open window stays below the top bar when the bar changes height', async ({ game }) => {
  await startEra0(game);
  await skipToEra1(game);
  await openStation(game, 'npc:maya');
  for (const [width, height] of [[1920, 1080], [1024, 768], [1366, 768], [900, 700]]) {
    await game.setViewportSize({ width, height });
    await expectClearOfTopBar(game, `the chat at ${width} x ${height}`);
  }
});

test('the pause button works while a window is open', async ({ game }) => {
  await game.setViewportSize({ width: 1024, height: 768 });
  await startEra0(game);
  await skipToEra1(game);
  await openStation(game, 'rack');
  await expectClearOfTopBar(game, 'rack');
  const pause = topBar(game).getByTitle('Pause or resume live simulation');
  await pause.click();
  await expect(pause).toHaveText('PAUSED');
  await expect(stationWindow(game)).toBeVisible();
});

const commandLine = (game) => game.locator('#world-shell-input');

async function openTerminal(game, id) {
  await startEra0(game);
  if (id === 'desk') await skipToEra1(game);
  await openStation(game, id);
  await stationWindow(game).locator('[data-action="world-era-intro-continue"], [data-action="world-s0-intro-continue"]').click();
}

for (const [width, height] of [[961, 700], [1000, 720], [1024, 768], [390, 844], [844, 390]]) {
  for (const id of ['desk', 's0-docker']) {
    test(`the ${id} command line is in view, and the rest can be scrolled to, at ${width} x ${height}`, async ({ game }) => {
      await game.setViewportSize({ width, height });
      await openTerminal(game, id);
      await expect(commandLine(game)).toBeInViewport({ ratio: 1 });
      const log = await game.locator('#world-shell-log').boundingBox();
      const line = await commandLine(game).boundingBox();
      expect(log.height, 'the terminal text can be read').toBeGreaterThanOrEqual(60);
      expect(log.y + log.height, 'the text is above the command line').toBeLessThanOrEqual(line.y);

      const body = stationWindow(game).locator('.station-body');
      await stationWindow(game).locator('.term-input-bar').hover();
      await game.mouse.wheel(0, -3000);
      await expect.poll(() => body.evaluate((element) => element.scrollTop), 'the mouse wheel reaches the top').toBe(0);
      await commandLine(game).pressSequentially('help');
      await expect(commandLine(game)).toBeInViewport({ ratio: 1 });
      await commandLine(game).press('Enter');
      await expect(commandLine(game)).toHaveValue('');
      await expect(commandLine(game), 'after a command').toBeInViewport({ ratio: 1 });
    });
  }
}

test('asking for a nudge does not scroll the terminal window away from it', async ({ game }) => {
  await game.setViewportSize({ width: 390, height: 844 });
  await openTerminal(game, 'desk');
  const nudge = stationWindow(game).getByRole('button', { name: 'Need a Nudge?' });
  await nudge.scrollIntoViewIfNeeded();
  const body = stationWindow(game).locator('.station-body');
  const before = await body.evaluate((element) => element.scrollTop);
  await nudge.click();
  await expect(nudge).toBeHidden();
  expect(Math.abs(await body.evaluate((element) => element.scrollTop) - before)).toBeLessThanOrEqual(2);
});

const phoneButton = (game) => game.getByRole('button', { name: 'Toggle Engineer Phone' });
const chatBox = (game) => stationWindow(game).getByPlaceholder(/^Ask Maya/);

// The controls of the open window that the Phone button touches. Parts scrolled out of sight do not count.
const controlsUnderPhoneButton = (game) => game.evaluate(() => {
  const phone = document.querySelector('.phone-fab');
  const button = phone.getBoundingClientRect();
  return [...document.querySelectorAll('#world-station-host :is(button, input, select, textarea, a, summary)')]
    .filter((control) => {
      const box = control.getBoundingClientRect();
      const view = (control.closest('.station-body') || control).getBoundingClientRect();
      const top = Math.max(box.top, view.top);
      const bottom = Math.min(box.bottom, view.bottom);
      return control !== phone && box.width > 0 && top < bottom
        && box.left < button.right && button.left < box.right && top < button.bottom && button.top < bottom;
    })
    .map((control) => control.innerText || control.placeholder || control.tagName);
});

async function expectPhoneButtonInHeader(game, id) {
  const header = stationWindow(game).locator('.station-header');
  await expect(header.getByRole('button', { name: 'Toggle Engineer Phone' }), id).toBeInViewport({ ratio: 1 });
  await expect(header.locator('.phone-badge'), `${id} alert count`).toBeInViewport({ ratio: 1 });
  expect(await controlsUnderPhoneButton(game), `${id} controls under the Phone button`).toEqual([]);
  await phoneButton(game).click({ trial: true });
}

for (const [width, height] of [[1920, 1080], [1366, 768], [1280, 720], [1024, 768], [961, 700], [390, 844], [844, 390], [667, 375]]) {
  test(`the Phone button is in the window header and covers no control at ${width} x ${height}`, async ({ game }) => {
    await game.setViewportSize({ width, height });
    await startEra0(game);
    await openStation(game, 's0-docker');
    await expectPhoneButtonInHeader(game, 's0-docker');
    await backButton(game).click();
    await skipToEra1(game);
    for (const id of WINDOWS) {
      await openStation(game, id);
      await expectPhoneButtonInHeader(game, id);
      await expectClearOfTopBar(game, id);
    }
    const size = await phoneButton(game).boundingBox();
    expect(size.width, 'round').toBe(size.height);
    expect(size.width, 'big enough to tap').toBeGreaterThanOrEqual(44);
  });
}

for (const [width, height] of [[1366, 768], [390, 844]]) {
  test(`the Phone opens and closes over a window, and its button returns to the Floor, at ${width} x ${height}`, async ({ game }) => {
    await game.setViewportSize({ width, height });
    await startEra0(game);
    await skipToEra1(game);
    await openStation(game, 'npc:maya');
    await phoneButton(game).click();
    await expect(game.getByLabel('Phone Apps')).toBeVisible();
    await phoneButton(game).click();
    await expect(game.getByLabel('Phone Apps')).toBeHidden();
    await expectPhoneButtonInHeader(game, 'after closing the Phone');

    await backButton(game).click();
    await expect(stationWindow(game)).toBeHidden();
    await expect(phoneButton(game)).toHaveCount(1);
    const { x, y, width: buttonWidth, height: buttonHeight } = await phoneButton(game).boundingBox();
    expect(width - x - buttonWidth, 'at the right edge').toBeLessThanOrEqual(20);
    expect(height - y - buttonHeight, 'at the bottom edge').toBeLessThanOrEqual(20);
  });
}

test('a new alert updates the count in the header and keeps what is being typed', async ({ game }) => {
  await startEra0(game);
  await skipToEra1(game);
  await openStation(game, 'npc:maya');
  await chatBox(game).pressSequentially('why does the pro');
  await game.evaluate(() => {
    const { world } = window.AIPE.State.get();
    world.unreadCount = 7;
    world.unreadInboxCount = 0;
    window.AIPE.PhoneView.render();
  });
  await expect(stationWindow(game).locator('.phone-badge')).toHaveText('7');
  await expect(chatBox(game)).toHaveValue('why does the pro');
  await expect(chatBox(game)).toBeFocused();
});
