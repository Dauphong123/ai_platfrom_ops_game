# RUNBOOK // AI Platform Engineer Career Simulator

An interactive, offline-capable, story-driven **AI Platform Engineer Career Simulator** at **Kestrel AI** (plus an 11-layer **Deep Ops Sandbox** and 6 integrated **Workbench Tools**).

## How to Play

Open `index.html` directly in any browser (works cleanly from `file:///` with zero build step or server required), or serve the folder locally:

```bash
python -m http.server 8000
```

## The Floor & the Six Eras

You play an AI Platform Engineer at **Kestrel AI**, walking a live top-down **Floor** (the studio and server aisle) with your teammates. Production never stops: requests flow through the live **Topology** while you take **Missions** from teammates, edit the repo, ship changes and capture **Evidence**. Every config you ship stays in the **Persistent Stack** and carries into later Eras.

The career runs through six cumulative **Eras**:

| Era | Name | Focus |
| --- | --- | --- |
| Era 0 | Ground Zero | Bare loft: build Git, Docker, Kubernetes, vLLM and the gateway from scratch |
| Era 1 | Day 1 Loft | Local lab, Linux proxy and Kubernetes GitOps |
| Era 2 | The GPU Aisle | Capacity math, GPU isolation and vLLM / llm-d |
| Era 3 | Multi-Team Scale | Kueue training and a 30-team AI gateway |
| Era 4 | Enterprise Reckoning | FinOps, burn alerts, supply chain and the EU AI Act |
| Era 5 | 03:14 War Room & Staff Board | A blind 0.9% ECONNRESET outage and the 70B @ 500 defense |

Era 0 is a full Era, not a prologue: the Floor is bare concrete and you build five **Foundations** (Git repo, Docker container, Kubernetes control plane, first AI worker pod, AI gateway) step by step before Era 1 traffic arrives.

When production degrades, **Escalation** follows in three tiers: a **Buzz** on the Phone, an **Interception** where a teammate stops you on the Floor, and a **Red Alert Lockdown** once the error budget is gone. Shortcuts, tech debt and audit risk build up as **Carry-Over State** and come back as **Recurring Faults** in later Eras.

### Stations

From Era 1 you work at **Stations** on the Floor:

- **Desk**: the shell and Git repo, where you edit, build and ship.
- **GPU Server Aisle**: the live animated Topology and nodes.
- **Glass Whiteboard**: formulas, blueprints and simulators.
- **SEV-1 War Room**: Incident Labs and fault containment (opens in Era 5).
- **Boardroom**: Era sign-off and career review.

### The Phone

The **Phone** is always in your hand. Its apps are **Inbox** (the Dialog Inbox of teammate briefs), **Pager** (live production alerts), **Timeline** (the Timeline Tree), **Evidence**, **Floor Map** (quick Station navigation), **Watch & AI** (simulation speed, key bindings and the optional NPC LLM), **Codex**, **Saves** (Checkpoints), **Practice Drills** and **Desk**.

### Timeline Tree, Rank, Level & Career Endings

- **Timeline Tree**: the Phone's branching map of your career. Rewind to any earlier Era to start a new **Timeline Branch** (the abandoned branch is kept), or jump ahead to a later Era.
- **Jumped Career**: skipping Eras fills them with each Era's **Canonical Stack**, which clears its exit targets but leaves optional hardening undone. A Jumped Career gains at most one Rank step per skipped Era, never above Senior from jumping, and cannot earn the top Career Ending.
- **Rank**: Junior, Mid-Level, Senior, Staff. It changes only at Era boundaries, based on Carry-Over State, and belongs to the Timeline Branch.
- **Level**: rises with XP from Missions and Practice Drills. It never affects Rank or the Career Ending.
- **Career Ending**: one final outcome per Timeline Branch, awarded when Era 5 resolves or after an unrecovered Red Alert Lockdown.

## Career Codex, Checkpoints & Adaptive Audio

- **Career Codex & Role Dossier (`Dossier` / `6`)**: Full role overview, weekly time allocation, responsibilities, core skills, OSS/cloud stack matrix, cross-team org map, career ladder, 8 SVG badges, collectible chapter RFCs, Leitner Weak Spots queue, and searchable Field Manual.
- **Checkpoints & Replay (`Checkpoints`)**: Automatic milestone snapshots + manual checkpoints with non-destructive restore and chapter replay (earned Badges & Codex stay unlocked).
- **Audio Engine**: Web Audio SFX (UI clicks, Slack pings, terminal ticks, SEV-1 alarms, checkpoint fanfares) plus optional adaptive **Normal / Incident Ambient** soundscape with mute and volume slider.

## Deep Ops Sandbox (`Ops Sandbox`) & Workbench Tools (`1`–`6`, `Esc` to close)

Switch anytime to the 11-layer **Ops Sandbox** (`#view-simulator`) with `35` course-grounded switches and Blind Ops crises, or open any Workbench Drawer:
1. **Drills & Checkpoints (`1`)** — `150` mixed-format drills + No-Notes Checkpoint Exams across all 11 modules.
2. **Pager (`2`)** — `18` 3 A.M. incident drills with Blind Mode and SVG hop picker.
3. **Calculator & Sims (`3`)** — `5` interactive engineering simulators + `24` worked whiteboard math problems.
4. **Whiteboard (`4`)** — `4` interactive system-design and repo trade-off blueprints.
5. **Interviews & Blitz (`5`)** — `39` timed mock interview prompts + `60-second` Lightning Triage (`52` cards).
6. **Career Codex & Manual (`6`, `/` search)** — Role Dossier, Badges, Weak Spots, and searchable Field Manual.

## Verification

Run the automated 20-suite integrity, physics, state/checkpoint, and browser VM E2E verification suite with Node.js:

```bash
node tests/verify.mjs
```
