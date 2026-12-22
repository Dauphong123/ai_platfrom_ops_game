import { expect, test as base } from '@playwright/test';
import { watchPage } from './watch-page.mjs';

const GAME_URL = new URL('../../index.html', import.meta.url).href;

// Opens the game with an empty save, and fails the test if anything went wrong on the page.
export const test = base.extend({
  game: async ({ page }, use) => {
    const problems = await watchPage(page);
    await page.goto(GAME_URL);
    await use(page);
    expect(problems, 'problems on the page').toEqual([]);
  }
});

export { expect };

export const newGameButton = (game) => game.getByRole('button', { name: 'New Game' });
export const floor = (game) => game.getByLabel('Interactive Kestrel AI Office Floor');
export const playerPosition = (game) => game.evaluate(() => ({ ...window.AIPE.State.get().world.playerPos }));

// In a small window the button is inside the Era banner, which starts closed.
export async function skipToEra1(game) {
  const openBanner = game.getByTitle('Expand Objective Panel');
  if (await openBanner.isVisible()) await openBanner.click();
  await game.getByRole('button', { name: 'Skip to Era 1' }).first().click();
}

export async function startEra0(game) {
  await newGameButton(game).click();
  await game.getByRole('button', { name: 'Skip to Era 0' }).click();
  await expect(floor(game)).toBeVisible();
}
