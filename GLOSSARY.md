# Kestrel AI Platform Ops

Canonical domain vocabulary for the interactive Kestrel AI Platform Engineering career simulation, covering the live workspace, cumulative production stack, teammates, and branching career progression.

## Language

**Era**:
One of the eight cumulative chronological phases of Kestrel AI's platform growth (`Era 0` through `Era 7`), from bare-concrete founding through multi-team production scale. `Era 0` (Ground Zero) is a full Era, not a prologue.
_Avoid_: chapter, episode, stage, level, prologue

**Primer**:
A short optional lesson taken before Era 0. It teaches one basic idea (terminal, config files, Git, containers, Kubernetes, GPUs and model serving) with pictures and a practice terminal. A Primer is not an Era: finishing one never changes the Persistent Stack, Rank or Carry-Over State.
_Avoid_: stage, tutorial level, Era -1, prologue

**Foundation**:
One of the five pieces of core infrastructure chalked onto the bare Era 0 Floor and progressively assembled step-by-step from scratch before Era 1 traffic arrives.
_Avoid_: pad, academy pad, build bench, bootcamp lesson, layer

**Working Tree**:
The local repository files currently being edited on the engineer's workstation prior to building, pushing, or applying changes live.
_Avoid_: draft, temp file

**Live Cluster**:
The active production configuration currently running across cluster nodes, containers, and gateways.
_Avoid_: live state, server memory

**Container Registry**:
The remote container image store (such as `ghcr.io`) from which Kubernetes worker nodes pull built container images.
_Avoid_: image cache, local build

**Origin**:
The shared Git repository (`origin/main`) that `git push` updates. It is the source Argo CD reconciles the Live Cluster to once GitOps is running.
_Avoid_: remote cluster, backup, server copy

**Image Digest**:
The full 64-hex `sha256` fingerprint of a container image. The proxy Deployment runs the image whose digest is pinned in its `image:` key, so Dockerfile changes reach the Live Cluster only by building, pushing and bumping that digest.
_Avoid_: image version, short hash, tag

**Drift**:
A Live Cluster change that is not in Origin, such as a manual `kubectl apply` of uncommitted edits. While Argo CD runs, self-heal reverts drift to Origin.
_Avoid_: hotfix, out-of-band patch, config skew

**Live Tool App**:
The real-time companion operational view embedded alongside the terminal—such as Git Host, Docker App, Cluster Monitor, GPU Node View, or Gateway Monitor—mirroring tool state and real GUI initialization actions.
_Avoid_: modal card, form panel

**Floor**:
The live, top-down 2D walkable Kestrel AI studio and server aisle where the engineer and teammates move, monitor production, and operate Stations in real time.
_Avoid_: map, room, screen, sandbox

**Station**:
A physical interactive workstation on the Floor (Desk, Server Rack, Whiteboard, War Room, Boardroom) that opens a hands-on engineering capability. A Foundation is not a Station: a Foundation is built, a Station is operated from.
_Avoid_: tool drawer, workbench tab, panel, Your Desk

**Phone**:
The always-accessible handheld interface carrying live alerts, the branching Timeline Tree, captured Evidence, quick Station navigation, Career Codex, Checkpoints, and simulation watch controls.
_Avoid_: top bar, sidebar, HUD menu

**Persistent Stack**:
The continuous set of repository configs, wired infrastructure nodes, and platform policies carried across all Eras without resetting between milestones.
_Avoid_: chapter config, quiz answers

**Topology**:
The live wired graph of traffic gateways, guardrails, routers, model servers, queues, and audit sinks through which simulated requests flow.
_Avoid_: static diagram, chart

**Evidence**:
A concrete diagnostic artifact captured by inspecting logs, packets, metrics, or diffs that can be presented to teammates to establish root cause or unblock deployments.
_Avoid_: clue, quiz choice

**Recurring Fault**:
An operational failure that originates in a named Foundation or in an earlier Era's part of the Persistent Stack and can re-emerge while operating higher-Era workloads unless its root cause is hardened.
_Avoid_: random event, bug, layer fault

**Escalation**:
The three-tier operational response when production degrades or unsafe changes ship, in order: Buzz, Interception, Red Alert Lockdown.
_Avoid_: game over, fail screen

**Buzz**:
The first Escalation tier: a Phone alert that production is degrading or an unsafe change shipped.
_Avoid_: ping, notification

**Interception**:
The second Escalation tier: a teammate physically stops the engineer on the Floor and imposes operational limits until the issue is addressed.
_Avoid_: blocker popup, NPC ambush

**Red Alert Lockdown**:
The third Escalation tier, triggered when the error budget is exhausted: the Floor locks into incident mode until production is recovered.
_Avoid_: game over, fail state

**Carry-Over State**:
Accumulated technical debt, compliance risk, team trust, and shipped shortcuts propagated across Eras into future alerts, teammate stance, and final career endings.
_Avoid_: score, save flag

**Debt Ship**:
Shipping an Era with only warnings left open. Every unresolved issue from that Era or an earlier one becomes a shortcut in Carry-Over State, and each shortcut is charged once, at the first Debt Ship that leaves it open.
_Avoid_: soft ship, partial ship

**Canonical Threshold**:
The one accepted range for a numeric config key. The issue rule, the Recurring Fault that watches the same key, and every hint or teammate answer all use it, so a value that clears one clears all.
_Avoid_: recommended range, soft limit

**Simulated CLI**:
A teaching command the game invents that has no real-world binary. It is always tagged simulated where the player sees it, so nobody hunts for a tool that does not exist.
_Avoid_: fake command, mock tool

**Mission**:
An active engineering objective assigned by a teammate on the Floor and tracked on the left Mission Panel with its live step checklist, current goal, and command pattern until resolved.
_Avoid_: quest, todo, checklist item

**Dialog Inbox**:
The Phone archive storing every teammate story brief, proactive warning, and conversation exchange for later review and reply.
_Avoid_: chat history, message log

**Pager**:
The Phone app that carries live production alerts as they fire.
_Avoid_: alerts tab, Hands-On Labs

**Practice Drill**:
Optional, off-path practice content (math drills, Incident Labs, Code Labs, interview prompts, concept modules) reached from a Station or the Phone, never required to advance an Era.
_Avoid_: workbench tool, sandbox, chapter, campaign

**Incident Lab**:
A Practice Drill that replays a scripted 3 A.M. production incident for hands-on triage outside the live Floor.
_Avoid_: pager drill, hands-on lab

**Code Lab**:
A Practice Drill where the engineer fills in the blanks of short proxy service code (Python) and the game checks it offline against a deterministic fake upstream. The first pass awards XP once; it never affects Rank or the Career Ending.
_Avoid_: coding challenge, code sandbox

**Checkpoint**:
A restorable snapshot of the career at one moment, taken automatically at milestones or manually by the engineer. Restoring one forks a new Timeline Branch, like a rewind at a finer grain.
_Avoid_: save slot, timeline node

**Timeline Tree**:
The Phone's branching map of the engineer's career history across Eras, from which any earlier Era can be rewound to or a later Era jumped to.
_Avoid_: history list, save list

**Timeline Branch**:
One alternate career history in the Timeline Tree, carrying its own Persistent Stack and Carry-Over State; rewinding starts a new branch and keeps the abandoned one.
_Avoid_: save slot, checkpoint, rewind

**Jumped Career**:
A career in which the engineer skipped one or more Eras via the Timeline Tree, so the skipped Eras' Persistent Stack was filled in canonically rather than earned. Starting at Era 1 without finishing Era 0 also skips Era 0.
_Avoid_: cheat run, debug skip

**Career Ending**:
The single final outcome of a Timeline Branch, awarded once Era 7 resolves or after an unrecovered Red Alert Lockdown, determined by Carry-Over State. A Jumped Career can earn any Career Ending except the top one.
_Avoid_: game over, final score, win screen

**Rank**:
The engineer's position on the four-step career ladder (Junior, Mid-Level, Senior, Staff), decided only at Era boundaries from Carry-Over State and belonging to a Timeline Branch. A Jumped Career gains at most one step per skipped Era and never above Senior from jumping.
_Avoid_: level, XP tier, title

**Level**:
A progress counter that rises with XP from Missions and Practice Drills; it never affects Rank, Carry-Over State, or the Career Ending.
_Avoid_: rank, seniority

**Canonical Stack**:
The reference Persistent Stack an Era is assumed to end with: just enough to clear that Era's exit targets, with optional hardening left undone so its Recurring Faults can still re-emerge. Used to fill skipped Eras in a Jumped Career; each Era's Canonical Stack builds cumulatively on the previous Era's.
_Avoid_: default config, solved stack, golden config

**Tenant**:
One product team using the shared LLM gateway. Its keys, budgets, rate limits and cached answers are kept apart from every other tenant's.
_Avoid_: customer, user, account

**Virtual Key**:
The gateway API key issued to one Tenant. It carries that Tenant's model allow-list, token limits and budget, and can be revoked without touching any other Tenant or the provider master keys.
_Avoid_: API token, master key, provider key

**Indirect Prompt Injection**:
Instructions hidden in content an agent reads (a fetched web page, an email, a RAG document, any tool output) rather than typed by the user. The platform treats that content as untrusted input.
_Avoid_: jailbreak, prompt attack (too broad)

**Tool Allow-list**:
The set of MCP tools one agent may call, granted at the gateway. Anything not on it cannot be called, whatever the model asks for.
_Avoid_: tool registry, tool catalog (those list every tool, not what one agent may use)

**Judge Calibration**:
Checking an LLM judge against human labels on the same cases before its scores are trusted in an eval gate, and checking again whenever the judge, its prompt or the rubric changes. The gate accepts the judge only above a minimum agreement (Cohen kappa).
_Avoid_: judge tuning, judge accuracy (agreement is measured against people, not ground truth)

**Cost per Successful Task**:
Total spend divided by the number of tasks that actually succeeded. It rises when quality drops even if cost per token falls, so it is the cost figure the platform reports next to user feedback.
_Avoid_: cost per request, cost per token (both ignore whether the task worked)

**Hybrid Search**:
Retrieval that runs keyword search (BM25) and vector search on the same query and fuses the two rankings, usually with Reciprocal Rank Fusion, before a reranker narrows the list. It finds both exact terms such as IDs and meaning-level matches.
_Avoid_: semantic search, vector search (each is only one half)

**Index Freshness**:
How far the retrieval index lags behind its source documents, measured as now minus the newest indexed source update. A stale index keeps answering fast and without errors while citing outdated content.
_Avoid_: index latency, query latency (those measure search speed, not data age)

**Terraform State**:
Terraform's record of which real cloud resources its configuration created. `terraform plan` compares `main.tf` against it (after refreshing from the cloud) and `terraform apply` updates it, so it belongs in a remote backend with locking, not in Git.
_Avoid_: terraform file, tfstate in Git (the configuration and the state are different things)

**Infrastructure Drift**:
A difference between the cloud as it really is and what the configuration and state say, usually from a manual console change. The next `terraform plan` reveals it, and you either codify the change or apply to revert it.
_Avoid_: config drift (ambiguous with Kubernetes drift that Argo CD reverts on its own)

**GPU Node Pool**:
The group of GPU machines a cluster can scale, defined by an instance type, a minimum and maximum size and a capacity type (on-demand or spot). A GPU pod that fits no node stays Pending until the pool grows, and it cannot grow past stock or quota.
_Avoid_: GPU cluster, GPU fleet (the fleet is the set of GPUs in use, the pool is what can scale)

**Node Cold Start**:
The delay between asking for a new node and its first served request: launch and join, driver readiness, image pull and model load. It is why scale-up must lead demand and serving pools keep warm capacity.
_Avoid_: pod start, container start (those are only part of the delay)
