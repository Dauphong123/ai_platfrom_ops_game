import { expect, floor, startEra0, test } from './game-page.mjs';

const topBar = (game) => game.getByRole('banner');
const moreButton = (game) => topBar(game).getByRole('button', { name: 'More' });
const pauseButton = (game) => topBar(game).getByTitle('Pause or resume live simulation');
const ALWAYS_SHOWN = ['#hud-era', '#hud-budget', '#hud-burn-badge', '#hud-clock'];
const BEHIND_MORE = ['#hud-rank', '#hud-ttft', '#hud-spend', '#hud-xp', '#hud-trust', '#btn-title-menu', '#btn-keybinds', '#btn-theme', '#btn-sound'];

const PHONE = { width: 390, height: 844 };
const SMALL_PHONE = { width: 360, height: 640 };
const PHONE_SIDEWAYS = { width: 844, height: 390 };
const TABLET = { width: 768, height: 1024 };
const DESKTOP = { width: 1280, height: 800 };
const sizeName = ({ width, height }) => `${width} x ${height}`;

for (const viewport of [PHONE, SMALL_PHONE, PHONE_SIDEWAYS, TABLET]) {
  test.describe(sizeName(viewport), () => {
    test.use({ viewport });

    test('the top bar is one row, and More shows the rest', async ({ game }) => {
      await startEra0(game);
      expect((await topBar(game).boundingBox()).height, 'one row').toBeLessThanOrEqual(56);
      for (const id of ALWAYS_SHOWN) await expect(game.locator(id)).toBeInViewport({ ratio: 1 });
      for (const id of BEHIND_MORE) await expect(game.locator(id)).toBeHidden();
      const eraNumberFits = await game.locator('#hud-era').evaluate((era) => {
        const range = document.createRange();
        range.setStart(era.firstChild, 0);
        range.setEnd(era.firstChild, 'ERA 0 / 7'.length);
        return range.getBoundingClientRect().right <= era.getBoundingClientRect().right + 1;
      });
      expect(eraNumberFits, 'the Era number is not cut off').toBe(true);

      const heightBefore = (await topBar(game).boundingBox()).height;
      await moreButton(game).click();
      await expect(moreButton(game)).toHaveAttribute('aria-expanded', 'true');
      for (const id of BEHIND_MORE) await expect(game.locator(id)).toBeInViewport({ ratio: 1 });
      expect((await topBar(game).boundingBox()).height, 'More opens over the game').toBe(heightBefore);

      await moreButton(game).click();
      await expect(moreButton(game)).toHaveAttribute('aria-expanded', 'false');
      for (const id of BEHIND_MORE) await expect(game.locator(id)).toBeHidden();
    });
  });
}

test.describe('More on a phone', () => {
  test.use({ viewport: PHONE });

  test('the pause button and every control in More work', async ({ game }) => {
    await startEra0(game);
    await pauseButton(game).click();
    await expect(pauseButton(game)).toHaveText('PAUSED');
    await pauseButton(game).click();

    await moreButton(game).click();
    const theme = () => game.evaluate(() => document.documentElement.dataset.theme);
    const before = await theme();
    await game.locator('#btn-theme').click();
    await expect.poll(theme).not.toBe(before);

    await game.locator('#btn-sound').click();
    await expect(game.getByRole('button', { name: 'Mute Audio' })).toBeInViewport({ ratio: 1 });
    await game.getByRole('button', { name: 'Mute Audio' }).click();
    await expect.poll(() => game.evaluate(() => window.AIPE.State.get().prefs.sound)).toBe(false);

    await game.locator('#btn-keybinds').click();
    await expect(game.getByRole('dialog', { name: 'Keyboard Controls & Keybinds' })).toBeVisible();
    await game.getByRole('button', { name: /Close \(Esc\)/ }).click();

    await moreButton(game).click();
    await game.locator('#btn-title-menu').click();
    await expect(game.getByRole('button', { name: 'New Game' })).toBeVisible();
  });

  test('More closes with Esc and with a tap outside it', async ({ game }) => {
    await startEra0(game);
    await moreButton(game).click();
    await game.keyboard.press('Escape');
    await expect(moreButton(game)).toHaveAttribute('aria-expanded', 'false');
    await expect(game.locator('#world-pause-host'), 'Esc only closed More').toBeHidden();

    await moreButton(game).click();
    await game.getByLabel('Mission List').getByText('MISSIONS', { exact: true }).click();
    await expect(moreButton(game)).toHaveAttribute('aria-expanded', 'false');
  });
});

const banner = (game) => game.locator('#world-brief-host');
const openBanner = (game) => banner(game).getByTitle('Expand Objective Panel');
const closeBanner = (game) => banner(game).getByTitle('Minimize Objective Panel');
const skipDialog = (game) => game.locator('.s0-story-beat').getByRole('button', { name: 'Skip' }).click();
const redrawScreen = (game) => game.evaluate(() => {
  window.AIPE.WorldView.render();
  window.AIPE.WorldView.renderFloorHudPill();
});

for (const viewport of [PHONE, SMALL_PHONE, TABLET]) {
  test.describe(`Era banner at ${sizeName(viewport)}`, () => {
    test.use({ viewport });

    test('is one line, and opens over the Floor', async ({ game }) => {
      await startEra0(game);
      await skipDialog(game);
      await expect(banner(game)).toContainText('GROUND ZERO');
      expect((await banner(game).boundingBox()).height, 'one line').toBeLessThanOrEqual(48);
      const mission = banner(game).getByText('Type real commands');
      await expect(mission).toBeHidden();
      const floorBefore = await floor(game).boundingBox();

      await banner(game).getByText('GROUND ZERO').click({ force: true }); // anywhere on the line opens it
      await expect(mission).toBeInViewport({ ratio: 1 });
      await expect(banner(game).getByRole('button', { name: 'Skip to Era 1' })).toBeInViewport({ ratio: 1 });
      expect(await floor(game).boundingBox(), 'the Floor keeps its size and place').toEqual(floorBefore);

      await redrawScreen(game);
      await expect(mission, 'stays open when the screen updates').toBeVisible();
      await closeBanner(game).click();
      await expect(mission).toBeHidden();
      await redrawScreen(game);
      await expect(mission, 'stays closed when the screen updates').toBeHidden();
    });
  });
}

test('the Era banner follows the window size until the player chooses', async ({ game }) => {
  await startEra0(game);
  await expect(closeBanner(game), 'open in a desktop window').toBeVisible();
  await game.setViewportSize(PHONE);
  await expect(openBanner(game), 'one line in a phone-sized window').toBeVisible();
  await game.setViewportSize(DESKTOP);
  await expect(closeBanner(game)).toBeVisible();

  await closeBanner(game).click();
  await game.setViewportSize(PHONE);
  await game.setViewportSize(DESKTOP);
  await expect(openBanner(game), 'the choice is kept').toBeVisible();
});

test.describe('a desktop window', () => {
  test.use({ viewport: DESKTOP });

  test('the top bar shows everything, without More', async ({ game }) => {
    await startEra0(game);
    await expect(game.locator('#btn-hud-more')).toBeHidden();
    for (const id of [...ALWAYS_SHOWN, ...BEHIND_MORE]) await expect(game.locator(id)).toBeInViewport({ ratio: 1 });
  });
});
