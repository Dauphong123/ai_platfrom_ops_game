# Cozy Berlin Dusk Visual & Audio Overhaul Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Overhaul RUNBOOK's Floor visuals, HUD styling, and Web Audio soundscape into a cute, cozy Berlin Dusk Studio aesthetic with reactive dark panic lighting and full foley, without modifying any game logic.

**Architecture:** Strictly presentation-only changes layered over the existing `960×580` Floor and telemetry state: static painted backdrop PNGs (`assets/scenes/floor-cozy-*.png`), a pure Web Audio reverb + FM Rhodes lo-fi & foley synthesizer (`js/sound.js`), a composited canvas renderer with continuous panic dimming, chibi characters, and capped VFX (`js/world-canvas.js`), thin presentation hooks (`js/app.js`, `js/views/world-terminal.js`, `js/views/world.js`), and warm frosted-glass CSS tokens (`styles.css`).

**Tech Stack:** Vanilla HTML5 2D `<canvas>`, CSS custom properties + `backdrop-filter`, Web Audio API (`ConvolverNode`, FM oscillators, filtered noise buffers), Node.js (`tests/verify.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-11-cozy-berlin-dusk-visual-audio-design.md`

## Global Constraints

- Zero game logic edits: `js/world-sim.js`, `js/world-nav.js`, `js/world-shell.js`, `js/world-npcs.js`, `js/state.js`, `js/beginner-guide.js`, `js/terraform-sim.js`, `js/code-lab-engine.js`, `js/pager-labs.js`, and all `data/*` files MUST NOT be modified.
- Zero build step, zero `type="module"`, zero `fetch(` calls anywhere in `js/` (verified by `tests/verify.mjs`).
- Headless Node/VM safe: guard `Image`, `AudioContext`, `ConvolverNode`, `window`, `document`, `requestAnimationFrame`, `matchMedia`, and `ctx.roundRect`.
- Preserve all existing DOM IDs (`#hud-era`, `#hud-rank`, `#hud-ttft`, `#hud-spend`, `#hud-xp`, `#hud-trust`, `#hud-budget`, `#hud-burn-badge`, `#hud-clock`), `data-action` attributes, and existing `AIPE.Sound` / `AIPE.WorldCanvas` public APIs.
- Preserve logical `960×580` canvas coordinate space.
- Accessibility & UI craft: WCAG AA contrast (`>= 4.5:1` normal text, `>= 3:1` large text), `>= 12px` (`0.75rem`) UI controls/labels, `>= 14px` (`0.875rem`) body copy, `>= 12px` canvas labels, zero `border-left`/`border-right` side-tab borders on rounded boxes, `prefers-reduced-motion` support.

## Review Focus

- **Headless / Offline Image Missing or Unloaded:** `WorldCanvas.frame()` runs in Node (`Image` undefined) or before `floor-cozy-loft.png` / `floor-cozy-era0.png` finishes loading — must never throw and must render the cozy fallback fill cleanly (pinned in Task 3).
- **NaN / Out-of-Range Telemetry or Missing World Fields:** `computePanicLevel()` or `Sound.setUrgency()` receives `undefined`, `NaN`, negative, or `> 1` values — must clamp safely to `[0, 1]` and never pass `NaN` to Web Audio `AudioParam` or canvas alpha (pinned in Tasks 2 & 3).
- **Particle / Floating Text Flood Under Rapid Commands:** Rapidly running terminal commands or fixes triggers many `triggerJuice()` calls — active particle pool must stay capped at `<= 120` so frame rate never degrades (pinned in Task 3).
- **AudioContext Autoplay Block / Volume Zero / Muted State:** Calling `Sound.keyThock()`, `Sound.footstep()`, `Sound.setUrgency()`, or `Sound.setAmbientEnabled(true)` while muted, at `volume === 0`, or without `window.AudioContext` must cleanly no-op without throwing or leaking timers/nodes (pinned in Task 2).
- **Light Theme + Panic Tier Contrast & Reduced Motion:** Activating `data-panic-tier="panic"` while `data-theme="light"` is set must keep light-mode HUD surfaces readable with WCAG AA contrast while only the Floor canvas darkens, and `prefers-reduced-motion: reduce` must suppress strobes/animations (pinned in Task 5).

## File Structure

- **Create `assets/scenes/floor-cozy-loft.png`**: User-approved cute cozy top-down Berlin Dusk loft artwork for Eras 1–7 (`960×580` logical target).
- **Create `assets/scenes/floor-cozy-era0.png`**: Matching cute cozy bare concrete/empty loft backdrop for Era 0 progressive Foundation building.
- **Modify `js/sound.js`**: Pure Web Audio stereo room reverb (`ConvolverNode`), evolving FM Rhodes + bass + brushed drums lo-fi groove with `setUrgency(level)`, `keyThock(isHeavy)`, `footstep()`, and upgraded warm foley SFX.
- **Modify `js/world-canvas.js`**: Painted Floor backdrop compositing, continuous `computePanicLevel()` / `getPanicTier()` darkening & emergency strobe passes, cute animated chibi `drawHumanCharacter()`, capped VFX juice (`triggerJuice()`), and throttled footsteps.
- **Modify `js/app.js`**: Presentation-only HUD sync for `<html data-panic-tier="calm|urgent|panic">`, `AIPE.Sound.setUrgency()`, and `.is-metric-flash` on TTFT/Budget improvements inside `updateHud()`.
- **Modify `js/views/world-terminal.js`**: Presentation-only `AIPE.Sound.keyThock()` on terminal `keydown` and `AIPE.WorldCanvas.triggerJuice()` on command pass/evidence capture.
- **Modify `js/views/world.js`**: Presentation-only `AIPE.WorldCanvas.triggerJuice('ship' | 'fix')` on Era sign-off and lockdown recovery.
- **Modify `styles.css`**: Warm espresso-plum frosted-glass dark theme, warm sunlit parchment light theme, `data-panic-tier` surface darkening, `.is-metric-flash`, WCAG AA contrast, `>= 12px` UI / `>= 14px` body typography, and `@media (prefers-reduced-motion: reduce)`.
- **Modify `tests/verify.mjs`**: Add regression checks for all 5 tasks and Review Focus edge cases.

---

### Task 1: Cozy Painted Floor Artwork Assets

**Files:**
- Create: `assets/scenes/floor-cozy-loft.png`
- Create: `assets/scenes/floor-cozy-era0.png`
- Test: `tests/verify.mjs`

**Interfaces:**
- Produces: `assets/scenes/floor-cozy-loft.png`, `assets/scenes/floor-cozy-era0.png`

- [ ] **Step 1: Write the failing asset check in `tests/verify.mjs`**

```js
check('Cozy painted floor assets exist and are non-empty PNGs', () => {
  for (const rel of ['assets/scenes/floor-cozy-loft.png', 'assets/scenes/floor-cozy-era0.png']) {
    const abs = path.join(ROOT, rel);
    assert.equal(fs.existsSync(abs), true, `Missing floor asset: ${rel}`);
    assert.ok(fs.statSync(abs).size > 10000, `Floor asset too small: ${rel}`);
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/verify.mjs`
Expected: FAIL with `AssertionError: Missing floor asset: assets/scenes/floor-cozy-loft.png`

- [ ] **Step 3: Promote `floor-cozy-loft.png` and generate `floor-cozy-era0.png`**

1. Copy `C:\Users\dauphong123\.gemini\antigravity\brain\98f31bd4-cdeb-48f5-9e0b-8b4cefbc6ada\berlin_dusk_cozy_map_fullbleed_1796946346920.png` to `assets/scenes/floor-cozy-loft.png`.
2. Dispatch the `image-generator` subagent to generate `assets/scenes/floor-cozy-era0.png` in the exact same cute, clean cozy Studio Ghibli / indie graphic-novel top-down style: 16:9 orthographic overhead view, 3 arched pastel-twilight windows along the north wall, clean uncluttered warm concrete/light-timber open loft floor, subtle moving-in cardboard boxes and rolled blueprint in the bottom-left corner, **strictly zero furniture, zero text, zero people/characters**.
3. Inspect `assets/scenes/floor-cozy-era0.png` with `read_file` to verify it matches `floor-cozy-loft.png` and has zero text/characters.

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/verify.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add assets/scenes/floor-cozy-loft.png assets/scenes/floor-cozy-era0.png tests/verify.mjs
git commit -m "art: add cozy Berlin Dusk top-down floor backdrops for Era 0 and Eras 1-7"
```

---

### Task 2: Reverb Lo-Fi & Tactile Foley Web Audio Engine (`js/sound.js`)

**Files:**
- Modify: `js/sound.js`
- Test: `tests/verify.mjs`

**Interfaces:**
- Consumes: `AIPE.State.get()`, `AIPE.State.setPref(key, val)`
- Produces: existing `AIPE.Sound` API (`click`, `slackPing`, `terminalKey`, `alarm`, `pager`, `pass`, `fail`, `checkpoint`, `rankUp`, `setVolume`, `setAmbientMode`, `setAmbientEnabled`, `syncWithPrefs`, `getConfig`) PLUS:
  - `keyThock(isHeavy: boolean) -> void`
  - `footstep() -> void`
  - `setUrgency(level: number) -> number` (clamped `[0, 1]`, reflected in `getConfig().urgency`)

- [ ] **Step 1: Write the failing Sound tests in `tests/verify.mjs`**

```js
check('Sound exposes cozy foley & urgency APIs and handles NaN/muted/headless safely', () => {
  assert.equal(typeof Sound.keyThock, 'function');
  assert.equal(typeof Sound.footstep, 'function');
  assert.equal(typeof Sound.setUrgency, 'function');
  assert.equal(Sound.setUrgency(NaN), 0);
  assert.equal(Sound.setUrgency(-0.5), 0);
  assert.equal(Sound.setUrgency(2.4), 1);
  assert.equal(Sound.getConfig().urgency, 1);
  assert.equal(Sound.setUrgency(0.25), 0.25);

  const prevVol = Sound.getConfig().volume;
  Sound.setVolume(0);
  Sound.keyThock(false);
  Sound.keyThock(true);
  Sound.footstep();
  Sound.setAmbientEnabled(true);
  Sound.pass();
  Sound.fail();
  Sound.alarm();
  Sound.setAmbientEnabled(false);
  Sound.setVolume(prevVol);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/verify.mjs`
Expected: FAIL with `AssertionError: 'undefined' === 'function'` on `Sound.keyThock`

- [ ] **Step 3: Implement reverb lo-fi groove & tactile foley in `js/sound.js`**

- Preserve IIFE `AIPE.Sound` + CommonJS `module.exports = Sound`, zero `fetch()`, and full headless Node safety (`typeof window === 'undefined'`, `AudioContext` / `ConvolverNode` availability checks).
- On first enabled sound/ambient playback, lazily create `AudioContext`, `masterGain`, stereo `ConvolverNode` (`1.8s` exponential-decay stereo noise impulse into a `0.28` wet return), and a cached `2s` pink-ish noise `AudioBuffer`.
- Implement `setUrgency(level)`: clamp finite numbers to `[0, 1]` (default `0` on `NaN`/non-finite), store in `ambientState.urgency`, and expose via `getConfig().urgency`.
- Replace static 2-oscillator ambient drone with an evolving `260ms`-step lo-fi studio groove: FM Rhodes chords (carrier + 2x modulator), warm bassline, soft brushed kick/snare/hi-hat from `noiseBuffer`, and gentle bandpass studio air (`460 Hz`); automatically shift to tense minor chords + heartbeat double-kick when `ambientState.mode === 'incident'` or `ambientState.urgency >= 0.5` (intensified at `>= 0.8`), tearing down `setInterval` and audio nodes cleanly on stop/mute/`volume === 0`.
- Implement `keyThock(isHeavy)` (bandpass noise transient + sine woody body drop, deeper when `isHeavy` is true; also route `terminalKey()` to `keyThock(false)`) and `footstep()` (soft `460 Hz` lowpass noise + `105->52 Hz` sine thud with slight pitch randomization).
- Upgrade `click`, `slackPing`, `pass`, `fail`, `alarm`, `pager`, `checkpoint`, and `rankUp` to warm filtered/FM envelopes with subtle room reverb, eliminating harsh raw square/sawtooth buzzes.

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/verify.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add js/sound.js tests/verify.mjs
git commit -m "feat(audio): upgrade Sound engine to reverb lo-fi groove and tactile foley"
```

---

### Task 3: Cozy Painted Floor Canvas, Panic Lighting, Chibi Sprites & VFX (`js/world-canvas.js`)

**Files:**
- Modify: `js/world-canvas.js`
- Test: `tests/verify.mjs`

**Interfaces:**
- Consumes: `assets/scenes/floor-cozy-loft.png`, `assets/scenes/floor-cozy-era0.png`, `AIPE.WorldNav`, `AIPE.Sound.footstep()`, `AIPE.State.get()`
- Produces: existing `AIPE.WorldCanvas` API (`WIDTH`, `HEIGHT`, `STATIONS`, `getActiveStations`, `isStationSolid`, `ensurePlayerUnstuck`, `drawFoundationPreview`, `frame`, `handleClick`, `walkToTarget`, `interactNearest`, `findNearestTarget`, `setKey`, `clearKeys`, `getDebugState`) PLUS:
  - `computePanicLevel(world: object, state?: object) -> number` (`0..1`)
  - `getPanicTier(level: number) -> 'calm' | 'urgent' | 'panic'`
  - `triggerJuice(kind: 'fix' | 'evidence' | 'ship' | 'alert', x?: number, y?: number, label?: string) -> void`
  - `getVfxDebugState() -> { panic: number, tier: string, particleCount: number, floatTextCount: number }`

- [ ] **Step 1: Write the failing Canvas tests in `tests/verify.mjs`**

```js
check('WorldCanvas computes panic tiers, caps VFX particles <= 120, and renders safely headless', () => {
  assert.equal(typeof WorldCanvas.computePanicLevel, 'function');
  assert.equal(typeof WorldCanvas.getPanicTier, 'function');
  assert.equal(typeof WorldCanvas.triggerJuice, 'function');

  assert.equal(WorldCanvas.computePanicLevel({ eraIdx: 0 }, { errorBudget: 0 }), 0);
  assert.equal(WorldCanvas.computePanicLevel({ eraIdx: 1, beginnerSafeMode: true, bootcampDone: false }, { errorBudget: 10 }), 0);
  assert.equal(WorldCanvas.computePanicLevel({ eraIdx: 2, lockdown: true }, { errorBudget: 100 }), 1);
  assert.equal(WorldCanvas.computePanicLevel(null, null), 0);

  const mid = WorldCanvas.computePanicLevel({ eraIdx: 2, metrics: { burnRate: 6 }, activeFaults: [] }, { errorBudget: 60 });
  assert.ok(mid >= 0.36 && mid < 0.75, `Expected urgent tier, got ${mid}`);
  assert.equal(WorldCanvas.getPanicTier(0.1), 'calm');
  assert.equal(WorldCanvas.getPanicTier(mid), 'urgent');
  assert.equal(WorldCanvas.getPanicTier(0.9), 'panic');

  for (let i = 0; i < 20; i++) WorldCanvas.triggerJuice('fix', 160, 140, '+40 XP');
  assert.ok(WorldCanvas.getVfxDebugState().particleCount <= 120, 'Particles must be capped at 120');

  const noRoundRectCtx = {
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, ellipse() {}, quadraticCurveTo() {},
    fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, clearRect() {}, setTransform() {}, setLineDash() {},
    fillText() {}, measureText(t) { return { width: String(t || '').length * 7 }; },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    drawImage() {}
  };
  const stubCanvas = { width: 960, height: 580, getContext: () => noRoundRectCtx };
  WorldCanvas.frame(stubCanvas, { eraIdx: 2, started: true, playerPos: { x: 220, y: 260 }, metrics: { burnRate: 9 }, activeFaults: [] }, 0.05);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/verify.mjs`
Expected: FAIL with `AssertionError: 'undefined' === 'function'` on `WorldCanvas.computePanicLevel`

- [ ] **Step 3: Implement cozy painted floor, panic lighting, chibi characters, and VFX in `js/world-canvas.js`**

- Implement `computePanicLevel(world, state)` using the exact spec formula: `0` when `!world` or `eraIdx === 0` or `(beginnerSafeMode && eraIdx === 1 && !bootcampDone)`; `1` when `world.lockdown`; otherwise `Math.max(budgetStress, burnStress, faultStress, era7Floor)` with finite clamping to `[0, 1]`. Implement `getPanicTier(level)` (`< 0.36` `'calm'`, `< 0.75` `'urgent'`, else `'panic'`).
- Lazily load `assets/scenes/floor-cozy-era0.png` and `assets/scenes/floor-cozy-loft.png` only when `typeof Image !== 'undefined'`; draw the loaded backdrop across `960×580` in `frame()`, with a clean cozy solid/gradient fallback when unloaded or headless.
- Keep `WorldNav` and `WORLD_STATIONS` untouched; align subtle overlay anchors in `js/world-canvas.js` (warm lamp glows dimming by `1 - panic * 0.85`, rising mug/espresso steam puffs, blinking GPU rack LEDs, corridor traffic pulses, frosted station plaques `>= 12px` with `[E] OPEN` & issue badges).
- Render the continuous panic darkening passes when `panic > 0.01`: `globalCompositeOperation = 'multiply'` `rgba(34, 14, 26, panic * 0.78)` + `rgba(6, 3, 10, panic * 0.52)`, followed by post-darkening monitor glow, faulted rack LEDs, pulsing War Room/Rack red strobes (steady tint when `prefers-reduced-motion` is enabled), and closing-in dark-crimson vignette `rgba(14, 2, 6, panic * 0.78)`.
- Redesign `drawHumanCharacter` into cute rounded chibi proportions preserving `CHAR_APPEARANCE` hair/glasses/beard/jacket/lanyard traits, adding blinking eyes + rosy cheeks (`calm`), worried angled brows (`urgent`), wide startled eyes + animated sweat-drop + raised arms + faster hop (`panic`), `12px` frosted nameplate pill, and rounded speech bubbles.
- Add `triggerJuice(kind, x, y, label)` and `getVfxDebugState()` with `particles` capped at `120`, `floatTexts`, `motes`, and `celebrationWave`; trigger throttled `AIPE.Sound.footstep()` inside `spawnFootstep()` when `playerPos` moves.

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/verify.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add js/world-canvas.js tests/verify.mjs
git commit -m "feat(visuals): add cozy painted floor, dark panic lighting, chibi sprites, and VFX"
```

---

### Task 4: Presentation-Only Audio & VFX Wiring (`js/app.js`, `js/views/world-terminal.js`, `js/views/world.js`)

**Files:**
- Modify: `js/app.js` (`updateHud` only)
- Modify: `js/views/world-terminal.js` (`handleKeyDown` & `runCommand` only)
- Modify: `js/views/world.js` (Era ship & lockdown recovery visual triggers only)
- Test: `tests/verify.mjs`

**Interfaces:**
- Consumes: `AIPE.WorldCanvas.computePanicLevel`, `AIPE.WorldCanvas.getPanicTier`, `AIPE.WorldCanvas.triggerJuice`, `AIPE.Sound.setUrgency`, `AIPE.Sound.keyThock`
- Produces: `<html data-panic-tier="calm|urgent|panic">` attribute sync and `.is-metric-flash` class on TTFT/Budget improvements.

- [ ] **Step 1: Write the failing VM integration test in `tests/verify.mjs`**

```js
check('updateHud syncs data-panic-tier and Sound urgency without altering game logic', () => {
  const vmCtx = bootAppVm();
  const st = vmCtx.AIPE.State.get();
  st.world.started = true;
  st.world.eraIdx = 2;
  st.world.lockdown = false;
  st.errorBudget = 100;
  st.world.metrics.burnRate = 1.0;
  vmCtx.AIPE.App.updateHud();
  assert.equal(vmCtx.document.documentElement.getAttribute('data-panic-tier'), 'calm');

  st.world.lockdown = true;
  vmCtx.AIPE.App.updateHud();
  assert.equal(vmCtx.document.documentElement.getAttribute('data-panic-tier'), 'panic');
  assert.equal(vmCtx.AIPE.Sound.getConfig().urgency, 1);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/verify.mjs`
Expected: FAIL with `AssertionError: null === 'calm'` on `data-panic-tier`

- [ ] **Step 3: Implement presentation-only wiring**

- In `js/app.js` (`updateHud()`): compute `panicLevel = AIPE.WorldCanvas.computePanicLevel(world, st)` and `tier = AIPE.WorldCanvas.getPanicTier(panicLevel)`; set `document.documentElement.setAttribute('data-panic-tier', tier)` and call `AIPE.Sound.setUrgency(panicLevel)`. Add a brief `.is-metric-flash` class toggle on `#hud-ttft` / `#hud-budget` when values improve.
- In `js/views/world-terminal.js`: call `AIPE.Sound.keyThock(e.key === 'Enter' || e.key === ' ' || e.key === 'Backspace')` on `world-shell-input` `keydown` (excluding pure modifier keys), and call `AIPE.WorldCanvas.triggerJuice(...)` when `res.justBuilt` or `res.capturedEvidence` fires.
- In `js/views/world.js`: call `AIPE.WorldCanvas.triggerJuice('ship', 794, 344, 'ERA SHIPPED!')` on Era ship and `AIPE.WorldCanvas.triggerJuice('fix', 155, 375, 'LOCKDOWN LIFTED')` on lockdown recovery.

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/verify.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add js/app.js js/views/world-terminal.js js/views/world.js tests/verify.mjs
git commit -m "feat(ui): wire panic-tier sync, mechanical key thocks, and VFX triggers"
```

---

### Task 5: Warm Frosted-Glass HUD, Panels & Panic-Tier Theme Refresh (`styles.css`)

**Files:**
- Modify: `styles.css`
- Test: `tests/verify.mjs`

**Interfaces:**
- Consumes: `html[data-theme='dark'|'light']`, `html[data-incident='true'|'false']`, `html[data-panic-tier='calm'|'urgent'|'panic']`, `.is-metric-flash`

- [ ] **Step 1: Write the failing CSS contract checks in `tests/verify.mjs`**

```js
check('styles.css includes warm frosted-glass, panic-tier tokens, metric flash, and reduced-motion rules', () => {
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  assert.ok(css.includes("data-panic-tier='panic'"), 'Missing panic-tier dark styling');
  assert.ok(css.includes('backdrop-filter'), 'Missing frosted-glass backdrop-filter');
  assert.ok(css.includes('.is-metric-flash'), 'Missing .is-metric-flash styling');
  assert.ok(css.includes('prefers-reduced-motion'), 'Missing prefers-reduced-motion rule');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/verify.mjs`
Expected: FAIL with `AssertionError: Missing panic-tier dark styling`

- [ ] **Step 3: Refresh `styles.css` with warm Berlin Dusk frosted-glass styling**

- Update `:root` (`data-theme="dark"`) to warm espresso-plum frosted-glass tokens (`--bg: #171216`, `--surface: rgba(30, 24, 29, 0.88)`, `--surface-2: rgba(42, 33, 40, 0.92)`, `--fg: #fdf6ec`, `--muted: #cfc4b8`, `--accent: #f09a2b`, `--ok: #3ec483`, `--err: #e85950`) with `backdrop-filter: blur(12px)` on `.topbar`, `.mission-rail`, `.floor-hud-pill`, `.station-popup`, and `.phone-shell`.
- Add `html[data-theme='dark'][data-panic-tier='urgent']` and `html[data-theme='dark'][data-panic-tier='panic']` token overrides that smoothly darken the HUD & stage frame into deep crimson-black (`--bg: #0f070a`, `--surface: rgba(24, 9, 13, 0.92)`, `--accent: #ef4444`) while keeping WCAG AA contrast (`>= 4.5:1`).
- Update `html[data-theme='light']` to a matching warm sunlit parchment palette, and ensure `html[data-theme='light'][data-panic-tier='urgent'|'panic']` keeps light surfaces readable with high-contrast red/amber crisis accents while only the Floor canvas darkens.
- Enforce `>= 12px` (`0.75rem`) on UI pills/buttons/labels, `>= 14px` (`0.875rem`) on body text, full borders + soft gradient tints (no `border-left`/`border-right` side-tab bars on rounded cards), `.is-metric-flash` highlight transition, and `@media (prefers-reduced-motion: reduce)` disabling non-essential transitions/animations.

- [ ] **Step 4: Run full verification suite and check zero game logic files touched**

Run: `node tests/verify.mjs`
Expected: PASS (all checks green)

Run: `git diff --name-only`
Expected: ONLY presentation/test/doc files modified (`assets/scenes/floor-cozy-*.png`, `js/sound.js`, `js/world-canvas.js`, `js/app.js`, `js/views/world-terminal.js`, `js/views/world.js`, `styles.css`, `tests/verify.mjs`, `docs/superpowers/...`). Zero game logic or `data/*` files listed.

- [ ] **Step 5: Commit**

```bash
git add styles.css tests/verify.mjs
git commit -m "style: apply warm Berlin Dusk frosted-glass UI and panic-tier themes"
```
