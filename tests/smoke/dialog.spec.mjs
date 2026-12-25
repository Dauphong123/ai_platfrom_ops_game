import { expect, floor, skipToEra1, startEra0, test } from './game-page.mjs';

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

for (const [width, height] of [[1280, 800], [1366, 768], [900, 700]]) {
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
  await skipToEra1(game);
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

for (const [width, height] of [[390, 844], [1280, 500]]) {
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
  await skipToEra1(game);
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
  await skipToEra1(game);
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

const breakSomething = (game, ruleId) => game.evaluate((id) => {
  const { AIPE } = window;
  const rule = AIPE.WorldSim.getIssueRule(id);
  AIPE.WorldView.handleNpcProactiveTalk({ kind: 'regression', npcId: rule.ownerNpc, issueId: rule.id, reason: rule.title, symptom: rule.symptom, detail: rule.why, file: rule.file });
}, ruleId);

// Every problem and fault alert, with the longest player name, in the biggest and smallest usual windows.
// In two halves, because all of them in one test came close to the time limit on a busy computer.
for (const [width, height] of [[1366, 768], [390, 844]]) {
  for (const half of [1, 2]) {
    test(`every teammate alert can be read without scrolling at ${width} x ${height}, half ${half} of 2`, async ({ game }) => {
      await game.setViewportSize({ width, height });
      await startEra0(game);
      await skipToEra1(game);
      await expect(dialog(game)).toContainText('ERA 1');

      const { total, cutOff } = await game.evaluate(async (shownHalf) => {
        const { AIPE } = window;
        const { profile } = AIPE.State.get();
        profile.playerName = 'W'.repeat(24);
        const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
        const alerts = [
          ...AIPE.WorldSim.ISSUE_RULES.map((rule) => ({ kind: 'regression', npcId: rule.ownerNpc, reason: rule.title, symptom: rule.symptom, detail: rule.why, file: rule.file })),
          ...AIPE.RECURRING_FAULTS.map((fault) => ({ kind: 'fault', npcId: fault.ownerNpc, reason: fault.title, symptom: fault.symptom, detail: fault.fixHint, file: fault.fileHint }))
        ];
        const found = [];
        for (const [index, alert] of alerts.entries()) {
          if (index % 2 !== shownHalf - 1) continue;
          AIPE.WorldView.handleNpcProactiveTalk(alert);
          for (let frame = 0; frame < 2; frame += 1) await nextFrame(); // the layout is final after 1
          const copy = document.querySelector('.s0-story-copy');
          const hidden = copy.scrollHeight - copy.clientHeight;
          if (hidden > 1) found.push(`${alert.reason}: ${hidden}px`);
        }
        return { total: alerts.length, cutOff: found };
      }, half);
      expect(total).toBeGreaterThan(50);
      expect(cutOff).toEqual([]);
      await expect(dialog(game)).toBeInViewport({ ratio: 1 });
    });
  }

  test(`Why? / Reply shows the full message in the chat at ${width} x ${height}`, async ({ game }) => {
    await game.setViewportSize({ width, height });
    await startEra0(game);
    await skipToEra1(game);
    await breakSomething(game, 'e1-fd');
    await expect(dialog(game)).toContainText('your change broke something');
    await expect(dialog(game)).not.toContainText('Each SSE request holds two file descriptors');

    await dialog(game).getByRole('button', { name: 'Why? / Reply' }).click();
    const message = game.locator('#world-npc-thread').getByText('Each SSE request holds two file descriptors');
    await expect(message).toBeInViewport({ ratio: 1 });
  });
}

for (const [width, height] of [[390, 844], [844, 390]]) {
  test(`a message too tall for the chat opens at its first line at ${width} x ${height}`, async ({ game }) => {
    await game.setViewportSize({ width, height });
    await startEra0(game);
    await skipToEra1(game);
    await breakSomething(game, 'e4-euai'); // the longest message in the game
    await dialog(game).getByRole('button', { name: 'Why? / Reply' }).click();

    const sender = game.locator('#world-npc-thread .ask-msg').last().locator('strong');
    await expect(sender).toBeInViewport({ ratio: 1 });
    await game.waitForTimeout(200); // about 12 frames in which it must not scroll away
    await expect(sender).toBeInViewport({ ratio: 1 });
  });
}

for (const [width, height, ruleId] of [[390, 844, 'e4-euai'], [844, 390, 'e1-fd']]) {
  test(`the chat box stays in view while it is used at ${width} x ${height}`, async ({ game }) => {
    await game.setViewportSize({ width, height });
    await startEra0(game);
    await skipToEra1(game);
    await breakSomething(game, ruleId);
    await dialog(game).getByRole('button', { name: 'Why? / Reply' }).click();

    const box = game.getByPlaceholder(/^Ask .* about any bug/);
    const staysInView = async (when) => {
      await game.waitForTimeout(200); // about 12 frames in which it must not scroll away
      await expect(box, when).toBeInViewport({ ratio: 1 });
    };
    await box.click();
    await staysInView('after a tap');
    await box.pressSequentially('why');
    await staysInView('while typing');
  });
}

// Everything a teammate dialog covers in Eras 1-7 with the Era banner open, wherever the player stands.
function coveredByDialog(game, { checklist = false } = {}) {
  return game.evaluate(async (openChecklist) => {
    const { AIPE } = window;
    const { world } = AIPE.State.get();
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const overlap = (p, q) => p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom;
    const box = (selector) => document.querySelector(selector).getBoundingClientRect();
    const found = [];
    for (let eraIdx = 1; eraIdx <= 7; eraIdx += 1) {
      Object.assign(world, { eraIdx, eraArrivalBeat: null, proactiveDialog: { npcId: 'maya', speakerName: 'Maya Lin', text: 'The gateway is dropping requests. '.repeat(3) } });
      AIPE.WorldView.render();
      document.querySelector('[title="Expand Objective Panel"]')?.click();
      if (openChecklist && !document.querySelector('#world-brief-host').textContent.includes('Hide Checklist')) {
        document.querySelector('[data-action="world-toggle-brief"]').click();
      }
      for (const y of [470, 150, 300]) { // the player at the bottom, top and middle of the Floor
        Object.assign(world.playerPos, { x: 296, y });
        for (let frame = 0; frame < 4; frame += 1) await nextFrame();
        const floorBox = box('#floor-canvas');
        const scale = floorBox.width / 960;
        const player = {
          left: floorBox.left + (296 - 23) * scale,
          right: floorBox.left + (296 + 23) * scale,
          top: floorBox.top + (y - 32) * scale,
          bottom: floorBox.top + (y + 35) * scale
        };
        if (overlap(box('.s0-story-beat'), box('#world-brief-host .floor-hud-pill'))) found.push(`Era ${eraIdx}, player at ${y}: banner`);
        if (overlap(box('.s0-story-beat'), player)) found.push(`Era ${eraIdx}, player at ${y}: player`);
      }
    }
    return found;
  }, checklist);
}

// F32: in a small window the open Era banner covers the top of the Floor, where a dialog can be too.
for (const [width, height] of [[790, 900], [820, 1180], [850, 900], [900, 700]]) {
  test(`a dialog stays clear of the open Era banner and the player at ${width} x ${height}`, async ({ game }) => {
    await game.setViewportSize({ width, height });
    await startEra0(game);
    await skipToEra1(game);
    const banner = game.locator('#world-brief-host');
    expect(await coveredByDialog(game)).toEqual([]);
    for (const button of await banner.getByRole('button').all()) await button.click({ trial: true });
    await movePlayerTo(game, 296, 470);
    await banner.getByTitle('Minimize Objective Panel').click();
    await expect.poll(async () => (await layout(game)).dialog.top - (await layout(game)).floor.top, 'back to its usual place').toBeLessThanOrEqual(20);
    expect(await coversPlayer(game)).toBe(false);
  });
}

for (const [width, height] of [[667, 375], [844, 390], [700, 520], [900, 560], [960, 700]]) {
  test(`a dialog stays clear of the Era banner with its checklist open at ${width} x ${height}`, async ({ game }) => {
    await game.setViewportSize({ width, height });
    await startEra0(game);
    await skipToEra1(game);
    expect(await coveredByDialog(game, { checklist: true })).toEqual([]);

    const banner = game.locator('#world-brief-host .floor-hud-pill');
    await banner.getByRole('button').last().click({ trial: true }); // the end of the checklist scrolls into reach
    const openHeight = (await banner.boundingBox()).height;
    await dialog(game).getByRole('button', { name: 'I am On It' }).click();
    await expect(dialog(game)).toBeHidden();
    await expect.poll(async () => (await banner.boundingBox()).height, 'the banner gets its room back').toBeGreaterThanOrEqual(openHeight);
  });
}

for (const [width, height] of [[790, 900], [900, 700], [960, 1000]]) {
  test(`opening the checklist while the player is at the top keeps it clear of the dialog at ${width} x ${height}`, async ({ game }) => {
    await game.setViewportSize({ width, height });
    await startEra0(game);
    await skipToEra1(game);
    const banner = game.locator('#world-brief-host .floor-hud-pill');
    const openBanner = game.getByTitle('Expand Objective Panel');
    if (await openBanner.isVisible()) await openBanner.click();
    await movePlayerTo(game, 296, 130);
    await expect.poll(() => side(game)).toBe('bottom');

    await banner.getByRole('button', { name: /Steps Checklist/ }).click();
    const overlap = async () => overlaps((await layout(game)).dialog, await screenBox(banner));
    await expect.poll(overlap).toBe(false);
    await game.waitForTimeout(200); // about 12 frames in which it must stay that way
    expect(await overlap()).toBe(false);
    await banner.getByRole('button').last().click({ trial: true });

    await movePlayerTo(game, 296, 470);
    await expect.poll(async () => (await overlap()) || (await coversPlayer(game)), 'also after the player walks down').toBe(false);
  });
}

test('the Era banner gets its room back when a Station opens', async ({ game }) => {
  await game.setViewportSize({ width: 844, height: 390 });
  await startEra0(game);
  await skipToEra1(game);
  await game.getByRole('button', { name: /Steps Checklist/ }).click();
  const height = async () => (await game.locator('#world-brief-host .floor-hud-pill').boundingBox()).height;
  const overlap = async () => overlaps((await layout(game)).dialog, await screenBox(game.locator('#world-brief-host .floor-hud-pill')));
  await breakSomething(game, 'e4-euai'); // a long alert leaves the banner little room
  await expect.poll(overlap).toBe(false);
  const besideDialog = await height();
  await game.evaluate(() => {
    window.AIPE.State.get().world.activeStation = 'rack';
    window.AIPE.WorldView.renderStationOnly();
  });
  await expect.poll(height).toBeGreaterThan(besideDialog + 20);
});

for (const [width, height] of [[1280, 800], [1366, 768], [1920, 1080]]) {
  test(`opening the checklist leaves the dialog on the Floor in a desktop window, ${width} x ${height}`, async ({ game }) => {
    await game.setViewportSize({ width, height });
    await startEra0(game);
    await skipToEra1(game);
    await game.evaluate(() => {
      window.AIPE.State.get().world.proactiveDialog = { npcId: 'maya', speakerName: 'Maya Lin', text: 'The gateway is dropping requests. '.repeat(3) };
      window.AIPE.WorldView.renderStage0StoryBeat();
    });
    await movePlayerTo(game, 296, 470);
    await expect.poll(() => side(game)).toBe('top');
    await game.locator('#world-brief-host').getByRole('button', { name: /Steps Checklist/ }).click();
    await game.waitForTimeout(200); // about 12 frames in which it must not move away
    const { dialog: d, floor: f } = await layout(game);
    expect(d.top - f.top, 'at its usual place at the top').toBeLessThanOrEqual(20);
    expect(d.bottom).toBeLessThan(f.bottom);
    expect(await coversPlayer(game)).toBe(false);
  });
}

test('in Era 3 Devon walks over about a problem Elena owns, and dismissing it ends the visit', async ({ game }) => {
  await startEra0(game);
  await skipToEra1(game);
  await expect(dialog(game)).toContainText('ERA 1');
  await game.evaluate(() => {
    const { State, WorldSim } = window.AIPE;
    const { world } = State.get();
    WorldSim.jumpToEra(world, 3);
    world.eraArrivalBeat = null;
    const file = 'platform/gpu/fleet.yaml';
    const working = WorldSim.buildCanonicalStack(3).files[file];
    WorldSim.applyConfigEdit(world, file, working, {});
    WorldSim.applyConfigEdit(world, file, WorldSim.setKeyInFile(working, 'prompt_layout', 'timestamp-first'), {});
  });
  await expect(dialog(game)).toContainText('Devon', { timeout: 15_000 });
  await expect(dialog(game)).toContainText("I'm here for Elena");
  await dialog(game).getByRole('button', { name: 'I am On It' }).click();
  await expect(dialog(game)).toBeHidden();
  expect(await game.evaluate(() => window.AIPE.State.get().world.interceptNpc)).toBeNull();
});
