# Cozy Berlin Dusk Visual & Audio Overhaul — Design Document

**Date:** 2026-12-11  
**Project:** RUNBOOK // AI Platform Engineer Career Simulator (`d:\app\ai-platform-ops-game`)  
**Status:** Approved

---

## 1. Intent & Why

### Problem
Players opening RUNBOOK today experience a sharp disconnect between its illustrated assets (`assets/portraits/*.png`, `assets/scenes/scene-*.png`) and the actual live game:
- **Visuals**: The playable Floor (`js/world-canvas.js`) is drawn from flat vector primitives (rectangles, ellipses, simple lines) inside a dense dark-slate admin dashboard (`styles.css`, `index.html`). There is little warmth, depth, atmospheric lighting, or celebratory feedback.
- **Audio**: Sound effects (`js/sound.js`) are 1–4 raw, unfiltered Web Audio oscillator beeps (for example, a 340 Hz square wave on terminal actions and raw sawtooth buzzes for failures/alarms), with no footsteps or tactile typing foley. Ambient audio defaults to `false` and, when toggled on, plays a static two-oscillator drone through a lowpass filter.

### Goal
Make opening and playing RUNBOOK immediately warm, cute, inviting, and atmospherically reactive — **cozy and charming when production is healthy, and dramatically dark and panicked when production degrades** — while keeping the existing AI platform engineering simulation, zero-build offline `file:///` launch, and curriculum intact.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
1. **Painted Cute, Cozy Top-Down Floor Art**: Replace the flat vector Floor backdrop with clean, rounded, uncluttered top-down Berlin Dusk loft artwork (Era 1–7 furnished studio + matching Era 0 bare loft), with live canvas lighting and animations composited on top.
2. **Cute Animated Chibi Characters**: Redesign Floor characters (`Alex` + `Maya`, `Devon`, `Elena`, `Priya`, `Lukas`) as expressive rounded chibi sprites with blinking eyes, rosy cheeks, bouncy walks, speech/emote bubbles, and urgent/panic expressions.
3. **Continuous Calm → Urgent → Full Panic Lighting**: Smoothly dim cozy lamps and plunge the Floor and HUD into a dramatic dark crimson-black panic tone as urgency rises, while monitors, faulted rack LEDs, and red emergency strobes cut through the darkness.
4. **Live Visual Juice**: Breathing warm lamp halos, rising coffee steam, dusk dust motes, corridor traffic packets, particle sparkle bursts, floating `+XP` / metric delta popups, and a Boardroom Era-shipped wave.
5. **Warm Frosted-Glass UI & HUD Refresh**: Refresh `styles.css` and UI panels (`index.html`, `js/views/world.js`, `js/views/world-terminal.js`, `js/views/phone.js`) into warm espresso-plum frosted glass (plus a matching warm sunlit Light theme) meeting WCAG AA contrast and legibility standards.
6. **Reverb Lo-Fi & Tactile Foley Audio (`js/sound.js`)**: Pure Web Audio stereo room reverb (`ConvolverNode`), evolving FM Rhodes + bass + soft brushed lo-fi groove reacting dynamically to urgency/panic, and full tactile foley (footsteps, per-key mechanical thocks, glass UI clicks, teammate pings, warm reverb chimes, Era fanfare, and resonant low-passed crisis alerts).

### Non-Goals
- **Zero game logic edits**: `js/world-sim.js`, `js/world-nav.js`, `js/world-shell.js`, `js/world-npcs.js`, `js/state.js`, `js/beginner-guide.js`, `js/terraform-sim.js`, `js/code-lab-engine.js`, `js/pager-labs.js`, and all `data/*` files MUST remain 100% untouched.
- Rewriting simulation physics, curriculum/drills/labs, shell commands, Era progression rules, save state, or Timeline/Rank mechanics.
- Replacing existing character portraits (`assets/portraits/*.png`) or station scene banners (`assets/scenes/scene-*.png`).
- Introducing build tools, bundlers, frameworks, ES modules (`type="module"`), or external audio/network dependencies (`fetch()`).

### Anti-Goals
- Gritty, dark, overly noisy/cluttered realism on the Floor (explicitly rejected by the user in favor of cute, clean, uncluttered rounded cozy art).
- Harsh raw square/sawtooth oscillator beeps.
- Breaking zero-build `file:///` launch, breaking headless Node verification (`node tests/verify.mjs`), or introducing low-contrast/tiny UI text or rounded-box side-tab borders (`border-left`/`border-right` accent bars).

---

## 3. Constraints

1. **Zero-Build Static Runtime (ADR-0001 & `tests/verify.mjs`)**:
   - Vanilla JS IIFEs on `root.AIPE.*`, loaded via `<script defer>` in `index.html`.
   - Zero `type="module"` scripts and zero `fetch(` calls anywhere in `js/` (enforced by `tests/verify.mjs`).
2. **Headless Node / VM Compatibility**:
   - All browser-only APIs (`Image`, `AudioContext`, `ConvolverNode`, `window`, `document`, `requestAnimationFrame`, `matchMedia`) must degrade cleanly with safe guards so `node tests/verify.mjs` passes with zero regressions.
3. **DOM & State Contract Preservation**:
   - Preserve all existing HUD element IDs (`#hud-era`, `#hud-rank`, `#hud-ttft`, `#hud-spend`, `#hud-xp`, `#hud-trust`, `#hud-budget`, `#hud-burn-badge`, `#hud-clock`, etc.), `data-action` attributes, `localStorage` save schema compatibility (`js/state.js`), and existing `AIPE.Sound` method names.
4. **Canvas Coordinate Contract**:
   - Preserve the logical `960×580` Floor coordinate space (`js/world-canvas.js`, `js/world-nav.js`, `data/world-eras.js`).
5. **Accessibility & UI Craft**:
   - WCAG AA contrast (`>= 4.5:1` for normal text, `>= 3:1` for large text).
   - Minimum `12px` (`0.75rem`) for UI controls, pills, and labels; minimum `14px` (`0.875rem`) for body copy; minimum `12px` for canvas labels/bubbles.
   - Full borders and soft background gradients on rounded cards (no `border-left`/`border-right` side-tabs).
   - `prefers-reduced-motion` support.
6. **Zero Game Logic Changes**:
   - Presentation-only boundary: `js/world-sim.js`, `js/world-nav.js`, `js/world-shell.js`, `js/world-npcs.js`, `js/state.js`, `js/beginner-guide.js`, `js/terraform-sim.js`, `js/code-lab-engine.js`, `js/pager-labs.js`, and all `data/*` files MUST NOT be modified.

---

## 4. Approaches Considered & Selected

| Approach | Summary | Trade-off | Outcome |
| --- | --- | --- | --- |
| **1. Painted Top-Down Cozy Office Map + Live Canvas Overlay** | Cute, clean hand-illustrated top-down Floor artwork for Era 1–7 and Era 0, with live lighting, dark panic dimming, chibi characters, juice, frosted-glass HUD, and reverb lo-fi + foley audio. | Adds ~3–4 MB of static local PNG artwork and requires aligning live overlay anchors and walking waypoints to the painted corridors. | **Selected** |
| **2. Full-Screen Illustrated Room Scenes + Small Floor Map** | Visual-novel style room views with large portrait dialogue and a compact corner minimap. | Lush room scenes, but sidelines the core walkable 2D Floor gameplay. | Rejected |
| **3. Code-Drawn Procedural Canvas Only** | Textured vector shapes without painted map artwork. | Smallest file size, but hit a hard visual detail ceiling and still felt too plain during prototyping. | Rejected |

---

## 5. Detailed Design

### A. Floor Artwork & Station Alignment
1. **Era 1–7 Furnished Loft Backdrop (`assets/scenes/floor-cozy-loft.png`)**:
   - Copy the user-approved cozy top-down studio artwork from `C:\Users\dauphong123\.gemini\antigravity\brain\98f31bd4-cdeb-48f5-9e0b-8b4cefbc6ada\berlin_dusk_cozy_map_fullbleed_1796946346920.png` (also staged at `.superpowers/brainstorm/889-1796934266/content/floor-cozy-cute-preview.png`) into `assets/scenes/floor-cozy-loft.png` as the first implementation step.
   - Render across the logical `960×580` canvas (`drawImage`), with a safe fallback to a cozy solid/gradient base before image load or in headless Node.
2. **Era 0 Bare Loft Backdrop (`assets/scenes/floor-cozy-era0.png`)**:
   - Generate a matching cute cozy Era 0 bare concrete/empty loft backdrop via the `image-generator` subagent in the exact same art style (arched twilight windows, clean open loft floor, subtle moving-in boxes, zero furniture/text/characters) so the 5 chalked Foundations in `js/world-canvas.js` assemble progressively step-by-step on top.
   - *(Agent call: preserve ADR-0007 progressive step-by-step Foundation construction drawn on top of the bare cozy Era 0 loft backdrop.)*
3. **Overlay & Corridor Alignment**:
   - Align live overlay anchors (Desk/Espresso/Lounge lamp halos, 4 GPU rack LED strips, coffee mug & espresso machine steam origins, War Room emergency strobe zone, corridor data-packet routes, and station plaques) to the painted furniture.
   - Keep `js/world-nav.js` and `data/world-eras.js` 100% untouched; align painted overlays purely inside `js/world-canvas.js` to match the existing `960×580` coordinates.
   - Keep compact, readable frosted station plaques (`>= 12px`) with subtle proximity highlight (`[E] OPEN`) and issue badges.

### B. Continuous Urgency & Dark Panic Lighting
1. **Continuous Panic Factor (`0.0` → `1.0`)**:
   - Compute `targetPanic` each frame and smooth-interpolate `panic`:
     - `0.0` during Era 0 (`eraIdx === 0`) or Safe Orientation (`beginnerSafeMode && eraIdx === 1 && !bootcampDone`).
     - `1.0` when `world.lockdown` is true.
     - Otherwise `Math.max(budgetStress, burnStress, faultStress, era7Floor)`, where:
       - `budgetStress = clamp((100 - errorBudget) / 80, 0, 1)`
       - `burnStress = clamp((burnRate - 1.5) / 8.5, 0, 1)`
       - `faultStress = Math.min(1, activeFaults.length * 0.45)`
       - `era7Floor = eraIdx >= 7 ? 0.55 : 0`
   - *(Agent call: maps continuous `0..1` urgency directly onto existing simulation state with zero new simulation mechanics.)*
2. **Three Mood Tiers**:
   - **Calm (`< 0.36`)**: Warm cozy dusk lamps at full softness, rosy character cheeks, relaxed ambient groove.
   - **Urgent (`0.36–0.74`)**: Warm lamps dim partially, room darkens into moody dusk shadows, worried angled character eyebrows, faster walking pace, amber-warning HUD tint, music shifts to tense muted progression.
   - **Panic (`>= 0.75`)**: Cozy lamps dim to 15%; full-room `multiply` deep crimson-indigo wash (`rgba(34, 14, 26, panic * 0.78)`) + dark night wash (`rgba(6, 3, 10, panic * 0.52)`) + heavy closing-in dark-crimson vignette (`rgba(14, 2, 6, panic * 0.78)`). Post-darkening glowing monitor reflections, blinking coral-red faulted rack LEDs, and pulsing red emergency ceiling strobes over the War Room and GPU Aisle cut vividly through the dark.
3. **HUD Sync & Accessibility**:
   - Sync `<html data-panic-tier="calm|urgent|panic">` in `js/app.js` alongside existing `data-incident` so the dark-mode frosted HUD and stage frame darken smoothly with the Floor.
   - *(Agent call: in `data-theme="light"`, keep the light parchment HUD surfaces readable with red/amber crisis accents during `urgent|panic`, while the Floor `<canvas>` itself darkens into the dark panic lighting so light-mode players keep readable UI chrome without losing the panic atmosphere.)*
   - Respect `prefers-reduced-motion`: when enabled, replace pulsing strobe oscillation with steady high-clarity emergency tint and disable rapid particle/shake motion.

### C. Cute Animated Chibi Characters & Visual Juice
1. **Chibi Character Renderer (`drawHumanCharacter` in `js/world-canvas.js`)**:
   - Rounded cozy chibi proportions: chubby head, glossy hair cap preserving `CHAR_APPEARANCE` traits (hair color/style, glasses, beard, jacket/lanyard colors), periodic blinking eyes, rosy cheeks in calm, worried angled brows in urgent, and wide white-ringed startled eyes + animated blue sweat-drop + raised arms + faster hop in full panic.
   - Swaying tiny arms, soft oval shadow, `12px` frosted pill nameplate, and rounded floating status/emote bubbles.
2. **Live VFX & Juice Layer**:
   - Lightweight canvas VFX pools (`particles`, `floatTexts`, `steamPuffs`, `motes`, `celebrationWave`), with `particles` capped at 120 active items.
   - Expose clean hooks on `AIPE.WorldCanvas` (e.g., `triggerJuice(kind, targetPos, label)`) called from `js/views/world-terminal.js` and `js/views/world.js` on Era 0 step pass, issue resolved, evidence captured, lockdown triggered, and Era shipped.

### D. Warm Frosted-Glass UI & HUD Refresh
1. **Theme & Surface Tokens (`styles.css`)**:
   - Dark default (`data-theme="dark"`): warm espresso-plum frosted glass (`rgba(30, 24, 29, 0.88)` with `backdrop-filter: blur(12px)`), warm amber/mint/coral accents, smooth transitions, full borders with soft gradient tints (zero side-tab borders on rounded cards).
   - Light theme (`data-theme="light"`): preserved in a matching warm sunlit parchment/cream frosted-glass palette with full WCAG AA contrast.
2. **HUD & Panel Hierarchy (`index.html`, `js/views/world.js`, `js/views/world-terminal.js`, `js/views/phone.js`)**:
   - Preserve all existing DOM IDs and `data-action` handlers.
   - Improve top HUD telemetry grouping (compact pills, Error Budget fill indicator, smooth metric flash on TTFT/Budget improvements).
   - Apply matching frosted-glass styling to the Left Mission Panel, Terminal Popup, Station Overlays, Welcome Arrival screen, and Engineer Phone.

### E. Upgraded Reverb Lo-Fi & Tactile Foley Audio Engine (`js/sound.js`)
1. **Pure Web Audio Synthesis**:
   - Zero external audio files and zero `fetch()` calls.
   - Lazily initialize `AudioContext`, master gain, stereo procedural room reverb (`ConvolverNode` with ~1.8s smooth exponential-decay stereo noise impulse), and a cached 2s pink-ish noise buffer on first user gesture.
2. **Evolving Lo-Fi Studio Groove**:
   - Replace the static two-oscillator ambient drone with an evolving FM Rhodes electric piano chord progression + warm bassline + soft brushed kick/snare/hat + subtle filtered studio/server room air.
   - Add `AIPE.Sound.setUrgency(panicLevel)` so the groove dynamically shifts chords/bass into tense muted minor + heartbeat pulse at `>= 0.5` and intensifies at `>= 0.8`.
3. **Default Ambient Policy**:
   - *(Agent call: keep `prefs.ambient` default untouched in `js/state.js` to honor the strict zero-state/logic-change boundary; users toggle Ambient ON/OFF via the existing topbar Audio menu or Phone Watch & AI app, while all upgraded SFX & foley play immediately.)*
4. **Full Tactile Foley**:
   - `keyThock(isHeavy)`: randomized bandpass noise transient + warm sine woody body pitch-drop (deeper on `Enter` / `Space` / `Backspace`), wired to terminal `keydown` in `js/views/world-terminal.js` and `terminalKey()`.
   - `footstep()`: soft low-passed damped wood step with slight pitch randomization, triggered gently on player walking cadence in `js/world-canvas.js` (throttled).
   - Upgraded `click`, `slackPing`, `pass`, `fail`, `alarm`, `pager`, `checkpoint`, `rankUp`: layered with warm envelopes, filtering, and subtle room reverb — zero raw harsh square/sawtooth buzzes.

---

## 6. Summary of Agent Calls (Non-User Decisions)

- **Era 0 Progressive Construction**: Keep ADR-0007 step-by-step Foundation construction drawn on top of a matching bare cozy Era 0 loft backdrop (`assets/scenes/floor-cozy-era0.png`).
- **Continuous Urgency Formula**: Map `0..1` `panic` onto existing `errorBudget`, `burnRate`, `activeFaults`, `lockdown`, and `eraIdx` with zero new simulation mechanics.
- **Default Ambient Audio**: Keep `prefs.ambient` default untouched in `js/state.js` (honoring the zero-state/logic-change boundary); users toggle the new lo-fi studio groove via the existing topbar Audio menu or Phone Watch & AI app, while all upgraded SFX & foley play immediately.
- **Performance & Accessibility Guards**: Cap active VFX particles at 120 and honor `prefers-reduced-motion` (replacing strobes with steady high-clarity emergency tint).
- **Light Theme & Panic Precedence**: Preserve `data-theme="light"` in a matching warm sunlit parchment palette with WCAG AA contrast; during `urgent|panic`, keep light-mode HUD surfaces readable with red/amber crisis accents while the Floor `<canvas>` darkens into full panic lighting.

---

## 7. What's Left to the Builder

- Generate and verify `assets/scenes/floor-cozy-era0.png` in the exact same cute cozy style as `assets/scenes/floor-cozy-loft.png`.
- Tune exact pixel anchors for rack LEDs, lamp halos, steam origins, and `FLOOR_WAYPOINTS` / station bounding boxes against the final painted images.
- Finalize CSS transitions, responsive breakpoints, and animation timings.
- Expand `tests/verify.mjs` with headless assertions covering new `AIPE.Sound` methods (`keyThock`, `footstep`, `setUrgency`), `AIPE.WorldCanvas` panic/juice hooks, and `assets/scenes/floor-cozy-*.png` asset existence.
