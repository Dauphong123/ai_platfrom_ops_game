import { expect, floor, playerPosition, skipToEra1, startEra0, test } from './game-page.mjs';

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
const NARROW_LAPTOPS = [961, 1024, 1200, 1279].map((width) => ({ width, height: 768 }));
const sizeName = ({ width, height }) => `${width} x ${height}`;

for (const viewport of [PHONE, SMALL_PHONE, PHONE_SIDEWAYS, TABLET, ...NARROW_LAPTOPS]) {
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

const missions = (game) => game.getByLabel('Mission List');
const NARROW_DESKTOP = { width: 900, height: 700 };
const FLOOR_SHAPE = 960 / 580;

async function expectFloorInTrueShape(game) {
  await expect.poll(async () => {
    const { width, height } = await floor(game).boundingBox();
    return Math.abs(width / height / FLOOR_SHAPE - 1);
  }, 'the Floor is not squashed or stretched').toBeLessThanOrEqual(0.02);
  await expect(floor(game)).toBeInViewport({ ratio: 0.99 });
}

async function overlap(first, second) {
  const a = await first.boundingBox();
  const b = await second.boundingBox();
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

const scrollsSideways = (game) => game.evaluate(() => {
  const page = document.scrollingElement;
  return page.scrollWidth > page.clientWidth;
});

for (const viewport of [PHONE, SMALL_PHONE, TABLET]) {
  test.describe(`Floor at ${sizeName(viewport)}`, () => {
    test.use({ viewport, hasTouch: true });

    test('is full width in its true shape, with Missions below it', async ({ game }) => {
      await startEra0(game);
      await expectFloorInTrueShape(game); // with a dialog open
      await skipDialog(game);
      await expectFloorInTrueShape(game);
      const floorBox = await floor(game).boundingBox();
      expect(floorBox.width).toBeGreaterThanOrEqual(viewport.width - 1);
      const missionsBox = await missions(game).boundingBox();
      expect(missionsBox.y).toBeGreaterThanOrEqual(floorBox.y + floorBox.height - 1);
      expect(missionsBox.y + missionsBox.height, 'Missions uses the rest of the window').toBeGreaterThanOrEqual(viewport.height - 1);
      expect(await scrollsSideways(game)).toBe(false);
    });

    test('walks to where the player taps', async ({ game }) => {
      await startEra0(game);
      await skipDialog(game);
      const { x, y, width, height } = await floor(game).boundingBox();
      const before = await playerPosition(game);
      await game.touchscreen.tap(x + width / 2, y + height * 0.8);
      await expect.poll(async () => (await playerPosition(game)).x - before.x).toBeGreaterThan(100);
    });
  });
}

test.describe(`Floor at ${sizeName(PHONE_SIDEWAYS)}`, () => {
  test.use({ viewport: PHONE_SIDEWAYS });

  test('fills the height in its true shape, with Missions collapsed', async ({ game }) => {
    await startEra0(game);
    await skipDialog(game);
    await expectFloorInTrueShape(game);
    const { y, height } = await floor(game).boundingBox();
    expect(y + height, 'reaches the bottom of the window').toBeGreaterThanOrEqual(PHONE_SIDEWAYS.height - 1);
    expect(height).toBeGreaterThanOrEqual(290);
    expect(await overlap(missions(game), floor(game)), 'Missions is beside the Floor').toBe(false);
    expect(await scrollsSideways(game)).toBe(false);

    const card = missions(game).getByText('Set up Git & Makefile');
    await expect(card).toBeHidden();
    await missions(game).getByTitle('Expand Missions').click();
    await expect(card).toBeInViewport();
    await expectFloorInTrueShape(game);
  });
});

test.describe('turning a phone', () => {
  test.use({ viewport: PHONE });

  test('collapses Missions sideways and opens it again upright', async ({ game }) => {
    await startEra0(game);
    await skipDialog(game);
    await expect(missions(game).getByTitle('Minimize Missions')).toBeVisible();
    await game.setViewportSize(PHONE_SIDEWAYS);
    await expect(missions(game).getByTitle('Expand Missions')).toBeVisible();
    await game.setViewportSize(PHONE);
    await expect(missions(game).getByTitle('Minimize Missions')).toBeVisible();
  });
});

test.describe(`Floor at ${sizeName(NARROW_DESKTOP)}`, () => {
  test.use({ viewport: NARROW_DESKTOP });

  test('leaves room for Missions when the window is wide but not tall', async ({ game }) => {
    await startEra0(game);
    await skipDialog(game);
    await expectFloorInTrueShape(game);
    expect((await missions(game).boundingBox()).height).toBeGreaterThanOrEqual(150);
  });
});

const phoneButton = (game) => game.getByRole('button', { name: 'Toggle Engineer Phone' });

for (const viewport of [PHONE, SMALL_PHONE, PHONE_SIDEWAYS, TABLET]) {
  test.describe(`Phone button at ${sizeName(viewport)}`, () => {
    test.use({ viewport });

    test('is round, shows the alert count and covers no buttons', async ({ game }) => {
      await startEra0(game);
      for (const button of await game.locator('.s0-story-actions').getByRole('button').all()) {
        await expect.poll(() => overlap(phoneButton(game), button), 'clear of the dialog buttons').toBe(false);
      }
      await skipDialog(game);
      const { width, height } = await phoneButton(game).boundingBox();
      expect(width).toBe(height);
      expect(width, 'big enough to tap').toBeGreaterThanOrEqual(44);
      expect(width).toBeLessThanOrEqual(60);
      await expect(phoneButton(game).locator('.phone-badge')).toHaveText('1');
      await expect(phoneButton(game).locator('.phone-badge')).toBeInViewport({ ratio: 1 });

      if (viewport === PHONE_SIDEWAYS) await missions(game).getByTitle('Expand Missions').click();
      const lastButton = missions(game).getByRole('button').last();
      await missions(game).evaluate((list) => list.scrollTo(0, list.scrollHeight));
      await expect(lastButton).toBeInViewport({ ratio: 1 });
      expect(await overlap(phoneButton(game), missions(game).locator('.mission-rail-body')), 'the last Mission scrolls clear of it').toBe(false);

      await phoneButton(game).click();
      await expect(game.getByLabel('Phone Apps')).toBeVisible();
    });
  });
}

async function showAlert(game, sentences) {
  await startEra0(game);
  await skipToEra1(game);
  await game.evaluate((count) => {
    window.AIPE.State.get().world.proactiveDialog = { npcId: 'maya', speakerName: 'Maya Lin', text: 'The gateway is dropping requests. '.repeat(count) };
    window.AIPE.WorldView.renderStage0StoryBeat();
  }, sentences);
  await expect(game.locator('.s0-story-copy')).toContainText('dropping requests');
}

for (const viewport of [SMALL_PHONE, PHONE, { width: 412, height: 915 }]) {
  test.describe(`a teammate alert at ${sizeName(viewport)}`, () => {
    test.use({ viewport });

    test('leaves the Floor full width, however long it is', async ({ game }) => {
      await showAlert(game, 15);
      await expectFloorInTrueShape(game);
      await expect.poll(async () => (await floor(game).boundingBox()).width).toBeGreaterThanOrEqual(viewport.width - 1);
    });

    test('keeps its buttons clear of the open Era banner', async ({ game }) => {
      await showAlert(game, 5);
      if (await openBanner(game).isVisible()) await openBanner(game).click();
      await banner(game).getByRole('button', { name: /Steps Checklist/ }).click();
      const buttons = await game.locator('.s0-story-actions').getByRole('button').all();
      expect(buttons.length).toBeGreaterThan(0);
      for (const button of buttons) {
        await expect(button).toBeInViewport({ ratio: 1 });
        expect(await overlap(banner(game).locator('.floor-hud-pill'), button)).toBe(false);
      }
    });
  });
}

for (const viewport of [PHONE, PHONE_SIDEWAYS, NARROW_DESKTOP, { width: 820, height: 1180 }]) {
  test.describe(`Era banner and dialog at ${sizeName(viewport)}`, () => {
    test.use({ viewport });

    test('can both be used while both are open', async ({ game }) => {
      await showAlert(game, 3);
      if (await openBanner(game).isVisible()) await openBanner(game).click();
      await banner(game).getByRole('button', { name: /Steps Checklist/ }).click();
      for (const button of await game.locator('.s0-story-actions').getByRole('button').all()) {
        const { width, height } = await button.boundingBox();
        for (const y of [3, height - 3]) await button.click({ trial: true, position: { x: width / 2, y } });
      }
      await closeBanner(game).click();
      await expect(openBanner(game)).toBeVisible();
    });
  });
}

test.describe('a desktop window', () => {
  test.use({ viewport: DESKTOP });

  test('the top bar shows everything, without More', async ({ game }) => {
    await startEra0(game);
    await expect(game.locator('#btn-hud-more')).toBeHidden();
    for (const id of [...ALWAYS_SHOWN, ...BEHIND_MORE]) await expect(game.locator(id)).toBeInViewport({ ratio: 1 });
  });

  test('Missions is beside the Floor, and the Floor fills the rest', async ({ game }) => {
    await startEra0(game);
    const floorBox = await floor(game).boundingBox();
    const missionsBox = await missions(game).boundingBox();
    expect(missionsBox.x).toBe(0);
    expect(Math.abs(missionsBox.x + missionsBox.width - floorBox.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(floorBox.x + floorBox.width - DESKTOP.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(floorBox.y + floorBox.height - DESKTOP.height)).toBeLessThanOrEqual(1);
  });
});

for (const viewport of [{ width: 740, height: 360 }, { width: 667, height: 375 }, { width: 640, height: 360 }, { width: 568, height: 320 }]) {
  test.describe(`Missions on a small sideways phone, ${sizeName(viewport)}`, () => {
    test.use({ viewport });

    test('the collapsed bar fits beside the Floor and still opens', async ({ game }) => {
      await startEra0(game);
      await skipDialog(game);
      await game.evaluate(() => { // the longest numbers the bar can show
        const { world } = window.AIPE.State.get();
        world.eraIdx = 7;
        world.eraArrivalBeat = null;
        window.AIPE.WorldView.render();
      });
      await expectFloorInTrueShape(game);
      expect(await overlap(missions(game), floor(game)), 'Missions is beside the Floor').toBe(false);
      await expect(missions(game)).toBeInViewport({ ratio: 1 });
      await expect(missions(game).getByText('MISSIONS', { exact: true })).toBeInViewport({ ratio: 1 });
      const contentFits = await missions(game).evaluate((bar) => bar.scrollWidth <= bar.clientWidth);
      expect(contentFits, 'nothing sticks out of the bar').toBe(true);
      for (const button of await missions(game).locator('.mission-rail-head').getByRole('button').all()) await button.click({ trial: true });

      await missions(game).getByTitle('Expand Missions').click();
      await expect(missions(game).getByTitle('Minimize Missions')).toBeVisible();
    });
  });
}
