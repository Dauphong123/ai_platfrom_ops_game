import { expect, test as base } from '@playwright/test';
import { watchPage } from './watch-page.mjs';

const GAME_URL = new URL('../../index.html', import.meta.url).href;
const MIN_FLOOR_COLOURS = 5000; // about 39,000 when drawn

// Opens the game with an empty save, and fails the test if anything went wrong on the page.
const test = base.extend({
  game: async ({ page }, use) => {
    const problems = await watchPage(page);
    await page.goto(GAME_URL);
    await use(page);
    expect(problems, 'problems on the page').toEqual([]);
  }
});

const newGameButton = (game) => game.getByRole('button', { name: 'New Game' });
const floor = (game) => game.getByLabel('Interactive Kestrel AI Office Floor');
const phone = (game) => game.getByRole('dialog', { name: 'Engineer Smartphone' });
const playerPosition = (game) => game.evaluate(() => ({ ...window.AIPE.State.get().world.playerPos }));

async function startEra0(game) {
  await newGameButton(game).click();
  await game.getByRole('button', { name: 'Skip to Era 0' }).click();
  await expect(floor(game)).toBeVisible();
}

// Counts the colours in the top half of the Floor, where no dialog covers it. This uses a screenshot
// because Chrome does not let a page opened from disk read back a canvas that shows image files.
async function floorColours(game) {
  const { x, y, width, height } = await floor(game).boundingBox();
  const png = await game.screenshot({ clip: { x, y, width, height: height / 2 } });
  return game.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const copy = document.createElement('canvas');
    copy.width = image.width;
    copy.height = image.height;
    const ctx = copy.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, copy.width, copy.height);
    return new Set(new Uint32Array(data.buffer)).size;
  }, png.toString('base64'));
}

test('New Game shows the Primers, and Skip to Era 0 shows the Floor', async ({ game }) => {
  await newGameButton(game).click();
  await expect(game.getByRole('heading', { name: 'Learn the Basics' })).toBeVisible();
  await game.getByRole('button', { name: 'Skip to Era 0' }).click();
  await expect(floor(game)).toBeVisible();
  await expect(game.locator('#hud-era')).toContainText('GROUND ZERO');
  await expect(game.getByRole('heading', { name: 'Learn the Basics' })).toBeHidden();
});

test('a Primer explains a wrong command, accepts the right one and keeps the progress', async ({ game }) => {
  const doneTasks = game.locator('#view-basics li.is-done');
  const command = game.getByLabel('Type a command');

  await newGameButton(game).click();
  await game.getByRole('button', { name: 'Start', exact: true }).first().click();
  await game.getByRole('button', { name: 'Practice', exact: true }).click();

  await command.fill('make me a sandwich');
  await command.press('Enter');
  await expect(game.locator('#basics-log')).toContainText('make me a sandwich');
  await expect(game.locator('#basics-log p')).toContainText(/(\w+\W+){5}/); // a sentence, not just some text
  await expect(doneTasks).toHaveCount(0);

  await command.fill('pwd');
  await command.press('Enter');
  await expect(game.locator('#basics-log')).toContainText('/home/you');
  await expect(doneTasks).toHaveCount(1);

  await game.reload();
  await newGameButton(game).click();
  await game.getByRole('button', { name: 'Continue: task 2' }).click();
  await expect(doneTasks).toHaveCount(1);
});

test('the Floor is drawn, and W, A, S and D walk the right way', async ({ game }) => {
  await startEra0(game);

  await expect.poll(() => floorColours(game), 'the Floor is not blank').toBeGreaterThan(MIN_FLOOR_COLOURS);

  // From the start position: right and down first, so there is room to walk back.
  for (const [key, axis, direction] of [['d', 'x', 1], ['s', 'y', 1], ['a', 'x', -1], ['w', 'y', -1]]) {
    const otherAxis = axis === 'x' ? 'y' : 'x';
    const before = await playerPosition(game);
    await game.keyboard.down(key);
    await expect.poll(
      async () => ((await playerPosition(game))[axis] - before[axis]) * direction,
      `${key.toUpperCase()} moves the player`
    ).toBeGreaterThan(20);
    await game.keyboard.up(key);
    const after = await playerPosition(game);
    expect(after[otherAxis], `${key.toUpperCase()} walks in a straight line`).toBeCloseTo(before[otherAxis]);
  }
});

test('P opens and closes the Phone, and an app opens from it', async ({ game }) => {
  await startEra0(game);
  await expect(phone(game)).toBeHidden();

  await game.keyboard.press('p');
  await expect(phone(game)).toBeVisible();
  await phone(game).getByLabel('Phone Apps').getByRole('button', { name: 'Floor Map' }).click();
  await expect(phone(game).getByRole('button', { name: 'Home', exact: true })).toBeVisible();
  await expect(phone(game).getByLabel('Phone Apps')).toBeHidden();

  await game.keyboard.press('p');
  await expect(phone(game)).toBeHidden();
});
