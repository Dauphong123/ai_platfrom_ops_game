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

export const startEra1 = async (game) => {
  await startEra0(game);
  await skipToEra1(game);
};

export const commandLine = (game) => game.locator('#world-shell-input');
export const backToFloor = (game) => game.getByRole('button', { name: 'Back to Floor (Esc)' });

export async function openWindow(game, id) {
  await game.evaluate((station) => window.AIPE.WorldView.openStation(station), id);
  const intro = game.locator('[data-action="world-era-intro-continue"], [data-action="world-s0-intro-continue"]');
  if (id === 'desk' || id.startsWith('s0-')) await intro.click();
}

export const DEPLOYMENT = 'platform/k8s/deployment.yaml';
export const cpuLimit = (game) => game.locator('.station-body input[data-key="cpu_limit_cores"]');
export const cpuLimitInFile = (game) => game.evaluate((file) => {
  const { world } = window.AIPE.State.get();
  return /^\s*cpu_limit_cores\s*[:=]\s*(\S+)/m.exec((world.workingFiles || world.files)[file])?.[1];
}, DEPLOYMENT);

// Opens a window with a CPU limit box, which starts at 1, and selects its number.
export async function selectCpuLimit(game, id) {
  await startEra1(game);
  await openWindow(game, id);
  if (id === 'desk') await game.locator(`[data-action="world-file-tab"][data-file="${DEPLOYMENT}"]`).click();
  await expect(cpuLimit(game)).toHaveValue('1');
  expect(await cpuLimitInFile(game)).toBe('1');
  await cpuLimit(game).focus();
  await cpuLimit(game).press('Control+A');
}

// A press by mouse or by finger, in two halves so that something can happen in between.
export const PRESS = {
  mouse: async (game, target) => {
    await target.scrollIntoViewIfNeeded();
    await target.hover();
    await game.mouse.down();
    return () => game.mouse.up();
  },
  finger: async (game, target) => {
    await target.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await target.boundingBox();
    const cdp = await game.context().newCDPSession(game);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x + width / 2, y: y + height / 2 }] });
    return () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
};
