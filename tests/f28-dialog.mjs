// F28: story dialogs never hide the player. Called from tests/verify.mjs.
// The same behavior in a real browser is in tests/smoke/dialog.spec.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

export function runF28Checks({ check, ROOT, require }) {
  const floor = { left: 300, top: 200, width: 960, height: 580 };
  const dialog = { left: 350, right: 1070, height: 120 };
  const playerAt = (x, y) => ({ left: 300 + x - 23, right: 300 + x + 23, top: 200 + y - 38, bottom: 200 + y + 35 });
  const choose = (current, changes) => require(path.join(ROOT, 'js/dialog-placement.js'))
    .chooseSide(current, { floor, dialog, player: playerAt(300, 300), ...changes });

  check('F28 step 1: a dialog starts at the bottom and moves only when it would cover the player', () => {
    assert.equal(choose(null), 'bottom', 'Starts at the bottom');
    assert.equal(choose(null, { player: playerAt(196, 470) }), 'top', 'Era 0 start position is under the bottom dialog');
    assert.equal(choose('bottom', { player: playerAt(300, 550) }), 'top');
    assert.equal(choose('top', { player: playerAt(300, 100) }), 'bottom');
    assert.equal(choose('top'), 'top', 'Stays at the top while the player is clear of it');
    assert.equal(choose('bottom'), 'bottom', 'Stays at the bottom while the player is clear of it');
  });

  check('F28 step 1: the name tag counts, and a player beside the dialog does not', () => {
    // The bottom dialog starts at y = 580 - 16 - 120 = 444 on the Floor.
    assert.equal(choose('bottom', { player: playerAt(300, 400) }), 'bottom', 'Name tag ends above the dialog');
    assert.equal(choose('bottom', { player: playerAt(300, 420) }), 'top', 'Name tag reaches into the dialog');
    assert.equal(choose('bottom', { player: playerAt(900, 550) }), 'bottom', 'Player is to the right of the dialog');
  });

  check('F28 step 1: on a Floor too short for both, the dialog goes below it', () => {
    assert.equal(choose('bottom', { floor: { ...floor, height: 122 } }), 'below');
    assert.equal(choose('top', { floor: { ...floor, height: 340 } }), 'below', 'A player in the middle would be under both sides');
    assert.equal(choose(null, { floor: { ...floor, height: 350 } }), 'top', 'Just tall enough: the player is clear of the top');
  });

  check('F28 step 1: a bar at the top of the Floor pushes the top dialog down', () => {
    // The dialog reaches down to 136 on the Floor without the bar, and to 180 with it.
    assert.equal(choose('top', { player: playerAt(300, 200) }), 'top');
    assert.equal(choose('top', { player: playerAt(300, 200), topGap: 60 }), 'bottom');
  });

  check('F28 step 1: without a drawn player or a measured Floor, the dialog keeps its place', () => {
    assert.equal(choose('top', { player: null }), 'top');
    assert.equal(choose(null, { player: null }), 'bottom');
    assert.equal(choose('top', { floor: { ...floor, height: 0 } }), 'top');
  });

  check('F28 step 2: no hint says the brief is below, because the dialog can be anywhere', () => {
    const view = fs.readFileSync(path.join(ROOT, 'js/views/world.js'), 'utf8');
    assert.doesNotMatch(view, /(brief|dialogue) below/i);
    assert.match(view, /Read Maya&apos;s brief to chalk Foundation 1/);
    assert.match(view, /Check the dialogue or your Inbox anytime/);
  });
}
