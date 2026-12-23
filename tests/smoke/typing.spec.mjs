import { expect, newGameButton, skipToEra1, startEra0, test } from './game-page.mjs';

const UPRIGHT = { width: 390, height: 844 };
const SIDEWAYS = { width: 844, height: 390 };
const chatBox = (game) => game.getByPlaceholder(/^Ask .* about any bug/);
const terminalBox = (game) => game.locator('#world-shell-input');

async function open(game, station) {
  await startEra0(game);
  await skipToEra1(game);
  await game.evaluate((id) => {
    window.AIPE.State.get().world.activeStation = id;
    window.AIPE.WorldView.renderStationOnly();
  }, station);
  if (station === 'desk') await game.locator('[data-action="world-era-intro-continue"]').click();
}

for (const [name, station, box] of [['chat', 'npc:maya', chatBox], ['terminal', 'desk', terminalBox]]) {
  for (const [way, from, to] of [['sideways', UPRIGHT, SIDEWAYS], ['upright', SIDEWAYS, UPRIGHT]]) {
    test(`turning a phone ${way} keeps what is typed in the ${name}`, async ({ game }) => {
      await game.setViewportSize(from);
      await open(game, station);
      await box(game).click();
      await box(game).pressSequentially('kubectl pods');
      for (let i = 0; i < 'pods'.length; i += 1) await game.keyboard.press('ArrowLeft');

      await game.setViewportSize(to);
      const missionsButton = to === SIDEWAYS ? 'Expand Missions' : 'Minimize Missions';
      await expect(game.getByTitle(missionsButton), 'the screen has changed to the new size').toHaveCount(1);
      await expect(box(game)).toBeFocused();
      await expect(box(game)).toHaveValue('kubectl pods');
      await game.keyboard.type('get ');
      await expect(box(game), 'the cursor stays in place').toHaveValue('kubectl get pods');
      await expect(box(game)).toBeInViewport({ ratio: 1 });
    });
  }
}

test('sending a message still clears the chat box', async ({ game }) => {
  await game.setViewportSize(UPRIGHT);
  await open(game, 'npc:maya');
  await chatBox(game).fill('why is latency up?');
  await chatBox(game).press('Enter');
  await expect(chatBox(game)).toHaveValue('');
  await expect(game.locator('#world-npc-thread')).toContainText('why is latency up?');
});

test('turning a phone on the New Game screen keeps the name being typed', async ({ game }) => {
  await game.setViewportSize(UPRIGHT);
  await newGameButton(game).click();
  const name = game.locator('#player-name-input');
  await name.fill('Robin');
  await game.setViewportSize(SIDEWAYS);
  await game.waitForTimeout(200);
  await expect(name).toHaveValue('Robin');
  await expect(name).toBeFocused();
});
