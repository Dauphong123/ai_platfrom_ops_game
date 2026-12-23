import { expect, skipToEra1, startEra0, test } from './game-page.mjs';

const WINDOWS = ['npc:maya', 'desk', 'rack', 'whiteboard', 'warroom', 'boardroom'];
const topBar = (game) => game.getByRole('banner');
const stationWindow = (game) => game.locator('.station-overlay');
const backButton = (game) => stationWindow(game).getByRole('button', { name: 'Back to Floor (Esc)' }).first();

const openStation = (game, id) => game.evaluate((station) => {
  window.AIPE.State.get().world.activeStation = station;
  window.AIPE.WorldView.renderStationOnly();
}, id);

async function expectClearOfTopBar(game, name) {
  await expect.poll(async () => {
    const bar = await topBar(game).boundingBox();
    return (await stationWindow(game).boundingBox()).y - (bar.y + bar.height);
  }, `${name} opens below the top bar`).toBeGreaterThanOrEqual(0);
  await expect(stationWindow(game), `${name} fits in the window`).toBeInViewport({ ratio: 1 });
  await expect(stationWindow(game).locator('.station-header strong')).toBeInViewport({ ratio: 1 });
  const { width, height } = await backButton(game).boundingBox();
  for (const y of [3, height - 3]) await backButton(game).click({ trial: true, position: { x: width / 2, y } });
}

for (const [width, height] of [[1920, 1080], [1440, 900], [1366, 768], [1024, 768], [961, 700], [390, 844], [844, 390]]) {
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
