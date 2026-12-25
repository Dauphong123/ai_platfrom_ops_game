// F40: a number box in the Rack and the Desk refuses a value outside its limits and says why.
// F42: so does text that is not a number, which the browser reports as an empty box.
import {
  DEPLOYMENT, backToFloor, commandLine, cpuLimit, cpuLimitInFile, expect, openWindow, selectCpuLimit, startEra1, test
} from './game-page.mjs';

const toast = (game) => game.locator('#toast-host .toast');
const REFUSED = 'CPU Limit (cores) must be a whole number from 1 to 16. Kept 1.';

const isUnreadable = (game) => cpuLimit(game).evaluate((box) => box.validity.badInput);

const LEAVE_THE_BOX = {
  Tab: (game) => game.keyboard.press('Tab'),
  Enter: (game) => game.keyboard.press('Enter'),
  'a click elsewhere': (game) => game.locator('.station-header strong').click()
};

for (const id of ['rack', 'desk']) {
  for (const [name, leave] of Object.entries(LEAVE_THE_BOX)) {
    test(`refused: 99 in the ${id} window after ${name}`, async ({ game }) => {
      await selectCpuLimit(game, id);
      await game.keyboard.type('99');
      await leave(game);
      await expect(toast(game)).toHaveText(REFUSED);
      await expect(cpuLimit(game)).toHaveValue('1');
      expect(await cpuLimitInFile(game)).toBe('1');
    });
  }

  for (const value of ['-3', '2.5', '1e1']) {
    test(`refused: ${value} in the ${id} window`, async ({ game }) => {
      await selectCpuLimit(game, id);
      await game.keyboard.type(value);
      await game.keyboard.press('Tab');
      await expect(toast(game)).toHaveText(REFUSED);
      await expect(cpuLimit(game)).toHaveValue('1');
      expect(await cpuLimitInFile(game)).toBe('1');
    });
  }

  for (const [name, leave] of Object.entries(LEAVE_THE_BOX)) {
    for (const text of ['1e', '--4', '-', '.']) {
      test(`unreadable: ${text} in the ${id} window after ${name}`, async ({ game }) => {
        await selectCpuLimit(game, id);
        await game.keyboard.type(text);
        await leave(game);
        await expect(toast(game)).toHaveText(REFUSED);
        await expect(cpuLimit(game)).toHaveValue('1');
        expect(await isUnreadable(game), 'the text is gone').toBe(false);
        expect(await cpuLimitInFile(game)).toBe('1');
      });
    }
  }

  test(`emptied: the ${id} window shows the old number again without a message`, async ({ game }) => {
    await selectCpuLimit(game, id);
    await game.keyboard.press('Delete');
    await expect(cpuLimit(game)).toHaveValue('');
    await game.keyboard.press('Tab');
    await expect(cpuLimit(game)).toHaveValue('1');
    expect(await cpuLimitInFile(game)).toBe('1');
    await expect(toast(game)).toHaveCount(0);
  });

  test(`a good number right after unreadable text is accepted in the ${id} window`, async ({ game }) => {
    await selectCpuLimit(game, id);
    await game.keyboard.type('1e');
    await game.keyboard.press('Tab');
    await expect(toast(game)).toHaveText(REFUSED);
    await cpuLimit(game).fill('16');
    await cpuLimit(game).press('Tab');
    await expect.poll(() => cpuLimitInFile(game)).toBe('16');
    await expect(cpuLimit(game)).toHaveValue('16');
    await expect(toast(game), 'only the unreadable text has a message').toHaveCount(1);
  });

  test(`older save: unreadable text in an empty box of the ${id} window does not change the file`, async ({ game }) => {
    await startEra1(game);
    const fileText = () => game.evaluate((file) => window.AIPE.State.get().world.workingFiles[file], DEPLOYMENT);
    await game.evaluate((file) => {
      const { world } = window.AIPE.State.get();
      world.workingFiles[file] = window.AIPE.WorldSim.setKeyInFile(world.workingFiles[file], 'cpu_limit_cores', '');
    }, DEPLOYMENT);
    const before = await fileText();
    await openWindow(game, id);
    if (id === 'desk') await game.locator(`[data-action="world-file-tab"][data-file="${DEPLOYMENT}"]`).click();
    await expect(cpuLimit(game)).toHaveValue('');
    await cpuLimit(game).focus();
    await game.keyboard.type('1e');
    expect(await isUnreadable(game)).toBe(true);
    await game.keyboard.press('Tab');
    // No message: for the browser the box was empty and still is, so it reports no change.
    expect(await fileText()).toBe(before);
  });

  test(`a good number right after a refused one is accepted in the ${id} window`, async ({ game }) => {
    await selectCpuLimit(game, id);
    await game.keyboard.type('99');
    await game.keyboard.press('Tab');
    await expect(cpuLimit(game)).toHaveValue('1');
    await cpuLimit(game).fill('16');
    await cpuLimit(game).press('Tab');
    await expect.poll(() => cpuLimitInFile(game)).toBe('16');
    await expect(cpuLimit(game)).toHaveValue('16');
    await expect(toast(game), 'only the refused number has a message').toHaveCount(1);
  });

  test(`refused after a redraw: a number typed before an alert in the ${id} window`, async ({ game }) => {
    await selectCpuLimit(game, id);
    await game.keyboard.type('99');
    await game.evaluate(() => window.AIPE.WorldView.renderStationOnly());
    await expect(cpuLimit(game)).toHaveValue('99');
    await game.keyboard.press('Tab');
    await expect(toast(game)).toHaveText(REFUSED);
    await expect(cpuLimit(game)).toHaveValue('1');
    expect(await cpuLimitInFile(game)).toBe('1');
  });

  test(`click: Back to Floor closes the ${id} window right after a refused number, and the message stays`, async ({ game }) => {
    await selectCpuLimit(game, id);
    await game.keyboard.type('99');
    await backToFloor(game).click();
    await expect(backToFloor(game)).toHaveCount(0);
    await expect(toast(game)).toHaveText(REFUSED);
    expect(await cpuLimitInFile(game)).toBe('1');
  });

  test(`older save: a bad number stays in the ${id} window until the player changes it`, async ({ game }) => {
    await startEra1(game);
    await game.evaluate((file) => {
      const { world } = window.AIPE.State.get();
      world.workingFiles[file] = window.AIPE.WorldSim.setKeyInFile(world.workingFiles[file], 'cpu_limit_cores', '99');
    }, DEPLOYMENT);
    await openWindow(game, id);
    if (id === 'desk') await game.locator(`[data-action="world-file-tab"][data-file="${DEPLOYMENT}"]`).click();
    await expect(cpuLimit(game)).toHaveValue('99');
    await cpuLimit(game).focus();
    await game.keyboard.press('Tab');
    expect(await cpuLimitInFile(game), 'only looking at it changes nothing').toBe('99');
    await cpuLimit(game).fill('4');
    await cpuLimit(game).press('Tab');
    await expect.poll(() => cpuLimitInFile(game)).toBe('4');
    await expect(toast(game)).toHaveCount(0);
  });
}

test('command line: set prints why a number is refused, and the file card keeps the old one', async ({ game }) => {
  await selectCpuLimit(game, 'desk');
  await commandLine(game).fill(`set ${DEPLOYMENT} cpu_limit_cores 99`);
  await commandLine(game).press('Enter');
  await expect(game.locator('#world-shell-log')).toContainText(`set: ${REFUSED}`);
  await expect(cpuLimit(game)).toHaveValue('1');
});
