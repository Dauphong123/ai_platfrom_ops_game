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
      expect(await visiblePart(drawing(game)), 'the whole drawing shows').toBeCloseTo(1, 1);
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
    test('drawing: the first two boxes are in view without scrolling', async ({ game }) => {
      await startEra1(game);
      await openWindow(game, 'rack');
      for (const box of [boxes(game).first(), boxes(game).nth(1)]) expect(await visiblePart(box)).toBeCloseTo(1, 1);
    });
  });
}
