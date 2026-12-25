// F41: a click on a Floor button counts when a lockdown, an alert or a teammate visit arrives during it.
import { PRESS, expect, startEra1, test } from './game-page.mjs';

const banner = (game) => game.locator('#world-brief-host');
const missions = (game) => game.locator('#world-mission-rail');
const dialog = (game) => game.locator('#world-story-beat');
const world = (game, read) => game.evaluate(`(${read})(window.AIPE.State.get().world)`);

const nextPage = (game) => dialog(game).getByRole('button', { name: 'Next' });
const missionsTitle = (game) => missions(game).getByText('MISSIONS', { exact: true });

const BUTTONS = {
  'the Era banner button': {
    find: (game) => banner(game).locator('[data-action="world-toggle-hud-brief"]'),
    watch: async (game) => {
      const open = await banner(game).locator('[aria-expanded]').getAttribute('aria-expanded');
      return () => expect(banner(game).locator('[aria-expanded]')).toHaveAttribute('aria-expanded', String(open !== 'true'));
    }
  },
  'the Missions Inbox button': {
    find: (game) => missions(game).locator('[data-action="phone-open-inbox"]'),
    watch: async (game) => () => expect(game.locator('.phone-panel')).toBeVisible()
  },
  'the story dialog Next button': {
    find: nextPage,
    watch: async (game) => () => expect.poll(() => world(game, (w) => w.eraArrivalLine)).toBe(1)
  }
};

// Each starts the update the way the game does, and waits until it has arrived.
const UPDATES = {
  lockdown: async (game) => {
    await game.evaluate(() => { window.AIPE.State.get().errorBudget = 0.0001; });
    await expect.poll(() => world(game, (w) => w.lockdown)).toBe(true);
  },
  alert: async (game) => {
    const title = await game.evaluate(() => {
      const { world: w } = window.AIPE.State.get();
      const [problem] = w.metrics.issues.filter((issue) => issue.severity === 'crit');
      w.lastGlobalBuzzAt = -999;
      w.issueTimers = { [problem.id]: 9999 };
      w.lastAlertAt = {};
      return problem.title;
    });
    await expect(game.locator('.toast').filter({ hasText: title }).first()).toBeVisible();
  },
  visit: async (game) => {
    // The teammate is on the way and starts to talk when they reach the player.
    await game.evaluate(() => {
      const { world: w } = window.AIPE.State.get();
      const [problem] = w.metrics.issues.filter((issue) => issue.severity === 'crit');
      w.interceptNpc = {
        npcId: 'maya', ownerNpc: 'maya', eraIdx: w.eraIdx, kind: 'error', issueId: problem.id, file: problem.file || '',
        station: 'desk', reason: problem.title, symptom: '', detail: problem.detail, spoken: false, sinceSec: w.simTimeSec
      };
    });
    await expect.poll(() => world(game, (w) => !!w.proactiveDialog), { timeout: 12_000 }).toBe(true);
  }
};

// Long enough for the game loop to draw what it has to draw.
const letGameDraw = (game) => game.waitForTimeout(400);

for (const [width, height] of [[1280, 800], [390, 844]]) {
  for (const [how, press] of Object.entries(PRESS)) {
    test.describe(`${width} x ${height} by ${how}`, () => {
      test.use({ viewport: { width, height }, hasTouch: how === 'finger' });

      for (const [name, button] of Object.entries(BUTTONS)) {
        for (const [update, arrive] of Object.entries(UPDATES)) {
          test(`press: ${name} works when a real ${update} arrives meanwhile`, async ({ game }) => {
            await startEra1(game);
            const didIt = await button.watch(game);
            const letGo = await press(game, button.find(game));
            await arrive(game);
            await letGameDraw(game);
            await letGo();
            await didIt();
          });
        }
      }

      test('after the press: no area changes or moves before it, and all show the update after it', async ({ game }) => {
        await startEra1(game);
        const letGo = await press(game, missionsTitle(game));
        const areas = () => game.evaluate(() => ['world-brief-host', 'world-mission-rail', 'world-story-beat'].map((id) => {
          const el = document.getElementById(id);
          const { x, y, width: w, height: h } = el.getBoundingClientRect();
          return [el.innerHTML, ...[x, y, w, h].map(Math.round)];
        }));
        const before = await areas();
        await UPDATES.lockdown(game);
        await UPDATES.visit(game);
        await letGameDraw(game);
        expect(await areas()).toEqual(before);
        await letGo();
        await expect(banner(game)).toContainText('LOCKDOWN');
        await expect(missions(game)).toContainText(/Inbox \([1-9]/);
        await expect(dialog(game).getByRole('button', { name: 'I am On It' })).toBeVisible();
      });
    });
  }
}

test('at once: a lockdown shows in the top bar during a press', async ({ game }) => {
  await startEra1(game);
  const topBar = game.locator('.topbar');
  const before = await topBar.innerText();
  const letGo = await PRESS.mouse(game, missionsTitle(game));
  await UPDATES.lockdown(game);
  await expect.poll(() => topBar.innerText()).not.toBe(before);
  await expect(banner(game)).not.toContainText('LOCKDOWN');
  await letGo();
  await expect(banner(game)).toContainText('LOCKDOWN');
});

test('story: Next turns the page, the visit shows, and the story goes on after it', async ({ game }) => {
  await startEra1(game);
  await expect(dialog(game)).toContainText('(1/');
  const letGo = await PRESS.mouse(game, nextPage(game));
  await UPDATES.visit(game);
  await letGo();
  const onIt = dialog(game).getByRole('button', { name: 'I am On It' });
  await expect(onIt).toBeVisible();
  await onIt.click();
  await expect(dialog(game)).toContainText('(2/');
});

// A teammate who has reached the player and starts to talk.
const talk = (game, visit) => game.evaluate((v) => {
  window.AIPE.WorldView.handleNpcProactiveTalk({ kind: 'error', detail: '', ...v });
}, visit);
const SHOWN = { npcId: 'maya', issueId: 'shown', reason: 'The shown problem', station: 'warroom' };
const URGENT = { npcId: 'priya', issueId: 'urgent', reason: 'The urgent problem', station: 'boardroom' };
const openStationId = (game) => world(game, (w) => w.activeStation);

async function startWithVisit(game, visit) {
  await startEra1(game);
  await game.evaluate((issueId) => {
    const { world: w } = window.AIPE.State.get();
    w.eraArrivalBeat = null; // no arrival story comes back after the visit
    w.postponedVisits = [{ issueId, npcId: 'maya', eraIdx: w.eraIdx }];
  }, visit.issueId);
  await talk(game, visit);
}

const VISIT_BUTTONS = {
  'I am On It': async (game) => {
    await letGameDraw(game);
    expect(await openStationId(game)).toBe(null);
  },
  'Why? / Reply': (game) => expect.poll(() => openStationId(game)).toBe('npc:maya'),
  'Let us Fix It': (game) => expect.poll(() => openStationId(game), { timeout: 12_000 }).toBe('warroom')
};

for (const [name, didIt] of Object.entries(VISIT_BUTTONS)) {
  test(`replaced: ${name} acts on the visit that was shown, and the new visit stays open`, async ({ game }) => {
    await startWithVisit(game, SHOWN);
    await expect(dialog(game)).toContainText(SHOWN.reason);
    const letGo = await PRESS.mouse(game, dialog(game).getByRole('button', { name }));
    await talk(game, URGENT);
    await letGo();
    await didIt(game);
    expect(await world(game, (w) => w.proactiveDialog?.npcId)).toBe(URGENT.npcId);
    const waiting = await world(game, (w) => (w.postponedVisits || []).map((visit) => visit.issueId));
    expect(waiting, 'the visit that was answered does not come back').not.toContain('shown');
    if (await openStationId(game)) await game.keyboard.press('Escape');
    await expect(dialog(game)).toContainText(URGENT.reason);
  });
}

for (const name of ['I am On It', 'Why? / Reply', 'Walk to Boardroom']) {
  test(`withdrawn: ${name} only closes the dialog`, async ({ game }) => {
    await startWithVisit(game, { ...SHOWN, kind: 'celebrate', station: 'boardroom' });
    const before = await world(game, (w) => ({ ...w.playerPos }));
    const letGo = await PRESS.mouse(game, dialog(game).getByRole('button', { name }));
    await game.evaluate(() => window.AIPE.WorldSim.dismissProactiveDialog(window.AIPE.State.get().world));
    await letGo();
    await expect(dialog(game)).toBeHidden();
    await letGameDraw(game);
    expect(await openStationId(game)).toBe(null);
    expect(await world(game, (w) => ({ ...w.playerPos })), 'the player stays').toEqual(before);
  });
}

test('withdrawn: a teammate who is already on the way still comes', async ({ game }) => {
  await startWithVisit(game, { ...SHOWN, kind: 'celebrate', station: 'boardroom' });
  const letGo = await PRESS.mouse(game, dialog(game).getByRole('button', { name: 'I am On It' }));
  await game.evaluate((urgent) => {
    const { world: w } = window.AIPE.State.get();
    window.AIPE.WorldSim.dismissProactiveDialog(w);
    w.simSpeed = 0; // the teammate does not arrive before the click
    w.interceptNpc = { ...urgent, ownerNpc: urgent.npcId, eraIdx: w.eraIdx, kind: 'error', detail: '', spoken: false, sinceSec: w.simTimeSec };
  }, URGENT);
  await letGo();
  await letGameDraw(game);
  expect(await world(game, (w) => w.interceptNpc?.npcId ?? w.proactiveDialog?.npcId)).toBe(URGENT.npcId);
});

test('press: Escape during a press closes the story that is shown, not a visit the player has not seen', async ({ game }) => {
  await startEra1(game);
  const letGo = await PRESS.mouse(game, missionsTitle(game));
  await talk(game, URGENT);
  await expect(dialog(game)).toContainText('(1/');
  await game.keyboard.press('Escape');
  await letGo();
  await expect(dialog(game)).toContainText(URGENT.reason);
  await dialog(game).getByRole('button', { name: 'I am On It' }).click();
  await expect(dialog(game), 'the story was closed').toBeHidden();
});

test('press: a Missions button works when only Missions is drawn again meanwhile', async ({ game }) => {
  await startEra1(game);
  const didIt = await BUTTONS['the Missions Inbox button'].watch(game);
  const letGo = await PRESS.mouse(game, BUTTONS['the Missions Inbox button'].find(game));
  await game.evaluate(() => {
    window.AIPE.State.get().world.unreadInboxCount += 1;
    window.AIPE.WorldView.renderMissionRail();
  });
  await letGo();
  await didIt();
});
