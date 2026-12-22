import { expect, floor, startEra0, test } from './game-page.mjs';

const dialog = (game) => game.locator('.s0-story-beat');
const nextButton = (game) => dialog(game).getByRole('button', { name: 'Next' });

// Where the player's character and name tag are on the screen, and where the dialog and Floor are.
// The character is about 32 above its position, the name tag about 35 below, on a 960 x 580 Floor.
async function layout(game) {
  return game.evaluate(() => {
    const { x, y } = window.AIPE.State.get().world.playerPos;
    const box = (element) => {
      const { left, top, right, bottom } = element.getBoundingClientRect();
      return { left, top, right, bottom };
    };
    const floorBox = box(document.getElementById('floor-canvas'));
    const scaleX = (floorBox.right - floorBox.left) / 960;
    const scaleY = (floorBox.bottom - floorBox.top) / 580;
    return {
      floor: floorBox,
      dialog: box(document.querySelector('.s0-story-beat')),
      player: {
        left: floorBox.left + (x - 23) * scaleX,
        right: floorBox.left + (x + 23) * scaleX,
        top: floorBox.top + (y - 32) * scaleY,
        bottom: floorBox.top + (y + 35) * scaleY
      }
    };
  });
}

const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

async function coversPlayer(game) {
  const { dialog: dialogBox, player } = await layout(game);
  return overlaps(dialogBox, player);
}

async function side(game) {
  const { dialog: d, floor: f } = await layout(game);
  return (d.top + d.bottom) / 2 < (f.top + f.bottom) / 2 ? 'top' : 'bottom';
}

const movePlayerTo = (game, x, y) => game.evaluate((position) => {
  Object.assign(window.AIPE.State.get().world.playerPos, position);
}, { x, y });

for (const [width, height] of [[1280, 800], [1366, 768]]) {
  test.describe(`${width} x ${height}`, () => {
    test.use({ viewport: { width, height } });

    test('the opening dialog does not hide the player', async ({ game }) => {
      await startEra0(game);
      await expect(dialog(game)).toBeVisible();
      await expect.poll(() => coversPlayer(game)).toBe(false);
      await expect(dialog(game)).toBeInViewport({ ratio: 1 });
    });
  });
}

test('the dialog moves out of the way of a walking player, then stays put', async ({ game }) => {
  await startEra0(game);
  await expect.poll(() => side(game)).toBe('top');

  await game.keyboard.down('w');
  await expect.poll(() => side(game), 'moves down when the player reaches it').toBe('bottom');
  await game.keyboard.up('w');
  expect(await coversPlayer(game)).toBe(false);

  await movePlayerTo(game, 296, 300);
  await game.waitForTimeout(200); // about 12 frames in which it must not move back
  expect(await side(game), 'stays while the player is clear of it').toBe('bottom');

  await game.keyboard.down('s');
  await expect.poll(() => side(game), 'moves up when the player reaches it').toBe('top');
  await game.keyboard.up('s');
  expect(await coversPlayer(game)).toBe(false);
});

test('a dialog at the top does not cover the collapsed Missions bar', async ({ game }) => {
  await startEra0(game);
  await game.getByTitle('Minimize Missions').click();
  await expect.poll(() => side(game)).toBe('top');
  const bar = await game.getByLabel('Mission List').boundingBox();
  await expect.poll(async () => (await layout(game)).dialog.top).toBeGreaterThanOrEqual(bar.y + bar.height);
  expect(await coversPlayer(game)).toBe(false);
});

test('Next and Skip work while the dialog is at the top', async ({ game }) => {
  await startEra0(game);
  await expect.poll(() => side(game)).toBe('top');
  await expect(dialog(game)).toContainText('(1/3)');
  await nextButton(game).click();
  await expect(dialog(game)).toContainText('(2/3)');
  await expect.poll(() => coversPlayer(game)).toBe(false);
  await dialog(game).getByRole('button', { name: 'Skip' }).click();
  await expect(dialog(game)).toBeHidden();
});

test('an Era arrival dialog and a teammate dialog do not hide the player', async ({ game }) => {
  await startEra0(game);
  await game.getByRole('button', { name: 'Skip to Era 1' }).first().click();
  await expect(floor(game)).toBeVisible();
  await expect(dialog(game)).toContainText('ERA 1');
  await movePlayerTo(game, 296, 470);
  await expect.poll(() => coversPlayer(game)).toBe(false);

  await game.evaluate(() => window.AIPE.WorldView.handleNpcProactiveTalk({ npcId: 'maya', reason: 'latency is up' }));
  await expect(dialog(game).getByRole('button', { name: 'I am On It' })).toBeVisible();
  await expect.poll(() => coversPlayer(game)).toBe(false);
  await movePlayerTo(game, 296, 150);
  await expect.poll(() => coversPlayer(game)).toBe(false);
});

async function screenBox(locator) {
  const { x, y, width, height } = await locator.boundingBox();
  return { left: x, top: y, right: x + width, bottom: y + height };
}

// The dialog, the Floor and everything the dialog must not touch, on a Floor too short for both.
async function expectDialogBelowFloor(game) {
  await expect.poll(async () => {
    const { dialog: d, floor: f } = await layout(game);
    return d.top >= f.bottom;
  }, 'the dialog is below the Floor').toBe(true);
  await expect(dialog(game)).toBeInViewport({ ratio: 1 });
  const { dialog: d, floor: f } = await layout(game);
  expect(f.bottom - f.top, 'the Floor is still usable').toBeGreaterThanOrEqual(90);
  const missions = game.getByLabel('Mission List');
  const phoneButton = await screenBox(game.locator('.phone-fab'));
  expect(overlaps(d, await screenBox(missions)), 'Missions is clear of the dialog').toBe(false);
  expect(overlaps(d, phoneButton), 'the Phone button is clear of the dialog').toBe(false);
  for (const button of await missions.locator('.mission-rail-head').getByRole('button').all()) {
    expect(overlaps(phoneButton, await screenBox(button)), 'the Phone button is clear of the Missions buttons').toBe(false);
  }
}

for (const [width, height] of [[390, 844], [900, 700], [1280, 500]]) {
  test.describe(`${width} x ${height}`, () => {
    test.use({ viewport: { width, height } });

    test('the whole dialog is below the Floor, and every line can be read', async ({ game }) => {
      await startEra0(game);
      for (const count of ['(1/3)', '(2/3)', '(3/3)']) {
        await expect(dialog(game)).toContainText(count);
        await expectDialogBelowFloor(game);
        await game.waitForTimeout(200); // about 12 frames in which it must not move
        await expectDialogBelowFloor(game);
        const hiddenText = await dialog(game).locator('.s0-story-copy').evaluate((copy) => copy.scrollHeight - copy.clientHeight);
        expect(hiddenText, 'no text is cut off').toBeLessThanOrEqual(1);
        if (count !== '(3/3)') await nextButton(game).click();
      }
    });
  });
}

test('the dialog goes below the Floor when the window shrinks, and back when it grows', async ({ game }) => {
  await startEra0(game);
  await expect.poll(() => side(game)).toBe('top');
  await game.setViewportSize({ width: 390, height: 844 });
  await expectDialogBelowFloor(game);
  await game.setViewportSize({ width: 1280, height: 800 });
  await expect.poll(async () => {
    const { dialog: d, floor: f } = await layout(game);
    return d.top >= f.top && d.bottom <= f.bottom;
  }, 'the dialog is on the Floor again').toBe(true);
  await expect.poll(() => coversPlayer(game)).toBe(false);
});

test('closing a dialog below the Floor gives Missions its space back', async ({ game }) => {
  await game.setViewportSize({ width: 390, height: 844 });
  await startEra0(game);
  await expectDialogBelowFloor(game);
  const missionsHeight = async () => (await game.getByLabel('Mission List').boundingBox()).height;
  const before = await missionsHeight();
  await dialog(game).getByRole('button', { name: 'Skip' }).click();
  await expect(dialog(game)).toBeHidden();
  await expect.poll(missionsHeight).toBeGreaterThan(before);
});

test('every Era arrival line can be read in full in a phone-sized window', async ({ game }) => {
  await game.setViewportSize({ width: 390, height: 844 });
  await startEra0(game);
  await game.getByRole('button', { name: 'Skip to Era 1' }).first().click();
  await expect(dialog(game)).toContainText('ERA 1');

  const cutOff = await game.evaluate(async () => {
    const { AIPE } = window;
    const { world } = AIPE.State.get();
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const found = [];
    for (const [eraIdx, era] of AIPE.WORLD_ERAS.entries()) {
      for (const line of (eraIdx && era.chapterIntro?.arrivalLines || []).keys()) {
        Object.assign(world, { eraIdx, eraArrivalBeat: eraIdx, eraArrivalLine: line });
        AIPE.WorldView.renderStage0StoryBeat();
        for (let frame = 0; frame < 4; frame += 1) await nextFrame();
        const copy = document.querySelector('.s0-story-copy');
        const hidden = copy.scrollHeight - copy.clientHeight;
        if (hidden > 1) found.push(`Era ${eraIdx} line ${line + 1}: ${hidden}px`);
      }
    }
    return found;
  });
  expect(cutOff).toEqual([]);
});

test('an alert too long for the window scrolls, shows that there is more, and keeps its buttons', async ({ game }) => {
  await game.setViewportSize({ width: 390, height: 844 });
  await startEra0(game);
  await game.getByRole('button', { name: 'Skip to Era 1' }).first().click();
  await game.evaluate(() => {
    window.AIPE.State.get().world.proactiveDialog = { npcId: 'maya', speakerName: 'Maya Lin', text: 'The gateway is dropping requests. '.repeat(27) };
    window.AIPE.WorldView.renderStage0StoryBeat();
  });
  await expectDialogBelowFloor(game);
  for (const button of await dialog(game).getByRole('button').all()) await expect(button).toBeInViewport({ ratio: 1 });

  const copy = dialog(game).locator('.s0-story-copy');
  const moreBelow = () => copy.evaluate((element) => element.classList.contains('has-more'));
  await expect.poll(moreBelow, 'shows that there is more text').toBe(true);
  await copy.hover();
  await game.mouse.wheel(0, 5000);
  await expect.poll(moreBelow, 'the hint goes away at the end').toBe(false);
});
