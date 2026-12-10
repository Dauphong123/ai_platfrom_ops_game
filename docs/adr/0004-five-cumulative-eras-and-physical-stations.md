# 0004. Five Cumulative Persistent Eras and Physical Floor Stations

Status: superseded by ADR-0012

## Context
Splitting the curriculum into 11 isolated chapters wiped infrastructure state between chapters and crowded the top navigation with separate tool tabs and quiz controls. Real platform engineering is cumulative: yesterday's Linux proxy, Kubernetes probes, and GPU policies remain live underneath today's traffic gateway and audit demands.

## Decision
Consolidate gameplay into **5 Cumulative Persistent Eras** (`Day 1 Loft` -> `The GPU Aisle` -> `Multi-Team Scale` -> `Enterprise Reckoning` -> `03:14 War Room & Staff Board`) sharing a single Persistent Stack of 8 editable files and Topology nodes, allowing earlier-layer Recurring Faults to re-emerge in later Eras, tracking *Papers, Please*-style Carry-Over State on a rewindable Timeline Tree with multiple Career Endings, and replacing the old top toolbar with physical Floor Stations.

## Considered Options
- 11 isolated sequential chapters with static tool drawers
- One flat unstructured sandbox with all 11 layers active at minute zero
- 5 cumulative persistent Eras with recurring faults, branching Timeline rewind, and physical Stations

## Consequences
- Every engineering choice or tech-debt shortcut carries lasting operational weight into later Eras and can be revisited via Timeline rewind.
- Cross-file state dependencies across all 5 Eras increase simulation coupling, requiring comprehensive verification in `tests/verify.mjs`.
