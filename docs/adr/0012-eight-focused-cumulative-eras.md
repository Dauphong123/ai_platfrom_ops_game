# 0012. Eight Focused Cumulative Eras (Era 0–7)

Status: accepted
Supersedes: ADR-0004

## Context
Under ADR-0004 and ADR-0009, the campaign ran across 6 cumulative Eras (`Era 0` through `Era 5`). Two production Eras carried too many unrelated layers at once: `Era 1` combined local lab setup, Linux container/FD limits, Kubernetes probes/CNI/GitOps, and Terraform (16 rules across 4 files), while `Era 3` combined Kueue/MLflow distributed training with the 30-team AI gateway, evals, MCP security, and RAG retrieval (20 rules across 3 files). That uneven density hurt learning pacing and made early and mid-game Eras feel overloaded.

## Decision
Expand the campaign to **8 focused Cumulative Persistent Eras (`Era 0` through `Era 7`)**, keeping the same Persistent Stack, physical Floor Stations, Recurring Faults, and branching Timeline Tree:
- **Era 0** (`Ground Zero`): Bare-loft Foundations (`Git`, `Docker`, `Kubernetes`, `vLLM`, `Gateway`).
- **Era 1** (`Day 1 Loft`): Local Lab & Linux Proxy (`Makefile` + `apps/proxy/Dockerfile`, 9 rules; `platform/k8s/deployment.yaml` remains unlocked for image digest rollouts).
- **Era 2** (`Cluster & GitOps`): Kubernetes Lifecycle, CNI, Argo CD & Terraform (`platform/k8s/deployment.yaml` 7 rules + `platform/terraform/main.tf`).
- **Era 3** (`The GPU Aisle`): Capacity Math, GPU Isolation & vLLM / llm-d (9 rules).
- **Era 4** (`Distributed Training`): Kueue Gang Scheduling, QLoRA, Young Checkpoints & MLflow (4 rules).
- **Era 5** (`30-Team AI Gateway`): Multi-Provider Gateway, Evals, Streaming Rails, MCP & RAG (16 rules).
- **Era 6** (`Enterprise Reckoning`): FinOps, Burn Alerts, Supply Chain & EU AI Act (5 rules).
- **Era 7** (`03:14 War Room & Staff Board`): Blind 0.9% ECONNRESET Outage & 70B @ 500 Defense (4 rules).

Keep all 54 rule IDs (`e1-*`..`e5-*`) stable so saved `carryOver.shortcuts` and Topology bindings remain valid; scale ADR-0010 `rankCapFor` thresholds to `2 / 4 / 6` across `era-1..era-7` (keeping the jump cap at Senior); and bump `WORLD_SCHEMA_VERSION` from `3` to `4` with lossless migration (`{0->0, 1->1, 2->3, 3->4, 4->6, 5->7}`, duplicating split Era 1 and Era 3 outcomes).

## Considered Options
- Keep 6 Eras and only rebalance alert timers (rejected: 16- and 20-rule Eras still mix unrelated infrastructure layers)
- Split into 11 chapter-sized Eras (rejected: fragments small layers like Capacity Math + GPU Operator + Serving that belong together in Era 3)
- Expand to 8 focused cumulative Eras by splitting only the two overloaded Eras (chosen)

## Consequences
- Every Era now focuses on one coherent operational layer (4–16 rules, mostly 4–9), improving pacing without discarding the cumulative Persistent Stack.
- Existing `v1`–`v3` saves and Checkpoints migrate deterministically to `v4` on load.
