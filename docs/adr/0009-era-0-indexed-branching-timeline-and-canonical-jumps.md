# 0009. Era 0 Is Index 0, the Timeline Is a Real Tree, and Jumps Fill a Canonical Stack

Status: proposed

Era 0 (Ground Zero) is a full **Era**, so it becomes index 0 of the Era list rather than a side flag (`inAcademyStage`), and the Phone can rewind or jump to it like any other Era; this shifts every saved `eraIdx` by one and needs a save migration. Rewinding no longer deletes later history: the abandoned future is kept as a sibling **Timeline Branch** so the Timeline Tree is genuinely branching, at the cost of storing one snapshot per branch node. Jump-to-Era stays a player feature, but a jump fills in the canonical **Persistent Stack** for each skipped Era (extending ADR-0005's "skippers get the minimal base"), resets **Carry-Over State** to neutral for the skipped span, and marks the career as a **Jumped Career** so endings and the Codex can tell earned runs from jumped ones.

## Considered Options
- Keep Era 0 as a separate onboarding flag outside the Era list (rejected: contradicts Era 0 being a full Era and blocks rewinding to it)
- Keep rewind as a linear undo and rename the Timeline Tree to Timeline (rejected: branching careers are part of the promise)
- Let jumps run later-Era traffic on whatever stack the player currently has (rejected: Era 4 traffic on an Era 1 stack is incoherent and makes endings meaningless)

## Consequences
- Existing saves need an `eraIdx` migration and a one-time conversion of linear timeline nodes into a single-branch tree.
- Each Era needs a defined canonical end-of-Era stack to fill jumps from.
- Each Era carries a hand-authored **Canonical Stack** delta (passing but brittle: exit targets met, optional hardening left at defaults) applied cumulatively on top of the previous Era's; a test asserts each cumulative result clears that Era's exit targets.
- A jump applies only the skipped Eras' deltas, so work the engineer did in Eras they actually played is kept. The skipped Eras of a jump from Era a to Era b are a through b-1: the engineer lands at the start of Era b, and the Era they left counts as skipped unless it already has an outcome.
- A delta overwrites a key only if it still equals the repo default; any key the engineer touched is kept, so no "stronger value" ordering is needed.
- Deltas cover topology and deploy state too: a jumped Era arrives fully applied to the Live Cluster, and any pre-jump unapplied Working Tree changes stay unapplied and are flagged on the Mission Panel.
- Era 0's Canonical Stack is ADR-0005's minimal working base; skipping Era 0 is simply a jump from Era 0 to Era 1.
