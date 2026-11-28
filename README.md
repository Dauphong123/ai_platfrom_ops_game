# RUNBOOK // AI Platform Engineer Career Simulator

An interactive, offline-capable, story-driven **AI Platform Engineer Career Simulator** at **Kestrel AI** (plus an 11-layer **Deep Ops Sandbox** and 6 integrated **Workbench Tools**).

## How to Play

Open `index.html` directly in any browser (works cleanly from `file:///` with zero build step or server required), or serve the folder locally:

```bash
python -m http.server 8000
```

## Story Campaign (`#view-story`, Default Mode)

Progress from **Junior** -> **Mid-Level** -> **Senior** -> **Staff AI Platform Engineer** across **6 progressive chapters**, teaching **1 core AI Platform Engineering concept per chapter**:

1. **Chapter 1 — Model Serving & Inference APIs**: TTFT vs. ITL, continuous batching, SSE streaming, prefix caching (`#ai-launch` Slack thread).
2. **Chapter 2 — Compute & GPU Orchestration**: VRAM/KV sizing, ModelCar/node caching, KEDA queue autoscaling, MIG isolation & FinOps (`Architecture Whiteboard Review`).
3. **Chapter 3 — Data & Retrieval Pipelines**: Semantic chunking, hybrid vector + BM25 search, cross-encoder reranking, CDC freshness & tenant ACLs (`Morning Engineering Standup`).
4. **Chapter 4 — Evaluation, Guardrails & Safety**: Statistical CI eval gates (700+ paired cases), sub-60 ms inline rails, streaming lookahead, prompt-injection defense (`Cross-Functional Safety Review`).
5. **Chapter 5 — Observability & Incident Response**: OpenTelemetry GenAI spans, token/cost attribution, multi-window SLO burn alerts (14.4x / 6x), 6-step triage (`03:14 UTC SEV-1 War Room`).
6. **Chapter 6 — LLMOps & Platform Governance**: Tiered multi-model routing, 5% canary rollouts, virtual team keys, Cosign/safetensors supply chain & EU AI Act lineage (`Executive RFC Board`).

Every chapter follows the micro-loop **Visual Concept Intro -> Interactive NPC Workplace Scenario -> Live Architecture Workbench (with Dynamic SVG Topology & Telemetry Gauges) -> Debrief, Real-World Contact & Auto-Checkpoint**.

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
