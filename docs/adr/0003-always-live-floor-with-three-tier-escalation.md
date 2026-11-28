# 0003. Always-Live Floor With Three-Tier Escalation and Watch Controls

Status: accepted

## Context
Turn-based "click Validate to test" gameplay feels like a static quiz rather than operating a real AI platform. At the same time, unforgiving instant permadeath frustrates players who are reading a `Dockerfile` or working out VRAM capacity math for the first time.

## Decision
Run a continuous real-time simulation loop at `1x` speed even while walking and editing configs, driving **three-tier Escalation** (Phone alert buzz -> physical teammate interception on the Floor with operational penalties like quota throttles or deploy blocks -> Red Alert Lockdown at `0%` error budget with live stabilization recovery), paired with Phone watch speed controls (`Pause / 0.5x / 1x / 2x`) and an optional Hardcore On-Call lock.

## Considered Options
- Purely turn-based validation on demand
- Unpausable always-live simulation with permadeath reset
- Always-live simulation with 3-tier non-destructive Escalation and watch speed controls

## Consequences
- Neglecting production or applying unsafe patches creates genuine urgency, live visual feedback, and teammate accountability on the Floor.
- Non-destructive Lockdown plus safe watch speed controls protect learning flow unless the player opts into Hardcore mode.
