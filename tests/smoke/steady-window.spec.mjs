// F39: a Station window keeps its place, its scrolled areas and the player's click when it is drawn again.
import { DEPLOYMENT, commandLine, cpuLimit, cpuLimitInFile, expect, openWindow, selectCpuLimit, startEra1, test } from './game-page.mjs';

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
    const { world } = window.AIPE.State.get();
    world.workingFiles[file] = window.AIPE.WorldSim.setKeyInFile(world.workingFiles[file], 'cpu_limit_cores', '');
  }, DEPLOYMENT);
  await openWindow(game, 'rack');
  await expect(cpuLimit(game)).toHaveValue('');
  await cpuLimit(game).fill('4');
  await cpuLimit(game).press('Tab');
  await expect(cpuLimit(game)).toHaveValue('4');
  expect(await cpuLimitInFile(game)).toBe('4');
});

const SIZES = [[1280, 720], [1280, 800], [1440, 900], [390, 844]];
const drawing = (game) => game.locator('#topology-canvas');
const boxes = (game) => game.locator('.topo-ctrl-row');
const top = async (locator) => Math.round((await locator.boundingBox()).y);

// The part of the drawing or box that the player can see, from 0 to 1.
const visiblePart = (locator) => locator.evaluate((el) => {
  const own = el.getBoundingClientRect();
  let from = own.top;
  let to = own.bottom;
  // The window host is fixed to the screen, so nothing outside it cuts anything off.
  for (let box = el.parentElement; box && box.id !== 'world-station-host'; box = box.parentElement) {
    if (getComputedStyle(box).overflowY === 'visible') continue;
    const rect = box.getBoundingClientRect();
    from = Math.max(from, rect.top);
    to = Math.min(to, rect.bottom);
  }
  return Math.max(0, to - from) / own.height;
});

for (const [width, height] of SIZES) {
  test.describe(`${width} x ${height}`, () => {
    test.use({ viewport: { width, height } });

    test('drawing: edits in two files move neither the drawing nor the boxes', async ({ game }) => {
      await startEra1(game);
      await openWindow(game, 'rack');
      const places = async () => [await top(drawing(game)), await top(boxes(game).first()), await top(boxes(game).nth(4))];
      const before = await places();
      await cpuLimit(game).evaluate((el) => {
        el.value = '4';
        el.dispatchEvent(new Event('change', { bubbles: true }));
      });
      expect(await places()).toEqual(before);
      await game.locator('.station-body select[data-key="ENTRYPOINT_FORM"]').evaluate((el) => {
        el.value = 'exec';
        el.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await expect(game.getByText('Unapplied Working Tree edits')).toContainText('apps/proxy/Dockerfile');
      expect(await places()).toEqual(before);
      expect(await visiblePart(drawing(game)), 'the whole drawing shows').toBeCloseTo(1, 2);
    });

    test('drawing: a click on a node in it selects that node', async ({ game }) => {
      await startEra1(game);
      await openWindow(game, 'rack');
      const spot = await drawing(game).evaluate((el) => {
        const { x, y, w, h } = window.AIPE.WorldTopology.NODES.find((node) => node.id === 'gateway');
        const scale = el.getBoundingClientRect().width / 740;
        return { x: (x + w / 2) * scale, y: (y + h / 2) * scale };
      });
      await drawing(game).click({ position: spot });
      await expect(game.locator('[data-action="world-topo-node"][data-node="gateway"]')).toHaveClass(/is-active/);
    });

    if (width < 1280) return;
    // From Era 5 the longer Era name gives the top bar one more row.
    for (const era of [1, 5, 7]) {
      test(`drawing: the first two boxes are in view without scrolling in Era ${era}`, async ({ game }) => {
        await startEra1(game);
        await game.evaluate((eraIdx) => {
          window.AIPE.State.get().world.eraIdx = eraIdx;
          window.AIPE.App.updateHud();
        }, era);
        await openWindow(game, 'rack');
        expect(await visiblePart(drawing(game)), 'the whole drawing shows').toBeCloseTo(1, 2);
        for (const box of [boxes(game).first(), boxes(game).nth(1)]) expect(await visiblePart(box)).toBeCloseTo(1, 2);
      });
    }
  });
}

const SCROLLED = ['.term-file-card', '.term-file-preview', '.era-progress-strip'];
const scrollPlaces = (game) => game.evaluate((selectors) => selectors.map((selector) => {
  const { scrollTop, scrollLeft } = document.querySelector(selector);
  return [scrollTop, scrollLeft];
}), SCROLLED);
const drawWindow = (game) => game.evaluate(() => window.AIPE.WorldView.renderStationOnly());

// Leaves no field focused, as after a click on plain text, and scrolls what can scroll.
async function openScrolledDesk(game) {
  await startEra1(game);
  await openWindow(game, 'desk');
  await game.locator(`[data-action="world-file-tab"][data-file="${DEPLOYMENT}"]`).click();
  await game.evaluate((selectors) => {
    document.activeElement.blur();
    selectors.forEach((selector) => { document.querySelector(selector).scrollTo(30, 40); });
  }, SCROLLED);
  const places = await scrollPlaces(game);
  for (const [down, right] of places) expect(down + right, 'the test scrolled it').toBeGreaterThan(0);
  return places;
}

test('scroll: the file card, its preview and the Era strip stay where they are when the Desk is drawn again', async ({ game }) => {
  const before = await openScrolledDesk(game);
  await drawWindow(game);
  expect(await scrollPlaces(game)).toEqual(before);
});

test('scroll: a command keeps the file card in place and shows its newest output', async ({ game }) => {
  const [card] = await openScrolledDesk(game);
  await commandLine(game).evaluate((el) => el.focus({ preventScroll: true }));
  for (let i = 0; i < 3; i += 1) {
    await game.keyboard.type(`cat ${DEPLOYMENT}`);
    await game.keyboard.press('Enter');
  }
  const log = game.locator('#world-shell-log');
  await expect.poll(() => log.evaluate((el) => el.scrollHeight > el.clientHeight), 'the output is long').toBe(true);
  await expect.poll(() => log.evaluate((el) => Math.round(el.scrollHeight - el.clientHeight - el.scrollTop))).toBeLessThanOrEqual(1);
  expect((await scrollPlaces(game))[0]).toEqual(card);
});

test('scroll: another file tab starts at the top', async ({ game }) => {
  await openScrolledDesk(game);
  await game.locator(`[data-action="world-file-tab"]:not([data-file="${DEPLOYMENT}"])`).first().evaluate((el) => el.click());
  const [card, preview] = await scrollPlaces(game);
  expect([card, preview]).toEqual([[0, 0], [0, 0]]);
});

test('scroll: another Station starts at the top', async ({ game }) => {
  await game.setViewportSize({ width: 1280, height: 720 });
  await startEra1(game);
  await openWindow(game, 'rack');
  const body = game.locator('.station-body');
  await body.evaluate((el) => el.scrollTo(0, 60));
  await drawWindow(game);
  expect(await body.evaluate((el) => el.scrollTop)).toBe(60);
  await openWindow(game, 'warroom');
  expect(await body.evaluate((el) => el.scrollTop)).toBe(0);
});

test('scroll: the teammate chat goes to the newest message when it is drawn again', async ({ game }) => {
  await startEra1(game);
  await openWindow(game, 'npc:maya');
  await game.evaluate(() => {
    const { world } = window.AIPE.State.get();
    world.npcHistory = { maya: Array.from({ length: 30 }, (_, i) => ({ from: 'MAYA', text: `Message ${i + 1}` })) };
    window.AIPE.WorldView.renderStationOnly();
    document.querySelectorAll('.station-body, .station-body *').forEach((el) => { el.scrollTop = 0; });
    window.AIPE.WorldView.renderStationOnly();
  });
  await expect(game.getByText('Message 30', { exact: true })).toBeInViewport();
});

const windowTitle = (game) => game.locator('.station-header strong');
const nodeShown = (game) => expect(game.locator('.topo-inspector')).toContainText('Edge & CNI');
const PRESSED = [
  ['rack', 'a node button', '[data-action="world-topo-node"][data-node="gateway"]', nodeShown],
  ['rack', 'Back to Floor', '[data-action="world-close-station"]', (game) => expect(game.locator('.station-overlay')).toHaveCount(0)],
  ['desk', 'Hide File Editor', '.term-station-body [data-action="world-file-editor-toggle"]', (game) => expect(game.locator('.term-file-card')).toHaveCount(0)],
  ['warroom', 'Browse All Incident Labs', '[data-action="world-open-tool"][data-tool="pager"]', (game) => expect(game.locator('#tool-drawer')).toBeVisible()],
  ['npc:maya', 'a quick question', '[data-action="world-npc-quick"]', (game) => expect(game.locator('.ask-msg.is-user')).toHaveCount(1)]
];
const drawPhone = (game) => game.evaluate(() => window.AIPE.PhoneView.render());
const openPhone = (game) => game.locator('[data-action="phone-toggle"]:visible').first().click();
const phoneTab = (game) => game.locator('.phone-panel [data-action="phone-tab"][data-tab="settings"]:visible').first();
const settingsShown = (game) => expect(game.locator('#phone-llm-provider')).toBeVisible();

// A press by mouse or by finger, in two halves so that something can happen in between.
const PRESS = {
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

for (const [how, press] of Object.entries(PRESS)) {
  test.describe(`by ${how}`, () => {
    test.use({ hasTouch: how === 'finger' });

    for (const [id, name, selector, didIt] of PRESSED) {
      test(`press: ${name} in the ${id} window works when the window is drawn again meanwhile`, async ({ game }) => {
        await startEra1(game);
        await openWindow(game, id);
        const letGo = await press(game, game.locator(selector).first());
        await drawWindow(game);
        await letGo();
        await didIt(game);
      });
    }

    test('press: a Phone button works when the Phone is drawn again meanwhile', async ({ game }) => {
      await startEra1(game);
      await openPhone(game);
      const letGo = await press(game, phoneTab(game));
      await drawPhone(game);
      await letGo();
      await settingsShown(game);
    });

    test('press: a War Room button works when a lockdown notice would move it meanwhile', async ({ game }) => {
      await startEra1(game);
      await openWindow(game, 'warroom');
      const letGo = await press(game, game.locator('[data-action="world-open-tool"][data-tool="pager"]'));
      await game.evaluate(() => { window.AIPE.State.get().world.lockdown = true; });
      await drawWindow(game);
      await letGo();
      await expect(game.locator('#tool-drawer')).toBeVisible();
    });

    test('press: the window is drawn again once the press is over', async ({ game }) => {
      await startEra1(game);
      await openWindow(game, 'warroom');
      const letGo = await press(game, windowTitle(game));
      await game.evaluate(() => { window.AIPE.State.get().world.lockdown = true; });
      await drawWindow(game);
      const notice = game.getByText('RED ALERT LOCKDOWN ACTIVE');
      await expect(notice).toHaveCount(0);
      await letGo();
      await expect(notice).toBeVisible();
    });
  });
}

test('press: a real lockdown during a press does not lose the click', async ({ game }) => {
  await startEra1(game);
  await openWindow(game, 'rack');
  const letGo = await PRESS.mouse(game, game.locator('[data-action="world-topo-node"][data-node="gateway"]'));
  await game.evaluate(() => { window.AIPE.State.get().errorBudget = 0.0001; });
  await expect.poll(() => game.evaluate(() => window.AIPE.State.get().world.lockdown)).toBe(true);
  await letGo();
  await nodeShown(game);
});

test('press: a real alert during a press on the Phone shows its message at once and does not lose the click', async ({ game }) => {
  await startEra1(game);
  await openPhone(game);
  const letGo = await PRESS.mouse(game, phoneTab(game));
  const title = await game.evaluate(() => {
    const { world } = window.AIPE.State.get();
    const [problem] = world.metrics.issues.filter((issue) => issue.severity === 'crit');
    world.lastGlobalBuzzAt = -999;
    world.issueTimers = { [problem.id]: 9999 };
    world.lastAlertAt = {};
    return problem.title;
  });
  await expect(game.locator('.toast').filter({ hasText: title }).first()).toBeVisible();
  await letGo();
  await settingsShown(game);
});

test('press: letting go outside the page or losing the browser window still draws the window again', async ({ game }) => {
  await startEra1(game);
  await openWindow(game, 'warroom');
  await PRESS.mouse(game, windowTitle(game));
  await game.evaluate(() => { window.AIPE.State.get().world.lockdown = true; });
  await drawWindow(game);
  await expect(game.getByText('RED ALERT LOCKDOWN ACTIVE')).toHaveCount(0);
  await game.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(game.getByText('RED ALERT LOCKDOWN ACTIVE')).toBeVisible();
  await game.mouse.up();
});

// The page gets no mouseup when a dropdown list or another program takes it.
const pressWithoutMouseup = (locator) => locator.evaluate((el) => {
  el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, buttons: 1 }));
});

test('press: Escape closes the window after a dropdown list swallowed the end of the press', async ({ game }) => {
  await startEra1(game);
  await openWindow(game, 'rack');
  await pressWithoutMouseup(game.locator('.station-body select[data-key="ENTRYPOINT_FORM"]'));
  await game.keyboard.press('Escape');
  await expect(game.locator('.station-overlay')).toHaveCount(0);
});

test('press: the next mouse move ends a press whose end the page never saw', async ({ game }) => {
  await startEra1(game);
  await openWindow(game, 'warroom');
  await pressWithoutMouseup(windowTitle(game));
  await game.evaluate(() => { window.AIPE.State.get().world.lockdown = true; });
  await drawWindow(game);
  const notice = game.getByText('RED ALERT LOCKDOWN ACTIVE');
  await expect(notice).toHaveCount(0);
  await windowTitle(game).hover();
  await expect(notice).toBeVisible();
});

for (const key of ['Escape', 'Enter']) {
  test(`press: a waiting update shows after a dropdown list is closed with ${key}`, async ({ game }) => {
    await startEra1(game);
    await openWindow(game, 'rack');
    await PRESS.mouse(game, game.locator('.station-body select[data-key="ENTRYPOINT_FORM"]'));
    await game.locator('.topo-inspector').evaluate((el) => { el.dataset.old = 'yes'; });
    await drawWindow(game);
    await game.mouse.up();
    await expect(game.locator('.topo-inspector[data-old]'), 'the open list stays').toHaveCount(1);
    await game.keyboard.press(key);
    await expect(game.locator('.topo-inspector[data-old]')).toHaveCount(0);
    await expect(game.locator('.topo-inspector')).toBeVisible();
  });
}

test.describe('by finger', () => {
  test.use({ hasTouch: true });

  for (const fingers of [1, 2]) {
    test(`press: a window still opens after the button under ${fingers} dragging finger(s) was removed`, async ({ game }) => {
      await startEra1(game);
      const button = game.locator('#world-brief-host button:visible').first();
      const { x, y } = await button.boundingBox();
      const cdp = await game.context().newCDPSession(game);
      const touch = (type, count, down) => cdp.send('Input.dispatchTouchEvent', {
        type, touchPoints: Array.from({ length: count }, (_, id) => ({ id, x: x + 5 + id * 15, y: y + 5 + down }))
      });
      for (let count = 1; count <= fingers; count += 1) await touch('touchStart', count, 0);
      await touch('touchMove', fingers, 60);
      await button.evaluate((el) => el.remove());
      await touch('touchMove', fingers, 120);
      // A drag has no click, and the page does not see the end of this one.
      for (let count = fingers - 1; count >= 0; count -= 1) await touch('touchEnd', count, 120);
      await openWindow(game, 'warroom');
      await expect(windowTitle(game)).toBeVisible();
    });
  }
});
