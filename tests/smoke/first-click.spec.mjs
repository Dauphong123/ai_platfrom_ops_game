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

const NEXT_BOX = '.station-body input[data-key="proxy_workers"]';
const OTHER_VALUE = { rack: ['select[data-key="ENTRYPOINT_FORM"]', 'apps/proxy/Dockerfile', 'ENTRYPOINT_FORM', 'exec'], desk: ['select[data-key="autoscaler"]', DEPLOYMENT, 'autoscaler', 'keda-inflight'] };
const valueInFile = (game, file, key) => game.evaluate(([name, field]) => {
  const { world } = window.AIPE.State.get();
  return window.AIPE.WorldSim.parseKeyValues((world.workingFiles || world.files)[name])[field];
}, [file, key]);

// The number is confirmed and the window has been drawn again.
async function confirmed(game, oldBox) {
  await expect.poll(() => oldBox.evaluate((el) => el.isConnected), 'the window was drawn again').toBe(false);
  expect(await cpuLimitInFile(game)).toBe('4');
}

for (const id of ['rack', 'desk']) {
  test(`next field: clicking another number box in the ${id} window puts the player there`, async ({ game }) => {
    await typeNumber(game, id);
    const oldBox = await cpuLimit(game).elementHandle();
    await game.locator(NEXT_BOX).click();
    await confirmed(game, oldBox);
    await expect(game.locator(NEXT_BOX)).toBeFocused();
    await game.keyboard.press('Control+A');
    await game.keyboard.type('5');
    await game.keyboard.press('Tab');
    await expect.poll(() => valueInFile(game, DEPLOYMENT, 'proxy_workers')).toBe('5');
  });

  test(`next field: Tab in the ${id} window goes to the next number box, where typing replaces its number`, async ({ game }) => {
    await typeNumber(game, id);
    const oldBox = await cpuLimit(game).elementHandle();
    await game.keyboard.press('Tab');
    await confirmed(game, oldBox);
    await expect(game.locator(NEXT_BOX)).toBeFocused();
    await game.keyboard.type('5');
    await expect(game.locator(NEXT_BOX)).toHaveValue('5');
  });

  test(`next field: Shift+Tab in the ${id} window goes to the field before`, async ({ game }) => {
    await typeNumber(game, id);
    const oldBox = await cpuLimit(game).elementHandle();
    const before = id === 'rack' ? 'input[data-key="NOFILE_SOFT_LIMIT"]' : 'select[data-key="image"]';
    await game.keyboard.press('Shift+Tab');
    await confirmed(game, oldBox);
    await expect(game.locator(`.station-body ${before}`)).toBeFocused();
  });

  test(`next field: a dropdown clicked in the ${id} window stays, and picking an option saves both`, async ({ game }) => {
    const [selector, file, key, option] = OTHER_VALUE[id];
    const dropdown = game.locator(`.station-body ${selector}`);
    await typeNumber(game, id);
    const pressed = await dropdown.elementHandle();
    await dropdown.click();
    await game.waitForTimeout(100); // long enough for a redraw that would close the open list
    expect(await pressed.evaluate((el) => el.isConnected), 'the open list is not replaced').toBe(true);
    await dropdown.selectOption(option);
    await expect.poll(() => pressed.evaluate((el) => el.isConnected), 'the window was drawn again').toBe(false);
    expect(await cpuLimitInFile(game)).toBe('4');
    expect(await valueInFile(game, file, key)).toBe(option);
    await expect(dropdown).toHaveValue(option);
    await expect(dropdown).toBeFocused();
  });

  test(`next field: leaving a dropdown in the ${id} window without picking still updates the window`, async ({ game }) => {
    await typeNumber(game, id);
    const dropdown = game.locator(`.station-body ${OTHER_VALUE[id][0]}`);
    const oldBox = await cpuLimit(game).elementHandle();
    await dropdown.click();
    await dropdown.evaluate((el) => el.blur());
    await confirmed(game, oldBox);
  });
}

test('next field: clicking the command line after typing a number puts the player there', async ({ game }) => {
  await typeNumber(game, 'desk');
  const oldBox = await cpuLimit(game).elementHandle();
  await commandLine(game).click();
  await confirmed(game, oldBox);
  await game.keyboard.type('ls');
  await expect(commandLine(game)).toHaveValue('ls');
});

test('next field: Enter in the Desk window still goes to the command line', async ({ game }) => {
  await typeNumber(game, 'desk');
  await game.keyboard.press('Enter');
  await expect(commandLine(game)).toBeFocused();
  expect(await cpuLimitInFile(game)).toBe('4');
});

test('next field: after Tab in the Desk window the player can see the field they are in', async ({ game }) => {
  await typeNumber(game, 'desk');
  const oldBox = await cpuLimit(game).elementHandle();
  await game.keyboard.press('Tab');
  await confirmed(game, oldBox);
  await expect(game.locator(NEXT_BOX)).toBeFocused();
  await expect(game.locator(NEXT_BOX)).toBeInViewport({ ratio: 0.9 });
});

test('next field: a dropdown at the end of the Desk file stays in sight after a pick', async ({ game }) => {
  await typeNumber(game, 'desk');
  const dropdown = game.locator('.station-body select[data-key="gitops_sync"]');
  await dropdown.click();
  const pressed = await dropdown.elementHandle();
  await dropdown.selectOption('argocd');
  await confirmed(game, pressed);
  await expect(dropdown).toBeFocused();
  await expect(dropdown).toBeInViewport({ ratio: 0.9 });
});
