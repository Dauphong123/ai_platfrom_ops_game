# RUNBOOK // AI Platform Engineer Career Simulator

An interactive, offline-capable **AI Platform Engineer Career Simulator** at the fictional company **Kestrel AI**. Walk a live Floor, build the platform from bare concrete through eight Eras, and grow from Junior to Staff.

## How to Play

Open `index.html` directly in any browser (works cleanly from `file:///` with zero build step or server required), or serve the folder locally:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`. Choose **New Game** to build from scratch in Era 0, or **Jump to Era 1** to start on a pre-built base (a Jumped Career).

## Learn the Basics

New to terminals, Git or Kubernetes? Six short, optional **Primers** explain the ideas from zero before Era 0: the terminal and files, config files and YAML, Git, containers, Kubernetes, and GPUs with AI models and the gateway.

Each Primer has a few pages to read, a picture that changes as you work, a pretend terminal where nothing can break, a quick check and a recap. Underlined words show a plain explanation when you click them. A wrong command is explained and costs nothing; **Hint** types the right one for you.

**New Game** shows the Primers first, with **Skip to Era 0** if you already know this. You can also open them from the title menu, the Phone's **Basics** app and the link in each Era 0 Mission. Your place is saved. Finishing a Primer the first time gives XP toward Level and keeps its recap in the Career Codex; it never changes Rank or the Persistent Stack.

## Controls

| Key | Action |
| --- | --- |
| `W` `A` `S` `D`, arrow keys or click | Walk the Floor |
| `E` | Interact: talk to a teammate, open a Station or Foundation |
| `P` | Open or close the Phone |
| `Space` | Pause or resume the simulation |
| `/` | Search the Career Codex |
| `Esc` | Close the open Station, Practice Drill or Phone |

You can rebind every key, or pick the WASD, ZQSD or IJKL preset, in the Phone's **Watch & AI** app.

### On a phone or tablet

Tap the Floor to walk, and tap a teammate or Station to open it. In a window narrower than 1280 px, the top bar shows only the Era, error budget, burn alert and pause button: **More** opens the rest, and an open Station window moves down to make room for it. While a Station or chat window is open, the Phone button is in its header. Up to 960 px wide, the Era banner is one line that opens over the Floor when you tap it. Held sideways, a phone gives the Floor the full height and starts with Missions collapsed beside it. Turning the phone keeps what you are typing, and so does a new alert, a lockdown or any other redraw of the same screen: unsent and unsaved text goes away only when you send, save, close or switch. An open window or the Phone also stays where you scrolled it, and an update that arrives while you are pressing a button waits until your click or tap has counted.

## The Floor & the Eight Eras

You play an AI Platform Engineer at **Kestrel AI**, walking a live top-down **Floor** (the studio and server aisle) with your teammates. Production never stops: requests flow through the live **Topology** while you take **Missions** from teammates, edit the repo, ship changes and capture **Evidence**. Every config you ship stays in the **Persistent Stack** and carries into later Eras.

The career runs through eight cumulative **Eras**:

| Era | Name | Focus |
| --- | --- | --- |
| Era 0 | Ground Zero | Bare loft: build Git, Docker, Kubernetes, vLLM and the gateway from scratch |
| Era 1 | Day 1 Loft | Local lab and Linux streaming proxy |
| Era 2 | Cluster & GitOps | Kubernetes lifecycle, CNI, Argo CD and Terraform |
| Era 3 | The GPU Aisle | Capacity math, GPU isolation and vLLM / llm-d |
| Era 4 | Distributed Training | Kueue gang scheduling, QLoRA, Young checkpoints and MLflow |
| Era 5 | 30-Team AI Gateway | Multi-provider gateway, paired evals, streaming rails, MCP and RAG |
| Era 6 | Enterprise Reckoning | FinOps, burn alerts, supply chain and the EU AI Act |
| Era 7 | 03:14 War Room & Staff Board | A blind 0.9% ECONNRESET outage and the 70B @ 500 defense |

Era 0 is a full Era, not a prologue: the Floor is bare concrete and you build five **Foundations** (Git repo, Docker container, Kubernetes control plane, first AI worker pod, AI gateway) step by step before Era 1 traffic arrives. You can visit Era 0 later in a career too: finishing it, skipping it or **Step Onto Live Floor** takes you back to the Era you left, and teammate penalties wait until then. **New Game** is how to start over.

When production degrades, **Escalation** follows in three tiers: a **Buzz** on the Phone, an **Interception** where a teammate stops you on the Floor, and a **Red Alert Lockdown** once the error budget is gone. A breaking change is raised at once, by the problem it caused, and a teammate it interrupts comes back later. If the owner of a problem is not on the Floor in that Era, the Era's lead comes for them, and a teammate still on the way turns back once you fix the problem. Shortcuts, tech debt and audit risk build up as **Carry-Over State** and come back as **Recurring Faults** in later Eras.

### Stations

From Era 1 you work at **Stations** on the Floor:

- **Desk**: the shell and Git repo, where you edit, build and ship. A number outside its setting's limits, or text that is not a number, is refused, here and in the GPU Server Aisle, and a message gives the limits. `set` and `echo` also refuse a setting name the file does not have, in Era 0 too, and give the right name when only upper and lower case differ. They refuse the settings the Desk shows as read-only too: only `make rebuild-fresh` marks the Fresh Rebuild Proof. It also pushes the proof to `origin/main`, so Argo CD keeps it, and it keeps edits that are not live yet and names their files. Commands chained with `&&` after one that fails do not run. An edit that is mistyped or refused counts as failed, and so do an unknown command, a file that does not exist and a `terraform`, `make` or `curl` error. A command that only reports open problems, such as `test`, does not. `git checkout -- <file>` discards edits that are not live yet and never changes the Live Cluster. `git add`, `git checkout --`, `cat` and `kubectl apply -f` take several files and patterns such as `*.yaml`, and `terraform plan -out=tfplan` saves a plan that `terraform apply tfplan` runs. Extra spaces and `#` comments are ignored. `kubectl logs <pod> --tail=2` shows only the last lines, `docker push` needs the name of the last build and `git commit` needs a message. When a command gets a flag, argument or pipe the Desk does not support, such as `git push --dry-run`, the Desk names it and changes nothing. A pod, folder or address that does not exist is an error.
- **GPU Server Aisle**: the live animated Topology and nodes.
- **Glass Whiteboard**: formulas, blueprints and simulators.
- **SEV-1 War Room**: Incident Labs and fault containment (opens in Era 7).
- **Boardroom**: Era sign-off and career review.

### The Phone

The **Phone** is always in your hand. Its apps are **Inbox** (the Dialog Inbox of teammate briefs), **Pager** (live production alerts), **Timeline** (the Timeline Tree), **Evidence**, **Floor Map** (quick Station navigation), **Watch & AI** (simulation speed, key bindings and the optional NPC LLM), **Codex**, **Saves** (Checkpoints), **Practice Drills**, **Basics** (the Primers) and **Desk**.

### Timeline Tree, Rank, Level & Career Endings

- **Timeline Tree**: the Phone's branching map of your career. Rewind to any earlier Era to start a new **Timeline Branch** (the abandoned branch is kept), or jump ahead to a later Era.
- **Jumped Career**: skipping Eras fills them with each Era's **Canonical Stack**, which clears its exit targets but leaves optional hardening undone. A Jumped Career gains at most one Rank step per skipped Era, never above Senior from jumping, and cannot earn the top Career Ending.
- **Rank**: Junior, Mid-Level, Senior, Staff. It changes only at Era boundaries, based on Carry-Over State, and belongs to the Timeline Branch.
- **Level**: rises with XP from Missions and Practice Drills. It never affects Rank or the Career Ending.
- **Career Ending**: one final outcome per Timeline Branch, awarded when Era 7 resolves or after an unrecovered Red Alert Lockdown.

## Practice Drills & Career Codex

**Practice Drills** are optional practice outside the live Floor. They earn XP toward Level but are never required to finish an Era. Open them from the Phone's **Practice Drills** app or from a Station (Glass Whiteboard, SEV-1 War Room, Boardroom). Press `Esc` to close one.

- **Module Drills & Concept Checks**: 199 drill questions and no-notes checkpoint exams across 11 modules.
- **Incident Labs**: 31 Incident Labs that replay scripted 3 A.M. production incidents, with Blind Mode.
- **Code Labs**: 3 fill-in-the-blank Python labs for the proxy (shared `httpx.AsyncClient`, retry before the first byte with jitter, SSE keep-alive and graceful drain), checked offline against a fake upstream. Open them from the Phone's **Open Code Labs** button or the Desk status strip; the first pass awards XP once.
- **Whiteboard Calculator & Simulators**: 5 interactive engineering simulators and 35 worked whiteboard math problems.
- **System Design Studio**: 4 system-design blueprints with repo trade-offs.
- **Mock Interviewer & 60s Blitz**: 48 mock interview prompts and 52 Lightning Triage cards.

The **Career Codex** (Phone **Codex** app, or `/` to search) holds the Career Dossier, badges and earned artifacts, the Weak Spots queue and the searchable Field Manual. The Dossier's role skills are tuned to the 2026 market (gateway and provider routing, MCP and agents, Terraform and coding rounds), and it includes a **2026 Market Snapshot (Germany)**: role titles to search, where to look and hiring tips, plus one dated salary data point that is indicative only, not a market average.

## Checkpoints, Audio & Optional NPC LLM

- **Checkpoints** (Phone **Saves** app): automatic milestone snapshots plus manual ones. Restoring a Checkpoint forks a new Timeline Branch.
- **Audio**: Web Audio sound effects (UI clicks, chat pings, terminal ticks, SEV-1 alarms) and an optional adaptive ambient soundscape with mute and volume.
- **Optional NPC LLM**: teammates answer from built-in, offline dialogue by default. In **Watch & AI** you can connect a local Ollama model, Google Gemini or any OpenAI-compatible endpoint; the game plays fully without one.

## Verification

Run the automated verification suite (data integrity, simulation physics, state and Checkpoints, and browser VM end-to-end checks) with Node.js:

```bash
node tests/verify.mjs
```

If a check fails, the run stops and prints `FAIL:` with the name of that check.

GitHub runs the same command on every pull request and on every push to `main` (`.github/workflows/verify.yml`).

### Browser smoke test

A second, smaller test opens the game in real Chrome and plays the first minute: **New Game**, a Primer task, walking the Floor and opening the Phone. It checks at several window sizes that a teammate's dialog never hides your character, and at phone and tablet sizes that the Floor keeps its shape and every control can be reached. It also checks that Station windows open below the top bar and the **More** panel, that the Phone button covers none of their controls, and that turning a phone, alerts, lockdowns and late AI replies keep typed text. After you type a number in a Station window, it checks that one click or Tab confirms the number and also does what you clicked, and that a number outside its limits, or text that is not a number, is refused. It checks that a click on the Floor's Era banner, Missions or a teammate's dialog still counts when a lockdown, alert or teammate visit arrives during it. It fails on any page error or missing file. It needs Node.js 20 or newer and Google Chrome, plus a one-time install (`npm ci`) that only the test uses:

```bash
cd tests/smoke
npm ci
npm test
```

Set `SMOKE_CHROME` to a browser's full path to use another Chromium-based browser. Each failed test leaves a screenshot and a trace in `runbook-smoke-results` in your computer's temp folder until the next run. GitHub runs this test on the same pull requests and pushes (`.github/workflows/smoke.yml`) and keeps a screenshot and a trace of each failed test for 7 days.
