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
