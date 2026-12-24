// F39: a Station window keeps its place, its scrolled areas and the player's click when it is drawn again.
import { DEPLOYMENT, cpuLimit, cpuLimitInFile, expect, openWindow, selectCpuLimit, startEra1, test } from './game-page.mjs';

const LEAVE_THE_BOX = {
  Tab: (game) => game.keyboard.press('Tab'),
  Enter: (game) => game.keyboard.press('Enter'),
  'a click elsewhere': (game) => game.locator('.station-header strong').click()
};

for (const [name, leave] of Object.entries(LEAVE_THE_BOX)) {
  test(`empty box: the Rack keeps the old number after ${name}`, async ({ game }) => {
    await selectCpuLimit(game, 'rack');
    await game.keyboard.type('4');
    await game.keyboard.press('Tab');
    await expect.poll(() => cpuLimitInFile(game)).toBe('4');
    await cpuLimit(game).focus();
    await cpuLimit(game).press('Control+A');
    await game.keyboard.press('Delete');
    await leave(game);
    await expect(cpuLimit(game)).toHaveValue('4');
    expect(await cpuLimitInFile(game)).toBe('4');
  });
}

test('older save: an empty value shows as an empty box in the Rack, and a typed number fixes it', async ({ game }) => {
  await startEra1(game);
  await game.evaluate((file) => {
    window.AIPE.WorldSim.editWorkingFileKey(window.AIPE.State.get().world, file, 'cpu_limit_cores', '');
  }, DEPLOYMENT);
  await openWindow(game, 'rack');
  await expect(cpuLimit(game)).toHaveValue('');
  await cpuLimit(game).fill('4');
  await cpuLimit(game).press('Tab');
  await expect(cpuLimit(game)).toHaveValue('4');
  expect(await cpuLimitInFile(game)).toBe('4');
});
