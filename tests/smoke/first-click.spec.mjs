// F38: after typing a number in a Station window, the first click confirms it and does what the player clicked.
import {
  DEPLOYMENT, backToFloor, commandLine, cpuLimit, cpuLimitInFile, expect, selectCpuLimit, test
} from './game-page.mjs';

const PHONE_BUTTON = '[data-action="phone-toggle"]';
const EDITOR_TOGGLE = '.term-station-body [data-action="world-file-editor-toggle"]';
const phone = (game) => game.getByRole('dialog', { name: 'Engineer Smartphone' });
const deskLog = (game) => game.locator('#world-shell-log');
const setLines = async (game) => (await deskLog(game).textContent()).split(`set ${DEPLOYMENT} cpu_limit_cores 4`).length - 1;

async function typeNumber(game, id) {
  await selectCpuLimit(game, id);
  await game.keyboard.type('4');
}

const windowClosed = (game) => expect(backToFloor(game)).toHaveCount(0);
const phoneOpen = (game) => expect(phone(game)).toBeVisible();
const editorHidden = (game) => expect(cpuLimit(game)).toHaveCount(0);

const TARGETS = [
  ['rack', 'Back to Floor', '[data-action="world-close-station"]', windowClosed],
  ['rack', 'the Phone button', PHONE_BUTTON, phoneOpen],
  ['rack', 'a node button', '[data-action="world-topo-node"][data-node="gateway"]', (game) => expect(cpuLimit(game)).toHaveCount(0)],
  ['desk', 'Back to Floor', '[data-action="world-close-station"]', windowClosed],
  ['desk', 'the Phone button', PHONE_BUTTON, phoneOpen],
  ['desk', 'Hide File Editor', EDITOR_TOGGLE, editorHidden],
  ['desk', 'a file tab', `[data-action="world-file-tab"]:not([data-file="${DEPLOYMENT}"])`, (game) => expect(cpuLimit(game)).toHaveCount(0)],
  ['desk', 'Code Labs', '[data-action="world-open-tool"][data-tool="codelab"]', (game) => expect(game.locator('#tool-drawer')).toBeVisible()]
];

for (const [id, name, selector, didIt] of TARGETS) {
  test(`first click: ${name} in the ${id} window works right after typing a number`, async ({ game }) => {
    await typeNumber(game, id);
    await game.locator(selector).first().click();
    await didIt(game);
    expect(await cpuLimitInFile(game)).toBe('4');
  });
}

test('first click: a node in the Rack drawing is selected right after typing a number', async ({ game }) => {
  await typeNumber(game, 'rack');
  const canvas = game.locator('#topology-canvas');
  await canvas.scrollIntoViewIfNeeded();
  const spot = await canvas.evaluate((el) => {
    const { hitTest } = window.AIPE.WorldTopology;
    const { eraIdx } = window.AIPE.State.get().world;
    const rect = el.getBoundingClientRect();
    for (let x = 5; x < 740; x += 5) {
      for (let y = 5; y < 264; y += 5) {
        if (hitTest(x, y, eraIdx) === 'gateway') return { x: rect.left + (x + 5) * rect.width / 740, y: rect.top + (y + 5) * rect.height / 264 };
      }
    }
    return null;
  });
  await game.mouse.click(spot.x, spot.y);
  await expect(cpuLimit(game), 'another node is shown').toHaveCount(0);
  expect(await cpuLimitInFile(game)).toBe('4');
});

for (const action of ['world-toggle-pause', 'open-keybinds']) {
  test(`first click: ${action} outside the window works right after typing a number`, async ({ game }) => {
    await typeNumber(game, 'desk');
    await game.evaluate(() => {
      window.pressed = [];
      document.addEventListener('click', (e) => { window.pressed.push(e.target.closest('[data-action]')?.dataset.action); });
    });
    await game.locator(`[data-action="${action}"]:visible`).first().click();
    expect(await game.evaluate(() => window.pressed)).toEqual([action]);
    expect(await cpuLimitInFile(game)).toBe('4');
  });
}

test('first click: Run applies the number that was just typed', async ({ game }) => {
  await selectCpuLimit(game, 'desk');
  await commandLine(game).fill(`kubectl apply -f ${DEPLOYMENT}`);
  await cpuLimit(game).fill('4');
  await game.locator('[data-action="world-shell-exec"]').click();
  await expect.poll(() => game.evaluate((file) => window.AIPE.State.get().world.files[file], DEPLOYMENT), 'the Live Cluster')
    .toMatch(/^\s*cpu_limit_cores\s*[:=]\s*4\b/m);
});

test('first click: sliding off a button only confirms the number, once, and the window updates', async ({ game }) => {
  await typeNumber(game, 'desk');
  await game.locator(EDITOR_TOGGLE).first().hover();
  await game.mouse.down();
  await game.locator('.station-header strong').hover();
  await game.mouse.up();
  await expect.poll(() => setLines(game), 'the terminal shows the edit').toBe(1);
  await expect(cpuLimit(game)).toHaveValue('4');
  expect(await cpuLimitInFile(game)).toBe('4');
});

test('first click: the window updates when the browser loses focus during the press', async ({ game }) => {
  await typeNumber(game, 'desk');
  await game.locator(EDITOR_TOGGLE).first().hover();
  await game.mouse.down();
  expect(await setLines(game), 'waits while the button is held').toBe(0);
  await game.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect.poll(() => setLines(game)).toBe(1);
  await game.mouse.up();
});

test.describe('touch', () => {
  test.use({ hasTouch: true });

  for (const id of ['rack', 'desk']) {
    test(`first click: a tap on Back to Floor closes the ${id} window right after typing a number`, async ({ game }) => {
      await typeNumber(game, id);
      await backToFloor(game).tap();
      await windowClosed(game);
      expect(await cpuLimitInFile(game)).toBe('4');
    });
  }
});
