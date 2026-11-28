# 0005. Era 0 Ground Zero Populates the Real Persistent Stack

Status: accepted

## Context
Absolute beginners needed an onboarding experience where they build Kestrel AI's platform from bare concrete before production traffic arrives. Previously, Stage 0 lived as a separate 6-pad, 18-step sandbox whose edits were discarded upon entering Era 1, forcing players to reconfigure the same `Makefile`, `Dockerfile`, and `deployment.yaml` basics again and overwhelming them with production hardening (`@sha256` pins, `UID 10001`, `ulimit`, `KEDA`, `Cilium`, `Argo CD`) before understanding what Git, Docker, and Kubernetes do.

## Decision
Make onboarding **Era 0: Ground Zero**, consisting of **5 minimal Foundations** (`Terminal/Files/Git`, `App/Docker`, `K8s Control Plane`, `GPU Worker/Pod`, `Gateway/Live Chat`) chalked onto the Floor mission-by-mission. Era 0 writes directly into the real **Persistent Stack** with an unhardened working baseline so Era 1 traffic breaks only the unhardened production settings. Players who skip Era 0 receive that same minimal working base pre-populated, and revisiting Era 0 from the Phone Timeline Tree auto-snapshots the current Era first.

## Considered Options
- Keep Stage 0 as an isolated throwaway tutorial sandbox separate from the Era 1–5 Persistent Stack
- Put all 18 production-hardening checks inside Era 0
- Make Era 0 populate the real Persistent Stack with 5 minimal working Foundations and defer hardening to Era 1

## Consequences
- Every choice initialized in Era 0 visibly carries into Era 1, making Era 1 failures feel like real consequences of scaling a minimal prototype.
- Returning to Era 0 from later Eras via the Timeline Tree is non-destructive because the active Era snapshot is saved beforehand.
